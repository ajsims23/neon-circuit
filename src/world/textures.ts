import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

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

const repeat = <T extends Texture>(t: T): T => {
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
};

export const css = (c: number) => '#' + c.toString(16).padStart(6, '0');

export const skyTexture = (stops: [string, string, string]) =>
  drawnTexture(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, stops[0]);
    gr.addColorStop(0.3, stops[0]);
    gr.addColorStop(0.47, stops[1]);
    gr.addColorStop(0.5, stops[2]);
    gr.addColorStop(0.53, stops[1]);
    gr.addColorStop(1, '#000000');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });

/** Emissive road: dark tarmac with white lane dashes; edge lights come from separate strips. */
export const roadEmissive = () =>
  repeat(
    drawnTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.fillRect(w / 2 - 2, 0, 4, h * 0.45);
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.fillRect(w / 3 - 1, 0, 2, h * 0.25);
      g.fillRect((w * 2) / 3 - 1, 0, 2, h * 0.25);
      g.fillStyle = 'rgba(255,255,255,.12)';
      for (let y = 0; y < h; y += 32) g.fillRect(8, y, w - 16, 1);
    }),
  );

/** Subtle roughness variation so reflections on the road break up like wet asphalt. */
export const roadRoughness = (rand: () => number) =>
  repeat(
    drawnTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#6a6a6a';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = (60 + rand() * 120) | 0;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 3);
      }
      for (let i = 0; i < 14; i++) {
        g.fillStyle = 'rgba(20,20,20,.5)';
        g.beginPath();
        g.ellipse(rand() * w, rand() * h, 10 + rand() * 30, 4 + rand() * 12, rand() * 3, 0, 7);
        g.fill();
      }
    }),
  );

/** Chevrons that scroll along the road for a sense of energy flow. */
export const chevronTexture = () =>
  repeat(
    drawnTexture(128, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#fff';
      g.lineWidth = 6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(w * 0.25, h * 0.62);
      g.lineTo(w * 0.5, h * 0.42);
      g.lineTo(w * 0.75, h * 0.62);
      g.stroke();
    }),
  );

/**
 * Barrier energy field. Wall ribbons map u to height and v to distance along the track,
 * so the gradient runs along canvas x (bright at the base) and the markers along canvas y.
 */
export const wallTexture = () =>
  repeat(
    drawnTexture(128, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.95)');
      gr.addColorStop(0.3, 'rgba(255,255,255,.3)');
      gr.addColorStop(1, 'rgba(255,255,255,.05)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.3)';
      for (let x = 0; x < w; x += 10) g.fillRect(x, 0, 1, h);
      g.fillStyle = 'rgba(255,255,255,.8)';
      g.fillRect(0, 0, w, 3);
    }),
  );

/** Tron floor: black with thin glowing lines; emissive colour tints it per world. */
export const gridTexture = () =>
  repeat(
    drawnTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, 2);
      g.fillRect(0, 0, 2, h);
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.fillRect(0, h / 2, w, 1);
      g.fillRect(w / 2, 0, 1, h);
    }),
  );

/** Panel facade for monolith towers: glowing trim and a few lit bands. */
export const panelTexture = (rand: () => number) =>
  drawnTexture(128, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, 2);
    g.fillRect(0, 0, 2, h);
    g.fillRect(w - 2, 0, 2, h);
    for (let y = 14; y < h; y += 10 + ((rand() * 30) | 0)) {
      if (rand() < 0.45) {
        g.globalAlpha = 0.25 + rand() * 0.6;
        const x0 = 10 + rand() * 40;
        g.fillRect(x0, y, w - x0 - 10 - rand() * 30, 2);
      }
    }
    g.globalAlpha = 1;
  });

export const bannerTexture = (title: string, color: number) =>
  drawnTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = css(color);
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.font = '900 78px Orbitron, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillText(title.toUpperCase(), w / 2, h / 2 + 4);
  });

export const startLineTexture = () =>
  drawnTexture(256, 32, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < 32; x++)
      for (let y = 0; y < 4; y++) {
        if ((x + y) % 2) continue;
        g.fillStyle = '#fff';
        g.fillRect(x * 8, y * 8, 8, 8);
      }
  });

/** Vertical gradient used for the horizon glow band. */
export const horizonTexture = () =>
  drawnTexture(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.45, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.5, 'rgba(255,255,255,1)');
    gr.addColorStop(0.62, 'rgba(255,255,255,.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });

/** Soft round sprite for particles. */
export const dotTexture = () =>
  drawnTexture(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,.6)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
