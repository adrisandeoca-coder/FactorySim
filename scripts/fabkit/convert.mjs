/**
 * Make light versions of FabKit machines for the 3D view.
 *
 *   mkdir /tmp/fk && cd /tmp/fk && npm init -y
 *   npm i @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 draco3dgltf meshoptimizer sharp
 *   cp <repo>/scripts/fabkit/convert.mjs . && node convert.mjs <repo>/src/assets/fabkit
 *
 * Source: FabKit (https://fabkit.dev), CC BY 4.0. Changes made here: small
 * parts and decals removed, geometry simplified, textures replaced by one
 * colour per material, meshes merged, only the working motion kept.
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, prune, dedup } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const HOST = 'https://huggingface.co/datasets/alaaeldakrory/fabkit/resolve/main/assets';
/** key → source, preset and the parts that move while the machine works (others stay at rest) */
const MACHINES = {
  'cnc-mill': ['cnc_vertical_machining_centre', 'default', ['SpindleHead', 'Spindle', 'Saddle', 'Table']],
  'cnc-lathe': ['cnc_slant_bed_turning_centre', 'small', ['SpindleChuck', 'WorkpieceBlank', 'ZCarriage', 'XSlide', 'ChipSprocketDrum']],
  press: ['four_column_hydraulic_press', 'small', ['MovingSlideBeam', 'EjectorRod', 'EjectorPad']],
  washer: ['spray_tunnel_parts_washer', 'small', ['WashWorkpiece', 'ExhaustFanRotor']],
  oven: ['batch_curing_oven', 'small', ['MotorPulley', 'RecircFanPulley', 'ExhaustDamperBlade']],
  grinder: ['surface_grinder', 'default', ['Wheel', 'Table', 'Saddle']],
  cartoner: ['automatic_horizontal_cartoner', 'small', ['BucketChain', 'CartonChain', 'ProductLoad', 'ProductPusher', 'TuckerBlade', 'FeederRotor']],
  cmm: ['coordinate_measuring_machine', 'small', ['Bridge', 'Carriage', 'Quill', 'ProbeHead']],
};
const ERROR_M = 0.006; // surface may move this far
const DROP_M = 0.035; // parts smaller than this are left out

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
await MeshoptSimplifier.ready;

// column-major 4x4 helpers
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const inv = (m) => { // affine
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m; const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  const n = [A / D, (c * h - b * i) / D, (b * f - c * e) / D, 0, B / D, (a * i - c * g) / D, (c * d - a * f) / D, 0, C / D, (b * g - a * h) / D, (a * e - b * d) / D, 0];
  return [...n, -(n[0] * x + n[4] * y + n[8] * z), -(n[1] * x + n[5] * y + n[9] * z), -(n[2] * x + n[6] * y + n[10] * z), 1];
};
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

async function look(mat) {
  const f = mat.getBaseColorFactor(), name = mat.getName().toLowerCase(), em = mat.getEmissiveFactor();
  if (mat.getExtension('KHR_materials_transmission') || /glass|polycarb/.test(name)) return { kind: 'glass', rgb: [0.35, 0.5, 0.6] };
  if (mat.getAlphaMode() === 'BLEND') return null; // decals
  let rgb = f.slice(0, 3);
  const tex = mat.getBaseColorTexture();
  if (tex) {
    const s = await sharp(Buffer.from(tex.getImage())).removeAlpha().stats();
    rgb = rgb.map((v, i) => v * lin(s.channels[i].mean / 255));
  }
  if (/screen/.test(name)) return { kind: 'glow', rgb: [0.05, 0.2, 0.42] };
  // Their signal tower is switched off: FactorySim adds one that shows the station's state
  if (/^lamp_/.test(name)) return { kind: 'paint', rgb: rgb.map((v) => v * 0.3) };
  if (Math.max(...em) > 0.1) return { kind: 'glow', rgb: em.map((v) => v * 0.7) };
  return { kind: mat.getMetallicFactor() > 0.5 ? 'metal' : 'paint', rgb };
}

/** Weld by position, drop small loose parts, simplify, then re-shade with hard edges over 35°. */
function reduce(pos, idx) {
  const map = new Map(), P = [], remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) {
    const k = `${Math.round(pos[i] * 5e3)},${Math.round(pos[i + 1] * 5e3)},${Math.round(pos[i + 2] * 5e3)}`;
    let n = map.get(k); if (n === undefined) { n = P.length / 3; map.set(k, n); P.push(pos[i], pos[i + 1], pos[i + 2]); }
    remap[i / 3] = n;
  }
  const parent = Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  let I = Array.from(idx, (i) => remap[i]);
  for (let t = 0; t < I.length; t += 3) { parent[find(I[t])] = find(I[t + 1]); parent[find(I[t + 1])] = find(I[t + 2]); }
  const box = new Map();
  for (let i = 0; i < parent.length; i++) {
    const r = find(i); let b = box.get(r); if (!b) box.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]));
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[i * 3 + k]); }
  }
  I = I.filter((_, n, a) => { const b = box.get(find(a[n - (n % 3)])); return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > DROP_M; });
  if (!I.length) return null;
  const V = new Float32Array(P);
  const [S] = MeshoptSimplifier.simplify(new Uint32Array(I), V, 3, 0, ERROR_M, ['ErrorAbsolute', 'Prune']);
  if (!S.length) return null;
  const tri = S.length / 3, N = new Float32Array(tri * 3), at = new Map();
  for (let t = 0; t < tri; t++) {
    const [a, b, c] = [S[t * 3] * 3, S[t * 3 + 1] * 3, S[t * 3 + 2] * 3];
    const u = [0, 1, 2].map((k) => V[b + k] - V[a + k]), v = [0, 1, 2].map((k) => V[c + k] - V[a + k]);
    N.set([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t * 3);
    for (let k = 0; k < 3; k++) { const i = S[t * 3 + k]; (at.get(i) ?? at.set(i, []).get(i)).push(t); }
  }
  const len = (t) => Math.hypot(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]) || 1e-12;
  const outP = [], outN = [], outI = [], seen = new Map();
  for (let t = 0; t < tri; t++) for (let k = 0; k < 3; k++) {
    const i = S[t * 3 + k], n = [0, 0, 0];
    for (const o of at.get(i)) {
      const d = (N[t * 3] * N[o * 3] + N[t * 3 + 1] * N[o * 3 + 1] + N[t * 3 + 2] * N[o * 3 + 2]) / (len(t) * len(o));
      if (d > 0.82) for (let q = 0; q < 3; q++) n[q] += N[o * 3 + q];
    }
    const l = Math.hypot(...n) || 1, u = n.map((x) => x / l), key = i + ':' + u.map((x) => Math.round(x * 40)).join();
    let id = seen.get(key);
    if (id === undefined) { id = outP.length / 3; seen.set(key, id); outP.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); outN.push(...u); }
    outI.push(id);
  }
  return { P: outP, N: outN, I: outI };
}

const outDir = process.argv[2] ?? 'out';
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync('src', { recursive: true });
for (const [key, [id, preset, moving]] of Object.entries(MACHINES)) {
  const file = `src/${id}.glb`;
  if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(`${HOST}/${id}/${id}_${preset}.glb`)).arrayBuffer()));
  const src = await io.read(file), root = src.getRoot();
  const all = root.listAnimations().find((a) => a.getName() === 'All');
  const moves = new Set(root.listNodes().filter((n) => moving.includes(n.getName())));
  const holder = (n) => { while (n && !moves.has(n)) n = n.getParentNode(); return n ?? null; };

  // holder → "kind" → merged buffers
  const bins = new Map();
  const looks = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const h = holder(node), M = h ? mul(inv(h.getWorldMatrix()), node.getWorldMatrix()) : node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (!looks.has(mat)) looks.set(mat, await look(mat));
      const lk = looks.get(mat); if (!lk) continue;
      const A = prim.getAttribute('POSITION'), pos = new Float32Array(A.getCount() * 3), e = [];
      for (let i = 0; i < A.getCount(); i++) { A.getElement(i, e); for (let k = 0; k < 3; k++) pos[i * 3 + k] = M[k] * e[0] + M[4 + k] * e[1] + M[8 + k] * e[2] + M[12 + k]; }
      const ix = prim.getIndices(), idx = ix ? ix.getArray() : Uint32Array.from({ length: A.getCount() }, (_, i) => i);
      const g = reduce(pos, idx); if (!g) continue;
      if (!bins.has(h)) bins.set(h, new Map());
      const kinds = bins.get(h); if (!kinds.has(lk.kind)) kinds.set(lk.kind, { P: [], N: [], C: [], I: [] });
      const b = kinds.get(lk.kind), base = b.P.length / 3;
      for (const v of g.P) b.P.push(v); for (const v of g.N) b.N.push(v);
      for (let i = 0; i < g.P.length / 3; i++) b.C.push(...lk.rgb.map((v) => Math.min(1, Math.max(0, v))));
      for (const i of g.I) b.I.push(i + base);
    }
  }

  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene(key);
  doc.getRoot().getAsset().copyright = `"${id}" by FabKit (https://fabkit.dev), CC BY 4.0, simplified for FactorySim`;
  const mats = Object.fromEntries([['paint', 0, 0.55], ['metal', 0.7, 0.42], ['glass', 0, 0.1], ['glow', 0, 0.5]].map(([k, m, r]) => [k, doc.createMaterial(k).setMetallicFactor(m).setRoughnessFactor(r)]));
  mats.glass.setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.35]);
  const made = new Map([[null, doc.createNode('machine')]]); scene.addChild(made.get(null));
  const place = (n) => { // moving node under its (static) frame, under the next moving node
    if (made.has(n)) return made.get(n);
    const up = n.getParentNode() ? holder(n.getParentNode()) : null, par = place(up);
    const pw = n.getParentNode()?.getWorldMatrix() ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const frame = doc.createNode(n.getName() + '_frame').setMatrix(up ? mul(inv(up.getWorldMatrix()), pw) : pw);
    const out = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
    par.addChild(frame); frame.addChild(out); made.set(n, out); return out;
  };
  let tris = 0, draws = 0;
  for (const [h, kinds] of bins) for (const [kind, b] of kinds) {
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    const prim = doc.createPrimitive().setMaterial(mats[kind]).setIndices(acc('SCALAR', b.P.length / 3 > 65535 ? new Uint32Array(b.I) : new Uint16Array(b.I)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(b.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(b.N))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(b.C)));
    place(h).addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)));
    tris += b.I.length / 3; draws++;
  }
  const clip = doc.createAnimation('run');
  for (const ch of all.listChannels()) {
    const n = ch.getTargetNode(), p = ch.getTargetPath(); if (!moves.has(n) || !made.has(n) || p === 'scale') continue;
    const s = ch.getSampler(), out = s.getOutput(), a = out.getElement(0, []); let still = true;
    for (let i = 1; i < out.getCount() && still; i++) still = out.getElement(i, []).every((v, k) => Math.abs(v - a[k]) < 1e-5);
    if (still) continue;
    const copy = (x) => doc.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setNormalized(x.getNormalized()).setBuffer(buf);
    const ns = doc.createAnimationSampler().setInput(copy(s.getInput())).setOutput(copy(out)).setInterpolation(s.getInterpolation());
    clip.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(made.get(n)).setTargetPath(p).setSampler(ns));
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
  const bytes = await io.writeBinary(doc); fs.writeFileSync(path.join(outDir, key + '.glb'), bytes);
  console.log(key.padEnd(10), `${tris} triangles, ${draws} meshes, ${Math.round(bytes.length / 1024)} kB, moves: ${[...new Set(clip.listChannels().map((c) => c.getTargetNode().getName()))]}`);
}
