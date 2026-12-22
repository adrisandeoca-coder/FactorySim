/**
 * Which conveyor each part takes, and how parts share a belt. Both are plain
 * logic without drawing, so they can be tested on every example.
 */

export interface FlowEvent { type: string; entity_id: string; time: number; details?: Record<string, unknown> }
export interface FlowGraph {
  /** Node id → node type */
  types: Map<string, string>;
  /** Material-flow connections only (no people) */
  edges: { source: string; target: string }[];
  nameToId?: Map<string, string>;
}
export interface Hop { from: string; to: string; productType?: string }

/** These elements log every part that arrives. Others only log the finished batch. */
const LOGS_ARRIVALS = new Set(['station', 'buffer', 'source', 'sink', 'splitter', 'merge', 'conveyor', 'inspection', 'agv', 'crane', 'forklift']);
const MAX_HOPS = 4;
const MAX_PARTS = 4000;

/**
 * Follows every part by its id. When a part turns up somewhere new, it must
 * have travelled along the connections in between: those are the hops to show.
 */
export class PartTracker {
  private at = new Map<string, { node: string; type?: string }>();
  private out = new Map<string, string[]>();
  private in = new Map<string, string[]>();
  private paths = new Map<string, string[] | null>();
  private lastTime = -Infinity;
  private graph: FlowGraph = { types: new Map(), edges: [] };

  setGraph(graph: FlowGraph) {
    this.graph = graph;
    this.out.clear(); this.in.clear(); this.paths.clear();
    for (const { source, target } of graph.edges) {
      this.out.set(source, [...(this.out.get(source) ?? []), target]);
      this.in.set(target, [...(this.in.get(target) ?? []), source]);
    }
  }

  reset() { this.at.clear(); this.lastTime = -Infinity; }

  /** Shortest way between two nodes, as [from, …, to]; null when there is none nearby. */
  private path(from: string, to: string): string[] | null {
    const key = `${from}\n${to}`;
    const known = this.paths.get(key);
    if (known !== undefined) return known;
    let front: string[][] = [[from]];
    const seen = new Set([from]);
    let found: string[] | null = null;
    for (let d = 0; d < MAX_HOPS && !found && front.length; d++) {
      const next: string[][] = [];
      for (const p of front) for (const n of this.out.get(p[p.length - 1]) ?? []) {
        if (n === to) found ??= [...p, n];
        if (!seen.has(n)) { seen.add(n); next.push([...p, n]); }
      }
      front = next;
    }
    this.paths.set(key, found);
    return found;
  }

  hops(events: FlowEvent[]): Hop[] {
    const hops: Hop[] = [];
    for (const e of events) {
      if (e.time < this.lastTime - 1e-6) this.reset(); // the replay went back
      this.lastTime = Math.max(this.lastTime, e.time);
      const d = e.details ?? {};
      const pid = (d.product_id ?? d.productId ?? d.primary_product_id ?? d.primaryProductId) as string | undefined;
      if (!pid) continue;
      const node = this.graph.types.has(e.entity_id) ? e.entity_id : this.graph.nameToId?.get(e.entity_id);
      if (!node) continue;

      const was = this.at.get(pid);
      const productType = (d.product_type ?? d.productType ?? was?.type) as string | undefined;
      const add = (from: string, to: string) => hops.push({ from, to, productType });
      if (was && was.node !== node) {
        const way = this.path(was.node, node);
        for (let i = 1; i < (way?.length ?? 0); i++) add(way![i - 1], way![i]);
      } else if (!was && e.type !== 'source_generate') {
        // Not seen before (made here, or the replay jumped): it came in somehow
        const from = this.in.get(node);
        if (from?.length === 1) add(from[0], node);
      }

      let now = node;
      if (e.type !== 'processing_start') {
        const next = this.out.get(node);
        if (next?.length === 1 && !LOGS_ARRIVALS.has(this.graph.types.get(next[0]) ?? '') && e.type !== 'buffer_put') {
          add(node, next[0]);
          now = next[0];
        }
      }
      this.at.delete(pid);
      if (e.type === 'sink_exit' || e.type === 'scrap' || d.is_scrap === true) continue;
      this.at.set(pid, { node: now, type: productType });
      if (this.at.size > MAX_PARTS) this.at.delete(this.at.keys().next().value as string);
    }
    return hops;
  }
}

/** A part on a belt. `x`/`z` is where it is, `hx`/`hz` its heading. */
export interface Rider { x: number; z: number; hx: number; hz: number; left: number }

/** Distance between the middles of two parts that follow each other */
export const PART_PITCH = 0.55;
/** Where belts join, parts arrive from different sides and need room to turn */
const JOIN_PITCH = 0.95;

/**
 * True when `me` must wait for `other`. Only ask this about parts that go
 * first (closer to the end of their belt): then the first one can always
 * move and nothing locks up.
 */
export function mustWait(me: Rider, other: Rider): boolean {
  const dx = other.x - me.x, dz = other.z - me.z;
  const sameWay = me.hx * other.hx + me.hz * other.hz > 0.9;
  const pitch = sameWay ? PART_PITCH : JOIN_PITCH;
  if (dx * dx + dz * dz >= pitch * pitch) return false;
  const ahead = dx * me.hx + dz * me.hz;
  if (ahead <= 0) return false;
  // Beside me on another belt: no reason to stop
  return Math.abs(dx * me.hz - dz * me.hx) < 0.45;
}

/** True when a new part can be put on the belt without touching another one. */
export function entryIsFree(at: { x: number; z: number }, riders: Iterable<Rider>): boolean {
  for (const r of riders) if (Math.hypot(r.x - at.x, r.z - at.z) < PART_PITCH) return false;
  return true;
}
