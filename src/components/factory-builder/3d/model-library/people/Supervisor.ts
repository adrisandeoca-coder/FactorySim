import * as THREE from 'three';
import { box } from '../../shared/helpers';
import { mat } from '../../shared/materials';
import { posedHuman } from '../../shared/HumanPose';

/** Shift supervisor checking a tablet. */
export function buildSupervisor(): THREE.Group {
  const g = new THREE.Group();
  g.add(posedHuman(
    { shirt: 0xe4e8ec, trousers: 0x2c3442, skin: 0xe0b896, hair: 0x4a3020, hairStyle: 'short', shoes: 0x2b2622, helmet: 0xf3f4f4, vest: true },
    { left: [-0.13, 1.13, 0.31], right: [0.1, 1.17, 0.31], look: [0, 1.15, 0.36], stepL: 0.06, stepR: -0.05 },
  ).group);
  const tilt = -0.75;
  g.add(box(0.27, 0.19, 0.012, mat(0x22262b, 0.3, 0.5), 0, 1.15, 0.34, tilt, 0, 0));
  g.add(box(0.245, 0.165, 0.004, mat(0xbfe0f2, 0, 0.3, { emissive: 0x4b90b5, emissiveIntensity: 0.5 }), 0, 1.156, 0.334, tilt, 0, 0));
  return g;
}
