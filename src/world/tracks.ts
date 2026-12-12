/** The season calendar: six circuits, each in its own world with its own palette. */

export interface Theme {
  /** Main light colour: road edges, walls, grid. */
  primary: number;
  /** Second light colour: gates, wall caps, monolith trim. */
  secondary: number;
  /** Sky gradient: zenith, mid, horizon. */
  sky: [string, string, string];
  fog: number;
  fogNear: number;
  fogFar: number;
  /** Colour of the celestial ring in the sky. */
  halo: number;
}

export interface TrackDef {
  id: string;
  name: string;
  world: string;
  blurb: string;
  radii: number[];
  stretch: number;
  /** Rotation of the layout in radians, so circuits don't all look alike from the start line. */
  rotate: number;
  elevation: { amp: number; waves: number; phase: number };
  /** Density of the city around the track (0..1). */
  city: number;
  theme: Theme;
}

export const TRACKS: TrackDef[] = [
  {
    id: 'grid-zero',
    name: 'Grid Zero',
    world: 'The Grid',
    blurb: 'Where every program learns to race. Wide, flat and fast.',
    radii: [300, 340, 250, 330, 290, 210, 280, 350, 260, 300, 240, 320],
    stretch: 1.25,
    rotate: 0,
    elevation: { amp: 0, waves: 1, phase: 0 },
    city: 1,
    theme: {
      primary: 0x2ff3ff,
      secondary: 0xff8a1f,
      sky: ['#000206', '#021018', '#0b3a4a'],
      fog: 0x031620,
      fogNear: 160,
      fogFar: 1100,
      halo: 0x2ff3ff,
    },
  },
  {
    id: 'helix-run',
    name: 'Helix Run',
    world: 'Data Spires',
    blurb: 'An elevated causeway rolling between towers of light.',
    radii: [320, 260, 360, 240, 330, 280, 220, 340, 270, 310],
    stretch: 1.1,
    rotate: 0.6,
    elevation: { amp: 16, waves: 3, phase: 0.4 },
    city: 1,
    theme: {
      primary: 0x4d8dff,
      secondary: 0xf2f6ff,
      sky: ['#00010a', '#040a2a', '#16307a'],
      fog: 0x060c28,
      fogNear: 150,
      fogFar: 1050,
      halo: 0x9fc0ff,
    },
  },
  {
    id: 'abyss-loop',
    name: 'Abyss Loop',
    world: 'Neon Abyss',
    blurb: 'A violet trench lit from below. Tight in the middle sector.',
    radii: [280, 320, 200, 300, 330, 190, 290, 340, 230, 300, 260, 210, 310],
    stretch: 1.2,
    rotate: 1.4,
    elevation: { amp: 8, waves: 2, phase: 1.2 },
    city: 0.8,
    theme: {
      primary: 0xff2bd6,
      secondary: 0x8b5cff,
      sky: ['#05000a', '#180530', '#4a0f5e'],
      fog: 0x14041f,
      fogNear: 140,
      fogFar: 950,
      halo: 0xff4fe0,
    },
  },
  {
    id: 'solar-rift',
    name: 'Solar Rift',
    world: 'Sunforge',
    blurb: 'Molten gold over a black desert. Long straights reward boost.',
    radii: [360, 380, 230, 250, 370, 390, 240, 260],
    stretch: 1.3,
    rotate: 2.3,
    elevation: { amp: 10, waves: 2, phase: 2.6 },
    city: 0.55,
    theme: {
      primary: 0xffa31a,
      secondary: 0xffe066,
      sky: ['#050100', '#1c0802', '#5a2206'],
      fog: 0x1a0803,
      fogNear: 170,
      fogFar: 1150,
      halo: 0xffc04d,
    },
  },
  {
    id: 'cryo-lattice',
    name: 'Cryo Lattice',
    world: 'Frost Array',
    blurb: 'Crystal-white light and a technical run of sweepers.',
    radii: [290, 230, 310, 250, 320, 220, 300, 260, 330, 240, 280, 250, 310, 230],
    stretch: 1.15,
    rotate: 3.4,
    elevation: { amp: 12, waves: 4, phase: 0.9 },
    city: 0.9,
    theme: {
      primary: 0x9ff7ff,
      secondary: 0xffffff,
      sky: ['#000308', '#06161f', '#1d4a5c'],
      fog: 0x0a1c26,
      fogNear: 150,
      fogFar: 1000,
      halo: 0xd8fbff,
    },
  },
  {
    id: 'crimson-core',
    name: 'Crimson Core',
    world: 'The Core',
    blurb: 'The season finale. Steep, narrow and unforgiving.',
    radii: [300, 200, 330, 210, 290, 340, 190, 310, 220, 320, 260, 200],
    stretch: 1.2,
    rotate: 4.5,
    elevation: { amp: 22, waves: 4, phase: 0 },
    city: 1,
    theme: {
      primary: 0xff2a3c,
      secondary: 0xff9a2a,
      sky: ['#050000', '#1c0206', '#520a12'],
      fog: 0x1c0306,
      fogNear: 140,
      fogFar: 980,
      halo: 0xff3b4a,
    },
  },
];

export const trackById = (id: string): TrackDef => TRACKS.find((t) => t.id === id) ?? TRACKS[0];
