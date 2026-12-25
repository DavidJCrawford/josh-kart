import * as THREE from 'three';
import type { Track } from './track';
import type { Colliders } from './collision';
import { sdf, type Masks } from './masks';
import type { V2 } from './site';

const CONE_R = 0.36;
const HIT_R = 1.1 + CONE_R;
const G = 22;
/** cones stand this far beyond the edge of the route, this far apart (closer than a car is wide) */
const SET_BACK = 2.6;
const GAP = 1.75;

/**
 * Where cones go: every opening off the lap. Walks both edges of the route; tarmac that carries on
 * past the edge, and is not itself another part of the lap, is a side road, car park or driveway.
 */
export function closedRoads(track: Track, masks: Masks, colliders: Colliders): V2[] {
  const out: V2[] = [];
  const open = (x: number, z: number) => sdf(masks.ground, 0, x, z) > 0.25;
  // clear of every pass of the route, not just the one being walked
  const onLap = (x: number, z: number) => track.samples.some(s => { const r = s.halfWidth + SET_BACK - 0.35; return (s.x - x) ** 2 + (s.z - z) ** 2 < r * r; });
  const put = (x: number, z: number) => {
    if (!open(x, z) || onLap(x, z) || colliders.blocked(x, z, CONE_R + 0.1)) return;
    if (out.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < GAP * GAP * 0.92)) return;
    out.push({ x, z });
  };
  for (const side of [-1, 1]) for (let i = TURNING; i < track.count - TURNING; i++) for (const t of [0, 0.5]) {
    const a = track.samples[i], b = track.samples[i + 1], off = (a.halfWidth + SET_BACK) * side;
    put(a.x + (b.x - a.x) * t - a.tz * off, a.z + (b.z - a.z) * t + a.tx * off);
  }
  return out;
}
/** the head of Maia Place stays open, both ends of the lap are there */
const TURNING = 26;

/** Orange cones closing off every road that is not part of the lap. They go flying when hit and stand up again next race. */
export class Cones {
  readonly mesh: THREE.InstancedMesh;
  private n: number;
  private home: Float32Array;
  private p: Float32Array; // x y z
  private v: Float32Array; // vx vy vz
  private axis: Float32Array; // tilt axis x z
  private tilt: Float32Array; // current tilt angle
  private spin: Float32Array; // tilt speed
  private yaw: Float32Array;
  private state: Uint8Array; // 0 standing, 1 flying, 2 down
  private grid = new Map<number, number[]>();
  private moving = new Set<number>();
  private dirty = false;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private s = new THREE.Vector3(1, 1, 1); private t = new THREE.Vector3(); private ax = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(track: Track, masks: Masks, colliders: Colliders) {
    const spots = closedRoads(track, masks, colliders).flatMap(c => [c.x, c.z]);
    this.n = spots.length / 2;
    this.home = new Float32Array(spots);
    this.p = new Float32Array(this.n * 3);
    this.v = new Float32Array(this.n * 3);
    this.axis = new Float32Array(this.n * 2);
    this.tilt = new Float32Array(this.n);
    this.spin = new Float32Array(this.n);
    this.yaw = new Float32Array(this.n);
    this.state = new Uint8Array(this.n);

    // cone: orange body with a white band, on a dark square base
    const cone = new THREE.ConeGeometry(0.27, 1.02, 12, 6, true);
    cone.translate(0, 0.56, 0);
    const base = new THREE.BoxGeometry(0.66, 0.07, 0.66);
    base.translate(0, 0.035, 0);
    const geo = mergeGeos([base.toNonIndexed(), cone.toNonIndexed()]);
    const pos = geo.getAttribute('position');
    const cols: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0.08) cols.push(0.85, 0.22, 0.02);
      else if (y > 0.50 && y < 0.84) cols.push(1, 1, 1);
      else cols.push(1, 0.3, 0.02);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, emissive: 0x3a0f00 }), Math.max(1, this.n));
    this.mesh.count = this.n;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.reset();
  }

  get count() { return this.n; }

  reset() {
    this.grid.clear();
    this.moving.clear();
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3] = this.home[i * 2]; this.p[i * 3 + 1] = 0; this.p[i * 3 + 2] = this.home[i * 2 + 1];
      this.v.fill(0, i * 3, i * 3 + 3);
      this.tilt[i] = 0; this.spin[i] = 0; this.state[i] = 0;
      this.yaw[i] = (i * 2.399) % (Math.PI * 2);
      this.addToGrid(i);
      this.write(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private key(x: number, z: number) { return (Math.floor(x / 6) + 1000) * 4096 + (Math.floor(z / 6) + 1000); }
  private addToGrid(i: number) {
    const k = this.key(this.p[i * 3], this.p[i * 3 + 2]);
    let a = this.grid.get(k);
    if (!a) this.grid.set(k, (a = []));
    a.push(i);
  }
  /** Check the kart against nearby cones; returns how many were hit. */
  collide(kart: { x: number; z: number; vx: number; vz: number }) {
    let hits = 0;
    const cx = Math.floor(kart.x / 6), cz = Math.floor(kart.z / 6);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
      const a = this.grid.get((gx + 1000) * 4096 + (gz + 1000));
      if (!a) continue;
      for (let j = a.length - 1; j >= 0; j--) {
        const i = a[j];
        const dx = this.p[i * 3] - kart.x, dz = this.p[i * 3 + 2] - kart.z;
        const d = Math.hypot(dx, dz);
        if (d > HIT_R || d < 1e-4) continue;
        const sp = Math.hypot(kart.vx, kart.vz);
        if (sp < 1.5 && this.state[i] === 2) continue;
        a.splice(j, 1);
        const nx = dx / d, nz = dz / d;
        const k = 0.75 + ((i * 7) % 5) * 0.08;
        this.v[i * 3] = kart.vx * k + nx * (2 + sp * 0.25);
        this.v[i * 3 + 2] = kart.vz * k + nz * (2 + sp * 0.25);
        this.v[i * 3 + 1] = 2.5 + sp * 0.16;
        this.axis[i * 2] = nz; this.axis[i * 2 + 1] = -nx; // tip over away from the kart
        this.spin[i] = 6 + sp * 0.4;
        this.state[i] = 1;
        this.moving.add(i);
        hits++;
      }
    }
    return hits;
  }

  update(dt: number) {
    if (!this.moving.size) {
      if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; }
      return;
    }
    for (const i of this.moving) {
      const b = i * 3;
      this.v[b + 1] -= G * dt;
      this.p[b] += this.v[b] * dt; this.p[b + 1] += this.v[b + 1] * dt; this.p[b + 2] += this.v[b + 2] * dt;
      this.tilt[i] += this.spin[i] * dt;
      if (this.p[b + 1] <= 0) {
        this.p[b + 1] = 0;
        this.v[b + 1] = Math.abs(this.v[b + 1]) > 2 ? -this.v[b + 1] * 0.3 : 0;
        this.v[b] *= 0.55; this.v[b + 2] *= 0.55;
        this.spin[i] *= 0.5;
        if (Math.hypot(this.v[b], this.v[b + 2]) < 0.4 && this.v[b + 1] === 0) {
          // settle lying on its side
          this.tilt[i] = Math.PI / 2;
          this.v.fill(0, b, b + 3);
          this.state[i] = 2;
          this.moving.delete(i);
          this.addToGrid(i);
        }
      }
      this.write(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private write(i: number) {
    const b = i * 3;
    this.q.setFromAxisAngle(this.up, this.yaw[i]);
    if (this.tilt[i] !== 0) {
      this.ax.set(this.axis[i * 2], 0, this.axis[i * 2 + 1]).normalize();
      this.q2.setFromAxisAngle(this.ax, this.tilt[i]);
      this.q.premultiply(this.q2);
    }
    const lying = this.state[i] === 2 ? 0.3 : 0;
    this.m.compose(this.t.set(this.p[b], this.p[b + 1] + lying, this.p[b + 2]), this.q, this.s);
    this.mesh.setMatrixAt(i, this.m);
    this.dirty = true;
  }
}

function mergeGeos(geos: THREE.BufferGeometry[]) {
  const pos: number[] = [];
  for (const g of geos) pos.push(...(g.getAttribute('position').array as Float32Array));
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return out;
}
