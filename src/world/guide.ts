import * as THREE from 'three';
import type { Track } from '../game/track';

const HALF = 0.85;
/** metres of line shown ahead of the car, and how close to it the line starts */
export const GUIDE_AHEAD = 150;
const GUIDE_NEAR = 5;

/**
 * The glowing line that shows where to go next. The ribbon covers the whole lap but only the
 * stretch just ahead is drawn: the roundabout is crossed three times, so a full line would point several ways.
 */
export class GuideLine {
  readonly mesh: THREE.Mesh;
  private head = 0;
  private mat: THREE.ShaderMaterial;

  constructor(private track: Track) {
    const n = track.count, pos = new Float32Array(n * 6), at = new Float32Array(n * 4), idx: number[] = [];
    track.samples.forEach((s, i) => {
      for (const k of [0, 1]) {
        const side = k ? 1 : -1, v = i * 2 + k;
        pos.set([s.x - s.tz * HALF * side, 0.045, s.z + s.tx * HALF * side], v * 3);
        at.set([i, side], v * 2);
      }
      if (i < n - 1) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('along', new THREE.BufferAttribute(at, 2));
    geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { head: { value: 0 }, time: { value: 0 }, end: { value: track.finish } },
      vertexShader: /* glsl */`attribute vec2 along; varying vec2 vA; void main(){ vA = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float head, time, end; varying vec2 vA;
        void main() {
          float d = vA.x - head, s = abs(vA.y);
          float fade = smoothstep(${GUIDE_NEAR.toFixed(1)}, 13.0, d) * (1.0 - smoothstep(${(GUIDE_AHEAD * 0.6).toFixed(1)}, ${GUIDE_AHEAD.toFixed(1)}, d)) * step(vA.x, end);
          // chevrons that run forward along the line, blending to a plain band once they are too small to see
          float p = fract((vA.x + s * 1.3 - time * 9.0) / 5.0), w = fwidth((vA.x + s * 1.3) / 5.0) + 0.001;
          float chev = smoothstep(0.0, w, p) * (1.0 - smoothstep(0.42, 0.42 + w, p));
          chev = mix(chev, 0.42, clamp(w * 2.0 - 0.3, 0.0, 1.0));
          float edge = smoothstep(0.74, 0.80, s);
          vec3 col = mix(vec3(0.0, 0.78, 0.92), vec3(0.80, 1.0, 1.0), max(chev, edge * 0.7));
          gl_FragColor = vec4(col, fade * mix(0.42, 0.92, max(chev, edge)));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** progress is in whole metres, so glide towards it; jump after a reset or restart */
  update(progress: number, dt: number, time: number) {
    this.head = Math.abs(progress - this.head) > 25 ? progress : this.head + (progress - this.head) * (1 - Math.exp(-dt * 12));
    this.mat.uniforms.head.value = this.head;
    this.mat.uniforms.time.value = time % 1000;
    const from = this.track.clamp(this.head), to = Math.min(this.track.count - 1, from + GUIDE_AHEAD + 1);
    this.mesh.geometry.setDrawRange(from * 6, Math.max(0, to - from) * 6);
  }
}
