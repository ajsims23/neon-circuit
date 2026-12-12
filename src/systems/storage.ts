import { DATA_VERSION, DIFFICULTY, QUALITY, type Difficulty, type Quality } from '../config';
import { isGhostLap, type GhostLap } from './ghost';
import { newSeason, type SeasonState } from './season';

const PREFIX = 'neon-circuit:';

export interface Settings {
  quality: Quality;
  difficulty: Difficulty;
  muted: boolean;
  ghost: boolean;
  name: string;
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
    /* storage full or blocked: data simply won't persist */
  }
}

/** Driver names: 2-16 letters, digits, spaces, dots, dashes or underscores. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

export const validName = (n: string): boolean => cleanName(n).length >= 2;

export function loadSettings(defaults: Settings): Settings {
  const s = read('settings') as Partial<Settings> | null;
  if (!s) return { ...defaults };
  return {
    quality: s.quality && s.quality in QUALITY ? s.quality : defaults.quality,
    difficulty: s.difficulty && s.difficulty in DIFFICULTY ? s.difficulty : defaults.difficulty,
    muted: typeof s.muted === 'boolean' ? s.muted : defaults.muted,
    ghost: typeof s.ghost === 'boolean' ? s.ghost : defaults.ghost,
    name: typeof s.name === 'string' ? cleanName(s.name) : defaults.name,
  };
}

export const saveSettings = (s: Settings): void => write('settings', s);

const recKey = (kind: string, track: string) => `${kind}:${track}:${DATA_VERSION}`;

export interface Records {
  lap: number;
  race: number;
}

export function loadRecords(track: string): Records {
  const v = read(recKey('records', track)) as Partial<Records> | null;
  return {
    lap: typeof v?.lap === 'number' && v.lap > 0 ? v.lap : 0,
    race: typeof v?.race === 'number' && v.race > 0 ? v.race : 0,
  };
}

export const saveRecords = (track: string, r: Records): void => write(recKey('records', track), r);

export function loadGhost(track: string): GhostLap | null {
  const v = read(recKey('ghost', track));
  return isGhostLap(v, track) ? v : null;
}

export const saveGhost = (g: GhostLap): void => write(recKey('ghost', g.trackId), g);

export function loadSeason(): SeasonState {
  const v = read(`season:${DATA_VERSION}`) as SeasonState | null;
  if (
    v &&
    typeof v.round === 'number' &&
    Array.isArray(v.points) &&
    v.points.length === 4 &&
    Array.isArray(v.finishes)
  ) {
    return v;
  }
  return newSeason();
}

export const saveSeason = (s: SeasonState): void => write(`season:${DATA_VERSION}`, s);
