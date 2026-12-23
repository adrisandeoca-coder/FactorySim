import * as THREE from 'three';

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

/** The same path with its corners rounded (radius r, less where a leg is short), so that movers turn instead of snapping. */
export function roundCorners(path: THREE.Vector3[], r: number): THREE.Vector3[] {
  const out = [path[0]];
  for (let i = 1; i + 1 < path.length; i++) {
    const p = path[i], a = path[i - 1].clone().sub(p), b = path[i + 1].clone().sub(p);
    const la = a.length(), lb = b.length(), d = Math.min(r, la * 0.49, lb * 0.49);
    if (d < 0.02 || Math.abs(a.dot(b) / (la * lb)) > 0.999) { out.push(p); continue; }
    a.multiplyScalar(d / la); b.multiplyScalar(d / lb);
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      out.push(p.clone().addScaledVector(a, (1 - t) ** 2).addScaledVector(b, t ** 2));
    }
  }
  if (path.length > 1) out.push(path[path.length - 1]);
  return out;
}
