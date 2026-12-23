import { family, INK as I, X, NX, UP, DOWN, Z, NZ, type Ink, type Port, type Solid, type V3, type Axis } from '../Solid';

/** Outside diameter (ISO 4200) and PN16 flange: diameter, thickness, bolts (EN 1092-1), in metres */
const DN: Record<number, { od: number; fl: number; t: number; n: number }> = {
  25: { od: 0.0337, fl: 0.115, t: 0.018, n: 4 }, 50: { od: 0.0603, fl: 0.165, t: 0.018, n: 4 }, 80: { od: 0.0889, fl: 0.2, t: 0.02, n: 8 },
  100: { od: 0.1143, fl: 0.22, t: 0.02, n: 8 }, 150: { od: 0.1683, fl: 0.285, t: 0.022, n: 8 }, 200: { od: 0.2191, fl: 0.34, t: 0.024, n: 12 }, 300: { od: 0.3239, fl: 0.46, t: 0.028, n: 12 },
};
export const pipe = (dn: number) => DN[dn];
const ALL = [25, 50, 80, 100, 150, 200, 300], MID = [50, 80, 100, 150, 200];
const port = (dn: number, p: V3, d: V3): Port => ({ p, d, k: `dn${dn}` });

/** Flange whose face is at p, looking along dir */
export function flange(s: Solid, dn: number, p: V3, dir: V3, ink: Ink = I.stainless) {
  const { fl, t, n } = DN[dn], axis: Axis = dir[0] ? 'x' : dir[1] ? 'y' : 'z';
  const at = (k: number): V3 => [p[0] - dir[0] * k, p[1] - dir[1] * k, p[2] - dir[2] * k];
  s.cyl(ink, fl / 2, t, at(t / 2), axis).cyl(ink, DN[dn].od * 0.62, t * 1.8, at(t * 1.9), axis);
  s.bolts(I.iron, n, fl * 0.39, fl * 0.042 + 0.003, t * 1.9, at(t * 0.95), axis);
}
/** Straight-through fitting between two flanges, length L along X */
function inline(s: Solid, dn: number, L: number, ink: Ink = I.stainless): Port[] {
  flange(s, dn, [-L / 2, 0, 0], NX, ink); flange(s, dn, [L / 2, 0, 0], X, ink);
  return [port(dn, [-L / 2, 0, 0], NX), port(dn, [L / 2, 0, 0], X)];
}
function handwheel(s: Solid, r: number, y: number, ink: Ink = I.red) {
  s.ring(ink, r, r * 0.09, [0, y, 0]).cyl(ink, r * 0.16, r * 0.2, [0, y, 0]);
  for (const a of [0, 2.094, 4.189]) s.bar(ink, [0, y, 0], [Math.cos(a) * r, y, Math.sin(a) * r], r * 0.06);
}

export const PIPING = family('piping', (add) => {
  const H = 1;
  for (const dn of ALL) for (const L of [0.5, 1, 2, 3, 6]) add(`pipe-dn${dn}-${L}`, `Pipe DN${dn}, ${L} m`, 'straight tube flanged stainless spool', (s) => { s.cyl(I.stainless, DN[dn].od / 2, L, [0, 0, 0], 'x'); return inline(s, dn, L); }, H);
  for (const dn of [50, 100, 200]) for (const L of [1, 3]) add(`insulated-dn${dn}-${L}`, `Insulated pipe DN${dn}, ${L} m`, 'hot cladding steam lagging', (s) => {
    s.cyl(I.zinc, DN[dn].od / 2 + 0.05, L - 0.2, [0, 0, 0], 'x').cyl(I.stainless, DN[dn].od / 2, L, [0, 0, 0], 'x');
    for (let x = -L / 2 + 0.3; x < L / 2 - 0.15; x += 0.5) s.cyl(I.steel, DN[dn].od / 2 + 0.053, 0.02, [x, 0, 0], 'x');
    return inline(s, dn, L);
  }, H);
  for (const dn of ALL) {
    const { od } = DN[dn], R = od * 1.5, e = R + 0.06;
    add(`elbow-dn${dn}`, `Elbow 90° DN${dn}`, 'bend corner horizontal', (s) => {
      s.ring(I.stainless, R, od / 2, [-R, 0, R], 'y', -Math.PI / 2).cyl(I.stainless, od / 2, 0.06, [-R - 0.03, 0, 0], 'x').cyl(I.stainless, od / 2, 0.06, [0, 0, R + 0.03], 'z');
      flange(s, dn, [-e, 0, 0], NX); flange(s, dn, [0, 0, e], Z);
      return [port(dn, [-e, 0, 0], NX), port(dn, [0, 0, e], Z)];
    }, H);
    add(`elbow-up-dn${dn}`, `Elbow 90° up DN${dn}`, 'bend corner vertical riser', (s) => {
      s.ring(I.stainless, R, od / 2, [-R, R, 0], 'z', -Math.PI / 2).cyl(I.stainless, od / 2, 0.06, [-R - 0.03, 0, 0], 'x').cyl(I.stainless, od / 2, 0.06, [0, R + 0.03, 0]);
      flange(s, dn, [-e, 0, 0], NX); flange(s, dn, [0, e, 0], UP);
      return [port(dn, [-e, 0, 0], NX), port(dn, [0, e, 0], UP)];
    }, H);
    add(`elbow-down-dn${dn}`, `Elbow 90° down DN${dn}`, 'bend corner vertical drop', (s) => {
      s.ring(I.stainless, R, od / 2, [-R, -R, 0], 'z', Math.PI / 2).cyl(I.stainless, od / 2, 0.06, [-R - 0.03, 0, 0], 'x').cyl(I.stainless, od / 2, 0.06, [0, -R - 0.03, 0]);
      flange(s, dn, [-e, 0, 0], NX); flange(s, dn, [0, -e, 0], DOWN);
      return [port(dn, [-e, 0, 0], NX), port(dn, [0, -e, 0], DOWN)];
    }, H);
  }
  for (const dn of ALL) for (const L of [1, 2]) add(`riser-dn${dn}-${L}`, `Vertical pipe DN${dn}, ${L} m`, 'riser upright drop', (s) => {
    s.cyl(I.stainless, DN[dn].od / 2, L, [0, 0, 0]); flange(s, dn, [0, L / 2, 0], UP); flange(s, dn, [0, -L / 2, 0], DOWN);
    return [port(dn, [0, L / 2, 0], UP), port(dn, [0, -L / 2, 0], DOWN)];
  }, L / 2);
  for (const dn of MID) {
    const { od, fl } = DN[dn], b = od + 0.12, L = b * 2;
    add(`tee-dn${dn}`, `Tee DN${dn}`, 'branch junction', (s) => {
      s.cyl(I.stainless, od / 2, L, [0, 0, 0], 'x').cyl(I.stainless, od / 2, b, [0, 0, b / 2], 'z'); flange(s, dn, [0, 0, b], Z);
      return [...inline(s, dn, L), port(dn, [0, 0, b], Z)];
    }, H);
    add(`cross-dn${dn}`, `Cross DN${dn}`, 'four way junction', (s) => {
      s.cyl(I.stainless, od / 2, L, [0, 0, 0], 'x').cyl(I.stainless, od / 2, L, [0, 0, 0], 'z'); flange(s, dn, [0, 0, b], Z); flange(s, dn, [0, 0, -b], NZ);
      return [...inline(s, dn, L), port(dn, [0, 0, b], Z), port(dn, [0, 0, -b], NZ)];
    }, H);
    add(`blind-dn${dn}`, `Blind flange DN${dn}`, 'end cap', (s) => { s.cyl(I.stainless, fl / 2, 0.022, [0.011, 0, 0], 'x').bolts(I.iron, DN[dn].n, fl * 0.39, fl * 0.045, 0.045, [0.011, 0, 0], 'x'); return [port(dn, [0, 0, 0], NX)]; }, H);
    const V = 0.1 + od * 1.6;
    add(`gate-valve-dn${dn}`, `Gate valve DN${dn}`, 'shut-off handwheel isolation', (s) => {
      s.cyl(I.sky, od * 0.62, V, [0, 0, 0], 'x').box(I.sky, [od * 0.95, od * 1.7, od * 1.35], [0, od * 0.45, 0], undefined, 0.02).cyl(I.sky, od * 0.8, 0.03, [0, od * 1.35, 0]).cyl(I.sky, od * 0.42, od * 0.9, [0, od * 1.8, 0], 'y', od * 0.3);
      s.cyl(I.chrome, od * 0.12, od * 1.4, [0, od * 2.7, 0]); handwheel(s, od * 0.75 + 0.03, od * 2.6);
      return inline(s, dn, V, I.sky);
    }, H);
    add(`globe-valve-dn${dn}`, `Globe valve DN${dn}`, 'regulating handwheel', (s) => {
      s.ball(I.green, od * 0.95, [0, 0, 0], [1.05, 1, 0.95]).cyl(I.green, od * 0.62, V * 1.1, [0, 0, 0], 'x').cyl(I.green, od * 0.72, 0.03, [0, od * 0.98, 0]).bolts(I.iron, 6, od * 0.6, od * 0.06, 0.05, [0, od * 0.98, 0], 'y');
      for (const e of [-1, 1]) s.bar(I.green, [e * od * 0.45, od, 0], [e * od * 0.22, od * 2, 0], od * 0.1);
      s.cyl(I.green, od * 0.3, od * 0.25, [0, od * 2, 0]).cyl(I.chrome, od * 0.1, od * 1.5, [0, od * 1.8, 0]); handwheel(s, od * 0.6 + 0.03, od * 2.4);
      return inline(s, dn, V * 1.1, I.green);
    }, H);
    add(`ball-valve-dn${dn}`, `Ball valve DN${dn}`, 'lever shut-off', (s) => {
      s.ball(I.stainless, od * 0.85, [0, 0, 0]).cyl(I.stainless, od * 0.66, V * 0.9, [0, 0, 0], 'x').cyl(I.steel, od * 0.22, od * 0.6, [0, od * 0.95, 0]).box(I.yellow, [od * 1.2 + 0.16, 0.012, 0.03], [od * 0.6 + 0.05, od * 1.25, 0]);
      return inline(s, dn, V * 0.9);
    }, H);
    add(`butterfly-valve-dn${dn}`, `Butterfly valve DN${dn}`, 'wafer lever', (s) => {
      s.cyl(I.blue, fl * 0.42, 0.05, [0, 0, 0], 'x').cyl(I.blue, od * 0.16 + 0.01, od * 1.1, [0, od * 0.85, 0]).box(I.dark, [0.09, 0.02, 0.09], [0, od * 1.4, 0]).box(I.black, [0.2, 0.014, 0.03], [0.1, od * 1.4 + 0.02, 0]);
      return inline(s, dn, 0.12);
    }, H);
    add(`control-valve-dn${dn}`, `Control valve DN${dn}`, 'pneumatic actuator positioner automatic', (s) => {
      const y = od * 1.4;
      s.ball(I.light, od * 0.9, [0, 0, 0]).cyl(I.light, od * 0.62, V, [0, 0, 0], 'x').cyl(I.light, od * 0.5, od * 0.9, [0, od * 0.9, 0]);
      for (const e of [-1, 1]) s.bar(I.light, [e * od * 0.35, y, 0], [e * od * 0.35, y + 0.18, 0], 0.012);
      s.cyl(I.chrome, 0.012, 0.24, [0, y + 0.08, 0]).lathe(I.sky, [[0.02, 0], [0.13, 0.05], [0.16, 0.08], [0.16, 0.1], [0.13, 0.14], [0.02, 0.19]], [0, y + 0.18, 0]).bolts(I.iron, 10, 0.15, 0.007, 0.035, [0, y + 0.27, 0], 'y');
      s.box(I.dark, [0.09, 0.13, 0.08], [0, y + 0.08, 0.09]).cyl(I.white, 0.025, 0.01, [0, y + 0.1, 0.133], 'z').tube(I.black, 0.005, [[0.03, y + 0.14, 0.09], [0.1, y + 0.2, 0.12], [0.08, y + 0.28, 0.06]]);
      return inline(s, dn, V, I.light);
    }, H);
    add(`check-valve-dn${dn}`, `Check valve DN${dn}`, 'non-return swing', (s) => {
      s.ball(I.sky, od * 0.85, [0, od * 0.1, 0], [1.1, 1, 0.9]).cyl(I.sky, od * 0.62, V, [0, 0, 0], 'x').cyl(I.sky, od * 0.7, 0.03, [0, od * 0.92, 0]).bolts(I.iron, 6, od * 0.58, od * 0.06, 0.05, [0, od * 0.92, 0], 'y').box(I.white, [od * 0.7, od * 0.12, 0.004], [0, 0, od * 0.78]);
      return inline(s, dn, V, I.sky);
    }, H);
    add(`strainer-dn${dn}`, `Y-strainer DN${dn}`, 'filter dirt trap', (s) => {
      s.cyl(I.green, od * 0.66, V, [0, 0, 0], 'x').bar(I.green, [0, 0, 0], [od * 0.95, -od * 1.25, 0], od * 0.5).bar(I.green, [od * 0.9, -od * 1.2, 0], [od * 1.02, -od * 1.35, 0], od * 0.68);
      return inline(s, dn, V, I.green);
    }, H);
    add(`flow-meter-dn${dn}`, `Flow meter DN${dn}`, 'magnetic inductive sensor instrument', (s) => {
      s.cyl(I.white, od * 0.85, V * 0.62, [0, 0, 0], 'x').cyl(I.stainless, od / 2, V, [0, 0, 0], 'x').cyl(I.white, 0.025, 0.12, [0, od * 0.85 + 0.05, 0]).box(I.sky, [0.15, 0.11, 0.11], [0, od * 0.85 + 0.16, 0], undefined, 0.02).box(I.lit, [0.08, 0.045, 0.004], [0, od * 0.85 + 0.17, 0.057]);
      return inline(s, dn, V);
    }, H);
    add(`pipe-shoe-dn${dn}`, `Pipe support DN${dn}`, 'stand foot saddle bracket', (s) => {
      const y = H - od / 2 - 0.02;
      s.on(I.zinc, [0.2, 0.012, 0.2], 0, 0, 0).on(I.zinc, [0.06, y - 0.03, 0.06], 0, 0.012, 0).box(I.zinc, [0.08, 0.02, od + 0.09], [0, y, 0]).ring(I.steel, od / 2 + 0.006, 0.007, [0, H, 0], 'x').bolts(I.iron, 4, 0.115, 0.01, 0.03, [0, 0.02, 0], 'y');
    });
  }
  for (const [a, b] of [[80, 50], [100, 80], [150, 100], [200, 150], [300, 200]]) add(`reducer-${a}-${b}`, `Reducer DN${a} to DN${b}`, 'concentric cone adapter', (s) => {
    s.cyl(I.stainless, DN[a].od / 2, 0.18, [0, 0, 0], 'x', DN[b].od / 2).cyl(I.stainless, DN[a].od / 2, 0.06, [-0.12, 0, 0], 'x').cyl(I.stainless, DN[b].od / 2, 0.06, [0.12, 0, 0], 'x');
    flange(s, a, [-0.15, 0, 0], NX); flange(s, b, [0.15, 0, 0], X);
    return [port(a, [-0.15, 0, 0], NX), port(b, [0.15, 0, 0], X)];
  }, H);
  add('gauge', 'Pressure gauge', 'manometer instrument', (s) => { s.cyl(I.brass, 0.01, 0.1, [0, 0.05, 0]).cyl(I.stainless, 0.055, 0.035, [0, 0.15, 0], 'z').cyl(I.white, 0.048, 0.004, [0, 0.15, 0.018], 'z').box(I.red, [0.004, 0.04, 0.003], [0.012, 0.16, 0.021], [0, 0, -0.6]); }, H + 0.06);
  add('thermometer', 'Thermometer', 'temperature instrument', (s) => { s.cyl(I.stainless, 0.009, 0.12, [0, 0.06, 0]).box(I.sky, [0.035, 0.16, 0.02], [0, 0.2, 0]).box(I.white, [0.02, 0.13, 0.003], [0, 0.2, 0.011]).box(I.red, [0.004, 0.07, 0.003], [0, 0.17, 0.013]); }, H + 0.06);
  add('safety-valve', 'Safety valve', 'relief pressure', (s) => { s.cyl(I.brass, 0.03, 0.08, [0, 0.04, 0]).cyl(I.brass, 0.045, 0.06, [0, 0.11, 0]).cyl(I.brass, 0.03, 0.1, [0.05, 0.11, 0], 'x').cyl(I.brass, 0.032, 0.14, [0, 0.2, 0], 'y', 0.024).cyl(I.red, 0.026, 0.03, [0, 0.285, 0]).box(I.steel, [0.12, 0.01, 0.015], [0.05, 0.27, 0]); }, H + 0.06);
  for (const n of [3, 5]) add(`pipe-rack-${n}`, `Pipe rack with ${n} lines, 6 m`, 'bridge overhead bundle', (s) => {
    for (const x of [-2.4, 2.4]) { for (const z of [-0.6, 0.6]) s.beam(I.zinc, 0.14, 0.14, 0.008, 0.012, 3.4, [x, 1.7, z], 'y').on(I.zinc, [0.3, 0.02, 0.3], x, 0, z); for (const y of [2.6, 3.33]) s.beam(I.zinc, 0.14, 0.1, 0.007, 0.01, 1.34, [x, y, 0], 'z'); }
    const c = [I.stainless, I.sky, I.green, I.yellow, I.zinc];
    for (let i = 0; i < n; i++) { const r = [0.084, 0.057, 0.044, 0.057, 0.11][i]; s.cyl(c[i], r, 6, [0, (i < 3 ? 2.67 : 3.4) + r, i < 3 ? -0.38 + i * 0.34 : -0.25 + (i - 3) * 0.5], 'x'); }
  });
});
