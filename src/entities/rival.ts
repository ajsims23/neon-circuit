import { Vector3 } from 'three';
import { LAPS } from '../config';
import { clamp } from '../core/math';
import type { Track } from '../world/track';

export interface Pace {
  pace: number;
  catchup: number;
}

/** A computer driver that follows the racing line, brakes for corners and weaves between lanes. */
export class Rival {
  readonly pos = new Vector3();
  u = 0;
  speed = 0;
  lane = 0;
  laneNow = 0;
  base = 60;
  heading = 0;
  finishTime = 0;
  pitch = 0;
  private phase: number;

  constructor(
    readonly id: number,
    seed: number,
  ) {
    this.phase = seed * 6.283;
  }

  reset(track: Track, u: number, lane: number, base: number): void {
    this.u = u;
    this.lane = this.laneNow = lane;
    this.base = base;
    this.speed = 0;
    this.finishTime = 0;
    this.heading = track.sample(u, lane, this.pos);
    this.pitch = -Math.atan(track.slope[track.index(u)]);
  }

  /** Higher is further ahead; finished cars rank by finish time. */
  get score(): number {
    return this.finishTime ? 1e7 - this.finishTime : this.u;
  }

  update(
    dt: number,
    track: Track,
    playerProgress: number,
    others: readonly Rival[],
    pace: Pace,
    raceTime: number,
  ): void {
    const k = track.index(this.u);
    let target = this.base * pace.pace * (1 - Math.min(0.38, track.curvature[k]));
    const gap = this.u - playerProgress;
    if (gap < -25) target *= pace.catchup;
    else if (gap > 50) target *= 0.92;
    if (this.finishTime) target *= 0.7;

    for (const o of others) {
      if (o === this) continue;
      const ahead = (o.u - this.u) * track.step;
      if (ahead > 0 && ahead < 6 && Math.abs(o.laneNow - this.laneNow) < 2.6) {
        target = Math.min(target, o.speed * 0.97);
      }
    }

    this.speed += clamp(target - this.speed, -28 * dt, 16 * dt);
    this.u += (this.speed * dt) / track.step;
    this.phase += dt * 0.35;
    this.laneNow = clamp(this.lane + Math.sin(this.phase) * 2.2, -5.5, 5.5);
    this.heading = track.sample(this.u, this.laneNow, this.pos);
    this.pitch = -Math.atan(track.slope[track.index(this.u)]);
    if (!this.finishTime && this.u >= LAPS * track.count) this.finishTime = raceTime;
  }
}
