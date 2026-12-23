import * as THREE from 'three';
import { Sculpt } from './HumanMesh';
import { HumanRig } from './HumanRig';

/**
 * The vehicles that carry parts during a run, at real size, facing +Z.
 * Moving parts: 'forks' (with the 'cargo') and 'mast' go up, wheels turn
 * (userData.radius) and the rear ones steer (userData.steers).
 */

const VEHICLE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
const LIGHT_MAT = new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x39b4f0, emissiveIntensity: 0.9 });
const ORANGE = 0xe08a1c, DARK = 0x2c3136, STEEL = 0x596169, BLACK = 0x17191c, WOOD = 0xa9794c;

const mesh = (s: Sculpt, name = '') => { const m = new THREE.Mesh(s.build(1), VEHICLE_MAT); m.name = name; m.castShadow = true; m.receiveShadow = true; return m; };
/** Side profile (z, y points) pushed out to width w, with bevelled edges */
const slab = (pts: [number, number][], w: number, bevel = 0.02) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  return g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
};

function wheel(g: THREE.Group, x: number, z: number, r: number, w: number, steers = false) {
  const holder = new THREE.Group(), s = new Sculpt();
  s.shape(new THREE.CylinderGeometry(r, r, w, 22), BLACK, [0, 0, 0], [0, 0, Math.PI / 2]);
  s.shape(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.012, 18), 0xd9dcde, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; s.shape(new THREE.CylinderGeometry(0.014, 0.014, w + 0.03, 6), DARK, [0, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36], [0, 0, Math.PI / 2]); }
  holder.add(mesh(s));
  holder.position.set(x, r, z);
  holder.userData.radius = r;
  holder.userData.steers = steers;
  g.add(holder);
}

/** Pallet with four boxes in the product's colour; bottom at y = 0 */
function palletLoad(color: number, w: number, d: number): Sculpt {
  const s = new Sculpt(), edge = new THREE.Color(color).multiplyScalar(0.75).getHex();
  for (const x of [-1, 0, 1]) { s.box([x * (w / 2 - 0.05), 0.055, 0], [0.09, 0.07, d], WOOD); s.box([x * (w / 2 - 0.05), 0.011, 0], [0.1, 0.02, d], WOOD); }
  for (let k = 0; k < 5; k++) s.box([0, 0.1, -d / 2 + 0.06 + (k * (d - 0.12)) / 4], [w, 0.02, 0.11], WOOD);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.box([x * w * 0.24, 0.27, z * d * 0.235], [w * 0.46, 0.31, d * 0.45], color); s.box([x * w * 0.24, 0.415, z * d * 0.235], [w * 0.475, 0.035, d * 0.465], edge); }
  return s;
}

/** Gives the load on a vehicle the colour of the part it carries now */
export function paintCargo(g: THREE.Group, color: number) {
  const cargo = g.getObjectByName('cargo') as THREE.Mesh | undefined, size = cargo?.userData.size as [number, number] | undefined;
  if (!cargo || !size || cargo.userData.color === color) return;
  cargo.geometry.dispose();
  cargo.geometry = palletLoad(color, ...size).build(1);
  cargo.userData.color = color;
}

export function buildForklift(color: number): THREE.Group {
  const g = new THREE.Group(), s = new Sculpt();
  // Counterweight and chassis, one side profile
  s.shape(slab([[-1.12, 0.3], [-1.0, 0.16], [-0.62, 0.14], [-0.5, 0.36], [-0.26, 0.36], [-0.14, 0.16], [0.16, 0.16], [0.16, 0.42], [-0.12, 0.44], [-0.2, 0.78], [-0.95, 0.82], [-1.1, 0.68]], 0.9, 0.03), ORANGE);
  s.shape(slab([[-1.13, 0.34], [-1.04, 0.2], [-0.84, 0.18], [-0.84, 0.72], [-1.1, 0.64]], 0.93, 0.03), DARK);
  s.box([0, 0.46, 0.02], [0.8, 0.03, 0.3], DARK).box([0, 0.66, 0.2], [0.76, 0.46, 0.05], ORANGE, [-0.12, 0, 0]);
  // Overhead guard
  for (const x of [-0.4, 0.4]) {
    s.box([x, 1.42, 0.16], [0.05, 1.42, 0.05], DARK, [-0.13, 0, 0]).box([x, 1.44, -0.78], [0.05, 1.3, 0.05], DARK, [0.1, 0, 0]);
    s.box([x, 2.1, -0.33], [0.05, 0.05, 0.86], DARK);
  }
  for (let k = 0; k < 6; k++) s.box([0, 2.11, -0.72 + k * 0.155], [0.8, 0.035, 0.045], DARK);
  s.shape(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 14), 0xf08a1c, [0.3, 2.17, -0.7]);
  // Seat, column, wheel, lights
  s.box([0, 0.86, -0.48], [0.44, 0.1, 0.42], BLACK).box([0, 1.12, -0.7], [0.42, 0.46, 0.09], BLACK, [-0.15, 0, 0]);
  s.shape(new THREE.CylinderGeometry(0.022, 0.028, 0.5, 10), DARK, [0, 0.98, 0.07], [-0.4, 0, 0]).shape(new THREE.TorusGeometry(0.15, 0.013, 8, 22), BLACK, [0, 1.2, -0.03], [1.15, 0, 0]);
  for (const x of [-0.33, 0.33]) s.shape(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), 0xfff3c8, [x, 1.86, 0.22], [Math.PI / 2, 0, 0]);
  // Outer mast
  for (const x of [-0.3, 0.3]) s.box([x, 1.02, 0.36], [0.07, 1.9, 0.11], STEEL);
  for (const y of [0.25, 1.94]) s.box([0, y, 0.36], [0.6, 0.07, 0.08], STEEL);
  g.add(mesh(s));
  // Inner mast and the fork carriage
  const inner = new Sculpt();
  for (const x of [-0.235, 0.235]) inner.box([x, 1.0, 0.37], [0.05, 1.82, 0.09], 0x7b848c);
  inner.box([0, 1.88, 0.37], [0.5, 0.06, 0.07], 0x7b848c).shape(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 12), 0xd4d9dd, [0, 0.98, 0.35]);
  g.add(mesh(inner, 'mast'));
  const forks = new THREE.Group(), f = new Sculpt();
  forks.name = 'forks';
  for (const y of [0.22, 0.52]) f.box([0, y, 0.45], [0.78, 0.09, 0.04], DARK);
  for (const x of [-0.36, -0.18, 0, 0.18, 0.36]) f.box([x, 0.82, 0.45], [0.025, 0.55, 0.025], DARK);
  f.box([0, 1.09, 0.45], [0.76, 0.03, 0.03], DARK);
  for (const x of [-0.21, 0.21]) f.box([x, 0.36, 0.49], [0.11, 0.46, 0.04], STEEL).shape(slab([[0.47, 0.115], [1.42, 0.115], [1.42, 0.125], [0.6, 0.15], [0.47, 0.15]], 0.11, 0.004), STEEL, [x, 0, 0]);
  forks.add(mesh(f));
  const cargo = mesh(palletLoad(color, 0.8, 0.86), 'cargo');
  cargo.position.set(0, 0.15, 0.97);
  cargo.userData = { size: [0.8, 0.86], color };
  forks.add(cargo);
  g.add(forks);
  for (const x of [-0.4, 0.4]) { wheel(g, x, 0.0, 0.24, 0.17); wheel(g, x * 0.98, -0.38 - 0.18, 0.2, 0.15, true); }
  // Driver
  const rig = new HumanRig({ shirt: 0x2c3e57, trousers: 0x33383f, skin: 0xd9a77e, hair: 0x2b1d14, hairStyle: 'short', shoes: 0x2b2622, vest: true, helmet: 0xf3f4f4, gloves: 0x5b6670, build: 0.94 });
  rig.group.remove(rig.carried);
  rig.rest();
  rig.pelvis.position.set(0, 0.55, 0);
  rig.plantFeet(0.42, 0.42);
  rig.reachTo(0, new THREE.Vector3(-0.13, 0.75, 0.42));
  rig.reachTo(1, new THREE.Vector3(0.13, 0.75, 0.42));
  rig.group.position.set(0, 0.46, -0.46);
  g.add(rig.group);
  return g;
}

export function buildAgv(color: number): THREE.Group {
  const g = new THREE.Group(), s = new Sculpt();
  s.shape(slab([[-0.56, 0.06], [0.56, 0.06], [0.6, 0.12], [0.55, 0.25], [-0.55, 0.25], [-0.6, 0.12]], 0.68, 0.02), 0xe7eaec);
  s.shape(slab([[-0.585, 0.05], [0.585, 0.05], [0.61, 0.1], [-0.61, 0.1]], 0.7, 0.01), DARK);
  for (const e of [-1, 1]) {
    s.box([0, 0.17, e * 0.585], [0.4, 0.035, 0.03], BLACK).shape(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16), BLACK, [e * 0.27, 0.27, e * 0.5]);
    s.shape(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), 0xc4161c, [e * 0.35, 0.19, 0], [0, 0, Math.PI / 2]);
  }
  g.add(mesh(s));
  for (const e of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.9), LIGHT_MAT); l.position.set(e * 0.343, 0.215, 0); g.add(l); }
  const deck = new THREE.Group(), d = new Sculpt();
  deck.name = 'forks';
  d.box([0, 0.285, 0], [0.5, 0.025, 0.84], STEEL);
  for (const x of [-0.16, 0.16]) d.box([x, 0.2, 0], [0.05, 0.16, 0.5], DARK);
  deck.add(mesh(d));
  const cargo = mesh(palletLoad(color, 0.56, 0.8), 'cargo');
  cargo.position.y = 0.298;
  cargo.userData = { size: [0.56, 0.8], color };
  deck.add(cargo);
  g.add(deck);
  for (const x of [-0.27, 0.27]) wheel(g, x, 0, 0.09, 0.05);
  return g;
}
