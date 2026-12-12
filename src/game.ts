import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene } from 'three';
import {
  DIFFICULTY,
  GRID,
  KMH_PER_UNIT,
  LAPS,
  QUALITY,
  RACERS,
  TRACK_ID,
  TRACK_RADII,
  TRACK_SAMPLES,
  TRACK_X_STRETCH,
} from './config';
import { createCar, type CarModel } from './entities/carModel';
import { IDLE_INPUT, PlayerCar } from './entities/player';
import { Rival } from './entities/rival';
import { CameraRig } from './render/cameraRig';
import { Renderer } from './render/renderer';
import { SpeedLines } from './render/speedLines';
import { AudioEngine } from './systems/audio';
import { GhostRecorder, ghostPose, type GhostLap, type Pose } from './systems/ghost';
import { Input } from './systems/input';
import {
  loadBestLap,
  loadGhost,
  loadSettings,
  saveBestLap,
  saveGhost,
  saveSettings,
  type Settings,
} from './systems/storage';
import { Hud, type MapDot } from './ui/hud';
import { Screens, type Standing } from './ui/screens';
import { formatTime } from './core/math';
import { World } from './world/scenery';
import { Track } from './world/track';

type State = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

const COUNTDOWN = 3;
const RESULTS_DELAY = 1.6;
const CAR_RADIUS = 3.3;

/** Owns the scene, the race state machine and the frame loop. */
export class Game {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(64, 1, 0.5, 5000);
  private readonly track = new Track(TRACK_RADII, TRACK_SAMPLES, TRACK_X_STRETCH);
  private readonly settings: Settings;
  private readonly renderer: Renderer;
  private readonly world: World;
  private readonly rig: CameraRig;
  private readonly speedLines: SpeedLines;
  private readonly input: Input;
  private readonly audio = new AudioEngine();
  private readonly hud: Hud;
  private readonly screens: Screens;

  private readonly player: PlayerCar;
  private readonly playerCar: CarModel;
  private readonly rivals: Rival[];
  private readonly rivalCars: CarModel[];
  private readonly ghostCar: CarModel;
  private readonly recorder = new GhostRecorder();
  private ghost: GhostLap | null = loadGhost();
  private bestLap = loadBestLap();

  private state: State = 'menu';
  private pausedFrom: State = 'racing';
  private raceTime = 0;
  private countdown = 0;
  private lastCount = 0;
  private laps: number[] = [];
  private lapStart = 0;
  private finishTime = 0;
  private finishedFor = 0;
  private newBest = false;
  private boostVis = 0;
  private thudCooldown = 0;
  private lastFrame = 0;
  private readonly pose: Pose = { x: 0, z: 0, h: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.input = new Input(document.getElementById('touch')!);
    document.body.classList.toggle('is-touch', this.input.isTouch);
    this.settings = loadSettings({
      quality: this.input.isTouch ? 'medium' : 'high',
      difficulty: 'normal',
      muted: false,
      ghost: true,
    });

    this.scene.add(this.camera);
    this.renderer = new Renderer(canvas, this.scene, this.camera, this.settings.quality);
    this.scene.add(new HemisphereLight(0xb08cff, 0x200040, 2.2));
    const sun = new DirectionalLight(0xff9adf, 2);
    sun.position.set(-200, 300, -400);
    this.scene.add(sun);
    this.world = new World(this.scene, this.track, QUALITY[this.settings.quality].buildings);

    this.rig = new CameraRig(this.camera);
    this.speedLines = new SpeedLines(this.camera);
    this.hud = new Hud(this.track);
    this.screens = new Screens(this.settings);

    this.player = new PlayerCar(this.track);
    this.playerCar = createCar(RACERS[0].color);
    this.rivals = [1, 2, 3].map((id) => new Rival(id, id * 0.37));
    this.rivalCars = this.rivals.map((r) => createCar(RACERS[r.id].color));
    this.ghostCar = createCar(0xbff8ff, true);
    this.ghostCar.group.visible = false;
    for (const c of [this.playerCar, ...this.rivalCars, this.ghostCar]) this.scene.add(c.group);

    this.audio.setMuted(this.settings.muted);
    this.wire();
    this.resetRace();
    this.screens.setBest(this.bestLap);
    this.screens.ready(this.input.isTouch);
    this.screens.show('menu');
  }

  private wire(): void {
    this.screens.onStart = () => this.startRace();
    this.screens.onRestart = () => this.startRace();
    this.screens.onResume = () => this.resume();
    this.screens.onQuit = () => this.toMenu();
    this.screens.onSettings = (s) => {
      if (s.quality !== this.renderer.quality) this.renderer.setQuality(s.quality);
      this.audio.setMuted(s.muted);
      saveSettings(s);
    };
    this.input.onPause = () => {
      if (this.state === 'racing' || this.state === 'countdown') this.pause();
      else if (this.state === 'paused') this.resume();
    };
    this.input.onConfirm = () => {
      if (this.state === 'paused') this.resume();
      else if (this.screens.isOpen('menu') || this.screens.isOpen('results')) this.startRace();
    };
    document.getElementById('hud-pause')!.addEventListener('click', () => this.pause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && (this.state === 'racing' || this.state === 'countdown')) this.pause();
    });
  }

  run(): void {
    this.lastFrame = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.update(dt);
      this.renderer.render();
    };
    requestAnimationFrame(loop);
  }

  // ---- state transitions -------------------------------------------------

  private resetRace(): void {
    this.rivals.forEach((r, i) => r.reset(this.track, GRID[i][0], GRID[i][1], GRID[i][2]));
    const slot = GRID[3];
    this.player.reset(slot[0], slot[1]);
    this.raceTime = this.lapStart = this.finishTime = this.finishedFor = 0;
    this.laps = [];
    this.newBest = false;
    this.recorder.start();
    this.rig.snap(this.player.heading);
    this.syncModels(0);
  }

  private startRace(): void {
    this.audio.unlock();
    this.resetRace();
    this.state = 'countdown';
    this.countdown = COUNTDOWN;
    this.lastCount = 0;
    this.screens.show(null);
    this.hud.visible = true;
    document.body.classList.add('is-racing');
  }

  private pause(): void {
    this.pausedFrom = this.state;
    this.state = 'paused';
    this.input.clear();
    this.screens.show('pause');
    document.body.classList.remove('is-racing');
  }

  private resume(): void {
    this.state = this.pausedFrom;
    this.screens.show(null);
    document.body.classList.add('is-racing');
    this.audio.unlock();
  }

  private toMenu(): void {
    this.state = 'menu';
    this.resetRace();
    this.hud.visible = false;
    document.body.classList.remove('is-racing');
    this.screens.setBest(this.bestLap);
    this.screens.show('menu');
  }

  // ---- simulation --------------------------------------------------------

  private update(dt: number): void {
    const input = this.input.read();
    if (this.state === 'paused') {
      this.audio.engine(0, false, false, false);
      return;
    }

    if (this.state === 'countdown') {
      const n = Math.ceil(this.countdown);
      if (n !== this.lastCount && n > 0) {
        this.lastCount = n;
        this.hud.countdown(String(n));
        this.audio.beep(440, 0.15);
      }
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.hud.countdown('GO');
        this.audio.beep(880, 0.35);
      }
    }

    const racing = this.state === 'racing';
    if (racing || this.state === 'finished') {
      this.raceTime += dt;
      this.player.update(dt, racing ? input : IDLE_INPUT, racing);
      this.handleWalls(dt);
      const pace = DIFFICULTY[this.settings.difficulty];
      for (const r of this.rivals) {
        r.update(dt, this.track, this.player.progress, this.rivals, pace, this.raceTime);
      }
      this.collide();
      if (racing) this.trackLaps();
    }

    if (this.state === 'finished') {
      this.finishedFor += dt;
      if (this.finishedFor > RESULTS_DELAY && !this.screens.isOpen('results')) this.showResults();
    }

    this.syncModels(dt);
    this.updateCamera(dt);
    this.updateHud(dt);
    this.audio.engine(
      this.player.speed,
      racing && input.throttle,
      this.player.boosting,
      racing ||
        this.state === 'countdown' ||
        (this.state === 'finished' && this.finishedFor < RESULTS_DELAY),
    );
  }

  private handleWalls(dt: number): void {
    this.thudCooldown -= dt;
    const hit = this.player.wallHit;
    if (hit > 0) {
      this.rig.addShake(hit * 0.15);
      if (this.thudCooldown <= 0 && hit > 0.25) {
        this.audio.thud(hit);
        this.thudCooldown = 0.3;
      }
    }
  }

  private collide(): void {
    const p = this.player;
    for (const r of this.rivals) {
      const dx = p.pos.x - r.pos.x;
      const dz = p.pos.z - r.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < CAR_RADIUS && d > 0.01) {
        const push = CAR_RADIUS - d;
        p.pos.x += (dx / d) * push;
        p.pos.z += (dz / d) * push;
        p.speed *= 0.985;
        r.speed *= 0.97;
        this.rig.addShake(0.08);
      }
    }
  }

  private trackLaps(): void {
    const p = this.player;
    const lapTime = this.raceTime - this.lapStart;
    this.recorder.record(lapTime, p.pos.x, p.pos.z, p.heading);
    if (p.progress < (this.laps.length + 1) * this.track.count) return;

    this.laps.push(lapTime);
    this.lapStart = this.raceTime;
    let best = false;
    if (!this.bestLap || lapTime < this.bestLap) {
      this.bestLap = lapTime;
      this.newBest = best = true;
      saveBestLap(lapTime);
    }
    // Only flying laps (2+) become ghosts: lap 1 starts from a standstill behind the line.
    if (this.laps.length > 1 && (!this.ghost || lapTime < this.ghost.time)) {
      this.ghost = this.recorder.finish(TRACK_ID, lapTime);
      saveGhost(this.ghost);
    }
    this.recorder.start();

    if (this.laps.length >= LAPS) {
      this.state = 'finished';
      this.finishTime = this.raceTime;
      this.finishedFor = 0;
      this.hud.flash('Finish!');
      this.audio.beep(660, 0.5);
    } else {
      const label = this.laps.length === LAPS - 1 ? 'Final lap' : `Lap ${this.laps.length + 1}`;
      this.hud.flash(`${label} · ${best ? 'best ' : ''}${formatTime(lapTime)}`);
      this.audio.beep(700, 0.2);
    }
  }

  private showResults(): void {
    const N = this.track.count;
    const standings: Standing[] = [
      { racer: 0, time: this.finishTime, estimated: false },
      ...this.rivals.map((r) => ({
        racer: r.id,
        time:
          r.finishTime ||
          this.raceTime + ((LAPS * N - r.u) * this.track.step) / Math.max(20, r.speed),
        estimated: !r.finishTime,
      })),
    ].sort((a, b) => a.time - b.time);
    this.screens.results({
      standings,
      total: this.finishTime,
      laps: this.laps,
      newBest: this.newBest,
    });
    this.screens.show('results');
    this.hud.visible = false;
    document.body.classList.remove('is-racing');
  }

  // ---- presentation ------------------------------------------------------

  private syncModels(dt: number): void {
    const p = this.player;
    const g = this.playerCar.group;
    g.position.copy(p.pos);
    g.rotation.y = p.heading;
    g.rotation.z = -p.steer * 0.07 * Math.min(1, Math.abs(p.speed) / 60);

    const flame = p.boosting
      ? 1.1 + Math.random() * 0.6
      : p.speed > 3 && this.state === 'racing'
        ? 0.3 + Math.random() * 0.15
        : 0.001;
    for (const f of this.playerCar.flames)
      f.scale.set(p.boosting ? 1.3 : 1, p.boosting ? 1.3 : 1, flame);
    const glowMat = this.playerCar.glow.material as { opacity: number };
    glowMat.opacity = 0.35 + Math.sin(performance.now() / 250) * 0.08 + (p.boosting ? 0.2 : 0);

    this.rivals.forEach((r, i) => {
      const m = this.rivalCars[i];
      m.group.position.copy(r.pos);
      m.group.rotation.y = r.heading;
      const s = r.speed > 3 ? 0.3 + Math.random() * 0.15 : 0.001;
      for (const f of m.flames) f.scale.set(1, 1, s);
    });

    const showGhost =
      this.settings.ghost &&
      this.ghost !== null &&
      this.state === 'racing' &&
      this.laps.length >= 1 &&
      ghostPose(this.ghost, this.raceTime - this.lapStart, this.pose) !== null;
    this.ghostCar.group.visible = showGhost;
    if (showGhost) {
      this.ghostCar.group.position.set(this.pose.x, 0, this.pose.z);
      this.ghostCar.group.rotation.y = this.pose.h;
    }

    this.boostVis +=
      ((p.boosting ? 1 : p.speed > 62 ? 0.3 : 0) - this.boostVis) * Math.min(1, dt * 4);
    this.speedLines.update(dt, p.speed, this.boostVis);
    this.renderer.setBloom(0.85 + this.boostVis * 0.35);
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const orbit =
      this.state === 'menu' || (this.state === 'finished' && this.finishedFor > RESULTS_DELAY);
    if (orbit) this.rig.orbit(dt, this.playerCar.group.position);
    else this.rig.chase(dt, this.playerCar.group.position, p.heading, p.speed, this.boostVis);
    this.world.follow(this.camera.position);
  }

  private updateHud(dt: number): void {
    this.hud.tick(dt);
    if (this.state === 'menu') return;
    const p = this.player;
    const me = this.finishTime ? 1e7 - this.finishTime : p.progress;
    const rank = 1 + this.rivals.filter((r) => r.score > me).length;
    this.hud.update({
      lap: Math.min(LAPS, this.laps.length + 1),
      time: this.state === 'countdown' ? 0 : this.finishTime || this.raceTime,
      best: this.bestLap,
      rank,
      speedKmh: Math.abs(p.speed) * KMH_PER_UNIT,
      boost: p.boost,
      drifting: p.drifting && Math.abs(p.slip) > 0.2,
    });
    const dots: MapDot[] = this.rivals.map((r) => ({
      x: r.pos.x,
      z: r.pos.z,
      color: RACERS[r.id].color,
      size: 7,
    }));
    if (this.ghostCar.group.visible)
      dots.push({ x: this.pose.x, z: this.pose.z, color: 0xffffff, size: 6, alpha: 0.4 });
    dots.push({ x: p.pos.x, z: p.pos.z, color: RACERS[0].color, size: 9, ring: true });
    this.hud.map(dots);
  }
}
