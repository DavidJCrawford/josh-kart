import * as THREE from 'three';
import { PARKED } from '../game/layout';
import { SITE, pairs, seeded } from '../game/site';
import type { Kart } from '../game/physics';
import { body, settle, type Body, type Driver, type ParkedCar } from '../game/shunt';
import type { Track, TrackSample } from '../game/track';
import { everyday, HALF_LENGTH, KINDS, whole, type Kind } from '../cars/everyday';
import { carMaterial } from '../cars/material';

const PAINTS = [0xf4f5f5, 0xf4f5f5, 0xe9ebec, 0xb9bec3, 0x9aa1a8, 0x5d646b, 0x2b2f34, 0x1d2024, 0x23262b, 0x9c1f24, 0xc4302b, 0x24507f, 0x3d7ab0, 0x1f3a5c, 0x7d8f86, 0xb98d3e, 0x2f5f4a];
/** which kind of car a parking space gets, by share */
const MIX: [Kind, number][] = [['hatch', 0.3], ['suv', 0.3], ['sedan', 0.14], ['ute', 0.14], ['electric', 0.06], ['van', 0.06]];
const pick = (u: number) => { for (const [k, w] of MIX) { if (u < w) return k; u -= w; } return 'hatch' as Kind; };

/** how hard each kind is to shove; the player's car is 1 */
const MASS: Record<Kind, number> = { hatch: 0.9, sedan: 1, electric: 1.15, suv: 1.15, ute: 1.25, van: 1.3 };
const euler = new THREE.Euler();
/** where to draw a car, including any hop and rocking */
const poseOf = (b: Body, m: THREE.Matrix4) => m.makeRotationFromEuler(euler.set(b.lean, -b.h, b.dip, 'YXZ')).setPosition(b.x, b.y + Math.abs(b.lean) * 0.5, b.z);

/** parked cars throw shadows out to here, metres */
const SHADOWS = 95;

/**
 * The full car parks. Cars near the camera use the detailed model, the rest a light one with the same skin;
 * anything well behind is left out.
 */
interface Spot extends ParkedCar { m: THREE.Matrix4; c: THREE.Color }
export class Parked {
  readonly group = new THREE.Group();
  readonly cars: Spot[] = [];
  private sets: { list: Spot[]; near: THREE.InstancedMesh; mid: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];
  private lx = 1e9; private lz = 1e9; private la = 0; private sight: number;
  constructor(private nearDist: number, small: boolean) {
    this.sight = small ? 300 : 420;
    const r = seeded(31), by = new Map<Kind, Spot[]>();
    for (const [x, z, rot] of SITE.cars) {
      const k = pick(r()), h = rot - (r() < 0.5 ? Math.PI : 0) - (r() - 0.5) * 0.05, b = body(x, z, h, HALF_LENGTH[k], MASS[k]);
      if (!by.has(k)) by.set(k, []);
      const spot: Spot = { ...b, home: [x, z, h], moved: false, cell: 0, m: poseOf(b, new THREE.Matrix4()), c: new THREE.Color(k === 'van' && r() < 0.7 ? 0xf4f5f5 : PAINTS[Math.floor(r() * PAINTS.length)]) };
      by.get(k)!.push(spot); this.cars.push(spot);
    }
    for (const [x, z, h, k, colour] of PARKED) { // particular ones
      const b = body(x, z, h, HALF_LENGTH[k], MASS[k]), spot: Spot = { ...b, home: [x, z, h], moved: false, cell: 0, m: poseOf(b, new THREE.Matrix4()), c: new THREE.Color(colour) };
      if (!by.has(k)) by.set(k, []);
      by.get(k)!.push(spot); this.cars.push(spot);
    }
    for (const [kind, list] of by) {
      const hi = everyday(kind, small ? 512 : 1024, 1), mat = carMaterial({ skin: hi.skin.textures() });
      const mk = (g: THREE.BufferGeometry, shadow = true) => { const m = new THREE.InstancedMesh(g, mat, list.length); m.setColorAt(0, list[0].c); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; };
      const lo = whole(everyday(kind, 64, 0)).build(), speck = whole(everyday(kind, 64, 0), true).build();
      this.sets.push({ list, near: mk(whole(hi).build()), mid: mk(lo), far: mk(speck, false) });
    }
  }
  update(x: number, z: number, dx: number, dz: number, force = false) {
    const a = Math.atan2(dz, dx);
    for (const c of this.cars) if (c.moved) { poseOf(c, c.m); c.moved = false; force = true; }
    if (!force && Math.hypot(x - this.lx, z - this.lz) < 3 && Math.abs(Math.sin(a - this.la)) < 0.12) return;
    this.lx = x; this.lz = z; this.la = a;
    for (const s of this.sets) {
      const put = [s.near, s.mid, s.far], n = [0, 0, 0];
      for (const t of s.list) {
        const ox = t.x - x, oz = t.z - z, d = Math.hypot(ox, oz);
        if (d > this.sight || (d > 28 && ox * dx + oz * dz < d * 0.3 - 12)) continue;
        const i = d < this.nearDist ? 0 : d < SHADOWS ? 1 : 2; // too far off to see its shadow
        put[i].setMatrixAt(n[i], t.m); put[i].setColorAt(n[i]++, t.c);
      }
      put.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; });
    }
  }
}

/** the race lap with its Maia Place ends swapped for Borman Road, west to the edge of the map */
function trafficLap(track: Track): TrackSample[] {
  const S = track.samples, on = (i: number) => S[i].x > -256, a = S.findIndex((_, i) => on(i)); let b = S.length - 1; while (!on(b)) b--;
  const road = pairs(SITE.centre.bormanW).filter(p => p.x < -262).sort((p, q) => p.x - q.x), way = (pts: { x: number; z: number }[]) => {
    const o: TrackSample[] = [];
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), tx = (q.x - p.x) / l, tz = (q.z - p.z) / l; for (let d = 0; d < l; d += 1) o.push({ x: p.x + tx * d + tz * 3.3, z: p.z + tz * d - tx * 3.3, tx, tz, d: 0, halfWidth: 3.4, curv: 0 }); }
    return o;
  };
  return [...way(road), ...S.slice(a, b + 1), ...way([...road].reverse())];
}
interface Mover extends Driver {
  d: number; cruise: number; blocked: number; kind: number; slot: number; roll: number;
  rest: number;                       // time since it stopped sliding, then since it set off back to its lane
  ox: number; oz: number; oh: number; // what is left of the way back into the lane
}
/** A handful of slow cars doing the same lap, keeping left. They skip Maia Place: they come and go along Borman Road to the west. */
export class Traffic {
  readonly group = new THREE.Group();
  readonly cars: Mover[] = [];
  private fleet: { body: THREE.InstancedMesh; wheels: THREE.InstancedMesh; hubs: [number, number, number][]; r: number }[] = [];
  private lap: TrackSample[];
  constructor(track: Track, private n = 10, small = false) {
    this.lap = trafficLap(track);
    const r = seeded(8), used = KINDS.map(() => 0), tint: THREE.Color[][] = KINDS.map(() => []);
    for (let i = 0; i < n; i++) {
      const k = i % KINDS.length;
      tint[k].push(new THREE.Color([0x2f7fb8, 0xb9bec3, 0xe0862c, 0xf0f0ea, 0xa3262a, 0x24507f, 0xe0a52c, 0x3c4a3e, 0x6d757d, 0xf2f3f3, 0x23262b][i % 11]));
      this.cars.push({ ...body(0, 0, 0, HALF_LENGTH[KINDS[k]], MASS[KINDS[k]]), d: 0, v: 0, mode: 'lane', cruise: 8.5 + r() * 3.5, blocked: 0, kind: k, slot: used[k]++, roll: 0, rest: 0, ox: 0, oz: 0, oh: 0 });
    }
    KINDS.forEach((kind, k) => {
      const e = everyday(kind, small ? 512 : 1024, 1), mk = (g: THREE.BufferGeometry, m: THREE.Material, c: number) => { const q = new THREE.InstancedMesh(g, m, c); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; this.group.add(q); return q; };
      const body = mk(e.body.build(), carMaterial({ skin: e.skin.textures() }), used[k]), wheels = mk(e.wheel.build(), carMaterial({ skin: null }), used[k] * 4);
      tint[k].forEach((c, i) => body.setColorAt(i, c));
      this.fleet.push({ body, wheels, hubs: e.hubs, r: e.hubs[0][1] });
    });
    this.reset();
  }
  reset() { this.cars.forEach((c, i) => { c.d = 215 + (i * (this.len - 330)) / this.n; settle(c); c.v = c.cruise; c.mode = 'lane'; c.roll = c.rest = c.blocked = c.ox = c.oz = c.oh = 0; this.place(c); }); this.pose(); }
  private get len() { return this.lap.length - 1; }
  private clamp(i: number) { return Math.max(0, Math.min(this.len, Math.round(i))); }
  /** the spot in the left-hand lane at distance d round the lap */
  private lane(d: number) {
    const s = this.lap, i = Math.floor(d), t = d - i, a = s[this.clamp(i)], b = s[this.clamp(i + 1)];
    const hw = Math.min(a.halfWidth, 4.4), off = Math.min(2.1, hw * 0.5), tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
    return { x: a.x + (b.x - a.x) * t + tz * off, z: a.z + (b.z - a.z) * t - tx * off, h: Math.atan2(tz, tx) };
  }
  private place(c: Mover) { const l = this.lane(c.d); c.x = l.x + c.ox; c.z = l.z + c.oz; c.h = l.h + c.oh; }
  /** nearest point of its own stretch of the lap (the lap uses some roads twice) */
  private nearest(c: Mover, back: number, on: number) {
    let best = c.d, bd = 1e9;
    for (let d = Math.max(0, c.d - back); d < Math.min(this.len, c.d + on); d += 1) { const l = this.lane(d), q = (l.x - c.x) ** 2 + (l.z - c.z) ** 2; if (q < bd) { bd = q; best = d; } }
    return best;
  }
  /** After a shunt: steer back to the lane like a (slightly dazed) driver, then slot in. */
  private rejoin(c: Mover, dt: number) {
    c.rest += dt; c.d = this.nearest(c, 6, 10);
    const l = this.lane(c.d), away = Math.hypot(l.x - c.x, l.z - c.z), aim = this.lane(Math.min(this.len, c.d + 5 + away * 0.6));
    const turn = Math.atan2(Math.sin(Math.atan2(aim.z - c.z, aim.x - c.x) - c.h), Math.cos(Math.atan2(aim.z - c.z, aim.x - c.x) - c.h));
    c.h += Math.max(-1, Math.min(1, turn * 2.5)) * 1.9 * Math.min(1, c.v / 2) * dt;
    c.x += Math.cos(c.h) * c.v * dt; c.z += Math.sin(c.h) * c.v * dt;
    const off = Math.atan2(Math.sin(c.h - l.h), Math.cos(c.h - l.h));
    if ((away < 0.7 && Math.abs(off) < 0.3) || c.rest > 9) { c.mode = 'lane'; c.ox = c.x - l.x; c.oz = c.z - l.z; c.oh = off; }
  }
  step(dt: number, karts: Kart[]) {
    for (const c of this.cars) {
      if (c.mode === 'knocked') {
        if (c.loose) { c.rest = 0; continue; }
        c.rest += dt; if (c.rest < 1.1) continue;
        c.d = this.nearest(c, 70, 90); c.mode = 'returning'; c.rest = c.v = c.blocked = 0;
      }
      const k = Math.abs(this.lap[this.clamp(c.d + 8)].curv);
      let want = Math.min(c.mode === 'returning' ? 5 : c.cruise, k > 0.05 ? 5 : k > 0.025 ? 7 : 99);
      const cx = Math.cos(c.h), cz = Math.sin(c.h);
      const near = (x: number, z: number) => { const ox = x - c.x, oz = z - c.z, f = ox * cx + oz * cz; return f > 0 && f < 10 && Math.abs(-ox * cz + oz * cx) < 1.8; };
      let stop = karts.some(k => near(k.x, k.z));
      for (const o of this.cars) if (o !== c && near(o.x, o.z)) stop = true;
      if (stop && c.blocked < 5) { want = 0; c.blocked += dt; } else if (!stop) c.blocked = Math.max(0, c.blocked - dt);
      c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
      c.roll += c.v * dt;
      if (c.mode === 'returning') { this.rejoin(c, dt); continue; }
      if (c.ox || c.oz || c.oh) { const o = Math.hypot(c.ox, c.oz), k = o > 0.02 ? Math.max(0, 1 - (1.2 + 3 / o) * dt) : 0; c.ox *= k; c.oz *= k; c.oh *= Math.max(0, 1 - 2.5 * dt); if (Math.abs(c.oh) < 0.002) c.oh = 0; }
      c.d += c.v * dt; if (c.d >= this.len) c.d = 0;
      this.place(c);
    }
  }
  private m = new THREE.Matrix4(); private w = new THREE.Matrix4(); private e = new THREE.Euler();
  pose() {
    for (const c of this.cars) {
      const f = this.fleet[c.kind];
      poseOf(c, this.m); f.body.setMatrixAt(c.slot, this.m);
      this.m.makeRotationY(-c.h).setPosition(c.x, c.y, c.z); // wheels stay flat while the body rocks
      f.hubs.forEach((h, i) => {
        // the left-hand wheels are turned round, so they roll the other way about their own axle
        const left = h[2] < 0, spin = (-c.roll / f.r) * (left ? -1 : 1);
        this.w.makeRotationFromEuler(this.e.set(0, left ? Math.PI : 0, spin, 'YXZ')).setPosition(h[0], h[1], h[2]).premultiply(this.m); f.wheels.setMatrixAt(c.slot * 4 + i, this.w);
      });
    }
    for (const f of this.fleet) f.body.instanceMatrix.needsUpdate = f.wheels.instanceMatrix.needsUpdate = true;
  }
}
