import * as THREE from 'three';
import { HumanRig, STRIDE } from './HumanRig';

/**
 * What a person at a station does, driven by the station's simulated state.
 *
 *  - processing: a work cycle on the machine's work surface — both hands on
 *    the part, one hand fetching from the parts bin, fastening with small
 *    wrist turns, a glance at the HMI — leaning in as far as the work point
 *    needs (bench → upright, fixture → bent over).
 *  - idle / starved: standing with weight shifts, looking around and
 *    upstream for the next part.
 *  - blocked: hands on hips, looking downstream.
 *  - failed: bent into the machine, both hands working (repair).
 *  - setup: alternating between the machine and the HMI.
 *
 * People follow the state the station was in most of the last moment: replays
 * run hundreds of times faster than real time, and they would twitch otherwise.
 *
 * Hand targets, trunk bend and head direction all move with critically
 * damped smoothing, so state changes blend instead of snapping.
 */

export type HumanState = 'processing' | 'idle' | 'starved' | 'blocked' | 'failed' | 'setup' | 'offshift';

/** Time (s) over which a person takes in what the station does */
const REACTION = 0.45;
/** 0 → 1 with a soft start and end */
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** Up from a, there from b to c, back at d */
const visit = (u: number, a: number, b: number, c: number, d: number) => ease((u - a) / (b - a)) * (1 - ease((u - c) / (d - c)));

/** Exponential approach with time constant tau (s). */
function damp(cur: number, target: number, tau: number, dt: number) {
  return target + (cur - target) * Math.exp(-dt / Math.max(1e-3, tau));
}
function dampV(cur: THREE.Vector3, target: THREE.Vector3, tau: number, dt: number) {
  const k = 1 - Math.exp(-dt / Math.max(1e-3, tau));
  cur.lerp(target, k);
}

export interface WorkGeometry {
  /** Main work point on the part (world). */
  part: THREE.Vector3;
  /** Parts bin / supply point the hand fetches from (world). */
  bin: THREE.Vector3;
  /** HMI / control panel point (world). */
  hmi: THREE.Vector3;
  /** Where parts come from and go to, for the head (world). */
  upstream?: THREE.Vector3;
  downstream?: THREE.Vector3;
}

export class StationWorker {
  readonly rig: HumanRig;
  private t = Math.random() * 10;
  private hand: [THREE.Vector3, THREE.Vector3];
  private gaze = new THREE.Vector3();
  private bend = 0;
  private squat = 0;
  private sway = Math.random() * 6;
  private lookAround = new THREE.Vector3();
  private lookTimer = 0;
  private cycle: number;
  private state: HumanState = 'idle';
  private share = new Map<HumanState, number>();
  private pose = 0;
  private step = 0;

  private geoLocal: WorkGeometry | null = null;
  private geo: WorkGeometry;

  /**
   * `geo` is in world space, or in `frame`'s local space when a frame is given
   * (for figures inside a group that moves after construction).
   */
  constructor(rig: HumanRig, geo: WorkGeometry, cycleSeconds = 7, private frame: THREE.Object3D | null = null) {
    this.geo = geo;
    if (frame) {
      this.geoLocal = geo;
      this.geo = { part: geo.part.clone(), bin: geo.bin.clone(), hmi: geo.hmi.clone() };
    }
    this.rig = rig;
    this.cycle = cycleSeconds;
    rig.rest();
    const g = rig.group;
    g.updateMatrixWorld(true);
    this.hand = [g.localToWorld(new THREE.Vector3(-0.2, 0.85, 0.08)), g.localToWorld(new THREE.Vector3(0.2, 0.85, 0.08))];
    this.gaze.copy(geo.part);
    this.lookAround.copy(geo.part);
  }

  private local(x: number, y: number, z: number) {
    return this.rig.group.localToWorld(new THREE.Vector3(x, y, z));
  }

  update(dt: number, now: HumanState) {
    // Follow what the station did most of the time lately
    if (!this.share.has(now)) this.share.set(now, 0);
    for (const [k, v] of this.share) this.share.set(k, damp(v, k === now ? 1 : 0, REACTION, dt));
    if ((this.share.get(now) ?? 0) > (this.share.get(this.state) ?? 0) + 0.1) this.state = now;
    const state = this.state;
    if (this.frame && this.geoLocal) {
      this.frame.updateMatrixWorld(true);
      this.geo.part.copy(this.geoLocal.part).applyMatrix4(this.frame.matrixWorld);
      this.geo.bin.copy(this.geoLocal.bin).applyMatrix4(this.frame.matrixWorld);
      this.geo.hmi.copy(this.geoLocal.hmi).applyMatrix4(this.frame.matrixWorld);
    }
    const r = this.rig, s = r.s, g = this.geo;
    this.t += dt;
    const tgtL = new THREE.Vector3(), tgtR = new THREE.Vector3(), look = new THREE.Vector3();
    let wantLean: THREE.Vector3 | null = null;
    let tau = 0.25, twist = 0;
    r.component.visible = false;

    if (state === 'processing' || state === 'setup') {
      // Work cycle (fractions of the cycle)
      const u = (this.t % this.cycle) / this.cycle;
      const right = g.part.clone(), left = g.part.clone();
      // Hands on either side of the part, small manipulation motion
      const across = this.local(1, 0, 0).sub(this.local(0, 0, 0)).normalize();
      left.addScaledVector(across, -0.11 * s);
      right.addScaledVector(across, 0.11 * s);
      const jig = Math.sin(this.t * 9) * 0.012, jig2 = Math.cos(this.t * 7.3) * 0.01;
      left.y += jig; right.y += jig2;
      tgtL.copy(left); tgtR.copy(right);
      look.copy(g.part);
      if (state === 'setup') {
        // Setup: alternate machine ↔ HMI every few seconds
        if (Math.floor(this.t / 3) % 2 === 0) { tgtR.copy(g.hmi); look.copy(g.hmi); }
      } else {
        // The hand on the bin side fetches a component and brings it back, eyes first
        const fetch = visit(u, 0.18, 0.28, 0.32, 0.42), eye = visit(u, 0.15, 0.22, 0.3, 0.36);
        tgtL.lerpVectors(left, g.bin, fetch);
        tgtL.y += Math.sin(fetch * Math.PI) * 0.1;
        // Fastening: right hand turns at the part, left holds
        const fasten = visit(u, 0.44, 0.48, 0.7, 0.74);
        tgtR.y += Math.sin(this.t * 14) * 0.008 * fasten;
        twist = Math.sin(this.t * 14) * 0.6 * fasten;
        // Glance and tap at the HMI (hand on the HMI side)
        const tap = visit(u, 0.8, 0.86, 0.9, 0.97), glance = visit(u, 0.77, 0.82, 0.9, 0.95);
        tgtR.lerp(g.hmi, tap);
        tgtR.y += Math.sin(tap * Math.PI) * 0.06 + (u > 0.86 && u < 0.9 ? Math.sin(this.t * 16) * 0.012 : 0);
        look.lerp(g.bin, eye).lerp(g.hmi, glance);
        r.component.visible = u > 0.3 && u < 0.44;
      }
      wantLean = g.part;
      tau = 0.12;
    } else if (state === 'failed') {
      // Repair: bent into the machine, both hands working low
      const p = g.part.clone(); p.y -= 0.25 * s;
      const across = this.local(1, 0, 0).sub(this.local(0, 0, 0)).normalize();
      tgtL.copy(p).addScaledVector(across, -0.15 + Math.sin(this.t * 3) * 0.04);
      tgtR.copy(p).addScaledVector(across, 0.15 + Math.cos(this.t * 2.6) * 0.05);
      look.copy(p);
      wantLean = p;
    } else if (state === 'blocked') {
      // Hands on hips, looking at where the parts should go
      tgtL.copy(this.local(-0.17 * s, r.hipHeight + 0.06 * s, -0.02));
      tgtR.copy(this.local(0.17 * s, r.hipHeight + 0.06 * s, -0.02));
      look.copy(g.downstream ?? g.part);
      tau = 0.4;
    } else {
      // Idle / starved / off shift: arms down, arms crossed or hands behind the back; weight shift, looking around
      const h = r.hipHeight;
      const P: [number, number, number, number, number, number][] = [
        [-0.21, -0.12, 0.05, 0.21, -0.12, 0.05],
        [0.1, 0.33, 0.2, -0.1, 0.3, 0.235],
        [-0.05, 0.0, -0.17, 0.05, 0.03, -0.18],
      ];
      const p = P[this.pose];
      tgtL.copy(this.local(p[0] * s, h + p[1] * s, p[2] * s));
      tgtR.copy(this.local(p[3] * s, h + p[4] * s, p[5] * s));
      this.lookTimer -= dt;
      if (this.lookTimer <= 0) {
        this.lookTimer = 2 + Math.random() * 3;
        const pick = Math.random();
        if (Math.random() < 0.35) this.pose = Math.floor(Math.random() * 3);
        this.lookAround.copy(pick < 0.5 && g.upstream ? g.upstream : pick < 0.75 ? g.part : this.local((Math.random() - 0.5) * 4, 1.5, 2 + Math.random() * 2));
      }
      look.copy(state === 'starved' && g.upstream ? g.upstream : this.lookAround);
      tau = 0.35;
    }

    // Trunk: lean as far as the work needs, smoothly
    let bendT = 0, squatT = 0;
    if (wantLean) ({ bend: bendT, squat: squatT } = r.leanFor(wantLean));
    this.bend = damp(this.bend, bendT, 0.35, dt);
    this.squat = damp(this.squat, squatT, 0.35, dt);
    // Weight shift while standing
    this.sway += dt;
    const shift = Math.sin(this.sway * (wantLean ? 0.9 : 0.55)) * (wantLean ? 0.014 : 0.03) * s;
    r.pelvis.position.x = shift;
    r.pelvis.rotation.z = -shift * 1.2;
    r.applyLean(this.bend, this.squat);
    // One foot a little in front while working
    this.step = damp(this.step, wantLean ? 0.09 * s : 0.02 * s, 0.4, dt);
    r.plantFeet(this.step, -this.step);
    // Breathing
    r.chest.scale.setScalar(1 + Math.sin(this.t * 1.6) * 0.008);

    dampV(this.hand[0], tgtL, tau, dt);
    dampV(this.hand[1], tgtR, tau, dt);
    r.reachTo(0, this.hand[0]);
    r.reachTo(1, this.hand[1]);
    r.wrist[1].rotation.y = twist;
    dampV(this.gaze, look, 0.3, dt);
    r.lookAt(this.gaze);
  }
}

/**
 * A person walking along a polyline (manual transport, operators going to a
 * station), optionally carrying a box. Stride length follows speed, so feet
 * don't skate.
 */
export class Walker {
  readonly rig: HumanRig;
  private phase = Math.random() * Math.PI * 2;
  private heading = 0;
  private amount = 0;

  constructor(rig: HumanRig) {
    this.rig = rig;
    rig.rest();
  }

  /**
   * Animate the body for `distance` metres covered this frame (the caller
   * moves and turns the figure). Going and stopping blend into standing.
   */
  stride(distance: number, dt: number, carrying: boolean) {
    const moving = dt > 0 && distance / dt > 0.08;
    this.amount = damp(this.amount, moving ? 1 : 0, 0.12, dt);
    this.phase += (distance / (STRIDE * this.rig.s)) * Math.PI * 2;
    this.rig.carried.visible = carrying;
    this.rig.walk(this.phase, this.amount < 0.02 ? 0 : this.amount, carrying);
  }

  /** Move to `pos` (world, on the floor) this frame; `carrying` shows the box. */
  step(pos: THREE.Vector3, dt: number, carrying: boolean) {
    const g = this.rig.group;
    const dx = pos.x - g.position.x, dz = pos.z - g.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      const want = Math.atan2(dx, dz);
      const d = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
      this.heading += d * Math.min(1, dt * 8);
    }
    g.position.set(pos.x, 0, pos.z);
    g.rotation.y = this.heading;
    this.stride(dist, dt, carrying);
  }
}
