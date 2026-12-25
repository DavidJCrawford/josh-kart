import { DT, Kart, type Controls } from './physics';
import type { Track } from './track';
import type { Body } from './shunt';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Steer towards a point ahead on the route, `side` of the way across it (-1 left edge, 1 right edge), braking for bends. */
export function follow(k: Kart, track: Track, idx: number, side: number, grip: number, c: Controls) {
  const t = track.samples[track.clamp(idx + 5 + k.speed * 0.36)], off = side * t.halfWidth;
  c.steer = Math.max(-1, Math.min(1, wrap(Math.atan2(t.z + t.tx * off - k.z, t.x - t.tz * off - k.x) - k.heading) * 2.6));
  let target = 99;
  for (let i = 0; i < 80; i += 2) target = Math.min(target, Math.sqrt(grip / Math.max(Math.abs(track.samples[track.clamp(idx + i)].curv), 1e-3) + 2 * 22 * i));
  c.throttle = k.speed < target ? 1 : 0; c.brake = k.speed > target + 1.5 ? 1 : 0; c.drift = false;
}

/** How the other two karts drive. They use the player's own physics, so they slide, bump and get boosts the same way. */
export const RIVAL = {
  /** how far ahead of the player each tries to be, m, and in the last `sprint` metres, when a good finish can still beat them */
  want: [26, 12], sprintWant: [14, 5], sprint: 260,
  /** how fast each takes bends */
  grip: [33, 30],
  /** easing off when too far ahead and chasing when behind: change of top speed per metre, and its limits */
  ease: 0.008, slowest: 0.6, fastest: 1.5,
  /** the most extra grip and pull a chasing rival gets */
  help: 1.5,
  /** seconds between picking up or firing an energy ball and firing the next, and how close the kart in front must be, m (they only shoot each other when closer than `spare`) */
  patience: [2.5, 3.5], range: [6, 70], spare: 14,
  /** where each likes to drive across the road */
  line: [-0.3, 0.3],
};
/** starting grid behind the line: metres back, and metres to the right. The player starts at the back. */
export const GRID = { player: [12, 0], rivals: [[7, -1.6], [7, 1.6]] } as const;
/** where they park after the finish, out of the player's way in the turning circle */
const PARK = [[-273.6, -148.6], [-283.8, -153.2]];

export class Rival {
  readonly kart = new Kart();
  idx = 0;
  /** race ticks at the finish line */
  finished = 0;
  balls = 0;
  private hold = 0; private side = 0; private plan = 0; private stuck = 0;
  private c: Controls = { throttle: 0, brake: 0, steer: 0, drift: false };
  constructor(readonly n: number, private track: Track) { this.reset(); }

  reset() {
    const [back, right] = GRID.rivals[this.n], i = this.track.start - back, s = this.track.samples[i];
    this.kart.place(s.x - s.tz * right, s.z + s.tx * right, Math.atan2(s.tz, s.tx));
    this.kart.topMul = this.kart.help = 1; this.idx = i; this.finished = this.balls = this.hold = this.stuck = this.plan = 0; this.side = RIVAL.line[this.n];
  }
  get controls() { return this.c; }

  /** Pick the clearest line past anything in front. */
  private choose(cars: Body[], karts: Kart[]) {
    const S = this.track.samples, k = this.kart, reach = 14 + k.speed * 1.1, seen: [number, number, number][] = [];
    const look = (o: { x: number; z: number }, weight: number, speed: number) => {
      if (Math.abs(o.x - k.x) > reach || Math.abs(o.z - k.z) > reach) return;
      const i = this.track.nearestLocal(o.x, o.z, this.idx, 0, 60), s = S[i], ahead = i - this.idx;
      if (ahead < 2 || ahead > reach || speed > k.speed + 1) return;
      const right = (o.x - s.x) * -s.tz + (o.z - s.z) * s.tx; if (Math.abs(right) < s.halfWidth + 2) seen.push([right, weight * (1.3 - ahead / reach), ahead]);
    };
    for (const c of cars) look(c, 6, Math.max(c.loose ? Math.hypot(c.vx, c.vz) : 0, 'v' in c ? (c as Body & { v: number }).v : 0));
    for (const o of karts) if (o !== k) look(o, 2, o.speed);
    const hw = S[this.track.clamp(this.idx + 12)].halfWidth; let best = this.side, bc = 1e9;
    for (const side of [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8]) {
      let cost = Math.abs(side - RIVAL.line[this.n]) * 0.5 + Math.abs(side - this.side) * 0.4;
      for (const [right, w] of seen) cost += w * Math.max(0, 1 - Math.abs(right - side * hw) / 2.6);
      if (cost < bc) { bc = cost; best = side; }
    }
    this.side = best;
  }

  /** One fixed step of driving. `gap` is how far ahead of the player it is. */
  drive(gap: number, racing: boolean, cars: Body[], karts: Kart[], inRange: (near: number, far: number) => boolean, fire: () => void) {
    const k = this.kart, c = this.c;
    if (!racing) { c.throttle = c.brake = c.steer = 0; return c; }
    this.idx = this.track.nearestLocal(k.x, k.z, this.idx);
    if (this.finished) {
      const [px, pz] = PARK[this.n], d = Math.hypot(px - k.x, pz - k.z), a = wrap(Math.atan2(pz - k.z, px - k.x) - k.heading), go = d > 2.2 && Math.abs(a) < 1.7 ? Math.min(9, d * 0.9) : 0;
      c.steer = go ? Math.max(-1, Math.min(1, a * 2.6)) : 0; c.throttle = k.speed < go ? 0.7 : 0; c.brake = k.forwardSpeed > go + 0.6 ? 1 : 0;
      return c;
    }
    if (this.plan-- <= 0) { this.plan = 9; this.choose(cars, karts); }
    const last = this.track.finish - this.idx < RIVAL.sprint, chase = 1 + ((last ? RIVAL.sprintWant : RIVAL.want)[this.n] - gap) * RIVAL.ease;
    k.topMul = Math.max(RIVAL.slowest, Math.min(RIVAL.fastest, chase)); k.help = Math.max(1, Math.min(RIVAL.help, chase));
    follow(k, this.track, this.idx, this.side, RIVAL.grip[this.n] * Math.min(1, k.topMul) * k.help * (1 + (k.vehicle.grip - 4) * 0.08), c);
    this.hold = this.balls ? this.hold + DT : 0;
    if (this.balls && this.hold > RIVAL.patience[this.n] && Math.abs(c.steer) < 0.4 && k.stun <= 0 && inRange(RIVAL.range[0], RIVAL.range[1])) { this.balls--; this.hold = 0; fire(); }
    // wedged against something: back on the road
    this.stuck = k.speed < 2.5 && k.stun <= 0 ? this.stuck + DT : 0;
    const s = this.track.samples[this.idx];
    if (this.stuck > 2 || Math.hypot(k.x - s.x, k.z - s.z) > s.halfWidth + 14) { k.place(s.x, s.z, Math.atan2(s.tz, s.tx)); this.stuck = 0; }
    return c;
  }
}

/** Karts are round: push them apart and trade speed, the heavier one giving way less. Returns how hard the player was hit. */
export function bumpKarts(karts: Kart[], player: Kart) {
  let hard = 0;
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
    if (d > 1.9 || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, ma = a.vehicle.mass, mb = b.vehicle.mass, wa = (2 * mb) / (ma + mb), wb = 2 - wa, push = (1.9 - d) / 2, vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    a.x += nx * push * wa; a.z += nz * push * wa; b.x -= nx * push * wb; b.z -= nz * push * wb;
    if (vn < 0) { const q = -vn * 0.72; a.vx += nx * q * wa; a.vz += nz * q * wa; b.vx -= nx * q * wb; b.vz -= nz * q * wb; if (a === player || b === player) hard = Math.max(hard, -vn); }
  }
  return hard;
}
