import * as THREE from 'three';
import { HumanRig, type HumanLook } from './HumanRig';

/** A still person for scenery and the model library: hands and eyes on given points (own frame, faces +Z). */
export function posedHuman(look: HumanLook, pose: { left?: [number, number, number]; right?: [number, number, number]; look?: [number, number, number]; bend?: number; stepL?: number; stepR?: number } = {}): HumanRig {
  const rig = new HumanRig(look);
  const v = (p: [number, number, number]) => new THREE.Vector3(...p);
  rig.group.remove(rig.carried);
  rig.wrist[0].remove(rig.component);
  rig.rest();
  rig.applyLean(pose.bend ?? 0, 0);
  rig.pelvis.position.y -= 0.012; // knees not locked
  rig.plantFeet(pose.stepL ?? 0.03, pose.stepR ?? -0.03);
  if (pose.left) rig.reachTo(0, v(pose.left));
  if (pose.right) rig.reachTo(1, v(pose.right));
  if (pose.look) rig.lookAt(v(pose.look));
  rig.group.updateMatrixWorld(true);
  return rig;
}
