import { Surface, type Track } from './track';
import type { Colliders, Hit } from './collision';
import { VEHICLES, type Vehicle } from './vehicles';

export const DT = 1 / 120;
export const KART_RADIUS = 1.1;

interface SurfaceParams { top: number; accel: number; grip: number; drag: number }

/** Tuning constants (see kb/tech/kart-physics.md): quick and very grippy, so suburban corners stay fun. */
export const SURFACES: Record<Surface, SurfaceParams> = {
  [Surface.Asphalt]: { top: 41, accel: 19, grip: 14, drag: 0.12 },
  [Surface.Path]: { top: 36, accel: 18, grip: 13, drag: 0.16 },
  [Surface.Gravel]: { top: 26, accel: 14, grip: 5.5, drag: 0.35 },
  [Surface.Grass]: { top: 22, accel: 12, grip: 6.5, drag: 0.7 },
};

const TUNE = {
  brake: 36,
  reverseTop: 7,
  turnRate: 2.9, // rad/s at full lock and speed
  turnRateDrift: 3.5,
  driftGripFactor: 0.32,
  driftMinSpeed: 8,
  // dirt: the back end steps out on its own when you steer hard (power slide), and held drifts are looser
  slideScrub: 0.12, // share of the sideways speed that grip removes which is lost, not turned forward
  dirtSlideGrip: 2.4, dirtSlideMinSpeed: 9, dirtTurnMul: 1.3, dirtDriftGrip: 2.2, dirtChargeMul: 1.3,
  miniTurbo1: 0.7, miniTurbo2: 1.4,
  boostMul1: 1.25, boostMul2: 1.34,
  strong: 1.36, // boosts this big ignore the ground and kick harder
  boostTime1: 0.6, boostTime2: 1.0,
  startBoostMul: 1.3, startBoostTime: 0.9,
  wallRestitution: 0.25,
  wallFriction: 0.85,
};

export interface Controls { throttle: number; brake: number; steer: number; drift: boolean }

const SPUN: Controls = { throttle: 0, brake: 0, steer: 0, drift: false };

export class Kart {
  x = 0; z = 0; heading = 0;
  vx = 0; vz = 0;
  /** previous tick state for render interpolation */
  px = 0; pz = 0; ph = 0;
  surface: Surface = Surface.Asphalt;
  drifting = false;
  driftDir = 0;
  driftTime = 0;
  boostTime = 0;
  /** scales top speed: how rivals keep the race close (always 1 for the player) */
  topMul = 1;
  /** extra grip and pull, for a rival that has to catch up */
  help = 1;
  vehicle: Vehicle = VEHICLES[0];
  /** spinning out after an energy ball: seconds left, how long it lasts, and seconds until it can happen again */
  stun = 0; stunFor = 1; safe = 0;
  boostMul = 1;
  steerVis = 0;
  /** 0..1 how sideways the kart is sliding, for effects/audio */
  slip = 0;
  lastHit: Hit | null = null;
  hitSpeed = 0;
  /** turbo level charged right now (0,1,2) */
  get charge() { return this.driftTime >= TUNE.miniTurbo2 ? 2 : this.driftTime >= TUNE.miniTurbo1 ? 1 : 0; }

  place(x: number, z: number, heading: number) {
    this.x = this.px = x; this.z = this.pz = z; this.heading = this.ph = heading;
    this.vx = this.vz = 0; this.drifting = false; this.driftTime = 0; this.boostTime = 0; this.slip = 0; this.stun = this.safe = 0;
  }

  /** Hit by an energy ball: spin out, unless it only just happened. */
  zap(time: number, safe: number) {
    if (this.safe > 0) return false;
    this.stun = this.stunFor = time; this.safe = time + safe; this.boostTime = 0; this.drifting = false; this.driftTime = 0;
    return true;
  }
  /** how far round the spin-out has turned the kart, for drawing */
  get spinAngle() { return this.stun > 0 ? (1 - (this.stun / this.stunFor) ** 1.6) * Math.PI * 4 : 0; }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get forwardSpeed() { return this.vx * Math.cos(this.heading) + this.vz * Math.sin(this.heading); }

  startBoost() { this.boostTime = TUNE.startBoostTime; this.boostMul = TUNE.startBoostMul; }

  /** Any speed-up: pads and slipstreams. A stronger one is never replaced by a weaker one. */
  boost(mul: number, time: number) {
    if (this.boostTime > 0 && this.boostMul > mul) { this.boostTime = Math.max(this.boostTime, time * 0.6); return; }
    this.boostMul = mul; this.boostTime = Math.max(this.boostTime, time);
  }

  step(c: Controls, track: Track, colliders: Colliders) {
    this.px = this.x; this.pz = this.z; this.ph = this.heading;
    if (this.safe > 0) this.safe -= DT;
    if (this.stun > 0) { this.stun -= DT; c = SPUN; const k = Math.exp(-1.25 * DT); this.vx *= k; this.vz *= k; }
    this.surface = track.surfaceAt(this.x, this.z);
    const base = SURFACES[this.surface];
    const v = this.vehicle, off = this.surface === Surface.Grass || this.surface === Surface.Gravel;
    const sp = {
      top: base.top * (1 + (v.speed - 4) * 0.04) * (off ? v.offroad : 1), accel: base.accel * (1 + (v.accel - 4) * 0.16) * this.help,
      grip: base.grip * (1 + (v.grip - 4) * 0.14) * this.help, drag: base.drag * (off && v.offroad > 1 ? 0.5 : 1),
    };
    const onDirt = this.surface === Surface.Gravel;
    const fx = Math.cos(this.heading), fz = Math.sin(this.heading);
    const rx = -fz, rz = fx;
    let vF = this.vx * fx + this.vz * fz;
    let vS = this.vx * rx + this.vz * rz;

    // boost
    if (this.boostTime > 0) this.boostTime -= DT;
    const boosting = this.boostTime > 0;
    const strong = boosting && this.boostMul >= TUNE.strong; // pads shrug off the grass
    const top = (strong ? Math.max(sp.top, SURFACES[Surface.Asphalt].top) : sp.top) * (boosting ? this.boostMul : 1) * this.topMul;

    // longitudinal
    if (c.throttle > 0) {
      if (vF < top) vF = Math.min(top, vF + sp.accel * c.throttle * (strong ? 2.8 : boosting ? 1.8 : 1) * DT);
      else vF -= (vF - top) * 2 * DT; // bleed excess (e.g. after leaving a boost or hitting grass)
    }
    if (c.brake > 0) {
      if (vF > 0.5) vF = Math.max(0, vF - TUNE.brake * c.brake * DT);
      else if (vF > -TUNE.reverseTop) vF -= sp.accel * 0.6 * c.brake * DT;
    }
    if (c.throttle === 0 && c.brake === 0) vF -= vF * 0.6 * DT;
    vF -= vF * sp.drag * DT;
    if (vF > top * 1.02 && c.throttle === 0) vF -= (vF - top) * 1.5 * DT;

    // drift state
    const wantDrift = c.drift && vF > TUNE.driftMinSpeed;
    if (wantDrift && !this.drifting && Math.abs(c.steer) > 0.2) {
      this.drifting = true; this.driftDir = Math.sign(c.steer); this.driftTime = 0;
    }
    if (this.drifting && (!wantDrift)) {
      // release → mini-turbo
      const ch = this.charge;
      if (ch === 2) { this.boostTime = TUNE.boostTime2; this.boostMul = TUNE.boostMul2; }
      else if (ch === 1) { this.boostTime = TUNE.boostTime1; this.boostMul = TUNE.boostMul1; }
      this.drifting = false; this.driftTime = 0;
    }
    if (this.drifting) {
      // charge only while steering into the drift
      if (c.steer * this.driftDir > 0.1) this.driftTime += DT * v.charge * (this.surface === Surface.Grass ? 0.3 : onDirt ? TUNE.dirtChargeMul : 1);
    }

    // steering
    const speedFactor = Math.min(1, Math.abs(vF) / 6) * (1 - Math.min(0.62, Math.abs(vF) / 66));
    let steer = c.steer;
    let rate = TUNE.turnRate;
    if (this.drifting) {
      // drifting biases the turn into the drift direction
      steer = this.driftDir * 0.55 + c.steer * 0.6;
      rate = TUNE.turnRateDrift;
    }
    // power slide on dirt: hard steering at speed swings the tail out
    const powerSlide = onDirt && !this.drifting && Math.abs(c.steer) > 0.55 && vF > TUNE.dirtSlideMinSpeed;
    if (onDirt) rate *= TUNE.dirtTurnMul;
    this.steerVis += (steer - this.steerVis) * Math.min(1, DT * 12);
    this.heading += steer * rate * v.turn * speedFactor * Math.sign(vF || 1) * DT;

    // lateral grip
    let grip = sp.grip * (this.drifting ? TUNE.driftGripFactor : 1);
    if (onDirt && this.drifting) grip = TUNE.dirtDriftGrip;
    else if (powerSlide) grip = Math.min(grip, TUNE.dirtSlideGrip);
    // Momentum stays in the world frame: re-measure it against the new heading, so turning
    // creates sideways speed that grip then pulls back in (low grip = a long slide).
    const wx = fx * vF + rx * vS, wz = fz * vF + rz * vS;
    const nfx = Math.cos(this.heading), nfz = Math.sin(this.heading);
    const nrx = -nfz, nrz = nfx;
    vF = wx * nfx + wz * nfz;
    vS = wx * nrx + wz * nrz;
    const keep = Math.exp(-grip * DT);
    // grip swings the slide back in line: most of the speed is kept (so slides don't stall the
    // kart), a little is scrubbed off in proportion to how sideways it is
    const sp0 = Math.hypot(vF, vS);
    const sp1 = Math.max(0, sp0 - TUNE.slideScrub * Math.abs(vS) * (1 - keep));
    vS *= keep;
    vF = Math.sign(vF) * Math.sqrt(Math.max(0, sp1 * sp1 - vS * vS));
    this.slip = Math.min(1, Math.abs(vS) / 7);
    this.vx = nfx * vF + nrx * vS;
    this.vz = nfz * vF + nrz * vS;
    this.x += this.vx * DT;
    this.z += this.vz * DT;

    // collisions
    const hit = colliders.resolve(this, KART_RADIUS, false);
    this.lastHit = hit;
    this.hitSpeed = 0;
    if (hit) {
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) {
        this.hitSpeed = -vn;
        const tx = this.vx - vn * hit.nx, tz = this.vz - vn * hit.nz;
        this.vx = tx * TUNE.wallFriction - vn * TUNE.wallRestitution * hit.nx;
        this.vz = tz * TUNE.wallFriction - vn * TUNE.wallRestitution * hit.nz;
        if (this.hitSpeed > 6) { this.drifting = false; this.driftTime = 0; }
      }
    }
  }
}
