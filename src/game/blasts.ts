import * as THREE from 'three';
import { DT } from './physics';
import type { Track } from './track';
import type { Racer } from './boosts';

export const BLAST = {
  speed: 34, least: 66,        // m/s faster than whoever fired it, and never slower than this
  life: 3.2, hit: 2.1,         // seconds it lasts; how close counts as a hit, m
  ahead: 95, behind: 45,       // how far it looks for a kart to chase, m
  home: 9, homeOnPlayer: 3, commit: 20,  // how fast it moves across the road after its target, m/s (slower at the player, and it goes straight for the last few metres, so a late swerve dodges it)
  stun: 0.95, safe: 7, safePlayer: 11, // spin-out time, then seconds during which that kart can't be hit again
};
const MAX = 10, BURSTS = 6;
interface Ball { from: Racer; target: Racer | null; d: number; side: number; dir: 1 | -1; v: number; t: number; ox: number; oz: number; x: number; z: number; color: number }
export interface BlastEvents {
  hit(target: Racer, from: Racer, x: number, z: number): void;
  /** passing a car in traffic */
  car(x: number, z: number): void;
  trail(x: number, z: number, color: number): void;
}

/** Energy balls. They run along the route, so they follow the bends, and drift across the road towards a kart. */
export class Blasts {
  readonly group = new THREE.Group();
  readonly balls: Ball[] = [];
  private bursts: { x: number; z: number; t: number; color: number }[] = [];
  private orb: THREE.InstancedMesh; private core: THREE.InstancedMesh; private ring: THREE.InstancedMesh; private mat: THREE.ShaderMaterial;
  private m = new THREE.Matrix4(); private c = new THREE.Color();

  constructor(private track: Track, private idx: (r: Racer) => number) {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */`varying vec3 vN, vV, vP, vC; void main(){ vec4 w = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-w.xyz); vP = position; vC = instanceColor; gl_Position = projectionMatrix * w; }`,
      fragmentShader: /* glsl */`uniform float time; varying vec3 vN, vV, vP, vC;
        void main(){
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          float a = sin(vP.x * 7.0 + time * 13.0 + sin(vP.y * 9.0 - time * 9.0) * 1.8) * sin(vP.z * 8.0 - time * 11.0 + vP.y * 5.0);
          float arc = smoothstep(0.16, 0.0, abs(a));
          gl_FragColor = vec4(mix(vC, vec3(1.0), arc * 0.6) * (0.3 + rim * 1.3 + arc * 0.9), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const q = new THREE.InstancedMesh(g, m, n); q.setColorAt(0, this.c); q.count = 0; q.frustumCulled = false; q.renderOrder = 6; this.group.add(q); return q; };
    this.orb = mk(new THREE.IcosahedronGeometry(1, 4), this.mat, MAX + BURSTS);
    this.core = mk(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
    this.ring = mk(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), BURSTS);
  }
  reset() { this.balls.length = this.bursts.length = 0; }

  private across(x: number, z: number, i: number) { const s = this.track.samples[i]; return (x - s.x) * -s.tz + (z - s.z) * s.tx; }
  private at(d: number, side: number) {
    const i = Math.floor(d), t = d - i, a = this.track.samples[this.track.clamp(i)], b = this.track.samples[this.track.clamp(i + 1)];
    return { x: a.x + (b.x - a.x) * t - a.tz * side, z: a.z + (b.z - a.z) * t + a.tx * side };
  }
  /** Fire: at the nearest kart ahead, or behind if there is nobody in front, or just up the road. */
  fire(from: Racer, others: Racer[], color: number, forwardOnly = false): Ball | null {
    if (this.balls.length >= MAX) return null;
    const i = this.idx(from); let target: Racer | null = null, best = 1e9, dir: 1 | -1 = 1;
    for (const o of others) if (o !== from) {
      const gap = this.idx(o) - i, cost = gap >= 0 ? gap : 1000 - gap;
      if (gap > BLAST.ahead || gap < -BLAST.behind || (gap < 0 && forwardOnly) || cost >= best) continue;
      best = cost; target = o; dir = gap >= 0 ? 1 : -1;
    }
    const k = from.kart, d = i + 2.5 * dir, side = this.across(k.x, k.z, i), p = this.at(d, side);
    const x = k.x + Math.cos(k.heading) * 2.4 * dir, z = k.z + Math.sin(k.heading) * 2.4 * dir;
    const b: Ball = { from, target, d, side, dir, v: dir > 0 ? Math.max(BLAST.least, k.speed + BLAST.speed) : 30, t: 0, ox: x - p.x, oz: z - p.z, x, z, color };
    this.balls.push(b); return b;
  }
  /** is one of these about to hit this racer? */
  chasing(r: Racer) { return this.balls.some(b => b.target === r); }

  step(racers: Racer[], player: Racer, cars: { x: number; z: number; loose: boolean }[], ev: BlastEvents) {
    for (const b of [...this.balls]) {
      b.t += DT; b.d += b.v * b.dir * DT;
      const i = this.track.clamp(b.d);
      if (b.target) {
        const want = this.across(b.target.kart.x, b.target.kart.z, i), r = (b.target === player ? BLAST.homeOnPlayer : BLAST.home) * DT, left = (this.idx(b.target) - b.d) * b.dir;
        if (left < -4) b.target = null; // it missed
        else if (left < 45 && !(b.target === player && left < BLAST.commit)) b.side += Math.max(-r, Math.min(r, want - b.side));
      }
      const hw = this.track.samples[i].halfWidth + 1.5; b.side = Math.max(-hw, Math.min(hw, b.side));
      b.ox *= 1 - 5 * DT; b.oz *= 1 - 5 * DT;
      const p = this.at(b.d, b.side); b.x = p.x + b.ox; b.z = p.z + b.oz;
      if (Math.random() < DT * 90) ev.trail(b.x, b.z, b.color);
      for (const c of cars) if (!c.loose && (c.x - b.x) ** 2 + (c.z - b.z) ** 2 < 6) ev.car(b.x, b.z);
      let done = b.t > BLAST.life || b.d >= this.track.count - 2 || b.d <= 1;
      for (const r of racers) if (r !== b.from && (r.kart.x - b.x) ** 2 + (r.kart.z - b.z) ** 2 < (r === player ? 1.8 : BLAST.hit) ** 2) {
        if (r.kart.zap(BLAST.stun, r === player ? BLAST.safePlayer : BLAST.safe)) ev.hit(r, b.from, b.x, b.z);
        done = true; break;
      }
      if (done) { this.balls.splice(this.balls.indexOf(b), 1); if (this.bursts.length >= BURSTS) this.bursts.shift(); this.bursts.push({ x: b.x, z: b.z, t: 0, color: b.color }); }
    }
  }

  pose(dt: number, time: number) {
    this.mat.uniforms.time.value = time % 1000;
    let n = 0, r = 0;
    const put = (q: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number, color: number, k = 1) => { q.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(x, y, z)); q.setColorAt(i, this.c.set(color).multiplyScalar(k)); };
    for (const b of this.balls) { const s = Math.min(1, 0.35 + b.t * 5) * (0.85 + Math.sin(time * 31) * 0.05); put(this.core, n, b.x, 0.95, b.z, s, 0xffffff); put(this.orb, n++, b.x, 0.95, b.z, s, b.color); }
    this.core.count = n;
    this.bursts = this.bursts.filter(b => (b.t += dt) < 0.45);
    for (const b of this.bursts) { const k = b.t / 0.45, e = 1 - (1 - k) ** 3; put(this.orb, n++, b.x, 0.9, b.z, 0.8 + e * 3.2, b.color, (1 - k) * 0.8); put(this.ring, r++, b.x, 0.12, b.z, 1 + e * 6, b.color, 1 - k); }
    this.orb.count = n; this.ring.count = r;
    for (const q of [this.orb, this.core, this.ring]) { q.visible = q.count > 0; q.instanceMatrix.needsUpdate = true; q.instanceColor!.needsUpdate = true; }
  }
}
