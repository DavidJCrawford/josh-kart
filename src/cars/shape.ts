import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Car modelling kit. Everything is in metres with x forward, y up and z to the right.
 * Bodies are lofts: a cross-section that changes along the car. Fine detail (glass, shut lines, lamps)
 * is painted on a Skin that is projected from the side, top, front and rear.
 */
export type Key = [number, number];
/** Smooth curve through [x, value] keys that never overshoots them. */
export function curve(keys: Key[]) {
  const k = [...keys].sort((a, b) => a[0] - b[0]), n = k.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x: number) => {
    if (x <= k[0][0]) return k[0][1];
    if (x >= k[n - 1][0]) return k[n - 1][1];
    let i = 0; while (x > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], t = (x - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * k[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
export type Curve = ReturnType<typeof curve>;

/** roughness, metalness, glow, and how it is coloured: 0 = own colour, 1 = car paint, 2 = from the skin */
export type Finish = [number, number, number, number];
export const F = {
  paint: [0.3, 0.1, 0, 1], skin: [0.3, 0, 0, 2], rubber: [0.9, 0, 0, 0], carbon: [0.42, 0.25, 0, 0], plastic: [0.7, 0, 0, 0], chrome: [0.07, 1, 0, 0],
  alloy: [0.24, 0.85, 0, 0], dark: [0.95, 0, 0, 0], gloss: [0.18, 0.1, 0, 0], glass: [0.04, 0.1, 0, 0], lamp: [0.1, 0, 1, 0], disc: [0.35, 0.8, 0, 0],
} satisfies Record<string, Finish>;

export type Chart = 'side' | 'left' | 'top' | 'front' | 'rear';
/** Maps car coordinates to the skin. */
export interface Charts { uv(chart: Chart, x: number, y: number, z: number): [number, number]; twoSides: boolean }

/** Growing triangle soup with everything the car material needs. */
export class Mesher {
  /** a far-off car: leave out what can't be seen */
  low = false;
  pos: number[] = []; nor: number[] = []; col: number[] = []; fin: number[] = []; uv: number[] = [];
  private c = new THREE.Color();
  constructor(readonly charts: Charts | null = null) {}

  /** Add a geometry in one colour, optionally on both sides of the car. */
  add(g: THREE.BufferGeometry, color: number, fin: Finish, o: { at?: [number, number, number]; rot?: [number, number, number]; mirror?: boolean; crease?: number } = {}) {
    let n = g.index ? g.toNonIndexed() : g;
    if (o.crease !== undefined) n = toCreasedNormals(n, o.crease);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
    n = n.clone().applyMatrix4(m);
    this.push(n.getAttribute('position').array, n.getAttribute('normal').array, color, fin);
    if (o.mirror) this.push(n.getAttribute('position').array, n.getAttribute('normal').array, color, fin, true);
    return this;
  }

  push(p: ArrayLike<number>, q: ArrayLike<number>, color: number, fin: Finish, flip = false, split = 0.72, topAt = 0.62, zone?: number[]) {
    this.c.set(color);
    const s = flip ? -1 : 1;
    for (let i = 0; i < p.length; i += 9) {
      const order = flip ? [0, 6, 3] : [0, 3, 6];
      let nx = 0, ny = 0, nz = 0;
      for (const k of order) { nx += q[i + k]; ny += q[i + k + 1]; nz += q[i + k + 2] * s; }
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const zn = zone?.[i / 9]; // 0 underneath, 1 flank, 2 upper
      const chart: Chart = nx > split ? 'front' : nx < -split ? 'rear' : (zn === undefined ? ny > topAt : zn === 2) ? 'top' : this.charts?.twoSides && nz < 0 ? 'left' : 'side';
      const under = fin[3] === 2 && (zn === undefined ? ny < -0.6 : zn === 0);
      for (const k of order) {
        this.pos.push(p[i + k], p[i + k + 1], p[i + k + 2] * s); this.nor.push(q[i + k], q[i + k + 1], q[i + k + 2] * s);
        if (under) { this.col.push(0.012, 0.012, 0.014); this.fin.push(0.9, 0, 0, 0); } else { this.col.push(this.c.r, this.c.g, this.c.b); this.fin.push(...fin); }
        this.uv.push(...(fin[3] === 2 && this.charts ? this.charts.uv(chart, p[i + k], p[i + k + 1], p[i + k + 2] * s) : [0, 0]));
      }
    }
  }

  merge(o: Mesher, at: [number, number, number] = [0, 0, 0], half = false) {
    for (let i = 0; i < o.pos.length; i += 3) {
      const s = half ? -1 : 1; // half = turned round to face the other side
      this.pos.push(o.pos[i] * s + at[0], o.pos[i + 1] + at[1], o.pos[i + 2] * s + at[2]); this.nor.push(o.nor[i] * s, o.nor[i + 1], o.nor[i + 2] * s);
    }
    this.col = this.col.concat(o.col); this.fin = this.fin.concat(o.fin); this.uv = this.uv.concat(o.uv);
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry(), set = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    set('position', this.pos, 3); set('normal', this.nor, 3); set('color', this.col, 3); set('finish', this.fin, 4); set('uv', this.uv, 2);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** A corner of a cross-section: z, y and how round it is. */
export type Corner = [number, number, number?];
export interface LoftOptions {
  xs: number[];
  /** outline at x. Symmetric: from the bottom centre round to the top centre. Ring: closed, anticlockwise seen from the front */
  sec(x: number): Corner[];
  ring?: boolean;
  /** pull points back as they get further from the centre, to curve the nose and tail in plan */
  bend?(x: number, z: number, y: number): number;
  /** holes: keep a point only where this is positive; |z| below `inner` is never cut */
  arches?: { x: number; y: number; r: number }[];
  inner?: number;
  arc?: number; seg?: number;
  caps?: [boolean, boolean];
  color?: number; fin?: Finish; capColor?: number; capFin?: Finish;
  mirror?: boolean; split?: number; topAt?: number;
  /** corner numbers where the underside ends and the upper surface starts, so the skin's views join on clean lines */
  zones?: [number, number];
  /** blend the end caps into the body instead of leaving a hard edge */
  softCaps?: boolean;
}

function outline(c: Corner[], ring: boolean, arc: number, seg: number): [number, number][] {
  const n = c.length, out: [number, number][] = [], at = (i: number) => c[(i + n) % n];
  const ends = (i: number) => { // where the rounding of corner i starts and stops
    const p = at(i), a = at(i - 1), b = at(i + 1);
    if (!ring && (i === 0 || i === n - 1)) return { s: p, e: p, p };
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.max(0.0015, p[2] ?? 0.02);
    const ta = Math.min(0.48, r / (la || 1)), tb = Math.min(0.48, r / (lb || 1));
    return { p, s: [p[0] + (a[0] - p[0]) * ta, p[1] + (a[1] - p[1]) * ta], e: [p[0] + (b[0] - p[0]) * tb, p[1] + (b[1] - p[1]) * tb] };
  };
  for (let i = 0; i < n; i++) {
    const { p, s, e } = ends(i);
    if (!ring && (i === 0 || i === n - 1)) out.push([p[0], p[1]]);
    else for (let k = 0; k <= arc; k++) { const t = k / arc, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
    if (ring || i < n - 1) { const q = ends(i + 1).s; for (let k = 1; k < seg; k++) out.push([e[0] + ((q[0] - e[0]) * k) / seg, e[1] + ((q[1] - e[1]) * k) / seg]); }
  }
  if (ring) out.push(out[0]);
  return out;
}

/** Skin a surface over cross-sections and add it to the mesh. */
export function loft(m: Mesher, o: LoftOptions) {
  const xs = [...o.xs].sort((a, b) => b - a), ring = !!o.ring, rows = xs.map(x => outline(o.sec(x), ring, o.arc ?? 4, o.seg ?? 2)), J = rows[0].length, I = xs.length;
  const P: number[] = [], N = new Float32Array(I * J * 3);
  rows.forEach((r, i) => r.forEach(([z, y]) => P.push(xs[i] - (o.bend?.(xs[i], z, y) ?? 0), y, z)));
  const id = (i: number, j: number) => (i * J + j) * 3, tris: [number, number, number][] = [];
  for (let i = 0; i < I - 1; i++) for (let j = 0; j < J - 1; j++) for (const t of [[id(i, j), id(i, j + 1), id(i + 1, j)], [id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]] as [number, number, number][]) {
    const [a, b, c] = t, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) continue;
    for (const v of t) { N[v] += nx; N[v + 1] += ny; N[v + 2] += nz; }
    tris.push([a, b, c]);
  }
  for (let i = 0; i < I; i++) {
    if (ring) for (let k = 0; k < 3; k++) N[id(i, 0) + k] = N[id(i, J - 1) + k] = N[id(i, 0) + k] + N[id(i, J - 1) + k];
    else for (const j of [0, J - 1]) if (Math.abs(P[id(i, j) + 2]) < 1e-4) N[id(i, j) + 2] = 0;
  }
  for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; }

  if (o.softCaps) for (const i of [0, I - 1]) for (let j = 0; j < J; j++) { const v = id(i, j); N[v] += i ? -1.1 : 1.1; const l = Math.hypot(N[v], N[v + 1], N[v + 2]); N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; }

  // which part of the outline each column of triangles belongs to (corner k is the middle of its rounding)
  const arc = o.arc ?? 4, seg = o.seg ?? 2, mid = (k: number) => 1 + (seg - 1) + (k - 1) * (arc + 1 + seg - 1) + arc / 2;
  const zoneOf = (j: number) => (!o.zones ? undefined : j < mid(o.zones[0]) + arc / 2 - 0.01 ? 0 : j < mid(o.zones[1]) - 0.01 ? 1 : 2);
  type V = number[]; // x y z nx ny nz
  let polys: { p: V[]; z?: number }[] = tris.map(t => ({ p: t.map(v => [P[v], P[v + 1], P[v + 2], N[v], N[v + 1], N[v + 2]]), z: zoneOf(Math.min(...t.map(v => (v / 3) % J))) }));
  for (const a of o.arches ?? []) {
    const f = (v: V) => Math.hypot(v[0] - a.x, v[1] - a.y) - a.r;
    polys = polys.flatMap(({ p, z }) => {
      const d = p.map(f);
      if (z === 2 || d.every(q => q >= 0) || p.every(v => v[2] < (o.inner ?? 0.4))) return [{ p, z }];
      const out: V[] = [];
      p.forEach((v, i) => { const w = p[(i + 1) % p.length], a0 = d[i], b0 = d[(i + 1) % p.length]; if (a0 >= 0) out.push(v); if (a0 >= 0 !== b0 >= 0) { const t = a0 / (a0 - b0); out.push(v.map((q, k) => q + (w[k] - q) * t)); } });
      return out.length > 2 ? [{ p: out, z }] : [];
    });
  }
  const pos: number[] = [], nor: number[] = [], zone: number[] | undefined = o.zones ? [] : undefined;
  for (const { p, z } of polys) for (let k = 1; k < p.length - 1; k++, zone?.push(z!)) for (const v of [p[0], p[k], p[k + 1]]) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); }
  const both = !ring || o.mirror, col = o.color ?? 0xffffff, fin = o.fin ?? F.skin;
  m.push(pos, nor, col, fin, false, o.split, o.topAt, zone); if (both) m.push(pos, nor, col, fin, true, o.split, o.topAt, zone);

  for (const end of [0, 1]) if ((o.caps ?? [true, true])[end]) {
    const i = end ? I - 1 : 0, pts = rows[i].slice(0, ring ? J - 1 : J).map(([z, y]) => new THREE.Vector2(z, y)), cp: number[] = [], cn: number[] = [], s = end ? -1 : 1;
    if (Math.abs(THREE.ShapeUtils.area(pts)) < 1e-5) continue;
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const [a, b, c] = t, cw = THREE.ShapeUtils.area([pts[a], pts[b], pts[c]]) > 0; // z right, y up, seen from +x
      for (const j of cw === !!end ? [a, b, c] : [a, c, b]) { const v = id(i, j); cp.push(P[v], P[v + 1], P[v + 2]); if (o.softCaps) cn.push(N[v], N[v + 1], N[v + 2]); else cn.push(s, 0, 0); }
    }
    m.push(cp, cn, o.capColor ?? col, o.capFin ?? fin, false, o.split, o.topAt); if (both) m.push(cp, cn, o.capColor ?? col, o.capFin ?? fin, true, o.split, o.topAt);
  }
}

/** x stations from a to b, closer together at the ends where the shape turns fastest. */
export function stations(a: number, b: number, n: number, extra: number[] = []) {
  const o = [...extra];
  for (let i = 0; i <= n; i++) { const t = i / n, e = 0.5 - 0.5 * Math.cos(Math.PI * t); o.push(a + (b - a) * (t * 0.55 + e * 0.45)); }
  return [...new Set(o.map(v => +v.toFixed(4)))].filter(v => v >= Math.min(a, b) && v <= Math.max(a, b)).sort((p, q) => q - p);
}

/** An aerofoil swept along a path of [x, y, z, chord, pitch]; x is the leading edge. */
export function foil(path: [number, number, number, number, number][], thick = 0.09, n = 5): THREE.BufferGeometry {
  const prof: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) ** 1.6; prof.push([t, 1.6 * thick * (Math.sqrt(t) - t) - 0.18 * thick * Math.sin(Math.PI * t)]); }
  for (let i = n - 1; i > 0; i--) { const t = (i / n) ** 1.6; prof.push([t, -0.55 * thick * (Math.sqrt(t) - t) * 1.6 - 0.18 * thick * Math.sin(Math.PI * t)]); }
  const K = prof.length, pos: number[] = [], idx: number[] = [];
  const way = path[path.length - 1][2] < path[0][2] ? -1 : 1; // keep the wing the right way up whichever side it is drawn from
  path.forEach(([x, y, z, c, a], i) => {
    const p = path[Math.max(0, i - 1)], q = path[Math.min(path.length - 1, i + 1)], l = (Math.hypot(q[1] - p[1], q[2] - p[2]) || 1) * way, uy = (q[2] - p[2]) / l, uz = -(q[1] - p[1]) / l;
    for (const [t, h] of prof) { const u = t * c, v = h * c, fx = -(u * Math.cos(a) - v * Math.sin(a)), up = u * Math.sin(a) + v * Math.cos(a); pos.push(x + fx, y + up * uy, z + up * uz); }
  });
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K); idx.push(a, a + K, b, b, a + K, b + K); }
  for (const e of [0, path.length - 1]) for (let k = 1; k < K - 1; k++) idx.push(e * K, e * K + (e ? k + 1 : k), e * K + (e ? k : k + 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals();
  // the path may run either way across the car: make sure the faces look outwards
  f.computeBoundingSphere(); const A = f.getAttribute('position').array, N = f.getAttribute('normal').array; let out = 0;
  for (let i = 0; i < A.length; i += 9) { const ax = A[i], u = [A[i + 3] - ax, A[i + 4] - A[i + 1], A[i + 5] - A[i + 2]], v = [A[i + 6] - ax, A[i + 7] - A[i + 1], A[i + 8] - A[i + 2]]; out += ax * (u[1] * v[2] - u[2] * v[1]) + A[i + 1] * (u[2] * v[0] - u[0] * v[2]) + A[i + 2] * (u[0] * v[1] - u[1] * v[0]); }
  if (out < 0) { const a = A as Float32Array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } for (let i = 0; i < N.length; i++) (N as Float32Array)[i] *= -1; }
  return toCreasedNormals(f, 0.7);
}

/** Flat panel cut from a side-on outline [x, y], standing at z. */
export function panel(pts: Key[], thick: number, bevel = 0.004) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: Math.max(0.001, thick - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 6 });
  return toCreasedNormals(g.translate(0, 0, -(thick - bevel * 2) / 2), 0.5);
}
/** Flat panel cut from a plan outline [x, z]; y is its top. */
export const plate = (pts: Key[], y: number, thick: number) => panel(pts.map(([x, z]) => [x, z] as Key), thick, 0.003).rotateX(Math.PI / 2).translate(0, y - thick / 2, 0);

/** Pipe through points; `flat` squashes it vertically (suspension arms). */
export function pipe(pts: [number, number, number][], r: number, segs = 16, sides = 8, straight = false) {
  const v = pts.map(p => new THREE.Vector3(...p));
  if (straight) { const c = new THREE.CurvePath<THREE.Vector3>(); for (let i = 0; i < v.length - 1; i++) c.add(new THREE.LineCurve3(v[i], v[i + 1])); return new THREE.TubeGeometry(c as unknown as THREE.Curve<THREE.Vector3>, segs, r, sides); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, 'centripetal'), segs, r, sides);
}

/** A bumper or bar that runs across the car: rounded section of the given depth and height, following x(z). */
export function bar(x: (z: number) => number, half: number, y: number, h: number, depth: number, n = 24, round = 0.4) {
  const K = 14, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) { const z = -half + (2 * half * i) / n; for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = round; pos.push(x(z) + Math.sign(c) * Math.abs(c) ** e * depth / 2, y + Math.sign(s) * Math.abs(s) ** e * h / 2, z); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K); idx.push(a, b, a + K, b, b + K, a + K); }
  for (const e of [0, n]) for (let k = 1; k < K - 1; k++) idx.push(e * K, e * K + (e ? k : k + 1), e * K + (e ? k + 1 : k));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); return toCreasedNormals(f, 0.6);
}

export const box = (a: number, b: number, c: number) => new THREE.BoxGeometry(a, b, c);
/** Box with softened edges. */
export const block = (a: number, b: number, c: number, r = 0.01) => panel([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], c, r);

/** Dark lining inside a wheel arch. */
export function wheelWell(m: Mesher, x: number, y: number, r: number, z0: number, z1: number, segs = 14) {
  const g = new THREE.CylinderGeometry(r, r, z1 - z0, segs, 1, true, 0, Math.PI * 2).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2).toNonIndexed(), p = g.getAttribute('position').array as Float32Array, n = g.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  for (let i = 0; i < n.length; i++) n[i] *= -1;
  for (let i = 1; i < p.length; i += 3) p[i] = Math.max(p[i], 0.12);
  m.add(g, 0x050506, F.dark, { mirror: true });
  m.add(new THREE.CircleGeometry(r, segs).translate(x, y, z0), 0x050506, F.dark, { mirror: true });
}
