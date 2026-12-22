import { describe, it, expect } from 'vitest';
import { entryIsFree, mustWait, PART_PITCH, PartTracker, type FlowEvent, type Rider } from '../components/factory-builder/3d/shared/PartFlow';
import { floorRoute, pathIsClear, rectOf, separate, type RouteRules } from '../components/factory-builder/3d/shared/FloorRoute';

const ev = (type: string, entity_id: string, pid: string, time = 0, details = {}): FlowEvent => ({ type, entity_id, time, details: { product_id: pid, ...details } });
function tracker(types: Record<string, string>, ...edges: string[]) {
  const t = new PartTracker();
  t.setGraph({ types: new Map(Object.entries(types)), edges: edges.map((e) => { const [source, target] = e.split('>'); return { source, target }; }) });
  return (...events: FlowEvent[]) => t.hops(events).map((h) => `${h.from}>${h.to}`);
}

describe('following parts', () => {
  const types = { src: 'source', sp: 'splitter', a: 'station', b: 'station', buf: 'buffer', c: 'station', out: 'sink' };
  const hops = () => tracker(types, 'src>sp', 'sp>a', 'sp>b', 'a>buf', 'b>buf', 'buf>c', 'c>out');

  it('uses the branch the part really took', () => {
    const h = hops();
    expect(h(ev('source_generate', 'src', '1'), ev('splitter_route', 'sp', '1'), ev('processing_start', 'b', '1'))).toEqual(['src>sp', 'sp>b']);
    expect(h(ev('processing_complete', 'b', '1'), ev('buffer_put', 'buf', '1'))).toEqual(['b>buf']);
    expect(h(ev('processing_start', 'c', '1'), ev('processing_complete', 'c', '1'), ev('sink_exit', 'out', '1'))).toEqual(['buf>c', 'c>out']);
  });

  it('shows the way through elements that did not report the part', () => {
    const h = hops();
    expect(h(ev('source_generate', 'src', '1'), ev('buffer_put', 'buf', '1'))).toEqual(['src>sp', 'sp>a', 'a>buf']);
  });

  it('sends parts into an assembly that only reports the finished unit', () => {
    const h = tracker({ a: 'station', b: 'station', asm: 'assembly', out: 'sink' }, 'a>asm', 'b>asm', 'asm>out');
    expect(h(ev('processing_complete', 'a', '1'))).toEqual(['a>asm']);
    expect(h(ev('processing_complete', 'b', '2'))).toEqual(['b>asm']);
    expect(h({ type: 'assembly_complete', entity_id: 'asm', time: 1, details: { primary_product_id: '1' } }, ev('sink_exit', 'out', '1', 1))).toEqual(['asm>out']);
  });

  it('forgets positions when the replay goes back, and scrapped parts', () => {
    const h = hops();
    h(ev('processing_start', 'c', '1', 100));
    expect(h(ev('source_generate', 'src', '1', 5))).toEqual([]);
    h(ev('processing_complete', 'a', '2', 6, { is_scrap: true }));
    expect(h(ev('processing_start', 'c', '2', 7))).toEqual(['buf>c']);
  });
});

describe('parts on belts', () => {
  const rider = (x: number, z: number, hx: number, hz: number, left: number): Rider => ({ x, z, hx, hz, left });

  it('keeps a distance, and room at a join', () => {
    const me = rider(0, 0, 1, 0, 5);
    expect(mustWait(me, rider(0.5, 0, 1, 0, 4.5))).toBe(true);
    expect(mustWait(me, rider(0.6, 0, 1, 0, 4.4))).toBe(false);
    expect(mustWait(me, rider(0.8, 0, -1, 0, 4))).toBe(true);
    expect(mustWait(me, rider(-0.3, 0, 1, 0, 5))).toBe(false);
    expect(mustWait(me, rider(0.2, 0.7, 1, 0, 4))).toBe(false); // the belt next to it
  });

  it('accepts a part only when the start of the belt is clear', () => {
    expect(entryIsFree({ x: 0, z: 0 }, [rider(PART_PITCH - 0.05, 0, 1, 0, 1)])).toBe(false);
    expect(entryIsFree({ x: 0, z: 0 }, [rider(PART_PITCH + 0.05, 0, 1, 0, 1)])).toBe(true);
  });
});

describe('floor routes', () => {
  const stop = (x: number, z: number) => ({ x, z, hx: 1, hz: 1 });
  const ends = [rectOf(stop(0, 0)), rectOf(stop(12, 0))];
  const rules: RouteRules = { solid: ends, belts: [], clear: 0.6, reach: 1.5 };
  const go = (extra: Partial<RouteRules>) => floorRoute(stop(0, 0), stop(12, 0), { ...rules, ...extra });

  it('goes straight when nothing is in the way', () => {
    expect(go({})!.path).toEqual([{ x: 2.5, z: 0 }, { x: 9.5, z: 0 }]);
  });

  it('goes around a machine in the way', () => {
    const solid = [...ends, { x0: 5, x1: 7, z0: -1, z1: 1 }];
    expect(pathIsClear(go({ solid })!.path, solid, 0.6)).toBe(true);
  });

  it('crosses a conveyor only when going around is much longer', () => {
    const short = { x0: 5.7, x1: 6.3, z0: -1.5, z1: 1.5 }, long = { x0: 5.7, x1: 6.3, z0: -40, z1: 40 };
    expect(pathIsClear(go({ belts: [short] })!.path, [short], 0.6)).toBe(true);
    expect(go({ belts: [long] })!.path).toHaveLength(2);
  });

  it('gives up when a machine is walled in', () => {
    expect(go({ solid: [{ x0: -4, x1: 4, z0: -4, z1: 4 }] })).toBeNull();
  });

  it('pushes touching machines apart, and leaves the others', () => {
    const m = [stop(0, 0), stop(2.2, 0.1), stop(20, 0)];
    separate(m, 0.7);
    expect(m[1].x - m[0].x).toBeCloseTo(2.7);
    expect(m[2]).toEqual(stop(20, 0));
  });
});
