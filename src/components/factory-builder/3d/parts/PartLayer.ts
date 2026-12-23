import * as THREE from 'three';
import type { PlacedPart } from '../../../../types';
import type { Rect } from '../shared/Surroundings';
import { builtPart, partById, partGroup } from './catalog';
import { sockets, snapPose, type Pose, type Socket } from './snap';

const FRAME = new THREE.LineBasicMaterial({ color: 0x2563eb, depthTest: false, transparent: true });
const JOINED = new THREE.LineBasicMaterial({ color: 0x16a34a, depthTest: false, transparent: true });
const HOLD = new THREE.MeshStandardMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.35, depthWrite: false });
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Draws the library components of the model and moves the one that is held. */
export class PartLayer {
  private root = new THREE.Group();
  private groups = new Map<string, THREE.Group>();
  private placed = new Map<string, PlacedPart>();
  private frame: THREE.LineSegments | null = null;
  private frameOf = '';
  private ray = new THREE.Raycaster();
  /** The part in hand: a new one from the library, or one that is being moved */
  private held: { part: string; id: string | null; group: THREE.Group; pose: Pose; grab: { x: number; z: number }; shown: Pose; at: [number, number] } | null = null;

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private dom: HTMLElement) {
    this.root.name = '_parts';
    scene.add(this.root);
  }

  sync(parts: PlacedPart[]) {
    const now = new Map(parts.map((p) => [p.id, p]));
    for (const [id, g] of this.groups) if (now.get(id)?.part !== this.placed.get(id)?.part) { this.root.remove(g); this.groups.delete(id); }
    for (const p of parts) {
      let g = this.groups.get(p.id);
      if (!g) {
        g = partGroup(p.part) ?? undefined;
        if (!g) continue; // from a newer version: kept in the model, not drawn
        g.userData.partId = p.id;
        this.root.add(g);
        this.groups.set(p.id, g);
      }
      if (this.held?.id !== p.id) this.pose(g, p);
    }
    this.placed = now;
  }

  private pose(g: THREE.Object3D, p: Pose) { g.position.set(p.x, p.h, p.z); g.rotation.y = rad(p.rot); }

  private aim(x: number, y: number) {
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
  }
  inside(x: number, y: number) { const r = this.dom.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }

  /** The component under the pointer, with its distance from the camera */
  pick(x: number, y: number): { id: string; distance: number } | null {
    this.aim(x, y);
    const hit = this.ray.intersectObjects([...this.groups.values()], true)[0];
    if (hit) return { id: hit.object.parent!.userData.partId as string, distance: hit.distance };
    // Fences, handrails and trays are mostly holes: their outline counts too
    let best: { id: string; distance: number } | null = null;
    const inv = new THREE.Matrix4(), ray = new THREE.Ray(), at = new THREE.Vector3(), size = new THREE.Vector3();
    for (const [id, g] of this.groups) {
      const box = builtPart(this.placed.get(id)!.part)!.box;
      box.getSize(size);
      if (Math.min(size.x, size.y, size.z) > 0.35) continue;
      if (!ray.copy(this.ray.ray).applyMatrix4(inv.copy(g.matrixWorld).invert()).intersectBox(box, at)) continue;
      const distance = at.applyMatrix4(g.matrixWorld).distanceTo(this.ray.ray.origin);
      if (!best || distance < best.distance) best = { id, distance };
    }
    return best;
  }
  distanceTo(objects: THREE.Object3D[], x: number, y: number) { this.aim(x, y); return this.ray.intersectObjects(objects, true)[0]?.distance ?? Infinity; }

  /** Point on the level plane at height h below the pointer */
  floor(x: number, y: number, h = 0): THREE.Vector3 | null {
    this.aim(x, y);
    const at = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
    return at && at.distanceTo(this.camera.position) < 150 ? at : null;
  }

  private others(except: string | null): Socket[] {
    const out: Socket[] = [];
    for (const p of this.placed.values()) if (p.id !== except) out.push(...sockets(builtPart(p.part)?.ports ?? [], p));
    return out;
  }

  get holding() { return this.held; }

  /** Take a new part from the library */
  take(part: string) {
    this.drop();
    const def = partById(part);
    if (!def) return;
    let group = partGroup(part);
    if (!group) { // simulated machine: a block of its usual size stands in
      group = new THREE.Group();
      const block = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 1.8), HOLD);
      block.position.y = 0.9;
      group.add(block);
    }
    group.visible = false;
    this.root.add(group);
    const pose = { x: 0, z: 0, h: def.h ?? 0, rot: 0 };
    this.held = { part, id: null, group, pose, shown: pose, grab: { x: 0, z: 0 }, at: [0, 0] };
  }

  /** Take a part that already stands in the hall */
  lift(id: string, x: number, y: number) {
    const p = this.placed.get(id), group = this.groups.get(id);
    if (!p || !group) return;
    const at = this.floor(x, y, p.h);
    const pose = { x: p.x, z: p.z, h: p.h, rot: p.rot };
    this.held = { part: p.part, id, group, pose, shown: pose, grab: at ? { x: at.x - p.x, z: at.z - p.z } : { x: 0, z: 0 }, at: [x, y] };
  }

  move(x: number, y: number, free = false) {
    const h = this.held;
    if (!h) return;
    h.at = [x, y];
    const at = this.inside(x, y) ? this.floor(x, y, h.pose.h) : null;
    h.group.visible = !!at || !!h.id;
    if (!at) return;
    h.pose = { ...h.pose, x: at.x - h.grab.x, z: at.z - h.grab.z };
    const to = snapPose(builtPart(h.part)?.ports ?? [], h.pose, this.others(h.id), free);
    h.shown = { x: to.x, z: to.z, h: to.h, rot: to.rot };
    this.pose(h.group, h.shown);
    this.outline(h.group, h.part, to.joined);
  }

  turn(deg: number) {
    if (!this.held) return;
    this.held.pose = { ...this.held.pose, rot: (this.held.shown.rot + deg + 360) % 360 };
    this.move(...this.held.at);
  }

  /** Let go; returns where the part ended up, or null outside the view */
  drop(): (Pose & { part: string; id: string | null }) | null {
    const h = this.held;
    this.held = null;
    this.outline(null, '');
    if (!h) return null;
    if (!h.id) this.root.remove(h.group);
    return h.group.visible ? { ...h.shown, part: h.part, id: h.id } : null;
  }

  /** Box around the selected part (green while it joins a neighbour) */
  outline(g: THREE.Object3D | null, part: string, joined = false) {
    if (!g || this.frameOf !== part) {
      if (this.frame) { this.frame.removeFromParent(); this.frame.geometry.dispose(); this.frame = null; }
      this.frameOf = g ? part : '';
      if (!g) return;
      const box = builtPart(part)?.box ?? new THREE.Box3(new THREE.Vector3(-1.3, 0, -0.9), new THREE.Vector3(1.3, 1.8, 0.9));
      const size = box.getSize(new THREE.Vector3()).addScalar(0.04), mid = box.getCenter(new THREE.Vector3());
      this.frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z).translate(mid.x, mid.y, mid.z)), FRAME);
      this.frame.renderOrder = 10;
      this.frame.raycast = () => {};
    }
    this.frame!.material = joined ? JOINED : FRAME;
    if (this.frame!.parent !== g) g.add(this.frame!);
  }
  select(id: string | null) {
    if (this.held) return;
    const g = id ? this.groups.get(id) : undefined;
    if (g) this.outline(g, this.placed.get(id!)!.part); else this.outline(null, '');
  }

  /** Floor space taken between knee and head height, for the scenery */
  taken(): Rect[] {
    const out: Rect[] = [], box = new THREE.Box3();
    for (const g of this.groups.values()) {
      g.updateMatrixWorld(true);
      box.makeEmpty();
      for (const m of g.children) if ((m as THREE.Mesh).isMesh) box.union(new THREE.Box3().copy((m as THREE.Mesh).geometry.boundingBox!).applyMatrix4(m.matrixWorld));
      if (box.max.y > 0.05 && box.min.y < 2.2) out.push({ x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z });
    }
    return out;
  }

  dispose() {
    this.drop();
    this.scene.remove(this.root);
    this.groups.clear();
  }
}
