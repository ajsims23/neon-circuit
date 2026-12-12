import { RACERS } from '../config';
import { formatTime, ordinal } from '../core/math';
import type { Settings } from '../systems/storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export interface Standing {
  racer: number;
  time: number;
  estimated: boolean;
}

export interface Results {
  standings: Standing[];
  total: number;
  laps: number[];
  newBest: boolean;
}

type ScreenId = 'menu' | 'pause' | 'results';

/** Menu, pause and results overlays plus the shared settings controls. */
export class Screens {
  onStart = () => {};
  onResume = () => {};
  onRestart = () => {};
  onQuit = () => {};
  onSettings: (s: Settings) => void = () => {};

  private screens: Record<ScreenId, HTMLElement> = {
    menu: $('menu'),
    pause: $('pause'),
    results: $('results'),
  };

  constructor(private settings: Settings) {
    $('btn-start').addEventListener('click', () => this.onStart());
    $('btn-again').addEventListener('click', () => this.onStart());
    $('btn-resume').addEventListener('click', () => this.onResume());
    $('btn-restart').addEventListener('click', () => this.onRestart());
    $('btn-quit').addEventListener('click', () => this.onQuit());
    $('btn-menu').addEventListener('click', () => this.onQuit());

    document.querySelectorAll<HTMLElement>('.seg[data-setting]').forEach((seg) => {
      seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.setAttribute('role', 'radio');
        b.addEventListener('click', () => {
          const key = seg.dataset.setting as 'quality' | 'difficulty';
          (this.settings[key] as string) = b.dataset.value!;
          this.sync();
          this.onSettings(this.settings);
        });
      });
    });
    document.querySelectorAll<HTMLButtonElement>('.toggle[data-toggle]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.toggle === 'sound') this.settings.muted = !this.settings.muted;
        else this.settings.ghost = !this.settings.ghost;
        this.sync();
        this.onSettings(this.settings);
      });
    });
    this.sync();
  }

  private sync(): void {
    document.querySelectorAll<HTMLElement>('.seg[data-setting]').forEach((seg) => {
      const v = this.settings[seg.dataset.setting as 'quality' | 'difficulty'];
      seg
        .querySelectorAll<HTMLButtonElement>('button')
        .forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === v)));
    });
    document.querySelectorAll<HTMLButtonElement>('.toggle[data-toggle]').forEach((b) => {
      const on = b.dataset.toggle === 'sound' ? !this.settings.muted : this.settings.ghost;
      b.setAttribute('aria-pressed', String(on));
    });
  }

  ready(touch: boolean): void {
    const start = $<HTMLButtonElement>('btn-start');
    start.disabled = false;
    start.textContent = 'Start race';
    if (touch) {
      $('menu-keys').innerHTML =
        'Tap the <b>arrows</b> to steer · the car accelerates by itself · hold <b>Drift</b> in corners, <b>Boost</b> on straights';
    }
  }

  setBest(best: number): void {
    $('menu-best').textContent = best ? `Your best lap: ${formatTime(best)}` : '';
  }

  show(id: ScreenId | null): void {
    (Object.keys(this.screens) as ScreenId[]).forEach((k) => (this.screens[k].hidden = k !== id));
    if (id) {
      const focus = this.screens[id].querySelector<HTMLButtonElement>('.cta');
      focus?.focus({ preventScroll: true });
    }
  }

  isOpen(id: ScreenId): boolean {
    return !this.screens[id].hidden;
  }

  results(r: Results): void {
    const place = r.standings.findIndex((s) => s.racer === 0) + 1;
    $('results-title').textContent =
      place === 1 ? 'You won!' : `You finished ${place}${ordinal(place)}`;
    $('results-sub').textContent =
      `Total ${formatTime(r.total)} · best lap ${formatTime(Math.min(...r.laps))}` +
      (r.newBest ? ' · new personal best' : '');

    const rows = $('results-rows');
    rows.replaceChildren(
      ...r.standings.map((s, i) => {
        const li = document.createElement('li');
        if (s.racer === 0) li.className = 'is-me';
        const c = hex(RACERS[s.racer].color);
        const cells: [string, string][] = [
          ['place', String(i + 1)],
          ['dot', ''],
          ['name', RACERS[s.racer].name],
          ['time', (s.estimated ? '≈ ' : '') + formatTime(s.time)],
        ];
        for (const [cls, text] of cells) {
          const span = document.createElement('span');
          span.className = cls;
          span.textContent = text;
          if (cls === 'dot') {
            span.style.background = c;
            span.style.boxShadow = `0 0 10px ${c}`;
          }
          li.append(span);
        }
        return li;
      }),
    );

    const best = Math.min(...r.laps);
    $('results-laps').replaceChildren(
      ...r.laps.map((t, i) => {
        const s = document.createElement('span');
        s.textContent = `Lap ${i + 1} · ${formatTime(t)}`;
        if (t === best) s.className = 'is-best';
        return s;
      }),
    );
  }
}
