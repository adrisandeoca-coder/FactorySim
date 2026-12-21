import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { FABKIT_BY_LIBRARY_ID, isFabKitReady, loadFabKit } from '../components/factory-builder/3d/machines/FabKitMachines';
import { MODEL_LIBRARY } from '../components/factory-builder/3d/model-library/ModelLibraryRegistry';

const DIR = 'src/assets/fabkit';

describe('FabKit machines', () => {
  it('replaces only machines that exist in the library, with files that exist', () => {
    const ids = new Set(MODEL_LIBRARY.map((m) => m.id));
    const files = readdirSync(DIR);
    for (const [id, key] of Object.entries(FABKIT_BY_LIBRARY_ID)) {
      expect(ids.has(id), id).toBe(true);
      expect(files, key).toContain(`${key}.glb`);
    }
  });

  it('stays light, credited and animated', () => {
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.glb'))) {
      const b = readFileSync(`${DIR}/${f}`);
      expect(b.length, f).toBeLessThan(600_000);
      const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
      expect(gltf.asset.copyright).toMatch(/FabKit.*CC BY 4\.0/);
      expect(gltf.animations[0].channels.length, f).toBeGreaterThan(0);
      expect(gltf.meshes.length, f).toBeLessThanOrEqual(16);
    }
  });

  it('reports an unknown machine instead of building it', async () => {
    await expect(loadFabKit('nope')).rejects.toThrow('nope');
    expect(isFabKitReady('nope')).toBe(false);
  });
});
