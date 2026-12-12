import { CatmullRomCurve3, Vector3 } from 'three';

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
  readonly length: number;
  readonly step: number;

  constructor(
    radii: readonly number[],
    readonly count: number,
    xStretch = 1,
  ) {
    const control = radii.map((r, i) => {
      const a = (i / radii.length) * Math.PI * 2;
      return new Vector3(Math.cos(a) * r * xStretch, 0, Math.sin(a) * r);
    });
    const curve = new CatmullRomCurve3(control, true, 'centripetal');
    this.length = curve.getLength();
    this.step = this.length / count;
    const pts = curve.getSpacedPoints(count);
    for (let i = 0; i < count; i++) {
      this.points.push(pts[i].clone());
      const t = curve.getTangentAt(i / count);
      this.tangents.push(t);
      this.normals.push(new Vector3(-t.z, 0, t.x).normalize());
    }
    for (let i = 0; i < count; i++) {
      this.curvature.push(this.tangents[i].angleTo(this.tangents[(i + 25) % count]));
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
}
