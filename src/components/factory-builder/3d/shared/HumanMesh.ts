import * as THREE from 'three';

/**
 * Body shapes for HumanRig: one smooth mesh per joint, with the colours of
 * skin, clothing and safety gear stored per vertex. A person is 14 meshes with
 * one shared material instead of about 45 stretched spheres.
 *
 * Every shape is made in the frame of its joint, in metres for a person of
 * build 1, and scaled by the rig.
 */

/** One cross-section: centre height, half width, half depth, centre depth, colour */
type Ring = [y: number, rx: number, rz: number, z?: number, x?: number];
type V3 = [number, number, number];

const HUMAN_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
export const humanMaterial = HUMAN_MAT;

const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

/** Collects shapes and turns them into one geometry. */
export class Sculpt {
  private P: number[] = [];
  private C: number[] = [];
  private I: number[] = [];

  private add(pts: number[], idx: number[], color: number) {
    const base = this.P.length / 3;
    const c = new THREE.Color(color);
    for (const v of pts) this.P.push(v);
    for (let i = 0; i < pts.length / 3; i++) this.C.push(c.r, c.g, c.b);
    for (const i of idx) this.I.push(i + base);
  }

  /** Skin over cross-sections, bottom to top; `sq` > 2 squares the outline. */
  loft(rings: Ring[], color: number, sq = 2, seg = 16, along: 'y' | 'z' = 'y') {
    const pts: number[] = [], idx: number[] = [];
    const put = (x: number, y: number, z: number) => (along === 'y' ? pts.push(x, y, z) : pts.push(x, z, y));
    for (const [y, rx, rz, z = 0, x = 0] of rings) for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      put(x + rx * Math.sign(c) * Math.abs(c) ** (2 / sq), y, z + rz * Math.sign(s) * Math.abs(s) ** (2 / sq));
    }
    const tri = (a: number, b: number, c: number) => (along === 'y' ? idx.push(a, c, b) : idx.push(a, b, c));
    for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < seg; k++) {
      const a = r * seg + k, b = r * seg + ((k + 1) % seg);
      tri(a, b, a + seg); tri(b, b + seg, a + seg);
    }
    for (const top of [false, true]) {
      const r = top ? rings.length - 1 : 0, [y, , , z = 0, x = 0] = rings[r], m = pts.length / 3;
      put(x, y, z);
      for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + ((k + 1) % seg); if (top) tri(a, b, m); else tri(b, a, m); }
    }
    this.add(pts, idx, color);
    return this;
  }

  /** Ellipsoid; `bend` may move its points, `keep` may leave part of it out. */
  ball(c: V3, r: V3, color: number, o: { seg?: number; bend?: (d: V3) => V3; keep?: (p: V3) => boolean } = {}) {
    const seg = o.seg ?? 12, rows = Math.max(4, Math.round(seg * 0.66)), pts: number[] = [], idx: number[] = [];
    for (let i = 0; i <= rows; i++) for (let k = 0; k < seg; k++) {
      const t = (i / rows) * Math.PI, a = (k / seg) * Math.PI * 2;
      const d: V3 = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
      const b = o.bend ? o.bend(d) : d;
      pts.push(c[0] + b[0] * r[0], c[1] + b[1] * r[1], c[2] + b[2] * r[2]);
    }
    const mid = (a: number, b: number, e: number): V3 => [0, 1, 2].map((n) => (pts[a * 3 + n] + pts[b * 3 + n] + pts[e * 3 + n]) / 3) as V3;
    for (let i = 0; i < rows; i++) for (let k = 0; k < seg; k++) {
      const a = i * seg + k, b = i * seg + ((k + 1) % seg);
      for (const t of [[a, b, a + seg], [b, b + seg, a + seg]]) if (!o.keep || o.keep(mid(t[0], t[1], t[2]))) idx.push(t[0], t[1], t[2]);
    }
    this.add(pts, idx, color);
    return this;
  }

  /** Any geometry, moved into place */
  shape(g: THREE.BufferGeometry, color: number, c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).translate(...c);
    this.add([...g.attributes.position.array], g.index ? [...g.index.array] : [...Array(g.attributes.position.count).keys()], color);
    g.dispose();
    return this;
  }

  box(c: V3, size: V3, color: number, rot: V3 = [0, 0, 0]) {
    const g = new THREE.BoxGeometry(...size).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).translate(...c);
    this.add([...g.attributes.position.array], [...g.index!.array], color);
    g.dispose();
    return this;
  }

  build(scale: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.I);
    g.scale(scale, scale, scale);
    g.computeVertexNormals();
    return g;
  }
}

export interface BodyLook {
  shirt: number; trousers: number; skin: number; hair: number; shoes: number;
  hairStyle: 'short' | 'long' | 'bun';
  vest?: boolean; glasses?: boolean; helmet?: number; beard?: boolean; gloves?: number; shortSleeves?: boolean;
}

export type BodyPart = 'pelvis' | 'spine' | 'chest' | 'head' | `${'thigh' | 'shin' | 'foot' | 'upperArm' | 'forearm' | 'hand'}${0 | 1}`;

const grow = (rings: Ring[], k: number): Ring[] => rings.map(([y, rx, rz, z]) => [y, rx * k, rz * k, z]);
/** The part of a ring list between two heights */
function cut(rings: Ring[], y0: number, y1: number): Ring[] {
  const at = (y: number): Ring => {
    const i = Math.max(1, rings.findIndex((r) => r[0] >= y)), a = rings[i - 1], b = rings[i], t = (y - a[0]) / (b[0] - a[0]);
    return [y, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (a[3] ?? 0) + ((b[3] ?? 0) - (a[3] ?? 0)) * t];
  };
  return [at(y0), ...rings.filter((r) => r[0] > y0 + 1e-4 && r[0] < y1 - 1e-4), at(y1)];
}

const HI_VIS = 0xd4ee1c, REFLECT = 0xe3e7ea, RUBBER = 0x1d1f22;

export function bodyShapes(look: BodyLook): Record<BodyPart, Sculpt> {
  const slim = look.hairStyle === 'short' ? 1 : 0.92; // shoulders and waist
  const { shirt, trousers, skin } = look;
  const dark = shade(trousers, 0.7);
  const out = {} as Record<BodyPart, Sculpt>;

  // ── Trunk ──
  const hips: Ring[] = [[-0.1, 0.075, 0.075, -0.005], [-0.06, 0.155, 0.112, -0.008], [0, 0.17, 0.122, -0.01], [0.05, 0.16, 0.112, -0.004], [0.1, 0.146 * slim, 0.1]];
  out.pelvis = new Sculpt().loft(look.vest ? hips.slice(0, 4) : hips, trousers, 2.3);
  if (!look.vest) out.pelvis.loft([[0.066, 0.156 * slim, 0.108], [0.072, 0.159 * slim, 0.111], [0.098, 0.156 * slim, 0.109], [0.102, 0.152 * slim, 0.105]], 0x2b2119, 2.3)
    .box([0, 0.085, 0.108], [0.04, 0.03, 0.01], 0xb9bec3);
  if (!look.vest) out.pelvis.box([-0.15 * slim, 0.03, 0.02], [0.03, 0.1, 0.09], 0x4a3826).box([-0.155 * slim, 0.09, 0.03], [0.012, 0.07, 0.012], 0xd05a1e);
  const waist: Ring[] = [[-0.01, 0.146, 0.103], [0.05, 0.142, 0.101], [0.13, 0.146, 0.105], [0.21, 0.152, 0.109], [0.24, 0.148, 0.106], [0.3, 0.13, 0.092]];
  const sw = waist.map(([y, a, b]) => [y, a * slim, b * (slim < 1 ? 0.97 : 1)] as Ring);
  out.spine = new Sculpt().loft(sw, shirt, 2.4, 20);
  const chest: Ring[] = [[-0.07, 0.13, 0.092], [-0.03, 0.158, 0.113], [0.05, 0.171, 0.121, 0.003], [0.12, 0.181, 0.123, 0.004], [0.17, 0.184, 0.112], [0.2, 0.172, 0.096, -0.004], [0.225, 0.135, 0.083, -0.006], [0.248, 0.088, 0.072, -0.006], [0.266, 0.062, 0.062, -0.004]];
  const sc = chest.map(([y, a, b, z]) => [y, a * slim, b, z] as Ring);
  out.chest = new Sculpt().loft(sc, shirt, 2.4, 20)
    .loft([[0.238, 0.08, 0.076], [0.282, 0.0655, 0.067, 0.002], [0.285, 0.058, 0.06, 0.002]], shade(shirt, 0.82), 2, 16);
  if (look.vest) {
    out.spine.loft(grow(cut(sw, 0, 0.27), 1.09), HI_VIS, 2.4, 20).loft(grow(cut(sw, 0.09, 0.14), 1.115), REFLECT, 2.4, 20);
    out.chest.loft(grow(cut(sc, -0.03, 0.2), 1.06), HI_VIS, 2.4, 20).loft(grow(cut(sc, 0.0, 0.05), 1.085), REFLECT, 2.4, 20);
    for (const x of [-0.085, 0.085]) for (const f of [1, -1]) out.chest.box([x * slim, 0.125, f * 0.121], [0.04, 0.15, 0.012], REFLECT, [f * -0.09, 0, 0]);
    out.chest.box([0, 0.09, 0.133], [0.008, 0.19, 0.006], 0x5b6a10);
  } else {
    out.chest.box([0, 0.1, 0.127], [0.022, 0.24, 0.006], shade(shirt, 0.8)).box([0.075 * slim, 0.13, 0.12], [0.062, 0.062, 0.012], shade(shirt, 0.86), [-0.05, 0.12, 0]);
    out.chest.box([0.078 * slim, 0.158, 0.125], [0.008, 0.04, 0.008], 0xe8e8e8);
  }
  out.chest.box([-0.075 * slim, 0.1, look.vest ? 0.137 : 0.127], [0.05, 0.034, 0.005], 0xf4f5f6, [0, -0.1, 0]);

  // ── Legs: work trousers with knee pads, safety shoes ──
  for (const i of [0, 1] as const) {
    const s = i === 0 ? -1 : 1;
    out[`thigh${i}`] = new Sculpt().loft([[-0.475, 0.05, 0.052], [-0.44, 0.064, 0.066], [-0.33, 0.068, 0.072], [-0.18, 0.08, 0.087], [-0.06, 0.087, 0.097, -0.004], [0.02, 0.08, 0.09, -0.006], [0.06, 0.05, 0.06, -0.006]], trousers)
      .box([s * 0.072, -0.24, 0.0], [0.022, 0.15, 0.1], dark, [0, 0, s * -0.05]);
    out[`shin${i}`] = new Sculpt().loft([[-0.435, 0.058, 0.066, -0.004], [-0.4, 0.06, 0.068, -0.004], [-0.28, 0.057, 0.063, -0.008], [-0.14, 0.063, 0.071, -0.012], [-0.03, 0.062, 0.066, -0.002], [0.03, 0.055, 0.055]], trousers)
      .ball([0, -0.01, 0.038], [0.05, 0.085, 0.034], dark);
    if (look.vest) out[`shin${i}`].loft([[-0.27, 0.0595, 0.066, -0.008], [-0.268, 0.061, 0.0675, -0.008], [-0.232, 0.062, 0.068, -0.009], [-0.23, 0.06, 0.066, -0.009]], REFLECT);
    const toe = s * 0.006;
    out[`foot${i}`] = new Sculpt()
      .loft([[-0.085, 0.02, 0.02, -0.03], [-0.075, 0.036, 0.036, -0.024], [-0.03, 0.042, 0.046, -0.016], [0.03, 0.043, 0.047, -0.016, toe], [0.075, 0.046, 0.034, -0.032, toe], [0.13, 0.049, 0.027, -0.04, toe], [0.17, 0.043, 0.021, -0.045, toe], [0.19, 0.022, 0.011, -0.052, toe]], look.shoes, 2.4, 14, 'z')
      .loft([[-0.09, 0.03, 0.009, -0.069], [-0.08, 0.041, 0.011, -0.069], [0.04, 0.046, 0.011, -0.069, toe], [0.13, 0.053, 0.011, -0.069, toe], [0.178, 0.045, 0.011, -0.068, toe], [0.198, 0.024, 0.008, -0.066, toe]], RUBBER, 3.5, 12, 'z')
      .loft([[-0.02, 0.05, 0.056], [0.05, 0.046, 0.052]], look.shoes, 2, 12);
  }

  // ── Arms ──
  const sleeve = look.shortSleeves ? skin : shirt, hand = look.gloves ?? skin;
  for (const i of [0, 1] as const) {
    const s = i === 0 ? -1 : 1;
    const up: Ring[] = [[-0.315, 0.034, 0.036], [-0.285, 0.043, 0.046], [-0.2, 0.046, 0.051], [-0.1, 0.053, 0.06], [-0.03, 0.054, 0.064, 0, s * -0.006], [0.005, 0.047, 0.058, 0, s * -0.016], [0.026, 0.034, 0.044, 0, s * -0.03], [0.036, 0.016, 0.022, 0, s * -0.04]];
    out[`upperArm${i}`] = new Sculpt();
    if (look.shortSleeves) out[`upperArm${i}`].loft(up.slice(0, 5).map(([y, a, b, z, x]) => [y, a * 0.88, b * 0.88, z, x] as Ring), skin).loft([[-0.165, 0.052, 0.058], [-0.16, 0.057, 0.063], ...up.slice(3)], shirt);
    else out[`upperArm${i}`].loft(up, shirt);
    const f = new Sculpt().loft([[look.shortSleeves ? -0.265 : -0.235, 0.022, 0.028], [-0.2, 0.029, 0.034], [-0.1, 0.039, 0.044], [-0.03, 0.042, 0.045], [0.025, 0.035, 0.037]], sleeve);
    if (!look.shortSleeves) f.loft([[-0.25, 0.028, 0.034], [-0.247, 0.032, 0.0375], [-0.205, 0.034, 0.0395], [-0.2, 0.031, 0.036]], shade(shirt, 0.8));
    else if (i === 0) f.loft([[-0.245, 0.028, 0.033], [-0.225, 0.028, 0.033]], 0x23262a).box([s * 0.028, -0.235, 0], [0.01, 0.03, 0.03], 0x11151a);
    out[`forearm${i}`] = f;
    // Palm across Z, fingers slightly curled, thumb forward
    const h = new Sculpt().loft([[-0.09, 0.013, 0.039], [-0.07, 0.0165, 0.042], [-0.035, 0.0185, 0.039], [0, 0.021, 0.027], [0.02, 0.021, 0.026]], hand, 2.4, 14);
    [[-0.03, 0.062], [-0.01, 0.075], [0.011, 0.078], [0.031, 0.069]].forEach(([z, l]) =>
      h.loft([[-0.082 - l, 0.005, 0.006, z * 0.92, s * -0.022], [-0.082 - l * 0.9, 0.0075, 0.0085, z * 0.93, s * -0.018], [-0.082 - l * 0.45, 0.0085, 0.0095, z * 0.97, s * -0.005], [-0.072, 0.0095, 0.01, z]], hand, 2, 8));
    h.loft([[-0.092, 0.006, 0.007, 0.068, s * -0.012], [-0.08, 0.009, 0.01, 0.064, s * -0.01], [-0.045, 0.011, 0.012, 0.045, s * -0.004], [-0.015, 0.012, 0.014, 0.022]], hand, 2, 8);
    if (look.gloves !== undefined) h.loft([[-0.01, 0.024, 0.03], [0.0, 0.029, 0.035], [0.035, 0.031, 0.037], [0.038, 0.027, 0.033]], shade(look.gloves, 0.7), 2, 12);
    out[`hand${i}`] = h;
  }

  // ── Head ──
  const H: V3 = [0, 0.115, 0.008], R: V3 = [0.077, 0.118, 0.098];
  const jaw = (d: V3): V3 => {
    const t = Math.max(0, -d[1]), face = Math.max(0, d[2]);
    return [d[0] * (1 - 0.26 * t ** 1.4), d[1], d[2] * (1 - 0.05 * face * (1 - t)) - (d[2] < 0 ? d[2] * 0.22 * t : 0)];
  };
  const shell = (k: number): V3 => [R[0] * k, R[1] * k, R[2] * k];
  const h = new Sculpt();
  h.loft([[-0.1, 0.066, 0.066, -0.006], [-0.05, 0.057, 0.059, -0.004], [0.0, 0.054, 0.058, -0.008], [0.05, 0.054, 0.054, -0.014]], skin);
  h.ball(H, R, skin, { seg: 24, bend: jaw });
  h.ball([0, 0.104, 0.103], [0.0095, 0.024, 0.013], skin).ball([0, 0.088, 0.108], [0.0135, 0.01, 0.0125], skin);
  const lip = new THREE.Color(skin).lerp(new THREE.Color(0x9c4a45), 0.45).getHex();
  h.ball([0, 0.058, 0.0905], [0.021, 0.0042, 0.007], lip);
  for (const s of [-1, 1]) {
    h.ball([s * 0.031, 0.127, 0.0885], [0.0135, 0.0075, 0.007], 0xf2f0ec).ball([s * 0.031, 0.127, 0.0935], [0.0058, 0.0062, 0.004], 0x2c211a);
    h.box([s * 0.032, 0.1455, 0.0945], [0.032, 0.0055, 0.008], shade(look.hair, 0.8), [0, s * 0.3, s * -0.08]);
    h.ball([s * 0.0765, 0.112, -0.002], [0.009, 0.027, 0.016], skin);
  }
  // Hairline: high over the forehead, low in the neck
  const hairline = (p: V3, drop = 0) => p[1] - H[1] > THREE.MathUtils.lerp(-0.07, 0.058, THREE.MathUtils.clamp((p[2] + 0.055) / 0.11, 0, 1)) - drop;
  h.ball([0, H[1] + 0.003, H[2] - 0.004], shell(1.075), look.hair, { seg: 24, bend: jaw, keep: (p) => hairline(p) });
  if (look.hairStyle === 'long') h.loft([[-0.07, 0.05, 0.02, -0.075], [-0.03, 0.074, 0.034, -0.068], [0.05, 0.084, 0.05, -0.052], [0.13, 0.081, 0.055, -0.05], [0.18, 0.05, 0.04, -0.05]], look.hair);
  if (look.hairStyle === 'bun') h.ball([0, 0.155, -0.118], [0.04, 0.038, 0.034], look.hair).ball([0, 0.145, -0.095], [0.024, 0.022, 0.02], 0x22252a);
  if (look.beard) h.ball(H, shell(1.045), look.hair, { seg: 24, bend: jaw, keep: (p) => p[1] < THREE.MathUtils.lerp(0.115, 0.048, THREE.MathUtils.clamp((p[2] - 0.02) / 0.05, 0, 1)) && p[2] > -0.004 });
  if (look.glasses || look.helmet !== undefined) {
    for (const s of [-1, 1]) h.ball([s * 0.033, 0.126, 0.098], [0.025, 0.0145, 0.006], look.glasses ? 0x8fa5b0 : 0xa9c0cb).box([s * 0.077, 0.13, 0.045], [0.004, 0.007, 0.1], 0x24282d);
    h.box([0, 0.133, 0.103], [0.02, 0.005, 0.005], 0x24282d);
  }
  if (look.helmet !== undefined) {
    const c = look.helmet, deep = shade(c, 0.82);
    h.ball([0, 0.152, -0.002], [0.107, 0.105, 0.132], c, { seg: 26, keep: (p) => p[1] > 0.15 });
    h.loft([[0.144, 0.105, 0.13, -0.002], [0.146, 0.116, 0.146, 0.008], [0.152, 0.116, 0.146, 0.008], [0.158, 0.104, 0.13, -0.002]], deep, 2, 26);
    for (const x of [-0.032, 0, 0.032]) h.ball([x, 0.158, -0.004], [0.0085, 0.107 - Math.abs(x) * 0.14, 0.126], c, { keep: (p) => p[1] > 0.2, seg: 16 });
    if (look.vest) for (const s of [-1, 1]) h.ball([s * 0.093, 0.112, -0.002], [0.022, 0.038, 0.03], 0x2a2e33).ball([s * 0.106, 0.112, -0.002], [0.014, 0.028, 0.022], c);
  }
  out.head = h;
  return out;
}

const CACHE = new Map<string, Record<BodyPart, THREE.BufferGeometry>>();
/** Geometry of a person, shared by everyone with the same look and size. */
export function bodyGeometry(look: BodyLook, scale: number): Record<BodyPart, THREE.BufferGeometry> {
  const key = JSON.stringify([look, scale]);
  let g = CACHE.get(key);
  if (!g) {
    g = Object.fromEntries(Object.entries(bodyShapes(look)).map(([k, v]) => [k, v.build(scale)])) as Record<BodyPart, THREE.BufferGeometry>;
    CACHE.set(key, g);
  }
  return g;
}
