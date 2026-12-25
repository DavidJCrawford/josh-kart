import * as THREE from 'three';
import { SITE, pairs, seeded } from '../game/site';
import type { Masks } from '../game/masks';
import { Builder } from './materials';

/** Four channels of tiling noise at different grain sizes, so the ground shader needs no maths-heavy noise. */
function noiseTexture() {
  const N = 256, r = seeded(11), d = new Uint8Array(N * N * 4);
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, () => r());
    return (x: number, y: number) => {
      const fx = (x / N) * cells, fy = (y / N) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const q = (a: number, b: number) => g[((b + cells) % cells) * cells + ((a + cells) % cells)];
      return (q(ix, iy) * (1 - tx) + q(ix + 1, iy) * tx) * (1 - ty) + (q(ix, iy + 1) * (1 - tx) + q(ix + 1, iy + 1) * tx) * ty;
    };
  };
  const a = layer(8), b = layer(16), c = layer(32), e = layer(64), f = layer(128), g = layer(256);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = 255 * (a(x, y) * 0.55 + b(x, y) * 0.3 + c(x, y) * 0.15);
    d[i + 1] = 255 * (c(x, y) * 0.5 + e(x, y) * 0.3 + f(x, y) * 0.2);
    d[i + 2] = 255 * (f(x, y) * 0.45 + g(x, y) * 0.55);
    d[i + 3] = 255 * g(x, y);
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export const groundUniforms = { uMask: { value: null as THREE.Texture | null }, uZones: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null }, uExtent: { value: new THREE.Vector3(...SITE.extent) } };

const FRAG = /* glsl */`
{
  vec2 wp = vWp;
  vec2 muv = (wp - uExtent.xy) / uExtent.z;
  vec4 m = texture2D(uMask, muv);
  float dRoad = (m.r - 0.5) * 8.0, dPath = (m.g - 0.5) * 8.0, dBld = (m.b - 0.5) * 8.0;
  vec3 zn = texture2D(uZones, muv).rgb;
  float inside = step(max(abs(muv.x - 0.5), abs(muv.y - 0.5)), 0.5);
  zn = mix(vec3(0.45, 0.0, 0.0), zn, inside);
  float n1 = texture2D(uNoise, wp / 90.0).r, n2 = texture2D(uNoise, wp / 23.0).g, n3 = texture2D(uNoise, wp / 5.3).b, n4 = texture2D(uNoise, wp / 1.7).b;
  float aa = max(fwidth(wp.x), fwidth(wp.y)) * 0.75 + 0.012;

  // grass: lush to summer-dry, with mottling
  float dry = clamp(zn.r + 0.05 + zn.g * 0.16 + (n1 - 0.5) * 0.35 + (n2 - 0.5) * 0.5, 0.0, 1.0);
  vec3 lush = mix(vec3(0.100, 0.205, 0.032), vec3(0.205, 0.315, 0.060), n2);
  vec3 straw = mix(vec3(0.38, 0.33, 0.13), vec3(0.52, 0.43, 0.19), n2);
  vec3 g = mix(lush, straw, smoothstep(0.38, 0.95, dry) * 0.85);
  g *= 0.80 + 0.40 * n3; g *= 0.88 + 0.24 * n4;
  g *= mix(1.0, 0.80, zn.g);
  vec3 soil = mix(vec3(0.24, 0.19, 0.135), vec3(0.42, 0.37, 0.30), n3) * (0.8 + 0.4 * n4);
  g = mix(g, soil, smoothstep(0.25, 0.65, zn.b + (n3 - 0.5) * 0.35));
  // worn, dusty verge right beside the kerb
  g = mix(g, soil * 1.15, 0.45 * smoothstep(-0.55, -0.1, dRoad + (n3 - 0.5) * 0.5) * step(dRoad, 0.0));
  g *= mix(0.62, 1.0, smoothstep(0.0, 1.3, -dBld));

  // footpaths: pale concrete with joints
  vec3 path = vec3(0.50, 0.485, 0.45) * (0.86 + 0.22 * n2) * (0.93 + 0.14 * n4);
  float inPath = smoothstep(-aa, aa, dPath);
  g = mix(g, path, inPath);

  // asphalt: patched, speckled, darker down the edges
  vec3 tar = mix(vec3(0.135, 0.137, 0.142), vec3(0.225, 0.224, 0.220), n1 * 0.55 + n2 * 0.45);
  tar *= 0.86 + 0.28 * n4;
  float speck = texture2D(uNoise, wp / 0.9).a; tar += 0.06 * smoothstep(0.72, 0.9, speck) * (1.0 - smoothstep(0.02, 0.08, aa));
  tar = mix(tar, tar * vec3(0.72, 0.70, 0.66), smoothstep(0.9, 0.05, dRoad) * (0.5 + 0.5 * n2));
  tar *= mix(1.0, 0.86, zn.g);
  float road = smoothstep(-aa, aa, dRoad);
  vec3 col = mix(g, tar, road);
  diffuseColor.rgb = col;
  gRough = mix(0.96, 0.82, road);
}`;

/** One big plane whose shader paints roads, paths and grass from the signed-distance masks, crisp at any distance. */
export function buildGround(masks: Masks): THREE.Mesh {
  const t = new THREE.DataTexture(masks.ground.data, masks.ground.size, masks.ground.size);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const z = new THREE.DataTexture(masks.zones.data, masks.zones.size, masks.zones.size);
  z.magFilter = THREE.LinearFilter; z.minFilter = THREE.LinearFilter; z.needsUpdate = true;
  groundUniforms.uMask.value = t; groundUniforms.uZones.value = z; groundUniforms.uNoise.value = noiseTexture();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.35 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, groundUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp; uniform sampler2D uMask, uZones, uNoise; uniform vec3 uExtent; float gRough;')
      .replace('#include <color_fragment>', FRAG).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;');
  };
  const geo = new THREE.PlaneGeometry(4400, 4400, 1, 1).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** Raised concrete kerbs along every asphalt edge. */
export function buildKerbs(b: Builder) {
  const H = 0.11, W = 0.16;
  for (const k of SITE.kerbs) {
    const p = pairs(k);
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], c = p[i + 1], dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      const nx = (-dz / l) * W * 0.5, nz = (dx / l) * W * 0.5, n: [number, number, number] = [-dz / l, 0, dx / l];
      const col = i % 5 === 0 ? 0xb3afa6 : 0xbdb9b0;
      b.quad([a.x + nx, H, a.z + nz], [c.x + nx, H, c.z + nz], [c.x - nx, H, c.z - nz], [a.x - nx, H, a.z - nz], [0, 1, 0], col);
      b.quad([a.x + nx, 0, a.z + nz], [c.x + nx, 0, c.z + nz], [c.x + nx, H, c.z + nz], [a.x + nx, H, a.z + nz], n, 0xc4c0b8);
      b.quad([a.x - nx, 0, a.z - nz], [c.x - nx, 0, c.z - nz], [c.x - nx, H, c.z - nz], [a.x - nx, H, a.z - nz], [-n[0], 0, -n[2]], 0xc4c0b8);
    }
  }
}

/** Stormwater ponds. */
export function buildWater(): THREE.Mesh {
  const shapes = SITE.water.map(w => new THREE.Shape(pairs(w).map(p => new THREE.Vector2(p.x, -p.z))));
  const g = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3b4a3f, roughness: 0.08, metalness: 0.35 }));
  m.position.y = 0.03; m.receiveShadow = true;
  return m;
}
