import * as THREE from 'three';

const MAX_P = 500;

/** Pooled point particles (dust, smoke, turbo sparks) in a single draw call. */
export class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX_P * 3);
  private vel = new Float32Array(MAX_P * 3);
  private col = new Float32Array(MAX_P * 3);
  private size = new Float32Array(MAX_P);
  private alpha = new Float32Array(MAX_P);
  private life = new Float32Array(MAX_P);
  private maxLife = new Float32Array(MAX_P);
  private grow = new Float32Array(MAX_P);
  private next = 0;
  private geo = new THREE.BufferGeometry();
  private c = new THREE.Color();

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { scale: { value: 400 } },
      vertexShader: /* glsl */`
        attribute float size; attribute float alpha; attribute vec3 color;
        uniform float scale; varying float vA; varying vec3 vC;
        void main() {
          vA = alpha; vC = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying float vA; varying vec3 vC;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = dot(d, d) * 4.0;
          if (r > 1.0) discard;
          gl_FragColor = vec4(vC, vA * (1.0 - r));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setScale(viewportHeight: number, fovDeg: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = viewportHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, size: number, life: number, grow = 1.5) {
    const i = this.next; this.next = (this.next + 1) % MAX_P;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.c.set(color);
    this.col[i * 3] = this.c.r; this.col[i * 3 + 1] = this.c.g; this.col[i * 3 + 2] = this.c.b;
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grow[i] = grow;
  }

  update(dt: number) {
    for (let i = 0; i < MAX_P; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 1 - 2 * dt; this.vel[i * 3 + 2] *= 1 - 2 * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = k * 0.7;
    }
    for (const n of ['position', 'size', 'alpha', 'color']) (this.geo.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
  }

  clear() { this.life.fill(0); this.alpha.fill(0); }
}

const MAX_SKID = 700;

/** Ring buffer of skid-mark quads, one draw call. */
export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MAX_SKID * 4 * 3);
  private alpha = new Float32Array(MAX_SKID * 4);
  private next = 0;
  private geo = new THREE.BufferGeometry();
  private last: ({ x: number; z: number } | null)[] = [null, null];

  constructor() {
    const idx: number[] = [];
    for (let i = 0; i < MAX_SKID; i++) { const q = i * 4; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: /* glsl */`attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */`varying float vA; void main(){ gl_FragColor = vec4(0.08,0.07,0.07, vA); }`,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** wheel: 0 = left rear, 1 = right rear. Pass null to lift the pen. */
  add(wheel: 0 | 1, p: { x: number; z: number } | null, strength: number) {
    const prev = this.last[wheel];
    if (!p) { this.last[wheel] = null; return; }
    if (!prev) { this.last[wheel] = { ...p }; return; }
    const dx = p.x - prev.x, dz = p.z - prev.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) return;
    if (len > 4) { this.last[wheel] = { ...p }; return; }
    const nx = (-dz / len) * 0.2, nz = (dx / len) * 0.2;
    const i = this.next; this.next = (this.next + 1) % MAX_SKID;
    const o = i * 12;
    const y = 0.035;
    this.pos.set([prev.x - nx, y, prev.z - nz, prev.x + nx, y, prev.z + nz, p.x - nx, y, p.z - nz, p.x + nx, y, p.z + nz], o);
    const a = Math.min(0.42, strength * 0.42);
    this.alpha.set([a, a, a, a], i * 4);
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('alpha') as THREE.BufferAttribute).needsUpdate = true;
    this.last[wheel] = { ...p };
  }

  clear() { this.alpha.fill(0); this.last = [null, null]; (this.geo.getAttribute('alpha') as THREE.BufferAttribute).needsUpdate = true; }
}
