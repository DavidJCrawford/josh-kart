import * as THREE from 'three';
import type { Masks } from '../game/masks';
import { sdf } from '../game/masks';

/** Locked third-person chase camera: always behind the car, widening and dropping back with speed. */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private yaw = 0; private dist = 7.2; private shake = 0; private intro = 0; private roll = 0;
  private look = new THREE.Vector3(); private pos = new THREE.Vector3(); private t = 0;
  baseFov = 58;
  constructor(aspect: number, private masks: Masks) { this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.3, 3200); this.resize(aspect); }
  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }
  snap(heading: number) { this.yaw = heading; this.dist = 7.2; this.shake = 0; this.roll = 0; }
  startIntro() { this.intro = 1; }
  bump(v: number) { this.shake = Math.min(1, this.shake + v * 0.035); }

  follow(x: number, z: number, heading: number, vx: number, vz: number, speed: number, steer: number, boost: boolean, dt: number) {
    this.t += dt;
    // aim between where the nose points and where the car is really going, so slides read clearly
    let want = heading;
    if (speed > 5 && vx * Math.cos(heading) + vz * Math.sin(heading) > 0) { const v = Math.atan2(vz, vx); want = heading + Math.atan2(Math.sin(v - heading), Math.cos(v - heading)) * 0.45; }
    const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += d * (1 - Math.exp(-dt * (5.2 + speed * 0.06)));
    const k = Math.min(1, speed / 42), e = 1 - Math.exp(-dt * 4);
    this.dist += (6.9 + k * 1.5 + (boost ? 0.7 : 0) - this.dist) * e;
    this.roll += (steer * k * 0.028 - this.roll) * e;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 2.4);
    const it = this.intro * this.intro * (3 - 2 * this.intro);
    const yaw = this.yaw + it * 2.5, dist = this.dist + it * 3.5, h = 2.95 + k * 0.25 + it * 1.6;
    const cx = Math.cos(yaw), cz = Math.sin(yaw);
    // never put the camera inside a building
    let D = dist; for (let q = 2; q <= dist; q += 0.6) if (sdf(this.masks.ground, 2, x - cx * q, z - cz * q) > -0.5) { D = Math.max(2.4, q - 0.8); break; }
    this.pos.set(x - cx * D, h + (dist - D) * 0.35, z - cz * D);
    if (this.shake > 0.002) { const s = this.shake * 0.35; this.pos.x += Math.sin(this.t * 61) * s; this.pos.y += Math.sin(this.t * 83 + 1) * s; this.pos.z += Math.cos(this.t * 71) * s; this.shake *= Math.exp(-dt * 7); }
    this.camera.position.copy(this.pos);
    this.look.set(x + cx * 5.5 * (1 - it), 1.25, z + cz * 5.5 * (1 - it));
    this.camera.up.set(-cz * Math.sin(this.roll), Math.cos(this.roll), cx * Math.sin(this.roll));
    this.camera.lookAt(this.look);
    const fov = this.baseFov + k * k * 13 + (boost ? 5 : 0);
    if (Math.abs(fov - this.camera.fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * e; this.camera.updateProjectionMatrix(); }
  }

  /** Title screen: a slow drift at the end of Maia Place, with the kart on the grid. */
  title(time: number) {
    const s = Math.sin(time * 0.07);
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(-270.6 + s * 1.6, 2.5 + 0.25 * Math.sin(time * 0.13), -131.5 + s * 2.4);
    this.look.set(-285, 2.5, -139.5); this.camera.lookAt(this.look);
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
  }
}
