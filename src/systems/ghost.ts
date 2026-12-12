import { GHOST_HZ } from '../config';
import { wrapAngle } from '../core/math';

/** A recorded lap: flat [x, y, z, heading, ...] sampled at GHOST_HZ. */
export interface GhostLap {
  trackId: string;
  time: number;
  frames: number[];
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  h: number;
}

const STRIDE = 4;

export class GhostRecorder {
  private frames: number[] = [];

  start(): void {
    this.frames = [];
  }

  /** Records a frame whenever lap time passes the next sampling tick. */
  record(lapTime: number, x: number, y: number, z: number, h: number): void {
    while (this.frames.length / STRIDE <= lapTime * GHOST_HZ) {
      this.frames.push(round(x), round(y), round(z), round(h, 1000));
    }
  }

  finish(trackId: string, time: number): GhostLap {
    return { trackId, time, frames: this.frames.slice() };
  }
}

const round = (v: number, s = 100) => Math.round(v * s) / s;

/** Interpolated pose of a ghost at lap time t, or null when the ghost has finished its lap. */
export function ghostPose(lap: GhostLap, t: number, out: Pose): Pose | null {
  const f = t * GHOST_HZ;
  const i = Math.floor(f);
  const n = lap.frames.length / STRIDE;
  if (i < 0 || i + 1 >= n) return null;
  const a = i * STRIDE;
  const b = a + STRIDE;
  const k = f - i;
  const F = lap.frames;
  out.x = F[a] + (F[b] - F[a]) * k;
  out.y = F[a + 1] + (F[b + 1] - F[a + 1]) * k;
  out.z = F[a + 2] + (F[b + 2] - F[a + 2]) * k;
  out.h = F[a + 3] + wrapAngle(F[b + 3] - F[a + 3]) * k;
  return out;
}

export function isGhostLap(v: unknown, trackId: string): v is GhostLap {
  if (!v || typeof v !== 'object') return false;
  const g = v as Partial<GhostLap>;
  return (
    g.trackId === trackId &&
    typeof g.time === 'number' &&
    Array.isArray(g.frames) &&
    g.frames.length % STRIDE === 0 &&
    g.frames.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}
