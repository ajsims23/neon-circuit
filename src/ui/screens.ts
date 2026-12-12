import { POINTS, RACERS } from '../config';
import { formatTime, ordinal } from '../core/math';
import { fetchTop, leaderboardOnline, type ScoreKind } from '../systems/leaderboard';
import { isComplete, SEASON_LENGTH, standings, type SeasonState } from '../systems/season';
import { cleanName, type Records, type Settings } from '../systems/storage';
import type { Track } from '../world/track';
import { drawTrack, mapTransform } from './hud';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function thumb(track: Track, w = 320, h = 180): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawTrack(c, track, mapTransform(track, w, h, 16), hex(track.def.theme.primary));
  return c;
}

export interface Standing {
  racer: number;
  time: number;
  estimated: boolean;
}

export interface Results {
  track: Track;
  standings: Standing[];
  total: number;
  laps: number[];
  newBestLap: boolean;
  newBestRace: boolean;
  /** Present in season mode. */
  season?: { state: SeasonState; earned: number[] };
}

type ScreenId = 'menu' | 'tracks' | 'season' | 'board' | 'pause' | 'results';

/** All overlay screens: main menu, circuit select, championship, leaderboard, pause, results. */
export class Screens {
  onSeason = () => {};
  onSeasonRace = () => {};
  onSeasonReset = () => {};
  onQuick = (_index: number) => {};
  onResume = () => {};
  onRestart = () => {};
  onQuit = () => {};
  onNext = () => {};
  onSettings: (s: Settings) => void = () => {};

  private ids: ScreenId[] = ['menu', 'tracks', 'season', 'board', 'pause', 'results'];
  private current: ScreenId | null = 'menu';
  private boardTrack = 0;
  private boardKind: ScoreKind = 'lap';
  private boardRequest = 0;

  constructor(
    private settings: Settings,
    private tracks: Track[],
  ) {
    $('btn-season').addEventListener('click', () => this.requireName() && this.onSeason());
    $('btn-quick').addEventListener('click', () => this.show('tracks'));
    $('btn-board').addEventListener('click', () => this.openBoard(this.boardTrack));
    $('btn-season-race').addEventListener('click', () => this.onSeasonRace());
    $('btn-season-reset').addEventListener('click', () => this.onSeasonReset());
    $('btn-resume').addEventListener('click', () => this.onResume());
    $('btn-restart').addEventListener('click', () => this.onRestart());
    $('btn-quit').addEventListener('click', () => this.onQuit());
    $('btn-next').addEventListener('click', () => this.onNext());
    $('btn-menu').addEventListener('click', () => this.onQuit());
    document
      .querySelectorAll('[data-back]')
      .forEach((b) => b.addEventListener('click', () => this.show('menu')));

    const name = $<HTMLInputElement>('name');
    name.value = settings.name;
    name.addEventListener('input', () => {
      this.settings.name = cleanName(name.value);
      $('name').parentElement!.classList.remove('is-missing');
      this.onSettings(this.settings);
    });
    name.addEventListener('keydown', (e) => e.stopPropagation());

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
    $('board-kind')
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) =>
        b.addEventListener('click', () => {
          this.boardKind = b.dataset.kind as ScoreKind;
          this.renderBoard();
        }),
      );
    this.sync();
    this.buildBoardTabs();
  }

  // ---- shared ----------------------------------------------------------------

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

  /** Online scores need a name; prompts for one instead of starting when it's missing. */
  requireName(): boolean {
    if (!leaderboardOnline() || cleanName(this.settings.name).length >= 2) return true;
    const field = $('name');
    field.parentElement!.classList.add('is-missing');
    field.focus();
    return false;
  }

  ready(touch: boolean): void {
    if (touch) {
      $('menu-keys').innerHTML =
        'Tap the <b>arrows</b> to steer · the car accelerates by itself · hold <b>Drift</b> in corners, <b>Boost</b> on straights';
    }
    const status = $('menu-online');
    status.textContent = leaderboardOnline()
      ? 'Global leaderboard online: your times are posted under your driver name.'
      : 'Global leaderboard offline: times are saved on this device.';
    status.className = 'status ' + (leaderboardOnline() ? 'is-ok' : '');
  }

  setSeasonButton(state: SeasonState): void {
    const btn = $<HTMLButtonElement>('btn-season');
    btn.disabled = false;
    btn.textContent = isComplete(state)
      ? 'Season complete'
      : state.round === 0
        ? 'Start season'
        : `Continue season · Round ${state.round + 1}/${SEASON_LENGTH}`;
  }

  show(id: ScreenId | null): void {
    this.current = id;
    for (const k of this.ids) $(k).hidden = k !== id;
    if (id) {
      const focus = $(id).querySelector<HTMLButtonElement>('.cta, .card, [data-back]');
      focus?.focus({ preventScroll: true });
    }
  }

  isOpen(id: ScreenId): boolean {
    return this.current === id;
  }

  // ---- circuit select ---------------------------------------------------------

  renderTracks(records: Records[]): void {
    const list = $('track-list');
    list.replaceChildren(
      ...this.tracks.map((t, i) => {
        const b = el('button', 'card');
        b.type = 'button';
        b.style.setProperty('--c', hex(t.def.theme.primary));
        const r = records[i];
        b.append(
          thumb(t),
          el('span', 't-name', t.def.name),
          el('span', 't-world', `${t.def.world} · ${(t.length / 1000).toFixed(1)} km`),
          el('span', 't-best', r.lap ? `Best lap ${formatTime(r.lap)}` : 'No time set'),
        );
        b.addEventListener('click', () => this.requireNameThen(() => this.onQuick(i)));
        return b;
      }),
    );
  }

  private requireNameThen(fn: () => void): void {
    if (this.requireName()) fn();
    else this.show('menu');
  }

  // ---- championship -----------------------------------------------------------

  renderSeason(state: SeasonState): void {
    const done = isComplete(state);
    const order = standings(state);
    $('season-kicker').textContent = 'Championship';
    if (done) {
      const champ = order[0];
      $('season-title').textContent =
        champ === 0 ? 'You are the champion!' : `${RACERS[champ].name} takes the title`;
    } else {
      $('season-title').textContent = `Round ${state.round + 1} of ${SEASON_LENGTH}`;
    }

    const next = $('season-next');
    if (done) {
      next.replaceChildren(
        el('h3', '', 'Season complete'),
        el(
          'p',
          '',
          `You finished ${order.indexOf(0) + 1}${ordinal(order.indexOf(0) + 1)} with ${state.points[0]} points. Start a new season to go again.`,
        ),
      );
      next.style.removeProperty('--c');
    } else {
      const t = this.tracks[state.round];
      next.style.setProperty('--c', hex(t.def.theme.primary));
      next.replaceChildren(
        thumb(t),
        el('h3', '', t.def.name),
        el('p', '', `${t.def.world} · ${(t.length / 1000).toFixed(1)} km`),
        el('p', '', t.def.blurb),
      );
    }

    const table = $('season-table');
    table.replaceChildren(
      ...order.map((r, i) => {
        const li = el('li', r === 0 ? 'is-me' : '');
        const dot = el('span', 'dot');
        dot.style.background = hex(RACERS[r].color);
        dot.style.boxShadow = `0 0 10px ${hex(RACERS[r].color)}`;
        li.append(
          el('span', 'place', String(i + 1)),
          dot,
          el('span', 'name', RACERS[r].name),
          el('span', 'pts', `${state.points[r]} pts`),
        );
        return li;
      }),
    );

    const cal = $('season-calendar');
    cal.replaceChildren(
      ...this.tracks.map((t, i) => {
        const done = i < state.round;
        const s = el('span', done ? 'is-done' : i === state.round ? 'is-next' : '');
        const pos = done ? state.finishes[i].indexOf(0) + 1 : 0;
        s.textContent = `${i + 1}. ${t.def.name}${done ? ` · P${pos}` : ''}`;
        return s;
      }),
    );

    $('btn-season-race').hidden = done;
    $('btn-season-reset').textContent = done ? 'Start new season' : 'Restart season';
  }

  // ---- leaderboard -------------------------------------------------------------

  private buildBoardTabs(): void {
    $('board-tracks').replaceChildren(
      ...this.tracks.map((t, i) => {
        const b = el('button', '', t.def.name);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.style.setProperty('--c', hex(t.def.theme.primary));
        b.addEventListener('click', () => {
          this.boardTrack = i;
          this.renderBoard();
        });
        return b;
      }),
    );
  }

  openBoard(index: number): void {
    this.boardTrack = index;
    this.show('board');
    this.renderBoard();
  }

  private renderBoard(): void {
    $('board-tracks')
      .querySelectorAll('button')
      .forEach((b, i) => b.setAttribute('aria-selected', String(i === this.boardTrack)));
    $('board-kind')
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) => b.setAttribute('aria-checked', String(b.dataset.kind === this.boardKind)));
    const list = $('board-list');
    const status = $('board-status');
    const track = this.tracks[this.boardTrack];
    if (!leaderboardOnline()) {
      list.replaceChildren(el('li', 'empty', 'The global leaderboard is not connected yet.'));
      status.textContent = '';
      return;
    }
    const req = ++this.boardRequest;
    list.replaceChildren(el('li', 'empty', 'Loading times…'));
    status.textContent = '';
    fetchTop(track.def.id, this.boardKind, 10)
      .then((rows) => {
        if (req !== this.boardRequest) return;
        if (!rows.length) {
          list.replaceChildren(el('li', 'empty', 'No times yet. Be the first on the board.'));
          return;
        }
        const me = cleanName(this.settings.name).toLowerCase();
        list.replaceChildren(
          ...rows.map((r, i) => {
            const li = el('li', r.player.toLowerCase() === me ? 'is-me' : '');
            li.append(
              el('span', 'place', String(i + 1)),
              el('span', 'name', r.player),
              el('span', 'time', formatTime(r.time)),
            );
            return li;
          }),
        );
      })
      .catch(() => {
        if (req !== this.boardRequest) return;
        list.replaceChildren(
          el('li', 'empty', 'Could not reach the leaderboard. Check your connection.'),
        );
      });
  }

  // ---- results ------------------------------------------------------------------

  results(r: Results): void {
    const place = r.standings.findIndex((s) => s.racer === 0) + 1;
    $('results-kicker').textContent = r.season
      ? `Round ${r.season.state.round} of ${SEASON_LENGTH} · ${r.track.def.name}`
      : `Quick race · ${r.track.def.name}`;
    $('results-title').textContent =
      place === 1 ? 'You won!' : `You finished ${place}${ordinal(place)}`;
    const bits = [`Total ${formatTime(r.total)}`, `best lap ${formatTime(Math.min(...r.laps))}`];
    if (r.newBestLap) bits.push('new lap record');
    if (r.newBestRace) bits.push('new race record');
    $('results-sub').textContent = bits.join(' · ');

    $('results-rows').replaceChildren(
      ...r.standings.map((s, i) => {
        const li = el('li', s.racer === 0 ? 'is-me' : '');
        const c = hex(RACERS[s.racer].color);
        const dot = el('span', 'dot');
        dot.style.background = c;
        dot.style.boxShadow = `0 0 10px ${c}`;
        const time = el('span', 'time', (s.estimated ? '≈ ' : '') + formatTime(s.time));
        if (r.season) time.append(el('span', 'gain', `+${POINTS[i] ?? 0}`));
        li.append(
          el('span', 'place', String(i + 1)),
          dot,
          el('span', 'name', RACERS[s.racer].name),
          time,
        );
        return li;
      }),
    );

    const best = Math.min(...r.laps);
    $('results-laps').replaceChildren(
      ...r.laps.map((t, i) => {
        const s = el('span', t === best ? 'is-best' : '', `Lap ${i + 1} · ${formatTime(t)}`);
        return s;
      }),
    );

    const next = $('btn-next');
    if (r.season)
      next.textContent = isComplete(r.season.state) ? 'Final standings' : 'Season standings';
    else next.textContent = 'Race again';
    this.setOnlineStatus(
      leaderboardOnline() ? 'Posting your times to the global leaderboard…' : '',
      '',
    );
  }

  setOnlineStatus(text: string, kind: '' | 'ok' | 'warn'): void {
    const s = $('results-online');
    s.textContent = text;
    s.className = 'status' + (kind ? ` is-${kind}` : '');
  }
}
