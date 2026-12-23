import * as THREE from 'three';
import { createFactoryEnvironment } from '../shared/EnvironmentMap';
import { buildModelById } from '../model-library/ModelLibraryRegistry';
import { buildFabKit, DETAILED_BY_LIBRARY_ID, loadFabKit } from '../machines/FabKitMachines';
import { partById, partGroup } from './catalog';

const SIZE = 168;
let kit: { r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera } | null = null;
function studio() {
  if (kit) return kit;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setSize(SIZE, SIZE);
  r.toneMapping = THREE.NeutralToneMapping;
  const s = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2.6);
  s.environment = createFactoryEnvironment(r);
  s.environmentIntensity = 0.4;
  sun.position.set(4, 7, 5);
  s.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.7));
  return (kit = { r, s, c: new THREE.PerspectiveCamera(26, 1, 0.01, 300) });
}

async function subject(id: string): Promise<THREE.Object3D | null> {
  const sim = partById(id)?.sim;
  if (!sim) return partGroup(id);
  const detailed = DETAILED_BY_LIBRARY_ID[sim.model];
  if (detailed) { await loadFabKit(detailed); return buildFabKit(detailed); }
  return buildModelById(sim.model) ?? null;
}

const done = new Map<string, Promise<string>>();
let last: Promise<unknown> = Promise.resolve();
/** Picture of a component as a data URL; one is drawn per frame so that scrolling stays smooth */
export function partThumb(id: string): Promise<string> {
  let p = done.get(id);
  if (!p) {
    p = last.catch(() => undefined).then(async () => {
      const g = await subject(id);
      await new Promise((ok) => requestAnimationFrame(ok));
      if (!g) return '';
      const { r, s, c } = studio();
      s.add(g);
      const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2;
      c.position.copy(mid).add(new THREE.Vector3(0.62, 0.45, 0.78).normalize().multiplyScalar((R / Math.sin((13 * Math.PI) / 180)) * 0.92));
      c.lookAt(mid);
      r.render(s, c);
      s.remove(g);
      return r.domElement.toDataURL('image/png');
    });
    done.set(id, p);
    last = p;
  }
  return p;
}
