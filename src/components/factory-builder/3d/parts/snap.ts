import type { Port, V3 } from './Solid';

export interface Pose { x: number; z: number; h: number; rot: number }
export interface Socket { p: V3; d: V3; k: string }

const REACH = 0.7, GRID = 0.1;
const rad = (deg: number) => (deg * Math.PI) / 180;
const spin = ([x, y, z]: V3, rot: number): V3 => { const c = Math.cos(rad(rot)), s = Math.sin(rad(rot)); return [x * c + z * s, y, -x * s + z * c]; };

/** Ends of a placed part in the hall */
export function sockets(ports: Port[], at: Pose): Socket[] {
  return ports.map((q) => { const p = spin(q.p, at.rot); return { p: [p[0] + at.x, p[1] + at.h, p[2] + at.z], d: spin(q.d, at.rot), k: q.k }; });
}

/**
 * Where a part goes when it is held at `at`: onto a matching free end nearby
 * (turned to fit if needed), otherwise onto a 10 cm grid. `free` keeps it
 * exactly where the pointer is.
 */
export function snapPose(ports: Port[], at: Pose, others: Socket[], free = false): Pose & { joined: boolean } {
  let best: (Pose & { joined: boolean }) | null = null, score = Infinity;
  if (!free && ports.length) {
    // An end that already has a neighbour is taken
    const open = others.filter((a, i) => !others.some((b, j) => i !== j && b.k === a.k && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < 0.02));
    for (const turn of [0, 90, 180, 270]) {
      const rot = (at.rot + turn) % 360;
      for (const mine of sockets(ports, { ...at, rot })) for (const o of open) {
        if (o.k !== mine.k || mine.d[0] * o.d[0] + mine.d[1] * o.d[1] + mine.d[2] * o.d[2] > -0.97) continue;
        const dx = o.p[0] - mine.p[0], dy = o.p[1] - mine.p[1], dz = o.p[2] - mine.p[2];
        const flat = Math.hypot(dx, dz), s = flat + (turn ? 0.25 : 0) + Math.min(0.15, Math.abs(dy) * 0.05);
        if (flat > REACH || s >= score) continue;
        score = s;
        best = { x: at.x + dx, z: at.z + dz, h: at.h + dy, rot, joined: true };
      }
    }
  }
  if (best) return best;
  const g = (v: number) => (free ? v : Math.round(v / GRID) * GRID);
  return { x: g(at.x), z: g(at.z), h: at.h, rot: at.rot, joined: false };
}
