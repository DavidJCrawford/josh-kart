import * as THREE from 'three';
import { groundUniforms } from './ground';
import { seeded } from '../game/site';
import { windUniform } from './trees';

/** Tufts of grass that follow the camera; the vertex shader hides any that would land on tarmac, paths or buildings. */
export class Grass {
  readonly mesh: THREE.InstancedMesh;
  private u = { uCam: { value: new THREE.Vector2() }, uArea: { value: 84 } };
  constructor(count: number) {
    const r = seeded(77), pos: number[] = [], up: number[] = [], idx: number[] = [];
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.283, d = r() * 0.45, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.283, w = 0.05 + r() * 0.03, h = 0.6 + r() * 0.5, lx = (r() - 0.5) * 0.5, lz = (r() - 0.5) * 0.5, o = pos.length / 3;
      const cx = Math.cos(b) * w, cz = Math.sin(b) * w;
      pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + lx * 0.35 + cx * 0.7, h * 0.55, z + lz * 0.35 + cz * 0.7, x + lx * 0.35 - cx * 0.7, h * 0.55, z + lz * 0.35 - cz * 0.7, x + lx, h, z + lz);
      up.push(0, 0, 0.55, 0.55, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('up', new THREE.Float32BufferAttribute(up, 1)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) off.set([r(), r(), r(), r()], i * 4);
    g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4));
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, groundUniforms, this.u, { uWind: windUniform });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 off; attribute float up; uniform vec2 uCam; uniform float uArea, uWind; uniform sampler2D uMask, uZones, uNoise; uniform vec3 uExtent; varying vec3 vG; varying float vUp;`)
        .replace('#include <begin_vertex>', `
        vec2 w = (off.xy + floor(uCam / uArea - off.xy + 0.5)) * uArea;
        vec2 muv = (w - uExtent.xy) / uExtent.z; vec4 m = texture2D(uMask, muv); vec3 zn = texture2D(uZones, muv).rgb;
        float n1 = texture2D(uNoise, w / 90.0).r, n2 = texture2D(uNoise, w / 23.0).g;
        float dry = clamp(zn.r + 0.05 + zn.g * 0.16 + (n1 - 0.5) * 0.35 + (n2 - 0.5) * 0.5, 0.0, 1.0);
        float keep = step((m.r - 0.5) * 8.0, -0.28) * step((m.g - 0.5) * 8.0, -0.12) * step((m.b - 0.5) * 8.0, -0.3) * step(zn.b, 0.4 + off.w * 0.2);
        float d = distance(w, uCam), fade = 1.0 - smoothstep(uArea * 0.36, uArea * 0.5, d);
        float hgt = mix(0.075, 0.30, smoothstep(0.28, 0.75, zn.r + (n2 - 0.5) * 0.3)) * (0.6 + off.z * 0.8);
        float a = off.w * 6.283; mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));
        vec3 transformed = vec3(0.0); transformed.xz = rot * position.xz * (0.22 + hgt * 2.3); transformed.y = position.y * hgt;
        transformed.x += up * up * hgt * 0.35 * sin(uWind * 2.0 + w.x * 0.35 + w.y * 0.2);
        transformed *= keep * fade; transformed.xz += w; transformed.y -= (1.0 - keep * fade) * 5.0;
        vec3 lush = mix(vec3(0.100, 0.215, 0.032), vec3(0.215, 0.335, 0.065), n2), straw = mix(vec3(0.40, 0.35, 0.14), vec3(0.56, 0.46, 0.21), n2);
        vG = mix(lush, straw, smoothstep(0.38, 0.95, dry) * 0.85) * (0.8 + off.z * 0.4) * mix(1.0, 0.82, zn.g); vUp = up;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vUp;').replace('#include <color_fragment>', 'diffuseColor.rgb = vG * mix(0.8, 1.25, vUp);')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    this.mesh = new THREE.InstancedMesh(g, mat, count);
    const id = new THREE.Matrix4(); for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, id);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  /** centre the patch a little ahead of the camera */
  update(x: number, z: number, dx: number, dz: number) { this.u.uCam.value.set(x + dx * 30, z + dz * 30); }
}
