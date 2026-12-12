/** Synthesised engine and UI sounds. No audio files to download. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private osc1!: OscillatorNode;
  private osc2!: OscillatorNode;
  private filter!: BiquadFilterNode;
  private gain!: GainNode;
  private master!: GainNode;
  muted = false;

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(ctx.destination);
      this.osc1 = ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc2 = ctx.createOscillator();
      this.osc2.type = 'square';
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 900;
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.osc1.connect(this.filter);
      this.osc2.connect(this.filter);
      this.filter.connect(this.gain);
      this.gain.connect(this.master);
      this.osc1.start();
      this.osc2.start();
      this.ctx = ctx;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  /** Simulates a gearbox: pitch climbs within each gear and drops on the shift. */
  engine(speed: number, throttle: boolean, boosting: boolean, audible: boolean): void {
    if (!this.ctx) return;
    const s = Math.abs(speed);
    const gear = Math.min(4, Math.floor(s / 22));
    const rpm = (s - gear * 22) / 22;
    const f = 55 + rpm * 70 + gear * 12 + (boosting ? 25 : 0);
    const now = this.ctx.currentTime;
    this.osc1.frequency.setTargetAtTime(f, now, 0.05);
    this.osc2.frequency.setTargetAtTime(f * 0.5, now, 0.05);
    this.filter.frequency.setTargetAtTime(600 + s * 14, now, 0.1);
    this.gain.gain.setTargetAtTime(audible ? 0.04 + (throttle ? 0.03 : 0) : 0, now, 0.1);
  }

  beep(freq: number, duration: number, volume = 0.07): void {
    if (!this.ctx) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const now = this.ctx.currentTime;
      o.type = 'square';
      o.frequency.value = freq;
      g.gain.setValueAtTime(volume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + duration);
      o.connect(g);
      g.connect(this.master);
      o.start();
      o.stop(now + duration);
    } catch {
      /* ignore */
    }
  }

  /** Short noise burst for wall scrapes. */
  thud(strength: number): void {
    if (!this.ctx || strength < 0.15) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.12 * strength;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }
}
