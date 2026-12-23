/**
 * FactorySim's own machine models, generated from code (no outside assets).
 *
 *   mkdir /tmp/ok && cd /tmp/ok && npm init -y
 *   npm i three@0.183.2 @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1
 *   cp <repo>/scripts/ownkit/*.mjs . && node build.mjs <repo>/src/assets/ownkit
 */
import fs from 'node:fs';
import path from 'node:path';
import { machine, write, feet, hmi, louvre, hazard, LOOP as T } from './kit.mjs';

const LIGHT = 0xd9dcda, BLUE = 0x24527a, DARK = 0x3a3e42, BLACK = 0x1b1d20, STEEL = 0xb4bbc1, CHROME = 0xe2e6ea, YELLOW = 0xf2b300, ORANGE = 0xd8641c, SMOKE = 0x59707d;
const range = (n) => [...Array(n).keys()];

function laserCutter() {
  const m = machine();
  feet(m, [-1.85, -0.5, 0.85, 2.15], [-0.9, 0.9]);
  // base, cabin 3 m wide, shuttle table out to the right
  m.box('paint', DARK, [3.0, 0.14, 2.1], [-0.5, 0.12, 0]).box('paint', LIGHT, [3.0, 0.62, 0.06], [-0.5, 0.5, 1.02]).box('paint', LIGHT, [3.0, 0.62, 0.06], [-0.5, 0.5, -1.02]);
  m.box('paint', LIGHT, [0.06, 1.9, 2.1], [-1.98, 1.13, 0]).box('paint', LIGHT, [3.0, 1.9, 0.05], [-0.5, 1.13, -1.03]);
  m.box('paint', BLUE, [3.02, 0.1, 0.07], [-0.5, 0.84, 1.03]).box('paint', BLUE, [3.04, 0.14, 0.12], [-0.5, 2.07, 1.0]).box('paint', LIGHT, [3.04, 0.14, 0.5], [-0.5, 2.07, -0.8]);
  for (const x of [-1.98, 0.98]) m.box('paint', BLUE, [0.1, 1.3, 0.09], [x, 1.46, 1.02]).box('paint', LIGHT, [0.08, 0.1, 2.06], [x, 2.07, 0]);
  m.box('paint', LIGHT, [0.06, 0.95, 2.1], [0.98, 1.6, 0]).box('paint', LIGHT, [0.06, 0.5, 2.1], [0.98, 0.45, 0]);
  m.box('paint', DARK, [0.07, 1.2, 0.05], [-0.5, 1.46, 1.03]);
  // laser-safe windows in the two sliding doors, and in the roof
  for (const x of [-1.23, 0.23]) {
    m.box('glass', 0x6d9c5a, [1.32, 1.02, 0.015], [x, 1.46, 1.03], undefined, 0.003);
    for (const dy of [-0.55, 0.55]) m.box('paint', DARK, [1.4, 0.06, 0.04], [x, 1.46 + dy, 1.035]);
    m.box('metal', STEEL, [0.03, 0.32, 0.04], [x > 0 ? x - 0.62 : x + 0.62, 1.4, 1.08]);
  }
  m.box('glass', 0x9fb7c2, [2.9, 0.015, 1.5], [-0.5, 2.1, 0.2], undefined, 0.003);
  for (const x of [-1.25, -0.5, 0.25]) m.box('paint', LIGHT, [0.05, 0.05, 1.5], [x, 2.1, 0.2]);
  // cutting table: frame, slats, sheet with the contours already cut
  for (const z of [-0.8, 0.8]) m.box('metal', 0x6b7278, [4.0, 0.12, 0.08], [0.1, 0.78, z]);
  for (const x of [1.6, 2.1]) m.box('paint', DARK, [0.09, 0.7, 1.66], [x, 0.4, 0], undefined);
  for (const i of range(26)) m.box('metal', 0x7d8388, [0.012, 0.1, 1.56], [-1.75 + i * 0.152, 0.81, 0], undefined, 0.002);
  m.box('metal', 0xcfd5d9, [2.35, 0.008, 1.35], [-0.55, 0.866, 0], undefined, 0.002);
  for (const i of range(5)) for (const j of range(3)) {
    m.ring('paint', 0x33383c, 0.15, 0.004, [-1.45 + i * 0.44, 0.871, -0.43 + j * 0.43], 'y', 18);
    m.ring('paint', 0x33383c, 0.05, 0.003, [-1.45 + i * 0.44, 0.871, -0.43 + j * 0.43], 'y', 12);
  }
  // cut parts waiting on the shuttle end
  for (const i of range(3)) for (const j of range(3)) m.cyl('metal', 0xc3cace, 0.14, 0.012 + 0.012 * ((i + j) % 3), [1.35 + i * 0.32, 0.872, -0.42 + j * 0.42], 'y', { seg: 18 });
  hazard(m, 1.6, [2.15, 0.68, 0], 'z');
  // rails, gantry and head
  for (const z of [-0.86, 0.86]) m.box('paint', DARK, [2.8, 0.16, 0.1], [-0.5, 0.98, z]).box('metal', CHROME, [2.8, 0.03, 0.04], [-0.5, 1.075, z]);
  const gantry = m.part('Gantry', [-1.45, 1.2, 0]);
  gantry.box('paint', LIGHT, [0.26, 0.2, 1.84], [0, 0.03, 0]).box('paint', BLUE, [0.27, 0.05, 1.7], [0, 0.03, 0]).box('metal', CHROME, [0.02, 0.03, 1.66], [0.14, 0.08, 0]).box('metal', CHROME, [0.02, 0.03, 1.66], [0.14, -0.03, 0]);
  for (const z of [-0.86, 0.86]) gantry.box('paint', DARK, [0.34, 0.12, 0.14], [0, -0.08, z]);
  const head = gantry.part('CuttingHead', [0.2, 0, -0.43]);
  head.box('paint', 0x2d3135, [0.12, 0.34, 0.16], [0, 0.05, 0]).cyl('metal', STEEL, 0.045, 0.16, [0, -0.18, 0]).cyl('metal', 0xc08a3e, 0.012, 0.06, [0, -0.29, 0], 'y', { r2: 0.035, seg: 14 });
  head.cyl('glow', 0xfff2c4, 0.022, 0.012, [0, -0.325, 0], 'y', { seg: 12 }).hose('paint', BLACK, 0.018, [[0, 0.2, 0], [0, 0.42, 0.05], [-0.15, 0.45, 0.18], [-0.2, 0.16, 0.25]]);
  const cols = 5, step = T / (cols * 2);
  const gx = [], hz = [];
  for (const i of range(cols)) { const x = i * 0.44, a = i % 2 ? 0.86 : 0, b = i % 2 ? 0 : 0.86; gx.push([i * step * 1.6, x, 0, 0], [(i + 0.8) * step * 1.6, x, 0, 0]); hz.push([i * step * 1.6, 0, 0, a], [(i + 0.8) * step * 1.6, 0, 0, b]); }
  gantry.slide(...gx, [T, 0, 0, 0]); head.slideEven(...hz, [T, 0, 0, 0]);
  // laser source, chiller and panel
  m.box('paint', LIGHT, [0.55, 1.55, 1.0], [-2.32, 0.85, -0.5]).box('paint', BLUE, [0.56, 0.08, 1.01], [-2.32, 1.5, -0.5]).box('paint', DARK, [0.5, 0.95, 0.75], [-2.32, 0.52, 0.45]);
  louvre(m, 0x8d9396, [0.42, 0.6], [-2.32, 0.55, 0.83], 9); m.cyl('paint', BLACK, 0.2, 0.03, [-2.32, 1.01, 0.45]).ring('metal', STEEL, 0.2, 0.012, [-2.32, 1.03, 0.45]);
  m.cyl('metal', 0x8d9599, 0.11, 0.9, [-2.05, 2.3, -0.75], 'x').cyl('metal', 0x8d9599, 0.11, 0.2, [-1.6, 2.2, -0.75]).ball('metal', 0x8d9599, 0.115, [-1.6, 2.3, -0.75]).cyl('metal', 0x8d9599, 0.11, 0.75, [-2.5, 1.98, -0.75]).ball('metal', 0x8d9599, 0.115, [-2.5, 2.3, -0.75]);
  m.bar('paint', DARK, [1.0, 1.75, 1.0], [1.28, 1.75, 1.12], 0.06, 0.06).box('paint', DARK, [0.05, 0.25, 0.05], [1.28, 1.63, 1.12]); hmi(m, [1.28, 1.38, 1.13], 0.2);
  return m;
}

function injectionMolder() {
  const m = machine();
  feet(m, [-2.1, -0.7, 0.7, 2.1], [-0.45, 0.45], 0.07);
  m.box('paint', LIGHT, [4.5, 0.55, 1.15], [0, 0.35, 0]).box('paint', DARK, [4.52, 0.1, 1.17], [0, 0.11, 0]).box('paint', BLUE, [4.52, 0.07, 1.17], [0, 0.6, 0]);
  for (const x of [-1.75, -0.75, 1.0, 1.85]) m.box('paint', 0xc4c8c6, [0.7, 0.32, 0.02], [x, 0.36, 0.58]).box('metal', 0x4b5157, [0.1, 0.02, 0.02], [x, 0.47, 0.595]);
  // clamp unit: rear platen, toggle, moving platen, fixed platen, four tie bars
  const Y = 1.12;
  for (const y of [-0.3, 0.3]) for (const z of [-0.33, 0.33]) {
    m.cyl('metal', CHROME, 0.045, 1.95, [-1.1, Y + y, z], 'x');
    for (const x of [-2.12, -0.05]) m.cyl('metal', 0x6d747a, 0.075, 0.1, [x, Y + y, z], 'x', { seg: 6 });
  }
  m.box('paint', BLUE, [0.24, 0.88, 0.92], [-1.94, Y, 0], undefined, 0.03).box('paint', BLUE, [0.26, 0.92, 0.95], [-0.2, Y, 0], undefined, 0.03);
  m.box('metal', 0x8d959b, [0.2, 0.5, 0.48], [-0.43, Y, 0]).box('metal', 0x5b6268, [0.03, 0.52, 0.5], [-0.35, Y, 0]);
  m.cyl('metal', CHROME, 0.05, 0.3, [-2.2, Y, 0], 'x').cyl('paint', DARK, 0.11, 0.32, [-2.3, Y, 0], 'x');
  const mv = m.part('MovingPlaten', [-0.93, Y, 0]);
  mv.box('paint', BLUE, [0.22, 0.86, 0.92], [0, 0, 0], undefined, 0.03).box('metal', 0x8d959b, [0.2, 0.5, 0.48], [0.21, 0, 0]);
  for (const y of [-0.12, 0.12]) mv.box('metal', 0x3f454a, [0.02, 0.14, 0.24], [0.312, y, 0]);
  for (const z of [-0.18, 0.18]) mv.cyl('metal', CHROME, 0.022, 0.1, [0.35, 0.18, z], 'x', { seg: 12 });
  for (const y of [-0.17, 0.17]) mv.box('metal', 0x737b81, [0.5, 0.09, 0.4], [-0.33, y * 1.4, 0], undefined, 0.02);
  const OPEN = -0.4, k = [[0, 0], [2.6, 0], [3.3, OPEN], [5.2, OPEN], [T, 0]];
  mv.pos[0] = -0.88 + 0.03; mv.slide(...k.map(([t, x]) => [t, x, 0, 0]));
  const ej = mv.part('Ejector', [0.18, 0, 0]);
  for (const y of [-0.12, 0.12]) for (const z of [-0.07, 0.07]) ej.cyl('metal', CHROME, 0.012, 0.22, [0, y, z], 'x', { seg: 8 });
  ej.slide([0, 0, 0, 0], [3.4, 0, 0, 0], [3.7, 0.12, 0, 0], [4.1, 0, 0, 0], [T, 0, 0, 0]);
  // injection unit: barrel with heater bands, hopper, screw drive
  m.box('metal', 0x6b7278, [1.9, 0.08, 0.6], [1.15, 0.67, 0]);
  for (const z of [-0.22, 0.22]) m.cyl('metal', CHROME, 0.03, 1.8, [1.12, 0.78, z], 'x', { seg: 14 });
  const inj = m.part('InjectionUnit', [0.3, Y, 0]);
  inj.cyl('metal', STEEL, 0.075, 0.95, [0.48, 0, 0], 'x').cyl('metal', 0x8d8f8c, 0.02, 0.16, [-0.07, 0, 0], 'x', { r2: 0.07, seg: 16, rot: [0, 0, -Math.PI / 2] });
  for (const i of range(5)) inj.cyl('paint', i % 2 ? 0xa8713a : 0xb98045, 0.1, 0.12, [0.12 + i * 0.16, 0, 0], 'x').box('paint', BLACK, [0.05, 0.04, 0.05], [0.12 + i * 0.16, 0.11, 0]);
  inj.box('paint', BLUE, [0.34, 0.5, 0.58], [1.06, -0.05, 0], undefined, 0.03).cyl('paint', DARK, 0.17, 0.42, [1.44, 0, 0], 'x', { seg: 24 }).cyl('metal', STEEL, 0.19, 0.05, [1.24, 0, 0], 'x', { seg: 24 });
  for (const i of range(5)) inj.cyl('paint', 0x4a4f54, 0.18, 0.02, [1.32 + i * 0.07, 0, 0], 'x', { seg: 24 });
  inj.cyl('metal', STEEL, 0.06, 0.16, [1.02, 0.28, 0]).lathe('metal', 0xc9ced2, [[0.05, 0], [0.24, 0.3], [0.24, 0.62], [0.0, 0.64]], [1.02, 0.35, 0]).ring('metal', STEEL, 0.24, 0.012, [1.02, 0.97, 0]).box('glass', 0x9fc7da, [0.1, 0.2, 0.02], [1.02, 0.8, 0.24], undefined, 0.002);
  inj.slide([0, 0.0, 0, 0], [0.4, -0.05, 0, 0], [2.4, -0.05, 0, 0], [3, 0.08, 0, 0], [5.4, 0.08, 0, 0], [T, 0, 0, 0]);
  // guards: fixed one behind, sliding operator gate with window in front
  m.box('paint', LIGHT, [2.3, 0.95, 0.03], [-1.05, 1.14, -0.56]).box('paint', LIGHT, [2.35, 0.05, 0.06], [-1.05, 1.66, 0.56]).box('paint', LIGHT, [2.35, 0.05, 0.06], [-1.05, 1.66, -0.56]);
  for (const x of [-2.2, 0.1]) for (const z of [-0.56, 0.56]) m.box('paint', LIGHT, [0.06, 1.05, 0.06], [x, 1.14, z]);
  m.box('glass', 0x9fb7c2, [1.0, 0.86, 0.012], [-1.65, 1.17, 0.56], undefined, 0.002).box('glass', 0x9fb7c2, [1.08, 0.86, 0.012], [-0.5, 1.17, 0.58], undefined, 0.002);
  for (const [x, w] of [[-1.65, 1.06], [-0.5, 1.14]]) { for (const y of [0.72, 1.6]) m.box('paint', YELLOW, [w, 0.045, 0.03], [x, y, 0.58]); for (const e of [-1, 1]) m.box('paint', YELLOW, [0.045, 0.9, 0.03], [x + e * w / 2, 1.16, 0.58]); }
  m.box('metal', STEEL, [0.03, 0.3, 0.05], [-0.95, 1.15, 0.62]);
  m.box('paint', LIGHT, [1.5, 0.2, 1.1], [1.55, 0.72, 0]).box('paint', LIGHT, [0.55, 1.05, 0.5], [1.98, 1.32, -0.28]); louvre(m, 0x8d9396, [0.42, 0.5], [1.98, 1.4, -0.02], 7);
  // sprue-picker robot on the fixed platen
  m.box('paint', 0x2d3135, [0.2, 0.32, 0.2], [-0.2, 1.75, 0]).box('paint', LIGHT, [0.16, 0.14, 1.7], [-0.2, 1.98, -0.35]).box('metal', CHROME, [0.02, 0.05, 1.6], [-0.29, 1.98, -0.35]);
  const car = m.part('PickerCarriage', [-0.42, 1.98, 0]);
  car.box('paint', 0x2d3135, [0.24, 0.2, 0.22], [0, 0, 0]);
  const arm = car.part('PickerArm', [-0.16, 0, 0]);
  arm.box('metal', STEEL, [0.06, 1.0, 0.06], [0, 0.45, 0]).box('paint', ORANGE, [0.05, 0.12, 0.2], [0, -0.1, 0]);
  for (const z of [-0.07, 0.07]) arm.cyl('paint', BLACK, 0.025, 0.05, [0.045, -0.1, z], 'x', { seg: 10 });
  car.slide([0, 0, 0, 0], [4.4, 0, 0, 0], [5.0, 0, 0, -1.0], [5.4, 0, 0, -1.0], [T, 0, 0, 0]);
  arm.slide([0, 0, 0, 0], [3.3, 0, 0, 0], [3.7, 0, -0.72, 0], [4.0, 0, -0.72, 0], [4.4, 0, 0, 0], [T, 0, 0, 0]);
  m.bar('paint', DARK, [0.25, 0.62, 0.6], [0.25, 1.2, 0.66], 0.07, 0.05); hmi(m, [0.25, 1.4, 0.7]);
  return m;
}

function dieCaster() {
  const m = machine();
  feet(m, [-2.4, -0.8, 0.8, 2.2], [-0.55, 0.55], 0.08);
  m.box('paint', DARK, [4.9, 0.42, 1.3], [-0.1, 0.27, 0], undefined, 0.02).box('metal', 0x5b6268, [2.6, 0.05, 0.9], [-1.1, 0.5, 0]);
  const Y = 1.25;
  for (const y of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) {
    m.cyl('metal', CHROME, 0.07, 2.75, [-1.15, Y + y, z], 'x', { seg: 24 });
    for (const x of [-2.56, 0.3]) m.cyl('metal', 0x565c61, 0.12, 0.16, [x, Y + y, z], 'x', { seg: 6 });
  }
  m.box('paint', ORANGE, [0.34, 1.3, 1.3], [-2.3, Y, 0], undefined, 0.05).box('paint', ORANGE, [0.36, 1.36, 1.34], [0.04, Y, 0], undefined, 0.05);
  for (const z of [-0.2, 0.2]) m.box('paint', 0xb34f13, [0.06, 1.0, 0.05], [0.25, Y, z]);
  m.box('metal', 0x73797e, [0.3, 0.72, 0.72], [-0.29, Y, 0]).box('metal', 0x4c5257, [0.02, 0.5, 0.46], [-0.445, Y, 0]);
  m.cyl('paint', DARK, 0.17, 0.6, [-2.72, Y, 0], 'x', { seg: 24 }).cyl('metal', STEEL, 0.2, 0.06, [-2.46, Y, 0], 'x', { seg: 24 });
  const mv = m.part('MovingPlaten', [-1.02, Y, 0]);
  mv.box('paint', ORANGE, [0.32, 1.26, 1.3], [0, 0, 0], undefined, 0.05).box('metal', 0x73797e, [0.38, 0.72, 0.72], [0.35, 0, 0]);
  mv.box('metal', 0xc9ced1, [0.04, 0.36, 0.34], [0.55, 0.02, 0]).cyl('metal', 0xc9ced1, 0.07, 0.07, [0.57, -0.24, 0], 'x');
  for (const y of [-0.3, 0.3]) mv.box('metal', 0x646b71, [0.42, 0.13, 0.62], [-0.33, y, 0], undefined, 0.03).cyl('metal', CHROME, 0.05, 0.7, [-0.5, y, 0], 'z', { seg: 14 });
  mv.cyl('metal', CHROME, 0.07, 1.2, [-0.75, 0, 0], 'x');
  mv.pos[0] = -1.06; mv.slide([0, 0.06, 0, 0], [2.9, 0.06, 0, 0], [3.7, -0.45, 0, 0], [5.1, -0.45, 0, 0], [T, 0.06, 0, 0]);
  // shot end: sleeve with pouring hole, plunger, shot cylinder and accumulator
  m.cyl('metal', 0x7d8489, 0.1, 0.6, [0.5, Y - 0.24, 0], 'x').box('paint', 0x111315, [0.13, 0.02, 0.09], [0.62, Y - 0.14, 0], undefined, 0.004);
  m.box('paint', DARK, [1.9, 0.14, 0.5], [1.3, 0.72, 0]).box('paint', ORANGE, [0.16, 0.55, 0.62], [1.45, Y - 0.24, 0], undefined, 0.03).cyl('paint', LIGHT, 0.17, 0.75, [1.92, Y - 0.24, 0], 'x', { seg: 24 }).cyl('metal', STEEL, 0.2, 0.06, [2.3, Y - 0.24, 0], 'x', { seg: 24 });
  for (const y of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) m.cyl('metal', CHROME, 0.025, 0.95, [0.9, Y - 0.24 + y, z], 'x', { seg: 12 });
  for (const z of [-0.36, -0.62]) m.cyl('paint', YELLOW, 0.11, 1.15, [2.05, 1.05, z], 'y', { seg: 20 }).ball('paint', YELLOW, 0.11, [2.05, 1.625, z]).cyl('metal', STEEL, 0.03, 0.1, [2.05, 1.77, z], 'y', { seg: 10 });
  m.hose('paint', BLACK, 0.03, [[2.05, 0.5, -0.36], [2.3, 0.45, -0.2], [2.45, 0.7, 0], [2.33, Y - 0.24, 0]]);
  const plunger = m.part('ShotPlunger', [1.05, Y - 0.24, 0]);
  plunger.cyl('metal', CHROME, 0.04, 0.95, [0.1, 0, 0], 'x').cyl('metal', 0xb87a45, 0.082, 0.12, [-0.32, 0, 0], 'x');
  plunger.slide([0, 0, 0, 0], [1.5, 0, 0, 0], [1.9, -0.12, 0, 0], [2.05, -0.36, 0, 0], [3.4, -0.36, 0, 0], [4.4, 0, 0, 0], [T, 0, 0, 0]);
  // holding furnace, ladle on a swinging arm
  const F = [0.95, 0, 1.15];
  m.cyl('paint', LIGHT, 0.46, 0.8, [F[0], 0.42, F[2]], 'y', { seg: 28 }).cyl('paint', ORANGE, 0.475, 0.1, [F[0], 0.74, F[2]], 'y', { seg: 28 }).lathe('paint', 0x6a625b, [[0.44, 0], [0.45, 0.06], [0.3, 0.06], [0.28, -0.06]], [F[0], 0.82, F[2]], undefined, 28).cyl('glow', 0xff6a1a, 0.285, 0.02, [F[0], 0.835, F[2]], 'y', { seg: 28 });
  for (const i of range(6)) m.box('paint', DARK, [0.04, 0.55, 0.03], [F[0] + 0.465 * Math.sin(i * 1.047), 0.38, F[2] + 0.465 * Math.cos(i * 1.047)], [0, i * 1.047, 0]);
  m.box('paint', LIGHT, [0.24, 1.6, 0.24], [1.72, 0.85, 0.72]).cyl('paint', DARK, 0.15, 0.1, [1.72, 1.7, 0.72]);
  // the ladle circles the post: over the bath at 0 deg, over the pouring hole at -90
  const P = [1.72, 1.8, 0.72], v0 = [F[0] - P[0], F[2] - P[2]], v1 = [0.62 - P[0], 0 - P[2]];
  const R0 = Math.hypot(...v0), R1 = Math.hypot(...v1), a0 = Math.atan2(-v0[1], v0[0]) * 180 / Math.PI, a1 = Math.atan2(-v1[1], v1[0]) * 180 / Math.PI;
  const swing = a1 - a0 < -180 ? a1 - a0 + 360 : a1 - a0 > 180 ? a1 - a0 - 360 : a1 - a0;
  const boom = m.part('LadleArm', P);
  const dir = [v0[0] / R0, v0[1] / R0];
  boom.cyl('paint', ORANGE, 0.12, 0.16, [0, 0, 0]).bar('paint', ORANGE, [0, 0.03, 0], [dir[0] * 1.35, 0.03, dir[1] * 1.35], 0.1, 0.1);
  boom.turn([0, 1, 0], [0, 0], [0.7, 0], [1.3, swing], [2.0, swing], [2.8, 0], [T, 0]);
  const rod = boom.part('LadleRod', [dir[0] * R0, 0, dir[1] * R0]);
  rod.box('paint', 0x2d3135, [0.16, 0.18, 0.16], [0, 0.03, 0]).cyl('metal', CHROME, 0.025, 1.0, [0, 0.0, 0], 'y', { seg: 12 });
  const ladle = rod.part('Ladle', [0, -0.52, 0]); // tips over the pouring hole
  ladle.lathe('metal', 0x7b7068, [[0.02, -0.1], [0.08, -0.08], [0.11, 0.02], [0.095, 0.02], [0.07, -0.06], [0.0, -0.07]], [0, 0, 0], undefined, 18).cyl('glow', 0xff8a2a, 0.088, 0.008, [0, 0.005, 0], 'y', { seg: 18 });
  ladle.turn([0, 0, 1], [0, 0], [1.35, 0], [1.7, 62], [1.95, 62], [2.2, 0], [T, 0]);
  const ext = R1 - R0;
  rod.slide([0, 0, -0.42, 0], [0.4, 0, 0.1, 0], [0.7, 0, 0.1, 0], [1.3, dir[0] * ext, 0.1, dir[1] * ext], [2.0, dir[0] * ext, 0.1, dir[1] * ext], [2.8, 0, 0.1, 0], [5.2, 0, 0.1, 0], [T, 0, -0.42, 0]);
  // die spray, back guard and gate, cabinet
  m.box('paint', LIGHT, [2.6, 1.35, 0.04], [-1.15, 1.35, -0.78]);
  for (const x of [-2.45, 0.15]) m.box('paint', DARK, [0.07, 1.5, 0.07], [x, 1.25, 0.78]);
  m.box('paint', DARK, [2.67, 0.07, 0.07], [-1.15, 2.02, 0.78]).box('paint', LIGHT, [2.6, 0.3, 0.03], [-1.15, 0.68, 0.78]).box('glass', 0x9fb7c2, [2.54, 1.15, 0.012], [-1.15, 1.41, 0.78], undefined, 0.002);
  for (const x of [-1.8, -1.15, -0.5]) m.box('paint', DARK, [0.03, 1.15, 0.03], [x, 1.41, 0.79]);
  hazard(m, 2.4, [-1.15, 0.85, 0.8]);
  m.box('paint', DARK, [0.22, 0.2, 0.22], [0.04, 2.05, 0]).box('metal', STEEL, [0.95, 0.08, 0.1], [-0.35, 2.18, 0]);
  const spray = m.part('DieSpray', [-0.76, 2.12, 0]);
  spray.cyl('metal', CHROME, 0.025, 0.75, [0, 0.28, 0], 'y', { seg: 12 }).box('metal', 0x8b939a, [0.09, 0.12, 0.34], [0, -0.1, 0]);
  for (const z of [-0.12, 0, 0.12]) for (const s of [-1, 1]) spray.cyl('metal', 0xc08a3e, 0.013, 0.05, [s * 0.06, -0.1, z], 'x', { seg: 8 });
  spray.slide([0, 0, 0, 0], [3.7, 0, 0, 0], [4.1, 0, -0.95, 0], [4.35, 0, -0.55, 0], [4.6, 0, -0.95, 0], [5.0, 0, 0, 0], [T, 0, 0, 0]);
  m.box('paint', LIGHT, [0.95, 1.75, 0.42], [0.9, 0.93, -0.88]); louvre(m, 0x8d9396, [0.7, 0.3], [0.9, 1.5, -0.66], 5);
  m.bar('paint', DARK, [0, 0.45, 0.72], [0, 1.25, 0.86], 0.07, 0.05); hmi(m, [0, 1.45, 0.9]);
  return m;
}

function paintBooth() {
  const m = machine(), W = 3.4, D = 2.3, H = 2.75, WALL = 0xe4e7e6;
  // Parts hang from a track along X; the filter wall is behind
  m.box('paint', DARK, [W, 0.1, D], [0, 0.05, 0]).box('metal', 0x5f666b, [W - 0.2, 0.02, D - 0.5], [0, 0.11, 0]);
  for (const i of range(16)) m.box('paint', 0x2a2d30, [0.02, 0.012, D - 0.55], [-1.5 + i * 0.2, 0.122, 0], undefined, 0.002);
  m.box('paint', WALL, [W, H, 0.07], [0, H / 2 + 0.05, -D / 2]).box('paint', WALL, [W, 0.5, 0.07], [0, 0.35, D / 2]).box('paint', WALL, [W, 0.45, 0.07], [0, H - 0.17, D / 2]);
  for (const x of [-W / 2, 0, W / 2]) m.box('paint', WALL, [0.09, H, 0.09], [x, H / 2 + 0.05, D / 2]);
  for (const x of [-W / 4, W / 4]) m.box('glass', 0x9fb7c2, [W / 2 - 0.1, 1.75, 0.015], [x, 1.48, D / 2], undefined, 0.003);
  for (const s of [-1, 1]) { // tunnel mouths
    const x = s * W / 2;
    for (const e of [-1, 1]) m.box('paint', WALL, [0.07, H, 0.55], [x, H / 2 + 0.05, e * (D / 2 - 0.275)]);
    m.box('paint', WALL, [0.07, 0.32, 1.25], [x, H - 0.11, 0]).box('paint', BLUE, [0.08, 0.05, 1.25], [x, H - 0.3, 0]);
    for (const e of [-1, 1]) m.box('paint', BLUE, [0.08, H - 0.4, 0.05], [x, (H - 0.4) / 2 + 0.1, e * 0.61]);
  }
  // roof kept as a frame with plenum behind, so that the inside stays in view
  for (const z of [-0.12, D / 2 - 0.02]) m.box('paint', WALL, [W, 0.1, 0.09], [0, H + 0.05, z]);
  m.box('glass', 0xc9dbe4, [W - 0.1, 0.012, 1.1], [0, H + 0.05, 0.55], undefined, 0.002).box('paint', WALL, [W, 0.42, 0.95], [0, H + 0.2, -0.67]);
  for (const x of [-1.1, 0, 1.1]) m.box('glow', 0xffffff, [0.8, 0.03, 0.1], [x, H - 0.02, 0.95], undefined, 0.004);
  // filter bank
  for (const i of range(5)) for (const j of range(3)) { const x = -1.3 + i * 0.65, y = 0.6 + j * 0.65; m.box('metal', 0x8d959a, [0.6, 0.6, 0.05], [x, y, -1.06]).box('paint', 0xd9cf9f, [0.52, 0.52, 0.03], [x, y, -1.03]); for (const q of range(4)) m.box('paint', 0xbdb180, [0.02, 0.5, 0.02], [x - 0.18 + q * 0.12, y, -1.012], undefined, 0.003); }
  // exhaust: fan box, motor, stack
  m.box('paint', LIGHT, [0.75, 0.55, 0.75], [-0.9, H + 0.68, -0.67], undefined, 0.02).cyl('metal', 0x9aa1a6, 0.24, 0.5, [-0.9, H + 1.17, -0.67], 'y', { seg: 28 }).ring('metal', STEEL, 0.25, 0.02, [-0.9, H + 1.0, -0.67]).lathe('metal', 0x9aa1a6, [[0.34, 0], [0.34, 0.04], [0.02, 0.18]], [-0.9, H + 1.5, -0.67]);
  for (const a of [0, 2.1, 4.2]) m.box('metal', 0x7d8489, [0.02, 0.14, 0.02], [-0.9 + 0.22 * Math.cos(a), H + 1.45, -0.67 + 0.22 * Math.sin(a)]);
  m.cyl('paint', BLUE, 0.13, 0.3, [-0.36, H + 0.62, -0.67], 'x');
  // overhead track with the part on a hanger
  m.box('metal', 0x5b6268, [W + 0.5, 0.1, 0.07], [0, 2.42, 0]).box('metal', 0x5b6268, [W + 0.5, 0.015, 0.13], [0, 2.375, 0]);
  const tr = m.part('Hanger', [0, 2.33, 0]);
  tr.box('metal', 0x7d8489, [0.22, 0.07, 0.15], [0, 0, 0]);
  const pc = tr.part('PaintedPart', [0, -0.1, 0]);
  pc.cyl('metal', STEEL, 0.015, 0.32, [0, 0, 0], 'y', { seg: 8 }).box('metal', STEEL, [0.6, 0.025, 0.025], [0, -0.16, 0]);
  for (const x of [-0.27, 0.27]) pc.cyl('metal', STEEL, 0.008, 0.26, [x, -0.28, 0], 'y', { seg: 6 });
  pc.box('paint', ORANGE, [0.72, 0.9, 0.05], [0, -0.85, 0], undefined, 0.015).box('paint', 0xc25616, [0.5, 0.6, 0.03], [0, -0.83, 0.03]).box('paint', 0xc25616, [0.5, 0.6, 0.03], [0, -0.83, -0.03]);
  for (const x of [-0.345, 0.345]) pc.box('paint', ORANGE, [0.03, 0.9, 0.14], [x, -0.85, 0]);
  tr.slide([0, -1.35, 0, 0], [1.1, 0, 0, 0], [4.9, 0, 0, 0], [T, -1.35, 0, 0]);
  pc.turnEven([0, 1, 0], [0, 0], [1.2, 0], [4.8, 360], [T, 360]);
  // reciprocator with three guns
  m.box('paint', 0x2d3135, [0.3, 0.16, 0.34], [0.95, 0.2, 0.7]).box('metal', 0x6d747a, [0.12, 2.0, 0.12], [0.95, 1.2, 0.75]).box('metal', CHROME, [0.03, 1.95, 0.03], [0.88, 1.2, 0.72]);
  const rc = m.part('Reciprocator', [0.95, 1.0, 0.7]);
  rc.box('paint', BLUE, [0.2, 0.24, 0.2], [0, 0, 0]).bar('metal', STEEL, [-0.05, 0, 0], [-0.88, 0, -0.05], 0.05, 0.05).box('metal', STEEL, [0.04, 0.72, 0.04], [-0.88, 0, -0.05]);
  for (const y of [-0.3, 0, 0.3]) rc.box('paint', 0x2d3135, [0.05, 0.08, 0.16], [-0.88, y, -0.12]).cyl('metal', 0xc9ced2, 0.02, 0.08, [-0.88, y, -0.24], 'z', { seg: 10 }).cyl('glass', 0xf0a878, 0.13, 0.24, [-0.88, y, -0.4], 'z', { r2: 0.02, seg: 14 });
  rc.hose('paint', BLACK, 0.014, [[-0.84, 0.3, 0.0], [-0.45, 0.42, 0.1], [-0.05, 0.1, 0.14]]);
  rc.slide([0, 0, 0, 0], [1.2, 0, 0, 0], ...range(6).map((i) => [1.8 + i * 0.6, 0, i % 2 ? 0 : 0.75, 0]), [T, 0, 0, 0]);
  m.box('paint', DARK, [0.34, 1.35, 0.26], [1.42, 0.78, D / 2 + 0.17]); hmi(m, [1.42, 1.5, D / 2 + 0.24]);
  for (const i of range(3)) m.cyl('paint', [ORANGE, 0x2f6ea5, 0xe8e8e4][i], 0.13, 0.34, [-1.35 + i * 0.32, 0.17, D / 2 + 0.22], 'y', { seg: 20 }).ring('metal', STEEL, 0.13, 0.008, [-1.35 + i * 0.32, 0.34, D / 2 + 0.22], 'y', 20);
  return m;
}

function assemblyBench() {
  const m = machine(), ALU = 0xb9c0c5;
  // lift columns, top, uprights
  for (const x of [-0.78, 0.78]) m.box('metal', 0x7d8489, [0.09, 0.05, 0.78], [x, 0.05, 0]).box('metal', ALU, [0.1, 0.5, 0.1], [x, 0.32, -0.05]).box('metal', 0x8d959b, [0.075, 0.4, 0.075], [x, 0.7, -0.05]).box('metal', ALU, [0.045, 1.35, 0.045], [x, 1.58, -0.37]);
  for (const x of [-0.78, 0.78]) for (const z of [-0.34, 0.34]) m.cyl('paint', BLACK, 0.03, 0.03, [x, 0.015, z], 'y', { seg: 10 });
  m.box('metal', ALU, [1.5, 0.06, 0.05], [0, 0.42, -0.05]).box('metal', ALU, [1.6, 0.05, 0.62], [0, 0.88, 0]).box('paint', 0xcfd3cf, [1.8, 0.035, 0.82], [0, 0.922, 0], undefined, 0.008).box('paint', 0x2a2d30, [1.8, 0.036, 0.02], [0, 0.921, 0.415]).box('paint', 0x3d5a53, [0.95, 0.006, 0.5], [0, 0.943, 0.1], undefined, 0.002);
  // tilted bin rails: two rows of picking bins
  const bins = [0x2a66a0, 0xc9372c, 0xe0a512, 0x2a66a0, 0x3a8a52, 0x2a66a0];
  for (const [y, z, n] of [[1.22, -0.3, 6], [1.45, -0.34, 6]]) {
    m.box('metal', ALU, [1.52, 0.02, 0.24], [0, y - 0.03, z], [0.26, 0, 0]);
    for (const i of range(n)) {
      const x = -0.625 + i * 0.25, c = bins[(i + (y > 1.3 ? 2 : 0)) % 6], g = (dx, dy, dz, s) => m.box('paint', c, s, [x + dx, y + dy * 0.966 - dz * 0.257 + 0.02, z + dy * 0.257 + dz * 0.966], [0.26, 0, 0], 0.004);
      g(0, 0, 0, [0.22, 0.01, 0.24]); g(-0.106, 0.06, 0, [0.008, 0.12, 0.24]); g(0.106, 0.06, 0, [0.008, 0.12, 0.24]); g(0, 0.06, -0.116, [0.22, 0.12, 0.008]); g(0, 0.035, 0.116, [0.22, 0.07, 0.008]);
      g(0, 0.028, 0.125, [0.12, 0.035, 0.004]);
      for (const q of range(5)) m.cyl('metal', q % 2 ? 0xc9ced2 : 0x9a7b45, 0.022, 0.04, [x - 0.07 + q * 0.035, y + 0.055 + (q % 2) * 0.01, z + (q % 3 - 1) * 0.055], q % 2 ? 'x' : 'y', { seg: 6 });
    }
  }
  // light, tool rail
  m.box('metal', ALU, [1.62, 0.045, 0.045], [0, 2.24, -0.37]);
  for (const x of [-0.78, 0.78]) m.bar('metal', ALU, [x, 2.24, -0.37], [x, 2.24, 0.28], 0.045, 0.045);
  m.box('metal', ALU, [1.62, 0.045, 0.045], [0, 2.24, 0.28]).box('paint', LIGHT, [1.25, 0.05, 0.16], [0, 2.17, -0.05]).box('glow', 0xffffff, [1.18, 0.012, 0.11], [0, 2.142, -0.05], undefined, 0.002);
  // work-instruction screen on an arm
  m.bar('metal', 0x6d747a, [-0.78, 1.8, -0.34], [-0.62, 1.8, -0.12], 0.035, 0.035).box('paint', BLACK, [0.52, 0.32, 0.03], [-0.5, 1.8, -0.08], [0, 0.18, 0]).box('glow', 0xeaf1f5, [0.48, 0.28, 0.006], [-0.497, 1.8, -0.063], [0, 0.18, 0], 0.001);
  m.box('glow', 0x1d5f8f, [0.46, 0.04, 0.004], [-0.496, 1.915, -0.058], [0, 0.18, 0], 0.001).box('glow', 0x8fa7b5, [0.2, 0.17, 0.004], [-0.6, 1.785, -0.039], [0, 0.18, 0], 0.001);
  for (const i of range(4)) m.box('glow', i === 1 ? 0x39a86b : 0x9db0bb, [0.17, 0.014, 0.004], [-0.385, 1.85 - i * 0.042, -0.078], [0, 0.18, 0], 0.001);
  // side bin, foot rest, power strip, document box
  m.box('metal', ALU, [1.35, 0.03, 0.03], [0, 0.18, 0.2]).box('paint', 0x2a2d30, [1.3, 0.02, 0.26], [0, 0.2, 0.2], [0.2, 0, 0]);
  m.box('paint', 0x2d3135, [0.42, 0.42, 0.55], [0.5, 0.63, -0.02]); for (const i of range(3)) m.box('paint', BLUE, [0.38, 0.115, 0.02], [0.5, 0.5 + i * 0.13, 0.265]).box('metal', STEEL, [0.16, 0.012, 0.02], [0.5, 0.535 + i * 0.13, 0.285]);
  m.box('paint', 0xe6e8e6, [0.9, 0.05, 0.05], [0.1, 1.03, -0.38]); for (const i of range(5)) m.cyl('paint', BLACK, 0.016, 0.006, [-0.22 + i * 0.16, 1.03, -0.352], 'z', { seg: 10 });
  // fixture on a turntable with a small gearbox being built
  const fx = m.part('Fixture', [0, 0.95, 0.1]);
  fx.cyl('metal', 0x565c61, 0.17, 0.03, [0, 0.015, 0], 'y', { seg: 28 }).box('metal', STEEL, [0.26, 0.025, 0.2], [0, 0.043, 0]);
  fx.box('paint', 0x2f6ea5, [0.2, 0.1, 0.15], [0, 0.105, 0], undefined, 0.02).box('paint', 0x265a88, [0.22, 0.02, 0.17], [0, 0.155, 0]).cyl('metal', STEEL, 0.045, 0.04, [0, 0.105, 0.09], 'z').cyl('metal', CHROME, 0.016, 0.12, [0, 0.105, 0.14], 'z', { seg: 12 });
  for (const x of [-0.085, 0.085]) for (const z of [-0.062, 0.062]) fx.cyl('metal', 0x2f3337, 0.012, 0.016, [x, 0.172, z], 'y', { seg: 6 });
  for (const s of [-1, 1]) fx.box('paint', 0xc4161c, [0.05, 0.03, 0.03], [s * 0.15, 0.09, 0]).box('metal', 0x565c61, [0.03, 0.06, 0.04], [s * 0.15, 0.07, 0]);
  fx.turn([0, 1, 0], [0, 0], [2.4, 0], [2.9, 180], [5.4, 180], [T, 360]);
  // screwdriver hanging from a balancer; it drives the two near screws, then the two far ones
  m.box('metal', ALU, [1.62, 0.04, 0.04], [0, 2.24, 0.162]);
  const tr = m.part('Balancer', [0, 2.14, 0.162]);
  tr.cyl('paint', 0x2d3135, 0.075, 0.05, [0, 0, 0], 'z').box('metal', STEEL, [0.06, 0.05, 0.06], [0, 0.085, 0]);
  const sd = m.part('Screwdriver', [0, 1.45, 0.162]);
  sd.cyl('paint', ORANGE, 0.026, 0.17, [0, 0.12, 0], 'y', { seg: 14 }).cyl('paint', BLACK, 0.021, 0.09, [0, 0.0, 0], 'y', { seg: 14 }).cyl('metal', STEEL, 0.012, 0.07, [0, -0.07, 0], 'y', { r2: 0.018, seg: 10 }).cyl('metal', 0x565c61, 0.005, 0.07, [0, -0.13, 0], 'y', { seg: 6 });
  sd.cyl('metal', 0x2f3337, 0.004, 0.51, [0, 0.455, 0], 'y', { seg: 6 });
  const low = -0.153, k = [[0, -0.085, 0]];
  for (const h of [0, 3]) for (const [i, x] of [-0.085, 0.085].entries()) k.push([h + 0.2 + i * 1.1, x, 0], [h + 0.5 + i * 1.1, x, low], [h + 0.9 + i * 1.1, x, low], [h + 1.15 + i * 1.1, x, 0]);
  sd.slide(...k.map(([t, x, y]) => [t, x, y, 0]), [T, -0.085, 0, 0]); tr.slide(...k.map(([t, x]) => [t, x, 0, 0]), [T, -0.085, 0, 0]);
  m.box('paint', 0x3a3e42, [0.2, 0.03, 0.15], [0.66, 0.955, 0.2]).box('metal', 0xc9ced2, [0.07, 0.03, 0.07], [0.62, 0.98, 0.2]).cyl('metal', 0x9a7b45, 0.028, 0.035, [0.71, 0.985, 0.2]);
  m.box('paint', 0x2a66a0, [0.34, 0.16, 0.26], [-0.66, 1.02, 0.18]).box('paint', 0x16202a, [0.3, 0.01, 0.22], [-0.66, 1.1, 0.18]); for (const i of range(3)) m.box('paint', 0x2f6ea5, [0.075, 0.05, 0.13], [-0.76 + i * 0.1, 1.115, 0.18]);
  return m;
}

function printer3d() { // laser powder-bed machine with filter unit
  const m = machine(), WH = 0xe3e6e6;
  feet(m, [-0.62, 0.62], [-0.45, 0.45]);
  m.box('paint', DARK, [1.5, 0.14, 1.15], [0, 0.12, 0]).box('paint', WH, [1.5, 0.7, 1.12], [0, 0.54, 0], undefined, 0.02).box('paint', WH, [1.5, 0.42, 1.12], [0, 1.83, 0], undefined, 0.02);
  m.box('paint', WH, [0.12, 0.76, 1.12], [-0.69, 1.26, 0]).box('paint', WH, [0.46, 0.76, 1.12], [0.52, 1.26, 0]).box('paint', 0xb9bfc1, [1.0, 0.76, 0.1], [-0.14, 1.26, -0.5]);
  m.box('paint', BLUE, [1.51, 0.05, 1.13], [0, 0.9, 0]).box('paint', 0x15181b, [1.36, 0.22, 0.02], [0, 1.84, 0.56]).box('glow', 0x39a0d8, [1.3, 0.012, 0.01], [0, 1.71, 0.565], undefined, 0.002);
  for (const x of [-0.36, 0.36]) m.box('paint', 0xd2d6d6, [0.68, 0.56, 0.02], [x, 0.53, 0.56]).box('metal', 0x5b6268, [0.02, 0.2, 0.03], [x > 0 ? 0.07 : -0.07, 0.62, 0.58]);
  // chamber
  m.box('metal', 0xa7aeb3, [0.92, 0.03, 0.94], [-0.17, 0.94, -0.02]).box('metal', 0x8b9298, [0.92, 0.03, 0.94], [-0.17, 1.61, -0.02]).box('glow', 0xffffff, [0.7, 0.02, 0.05], [-0.17, 1.585, 0.3], undefined, 0.003);
  m.cyl('metal', 0x5f666b, 0.09, 0.04, [-0.17, 1.58, -0.02]).cyl('glass', 0x7fb0c9, 0.07, 0.02, [-0.17, 1.556, -0.02]);
  m.box('paint', 0x9b9ea0, [0.44, 0.012, 0.44], [-0.17, 0.96, -0.02], undefined, 0.002).box('metal', 0x5f666b, [0.48, 0.008, 0.48], [-0.17, 0.957, -0.02], undefined, 0.002);
  // parts melted into this layer
  for (const i of range(3)) for (const j of range(3)) { const p = [-0.31 + i * 0.14, 0.968, -0.16 + j * 0.14]; (i + j) % 2 ? m.box('metal', 0xdfe4e7, [0.085, 0.006, 0.085], p, undefined, 0.001) : m.ring('metal', 0xdfe4e7, 0.036, 0.009, p, 'y', 16); }
  const rc = m.part('Recoater', [-0.55, 0.99, -0.02]);
  rc.box('paint', 0x2d3135, [0.09, 0.06, 0.72], [0, 0.02, 0]).box('metal', CHROME, [0.02, 0.05, 0.66], [0, -0.005, 0]).box('paint', BLUE, [0.1, 0.03, 0.12], [0, 0.06, -0.3]).box('paint', BLUE, [0.1, 0.03, 0.12], [0, 0.06, 0.3]);
  rc.slide([0, 0, 0, 0], [1.0, 0.76, 0, 0], [1.2, 0.76, 0, 0], [2.0, 0, 0, 0], [T, 0, 0, 0]);
  const L = m.part('LaserSpot', [-0.31, 0.975, -0.16]);
  L.cyl('glow', 0xfff0c0, 0.012, 0.012, [0, 0, 0], 'y', { seg: 10 }).cyl('glass', 0xffc46a, 0.03, 0.02, [0, 0.008, 0], 'y', { r2: 0.008, seg: 10 });
  const path_ = []; let t = 2.2; for (const i of range(3)) for (const j of range(3)) { const jj = i % 2 ? 2 - j : j; for (const [a, b] of [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]]) { path_.push([t, i * 0.14 + a, 0, jj * 0.14 + b]); t += 0.1; } }
  L.slideEven([0, 0, -0.05, 0], [2.1, 0, -0.05, 0], ...path_, [5.85, 0, -0.05, 0], [T, 0, -0.05, 0]);
  // door with amber window, glove ports, handle
  for (const y of [0.98, 1.56]) m.box('paint', 0x2d3135, [0.96, 0.07, 0.05], [-0.17, y, 0.55]);
  for (const x of [-0.615, 0.275]) m.box('paint', 0x2d3135, [0.07, 0.62, 0.05], [x, 1.27, 0.55]);
  m.box('glass', 0xd99a3c, [0.84, 0.54, 0.015], [-0.17, 1.27, 0.55], undefined, 0.002).box('metal', CHROME, [0.03, 0.26, 0.04], [0.275, 1.27, 0.6]);
  hmi(m, [0.52, 1.32, 0.59]);
  // powder hopper on top, argon filter unit beside
  m.lathe('metal', 0xb4bbc1, [[0.05, 0], [0.17, 0.18], [0.17, 0.42], [0.1, 0.48], [0, 0.48]], [-0.45, 2.04, -0.2]).ring('paint', BLUE, 0.172, 0.012, [-0.45, 2.3, -0.2]);
  m.box('paint', WH, [0.5, 1.3, 0.85], [1.12, 0.75, -0.1], undefined, 0.02).box('paint', DARK, [0.51, 0.1, 0.86], [1.12, 0.1, -0.1]).box('paint', BLUE, [0.51, 0.05, 0.86], [1.12, 1.2, -0.1]); louvre(m, 0x9aa1a5, [0.36, 0.4], [1.12, 0.45, 0.33], 7);
  m.cyl('metal', STEEL, 0.05, 0.03, [1.12, 0.98, 0.34], 'z').cyl('paint', 0xffffff, 0.04, 0.006, [1.12, 0.98, 0.358], 'z').box('paint', 0xc4161c, [0.004, 0.034, 0.004], [1.125, 0.99, 0.363], [0, 0, -0.6], 0.001);
  for (const z of [-0.35, 0.05]) m.hose('paint', 0x4a5056, 0.045, [[1.12, 1.38, z], [1.12, 1.62, z], [0.95, 1.73, z], [0.7, 1.73, z]]);
  return m;
}

export const MACHINES = { 'laser-cutter': laserCutter, 'injection-molder': injectionMolder, 'die-casting-machine': dieCaster, 'paint-booth': paintBooth, 'assembly-bench': assemblyBench, 'printer-3d': printer3d };
const out = process.argv[2] ?? 'out';
fs.mkdirSync(out, { recursive: true });
for (const [key, make] of Object.entries(MACHINES)) fs.writeFileSync(path.join(out, `${key}.glb`), await write(make(), key));
