import * as THREE from 'three';
import { DT, type Kart } from './physics';
import type { Track } from './track';

/** Boost pads: metres round the route, and how far across the road (-1 left edge, 1 right edge). */
const PADS: [number, number][] = [[112, 0.35], [232, -0.3], [452, 0.35], [610, 0], [790, -0.35], [872, 0.35], [1010, 0.3], [1118, -0.35], [1190, 0.35], [1322, -0.4], [1440, 0.4], [1652, 0.35], [1765, -0.3]];
/** Rows of three presents. */
const ROWS = [168, 484, 832, 1062, 1385, 1705];
const PAD = { hl: 2.6, hw: 1.35, mul: 1.36, time: 0.9 };
export const CHILLI = { mul: 1.45, time: 1.35 };
const DRAFT = { near: 2.4, far: 13, across: 1.5, speed: 22, need: 1.0, mul: 1.2, time: 0.9 };
const BACK = 1.2; // seconds until a present shows again; a kart right behind still gets one

/** A racer as far as boosts are concerned. */
export interface Racer { kart: Kart; chillies: number }
export interface BoostEvents { pad(r: Racer): void; present(r: Racer, x: number, z: number, got: number): void; draft(r: Racer): void }

/** Mario Kart style speed-ups: arrows on the road, presents with chillies inside, and slipstreams. */
export class Boosts {
  readonly group = new THREE.Group();
  readonly pads: { x: number; z: number; tx: number; tz: number }[];
  readonly boxes: { x: number; z: number; gone: number; had: Set<Racer> }[] = [];
  private box: THREE.InstancedMesh; private ribbon: THREE.InstancedMesh; private padMat: THREE.ShaderMaterial;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  private draft = new Map<Racer, number>();

  constructor(track: Track) {
    const at = (d: number, side: number) => { const s = track.samples[d], w = side * s.halfWidth; return { x: s.x - s.tz * w, z: s.z + s.tx * w, tx: s.tx, tz: s.tz }; };
    this.pads = PADS.map(([d, s]) => at(d, s));
    for (const d of ROWS) for (const s of [-0.62, 0, 0.62]) { const p = at(d, s); this.boxes.push({ x: p.x, z: p.z, gone: 0, had: new Set() }); }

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

    const S = 1.15, r = 0.2, n = this.boxes.length;
    this.box = new THREE.InstancedMesh(new THREE.BoxGeometry(S, S, S), new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.06 }), n);
    this.ribbon = new THREE.InstancedMesh(ribbons(S, r), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.3, emissive: 0xffa800, emissiveIntensity: 0.25 }), n);
    const cols = [0xe0312e, 0x2f7fe0, 0x2fae55]; this.boxes.forEach((_, i) => this.box.setColorAt(i, new THREE.Color(cols[(i + Math.floor(i / 3)) % 3])));
    for (const m of [this.box, this.ribbon]) { m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.group.add(pads, this.box, this.ribbon);
    this.pose(0);
  }

  reset() { for (const b of this.boxes) { b.gone = 0; b.had.clear(); } this.draft.clear(); }

  /** One fixed step. `place(r)` is the racer's position in the race, from 1: further back gets more chillies. */
  step(racers: Racer[], place: (r: Racer) => number, ev: BoostEvents) {
    for (const b of this.boxes) if (b.gone > 0) b.gone = Math.max(0, b.gone - DT);
    for (const r of racers) {
      const k = r.kart;
      for (const p of this.pads) {
        const dx = k.x - p.x, dz = k.z - p.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
        if (Math.abs(dx * p.tx + dz * p.tz) < PAD.hl && Math.abs(dz * p.tx - dx * p.tz) < PAD.hw + 0.55 && k.boostTime < PAD.time - 0.35) { k.boost(PAD.mul, PAD.time); ev.pad(r); }
      }
      for (const b of this.boxes) {
        const near = (b.x - k.x) ** 2 + (b.z - k.z) ** 2;
        if (near > 20 * 20) b.had.delete(r);
        if (near > 1.75 * 1.75 || b.had.has(r)) continue;
        b.had.add(r); b.gone = BACK; const got = Math.min(3, place(r)); r.chillies = Math.max(r.chillies, got); ev.present(r, b.x, b.z, got);
      }
      // slipstream: stay close behind another kart for a second
      let behind = false; const c = Math.cos(k.heading), s = Math.sin(k.heading);
      if (k.speed > DRAFT.speed && k.boostTime <= 0) for (const o of racers) if (o !== r) { const dx = o.kart.x - k.x, dz = o.kart.z - k.z, f = dx * c + dz * s; if (f > DRAFT.near && f < DRAFT.far && Math.abs(dz * c - dx * s) < DRAFT.across && o.kart.speed > DRAFT.speed * 0.8) behind = true; }
      const t = behind ? (this.draft.get(r) ?? 0) + DT : 0; this.draft.set(r, t);
      if (t > DRAFT.need) { this.draft.set(r, 0); k.boost(DRAFT.mul, DRAFT.time); ev.draft(r); }
    }
  }

  pose(time: number) {
    this.padMat.uniforms.time.value = time % 1000;
    this.boxes.forEach((b, i) => {
      const s = b.gone > 0.3 ? 0.0001 : b.gone > 0 ? 1.0001 - b.gone / 0.3 : 1; this.q.setFromAxisAngle(this.up, time * 1.3 + i);
      this.m.compose(new THREE.Vector3(b.x, 1.05 + Math.sin(time * 2.4 + i) * 0.12, b.z), this.q, new THREE.Vector3(s, s, s));
      this.box.setMatrixAt(i, this.m); this.ribbon.setMatrixAt(i, this.m);
    });
    this.box.instanceMatrix.needsUpdate = this.ribbon.instanceMatrix.needsUpdate = true;
  }
}

/** two bands round a cube, and a bow on top */
function ribbons(S: number, r: number) {
  const parts = [new THREE.BoxGeometry(S + 0.04, S + 0.04, r), new THREE.BoxGeometry(r, S + 0.04, S + 0.04)];
  for (const k of [-1, 1]) parts.push(new THREE.TorusGeometry(0.17, 0.055, 8, 16).rotateZ(k * 0.5).translate(k * 0.18, S / 2 + 0.15, 0) as unknown as THREE.BoxGeometry);
  const out = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [];
  for (const p of parts) { const g = p.toNonIndexed(); pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
