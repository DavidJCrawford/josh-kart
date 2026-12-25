import * as THREE from 'three';
import { FENCES, LAMPS, SIGN_POSTS, SPOTS } from '../game/layout';
import { SITE, pairs, seeded } from '../game/site';
import type { Track } from '../game/track';
import { sdf, type Masks } from '../game/masks';
import { Builder, PAT } from './materials';
import type { SignLook, Signs } from './signs';

const WHITE = 0xe9e8e2, YELLOW = 0xe2b52a, RED = 0xa03a2e;

const WALKERS: SignLook = { bg: 'transparent', fg: '#ffffff', text: 'walkers', draw: (g, w, h) => {
  g.strokeStyle = g.fillStyle = '#f4efe4'; g.lineCap = 'round';
  for (const [x, k] of [[0.35, 1], [0.66, 0.74]]) { const H = h * 0.8 * k, X = w * x, Y = h * 0.9, L = (a: number, b: number, c: number, d: number) => { g.beginPath(); g.moveTo(X + a * H, Y - b * H); g.lineTo(X + c * H, Y - d * H); g.stroke(); }; g.lineWidth = H * 0.11; g.beginPath(); g.arc(X, Y - H * 0.9, H * 0.1, 0, 7); g.fill(); L(0, 0.7, 0, 0.4); L(0, 0.4, 0.15, 0); L(0, 0.4, -0.15, 0); L(0, 0.68, 0.17, 0.45); L(0, 0.68, -0.17, 0.48); }
} };

/** Painted lines, crossings, arrows and parking bays. */
export function buildMarkings(b: Builder, s: Signs, track: Track, masks: Masks) {
  const strip = (x: number, z: number, h: number, l: number, w: number, col: number, y = 0.018) => {
    const c = Math.cos(h) * l / 2, d = Math.sin(h) * l / 2, nx = -Math.sin(h) * w / 2, nz = Math.cos(h) * w / 2;
    b.quad([x - c - nx, y, z - d - nz], [x + c - nx, y, z + d - nz], [x + c + nx, y, z + d + nz], [x - c + nx, y, z - d + nz], [0, 1, 0], col);
  };
  const S = track.samples, road = (x: number, z: number) => sdf(masks.ground, 0, x, z);
  // centre lines; Borman Road by the retirement village has a hatched strip down the middle instead
  for (const [name, c] of Object.entries(SITE.centre)) {
    const p = pairs(c), hatch = name === 'bormanW'; let acc = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z), h = Math.atan2(p[i + 1].z - p[i].z, p[i + 1].x - p[i].x);
      for (let t = 0; t < l; t += 0.5) {
        const q = t / l, x = p[i].x + (p[i + 1].x - p[i].x) * q, z = p[i].z + (p[i + 1].z - p[i].z) * q, a = acc + t;
        if (road(x, z) < 1) continue;
        if (!hatch) { if (a % 9 < 3) strip(x, z, h, 0.56, 0.12, WHITE); continue; }
        for (const k of [-0.85, 0.85]) strip(x - Math.sin(h) * k, z + Math.cos(h) * k, h, 0.54, 0.11, WHITE);
        if (a % 4 < 0.5) strip(x, z, h + 0.75, 2.2, 0.28, WHITE);
      }
      acc += l;
    }
  }
  // the end of Maia Place: give-way line and triangle on the way out
  { const q = S[61], h = Math.atan2(q.tz, q.tx); for (let t = -1.9; t < 1.9; t += 0.95) strip(q.x - q.tz * t, q.z + q.tx * t, h, 0.32, 0.6, WHITE);
    const o = S[54], P = (a: number, w: number): [number, number, number] => [o.x + o.tx * a - o.tz * w, 0.02, o.z + o.tz * a + o.tx * w]; for (const [a, c, w0, w1] of [[-1.6, -1.25, 0.8, 0.8], [-1.6, 2.2, 0, 0]]) if (w0) b.quad(P(a, -w0), P(a, w1), P(c, w1), P(c, -w0), [0, 1, 0], WHITE); else for (const k of [-1, 1]) b.quad(P(-1.6, 0.85 * k), P(-1.6, 0.6 * k), P(1.6, 0), P(2.2, 0), [0, 1, 0], WHITE); }
  // arrows before each turn
  const arrow = (d: number, way: 'left' | 'right' | 'ahead') => { const q = S[d], look: SignLook = { bg: 'transparent', fg: '#fff', text: 'arrow ' + way, draw: (g, w, h) => { g.fillStyle = g.strokeStyle = '#eceae3'; g.lineWidth = w * 0.15; const k = way === 'left' ? -1 : 1, m = w / 2; g.beginPath(); if (way === 'ahead') { g.moveTo(m, h); g.lineTo(m, h * 0.35); g.stroke(); g.beginPath(); g.moveTo(m, 0); g.lineTo(m + w * 0.26, h * 0.4); g.lineTo(m - w * 0.26, h * 0.4); g.fill(); } else { g.moveTo(m - k * w * 0.16, h); g.lineTo(m - k * w * 0.16, h * 0.36); g.lineTo(m + k * w * 0.16, h * 0.28); g.stroke(); g.beginPath(); g.moveTo(m + k * w * 0.46, h * 0.24); g.lineTo(m + k * w * 0.1, 0); g.lineTo(m + k * w * 0.1, h * 0.52); g.fill(); } } }; s.floor(look, q.x, q.z, Math.atan2(q.tz, q.tx), 1.5, 4, 0.021); };
  arrow(44, 'left'); arrow(322, 'right'); arrow(505, 'right'); arrow(716, 'ahead'); arrow(1246, 'right'); arrow(1535, 'ahead'); arrow(1858, 'right');
  // the red crossings over both school driveways, with walking figures
  for (const [d0, side] of [[532, 1], [690, 1]] as const) { const q = S[d0], h = Math.atan2(q.tz, q.tx), w = q.halfWidth; strip(q.x, q.z, h, 4.2, w * 2, RED, 0.019); for (const k of [-1, 1]) strip(q.x + q.tx * 2 * k, q.z + q.tz * 2 * k, h, 0.14, w * 2, WHITE, 0.021); s.floor(WALKERS, q.x, q.z, h + (side * Math.PI) / 2 * 0, 2.6, 3.2, 0.022); }
  { const q = S[678]; s.floor({ bg: 'transparent', fg: '#f4f2ea', text: 'STOP' }, q.x, q.z, Math.atan2(q.tz, q.tx), 2.4, 3.4, 0.02); }
  { const q = S[430]; s.floor({ bg: '#a03a2e', fg: '#f4efe4', text: '40', sub: 'SCHOOL' }, q.x, q.z, Math.atan2(q.tz, q.tx), 2.4, 4.4, 0.02); }
  // parking bays
  for (const c of SITE.spaces) { const p = pairs(c); if (p.length < 4) continue; const e = p.map((a, i) => ({ a, c: p[(i + 1) % p.length] })), l = e.map(q => Math.hypot(q.c.x - q.a.x, q.c.z - q.a.z)); e.forEach((q, i) => { if (l[i] < 3.6) return; const mx = (q.a.x + q.c.x) / 2, mz = (q.a.z + q.c.z) / 2; if (road(mx, mz) > 0.1) strip(mx, mz, Math.atan2(q.c.z - q.a.z, q.c.x - q.a.x), l[i], 0.1, WHITE, 0.016); }); }
  // yellow no-parking dashes along Borman Road beside the school
  for (let d = 250; d < 332; d += 2) { const q = S[d]; for (const k of [-1, 1]) for (let w = 1.5; w < 9; w += 0.25) { const x = q.x - q.tz * w * k, z = q.z + q.tx * w * k; if (road(x, z) < 0.45) { if (road(x, z) > 0.1) strip(x, z, Math.atan2(q.tz, q.tx), 1, 0.1, YELLOW); break; } } }
}

function buildFences(b: Builder) {
  for (const f of FENCES) for (let i = 0; i < f.pts.length - 1; i++) {
    const p = f.pts[i], q = f.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), h = Math.atan2(dz, dx), mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, k = f.kind;
    if (k === 'hedge' || l < 0.05) continue; // hedges are leafy: see trees.ts
    const every = (step: number, put: (x: number, z: number, i: number) => void) => { const n = Math.max(1, Math.round(l / step)); for (let j = 0; j <= n; j++) put(p.x + (dx * j) / n, p.z + (dz * j) / n, j); };
    if (k === 'timber' || k === 'black' || k === 'brown') {
      const col = k === 'black' ? 0x2a2c30 : k === 'brown' ? 0x5c4a3e : [0x9a8d78, 0x8d8272, 0xa89a80][i % 3]; b.box(mx, 0.04, mz, l / 2, f.h, 0.03, h, col, PAT.vboards); b.box(mx, f.h + 0.02, mz, l / 2, 0.05, 0.06, h, col);
    } else if (k === 'security') { every(2.4, (x, z) => b.box(x, 0, z, 0.03, f.h, 0.03, h, 0x202327)); every(0.2, (x, z) => b.box(x, 0.1, z, 0.012, f.h - 0.15, 0.012, h, 0x202327)); for (const y of [0.25, f.h - 0.15]) b.bar([p.x, y, p.z], [q.x, y, q.z], 0.04, 0x202327); }
    else if (k === 'wall') { // the retirement village: white wall, with grey slats between its pillars
      const n = Math.max(1, Math.round(l / 3.2)); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = p.x + dx * t, z = p.z + dz * t, w = l / n / 2; b.box(x, 0, z, w, j % 2 ? f.h : 0.5, 0.09, h, 0xe9e7df); if (!(j % 2)) for (let y = 0.58; y < f.h - 0.08; y += 0.17) b.box(x, y, z, w, 0.11, 0.025, h, 0x6d7276); }
      every(3.2, (x, z) => b.box(x, 0, z, 0.2, f.h + 0.12, 0.2, h, 0xf2f0e9)); }
    else if (k === 'picket') { every(0.16, (x, z) => b.box(x, 0.06, z, 0.045, f.h - 0.06, 0.012, h, 0xf4f4f0)); every(2.2, (x, z) => b.box(x, 0, z, 0.06, f.h + 0.12, 0.06, h, 0xf4f4f0)); for (const y of [0.3, f.h - 0.25]) b.bar([p.x, y, p.z], [q.x, y, q.z], 0.05, 0xf4f4f0); }
    else if (k === 'plaster') { b.box(mx, 0, mz, l / 2, 0.55, 0.1, h, 0x2b2d31); every(2.6, (x, z) => b.box(x, 0, z, 0.2, f.h, 0.2, h, 0x2b2d31, 0, 0x3b3e43)); every(0.16, (x, z) => b.box(x, 0.55, z, 0.012, f.h - 0.75, 0.012, h, 0x1d1f22)); for (const y of [0.68, f.h - 0.22]) b.bar([p.x, y, p.z], [q.x, y, q.z], 0.04, 0x1d1f22); }
    else if (k === 'steel') { every(1.9, (x, z) => b.box(x, 0, z, 0.07, f.h + 0.1, 0.07, h, 0x9a8a70)); every(0.15, (x, z) => b.box(x, 0.12, z, 0.01, f.h - 0.2, 0.01, h, 0x3a3e43)); for (const y of [0.18, f.h - 0.08]) b.bar([p.x, y, p.z], [q.x, y, q.z], 0.04, 0x3a3e43); }
    else b.box(mx, 0, mz, l / 2, f.h, 0.12, h, 0xb7b4ac, PAT.block);
  }
}

function lamp(b: Builder, x: number, z: number, k: string, track: Track) {
  const q = track.samples.reduce((m, p) => ((p.x - x) ** 2 + (p.z - z) ** 2 < (m.x - x) ** 2 + (m.z - z) ** 2 ? p : m)), dx = q.x - x, dz = q.z - z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, D = 0x2a2d31;
  if (k === 'curve') { b.cyl(x, 0, z, 0.1, 0.07, 6.4, 8, D, PAT.gloss); let a: [number, number, number] = [x, 6.35, z]; for (let i = 1; i <= 5; i++) { const t = i / 5, c: [number, number, number] = [x + ux * 2.4 * (1 - Math.cos(t * 1.57)), 6.35 + 1.5 * Math.sin(t * 1.57), z + uz * 2.4 * (1 - Math.cos(t * 1.57))]; b.bar(a, c, 0.1, D, PAT.gloss); a = c; } b.box(a[0] + ux * 0.35, a[1] - 0.08, a[2] + uz * 0.35, 0.42, 0.1, 0.15, Math.atan2(uz, ux), 0x3a3e43, PAT.gloss); }
  else if (k === 'tee') { b.cyl(x, 0, z, 0.075, 0.075, 5.6, 8, 0x1d1f22, PAT.gloss); b.box(x + ux * 0.55, 5.5, z + uz * 0.55, 0.85, 0.09, 0.13, Math.atan2(uz, ux), 0x1d1f22, PAT.gloss); }
  else { b.cyl(x, 0, z, 0.09, 0.07, 7, 8, 0x8d9296, PAT.gloss); for (const s of [1, -1]) b.box(x + ux * 0.75 * s, 6.95, z + uz * 0.75 * s, 0.6, 0.09, 0.15, Math.atan2(uz, ux), 0x6e7377, PAT.gloss); }
}

function bench(b: Builder, x: number, z: number, h: number) { const c = Math.cos(h), s = Math.sin(h); for (const k of [-0.7, 0.7]) b.box(x + c * k, 0, z + s * k, 0.05, 0.45, 0.22, h, 0x3a3f45); b.box(x, 0.43, z, 0.95, 0.06, 0.24, h, 0xa87c4f, PAT.boards); b.box(x + s * 0.26, 0.6, z - c * 0.26, 0.95, 0.32, 0.03, h, 0xa87c4f, PAT.boards); }
function picnic(b: Builder, x: number, z: number, h: number) { const s = Math.sin(h), c = Math.cos(h); b.box(x, 0.72, z, 0.9, 0.06, 0.4, h, 0xa87c4f, PAT.boards); for (const k of [-0.68, 0.68]) b.box(x - s * k, 0.42, z + c * k, 0.9, 0.05, 0.14, h, 0xa87c4f, PAT.boards); for (const k of [-0.6, 0.6]) { b.bar([x + c * k - s * 0.75, 0, z + s * k + c * 0.75], [x + c * k + s * 0.2, 0.72, z + s * k - c * 0.2], 0.08, 0x8a6540); b.bar([x + c * k + s * 0.75, 0, z + s * k - c * 0.75], [x + c * k - s * 0.2, 0.72, z + s * k + c * 0.2], 0.08, 0x8a6540); } }
function umbrella(b: Builder, x: number, z: number, col: number) { b.cyl(x, 0, z, 0.03, 0.03, 2.4, 6, 0xeeeeea); b.cyl(x, 2.15, z, 1.4, 0.05, 0.5, 8, col, 0, false); b.cyl(x, 0.68, z, 0.4, 0.4, 0.05, 12, 0xe6e3da); for (let i = 0; i < 3; i++) { const a = i * 2.1; b.cyl(x + Math.cos(a) * 0.8, 0, z + Math.sin(a) * 0.8, 0.18, 0.18, 0.45, 8, 0x33383d); } }
function flax(b: Builder, x: number, z: number, r: () => number, k = 1) {
  const col = [0x5b7d3a, 0x6f8f45, 0x4d6b3a, 0x6b5a3c][Math.floor(r() * 4)];
  for (let i = 0; i < 26; i++) { // blades that rise, then bend over
    const a = r() * 6.283, o = (0.25 + r() * 0.75) * k, h = (0.75 + r() * 0.6) * k, w = 0.045 * k, c = Math.cos(a), s = Math.sin(a), droop = 0.55 + r() * 0.4, P = (d: number, y: number, e: number): [number, number, number] => [x + c * d - s * e, y, z + s * d + c * e];
    for (const f of [1, -1]) { const n: [number, number, number] = [-c * 0.6 * f, 0.8, -s * 0.6 * f]; b.quad(P(0.05, 0, -w), P(0.05, 0, w), P(o * 0.6, h, w * 0.8), P(o * 0.6, h, -w * 0.8), n, col); b.tri(P(o * 0.6, h, -w * 0.8), P(o * 0.6, h, w * 0.8), P(o * 1.15, h * droop, 0), n, col); }
  }
}

/** tussock: a mop of thin pale blades */
function tussock(b: Builder, x: number, z: number, r: () => number, k = 1) { const col = [0xa89a5c, 0x8f9152, 0xb8a66a][Math.floor(r() * 3)]; for (let i = 0; i < 12; i++) { const a = r() * 6.283, o = (0.25 + r() * 0.35) * k, h = (0.35 + r() * 0.3) * k, w = 0.035, px = -Math.sin(a) * w, pz = Math.cos(a) * w; for (const s of [1, -1]) b.tri([x - px, 0, z - pz], [x + px, 0, z + pz], [x + Math.cos(a) * o, h, z + Math.sin(a) * o], [-Math.sin(a) * s, 0.5, Math.cos(a) * s], col); } }
/** council bins: red-lidded rubbish, and the little green one for food scraps */
function bin(b: Builder, x: number, z: number, h: number, food = false) { const c = Math.cos(h), s = Math.sin(h); b.box(x, 0.05, z, 0.27, 0.9, 0.27, h, 0x2b3a34, PAT.plain); b.box(x + c * 0.03, 0.95, z + s * 0.03, 0.33, 0.09, 0.3, h, 0xb8322a, PAT.gloss); if (food) { b.box(x - s * 0.55, 0, z + c * 0.55, 0.15, 0.36, 0.13, h, 0x2f8f4a); b.box(x - s * 0.55, 0.36, z + c * 0.55, 0.17, 0.05, 0.15, h, 0x3aa858); } }
function letterbox(b: Builder, x: number, z: number, h: number, col: number, pat: number, tall = 1.05) { b.box(x, 0, z, 0.2, tall, 0.17, h, col, pat); const nx = Math.cos(h), nz = Math.sin(h); b.box(x + nx * 0.2, tall - 0.3, z + nz * 0.2, 0.015, 0.05, 0.12, h, 0x17191c); }

/** street-name blade on a pole */
function streetSign(b: Builder, s: Signs, x: number, z: number, face: number, text: string) { b.cyl(x, 0, z, 0.04, 0.04, 2.9, 8, 0xc9cdd0, PAT.gloss); const nx = Math.cos(face), nz = Math.sin(face); for (const k of [0, Math.PI]) s.add({ bg: '#1d4f9c', fg: '#ffffff', text, weight: 700, border: '#ffffff' }, x + nx * 0.05 * (k ? -1 : 1), 2.65, z + nz * 0.05 * (k ? -1 : 1), face + k, 1.9, 0.36); }
function roadSign(b: Builder, s: Signs, x: number, z: number, face: number, limit: string) { b.cyl(x - Math.cos(face) * 0.05, 0, z - Math.sin(face) * 0.05, 0.035, 0.035, 2.6, 8, 0xc9cdd0, PAT.gloss); s.add({ bg: '#ffffff', fg: '#111111', text: limit, draw: (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d2281e'; g.lineWidth = w * 0.13; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = `800 ${h * 0.44}px 'Figtree Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(limit, w / 2, h * 0.53); } }, x, 2.2, z, face, 0.75, 0.75); }

/** The start and finish arch at the end of Maia Place. */
export function buildArch(track: Track, b: Builder, s: Signs) {
  const q = track.samples[track.start], h = Math.atan2(q.tz, q.tx), rx = -q.tz, rz = q.tx, W = q.halfWidth + 0.9;
  for (const k of [-1, 1]) { const x = q.x + rx * W * k, z = q.z + rz * W * k; b.box(x, 0, z, 0.32, 6.3, 0.32, h, 0x1d2547, PAT.gloss); b.box(x, 0, z, 0.55, 0.5, 0.55, h, 0xe9e6dc, PAT.concrete); }
  b.box(q.x, 5.1, q.z, 0.26, 1.45, W + 0.3, h, 0x1d2547, PAT.gloss);
  s.add({ bg: '#e0402f', fg: '#ffffff', text: 'FLAGSTAFF RACERS', border: '#ffffff' }, q.x - q.tx * 0.3, 5.82, q.z - q.tz * 0.3, h + Math.PI, W * 1.75, 1.25);
  s.add({ bg: '#1d2547', fg: '#fbd94a', text: 'FINISH', draw: (g, w, hh) => { const n = 26, c = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < Math.ceil(hh / c); j++) { g.fillStyle = (i + j) % 2 ? '#1d2547' : '#ffffff'; g.fillRect(i * c, j * c, c + 1, c + 1); } g.fillStyle = '#1d2547'; g.fillRect(w * 0.3, 0, w * 0.4, hh); g.fillStyle = '#fbd94a'; g.font = `800 ${hh * 0.72}px 'Bricolage Grotesque Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FINISH', w / 2, hh * 0.54); } }, q.x + q.tx * 0.3, 5.82, q.z + q.tz * 0.3, h, W * 1.75, 1.25);
  // chequered line
  for (let i = 0; i < 2; i++) for (let k = 0; k < Math.round(q.halfWidth * 2 / 0.6); k++) { const t = -q.halfWidth + 0.3 + k * 0.6, a = (i - 0.5) * 0.6; b.box(q.x + q.tx * a + rx * t, 0, q.z + q.tz * a + rz * t, 0.3, 0.02, 0.3, h, (i + k) % 2 ? 0x17181c : 0xf4f3ee); }
  const lamps: THREE.MeshStandardMaterial[] = [], g = new THREE.Group(), geo = new THREE.SphereGeometry(0.34, 20, 12);
  for (let i = 0; i < 3; i++) { const m = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.25, emissive: 0x000000, emissiveIntensity: 3 }), l = new THREE.Mesh(geo, m), t = (i - 1) * 1.15; l.position.set(q.x + rx * t - q.tx * 0.2, 4.72, q.z + rz * t - q.tz * 0.2); g.add(l); lamps.push(m); }
  b.box(q.x, 4.3, q.z, 0.12, 0.85, 1.9, h, 0x15181d, PAT.gloss);
  return { group: g, lamps };
}

/** Aluminium runabout on its trailer, in a neighbour's drive. */
function boat(b: Builder, x: number, z: number, h: number) {
  const c = Math.cos(h), s = Math.sin(h), P = (a: number, y: number, d: number): [number, number, number] => [x + a * c - d * s, y, z + a * s + d * c], HULL = 0xb9c0c4;
  const ribs = [[-2.4, 0.95, 0.55], [0.6, 0.95, 0.5], [1.9, 0.6, 0.62], [2.7, 0.04, 0.95]];
  for (let i = 0; i < 3; i++) { const [a0, w0, y0] = ribs[i], [a1, w1, y1] = ribs[i + 1]; for (const k of [-1, 1]) { b.quad(P(a0, y0, 0), P(a1, y1, 0), P(a1, 1.0, w1 * 0.8 * k), P(a0, 0.9, w0 * 0.8 * k), [-s * k, -0.4, c * k], 0x3a6ea8, PAT.gloss); b.quad(P(a0, 0.9, w0 * 0.8 * k), P(a1, 1.0, w1 * 0.8 * k), P(a1, 1.45, w1 * k), P(a0, 1.35, w0 * k), [-s * k, 0, c * k], HULL, PAT.gloss); } b.quad(P(a0, 1.2, -w0 * 0.95), P(a1, 1.3, -w1 * 0.95), P(a1, 1.3, w1 * 0.95), P(a0, 1.2, w0 * 0.95), [0, 1, 0], 0xd9dcdd); }
  b.quad(P(-2.4, 0.55, -0.5), P(-2.4, 0.55, 0.5), P(-2.4, 1.35, 0.95), P(-2.4, 1.35, -0.95), [-c, 0, -s], HULL, PAT.gloss);
  b.box(...P(0.5, 1.3, 0), 0.05, 0.55, 0.75, h, 0x8fb0bd, PAT.glass); b.box(...P(-0.6, 1.2, 0), 0.25, 0.4, 0.7, h, 0x2b3f66); b.box(...P(-2.6, 0.7, 0), 0.2, 1.15, 0.2, h, 0x1d1f22, PAT.gloss);
  for (const k of [-0.75, 0.75]) { b.bar(P(-2.2, 0.42, k), P(2.2, 0.42, k * 0.4), 0.08, 0x8d9296); const w = P(-0.7, 0.28, k * 1.3), v = P(-0.7, 0.28, k * 1.3 + 0.01); void v; b.box(w[0], 0, w[2], 0.28, 0.56, 0.08, h, 0x1b1c1f); } b.bar(P(2.2, 0.42, 0), P(3.4, 0.42, 0), 0.09, 0x8d9296);
}
/** The carved silver arch in front of the school. */
function silverArch(b: Builder, x: number, z: number, h: number) {
  const c = Math.cos(h), s = Math.sin(h), H = 4.6, W = 1.15, P = (a: number, y: number): [number, number, number] => [x + a * c, y, z + a * s], edge = (y: number) => W * Math.sqrt(Math.max(0, 1 - (y / H) ** 2.2)), n = 11, col = 0xc6cccf;
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) b.bar(P(edge((i * H) / n) * k, (i * H) / n), P(edge(((i + 1) * H) / n) * k, ((i + 1) * H) / n), 0.16, col, PAT.gloss);
  for (let i = 1; i < n; i++) { const y = (i * H) / n, y2 = ((i + 1) * H) / n; b.bar(P(-edge(y), y), P(edge(y2), y2), 0.06, col, PAT.gloss); b.bar(P(edge(y), y), P(-edge(y2), y2), 0.06, col, PAT.gloss); }
}
function playground(b: Builder, x: number, z: number) {
  b.cyl(x, 0, z, 8.5, 8.5, 0.05, 28, 0xa87850, PAT.aggregate, true, 0xa87850);
  for (const [a, c] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) b.box(x + a, 0, z + c, 0.09, 4, 0.09, 0, 0x2f7f86); b.box(x, 1.6, z, 1.4, 0.12, 1.4, 0, 0x6b4d35, PAT.boards);
  b.cyl(x, 3.9, z, 2.1, 0.05, 1.3, 4, 0xe8622a, 0, false); for (let i = 0; i < 5; i++) b.bar([x - 1.3, 0.3 + i * 0.32, z - 0.5], [x - 1.3, 0.3 + i * 0.32, z + 0.5], 0.06, 0xe2b02c);
  for (const k of [-0.42, 0.42]) b.bar([x + 1.3, 1.8, z + k], [x + 4.4, 0.35, z + k], 0.08, 0xd9d43c); b.quad([x + 1.3, 1.65, z - 0.4], [x + 4.4, 0.25, z - 0.4], [x + 4.4, 0.25, z + 0.4], [x + 1.3, 1.65, z + 0.4], [0.42, 0.9, 0], 0xf2d23c, PAT.gloss);
  const X = x - 1, Z = z - 5; for (const k of [-2.2, 2.2]) { b.bar([X + k, 0, Z - 0.9], [X + k, 2.7, Z], 0.1, 0x33567f); b.bar([X + k, 0, Z + 0.9], [X + k, 2.7, Z], 0.1, 0x33567f); } b.bar([X - 2.2, 2.7, Z], [X + 2.2, 2.7, Z], 0.1, 0x33567f); for (const k of [-0.9, 0.9]) { for (const j of [-0.22, 0.22]) b.bar([X + k + j, 2.7, Z], [X + k + j, 0.5, Z], 0.025, 0x6d7276); b.box(X + k, 0.46, Z, 0.26, 0.05, 0.12, 0, 0x1d1f22); }
}

export function buildProps(b: Builder, s: Signs, track: Track, masks: Masks) {
  const r = seeded(17), G = masks.ground, lawn = (x: number, z: number, k = 0.8) => sdf(G, 0, x, z) < -k && sdf(G, 1, x, z) < -k * 0.6 && sdf(G, 2, x, z) < -k;
  buildFences(b);
  for (const [x, z, k] of LAMPS) lamp(b, x, z, k, track);
  // the roundabout's planted island
  { const [x, z, R] = SITE.roundabout, k = R * 0.72; b.cyl(x, 0, z, k + 1.6, k + 1.4, 0.13, 36, 0xb9a894, PAT.aggregate, true, 0xb9a894); b.cyl(x, 0.13, z, k, k, 0.14, 36, 0xc9c6bd, 0, true, 0x5a4a38); for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (k - 0.6); (r() < 0.6 ? tussock : flax)(b, x + Math.cos(a) * d, z + Math.sin(a) * d, r, 0.8 + r() * 0.5); } }
  // Maia Place: bins, letterboxes, and planting by the doors
  for (const [x, z, h, food] of [[-284.6, -149.2, 0, 1], [-284.3, -125.4, 0, 0], [-273.0, -120.2, Math.PI, 0], [-273.6, -103.2, Math.PI, 1]] as const) { let X = x as number; for (let i = 0; i < 30 && sdf(G, 0, X, z) > -0.7; i++) X -= Math.cos(h) * 0.15; bin(b, X, z, h, !!food); }
  for (const [x, z, h, c, p, t] of [[-289.8, -141.9, 0, 0x1d1f22, 0, 1.1], [-289.8, -141.35, 0, 0x1d1f22, 0, 1.1], [-287.4, -119.6, 0, 0x8a6a48, PAT.vboards, 1.2], [-277.6, -158.6, Math.PI / 2, 0x9b9d9a, PAT.block, 1.25], [-270.9, -118.6, Math.PI, 0xe9e8e3, 0, 1.05], [-271.2, -100.9, Math.PI, 0xb7b4ac, PAT.block, 1.05], [-268.4, -152.4, Math.PI, 0x596067, PAT.boards, 1.1]] as const) letterbox(b, x, z, h, c, p, t);
  for (const [x, z, n] of [[-289.2, -131.6, 7], [-289.4, -124, 6], [-288.6, -106, 7], [-279.6, -159.4, 6], [-270.8, -126, 5], [-271.6, -104.8, 5], [-270.6, -95.6, 5], [-294.8, -152.8, 5]]) for (let i = 0; i < n; i++) { const X = x + (r() - 0.5) * 2.2, Z = z + (r() - 0.5) * 4; if (lawn(X, Z, 0.3)) (i % 2 ? tussock : flax)(b, X, Z, r, 0.6 + r() * 0.4); }
  for (const k of [-0.8, 0.9]) { const x = -276.6 + k, z = -160.2; b.cyl(x, 0, z, 0.2, 0.3, 0.5, 10, 0x4a4d50); flax(b, x, z, r, 0.7); }
  boat(b, -265.9, -141.3, Math.PI + 0.1);
  s.add({ bg: '#e0402f', fg: '#ffffff', text: "JOSH'S\nPIT LANE", icon: '🏁', border: '#ffffff' }, -287.2, 0.95, -137.0, 0.75, 1.7, 0.85); b.box(-287.24, 0, -137.04, 0.03, 1.38, 0.85, 0.75, 0x1d2547);
  // the school: silver arch, banner, signs, and flax beds in the car park
  silverArch(b, -26.6, 58.2, 0.4); { const x = -40.5, z = 40; b.cyl(x, 0, z, 0.05, 0.05, 4.4, 8, 0xc9cdd0, PAT.gloss); for (const f of [0, Math.PI]) s.add({ bg: '#1d2a55', fg: '#ffffff', text: 'HAERE\nMAI', sub: 'welcome', accent: '#e8622a' }, x, 2.7, z + (f ? -0.65 : 0.65) * 0 + 0.55, f, 1.0, 2.8); }
  { let n = 0; for (let i = 0; i < 5000 && n < 210; i++) { const x = -68 + r() * 62, z = 28 + r() * 108; if (lawn(x, z, 0.5) && sdf(G, 0, x, z) > -3.2 && x > -26 - (z - 40) * 0.42) { (r() < 0.75 ? flax : tussock)(b, x, z, r, 1 + r() * 0.6); n++; } } }
  playground(b, -52, 232);
  const P = SIGN_POSTS; streetSign(b, s, ...P.maia, 1.7, 'Maia Pl'); streetSign(b, s, ...P.borman, 1.2, 'Borman Rd'); streetSign(b, s, ...P.hare, 0.3, 'Hare Puke Dr'); streetSign(b, s, ...P.mcc, 0.6, 'McCorquindale Dr'); streetSign(b, s, ...P.loftus, 0.8, 'Loftus Pl'); streetSign(b, s, ...P.borman2, 0.2, 'Borman Rd');
  roadSign(b, s, ...P.fifty, Math.PI + 0.3, '50');
  const disc = (x: number, z: number, f: number) => { b.cyl(x - Math.cos(f) * 0.05, 0, z - Math.sin(f) * 0.05, 0.035, 0.035, 2.7, 8, 0xc9cdd0, PAT.gloss); s.add({ bg: '#fff', fg: '#fff', text: 'no entry', draw: (g, w, h) => { g.fillStyle = '#e9ecec'; g.fillRect(0, 0, w, h); g.fillStyle = '#d2281e'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.46, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(w * 0.2, h * 0.42, w * 0.6, h * 0.16); } }, x, 2.3, z, f, 0.75, 0.75); };
  disc(...P.noEntryA, 0.3); disc(...P.noEntryB, 0.3);
  { const [x, z] = P.give; b.cyl(x, 0, z, 0.035, 0.035, 2.4, 8, 0xc9cdd0, PAT.gloss); for (const sg of [1, -1]) { const w = 0.55, f: [number, number, number] = [0, 0, -sg]; b.tri([x - w, 2.75, z - 0.05 * sg], [x + w, 2.75, z - 0.05 * sg], [x, 1.8, z - 0.05 * sg], f, sg > 0 ? 0xc8281e : 0x8d9296, PAT.gloss); if (sg > 0) b.tri([x - w * 0.68, 2.66, z - 0.06], [x + w * 0.68, 2.66, z - 0.06], [x, 2.02, z - 0.06], f, 0xf4f3ee, PAT.gloss); } }
  // the solar-powered school sign on Borman Road
  { const [x, z] = P.kura, f = Math.PI + 0.35, nx = Math.cos(f), nz = Math.sin(f); b.cyl(x, 0, z, 0.06, 0.06, 4.1, 8, 0x8d9296, PAT.gloss); b.box(x, 4.1, z, 0.35, 0.05, 0.3, f, 0x1c2a44, PAT.gloss); b.box(x, 1.75, z, 0.05, 1.7, 0.5, f, 0x1d1f22); s.add({ bg: '#1d1f22', fg: '#ffffff', text: '40', border: '#d2281e' }, x + nx * 0.08, 2.95, z + nz * 0.08, f, 0.85, 0.85); s.add({ bg: '#c8e02a', fg: '#111111', text: 'KURA\nSCHOOL' }, x + nx * 0.08, 2.12, z + nz * 0.08, f, 0.9, 0.6); }
  s.add({ bg: '#1d2a55', fg: '#ffffff', text: 'Te Ao Mārama\nSchool' }, P.school[0], 1.5, P.school[1], 0.1, 2.6, 1.3); b.box(P.school[0] - 0.1, 0, P.school[1], 0.07, 2.2, 1.35, 0.1, 0x2b2d31);
  // the dairy: sandwich board, tables and umbrellas
  const d = SPOTS.dairy; for (const f of [0.3, 0.3 + Math.PI]) s.add({ bg: '#fff3d6', fg: '#d2402e', text: 'ICE\nCREAM', sub: 'drive-thru, sort of' }, d.x - 3.4 + Math.cos(f) * 0.06, 0.65, d.z + 0.6 + Math.sin(f) * 0.06, f, 1.1, 1.2);
  for (const [x, z, c] of [[-4, 3.4, 0xe0402f], [-4.6, -2.6, 0xf2c14e]]) if (sdf(G, 2, d.x + x, d.z + z) < -1.2) umbrella(b, d.x + x, d.z + z, c);
  // totem at the Borman Village corner
  { const x = 27, z = -14.5; if (sdf(G, 0, x, z) < -0.6) { b.box(x, 0, z, 0.2, 5.6, 1.15, 0.7, 0x35383d, PAT.gloss); for (const f of [0.7, 0.7 + Math.PI]) s.add({ bg: '#a8432c', fg: '#ffffff', text: 'BORMAN\nVILLAGE', sub: 'lollies · pizza · haircuts' }, x + Math.cos(f) * 0.23, 4.3, z + Math.sin(f) * 0.23, f, 2.1, 2.1); } }
  for (const [x, z, h] of [[-58, 226, 0.4], [-45, 240, 2], [60, 158, 0.6], [250, -30, 1.8]]) if (lawn(x, z)) bench(b, x, z, h);
  if (lawn(-60, 238)) picnic(b, -60, 238, 0.5);
  // planted medians: tussock wherever the map has an island in the middle of the road
  for (const c of Object.values(SITE.centre)) { const p = pairs(c); for (let i = 0; i < p.length - 1; i++) { const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); for (let t = 0; t < l; t += 0.55) { const q = t / l, x = p[i].x + (p[i + 1].x - p[i].x) * q + (r() - 0.5) * 0.9, z = p[i].z + (p[i + 1].z - p[i].z) * q + (r() - 0.5) * 0.9, e = sdf(G, 0, x, z); if (e < -0.35 && e > -3) tussock(b, x, z, r, 0.9 + r() * 0.5); } } }
  // reeds and flax round the wetland ponds
  for (const w of SITE.water) { const p = pairs(w); for (const q of p) for (let i = 0; i < 4; i++) { const x = q.x + (r() - 0.5) * 4, z = q.z + (r() - 0.5) * 4; if (lawn(x, z)) flax(b, x, z, r, 0.8 + r() * 0.7); } }
}
