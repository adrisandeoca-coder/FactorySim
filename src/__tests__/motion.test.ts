import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { HumanRig, lookFor } from '../components/factory-builder/3d/shared/HumanRig';
import { StationWorker, Walker, type HumanState } from '../components/factory-builder/3d/shared/HumanBehaviour';
import { pathLength, roundCorners, samplePolyline } from '../components/factory-builder/3d/shared/Polyline';
import { PartAnimator, type CarrierKind } from '../components/factory-builder/3d/shared/PartAnimator';

const dt = 1 / 60;
const V = (x: number, z: number) => new THREE.Vector3(x, 0, z);

describe('motion', () => {
  it('keeps the foot on the floor where it was put down', () => {
    const rig = new HumanRig(lookFor(0)), walker = new Walker(rig), g = new THREE.Group();
    g.add(rig.group);
    let slid = 0, walked = 0, before: THREE.Vector3[] = [];
    for (let i = 0; i < 400; i++) {
      g.position.z += 1.6 * dt;
      walker.stride(1.6 * dt, dt, false);
      g.updateMatrixWorld(true);
      const feet = [0, 1].map((k) => rig.ankle[k].getWorldPosition(new THREE.Vector3()));
      const down = feet[0].y < feet[1].y ? 0 : 1;
      if (i > 90) { slid += Math.abs(feet[down].z - before[down].z); walked += 1.6 * dt; }
      before = feet;
    }
    expect(slid / walked).toBeLessThan(0.12);
  });

  it('rounds corners without moving the ends', () => {
    const path = [V(0, 0), V(4, 0), V(4, 3)], round = roundCorners(path, 0.4), total = pathLength(round), at = new THREE.Vector3();
    expect(round[0]).toEqual(path[0]);
    expect(round[round.length - 1]).toEqual(path[2]);
    let last = samplePolyline(round, total, 0, at);
    for (let d = 0; d < total; d += 0.02) {
      const h = samplePolyline(round, total, d / total, at);
      expect(Math.abs(h - last)).toBeLessThan(0.3);
      last = h;
    }
  });

  it('shows the work of a station that switches state faster than a person can', () => {
    const p = new THREE.Vector3(0, 1, 0.5), w = new StationWorker(new HumanRig(lookFor(1)), { part: p, bin: p, hmi: p });
    const seen = w as unknown as { state: HumanState };
    let changes = 0, was = seen.state;
    for (let i = 0; i < 600; i++) { w.update(dt, i % 8 < 6 ? 'processing' : 'starved'); if (seen.state !== was) { changes++; was = seen.state; } }
    expect(seen.state).toBe('processing');
    expect(changes).toBe(1);
  });

  it.each<CarrierKind>(['forklift', 'agv', 'person'])('%s brings its load there and comes back to its place', (kind) => {
    const scene = new THREE.Scene(), a = new PartAnimator(scene, 0.8), n = (id: string) => ({ id, name: id });
    a.setModel({ stations: [n('A'), n('B')], buffers: [], extraNodes: [], connections: [{ source: 'A', target: 'B' }] }, () => false);
    a.setLanes(new Map([['A->B', { kind, path: [V(0, 0), V(5, 0), V(5, 4)] }]]));
    a.addEvents([
      { type: 'processing_complete', entity_id: 'A', time: 1, details: { product_id: 'p' } },
      { type: 'processing_start', entity_id: 'B', time: 2, details: { product_id: 'p' } },
    ]);
    const mesh = scene.children[0];
    let far = 0, fastest = 0, x = 0, z = 0;
    for (let i = 0; i < 60 * 25; i++) {
      a.update(dt, i * dt);
      fastest = Math.max(fastest, Math.hypot(mesh.position.x - x, mesh.position.z - z) / dt);
      ({ x, z } = mesh.position);
      far = Math.max(far, z);
    }
    expect(far).toBeCloseTo(4, 1);
    expect(Math.hypot(x, z)).toBeLessThan(0.02);
    expect(fastest).toBeLessThan(2.7);
  });
});
