import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  type Scene,
  Vector3,
} from 'three';
import { dotTexture } from '../world/textures';

/**
 * A Tron light wall: a vertical ribbon laid down behind a car, fading toward its tail.
 * The newest point follows the car every frame so the wall never detaches.
 */
export class LightTrail {
  readonly mesh: Mesh;
  private pts: Vector3[] = [];
  private pos: Float32Array;
  private col: Float32Array;
  private geo = new BufferGeometry();
  private base: Color;

  constructor(
    color: number,
    private max = 70,
    private spacing = 1.5,
    private height = 1.05,
  ) {
    this.base = new Color(color).multiplyScalar(2.2);
    this.pos = new Float32Array(max * 2 * 3);
    this.col = new Float32Array(max * 2 * 3);
    const idx: number[] = [];
    for (let i = 0; i < max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3));
    this.mesh = new Mesh(
      this.geo,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  reset(): void {
    this.pts = [];
    this.geo.setDrawRange(0, 0);
  }

  update(head: Vector3, visible: boolean): void {
    this.mesh.visible = visible;
    if (!visible) return;
    const last = this.pts[this.pts.length - 1];
    if (!last || last.distanceToSquared(head) > this.spacing * this.spacing) {
      this.pts.push(head.clone());
      if (this.pts.length > this.max - 1) this.pts.shift();
    }
    const all = this.pts.length;
    const n = all + 1;
    for (let i = 0; i < n; i++) {
      const p = i < all ? this.pts[i] : head;
      const o = i * 6;
      this.pos[o] = p.x;
      this.pos[o + 1] = p.y + 0.12;
      this.pos[o + 2] = p.z;
      this.pos[o + 3] = p.x;
      this.pos[o + 4] = p.y + this.height;
      this.pos[o + 5] = p.z;
      const f = Math.pow(i / Math.max(1, n - 1), 1.6);
      const r = this.base.r * f;
      const g = this.base.g * f;
      const b = this.base.b * f;
      this.col[o] = r * 1.3;
      this.col[o + 1] = g * 1.3;
      this.col[o + 2] = b * 1.3;
      this.col[o + 3] = r * 0.35;
      this.col[o + 4] = g * 0.35;
      this.col[o + 5] = b * 0.35;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
}

/** Pooled sparks thrown off when a car scrapes the barrier. */
export class Sparks {
  private n = 260;
  private pos = new Float32Array(this.n * 3);
  private vel = new Float32Array(this.n * 3);
  private life = new Float32Array(this.n);
  private next = 0;
  private geo = new BufferGeometry();
  readonly points: Points;

  constructor(scene: Scene) {
    this.pos.fill(-1e4);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3));
    this.points = new Points(
      this.geo,
      new PointsMaterial({
        map: dotTexture(),
        color: new Color(0xffc070).multiplyScalar(4),
        size: 0.45,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  emit(at: Vector3, away: Vector3, forward: Vector3, speed: number, count: number): void {
    for (let c = 0; c < count; c++) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      this.pos[i * 3] = at.x;
      this.pos[i * 3 + 1] = at.y + 0.4;
      this.pos[i * 3 + 2] = at.z;
      const s = 4 + Math.random() * 8;
      this.vel[i * 3] = away.x * s + forward.x * speed * 0.6 + (Math.random() - 0.5) * 4;
      this.vel[i * 3 + 1] = 2 + Math.random() * 6;
      this.vel[i * 3 + 2] = away.z * s + forward.z * speed * 0.6 + (Math.random() - 0.5) * 4;
      this.life[i] = 0.35 + Math.random() * 0.4;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -1e4;
        continue;
      }
      this.vel[i * 3 + 1] -= 22 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

/** Final lens pass: boost radial blur, chromatic fringing, vignette and fine grain. */
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBoost;
    uniform float uAspect;
    varying vec2 vUv;

    vec3 tap(vec2 uv, vec2 dir, float ca) {
      return vec3(
        texture2D(tDiffuse, uv + dir * ca).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - dir * ca).b
      );
    }

    void main() {
      vec2 c = vUv - 0.5;
      float d = length(c * vec2(uAspect, 1.0));
      float ca = (0.0015 + uBoost * 0.004) * d;
      vec3 col;
      if (uBoost < 0.02) {
        col = tap(vUv, c, ca);
      } else {
        float strength = uBoost * 0.06;
        float total = 0.0;
        col = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float t = float(i) / 7.0;
          float w = 1.0 - t * 0.6;
          col += tap(vUv - c * strength * t, c, ca) * w;
          total += w;
        }
        col /= total;
      }
      float vig = smoothstep(1.0, 0.3, d);
      col *= mix(0.45, 1.0, vig);
      float n = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * 0.012;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
