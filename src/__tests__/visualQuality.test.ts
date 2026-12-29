import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { QualityGovernor, type Verdict } from '../components/factory-builder/3d/shared/QualityGovernor';
import { installSurfaceShader, setSurface, SURFACE } from '../components/factory-builder/3d/shared/SurfaceShader';

/** Runs frames and switches the effects as told, like the 3D view does. */
function run(g: QualityGovernor, on: boolean, dt: number | ((on: boolean) => number), frames: number) {
  const seen: Verdict[] = [];
  for (let i = 0; i < frames; i++) {
    const v = g.frame(typeof dt === 'number' ? dt : dt(on), on);
    if (v) { seen.push(v); on = v === 'on'; }
  }
  return { seen, on };
}

describe('when the expensive 3D effects run', () => {
  it('keeps them on a fast computer', () => {
    expect(run(new QualityGovernor('auto', false), false, 1 / 60, 2000)).toEqual({ seen: ['on'], on: true });
  });

  it('never tries them on a slow computer', () => {
    expect(run(new QualityGovernor('auto', false), false, 1 / 25, 2000).seen).toEqual([]);
  });

  it('takes them away for good when they make it slow, and remembers', () => {
    const remember = vi.fn();
    const r = run(new QualityGovernor('auto', false, remember), false, (on) => (on ? 0.05 : 1 / 60), 3000);
    expect(r).toEqual({ seen: ['on', 'off'], on: false });
    expect(remember).toHaveBeenCalledWith(true);
    expect(run(new QualityGovernor('auto', true), false, 1 / 60, 2000).seen).toEqual([]);
  });

  it('gives up within a few frames when the view freezes', () => {
    const g = new QualityGovernor('auto', false);
    run(g, false, 1 / 60, 90);
    let n = 0;
    while (g.frame(0.5, true) !== 'off') n++;
    expect(n).toBeLessThan(12);
  });

  it('does what the user chose', () => {
    const g = new QualityGovernor('fast', false);
    expect(run(g, false, 1 / 60, 500).seen).toEqual([]);
    g.set('high');
    expect(run(g, false, 0.08, 500)).toEqual({ seen: ['on'], on: true });
    g.set('fast');
    expect(run(g, true, 1 / 60, 5).seen).toEqual(['off']);
  });

  it('ignores time spent in another tab', () => {
    const g = new QualityGovernor('auto', false);
    run(g, false, 1 / 60, 90);
    expect(g.frame(600, true)).toBeNull();
  });
});

describe('surface shader', () => {
  it('fits the installed three.js version, once', () => {
    installSurfaceShader();
    installSurfaceShader();
    const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
    expect(vertexShader.split('varying vec3 vSurfPos;')).toHaveLength(2);
    expect(fragmentShader.split('vec4 surfNoise(vec3 x)')).toHaveLength(2);
  });

  it('marks what a material is made of', () => {
    expect(setSurface(new THREE.MeshStandardMaterial(), 'skin').defines).toMatchObject({ STANDARD: '', SURFACE_KIND: SURFACE.skin });
  });
});
