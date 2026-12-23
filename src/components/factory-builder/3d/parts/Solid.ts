import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Modelling kit for the component library. A part is drawn in metres, +Y up,
 * front towards +Z, and becomes at most four meshes (paint, metal, glass,
 * glow) with one colour per vertex, so hundreds of parts stay light.
 */

export type V3 = [number, number, number];
export type Axis = 'x' | 'y' | 'z';
type Kind = 'paint' | 'metal' | 'glass' | 'glow';
export type Ink = readonly [Kind, number];

const paint = (hex: number): Ink => ['paint', hex], metal = (hex: number): Ink => ['metal', hex];
export const glass = (hex: number): Ink => ['glass', hex], glow = (hex: number): Ink => ['glow', hex];
export { paint, metal };

export const INK = {
  white: paint(0xe4e7e6), light: paint(0xccd1d0), grey: paint(0x8b9399), dark: paint(0x3a3e42), black: paint(0x1b1d20),
  blue: paint(0x24527a), sky: paint(0x3d7fb5), green: paint(0x3f8a5a), yellow: paint(0xf2b300), orange: paint(0xd8641c),
  red: paint(0xc4242a), wood: paint(0xb08a5a), carton: paint(0xc4934a), concrete: paint(0xb3b4b0), rubber: paint(0x222427),
  steel: metal(0xb4bbc1), stainless: metal(0xced4d8), iron: metal(0x5f676e), chrome: metal(0xe2e6ea), brass: metal(0xc08a3e), copper: metal(0xb87345), zinc: metal(0x9aa3aa),
  glass: glass(0x9fb7c2), tint: glass(0x6d8fa3), light_on: glow(0xffffff), screen: glow(0x1d5f8f), lit: glow(0x9fd4ee), go: glow(0x36b36b), stop: glow(0xd8342c), amber: glow(0xf0a020),
} as const;

const look = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
/** Shared by every part, never disposed */
export const PART_MATS: Record<Kind, THREE.MeshStandardMaterial> = {
  paint: look({ roughness: 0.55, metalness: 0.05 }),
  metal: look({ roughness: 0.38, metalness: 0.65 }),
  glass: look({ roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }),
  glow: look({ roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.14 }),
};

/** Where a part joins the next one: place, direction pointing out, and what fits */
export interface Port { p: V3; d: V3; k: string }

const eul = (r: V3) => new THREE.Euler(r[0], r[1], r[2]);
const turn = (axis: Axis): V3 => (axis === 'x' ? [0, 0, -Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]);

/** Box with a small bevel that shades like a radius (24 vertices) */
function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const s = [w / 2, h / 2, d / 2], P: number[] = [], N: number[] = [], I: number[] = [], id: Record<string, number> = {};
  const key = (a: number, sg: number[]) => `${a}:${sg.join()}`;
  for (let a = 0; a < 3; a++) for (const f of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
    const A = (a + 1) % 3, B = (a + 2) % 3, p = [0, 0, 0], n = [0, 0, 0], sg = [0, 0, 0];
    p[a] = f * s[a]; p[A] = u * (s[A] - b); p[B] = v * (s[B] - b); n[a] = f; sg[a] = f; sg[A] = u; sg[B] = v;
    id[key(a, sg)] = P.length / 3; P.push(...p); N.push(...n);
  }
  const g = (q: number) => new THREE.Vector3(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
  const tri = (i: number, j: number, k: number, out: THREE.Vector3) => (g(j).sub(g(i)).cross(g(k).sub(g(i))).dot(out) >= 0 ? I.push(i, j, k) : I.push(i, k, j));
  const quad = (q: number[], out: THREE.Vector3) => { tri(q[0], q[1], q[2], out); tri(q[0], q[2], q[3], out); };
  for (let a = 0; a < 3; a++) {
    const A = (a + 1) % 3, B = (a + 2) % 3;
    const sg = (x: number, y: number, z: number) => { const r = [0, 0, 0]; r[a] = x; r[A] = y; r[B] = z; return r; };
    for (const f of [-1, 1]) {
      quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => id[key(a, sg(f, u, v))]), new THREE.Vector3(...(sg(f, 0, 0) as V3)));
      for (const u of [-1, 1]) quad([id[key(a, sg(f, u, -1))], id[key(a, sg(f, u, 1))], id[key(A, sg(f, u, 1))], id[key(A, sg(f, u, -1))]], new THREE.Vector3(...(sg(f, u, 0) as V3)));
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id[key(0, [x, y, z])], id[key(1, [x, y, z])], id[key(2, [x, y, z])], new THREE.Vector3(x, y, z));
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setIndex(I);
  return out;
}

export class Solid {
  private bins = new Map<Kind, THREE.BufferGeometry[]>();

  /** Any geometry; colours of its own are kept when `ink` is only a kind */
  put(ink: Ink, g: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    const geo = g.index ? g : g.clone().setIndex([...Array(g.attributes.position.count).keys()]);
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(eul(rot)).setPosition(...pos));
    const c = new THREE.Color(ink[1]), n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.bins.set(ink[0], [...(this.bins.get(ink[0]) ?? []), geo]);
    return this;
  }

  /** size [w, h, d], centre */
  box(ink: Ink, [w, h, d]: V3, pos: V3, rot?: V3, bevel = 0.01) { return this.put(ink, bevelBox(w, h, d, Math.min(bevel, Math.min(w, h, d) * 0.3)), pos, rot); }
  /** Box standing on y */
  on(ink: Ink, size: V3, x: number, y: number, z: number) { return this.box(ink, size, [x, y + size[1] / 2, z]); }
  /** Cylinder; r2 is the radius at the far end */
  cyl(ink: Ink, r: number, len: number, pos: V3, axis: Axis = 'y', r2 = r, seg = r > 0.3 ? 32 : r > 0.06 ? 22 : r > 0.02 ? 14 : 8) { return this.put(ink, new THREE.CylinderGeometry(r2, r, len, seg), pos, turn(axis)); }
  /** Lying cylinder whose axis is turned by `yaw` from Z */
  cylAt(ink: Ink, r: number, len: number, pos: V3, yaw: number) { return this.put(ink, new THREE.CylinderGeometry(r, r, len, 12).rotateX(Math.PI / 2), pos, [0, yaw, 0]); }
  /** Ring or bend; the arc starts at +X (for axis y it runs towards +Z) and may be negative */
  ring(ink: Ink, r: number, t: number, pos: V3, axis: Axis = 'y', arc = Math.PI * 2) {
    const len = Math.abs(arc), g = new THREE.TorusGeometry(r, t, t > 0.03 ? 14 : 8, Math.max(8, Math.round((len / 6.3) * (r > 0.3 ? 36 : 24))), len);
    if (arc < 0) g.rotateZ(arc);
    return this.put(ink, g, pos, axis === 'y' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0]);
  }
  ball(ink: Ink, r: number, pos: V3, squash: V3 = [1, 1, 1]) { return this.put(ink, new THREE.SphereGeometry(r, 18, 12).scale(...squash), pos); }
  /** Turned part: [radius, height] points, bottom to top */
  lathe(ink: Ink, pts: [number, number][], pos: V3, axis: Axis = 'y', seg = 32) { return this.put(ink, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), pos, turn(axis)); }
  /** Bent tube through points; `tight` follows them exactly */
  tube(ink: Ink, r: number, pts: V3[], tight = false, seg = 10) {
    const v = pts.map((p) => new THREE.Vector3(...p));
    const curve = tight ? v.slice(1).reduce((path, p, i) => { path.add(new THREE.LineCurve3(v[i], p)); return path; }, new THREE.CurvePath<THREE.Vector3>()) : new THREE.CatmullRomCurve3(v);
    if (tight) { v.slice(1).forEach((p, i) => this.bar(ink, v[i].toArray() as V3, p.toArray() as V3, r)); v.slice(1, -1).forEach((p) => this.ball(ink, r, p.toArray() as V3)); return this; }
    return this.put(ink, new THREE.TubeGeometry(curve as THREE.Curve<THREE.Vector3>, Math.max(12, pts.length * 6), r, seg));
  }
  /** Round bar between two points, or a flat one w × d */
  bar(ink: Ink, a: V3, b: V3, r: number, flat?: number) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    const mid = A.add(B).multiplyScalar(0.5).toArray() as V3, rot: V3 = [e.x, e.y, e.z];
    return flat ? this.box(ink, [r, len, flat], mid, rot) : this.put(ink, new THREE.CylinderGeometry(r, r, len, r > 0.05 ? 18 : 10), mid, rot);
  }
  /** Flat outline (x, y) pushed out along Z, centred */
  plate(ink: Ink, pts: [number, number][], depth: number, pos: V3 = [0, 0, 0], rot?: V3) { return this.put(ink, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), pos, rot); }
  /** Rolled I-section h × b, along an axis */
  beam(ink: Ink, h: number, b: number, tw: number, tf: number, len: number, pos: V3, axis: Axis) {
    const x = b / 2, y = h / 2, w = tw / 2, f = y - tf;
    const s: [number, number][] = [[-x, -y], [x, -y], [x, -f], [w, -f], [w, f], [x, f], [x, y], [-x, y], [-x, f], [-w, f], [-w, -f], [-x, -f]];
    return this.plate(ink, s, len, pos, axis === 'z' ? [0, 0, 0] : axis === 'x' ? [0, Math.PI / 2, 0] : [-Math.PI / 2, 0, 0]);
  }
  /** Hex bolts on a circle */
  bolts(ink: Ink, n: number, circle: number, r: number, len: number, pos: V3, axis: Axis) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2, u = Math.cos(a) * circle, v = Math.sin(a) * circle;
      this.cyl(ink, r, len, axis === 'x' ? [pos[0], pos[1] + u, pos[2] + v] : axis === 'y' ? [pos[0] + u, pos[1], pos[2] + v] : [pos[0] + u, pos[1] + v, pos[2]], axis, r, 6);
    }
    return this;
  }
  /** Same drawing at several places */
  each<T>(list: T[], draw: (s: this, item: T, i: number) => void) { list.forEach((v, i) => draw(this, v, i)); return this; }

  /** Takes over a finished model (people, vehicles), colours included */
  model(root: THREE.Object3D, pos: V3 = [0, 0, 0], ry = 0, scale = 1) {
    root.updateMatrixWorld(true);
    const M = new THREE.Matrix4().makeRotationY(ry).setPosition(...pos).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(root.matrixWorld.clone().invert());
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || Array.isArray(mesh.material)) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (!m.color) return;
      const kind: Kind = m.transparent ? 'glass' : m.emissiveIntensity > 0.4 && m.emissive?.getHex() ? 'glow' : m.metalness > 0.45 ? 'metal' : 'paint';
      const own = m.vertexColors ? mesh.geometry.attributes.color?.clone() : null;
      const n = mesh.geometry.attributes.position.count;
      this.put([kind, m.color.getHex()], mesh.geometry.clone());
      const g = this.bins.get(kind)!.at(-1)!;
      if (own && own.count === n) g.setAttribute('color', own);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, mesh.matrixWorld));
    });
    return this;
  }

  build(): { kind: Kind; geo: THREE.BufferGeometry }[] {
    return [...this.bins].map(([kind, list]) => {
      const geo = mergeGeometries(list, false)!;
      list.forEach((g) => g.dispose());
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      return { kind, geo };
    });
  }
}

export interface PartDef {
  id: string;
  name: string;
  cat: PartCategory;
  /** Extra words for the search */
  tags: string;
  /** Height above the floor when it is dropped (m) */
  h?: number;
  make: (s: Solid) => Port[] | void;
  /** Becomes a simulated element instead of scenery */
  sim?: { type: 'station' | 'buffer' | 'source' | 'sink'; model: string };
}

export const PART_CATEGORIES = [
  ['line', 'Simulated machines'], ['piping', 'Pipes & valves'], ['process', 'Process equipment'], ['structure', 'Structures & building'],
  ['safety', 'Safety & signs'], ['electrical', 'Electrical & control'], ['conveying', 'Conveyors'], ['storage', 'Storage & loads'],
  ['handling', 'Handling & vehicles'], ['automation', 'Robots & drives'], ['workplace', 'Workplace'], ['utilities', 'Air, heat & utilities'], ['people', 'People'],
] as const;
export type PartCategory = (typeof PART_CATEGORIES)[number][0];

export type Add = (id: string, name: string, tags: string, make: PartDef['make'], h?: number) => void;
/** Collects the parts of one category */
export function family(cat: PartCategory, fill: (add: Add) => void): PartDef[] {
  const out: PartDef[] = [];
  fill((id, name, tags, make, h) => out.push({ id: `${cat}/${id}`, name, cat, tags, make, h }));
  return out;
}
export const range = (n: number) => [...Array(n).keys()];
/** n places spread evenly over a length, centred on 0 */
export const spread = (n: number, len: number) => range(n).map((i) => (n === 1 ? 0 : -len / 2 + (i * len) / (n - 1)));
export const X: V3 = [1, 0, 0], NX: V3 = [-1, 0, 0], UP: V3 = [0, 1, 0], DOWN: V3 = [0, -1, 0], Z: V3 = [0, 0, 1], NZ: V3 = [0, 0, -1];
