import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { HALF_WIDTH, ROAD_WIDTH, WORLD_SEED } from '../config';
import { mulberry32 } from '../core/math';
import type { Track } from './track';
import {
  bannerTexture,
  chevronTexture,
  dotTexture,
  gridTexture,
  horizonTexture,
  panelTexture,
  roadEmissive,
  roadRoughness,
  skyTexture,
  startLineTexture,
  wallTexture,
} from './textures';

/** Colour pushed above 1.0 so it survives tone mapping and feeds the bloom pass. */
const hdr = (c: number, k: number) => new Color(c).multiplyScalar(k);
const glow = (c: number, k = 2.2) => new MeshBasicMaterial({ color: hdr(c, k), side: DoubleSide });

/**
 * Everything static about a circuit: sky, environment lighting, floor, road, barriers, city.
 * Built per track and fully disposed when the player moves to another world.
 */
export class World {
  readonly root = new Group();
  private follows: { obj: Object3D; offset?: Vector3; face?: boolean }[] = [];
  private scrolling: { tex: Texture; speed: number }[] = [];
  private motes!: Points;
  private moteSpeed!: Float32Array;
  private readonly moteTop = 140;
  private envMap: Texture;

  constructor(
    private scene: Scene,
    private track: Track,
    gl: WebGLRenderer,
    cityFactor: number,
  ) {
    const theme = track.def.theme;
    const rand = mulberry32(WORLD_SEED + track.count);
    scene.add(this.root);
    scene.fog = new Fog(theme.fog, theme.fogNear, theme.fogFar);

    this.envMap = this.buildEnvironment(gl);
    scene.environment = this.envMap;

    const hemi = new HemisphereLight(theme.primary, 0x000000, 0.25);
    const key = new DirectionalLight(0xffffff, 1.4);
    key.position.set(-300, 400, -200);
    this.root.add(hemi, key);

    this.buildSky(rand);
    this.buildFloor();
    this.buildRoad(rand);
    this.buildStart();
    this.buildGates();
    this.buildPillars();
    this.buildCity(rand, cityFactor * track.def.city);
    this.buildMotes(rand);
  }

  // ---- lighting ------------------------------------------------------------

  /** A tiny neon room rendered into a PMREM cube: gives every glossy surface coloured reflections. */
  private buildEnvironment(gl: WebGLRenderer): Texture {
    const { primary, secondary } = this.track.def.theme;
    const env = new Scene();
    env.add(
      new Mesh(
        new BoxGeometry(100, 100, 100),
        new MeshBasicMaterial({ color: 0x020206, side: BackSide }),
      ),
    );
    const strip = new PlaneGeometry(36, 3);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const m = new Mesh(
        strip,
        new MeshBasicMaterial({ color: hdr(i % 3 ? primary : secondary, 2.2), side: DoubleSide }),
      );
      m.position.set(Math.cos(a) * 46, -6 + (i % 4) * 7, Math.sin(a) * 46);
      m.lookAt(0, m.position.y, 0);
      env.add(m);
    }
    const top = new Mesh(
      new PlaneGeometry(60, 60),
      new MeshBasicMaterial({ color: hdr(primary, 0.35), side: DoubleSide }),
    );
    top.position.y = 48;
    top.rotation.x = Math.PI / 2;
    env.add(top);
    const pmrem = new PMREMGenerator(gl);
    const tex = pmrem.fromScene(env, 0.03).texture;
    pmrem.dispose();
    env.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as Material).dispose();
      }
    });
    return tex;
  }

  // ---- sky -----------------------------------------------------------------

  private buildSky(rand: () => number): void {
    const theme = this.track.def.theme;
    const sky = new Mesh(
      new SphereGeometry(3000, 32, 24),
      new MeshBasicMaterial({
        map: skyTexture(theme.sky),
        side: BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    sky.renderOrder = -3;
    this.add(sky);
    this.follows.push({ obj: sky });

    const sp: number[] = [];
    for (let i = 0; i < 1400; i++) {
      const a = rand() * Math.PI * 2;
      const e = 0.06 + Math.pow(rand(), 0.7) * 1.4;
      sp.push(
        Math.cos(a) * Math.cos(e) * 2800,
        Math.sin(e) * 2800,
        Math.sin(a) * Math.cos(e) * 2800,
      );
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(sp, 3));
    const stars = new Points(
      sg,
      new PointsMaterial({
        color: 0xffffff,
        size: 1.6,
        sizeAttenuation: false,
        fog: false,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    stars.renderOrder = -3;
    this.add(stars);
    this.follows.push({ obj: stars });

    const band = new Mesh(
      new CylinderGeometry(2600, 2600, 520, 64, 1, true),
      new MeshBasicMaterial({
        map: horizonTexture(),
        color: hdr(theme.primary, 0.32),
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: BackSide,
      }),
    );
    band.renderOrder = -2;
    this.add(band);
    this.follows.push({ obj: band, offset: new Vector3(0, 40, 0) });

    // A colossal ring hanging in the sky: the world's landmark.
    const halo = new Group();
    const haloMat = (k: number) => new MeshBasicMaterial({ color: hdr(theme.halo, k), fog: false });
    halo.add(new Mesh(new TorusGeometry(420, 7, 16, 160), haloMat(2.4)));
    halo.add(new Mesh(new TorusGeometry(470, 1.5, 8, 160), haloMat(1.2)));
    halo.add(
      new Mesh(
        new RingGeometry(0, 412, 96),
        new MeshBasicMaterial({
          color: hdr(theme.halo, 0.12),
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          fog: false,
          side: DoubleSide,
        }),
      ),
    );
    halo.traverse((o) => (o.renderOrder = -1));
    this.add(halo);
    this.follows.push({ obj: halo, offset: new Vector3(900, 420, -2100), face: true });

    const cone = new ConeGeometry(1, 1, 5, 1);
    cone.translate(0, 0.5, 0);
    const mat = new MeshBasicMaterial({ color: 0x010103, fog: false });
    const edges = new EdgesGeometry(cone);
    const edgeMat = new LineBasicMaterial({
      color: hdr(theme.primary, 0.9),
      fog: false,
      transparent: true,
      opacity: 0.4,
    });
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2 + rand() * 0.05;
      const r = 1800 + rand() * 500;
      const s = 140 + rand() * 260;
      const m = new Mesh(cone, mat);
      m.position.set(Math.cos(a) * r, -1, Math.sin(a) * r);
      m.scale.set(s, 50 + rand() * 230, s);
      m.rotation.y = rand() * 3;
      m.add(new LineSegments(edges, edgeMat));
      this.add(m);
    }
  }

  // ---- floor ---------------------------------------------------------------

  private buildFloor(): void {
    const grid = gridTexture();
    grid.repeat.set(225, 225);
    const floor = new Mesh(
      new PlaneGeometry(9000, 9000),
      new MeshStandardMaterial({
        color: 0x010103,
        metalness: 0.9,
        roughness: 0.42,
        emissive: hdr(this.track.def.theme.primary, 1),
        emissiveMap: grid,
        emissiveIntensity: 0.35,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.25;
    this.add(floor);
  }

  // ---- road ----------------------------------------------------------------

  /** A strip that follows the track between two lateral offsets/heights (relative to the road). */
  private ribbon(o1: number, o2: number, h1: number, h2: number, mat: Material, vScale = 1): Mesh {
    const { points: P, normals: Nn, count: N, step } = this.track;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const p = P[k];
      const n = Nn[k];
      pos.push(p.x + n.x * o1, p.y + h1, p.z + n.z * o1, p.x + n.x * o2, p.y + h2, p.z + n.z * o2);
      const v = (i * step) / vScale;
      uv.push(0, v, 1, v);
      if (i < N) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new Mesh(g, mat);
    this.add(m);
    return m;
  }

  private buildRoad(rand: () => number): void {
    const H = HALF_WIDTH;
    const { primary, secondary } = this.track.def.theme;
    const rough = roadRoughness(rand);
    rough.colorSpace = NoColorSpace;
    const road = this.ribbon(
      -H,
      H,
      0.02,
      0.02,
      new MeshStandardMaterial({
        color: 0x08090e,
        metalness: 0.6,
        roughness: 0.62,
        roughnessMap: rough,
        emissiveMap: roadEmissive(),
        emissive: 0xffffff,
        emissiveIntensity: 0.55,
        side: DoubleSide,
      }),
      24,
    );
    // The ribbon is wound clockwise from above; point its normals up for correct lighting.
    const nrm = road.geometry.attributes.normal;
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);

    const chev = chevronTexture();
    this.scrolling.push({ tex: chev, speed: -0.9 });
    this.ribbon(
      -H * 0.3,
      H * 0.3,
      0.05,
      0.05,
      new MeshBasicMaterial({
        map: chev,
        color: hdr(primary, 1),
        transparent: true,
        opacity: 0.25,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
      12,
    );

    for (const s of [-1, 1]) {
      this.ribbon(s * H, s * (H - 0.45), 0.04, 0.04, glow(primary, 3));
      this.ribbon(
        s * H,
        s * (H + 1.4),
        0.03,
        0.03,
        new MeshStandardMaterial({
          color: 0x0a0b10,
          metalness: 0.9,
          roughness: 0.3,
          side: DoubleSide,
        }),
      );
      const wt = wallTexture();
      this.scrolling.push({ tex: wt, speed: 0.12 });
      this.ribbon(
        s * (H + 1.4),
        s * (H + 1.4),
        0,
        1.4,
        new MeshBasicMaterial({
          map: wt,
          color: hdr(primary, 1.1),
          transparent: true,
          opacity: 0.42,
          blending: AdditiveBlending,
          depthWrite: false,
          side: DoubleSide,
        }),
        14,
      );
      this.ribbon(s * (H + 1.4), s * (H + 1.4), 1.36, 1.5, glow(secondary, 2.6));
      // Underside skirt so elevated roads read as solid slabs.
      if (this.track.maxHeight > 1) {
        this.ribbon(
          s * (H + 1.4),
          s * (H + 1.4),
          -0.9,
          0.0,
          new MeshStandardMaterial({
            color: 0x050508,
            metalness: 0.8,
            roughness: 0.4,
            side: DoubleSide,
          }),
        );
        this.ribbon(s * (H + 1.4), s * (H + 1.4), -0.95, -0.85, glow(primary, 1.8));
      }
    }
  }

  private buildStart(): void {
    const { primary, secondary } = this.track.def.theme;
    const g = new Group();
    g.position.copy(this.track.points[0]);
    g.rotation.y = this.track.headingAt(0);
    this.add(g);

    const line = new Mesh(
      new PlaneGeometry(ROAD_WIDTH, 2.4),
      new MeshBasicMaterial({ map: startLineTexture(), color: hdr(0xffffff, 1.3) }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.06;
    g.add(line);

    for (const s of [-1, 1]) {
      const p = new Mesh(
        new BoxGeometry(0.9, 10, 0.9),
        new MeshStandardMaterial({ color: 0x07080c, metalness: 0.9, roughness: 0.25 }),
      );
      p.position.set(s * (HALF_WIDTH + 2.4), 5, 0);
      g.add(p);
      const stripe = new Mesh(new BoxGeometry(0.12, 10, 0.95), glow(primary, 3));
      stripe.position.set(s * (HALF_WIDTH + 2.4) - s * 0.46, 5, 0);
      g.add(stripe);
    }
    const tex = bannerTexture(this.track.def.name, primary);
    document.fonts?.load('900 78px Orbitron').then(
      () => tex.redraw(),
      () => {},
    );
    const banner = new Mesh(
      new PlaneGeometry(ROAD_WIDTH + 5.6, 2.9),
      new MeshBasicMaterial({ map: tex, color: hdr(0xffffff, 1.5), side: DoubleSide }),
    );
    banner.position.y = 8.6;
    banner.rotation.y = Math.PI;
    g.add(banner);
    const beam = new Mesh(new BoxGeometry(ROAD_WIDTH + 5.8, 0.18, 0.4), glow(secondary, 3));
    beam.position.y = 10.1;
    g.add(beam);
  }

  private buildGates(): void {
    const { secondary } = this.track.def.theme;
    const N = this.track.count;
    const ring = new TorusGeometry(HALF_WIDTH + 3.6, 0.22, 8, 64);
    const thin = new TorusGeometry(HALF_WIDTH + 4.4, 0.06, 6, 64);
    const mat = glow(secondary, 2.8);
    const matThin = glow(secondary, 1.6);
    const gates = 7;
    for (let i = 1; i <= gates; i++) {
      const k = Math.floor((i / (gates + 1)) * N);
      for (const [geo, m] of [
        [ring, mat],
        [thin, matThin],
      ] as const) {
        const g = new Mesh(geo, m);
        g.position.copy(this.track.points[k]);
        g.position.y += 1.6;
        g.rotation.y = this.track.headingAt(k);
        this.add(g);
      }
    }
  }

  /** Support columns under elevated road sections. */
  private buildPillars(): void {
    const { points: P, count: N } = this.track;
    if (this.track.maxHeight < 2) return;
    const slots: number[] = [];
    for (let i = 0; i < N; i += 22) if (P[i].y > 2.5) slots.push(i);
    if (!slots.length) return;
    const geo = new BoxGeometry(1.6, 1, 1.6);
    geo.translate(0, 0.5, 0);
    const stripeGeo = new BoxGeometry(0.14, 1, 1.66);
    stripeGeo.translate(0, 0.5, 0);
    const body = new InstancedMesh(
      geo,
      new MeshStandardMaterial({ color: 0x06070b, metalness: 0.85, roughness: 0.3 }),
      slots.length,
    );
    const stripes = new InstancedMesh(
      stripeGeo,
      glow(this.track.def.theme.primary, 2.4),
      slots.length,
    );
    const d = new Object3D();
    slots.forEach((k, i) => {
      d.position.set(P[k].x, -0.25, P[k].z);
      d.rotation.y = this.track.headingAt(k);
      d.scale.set(1, P[k].y - 0.6, 1);
      d.updateMatrix();
      body.setMatrixAt(i, d.matrix);
      stripes.setMatrixAt(i, d.matrix);
    });
    this.add(body);
    this.add(stripes);
  }

  // ---- city ----------------------------------------------------------------

  private buildCity(rand: () => number, density: number): void {
    const { primary, secondary } = this.track.def.theme;
    const near = Math.round(220 * density);
    const far = Math.round(60 * density);
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const panel = panelTexture(rand);
    const make = (color: number, count: number) =>
      new InstancedMesh(
        box,
        new MeshStandardMaterial({
          color: 0x05060a,
          metalness: 0.85,
          roughness: 0.32,
          emissiveMap: panel,
          emissive: hdr(color, 1),
          emissiveIntensity: 0.75,
        }),
        Math.max(1, count),
      );
    const a = make(primary, near + far);
    const b = make(secondary, Math.ceil((near + far) / 3));
    const { points: P, normals: Nn, count: N } = this.track;
    const d = new Object3D();
    let ia = 0;
    let ib = 0;
    const place = (x: number, z: number, w: number, h: number, dd: number) => {
      d.position.set(x, -0.25, z);
      d.rotation.y = rand() * Math.PI;
      d.scale.set(w, h, dd);
      d.updateMatrix();
      if (rand() < 0.25 && ib < b.count) b.setMatrixAt(ib++, d.matrix);
      else if (ia < a.count) a.setMatrixAt(ia++, d.matrix);
    };
    const clear = (x: number, z: number, r: number) => {
      for (let j = 0; j < N; j += 4) {
        const dx = P[j].x - x;
        const dz = P[j].z - z;
        if (dx * dx + dz * dz < r * r) return false;
      }
      return true;
    };
    let placed = 0;
    for (let t = 0; t < near * 14 && placed < near; t++) {
      const k = (rand() * N) | 0;
      const side = rand() < 0.5 ? -1 : 1;
      const off = HALF_WIDTH + 22 + rand() * rand() * 260;
      const x = P[k].x + Nn[k].x * off * side;
      const z = P[k].z + Nn[k].z * off * side;
      const w = 6 + rand() * 14;
      if (!clear(x, z, HALF_WIDTH + 8 + w)) continue;
      place(x, z, w, 18 + rand() * rand() * 170, 6 + rand() * 14);
      placed++;
    }
    const b0 = this.track.bounds();
    const cx = (b0.minX + b0.maxX) / 2;
    const cz = (b0.minZ + b0.maxZ) / 2;
    const span = Math.max(b0.maxX - b0.minX, b0.maxZ - b0.minZ) / 2;
    for (let i = 0; i < far; i++) {
      const ang = rand() * Math.PI * 2;
      const r = span + 260 + rand() * 700;
      place(
        cx + Math.cos(ang) * r,
        cz + Math.sin(ang) * r,
        30 + rand() * 50,
        120 + rand() * 380,
        30 + rand() * 50,
      );
    }
    a.count = ia;
    b.count = ib;
    this.add(a);
    this.add(b);
  }

  /** Slow rising particles: the "data in the air" of the world. */
  private buildMotes(rand: () => number): void {
    const b = this.track.bounds();
    const n = 700;
    const pos = new Float32Array(n * 3);
    const speed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = b.minX - 300 + rand() * (b.maxX - b.minX + 600);
      pos[i * 3 + 1] = rand() * this.moteTop;
      pos[i * 3 + 2] = b.minZ - 300 + rand() * (b.maxZ - b.minZ + 600);
      speed[i] = 2 + rand() * 6;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.motes = new Points(
      g,
      new PointsMaterial({
        map: dotTexture(),
        color: hdr(this.track.def.theme.primary, 1),
        size: 1.8,
        transparent: true,
        opacity: 0.8,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.moteSpeed = speed;
    this.add(this.motes);
  }

  private add(o: Object3D): void {
    this.root.add(o);
  }

  // ---- per frame ------------------------------------------------------------

  update(dt: number, camPos: Vector3): void {
    for (const f of this.follows) {
      f.obj.position.copy(camPos);
      if (f.offset) f.obj.position.add(f.offset);
      if (f.face) f.obj.lookAt(camPos);
    }
    for (const s of this.scrolling) s.tex.offset.y += s.speed * dt;
    const attr = this.motes.geometry.attributes.position;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.moteSpeed.length; i++) {
      arr[i * 3 + 1] += this.moteSpeed[i] * dt;
      if (arr[i * 3 + 1] > this.moteTop) arr[i * 3 + 1] = 0;
    }
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.root);
    const seen = new Set<object>();
    this.root.traverse((o) => {
      const m = o as Mesh;
      if (m.geometry && !seen.has(m.geometry)) {
        seen.add(m.geometry);
        m.geometry.dispose();
      }
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        for (const v of Object.values(mat as unknown as Record<string, unknown>)) {
          if (v && typeof v === 'object' && (v as Texture).isTexture && !seen.has(v)) {
            seen.add(v);
            (v as Texture).dispose();
          }
        }
        mat.dispose();
      }
    });
    if (this.scene.environment === this.envMap) this.scene.environment = null;
    this.envMap.dispose();
  }
}
