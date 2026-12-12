import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY,
  LAPS,
  PLAYER,
  TRACK_RADII,
  TRACK_SAMPLES,
  TRACK_X_STRETCH,
  WALL_LIMIT,
} from '../src/config';
import { clamp, wrapAngle } from '../src/core/math';
import { PlayerCar, type DriveInput } from '../src/entities/player';
import { Rival } from '../src/entities/rival';
import { GhostRecorder, ghostPose, isGhostLap } from '../src/systems/ghost';
import { Track } from '../src/world/track';

const track = new Track(TRACK_RADII, TRACK_SAMPLES, TRACK_X_STRETCH);
const drive = (o: Partial<DriveInput> = {}): DriveInput => ({
  throttle: true,
  brake: false,
  steer: 0,
  boost: false,
  drift: false,
  ...o,
});

describe('Track', () => {
  it('is a closed loop with evenly spaced samples', () => {
    expect(track.points).toHaveLength(TRACK_SAMPLES);
    expect(track.length).toBeGreaterThan(1000);
    const gap = track.points[0].distanceTo(track.points[TRACK_SAMPLES - 1]);
    expect(gap).toBeCloseTo(track.step, 0);
  });

  it('wraps indices and deltas around the loop', () => {
    expect(track.index(-1)).toBe(TRACK_SAMPLES - 1);
    expect(track.index(TRACK_SAMPLES + 5)).toBe(5);
    expect(track.delta(TRACK_SAMPLES - 2, 3)).toBe(5);
    expect(track.delta(3, TRACK_SAMPLES - 2)).toBe(-5);
  });

  it('places lane offsets on the correct side', () => {
    const out = new Vector3();
    track.sample(100, 4, out);
    expect(track.lateral(100, out.x, out.z)).toBeCloseTo(4, 3);
  });
});

describe('PlayerCar', () => {
  /** Simple line-following driver: steers toward the track heading a few samples ahead. */
  const autopilot = (car: PlayerCar): DriveInput => {
    const target = track.headingAt((car.idx + 10) % track.count);
    const lane = track.lateral(car.idx, car.pos.x, car.pos.z);
    return drive({ steer: clamp(-wrapAngle(target - car.heading) * 3 - lane * 0.05, -1, 1) });
  };

  it('reaches top speed but never exceeds it without boost', () => {
    const car = new PlayerCar(track);
    car.reset(0, 0);
    let top = 0;
    for (let i = 0; i < 60 * 20; i++) {
      car.update(1 / 60, autopilot(car), true);
      top = Math.max(top, car.speed);
    }
    expect(top).toBeGreaterThan(PLAYER.maxSpeed * 0.9);
    expect(top).toBeLessThanOrEqual(PLAYER.maxSpeed + 0.5);
  });

  it('can drive a full lap at racing pace', () => {
    const car = new PlayerCar(track);
    car.reset(0, 0);
    let t = 0;
    while (car.progress < track.count && t < 120) {
      car.update(1 / 60, autopilot(car), true);
      t += 1 / 60;
    }
    expect(car.progress).toBeGreaterThanOrEqual(track.count);
    expect(t).toBeLessThan(60);
  });

  it('never leaves the barriers even with full steering', () => {
    const car = new PlayerCar(track);
    car.reset(0, 0);
    for (let i = 0; i < 60 * 15; i++) {
      car.update(1 / 60, drive({ steer: 1 }), true);
      expect(Math.abs(track.lateral(car.idx, car.pos.x, car.pos.z))).toBeLessThanOrEqual(
        WALL_LIMIT + 1e-6,
      );
    }
  });

  it('boost drains, and drifting through corners recharges it', () => {
    const car = new PlayerCar(track);
    car.reset(0, 0);
    for (let i = 0; i < 120; i++) car.update(1 / 60, drive({ boost: true }), true);
    const afterBoost = car.boost;
    expect(afterBoost).toBeLessThan(1);
    car.speed = 50;
    for (let i = 0; i < 60; i++) car.update(1 / 60, drive({ drift: true, steer: 1 }), true);
    expect(car.boost).toBeGreaterThan(afterBoost);
  });

  it('ignores input when inactive', () => {
    const car = new PlayerCar(track);
    car.reset(0, 0);
    for (let i = 0; i < 60; i++) car.update(1 / 60, drive(), false);
    expect(car.speed).toBe(0);
  });
});

describe('Rival', () => {
  it('finishes a full race and records a time', () => {
    const r = new Rival(1, 0.3);
    r.reset(track, -3, 3.6, 64);
    let t = 0;
    for (let i = 0; i < 60 * 600 && !r.finishTime; i++) {
      t += 1 / 60;
      r.update(1 / 60, track, r.u, [r], DIFFICULTY.normal, t);
    }
    expect(r.finishTime).toBeGreaterThan(0);
    expect(r.u).toBeGreaterThanOrEqual(LAPS * track.count);
  });
});

describe('Ghost', () => {
  it('records and replays a lap with interpolation', () => {
    const rec = new GhostRecorder();
    rec.start();
    for (let i = 0; i <= 100; i++) rec.record(i / 50, i, i * 2, 0);
    const lap = rec.finish('t', 2);
    expect(isGhostLap(lap, 't')).toBe(true);
    expect(isGhostLap(lap, 'other-track')).toBe(false);
    const pose = ghostPose(lap, 1, { x: 0, z: 0, h: 0 });
    expect(pose?.x).toBeCloseTo(50, 0);
    expect(ghostPose(lap, 99, { x: 0, z: 0, h: 0 })).toBeNull();
  });
});
