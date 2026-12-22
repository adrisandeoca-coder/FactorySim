/**
 * Moves the parts during a run or replay: totes on the conveyors, and a
 * forklift, AGV or person on every connection without one. Each part follows
 * the connections it really used (see PartFlow).
 */
import * as THREE from 'three';
import { M } from './materials';
import { HumanRig, lookFor } from './HumanRig';
import { Walker } from './HumanBehaviour';
import { pathLength, samplePolyline } from './Polyline';
import { entryIsFree, mustWait, PartTracker, type FlowEvent, type Hop, type Rider } from './PartFlow';
import { productColorNum, type ProductRef } from '../../../../utils/productColors';

export type CarrierKind = 'forklift' | 'agv' | 'person' | 'humanoid';

/** How parts travel along one connection. */
export type Lane =
  | { kind: 'belt'; path: THREE.Vector3[] }
  | { kind: CarrierKind; path: THREE.Vector3[] };

const BELT_SPEED = 1.2; // m/s on screen (replay time is compressed)
const MAX_TOTES = 80;
const LOAD_TIME = 0.5;
/** Speed on screen and the free length each carrier needs, in metres */
const CARRIERS: Record<CarrierKind, { speed: number; room: number }> = {
  forklift: { speed: 2.4, room: 2.6 },
  agv: { speed: 2.0, room: 1.6 },
  person: { speed: 1.8, room: 1.0 },
  humanoid: { speed: 1.6, room: 1.0 },
};

function part(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  if (name) m.name = name;
  g.add(m);
  return m;
}

function buildForklift(color: number): THREE.Group {
  const g = new THREE.Group();
  const add = part;

  const body = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.3 });
  const whl = M.rubber;
  const chr = M.chrome;
  const pal = M.pallet;

  // Wheels (4)
  for (const [wx, wz] of [[-0.15, -0.12], [0.15, -0.12], [-0.12, 0.18], [0.12, 0.18]] as [number, number][]) {
    add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), whl, wx, 0.06, wz, 0, 0, Math.PI / 2);
  }
  // Body/chassis
  add(g, new THREE.BoxGeometry(0.32, 0.14, 0.36), body, 0, 0.18, 0);
  // Counterweight
  add(g, new THREE.BoxGeometry(0.28, 0.18, 0.10), body, 0, 0.24, -0.18);
  // Mast uprights
  add(g, new THREE.BoxGeometry(0.03, 0.55, 0.03), chr, -0.11, 0.45, 0.20);
  add(g, new THREE.BoxGeometry(0.03, 0.55, 0.03), chr, 0.11, 0.45, 0.20);
  // Mast crossbar
  add(g, new THREE.BoxGeometry(0.25, 0.03, 0.03), chr, 0, 0.65, 0.20);
  // Forks
  add(g, new THREE.BoxGeometry(0.05, 0.025, 0.30), chr, -0.07, 0.18, 0.33);
  add(g, new THREE.BoxGeometry(0.05, 0.025, 0.30), chr, 0.07, 0.18, 0.33);
  // Overhead guard
  add(g, new THREE.BoxGeometry(0.34, 0.015, 0.30), body, 0, 0.72, 0);
  // Guard posts
  for (const [px, pz] of [[-0.16, -0.14], [0.16, -0.14], [-0.16, 0.14], [0.16, 0.14]] as [number, number][]) {
    add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.40, 6), body, px, 0.53, pz);
  }
  // Seat
  add(g, new THREE.BoxGeometry(0.14, 0.06, 0.12), M.rubber, 0, 0.30, -0.04);
  add(g, new THREE.BoxGeometry(0.14, 0.14, 0.02), M.rubber, 0, 0.38, -0.10);
  // Steering wheel + column
  add(g, new THREE.TorusGeometry(0.04, 0.008, 8, 16), M.darkChrome, 0, 0.42, 0.06, -0.4);
  add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.10, 6), M.darkChrome, 0, 0.38, 0.04, -0.4);

  // Seated operator
  add(g, new THREE.BoxGeometry(0.06, 0.06, 0.14), M.fabric, -0.04, 0.33, 0.03);
  add(g, new THREE.BoxGeometry(0.06, 0.06, 0.14), M.fabric, 0.04, 0.33, 0.03);
  add(g, new THREE.BoxGeometry(0.12, 0.16, 0.08), M.vest, 0, 0.45, -0.05);
  add(g, new THREE.SphereGeometry(0.05, 10, 10), M.skin, 0, 0.58, -0.05);
  add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.01, 12), M.safety, 0, 0.62, -0.05);
  add(g, new THREE.CylinderGeometry(0.05, 0.055, 0.04, 12), M.safety, 0, 0.65, -0.05);

  const load = new THREE.Group();
  load.name = 'cargo';
  g.add(load);
  // Pallet on forks — boards
  for (let i = 0; i < 3; i++) {
    add(load, new THREE.BoxGeometry(0.06, 0.015, 0.22), pal, -0.07 + i * 0.07, 0.20, 0.35);
  }
  // Pallet stringers
  add(load, new THREE.BoxGeometry(0.20, 0.04, 0.04), pal, 0, 0.22, 0.28);
  add(load, new THREE.BoxGeometry(0.20, 0.04, 0.04), pal, 0, 0.22, 0.42);

  // Boxes on pallet
  const pm = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1, emissive: color, emissiveIntensity: 0.12 });
  for (const [bx, bz] of [[-0.05, 0.30], [0.05, 0.30], [-0.05, 0.40], [0.05, 0.40]] as [number, number][]) {
    add(load, new THREE.BoxGeometry(0.08, 0.07, 0.08), pm, bx, 0.28, bz);
  }
  add(load, new THREE.BoxGeometry(0.08, 0.07, 0.08), pm, -0.03, 0.35, 0.35);
  add(load, new THREE.BoxGeometry(0.08, 0.07, 0.08), pm, 0.03, 0.35, 0.35);

  // Scale up — forklifts should be significantly larger than operators
  g.scale.setScalar(2.2);

  return g;
}

function buildAGV(color: number): THREE.Group {
  const g = new THREE.Group();
  const add = part;

  const agvBody = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4, metalness: 0.5 });
  const agvAccent = new THREE.MeshStandardMaterial({ color: 0x00aaff, roughness: 0.3, metalness: 0.3, emissive: 0x003366, emissiveIntensity: 0.4 });
  const ledGlow = new THREE.MeshStandardMaterial({ color: 0x00ccff, roughness: 0.3, metalness: 0, emissive: 0x0088ff, emissiveIntensity: 1.0 });
  const bumper = new THREE.MeshStandardMaterial({ color: 0xff6600, roughness: 0.7, metalness: 0 });

  // Chassis
  add(g, new THREE.BoxGeometry(0.50, 0.06, 0.36), agvBody, 0, 0.08, 0);
  // Top plate
  add(g, new THREE.BoxGeometry(0.46, 0.015, 0.32), M.darkChrome, 0, 0.12, 0);
  // Bumper strips
  add(g, new THREE.BoxGeometry(0.52, 0.025, 0.015), bumper, 0, 0.07, 0.19);
  add(g, new THREE.BoxGeometry(0.52, 0.025, 0.015), bumper, 0, 0.07, -0.19);
  // Wheels (4)
  for (const [wx, wz] of [[-0.22, 0.12], [0.22, 0.12], [-0.22, -0.12], [0.22, -0.12]] as [number, number][]) {
    add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10), M.rubber, wx, 0.04, wz, 0, 0, Math.PI / 2);
  }
  // LiDAR dome
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), M.bodyDark, 0, 0.14, 0);
  add(g, new THREE.SphereGeometry(0.035, 12, 12), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 0.7 }), 0, 0.16, 0);
  add(g, new THREE.CylinderGeometry(0.038, 0.038, 0.006, 12), agvAccent, 0, 0.15, 0);
  // Front sensors
  add(g, new THREE.SphereGeometry(0.01, 8, 8), new THREE.MeshStandardMaterial({ color: 0x00ff66, roughness: 0.3, metalness: 0.1, emissive: 0x00ff44, emissiveIntensity: 1.5 }), -0.10, 0.07, 0.19);
  add(g, new THREE.SphereGeometry(0.01, 8, 8), new THREE.MeshStandardMaterial({ color: 0x00ff66, roughness: 0.3, metalness: 0.1, emissive: 0x00ff44, emissiveIntensity: 1.5 }), 0.10, 0.07, 0.19);
  // LED strips (sides)
  add(g, new THREE.BoxGeometry(0.42, 0.006, 0.008), ledGlow, 0, 0.11, 0.17);
  add(g, new THREE.BoxGeometry(0.42, 0.006, 0.008), ledGlow, 0, 0.11, -0.17);
  // Product on top
  const pm = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1, emissive: color, emissiveIntensity: 0.12 });
  add(g, new THREE.BoxGeometry(0.14, 0.10, 0.10), pm, 0, 0.18, 0, 0, 0, 0, 'cargo');

  // Name wheels for rotation animation
  const wheelFL = g.children.find((_, i) => i === 4) as THREE.Mesh;
  if (wheelFL) wheelFL.name = 'agvWheel';

  g.scale.setScalar(1.8);
  return g;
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

interface Tote extends Rider { mesh: THREE.Group; path: THREE.Vector3[]; total: number; s: number }

interface Carrier extends Rider {
  kind: CarrierKind;
  mesh: THREE.Group;
  walker?: Walker;
  path: THREE.Vector3[];
  total: number;
  s: number;
  phase: 'parked' | 'out' | 'drop' | 'back';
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
    this.lanes = lanes;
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
    const color = productColorNum(h.productType ?? 'default', this.products);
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
    const t: Tote = { mesh, path, total, s: 0, left: total, x: 0, z: 0, hx: 0, hz: 0 };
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
  }

  private moveTotes(dt: number) {
    // Closest to its goal first: everyone else keeps clear of those
    this.totes.sort((a, b) => a.left - b.left);
    const step = Math.min(0.2, BELT_SPEED * dt);
    const stay: Tote[] = [];
    for (const t of this.totes) {
      if (stay.some((o) => mustWait(t, o))) { stay.push(t); continue; }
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
      mesh = kind === 'forklift' ? buildForklift(color) : kind === 'agv' ? buildAGV(color) : buildHumanoid(color);
    }
    mesh.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    mesh.userData.carrier = kind;
    this.scene.add(mesh);
    const heading = samplePolyline(path, pathLength(path), 0, this.at);
    mesh.rotation.y = heading;
    mesh.position.set(this.at.x, 0, this.at.z);
    return { kind, mesh, walker, path, total: pathLength(path), s: 0, phase: 'parked', timer: 0, x: this.at.x, z: this.at.z, hx: 0, hz: 1, left: 0 };
  }

  private load(c: Carrier, on: boolean) {
    const cargo = c.mesh.getObjectByName('cargo');
    if (cargo) cargo.visible = on;
  }

  private moveCarriers(dt: number, elapsed: number) {
    const done: Carrier[] = [];
    for (const c of this.carriers.values()) {
      const { speed, room } = CARRIERS[c.kind];
      let went = 0;
      if (c.phase === 'parked') {
        this.load(c, false);
        if (c.next !== undefined) { c.phase = 'out'; c.next = undefined; this.load(c, true); }
      } else if (c.phase === 'drop') {
        c.timer -= dt;
        if (c.timer < LOAD_TIME / 2) this.load(c, false);
        if (c.timer <= 0) c.phase = 'back';
      } else {
        const dir = c.phase === 'out' ? 1 : -1;
        const heading = samplePolyline(c.path, c.total, (c.s - dir * 1e-3) / c.total, this.at) + (dir < 0 ? Math.PI : 0);
        // Turn first, then drive
        const off = Math.atan2(Math.sin(heading - c.mesh.rotation.y), Math.cos(heading - c.mesh.rotation.y));
        c.mesh.rotation.y += Math.sign(off) * Math.min(Math.abs(off), 5 * dt);
        c.hx = Math.sin(heading); c.hz = Math.cos(heading);
        const blocked = done.some((o) => {
          const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz);
          return d < (room + CARRIERS[o.kind].room) / 2 && dx * c.hx + dz * c.hz > 0;
        });
        if (Math.abs(off) < 0.35 && !blocked) {
          went = Math.min(speed * dt, dir > 0 ? c.total - c.s : c.s);
          c.s += dir * went;
          samplePolyline(c.path, c.total, c.s / c.total, this.at);
          c.x = this.at.x; c.z = this.at.z;
          c.mesh.position.set(c.x, 0, c.z);
          if (dir > 0 && c.s >= c.total) { c.phase = 'drop'; c.timer = LOAD_TIME; }
          else if (dir < 0 && c.s <= 0) c.phase = 'parked';
        }
      }
      const loaded = c.phase === 'out' || (c.phase === 'drop' && c.timer > LOAD_TIME / 2);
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
