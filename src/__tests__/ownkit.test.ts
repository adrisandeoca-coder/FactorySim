import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { FABKIT_BY_LIBRARY_ID, OWN_BY_LIBRARY_ID } from '../components/factory-builder/3d/machines/FabKitMachines';
import { MODEL_LIBRARY } from '../components/factory-builder/3d/model-library/ModelLibraryRegistry';

const DIR = 'src/assets/ownkit';
const files = readdirSync(DIR).filter((f) => f.endsWith('.glb'));

describe('own machines', () => {
  it('has one file per library model and does not override FabKit', () => {
    const ids = new Set(MODEL_LIBRARY.map((m) => m.id));
    expect(Object.values(OWN_BY_LIBRARY_ID).map((k) => `${k}.glb`).sort()).toEqual([...files].sort());
    for (const id of Object.keys(OWN_BY_LIBRARY_ID)) {
      expect(ids.has(id), id).toBe(true);
      expect(FABKIT_BY_LIBRARY_ID[id], id).toBeUndefined();
    }
  });

  it('stays light and animated, with the materials the loader expects', () => {
    for (const f of files) {
      const b = readFileSync(`${DIR}/${f}`);
      expect(b.length, f).toBeLessThan(600_000);
      const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
      expect(gltf.animations[0].name, f).toBe('run');
      expect(gltf.animations[0].channels.length, f).toBeGreaterThan(0);
      expect(gltf.meshes.length, f).toBeLessThanOrEqual(16);
      for (const m of gltf.materials) expect(['paint', 'metal', 'glass', 'glow'], f).toContain(m.name);
    }
  });
});
