/** Wraps an angle into the range [-PI, PI]. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Frame-rate independent smoothing factor for lerping toward a target. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Formats seconds as m:ss.cc, rounding to hundredths without ever showing 60 seconds. */
export function formatTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const centis = Math.round(s * 100);
  const m = Math.floor(centis / 6000);
  const rest = centis % 6000;
  const sec = Math.floor(rest / 100);
  const cs = rest % 100;
  return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}

/** Small, fast, seedable PRNG so the city looks the same on every visit. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
