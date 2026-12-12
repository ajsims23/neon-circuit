import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from 'three';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export interface DrawnTexture extends CanvasTexture {
  redraw(): void;
}

/** Builds a texture from a 2D canvas drawing; `redraw` repaints it (e.g. once web fonts load). */
export function drawnTexture(w: number, h: number, draw: Draw, anisotropy = 8): DrawnTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new CanvasTexture(c) as DrawnTexture;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.redraw = () => {
    g.clearRect(0, 0, w, h);
    draw(g, w, h);
    t.needsUpdate = true;
  };
  return t;
}

export const skyTexture = () =>
  drawnTexture(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#030010');
    gr.addColorStop(0.3, '#160438');
    gr.addColorStop(0.46, '#5a1478');
    gr.addColorStop(0.5, '#ff4fa8');
    gr.addColorStop(0.52, '#2a0a4a');
    gr.addColorStop(1, '#0b0220');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });

export const sunTexture = () =>
  drawnTexture(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#fff27a');
    gr.addColorStop(0.5, '#ff9a3c');
    gr.addColorStop(1, '#ff2b8a');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 8; i++) g.fillRect(0, h * 0.55 + i * 24 + i * i * 0.8, w, 2 + i * 1.6);
    g.globalCompositeOperation = 'source-over';
  });

export function roadTexture(rand: () => number) {
  const t = drawnTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#160f2a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(${(150 + rand() * 100) | 0},120,255,${rand() * 0.08})`;
      g.fillRect(rand() * w, rand() * h, 2, 2);
    }
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fillRect(w / 2 - 3, 0, 6, h * 0.5);
    g.fillStyle = 'rgba(255,255,255,.22)';
    g.fillRect(w / 3 - 1, 0, 3, h * 0.3);
    g.fillRect((w * 2) / 3 - 1, 0, 3, h * 0.3);
    g.fillStyle = '#29f0ff';
    g.fillRect(4, 0, 5, h);
    g.fillStyle = '#ff2bd6';
    g.fillRect(w - 9, 0, 5, h);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export function checkerTexture() {
  const t = drawnTexture(128, 32, (g) => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 16; x++) {
        g.fillStyle = (x + y) % 2 ? '#0b0220' : '#f4ecff';
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  });
  t.magFilter = NearestFilter;
  return t;
}

export const bannerTexture = () =>
  drawnTexture(512, 96, (g, w, h) => {
    g.fillStyle = '#0b0220';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#29f0ff';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.font = '900 50px Orbitron, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ff2bd6';
    g.fillText('NEON CIRCUIT', w / 2, h / 2 + 3);
  });

export const windowTexture = (rand: () => number) =>
  drawnTexture(64, 128, (g, w, h) => {
    g.fillStyle = '#0a0618';
    g.fillRect(0, 0, w, h);
    const cols = ['#29f0ff', '#ff2bd6', '#ffd400', '#ffffff', '#7a5cff'];
    for (let y = 4; y < h - 4; y += 8)
      for (let x = 4; x < w - 4; x += 10) {
        if (rand() < 0.38) {
          g.globalAlpha = 0.5 + rand() * 0.5;
          g.fillStyle = cols[(rand() * cols.length) | 0];
          g.fillRect(x, y, 6, 4);
        }
      }
    g.globalAlpha = 1;
    g.fillStyle = '#ff2bd6';
    g.fillRect(0, 0, w, 2);
  });
