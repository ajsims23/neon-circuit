import { DATA_VERSION } from '../config';
import { LEADERBOARD } from '../leaderboard.config';
import { cleanName } from './storage';

export type ScoreKind = 'lap' | 'race';

export interface ScoreEntry {
  player: string;
  /** Seconds. */
  time: number;
}

interface Row {
  player: string;
  time_ms: number;
}

export const leaderboardOnline = (): boolean => Boolean(LEADERBOARD.url && LEADERBOARD.key);

const base = () => LEADERBOARD.url.replace(/\/+$/, '') + '/rest/v1/scores';

function headers(extra: Record<string, string> = {}): HeadersInit {
  return {
    apikey: LEADERBOARD.key,
    Authorization: `Bearer ${LEADERBOARD.key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function request(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    if (!res.ok) throw new Error(`Leaderboard request failed (${res.status})`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/** Tracks are versioned so records set under older physics stay on their own board. */
const boardId = (track: string) => `${track}@${DATA_VERSION}`;

export async function submitScore(
  track: string,
  kind: ScoreKind,
  seconds: number,
  player: string,
): Promise<void> {
  if (!leaderboardOnline()) return;
  const name = cleanName(player);
  if (name.length < 2) throw new Error('Set a driver name first');
  await request(base(), {
    method: 'POST',
    headers: headers({ Prefer: 'return=minimal' }),
    body: JSON.stringify({
      player: name,
      track: boardId(track),
      kind,
      time_ms: Math.round(seconds * 1000),
      version: DATA_VERSION,
    }),
  });
}

/** Top times for a board, one entry per driver (their personal best). */
export async function fetchTop(track: string, kind: ScoreKind, limit = 10): Promise<ScoreEntry[]> {
  if (!leaderboardOnline()) return [];
  const q = new URLSearchParams({
    select: 'player,time_ms',
    track: `eq.${boardId(track)}`,
    kind: `eq.${kind}`,
    order: 'time_ms.asc',
    limit: '200',
  });
  const res = await request(`${base()}?${q}`, { headers: headers() });
  const rows = (await res.json()) as Row[];
  const seen = new Set<string>();
  const out: ScoreEntry[] = [];
  for (const r of rows) {
    const key = r.player.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ player: r.player, time: r.time_ms / 1000 });
    if (out.length >= limit) break;
  }
  return out;
}
