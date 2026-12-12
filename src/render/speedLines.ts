import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  LineBasicMaterial,
  LineSegments,
  type Camera,
} from 'three';
import { mulberry32 } from '../core/math';

/** Streaks attached to the camera that rush past when boosting. */
export class SpeedLines {
  private lines: { x: number; y: number; z: number }[] = [];
  private arr: Float32Array;
  private geo = new BufferGeometry();
  private mat = new LineBasicMaterial({
    color: 0xbff8ff,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });

  constructor(camera: Camera, count = 70) {
    const rand = mulberry32(7);
    for (let i = 0; i < count; i++) {
      let x: number, y: number;
      do {
        x = (rand() - 0.5) * 34;
        y = (rand() - 0.5) * 20;
      } while (Math.abs(x) < 5 && Math.abs(y) < 3.5);
      this.lines.push({ x, y, z: -5 - rand() * 80 });
    }
    this.arr = new Float32Array(count * 6);
    this.geo.setAttribute('position', new BufferAttribute(this.arr, 3));
    const seg = new LineSegments(this.geo, this.mat);
    seg.frustumCulled = false;
    camera.add(seg);
  }

  update(dt: number, speed: number, intensity: number): void {
    this.mat.opacity = intensity * 0.6;
    if (intensity < 0.01) return;
    const move = (Math.max(0, speed) * 1.6 + 20) * dt;
    const len = 3 + intensity * 7;
    this.lines.forEach((s, i) => {
      s.z += move;
      if (s.z > -2) s.z -= 82;
      const o = i * 6;
      this.arr[o] = s.x;
      this.arr[o + 1] = s.y;
      this.arr[o + 2] = s.z;
      this.arr[o + 3] = s.x;
      this.arr[o + 4] = s.y;
      this.arr[o + 5] = s.z - len;
    });
    this.geo.attributes.position.needsUpdate = true;
  }
}
