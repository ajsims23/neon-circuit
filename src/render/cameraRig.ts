import { type PerspectiveCamera, Vector3 } from 'three';
import { damp, wrapAngle } from '../core/math';

/** Chase camera with speed-based FOV, impact shake and an orbit mode for menus. */
export class CameraRig {
  private heading = 0;
  private orbitAngle = 0;
  private shake = 0;
  private roll = 0;
  private target = new Vector3();

  constructor(private camera: PerspectiveCamera) {}

  get baseFov(): number {
    return this.camera.aspect < 1 ? 80 : 64;
  }

  snap(heading: number): void {
    this.heading = heading;
  }

  addShake(amount: number): void {
    this.shake = Math.min(0.6, this.shake + amount);
  }

  chase(dt: number, pos: Vector3, heading: number, speed: number, boost: number, steer = 0): void {
    const cam = this.camera;
    this.heading += wrapAngle(heading - this.heading) * Math.min(1, dt * 6);
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const back = 7.2 + Math.max(0, speed) * 0.02;
    this.target.set(pos.x - fx * back, pos.y + 3, pos.z - fz * back);
    cam.position.lerp(this.target, damp(18, dt));
    if (this.shake > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 2);
    }
    cam.lookAt(pos.x + fx * 8, pos.y + 1.2, pos.z + fz * 8);
    this.roll +=
      (steer * 0.035 * Math.min(1, Math.abs(speed) / 50) - this.roll) * Math.min(1, dt * 5);
    cam.rotateZ(this.roll);
    const fov = this.baseFov + Math.min(1, Math.max(0, speed) / 95) * 12 + boost * 8;
    this.setFov(fov, dt);
  }

  orbit(dt: number, pos: Vector3): void {
    this.orbitAngle += dt * 0.25;
    const cam = this.camera;
    cam.position.set(
      pos.x + Math.sin(this.orbitAngle) * 13,
      pos.y + 4.2,
      pos.z + Math.cos(this.orbitAngle) * 13,
    );
    cam.lookAt(pos.x, pos.y + 1, pos.z);
    this.setFov(this.baseFov, dt);
  }

  private setFov(fov: number, dt: number): void {
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
  }
}
