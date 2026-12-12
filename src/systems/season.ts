import { POINTS } from '../config';
import { TRACKS } from '../world/tracks';

/** A championship run across every circuit in calendar order. */
export interface SeasonState {
  /** Index of the next race to run (equals the calendar length once the season is over). */
  round: number;
  /** Points per racer (0 = player). */
  points: number[];
  /** Finishing order of each completed round, racer ids from winner to last. */
  finishes: number[][];
}

export const SEASON_LENGTH = TRACKS.length;

export const newSeason = (): SeasonState => ({ round: 0, points: [0, 0, 0, 0], finishes: [] });

export const isComplete = (s: SeasonState): boolean => s.round >= SEASON_LENGTH;

/** Applies one race result and returns the points each racer earned. */
export function award(s: SeasonState, order: number[]): number[] {
  const earned = [0, 0, 0, 0];
  order.forEach((racer, place) => {
    earned[racer] = POINTS[place] ?? 0;
    s.points[racer] += earned[racer];
  });
  s.finishes.push(order.slice());
  s.round++;
  return earned;
}

/** Racers ordered by points; ties go to whoever has more wins, then more podiums. */
export function standings(s: SeasonState): number[] {
  const count = (r: number, upTo: number) =>
    s.finishes.filter((f) => f.indexOf(r) >= 0 && f.indexOf(r) <= upTo).length;
  return [0, 1, 2, 3].sort(
    (a, b) =>
      s.points[b] - s.points[a] || count(b, 0) - count(a, 0) || count(b, 2) - count(a, 2) || a - b,
  );
}
