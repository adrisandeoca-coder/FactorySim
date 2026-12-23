import * as THREE from 'three';
import { PART_MATS, Solid, type PartDef, type Port } from './Solid';
import { PIPING } from './families/piping';
import { PROCESS } from './families/process';
import { STRUCTURE } from './families/structure';
import { SAFETY } from './families/safety';
import { ELECTRICAL } from './families/electrical';
import { CONVEYING } from './families/conveying';
import { STORAGE } from './families/storage';
import { HANDLING } from './families/handling';
import { AUTOMATION } from './families/automation';
import { WORKPLACE } from './families/workplace';
import { UTILITIES } from './families/utilities';
import { PEOPLE } from './families/people';

/** Machines that become part of the simulated line when they are dropped */
const line = (model: string, name: string, tags: string, type: 'station' | 'buffer' | 'source' | 'sink' = 'station'): PartDef =>
  ({ id: `line/${model}`, name, cat: 'line', tags, make: () => undefined, sim: { type, model } });
export const LINE: PartDef[] = [
  line('infeed-station', 'Source: infeed', 'arrival raw material start', 'source'), line('accumulation-conveyor', 'Buffer: accumulation', 'queue wip', 'buffer'), line('outfeed-station', 'Sink: outbound', 'finished goods end shipping', 'sink'),
  line('cnc-mill', 'Machining centre', 'milling VMC drill'), line('cnc-lathe', 'CNC lathe', 'turning'), line('grinding-machine', 'Surface grinder', 'grinding finish'), line('press', 'Hydraulic press', 'stamping forming'),
  line('laser-cutter', 'Laser cutter', 'sheet metal'), line('injection-molder', 'Injection moulder', 'plastic molding'), line('die-casting-machine', 'Die casting machine', 'aluminium zinc'), line('printer-3d', 'Metal 3D printer', 'additive'),
  line('washer', 'Parts washer', 'cleaning degrease'), line('oven-furnace', 'Curing oven', 'furnace heat treatment'), line('paint-booth', 'Paint booth', 'spray coating'), line('workbench', 'Assembly bench', 'manual assembly'),
  line('inspection-table', 'Measuring machine', 'inspection quality CMM'), line('packaging-machine', 'Cartoner', 'packing packaging'),
  line('industrial-robot', 'Robot cell', '6-axis handling'), line('cobot', 'Cobot cell', 'collaborative'), line('pick-and-place-robot', 'Pick-and-place cell', 'robot'), line('welding-station', 'Welding cell', 'robot MIG join'), line('palletizer-robot', 'Palletizing cell', 'robot stacking'),
];

export const PARTS: PartDef[] = [...LINE, ...PIPING, ...PROCESS, ...STRUCTURE, ...SAFETY, ...ELECTRICAL, ...CONVEYING, ...STORAGE, ...HANDLING, ...AUTOMATION, ...WORKPLACE, ...UTILITIES, ...PEOPLE];
const BY_ID = new Map(PARTS.map((p) => [p.id, p]));
export const partById = (id: string): PartDef | undefined => BY_ID.get(id);

const HAY = new Map(PARTS.map((p) => [p.id, `${p.name} ${p.tags} ${p.cat}`.toLowerCase()]));
/** Every word must occur; whole words in the name come first */
export function findParts(query: string, cat: string | 'all' = 'all'): PartDef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = PARTS.filter((p) => (cat === 'all' || p.cat === cat) && words.every((w) => HAY.get(p.id)!.includes(w)));
  if (!words.length) return hits;
  const rank = (p: PartDef) => { const n = p.name.toLowerCase(); return n.split(/[^\p{L}\d]+/u).includes(words[0]) ? 0 : n.startsWith(words[0]) ? 1 : n.includes(words[0]) ? 2 : 3; };
  return hits.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map((h) => h.p);
}

export interface BuiltPart { meshes: { mat: THREE.Material; geo: THREE.BufferGeometry }[]; ports: Port[]; box: THREE.Box3 }
const BUILT = new Map<string, BuiltPart>();
/** Shape of a part, made once and shared by all its copies */
export function builtPart(id: string): BuiltPart | null {
  const known = BUILT.get(id);
  if (known) return known;
  const def = partById(id);
  if (!def || def.sim) return null;
  const s = new Solid(), ports = def.make(s) ?? [];
  const meshes = s.build().map(({ kind, geo }) => ({ mat: PART_MATS[kind], geo }));
  const box = new THREE.Box3();
  meshes.forEach((m) => box.union(m.geo.boundingBox!));
  const built = { meshes, ports, box };
  BUILT.set(id, built);
  return built;
}

export function partGroup(id: string): THREE.Group | null {
  const b = builtPart(id);
  if (!b) return null;
  const g = new THREE.Group();
  for (const { mat, geo } of b.meshes) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = mat !== PART_MATS.glass;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
