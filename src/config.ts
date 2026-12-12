/** Central tuning for Neon Circuit. Every gameplay number lives here. */

/** Bump when physics or track geometry changes so old ghosts and records are not compared. */
export const DATA_VERSION = 'v2';

export const ROAD_WIDTH = 16;
export const HALF_WIDTH = ROAD_WIDTH / 2;
/** Max lateral offset of the car centre before it scrapes the barrier. */
export const WALL_LIMIT = HALF_WIDTH + 0.2;

export const LAPS = 3;
export const KMH_PER_UNIT = 3.6;

export const PLAYER = {
  maxSpeed: 68,
  boostSpeed: 95,
  accel: 27,
  boostAccel: 42,
  brake: 60,
  reverseAccel: 12,
  reverseMax: 16,
  coastDrag: 8,
  steerRate: 2.1,
  driftSteerBoost: 1.45,
  grip: 6.5,
  boostGrip: 4.5,
  driftGrip: 1.6,
  boostDrain: 0.33,
  boostRegen: 0.1,
  driftCharge: 0.22,
  minDriftSpeed: 18,
} as const;

export const RACERS = [
  { name: 'You', color: 0x2ff3ff },
  { name: 'Vega', color: 0xff7a1a },
  { name: 'Nyx', color: 0xff2bd6 },
  { name: 'Kade', color: 0xb6ff3a },
] as const;

/** Championship points for 1st to 4th, Formula One style. */
export const POINTS = [25, 18, 15, 12] as const;

/** Grid slots: [progress offset in samples, lane offset, base pace]. Player takes the last slot. */
export const GRID = [
  [-3, -3.6, 64.5],
  [-3, 3.6, 62],
  [-11, 3.6, 60],
  [-11, -3.6, 0],
] as const;

export const DIFFICULTY = {
  easy: { label: 'Easy', pace: 0.9, catchup: 1.05 },
  normal: { label: 'Normal', pace: 1, catchup: 1.1 },
  hard: { label: 'Hard', pace: 1.07, catchup: 1.14 },
} as const;
export type Difficulty = keyof typeof DIFFICULTY;

export const QUALITY = {
  low: {
    label: 'Low',
    pixelRatio: 1,
    bloom: false,
    post: false,
    samples: 0,
    city: 0.5,
    trails: false,
  },
  medium: {
    label: 'Medium',
    pixelRatio: 1.25,
    bloom: true,
    post: false,
    samples: 2,
    city: 0.75,
    trails: true,
  },
  high: {
    label: 'High',
    pixelRatio: 2,
    bloom: true,
    post: true,
    samples: 4,
    city: 1,
    trails: true,
  },
} as const;
export type Quality = keyof typeof QUALITY;

export const GHOST_HZ = 20;
export const WORLD_SEED = 1337;
