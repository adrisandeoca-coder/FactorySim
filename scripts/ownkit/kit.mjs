/**
 * Small modelling kit for FactorySim's own machines: writes GLB files with the
 * same contract as src/assets/fabkit (four materials, one colour per vertex,
 * moving parts as named nodes, one clip called "run").
 * Units are metres, +Y is up, +Z is the operator side.
 */
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize, prune, dedup } from '@gltf-transform/functions';

const MATS = { paint: [0, 0.55], metal: [0.7, 0.42], glass: [0, 0.1], glow: [0, 0.5] };
export const LOOP = 6;

/**
 * Machines do not start or stop at once: each move between two keys speeds up
 * and slows down (zero speed and acceleration at both ends). `even` keeps a
 * constant speed, for cutting strokes and turning parts.
 */
function eased(keys, even) {
  if (even) return keys;
  const out = [keys[0]];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i], far = Math.max(...b.slice(1).map((v, k) => Math.abs(v - a[k + 1])));
    if (far > 1e-6) for (let k = 1; k < 8; k++) { const t = k / 8, e = t * t * t * (t * (t * 6 - 15) + 10); out.push(b.map((v, n) => a[n] + (v - a[n]) * (n ? e : t))); }
    out.push(b);
  }
  return out;
}

/** Box with a small bevel that shades like a radius: 24 vertices only. */
function bevelBox(w, h, d, b) {
  const s = [w / 2, h / 2, d / 2], P = [], N = [], I = [], id = {};
  for (let a = 0; a < 3; a++) for (const f of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const p = [0, 0, 0], n = [0, 0, 0], A = (a + 1) % 3, B = (a + 2) % 3;
    p[a] = f * s[a]; p[A] = u * (s[A] - b); p[B] = v * (s[B] - b); n[a] = f;
    const sg = [0, 0, 0]; sg[a] = f; sg[A] = u; sg[B] = v;
    id[a + ':' + sg] = P.length / 3; P.push(...p); N.push(...n);
  }
  const at = (a, sg) => id[a + ':' + sg];
  const tri = (i, j, k, out) => { // wind outwards
    const g = (q) => new THREE.Vector3(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
    const c = g(j).sub(g(i)).cross(g(k).sub(g(i)));
    c.dot(out) >= 0 ? I.push(i, j, k) : I.push(i, k, j);
  };
  const quad = (q, out) => { tri(q[0], q[1], q[2], out); tri(q[0], q[2], q[3], out); };
  for (let a = 0; a < 3; a++) {
    const A = (a + 1) % 3, B = (a + 2) % 3;
    const sg = (x, y, z) => { const r = [0, 0, 0]; r[a] = x; r[A] = y; r[B] = z; return r; };
    for (const f of [-1, 1]) {
      quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at(a, sg(f, u, v))), new THREE.Vector3(...sg(f, 0, 0)));
      for (const u of [-1, 1]) // the bevel between faces a and A
        quad([at(a, sg(f, u, -1)), at(a, sg(f, u, 1)), at(A, sg(f, u, 1)), at(A, sg(f, u, -1))], new THREE.Vector3(...sg(f, u, 0)));
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]), new THREE.Vector3(x, y, z));
  return { P, N, I };
}
const raw = (g) => ({ P: [...g.attributes.position.array], N: [...g.attributes.normal.array], I: g.index ? [...g.index.array] : [...Array(g.attributes.position.count).keys()] });

class Part {
  constructor(name, parent, pos) { Object.assign(this, { name, parent, pos, bins: new Map(), kids: [], tracks: [] }); }
  put(kind, color, g, pos = [0, 0, 0], rot = [0, 0, 0]) {
    if (!this.bins.has(kind)) this.bins.set(kind, { P: [], N: [], C: [], I: [] });
    const b = this.bins.get(kind), base = b.P.length / 3, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v = new THREE.Vector3();
    const c = new THREE.Color(color); // linear, as vertex colours must be
    for (let i = 0; i < g.P.length; i += 3) {
      v.set(g.P[i], g.P[i + 1], g.P[i + 2]).applyQuaternion(q); b.P.push(v.x + pos[0], v.y + pos[1], v.z + pos[2]);
      v.set(g.N[i], g.N[i + 1], g.N[i + 2]).applyQuaternion(q); b.N.push(v.x, v.y, v.z); b.C.push(c.r, c.g, c.b);
    }
    for (const i of g.I) b.I.push(i + base);
    return this;
  }
  /** size [w,h,d], centre position */
  box(kind, color, size, pos, rot, bevel) { const m = Math.min(...size); return this.put(kind, color, bevelBox(...size, Math.min(bevel ?? 0.012, m * 0.3)), pos, rot); }
  cyl(kind, color, r, len, pos, axis = 'y', { r2 = r, seg = 20, rot } = {}) {
    const g = raw(new THREE.CylinderGeometry(r2, r, len, seg, 1));
    return this.put(kind, color, g, pos, rot ?? (axis === 'x' ? [0, 0, -Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]));
  }
  ring(kind, color, r, t, pos, axis = 'y', seg = 24) { return this.put(kind, color, raw(new THREE.TorusGeometry(r, t, 6, seg)), pos, axis === 'y' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0]); }
  ball(kind, color, r, pos) { return this.put(kind, color, raw(new THREE.SphereGeometry(r, 14, 10)), pos); }
  hose(kind, color, r, pts, n = 20) { return this.put(kind, color, raw(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 7)), [0, 0, 0]); }
  lathe(kind, color, prof, pos, rot, seg = 24) { return this.put(kind, color, raw(new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), seg)), pos, rot); }
  /** Flat bar between two points in space */
  bar(kind, color, a, b, w, d) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    return this.box(kind, color, [w, A.distanceTo(B), d], A.add(B).multiplyScalar(0.5).toArray(), [e.x, e.y, e.z]);
  }
  part(name, pos = [0, 0, 0]) { const p = new Part(name, this, pos); this.kids.push(p); return p; }
  /** keys: [time, dx, dy, dz] from the rest position */
  slide(...keys) { return this.move(keys, false); }
  slideEven(...keys) { return this.move(keys, true); }
  move(keys, even) { this.tracks.push({ path: 'translation', keys: eased(keys, even).map(([t, x, y, z]) => [t, this.pos[0] + x, this.pos[1] + y, this.pos[2] + z]) }); return this; }
  /** keys: [time, degrees]; long turns are split so that they keep their direction */
  turn(axis, ...keys) { return this.rotate(axis, eased(keys, false)); }
  turnEven(axis, ...keys) { return this.rotate(axis, keys); }
  rotate(axis, keys) {
    const ax = new THREE.Vector3(...axis), out = [];
    keys.forEach(([t, a], i) => {
      if (i) { const [t0, a0] = keys[i - 1], n = Math.ceil(Math.abs(a - a0) / 90); for (let k = 1; k < n; k++) out.push([t0 + (t - t0) * k / n, a0 + (a - a0) * k / n]); }
      out.push([t, a]);
    });
    this.tracks.push({ path: 'rotation', keys: out.map(([t, a]) => [t, ...new THREE.Quaternion().setFromAxisAngle(ax, a * Math.PI / 180).toArray()]) });
    return this;
  }
}
export const machine = () => new Part('machine', null, [0, 0, 0]);

/** Shared details */
export function feet(p, xs, zs, r = 0.06) { for (const x of xs) for (const z of zs) p.cyl('metal', 0x2a2e33, r, 0.05, [x, 0.025, z], 'y', { seg: 12 }); }
export function hmi(p, [x, y, z], ry = 0) { // operator panel on an arm, screen towards +Z
  const c = Math.cos(ry), s = Math.sin(ry), at = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c];
  p.box('paint', 0x2d3237, [0.42, 0.5, 0.09], [x, y, z], [0, ry, 0], 0.02);
  p.box('glow', 0x1d5f8f, [0.35, 0.22, 0.012], at(0, 0.1, 0.045), [0, ry, 0], 0.003);
  p.box('glow', 0x9fd4ee, [0.2, 0.02, 0.004], at(-0.05, 0.17, 0.053), [0, ry, 0], 0.001);
  p.box('glow', 0x49c18a, [0.09, 0.07, 0.004], at(-0.1, 0.09, 0.053), [0, ry, 0], 0.001);
  p.box('glow', 0x9fd4ee, [0.12, 0.07, 0.004], at(0.05, 0.09, 0.053), [0, ry, 0], 0.001);
  p.box('paint', 0x15181b, [0.24, 0.13, 0.01], at(-0.055, -0.13, 0.046), [0, ry, 0], 0.002);
  p.cyl('paint', 0xf2b300, 0.036, 0.02, at(0.13, -0.09, 0.052), 'z', { seg: 14, rot: [Math.PI / 2, 0, -ry] });
  p.ball('paint', 0xc4161c, 0.027, at(0.13, -0.09, 0.07));
  p.box('paint', 0x2f9e58, [0.035, 0.03, 0.014], at(0.13, -0.17, 0.048), [0, ry, 0], 0.003);
}
export function louvre(p, color, [w, h], [x, y, z], n = 6, axis = 'z') { for (let i = 0; i < n; i++) { const yy = y - h / 2 + (i + 0.5) * h / n; axis === 'z' ? p.box('paint', color, [w, h / n * 0.45, 0.012], [x, yy, z], undefined, 0.003) : p.box('paint', color, [0.012, h / n * 0.45, w], [x, yy, z], undefined, 0.003); } }
export function hazard(p, len, [x, y, z], axis = 'x', h = 0.06) { const n = Math.round(len / 0.12); for (let i = 0; i < n; i++) { const o = -len / 2 + (i + 0.5) * len / n; p.box('paint', i % 2 ? 0x1b1c1e : 0xf2b300, axis === 'x' ? [len / n, h, 0.01] : [0.01, h, len / n], axis === 'x' ? [x + o, y, z] : [x, y, z + o], undefined, 0.001); } }

export async function write(root, key) {
  const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate();
  const box = (p, o) => { const q = o.clone().add(new THREE.Vector3(...p.pos)); for (const b of p.bins.values()) for (let i = 0; i < b.P.length; i += 3) { const v = new THREE.Vector3(b.P[i], b.P[i + 1], b.P[i + 2]).add(q); lo.min(v); hi.max(v); } p.kids.forEach((k) => box(k, q)); };
  box(root, new THREE.Vector3());
  root.pos = [-(lo.x + hi.x) / 2, 0, -(lo.z + hi.z) / 2]; // stand centred on its spot
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(key), clip = doc.createAnimation('run');
  doc.getRoot().getAsset().copyright = 'FactorySim project, original geometry, generated by scripts/ownkit';
  const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
  const mats = {}; let tris = 0, draws = 0;
  const mat = (k) => mats[k] ??= (() => { const m = doc.createMaterial(k).setMetallicFactor(MATS[k][0]).setRoughnessFactor(MATS[k][1]); if (k === 'glass') m.setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.35]); return m; })();
  const visit = (p, up) => {
    const node = doc.createNode(p.name).setTranslation(p.pos); up.addChild(node);
    for (const [kind, b] of p.bins) {
      const prim = doc.createPrimitive().setMaterial(mat(kind)).setIndices(acc('SCALAR', new (b.P.length / 3 > 65535 ? Uint32Array : Uint16Array)(b.I)))
        .setAttribute('POSITION', acc('VEC3', new Float32Array(b.P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(b.N))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(b.C)));
      node.addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim))); tris += b.I.length / 3; draws++;
    }
    for (const { path, keys } of p.tracks) {
      if (keys[0][0] !== 0 || Math.abs(keys.at(-1)[0] - LOOP) > 1e-6) throw new Error(`${key}/${p.name}: track must span 0..${LOOP}`);
      const s = doc.createAnimationSampler().setInput(acc('SCALAR', new Float32Array(keys.map((k) => k[0])))).setOutput(acc(path === 'rotation' ? 'VEC4' : 'VEC3', new Float32Array(keys.flatMap((k) => k.slice(1))))).setInterpolation('LINEAR');
      clip.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
    }
    p.kids.forEach((k) => visit(k, node));
  };
  visit(root, scene);
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
  const bytes = await new NodeIO().registerExtensions(ALL_EXTENSIONS).writeBinary(doc), s = hi.sub(lo);
  console.log(key.padEnd(21), `${s.x.toFixed(2)} x ${s.z.toFixed(2)} x ${s.y.toFixed(2)} m, ${tris} triangles, ${draws} meshes, ${Math.round(bytes.length / 1024)} kB`);
  return bytes;
}
