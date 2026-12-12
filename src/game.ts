import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { DIFFICULTY, GRID, KMH_PER_UNIT, LAPS, PLAYER, QUALITY, RACERS } from './config';
import { formatTime } from './core/math';
import { createCar, type CarModel } from './entities/carModel';
import { IDLE_INPUT, PlayerCar } from './entities/player';
import { Rival } from './entities/rival';
import { CameraRig } from './render/cameraRig';
import { LightTrail, Sparks } from './render/effects';
import { Renderer } from './render/renderer';
import { SpeedLines } from './render/speedLines';
import { AudioEngine } from './systems/audio';
import { GhostRecorder, ghostPose, type GhostLap, type Pose } from './systems/ghost';
import { Input } from './systems/input';
import { leaderboardOnline, submitScore } from './systems/leaderboard';
import { award, isComplete, newSeason, type SeasonState } from './systems/season';
import {
  loadGhost,
  loadRecords,
  loadSeason,
  loadSettings,
  saveGhost,
  saveRecords,
  saveSeason,
  saveSettings,
  type Records,
  type Settings,
} from './systems/storage';
import { Hud, type MapDot } from './ui/hud';
import { Screens, type Standing } from './ui/screens';
import { World } from './world/scenery';
import { Track } from './world/track';
import { TRACKS } from './world/tracks';
import { css } from './world/textures';

type State = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';
type Mode = 'season' | 'quick';

const COUNTDOWN = 3;
const RESULTS_DELAY = 1.8;
const CAR_RADIUS = 3.3;

/** Owns the scene, the race state machine and the frame loop. */
export class Game {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(64, 1, 0.5, 5000);
  private readonly tracks = TRACKS.map((d) => new Track(d));
  private readonly settings: Settings;
  private readonly renderer: Renderer;
  private readonly rig: CameraRig;
  private readonly speedLines: SpeedLines;
  private readonly sparks: Sparks;
  private readonly input: Input;
  private readonly audio = new AudioEngine();
  private readonly hud = new Hud();
  private readonly screens: Screens;

  private trackIndex = 0;
  private track: Track;
  private world: World | null = null;
  private records: Records;
  private ghost: GhostLap | null;
  private season: SeasonState = loadSeason();
  private mode: Mode = 'quick';

  private readonly player: PlayerCar;
  private readonly playerCar: CarModel;
  private readonly rivals: Rival[];
  private readonly rivalCars: CarModel[];
  private readonly trails: LightTrail[];
  private readonly ghostCar: CarModel;
  private readonly recorder = new GhostRecorder();

  private state: State = 'menu';
  private pausedFrom: State = 'racing';
  private raceTime = 0;
  private countdown = 0;
  private lastCount = 0;
  private laps: number[] = [];
  private lapStart = 0;
  private finishTime = 0;
  private finishedFor = 0;
  private newBestLap = false;
  private boostVis = 0;
  private thudCooldown = 0;
  private lastFrame = 0;
  private clock = 0;
  private readonly pose: Pose = { x: 0, y: 0, z: 0, h: 0 };
  private readonly tmp = new Vector3();
  private readonly tmp2 = new Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.input = new Input(document.getElementById('touch')!);
    document.body.classList.toggle('is-touch', this.input.isTouch);
    this.settings = loadSettings({
      quality: this.input.isTouch ? 'medium' : 'high',
      difficulty: 'normal',
      muted: false,
      ghost: true,
      name: '',
    });

    this.scene.add(this.camera);
    this.renderer = new Renderer(canvas, this.scene, this.camera, this.settings.quality);
    this.rig = new CameraRig(this.camera);
    this.speedLines = new SpeedLines(this.camera);
    this.sparks = new Sparks(this.scene);
    this.screens = new Screens(this.settings, this.tracks);

    this.track = this.tracks[0];
    this.records = loadRecords(this.track.def.id);
    this.ghost = loadGhost(this.track.def.id);
    this.player = new PlayerCar(this.track);
    this.playerCar = createCar(RACERS[0].color);
    this.rivals = [1, 2, 3].map((id) => new Rival(id, id * 0.37));
    this.rivalCars = this.rivals.map((r) => createCar(RACERS[r.id].color));
    this.trails = RACERS.map((r) => new LightTrail(r.color));
    this.ghostCar = createCar(0xdffcff, true);
    this.ghostCar.group.visible = false;
    for (const c of [this.playerCar, ...this.rivalCars, this.ghostCar]) this.scene.add(c.group);
    for (const t of this.trails) this.scene.add(t.mesh);

    this.audio.setMuted(this.settings.muted);
    this.wire();
    this.loadTrack(this.season.round < this.tracks.length ? this.season.round : 0);
    this.screens.ready(this.input.isTouch);
    this.screens.setSeasonButton(this.season);
    this.refreshTrackList();
    this.screens.show('menu');
  }

  private wire(): void {
    const s = this.screens;
    s.onSeason = () => {
      s.renderSeason(this.season);
      s.show('season');
      if (!isComplete(this.season)) this.loadTrack(this.season.round);
    };
    s.onSeasonRace = () => {
      this.mode = 'season';
      this.loadTrack(this.season.round);
      this.startRace();
    };
    s.onSeasonReset = () => {
      this.season = newSeason();
      saveSeason(this.season);
      this.screens.setSeasonButton(this.season);
      this.loadTrack(0);
      s.renderSeason(this.season);
    };
    s.onQuick = (i) => {
      this.mode = 'quick';
      this.loadTrack(i);
      this.startRace();
    };
    s.onRestart = () => this.startRace();
    s.onResume = () => this.resume();
    s.onQuit = () => this.toMenu();
    s.onNext = () => {
      if (this.mode === 'season') {
        this.toMenu(false);
        s.renderSeason(this.season);
        s.show('season');
        if (!isComplete(this.season)) this.loadTrack(this.season.round);
      } else {
        this.startRace();
      }
    };
    s.onSettings = (st) => {
      if (st.quality !== this.renderer.quality) {
        this.renderer.setQuality(st.quality);
        this.loadTrack(this.trackIndex, true);
      }
      this.audio.setMuted(st.muted);
      saveSettings(st);
    };
    this.input.onPause = () => {
      if (this.state === 'racing' || this.state === 'countdown') this.pause();
      else if (this.state === 'paused') this.resume();
    };
    this.input.onConfirm = () => {
      if (this.state === 'paused') this.resume();
      else if (s.isOpen('results')) s.onNext();
      else if (s.isOpen('season') && !isComplete(this.season)) s.onSeasonRace();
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
      this.clock += dt;
      this.update(dt);
      this.renderer.setFrame(this.boostVis, this.clock);
      this.renderer.render();
    };
    requestAnimationFrame(loop);
  }

  // ---- tracks -------------------------------------------------------------------

  /** Builds the world for a circuit (no-op if it's already loaded unless forced). */
  private loadTrack(index: number, force = false): void {
    if (index === this.trackIndex && this.world && !force) return;
    this.world?.dispose();
    this.trackIndex = index;
    this.track = this.tracks[index];
    this.world = new World(
      this.scene,
      this.track,
      this.renderer.gl,
      QUALITY[this.settings.quality].city,
    );
    this.records = loadRecords(this.track.def.id);
    this.ghost = loadGhost(this.track.def.id);
    this.player.setTrack(this.track);
    this.hud.setTrack(this.track);
    const root = document.documentElement.style;
    root.setProperty('--accent', css(this.track.def.theme.primary));
    root.setProperty('--accent2', css(this.track.def.theme.secondary));
    this.resetRace();
  }

  private refreshTrackList(): void {
    this.screens.renderTracks(this.tracks.map((t) => loadRecords(t.def.id)));
  }

  // ---- state transitions -----------------------------------------------------

  private resetRace(): void {
    this.rivals.forEach((r, i) => r.reset(this.track, GRID[i][0], GRID[i][1], GRID[i][2]));
    const slot = GRID[3];
    this.player.reset(slot[0], slot[1]);
    this.raceTime = this.lapStart = this.finishTime = this.finishedFor = 0;
    this.laps = [];
    this.newBestLap = false;
    this.recorder.start();
    this.rig.snap(this.player.heading);
    for (const t of this.trails) t.reset();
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

  private toMenu(show = true): void {
    this.state = 'menu';
    this.resetRace();
    this.hud.visible = false;
    document.body.classList.remove('is-racing');
    this.screens.setSeasonButton(this.season);
    this.refreshTrackList();
    if (show) this.screens.show('menu');
  }

  // ---- simulation ----------------------------------------------------------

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

    this.sparks.update(dt);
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
    const p = this.player;
    if (p.wallHit <= 0) return;
    this.rig.addShake(p.wallHit * 0.15);
    const n = this.track.normals[p.idx];
    this.tmp.set(p.pos.x + n.x * p.wallSide * 1.1, p.pos.y, p.pos.z + n.z * p.wallSide * 1.1);
    this.tmp2.set(-n.x * p.wallSide, 0, -n.z * p.wallSide);
    const fwd = new Vector3(Math.sin(p.velHeading), 0, Math.cos(p.velHeading));
    this.sparks.emit(this.tmp, this.tmp2, fwd, Math.abs(p.speed), Math.ceil(3 + p.wallHit * 8));
    if (this.thudCooldown <= 0 && p.wallHit > 0.25) {
      this.audio.thud(p.wallHit);
      this.thudCooldown = 0.3;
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
        this.tmp.set((p.pos.x + r.pos.x) / 2, p.pos.y, (p.pos.z + r.pos.z) / 2);
        this.tmp2.set(dx / d, 0, dz / d);
        this.sparks.emit(this.tmp, this.tmp2, this.tmp2, 6, 4);
      }
    }
  }

  private trackLaps(): void {
    const p = this.player;
    const lapTime = this.raceTime - this.lapStart;
    this.recorder.record(lapTime, p.pos.x, p.pos.y, p.pos.z, p.heading);
    if (p.progress < (this.laps.length + 1) * this.track.count) return;

    this.laps.push(lapTime);
    this.lapStart = this.raceTime;
    let best = false;
    // A lap can't beat driving the whole circuit at boost speed: anything faster is a glitch.
    const plausible = lapTime > this.track.minLapSeconds(PLAYER.boostSpeed);
    if (plausible && (!this.records.lap || lapTime < this.records.lap)) {
      this.records.lap = lapTime;
      this.newBestLap = best = true;
      saveRecords(this.track.def.id, this.records);
    }
    // Only flying laps (2+) become ghosts: lap 1 starts from a standstill behind the line.
    if (plausible && this.laps.length > 1 && (!this.ghost || lapTime < this.ghost.time)) {
      this.ghost = this.recorder.finish(this.track.def.id, lapTime);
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
      this.hud.flash(`${label} · ${best ? 'record ' : ''}${formatTime(lapTime)}`);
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

    let newBestRace = false;
    if (!this.records.race || this.finishTime < this.records.race) {
      this.records.race = this.finishTime;
      newBestRace = true;
      saveRecords(this.track.def.id, this.records);
    }

    let season: { state: SeasonState; earned: number[] } | undefined;
    if (this.mode === 'season' && this.season.round === this.trackIndex) {
      const earned = award(
        this.season,
        standings.map((s) => s.racer),
      );
      saveSeason(this.season);
      season = { state: this.season, earned };
    }

    this.screens.results({
      track: this.track,
      standings,
      total: this.finishTime,
      laps: this.laps,
      newBestLap: this.newBestLap,
      newBestRace,
      season,
    });
    this.screens.show('results');
    this.hud.visible = false;
    document.body.classList.remove('is-racing');
    void this.postScores();
  }

  private async postScores(): Promise<void> {
    if (!leaderboardOnline()) return;
    const name = this.settings.name;
    const id = this.track.def.id;
    const bestLap = Math.min(...this.laps);
    try {
      await submitScore(id, 'race', this.finishTime, name);
      if (bestLap > this.track.minLapSeconds(PLAYER.boostSpeed))
        await submitScore(id, 'lap', bestLap, name);
      this.screens.setOnlineStatus(`Times posted to the global leaderboard as ${name}.`, 'ok');
    } catch (e) {
      this.screens.setOnlineStatus(
        e instanceof Error && e.message.includes('name')
          ? 'Set a driver name in the main menu to post your times.'
          : 'Could not post to the leaderboard. Your times are saved on this device.',
        'warn',
      );
    }
  }

  // ---- presentation ------------------------------------------------------------

  private syncModels(dt: number): void {
    const p = this.player;
    const g = this.playerCar.group;
    g.position.copy(p.pos);
    g.rotation.y = p.heading;
    this.playerCar.body.rotation.x = p.pitch;
    this.playerCar.body.rotation.z = -p.steer * 0.06 * Math.min(1, Math.abs(p.speed) / 60);
    this.spinWheels(this.playerCar, p.speed, dt);

    const live = this.state === 'racing';
    const thrust = p.boosting
      ? 1.2 + Math.random() * 0.6
      : live && p.speed > 3
        ? 0.35 + Math.random() * 0.15
        : 0.001;
    for (const f of this.playerCar.thrusters)
      f.scale.set(p.boosting ? 1.4 : 1, p.boosting ? 1.4 : 1, thrust);
    (this.playerCar.glow.material as { opacity: number }).opacity =
      0.32 + Math.sin(this.clock * 4) * 0.06 + (p.boosting ? 0.2 : 0);

    const trails = QUALITY[this.settings.quality].trails && this.state !== 'menu';
    this.trailHead(p.pos, p.heading, this.tmp);
    this.trails[0].update(this.tmp, trails && this.raceTime > 0);

    this.rivals.forEach((r, i) => {
      const m = this.rivalCars[i];
      m.group.position.copy(r.pos);
      m.group.rotation.y = r.heading;
      m.body.rotation.x = r.pitch;
      this.spinWheels(m, r.speed, dt);
      const s = r.speed > 3 ? 0.3 + Math.random() * 0.15 : 0.001;
      for (const f of m.thrusters) f.scale.set(1, 1, s);
      this.trailHead(r.pos, r.heading, this.tmp);
      this.trails[i + 1].update(this.tmp, trails && this.raceTime > 0);
    });

    const showGhost =
      this.settings.ghost &&
      this.ghost !== null &&
      this.state === 'racing' &&
      this.laps.length >= 1 &&
      ghostPose(this.ghost, this.raceTime - this.lapStart, this.pose) !== null;
    this.ghostCar.group.visible = showGhost;
    if (showGhost) {
      this.ghostCar.group.position.set(this.pose.x, this.pose.y, this.pose.z);
      this.ghostCar.group.rotation.y = this.pose.h;
    }

    this.boostVis +=
      ((p.boosting ? 1 : p.speed > 62 ? 0.25 : 0) - this.boostVis) * Math.min(1, dt * 4);
    this.speedLines.update(dt, p.speed, this.boostVis);
  }

  private trailHead(pos: Vector3, heading: number, out: Vector3): void {
    out.set(pos.x - Math.sin(heading) * 2.5, pos.y, pos.z - Math.cos(heading) * 2.5);
  }

  private spinWheels(car: CarModel, speed: number, dt: number): void {
    const spin = (speed / 0.44) * dt;
    for (const w of car.wheels) w.rotation.x += spin;
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const orbit =
      this.state === 'menu' || (this.state === 'finished' && this.finishedFor > RESULTS_DELAY);
    if (orbit) this.rig.orbit(dt, this.playerCar.group.position);
    else
      this.rig.chase(dt, this.playerCar.group.position, p.heading, p.speed, this.boostVis, p.steer);
    this.world?.update(dt, this.camera.position);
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
      best: this.records.lap,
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
