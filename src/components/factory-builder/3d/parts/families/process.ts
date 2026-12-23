import { family, INK as I, UP, X, NX, Z, range, spread, type Ink, type Port, type Solid, type V3 } from '../Solid';
import { flange, pipe } from './piping';

const port = (dn: number, p: V3, d: V3): Port => ({ p, d, k: `dn${dn}` });
/** Nozzle with a flange: from a, out along d */
function nozzle(s: Solid, dn: number, a: V3, d: V3, len = 0.12, ink: Ink = I.stainless): Port {
  const b: V3 = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len];
  s.bar(ink, a, b, pipe(dn).od / 2); flange(s, dn, b, d, ink);
  return port(dn, b, d);
}
/** Electric motor along X, shaft end at x, body towards +X */
export function motor(s: Solid, x: number, y: number, z: number, r: number, ink: Ink = I.blue) {
  const L = r * 2.9;
  s.cyl(ink, r, L, [x + L / 2 + r * 0.25, y, z], 'x').cyl(ink, r * 1.12, r * 0.25, [x + r * 0.13, y, z], 'x').cyl(I.dark, r * 0.96, r * 0.5, [x + L + r * 0.45, y, z], 'x');
  for (const a of range(14)) { const t = (a / 14) * Math.PI * 2; s.box(ink, [L * 0.86, r * 0.05, r * 0.16], [x + L / 2 + r * 0.25, y + Math.sin(t) * r * 1.04, z + Math.cos(t) * r * 1.04], [-t, 0, 0], 0.001); }
  s.box(ink, [r * 0.95, r * 0.5, r * 0.8], [x + L * 0.45, y + r * 1.2, z], undefined, 0.01);
  for (const e of [-1, 1]) s.box(ink, [L * 0.7, r * 0.12, r * 0.35], [x + L / 2 + r * 0.25, y - r * 1.12, z + e * r * 0.75]);
}
const dish = (s: Solid, ink: Ink, r: number, y: number, up: number) => s.ball(ink, r, [0, y, 0], [1, 0.38 * up, 1]);
function legs(s: Solid, r: number, y: number, n = 4) { for (const i of range(n)) { const a = ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a) * r * 0.86, z = Math.sin(a) * r * 0.86; s.cyl(I.stainless, 0.035 + r * 0.02, y + 0.1, [x, (y + 0.1) / 2, z]).cyl(I.stainless, 0.07 + r * 0.03, 0.02, [x, 0.01, z]); } }

export const PROCESS = family('process', (add) => {
  // ── Pumps ──
  for (const [kw, dn, r] of [[4, 50, 0.1], [15, 80, 0.14], [45, 150, 0.2]] as const) add(`pump-${kw}`, `Centrifugal pump ${kw} kW`, 'motor water fluid', (s) => {
    const y = r * 1.35 + 0.1, v = r * 1.15;
    s.on(I.dark, [r * 9.2, 0.1, r * 3], r * 1.8, 0, 0).cyl(I.sky, v, r * 0.9, [-r * 1.2, y, 0], 'x').ring(I.sky, v * 0.86, r * 0.42, [-r * 1.2, y, 0], 'x').cyl(I.steel, r * 0.22, r * 1.4, [-r * 0.1, y, 0], 'x').cyl(I.sky, r * 0.55, r * 0.7, [-r * 0.4, y, 0], 'x').box(I.yellow, [r * 0.8, r * 0.75, r * 0.9], [r * 0.45, y, 0]);
    motor(s, r * 0.95, y, 0, r);
    return [nozzle(s, dn, [-r * 1.5, y, 0], NX, r + 0.05, I.sky), nozzle(s, dn, [-r * 1.2, y + v * 0.7, 0], UP, v * 0.8 + 0.08, I.sky)];
  });
  for (const [n, h] of [[4, 0.45], [8, 0.75], [14, 1.15]]) add(`multistage-${n}`, `Vertical pump, ${n} stages`, 'multistage booster', (s) => {
    s.on(I.dark, [0.32, 0.03, 0.32], 0, 0, 0).cyl(I.iron, 0.12, 0.16, [0, 0.11, 0]).cyl(I.stainless, 0.085, h, [0, 0.19 + h / 2, 0]).cyl(I.iron, 0.12, 0.04, [0, 0.21 + h, 0]).cyl(I.blue, 0.1, 0.32, [0, 0.42 + h, 0]).cyl(I.dark, 0.1, 0.05, [0, 0.6 + h, 0]).box(I.blue, [0.12, 0.1, 0.08], [0, 0.42 + h, 0.12]);
    for (const a of range(4)) s.cyl(I.steel, 0.008, h, [Math.cos(a * 1.571 + 0.785) * 0.105, 0.19 + h / 2, Math.sin(a * 1.571 + 0.785) * 0.105]);
    return [nozzle(s, 50, [-0.1, 0.13, 0], NX, 0.08, I.iron), nozzle(s, 50, [0.1, 0.13, 0], X, 0.08, I.iron)];
  });
  add('lobe-pump', 'Rotary lobe pump', 'hygienic positive displacement', (s) => {
    s.on(I.stainless, [1.15, 0.12, 0.42], 0.15, 0, 0).box(I.stainless, [0.18, 0.3, 0.24], [-0.28, 0.32, 0], undefined, 0.05).box(I.light, [0.28, 0.32, 0.26], [-0.02, 0.32, 0], undefined, 0.03); motor(s, 0.2, 0.32, 0, 0.11);
    return [nozzle(s, 50, [-0.28, 0.44, 0], UP, 0.12), nozzle(s, 50, [-0.28, 0.32, 0.1], Z, 0.12)];
  });
  add('diaphragm-pump', 'Diaphragm pump', 'air operated double', (s) => { for (const x of [-0.17, 0.17]) s.cyl(I.orange, 0.15, 0.09, [x, 0.27, 0], 'x').bolts(I.iron, 8, 0.13, 0.008, 0.11, [x, 0.27, 0], 'x'); s.box(I.dark, [0.24, 0.2, 0.16], [0, 0.27, 0]).cyl(I.orange, 0.035, 0.5, [0, 0.47, 0], 'x').cyl(I.orange, 0.035, 0.5, [0, 0.07, 0], 'x'); for (const x of [-0.17, 0.17]) s.box(I.dark, [0.04, 0.02, 0.22], [x, 0.02, 0]); });
  // ── Heat exchangers ──
  for (const [sz, w, h, n, dn] of [['S', 0.2, 0.7, 30, 50], ['M', 0.42, 1.25, 50, 80], ['L', 0.62, 1.85, 80, 150], ['XL', 0.85, 2.5, 110, 200]] as const) add(`gphe-${sz}`, `Plate heat exchanger ${sz}`, 'gasketed PHE cooling heating frame', (s) => {
    const pack = n * 0.0062 + 0.05, L = pack * 1.75 + 0.35, y = h / 2 + 0.1, z0 = L / 2, t = 0.03 + h * 0.012, ox = w * 0.26, oy = h * 0.36;
    s.box(I.sky, [w, h, t], [0, y, z0 - t / 2], undefined, 0.008).box(I.sky, [w, h, t], [0, y, z0 - t * 1.5 - pack], undefined, 0.008);
    for (const i of range(Math.min(n, 60))) s.box(i % 2 ? I.stainless : I.black, [w * (i % 2 ? 0.93 : 0.9), h * 0.95, pack / 62], [0, y, z0 - t - (i + 0.5) * (pack / Math.min(n, 60))], undefined, 0.0005);
    s.box(I.sky, [w * 0.18, h + 0.18, 0.07], [0, (h + 0.18) / 2, -z0]).box(I.zinc, [0.05, 0.08, L], [0, h + 0.14, 0]).box(I.zinc, [0.05, 0.035, L], [0, 0.07, 0]).box(I.sky, [w * 1.1, 0.02, 0.12], [0, 0.01, z0 - t]);
    for (const e of [-1, 1]) for (const q of spread(sz === 'S' ? 3 : 5, h * 0.86)) s.cyl(I.zinc, 0.011 + h * 0.004, pack + t * 2 + 0.35, [e * (w / 2 + 0.012), y + q, z0 - t - pack / 2 - 0.1], 'z').cyl(I.iron, 0.02 + h * 0.007, 0.03, [e * (w / 2 + 0.012), y + q, z0 + 0.015], 'z', undefined, 6);
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => nozzle(s, dn, [a * ox, y + b * oy, z0], Z, 0.06 + w * 0.1));
  });
  for (const [sz, w, h, d] of [['small', 0.11, 0.31, 0.08], ['medium', 0.19, 0.62, 0.16], ['large', 0.37, 0.95, 0.28]] as const) add(`bphe-${sz}`, `Brazed heat exchanger, ${sz}`, 'plate BHE refrigeration', (s) => {
    const n = Math.round(d / 0.011);
    for (const i of range(n)) s.box(i % 2 ? I.stainless : I.copper, [w - (i % 2) * 0.004, h - (i % 2) * 0.004, d / n], [0, h / 2 + 0.05, -d / 2 + (i + 0.5) * (d / n)], undefined, 0.002);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.cyl(I.stainless, w * 0.13, 0.06, [a * w * 0.28, h / 2 + 0.05 + b * h * 0.38, d / 2 + 0.03], 'z').cyl(I.copper, w * 0.1, 0.064, [a * w * 0.28, h / 2 + 0.05 + b * h * 0.38, d / 2 + 0.03], 'z');
    s.box(I.dark, [w * 1.2, 0.03, d * 1.2], [0, 0.035, 0]);
  }, 0.4);
  for (const [L, r, dn] of [[2, 0.16, 80], [3, 0.25, 100], [5, 0.4, 200]] as const) add(`shell-tube-${L}`, `Shell-and-tube exchanger, ${L} m`, 'heat condenser', (s) => {
    const y = r + 0.45;
    s.cyl(I.zinc, r, L * 0.8, [0, y, 0], 'x');
    for (const e of [-1, 1]) { s.cyl(I.blue, r * 1.2, 0.05, [e * L * 0.4, y, 0], 'x').cyl(I.blue, r * 1.2, 0.05, [e * (L * 0.4 + 0.055), y, 0], 'x').bolts(I.iron, 16, r * 1.1, 0.012, 0.15, [e * (L * 0.4 + 0.028), y, 0], 'x').cyl(I.blue, r, L * 0.07, [e * (L * 0.4 + 0.08 + L * 0.035), y, 0], 'x').ball(I.blue, r, [e * (L * 0.47 + 0.08), y, 0], [0.4, 1, 1]); s.box(I.dark, [0.1, y - r * 0.5, r * 1.5], [e * L * 0.26, (y - r * 0.5) / 2, 0]).box(I.dark, [0.22, 0.02, r * 2], [e * L * 0.26, 0.01, 0]); }
    for (const x of spread(5, L * 0.6)) s.cyl(I.steel, r + 0.004, 0.03, [x, y, 0], 'x');
    return [nozzle(s, dn, [-L * 0.32, y + r * 0.9, 0], UP, 0.2), nozzle(s, dn, [L * 0.32, y + r * 0.9, 0], UP, 0.2)];
  });
  add('spiral-hx', 'Spiral heat exchanger', 'sludge fouling', (s) => { s.cyl(I.stainless, 0.6, 0.8, [0, 1.05, 0], 'z').cyl(I.sky, 0.68, 0.05, [0, 1.05, 0.42], 'z').cyl(I.sky, 0.68, 0.05, [0, 1.05, -0.42], 'z').bolts(I.iron, 20, 0.64, 0.016, 1.0, [0, 1.05, 0], 'z'); for (const r of [0.2, 0.32, 0.44, 0.56]) s.ring(I.steel, r, 0.008, [0, 1.05, 0.448], 'z'); for (const x of [-0.4, 0.4]) s.box(I.dark, [0.1, 0.7, 0.7], [x, 0.35, 0]); return [nozzle(s, 80, [0, 1.05, 0.44], Z, 0.12), nozzle(s, 80, [0, 1.65, 0], UP, 0.12)]; });
  for (const n of [1, 2, 3]) add(`air-cooler-${n}`, `Air cooler, ${n} fan${n > 1 ? 's' : ''}`, 'dry cooler finned radiator', (s) => {
    const W = n * 1.2;
    s.box(I.white, [W + 0.1, 0.7, 1.15], [0, 1.15, 0], undefined, 0.02).box(I.zinc, [W, 0.12, 1.05], [0, 0.76, 0]);
    for (const x of spread(n * 24, W - 0.05)) s.box(I.steel, [0.006, 0.56, 0.01], [x, 1.14, 0.58], undefined, 0.001);
    for (const x of spread(n, W - 1.2)) { s.cyl(I.dark, 0.5, 0.1, [x, 1.54, 0]).ring(I.black, 0.5, 0.02, [x, 1.59, 0]).cyl(I.black, 0.12, 0.08, [x, 1.58, 0]); for (const a of range(5)) s.box(I.grey, [0.4, 0.012, 0.14], [x + Math.cos(a * 1.257) * 0.27, 1.56, Math.sin(a * 1.257) * 0.27], [0.35, -a * 1.257, 0]); for (const r of [0.2, 0.35]) s.ring(I.black, r, 0.005, [x, 1.6, 0]); }
    for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) for (const z of [-0.5, 0.5]) s.on(I.zinc, [0.07, 0.7, 0.07], x, 0, z);
  });
  // ── Separation ──
  for (const [sz, k] of [['', 1], [', large', 1.45]] as const) add(`disc-separator${sz ? '-l' : ''}`, `Disc-stack separator${sz}`, 'centrifuge centrifugal clarifier high speed', (s) => {
    s.on(I.dark, [1.3 * k, 0.1 * k, 0.95 * k], 0.12 * k, 0, 0).lathe(I.stainless, [[0.36, 0], [0.42, 0.08], [0.42, 0.52], [0.45, 0.56], [0.45, 0.62], [0.4, 0.74], [0.24, 0.98], [0.11, 1.06], [0.09, 1.1], [0, 1.1]].map(([r, y]) => [r * k, y * k] as [number, number]), [-0.15 * k, 0.1 * k, 0]);
    s.bolts(I.steel, 10, 0.43 * k, 0.02 * k, 0.12 * k, [-0.15 * k, 0.69 * k, 0], 'y').cyl(I.stainless, 0.05 * k, 0.2 * k, [-0.15 * k, 1.28 * k, 0]).tube(I.stainless, 0.028 * k, [[-0.15 * k, 1.34 * k, 0], [0.1 * k, 1.36 * k, 0], [0.3 * k, 1.2 * k, 0], [0.34 * k, 0.9 * k, 0]]).tube(I.stainless, 0.024 * k, [[-0.15 * k, 1.25 * k, 0.04 * k], [-0.15 * k, 1.27 * k, 0.3 * k], [-0.15 * k, 1.05 * k, 0.5 * k]]);
    motor(s, 0.32 * k, 0.4 * k, 0, 0.13 * k, I.sky); s.box(I.stainless, [0.3 * k, 0.4 * k, 0.12 * k], [0.45 * k, 0.95 * k, -0.35 * k]).box(I.screen, [0.16 * k, 0.1 * k, 0.005], [0.45 * k, 1.02 * k, -0.288 * k]).box(I.dark, [0.05 * k, 0.7 * k, 0.05 * k], [0.45 * k, 0.45 * k, -0.35 * k]);
  });
  for (const [L, r] of [[2.4, 0.28], [4, 0.42]]) add(`decanter-${L}`, `Decanter centrifuge, ${L} m`, 'sludge dewatering horizontal', (s) => {
    const y = 0.75;
    for (const z of [-r * 1.05, r * 1.05]) s.box(I.sky, [L, 0.16, 0.1], [0, y - r - 0.02, z]); for (const x of [-L * 0.42, L * 0.42]) for (const z of [-r, r]) s.cyl(I.rubber, 0.07, 0.1, [x, 0.29 - r * 0.4 + 0.05, z]).on(I.dark, [0.12, 0.25 - r * 0.3, 0.12], x, 0, z);
    s.cyl(I.stainless, r, L * 0.58, [-L * 0.06, y, 0], 'x').cyl(I.stainless, r, L * 0.14, [L * 0.3, y, 0], 'x', r * 0.62).box(I.stainless, [L * 0.72, r, r * 2], [0, y - r * 0.55, 0]).cyl(I.sky, r * 0.72, L * 0.08, [L * 0.42, y, 0], 'x').cyl(I.yellow, r * 0.78, L * 0.09, [-L * 0.42, y, 0], 'x');
    motor(s, -L * 0.42, y - r - 0.02 + 0.08 + r * 0.42, r * 1.75, r * 0.4); s.box(I.stainless, [0.25, 0.4, 0.3], [L * 0.22, y - r - 0.15, 0]).tube(I.stainless, 0.04, [[L * 0.46, y, 0], [L * 0.52, y, 0], [L * 0.54, y + 0.4, 0]]);
  });
  // ── Tanks and vessels ──
  for (const [v, r, h] of [['300 l', 0.35, 0.8], ['1 m³', 0.5, 1.3], ['3 m³', 0.7, 2], ['10 m³', 1.1, 2.7], ['25 m³', 1.4, 4.2], ['50 m³', 1.8, 5]] as const) {
    const id = v.replace(' m³', 'm3').replace(' l', 'l');
    add(`tank-${id}`, `Vertical tank ${v}`, 'vessel storage stainless', (s) => {
      const y = 0.25 + r * 0.38;
      legs(s, r, y); s.cyl(I.stainless, r, h, [0, y + h / 2, 0]); dish(s, I.stainless, r, y, 1); dish(s, I.stainless, r, y + h, 1);
      for (const q of [0.12, 0.5, 0.88]) s.cyl(I.steel, r + 0.004, 0.025, [0, y + h * q, 0]);
      s.cyl(I.stainless, Math.min(0.25, r * 0.4), 0.1, [r * 0.42, y + h + r * 0.35, 0]).cyl(I.steel, Math.min(0.27, r * 0.43), 0.025, [r * 0.42, y + h + r * 0.35 + 0.06, 0]).cyl(I.glass, 0.02, h * 0.8, [0, y + h / 2, r + 0.05]).cyl(I.steel, 0.026, 0.04, [0, y + h * 0.1, r + 0.05]).cyl(I.steel, 0.026, 0.04, [0, y + h * 0.9, r + 0.05]).box(I.white, [0.2, 0.1, 0.006], [r * 0.5, y + h * 0.5, r * 0.88], [0, 0.52, 0]);
      const dn = r > 1 ? 100 : 50;
      return [nozzle(s, dn, [-r * 0.98, y + 0.12, 0], NX, 0.14), nozzle(s, dn, [-r * 0.3, y + h + r * 0.34, 0], UP, 0.14)];
    });
    if (r < 1.2) add(`mixer-${id}`, `Mixing tank ${v}`, 'agitator stirred reactor jacket', (s) => {
      const y = 0.45 + r * 0.38;
      legs(s, r, y, 3); s.cyl(I.stainless, r, h, [0, y + h / 2, 0]).cyl(I.zinc, r + 0.05, h * 0.62, [0, y + h * 0.36, 0]); dish(s, I.stainless, r, y, 1); dish(s, I.stainless, r, y + h, 1);
      s.cyl(I.stainless, 0.09, 0.16, [0, y + h + r * 0.38 + 0.06, 0]).cyl(I.blue, 0.1, 0.22, [0, y + h + r * 0.38 + 0.25, 0]).cyl(I.blue, 0.13, 0.03, [0, y + h + r * 0.38 + 0.15, 0]).cyl(I.dark, 0.1, 0.05, [0, y + h + r * 0.38 + 0.38, 0]).cyl(I.glass, 0.09, 0.05, [r * 0.55, y + h + r * 0.32, 0]).cyl(I.stainless, 0.11, 0.03, [r * 0.55, y + h + r * 0.29, 0]);
      return [nozzle(s, 50, [0, y - r * 0.36, 0], [0, -1, 0], 0.1), nozzle(s, 50, [-r * 0.98, y + h * 0.9, 0], NX, 0.14)];
    });
  }
  for (const [v, r, L] of [['1 m³', 0.45, 1.5], ['5 m³', 0.75, 2.6], ['20 m³', 1.15, 4.8]] as const) add(`vessel-${v.replace(' m³', 'm3')}`, `Horizontal vessel ${v}`, 'pressure drum receiver', (s) => {
    const y = r + 0.35;
    s.cyl(I.white, r, L, [0, y, 0], 'x'); for (const e of [-1, 1]) s.ball(I.white, r, [e * L / 2, y, 0], [0.42, 1, 1]).box(I.dark, [0.14, y - r * 0.6, r * 1.45], [e * L * 0.3, (y - r * 0.6) / 2, 0]).box(I.dark, [0.3, 0.02, r * 1.7], [e * L * 0.3, 0.01, 0]);
    for (const q of [-0.25, 0.25]) s.cyl(I.light, r + 0.004, 0.03, [q * L, y, 0], 'x'); s.cyl(I.white, 0.25, 0.14, [L * 0.2, y + r, 0]).cyl(I.light, 0.29, 0.03, [L * 0.2, y + r + 0.08, 0]).bolts(I.iron, 10, 0.26, 0.012, 0.06, [L * 0.2, y + r + 0.08, 0], 'y');
    return [nozzle(s, 100, [-L * 0.25, y + r * 0.97, 0], UP, 0.16), nozzle(s, 100, [-L / 2 - r * 0.38, y, 0], NX, 0.14)];
  });
  for (const [v, r, h] of [['5 m³', 0.8, 1.9], ['20 m³', 1.2, 4]] as const) add(`silo-${v.replace(' m³', 'm3')}`, `Powder silo ${v}`, 'hopper bulk cone', (s) => {
    const y = 1.1 + r * 1.1;
    s.cyl(I.light, r, h, [0, y + h / 2, 0]).cyl(I.light, 0.14, r * 1.15, [0, y - r * 0.575, 0], 'y', r).cyl(I.light, r, 0.35, [0, y + h + 0.175, 0], 'y', 0.25).cyl(I.steel, 0.16, 0.12, [0, y - r * 1.2, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.on(I.zinc, [0.1, y + 0.4, 0.1], x * r * 0.74, 0, z * r * 0.74); for (const q of [0.33, 0.66]) s.cyl(I.zinc, r + 0.006, 0.05, [0, y + h * q, 0]);
    for (const x of [-0.22, 0.22]) s.box(I.zinc, [0.03, y + h, 0.03], [x, (y + h) / 2 + 0.2, r + 0.14]); for (let q = 0.4; q < y + h; q += 0.3) s.cyl(I.zinc, 0.011, 0.44, [0, q, r + 0.14], 'x');
  });
  for (const n of [1, 2]) add(`bag-filter-${n}`, n > 1 ? 'Duplex bag filter' : 'Bag filter housing', 'filtration strainer', (s) => { for (const x of n > 1 ? [-0.3, 0.3] : [0]) { s.cyl(I.stainless, 0.12, 0.75, [x, 0.8, 0]).ball(I.stainless, 0.12, [x, 0.43, 0], [1, 0.45, 1]).cyl(I.stainless, 0.16, 0.05, [x, 1.2, 0]).ball(I.stainless, 0.13, [x, 1.22, 0], [1, 0.4, 1]).bolts(I.steel, 4, 0.15, 0.016, 0.12, [x, 1.22, 0], 'y'); for (const a of range(3)) s.cyl(I.stainless, 0.018, 0.5, [x + Math.cos(a * 2.094) * 0.12, 0.25, Math.sin(a * 2.094) * 0.12]); } if (n > 1) s.cyl(I.stainless, 0.03, 0.8, [0, 1.0, 0.18], 'x').cyl(I.stainless, 0.03, 0.8, [0, 0.55, 0.18], 'x'); });
  add('cip-skid', 'CIP cleaning skid', 'cleaning in place tanks hygienic', (s) => {
    s.box(I.stainless, [3.2, 0.1, 1.4], [0, 0.1, 0]); for (const x of [-1.05, -0.05]) { s.cyl(I.stainless, 0.42, 1.3, [x, 1.05, -0.15]).ball(I.stainless, 0.42, [x, 1.7, -0.15], [1, 0.35, 1]).ball(I.stainless, 0.42, [x, 0.4, -0.15], [1, 0.35, 1]); for (const a of range(3)) s.cyl(I.stainless, 0.03, 0.4, [x + Math.cos(a * 2.094) * 0.36, 0.3, -0.15 + Math.sin(a * 2.094) * 0.36]); }
    s.box(I.stainless, [0.55, 1.5, 0.35], [1.2, 0.95, -0.4]).box(I.screen, [0.28, 0.2, 0.01], [1.2, 1.35, -0.22]).cyl(I.red, 0.02, 0.02, [1.05, 1.15, -0.215], 'z').tube(I.stainless, 0.028, [[-1.05, 0.25, 0.4], [-1.05, 0.25, 0.55], [1.3, 0.25, 0.55], [1.3, 0.9, 0.55], [0.6, 0.9, 0.55]], true).tube(I.stainless, 0.028, [[-0.05, 0.25, 0.4], [-0.05, 0.25, 0.55]], true); motor(s, 0.55, 0.32, 0.2, 0.09);
  });
  add('pump-skid', 'Dosing skid with two pumps', 'module unit', (s) => { s.box(I.sky, [2, 0.1, 1.1], [0, 0.05, 0]).cyl(I.white, 0.38, 0.9, [-0.55, 0.55, 0]).cyl(I.dark, 0.12, 0.05, [-0.55, 1.02, 0]); for (const z of [-0.28, 0.28]) { s.cyl(I.stainless, 0.08, 0.09, [0.1, 0.26, z], 'x'); motor(s, 0.16, 0.26, z, 0.08); s.tube(I.stainless, 0.018, [[0.1, 0.32, z], [0.1, 0.85, z], [0.1, 0.85, 0]], true); } s.tube(I.stainless, 0.022, [[0.1, 0.85, 0], [0.75, 0.85, 0], [0.75, 1.3, 0]], true).box(I.light, [0.4, 0.5, 0.2], [0.7, 1.1, -0.4]).box(I.dark, [0.05, 0.8, 0.05], [0.7, 0.45, -0.4]).box(I.lit, [0.16, 0.1, 0.005], [0.7, 1.2, -0.297]); });
  add('evaporator', 'Falling-film evaporator', 'concentration column tower', (s) => { s.on(I.zinc, [0.12, 5.4, 0.12], -0.65, 0, -0.5).on(I.zinc, [0.12, 5.4, 0.12], 0.65, 0, -0.5).on(I.zinc, [0.12, 5.4, 0.12], -0.65, 0, 0.5).on(I.zinc, [0.12, 5.4, 0.12], 0.65, 0, 0.5); for (const y of [1.8, 3.6, 5.3]) s.box(I.zinc, [1.5, 0.1, 1.2], [0, y, 0]); s.cyl(I.stainless, 0.34, 3.7, [0, 3.7, 0]).ball(I.stainless, 0.34, [0, 5.55, 0], [1, 0.5, 1]).cyl(I.stainless, 0.5, 1.1, [1.35, 1.5, 0]).ball(I.stainless, 0.5, [1.35, 2.05, 0], [1, 0.45, 1]).cyl(I.stainless, 0.5, 0.45, [1.35, 0.72, 0], 'y').cyl(I.stainless, 0.15, 1.1, [0.7, 1.55, 0], 'x').tube(I.stainless, 0.12, [[1.35, 2.25, 0], [1.35, 3, 0], [1.35, 5.7, 0]]); for (const a of range(3)) s.cyl(I.stainless, 0.035, 0.6, [1.35 + Math.cos(a * 2.1) * 0.42, 0.3, Math.sin(a * 2.1) * 0.42]); });
  add('hydrocyclone', 'Cyclone separator', 'dust solids', (s) => { s.cyl(I.light, 0.35, 0.6, [0, 2.1, 0]).cyl(I.light, 0.08, 1.1, [0, 1.25, 0], 'y', 0.35).cyl(I.light, 0.16, 0.5, [0, 2.6, 0]).box(I.light, [0.5, 0.3, 0.18], [-0.4, 2.2, 0.24]).cyl(I.dark, 0.22, 0.5, [0, 0.35, 0]).cyl(I.steel, 0.09, 0.12, [0, 0.66, 0]); for (const a of range(3)) s.bar(I.zinc, [Math.cos(a * 2.094) * 0.5, 0, Math.sin(a * 2.094) * 0.5], [Math.cos(a * 2.094) * 0.36, 1.9, Math.sin(a * 2.094) * 0.36], 0.025); });
});
