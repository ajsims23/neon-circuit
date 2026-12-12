import { LAPS } from '../config';
import { formatTime, ordinal } from '../core/math';
import type { Track } from '../world/track';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export interface HudState {
  lap: number;
  time: number;
  best: number;
  rank: number;
  speedKmh: number;
  boost: number;
  drifting: boolean;
}

export interface MapDot {
  x: number;
  z: number;
  color: number;
  size: number;
  alpha?: number;
  ring?: boolean;
}

/** Racing HUD. Only touches the DOM when a displayed value actually changes. */
export class Hud {
  private root = $('hud');
  private lap = $('hud-lap');
  private time = $('hud-time');
  private best = $('hud-best');
  private rank = $('hud-rank');
  private suffix = $('hud-suffix');
  private kmh = $('hud-kmh');
  private boost = $('hud-boost');
  private speedBox = this.root.querySelector<HTMLElement>('.hud-speed')!;
  private boostLabel = $('hud-boost-label');
  private flashEl = $('hud-flash');
  private countdownEl = $('countdown');
  private mapCtx: CanvasRenderingContext2D;
  private mapBg = document.createElement('canvas');
  private cache = new Map<HTMLElement, string>();
  private flashLeft = 0;
  private toMap: (x: number, z: number) => [number, number] = () => [0, 0];

  constructor() {
    $('hud-laps').textContent = `/${LAPS}`;
    this.mapCtx = $<HTMLCanvasElement>('hud-map').getContext('2d')!;
    this.mapBg.width = this.mapBg.height = 240;
  }

  /** Rebuilds the minimap and labels for a new circuit. */
  setTrack(track: Track): void {
    $('hud-track').textContent = track.def.name;
    this.toMap = mapTransform(track, 240, 240, 20);
    drawTrack(this.mapBg, track, this.toMap, hex(track.def.theme.primary));
  }

  private text(el: HTMLElement, v: string): void {
    if (this.cache.get(el) !== v) {
      this.cache.set(el, v);
      el.textContent = v;
    }
  }

  set visible(v: boolean) {
    this.root.hidden = !v;
  }

  update(s: HudState): void {
    this.text(this.lap, String(s.lap));
    this.text(this.time, formatTime(s.time));
    this.text(this.best, s.best ? formatTime(s.best) : 'none yet');
    this.text(this.rank, String(s.rank));
    this.text(this.suffix, ordinal(s.rank));
    this.text(this.kmh, String(Math.round(s.speedKmh)));
    this.text(this.boostLabel, s.drifting ? 'Drift charging boost' : 'Boost');
    this.speedBox.classList.toggle('is-drifting', s.drifting);
    this.boost.style.transform = `scaleX(${s.boost.toFixed(3)})`;
  }

  map(dots: MapDot[]): void {
    const g = this.mapCtx;
    g.clearRect(0, 0, 240, 240);
    g.drawImage(this.mapBg, 0, 0);
    for (const d of dots) {
      const [x, y] = this.toMap(d.x, d.z);
      g.globalAlpha = d.alpha ?? 1;
      g.fillStyle = hex(d.color);
      g.beginPath();
      g.arc(x, y, d.size, 0, Math.PI * 2);
      g.fill();
      if (d.ring) {
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  flash(text: string, seconds = 2.4): void {
    this.flashEl.textContent = text;
    this.flashEl.classList.add('is-on');
    this.flashLeft = seconds;
  }

  countdown(text: string): void {
    const el = this.countdownEl;
    el.textContent = text;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
  }

  tick(dt: number): void {
    if (this.flashLeft > 0) {
      this.flashLeft -= dt;
      if (this.flashLeft <= 0) this.flashEl.classList.remove('is-on');
    }
  }
}

/** Maps world XZ to canvas pixels, fitting the track inside the given box with padding. */
export function mapTransform(
  track: Track,
  w: number,
  h: number,
  pad: number,
): (x: number, z: number) => [number, number] {
  const b = track.bounds();
  const scale = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2) / (b.maxZ - b.minZ));
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  return (x, z) => [(x - cx) * scale + w / 2, (z - cz) * scale + h / 2];
}

/** Draws a glowing track outline with a start marker. */
export function drawTrack(
  canvas: HTMLCanvasElement,
  track: Track,
  toMap: (x: number, z: number) => [number, number],
  color: string,
): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    track.points.forEach((p, i) => {
      const [x, y] = toMap(p.x, p.z);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
  };
  path();
  g.strokeStyle = 'rgba(255,255,255,.12)';
  g.lineWidth = 12;
  g.stroke();
  path();
  g.shadowColor = color;
  g.shadowBlur = 10;
  g.strokeStyle = color;
  g.lineWidth = 3;
  g.stroke();
  g.shadowBlur = 0;
  const [sx, sy] = toMap(track.points[0].x, track.points[0].z);
  g.fillStyle = '#fff';
  g.fillRect(sx - 5, sy - 5, 10, 10);
}
