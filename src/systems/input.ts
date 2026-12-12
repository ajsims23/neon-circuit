import type { DriveInput } from '../entities/player';

type Action = 'gas' | 'brake' | 'left' | 'right' | 'boost' | 'drift';

const KEYMAP: Record<string, Action> = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'boost',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
  KeyX: 'drift',
};

/** Merges keyboard, on-screen touch buttons and gamepads into one DriveInput. */
export class Input {
  readonly isTouch: boolean;
  onPause: () => void = () => {};
  onConfirm: () => void = () => {};
  private held = new Set<Action>();
  private touchHeld = new Set<Action>();
  private padStartWas = false;
  private padAWas = false;

  constructor(touchRoot: HTMLElement) {
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    addEventListener('keydown', (e) => {
      const a = KEYMAP[e.code];
      if (a) {
        this.held.add(a);
        e.preventDefault();
      }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.onPause();
      if (e.code === 'Enter') this.onConfirm();
    });
    addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (a) this.held.delete(a);
    });
    addEventListener('blur', () => {
      this.held.clear();
      this.touchHeld.clear();
    });

    touchRoot.querySelectorAll<HTMLButtonElement>('button[data-action]').forEach((b) => {
      const a = b.dataset.action as Action;
      const on = (e: Event) => {
        e.preventDefault();
        this.touchHeld.add(a);
        b.classList.add('is-on');
      };
      const off = () => {
        this.touchHeld.delete(a);
        b.classList.remove('is-on');
      };
      b.addEventListener('pointerdown', on);
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  private has(a: Action): boolean {
    return this.held.has(a) || this.touchHeld.has(a);
  }

  read(): DriveInput {
    let steer = (this.has('right') ? 1 : 0) - (this.has('left') ? 1 : 0);
    let throttle = this.has('gas');
    let brake = this.has('brake');
    let boost = this.has('boost');
    let drift = this.has('drift');

    // Touch players get automatic throttle so one thumb can steer and the other can boost.
    if (this.isTouch && !this.held.size && !brake) throttle = true;

    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (!p) continue;
      const x = p.axes[0] ?? 0;
      if (Math.abs(x) > 0.15) steer = x;
      const rt = p.buttons[7]?.value ?? 0;
      const lt = p.buttons[6]?.value ?? 0;
      if (rt > 0.2) throttle = true;
      if (lt > 0.2) brake = true;
      if (p.buttons[0]?.pressed) boost = true;
      if (p.buttons[1]?.pressed || p.buttons[5]?.pressed) drift = true;
      const start = !!p.buttons[9]?.pressed;
      if (start && !this.padStartWas) this.onPause();
      this.padStartWas = start;
      const a = !!p.buttons[0]?.pressed;
      if (a && !this.padAWas) this.onConfirm();
      this.padAWas = a;
      break;
    }

    return { throttle, brake, steer, boost, drift };
  }

  clear(): void {
    this.held.clear();
    this.touchHeld.clear();
  }
}
