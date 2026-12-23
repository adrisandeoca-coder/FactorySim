import { beforeEach, describe, it, expect } from 'vitest';
import { PARTS, builtPart, findParts, partById } from '../components/factory-builder/3d/parts/catalog';
import { PART_CATEGORIES } from '../components/factory-builder/3d/parts/Solid';
import { sockets, snapPose } from '../components/factory-builder/3d/parts/snap';
import { addSimulated } from '../components/factory-builder/3d/parts/usePartLayer';
import { MODEL_LIBRARY } from '../components/factory-builder/3d/model-library/ModelLibraryRegistry';
import { useModelStore } from '../stores/modelStore';
import { simulationInputs } from '../services/simulationInputs';
import { cleanModel, decodeModel, encodeModel } from '../services/shareLink';

const parts = () => useModelStore.getState().model.layout.parts ?? [];
const pipe = 'piping/pipe-dn100-2';

describe('component library', () => {
  it('has hundreds of components, each with its own id, name and category', () => {
    expect(PARTS.length).toBeGreaterThan(600);
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    expect(new Set(PARTS.map((p) => p.name)).size).toBe(PARTS.length);
    const cats = new Set<string>(PART_CATEGORIES.map(([id]) => id));
    for (const p of PARTS) expect(cats.has(p.cat), p.id).toBe(true);
  });

  it('builds every component: light, of a sensible size and with clean ends', () => {
    for (const p of PARTS.filter((q) => !q.sim)) {
      const b = builtPart(p.id)!, tris = b.meshes.reduce((n, m) => n + m.geo.index!.count / 3, 0);
      expect(b.meshes.length, p.id).toBeGreaterThan(0);
      expect(tris, p.id).toBeLessThan(25_000);
      for (const m of b.meshes) expect((m.geo.attributes.position.array as Float32Array).every(Number.isFinite), p.id).toBe(true);
      const size = Math.max(b.box.max.x - b.box.min.x, b.box.max.y - b.box.min.y, b.box.max.z - b.box.min.z);
      expect(size, p.id).toBeGreaterThan(0.05);
      expect(size, p.id).toBeLessThan(15);
      for (const q of b.ports) expect(Math.hypot(...q.d), p.id).toBeCloseTo(1, 2);
    }
  });

  it('offers simulated machines that exist in the model library', () => {
    const known = new Set(MODEL_LIBRARY.map((m) => m.id));
    for (const p of PARTS) if (p.sim) expect(known.has(p.sim.model), p.id).toBe(true);
  });

  it('finds components by name, size and everyday words', () => {
    expect(findParts('dn100 valve').length).toBeGreaterThan(4);
    expect(findParts('forklift')[0].name).toMatch(/forklift/i);
    expect(findParts('heat exchanger').some((p) => p.id.startsWith('process/gphe'))).toBe(true);
    expect(findParts('racking', 'storage').every((p) => p.cat === 'storage')).toBe(true);
    expect(findParts('press')[0].name).toBe('Hydraulic press');
    expect(findParts('zzz')).toHaveLength(0);
  });
});

describe('snapping', () => {
  const ports = builtPart(pipe)!.ports, there = sockets(ports, { x: 0, z: 0, h: 1, rot: 0 });

  it('joins a pipe to the free end of the one next to it', () => {
    expect(snapPose(ports, { x: 2.2, z: 0.15, h: 1, rot: 0 }, there)).toMatchObject({ x: 2, z: 0, h: 1, rot: 0, joined: true });
  });
  it('turns an elbow so that it fits, and takes over the height', () => {
    const elbow = builtPart('piping/elbow-dn100')!.ports;
    const p = snapPose(elbow, { x: 1.2, z: 0.1, h: 0, rot: 180 }, there);
    expect(p.joined).toBe(true);
    expect(p.h).toBeCloseTo(1);
    const ends = sockets(elbow, p);
    expect(ends.some((e) => there.some((o) => Math.hypot(e.p[0] - o.p[0], e.p[1] - o.p[1], e.p[2] - o.p[2]) < 1e-6 && e.d[0] * o.d[0] + e.d[2] * o.d[2] < -0.99))).toBe(true);
  });
  it('does not join other sizes, far ends or ends that are taken', () => {
    expect(snapPose(builtPart('piping/pipe-dn50-2')!.ports, { x: 2.1, z: 0, h: 1, rot: 0 }, there).joined).toBe(false);
    expect(snapPose(ports, { x: 3.1, z: 0, h: 1, rot: 0 }, there).joined).toBe(false);
    const both = [...there, ...sockets(ports, { x: 2, z: 0, h: 1, rot: 0 })];
    expect(snapPose(ports, { x: 2.1, z: 0.1, h: 1, rot: 0 }, both).joined).toBe(false);
  });
  it('keeps to a 10 cm grid, or to the pointer when asked', () => {
    expect(snapPose([], { x: 1.234, z: 5.678, h: 0, rot: 0 }, []).x).toBeCloseTo(1.2);
    expect(snapPose([], { x: 1.234, z: 5.678, h: 0, rot: 0 }, [], true).x).toBe(1.234);
  });
});

describe('components in the model', () => {
  beforeEach(() => useModelStore.getState().resetModel());

  it('are added, changed and removed without touching the simulation', () => {
    const s = useModelStore.getState(), before = simulationInputs(s.model);
    const id = s.addPart({ part: pipe, x: 1, z: 2, h: 1, rot: 90 });
    s.updatePart(id, { rot: 180 });
    expect(parts().find((p) => p.id === id)).toMatchObject({ x: 1, z: 2, rot: 180 });
    expect(simulationInputs(useModelStore.getState().model)).toBe(before);
    s.removePart(id);
    expect(parts().some((p) => p.id === id)).toBe(false);
  });

  it('survive a share link; damaged ones are left out', async () => {
    useModelStore.getState().addPart({ part: pipe, x: 1.5, z: 2, h: 1, rot: 90 });
    const model = useModelStore.getState().model;
    expect((await decodeModel(await encodeModel(model))).layout.parts).toEqual(parts());
    const bad = cleanModel({ ...model, layout: { ...model.layout, parts: [{ id: 'a', part: 'x', x: 'far', z: 1e9, h: 0, rot: 0, extra: 1 }, null, 5] } });
    expect(bad.layout.parts).toEqual([{ id: 'a', part: 'x', x: 0, z: 0, h: 0, rot: 0 }]);
  });

  it('adds a simulated machine as a station with its own name', () => {
    addSimulated('line/press', 4, 2, 0.02);
    addSimulated('line/press', 8, 2, 0.02);
    const st = useModelStore.getState().model.stations.slice(-2);
    expect(st.map((x) => x.name)).toEqual(['Hydraulic press', 'Hydraulic press 2']);
    expect(st[0]).toMatchObject({ libraryModelId: 'press', position: { x: 200, y: 100 } });
    addSimulated('line/infeed-station', 0, 0, 0.02);
    expect(useModelStore.getState().model.extraNodes.at(-1)).toMatchObject({ type: 'source' });
    expect(partById('line/press')!.sim!.type).toBe('station');
  });
});
