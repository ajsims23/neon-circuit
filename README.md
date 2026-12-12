# Neon Circuit

A Tron-inspired light-racing championship that runs in the browser on desktop and mobile. Race three AI rivals across six futuristic worlds, drift to charge your boost, leave a wall of light behind you, and post your times to a global leaderboard.

**Play:** https://ajsims23.github.io/neon-circuit/

![Racing out of the start gantry on Grid Zero](docs/screenshot-race.png)

## Features

- **Six worlds, one championship.** Grid Zero, Helix Run, Abyss Loop, Solar Rift, Cryo Lattice and Crimson Core, each with its own palette, layout and elevation. A six-round season awards F1-style points (25/18/15/12), with standings that save between sessions.
- **Global leaderboard** (Supabase) for fastest lap and fastest race on every circuit, one entry per driver.
- **HDR rendering:** ACES tone mapping, bloom, MSAA, image-based reflections from a per-world neon environment map, clear-coat car paint and a lens pass with boost radial blur, chromatic fringing, vignette and grain.
- **Tron light walls** that trail every car, sparks on barrier contact, rising data particles, scrolling energy barriers and a colossal ring in every sky.
- **Arcade physics** with a slip-angle model. Holding drift through a corner recharges boost.
- **AI rivals** that read corner curvature, weave between lanes, avoid each other and keep races close. Three difficulty levels.
- **Ghost lap:** your fastest flying lap on each circuit replays as a hologram car.
- **Every input:** keyboard, touch with auto-throttle on phones, and gamepads.
- **Graphics presets** (Low, Medium, Ultra) switchable mid-race; phones default to Medium.
- **Synthesised audio** for the engine, countdown and impacts, with no audio files.

![Championship standings](docs/screenshot-season.png)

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
  leaderboard.config.ts  Supabase URL + publishable key
  game.ts              scene setup, race and season state machine, frame loop
  world/tracks.ts      the six circuits: layout, elevation and colour theme
  core/math.ts         angle, timing and seeded-random helpers
  world/track.ts       closed Catmull-Rom racing line, arc-length sampled
  world/scenery.ts     sky, sun, mountains, road ribbons, barriers, city
  world/textures.ts    canvas-generated textures (no image assets)
  entities/player.ts   player car physics (pure, unit-tested)
  entities/rival.ts    AI driver
  entities/carModel.ts low-poly car meshes
  render/              HDR pipeline, lens shader, light trails, sparks, chase camera
  systems/             input, audio, ghost laps, season points, leaderboard, storage
  ui/                  HUD, minimap, menus
tests/                 Vitest suites
```

The physics, track and AI modules have no DOM dependencies, so they run headless in the tests.

## Leaderboard setup

The online leaderboard uses a Supabase table with row-level security that allows anyone to read and insert scores. Put the project URL and publishable key in `src/leaderboard.config.ts`. With those left empty the game runs fully offline and keeps records on the device.

## Deployment

Every push to `main` runs type-checking, tests and the build in GitHub Actions, then publishes `dist/` to GitHub Pages. Pull requests run the same checks without deploying.

To enable it on a fresh fork: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Tech

TypeScript (strict) · Three.js r187 · Vite · Vitest · Supabase · GitHub Actions · GitHub Pages

## License

MIT
