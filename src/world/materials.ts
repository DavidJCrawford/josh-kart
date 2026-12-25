import * as THREE from 'three';

/** Surface patterns, drawn in the shader from metre-scale UVs so everything shares one material. */
export const PAT = { plain: 0, corrugated: 1, boards: 2, brick: 3, roof: 4, panels: 5, concrete: 6, glass: 7, gloss: 8, stone: 9, aggregate: 10, tiles: 11, block: 12, vboards: 13 } as const;

const HEAD_V = /* glsl */`attribute float pat; varying float vPat; varying vec2 vMu; varying float vWy;`;
const HEAD_F = /* glsl */`varying float vPat; varying vec2 vMu; varying float vWy;
float ph1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`;
const COLOR = /* glsl */`
#include <color_fragment>
{
  int P = int(vPat + 0.5);
  vec2 fw = fwidth(vMu);
  float k = 1.0;
  if (P == 1) k = 1.0 + 0.13 * sin(vMu.x * 33.0) * (1.0 - smoothstep(0.03, 0.09, fw.x));
  else if (P == 2) { float f = fract(vMu.y / 0.19); float a = 1.0 - smoothstep(0.03, 0.1, fw.y); k = 1.0 - a * 0.26 * smoothstep(0.16, 0.0, f) + a * 0.03 * f; }
  else if (P == 3) {
    vec2 b = vMu / vec2(0.24, 0.086); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 f = fract(b), id = floor(b);
    float a = 1.0 - smoothstep(0.02, 0.07, max(fw.x, fw.y));
    float m = max(step(f.x, 0.06), step(f.y, 0.13)); k = mix(1.0, mix(0.86 + 0.26 * ph1(id), 1.25, m), a);
  }
  else if (P == 4) k = 1.0 + 0.11 * sin(vMu.x * 26.0) * (1.0 - smoothstep(0.04, 0.12, fw.x)) - 0.05 * ph1(floor(vMu / vec2(0.8, 6.0)));
  else if (P == 5) { float f = abs(fract(vMu.x / 0.6) - 0.5); k = 1.0 - 0.3 * smoothstep(0.455, 0.48, f) * (1.0 - smoothstep(0.05, 0.2, fw.x)); }
  else if (P == 6) { vec2 f = abs(fract(vMu / vec2(3.0, 3.0)) - 0.5); k = 1.0 - 0.18 * smoothstep(0.488, 0.495, max(f.x, f.y)) * (1.0 - smoothstep(0.05, 0.3, max(fw.x, fw.y))) - 0.05 * ph1(floor(vMu * 1.3)); }
  else if (P == 9) { vec2 g = vMu * 5.0; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g) - 0.5; float d = length(f + (ph1(floor(g)) - 0.5) * 0.3); k = (0.62 + 0.6 * ph1(floor(g) + 3.0)) * mix(1.0, 0.45, smoothstep(0.36, 0.6, d)); }
  else if (P == 10) k = 0.86 + 0.28 * mix(ph1(floor(vMu * 16.0)), 0.5, smoothstep(0.03, 0.12, max(fw.x, fw.y)));
  else if (P == 11) { vec2 b = vMu / vec2(0.3, 0.34); float f = fract(b.y); float a = 1.0 - smoothstep(0.04, 0.16, max(fw.x, fw.y)); k = 1.0 - a * (0.28 * smoothstep(0.2, 0.0, f) + 0.1 * (0.5 + 0.5 * cos(b.x * 6.283))) + 0.07 * (ph1(floor(b)) - 0.5) * a; }
  else if (P == 12) { vec2 b = vMu / vec2(0.39, 0.19); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 f = fract(b); float a = 1.0 - smoothstep(0.02, 0.1, max(fw.x, fw.y)); float m = max(step(f.x, 0.035), step(f.y, 0.07)); k = mix(1.0, mix(0.95 + 0.08 * ph1(floor(b)), 0.80, m), a); }
  else if (P == 13) { float f = abs(fract(vMu.x / 0.17) - 0.5); k = 1.0 - 0.34 * smoothstep(0.40, 0.46, f) * (1.0 - smoothstep(0.02, 0.09, fw.x)) - 0.05 * (1.0 - smoothstep(0.09, 0.02, fw.x)); }
  diffuseColor.rgb *= k;
  // soft contact shading where walls meet the ground
  if (P != 7) diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(-0.1, 1.1, vWy));
}`;

function patch(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPat = pat; vMu = uv; vWy = (modelMatrix * vec4(position, 1.0)).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD_F}`)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; { int P = int(vPat + 0.5); if (P == 7) roughnessFactor = 0.06; else if (P == 8) roughnessFactor = 0.32; else if (P == 4 || P == 1) roughnessFactor = 0.55; }`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = metalness; if (int(vPat + 0.5) == 7) metalnessFactor = 0.55;`);
  };
  m.customProgramCacheKey = () => 'static-pat';
  return m;
}
export const staticMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }));

type V = [number, number, number];
const CELL = 110;
interface Buf { pos: number[]; nor: number[]; col: number[]; uv: number[]; pat: number[] }
const tmpC = new THREE.Color();
const rgbCache = new Map<number, V>();
const rgb = (hex: number): V => { let c = rgbCache.get(hex); if (!c) { tmpC.set(hex); rgbCache.set(hex, (c = [tmpC.r, tmpC.g, tmpC.b])); } return c; };

/** Collects static geometry into map-sized chunks that all share one material. */
export class Builder {
  private chunks = new Map<string, Buf>();
  private buf(x: number, z: number) {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let b = this.chunks.get(k);
    if (!b) this.chunks.set(k, (b = { pos: [], nor: [], col: [], uv: [], pat: [] }));
    return b;
  }

  tri(a: V, b: V, c: V, n: V, color: number, pat = 0, ua = [0, 0], ub = [0, 0], uc = [0, 0], at: V = a) {
    const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; }
    const q = this.buf(at[0], at[2]), k = rgb(color);
    q.pos.push(...a, ...b, ...c); q.nor.push(...n, ...n, ...n); q.col.push(...k, ...k, ...k); q.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); q.pat.push(pat, pat, pat);
  }
  quad(a: V, b: V, c: V, d: V, n: V, color: number, pat = 0, u: number[][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    this.tri(a, b, c, n, color, pat, u[0], u[1], u[2], a);
    this.tri(a, c, d, n, color, pat, u[0], u[2], u[3], a);
  }
  /** upright rectangle from (x0,z0) to (x1,z1), pushed `out` metres along its outward normal */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, nx: number, nz: number, color: number, pat = 0, out = 0) {
    const l = Math.hypot(x1 - x0, z1 - z0), ox = nx * out, oz = nz * out;
    this.quad([x0 + ox, y0, z0 + oz], [x1 + ox, y0, z1 + oz], [x1 + ox, y1, z1 + oz], [x0 + ox, y1, z0 + oz], [nx, 0, nz], color, pat, [[0, y0], [l, y0], [l, y1], [0, y1]]);
  }
  /** box centred at x,z with its base at y; hx along the heading */
  box(x: number, y: number, z: number, hx: number, h: number, hz: number, rot: number, color: number, pat = 0, topColor = color) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const p = (a: number, b: number): [number, number] => [x + a * c - b * s, z + a * s + b * c];
    const q = [p(-hx, -hz), p(hx, -hz), p(hx, hz), p(-hx, hz)], ns: [number, number][] = [[s, -c], [c, s], [-s, c], [-c, -s]];
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; this.wall(a[0], a[1], b[0], b[1], y, y + h, ns[i][0], ns[i][1], color, pat); }
    this.quad([q[0][0], y + h, q[0][1]], [q[1][0], y + h, q[1][1]], [q[2][0], y + h, q[2][1]], [q[3][0], y + h, q[3][1]], [0, 1, 0], topColor, pat === PAT.gloss ? pat : 0);
  }
  /** a thin square bar between two points */
  bar(a: V, b: V, t: number, color: number, pat = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    const u: V = [d[0] / l, d[1] / l, d[2] / l];
    const ref: V = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p: V, q: V): V => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let s = cross(u, ref); const sl = Math.hypot(...s); s = [s[0] / sl, s[1] / sl, s[2] / sl];
    const w = cross(s, u), h = t / 2;
    const add = (p: V, i: number, j: number): V => [p[0] + s[0] * h * i + w[0] * h * j, p[1] + s[1] * h * i + w[1] * h * j, p[2] + s[2] * h * i + w[2] * h * j];
    for (const [i0, j0, i1, j1, n] of [[-1, -1, 1, -1, w.map(v => -v)], [1, -1, 1, 1, s], [1, 1, -1, 1, w], [-1, 1, -1, -1, s.map(v => -v)]] as [number, number, number, number, V][])
      this.quad(add(a, i0, j0), add(a, i1, j1), add(b, i1, j1), add(b, i0, j0), n, color, pat);
  }
  cyl(x: number, y0: number, z: number, r0: number, r1: number, h: number, seg: number, color: number, pat = 0, cap = true, capColor = color) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, m = (a + b) / 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      this.quad([x + ca * r0, y0, z + sa * r0], [x + cb * r0, y0, z + sb * r0], [x + cb * r1, y0 + h, z + sb * r1], [x + ca * r1, y0 + h, z + sa * r1], [Math.cos(m), 0, Math.sin(m)], color, pat, [[a * r0, y0], [b * r0, y0], [b * r0, y0 + h], [a * r0, y0 + h]]);
      if (cap) this.tri([x, y0 + h, z], [x + ca * r1, y0 + h, z + sa * r1], [x + cb * r1, y0 + h, z + sb * r1], [0, 1, 0], capColor);
    }
  }

  build(cast = true): THREE.Group {
    const g = new THREE.Group();
    for (const b of this.chunks.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('pat', new THREE.Float32BufferAttribute(b.pat, 1));
      const m = new THREE.Mesh(geo, staticMat);
      m.castShadow = cast; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      g.add(m);
    }
    this.chunks.clear();
    return g;
  }
}
