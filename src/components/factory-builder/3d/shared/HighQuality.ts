/**
 * The expensive half of the 3D look: ambient occlusion, bloom, a reflecting
 * floor and film-like tones. Used only on computers that keep up with it (see
 * QualityGovernor); everything else draws the scene directly.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** Labels are drawn on top afterwards, so effects never blur or tint text */
const LABELS = 1;

const FLOOR = {
  name: 'PolishedFloor',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uCentre: { value: new THREE.Vector2() }, uRadius: { value: 40 } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv4; varying vec3 vW;
    void main() {
      vUv4 = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uCentre; uniform float uRadius;
    varying vec4 vUv4; varying vec3 vW;
    float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 uv = vUv4.xy / vUv4.w;
      float wear = n(vW.xz * 0.9) * 0.6 + n(vW.xz * 2.7) * 0.4;
      // Sealed concrete is not a mirror: spread the image, more where it is worn
      float lod = mix(1.6, 3.4, wear);
      vec2 s = vec2(0.35, 1.0) * exp2(lod) / vec2(textureSize(tDiffuse, 0));
      vec3 c = vec3(0.0);
      for (int i = -2; i <= 2; i++) for (int j = -1; j <= 1; j++)
        c += min(textureLod(tDiffuse, uv + s * vec2(float(j), float(i)) * 0.8, lod).rgb, vec3(1.4)) / 15.0;
      vec3 V = normalize(cameraPosition - vW);
      float fresnel = 0.05 + 0.6 * pow(1.0 - max(V.y, 0.0), 3.0);
      float edge = 1.0 - smoothstep(uRadius * 0.8, uRadius * 1.2, distance(vW.xz, uCentre));
      gl_FragColor = vec4(c, fresnel * mix(1.0, 0.45, wear) * edge);
    }`,
};

export class HighQuality {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private floor: Reflector;
  private sprites: THREE.Sprite[] = [];
  private noDepth: THREE.Object3D[] = [];
  private age = 0;
  ready = false;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, w: number, h: number) {
    const ratio = renderer.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(w * ratio, h * ratio, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));

    const ao = new GTAOPass(scene, camera, w, h);
    ao.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, distanceFallOff: 1, thickness: 0.6, scale: 1.35, samples: 16, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 8, radiusExponent: 1, rings: 3, samples: 24 });
    ao.blendIntensity = 1;
    // Glass, meshes and the reflecting floor must not block the light behind them
    const hidden: THREE.Object3D[] = [];
    const pass = ao as unknown as { _overrideVisibility: () => void; _restoreVisibility: () => void };
    pass._overrideVisibility = () => { for (const o of this.noDepth) if (o.visible) { o.visible = false; hidden.push(o); } };
    pass._restoreVisibility = () => { for (const o of hidden) o.visible = true; hidden.length = 0; };
    this.composer.addPass(ao);

    // Only what really shines. White paint in the sun reaches about 1.5
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.45, 1.75);
    // Judge by the strongest channel: a red lamp is as much a lamp as a white one
    const glow = this.bloom.materialHighPassFilter;
    glow.fragmentShader = glow.fragmentShader.replace('luminance( texel.xyz )', 'max( texel.r, max( texel.g, texel.b ) )');
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new SMAAPass());

    this.floor = new Reflector(new THREE.PlaneGeometry(1, 1), { shader: FLOOR, textureWidth: Math.round(w * 0.6), textureHeight: Math.round(h * 0.6), clipBias: 0.003, multisample: 0 });
    // Smaller copies of the image give the soft reflection of sealed concrete
    const mirror = this.floor.getRenderTarget().texture;
    mirror.generateMipmaps = true;
    mirror.minFilter = THREE.LinearMipmapLinearFilter;
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = 0.014;
    this.floor.name = '_reflection';
    this.floor.raycast = () => undefined;
    const m = this.floor.material as THREE.ShaderMaterial;
    m.transparent = true;
    m.depthWrite = false;
    // Clear of the floor markings, which lie millimetres below
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -12;
    scene.add(this.floor);
    this.setSize(w, h);
  }

  /** Prepares the shaders in the background, so switching on does not freeze the view. */
  async prepare(): Promise<void> {
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.renderTarget1);
    // (compileAsync never finishes when a material is replaced meanwhile, which
    // happens while detailed machines load; so start it and leave it some time)
    this.renderer.compile(this.scene, this.camera);
    this.renderer.setRenderTarget(before);
    await new Promise((done) => setTimeout(done, 1200));
    this.ready = true;
  }

  /** Reflections cover the hall, not the empty ground around it. */
  setArea(x: number, z: number, radius: number) {
    this.age = 0; // the layout was rebuilt
    this.floor.position.set(x, 0.014, z);
    this.floor.scale.setScalar(radius * 2.4);
    const u = (this.floor.material as THREE.ShaderMaterial).uniforms;
    u.uCentre.value.set(x, z);
    u.uRadius.value = radius;
  }

  setSize(w: number, h: number) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.floor.getRenderTarget().setSize(Math.round(w * 0.6), Math.round(h * 0.6));
  }

  /** Which objects need special care; the scene changes slowly, so not every frame. */
  private sort() {
    this.sprites = [];
    this.noDepth = [this.floor];
    this.scene.traverse((o) => {
      if ((o as THREE.Sprite).isSprite) { o.layers.enable(LABELS); this.sprites.push(o as THREE.Sprite); return; }
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine) { this.noDepth.push(o); return; }
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (m && (Array.isArray(m) ? m[0] : m)?.transparent) this.noDepth.push(o);
    });
  }

  render() {
    if (this.age++ % 4 === 0) this.sort();
    const shown = this.sprites.filter((s) => s.visible);
    for (const s of shown) s.visible = false;
    this.composer.render();
    for (const s of shown) s.visible = true;

    const { renderer, camera } = this;
    const { autoClear } = renderer, shadows = renderer.shadowMap.autoUpdate, layers = camera.layers.mask;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    camera.layers.set(LABELS);
    renderer.render(this.scene, camera);
    camera.layers.mask = layers;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = shadows;
  }

  dispose() {
    this.scene.remove(this.floor);
    this.floor.geometry.dispose();
    this.floor.dispose();
    this.composer.passes.forEach((p) => p.dispose());
    this.composer.dispose();
  }
}
