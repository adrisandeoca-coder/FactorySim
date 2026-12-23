import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createStatusLight } from '../shared/helpers';

/**
 * Detailed machines from FabKit (https://fabkit.dev, CC BY 4.0), simplified
 * for real-time use (src/assets/fabkit/README.md), and FactorySim's own
 * machines in the same format (src/assets/ownkit/README.md). Each file is its own
 * chunk, loaded the first time a model contains that machine. Until then the
 * built-in machine stands in.
 */

/** Model-library id → file in src/assets/fabkit */
export const FABKIT_BY_LIBRARY_ID: Record<string, string> = {
  'cnc-mill': 'cnc-mill',
  'cnc-lathe': 'cnc-lathe',
  press: 'press',
  washer: 'washer',
  'oven-furnace': 'oven',
  'grinding-machine': 'grinder',
  'packaging-machine': 'cartoner',
  'inspection-table': 'cmm',
};

/** Model-library id → FactorySim's own machine in src/assets/ownkit (same file contract) */
export const OWN_BY_LIBRARY_ID: Record<string, string> = {
  'laser-cutter': 'laser-cutter',
  'injection-molder': 'injection-molder',
  'die-casting-machine': 'die-casting-machine',
  'paint-booth': 'paint-booth',
  workbench: 'assembly-bench',
  'printer-3d': 'printer-3d',
};

/** Every library model that has a detailed machine */
export const DETAILED_BY_LIBRARY_ID: Record<string, string> = { ...FABKIT_BY_LIBRARY_ID, ...OWN_BY_LIBRARY_ID };

// Inlined as data URLs: the desktop app runs from file://, where fetch is blocked
const FILES = import.meta.glob<string>(['../../../../assets/fabkit/*.glb', '../../../../assets/ownkit/*.glb'], { query: '?inline', import: 'default' });

interface Template { scene: THREE.Group; clip: THREE.AnimationClip | null; size: THREE.Vector3 }
const templates = new Map<string, Template>();
const loading = new Map<string, Promise<void>>();

export const isFabKitReady = (key: string): boolean => templates.has(key);

/** Resolves when the machine can be built; rejects if the file cannot be read. */
export function loadFabKit(key: string): Promise<void> {
  let p = loading.get(key);
  if (!p) {
    p = (async () => {
      const load = Object.entries(FILES).find(([path]) => path.endsWith(`/${key}.glb`))?.[1];
      if (!load) throw new Error(`No FabKit machine "${key}"`);
      const url = await load();
      if (!url.startsWith('data:')) throw new Error(`FabKit machine "${key}" was not embedded in the build`);
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const kind = (mesh.material as THREE.Material).name;
        mesh.castShadow = kind !== 'glass';
        mesh.receiveShadow = kind !== 'glass';
      });
      const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
      templates.set(key, { scene: gltf.scene, clip: gltf.animations[0] ?? null, size });
    })();
    loading.set(key, p);
  }
  return p;
}

/** Runs a machine's motion while its station works, easing in and out. */
export class FabKitMotion {
  private mixer: THREE.AnimationMixer;
  private speed = 0;
  constructor(root: THREE.Object3D, clip: THREE.AnimationClip) {
    this.mixer = new THREE.AnimationMixer(root);
    this.mixer.clipAction(clip).play();
  }
  update(dt: number, working: boolean) {
    this.speed += ((working ? 1 : 0) - this.speed) * Math.min(1, dt * 4);
    if (this.speed > 0.01) this.mixer.update(dt * this.speed);
  }
}

/** A new copy of a loaded machine, standing on the floor and facing +Z (the operator side). */
export function buildFabKit(key: string): THREE.Group {
  const tpl = templates.get(key);
  if (!tpl) throw new Error(`FabKit machine "${key}" is not loaded`);
  const group = new THREE.Group();
  const body = tpl.scene.clone(true);
  // Own materials per machine: a stopped station is tinted red, its neighbours are not
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (!own.has(src)) {
      const m = src.clone();
      if (m.name === 'glow') { m.emissive.set(0xffffff); m.emissiveIntensity = 0.12; }
      own.set(src, m);
    }
    mesh.material = own.get(src)!;
  });
  group.add(body);
  // Signal tower on its own post at the back corner, clear of the conveyors
  const x = tpl.size.x / 2 - 0.1, z = -tpl.size.z / 2 - 0.15, post = 1.7;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, post, 10), new THREE.MeshStandardMaterial({ color: 0x6b7480, metalness: 0.5, roughness: 0.45 }));
  pole.position.set(x, post / 2, z);
  const tower = createStatusLight(x, post, z);
  tower.scale.setScalar(1.3);
  group.add(pole, tower);
  if (tpl.clip) group.userData.fabkitMotion = new FabKitMotion(body, tpl.clip);
  group.userData.fabkit = key;
  return group;
}
