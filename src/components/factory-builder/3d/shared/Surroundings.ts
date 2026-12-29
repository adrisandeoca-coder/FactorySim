import * as THREE from 'three';
import { setSurface } from './SurfaceShader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HumanRig, lookFor } from './HumanRig';
import { StationWorker } from './HumanBehaviour';
import { humanMaterial } from './HumanMesh';
import { posedHuman } from './HumanPose';
import { concreteMap, claddingMap, hazardMap, boardMap } from './HallTextures';
import { buildWarehouseBay } from '../model-library/warehousing/WarehouseBay';
import { buildForklift as buildForkliftModel } from '../model-library/material-handling/Forklift';

/**
 * Building context and scenery around the simulated line, generated from
 * the layout's own bounds (Visual Components / FlexSim look):
 *
 *   always    concrete floor, cell zone with yellow boundary, dark aisle with
 *             white arrows and a green walkway, steel columns with a crane
 *             beam, clad walls with windows, gates, doors, trays and pipes
 *   scenery   pallet racks, staged pallets, a parked forklift, an office, a
 *             team board with two people, tools and waste bins. Decorative
 *             only (not simulated), so it can be switched off and is only
 *             placed where nothing simulated sits.
 *
 * 1 unit = 1 m. The camera looks from +X/+Z, so walls go on the −Z and −X
 * sides and the aisle runs along the +Z side of the line.
 */

export interface LayoutNode {
  id: string;
  type: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** Operator position: 'outside' a safety fence (loads through the gate), or 'none' (automatic cell). */
  staff?: 'outside' | 'none';
  /** Height of the machine top (m), for the operator's work height. */
  top?: number;
  /** Extra footprint (world rect), e.g. a warehouse's rack block behind its dock. */
  block?: { x0: number; x1: number; z0: number; z1: number };
  /** Truck apron outside a dock wall (world rect): the building opens there. */
  yard?: { x0: number; x1: number; z0: number; z1: number };
}

/** Pieces of [x0, x1] outside the given holes. */
function splitX(x0: number, x1: number, holes: { x0: number; x1: number }[]): [number, number][] {
  const out: [number, number][] = [];
  let x = x0;
  for (const h of [...holes].sort((a, b) => a.x0 - b.x0)) {
    if (h.x1 <= x || h.x0 >= x1) continue;
    if (h.x0 > x) out.push([x, h.x0]);
    x = Math.max(x, h.x1);
  }
  if (x < x1) out.push([x, x1]);
  return out;
}

export interface LayoutInfo {
  nodes: LayoutNode[];
  routes: THREE.Vector3[][];
  /** Places taken by library components: scenery keeps clear of them */
  taken?: Rect[];
}

export interface Rect { x0: number; x1: number; z0: number; z1: number }

const STAFFED = new Set(['station', 'assembly', 'inspection', 'disassembly', 'qcstation']);

const zoneMat = new THREE.MeshStandardMaterial({ color: 0xd3d9df, roughness: 0.95, metalness: 0 });
const yellowMat = new THREE.MeshBasicMaterial({ color: 0xe8b800 });
const aisleMat = new THREE.MeshStandardMaterial({ color: 0x5f6771, roughness: 0.9, metalness: 0 });
const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });
const columnMat = new THREE.MeshStandardMaterial({ color: 0x7d868f, roughness: 0.55, metalness: 0.3 });
const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6eaee, roughness: 0.75, metalness: 0.05 });
const wallBaseMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.8, metalness: 0.1 });
const windowMat = new THREE.MeshStandardMaterial({ color: 0xa9cbe2, roughness: 0.12, metalness: 0.2, emissive: 0xbfdcf0, emissiveIntensity: 0.35 });
const palletMat = new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.9 });
const matMat = new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.95 });           // anti-fatigue mat
const hmiMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.5, metalness: 0.4 });
const screenMat = new THREE.MeshStandardMaterial({ color: 0x2a5d8f, roughness: 0.3, emissive: 0x1d4f80, emissiveIntensity: 0.6 });
const officeMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.8 });
const cartonMat = new THREE.MeshStandardMaterial({ color: 0xc4934a, roughness: 0.95 });
const binMat = new THREE.MeshStandardMaterial({ color: 0x2f62d0, roughness: 0.6 });

const std = (color: number, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const frameMat = std(0x39424c, 0.5, 0.3);
const gateMat = std(0x3f6f99, 0.55, 0.25);
const greenMat = std(0x4f8f6b, 0.85);
const redMat = std(0xc3252b, 0.5);
const steelMat = std(0xb3bac1, 0.4, 0.6);
const airMat = std(0x3d7fb5, 0.45, 0.2);
const waterMat = std(0x4c9a62, 0.45, 0.2);
const cabinetMat = std(0xccd0d0, 0.6, 0.1);
const guardMat = std(0xffffff, 0.6);                                                        // yellow and black
const boardMat = std(0xffffff, 0.7);
const signMat = new THREE.MeshStandardMaterial({ color: 0x1f9d57, roughness: 0.5, emissive: 0x1f9d57, emissiveIntensity: 0.35 });
const leafMat = std(0x47753f, 0.85);
const yellowPaint = std(0xf0b400, 0.55);
const tapeMat = std(0xd9c39a, 0.5);

for (const m of [zoneMat, aisleMat, greenMat]) setSurface(m, 'concrete');
setSurface(cabinetMat, 'sheet');
setSurface(leafMat, 'plastic');
setSurface(humanMaterial, 'skin');

/** Daylight falling in through the windows: hazy sheets that fade towards the floor */
const shaftMat = new THREE.MeshBasicMaterial({
  color: 0xfff3d8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
});

function shaftMap(): THREE.Texture | null {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  if (!x) return null;
  const px = x.createImageData(128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const u = i / 127, v = j / 127; // v: 0 at the window, 1 on the floor
    const edge = Math.min(1, Math.min(u, 1 - u) * 5);
    const pane = 0.75 + 0.25 * Math.cos(u * Math.PI * 6); // shade of the window bars
    const k = edge * edge * (3 - 2 * edge) * Math.pow(1 - v, 1.3) * pane * Math.min(1, v * 12);
    px.data.set([255, 255, 255, Math.round(255 * k)], (j * 128 + i) * 4);
  }
  x.putImageData(px, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** One window's light, from the glass down to the floor inside. */
function shaft(g: THREE.Group, c: number) {
  const reach = 5.2, y0 = 4.1;
  for (const drop of [0, 0.75, 1.5]) {
    const top = y0 - drop, out = reach * (top / y0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, Math.hypot(top, out)), shaftMat);
    m.rotation.x = -Math.atan2(out, top);
    m.position.set(c, top / 2 + 0.02, 0.12 + out / 2);
    g.add(m);
  }
}

/** Drawings that need a canvas are made on first use (there is none in tests). */
let dressed = false;
function dressMaterials() {
  if (dressed) return;
  dressed = true;
  const set = (m: THREE.MeshStandardMaterial, map: THREE.Texture | null, metres: number) => {
    if (!map) return;
    m.map = map;
    m.userData.metres = metres; // one repeat of the drawing, see mergeStatic
    m.needsUpdate = true;
  };
  set(zoneMat, concreteMap(), 6);
  set(aisleMat, concreteMap(), 6);
  set(wallMat, claddingMap(), 2);
  set(guardMat, hazardMap(), 0.4);
  set(boardMat, boardMap(), 0);
  shaftMat.map = shaftMap();
  shaftMat.needsUpdate = true;
}

/** Materials shared across rebuilds (never disposed). */
export const SURROUNDINGS_SHARED_MATS: THREE.Material[] = [
  zoneMat, yellowMat, aisleMat, whiteMat, columnMat, wallMat, wallBaseMat, windowMat, palletMat, cartonMat,
  matMat, hmiMat, screenMat, officeMat, frameMat, gateMat, greenMat, redMat, steelMat, airMat, waterMat,
  cabinetMat, guardMat, boardMat, signMat, leafMat, binMat, yellowPaint, tapeMat, humanMaterial, shaftMat,
];

function slab(w: number, d: number, mat: THREE.Material, x: number, y: number, z: number, h = 0.004) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function overlaps(a: Rect, b: Rect) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
}

/** Bounds of nodes and conveyors, plus rectangles that scenery must avoid. */
function occupancy(info: LayoutInfo) {
  const rects: Rect[] = [];
  for (const n of info.nodes) {
    rects.push({ x0: n.x - n.hx - 0.4, x1: n.x + n.hx + 0.4, z0: n.z - n.hz - 0.4, z1: n.z + n.hz + 0.4 });
  }
  for (const n of info.nodes) {
    if (n.block) rects.push({ x0: n.block.x0 - 0.5, x1: n.block.x1 + 0.5, z0: n.block.z0 - 0.5, z1: n.block.z1 + 0.5 });
  }
  for (const r of info.routes) {
    for (let i = 1; i < r.length; i++) {
      const a = r[i - 1], b = r[i];
      rects.push({ x0: Math.min(a.x, b.x) - 0.6, x1: Math.max(a.x, b.x) + 0.6, z0: Math.min(a.z, b.z) - 0.6, z1: Math.max(a.z, b.z) + 0.6 });
    }
  }
  const b: Rect = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const r of rects) {
    b.x0 = Math.min(b.x0, r.x0); b.x1 = Math.max(b.x1, r.x1);
    b.z0 = Math.min(b.z0, r.z0); b.z1 = Math.max(b.z1, r.z1);
  }
  return { rects, bounds: b };
}

/** White floor arrow (shaft + head) pointing along +X before rotation. */
function floorArrow(x: number, z: number, dir: 1 | -1) {
  const g = new THREE.Group();
  g.add(slab(0.9, 0.16, whiteMat, -0.15, 0.006, 0));
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.32, 3), whiteMat);
  head.rotation.x = -Math.PI / 2;
  head.position.set(0.38, 0.007, 0);
  g.add(head);
  g.position.set(x, 0, z);
  g.rotation.y = dir > 0 ? 0 : Math.PI;
  return g;
}

const bx = (g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  g.add(o);
  return o;
};
const rod = (g: THREE.Group, m: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y', seg = 12, r2 = r) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), m);
  o.position.set(x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2;
  if (axis === 'z') o.rotation.x = Math.PI / 2;
  g.add(o);
  return o;
};

/** Steel H-column with base plate, stiffeners, bracket for the crane beam and an impact guard. */
function column(x: number, z: number, h: number) {
  const g = new THREE.Group();
  for (const f of [-1, 1]) bx(g, columnMat, 0.3, h, 0.022, 0, h / 2, f * 0.15);
  bx(g, columnMat, 0.018, h, 0.29, 0, h / 2, 0);
  bx(g, columnMat, 0.5, 0.03, 0.5, 0, 0.015, 0);
  for (const y of [1.8, 3.6, 5.2]) bx(g, columnMat, 0.27, 0.014, 0.28, 0, y, 0);
  bx(g, columnMat, 0.2, 0.26, 0.45, 0, 5.02, 0.36);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(g, steelMat, 0.018, 0.05, sx * 0.2, 0.05, sz * 0.2, 'y', 6);
  // Guard: striped boards around the foot
  for (const f of [-1, 1]) { bx(g, guardMat, 0.46, 0.9, 0.03, 0, 0.5, f * 0.215); bx(g, guardMat, 0.03, 0.9, 0.4, f * 0.215, 0.5, 0); }
  g.position.set(x, 0, z);
  return g;
}

/**
 * Wall run along X (or Z when alongZ), clad, with a window band between the
 * given gates and doors. Gates and doors are at a distance along the wall.
 */
function wall(x0: number, x1: number, z: number, h: number, alongZ = false, gates: number[] = [], doors: number[] = []) {
  const g = new THREE.Group();
  const len = Math.abs(x1 - x0), mid = (x0 + x1) / 2, L0 = -len / 2;
  const GW = 4, GH = 4.2;
  bx(g, wallMat, len, h - 1.0, 0.16, 0, 1.0 + (h - 1.0) / 2, 0);
  bx(g, wallBaseMat, len, 1.0, 0.22, 0, 0.5, 0);
  bx(g, frameMat, len, 0.05, 0.25, 0, 1.02, 0);
  bx(g, frameMat, len + 0.1, 0.12, 0.34, 0, h + 0.04, 0);                                     // coping
  // Windows in groups of two, 2.6–4.2 m, clear of gates and columns
  for (let u = L0 + 1.2; u + 3.6 < -L0; u += 5) {
    const c = u + 1.8;
    if (gates.some((q) => Math.abs(q - c) < GW / 2 + 2.1)) continue;
    bx(g, windowMat, 3.5, 1.5, 0.05, c, 3.4, 0.07);
    for (const y of [2.62, 3.4, 4.18]) bx(g, frameMat, 3.6, 0.06, 0.07, c, y, 0.09);
    for (const dx of [-1.77, -0.6, 0.6, 1.77]) bx(g, frameMat, 0.06, 1.6, 0.07, c + dx, 3.4, 0.09);
    bx(g, steelMat, 3.7, 0.03, 0.16, c, 2.57, 0.13);
    shaft(g, c);
  }
  for (const c of gates) {
    bx(g, gateMat, GW, GH, 0.08, c, GH / 2, 0.12);
    for (let y = 0.35; y < GH; y += 0.35) bx(g, frameMat, GW, 0.018, 0.012, c, y, 0.163);
    for (let k = 0; k < 4; k++) bx(g, windowMat, 0.62, 0.24, 0.02, c - 1.35 + k * 0.9, 1.75, 0.166);
    for (const e of [-1, 1]) {
      bx(g, frameMat, 0.16, GH + 0.25, 0.16, c + e * (GW / 2 + 0.08), (GH + 0.25) / 2, 0.14);
      const post = c + e * (GW / 2 + 0.28);
      rod(g, yellowPaint, 0.075, 1.1, post, 0.55, 0.55, 'y', 14);
      for (const y of [0.45, 0.8]) rod(g, hmiMat, 0.077, 0.12, post, y, 0.55, 'y', 14);
    }
    bx(g, frameMat, GW + 0.32, 0.4, 0.4, c, GH + 0.2, 0.24);
    bx(g, cabinetMat, 0.24, 0.36, 0.12, c + GW / 2 + 0.45, 1.4, 0.17);
    rod(g, redMat, 0.035, 0.04, c + GW / 2 + 0.45, 1.45, 0.24, 'z', 12);
  }
  for (const c of doors) {
    bx(g, frameMat, 1.1, 2.2, 0.08, c, 1.1, 0.12);
    bx(g, cabinetMat, 0.96, 2.08, 0.06, c, 1.06, 0.145);
    bx(g, windowMat, 0.3, 0.6, 0.02, c + 0.18, 1.55, 0.176);
    bx(g, steelMat, 0.7, 0.05, 0.05, c, 1.02, 0.2);
    bx(g, signMat, 0.62, 0.24, 0.05, c, 2.45, 0.14);
    // Extinguisher with its sign
    rod(g, redMat, 0.075, 0.5, c + 0.95, 1.05, 0.24, 'y', 16);
    rod(g, hmiMat, 0.03, 0.12, c + 0.95, 1.35, 0.24, 'y', 10);
    bx(g, redMat, 0.24, 0.24, 0.015, c + 0.95, 1.85, 0.13);
  }
  if (alongZ) { g.rotation.y = Math.PI / 2; g.position.set(z, 0, mid); }
  else g.position.set(mid, 0, z);
  return g;
}

/** Cable tray, compressed air and water along a wall, with drops to the floor. */
function services(x0: number, x1: number, z: number) {
  const g = new THREE.Group();
  const len = x1 - x0, mid = (x0 + x1) / 2;
  for (const d of [0, 0.32]) bx(g, steelMat, len, 0.08, 0.015, mid, 4.75, z + 0.14 + d);
  bx(g, steelMat, len, 0.012, 0.32, mid, 4.715, z + 0.3);
  for (const [k, d] of [0.2, 0.26, 0.33, 0.39].entries()) rod(g, k % 2 ? hmiMat : frameMat, 0.022, len, mid, 4.745, z + d, 'x', 6);
  rod(g, airMat, 0.05, len, mid, 4.45, z + 0.24, 'x', 12);
  rod(g, waterMat, 0.04, len, mid, 4.45, z + 0.4, 'x', 12);
  for (let x = x0 + 0.6; x < x1; x += 2.5) { bx(g, frameMat, 0.04, 0.04, 0.42, x, 4.38, z + 0.24); bx(g, frameMat, 0.04, 0.4, 0.04, x, 4.56, z + 0.1); }
  for (let x = x0 + 4.4; x < x1 - 1; x += 10) {
    rod(g, airMat, 0.03, 3.2, x, 2.85, z + 0.24, 'y', 10);
    bx(g, steelMat, 0.14, 0.24, 0.12, x, 1.35, z + 0.24);
    rod(g, steelMat, 0.035, 0.12, x, 1.18, z + 0.24, 'y', 12);
  }
  return g;
}

/** Row of control cabinets */
function cabinets(x: number, z: number, n: number) {
  const g = new THREE.Group();
  bx(g, frameMat, n * 0.8, 0.1, 0.5, 0, 0.05, 0);
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * 0.8;
    bx(g, cabinetMat, 0.785, 2.0, 0.5, cx, 1.1, 0);
    bx(g, frameMat, 0.03, 0.2, 0.03, cx + 0.31, 1.15, 0.265);
    for (let k = 0; k < 4; k++) bx(g, frameMat, 0.3, 0.012, 0.01, cx, 0.35 + k * 0.05, 0.252);
    if (i === 0) { bx(g, screenMat, 0.3, 0.2, 0.012, cx, 1.55, 0.254); rod(g, redMat, 0.03, 0.03, cx - 0.1, 1.33, 0.265, 'z', 10); }
    else bx(g, yellowPaint, 0.12, 0.1, 0.004, cx, 1.6, 0.252);
  }
  g.position.set(x, 0, z);
  return g;
}

/** EUR pallet: three runners, blocks and five deck boards */
function pallet(g: THREE.Group, y = 0) {
  for (const z of [-0.35, 0, 0.35]) { bx(g, palletMat, 1.2, 0.022, 0.1, 0, y + 0.011, z); for (const x of [-0.53, 0, 0.53]) bx(g, palletMat, 0.14, 0.078, 0.1, x, y + 0.061, z); }
  for (const x of [-0.53, 0, 0.53]) bx(g, palletMat, 0.14, 0.022, 0.8, x, y + 0.111, 0);
  for (const z of [-0.33, -0.165, 0, 0.165, 0.33]) bx(g, palletMat, 1.2, 0.022, 0.13, 0, y + 0.133, z);
}

/** Pallet with a stack of cartons (staged material) in a marked bay. */
function stagedPallet(x: number, z: number, layers: number) {
  const g = new THREE.Group();
  pallet(g);
  for (let l = 0; l < layers; l++) {
    for (const dx of [-0.295, 0.295]) for (const dz of [-0.195, 0.195]) {
      const y = 0.144 + 0.15 + l * 0.302;
      bx(g, cartonMat, 0.58, 0.295, 0.38, dx, y, dz);
      bx(g, tapeMat, 0.582, 0.297, 0.05, dx, y, dz);
      bx(g, whiteMat, 0.12, 0.08, 0.002, dx + 0.15, y - 0.03, dz + 0.191);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.add(slab(0.25, 0.05, yellowMat, sx * 0.6, 0.006, sz * 0.5)); g.add(slab(0.05, 0.25, yellowMat, sx * 0.7, 0.006, sz * 0.4)); }
  g.position.set(x, 0, z);
  return g;
}

/** Operator position: black anti-fatigue mat + HMI screen on a swing arm, facing the machine. */
function workstation(x: number, z: number, faceX: number, faceZ: number) {
  const g = new THREE.Group();
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.8), matMat);
  mat.position.y = 0.006;
  g.add(mat);
  // Arm post at the machine side of the mat, screen turned toward the operator
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), hmiMat);
  post.position.set(0.5, 0.675, 0.32);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), hmiMat);
  arm.position.set(0.5, 1.33, 0.12);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.05), hmiMat);
  head.position.set(0.42, 1.42, -0.1);
  head.rotation.x = -0.25;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.27, 0.01), screenMat);
  screen.position.set(0.42, 1.42, -0.128);
  screen.rotation.x = -0.25;
  g.add(post, arm, head, screen);
  // Parts bin on a stand at the operator's left
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 0.04), hmiMat);
  stand.position.set(-0.55, 0.425, 0.3);
  const bin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.24), binMat);
  bin.position.set(-0.55, 0.93, 0.3);
  bin.castShadow = true;
  g.add(stand, bin);
  g.position.set(x, 0, z);
  // Local +Z points to the machine
  g.rotation.y = Math.atan2(faceX - x, faceZ - z);
  return g;
}

/** Shop-floor office: plinth, posts, glazed front and side, flat roof with an air unit. */
function office(x: number, z: number, w: number, d: number) {
  const g = new THREE.Group();
  const H = 2.9;
  bx(g, officeMat, w, 0.95, d, 0, 0.475, 0);
  bx(g, officeMat, w, 0.55, d, 0, H - 0.275, 0);
  bx(g, frameMat, w + 0.3, 0.12, d + 0.3, 0, H + 0.06, 0);
  bx(g, windowMat, w - 0.1, 1.4, d - 0.1, 0, 1.65, 0);
  for (let k = 0; k <= 4; k++) bx(g, frameMat, 0.07, 1.42, 0.07, -w / 2 + 0.03 + (k * (w - 0.06)) / 4, 1.65, d / 2 - 0.03);
  for (let k = 0; k <= 3; k++) bx(g, frameMat, 0.07, 1.42, 0.07, w / 2 - 0.03, 1.65, -d / 2 + 0.03 + (k * (d - 0.06)) / 3);
  bx(g, frameMat, 1.02, 2.15, 0.05, w * 0.3, 1.075, d / 2 + 0.01);
  bx(g, gateMat, 0.9, 2.05, 0.05, w * 0.3, 1.03, d / 2 + 0.025);
  bx(g, steelMat, 0.12, 0.03, 0.05, w * 0.3 - 0.35, 1.02, d / 2 + 0.07);
  bx(g, cabinetMat, 1.1, 0.5, 0.8, -w * 0.25, H + 0.37, -d * 0.15);
  rod(g, hmiMat, 0.28, 0.02, -w * 0.25, H + 0.63, -d * 0.15, 'y', 24);
  g.position.set(x, 0, z);
  return g;
}

/** Team board on wheels with a morning meeting: two people, one pointing. */
function teamBoard(x: number, z: number) {
  const g = new THREE.Group();
  bx(g, frameMat, 2.5, 1.35, 0.04, 0, 1.45, 0);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.25), boardMat);
  face.position.set(0, 1.45, 0.022);
  g.add(face);
  for (const e of [-1, 1]) { bx(g, steelMat, 0.05, 1.95, 0.05, e * 1.22, 1.05, -0.03); bx(g, steelMat, 0.05, 0.05, 0.7, e * 1.22, 0.1, 0); for (const f of [-1, 1]) rod(g, hmiMat, 0.05, 0.03, e * 1.22, 0.05, f * 0.32, 'x', 12); }
  const lead = posedHuman({ shirt: 0xe4e8ec, trousers: 0x2c3442, skin: 0xe8c3a0, hair: 0x6b4423, hairStyle: 'bun', shoes: 0x2b2622, vest: true, build: 0.95 }, { left: [-0.42, 1.42, 0.42], look: [0.7, 1.5, 0.4], stepL: 0.05 }).group;
  lead.position.set(0.55, 0, 0.75); lead.rotation.y = Math.PI * 0.86;
  const other = posedHuman({ shirt: 0x34495f, trousers: 0x4a5057, skin: 0x8d5a3b, hair: 0x15100c, hairStyle: 'short', shoes: 0x2b2622, glasses: true, beard: true, build: 1.0 }, { left: [-0.12, 1.12, 0.24], right: [0.13, 1.1, 0.24], look: [0.2, 1.45, 1] }).group;
  other.position.set(-0.55, 0, 1.15); other.rotation.y = Math.PI * 1.03;
  g.add(lead, other);
  g.position.set(x, 0, z);
  return g;
}

/** Tool trolley, sorted waste bins and a plant: the small things of a kept shop floor. */
function toolTrolley(x: number, z: number) {
  const g = new THREE.Group();
  bx(g, gateMat, 0.75, 0.75, 0.48, 0, 0.55, 0);
  for (let k = 0; k < 5; k++) { bx(g, airMat, 0.69, 0.12, 0.02, 0, 0.28 + k * 0.138, 0.245); bx(g, steelMat, 0.5, 0.015, 0.02, 0, 0.32 + k * 0.138, 0.262); }
  bx(g, hmiMat, 0.77, 0.03, 0.5, 0, 0.94, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(g, hmiMat, 0.06, 0.04, sx * 0.3, 0.06, sz * 0.18, 'x', 14);
  rod(g, steelMat, 0.013, 0.5, 0.42, 0.88, 0, 'z', 8);
  bx(g, steelMat, 0.2, 0.02, 0.03, -0.15, 0.965, 0.05, 0, 0.5); bx(g, redMat, 0.12, 0.03, 0.035, 0.12, 0.97, -0.05, 0, -0.3);
  g.position.set(x, 0, z);
  return g;
}
function wasteBins(x: number, z: number) {
  const g = new THREE.Group();
  [airMat, waterMat, yellowPaint].forEach((lid, k) => {
    const cx = (k - 1) * 0.62;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.85, 4, 1).rotateY(Math.PI / 4), frameMat);
    body.scale.z = 1.1; body.position.set(cx, 0.52, 0); g.add(body);
    bx(g, lid, 0.56, 0.06, 0.62, cx, 0.98, 0.01, 0.06); bx(g, lid, 0.24, 0.24, 0.01, cx, 0.62, 0.285, -0.08);
    for (const e of [-1, 1]) rod(g, hmiMat, 0.09, 0.04, cx + e * 0.21, 0.09, -0.24, 'x', 14);
  });
  g.position.set(x, 0, z);
  return g;
}
function plant(x: number, z: number) {
  const g = new THREE.Group();
  rod(g, officeMat, 0.18, 0.42, 0, 0.21, 0, 'y', 18, 0.24);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4, t = 0.25 + (k % 4) * 0.13;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.5, 7, 5), leafMat);
    leaf.scale.set(0.12, 0.62, 0.03);
    leaf.position.set(Math.cos(a) * t * 0.42, 0.72 + (k % 3) * 0.1, Math.sin(a) * t * 0.42);
    leaf.rotation.set(Math.sin(a) * t, -a, -Math.cos(a) * t, 'YXZ');
    g.add(leaf);
  }
  g.position.set(x, 0, z);
  return g;
}

/**
 * Operator at a staffed machine: an articulated person on the mat, facing the
 * machine, whose work cycle follows the station's state (see HumanBehaviour).
 * Work point = the machine's edge in front of the mat, at bench height or the
 * machine's top, whichever is lower; bin and HMI match the workstation.
 */
function worker(x: number, z: number, n: LayoutNode, k: number) {
  const rig = new HumanRig(lookFor(k));
  const g = rig.group;
  g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(n.x - x, n.z - z);
  g.updateMatrixWorld(true);
  // Distance from the mat centre to the machine edge along the facing direction
  const dx = n.x - x, dz = n.z - z;
  const dist = Math.hypot(dx, dz);
  const edge = Math.abs(dx) > Math.abs(dz) ? dist - n.hx : dist - n.hz;
  const workY = Math.min(1.05, Math.max(0.8, (n.top ?? 1.0) * 0.9));
  const at = (lx: number, ly: number, lz: number) => g.localToWorld(new THREE.Vector3(lx, ly, lz));
  // Bin and HMI belong to the mat; the person steps up to ~0.3 m from the machine edge
  const bin = at(-0.55, 0.98, 0.3), hmi = at(0.42, 1.38, -0.05);
  const step = Math.max(0, Math.min(0.35, edge - 0.3));
  g.position.add(new THREE.Vector3(dx / dist, 0, dz / dist).multiplyScalar(step));
  g.updateMatrixWorld(true);
  const sw = new StationWorker(rig, {
    // Outside a fence the work is at the loading station on the fence line
    part: at(0, workY, n.staff === 'outside' ? 0.5 : Math.max(0.35, edge - step + 0.2)),
    bin, hmi,
  }, 6 + (k % 3));
  g.userData.worker = sw;
  g.userData.stationId = n.id;
  return g;
}

export function buildSurroundings(info: LayoutInfo, opts: { scenery: boolean }): THREE.Group {
  const root = new THREE.Group();
  root.name = '_surroundings';
  if (info.nodes.length === 0) return root;
  dressMaterials();
  const { rects, bounds } = occupancy(info);
  const M = 2.0; // margin around the cell
  const cx0 = bounds.x0 - M, cx1 = bounds.x1 + M;
  const cz0 = bounds.z0 - M, cz1 = bounds.z1 + M;
  const W = cx1 - cx0, D = cz1 - cz0;
  // Dock yards: the front boundary, aisle and wall stop there, trucks come in from outside
  const yards = info.nodes.flatMap((n) => (n.yard ? [n.yard] : []));
  const holes = yards.map((y) => ({ x0: y.x0, x1: y.x1 }));
  for (const y of yards) rects.push({ ...y });

  // ── Cell zone + yellow boundary ──
  root.add(slab(W, D, zoneMat, (cx0 + cx1) / 2, 0.002, (cz0 + cz1) / 2));
  const t = 0.1;
  root.add(slab(W, t, yellowMat, (cx0 + cx1) / 2, 0.005, cz0));
  for (const [a, b] of splitX(cx0, cx1, holes)) root.add(slab(b - a, t, yellowMat, (a + b) / 2, 0.005, cz1));
  root.add(slab(t, D, yellowMat, cx0, 0.005, (cz0 + cz1) / 2));
  root.add(slab(t, D, yellowMat, cx1, 0.005, (cz0 + cz1) / 2));

  // ── Aisle along +Z with arrows both ways (two-way traffic) ──
  const aW = 3.2, az = cz1 + 0.4 + aW / 2;
  const ax0 = cx0 - 4, ax1 = cx1 + 4;
  const inYard = (x0: number, x1: number) => holes.some((h) => x0 < h.x1 && x1 > h.x0);
  for (const [a, b] of splitX(ax0, ax1, holes)) root.add(slab(b - a, aW, aisleMat, (a + b) / 2, 0.003, az));
  for (const edge of [az - aW / 2 + 0.1, az + aW / 2 - 0.1]) {
    for (let x = ax0 + 0.5; x < ax1 - 0.5; x += 1.2) if (!inYard(x, x + 0.7)) root.add(slab(0.7, 0.08, whiteMat, x + 0.35, 0.006, edge));
  }
  for (let x = ax0 + 3; x < ax1 - 2; x += 6) {
    if (!inYard(x - 0.6, x + 0.6)) root.add(floorArrow(x, az - aW / 4, 1));
    if (!inYard(x + 2.4, x + 3.6)) root.add(floorArrow(x + 3, az + aW / 4, -1));
  }

  // Green walkway between the cell and the aisle side, with a zebra crossing to the far side
  const gz = az + aW / 2 + 0.95;
  for (const [a, b] of splitX(ax0, ax1, holes)) {
    root.add(slab(b - a, 1.2, greenMat, (a + b) / 2, 0.003, gz));
    for (const e of [-0.6, 0.6]) root.add(slab(b - a, 0.07, whiteMat, (a + b) / 2, 0.006, gz + e));
  }
  const zx = cx0 + W * 0.36;
  if (!inYard(zx - 1.5, zx + 1.5)) for (let k = 0; k < 6; k++) root.add(slab(1.8, 0.28, whiteMat, zx, 0.0065, az - aW / 2 + 0.38 + k * 0.49));

  // ── Walls on the far sides (camera looks from +X/+Z) ──
  const wz = cz0 - 3.5, wx = cx0 - 4.5, wh = 6;
  const backLen = ax1 - wx, sideLen = az + aW / 2 + 2 - wz;
  const mx = (wx + ax1) / 2, colX: number[] = [];
  for (let x = Math.ceil((wx + 1) / 10) * 10; x < ax1; x += 10) colX.push(x);
  // Gate and door near the outbound end, not behind a column; the side wall has its gate where the aisle ends
  const clear = (x: number, half: number) => { const c = colX.find((q) => Math.abs(q - x) < half); return c === undefined ? x : c - half; };
  const gateX = clear(ax1 - 3.6, 2.9), doorX = clear(gateX - 3.9, 1.6), big = backLen > 16;
  root.add(wall(wx, ax1, wz, wh, false, big ? [gateX - mx] : [], big ? [doorX - mx] : []));
  root.add(wall(wz, az + aW / 2 + 2, wx, wh, true, [-(az - (wz + sideLen / 2))], []));
  root.add(services(wx + 0.3, ax1 - 0.2, wz));
  // Front and right walls cut away to 1 m, so the inside stays visible (as in layout tools)
  const fz = az + aW / 2 + 2, fx = ax1;
  for (const [a, b] of splitX(wx, fx, holes)) {
    const lowFront = new THREE.Mesh(new THREE.BoxGeometry(b - a, 1.0, 0.2), wallBaseMat);
    lowFront.position.set((a + b) / 2, 0.5, fz);
    root.add(lowFront);
  }
  const lowSide = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.0, fz - wz), wallBaseMat);
  lowSide.position.set(fx, 0.5, (wz + fz) / 2);
  root.add(lowSide);

  // ── Columns on a 10 m grid: one row in front of the back wall, one along the aisle's far edge ──
  const colH = 6.5;
  for (const x of colX) {
    root.add(column(x, wz + 0.75, colH)); // back row only: a front row would hide the line
    rects.push({ x0: x - 0.4, x1: x + 0.4, z0: wz, z1: wz + 1.1 });
  }
  { // Crane beam on the column brackets
    const beam = new THREE.Group(), len = ax1 - wx - 0.4, m = (wx + ax1) / 2, bz = wz + 1.15;
    for (const y of [5.17, 5.55]) bx(beam, yellowPaint, len, 0.025, 0.22, m, y, bz);
    bx(beam, yellowPaint, len, 0.38, 0.018, m, 5.36, bz);
    bx(beam, steelMat, len, 0.05, 0.06, m, 5.59, bz);
    root.add(beam);
  }

  // ── Operator positions at staffed machines: mat + HMI (equipment, always shown) ──
  const workSpots: { x: number; z: number; n: LayoutNode }[] = [];
  for (const n of info.nodes) {
    if (!STAFFED.has(n.type) || n.block || n.staff === 'none') continue;
    // Fenced machines: the mat goes outside the fence (fence = footprint + 0.5 m)
    const off = n.staff === 'outside' ? 1.2 : 0.6;
    const cands: [number, number][] = [
      [n.x, n.z + n.hz + off], [n.x + n.hx + off, n.z], [n.x - n.hx - off, n.z], [n.x, n.z - n.hz - off],
    ];
    for (const [x, z] of cands) {
      const r = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.45, z1: z + 0.45 };
      const onConveyor = rects.some((o, i) => i >= info.nodes.length && overlaps(r, o));
      const inNode = info.nodes.some((o) => Math.abs(x - o.x) < o.hx + 0.1 && Math.abs(z - o.z) < o.hz + 0.1);
      if (onConveyor || inNode) continue;
      root.add(workstation(x, z, n.x, n.z));
      rects.push(r);
      workSpots.push({ x, z, n });
      break;
    }
  }
  // Operators on the mats (equipment, always shown), animated by the 3D view from station states
  const workers: THREE.Group[] = [];
  workSpots.forEach((w, k) => {
    const wg = worker(w.x, w.z, w.n, k);
    root.add(wg);
    workers.push(wg);
  });

  rects.push(...(info.taken ?? []));
  if (opts.scenery) {
    const free = (r: Rect) => !rects.some((o) => overlaps(r, o));
    const place = (r: Rect) => { rects.push(r); };

    // Keep the back gate and door clear
    if (big) rects.push({ x0: doorX - 0.9, x1: ax1, z0: wz, z1: wz + 1.8 });

    // Pallet racks against the back wall, starting at the infeed end
    const rackZ = wz + 1.95;
    let racks = 0;
    for (let x = wx + 2; x < cx1 && racks < 4; x += 3.0) {
      const r = { x0: x - 1.4, x1: x + 1.4, z0: rackZ - 0.9, z1: rackZ + 0.9 };
      if (!free(r)) continue;
      const rack = buildWarehouseBay();
      rack.scale.setScalar(1.6);
      rack.position.set(x, 0, rackZ);
      root.add(rack); place(r); racks++;
    }

    // Staged pallets beside sources (raw material) and sinks (finished goods)
    for (const n of info.nodes) {
      if (n.type !== 'source' && n.type !== 'sink') continue;
      const spots = [[0, -(n.hz + 1.4)], [1.4, -(n.hz + 1.4)], [0, n.hz + 1.4], [-1.4, -(n.hz + 1.4)]];
      let placed = 0;
      for (const [dx, dz] of spots) {
        const x = n.x + dx, z = n.z + dz;
        const r = { x0: x - 0.7, x1: x + 0.7, z0: z - 0.5, z1: z + 0.5 };
        if (!free(r)) continue;
        root.add(stagedPallet(x, z, 1 + (placed % 3)));
        place(r);
        if (++placed >= 2) break;
      }
    }

    // A parked forklift in the aisle near the outbound end
    {
      const fx = cx1 - 2, fz = az - aW / 4;
      const fl = buildForkliftModel();
      fl.scale.setScalar(1.25);
      fl.position.set(fx, 0, fz);
      fl.rotation.y = -Math.PI / 2;
      root.add(fl);
    }


    // Office block in the back-left corner when the floor there is free
    {
      const ow = 6, od = 4;
      const ox = wx + 0.4 + ow / 2, oz = wz + 0.4 + od / 2;
      const r = { x0: ox - ow / 2, x1: ox + ow / 2, z0: oz - od / 2, z1: oz + od / 2 };
      if (free(r)) { root.add(office(ox, oz, ow, od)); place(r); }
    }

    // Cabinets, tools, bins, a team board and plants in the free strip behind the line
    const strip = (w: number, d: number, make: (x: number, z: number) => THREE.Group, zc = wz + 1.35, from = wx + 1, to = ax1 - 1) => {
      for (let x = from + w / 2; x + w / 2 < to; x += 0.4) {
        const r = { x0: x - w / 2 - 0.25, x1: x + w / 2 + 0.25, z0: zc - d / 2, z1: zc + d / 2 };
        if (!free(r)) continue;
        root.add(make(x, zc)); place(r);
        return;
      }
    };
    strip(2.4, 0.6, (x, z) => cabinets(x, z, 3));
    strip(2.6, 2.0, teamBoard, wz + 1.9);
    strip(1.9, 0.7, wasteBins);
    strip(0.8, 0.6, toolTrolley);
    strip(0.6, 0.6, plant);
  }

  // People move: keep them out of the static merge (and their shared geometry out of its dispose)
  workers.forEach((w) => root.remove(w));
  const out = mergeStatic(root);
  workers.forEach((w) => out.add(w));
  out.userData.workers = workers;
  return out;
}

const NO_SHADOW = new Set<THREE.Material>([zoneMat, yellowMat, aisleMat, whiteMat, greenMat, boardMat, shaftMat]);

/**
 * Everything here is static, so bake it into one mesh per material: a few
 * dozen draw calls instead of several thousand (racks and people are built
 * from many small parts).
 */
function mergeStatic(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const mat = mesh.material as THREE.MeshStandardMaterial;
    for (const name of Object.keys(g.attributes)) {
      if (name === 'position' || name === 'normal' || (name === 'color' && mat.vertexColors) || (name === 'uv' && mat.map)) continue;
      g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(mesh.matrixWorld);
    // Repeating drawings are laid out in metres in the hall, so joints line up across parts
    if (mat.map && mat.userData.metres) {
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, k = 1 / mat.userData.metres;
      for (let i = 0; i < p.count; i++) {
        const up = Math.abs(n.getY(i)) > 0.7, side = Math.abs(n.getX(i)) > 0.7;
        uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) * k, (up ? p.getZ(i) : p.getY(i)) * k);
      }
    }
    const list = byMat.get(mesh.material) ?? [];
    list.push(g);
    byMat.set(mesh.material, list);
  });
  // Dispose the source parts' geometry (materials are reused by the merged meshes)
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  const out = new THREE.Group();
  out.name = '_surroundings';
  byMat.forEach((geos, mat) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.receiveShadow = mat !== shaftMat;
    mesh.castShadow = !NO_SHADOW.has(mat);
    mesh.raycast = () => {};
    out.add(mesh);
  });
  return out;
}

/**
 * Camera pose that fits every machine and conveyor in the view, whatever its
 * shape. The distance is solved from the projected corners of the layout, so
 * long lines, compact cells, wide monitors and phones all fill the picture.
 */
export function frameLayout(info: LayoutInfo, fovDeg: number, aspect = 1.6): { target: THREE.Vector3; position: THREE.Vector3 } {
  const { bounds: b } = occupancy(info);
  // Machines plus their name labels, or the racks if those are taller
  const top = Math.max(2.6, ...info.nodes.map((n) => (n.top ?? 0) + 0.3));
  const corners: THREE.Vector3[] = [];
  for (const x of [b.x0, b.x1]) for (const y of [0, top]) for (const z of [b.z0, b.z1]) corners.push(new THREE.Vector3(x, y, z));

  // Seen from the aisle. On narrow screens look more along the line, so it
  // runs corner to corner instead of shrinking to a thin strip.
  const turn = THREE.MathUtils.clamp((1.7 - aspect) / 1.0, 0, 1);
  const azimuth = THREE.MathUtils.lerp(0.2, 0.72, turn);
  const elevation = THREE.MathUtils.lerp(0.5, 0.62, turn);
  const dir = new THREE.Vector3(
    Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation),
  );

  const cam = new THREE.PerspectiveCamera(fovDeg, aspect, 0.05, 1000);
  const target = new THREE.Vector3((b.x0 + b.x1) / 2, top / 3, (b.z0 + b.z1) / 2);
  const project = (dist: number) => {
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const c of corners) {
      const v = c.clone().project(cam);
      if (v.z > 1) return null; // behind the camera
      box.x0 = Math.min(box.x0, v.x); box.x1 = Math.max(box.x1, v.x);
      box.y0 = Math.min(box.y0, v.y); box.y1 = Math.max(box.y1, v.y);
    }
    return box;
  };

  let dist = 10;
  for (let pass = 0; pass < 4; pass++) {
    let lo = 3, hi = 400;
    for (let i = 0; i < 28; i++) {
      dist = (lo + hi) / 2;
      const r = project(dist);
      if (r && r.x1 - r.x0 < 1.96 && r.y1 - r.y0 < 1.35) hi = dist; else lo = dist;
    }
    dist = hi;
    const r = project(dist)!;
    // Centre the projected box, slightly high: the player bar is at the bottom
    const half = Math.tan((fovDeg * Math.PI) / 360) * dist;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    target.addScaledVector(right, ((r.x0 + r.x1) / 2) * half * aspect);
    target.addScaledVector(up, ((r.y0 + r.y1) / 2 - 0.04) * half);
  }
  return { target, position: target.clone().addScaledVector(dir, dist) };
}

/** Half-size of the square that holds the layout, for fitting the shadow map. */
export function layoutExtent(info: LayoutInfo): { x: number; z: number; r: number } {
  const { bounds: b } = occupancy(info);
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, r: Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 6 };
}
