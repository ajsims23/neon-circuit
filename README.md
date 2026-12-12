# Neon Circuit

A synthwave 3D arcade racer that runs in the browser on desktop and mobile. Race three AI rivals over three laps of a neon city circuit, drift to charge your boost, and chase your own ghost lap.

**Play:** https://ajsims23.github.io/neon-circuit/

![Racing through the start gantry](docs/screenshot-race.png)

## Features

- **Real-time 3D** with Three.js: HDR bloom post-processing, MSAA, fog, a procedurally generated city of instanced buildings, wireframe mountains and a striped synthwave sun.
- **Arcade physics** with a slip-angle model: the nose and the direction of travel separate, so cars slide, drift and recover.
- **Boost and drift economy**: boost drains while held; holding drift through a corner recharges it.
- **AI rivals** that brake for corners using track curvature, weave between lanes, avoid running into each other and rubber-band to keep races close. Three difficulty levels.
- **Ghost lap**: your fastest flying lap is recorded at 20 Hz and replayed as a translucent car on later runs.
- **Full HUD**: position, lap, race timer, best lap, speedometer, boost meter, live minimap.
- **Every input**: keyboard, touch controls with auto-throttle on phones, and gamepads (Xbox/PlayStation layout).
- **Graphics presets** (Low, Medium, High) switchable mid-race; mobile defaults to Medium.
- **Synthesised audio**: engine with simulated gear changes, countdown beeps and wall impacts, with no audio files to load.
- **Pause menu**, auto-pause when the tab is hidden, settings and records saved locally.
- **Installable** as a fullscreen web app (web manifest).

## Controls

| Action | Keyboard     | Gamepad        | Touch       |
| ------ | ------------ | -------------- | ----------- |
| Steer  | A / D, ← / → | Left stick     | ◀ ▶ buttons |
| Gas    | W, ↑         | Right trigger  | Automatic   |
| Brake  | S, ↓         | Left trigger   | Brake       |
| Boost  | Space        | A / Cross      | Boost       |
| Drift  | Shift, X     | B / Circle, RB | Drift       |
| Pause  | Esc, P       | Start          | Pause       |

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev       # local dev server with hot reload
npm test          # unit tests (physics, track, AI, ghost replay)
npm run build     # type-check and production build into dist/
npm run preview   # serve the production build
```

## Project structure

```
src/
  config.ts            all gameplay tuning in one place
  game.ts              scene setup, race state machine, frame loop
  core/math.ts         angle, timing and seeded-random helpers
  world/track.ts       closed Catmull-Rom racing line, arc-length sampled
  world/scenery.ts     sky, sun, mountains, road ribbons, barriers, city
  world/textures.ts    canvas-generated textures (no image assets)
  entities/player.ts   player car physics (pure, unit-tested)
  entities/rival.ts    AI driver
  entities/carModel.ts low-poly car meshes
  render/              renderer + bloom pipeline, chase camera, speed lines
  systems/             input, audio, ghost recording, local storage
  ui/                  HUD, minimap, menus
tests/                 Vitest suites
```

The physics, track and AI modules have no DOM dependencies, so they run headless in the tests.

## Deployment

Every push to `main` runs type-checking, tests and the build in GitHub Actions, then publishes `dist/` to GitHub Pages. Pull requests run the same checks without deploying.

To enable it on a fresh fork: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Tech

TypeScript (strict) · Three.js r187 · Vite · Vitest · GitHub Actions · GitHub Pages

## License

MIT
