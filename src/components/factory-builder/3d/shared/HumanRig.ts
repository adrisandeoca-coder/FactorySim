import * as THREE from 'three';
import { bodyGeometry, humanMaterial, type BodyLook, type BodyPart } from './HumanMesh';

/**
 * Articulated human at real size (1 unit = 1 m, about 1.75 m tall) for
 * operators, walkers and carriers.
 *
 * The figure is a joint hierarchy, not a single mesh:
 *
 *   root (feet on the floor, faces +Z)
 *    └ pelvis ─ spine ─ chest ─ neck ─ head
 *    │                   ├ shoulderL ─ elbowL ─ wristL (hand)
 *    │                   └ shoulderR ─ elbowR ─ wristR (hand)
 *    ├ hipL ─ kneeL ─ ankleL (foot)
 *    └ hipR ─ kneeR ─ ankleR (foot)
 *
 * Arms are placed by two-bone inverse kinematics: give a hand a target in
 * world space and the shoulder and elbow turn so the hand reaches it, the
 * elbow pointing down and out like a person's. When a target is out of
 * reach the spine bends forward (and the knees give for low targets), which
 * is how operators lean over a fixture.
 *
 * The body is sculpted per joint in HumanMesh: work clothes, safety shoes,
 * hands with fingers, a face, and helmets, vests, glasses or gloves by look.
 */

export interface HumanLook extends BodyLook {
  build?: number;      // 0.92 … 1.08 height factor
}

const NAVY = 0x27364f, GREY = 0x4a5057, KHAKI = 0x7d7058, BOOT = 0x2b2622, GLOVE = 0x5b6670;
const LOOKS: HumanLook[] = [
  { shirt: 0x2f5d8c, trousers: NAVY, skin: 0xd9a77e, hair: 0x2b1d14, hairStyle: 'short', shoes: BOOT, helmet: 0xf3f4f4, gloves: GLOVE },
  { shirt: 0x3c7f7c, trousers: 0x33383f, skin: 0xe8c3a0, hair: 0x6b4423, hairStyle: 'long', shoes: BOOT, glasses: true },
  { shirt: 0x34495f, trousers: KHAKI, skin: 0x8d5a3b, hair: 0x15100c, hairStyle: 'short', shoes: BOOT, vest: true, helmet: 0xf2b300, gloves: 0x2d3135 },
  { shirt: 0xb4472f, trousers: NAVY, skin: 0xf0cfb0, hair: 0xb98f4e, hairStyle: 'bun', shoes: 0x3b2f26, glasses: true },
  { shirt: 0x66707a, trousers: 0x2f3440, skin: 0xc68e62, hair: 0x2b1d14, hairStyle: 'short', shoes: BOOT, beard: true, glasses: true, shortSleeves: true },
  { shirt: 0x2c3e57, trousers: GREY, skin: 0xe0b896, hair: 0x4a3020, hairStyle: 'short', shoes: BOOT, vest: true, helmet: 0x2a66a0, beard: true },
];

/** A look from a stable index (so the same station always gets the same person). */
export function lookFor(i: number): HumanLook {
  const base = LOOKS[((i % LOOKS.length) + LOOKS.length) % LOOKS.length];
  return { ...base, build: 0.94 + ((i * 37) % 13) / 100 };
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const COMPONENT = new THREE.CylinderGeometry(0.035, 0.035, 0.07, 14);

const MATS = new Map<string, THREE.MeshStandardMaterial>();
function matOf(color: number, rough = 0.8, metal = 0): THREE.MeshStandardMaterial {
  const k = `${color}:${rough}:${metal}`;
  let m = MATS.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); MATS.set(k, m); }
  return m;
}

// Segment lengths (m) for a 1.75 m person; scaled by build
const L = {
  thigh: 0.45, shin: 0.44, ankle: 0.08,
  spine: 0.26, chest: 0.24, neck: 0.07,
  upperArm: 0.29, forearm: 0.26, hand: 0.17,
  shoulderW: 0.19, hipW: 0.095,
};

/** Length of two steps (m) for build 1, and the share of it that a foot is on the floor */
export const STRIDE = 1.4;
const STANCE = 0.58;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Two-bone IK in the parent frame of `upper`: rotate `upper` and `lower` (both
 * modelled hanging along −Y) so the end of the chain reaches `targetWorld`,
 * with the middle joint bending toward `pole` (parent-frame direction).
 */
function twoBone(upper: THREE.Object3D, lower: THREE.Object3D, a: number, b: number, targetWorld: THREE.Vector3, pole: THREE.Vector3) {
  const parent = upper.parent!;
  parent.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const T = targetWorld.clone().applyMatrix4(inv);
  const S = upper.position;
  const toT = T.sub(S);
  const d = Math.min(Math.max(toT.length(), Math.abs(a - b) + 0.01), a + b - 0.002);
  const u = toT.normalize();
  const w = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const E = u.clone().multiplyScalar(a * cosA).addScaledVector(w, a * sinA);   // elbow/knee, relative to S
  const end = u.clone().multiplyScalar(d);
  upper.quaternion.setFromUnitVectors(DOWN, E.clone().normalize());
  const lowerDir = end.sub(E).normalize().applyQuaternion(_q.copy(upper.quaternion).invert());
  lower.quaternion.setFromUnitVectors(DOWN, lowerDir);
}

export class HumanRig {
  readonly group = new THREE.Group();
  readonly pelvis = new THREE.Object3D();
  readonly spine = new THREE.Object3D();
  readonly chest = new THREE.Object3D();
  readonly neck = new THREE.Object3D();
  readonly head = new THREE.Object3D();
  readonly shoulder: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  readonly elbow: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  readonly wrist: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  readonly hip: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  readonly knee: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  readonly ankle: [THREE.Object3D, THREE.Object3D] = [new THREE.Object3D(), new THREE.Object3D()];
  /** Box held between the hands while carrying (hidden otherwise). */
  readonly carried: THREE.Mesh;
  /** Small component in the left hand between bin and machine (hidden otherwise). */
  readonly component: THREE.Mesh;
  readonly s: number;               // build scale
  readonly hipHeight: number;
  private segMeshes = new Map<string, THREE.Mesh[]>();

  constructor(look: HumanLook = LOOKS[0]) {
    const s = (this.s = look.build ?? 1);
    const g = this.group;
    g.name = 'human';
    const geo = bodyGeometry(look, s);
    const put = (name: BodyPart, joint: THREE.Object3D) => {
      const mesh = new THREE.Mesh(geo[name], humanMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      joint.add(mesh);
      this.seg(name, mesh);
    };

    this.hipHeight = (L.thigh + L.shin + L.ankle) * s;
    g.add(this.pelvis);
    this.pelvis.position.y = this.hipHeight;
    put('pelvis', this.pelvis);

    // ── Legs ──
    for (const i of [0, 1] as const) {
      const side = i === 0 ? -1 : 1;
      const hip = this.hip[i], knee = this.knee[i], ankle = this.ankle[i];
      hip.position.set(side * L.hipW * s, -0.02 * s, 0);
      this.pelvis.add(hip);
      put(`thigh${i}`, hip);
      knee.position.y = -L.thigh * s;
      hip.add(knee);
      put(`shin${i}`, knee);
      ankle.position.y = -L.shin * s;
      knee.add(ankle);
      put(`foot${i}`, ankle);
    }

    // ── Trunk and head ──
    this.pelvis.add(this.spine);
    this.spine.position.y = 0.06 * s;
    put('spine', this.spine);
    this.spine.add(this.chest);
    this.chest.position.y = L.spine * s;
    put('chest', this.chest);
    this.chest.add(this.neck);
    this.neck.position.y = L.chest * s;
    this.neck.add(this.head);
    this.head.position.y = L.neck * s;
    this.head.rotation.order = 'YXZ';   // yaw then pitch: no sideways tilt when looking down and aside
    put('head', this.head);

    // ── Arms ──
    for (const i of [0, 1] as const) {
      const side = i === 0 ? -1 : 1;
      const sh = this.shoulder[i], el = this.elbow[i], wr = this.wrist[i];
      sh.position.set(side * L.shoulderW * (look.hairStyle === 'short' ? 1 : 0.94) * s, L.chest * 0.76 * s, 0);
      this.chest.add(sh);
      put(`upperArm${i}`, sh);
      el.position.y = -L.upperArm * s;
      sh.add(el);
      put(`forearm${i}`, el);
      wr.position.y = -L.forearm * s;
      el.add(wr);
      put(`hand${i}`, wr);
    }

    // Carried box (manual transport)
    this.carried = new THREE.Mesh(BOX, matOf(0xc4934a, 0.9));
    this.carried.scale.set(0.38 * s, 0.26 * s, 0.3 * s);
    this.carried.castShadow = true;
    this.carried.visible = false;
    g.add(this.carried);
    this.component = new THREE.Mesh(COMPONENT, matOf(0xb9c1c8, 0.35, 0.6));
    this.component.position.set(0.035 * s, -0.12 * s, 0.01);
    this.component.castShadow = true;
    this.component.visible = false;
    this.wrist[0].add(this.component);

    g.traverse((o) => { (o as THREE.Mesh).raycast = () => {}; });
  }

  private seg(name: string, m: THREE.Mesh) {
    const list = this.segMeshes.get(name) ?? [];
    list.push(m);
    this.segMeshes.set(name, list);
  }

  /** Rest pose: standing, arms hanging slightly forward. */
  rest() {
    this.pelvis.position.set(0, this.hipHeight, 0);
    this.pelvis.rotation.set(0, 0, 0);
    this.spine.rotation.set(0, 0, 0);
    this.chest.rotation.set(0, 0, 0);
    this.neck.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      this.shoulder[i].quaternion.setFromEuler(new THREE.Euler(0.08, 0, side * 0.08));
      this.elbow[i].quaternion.setFromEuler(new THREE.Euler(-0.18, 0, 0));
      this.wrist[i].rotation.set(0, 0, 0);
      this.hip[i].rotation.set(0, 0, 0);
      this.knee[i].rotation.set(0, 0, 0);
      this.ankle[i].rotation.set(0, 0, 0);
    }
  }

  /** Reach length of one arm (shoulder → palm). */
  get reach() { return (L.upperArm + L.forearm + L.hand * 0.55) * this.s; }

  /**
   * Trunk bend (rad) and squat (m) that bring a world point within reach of the
   * shoulders: upright for bench height, leaning over a fixture, squatting low.
   */
  leanFor(target: THREE.Vector3, maxBend = 1.05): { bend: number; squat: number } {
    this.group.updateMatrixWorld(true);
    _m.copy(this.group.matrixWorld).invert();
    const t = _v1.copy(target).applyMatrix4(_m);
    const s = this.s;
    const shoulderUp = (0.06 + L.spine + L.chest * 0.76) * s; // pelvis → shoulder line
    const reach = this.reach * 0.9;
    let bend = 0, squat = 0;
    for (let k = 0; k <= 24; k++) {
      bend = (k / 24) * maxBend;
      squat = Math.max(0, Math.min(0.3 * s, (0.7 * s - t.y) * 0.7)) * Math.min(1, bend / maxBend + 0.3);
      const py = this.hipHeight - squat;
      const sy = py + Math.cos(bend) * shoulderUp;
      const sz = Math.sin(bend) * shoulderUp;
      const d = Math.hypot(Math.max(0, Math.abs(t.x) - L.shoulderW * s * 0.6), t.y - sy, t.z - sz);
      if (d <= reach) break;
    }
    return { bend, squat };
  }

  /** Apply a trunk bend and squat (see leanFor), keeping the body balanced over the feet. */
  applyLean(bend: number, squat: number) {
    this.pelvis.position.y = this.hipHeight - squat;
    this.spine.rotation.x = bend * 0.7;
    this.chest.rotation.x = bend * 0.3;
    this.plantFeet();
  }

  /** Leg IK: keep both feet flat on the floor under the hips whatever the pelvis does. */
  plantFeet(stepL = 0, stepR = 0) {
    const s = this.s;
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const foot = this.group.localToWorld(_v3.set(side * L.hipW * s, L.ankle * s, (i === 0 ? stepL : stepR)));
      twoBone(this.hip[i], this.knee[i], L.thigh * s, L.shin * s, foot, _v2.set(0, 0, 1));
      // Foot flat: undo the leg's rotation at the ankle
      this.ankle[i].quaternion.copy(this.hip[i].quaternion).multiply(this.knee[i].quaternion)
        .premultiply(this.pelvis.quaternion).invert();
    }
  }

  /**
   * Two-bone IK: put the palm of hand `i` (0 left, 1 right) on a world point.
   * The elbow points down, back and out (pole), like a person working at a bench.
   */
  reachTo(i: 0 | 1, target: THREE.Vector3, palmDown = true) {
    const side = i === 0 ? -1 : 1;
    const a = L.upperArm * this.s, b = (L.forearm + L.hand * 0.55) * this.s;
    twoBone(this.shoulder[i], this.elbow[i], a, b, target, _v2.set(side * 0.7, -0.55, -0.45));
    // Palm faces the work (down) or the body (carrying)
    this.wrist[i].rotation.set(palmDown ? 0.35 : 0, palmDown ? 0 : side * 1.4, 0);
  }

  /** Turn the head toward a world point (yaw/pitch limited like a neck). */
  lookAt(target: THREE.Vector3) {
    this.group.updateMatrixWorld(true);
    _m.copy(this.neck.matrixWorld).invert();
    const t = _v1.copy(target).applyMatrix4(_m);
    const yaw = Math.atan2(t.x, t.z);
    const pitch = -Math.atan2(t.y - 0.12 * this.s, Math.hypot(t.x, t.z));
    this.head.rotation.set(THREE.MathUtils.clamp(pitch, -0.5, 0.7), THREE.MathUtils.clamp(yaw, -1.1, 1.1), 0);
  }

  /**
   * Walk cycle at phase `ph` (radians, 2π per two steps of together STRIDE m).
   * The foot on the floor moves back exactly as fast as the body moves
   * forward, so it stays where it was put down; the other one swings past in
   * an arc, heel first. Pelvis, trunk and arms follow the legs. `amount`
   * blends from standing (0) to walking (1).
   */
  walk(ph: number, amount = 1, carrying = false) {
    const s = this.s, A = amount, half = (STRIDE * s * STANCE) / 2;
    const feet = [0, 1].map((i) => {
      const u = (((ph / (Math.PI * 2) + (i ? 0.5 : 0)) % 1) + 1) % 1;
      if (u < STANCE) { // on the floor: heel strike, flat, heel off
        const k = u / STANCE, off = Math.max(0, (k - 0.62) / 0.38), strike = Math.max(0, 1 - k / 0.16);
        return { z: half * (1 - 2 * k), y: off * off * 0.085 + strike * 0.022, pitch: off * off * 0.62 - strike * 0.3 };
      }
      const k = (u - STANCE) / (1 - STANCE), e = k * k * (3 - 2 * k);
      return { z: half * (2 * e - 1), y: 0.085 * (1 - k) ** 2 + 0.022 * k * k + 0.07 * Math.sin(k * Math.PI), pitch: 0.62 * (1 - k) ** 2 * (1 - k) - 0.3 * k * k };
    });
    const swing = Math.cos(ph - Math.PI * 0.05); // left foot in front at 1
    this.pelvis.position.set(Math.sin(ph) * 0.018 * s * A, this.hipHeight - (0.028 + 0.025 * Math.cos(2 * ph)) * s * A, 0);
    this.pelvis.rotation.set(0, swing * 0.1 * A, Math.sin(ph) * 0.03 * A);
    this.spine.rotation.set((carrying ? -0.03 : 0.045) * A, -swing * 0.09 * A, -Math.sin(ph) * 0.025 * A);
    this.chest.rotation.set(0, -swing * 0.12 * A, 0);
    this.head.rotation.set(0, swing * 0.09 * A, 0);
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1, f = feet[i];
      const foot = this.group.localToWorld(_v3.set(side * L.hipW * s * (1 - 0.3 * A), (L.ankle + f.y * A) * s, f.z * A));
      twoBone(this.hip[i], this.knee[i], L.thigh * s, L.shin * s, foot, _v2.set(side * 0.06, 0, 1));
      this.ankle[i].quaternion.copy(this.pelvis.quaternion).multiply(this.hip[i].quaternion).multiply(this.knee[i].quaternion).invert()
        .multiply(_q.setFromAxisAngle(_v1.set(1, 0, 0), f.pitch * A));
      if (!carrying) {
        const back = (i === 0 ? 1 : -1) * swing; // against the leg on the same side
        this.shoulder[i].quaternion.setFromEuler(new THREE.Euler(0.08 + back * 0.42 * A, 0, side * 0.08));
        this.elbow[i].quaternion.setFromEuler(new THREE.Euler(-0.18 - (0.18 + Math.max(0, -back) * 0.4) * A, 0, 0));
        this.wrist[i].rotation.set(0, 0, 0);
      }
    }
    if (carrying) this.holdBox();
  }

  /** Both hands under a box held in front of the belly. */
  holdBox() {
    this.carried.visible = true;
    const s = this.s;
    this.group.updateMatrixWorld(true);
    const p = new THREE.Vector3(0, this.pelvis.position.y + 0.12 * s, 0.33 * s);
    this.carried.position.copy(p);
    const wp = (dx: number) => this.group.localToWorld(new THREE.Vector3(dx, p.y - 0.06 * s, p.z));
    this.reachTo(0, wp(-0.2 * s), false);
    this.reachTo(1, wp(0.2 * s), false);
  }

  /**
   * Ergonomic load of the current posture, RULA-like, per body region
   * (0 = fine, 1 = take care, 2 = high risk): trunk flexion, upper-arm
   * elevation, neck flexion, knee flexion.
   */
  posture(): { trunk: number; armL: number; armR: number; neck: number; legs: number } {
    const trunkDeg = THREE.MathUtils.radToDeg(this.spine.rotation.x + this.chest.rotation.x);
    const armDeg = (i: number) => {
      const d = new THREE.Vector3(0, -1, 0).applyQuaternion(this.shoulder[i].quaternion);
      return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-d.y, -1, 1)));
    };
    const neckDeg = THREE.MathUtils.radToDeg(this.head.rotation.x);
    const kneeDeg = THREE.MathUtils.radToDeg(Math.max(this.knee[0].rotation.x, this.knee[1].rotation.x));
    const lvl = (v: number, a: number, b: number) => (v >= b ? 2 : v >= a ? 1 : 0);
    return {
      trunk: lvl(trunkDeg, 20, 60), armL: lvl(armDeg(0), 45, 90), armR: lvl(armDeg(1), 45, 90),
      neck: lvl(neckDeg, 20, 35), legs: lvl(kneeDeg, 30, 60),
    };
  }

  private ergoOn = false;
  private origMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  /** Colour body regions by posture load (ergonomics view), or restore the clothes. */
  showErgonomics(on: boolean) {
    if (on) {
      const p = this.posture();
      const col = [0x2fa84f, 0xe6b800, 0xd93a2b];
      const paint = (names: string[], level: number) => {
        for (const n of names) for (const m of this.segMeshes.get(n) ?? []) {
          if (!this.origMats.has(m)) this.origMats.set(m, m.material);
          m.material = matOf(col[level], 0.6);
        }
      };
      paint(['spine', 'chest', 'pelvis'], p.trunk);
      paint(['upperArm0', 'forearm0'], p.armL);
      paint(['upperArm1', 'forearm1'], p.armR);
      paint(['thigh0', 'thigh1', 'shin0', 'shin1'], p.legs);
      this.ergoOn = true;
    } else if (this.ergoOn) {
      this.origMats.forEach((m, mesh) => { mesh.material = m; });
      this.origMats.clear();
      this.ergoOn = false;
    }
  }
}
