import { describe, expect, it } from 'vitest';
import { clamp, formatTime, mulberry32, ordinal, wrapAngle } from '../src/core/math';

describe('formatTime', () => {
  it('formats minutes, seconds and hundredths', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(65.432)).toBe('1:05.43');
  });
  it('never shows 60 seconds when rounding up', () => {
    expect(formatTime(59.999)).toBe('1:00.00');
  });
  it('treats invalid input as zero', () => {
    expect(formatTime(-3)).toBe('0:00.00');
    expect(formatTime(Number.NaN)).toBe('0:00.00');
  });
});

describe('ordinal', () => {
  it.each([
    [1, 'st'],
    [2, 'nd'],
    [3, 'rd'],
    [4, 'th'],
    [11, 'th'],
    [12, 'th'],
    [21, 'st'],
  ])('%i -> %s', (n, s) => expect(ordinal(n)).toBe(s));
});

describe('helpers', () => {
  it('wraps angles into [-PI, PI]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });
  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
  });
  it('seeded random is deterministic', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
