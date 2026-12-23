/**
 * Moves the parts during a run or replay: totes on the conveyors, and a
 * forklift, AGV or person on every connection without one. Each part follows
 * the connections it really used (see PartFlow).
 */
import * as THREE from 'three';
import { M } from './materials';
import { HumanRig, lookFor } from './HumanRig';
import { Walker } from './HumanBehaviour';
import { pathLength, roundCorners, samplePolyline } from './Polyline';
import { buildAgv, buildForklift, paintCargo } from './Vehicles';
import { entryIsFree, mustWait, PART_PITCH, PartTracker, type FlowEvent, type Hop, type Rider } from './PartFlow';
import { productColorNum, type ProductRef } from '../../../../utils/productColors';

export type CarrierKind = 'forklift' | 'agv' | 'person' | 'humanoid';

/** How parts travel along one connection. */
export type Lane =
  | { kind: 'belt'; path: THREE.Vector3[] }
  | { kind: CarrierKind; path: THREE.Vector3[] };

const BELT_SPEED = 1.2; // m/s on screen (replay time is compressed)
const MAX_TOTES = 80;
const BELT_ACC = 3; // m/s²
/** Parts grow out of and shrink into a machine over this length */
const DOOR = 0.3;
const LOAD_TIME = 1;
/** Speed, acceleration and turning (rad/s) on screen, corner radius and the free length each carrier needs, in metres */
const CARRIERS: Record<CarrierKind, { speed: number; acc: number; turn: number; corner: number; room: number }> = {
  forklift: { speed: 2.6, acc: 2.2, turn: 2.6, corner: 0.5, room: 2.6 },
  agv: { speed: 2.0, acc: 1.8, turn: 3, corner: 0.4, room: 1.6 },
  person: { speed: 1.7, acc: 3.5, turn: 5, corner: 0.35, room: 1.0 },
  humanoid: { speed: 1.5, acc: 3, turn: 4, corner: 0.35, room: 1.0 },
};

function part(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (name) m.name = name;
  g.add(m);
  return m;
}

function buildHumanoid(color: number): THREE.Group {
  const g = new THREE.Group();
  const add = part;

  const body = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.3, metalness: 0.5 });
  const joint = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.3, metalness: 0.7 });
  const led = new THREE.MeshStandardMaterial({ color: 0x00aaff, roughness: 0.3, metalness: 0, emissive: 0x0066ff, emissiveIntensity: 1.2 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x112244, roughness: 0.1, metalness: 0.8, emissive: 0x0044aa, emissiveIntensity: 0.6 });

  // Feet
  add(g, new THREE.BoxGeometry(0.07, 0.03, 0.12), joint, -0.06, 0.015, 0.01);
  add(g, new THREE.BoxGeometry(0.07, 0.03, 0.12), joint, 0.06, 0.015, 0.01);
  // Legs (named for walk animation)
  add(g, new THREE.CylinderGeometry(0.032, 0.028, 0.30, 8), body, -0.06, 0.20, 0, 0, 0, 0, 'legL');
  add(g, new THREE.CylinderGeometry(0.032, 0.028, 0.30, 8), body, 0.06, 0.20, 0, 0, 0, 0, 'legR');
  // Knee LEDs
  add(g, new THREE.CylinderGeometry(0.034, 0.034, 0.006, 8), led, -0.06, 0.24, 0);
  add(g, new THREE.CylinderGeometry(0.034, 0.034, 0.006, 8), led, 0.06, 0.24, 0);
  // Hip
  add(g, new THREE.BoxGeometry(0.20, 0.05, 0.08), body, 0, 0.38, 0);
  // Torso
  add(g, new THREE.BoxGeometry(0.18, 0.22, 0.09), body, 0, 0.52, 0);
  // Chest LED
  add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.008, 10), led, 0, 0.55, 0.05);
  // Shoulders
  add(g, new THREE.BoxGeometry(0.22, 0.035, 0.09), body, 0, 0.65, 0);
  // Arms angled forward to carry
  add(g, new THREE.CylinderGeometry(0.025, 0.022, 0.16, 8), body, -0.13, 0.56, 0.03, 0.35);
  add(g, new THREE.BoxGeometry(0.04, 0.12, 0.04), body, -0.13, 0.44, 0.12, 0.6);
  add(g, new THREE.CylinderGeometry(0.025, 0.022, 0.16, 8), body, 0.13, 0.56, 0.03, 0.35);
  add(g, new THREE.BoxGeometry(0.04, 0.12, 0.04), body, 0.13, 0.44, 0.12, 0.6);
  // Hands
  add(g, new THREE.BoxGeometry(0.03, 0.04, 0.025), joint, -0.13, 0.37, 0.20);
  add(g, new THREE.BoxGeometry(0.03, 0.04, 0.025), joint, 0.13, 0.37, 0.20);
  // Neck
  add(g, new THREE.CylinderGeometry(0.025, 0.03, 0.04, 8), joint, 0, 0.69, 0);
  // Head
  add(g, new THREE.BoxGeometry(0.10, 0.09, 0.09), body, 0, 0.76, 0);
  add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), body, 0, 0.82, 0);
  // Visor
  add(g, new THREE.BoxGeometry(0.09, 0.025, 0.008), visorMat, 0, 0.76, 0.048);
  // Ear sensors
  add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.015, 6), led, -0.06, 0.76, 0);
  add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.015, 6), led, 0.06, 0.76, 0);
  // Backpack
  add(g, new THREE.BoxGeometry(0.14, 0.10, 0.035), joint, 0, 0.56, -0.065);

  // Product held in hands
  const pm = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1, emissive: color, emissiveIntensity: 0.12 });
  add(g, new THREE.BoxGeometry(0.14, 0.10, 0.10), pm, 0, 0.38, 0.20, 0, 0, 0, 'cargo');

  return g;
}

interface Tote extends Rider { mesh: THREE.Group; path: THREE.Vector3[]; total: number; s: number; v: number }

interface Carrier extends Rider {
  kind: CarrierKind;
  mesh: THREE.Group;
  walker?: Walker;
  path: THREE.Vector3[];
  total: number;
  s: number;
  v: number;
  phase: 'parked' | 'lift' | 'out' | 'drop' | 'back';
  timer: number;
  next?: number; // colour of the part waiting to be moved
}

const TOTE_BODY = new THREE.BoxGeometry(0.4, 0.24, 0.32);
const TOTE_RIM = new THREE.BoxGeometry(0.42, 0.03, 0.34);

export class PartAnimator {
  private tracker = new PartTracker();
  private seen = new WeakSet<object>();
  private lanes = new Map<string, Lane>();
  private totes: Tote[] = [];
  private spare: THREE.Group[] = [];
  private carriers = new Map<string, Carrier>();
  private mats = new Map<number, [THREE.Material, THREE.Material]>();
  private products: ProductRef[] = [];
  private nameToId = new Map<string, string>();
  private readonly at = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private beltTop: number) {}

  setModel(model: { stations: any[]; buffers: any[]; extraNodes: any[]; connections: any[]; products?: ProductRef[] }, isPerson: (type: string) => boolean) {
    this.products = model.products ?? [];
    const types = new Map<string, string>(), nameToId = this.nameToId = new Map<string, string>();
    const add = (id: string, name: string, type: string) => { types.set(id, type); if (!nameToId.has(name)) nameToId.set(name, id); };
    model.stations.forEach((s) => add(s.id, s.name, 'station'));
    model.buffers.forEach((b) => add(b.id, b.name, 'buffer'));
    model.extraNodes.forEach((e) => { if (!isPerson(e.type)) add(e.id, e.data?.name || e.type, e.type); });
    this.tracker.setGraph({
      types, nameToId,
      edges: model.connections.filter((c) => types.has(c.source) && types.has(c.target)),
    });
  }

  idOf(name: string): string | undefined { return this.nameToId.get(name); }

  /** Lanes keyed `${sourceId}->${targetId}`. A connection without one hands parts over directly. */
  setLanes(lanes: Map<string, Lane>) {
    this.lanes = new Map([...lanes].map(([k, l]) => [k, { ...l, path: roundCorners(l.path, l.kind === 'belt' ? 0.4 : CARRIERS[l.kind].corner) }]));
    this.clear();
  }

  /** Takes the newest events of a run; ones already shown are skipped. */
  addEvents(events: object[]) {
    const fresh = events.filter((e) => !this.seen.has(e));
    if (!fresh.length) return;
    fresh.forEach((e) => this.seen.add(e));
    for (const h of this.tracker.hops(fresh as FlowEvent[])) this.move(h);
  }

  private move(h: Hop) {
    const key = `${h.from}->${h.to}`;
    const lane = this.lanes.get(key);
    if (!lane) return;
    const color = productColorNum(h.productType ?? (this.products.length === 1 ? this.products[0].name : 'default'), this.products);
    if (lane.kind === 'belt') { this.putOnBelt(lane.path, color); return; }
    let c = this.carriers.get(key);
    if (!c) this.carriers.set(key, c = this.addCarrier(lane.kind, lane.path, color));
    c.next = color;
  }

  // ── Conveyors ──

  /** Replay time runs hundreds of times faster than the belts, so a full belt simply skips a part. */
  private putOnBelt(path: THREE.Vector3[], color: number) {
    const total = pathLength(path);
    if (total < 0.05 || this.totes.length >= MAX_TOTES || !entryIsFree(path[0], this.totes)) return;
    const mesh = this.spare.pop() ?? this.newTote();
    const [body, rim] = this.toteMats(color);
    (mesh.children[0] as THREE.Mesh).material = body;
    (mesh.children[1] as THREE.Mesh).material = rim;
    const t: Tote = { mesh, path, total, s: 0, v: BELT_SPEED * 0.4, left: total, x: 0, z: 0, hx: 0, hz: 0 };
    this.placeTote(t, 0);
    mesh.visible = true;
    this.totes.push(t);
  }

  private newTote(): THREE.Group {
    const g = new THREE.Group();
    // Plastic tote in the product's colour, darker rim
    const body = part(g, TOTE_BODY, M.rubber, 0, this.beltTop + 0.12, 0, 0, 0, 0, 'product');
    body.castShadow = true;
    part(g, TOTE_RIM, M.rubber, 0, this.beltTop + 0.235, 0);
    this.scene.add(g);
    return g;
  }

  private toteMats(color: number): [THREE.Material, THREE.Material] {
    let m = this.mats.get(color);
    if (!m) {
      m = [
        new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 }),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), roughness: 0.6 }),
      ];
      this.mats.set(color, m);
    }
    return m;
  }

  private placeTote(t: Tote, s: number) {
    const heading = samplePolyline(t.path, t.total, s / t.total, this.at);
    t.s = s; t.left = t.total - s;
    t.x = this.at.x; t.z = this.at.z;
    t.hx = Math.sin(heading); t.hz = Math.cos(heading);
    t.mesh.position.set(t.x, 0, t.z);
    t.mesh.rotation.y = heading;
    const k = Math.min(1, s / DOOR, t.left / DOOR), size = 0.25 + 0.75 * k * (2 - k);
    t.mesh.scale.set(size, 1, size);
    t.mesh.children.forEach((c, i) => { c.scale.y = size; c.position.y = this.beltTop + (i ? 0.235 : 0.12) * size; });
  }

  /** Fastest speed that still lets this part stop behind the one in front. */
  private safeSpeed(t: Tote, ahead: Tote[]): number {
    let v = BELT_SPEED;
    for (const o of ahead) {
      const dx = o.x - t.x, dz = o.z - t.z, along = dx * t.hx + dz * t.hz;
      if (along <= 0 || Math.abs(dx * t.hz - dz * t.hx) > 0.45) continue;
      v = Math.min(v, Math.sqrt(2 * BELT_ACC * Math.max(0, Math.hypot(dx, dz) - PART_PITCH)) + 0.08);
    }
    return v;
  }

  private moveTotes(dt: number) {
    // Closest to its goal first: everyone else keeps clear of those
    this.totes.sort((a, b) => a.left - b.left);
    const tick = Math.min(0.1, dt);
    const stay: Tote[] = [];
    for (const t of this.totes) {
      if (stay.some((o) => mustWait(t, o))) { t.v = 0; stay.push(t); continue; }
      t.v = Math.min(this.safeSpeed(t, stay), t.v + BELT_ACC * tick);
      const step = t.v * tick;
      if (t.left <= step) { t.mesh.visible = false; this.spare.push(t.mesh); continue; } // into the machine
      this.placeTote(t, t.s + step);
      stay.push(t);
    }
    this.totes = stay;
  }

  // ── Forklifts, AGVs and people: one per connection, driving to and fro ──

  private addCarrier(kind: CarrierKind, path: THREE.Vector3[], color: number): Carrier {
    let mesh: THREE.Group, walker: Walker | undefined;
    if (kind === 'person') {
      const rig = new HumanRig(lookFor(this.carriers.size));
      rig.carried.material = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
      walker = new Walker(rig);
      mesh = new THREE.Group();
      mesh.add(rig.group);
      mesh.userData.walker = walker;
    } else {
      mesh = kind === 'forklift' ? buildForklift(color) : kind === 'agv' ? buildAgv(color) : buildHumanoid(color);
    }
    mesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    mesh.userData.carrier = kind;
    this.scene.add(mesh);
    const heading = samplePolyline(path, pathLength(path), 0, this.at);
    mesh.rotation.y = heading;
    mesh.position.set(this.at.x, 0, this.at.z);
    return { kind, mesh, walker, path, total: pathLength(path), s: 0, v: 0, phase: 'parked', timer: 0, x: this.at.x, z: this.at.z, hx: 0, hz: 1, left: 0 };
  }

  private paint(c: Carrier, color: number) {
    if (c.walker) (c.walker.rig.carried.material as THREE.MeshStandardMaterial).color.setHex(color);
    else paintCargo(c.mesh, color);
  }

  private load(c: Carrier, on: boolean) {
    const cargo = c.mesh.getObjectByName('cargo');
    if (cargo) cargo.visible = on;
  }

  /** Forks up and down, wheels round: 0 = travel height, 1 = conveyor height */
  private lift(c: Carrier, k: number) {
    const forks = c.mesh.getObjectByName('forks'), mast = c.mesh.getObjectByName('mast');
    const h = k * k * (3 - 2 * k) * (c.kind === 'agv' ? 0.1 : 0.72);
    if (forks) forks.position.y = h;
    if (mast) mast.position.y = h * 0.55;
  }

  private moveCarriers(dt: number, elapsed: number) {
    const done: Carrier[] = [];
    for (const c of this.carriers.values()) {
      const { speed, acc, turn, room } = CARRIERS[c.kind];
      let went = 0, turned = 0;
      if (c.phase === 'parked') {
        this.load(c, false);
        if (c.next !== undefined) { this.paint(c, c.next); c.phase = 'lift'; c.next = undefined; c.timer = LOAD_TIME; }
      } else if (c.phase === 'lift' || c.phase === 'drop') {
        // Forks go up to the load and back down with it (or the other way round)
        c.timer -= dt;
        const k = 1 - Math.max(0, c.timer) / LOAD_TIME;
        this.lift(c, k < 0.5 ? k * 2 : 2 - k * 2);
        this.load(c, c.phase === 'lift' ? k > 0.5 : k < 0.5);
        if (c.timer <= 0) { c.phase = c.phase === 'lift' ? 'out' : 'back'; this.lift(c, 0); }
      } else {
        const dir = c.phase === 'out' ? 1 : -1;
        const heading = samplePolyline(c.path, c.total, (c.s + dir * 0.05) / c.total, this.at) + (dir < 0 ? Math.PI : 0);
        const off = Math.atan2(Math.sin(heading - c.mesh.rotation.y), Math.cos(heading - c.mesh.rotation.y));
        // Turns start and end softly
        turned = Math.sign(off) * Math.min(Math.abs(off), Math.min(turn, 0.25 + Math.abs(off) * 6) * dt);
        c.mesh.rotation.y += turned;
        c.hx = Math.sin(heading); c.hz = Math.cos(heading);
        const blocked = done.some((o) => {
          const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz);
          return d < (room + CARRIERS[o.kind].room) / 2 && dx * c.hx + dz * c.hz > 0;
        });
        const rest = dir > 0 ? c.total - c.s : c.s;
        // Speed up, slow down for the goal and for bends, stop to turn on the spot
        const goal = blocked || Math.abs(off) > 0.6 ? 0 : Math.min(speed * (1 - Math.min(0.6, Math.abs(off))), Math.sqrt(2 * acc * rest) + 0.06);
        c.v = goal < c.v ? Math.max(goal, c.v - acc * 2 * dt) : Math.min(goal, c.v + acc * dt);
        went = blocked ? 0 : Math.min(c.v * dt, rest);
        if (went > 0) {
          c.s += dir * went;
          samplePolyline(c.path, c.total, c.s / c.total, this.at);
          c.x = this.at.x; c.z = this.at.z;
          c.mesh.position.set(c.x, 0, c.z);
        }
        if (rest - went < 1e-3) {
          c.v = 0;
          if (dir > 0) { c.phase = 'drop'; c.timer = LOAD_TIME; } else c.phase = 'parked';
        }
      }
      if (c.kind === 'forklift' || c.kind === 'agv') {
        for (const w of c.mesh.children) {
          if (!w.userData.radius) continue;
          w.children[0].rotation.x += went / w.userData.radius;
          if (w.userData.steers && dt > 0) {
            const want = THREE.MathUtils.clamp((-turned / dt) * 0.45, -0.9, 0.9);
            w.rotation.y += (want - w.rotation.y) * Math.min(1, dt * 6);
          }
        }
      }
      const loaded = c.phase === 'out' || (c.phase === 'lift' && c.timer < LOAD_TIME / 2) || (c.phase === 'drop' && c.timer > LOAD_TIME / 2);
      c.walker?.stride(went, Math.max(1e-3, dt), loaded);
      if (c.kind === 'humanoid') {
        const swing = went > 0 ? Math.sin(elapsed * 9) * 0.35 : 0;
        const l = c.mesh.getObjectByName('legL'), r = c.mesh.getObjectByName('legR');
        if (l && r) { l.rotation.x = swing; r.rotation.x = -swing; }
      }
      done.push(c);
    }
  }

  update(dt: number, elapsed: number) {
    if (dt <= 0) return;
    this.moveTotes(dt);
    this.moveCarriers(dt, elapsed);
  }

  /** Empties the floor, e.g. when a replay ends or jumps. */
  clear() {
    this.totes.forEach((t) => { t.mesh.visible = false; this.spare.push(t.mesh); });
    this.totes = [];
    this.carriers.forEach((c) => this.scene.remove(c.mesh));
    this.carriers.clear();
    this.tracker.reset();
  }

  dispose() {
    this.clear();
    this.spare.forEach((m) => this.scene.remove(m));
    this.spare = [];
    this.mats.forEach((m) => m.forEach((x) => x.dispose()));
    this.mats.clear();
  }
}
