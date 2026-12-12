import { describe, expect, it } from 'vitest';
import { POINTS } from '../src/config';
import { award, isComplete, newSeason, SEASON_LENGTH, standings } from '../src/systems/season';

describe('Season', () => {
  it('awards F1-style points and advances the round', () => {
    const s = newSeason();
    const earned = award(s, [2, 0, 3, 1]);
    expect(earned).toEqual([POINTS[1], POINTS[3], POINTS[0], POINTS[2]]);
    expect(s.round).toBe(1);
    expect(standings(s)[0]).toBe(2);
  });

  it('breaks ties on wins', () => {
    const s = newSeason();
    award(s, [0, 1, 2, 3]);
    award(s, [1, 0, 2, 3]);
    expect(s.points[0]).toBe(s.points[1]);
    // Equal points and wins: falls through to podiums (equal) then id order.
    expect(standings(s).slice(0, 2)).toEqual([0, 1]);
  });

  it('completes after every round', () => {
    const s = newSeason();
    for (let i = 0; i < SEASON_LENGTH; i++) award(s, [0, 1, 2, 3]);
    expect(isComplete(s)).toBe(true);
    expect(s.points[0]).toBe(POINTS[0] * SEASON_LENGTH);
  });
});
