import type { Building, V2 } from '../game/site';
import { flatRoof, garageDoor, pane, pitchedRoof, type Edge, type RoofLook } from './buildings';
import { Builder, PAT } from './materials';

/**
 * The buildings that matter most, modelled wall by wall from Street View (February 2025): every house on
 * Maia Place, the school, and the shops. Walls are measured left to right as seen from outside, in metres,
 * with heights from the ground. Numbers in edge lists are positions in the footprint from the map.
 */
type P3 = [number, number, number];
class Face {
  readonly l: number; readonly ux: number; readonly uz: number; readonly nx: number; readonly nz: number; readonly rot: number;
  constructor(private B: Builder, readonly a: V2, readonly b: V2) {
    this.l = Math.hypot(b.x - a.x, b.z - a.z); this.ux = (b.x - a.x) / this.l; this.uz = (b.z - a.z) / this.l;
    this.nx = -this.uz; this.nz = this.ux; this.rot = Math.atan2(this.uz, this.ux);
  }
  at(t: number, y: number, out = 0): P3 { return [this.a.x + this.ux * t + this.nx * out, y, this.a.z + this.uz * t + this.nz * out]; }
  rect(t0: number, t1: number, y0: number, y1: number, col: number, pat: number = PAT.plain, out = 0) {
    const p = this.at(t0, 0), q = this.at(t1, 0); this.B.wall(p[0], p[2], q[0], q[2], y0, y1, this.nx, this.nz, col, pat, out);
  }
  /** a solid block standing between two distances out from the wall */
  block(t0: number, t1: number, y0: number, y1: number, o0: number, o1: number, col: number, pat: number = PAT.plain) {
    const c = this.at((t0 + t1) / 2, 0, (o0 + o1) / 2); this.B.box(c[0], y0, c[2], (t1 - t0) / 2, y1 - y0, (o1 - o0) / 2, this.rot, col, pat);
    if (y0 > 2 && o1 - o0 > 0.9) this.B.quad(this.at(t0, y0, o0), this.at(t1, y0, o0), this.at(t1, y0, o1), this.at(t0, y0, o1), [0, -1, 0], col, PAT.plain); // seen from below
  }
  bar(t0: number, y0: number, o0: number, t1: number, y1: number, o1: number, w: number, col: number, pat: number = PAT.gloss) { this.B.bar(this.at(t0, y0, o0), this.at(t1, y1, o1), w, col, pat); }
  /** a panel that runs up to the slope of a gable end `L` wide */
  gable(t0: number, t1: number, y0: number, eave: number, pitch: number, col: number, pat: number = PAT.plain, out = 0) {
    const L = this.l, top = (t: number) => eave + Math.min(t, L - t) * pitch, cuts = [t0, ...(t0 < L / 2 && t1 > L / 2 ? [L / 2] : []), t1];
    for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1]; this.B.quad(this.at(a, y0, out), this.at(b, y0, out), this.at(b, top(b), out), this.at(a, top(a), out), [this.nx, 0, this.nz], col, pat, [[a, y0], [b, y0], [b, top(b)], [a, top(a)]]); }
  }
  /** a small gabled roof that runs back into the main one: porches and bays */
  dormer(t0: number, t1: number, y: number, s: RoofLook, wall: number, pat: number, o = 0.4) {
    const m = (t0 + t1) / 2, h = (t1 - t0) / 2, k = 1 / Math.hypot(1, s.pitch), top = y + h * s.pitch, e = s.eave * 0.7, dy = e * s.pitch;
    this.B.tri(this.at(t0, y, 0.02), this.at(t1, y, 0.02), this.at(m, top, 0.02), [this.nx, 0, this.nz], wall, pat, [0, y], [t1 - t0, y], [h, top]);
    for (const g of [-1, 1]) { const c = m + g * (h + e), n: P3 = [this.ux * g * s.pitch * k, k, this.uz * g * s.pitch * k];
      this.B.quad(this.at(c, y - dy, o), this.at(m, top + 0.04, o), this.at(m, top + 0.04, -h - 0.6), this.at(c, y - dy, -0.2), n, s.roofCol, PAT.plain);
      this.B.quad(this.at(c, y - dy - 0.22, o), this.at(m, top - 0.18, o), this.at(m, top + 0.05, o), this.at(c, y - dy + 0.01, o), [this.nx, 0, this.nz], s.trim);
      this.B.quad(this.at(c, y - dy - 0.05, o), this.at(m, top - 0.02, o), this.at(m, top - 0.02, 0), this.at(c, y - dy - 0.05, 0), [-n[0], -n[1], -n[2]], s.trim); }
  }
  /** an upright triangle, for murals */
  gableTri(t0: number, t1: number, y0: number, y1: number, col: number, out: number) { this.B.tri(this.at(t0, y0, out), this.at(t1, y0, out), this.at((t0 + t1) / 2, y1, out), [this.nx, 0, this.nz], col); }
  /** two leaning bands that make an arrow */
  chevron(t0: number, t1: number, y0: number, y1: number, a: number, b: number, out: number) {
    const m = (y0 + y1) / 2, w = t1 - t0, n: P3 = [this.nx, 0, this.nz], P = (t: number, y: number) => this.at(t, y, out);
    this.B.quad(P(t0, y0), P(t0 + w * 0.9, y0), P(t1, m), P(t0 + w * 0.1, m), n, a); this.B.quad(P(t0 + w * 0.1, m), P(t1, m), P(t0 + w * 0.9, y1), P(t0, y1), n, b);
  }
}

type Hero = (B: Builder, b: Building, p: V2[], es: Edge[], r: () => number) => number;
type Skin = [wall: number, pat: number];
const WHITE_BLOCK: Skin = [0xeeece5, PAT.block], CHAR = 0x3c3f44, DARK = 0x24272b, GLASS = 0x33424b, FRAME_W = 0xe9e9e6;

/** Walls and roof of a single-storey house; `skins` changes the cladding of particular walls. */
function villa(B: Builder, b: Building, es: Edge[], s: RoofLook & { gable?: number; gablePat?: number }, gables: number[], skins: Record<number, Skin> = {}) {
  es.forEach((e, i) => { const [w, q] = skins[i] ?? [s.wall, s.pat]; B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, s.h, e.nx, e.nz, w, q); });
  pitchedRoof(B, b, es, s, new Set(gables));
}
const faceOf = (B: Builder, e: Edge) => new Face(B, e.a, e.b);
/** ordinary windows on the walls nobody studied */
function plainWindows(B: Builder, es: Edge[], which: number[], frame: number, r: () => number, y0 = 0.9) {
  for (const i of which) { const e = es[i], n = Math.max(1, Math.floor(e.l / 4)); for (let k = 0; k < n; k++) { const m = ((k + 0.5) * e.l) / n, w = Math.min(1.7, e.l * 0.55); pane(B, e, m - w / 2, m + w / 2, y0, 2.1, 2, frame, GLASS, r); } }
}
/** tall narrow window with a dark panel over it, up under the gable */
function slot(B: Builder, e: Edge, t0: number, t1: number, y0: number, y1: number, eave: number, pitch: number, frame: number, panel: number, pat: number, r: () => number) {
  faceOf(B, e).gable(t0 - 0.07, t1 + 0.07, y1, eave - 0.1, pitch, panel, pat, 0.05); pane(B, e, t0, t1, y0, y1, 1, frame, GLASS, r);
  faceOf(B, e).rect(t0, t1, y0 + 0.62, y0 + 0.68, frame, PAT.gloss, 0.1);
}

// ---------------------------------------------------------------- Josh's house
const joshs: Hero = (B, _b, p, es, r) => {
  const [brick, pat] = WHITE_BLOCK, BOARD = 0xb4b9b8, SLAB = 0xe6e2d6, LOW = 2.72, TOP = 5.55, GAR = 3.15;
  es.forEach((e, i) => { if (i !== 3 && i !== 2) B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, GAR - 0.12, e.nx, e.nz, brick, pat); });
  flatRoof(B, p, es, { h: GAR, roofCol: 0x6d7175, trim: 0xb9bcb9 }, GAR - 0.12, i => i < 2 || i > 11);
  // upper floor: one long box of pale vertical boards over the whole width of the front
  const a = p[3], c = p[4], d = p[9], q = p[10], cx = (a.x + c.x + d.x + q.x) / 4, cz = (a.z + c.z + d.z + q.z) / 4, rot = 0.036, hx = 8.72, hz = 3.62;
  B.box(cx, LOW, cz, hx, TOP - LOW, hz, rot, BOARD, PAT.panels);
  B.box(cx, TOP, cz, hx + 0.62, 0.2, hz + 0.62, rot, SLAB, PAT.gloss); B.quad(...([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): P3 => [cx + (i * (hx + 0.62)) * Math.cos(rot) - j * (hz + 0.62) * Math.sin(rot), TOP - 0.005, cz + i * (hx + 0.62) * Math.sin(rot) + j * (hz + 0.62) * Math.cos(rot)]) as [P3, P3, P3, P3]), [0, -1, 0], 0xd4d0c4);
  B.box(cx, TOP + 0.2, cz, hx + 0.02, 0.62, hz + 0.02, rot, 0xc6cac8, PAT.panels, 0x8d9294); B.box(cx, TOP + 0.8, cz, hx + 0.06, 0.05, hz + 0.06, rot, 0x8f9496, PAT.gloss);
  // the front to the street, left (south) to right
  const f = faceOf(B, es[3]), s = faceOf(B, es[2]), W = f.l, D = 2.6, back = -3.0;
  const pier = (t0: number, t1: number, o0: number, o1: number) => f.block(t0, t1, 0, LOW, o0, o1, brick, pat);
  pier(0, 0.45, -0.5, 0); pier(D, 3.95, -0.3, 0); f.rect(3.95, 6.1, 0, 0.12, brick, pat); f.rect(3.95, 6.1, 2.45, LOW, brick, pat); f.rect(6.1, W, 0, LOW, brick, pat);
  // porch: back wall with the front door, side wall, and the ceiling
  f.rect(-0.1, D, 0, LOW, brick, pat, back); { const u = f.at(D, 0, 0), w = f.at(D, 0, back); B.wall(u[0], u[2], w[0], w[2], 0, LOW, -f.ux, -f.uz, brick, pat); }
  B.quad(f.at(0, LOW, 0), f.at(D, LOW, 0), f.at(D, LOW, back), f.at(0, LOW, back), [0, -1, 0], 0xdad7cd);
  f.rect(0.15, 1.35, 0, 2.3, 0x15171a, PAT.gloss, back + 0.04); f.rect(1.12, 1.18, 0.9, 1.35, 0xb9bec3, PAT.gloss, back + 0.08);
  B.quad(f.at(0, 0.03, 0.1), f.at(D, 0.03, 0.1), f.at(D, 0.03, back), f.at(0, 0.03, back), [0, 1, 0], 0xa9a69c, PAT.concrete);
  // side of the porch, back to the garage: an opening then white brick
  s.rect(0, 1.15, 0, LOW, brick, pat); s.block(s.l - 0.5, s.l, 0, LOW, -0.45, 0, brick, pat);
  // the tall window behind black slats
  f.rect(3.95, 6.1, 0.12, 2.45, 0x202b32, PAT.glass, -0.14); for (const t of [3.95, 5.02, 6.1]) f.block(t - 0.04, t + 0.04, 0.12, 2.45, -0.16, -0.06, 0x17191c, PAT.gloss);
  for (let i = 0; i < 7; i++) f.block(4.0 + i * 0.32, 4.12 + i * 0.32, 0, LOW + 0.02, 0.04, 0.2, 0x1c1e22, PAT.gloss);
  // two black box windows upstairs, with cream blinds half way down
  for (const [t0, t1] of [[1.25, 2.95], [4.75, 6.2]]) {
    f.block(t0 - 0.1, t1 + 0.1, 3.72, 3.82, 0, 0.3, 0x17191c, PAT.gloss); f.block(t0 - 0.1, t1 + 0.1, 5.12, 5.22, 0, 0.3, 0x17191c, PAT.gloss); for (const t of [t0, t1]) f.block(t - 0.1, t, 3.72, 5.22, 0, 0.3, 0x17191c, PAT.gloss);
    const m = t0 + (t1 - t0) * 0.45; f.rect(t0, t1 - 0.1, 3.82, 5.12, 0xd9dcd3, PAT.gloss, 0.05); f.rect(t0, t1 - 0.1, 3.82, 4.35, 0x5a6a70, PAT.glass, 0.06); f.block(m - 0.035, m + 0.035, 3.82, 5.12, 0.05, 0.12, 0x17191c, PAT.gloss); f.block(m, t1 - 0.1, 4.32, 4.39, 0.05, 0.12, 0x17191c, PAT.gloss);
  }
  // the long south side upstairs: a high strip, a tall slot, and a wide window near the street
  { const S = new Face(B, { x: q.x, z: q.z }, { x: a.x, z: a.z }), L = S.l, pic = (t0: number, t1: number, y0: number, y1: number) => { S.block(t0 - 0.08, t1 + 0.08, y0 - 0.08, y1 + 0.08, 0.02, 0.1, 0x17191c, PAT.gloss); const n = t1 - t0 > 1.2 ? 2 : 1, w = (t1 - t0) / n; for (let i = 0; i < n; i++) S.rect(t0 + i * w + 0.03, t0 + (i + 1) * w - 0.03, y0, y1, 0x4c5c63, PAT.glass, 0.12); };
    pic(L - 3.7, L - 1.35, 4.45, 5.1); pic(L - 6.75, L - 6.3, 3.6, 5.0); pic(L - 10.1, L - 8.3, 4.45, 5.0); }
  { const N = new Face(B, { x: c.x, z: c.z }, { x: d.x, z: d.z }); for (const t of [2, 6.5, 11]) { N.block(t - 0.08, t + 1.98, 3.72, 5.08, 0.1, 0.16, 0x17191c, PAT.gloss); N.rect(t, t + 1.9, 3.8, 5, 0x4c5c63, PAT.glass, 0.18); } }
  // double garage: a pale door divided by an irregular black grid
  { const g = faceOf(B, es[1]), t0 = 0.42, t1 = 5.0, h = 2.4, w = t1 - t0, line = (a0: number, a1: number, y0: number, y1: number) => g.rect(t0 + a0 * w - 0.022, t0 + a1 * w + 0.022, y0 * h - 0.022, y1 * h + 0.022, 0x23262a, PAT.gloss, 0.09);
    g.rect(t0 - 0.1, t1 + 0.1, 0, h + 0.1, 0x23262a, PAT.gloss, 0.04); g.rect(t0, t1, 0.02, h, 0xc3c7c8, PAT.gloss, 0.07);
    for (const y of [0.25, 0.5, 0.75]) line(0, 1, y, y); for (const [x, y0, y1] of [[0.2, 0.5, 1], [0.44, 0.25, 1], [0.56, 0, 0.5], [0.66, 0.5, 1], [0.3, 0, 0.25], [0.82, 0, 0.75], [0.9, 0.75, 1], [0.1, 0.25, 0.5]]) line(x, x, y0, y1);
    for (const t of [0.14, 5.25]) g.block(t - 0.06, t + 0.06, 1.85, 2.15, 0, 0.12, 0x1b1d20, PAT.gloss); }
  plainWindows(B, es, [0, 6, 7, 9], 0x17191c, r); { const e = es[4]; pane(B, e, 1.2, 3.4, 0.2, 2.2, 2, 0x17191c, GLASS, r); }
  return TOP + 0.82;
};

// ---------------------------------------------------------------- the rest of Maia Place
const TILE = { roofPat: PAT.tiles, pitch: 0.45, eave: 0.5 };
/** no. 5: white block, charcoal tiles, charcoal panel right up the north gable, gabled porch */
const five: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: WHITE_BLOCK[0], pat: PAT.block, roofCol: 0x33383f, trim: 0x4b4e53 };
  villa(B, b, es, s, [5, 7, 11]);
  { const f = faceOf(B, es[11]); f.gable(1.78, 4.72, 0, s.h - 0.06, s.pitch, CHAR, PAT.vboards, 0.05); pane(B, es[11], 1.84, 4.66, 0.95, 1.32, 1, FRAME_W, GLASS, r, 0.04); }
  { const e = es[7]; slot(B, e, 1.15, 2.15, 0.62, 2.2, s.h, s.pitch, FRAME_W, CHAR, PAT.vboards, r); slot(B, e, 5.5, 6.5, 0.62, 2.2, s.h, s.pitch, FRAME_W, CHAR, PAT.vboards, r); }
  { const f = faceOf(B, es[9]); f.rect(0, f.l, 0, s.h, CHAR, PAT.vboards, 0.03); f.rect(1.55, 2.75, 0, 2.3, 0xdcdcd8, PAT.gloss, 0.07); f.rect(1.75, 2.55, 0.02, 2.15, 0xc9cbc9, PAT.gloss, 0.1); f.block(2.42, 2.48, 0.9, 1.4, 0.1, 0.16, 0x33363a, PAT.gloss);
    pane(B, es[9], 0.25, 1.2, 0.3, 2.15, 1, FRAME_W, GLASS, r, 0.03); pane(B, es[9], 3.15, 4.2, 0.3, 2.15, 1, FRAME_W, GLASS, r, 0.03);
    for (const t of [1.0, 3.0]) f.block(t, t + 0.42, 0, s.h - 0.2, 0.75, 1.17, WHITE_BLOCK[0], PAT.block); const o = { ...s, eave: 0.35 }; f.dormer(0.75, 3.67, s.h - 0.15, o, CHAR, PAT.vboards, 1.4); }
  garageDoor(B, es[8], 0.7, 5.6, 2.15, 0x44474c); plainWindows(B, es, [0, 1, 6], FRAME_W, r);
  return s.h;
};
/** no. 3: the same family: white block gables, two garage doors, and a charcoal boarded entrance */
const three: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: WHITE_BLOCK[0], pat: PAT.block, roofCol: 0x363a41, trim: 0xe5e4df };
  villa(B, b, es, s, [0, 4, 11]);
  { const e = es[4]; slot(B, e, 0.95, 1.6, 0.35, 2.15, s.h, s.pitch, FRAME_W, CHAR, PAT.vboards, r); slot(B, e, 5.3, 5.95, 0.35, 2.15, s.h, s.pitch, FRAME_W, CHAR, PAT.vboards, r); }
  garageDoor(B, es[5], 0.35, 2.75, 2.15, 0x33363a); garageDoor(B, es[7], 0.6, 5.5, 2.15, 0x33363a);
  { const f = faceOf(B, es[8]); f.rect(0, 3.5, 0, s.h, 0x4a4d52, PAT.boards, 0.03); f.dormer(0.1, 3.5, s.h, { ...s, eave: 0.4 }, 0x4a4d52, PAT.boards, 0.55); pane(B, es[8], 0.55, 1.5, 0.7, 2.15, 1, FRAME_W, GLASS, r, 0.03); f.rect(2.1, 3.05, 0, 2.15, 0x1f2125, PAT.gloss, 0.07);
    f.dormer(3.7, 7.2, s.h, { ...s, eave: 0.4 }, WHITE_BLOCK[0], PAT.block, 0.6); pane(B, es[8], 4.3, 6.6, 0.75, 2.15, 3, FRAME_W, GLASS, r); f.gable(4.2, 6.7, 2.2, s.h - 0.4, 0.2, 0x4a4d52, PAT.vboards, 0.05); }
  plainWindows(B, es, [3, 0], FRAME_W, r);
  return s.h;
};
/** no. 1 on the corner: two storeys, grey weatherboard over grey-brown brick, with a cream sunroom */
const one: Hero = (B, b, _p, es, r) => {
  const s: RoofLook = { ...TILE, h: 5.3, pitch: 0.34, eave: 0.6, wall: 0x8b8f91, pat: PAT.boards, roofCol: 0x333842, trim: 0x44474c };
  es.forEach(e => { B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, 2.6, e.nx, e.nz, 0x857a70, PAT.brick); B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 2.6, 5.3, e.nx, e.nz, s.wall, s.pat); });
  pitchedRoof(B, b, es, s);
  const doors = (i: number, t0: number, t1: number) => { const f = faceOf(B, es[i]); f.rect(t0 - 0.08, t1 + 0.08, 0, 2.25, 0x1d2024, PAT.gloss, 0.05); const n = Math.round((t1 - t0) / 0.75), w = (t1 - t0) / n; for (let k = 0; k < n; k++) f.rect(t0 + k * w + 0.07, t0 + (k + 1) * w - 0.07, 0.15, 2.12, 0x4d5b63, PAT.glass, 0.08); };
  doors(10, 0.9, 2.7); doors(10, 4.4, 6.4); pane(B, es[10], 1.0, 2.8, 3.65, 5.0, 2, FRAME_W, GLASS, r); pane(B, es[10], 4.9, 6.6, 3.65, 5.0, 2, FRAME_W, GLASS, r);
  doors(8, 1.1, 3.3); pane(B, es[8], 1.3, 3.2, 3.65, 4.95, 2, FRAME_W, GLASS, r);
  doors(7, 3, 5.2); for (const t of [1, 5.2]) pane(B, es[7], t, t + 2, 3.65, 5.0, 2, FRAME_W, GLASS, r); pane(B, es[1], 1.3, 3.2, 3.65, 4.95, 2, FRAME_W, GLASS, r); pane(B, es[1], 1.3, 3.2, 0.8, 2.1, 2, FRAME_W, GLASS, r);
  pane(B, es[11], 5, 7, 3.65, 4.95, 2, FRAME_W, GLASS, r); pane(B, es[11], 10, 12, 3.65, 4.95, 2, FRAME_W, GLASS, r);
  { const f = faceOf(B, es[11]), CREAM = 0xe6cf9c; f.block(0.9, 8.2, 0, 2.45, 0, 2.1, CREAM, PAT.boards); f.block(0.7, 8.4, 2.45, 2.6, 0, 2.4, 0xefe2bf, PAT.gloss); // the sunroom, and its open black doors to the street
    const g = new Face(B, { x: f.at(0.9, 0, 0)[0], z: f.at(0.9, 0, 0)[2] }, { x: f.at(0.9, 0, 2.1)[0], z: f.at(0.9, 0, 2.1)[2] }); g.rect(0.2, 1.95, 0.05, 2.2, 0x15181b, PAT.gloss, 0.04); g.rect(0.3, 1.0, 0.15, 2.1, 0x35434a, PAT.glass, 0.06); g.rect(1.15, 1.85, 0.15, 2.1, 0x35434a, PAT.glass, 0.06); }
  return s.h;
};
/** no. 9, tucked behind its hedge: charcoal boards with a white brick corner */
const nine: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: WHITE_BLOCK[0], pat: PAT.block, roofCol: 0x393c41, trim: 0x2d3034 };
  villa(B, b, es, s, [0, 5, 8, 12]);
  { const f = faceOf(B, es[8]); f.gable(0, f.l - 1.3, 0, s.h - 0.04, s.pitch, CHAR, PAT.vboards, 0.05); pane(B, es[8], 1.4, 3.4, 0.3, 2.15, 2, DARK, GLASS, r, 0.04); }
  { const f = faceOf(B, es[12]); f.gable(0, f.l, 0, s.h - 0.04, s.pitch, CHAR, PAT.vboards, 0.04); } garageDoor(B, es[11], 1.2, 6, 2.15, 0x3a3d42); plainWindows(B, es, [7], DARK, r);
  return s.h;
};
/** no. 12, straight ahead at the end of the street: a tan garage box and a low wing with a clerestory */
const twelve: Hero = (B, _b, p, es, r) => {
  const TAN = 0xb09376, BLACK = 0x2b2d31, low = 2.75;
  es.forEach((e, i) => { const tan = i === 6 || i === 7 || i === 8; B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, tan ? 3.2 : low, e.nx, e.nz, tan ? TAN : i === 5 ? 0xa7a9a6 : 0x5b5e60, tan ? PAT.boards : i === 5 ? PAT.block : PAT.boards); });
  flatRoof(B, p, es, { h: low + 0.2, roofCol: 0x54585c, trim: BLACK }, low + 0.2, i => i < 5 || i > 8);
  const slab = (f: Face, t0: number, t1: number, o0: number, o1: number, ya: number, yb: number, th: number) => { // a mono-pitch roof, higher at t0
    const P = (t: number, o: number, y: number) => f.at(t, y, o), k = (yb - ya) / (t1 - t0), n = 1 / Math.hypot(1, k);
    B.quad(P(t0, o0, ya), P(t1, o0, yb), P(t1, o1, yb), P(t0, o1, ya), [-f.ux * k * n, n, -f.uz * k * n], BLACK, PAT.roof, [[0, t0], [0, t1], [o1 - o0, t1], [o1 - o0, t0]]);
    B.quad(P(t0, o0, ya - th), P(t1, o0, yb - th), P(t1, o1, yb - th), P(t0, o1, ya - th), [0, -1, 0], 0x6e675d);
    for (const [o, s] of [[o0, -1], [o1, 1]]) B.quad(P(t0, o, ya - th), P(t1, o, yb - th), P(t1, o, yb), P(t0, o, ya), [f.nx * s, 0, f.nz * s], BLACK, PAT.gloss);
    for (const [t, y, s] of [[t0, ya, -1], [t1, yb, 1]]) B.quad(P(t, o0, y - th), P(t, o1, y - th), P(t, o1, y), P(t, o0, y), [f.ux * s, 0, f.uz * s], BLACK, PAT.gloss);
  };
  { // the garage: boards the same colour as its door
    const f = faceOf(B, es[7]), L = f.l, A = 3.75, Z = 3.3, wedge = (t: number) => A + ((Z - A) * t) / L - 0.12;
    B.quad(f.at(0, 3.1, 0.01), f.at(L, 3.1, 0.01), f.at(L, wedge(L), 0.01), f.at(0, wedge(0), 0.01), [f.nx, 0, f.nz], TAN, PAT.boards, [[0, 3.1], [L, 3.1], [L, wedge(L)], [0, wedge(0)]]);
    for (const [t, g] of [[0, -1], [L, 1]] as const) B.quad(f.at(t, 3.1, 0), f.at(t, 3.1, -7), f.at(t, wedge(t), -7), f.at(t, wedge(t), 0), [f.ux * g, 0, f.uz * g], TAN, PAT.boards, [[0, 3.1], [7, 3.1], [7, wedge(t)], [0, wedge(t)]]);
    slab(f, -0.35, L + 0.35, -7.2, 0.65, A + 0.04, Z - 0.02, 0.16);
    f.rect(1.2, 6.75, 0, 2.5, 0x8d745b, PAT.plain, 0.03); f.rect(1.3, 6.65, 0.02, 2.4, 0xb59878, PAT.gloss, 0.06); for (let i = 1; i < 12; i++) f.rect(1.3, 6.65, i * 0.2 - 0.008, i * 0.2 + 0.008, 0x8d745b, PAT.plain, 0.065);
  }
  { // the wing to its left: grey block, black window, dark entry, then a strip of high windows under a rising roof
    const f = faceOf(B, es[5]), L = f.l, A = 3.85, Z = 3.2, y = (t: number) => A + ((Z - A) * t) / L - 0.1;
    B.quad(f.at(0, 2.7, 0.02), f.at(L, 2.7, 0.02), f.at(L, y(L), 0.02), f.at(0, y(0), 0.02), [f.nx, 0, f.nz], 0x27353c, PAT.glass); for (const t of [0.05, 1.55, 3.1, 4.65, L - 0.05]) f.block(t - 0.05, t + 0.05, 2.7, y(t), 0, 0.08, BLACK, PAT.gloss); f.block(0, L, 2.62, 2.74, 0, 0.1, BLACK, PAT.gloss);
    slab(f, -0.8, L + 0.1, -5.5, 0.9, A + 0.06, Z - 0.02, 0.15);
    pane(B, es[5], 1.2, 4.1, 0.75, 2.2, 3, 0x17191c, GLASS, r); f.rect(4.75, L, 0, 2.62, 0x1e2023, PAT.gloss, 0.05); f.rect(5.0, 5.95, 0, 2.2, 0x3a2f28, PAT.gloss, 0.08);
  }
  plainWindows(B, es, [4, 12, 13], 0x17191c, r);
  return 3.2;
};
/** no. 10, down its own drive: dark brown boards */
const ten: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: 0x41332d, pat: PAT.vboards, roofCol: 0x5b5f64, trim: 0x2b2d31 };
  villa(B, b, es, s, [0, 4, 7, 12]); garageDoor(B, es[1], 1.4, 6.3, 2.15, 0x2d2826); pane(B, es[4], 2.6, 6, 0.4, 2.15, 3, 0x17191c, GLASS, r); plainWindows(B, es, [5, 6, 13], 0x17191c, r);
  return s.h;
};
/** no. 8: slate boards on the left, tan brick and a double garage on the right */
const eight: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: 0xb0906c, pat: PAT.brick, roofCol: 0x55575a, trim: 0xe4e2dc }, SLATE: Skin = [0x596067, PAT.boards];
  villa(B, b, es, s, [0, 2, 9, 12], { 12: SLATE, 13: SLATE, 11: SLATE, 10: SLATE });
  { const f = faceOf(B, es[12]); f.gable(0, f.l, 0, s.h - 0.03, s.pitch, SLATE[0], PAT.boards, 0.03); pane(B, es[12], 0.9, 4.3, 1.45, 1.95, 3, 0x2a2d31, GLASS, r, 0.03); }
  { const f = faceOf(B, es[0]); garageDoor(B, es[0], 1.2, 6.3, 2.2, 0x35383d); f.block(3.5, 3.95, 3.15, 3.7, 0.01, 0.05, 0x6e7174, PAT.boards); }
  { const f = faceOf(B, es[14]); f.rect(0.4, 1.4, 0, 2.15, 0x26292d, PAT.gloss, 0.05); } plainWindows(B, es, [1, 6], FRAME_W, r);
  return s.h;
};
/** no. 6: white plaster, charcoal roof, a slate gable over the entrance and a big white one to the street */
const six: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.66, pitch: 0.5, wall: 0xeeedea, pat: PAT.plain, roofCol: 0x3a3c41, trim: 0xe9e9e6 }, SL = 0x555960;
  villa(B, b, es, s, [4, 6, 9]);
  { const e = es[4]; slot(B, e, 1.0, 1.85, 0.2, 2.3, s.h, s.pitch, 0x1a1c1f, SL, PAT.boards, r); slot(B, e, 5.35, 6.2, 0.2, 2.3, s.h, s.pitch, 0x1a1c1f, SL, PAT.boards, r); faceOf(B, e).block(0.22, 0.5, 1.15, 1.5, 0, 0.12, 0x26282c, PAT.gloss); }
  { const f = faceOf(B, es[0]); pane(B, es[0], 0.6, 1.15, 0.5, 2.1, 1, 0x1a1c1f, GLASS, r); pane(B, es[0], 2.3, 2.85, 0.5, 2.1, 1, 0x1a1c1f, GLASS, r);
    f.rect(3.45, 4.75, 0, 2.4, 0x1d1f23, PAT.gloss, 0.05); f.rect(3.75, 4.5, 0.02, 2.2, 0x2c2a33, PAT.gloss, 0.09); f.rect(4.8, f.l, 0, s.h, SL, PAT.boards, 0.04); f.dormer(3.9, f.l + 0.9, s.h, { ...s, eave: 0.4 }, SL, PAT.boards, 0.55); pane(B, es[0], 5.4, 6.0, 0.5, 2.1, 1, 0x1a1c1f, GLASS, r, 0.04); }
  { const f = faceOf(B, es[3]); f.rect(0, f.l, 2.2, s.h, 0xeeedea, PAT.plain, 0.02); garageDoor(B, es[3], 0.5, 5.3, 2.2, 0x26282c); garageDoor(B, es[3], 5.7, 8.1, 2.2, 0x26282c); }
  plainWindows(B, es, [5, 8], 0x1a1c1f, r);
  return s.h;
};
/** no. 4: cedar and grey plaster under one gable */
const four: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: 0xa9abb2, pat: PAT.plain, roofCol: 0x44464a, trim: 0xe4e4e1 };
  villa(B, b, es, s, [0, 2, 6, 9]);
  { const f = faceOf(B, es[0]); f.gable(0, 3.05, 0, s.h - 0.03, s.pitch, 0x86583c, PAT.boards, 0.05); for (const t of [0.95, 2.05]) { pane(B, es[0], t, t + 0.55, 0.25, 2.1, 1, FRAME_W, GLASS, r, 0.05); f.rect(t, t + 0.55, 0.85, 0.91, FRAME_W, PAT.gloss, 0.14); } }
  garageDoor(B, es[10], 0.5, 5.2, 2.15, 0x55585c); plainWindows(B, es, [1, 15, 2], FRAME_W, r);
  return s.h;
};
/** no. 2 on the other corner: slate boards, pale block piers either side of the garage */
const two: Hero = (B, b, _p, es, r) => {
  const s = { ...TILE, h: 2.62, wall: 0x4a4f59, pat: PAT.boards, roofCol: 0x5c5f63, trim: 0x3d4148, gable: 0x4a4f59, gablePat: PAT.boards }, PIER: Skin = [0xb7b4ac, PAT.block];
  villa(B, b, es, s, [0, 7, 13], { 0: PIER, 17: PIER, 1: PIER });
  garageDoor(B, es[0], 1.45, 6.35, 2.15, 0x2f313a, 0x3d4148);
  { const e = es[2]; pane(B, e, 0.5, 1.2, 1.2, 2.1, 1, FRAME_W, 0x8b9599, r); pane(B, e, 1.75, 2.3, 0.9, 2.1, 1, FRAME_W, 0x8b9599, r); pane(B, e, 3.7, 5.6, 0.7, 2.1, 2, FRAME_W, 0x8b9599, r); }
  plainWindows(B, es, [3, 7, 9, 12], FRAME_W, r);
  return s.h;
};

// ---------------------------------------------------------------- the school
const SNOW = 0xeceeed, ORANGE = 0xe8622a, YELLOW = 0xe2b02c, BROWN = 0x3f3129, BLACK = 0x26282b, SPLASH = 0x3b5563;
const H2 = 8.2;
/** a coloured panel with a window hanging below it, as all round the classroom blocks */
function badge(f: Face, t0: number, t1: number, col: number) { f.block(t0, t1, 6.2, 7.45, 0, 0.1, col); f.block(t0, t1, 4.75, 6.2, 0, 0.1, 0x1b1e21, PAT.gloss); f.rect(t0 + 0.1, t1 - 0.1, 4.85, 6.1, SPLASH, PAT.glass, 0.13); }
function lowWindow(f: Face, t0: number, t1: number, col: number) { f.block(t0, t1, 1.35, 2.75, 0, 0.09, 0x1b1e21, PAT.gloss); f.rect(t0 + 0.08, t1 - 0.08, 1.43, 2.67, 0x4b6b5e, PAT.glass, 0.12); f.block(t0, t1, 0.35, 1.35, 0, 0.09, col); }
function grid(f: Face, t0: number, t1: number, y0: number, y1: number, nx: number, ny: number, out: number, bar = 0x17191c) { f.rect(t0, t1, y0, y1, bar, PAT.gloss, out); const w = (t1 - t0) / nx, h = (y1 - y0) / ny; for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) f.rect(t0 + i * w + 0.05, t0 + (i + 1) * w - 0.05, y0 + k * h + 0.05, y0 + (k + 1) * h - 0.05, [0x5d7f95, 0x4c6b80, 0x6b8ba0, 0x3f5b6d][(i * 3 + k * 5) % 4], PAT.glass, out + 0.03); }
/** walls of a two-storey block: white boards on the long sides, black ribbed cladding on the ends */
function block2(B: Builder, p: V2[], es: Edge[], long: number[], look: { roofCol: number }) {
  es.forEach((e, i) => { const white = long.includes(i); B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, H2, e.nx, e.nz, white ? SNOW : BLACK, white ? PAT.boards : PAT.corrugated); });
  flatRoof(B, p, es, { h: H2 + 0.12, roofCol: look.roofCol, trim: 0xdfe2e1 });
}

/** The front: the long white block facing the car park, with the big orange frames. */
const front: Hero = (B, _b, p, es) => {
  const LONG = es.length - 1; // the straight front, left (south) to right
  block2(B, p, es, [LONG, 2, 6, 10], { roofCol: 0x8c9093 });
  const f = faceOf(B, es[LONG]), L = f.l;
  { // a long shallow gable over the flat edges, black at the ends
    const c: P3[] = [[-57.6, 65.1], [-75.8, 58.3], [-88.7, 92.4], [-70.5, 99.2]].map(([x, z]) => [x, H2 + 0.1, z]), up = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, H2 + 1.75, (a[2] + b[2]) / 2], n = up(c[0], c[1]), s = up(c[2], c[3]), k = 0.17;
    B.quad(c[0], n, s, c[3], [0.92 * k, 0.98, 0.35 * k], 0x9a9ea0, PAT.roof); B.quad(c[1], n, s, c[2], [-0.92 * k, 0.98, -0.35 * k], 0x9a9ea0, PAT.roof); B.tri(c[0], c[1], n, [0.35, 0, -0.94], BLACK, PAT.corrugated, [0, 0], [19.4, 0], [9.7, 1.65]); B.tri(c[3], c[2], s, [-0.35, 0, 0.94], BLACK, PAT.corrugated, [0, 0], [19.4, 0], [9.7, 1.65]);
  }
  f.block(-0.15, L + 0.15, H2 - 0.55, H2 + 0.15, 0, 0.45, 0xe3e6e5, PAT.gloss); // deep white fascia
  for (const t of [0, L]) f.block(t - 0.12, t + 0.12, 0, H2, 0, 0.45, 0xe3e6e5, PAT.gloss);
  badge(f, 1.0, 2.5, YELLOW); badge(f, 4.5, 6.0, ORANGE); badge(f, 30.0, 31.6, ORANGE); badge(f, 33.6, 35.3, YELLOW);
  { // projecting orange box round a dark window
    const a = 7.2, b = 14.3, y0 = 3.7, y1 = 7.5, o = 1.15, w = 0.42;
    f.block(a, b, y1 - w, y1, 0, o, ORANGE); f.block(a, b, y0, y0 + w, 0, o, ORANGE); f.block(a, a + w, y0, y1, 0, o, ORANGE); f.block(b - w, b, y0, y1, 0, o, ORANGE);
    f.block(a + w, a + 1.0, y0 + w, y1 - w, 0, 0.3, BLACK); grid(f, a + 1.0, b - w, y0 + w, y1 - w, 5, 2, 0.15);
  }
  f.block(14.3, 21.5, 3.7, 7.5, 0, 0.55, BROWN, PAT.vboards); // dark timber behind the name
  { const a = 21.5, b = 28.3; f.block(a, b, 3.55, 7.55, 0, 0.5, BLACK, PAT.gloss); grid(f, a + 0.45, b - 0.3, 3.95, 7.1, 6, 3, 0.52); f.block(a + 0.08, a + 0.32, 3.6, 7.5, 0.5, 0.66, 0xf0f1ef, PAT.gloss); }
  { // the entrance: an orange portal, dark glass set back, and a white raking post
    const a = 17.5, b = 28.4, y = 3.75, o = 1.7;
    f.rect(a, b, 0, y, 0x15181b, PAT.gloss, 0.03); grid(f, a + 0.9, b - 0.9, 0.1, 3.0, 7, 1, 0.06);
    f.block(a, b, y - 0.62, y, 0, o, ORANGE); f.block(a, a + 0.85, 0, y, 0, o, ORANGE); f.block(b - 0.85, b, 0, y, 0, o, ORANGE);
    f.bar(a + 2.3, 0, o + 0.5, a + 3.1, y - 0.5, o - 0.2, 0.2, 0xe8e9e6); f.bar(b - 2.2, 0, o + 0.5, b - 3.0, y - 0.5, o - 0.2, 0.2, 0xe8e9e6);
  }
  lowWindow(f, 2.6, 4.6, ORANGE); f.rect(7.6, 13.8, 0.3, 2.8, 0x1b1e21, PAT.gloss, 0.05); grid(f, 7.7, 13.7, 0.4, 2.7, 6, 1, 0.07); lowWindow(f, 28.8, 30.2, YELLOW); lowWindow(f, 31.6, 33.7, ORANGE);
  // black end walls: a yellow panel and strips of window; the ground floor is white with a painted mural
  for (const i of [es.length - 2, 0, 1]) { const g = faceOf(B, es[i]); if (g.l < 6) continue; g.rect(0, g.l, 0, 3.4, SNOW, PAT.boards, 0.03); const m = g.l * 0.3; g.block(m, m + 2.6, 5.2, 6.4, 0, 0.1, YELLOW); g.rect(m + 2.7, Math.min(g.l - 0.8, m + 7.2), 5.2, 6.4, SPLASH, PAT.glass, 0.06); }
  { const g = faceOf(B, es[es.length - 2]), cols = [0x2f86a8, 0x4fae8f, 0xe2b02c, 0x7bbf4a, 0x24507f, 0xe8622a]; for (let k = 0; k < 10; k++) { const t = 1.2 + k * 1.6; g.gableTri(t, t + 1.8, 0.3, 2.6 + (k % 3) * 0.2, cols[k % 6], 0.06); } }
  for (const i of [2, 6, 10]) { const g = faceOf(B, es[i]); if (g.l > 5) { badge(g, 0.8, 2.3, i % 4 ? YELLOW : ORANGE); badge(g, g.l - 2.6, g.l - 1.1, ORANGE); lowWindow(g, 2.4, 4.4, YELLOW); } }
  return H2;
};
/** The second classroom block, seen from the sports car park. */
const secondBlock: Hero = (B, _b, p, es) => {
  const long = es.flatMap((e, i) => (Math.abs(e.nx * 0.36 + e.nz * 0.93) > 0.75 && e.l > 5 ? [i] : []));
  block2(B, p, es, long, { roofCol: 0x8c9093 });
  for (const i of long) { const f = faceOf(B, es[i]); let k = i; for (let t = 1; t + 1.6 < f.l; t += 3.1, k++) { if (k % 4 === 3) { f.block(t - 0.3, t + 2.3, 0.2, 7.5, 0, 0.35, k % 8 === 3 ? ORANGE : BROWN, k % 8 === 3 ? PAT.plain : PAT.vboards); f.rect(t + 0.1, t + 1.9, 4.4, 6.9, SPLASH, PAT.glass, 0.38); } else { badge(f, t, t + 1.5, k % 2 ? ORANGE : YELLOW); lowWindow(f, t, t + 1.8, k % 3 ? YELLOW : ORANGE); } } }
  es.forEach((e, i) => { if (long.includes(i) || e.l < 5) return; const g = faceOf(B, e); g.block(1, 3.4, 5.2, 6.4, 0, 0.1, YELLOW); g.rect(3.5, Math.min(g.l - 0.5, 7), 5.2, 6.4, SPLASH, PAT.glass, 0.06); });
  return H2;
};
/** School office: white block, a black door, a yellow recess, then dark boards, under thin white roofs. */
const office: Hero = (B, _b, p, es) => {
  const h = 3.5; es.forEach(e => B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, 0xe4e4df, PAT.block)); flatRoof(B, p, es, { h: h + 0.35, roofCol: 0xa6abac, trim: 0xe9ebea });
  const i = es.reduce((m, e, k) => (e.nx * 0.94 + e.nz * 0.35 > 0.9 && e.l > es[m].l * (es[m].nx > 0.8 ? 1 : 0) ? k : m), 0), f = faceOf(B, es[i]), L = f.l;
  f.rect(0.4, 5.2, 0, h, 0xe9e9e5, PAT.block, 0.03); f.rect(3.6, 5.0, 0, 2.5, 0x15181b, PAT.gloss, 0.06); f.rect(5.2, 10.2, 0, h, YELLOW, PAT.plain, 0.03); grid(f, 6.2, 9.8, 0.1, 2.7, 4, 1, 0.05); f.rect(10.2, L - 1.6, 0, h, BROWN, PAT.vboards, 0.04); grid(f, 12, 14.6, 1.0, 2.4, 3, 1, 0.06); f.rect(L - 1.6, L, 0, h, ORANGE, PAT.plain, 0.05);
  f.block(-0.4, L + 0.4, h, h + 0.22, -0.2, 1.2, 0xe9ebea, PAT.gloss);
  return h;
};
/** The hall: a tall black box behind everything else. */
const hall: Hero = (B, _b, p, es) => {
  const h = 7.6; es.forEach(e => { B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, BLACK, PAT.corrugated); const f = faceOf(B, e); if (f.l > 8) grid(f, 1.2, f.l - 1.2, 5.6, 6.8, Math.round(f.l / 1.8), 1, 0.05); }); flatRoof(B, p, es, { h: h + 0.15, roofCol: 0x55595d, trim: 0x3a3d41 });
  return h;
};
/** Library and staff rooms, with the orange welcome wall at the entrance end. */
const library: Hero = (B, _b, p, es) => {
  const h = 4.1; es.forEach((e, i) => { const col = [BLACK, ORANGE, BLACK, 0x5b6064][i % 4]; B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, e.l < 6 ? col : BLACK, PAT.corrugated); const f = faceOf(B, e); if (f.l > 7) grid(f, 1, f.l - 3.2, 0.5, 2.9, Math.round(f.l / 1.7), 1, 0.05); if (f.l > 7 && e.nx > 0.3) f.block(f.l - 3, f.l, 0, h - 0.3, 0, 0.12, ORANGE); });
  flatRoof(B, p, es, { h: h + 0.2, roofCol: 0xd9dcdb, trim: 0xe9ebea });
  return h;
};
const link: Hero = (B, _b, p, es) => { const h = 3.4; es.forEach(e => B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, 0x45484c, PAT.corrugated)); flatRoof(B, p, es, { h: h + 0.2, roofCol: 0x9fa4a5, trim: 0xd9dcdb }); return h; };
/** The Borman Road side: white boards with a long strip of window, then black and orange checks, and a raised black box. */
const roadSide: Hero = (B, _b, p, es) => {
  const h = 4.3; es.forEach(e => B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, SNOW, PAT.boards)); flatRoof(B, p, es, { h: h + 0.15, roofCol: 0xb9bdbd, trim: 0xe3e6e5 });
  const f = faceOf(B, es.reduce((m, e) => (e.nz < -0.5 && e.l > (m.nz < -0.5 ? m.l : 0) ? e : m), es[0])), L = f.l;
  grid(f, 1.5, L * 0.56, 1.6, 2.7, 11, 1, 0.05); for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) f.block(L * 0.6 + i * 1.9, L * 0.6 + (i + 1) * 1.9 - 0.05, k * 2, k * 2 + 1.95, 0, 0.08, (i + k) % 3 === 0 ? ORANGE : (i + k) % 3 === 1 ? BLACK : 0x4a4e52, (i + k) % 3 ? PAT.corrugated : PAT.plain);
  f.block(L * 0.18, L * 0.82, h, h + 2.0, -4.2, -0.6, BLACK, PAT.corrugated); grid(f, L * 0.2, L * 0.8, h + 0.6, h + 1.5, 12, 1, -0.57);
  return h;
};
/** Bike shed: grey timber slats, bikes inside, and a bright painted wall. */
const bikes: Hero = (B, _b, p, es) => {
  const h = 2.5, xs = p.map(q => q.x), zs = p.map(q => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), TIMBER = 0x8d8981;
  B.box((x0 + x1) / 2, h, (z0 + z1) / 2, (x1 - x0) / 2 + 0.2, 0.22, (z1 - z0) / 2 + 0.2, 0, 0x6f7274, PAT.boards, 0xa3a6a5); B.quad([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [0, -1, 0], 0x5d5a54);
  for (const e of es) { const f = faceOf(B, e); if (f.l < 2) continue; if (e.nz > 0.6) { // the mural
    f.block(0, f.l, 0, h, -0.12, 0, 0x2b6f9c); const c = [0x9fd2e6, 0x3a94bd, 0xd9d43c, 0x7fbf3f, 0x2c8f77, 0xf2efe2, 0x1f4f7d]; for (let i = 0; i < 9; i++) { const t = 0.2 + i * (f.l / 9.4); f.chevron(t, t + f.l / 9.4, 0.12, h - 0.12, c[(i * 3) % 7], c[(i * 5 + 2) % 7], 0.03); } }
  else { for (let y = 0.25; y < h - 0.1; y += 0.24) f.block(0, f.l, y, y + 0.12, -0.05, 0.05, TIMBER); for (let t = 0; t <= f.l; t += f.l / Math.max(1, Math.round(f.l / 2.4))) f.block(t - 0.06, t + 0.06, 0, h, -0.09, 0.09, 0x55524c); } }
  for (let i = 0; i < 9; i++) { const x = x0 + 0.8 + i * 1.02, z = (z0 + z1) / 2, c = [0xc4302b, 0x24507f, 0x2f8f5a, 0x222428, 0xe0862c][i % 5]; for (const d of [-0.5, 0.5]) B.box(x, 0.02, z + d, 0.03, 0.62, 0.3, 0, 0x1c1d20); B.bar([x, 0.35, z - 0.5], [x, 0.75, z + 0.1], 0.05, c); B.bar([x, 0.75, z + 0.1], [x, 0.35, z + 0.5], 0.05, c); B.bar([x - 0.25, 0.95, z + 0.4], [x + 0.25, 0.95, z + 0.4], 0.04, 0x222428); }
  return h;
};
/** thin white-edged roof on slanting posts; `lift` raises one end */
function canopy(B: Builder, p: V2[], y: (q: V2) => number, posts: [number, number, number, number][], th = 0.28) {
  const q = p.length > 4 ? p : p, up = (s: V2, d = 0): P3 => [s.x, y(s) + d, s.z];
  for (let i = 1; i < q.length - 1; i++) { B.tri(up(q[0], th), up(q[i], th), up(q[i + 1], th), [0, 1, 0], 0xc9cecd, PAT.roof); B.tri(up(q[0]), up(q[i]), up(q[i + 1]), [0, -1, 0], 0xb99b74, PAT.boards, [q[0].x, q[0].z], [q[i].x, q[i].z], [q[i + 1].x, q[i + 1].z]); }
  for (let i = 0; i < q.length; i++) { const a = q[i], c = q[(i + 1) % q.length], l = Math.hypot(c.x - a.x, c.z - a.z) || 1; for (const s of [1, -1]) B.quad(up(a, -0.04), up(c, -0.04), up(c, th + 0.05), up(a, th + 0.05), [(-(c.z - a.z) / l) * s, 0, ((c.x - a.x) / l) * s], 0xeef0ef, PAT.gloss); }
  for (const [x, z, x1, z1] of posts) B.bar([x, 0, z], [x1, y({ x: x1, z: z1 }), z1], 0.2, 0xe6e8e6, PAT.gloss);
}
const dropOff: Hero = (B, _b, p) => { // over the edge of the drop-off lane
  canopy(B, p, q => 4.4 + (q.x + 47) * 0.09, [[-47.6, 60, -46, 57.6], [-47.6, 60, -47.6, 62.6], [-48.8, 64.6, -47.4, 62.2], [-48.8, 64.6, -48.6, 66.2]]); return 4.4;
};
const entrance: Hero = (B, _b, p) => { // tall, tilting up towards the car park
  const y = (q: V2) => 3.7 + (q.x + 80) * 0.058, posts: [number, number, number, number][] = [];
  for (const [x, z] of [[-45.5, 33.9], [-49.8, 41.6], [-54, 31.3], [-58, 38.7], [-63, 28.6], [-66.6, 35.6], [-72, 25.8], [-75, 32]]) posts.push([x, z, x + 0.9, z + 0.3], [x + 0.3, z, x - 0.7, z - 0.2]);
  canopy(B, p, y, posts, 0.34); return 5.5;
};
const walkway: Hero = (B, _b, p) => { const hull = [p[0], p[1], p[2], p[3]]; canopy(B, hull, () => 3.0, [[-66.6, 38.6, -66.6, 38.6], [-69.6, 45.8, -69.6, 45.8], [-72.6, 53, -72.6, 53]], 0.18); return 3; };

// ---------------------------------------------------------------- Borman Village
/** Shops: glass fronts under a verandah, cladding above. `glass` lists the walls with shopfronts. */
const shops = (h: number, skins: Skin[], front: (e: Edge) => boolean, roofCol = 0xa9aeb0): Hero => (B, _b, p, es, r) => {
  es.forEach((e, i) => {
    const [w, q] = skins[i % skins.length]; B.wall(e.a.x, e.a.z, e.b.x, e.b.z, 0, h, e.nx, e.nz, w, q);
    if (e.l < 5) return; const f = faceOf(B, e);
    if (front(e)) {
      const n = Math.max(1, Math.round(e.l / 6.5)), w0 = e.l / n;
      for (let k = 0; k < n; k++) { f.rect(k * w0 + 0.25, (k + 1) * w0 - 0.25, 0, 2.95, 0x24272b, PAT.gloss, 0.04); const m = 4, v = (w0 - 0.7) / m; for (let j = 0; j < m; j++) f.rect(k * w0 + 0.35 + j * v + 0.04, k * w0 + 0.35 + (j + 1) * v - 0.04, j === 1 ? 0.05 : 0.4, 2.8, [0x54707a, 0x6b8890, 0x46606a][Math.floor(r() * 3)], PAT.glass, 0.08); f.block(k * w0 - 0.18, k * w0 + 0.18, 0, h, 0, 0.16, skins[(i + 1 + k) % skins.length][0], skins[(i + 1 + k) % skins.length][1]); }
      f.block(-0.1, e.l + 0.1, 3.0, 3.18, 0, 2.3, 0x33363b, PAT.gloss); for (let t = 0.6; t < e.l; t += 5.2) f.block(t - 0.06, t + 0.06, 0, 3.0, 2.1, 2.22, 0x33363b, PAT.gloss);
    } else for (let t = 2; t + 2 < e.l; t += 6) f.rect(t, t + 1.8, 1.0, 2.2, 0x2f3d45, PAT.glass, 0.05);
  });
  flatRoof(B, p, es, { h: h + 0.25, roofCol, trim: 0x3a3d42 });
  return h;
};
const VERT = PAT.vboards;

export const HEROES: Record<number, Hero> = {
  1326385812: joshs, 1318749061: five, 1244963785: three, 1318749058: one, 1244963790: nine, 1244963791: twelve,
  1318398477: ten, 1318398476: eight, 1318398475: six, 1318398474: four, 1318398473: two,
  1369581413: front, 1369581333: secondBlock, 1369581414: office, 1369581331: hall, 1369581328: library, 1369581330: link, 1369581327: roadSide, 1369581334: bikes,
  1369581415: dropOff, 1369581269: () => 0, /* a sail that would hide the entrance */ 1369581329: entrance, 1369581332: walkway,
  991592616: shops(5.0, [[0xeef0ef, VERT], [0xa8432c, VERT], [0x35383d, PAT.boards]], e => e.l > 7),
  757265841: shops(4.8, [[0xeef0ef, VERT], [0x35383d, PAT.boards]], e => e.nz > 0.6 || e.nx < -0.6),
  678976603: shops(5.4, [[0x35383d, VERT], [0xeef0ef, VERT]], e => e.nz > 0.6),
  678976604: shops(5.0, [[0xeef0ef, VERT], [0xa8432c, VERT]], e => e.nx < -0.6),
  991592615: shops(4.2, [[0xe9e4d6, PAT.boards], [0x5f8f86, VERT]], e => e.nx < -0.6),
};
