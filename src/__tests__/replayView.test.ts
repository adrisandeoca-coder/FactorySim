import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { frameLayout, type LayoutInfo } from '../components/factory-builder/3d/shared/Surroundings';
import { useLiveSimulationStore } from '../stores/liveSimulationStore';

const line = (xs: number[], zs = [0], top = 2): LayoutInfo => ({
  nodes: xs.flatMap((x) => zs.map((z) => ({ id: `${x}/${z}`, type: 'station', x, z, hx: 0.8, hz: 0.6, top }))),
  routes: [],
});

describe('frameLayout', () => {
  const layouts = { 'long line': line([0, 5, 10, 15, 20, 25]), 'one machine': line([3]), 'deep hall': line([0, 5], [0, 5, 10, 15]), 'tall racks': line([0, 5], [0], 7) };
  for (const [name, info] of Object.entries(layouts)) {
    for (const aspect of [0.5, 1, 1.5, 2.4]) {
      it(`keeps every machine in view: ${name}, aspect ${aspect}`, () => {
        const f = frameLayout(info, 38, aspect);
        const cam = new THREE.PerspectiveCamera(38, aspect, 0.1, 1000);
        cam.position.copy(f.position);
        cam.lookAt(f.target);
        cam.updateMatrixWorld();
        for (const n of info.nodes) for (const y of [0, n.top!]) {
          const p = new THREE.Vector3(n.x, y, n.z).project(cam);
          expect(Math.abs(p.x)).toBeLessThan(1);
          expect(Math.abs(p.y)).toBeLessThan(1);
        }
      });
    }
  }
});

describe('seekReplay', () => {
  it('clears the counters, keeps the position inside the run and marks each request', () => {
    const s = useLiveSimulationStore;
    s.getState().startReplay(3600);
    s.setState({ sinkExitedCounts: { Sink: 40 }, stationUtilizations: { A: 0.9 } });
    const n = s.getState().replaySeek.n;
    s.getState().seekReplay(9999);
    expect(s.getState().replaySeek).toEqual({ time: 3600, n: n + 1 });
    expect(s.getState().sinkExitedCounts).toEqual({});
    expect(s.getState().stationUtilizations).toEqual({});
    s.getState().seekReplay(-5);
    expect(s.getState().replaySeek).toEqual({ time: 0, n: n + 2 });
  });
});
