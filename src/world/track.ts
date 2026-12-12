import { CatmullRomCurve3, Vector3 } from 'three';
import type { TrackDef } from './tracks';

/** Target spacing between samples, in world units. */
export const SAMPLE_SPACING = 2.4;

/**
 * A closed racing line sampled at equal arc-length steps.
 * Positions along the track are expressed as `u`, a continuous sample index that keeps
 * growing across laps (u = laps * count + index), which makes race progress trivial to compare.
 */
export class Track {
  readonly points: Vector3[] = [];
  readonly tangents: Vector3[] = [];
  readonly normals: Vector3[] = [];
  /** Turn angle (radians) over the next 25 samples: how hard the upcoming corner is. */
  readonly curvature: number[] = [];
  /** Height gradient per sample (rise / step), used to pitch the cars. */
  readonly slope: number[] = [];
  readonly length: number;
  readonly step: number;
  readonly count: number;
  readonly maxHeight: number;

  constructor(readonly def: TrackDef) {
    const { radii, stretch, rotate, elevation } = def;
    const cr = Math.cos(rotate);
    const sr = Math.sin(rotate);
    const control = radii.map((r, i) => {
      const a = (i / radii.length) * Math.PI * 2;
      const x = Math.cos(a) * r * stretch;
      const z = Math.sin(a) * r;
      return new Vector3(x * cr - z * sr, 0, x * sr + z * cr);
    });
    const curve = new CatmullRomCurve3(control, true, 'centripetal');
    const length = curve.getLength();
    this.count = Math.max(200, Math.round(length / SAMPLE_SPACING));
    this.length = length;
    this.step = length / this.count;
    const pts = curve.getSpacedPoints(this.count);
    const N = this.count;
    let maxH = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i].clone();
      const f = i / N;
      p.y =
        elevation.amp * (0.5 - 0.5 * Math.cos(f * Math.PI * 2 * elevation.waves + elevation.phase));
      maxH = Math.max(maxH, p.y);
      this.points.push(p);
      const t = curve.getTangentAt(f);
      t.y = 0;
      t.normalize();
      this.tangents.push(t);
      this.normals.push(new Vector3(-t.z, 0, t.x));
    }
    this.maxHeight = maxH;
    for (let i = 0; i < N; i++) {
      this.curvature.push(this.tangents[i].angleTo(this.tangents[(i + 25) % N]));
      const a = this.points[(i - 1 + N) % N].y;
      const b = this.points[(i + 1) % N].y;
      this.slope.push((b - a) / (2 * this.step));
    }
  }

  /** Wraps any progress value to a valid sample index. */
  index(u: number): number {
    return ((Math.floor(u) % this.count) + this.count) % this.count;
  }

  headingAt(i: number): number {
    const t = this.tangents[i];
    return Math.atan2(t.x, t.z);
  }

  /** Writes the world position at progress `u` offset sideways by `lane`; returns the heading. */
  sample(u: number, lane: number, out: Vector3): number {
    const fl = Math.floor(u);
    const f = u - fl;
    const k0 = this.index(fl);
    const k1 = (k0 + 1) % this.count;
    const n0 = this.normals[k0];
    const n1 = this.normals[k1];
    out.lerpVectors(this.points[k0], this.points[k1], f);
    out.x += (n0.x * (1 - f) + n1.x * f) * lane;
    out.z += (n0.z * (1 - f) + n1.z * f) * lane;
    const t0 = this.tangents[k0];
    const t1 = this.tangents[k1];
    return Math.atan2(t0.x * (1 - f) + t1.x * f, t0.z * (1 - f) + t1.z * f);
  }

  /** Road height under a point near sample `i`, interpolated along the track. */
  heightNear(i: number, x: number, z: number): number {
    const p = this.points[i];
    const t = this.tangents[i];
    const along = ((x - p.x) * t.x + (z - p.z) * t.z) / this.step;
    const j = along >= 0 ? (i + 1) % this.count : (i - 1 + this.count) % this.count;
    const k = Math.min(1, Math.abs(along));
    return p.y + (this.points[j].y - p.y) * k;
  }

  /** Local search for the nearest sample around a previous index (cheap, frame-coherent). */
  nearest(from: number, x: number, z: number, back = 20, ahead = 40): number {
    let best = from;
    let bestD = Infinity;
    for (let j = -back; j <= ahead; j++) {
      const k = (from + j + this.count) % this.count;
      const p = this.points[k];
      const dx = p.x - x;
      const dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }

  /** Signed distance from the centre line at sample `i`. */
  lateral(i: number, x: number, z: number): number {
    const p = this.points[i];
    const n = this.normals[i];
    return (x - p.x) * n.x + (z - p.z) * n.z;
  }

  /** Signed index delta from `a` to `b`, taking the short way round the loop. */
  delta(a: number, b: number): number {
    let d = b - a;
    if (d < -this.count / 2) d += this.count;
    if (d > this.count / 2) d -= this.count;
    return d;
  }

  bounds(): { minX: number; maxX: number; minZ: number; maxZ: number } {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of this.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    return { minX, maxX, minZ, maxZ };
  }

  /** Fastest physically possible lap (at boost speed on the centre line), for score sanity checks. */
  minLapSeconds(boostSpeed: number): number {
    return this.length / boostSpeed;
  }
}
