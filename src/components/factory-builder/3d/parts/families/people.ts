import { family, INK as I } from '../Solid';
import { HumanRig, lookFor, type HumanLook } from '../../shared/HumanRig';
import { posedHuman } from '../../shared/HumanPose';

const bare = (rig: HumanRig, box = false) => { rig.wrist[0].remove(rig.component); if (!box) rig.group.remove(rig.carried); return rig.group; };
const at = (i: number): HumanLook => ({ ...lookFor(i), build: 0.96 + (i % 4) * 0.02 });

export const PEOPLE = family('people', (add) => {
  const names = ['technician with helmet', 'engineer', 'logistics worker', 'assembler', 'mechanic', 'maintenance worker'];
  names.forEach((n, i) => {
    add(`stand-${i}`, `Person standing, ${n}`, 'human worker operator', (s) => { s.model(posedHuman(at(i)).group); });
    add(`walk-${i}`, `Person walking, ${n}`, 'human worker pedestrian', (s) => { const r = new HumanRig(at(i)); r.rest(); r.walk(0.4 + i * 1.1); s.model(bare(r)); });
  });
  for (const i of [0, 2, 5]) add(`carry-${i}`, `Person carrying a box, ${names[i]}`, 'human worker', (s) => { const r = new HumanRig(at(i)); r.rest(); r.walk(0.6, 1, true); s.model(bare(r, true)); });
  for (const i of [1, 3, 4]) add(`work-${i}`, `Person working at a bench, ${names[i]}`, 'human worker assembly', (s) => { s.model(posedHuman(at(i), { left: [-0.14, 0.98, 0.42], right: [0.15, 0.98, 0.42], look: [0, 0.95, 0.6], bend: 0.14 }).group); });
  add('point', 'Person pointing', 'human supervisor explain', (s) => { s.model(posedHuman(at(5), { left: [-0.35, 1.5, 0.5], look: [-0.7, 1.55, 1], stepL: 0.06 }).group); });
  add('tablet', 'Supervisor with tablet', 'human manager audit', (s) => { s.model(posedHuman({ ...at(0), shirt: 0xe4e8ec, vest: true }, { left: [-0.13, 1.13, 0.31], right: [0.1, 1.17, 0.31], look: [0, 1.15, 0.36] }).group).box(I.black, [0.27, 0.19, 0.012], [0, 1.15, 0.34], [-0.75, 0, 0]).box(I.lit, [0.245, 0.165, 0.004], [0, 1.156, 0.334], [-0.75, 0, 0]); });
  add('crossed', 'Person with arms crossed', 'human waiting', (s) => { const r = posedHuman(at(4), { left: [0.1, 1.27, 0.2], right: [-0.1, 1.24, 0.235], look: [0.3, 1.6, 2] }); s.model(r.group); });
  add('crouch', 'Technician crouching', 'human maintenance repair', (s) => { const r = new HumanRig(at(0)); r.rest(); r.applyLean(0.55, 0.42 * r.s); r.group.updateMatrixWorld(true); const p = (x: number, y: number, z: number) => r.group.localToWorld(r.group.position.clone().set(x, y, z)); r.reachTo(0, p(-0.14, 0.45, 0.6)); r.reachTo(1, p(0.14, 0.45, 0.6)); r.lookAt(p(0, 0.4, 0.8)); s.model(bare(r)); });
  add('talk', 'Two people talking', 'human meeting', (s) => { s.model(posedHuman(at(1), { left: [-0.2, 1.2, 0.3], look: [0, 1.6, 1] }).group, [-0.45, 0, 0], Math.PI / 2).model(posedHuman(at(4), { left: [0.1, 1.27, 0.2], right: [-0.1, 1.24, 0.235], look: [0, 1.6, 1] }).group, [0.45, 0, 0], -Math.PI / 2); });
});
