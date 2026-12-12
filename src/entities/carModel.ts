import {
  AdditiveBlending,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { dotTexture } from '../world/textures';

export interface CarModel {
  group: Group;
  /** Holds everything that pitches with the road; the group itself only yaws. */
  body: Group;
  thrusters: Mesh[];
  glow: Mesh;
  wheels: Group[];
}

const hdr = (c: number, k: number) => new Color(c).multiplyScalar(k);

/** Side profile of the car (x = length, y = height). Low wedge nose, raised cockpit, cut tail. */
function profile(): Shape {
  const s = new Shape();
  s.moveTo(-2.35, 0.32);
  s.lineTo(-2.42, 0.78);
  s.quadraticCurveTo(-2.2, 0.98, -1.5, 1.0);
  s.quadraticCurveTo(-0.6, 1.32, 0.35, 1.22);
  s.quadraticCurveTo(1.25, 1.0, 2.5, 0.55);
  s.lineTo(2.55, 0.36);
  s.quadraticCurveTo(2.3, 0.22, 1.6, 0.24);
  s.lineTo(-1.6, 0.24);
  s.quadraticCurveTo(-2.25, 0.24, -2.35, 0.32);
  return s;
}

const SHAPE = profile();
const BODY_W = 1.9;

function bodyGeometry(): BufferGeometry {
  const g = new ExtrudeGeometry(SHAPE, {
    depth: BODY_W,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 14,
  });
  g.translate(0, 0, -BODY_W / 2);
  g.rotateY(-Math.PI / 2); // profile x -> world +z (forward), extrusion -> world x
  g.computeVertexNormals();
  return g;
}

/** Glowing seam that traces the profile on one side of the car. */
function seamGeometry(side: number): BufferGeometry {
  const pts = SHAPE.getPoints(10).map((p) => new Vector3(side * (BODY_W / 2 + 0.13), p.y, p.x));
  const curve = new CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
  return new TubeGeometry(curve, 160, 0.035, 6, true);
}

const G = {
  body: bodyGeometry(),
  seamL: seamGeometry(-1),
  seamR: seamGeometry(1),
  canopy: new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
  spine: new BoxGeometry(0.08, 0.05, 3.6),
  tail: new BoxGeometry(1.9, 0.07, 0.05),
  head: new BoxGeometry(0.55, 0.05, 0.05),
  tire: new CylinderGeometry(0.44, 0.44, 0.34, 28).rotateZ(Math.PI / 2),
  rim: new TorusGeometry(0.38, 0.035, 8, 40).rotateY(Math.PI / 2),
  hub: new CylinderGeometry(0.16, 0.16, 0.36, 12).rotateZ(Math.PI / 2),
  glow: new PlaneGeometry(4.2, 7.4).rotateX(-Math.PI / 2),
  thruster: new ConeGeometry(0.16, 1.6, 12).translate(0, 0.8, 0).rotateX(-Math.PI / 2),
};

const shared = {
  tire: new MeshPhysicalMaterial({ color: 0x050507, roughness: 0.75, metalness: 0.2 }),
  hub: new MeshPhysicalMaterial({ color: 0x15161c, roughness: 0.25, metalness: 1 }),
  glass: new MeshPhysicalMaterial({
    color: 0x020208,
    metalness: 0.3,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  }),
  tail: new MeshBasicMaterial({ color: hdr(0xff1a2e, 4) }),
  head: new MeshBasicMaterial({ color: hdr(0xffffff, 4) }),
};

/**
 * Light-racer: a glossy obsidian body with clear-coat reflections, glowing seams and
 * light-ring wheels in the driver's colour. Local +Z is forward.
 * `ghost` builds a translucent hologram used for best-lap replays.
 */
export function createCar(color: number, ghost = false): CarModel {
  const group = new Group();
  const body = new Group();
  group.add(body);

  const light = new MeshBasicMaterial({ color: hdr(color, ghost ? 1.2 : 3.2) });
  const paint: Material = ghost
    ? new MeshBasicMaterial({
        color: hdr(color, 0.6),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: AdditiveBlending,
      })
    : new MeshPhysicalMaterial({
        color: 0x07080c,
        metalness: 0.9,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 0.5,
      });

  const add = (parent: Group, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  add(body, G.body, paint);
  add(body, G.seamL, light);
  add(body, G.seamR, light);
  add(body, G.spine, light, 0, 1.33, -0.4).rotation.x = 0.04;
  if (!ghost) {
    const canopy = add(body, G.canopy, shared.glass, 0, 0.98, -0.35);
    canopy.scale.set(0.72, 0.42, 1.35);
    add(body, G.tail, shared.tail, 0, 0.62, -2.5);
    add(body, G.head, shared.head, 0.55, 0.5, 2.6);
    add(body, G.head, shared.head, -0.55, 0.5, 2.6);
  }

  const wheels: Group[] = [];
  for (const x of [-1.02, 1.02])
    for (const z of [-1.55, 1.6]) {
      const w = new Group();
      w.position.set(x, 0.44, z);
      if (!ghost) {
        add(w, G.tire, shared.tire);
        add(w, G.hub, shared.hub);
      }
      const rim = add(w, G.rim, light);
      rim.position.x = Math.sign(x) * 0.18;
      body.add(w);
      wheels.push(w);
    }

  const glow = add(
    body,
    G.glow,
    new MeshBasicMaterial({
      map: dotTexture(),
      color: color,
      transparent: true,
      opacity: ghost ? 0.1 : 0.35,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
    0,
    0.06,
    0,
  );

  const thrusterMat = new MeshBasicMaterial({
    color: hdr(color, 2.5),
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const thrusters = ghost
    ? []
    : [-0.5, 0.5].map((x) => add(body, G.thruster, thrusterMat, x, 0.6, -2.5));

  return { group, body, thrusters, glow, wheels };
}
