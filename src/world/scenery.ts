import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  Fog,
  GridHelper,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshBasicMaterial,
  type MeshBasicMaterialParameters,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { HALF_WIDTH, ROAD_WIDTH, WORLD_SEED } from '../config';
import { mulberry32 } from '../core/math';
import type { Track } from './track';
import {
  bannerTexture,
  checkerTexture,
  roadTexture,
  skyTexture,
  sunTexture,
  windowTexture,
} from './textures';

const basic = (color: number, extra: MeshBasicMaterialParameters = {}) =>
  new MeshBasicMaterial({ color, side: DoubleSide, ...extra });

/** Builds the static world: sky, sun, mountains, city, road and barriers. */
export class World {
  private sky: Mesh;
  private stars: Points;
  private sun: Mesh;
  private sunDir = new Vector3(0.35, 0.1, -1).normalize();
  private city: InstancedMesh;

  constructor(
    private scene: Scene,
    private track: Track,
    buildingCount: number,
  ) {
    const rand = mulberry32(WORLD_SEED);
    scene.fog = new Fog(0x2a0a4a, 140, 950);

    this.sky = new Mesh(
      new SphereGeometry(3000, 32, 24),
      new MeshBasicMaterial({ map: skyTexture(), side: BackSide, fog: false, depthWrite: false }),
    );
    this.sky.renderOrder = -2;
    scene.add(this.sky);

    const sp: number[] = [];
    for (let i = 0; i < 900; i++) {
      const a = rand() * Math.PI * 2;
      const e = 0.08 + rand() * 1.3;
      sp.push(
        Math.cos(a) * Math.cos(e) * 2800,
        Math.sin(e) * 2800,
        Math.sin(a) * Math.cos(e) * 2800,
      );
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(sp, 3));
    this.stars = new Points(
      sg,
      new PointsMaterial({
        color: 0xffffff,
        size: 2,
        sizeAttenuation: false,
        fog: false,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    );
    this.stars.renderOrder = -2;
    scene.add(this.stars);

    this.sun = new Mesh(
      new PlaneGeometry(620, 620),
      new MeshBasicMaterial({
        map: sunTexture(),
        transparent: true,
        fog: false,
        depthWrite: false,
      }),
    );
    this.sun.renderOrder = -1;
    scene.add(this.sun);

    this.buildGround(rand);
    this.buildRoad(rand);
    this.buildStart();
    this.city = this.buildCity(rand, buildingCount);
  }

  private buildGround(rand: () => number): void {
    const ground = new Mesh(
      new PlaneGeometry(7000, 7000),
      new MeshBasicMaterial({ color: 0x0d0322 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.15;
    this.scene.add(ground);

    const grid = new GridHelper(4000, 200, 0xff2bd6, 0x8a2be2);
    const gm = grid.material as Material;
    gm.transparent = true;
    gm.opacity = 0.28;
    grid.position.y = -0.05;
    this.scene.add(grid);

    const cone = new ConeGeometry(1, 1, 4, 1);
    cone.translate(0, 0.5, 0);
    const mat = new MeshBasicMaterial({ color: 0x14032c, fog: false });
    const edges = new EdgesGeometry(cone);
    const edgeMat = new LineBasicMaterial({
      color: 0xff3fd0,
      fog: false,
      transparent: true,
      opacity: 0.55,
    });
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + rand() * 0.05;
      const r = 1500 + rand() * 500;
      const s = 120 + rand() * 220;
      const m = new Mesh(cone, mat);
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.scale.set(s, 60 + rand() * 200, s);
      m.rotation.y = rand() * 3;
      m.add(new LineSegments(edges, edgeMat));
      this.scene.add(m);
    }
  }

  /** A strip that follows the track between two lateral offsets/heights. */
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
    const m = new Mesh(g, mat);
    this.scene.add(m);
    return m;
  }

  private buildRoad(rand: () => number): void {
    const H = HALF_WIDTH;
    this.ribbon(
      -H,
      H,
      0.02,
      0.02,
      new MeshBasicMaterial({ map: roadTexture(rand), side: DoubleSide }),
      16,
    );
    this.ribbon(H, H + 1.4, 0.03, 0.03, basic(0x3a0a3a));
    this.ribbon(-H, -H - 1.4, 0.03, 0.03, basic(0x0a2a3a));
    const wall = (c: number) =>
      basic(c, { transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false });
    this.ribbon(H + 1.4, H + 1.4, 0, 1.1, wall(0xff2bd6));
    this.ribbon(-H - 1.4, -H - 1.4, 0, 1.1, wall(0x29f0ff));
    this.ribbon(H + 1.4, H + 1.4, 1.05, 1.25, basic(0xff5ee0));
    this.ribbon(-H - 1.4, -H - 1.4, 1.05, 1.25, basic(0x6ff6ff));

    const arch = new TorusGeometry(H + 2.4, 0.32, 8, 40, Math.PI);
    const cyan = basic(0x29f0ff);
    const pink = basic(0xff2bd6);
    for (let i = 50, n = 0; i < this.track.count; i += 100, n++) {
      const m = new Mesh(arch, n % 2 ? pink : cyan);
      m.position.copy(this.track.points[i]);
      m.rotation.y = this.track.headingAt(i);
      this.scene.add(m);
    }
  }

  private buildStart(): void {
    const g = new Group();
    g.position.copy(this.track.points[0]);
    g.rotation.y = this.track.headingAt(0);
    this.scene.add(g);

    const line = new Mesh(
      new PlaneGeometry(ROAD_WIDTH, 2.6),
      new MeshBasicMaterial({ map: checkerTexture() }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.05;
    g.add(line);

    for (const [side, c] of [
      [-1, 0x29f0ff],
      [1, 0xff2bd6],
    ] as const) {
      const p = new Mesh(new BoxGeometry(0.8, 9.4, 0.8), basic(c));
      p.position.set(side * (HALF_WIDTH + 2.2), 4.7, 0);
      g.add(p);
    }

    const tex = bannerTexture();
    document.fonts?.load('900 50px Orbitron').then(
      () => tex.redraw(),
      () => {},
    );
    const banner = new Mesh(new PlaneGeometry(ROAD_WIDTH + 5.2, 3), basic(0xffffff, { map: tex }));
    banner.position.y = 8.2;
    banner.rotation.y = Math.PI;
    g.add(banner);
  }

  private buildCity(rand: () => number, max: number): InstancedMesh {
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const mesh = new InstancedMesh(box, new MeshBasicMaterial({ map: windowTexture(rand) }), max);
    const dummy = new Object3D();
    const col = new Color();
    const { points: P, normals: Nn, count: N } = this.track;
    let placed = 0;
    for (let t = 0; t < max * 12 && placed < max; t++) {
      const k = (rand() * N) | 0;
      const side = rand() < 0.5 ? -1 : 1;
      const off = HALF_WIDTH + 16 + rand() * rand() * 220;
      const x = P[k].x + Nn[k].x * off * side;
      const z = P[k].z + Nn[k].z * off * side;
      const sw = 8 + rand() * 14;
      const sd = 8 + rand() * 14;
      const lim = (HALF_WIDTH + 6 + Math.max(sw, sd)) ** 2;
      let clear = true;
      for (let j = 0; j < N; j += 4) {
        const dx = P[j].x - x;
        const dz = P[j].z - z;
        if (dx * dx + dz * dz < lim) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.y = rand() * Math.PI;
      dummy.scale.set(sw, 14 + rand() * rand() * 110, sd);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.72 + rand() * 0.2, 0.6, 0.55 + rand() * 0.45);
      mesh.setColorAt(placed, col);
      placed++;
    }
    mesh.count = placed;
    this.scene.add(mesh);
    return mesh;
  }

  /** Keeps the sky dome, stars and sun centred on the camera so they never get closer. */
  follow(camPos: Vector3): void {
    this.sky.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.sun.position.copy(camPos).addScaledVector(this.sunDir, 2200);
    this.sun.lookAt(camPos);
  }

  get buildingCount(): number {
    return this.city.count;
  }
}
