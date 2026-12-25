import * as THREE from 'three';
import { SITE, seeded, type TreeKind } from '../game/site';
import { FENCES } from '../game/layout';
import { SUN_DIR } from './sky';

type Look = { h: number; trunk: number; trunkCol: number; leaf: [number, number]; cards: number; size: number; shape: 'plane' | 'round' | 'cone' | 'tall' | 'bush' | 'umbrella' };
/** canopy radius 1 = the mapped radius; heights are per metre of radius */
const LOOK: Record<TreeKind, Look> = {
  p: { h: 2.65, trunk: 0.06, trunkCol: 0xc9bd9f, leaf: [0x5f8a2c, 0xa3b944], cards: 1150, size: 0.33, shape: 'plane' },
  b: { h: 1.75, trunk: 0.075, trunkCol: 0x6f5b47, leaf: [0x3d6f2a, 0x6d9a3c], cards: 460, size: 0.42, shape: 'round' },
  y: { h: 1.6, trunk: 0.06, trunkCol: 0x7b674f, leaf: [0x7fa036, 0xb9c653], cards: 300, size: 0.44, shape: 'umbrella' },
  r: { h: 1.65, trunk: 0.07, trunkCol: 0x5e4b3e, leaf: [0x6b3038, 0x9a5040], cards: 380, size: 0.42, shape: 'round' },
  c: { h: 2.9, trunk: 0.08, trunkCol: 0x66503d, leaf: [0x2b5232, 0x4a7344], cards: 520, size: 0.42, shape: 'cone' },
  w: { h: 3.0, trunk: 0.05, trunkCol: 0xd6d2c4, leaf: [0x86a348, 0xb5c46a], cards: 300, size: 0.46, shape: 'tall' },
  n: { h: 1.8, trunk: 0.085, trunkCol: 0x584a3c, leaf: [0x284c26, 0x476d34], cards: 460, size: 0.44, shape: 'round' },
  s: { h: 2.1, trunk: 0.045, trunkCol: 0x75624e, leaf: [0x66862f, 0xb07a3a], cards: 200, size: 0.48, shape: 'tall' },
};
const VARIANTS = 2;

const CUT = 0.42;
/**
 * Smaller copies of the leaf picture for distant trees. Plain shrinking blurs the gaps and changes how much leaf
 * survives the alpha cut, so each copy's alpha is scaled to keep the same leafy share as the original.
 */
function steadyMipmaps(t: THREE.CanvasTexture, full: HTMLCanvasElement) {
  const S = full.width; let a = Float32Array.from(full.getContext('2d')!.getImageData(0, 0, S, S).data, v => v / 255), n = S;
  const share = (d: Float32Array, k: number) => { let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > CUT) c++; return c / (d.length / 4); };
  const want = share(a, 1), levels: HTMLCanvasElement[] = [full];
  while (n > 1) {
    const h = n / 2, b = new Float32Array(h * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) {
      const o = (y * h + x) * 4; let w = 0;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((y * 2 + j) * n + x * 2 + i) * 4, al = a[q + 3]; w += al; for (let c = 0; c < 3; c++) b[o + c] += a[q + c] * al; }
      for (let c = 0; c < 3; c++) b[o + c] = w > 0 ? b[o + c] / w : 0.8;
      b[o + 3] = w / 4;
    }
    let lo = 0.2, hi = 6; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (share(b, m) < want) lo = m; else hi = m; }
    const c = document.createElement('canvas'); c.width = c.height = h; const g = c.getContext('2d')!, im = g.createImageData(h, h);
    // never fully clear, or the canvas would forget the leaf colour and leave dark fringes
    for (let i = 0; i < b.length; i++) im.data[i] = i % 4 === 3 ? Math.max(3, Math.min(255, b[i] * hi * 255)) : b[i] * 255;
    g.putImageData(im, 0, 0); levels.push(c); a = b; n = h;
  }
  t.mipmaps = levels; t.generateMipmaps = false;
}

/** a clump of painted leaves with soft edges */
function leafTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, r = seeded(21);
  for (let i = 0; i < 74; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.37, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, l = 21 + r() * 17, w = l * (0.42 + r() * 0.16);
    const v = 176 + (i / 74) * 79; g.fillStyle = `rgb(${v},${v},${v * 0.96})`;
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.6);
    g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -w, l / 2, 0); g.quadraticCurveTo(0, w, -l / 2, 0); g.fill();
    g.strokeStyle = 'rgba(90,90,80,.35)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l / 2, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 2; steadyMipmaps(t, c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const windUniform = { value: 0 };

/**
 * A canopy's outer leaves are always drawn, at the same size and place. Its inner ones, hidden behind them, shrink
 * away one by one between these distances (metres); past that only the outer share is drawn.
 */
const HOLLOW = { from: 75, to: 130, outer: 0.7 };

function leafMaterial(map: THREE.Texture, shadeEnd = 90, hollows = false) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: CUT });
  if (hollows) m.defines = { HOLLOWS: '' };
  m.onBeforeCompile = s => {
    s.uniforms.uWind = windUniform; s.uniforms.uSunV = { value: SUN_DIR };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uWind; varying vec3 vWN; varying vec3 vEye;
#ifdef HOLLOWS
  attribute vec4 clump;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef HOLLOWS
        { float t = clamp((distance((modelMatrix * instanceMatrix[3]).xz, cameraPosition.xz) - ${HOLLOW.from.toFixed(1)}) / ${(HOLLOW.to - HOLLOW.from).toFixed(1)}, 0.0, 1.0);
          transformed = mix(clump.xyz, transformed, clump.w < ${HOLLOW.outer.toFixed(3)} ? 1.0 : clamp((mix(1.15, ${HOLLOW.outer.toFixed(3)}, t) - clump.w) / 0.15, 0.0, 1.0)); }
        #endif
        vec3 iw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        float sway = 0.018 * max(0.0, position.y) ;
        transformed.x += sway * sin(uWind * 1.3 + iw.x * 0.11 + iw.z * 0.07) + 0.014 * sin(uWind * 4.1 + iw.x * 1.7 + iw.y * 2.1);
        transformed.z += sway * cos(uWind * 1.1 + iw.z * 0.13) + 0.014 * cos(uWind * 3.7 + iw.z * 1.9);
        vWN = normalize(mat3(instanceMatrix) * normal); vEye = (viewMatrix * vec4(iw, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV; varying vec3 vWN; varying vec3 vEye;')
      // canopy normals always point out of the canopy, whichever side of a card we see
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <alphatest_fragment>', `// only leaves right between the camera and the car dissolve, so they never block the view and the rest stay put
        { float keep = max(smoothstep(8.0, 11.0, -vEye.z), smoothstep(1.8, 3.4, length(vEye.xy)));
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keep + 0.001) discard; }
        #include <alphatest_fragment>`)
      // the shadow map only covers the ground near the camera: blend to an even shade before its edge crosses a tree
      // (one soft tap is plenty on leaves, and none are needed once the even shade has taken over)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap.*?vDirectionalShadowCoord\[ i \] \)/, 'leafShade(directionalShadowMap[ i ], vDirectionalShadowCoord[ i ].xyz)'))
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>
        #ifdef USE_SHADOWMAP
        float leafShade(sampler2DShadow map, vec3 c) {
          float far = smoothstep(${(shadeEnd * 0.5).toFixed(1)}, ${shadeEnd.toFixed(1)}, length(vEye));
          if (far >= 1.0) return 0.62;
          float lit = any(lessThan(c.xy, vec2(0.0))) || any(greaterThan(c.xy, vec2(1.0))) ? 1.0 : texture(map, vec3(c.xy, c.z - 0.0004));
          return mix(lit, 0.62, far);
        }
        #endif`)
      // sunlight glowing through the leaves
      .replace('#include <opaque_fragment>', `{ float back = max(0.0, dot(-normalize(vWN), uSunV)); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.95, 0.45) * (0.10 + back * 0.34); }
        #include <opaque_fragment>`);
  };
  return m;
}

/** flaking, mottled bark */
function barkMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position * length(instanceMatrix[1].xyz) + instanceMatrix[3].xyz * 0.37;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLp; float bh(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
float bn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(bh(i), bh(i+vec3(1,0,0)), f.x), mix(bh(i+vec3(0,1,0)), bh(i+vec3(1,1,0)), f.x), f.y), mix(mix(bh(i+vec3(0,0,1)), bh(i+vec3(1,0,1)), f.x), mix(bh(i+vec3(0,1,1)), bh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float a = bn(vLp * vec3(4.2, 2.0, 4.2)), b = bn(vLp * vec3(11.0, 5.0, 11.0) + 9.0); float k = a * 0.7 + b * 0.3; diffuseColor.rgb *= mix(vec3(0.58, 0.60, 0.52), vec3(1.0), smoothstep(0.40, 0.46, k)) * mix(1.0, 1.22, smoothstep(0.58, 0.63, k)) * (0.92 + 0.16 * b); }');
  };
  return m;
}

/** Leaf shadows with gaps that line up all the way down each sunbeam, so light dapples the road under trees. */
function shadeMaterial(map: THREE.Texture) {
  const m = new THREE.MeshDepthMaterial({ map, alphaTest: CUT, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRay;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 q = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vRay = q.xz - vec2(${(SUN_DIR.x / SUN_DIR.y).toFixed(4)}, ${(SUN_DIR.z / SUN_DIR.y).toFixed(4)}) * q.y; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vRay; float sh(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(sh(i), sh(i+vec2(1,0)), f.x), mix(sh(i+vec2(0,1)), sh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (sn(vRay * 1.7) * 0.6 + sn(vRay * 0.62 + 7.0) * 0.4 > 0.575) discard;');
  };
  return m;
}

/** clipped hedges: a dark core wrapped in the same leaves as the trees */
export function buildHedges() {
  const r = seeded(63), pos: number[] = [], nor: number[] = [], uv: number[] = [], cl: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (const f of FENCES) if (f.kind === 'hedge') for (let i = 0; i < f.pts.length - 1; i++) {
    const p = f.pts[i], q = f.pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), tx = (q.x - p.x) / l, tz = (q.z - p.z) / l, W = 0.55;
    for (let k = 0; k < l * 95; k++) {
      const t = r() * l, u = r(), top = u < 0.38, sd = r() < 0.5 ? -1 : 1, across = top ? (r() * 2 - 1) * W : sd * W * (0.9 + r() * 0.15), y = top ? f.h * (0.94 + r() * 0.08) : 0.08 + r() * (f.h - 0.08);
      const x = p.x + tx * t - tz * across, z = p.z + tz * t + tx * across, n = new THREE.Vector3(top ? -tz * across * 0.7 : -tz * sd, top ? 1 : 0.25, top ? tx * across * 0.7 : tx * sd).normalize();
      const fc = n.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize(), A = new THREE.Vector3(0.3, 1, 0.1).cross(fc).normalize().applyAxisAngle(fc, r() * 6.3), B = fc.clone().cross(A), s = 0.17 + r() * 0.08, o = pos.length / 3;
      c.lerpColors(new THREE.Color(0x35602a), new THREE.Color(0x6c9440), r()).multiplyScalar(0.55 + 0.5 * (y / f.h));
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + (A.x * a + B.x * b) * s, y + (A.y * a + B.y * b) * s, z + (A.z * a + B.z * b) * s); nor.push(n.x, n.y, n.z); uv.push((a + 1) / 2, (b + 1) / 2); cl.push(c.r, c.g, c.b); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx);
  const m = new THREE.InstancedMesh(g, leafMaterial(leafTexture()), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true;
  return m;
}

interface Proto { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; shade: THREE.BufferGeometry }

function proto(k: TreeKind, variant: number, small: boolean): Proto {
  const L = LOOK[k], r = seeded(k.charCodeAt(0) * 31 + variant * 977);
  const H = L.h;                                  // everything is built for canopy radius 1 and scaled per tree
  // canopy as a set of blobs
  const blobs: [number, number, number, number][] = [];
  const ring = (n: number, y: number, R: number, br: number) => { const o = r() * 6; for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.283 + (r() - 0.5) * 0.5; blobs.push([Math.cos(a) * R, y + (r() - 0.5) * 0.12, Math.sin(a) * R, br * (0.85 + r() * 0.3)]); } };
  if (L.shape === 'plane') { ring(6, H * 0.47, 0.72, 0.36); ring(6, H * 0.63, 0.66, 0.42); ring(5, H * 0.8, 0.42, 0.42); blobs.push([0, H * 0.92, 0, 0.36], [0, H * 0.68, 0, 0.45]); }
  else if (L.shape === 'round') { ring(6, H * 0.42, 0.62, 0.40); ring(5, H * 0.62, 0.52, 0.46); ring(3, H * 0.8, 0.24, 0.40); blobs.push([0, H * 0.56, 0, 0.5]); }
  else if (L.shape === 'umbrella') { ring(7, H * 0.58, 0.68, 0.32); ring(4, H * 0.76, 0.34, 0.36); blobs.push([0, H * 0.8, 0, 0.34]); }
  else if (L.shape === 'tall') { for (let i = 0; i < 6; i++) { const f = i / 5; ring(i < 5 ? 3 : 1, H * (0.3 + 0.62 * f), 0.42 * Math.sin(0.5 + f * 2.2), 0.42 * (1 - f * 0.35)); } }
  else { for (let i = 0; i < 9; i++) { const f = i / 8, R = 0.86 * (1 - f) + 0.05; ring(Math.max(1, Math.round(6 * (1 - f))), H * (0.16 + 0.78 * f), R * 0.62, 0.16 + R * 0.36); } }
  const c0 = new THREE.Color(L.leaf[0]), c1 = new THREE.Color(L.leaf[1]), col = new THREE.Color();
  const cy = blobs.reduce((a, b) => a + b[1], 0) / blobs.length, yMin = Math.min(...blobs.map(b => b[1] - b[3])), yMax = Math.max(...blobs.map(b => b[1] + b[3]));
  /** how much foliage hides a point from the side it is easiest to see from, all the way round */
  const cover = (x: number, y: number, z: number) => {
    let least = 1e9;
    for (let i = 0; i < 16; i++) {
      const dx = Math.cos(i * 0.3927), dz = Math.sin(i * 0.3927); let sum = 0;
      for (const [bx, by, bz, br] of blobs) { const ox = x - bx, oy = y - by, oz = z - bz, b = ox * dx + oz * dz, q = b * b - (ox * ox + oy * oy + oz * oz - br * br); if (q > 0) { const h = Math.sqrt(q); sum += Math.max(0, h - b) - Math.max(0, -h - b); } }
      least = Math.min(least, sum);
    }
    return least;
  };
  const cards = (n: number, size: number) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], cl: number[] = [], idx: number[] = [];
    const vol = blobs.map(b => b[3] ** 2), tot = vol.reduce((a, b) => a + b, 0);
    const N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3();
    const clump: number[] = [], depth: number[] = [];
    for (let i = 0; i < n; i++) {
      let q = r() * tot, bi = 0; while (q > vol[bi] && bi < blobs.length - 1) q -= vol[bi++];
      const b = blobs[bi], u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u);
      D.set(s * Math.cos(a), u * 0.86, s * Math.sin(a));
      const rad = b[3] * (0.62 + 0.42 * r());
      P.set(b[0], b[1], b[2]).addScaledVector(D, rad);
      depth.push(cover(P.x, P.y, P.z));
      N.copy(D).multiplyScalar(0.55).add(A.set(P.x, (P.y - cy) * 0.8, P.z).multiplyScalar(0.8)).normalize();
      // card plane: roughly facing outwards with plenty of tumble
      const f = D.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize();
      A.set(0, 1, 0).cross(f); if (A.lengthSq() < 0.01) A.set(1, 0, 0); A.normalize().applyAxisAngle(f, r() * 6.283); B.crossVectors(f, A);
      const sz = size * (0.72 + r() * 0.5) * 0.5;
      const inner = Math.min(1, P.distanceTo(new THREE.Vector3(0, cy, 0)) / 0.9), low = (P.y - yMin) / (yMax - yMin);
      const shade = (0.50 + 0.28 * inner + 0.34 * low) * (0.86 + r() * 0.28);
      col.lerpColors(c0, c1, Math.min(1, Math.max(0, 0.12 + low * 0.45 + (r() - 0.35) * 0.62))).multiplyScalar(shade);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(P.x + (A.x * x + B.x * y) * sz, P.y + (A.y * x + B.y * y) * sz, P.z + (A.z * x + B.z * y) * sz);
        nor.push(N.x, N.y, N.z); uv.push((x + 1) / 2, (y + 1) / 2); cl.push(col.r, col.g, col.b); clump.push(P.x, P.y, P.z, 0);
      }
    }
    // outermost clumps first
    depth.map((_, i) => i).sort((a, b) => depth[a] - depth[b]).forEach((c, i) => { const o = c * 4; for (let k = 0; k < 4; k++) clump[(o + k) * 4 + 3] = i / n; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('clump', new THREE.Float32BufferAttribute(clump, 4));
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx);
    return g;
  };
  return { wood: wood(L, blobs, r), leaves: small ? cards(Math.round(L.cards * 0.6), L.size * 1.25) : cards(L.cards, L.size), shade: cards(Math.round(L.cards * 0.2), L.size * 1.95) };
}

/** trunk with a flared foot, forking into a branch for each low blob; plane trees get their mottled bark */
function wood(L: Look, blobs: number[][], r: () => number) {
  const pos: number[] = [], nor: number[] = [], cl: number[] = [], base = new THREE.Color(L.trunkCol), c = new THREE.Color();
  const limb = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg: number, dark = 1) => {
    const d = b.clone().sub(a).normalize(), u = new THREE.Vector3(0, 0, 1).cross(d); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u);
    const steps = seg > 8 ? 5 : 3;
    for (let j = 0; j < steps; j++) for (let i = 0; i < seg; i++) {
      const P = (ii: number, jj: number): [THREE.Vector3, THREE.Vector3] => { const t = jj / steps, an = (ii / seg) * 6.283, n = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)); return [a.clone().lerp(b, t).addScaledVector(n, ra + (rb - ra) * t), n]; };
      const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      c.copy(base).multiplyScalar(dark);
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k][0].x, q[k][0].y, q[k][0].z); nor.push(q[k][1].x, q[k][1].y, q[k][1].z); cl.push(c.r, c.g, c.b); }
    }
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), t = L.trunk;
  const forkY = L.shape === 'plane' ? L.h * 0.205 : L.shape === 'cone' || L.shape === 'tall' ? L.h * 0.85 : L.h * 0.26;
  limb(V(0, -0.02, 0), V(0, 0.09, 0), t * 1.55, t * 1.08, 14);
  limb(V(0, 0.09, 0), V(0, forkY, 0), t * 1.08, L.shape === 'cone' || L.shape === 'tall' ? t * 0.3 : t * 0.86, 14);
  if (L.shape === 'plane' || L.shape === 'round' || L.shape === 'umbrella') {
    for (const b of blobs) {
      if (r() < 0.25) continue;
      const end = V(b[0], b[1], b[2]), mid = V(b[0] * 0.42, forkY + (b[1] - forkY) * 0.62, b[2] * 0.42), k = L.shape === 'plane' ? 0.42 : 0.42;
      limb(V(0, forkY * (0.9 + r() * 0.1), 0), mid, t * k, t * k * 0.62, 8, 0.95); limb(mid, end, t * k * 0.62, t * 0.12, 6, 0.85);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  return g;
}

/**
 * Every tree on the map, instanced by kind. A tree has one canopy at every distance, so nothing changes shape as
 * you drive up to it; only its shadow is thrown by a lighter set of leaves.
 */
export class Trees {
  readonly group = new THREE.Group();
  private sets: { list: { m: THREE.Matrix4; x: number; z: number; d: number; c: THREE.Color }[]; wood: THREE.InstancedMesh; leaves: THREE.InstancedMesh; outer: THREE.InstancedMesh; caster: THREE.InstancedMesh }[] = [];
  private shade: THREE.Material | null = null;
  private lx = 1e9; private lz = 1e9; private la = 0;

  constructor(small: boolean, private shadeEnd: number) {
    const leaf = leafMaterial(leafTexture(), shadeEnd, true), bark = barkMaterial(), unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const by = new Map<string, { m: THREE.Matrix4; x: number; z: number; d: number; c: THREE.Color }[]>(), r = seeded(99);
    for (const [x, z, rad, k] of SITE.trees) {
      const v = Math.floor(r() * VARIANTS), key = k + v, s = rad * (0.95 + r() * 0.12);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.283), new THREE.Vector3(s, s * (0.92 + r() * 0.18), s));
      const t = 0.88 + r() * 0.24; let l = by.get(key); if (!l) by.set(key, (l = []));
      l.push({ m, x, z, d: 0, c: new THREE.Color(t * (0.96 + r() * 0.1), t, t * (0.9 + r() * 0.12)) });
    }
    for (const [key, list] of by) {
      const p = proto(key[0] as TreeKind, Number(key[1]), small), mk = (g: THREE.BufferGeometry, mat: THREE.Material) => { const m = new THREE.InstancedMesh(g, mat, list.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; };
      if (!this.shade) this.shade = shadeMaterial(leaf.map!);
      const shell = p.leaves.clone(), all = p.leaves.index!; shell.setIndex(Array.from(all.array.slice(0, Math.ceil((all.count / 6) * HOLLOW.outer) * 6)));
      const set = { list, wood: mk(p.wood, bark), leaves: mk(p.leaves, leaf), outer: mk(shell, leaf), caster: mk(p.shade, unseen) };
      set.leaves.castShadow = set.outer.castShadow = false; set.leaves.renderOrder = 1; set.outer.renderOrder = 2; // after the ground and buildings that hide them
      set.caster.receiveShadow = false;
      set.caster.customDepthMaterial = this.shade;
      list.forEach((t, i) => { set.wood.setMatrixAt(i, t.m); set.leaves.setColorAt(i, t.c); set.outer.setColorAt(i, t.c); });
      this.sets.push(set);
    }
  }

  /** Skip trees behind the camera, and shadows too far off to land on anything in view. */
  update(x: number, z: number, dx: number, dz: number, force = false) {
    const look = Math.atan2(dz, dx);
    if (!force && Math.hypot(x - this.lx, z - this.lz) < 4 && Math.abs(Math.sin(look - this.la)) < 0.1) return;
    this.lx = x; this.lz = z; this.la = look;
    for (const s of this.sets) {
      let n = 0, f = 0, w = 0, g = 0; const cast = this.shadeEnd * 1.9;
      // nearest first, so leaves hidden behind closer trees are never shaded
      for (const t of s.list) t.d = Math.hypot(t.x - x, t.z - z);
      s.list.sort((a, b) => a.d - b.d);
      for (const t of s.list) {
        const ox = t.x - x, oz = t.z - z, d = t.d;
        if (d > 45 && ox * dx + oz * dz < -d * 0.35 - 10 && (dx || dz)) continue; // well behind the camera
        if (d < 260) s.wood.setMatrixAt(w++, t.m);
        if (d < cast) s.caster.setMatrixAt(f++, t.m);
        if (d > 30 && ox * dx + oz * dz < d * 0.3 - 14 && (dx || dz)) continue; // out of view to the side, though its shadow may not be
        if (d < HOLLOW.to + 5) { s.leaves.setMatrixAt(n, t.m); s.leaves.setColorAt(n++, t.c); } else { s.outer.setMatrixAt(g, t.m); s.outer.setColorAt(g++, t.c); }
      }
      for (const [m, c] of [[s.wood, w], [s.leaves, n], [s.outer, g], [s.caster, f]] as [THREE.InstancedMesh, number][]) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  }
}
