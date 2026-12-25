import * as THREE from 'three';
import { DT, type Kart } from './physics';
import type { Track } from './track';

/** Boost pads: metres round the route, and how far across the road (-1 left edge, 1 right edge). */
const PADS: [number, number][] = [[112, 0.35], [232, -0.3], [452, 0.35], [610, 0], [790, -0.35], [872, 0.35], [1010, 0.3], [1118, -0.35], [1190, 0.35], [1322, -0.4], [1440, 0.4], [1652, 0.35], [1765, -0.3]];
/** Crystals, one at each spot, placed the same way. */
const CRYSTALS: [number, number][] = [[168, 0.25], [484, -0.25], [832, 0.25], [1062, -0.3], [1385, 0.3], [1705, -0.25]];
const PAD = { hl: 2.6, hw: 1.35, mul: 1.36, time: 0.9 };
const DRAFT = { near: 2.4, far: 13, across: 1.5, speed: 22, need: 1.0, mul: 1.2, time: 0.9 };
const BACK = 1.2; // seconds until a crystal shows again; a kart right behind still gets one

/** A racer as far as boosts are concerned. */
export interface Racer { kart: Kart; balls: number }
export interface BoostEvents { pad(r: Racer): void; crystal(r: Racer, x: number, z: number, got: number): void; draft(r: Racer): void }

/** Mario Kart style speed-ups: arrows on the road, crystals that hold energy balls, and slipstreams. */
export class Boosts {
  readonly group = new THREE.Group();
  readonly pads: { x: number; z: number; tx: number; tz: number }[];
  readonly crystals: { x: number; z: number; gone: number; had: Set<Racer> }[] = [];
  private gem: THREE.InstancedMesh; private glow: THREE.InstancedMesh; private padMat: THREE.ShaderMaterial; private gemMat: THREE.ShaderMaterial;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private draft = new Map<Racer, number>();

  constructor(track: Track) {
    const at = (d: number, side: number) => { const s = track.samples[d], w = side * s.halfWidth; return { x: s.x - s.tz * w, z: s.z + s.tx * w, tx: s.tx, tz: s.tz }; };
    this.pads = PADS.map(([d, s]) => at(d, s));
    for (const [d, s] of CRYSTALS) { const p = at(d, s); this.crystals.push({ x: p.x, z: p.z, gone: 0, had: new Set() }); }

    const pos: number[] = [], uv: number[] = [];
    for (const p of this.pads) {
      const P = (a: number, b: number) => { pos.push(p.x + p.tx * a * PAD.hl - p.tz * b * PAD.hw, 0.06, p.z + p.tz * a * PAD.hl + p.tx * b * PAD.hw); uv.push(a, b); };
      P(-1, -1); P(-1, 1); P(1, 1); P(-1, -1); P(1, 1); P(1, -1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.padMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, uniforms: { time: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform float time; varying vec2 vU;
        void main() {
          vec2 e = (1.0 - abs(vU)) * vec2(${PAD.hl.toFixed(2)}, ${PAD.hw.toFixed(2)}); float d = min(e.x, e.y);
          float p = fract(vU.x * 1.5 + abs(vU.y) * 0.75 - time * 2.4), w = fwidth(vU.x * 1.5 + abs(vU.y) * 0.75) + 0.01;
          float chev = smoothstep(0.0, w, p) * (1.0 - smoothstep(0.5, 0.5 + w, p));
          vec3 col = mix(vec3(0.95, 0.16, 0.04), vec3(1.0, 0.78, 0.08), chev);
          col = mix(vec3(1.0, 0.97, 0.85), col, smoothstep(0.09, 0.13, d));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const pads = new THREE.Mesh(g, this.padMat); pads.renderOrder = 3; pads.frustumCulled = false;

    const n = this.crystals.length;
    this.gemMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: /* glsl */`attribute vec3 edge; varying vec3 vE, vN, vV, vW; varying float vY;
        void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vE = edge; vY = position.y; vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`uniform float time; varying vec3 vE, vN, vV, vW; varying float vY;
        void main() {
          vec3 N = normalize(vN), V = normalize(vV);
          float face = max(0.0, dot(N, normalize(vec3(-0.45, 0.75, 0.5)))), rim = pow(1.0 - max(0.0, dot(N, V)), 2.2);
          float glint = pow(max(0.0, dot(reflect(-V, N), normalize(vec3(-0.45, 0.75, 0.5)))), 18.0);
          // light drifting about inside, so it looks clear rather than painted
          vec3 q = vW * 3.1 - V * 1.7; float inner = 0.5 + 0.5 * sin(q.x + sin(q.y * 1.3 + time * 1.6) * 1.5 + q.z);
          vec3 col = mix(vec3(0.20, 0.02, 0.75), vec3(0.62, 0.16, 1.0), clamp(vY * 0.55 + 0.5 + inner * 0.25, 0.0, 1.0));
          col = col * (0.45 + face * 0.75 + inner * 0.3) + vec3(0.85, 0.5, 1.0) * rim * 0.6 + glint;
          vec3 w = fwidth(vE), e = smoothstep(vec3(0.0), w * 1.4 + 0.025, vE); // bright lines along the cut edges
          col = mix(vec3(1.0, 0.92, 1.0), col, 0.35 + 0.65 * min(e.x, min(e.y, e.z)));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.gem = new THREE.InstancedMesh(crystal(), this.gemMat, n); this.gem.castShadow = true;
    // a pool of light on the road underneath, so it can be seen from far off
    this.glow = new THREE.InstancedMesh(new THREE.CircleGeometry(1.7, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; void main(){ float r = length(vU - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.55, 0.18, 1.0) * (pow(1.0 - min(r, 1.0), 1.6) * 0.8 + smoothstep(0.07, 0.0, abs(r - 0.86)) * 0.5), 1.0); }',
    }), n); this.glow.renderOrder = 4;
    for (const m of [this.gem, this.glow]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.group.add(pads, this.glow, this.gem);
    this.pose(0);
  }

  reset() { for (const b of this.crystals) { b.gone = 0; b.had.clear(); } this.draft.clear(); }

  /** One fixed step. `place(r)` is the racer's position in the race, from 1: further back gets more energy balls. */
  step(racers: Racer[], place: (r: Racer) => number, ev: BoostEvents) {
    for (const b of this.crystals) if (b.gone > 0) b.gone = Math.max(0, b.gone - DT);
    for (const r of racers) {
      const k = r.kart;
      for (const p of this.pads) {
        const dx = k.x - p.x, dz = k.z - p.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
        if (Math.abs(dx * p.tx + dz * p.tz) < PAD.hl && Math.abs(dz * p.tx - dx * p.tz) < PAD.hw + 0.55 && k.boostTime < PAD.time - 0.35) { k.boost(PAD.mul, PAD.time); ev.pad(r); }
      }
      for (const b of this.crystals) {
        const near = (b.x - k.x) ** 2 + (b.z - k.z) ** 2;
        if (near > 20 * 20) b.had.delete(r);
        if (near > 1.75 * 1.75 || b.had.has(r)) continue;
        b.had.add(r); b.gone = BACK; const got = Math.min(3, place(r)); r.balls = Math.max(r.balls, got); ev.crystal(r, b.x, b.z, got);
      }
      // slipstream: stay close behind another kart for a second
      let behind = false; const c = Math.cos(k.heading), s = Math.sin(k.heading);
      if (k.speed > DRAFT.speed && k.boostTime <= 0) for (const o of racers) if (o !== r) { const dx = o.kart.x - k.x, dz = o.kart.z - k.z, f = dx * c + dz * s; if (f > DRAFT.near && f < DRAFT.far && Math.abs(dz * c - dx * s) < DRAFT.across && o.kart.speed > DRAFT.speed * 0.8) behind = true; }
      const t = behind ? (this.draft.get(r) ?? 0) + DT : 0; this.draft.set(r, t);
      if (t > DRAFT.need) { this.draft.set(r, 0); k.boost(DRAFT.mul, DRAFT.time); ev.draft(r); }
    }
  }

  pose(time: number) {
    this.padMat.uniforms.time.value = this.gemMat.uniforms.time.value = time % 1000;
    this.crystals.forEach((b, i) => {
      const s = b.gone > 0.3 ? 0.0001 : b.gone > 0 ? 1.0001 - b.gone / 0.3 : 1; this.q.setFromAxisAngle(this.up, time * 1.1 + i);
      this.gem.setMatrixAt(i, this.m.compose(this.p.set(b.x, 1.6 + Math.sin(time * 2.1 + i) * 0.14, b.z), this.q, this.s.setScalar(s)));
      this.glow.setMatrixAt(i, this.m.makeScale(s, 1, s).setPosition(b.x, 0.07, b.z));
    });
    this.gem.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
  }
}

/** A tall six-sided crystal with three small shards round it, flat faces. `edge` marks the cut edges of each face. */
function crystal() {
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hide = false) => {
    N.crossVectors(A.subVectors(b, a), B.subVectors(c, a)).normalize();
    for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); }
    edge.push(1, 0, hide ? 1 : 0, 0, 1, hide ? 1 : 0, 0, 0, 1); // `hide`: no line from a to b, the diagonal of a four-sided face
  };
  const gem = (r: number, h: number, sides: number, place: THREE.Matrix4) => {
    const at = (rad: number, y: number, i: number) => { const a = (i / sides) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).applyMatrix4(place); };
    const top = at(0, h, 0), low = at(0, -h, 0);
    for (let i = 0; i < sides; i++) {
      const u0 = at(r, h * 0.42, i), u1 = at(r, h * 0.42, i + 1), l0 = at(r * 0.82, -h * 0.35, i), l1 = at(r * 0.82, -h * 0.35, i + 1);
      tri(u1, u0, top); tri(l0, l1, low); tri(l1, u0, u1, true); tri(u0, l1, l0, true);
    }
  };
  gem(0.62, 1.22, 6, new THREE.Matrix4());
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; gem(0.16, 0.38, 5, new THREE.Matrix4().makeRotationZ(0.25).setPosition(Math.cos(a) * 1.05, [-0.25, 0.3, 0][i], Math.sin(a) * 1.05)); }
  const g = new THREE.BufferGeometry();
  for (const [k, v] of [['position', pos], ['normal', nor], ['edge', edge]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  return g;
}
