import type * as THREE from 'three';

/** Total length of a polyline. */
export function pathLength(path: THREE.Vector3[]): number {
  let d = 0;
  for (let i = 1; i < path.length; i++) d += path[i - 1].distanceTo(path[i]);
  return d;
}

/** Point and heading at fraction t (0..1) along a polyline. */
export function samplePolyline(path: THREE.Vector3[], total: number, t: number, out: THREE.Vector3): number {
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const seg = a.distanceTo(b);
    if (d <= seg || i === path.length - 1) {
      out.lerpVectors(a, b, seg > 0 ? Math.min(1, d / seg) : 0);
      return Math.atan2(b.x - a.x, b.z - a.z);
    }
    d -= seg;
  }
  out.copy(path[path.length - 1]);
  return 0;
}
