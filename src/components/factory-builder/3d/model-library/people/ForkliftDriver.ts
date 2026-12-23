import * as THREE from 'three';
import { box, cyl, tor } from '../../shared/helpers';
import { mat } from '../../shared/materials';
import { HumanRig } from '../../shared/HumanRig';

/** Seated truck driver at the wheel, facing −Z. */
export function buildForkliftDriver(): THREE.Group {
  const g = new THREE.Group();
  const seat = mat(0x202327, 0, 0.85), steel = mat(0x4a5060, 0.75, 0.35), rubber = mat(0x17191c, 0, 0.8);

  // ── Seat ──
  g.add(box(0.46, 0.1, 0.46, seat, 0, 0.43, 0));
  g.add(box(0.44, 0.52, 0.09, seat, 0, 0.72, -0.25, -0.12, 0, 0));
  for (const x of [-0.23, 0.23]) g.add(box(0.05, 0.08, 0.36, seat, x, 0.5, -0.02));
  g.add(box(0.3, 0.36, 0.3, steel, 0, 0.19, 0), box(0.42, 0.02, 0.42, steel, 0, 0.01, 0));

  // ── Wheel ──
  const tilt = 1.15;
  g.add(tor(0.17, 0.014, rubber, 0, 0.86, 0.4, tilt, 0, 0));
  g.add(cyl(0.035, 0.035, 0.03, 14, steel, 0, 0.86, 0.4, tilt - Math.PI / 2, 0, 0));
  g.add(box(0.32, 0.02, 0.012, steel, 0, 0.86, 0.4, tilt, 0, 0));
  g.add(cyl(0.025, 0.03, 0.78, 10, steel, 0, 0.5, 0.56, -0.42, 0, 0));

  // ── Driver ──
  const rig = new HumanRig({ shirt: 0x2c3e57, trousers: 0x33383f, skin: 0xd9a77e, hair: 0x2b1d14, hairStyle: 'short', shoes: 0x2b2622, vest: true, helmet: 0x2a66a0, gloves: 0x5b6670 });
  rig.rest();
  rig.pelvis.position.set(0, 0.585, -0.06);
  rig.spine.rotation.x = 0.05;
  rig.plantFeet(0.42, 0.42);
  rig.reachTo(0, new THREE.Vector3(-0.155, 0.9, 0.36));
  rig.reachTo(1, new THREE.Vector3(0.155, 0.9, 0.36));
  g.add(rig.group);

  const out = new THREE.Group();
  g.rotation.y = Math.PI;
  out.add(g);
  return out;
}
