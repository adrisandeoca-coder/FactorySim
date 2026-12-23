import { family, INK as I, X, NX, range, spread, type Port, type Solid } from '../Solid';

/** Rolled sections (EN 10365): height, width, web, flange in metres */
const IPE = { 100: [0.1, 0.055, 0.0041, 0.0057], 160: [0.16, 0.082, 0.005, 0.0074], 200: [0.2, 0.1, 0.0056, 0.0085], 300: [0.3, 0.15, 0.0071, 0.0107], 400: [0.4, 0.18, 0.0086, 0.0135] } as const;
const HEB = { 100: [0.1, 0.1, 0.006, 0.01], 160: [0.16, 0.16, 0.008, 0.013], 200: [0.2, 0.2, 0.009, 0.015], 300: [0.3, 0.3, 0.011, 0.019] } as const;
const ends = (L: number, k: string, y = 0): Port[] => [{ p: [-L / 2, y, 0], d: NX, k }, { p: [L / 2, y, 0], d: X, k }];
export function rail(s: Solid, L: number, y = 0, z = 0) {
  for (const h of [0.55, 1.1]) s.cyl(I.yellow, 0.021, L, [0, y + h, z], 'x');
  for (const x of spread(Math.max(2, Math.round(L / 1.2) + 1), L - 0.05)) s.cyl(I.yellow, 0.021, 1.1, [x, y + 0.55, z]);
  s.box(I.yellow, [L, 0.1, 0.008], [0, y + 0.06, z]);
}
function grating(s: Solid, w: number, d: number, y: number) {
  s.box(I.zinc, [w, 0.03, 0.006], [0, y, -d / 2]).box(I.zinc, [w, 0.03, 0.006], [0, y, d / 2]);
  for (const z of spread(Math.round(d / 0.066), d - 0.03)) s.box(I.zinc, [w, 0.028, 0.004], [0, y, z], undefined, 0.001);
  for (const x of spread(Math.round(w / 0.2) + 1, w)) s.box(I.zinc, [0.006, 0.012, d], [x, y + 0.008, 0], undefined, 0.001);
}

export const STRUCTURE = family('structure', (add) => {
  for (const [k, d] of Object.entries(IPE)) for (const L of [2, 4, 6]) add(`ipe${k}-${L}`, `Beam IPE ${k}, ${L} m`, 'steel girder profile I-beam', (s) => { s.beam(I.grey, d[0], d[1], d[2], d[3], L, [0, 0, 0], 'x'); return ends(L, `ipe${k}`); }, 3);
  for (const [k, d] of Object.entries(HEB)) for (const L of [3, 4.5, 6]) add(`heb${k}-${L}`, `Column HEB ${k}, ${L} m`, 'steel post stanchion H-beam', (s) => { s.beam(I.grey, d[0], d[1], d[2], d[3], L, [0, L / 2, 0], 'y').on(I.grey, [d[0] * 2, 0.025, d[0] * 2], 0, 0, 0).box(I.grey, [d[0] * 1.2, 0.015, d[0] * 1.2], [0, L, 0]).bolts(I.zinc, 4, d[0] * 1.2, 0.014, 0.06, [0, 0.035, 0], 'y'); });
  for (const L of [6, 12]) add(`truss-${L}`, `Roof truss, ${L} m`, 'lattice girder', (s) => { const n = L; s.box(I.grey, [L, 0.12, 0.12], [0, 0, 0]).box(I.grey, [L, 0.12, 0.12], [0, 0.9, 0]); for (const i of range(n)) { const x = -L / 2 + i * (L / n), w = L / n; s.bar(I.grey, [x, 0, 0], [x + w / 2, 0.9, 0], 0.03).bar(I.grey, [x + w / 2, 0.9, 0], [x + w, 0, 0], 0.03); } return ends(L, 'truss'); }, 5);
  for (const h of [3, 6]) add(`concrete-column-${h}`, `Concrete column, ${h} m`, 'pillar', (s) => { s.on(I.concrete, [0.45, h, 0.45], 0, 0, 0).on(I.yellow, [0.47, 0.35, 0.47], 0, 0.15, 0).on(I.black, [0.475, 0.1, 0.475], 0, 0.27, 0); });
  for (const [w, d] of [[2, 1], [3, 2], [4, 3]]) for (const h of [1, 2.5]) add(`platform-${w}x${d}-${h}`, `Platform ${w} × ${d} m, ${h} m high`, 'mezzanine deck grating walkway service', (s) => {
    for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) s.on(I.zinc, [0.1, h, 0.1], x, 0, z).on(I.zinc, [0.2, 0.015, 0.2], x, 0, z);
    for (const z of [-d / 2, d / 2]) s.box(I.zinc, [w, 0.14, 0.05], [0, h - 0.07, z]); for (const x of [-w / 2, w / 2]) s.box(I.zinc, [0.05, 0.14, d], [x, h - 0.07, 0]);
    grating(s, w, d, h); rail(s, w, h, -d / 2);
    for (const e of [-1, 1]) { for (const y of [0.55, 1.1]) s.cyl(I.yellow, 0.021, d, [e * w / 2, h + y, 0], 'z'); for (const z of spread(Math.max(2, Math.round(d / 1.2) + 1), d)) s.cyl(I.yellow, 0.021, 1.1, [e * w / 2, h + 0.55, z]); s.box(I.yellow, [0.008, 0.1, d], [e * w / 2, h + 0.06, 0]); }
  });
  for (const h of [1, 2.5, 4]) add(`stairs-${h}`, `Stairs, ${h} m high`, 'steps staircase', (s) => {
    const n = Math.round(h / 0.19), run = n * 0.25;
    for (const i of range(n)) s.box(I.zinc, [0.85, 0.035, 0.27], [0, (i + 1) * (h / n) - 0.018, run / 2 - (i + 0.5) * 0.25]);
    for (const e of [-0.45, 0.45]) { s.bar(I.zinc, [e, 0.05, run / 2 + 0.1], [e, h - 0.05, -run / 2 + 0.1], 0.012, 0.2); for (const q of [0.55, 1.05]) s.bar(I.yellow, [e, q, run / 2], [e, h + q, -run / 2], 0.021); for (const t of spread(Math.max(2, Math.round(h * 1.2)), 1)) s.bar(I.yellow, [e, h * (t + 0.5), run / 2 - run * (t + 0.5)], [e, h * (t + 0.5) + 1.05, run / 2 - run * (t + 0.5)], 0.021); }
  });
  for (const h of [3, 5]) add(`ladder-${h}`, `Caged ladder, ${h} m`, 'access rungs', (s) => { for (const x of [-0.23, 0.23]) s.box(I.zinc, [0.03, h + 1.1, 0.06], [x, (h + 1.1) / 2, 0]); for (let y = 0.3; y < h; y += 0.28) s.cyl(I.zinc, 0.013, 0.45, [0, y, 0], 'x'); for (let y = 2.3; y <= h + 1; y += 0.75) s.ring(I.yellow, 0.36, 0.012, [0, y, 0.12], 'y'); for (const a of [0.5, 1.1, 1.571, 2.04, 2.64]) s.box(I.yellow, [0.03, h - 1.2, 0.006], [Math.cos(a) * 0.36, (h + 3.3) / 2, 0.12 + Math.sin(a) * 0.36], [0, -a + 1.571, 0]); });
  for (const L of [1, 2, 3]) add(`handrail-${L}`, `Handrail, ${L} m`, 'railing guard', (s) => { rail(s, L); return ends(L, 'handrail', 1.1); });
  for (const L of [1, 2]) add(`walkway-${L}`, `Grating walkway, ${L} m`, 'floor bridge', (s) => { grating(s, L, 0.9, 0); for (const z of [-0.45, 0.45]) { s.box(I.zinc, [L, 0.12, 0.04], [0, -0.05, z]); rail(s, L, 0, z); } return ends(L, 'walkway'); }, 2.5);
  // ── Walls and openings, 3 m high ──
  const W3 = 'partition building hall room';
  for (const L of [1, 2, 4]) add(`wall-${L}`, `Wall panel, ${L} m`, W3, (s) => { s.on(I.white, [L, 3, 0.1], 0, 0, 0).on(I.grey, [L, 0.12, 0.115], 0, 0, 0); for (let x = -L / 2 + 1; x < L / 2 - 0.1; x += 1) s.on(I.light, [0.012, 2.95, 0.104], x, 0.03, 0); return ends(L, 'wall'); });
  for (const L of [2, 4]) add(`wall-window-${L}`, `Wall with window, ${L} m`, W3, (s) => { s.on(I.white, [L, 1, 0.1], 0, 0, 0).on(I.white, [L, 0.7, 0.1], 0, 2.3, 0).on(I.grey, [L, 0.12, 0.115], 0, 0, 0).box(I.glass, [L - 0.1, 1.3, 0.02], [0, 1.65, 0]); for (const x of spread(L + 1, L - 0.06)) s.box(I.dark, [0.06, 1.3, 0.11], [x, 1.65, 0]); for (const y of [1.02, 2.28]) s.box(I.dark, [L, 0.05, 0.12], [0, y, 0]); return ends(L, 'wall'); });
  add('wall-door', 'Wall with door, 2 m', `${W3} entrance`, (s) => { for (const e of [-1, 1]) s.on(I.white, [0.5, 3, 0.1], e * 0.75, 0, 0); s.on(I.white, [1, 0.85, 0.1], 0, 2.15, 0).box(I.dark, [0.05, 2.15, 0.13], [-0.49, 1.07, 0]).box(I.dark, [0.05, 2.15, 0.13], [0.49, 1.07, 0]).box(I.dark, [1, 0.05, 0.13], [0, 2.15, 0]).box(I.sky, [0.92, 2.1, 0.05], [0, 1.06, 0]).box(I.glass, [0.3, 0.6, 0.055], [0.18, 1.55, 0]).box(I.steel, [0.14, 0.025, 0.12], [-0.35, 1.05, 0]); return ends(2, 'wall'); });
  add('wall-double-door', 'Wall with double door, 3 m', `${W3} entrance`, (s) => { for (const e of [-1, 1]) s.on(I.white, [0.6, 3, 0.1], e * 1.2, 0, 0).box(I.sky, [0.87, 2.15, 0.05], [e * 0.44, 1.08, 0]).box(I.glass, [0.3, 0.7, 0.055], [e * 0.44, 1.55, 0]).box(I.steel, [0.03, 0.35, 0.12], [e * 0.08, 1.1, 0]).box(I.dark, [0.05, 2.2, 0.13], [e * 0.89, 1.1, 0]); s.on(I.white, [1.8, 0.8, 0.1], 0, 2.2, 0); return ends(3, 'wall'); });
  for (const L of [1, 2]) add(`glass-wall-${L}`, `Glass partition, ${L} m`, `${W3} office`, (s) => { s.box(I.glass, [L - 0.06, 2.85, 0.012], [0, 1.5, 0]).box(I.dark, [L, 0.06, 0.05], [0, 0.03, 0]).box(I.dark, [L, 0.06, 0.05], [0, 2.97, 0]); for (const x of [-L / 2 + 0.02, L / 2 - 0.02]) s.box(I.dark, [0.04, 3, 0.05], [x, 1.5, 0]); return ends(L, 'wall'); });
  for (const [w, h] of [[3, 3], [4, 4.5]]) add(`sectional-door-${w}`, `Sectional door ${w} × ${h} m`, 'gate dock overhead', (s) => { s.on(I.sky, [w, h, 0.05], 0, 0, 0); for (let y = 0.5; y < h; y += 0.5) s.on(I.dark, [w, 0.015, 0.055], 0, y, 0); for (const x of spread(3, w * 0.66)) s.box(I.glass, [0.6, 0.25, 0.06], [x, 1.7, 0]).box(I.dark, [0.66, 0.31, 0.055], [x, 1.7, 0]); for (const e of [-1, 1]) s.on(I.zinc, [0.12, h + 0.3, 0.14], e * (w / 2 + 0.06), 0, -0.03); s.box(I.zinc, [w + 0.24, 0.3, 0.2], [0, h + 0.15, -0.05]); });
  add('speed-door', 'High-speed door 3 × 3 m', 'roll fast curtain', (s) => { s.on(I.orange, [3, 3, 0.012], 0, 0, 0).box(I.glass, [2.6, 0.7, 0.02], [0, 1.6, 0]).on(I.black, [3, 0.12, 0.03], 0, 0, 0); for (const e of [-1, 1]) s.on(I.light, [0.22, 3.1, 0.25], e * 1.61, 0, 0).box(I.amber, [0.1, 0.1, 0.02], [e * 1.61, 2.8, 0.135]); s.box(I.light, [3.44, 0.5, 0.5], [0, 3.3, 0], undefined, 0.04); });
  add('strip-curtain', 'Strip curtain 2.5 × 2.5 m', 'plastic door cold', (s) => { s.box(I.zinc, [2.6, 0.06, 0.06], [0, 2.53, 0]); for (const x of spread(13, 2.35)) s.box(I.tint, [0.2, 2.5, 0.004], [x, 1.25, (Math.round(x * 5) % 2) * 0.012]); });
  add('dock-leveller', 'Dock leveller', 'loading ramp truck', (s) => { s.box(I.dark, [2, 0.6, 2.4], [0, -0.3, 0]).box(I.iron, [2, 0.02, 2.4], [0, 0.02, 0]).box(I.iron, [1.9, 0.02, 0.4], [0, 0.0, 1.35], [0.12, 0, 0]); for (const e of [-1, 1]) s.box(I.yellow, [0.08, 0.03, 2.4], [e * 0.96, 0.03, 0]); });
  add('pit-cover', 'Drain channel, 2 m', 'gutter floor grate', (s) => { grating(s, 2, 0.24, 0.005); s.box(I.stainless, [2, 0.012, 0.03], [0, 0.006, 0.13]).box(I.stainless, [2, 0.012, 0.03], [0, 0.006, -0.13]); return ends(2, 'drain'); });
  for (const n of [2, 4]) add(`office-cabin-${n}`, `Shop-floor office, ${n + 1} m`, 'cabin room supervisor', (s) => { const w = n + 1, d = 3; s.on(I.white, [w, 0.95, d], 0, 0, 0).on(I.white, [w, 0.55, d], 0, 2.35, 0).on(I.dark, [w + 0.2, 0.1, d + 0.2], 0, 2.9, 0).box(I.glass, [w - 0.06, 1.4, d - 0.06], [0, 1.65, 0]); for (const x of spread(n + 1, w - 0.07)) for (const z of [-d / 2 + 0.035, d / 2 - 0.035]) s.box(I.dark, [0.07, 1.42, 0.07], [x, 1.65, z]); s.box(I.sky, [0.92, 2.08, 0.06], [w * 0.28, 1.05, d / 2 + 0.01]).box(I.steel, [0.12, 0.03, 0.06], [w * 0.28 - 0.35, 1.02, d / 2 + 0.06]); });
});
