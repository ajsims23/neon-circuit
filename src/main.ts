import './styles.css';
import { Game } from './game';

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const canvas = document.getElementById('scene') as HTMLCanvasElement;

if (!webglAvailable()) {
  const btn = document.getElementById('btn-start') as HTMLButtonElement;
  btn.textContent = 'WebGL not available';
  document.querySelector('.lede')!.textContent =
    'Your browser or device has 3D graphics turned off. Try a recent Chrome, Edge, Safari or Firefox.';
} else {
  new Game(canvas).run();
}
