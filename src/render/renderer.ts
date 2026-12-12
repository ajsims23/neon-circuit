import {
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
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { QUALITY, type Quality } from '../config';

/** WebGL renderer with an optional bloom pipeline, switchable between quality presets. */
export class Renderer {
  readonly gl: WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  quality: Quality;

  constructor(
    canvas: HTMLCanvasElement,
    private scene: Scene,
    private camera: PerspectiveCamera,
    quality: Quality,
  ) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
    if (preset.bloom) {
      const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: preset.samples });
      const composer = new EffectComposer(this.gl, target);
      composer.setPixelRatio(pr);
      composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.85, 0.45, 0.55);
      composer.addPass(this.bloom);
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

  /** Bloom strength can pulse with boost for extra punch. */
  setBloom(strength: number): void {
    if (this.bloom) this.bloom.strength = strength;
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.gl.render(this.scene, this.camera);
  }
}
