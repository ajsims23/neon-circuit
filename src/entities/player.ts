import { Vector3 } from 'three';
import { PLAYER, WALL_LIMIT } from '../config';
import { clamp, wrapAngle } from '../core/math';
import type { Track } from '../world/track';

export interface DriveInput {
  throttle: boolean;
  brake: boolean;
  /** -1 (left) .. 1 (right) */
  steer: number;
  boost: boolean;
  drift: boolean;
}

export const IDLE_INPUT: DriveInput = {
  throttle: false,
  brake: false,
  steer: 0,
  boost: false,
  drift: false,
};

/**
 * Arcade car physics. Heading is where the nose points; velHeading is where the car travels.
 * The gap between the two is the slip angle that makes drifting feel loose.
 */
export class PlayerCar {
  readonly pos = new Vector3();
  heading = 0;
  velHeading = 0;
  speed = 0;
  steer = 0;
  slip = 0;
  boost = 1;
  idx = 0;
  /** Continuous progress in samples; one lap = track.count. */
  progress = 0;
  boosting = false;
  drifting = false;
  /** Impact strength from the last wall contact this frame (0 when clean). */
  wallHit = 0;
  /** Which barrier was hit: -1 / 1 along the track normal, 0 for none. */
  wallSide = 0;
  /** Nose-down pitch in radians, from the road gradient. */
  pitch = 0;

  constructor(private track: Track) {}

  setTrack(track: Track): void {
    this.track = track;
  }

  reset(u: number, lane: number): void {
    this.heading = this.velHeading = this.track.sample(u, lane, this.pos);
    this.idx = this.track.index(u);
    this.progress = Math.floor(u);
    this.speed = this.steer = this.slip = this.wallHit = this.wallSide = 0;
    this.pitch = -Math.atan(this.track.slope[this.idx]);
    this.boost = 1;
    this.boosting = this.drifting = false;
  }

  update(dt: number, input: DriveInput, active: boolean): void {
    const C = PLAYER;
    const throttle = active && input.throttle;
    const brake = active && input.brake;
    const av0 = Math.abs(this.speed);
    this.drifting = active && input.drift && av0 > C.minDriftSpeed;
    this.boosting = active && input.boost && this.boost > 0.02 && throttle && this.speed > 5;

    const vmax = this.boosting ? C.boostSpeed : C.maxSpeed;
    if (throttle) {
      const accel = this.boosting ? C.boostAccel : C.accel;
      if (this.speed < vmax) {
        this.speed += accel * dt * Math.max(0.25, 1 - Math.max(0, this.speed) / vmax);
        this.speed = Math.min(this.speed, vmax);
      } else {
        // Coming off boost: bleed back down to normal top speed smoothly.
        this.speed -= (this.speed - vmax) * 1.5 * dt;
      }
    } else if (!brake) {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), C.coastDrag * dt);
    }
    if (brake) {
      this.speed -= (this.speed > 0 ? C.brake : C.reverseAccel) * dt;
      if (this.speed < -C.reverseMax) this.speed = -C.reverseMax;
    }

    const target = active ? clamp(input.steer, -1, 1) : 0;
    this.steer += (target - this.steer) * Math.min(1, dt * 7);
    const av = Math.abs(this.speed);
    const rate =
      C.steerRate *
      (this.drifting ? C.driftSteerBoost : 1) *
      Math.min(1, av / 10) *
      (1 - 0.42 * Math.min(1, av / C.boostSpeed)) *
      Math.sign(this.speed);
    this.heading -= this.steer * rate * dt;

    this.slip = wrapAngle(this.heading - this.velHeading);
    const grip = this.drifting ? C.driftGrip : this.boosting ? C.boostGrip : C.grip;
    this.velHeading += this.slip * Math.min(1, grip * dt);
    this.speed -= this.speed * Math.abs(this.slip) * (this.drifting ? 0.25 : 0.5) * dt;

    if (this.boosting) {
      this.boost = Math.max(0, this.boost - C.boostDrain * dt);
    } else {
      let regen = C.boostRegen;
      if (this.drifting && Math.abs(this.slip) > 0.2 && av > 25) regen += C.driftCharge;
      this.boost = Math.min(1, this.boost + regen * dt);
    }

    this.pos.x += Math.sin(this.velHeading) * this.speed * dt;
    this.pos.z += Math.cos(this.velHeading) * this.speed * dt;
    this.constrain(dt);
  }

  /** Re-anchors the car to the track and keeps it between the barriers. */
  constrain(dt: number): void {
    const T = this.track;
    const k = T.nearest(this.idx, this.pos.x, this.pos.z);
    this.progress += T.delta(this.idx, k);
    this.idx = k;
    this.wallHit = 0;
    this.wallSide = 0;
    const lat = T.lateral(k, this.pos.x, this.pos.z);
    if (Math.abs(lat) > WALL_LIMIT) {
      const n = T.normals[k];
      const over = lat - Math.sign(lat) * WALL_LIMIT;
      this.pos.x -= n.x * over;
      this.pos.z -= n.z * over;
      this.wallHit = Math.min(1, Math.abs(this.speed) / 60);
      this.wallSide = Math.sign(lat);
      this.speed *= 1 - Math.min(0.5, 3 * dt);
      const th = T.headingAt(k);
      const df = wrapAngle(th - this.heading);
      if (Math.abs(df) < Math.PI / 2) {
        this.heading += df * Math.min(1, dt * 3);
        this.velHeading += wrapAngle(th - this.velHeading) * Math.min(1, dt * 4);
      }
    }
    this.pos.y = T.heightNear(k, this.pos.x, this.pos.z);
    this.pitch = -Math.atan(T.slope[k]);
  }
}
