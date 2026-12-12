import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Material,
  type BufferGeometry,
} from 'three';

export interface CarModel {
  group: Group;
  flames: Mesh[];
  glow: Mesh;
}

// Geometry is shared across all cars.
const G = {
  body: new BoxGeometry(2.2, 0.5, 4.4),
  cabin: new BoxGeometry(1.7, 0.48, 2),
  hood: new BoxGeometry(1.9, 0.18, 1),
  wing: new BoxGeometry(2.4, 0.08, 0.55),
  strut: new BoxGeometry(0.1, 0.42, 0.3),
  stripe: new BoxGeometry(2.24, 0.07, 4.44),
  tail: new BoxGeometry(0.6, 0.15, 0.05),
  head: new BoxGeometry(0.5, 0.12, 0.05),
  wheel: new CylinderGeometry(0.42, 0.42, 0.36, 16).rotateZ(Math.PI / 2),
  glow: new PlaneGeometry(3.4, 6).rotateX(-Math.PI / 2),
  flame: new ConeGeometry(0.2, 1.4, 10).translate(0, 0.7, 0).rotateX(-Math.PI / 2),
};

const shared = {
  dark: new MeshStandardMaterial({ color: 0x0c0c18, metalness: 0.8, roughness: 0.2 }),
  tire: new MeshStandardMaterial({ color: 0x050508, roughness: 0.9 }),
  tail: new MeshBasicMaterial({ color: 0xff1030 }),
  head: new MeshBasicMaterial({ color: 0xffffff }),
  flame: new MeshBasicMaterial({
    color: 0x8af3ff,
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
  }),
};

/** Low-poly neon sports car. Local +Z is forward. `ghost` renders a translucent replay car. */
export function createCar(color: number, ghost = false): CarModel {
  const group = new Group();
  group.rotation.order = 'YXZ';

  const paint: Material = ghost
    ? new MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false })
    : new MeshStandardMaterial({
        color,
        metalness: 0.55,
        roughness: 0.3,
        emissive: color,
        emissiveIntensity: 0.14,
      });
  const dark = ghost ? paint : shared.dark;
  const tire = ghost ? paint : shared.tire;

  const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };

  add(G.body, paint, 0, 0.62, 0);
  add(G.cabin, dark, 0, 1.1, -0.35);
  add(G.hood, paint, 0, 0.92, 1.5);
  add(G.wing, paint, 0, 1.34, -2);
  add(G.strut, dark, 0.8, 1.1, -2);
  add(G.strut, dark, -0.8, 1.1, -2);
  add(
    G.stripe,
    new MeshBasicMaterial({ color, transparent: ghost, opacity: ghost ? 0.5 : 1 }),
    0,
    0.42,
    0,
  );
  for (const x of [-1.08, 1.08]) for (const z of [-1.4, 1.45]) add(G.wheel, tire, x, 0.42, z);
  if (!ghost) {
    for (const x of [-0.7, 0.7]) {
      add(G.tail, shared.tail, x, 0.76, -2.21);
      add(G.head, shared.head, x, 0.72, 2.21);
    }
  }

  const glow = add(
    G.glow,
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: ghost ? 0.12 : 0.4,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    0,
    0.07,
    0,
  );
  const flames = ghost ? [] : [-0.5, 0.5].map((x) => add(G.flame, shared.flame, x, 0.55, -2.2));
  return { group, flames, glow };
}
