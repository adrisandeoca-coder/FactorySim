/**
 * Routes on the factory floor that go around machines, for conveyors, people
 * and vehicles. Straight runs and 90° turns only. Metres on the X/Z floor.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Pt { x: number; z: number }
/** A machine: centre and half size */
export interface Stop { x: number; z: number; hx: number; hz: number }
export interface Side { axis: 'x' | 'z'; sign: number }

export interface RouteRules {
  /** Never entered */
  solid: Rect[];
  /** Crossed only when going around is much longer */
  belts: Rect[];
  /** Distance kept from both */
  clear: number;
  /** How far from a machine the route starts and ends */
  reach: number;
  /** Extra metres for using a side; Infinity forbids it */
  fromCost?: (s: Side) => number;
  toCost?: (s: Side) => number;
}

const TURN = 1.2; // metres of detour that one turn less is worth
const CROSS = 8; // metres of detour that one crossing less is worth
const SIDES: Side[] = [{ axis: 'x', sign: 1 }, { axis: 'x', sign: -1 }, { axis: 'z', sign: 1 }, { axis: 'z', sign: -1 }];
const E = 1e-4;

export const rectOf = (s: Stop): Rect => ({ x0: s.x - s.hx, x1: s.x + s.hx, z0: s.z - s.hz, z1: s.z + s.hz });

/** Does the straight run a→b enter r grown by `by`? */
function hits(ax: number, az: number, bx: number, bz: number, r: Rect, by: number): boolean {
  return Math.max(ax, bx) > r.x0 - by + E && Math.min(ax, bx) < r.x1 + by - E
    && Math.max(az, bz) > r.z0 - by + E && Math.min(az, bz) < r.z1 + by - E;
}

/** True when a right-angled path stays `by` metres out of all rectangles. */
export function pathIsClear(path: Pt[], rects: Rect[], by: number): boolean {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (rects.some((r) => hits(a.x, a.z, b.x, b.z, r, by))) return false;
  }
  return true;
}

const lines = (v: number[]) => [...v].sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.01);
const at = (v: number[], x: number) => { let k = 0; for (let i = 1; i < v.length; i++) if (Math.abs(v[i] - x) < Math.abs(v[k] - x)) k = i; return k; };

/**
 * Shortest path from beside `from` to beside `to`: Dijkstra on the grid made
 * by the edges of all obstacles, so runs line up exactly with the machines.
 * Null when there is no way.
 */
export function floorRoute(from: Stop, to: Stop, rules: RouteRules): { path: Pt[]; from: Side; to: Side } | null {
  const { solid, belts, clear, reach, fromCost = () => 0, toCost = () => 0 } = rules;
  const dock = (s: Stop, f: Side): Pt => (f.axis === 'x' ? { x: s.x + f.sign * (s.hx + reach), z: s.z } : { x: s.x, z: s.z + f.sign * (s.hz + reach) });
  const free = (p: Pt) => !solid.some((r) => hits(p.x, p.z, p.x, p.z, r, clear));
  const starts = SIDES.map((f) => ({ f, p: dock(from, f), c: fromCost(f) })).filter((d) => d.c < Infinity && free(d.p));
  const ends = SIDES.map((f) => ({ f, p: dock(to, f), c: toCost(f) })).filter((d) => d.c < Infinity && free(d.p));
  if (!starts.length || !ends.length) return null;

  const all = [...solid, ...belts], pts = [...starts, ...ends].map((d) => d.p);
  const xs = lines([...all.flatMap((r) => [r.x0 - clear, r.x1 + clear]), ...pts.map((p) => p.x)]);
  const zs = lines([...all.flatMap((r) => [r.z0 - clear, r.z1 + clear]), ...pts.map((p) => p.z)]);
  const W = xs.length, H = zs.length;
  const cell = (p: Pt) => at(xs, p.x) + at(zs, p.z) * W;

  const known = new Map<number, number>();
  /** Metres from one crossing of grid lines to the next, with penalties */
  const cost = (a: number, b: number): number => {
    const key = Math.min(a, b) * 2 + (Math.abs(a - b) === 1 ? 0 : 1);
    let c = known.get(key);
    if (c === undefined) {
      const ax = xs[a % W], az = zs[(a / W) | 0], bx = xs[b % W], bz = zs[(b / W) | 0];
      const len = Math.abs(bx - ax) + Math.abs(bz - az);
      c = solid.some((r) => hits(ax, az, bx, bz, r, clear)) ? Infinity
        : len + belts.reduce((n, r) => {
          if (!hits(ax, az, bx, bz, r, clear)) return n;
          const across = ax === bx ? r.z1 - r.z0 : r.x1 - r.x0; // spread over the belt's width
          return n + (CROSS * len) / Math.min(across + 2 * clear, 1.5);
        }, 0);
      known.set(key, c);
    }
    return c;
  };

  const N = W * H * 4;
  const best = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap: [number, number][] = [];
  const push = (d: number, k: number) => {
    let i = heap.push([d, k]) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[i][0] <= heap[c][0]) break;
        [heap[c], heap[i]] = [heap[i], heap[c]]; i = c;
      }
    }
    return top;
  };
  // State = grid crossing × direction (index in SIDES)
  for (const s of starts) {
    const k = cell(s.p) * 4 + SIDES.indexOf(s.f);
    if (s.c < best[k]) { best[k] = s.c; push(s.c, k); }
  }
  let end = -1, endCost = Infinity, endSide: Side = SIDES[0];
  while (heap.length) {
    const [d, k] = pop();
    if (d >= endCost) break;
    if (d > best[k]) continue;
    const c = k >> 2, dir = k & 3, i = c % W, j = (c / W) | 0;
    for (const e of ends) {
      if (cell(e.p) !== c) continue;
      // The last piece runs into the machine: opposite to the side's direction
      const into = SIDES.findIndex((s) => s.axis === e.f.axis && s.sign === -e.f.sign);
      const total = d + e.c + (into === dir ? 0 : (into ^ 1) === dir ? Infinity : TURN);
      if (total < endCost) { endCost = total; end = k; endSide = e.f; }
    }
    for (let n = 0; n < 4; n++) {
      if (n === (dir ^ 1)) continue; // no U-turns
      const ni = i + (n === 0 ? 1 : n === 1 ? -1 : 0), nj = j + (n === 2 ? 1 : n === 3 ? -1 : 0);
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nc = ni + nj * W, step = cost(c, nc);
      if (step === Infinity) continue;
      const nd = d + step + (n === dir ? 0 : TURN), nk = nc * 4 + n;
      if (nd < best[nk]) { best[nk] = nd; prev[nk] = k; push(nd, nk); }
    }
  }
  if (end < 0) return null;

  const path: Pt[] = [];
  let first = end;
  for (let k = end; k >= 0; k = prev[k]) { first = k; path.push({ x: xs[(k >> 2) % W], z: zs[((k >> 2) / W) | 0] }); }
  path.reverse();
  return { path: corners(path), from: SIDES[first & 3], to: endSide };
}

/** Drops the points in the middle of straight runs. */
export function corners(path: Pt[]): Pt[] {
  const p = path.filter((q, i) => i === 0 || Math.hypot(q.x - path[i - 1].x, q.z - path[i - 1].z) > E);
  return p.filter((q, i) => i === 0 || i === p.length - 1
    || Math.abs((q.x - p[i - 1].x) * (p[i + 1].z - q.z) - (q.z - p[i - 1].z) * (p[i + 1].x - q.x)) > 1e-6);
}

/** Moves overlapping machines apart along the shorter way (racks only along X), `gap` metres between them. */
export function separate(stops: (Stop & { alongX?: boolean })[], gap: number): void {
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
      const a = stops[i], b = stops[j];
      const ox = a.hx + b.hx + gap - Math.abs(b.x - a.x), oz = a.hz + b.hz + gap - Math.abs(b.z - a.z);
      if (ox <= E || oz <= E) continue;
      moved = true;
      if (ox <= oz || a.alongX || b.alongX) { const d = ((b.x >= a.x ? 1 : -1) * ox) / 2; a.x -= d; b.x += d; }
      else { const d = ((b.z >= a.z ? 1 : -1) * oz) / 2; a.z -= d; b.z += d; }
    }
    if (!moved) return;
  }
}
