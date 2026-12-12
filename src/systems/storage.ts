import { DIFFICULTY, QUALITY, TRACK_ID, type Difficulty, type Quality } from '../config';
import { isGhostLap, type GhostLap } from './ghost';

const PREFIX = 'neon-circuit:';

export interface Settings {
  quality: Quality;
  difficulty: Difficulty;
  muted: boolean;
  ghost: boolean;
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: settings simply won't persist */
  }
}

export function loadSettings(defaults: Settings): Settings {
  const s = read('settings') as Partial<Settings> | null;
  if (!s) return { ...defaults };
  return {
    quality: s.quality && s.quality in QUALITY ? s.quality : defaults.quality,
    difficulty: s.difficulty && s.difficulty in DIFFICULTY ? s.difficulty : defaults.difficulty,
    muted: typeof s.muted === 'boolean' ? s.muted : defaults.muted,
    ghost: typeof s.ghost === 'boolean' ? s.ghost : defaults.ghost,
  };
}

export const saveSettings = (s: Settings): void => write('settings', s);

export function loadBestLap(): number {
  const v = read(`best-lap:${TRACK_ID}`);
  return typeof v === 'number' && v > 0 ? v : 0;
}

export const saveBestLap = (t: number): void => write(`best-lap:${TRACK_ID}`, t);

export function loadGhost(): GhostLap | null {
  const v = read(`ghost:${TRACK_ID}`);
  return isGhostLap(v, TRACK_ID) ? v : null;
}

export const saveGhost = (g: GhostLap): void => write(`ghost:${TRACK_ID}`, g);
