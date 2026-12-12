import {
  ACESFilmicToneMapping,
  HalfFloatType,
  type PerspectiveCamera,
  type Scene,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { QUALITY, type Quality } from '../config';
import { LensShader } from './effects';

/**
 * HDR renderer: scene -> bloom -> lens effects -> ACES tone mapping.
 * Quality presets trade pixel ratio, MSAA, bloom and the lens pass for frame rate.
 */
export class Renderer {
  readonly gl: WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private lens: ShaderPass | null = null;
  quality: Quality;

  constructor(
    canvas: HTMLCanvasElement,
    private scene: Scene,
    private camera: PerspectiveCamera,
    quality: Quality,
  ) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 0.95;
    this.quality = quality;
    this.setQuality(quality);
    addEventListener('resize', () => this.resize());
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const preset = QUALITY[q];
    const pr = Math.min(window.devicePixelRatio || 1, preset.pixelRatio);
    this.gl.setPixelRatio(pr);
    this.composer?.dispose();
    this.composer = null;
    this.bloom = null;
    this.lens = null;
    if (preset.bloom) {
      const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: preset.samples });
      const composer = new EffectComposer(this.gl, target);
      composer.setPixelRatio(pr);
      composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.4, 0.78);
      composer.addPass(this.bloom);
      if (preset.post) {
        this.lens = new ShaderPass(LensShader);
        composer.addPass(this.lens);
      }
      composer.addPass(new OutputPass());
      this.composer = composer;
    }
    this.resize();
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    this.gl.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Feeds per-frame values to the post stack: boost drives bloom and the speed blur. */
  setFrame(boost: number, time: number): void {
    if (this.bloom) this.bloom.strength = 0.6 + boost * 0.35;
    if (this.lens) {
      const u = this.lens.uniforms;
      u.uBoost.value = boost;
      u.uTime.value = time % 100;
      u.uAspect.value = this.camera.aspect;
    }
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.gl.render(this.scene, this.camera);
  }
}
