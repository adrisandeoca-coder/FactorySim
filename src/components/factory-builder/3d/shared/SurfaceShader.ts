/**
 * Surface detail for every standard material in the 3D view, computed in the
 * shader: no textures to download, no UVs needed, no extra triangles.
 *
 * - noise: cloudy stains, dust near the floor
 * - relief: grain, sheet seams with rivets, brushed metal
 * - roughness that varies, so highlights break up
 * - rim light at grazing angles, and light through skin and thin plastic
 *
 * Colours move by a few percent at most: colours carry meaning here (station
 * states, products). Detail fades out with distance, which also keeps it from
 * shimmering.
 */
import * as THREE from 'three';

/** What a material is made of. Without one, roughness and metalness decide. */
export const SURFACE = { auto: 0, concrete: 1, sheet: 2, skin: 3, plastic: 4 } as const;
export type Surface = keyof typeof SURFACE;

export function setSurface<T extends THREE.Material>(m: T, kind: Surface): T {
  m.defines = { ...m.defines, SURFACE_KIND: SURFACE[kind] };
  m.needsUpdate = true;
  return m;
}

const VERT_HEAD = /* glsl */ `
varying vec3 vSurfPos;
varying float vSurfY;
`;
const VERT_MAIN = /* glsl */ `
  // Own coordinates in metres: detail sticks to moving parts
  vSurfPos = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec4 surfWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    surfWorld = instanceMatrix * surfWorld;
  #endif
  vSurfY = (modelMatrix * surfWorld).y;
`;

const FRAG_HEAD = /* glsl */ `
#ifndef SURFACE_KIND
  #define SURFACE_KIND 0
#endif
varying vec3 vSurfPos;
varying float vSurfY;
uniform mat4 modelViewMatrix;

float surfHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
/** Value noise: x = value 0..1, yzw = slope */
vec4 surfNoise(vec3 x) {
  vec3 i = floor(x), w = fract(x);
  vec3 u = w * w * (3.0 - 2.0 * w), du = 6.0 * w * (1.0 - w);
  float a = surfHash(i), b = surfHash(i + vec3(1, 0, 0)), c = surfHash(i + vec3(0, 1, 0)), d = surfHash(i + vec3(1, 1, 0));
  float e = surfHash(i + vec3(0, 0, 1)), f = surfHash(i + vec3(1, 0, 1)), g = surfHash(i + vec3(0, 1, 1)), h = surfHash(i + vec3(1, 1, 1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
vec3 surfSlope = vec3(0.0);
float surfNear = 0.0, surfPatch = 0.0;
`;

const FRAG_COLOR = /* glsl */ `
  surfNear = 1.0 - smoothstep(9.0, 26.0, vViewPosition.z);
  {
    surfPatch = surfNoise(vSurfPos * 2.6 + 3.7).x;
    float cloud = surfNoise(vSurfPos * 0.8 + 1.3).x * 0.65 + surfPatch * 0.35;
    #if SURFACE_KIND == 1
      diffuseColor.rgb *= 0.88 + 0.2 * cloud;
    #elif SURFACE_KIND != 3
      diffuseColor.rgb *= 0.965 + 0.07 * cloud;
      // Dust and scuffs low down, and the soft dark where things meet the floor
      float low = 1.0 - smoothstep(0.0, 0.45, vSurfY);
      diffuseColor.rgb *= 1.0 - low * (0.05 + 0.16 * smoothstep(0.45, 0.8, cloud));
      diffuseColor.rgb *= 1.0 - 0.22 * exp(-max(0.0, vSurfY) * 22.0) * step(0.012, vSurfY);
    #endif
  }
`;

const FRAG_ROUGH = /* glsl */ `
  {
    float smudge = 1.0 - surfPatch;
    #if SURFACE_KIND == 1
      // Polished where people and trucks pass, matt elsewhere
      roughnessFactor = clamp(roughnessFactor - 0.42 * smoothstep(0.35, 0.8, smudge), 0.3, 1.0);
    #else
      roughnessFactor = clamp(roughnessFactor + (smudge - 0.5) * mix(0.14, 0.26, step(0.5, metalnessFactor)), 0.04, 1.0);
    #endif
  }
`;

const FRAG_NORMAL = /* glsl */ `
  if (surfNear > 0.01) {
    #if SURFACE_KIND == 1
      surfSlope = surfNoise(vSurfPos * 55.0).yzw * 0.035 + surfNoise(vSurfPos * 7.0).yzw * 0.02;
    #elif SURFACE_KIND == 3
      surfSlope = surfNoise(vSurfPos * 160.0).yzw * 0.07;
    #else
      if (metalnessFactor > 0.5) surfSlope = surfNoise(vSurfPos * vec3(18.0, 420.0, 420.0)).yzw * 0.06; // brushed
      else if (roughnessFactor > 0.8) surfSlope = surfNoise(vSurfPos * 130.0).yzw * 0.10; // cast, card, rubber
      else surfSlope = surfNoise(vSurfPos * 75.0).yzw * 0.022; // sprayed paint
    #endif
    #if SURFACE_KIND == 2
      {
        // Seams between sheets every 60 cm with a rivet each 15 cm; parts under 60 cm have none
        vec3 q = abs(fract((vSurfPos + 0.3) / 0.6 + 0.5) - 0.5) * 0.6;
        vec3 side = sign(fract((vSurfPos + 0.3) / 0.6 + 0.5) - 0.5);
        vec3 seam = (1.0 - smoothstep(0.0, 0.006, q));
        surfSlope += side * seam * 0.55;
        float line = max(seam.x, max(seam.y, seam.z));
        diffuseColor.rgb *= 1.0 - 0.28 * line * surfNear;
        vec3 r = abs(fract(vSurfPos / 0.15) - 0.5) * 0.15;
        vec2 d = q.x < q.z ? vec2(q.x - 0.022, r.y) : vec2(q.z - 0.022, r.y);
        float rivet = 1.0 - smoothstep(0.003, 0.006, length(d));
        diffuseColor.rgb *= 1.0 - 0.18 * rivet * surfNear;
      }
    #endif
    vec3 scale = vec3(length(modelViewMatrix[0].xyz), length(modelViewMatrix[1].xyz), length(modelViewMatrix[2].xyz));
    vec3 slopeView = mat3(modelViewMatrix) * (surfSlope / max(scale, vec3(1e-4)));
    normal = normalize(normal - surfNear * (slopeView - dot(slopeView, normal) * normal));
  }
`;

const FRAG_LIGHT = /* glsl */ `
  {
    float grazing = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
    // Rim light: picks silhouettes out of the background
    #if SURFACE_KIND != 1
      float skyward = 0.3 + 0.7 * max(0.0, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
      outgoingLight += vec3(0.80, 0.90, 1.0) * skyward * grazing * 0.2 * (0.35 + 0.65 * diffuseColor.rgb) * smoothstep(0.03, 0.3, vSurfY);
    #endif
    #if SURFACE_KIND == 3
      // Skin: red light scattered under the surface softens the shaded side
      float warm = smoothstep(0.12, 0.30, diffuseColor.r - diffuseColor.b) * step(diffuseColor.b, diffuseColor.g);
      outgoingLight += diffuseColor.rgb * vec3(1.0, 0.34, 0.22) * warm * (0.10 + 0.22 * grazing);
    #elif SURFACE_KIND == 4
      // Thin plastic glows a little with the light behind it
      outgoingLight += diffuseColor.rgb * (0.10 + 0.20 * grazing);
    #endif
  }
`;

let installed = false;

/**
 * Adds the detail to three's standard material, for every view that uses it.
 * Call once, before the first render. Phones and slow computers skip it: it
 * makes every pixel dearer.
 */
export function installSurfaceShader(): void {
  if (installed) return;
  installed = true;
  const lib = THREE.ShaderLib.physical;
  const put = (src: string, anchor: string, code: string, before = false) => {
    if (!src.includes(anchor)) throw new Error(`three.js shader changed: ${anchor} not found`);
    return src.replace(anchor, before ? `${code}\n${anchor}` : `${anchor}\n${code}`);
  };
  let v = put(lib.vertexShader, '#include <common>', VERT_HEAD);
  v = put(v, '#include <project_vertex>', VERT_MAIN);
  let f = put(lib.fragmentShader, '#include <common>', FRAG_HEAD);
  f = put(f, '#include <color_fragment>', FRAG_COLOR);
  f = put(f, '#include <metalnessmap_fragment>', FRAG_ROUGH);
  f = put(f, '#include <normal_fragment_maps>', FRAG_NORMAL);
  f = put(f, '#include <opaque_fragment>', FRAG_LIGHT, true);
  lib.vertexShader = v;
  lib.fragmentShader = f;
}
