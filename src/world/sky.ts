import * as THREE from 'three';
import { seeded } from '../game/site';

/** The sun sits to the north-west, as it does on a Waikato summer afternoon. */
export const SUN_DIR = new THREE.Vector3(-0.52, 0.74, -0.44).normalize();
export const HORIZON = 0xc4dcef;

/** Gradient sky with drifting, softly shaded cartoon clouds. */
export class Sky {
  readonly mesh: THREE.Mesh;
  private u = { uSun: { value: SUN_DIR }, uT: { value: 0 }, uClouds: { value: 1 } };
  constructor() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */`
        varying vec3 vD; uniform vec3 uSun; uniform float uT, uClouds;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, 0.0);
          vec3 c = mix(vec3(0.42, 0.68, 0.93), vec3(0.055, 0.24, 0.66), pow(y, 0.6));
          c = mix(c, vec3(0.70, 0.84, 0.95), exp(-y * 11.0));
          float s = max(dot(d, uSun), 0.0);
          c += vec3(1.0, 0.86, 0.62) * (pow(s, 9.0) * 0.10 + pow(s, 90.0) * 0.28 + smoothstep(0.9993, 0.9997, s) * 6.0);
          if (d.y > 0.015) {
            vec2 p = d.xz / (d.y + 0.16) * 1.15 + vec2(uT * 0.0035, uT * 0.0012);
            float base = fbm(p * 1.25), dens = smoothstep(0.585, 0.71, base + 0.10 * n(p * 0.42));
            float lit = clamp((fbm(p * 1.25 + uSun.xz * 0.13) - base) * 3.2 + 0.62, 0.0, 1.0);
            vec3 cl = mix(vec3(0.70, 0.78, 0.90), vec3(1.0, 0.99, 0.97), lit);
            c = mix(c, cl, dens * smoothstep(0.015, 0.16, d.y) * 0.92 * uClouds);
          }
          if (vD.y < 0.0) c = vec3(0.62, 0.72, 0.62);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  update(t: number) { this.u.uT.value = t; }
  /** Reflections and ambient light from this same sky. */
  environment(r: THREE.WebGLRenderer) {
    const p = new THREE.PMREMGenerator(r), s = new THREE.Scene();
    s.add(this.mesh);
    const t = p.fromScene(s, 0.03, 0.1, 10).texture;
    s.remove(this.mesh); p.dispose();
    return t;
  }
}

/** What car paint reflects: this sky over a dark tree line and the road, so the bodywork shows its curves. */
export function carReflections(r: THREE.WebGLRenderer, sky: Sky) {
  const p = new THREE.PMREMGenerator(r), s = new THREE.Scene(), rnd = seeded(12);
  const parent = sky.mesh.parent; s.add(sky.mesh);
  const flat = (c: number) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  s.add(new THREE.Mesh(new THREE.CircleGeometry(40, 32).rotateX(-Math.PI / 2).translate(0, -1.2, 0), flat(0x77797b)));
  for (let i = 0; i < 46; i++) { const a = (i / 46) * Math.PI * 2, h = 1.5 + rnd() * 2.6; const t = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 0.2), flat([0x3a4d2a, 0x4a5f35, 0x2f4022][i % 3])); t.position.set(Math.cos(a) * 15, h / 2 - 1.2, Math.sin(a) * 15); t.lookAt(0, t.position.y, 0); s.add(t); }
  const t = p.fromScene(s, 0.012, 0.1, 60).texture;
  s.remove(sky.mesh); parent?.add(sky.mesh); p.dispose();
  return t;
}

/** Distant tree lines and the Waikato hills, as two soft silhouettes around the horizon. */
export function buildHorizon(): THREE.Group {
  const g = new THREE.Group(), r = seeded(5);
  const ring = (radius: number, base: number, amp: number, color: number, rough: number, seg = 420) => {
    const ph = [r() * 9, r() * 9, r() * 9], pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * radius, z = Math.sin(a) * radius;
      const h = base + amp * (0.5 + 0.3 * Math.sin(a * 3 + ph[0]) + 0.2 * Math.sin(a * 7 + ph[1]) + 0.12 * Math.sin(a * 17 + ph[2])) + rough * r();
      pos.push(x, -8, z, x, h, z);
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }));
    m.renderOrder = -5; g.add(m);
  };
  ring(2100, 60, 130, 0x8fb0cc, 0);
  ring(1700, 24, 52, 0x86a9a8, 3);
  ring(1150, 10, 7, 0x6f9474, 7);
  return g;
}
