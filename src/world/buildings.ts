import { SITE, pairs, seeded, type Building, type V2 } from '../game/site';
import { Builder, PAT } from './materials';
import { HEROES } from './heroes';
import type { SignLook, Signs } from './signs';

export interface RoofLook { h: number; pitch: number; eave: number; roofCol: number; roofPat: number; trim: number; wall: number; pat: number }
interface Style extends RoofLook { levels: number; frame: number; glass: number; door: number; garage: number; upper?: number; upperPat?: number; gable: number; gablePat: number }

export interface Edge { a: V2; b: V2; l: number; nx: number; nz: number }
export function edgesOf(p: V2[]): Edge[] {
  let area = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; area += q.x * n.z - n.x * q.z; });
  const s = area > 0 ? 1 : -1;
  return p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6; return { a, b, l, nx: (s * (b.z - a.z)) / l, nz: (-s * (b.x - a.x)) / l }; });
}
const along = (e: Edge, t: number): [number, number] => [e.a.x + ((e.b.x - e.a.x) * t) / e.l, e.a.z + ((e.b.z - e.a.z) * t) / e.l];


const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
const inside = (c: V2, x0: number, z0: number, x1: number, z1: number) => c.x > x0 && c.x < x1 && c.z > z0 && c.z < z1;

/** Suburban Hamilton: brick and plaster boxes under dark tiled roofs. Whole streets share a look. */
function houseStyle(b: Building, c: V2, r: () => number): Style {
  const roofs = [0x353a43, 0x2e333c, 0x3f444d, 0x48464a, 0x4c525b], bricks = [0xb98f6d, 0xa8785c, 0xc4a88a, 0x8f6a58, 0x9b8f84], pale = [0xe9e6de, 0xdcd9d0, 0xf0efea, 0xcfcac0];
  const base: Style = { h: 2.6, levels: 1, wall: pick(r, bricks), pat: PAT.brick, roofCol: pick(r, roofs), roofPat: PAT.tiles, pitch: 0.44, eave: 0.5, trim: 0xe4e2dc, frame: 0x2a2d31, glass: 0x35444d, door: 0x2c2f34, garage: 0x3a3d42, gable: 0x4a4e54, gablePat: PAT.boards };
  if (inside(c, -262, -130, 6, -14)) return { ...base, wall: pick(r, [0xb5a292, 0xa8988a, 0xc2b5a6]), roofCol: 0x373c45, frame: 0xd9dbdc, garage: 0xc9c6bf, trim: 0xd9dbdc }; // the retirement village: matching pale brick and dark tiles
  const u = r(), two = b.lv > 1 || (b.a > 90 && b.a < 260 && r() < 0.16);
  const s: Style = u < 0.5 ? base : u < 0.8 ? { ...base, wall: pick(r, pale), pat: r() < 0.5 ? PAT.block : PAT.plain, trim: 0x55585d, garage: pick(r, [0x3a3d42, 0xdedcd6, 0x6a5a4a]) } : { ...base, wall: pick(r, [0x5a6168, 0x8c9296, 0x3f444a, 0xa9aaa4, 0x6d7466]), pat: PAT.boards, frame: pick(r, [0xf2f2ee, 0x2a2d31]), garage: 0xd9d8d2 };
  return two ? { ...s, h: 5.35, levels: 2, upper: pick(r, [0x8c9296, 0xd8d5cb, 0x5a6168, 0xbab4a8]), upperPat: PAT.boards } : s;
}

/** Aluminium windows: a frame, and a pane or two of glass that all catch the light a little differently. */
export function pane(B: Builder, e: Edge, t0: number, t1: number, y0: number, y1: number, n: number, frame: number, glass: number, r: () => number, out = 0) {
  const put = (a: number, b: number, c: number, d: number, col: number, pat: number, o: number) => { const [x0, z0] = along(e, a), [x1, z1] = along(e, b); B.wall(x0, z0, x1, z1, c, d, e.nx, e.nz, col, pat, o + out); };
  put(t0 - 0.06, t1 + 0.06, y0 - 0.06, y1 + 0.06, frame, PAT.gloss, 0.045);
  const w = (t1 - t0) / n;
  for (let i = 0; i < n; i++) { const f = 0.75 + r() * 0.55, col = [16, 8, 0].reduce((o, k) => o | (Math.min(255, ((glass >> k) & 255) * f) | 0) << k, 0); put(t0 + i * w + 0.03, t0 + (i + 1) * w - 0.03, y0, y1, col, PAT.glass, 0.08); }
}
export function garageDoor(B: Builder, e: Edge, t0: number, t1: number, h: number, col: number, frame = 0x2a2d31) {
  const put = (a: number, b: number, c: number, d: number, k: number, pat: number, o: number) => { const [x0, z0] = along(e, a), [x1, z1] = along(e, b); B.wall(x0, z0, x1, z1, c, d, e.nx, e.nz, k, pat, o); };
  put(t0 - 0.08, t1 + 0.08, 0, h + 0.08, frame, PAT.gloss, 0.03); put(t0, t1, 0.02, h, col, PAT.gloss, 0.06);
  for (let i = 1; i < 4; i++) put(t0, t1, (i * h) / 4 - 0.012, (i * h) / 4 + 0.012, frame, PAT.plain, 0.065);
}
function houseWindows(B: Builder, b: Building, e: Edge, i: number, s: Style, r: () => number, doorAt: number) {
  if (e.l < 1.7) return;
  for (let k = 0; k < s.levels; k++) {
    const y = k * 2.7, n = Math.max(1, Math.floor(e.l / 3.6));
    for (let q = 0; q < n; q++) {
      const mid = ((q + 0.5) * e.l) / n, big = r() < 0.55, w = Math.min(e.l * 0.6, big ? 1.9 : 1.1);
      if (r() < 0.18) continue;
      if (k === 0 && b.g && b.g[0] === i && mid + w / 2 > b.g[1] - 0.3 && mid - w / 2 < b.g[2] + 0.3) continue;
      if (k === 0 && i === doorAt && Math.abs(mid - e.l / 2) < w / 2 + 0.8) continue;
      const tall = k === 0 && big && r() < 0.35; pane(B, e, mid - w / 2, mid + w / 2, y + (tall ? 0.12 : big ? 0.75 : 1.1), y + 2.12, big ? 2 : 1, s.frame, s.glass, r);
    }
  }
}

/** Pitched roof from the footprint's straight skeleton. Ends listed in `gables` stand up as gables instead of sloping back. */
export function pitchedRoof(B: Builder, b: Building, es: Edge[], s: RoofLook, gables: Set<number> = new Set()) {
  const faces = (b.r ?? []).map(f => f.slice()), near = (x: number, z: number, q: V2) => Math.hypot(x - q.x, z - q.z) < 0.12, peaks = new Map<number, [number, number, number]>();
  for (let i = faces.length - 1; i >= 0; i--) {
    const f = faces[i]; if (f.length !== 9) continue;
    const k = [0, 1, 2].filter(j => f[j * 3 + 2] > 0.3); if (k.length !== 1) continue;
    const e = es.findIndex(q => [0, 1, 2].filter(j => j !== k[0]).every(j => near(f[j * 3], f[j * 3 + 1], q.a) || near(f[j * 3], f[j * 3 + 1], q.b)));
    if (e < 0 || !gables.has(e)) continue;
    const ax = f[k[0] * 3], az = f[k[0] * 3 + 1], d = f[k[0] * 3 + 2], mx = (es[e].a.x + es[e].b.x) / 2, mz = (es[e].a.z + es[e].b.z) / 2;
    for (const g of faces) for (let j = 0; j < g.length; j += 3) if (Math.hypot(g[j] - ax, g[j + 1] - az) < 0.06) { g[j] = mx; g[j + 1] = mz; }
    faces.splice(i, 1); peaks.set(e, [mx, mz, d]);
  }
  const y = (d: number) => s.h + d * s.pitch;
  for (const f of faces) {
    const pts: [number, number, number][] = []; for (let i = 0; i < f.length; i += 3) pts.push([f[i], y(f[i + 2]), f[i + 1]]);
    // plane axes: along the eave and up the slope
    let ei = 0, best = -1; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (f[i * 3 + 2] < 0.05 && f[((i + 1) % pts.length) * 3 + 2] < 0.05) { const l = Math.hypot(q[0] - p[0], q[2] - p[2]); if (l > best) { best = l; ei = i; } } });
    const p0 = pts[ei], p1 = pts[(ei + 1) % pts.length], l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) || 1, ux = (p1[0] - p0[0]) / l, uz = (p1[2] - p0[2]) / l;
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length - p0[0], cz = pts.reduce((a, p) => a + p[2], 0) / pts.length - p0[2];
    const sg = -uz * cx + ux * cz > 0 ? 1 : -1, ix = -uz * sg, iz = ux * sg, k = 1 / Math.hypot(1, s.pitch);
    const n: [number, number, number] = [-ix * s.pitch * k, k, -iz * s.pitch * k];
    const uv = (p: [number, number, number]) => [(p[0] - p0[0]) * ux + (p[2] - p0[2]) * uz, (p[0] - p0[0]) * ix + (p[2] - p0[2]) * iz];
    // ear clipping for the (sometimes concave) face
    const V = pts.map(uv), id = V.map((_, i) => i);
    let ar = 0; V.forEach((p, i) => { const q = V[(i + 1) % V.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) id.reverse();
    const cr = (a: number[], b2: number[], c: number[]) => (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]);
    let guard = 0;
    while (id.length > 2 && guard++ < 200) {
      let cut = -1;
      for (let i = 0; i < id.length && cut < 0; i++) {
        const a = V[id[(i + id.length - 1) % id.length]], c = V[id[i]], d = V[id[(i + 1) % id.length]];
        if (cr(a, c, d) <= 1e-9 && id.length > 3) continue;
        if (id.some((q, j) => j !== i && j !== (i + 1) % id.length && j !== (i + id.length - 1) % id.length && cr(a, c, V[q]) > 1e-6 && cr(c, d, V[q]) > 1e-6 && cr(d, a, V[q]) > 1e-6)) continue;
        cut = i;
      }
      if (cut < 0) cut = 0;
      const i0 = id[(cut + id.length - 1) % id.length], i1 = id[cut], i2 = id[(cut + 1) % id.length];
      B.tri(pts[i0], pts[i1], pts[i2], n, s.roofCol, s.roofPat, V[i0], V[i1], V[i2]);
      id.splice(cut, 1);
    }
  }
  eaves(B, es, s, peaks);
  return peaks;
}

/** overhanging eaves, gutter and soffit round the footprint; gable ends get a triangle of wall and barge boards */
function eaves(B: Builder, es: Edge[], s: RoofLook & { gable?: number; gablePat?: number }, peaks: Map<number, [number, number, number]>) {
  const n = es.length, out = es.map((e, i) => {
    const p = es[(i + n - 1) % n], d = 1 + p.nx * e.nx + p.nz * e.nz, k = Math.min(2.2, 1 / Math.max(0.25, d));
    return { x: e.a.x + (p.nx + e.nx) * k * s.eave, z: e.a.z + (p.nz + e.nz) * k * s.eave };
  });
  const dy = s.eave * s.pitch, fas = 0.19, y = s.h, k = 1 / Math.hypot(1, s.pitch);
  es.forEach((e, i) => {
    const o0 = out[i], o1 = out[(i + 1) % n], pk = peaks.get(i);
    if (pk) {
      const top = y + pk[2] * s.pitch, ux = (e.b.x - e.a.x) / e.l, uz = (e.b.z - e.a.z) / e.l, A: [number, number, number] = [pk[0] + e.nx * s.eave, top, pk[1] + e.nz * s.eave];
      B.tri([e.a.x, y, e.a.z], [e.b.x, y, e.b.z], [pk[0], top, pk[1]], [e.nx, 0, e.nz], s.gable ?? s.wall, s.gablePat ?? s.pat, [0, y], [e.l, y], [e.l / 2, top]);
      for (const [c, o, sg] of [[e.a, o0, -1], [e.b, o1, 1]] as [V2, V2, number][]) {
        const up: [number, number, number] = [ux * sg * s.pitch * k, k, uz * sg * s.pitch * k], C: [number, number, number] = [c.x, y, c.z], O: [number, number, number] = [o.x, y - dy, o.z], P: [number, number, number] = [pk[0], top, pk[1]];
        B.quad(O, A, P, C, up, s.roofCol, PAT.plain);
        B.quad([O[0], O[1] - 0.06, O[2]], [A[0], A[1] - 0.06, A[2]], [P[0], P[1] - 0.06, P[2]], [C[0], C[1] - 0.06, C[2]], [-up[0], -up[1], -up[2]], s.trim);
        B.quad([O[0], O[1] - 0.24, O[2]], [A[0], A[1] - 0.24, A[2]], [A[0], A[1] + 0.02, A[2]], [O[0], O[1] + 0.02, O[2]], [e.nx, 0, e.nz], s.trim, PAT.plain);
      }
      return;
    }
    B.quad([o0.x, y - dy, o0.z], [o1.x, y - dy, o1.z], [e.b.x, y, e.b.z], [e.a.x, y, e.a.z], [e.nx * s.pitch * k, k, e.nz * s.pitch * k], s.roofCol, s.roofPat, [[0, 0], [e.l, 0], [e.l, s.eave], [0, s.eave]]);
    B.quad([o0.x, y - dy - fas, o0.z], [o1.x, y - dy - fas, o1.z], [o1.x, y - dy, o1.z], [o0.x, y - dy, o0.z], [e.nx, 0, e.nz], s.trim);
    B.quad([o0.x, y - dy - fas, o0.z], [o1.x, y - dy - fas, o1.z], [e.b.x, y - dy - fas, e.b.z], [e.a.x, y - dy - fas, e.a.z], [0, -1, 0], 0xcfcec8);
  });
}
/** which walls end in a triangle of roof, and could be gables */
export const gableEnds = (b: Building, es: Edge[]) => es.flatMap((e, i) => (b.r ?? []).some(f => f.length === 9 && [0, 1, 2].filter(j => f[j * 3 + 2] < 0.05 && [e.a, e.b].some(q => Math.hypot(f[j * 3] - q.x, f[j * 3 + 1] - q.z) < 0.12)).length === 2) ? [i] : []);
export function flatRoof(B: Builder, p: V2[], es: Edge[], s: { h: number; roofCol: number; trim: number }, y = s.h, cap: (i: number) => boolean = () => true) {
  // parapet cap and a sunken roof (fan from the centroid is fine for these mostly convex blocks; ear-clip otherwise)
  const pts = p.slice(); let guard = 0;
  let area = 0; pts.forEach((q, i) => { const n = pts[(i + 1) % pts.length]; area += q.x * n.z - n.x * q.z; }); if (area < 0) pts.reverse();
  const cr = (a: V2, b: V2, c: V2) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  while (pts.length > 2 && guard++ < 300) {
    let cut = pts.length === 3 ? 1 : -1;
    for (let i = 0; i < pts.length && cut < 0; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      if (cr(a, b, c) <= 0) continue;
      if (pts.some(q => q !== a && q !== b && q !== c && cr(a, b, q) > 0 && cr(b, c, q) > 0 && cr(c, a, q) > 0)) continue;
      cut = i;
    }
    if (cut < 0) cut = 0;
    const a = pts[(cut + pts.length - 1) % pts.length], b = pts[cut], c = pts[(cut + 1) % pts.length];
    B.tri([a.x, y - 0.25, a.z], [b.x, y - 0.25, b.z], [c.x, y - 0.25, c.z], [0, 1, 0], s.roofCol, PAT.concrete, [a.x, a.z], [b.x, b.z], [c.x, c.z]);
    pts.splice(cut, 1);
  }
  for (const [i, e] of es.entries()) {
    if (!cap(i)) continue;
    const t = 0.3, u = [(e.b.x - e.a.x) / e.l, (e.b.z - e.a.z) / e.l];
    const mx = (e.a.x + e.b.x) / 2 - e.nx * (t / 2 - 0.06), mz = (e.a.z + e.b.z) / 2 - e.nz * (t / 2 - 0.06);
    B.box(mx, y - 0.45, mz, e.l / 2 + 0.05, 0.5, t / 2, Math.atan2(u[1], u[0]), s.trim, PAT.gloss);
  }
}


/** very large buildings: a sloping skirt of roof round a flat middle */
function skirtRoof(B: Builder, es: Edge[], s: RoofLook, inset: number) {
  const n = es.length, inn = es.map((e, i) => { const p = es[(i + n - 1) % n], d = 1 + p.nx * e.nx + p.nz * e.nz, k = Math.min(1.6, 1 / Math.max(0.3, d)); return { x: e.a.x - (p.nx + e.nx) * k * inset, z: e.a.z - (p.nz + e.nz) * k * inset }; }), y = s.h + inset * s.pitch, k = 1 / Math.hypot(1, s.pitch);
  es.forEach((e, i) => { const a = inn[i], c = inn[(i + 1) % n]; B.quad([e.a.x, s.h, e.a.z], [e.b.x, s.h, e.b.z], [c.x, y, c.z], [a.x, y, a.z], [e.nx * s.pitch * k, k, e.nz * s.pitch * k], s.roofCol, s.roofPat, [[0, 0], [e.l, 0], [e.l, inset], [0, inset]]); });
  flatRoof(B, inn, es, { h: y + 0.25, roofCol: s.roofCol, trim: s.trim }, y + 0.25, () => false);
  eaves(B, es, s, new Map());
}

export interface Placed { b: Building; c: V2; es: Edge[]; h: number }

/** shade sails and other open covers that aren't modelled by hand */
function sail(B: Builder, p: V2[], r: () => number) {
  const col = pick(r, [0xd9652c, 0xc9502a, 0x8f959a, 0xd9652c]), q = p.length > 4 ? [0, 1, 2, 3].map(i => p[Math.floor((i * p.length) / 4)]) : p, y = q.map((_, i) => 3.1 + (i % 2) * 1.1), v = q.map((a, i): [number, number, number] => [a.x, y[i], a.z]);
  for (const s of [1, -1]) { B.tri(v[0], v[1], v[2], [0, s, 0], col); if (v[3]) B.tri(v[0], v[2], v[3], [0, s, 0], col); }
  q.forEach((a, i) => B.cyl(a.x, 0, a.z, 0.06, 0.05, y[i] + 0.15, 8, 0xd5d8d9, PAT.gloss));
}

export function buildBuildings(B: Builder): Map<number, Placed> {
  const out = new Map<number, Placed>();
  for (const b of SITE.buildings) {
    const p = pairs(b.p), r = seeded(b.id), es = edgesOf(p), c = { x: p.reduce((a, q) => a + q.x, 0) / p.length, z: p.reduce((a, q) => a + q.z, 0) / p.length };
    const hero = HEROES[b.id];
    if (hero) { out.set(b.id, { b, c, es, h: hero(B, b, p, es, r) }); continue; }
    if (b.o) { if (b.d < 200) sail(B, p, r); continue; }
    if (!b.h && b.a > 1200) { // the rest home: red brick and pale plaster under dark tiles
      const s: RoofLook = { h: 3.1, pitch: 0.42, eave: 0.6, roofCol: 0x3a3c41, roofPat: PAT.tiles, trim: 0x4c4f54, wall: 0xa4573f, pat: PAT.brick };
      es.forEach((e, i) => { const brick = i % 3 !== 1; B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, s.h, e.nx, e.nz, brick ? s.wall : 0xe2dccd, brick ? PAT.brick : PAT.plain); const n = Math.floor(e.l / 3.4); for (let q = 0; q < n; q++) { const m = ((q + 0.5) * e.l) / n; pane(B, e, m - 0.75, m + 0.75, 0.8, 2.2, 2, 0xe9e8e3, 0x3a4a54, r); } });
      skirtRoof(B, es, s, 4.5); out.set(b.id, { b, c, es, h: 3.1 }); continue;
    }
    const s = houseStyle(b, c, r), shed = b.a < 45;
    if (shed) { s.h = 2.3; s.levels = 1; s.pitch = 0.18; s.eave = 0.12; s.wall = pick(r, [0x5b6a5c, 0x8f9a94, 0xc9c5b8, 0x4a5058]); s.pat = PAT.corrugated; s.roofPat = PAT.roof; }
    out.set(b.id, { b, c, es, h: s.h });
    const split = s.levels > 1 ? 2.65 : s.h; let doorAt = -1, far = 1e9;
    if (b.h && !shed) es.forEach((e, i) => { if (e.l < 1.4 || (b.g && b.g[0] === i)) return; const g = b.g ? es[b.g[0]] : e, d = b.g ? Math.hypot((e.a.x + e.b.x - g.a.x - g.b.x) / 2, (e.a.z + e.b.z - g.a.z - g.b.z) / 2) - (e.nx * g.nx + e.nz * g.nz > 0.5 ? 6 : 0) : -e.l; if (d < far) { far = d; doorAt = i; } });
    es.forEach((e, i) => {
      if (e.l < 0.05) return;
      B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, split, e.nx, e.nz, s.wall, s.pat);
      if (s.levels > 1) B.wall(e.a.x, e.a.z, e.b.x, e.b.z, split, s.h, e.nx, e.nz, s.upper!, s.upperPat!);
      if (b.d > 125 || shed) return;
      houseWindows(B, b, e, i, s, r, doorAt);
      if (i === doorAt) { const m = e.l / 2, [x0, z0] = along(e, m - 0.5), [x1, z1] = along(e, m + 0.5); B.wall(x0, z0, x1, z1, 0, 2.15, e.nx, e.nz, s.frame, PAT.gloss, 0.05); const [x2, z2] = along(e, m - 0.42), [x3, z3] = along(e, m + 0.42); B.wall(x2, z2, x3, z3, 0.02, 2.07, e.nx, e.nz, s.door, PAT.gloss, 0.08); }
    });
    if (b.g && b.d < 200) garageDoor(B, es[b.g[0]], b.g[1] + 0.1, b.g[2] - 0.1, 2.15, s.garage, s.trim);
    if (!b.r) { flatRoof(B, p, es, { h: s.h + 0.3, roofCol: s.roofCol, trim: s.trim }); continue; }
    pitchedRoof(B, b, es, s, new Set(gableEnds(b, es).filter(() => r() < 0.45)));
  }
  return out;
}

/** Joke names over the shops (no real logos or trade names). */
export function buildingSigns(S: Signs, m: Map<number, Placed>) {
  const put = (id: number, nx: number, nz: number, look: SignLook, w: number, h: number, y: number, shift = 0) => {
    const p = m.get(id); if (!p) return;
    let e = p.es[0], bs = -1e9; for (const q of p.es) { const v = (q.nx * nx + q.nz * nz) * 40 + Math.min(q.l, 30); if (v > bs) { bs = v; e = q; } }
    const [x, z] = along(e, e.l * (0.5 + shift));
    S.add(look, x + e.nx * 0.3, y, z + e.nz * 0.3, Math.atan2(e.nz, e.nx), Math.min(w, e.l * 0.95), h);
  };
  S.add({ bg: '#3b2e27', fg: '#c3cdd0', text: 'Te Ao\nMārama', weight: 700 }, -64.15 + 0.62 * 0.935, 5.75, 82.4 + 0.62 * 0.354, Math.atan2(0.354, 0.935), 4.6, 2.3); // on the dark boards at the school
  { const lib = m.get(1369581328), e = lib?.es.find(q => q.l > 7 && q.nx > 0.3); if (e) { const [x, z] = along(e, e.l - 1.5); S.add({ bg: '#e8622a', fg: '#ffffff', text: 'WELCOME' }, x + e.nx * 0.16, 2.6, z + e.nz * 0.16, Math.atan2(e.nz, e.nx), 2.6, 0.8); } }
  const L = 991592616;
  put(L, 0.8, -0.55, { bg: '#fff3d6', fg: '#d2402e', text: 'THE DAILY SCOOP', icon: '🍦', sub: 'dairy · lollies · ice cream' }, 9, 1.3, 3.75, -0.24);
  put(L, 0.8, -0.55, { bg: '#22262b', fg: '#f4f1e8', text: 'Wok This Way', icon: '🥡' }, 6, 1.1, 3.75, 0.24);
  put(L, 0.35, 0.94, { bg: '#22262b', fg: '#fbd94a', text: 'PIZZA MIND', icon: '🍕', sub: 'every slice is nice' }, 8, 1.4, 4.2, -0.2);
  put(L, 0.35, 0.94, { bg: '#ffffff', fg: '#2f7a52', text: "Brew'd Awakening", icon: '☕' }, 8, 1.4, 4.2, 0.24);
  put(L, -1, 0, { bg: '#ffffff', fg: '#27418f', text: 'Curl Up & Dye', icon: '💇' }, 6, 1.2, 4.2);
  put(757265841, 0.1, 1, { bg: '#ffffff', fg: '#c25a1a', text: 'TOOTH BE TOLD', icon: '🦷', sub: 'dentists' }, 9, 1.5, 4.0);
  put(757265841, -0.9, 0.1, { bg: '#ffffff', fg: '#c25a1a', text: 'TOOTH BE TOLD', icon: '🦷' }, 7, 1.2, 4.0);
  put(678976603, 0.1, 1, { bg: '#22262b', fg: '#ffffff', text: 'Flex Appeal', icon: '🏋️', sub: 'gym' }, 10, 1.7, 4.4);
  put(678976604, -1, 0, { bg: '#ffffff', fg: '#7b3fb0', text: 'Paws for Thought', icon: '🐾', sub: 'vets' }, 9, 1.6, 4.2, -0.22);
  put(678976604, -1, 0, { bg: '#c4452c', fg: '#ffffff', text: 'THAI-RIFIC', icon: '🍜' }, 8, 1.5, 4.2, 0.22);
  put(991592615, -0.2, 1, { bg: '#ffffff', fg: '#1c4f9c', text: 'Kidding Around', icon: '🧸', sub: 'early learning' }, 7, 1.4, 3.6);
}
