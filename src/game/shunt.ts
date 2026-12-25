import type { Colliders } from './collision';
import { boxAt, circleBox } from './collision';
import { KART_RADIUS, type Kart } from './physics';

/**
 * Shunting: any other car, moving or parked, slides, spins and rocks when it is hit, and can knock into the next one.
 * Deliberately arcade: nothing flips or breaks, and light cars and heavy cars are not far apart.
 */
export interface Body {
  x: number; z: number; h: number;      // where it is and which way it points
  vx: number; vz: number; w: number;    // sliding and spinning
  hl: number; mass: number;
  loose: boolean;                       // sliding under its own momentum right now
  y: number; vy: number;                // a small hop
  lean: number; leanV: number; dip: number; dipV: number; // rocking on its springs
}
export const body = (x: number, z: number, h: number, hl: number, mass: number): Body => ({ x, z, h, vx: 0, vz: 0, w: 0, hl, mass, loose: false, y: 0, vy: 0, lean: 0, leanV: 0, dip: 0, dipV: 0 });
export const settle = (b: Body) => { b.vx = b.vz = b.w = b.y = b.vy = b.lean = b.leanV = b.dip = b.dipV = 0; b.loose = false; };

export const SHUNT = {
  bounce: 0.3, punch: 1.15, aside: 0.42, topKick: 28,
  slide: 7, slideDrag: 0.25,            // how quickly tyres stop a sideways car, m/s² and per second
  spin: 0.6, topSpin: 4.2, spinDrag: 2.6, spinDamp: 0.9,
  knock: 2,                             // traffic shrugs off touches gentler than this, m/s
};
/** a car in traffic: it has a speed along its lane, and knows whether it is still in it */
export interface Driver extends Body { v: number; mode: 'lane' | 'knocked' | 'returning' }
export interface ParkedCar extends Body { home: [number, number, number]; moved: boolean; cell: number }

const R = 0.95, CELL = 8;
const cellOf = (x: number, z: number) => (Math.floor(x / CELL) + 1000) * 4096 + Math.floor(z / CELL) + 1000;
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export class Shunt {
  private grid = new Map<number, ParkedCar[]>();
  private awake = new Set<Body>();
  private strayed = new Set<ParkedCar>();
  /** hardest knock between other cars since last asked, for the sound */
  private crunch = 0;

  constructor(private statics: Colliders, parked: ParkedCar[], private traffic: Driver[]) {
    for (const p of parked) this.file(p, true);
  }
  private file(p: ParkedCar, fresh = false) {
    const k = cellOf(p.x, p.z); if (!fresh && k === p.cell) return;
    if (!fresh) { const a = this.grid.get(p.cell); if (a) a.splice(a.indexOf(p), 1); }
    p.cell = k; const a = this.grid.get(k); if (a) a.push(p); else this.grid.set(k, [p]);
  }
  private near(x: number, z: number, f: (p: ParkedCar) => void) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = this.grid.get(cellOf(x + i * CELL, z + j * CELL)); if (a) for (const p of [...a]) f(p); }
  }
  reset() {
    for (const p of this.strayed) { settle(p); [p.x, p.z, p.h] = p.home; p.moved = true; this.file(p); }
    this.strayed.clear(); this.awake.clear(); this.crunch = 0;
  }
  get moving(): Iterable<Body> { return this.awake; }
  takeCrunch() { const c = this.crunch; this.crunch = 0; return c; }

  private isDriver(b: Body): b is Driver { return 'mode' in b; }
  private velocity(b: Body): [number, number] { return this.isDriver(b) && b.mode !== 'knocked' ? [Math.cos(b.h) * b.v, Math.sin(b.h) * b.v] : [b.vx, b.vz]; }
  private wake(b: Body) {
    if (b.loose) return;
    [b.vx, b.vz] = this.velocity(b); b.loose = true; this.awake.add(b);
    if (this.isDriver(b)) { b.mode = 'knocked'; b.v = 0; } else this.strayed.add(b as ParkedCar);
  }
  /** Change a car's velocity by (dx, dz), applied at an offset (ox, oz) from its middle. */
  private kick(b: Body, dx: number, dz: number, ox: number, oz: number, spin = 1) {
    this.wake(b);
    const d = Math.hypot(dx, dz), k = d > SHUNT.topKick ? SHUNT.topKick / d : 1; dx *= k; dz *= k;
    b.vx += dx; b.vz += dz;
    b.w = clamp(b.w + ((ox * dz - oz * dx) / ((b.hl * b.hl * 4 + 3.2) / 12)) * SHUNT.spin * spin, SHUNT.topSpin);
    const c = Math.cos(b.h), s = Math.sin(b.h);
    b.leanV += clamp((-dx * s + dz * c) * 0.11, 1.3); b.dipV += clamp((dx * c + dz * s) * 0.05, 0.6);
    if (d > 6 && b.y === 0) b.vy = Math.max(b.vy, Math.min(2.4, d * 0.1));
  }

  /** The player against every other car. Returns the impact speed, and whether it was someone in traffic. */
  hitBy(kart: Kart): { speed: number; driver: boolean } {
    const out = { speed: 0, driver: false };
    const test = (b: Body) => {
      if (Math.abs(b.x - kart.x) > 6 || Math.abs(b.z - kart.z) > 6 || b.y > 0.9) return;
      const h = circleBox(kart, KART_RADIUS, boxAt(b.x, b.z, b.hl, 0.9, b.h)); if (!h) return;
      const [bvx, bvz] = this.velocity(b), vn = (kart.vx - bvx) * h.nx + (kart.vz - bvz) * h.nz, driver = this.isDriver(b);
      if (driver && b.mode !== 'knocked' && vn > -SHUNT.knock) { // a touch: the driver carries on
        kart.x += h.nx * h.depth; kart.z += h.nz * h.depth;
        if (vn < 0) { kart.vx -= vn * 1.25 * h.nx; kart.vz -= vn * 1.25 * h.nz; }
        return;
      }
      const mk = kart.vehicle.mass;
      if (vn < 0) {
        const sp = kart.speed || 1, ux = kart.vx / sp, uz = kart.vz / sp;
        const j = (-(1 + SHUNT.bounce) * vn) / (1 / mk + 1 / b.mass), dv = (j / b.mass) * SHUNT.punch;
        kart.vx += (h.nx * j) / mk; kart.vz += (h.nz * j) / mk;
        this.kick(b, -h.nx * dv, -h.nz * dv, kart.x - h.nx * KART_RADIUS - b.x, kart.z - h.nz * KART_RADIUS - b.z);
        // a square hit also throws it to one side, out of the player's way
        if (dv > 1.5) {
          const across = ux * (b.z - kart.z) - uz * (b.x - kart.x), side = across > 0.05 ? 1 : -1, a = dv * SHUNT.aside * Math.abs(h.nx * ux + h.nz * uz) * side;
          this.kick(b, -uz * a, ux * a, ux * b.hl * 0.35, uz * b.hl * 0.35);
        }
        if (-vn > 10) { kart.drifting = false; kart.driftTime = 0; }
        if (-vn > out.speed) { out.speed = -vn; out.driver = driver; }
      }
      const share = b.loose ? 0.5 : 1;
      kart.x += h.nx * h.depth * share; kart.z += h.nz * h.depth * share; b.x -= h.nx * h.depth * (1 - share); b.z -= h.nz * h.depth * (1 - share);
    };
    for (const c of this.traffic) test(c);
    this.near(kart.x, kart.z, test);
    return out;
  }

  /** An energy ball going past or bursting: throw every car close by outwards. */
  blast(x: number, z: number, reach: number, power: number) {
    const push = (b: Body) => {
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d > reach + 1 || b.y > 0.5) return;
      const f = (power * (1.2 - d / (reach + 1))) / b.mass, u = d > 0.1 ? 1 / d : 0;
      this.kick(b, dx * u * f, dz * u * f, -dx * 0.3, dz * 0.3); b.vy = Math.max(b.vy, 2.2);
    };
    for (const c of this.traffic) push(c);
    this.near(x, z, push);
  }

  /** Two cars touching: each is a pair of circles, nose and tail. */
  private pair(a: Body, b: Body) {
    if (Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6) return;
    let depth = 0, nx = 0, nz = 0, px = 0, pz = 0;
    const ac = Math.cos(a.h) * (a.hl - R), as = Math.sin(a.h) * (a.hl - R), bc = Math.cos(b.h) * (b.hl - R), bs = Math.sin(b.h) * (b.hl - R);
    for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) {
      const ax = a.x + ac * i, az = a.z + as * i, dx = ax - b.x - bc * k, dz = az - b.z - bs * k, d = Math.hypot(dx, dz);
      if (d < 2 * R && d > 1e-6 && 2 * R - d > depth) { depth = 2 * R - d; nx = dx / d; nz = dz / d; px = ax - nx * R; pz = az - nz * R; }
    }
    if (!depth) return;
    const [avx, avz] = this.velocity(a), [bvx, bvz] = this.velocity(b), vn = (avx - bvx) * nx + (avz - bvz) * nz;
    // parked and driving cars hold their ground against a gentle touch
    const fixA = !a.loose && vn > -2.5, fixB = !b.loose && vn > (this.isDriver(b) ? -2.5 : -0.8);
    if (fixA && fixB) return;
    if (vn < 0) {
      const ia = fixA ? 0 : 1 / a.mass, ib = fixB ? 0 : 1 / b.mass, j = (-(1 + SHUNT.bounce) * vn) / (ia + ib);
      if (!fixA) this.kick(a, nx * j * ia, nz * j * ia, px - a.x, pz - a.z, 0.8);
      if (!fixB) this.kick(b, -nx * j * ib, -nz * j * ib, px - b.x, pz - b.z, 0.8);
      this.crunch = Math.max(this.crunch, -vn);
    }
    const s = fixA ? 0 : fixB ? 1 : 0.5;
    a.x += nx * depth * s; a.z += nz * depth * s; b.x -= nx * depth * (1 - s); b.z -= nz * depth * (1 - s);
  }

  step(dt: number) {
    if (!this.awake.size && !this.strayed.size) return;
    // someone driving into a car that was knocked onto the road pushes it along
    for (const c of this.traffic) if (!c.loose) for (const p of this.strayed) {
      if (p.loose || Math.abs(p.x - c.x) > 6 || Math.abs(p.z - c.z) > 6) continue;
      if (circleBox({ x: c.x + Math.cos(c.h) * (c.hl - R), z: c.z + Math.sin(c.h) * (c.hl - R) }, R, boxAt(p.x, p.z, p.hl, 0.9, p.h))) { this.wake(p); }
    }
    for (const b of [...this.awake]) {
      const sp = Math.hypot(b.vx, b.vz), keep = sp > 0 ? Math.max(0, sp - (SHUNT.slide + SHUNT.slideDrag * sp) * dt) / sp : 0;
      b.vx *= keep; b.vz *= keep;
      b.w = Math.sign(b.w) * Math.max(0, Math.abs(b.w) - (SHUNT.spinDrag + SHUNT.spinDamp * Math.abs(b.w)) * dt);
      b.x += b.vx * dt; b.z += b.vz * dt; b.h += b.w * dt;
      b.vy -= 18 * dt; b.y += b.vy * dt; if (b.y <= 0) { b.y = 0; b.vy = 0; }
      b.leanV += (-95 * b.lean - 8 * b.leanV) * dt; b.lean = clamp(b.lean + b.leanV * dt, 0.1);
      b.dipV += (-95 * b.dip - 8 * b.dipV) * dt; b.dip = clamp(b.dip + b.dipV * dt, 0.05);
      // walls, trees and fences
      for (const end of [-1, 1]) {
        const ox = Math.cos(b.h) * (b.hl - R) * end, oz = Math.sin(b.h) * (b.hl - R) * end, p = { x: b.x + ox, z: b.z + oz };
        const wall = this.statics.resolve(p, R, false);
        if (wall) {
          b.x = p.x - ox; b.z = p.z - oz;
          const vn = b.vx * wall.nx + b.vz * wall.nz;
          if (vn < 0) { const j = -vn * (1 + SHUNT.bounce); this.kick(b, wall.nx * j, wall.nz * j, ox, oz, 0.5); b.vx *= 0.92; b.vz *= 0.92; this.crunch = Math.max(this.crunch, -vn); }
        }
      }
      for (const c of this.traffic) if (c !== b && (!c.loose || !this.isDriver(b) || this.traffic.indexOf(b) < this.traffic.indexOf(c))) this.pair(b, c);
      this.near(b.x, b.z, p => { if (p !== b && !(p.loose && !this.isDriver(b) && p.home[0] < (b as ParkedCar).home[0])) this.pair(b, p); });
      if (!this.isDriver(b)) { const p = b as ParkedCar; p.moved = true; this.file(p); }
      if (Math.hypot(b.vx, b.vz) < 0.06 && Math.abs(b.w) < 0.03 && b.y === 0 && Math.abs(b.lean) + Math.abs(b.leanV) * 0.1 < 0.004) { settle(b); this.awake.delete(b); }
    }
  }
}
