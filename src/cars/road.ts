import * as THREE from 'three';
import { block, curve, F, loft, Mesher, stations, wheelWell, type Corner, type Curve, type Key } from './shape';
import { INK, Skin, type Ink } from './skin';

/**
 * A modern road car from a table of measurements. Each list is [x, value] along the car:
 * `top` centre-line height, `edge` height of the roof rail or bonnet edge, `edgeW` how far out that edge is,
 * `belt` height of the shoulder under the windows, `wide` half width, `sill` underside.
 */
export interface RoadSpec {
  top: Key[]; edge: Key[]; edgeW: Key[]; belt: Key[]; wide: Key[]; sill: Key[];
  /** wheel centres, wheel radius, arch radius */
  fx: number; rx: number; r: number; arch: number; archFlare?: number;
  /** how far the corners are swept back at the nose and tail */
  noseBend: number; tailBend: number;
  /** height of the widest point, as a fraction of the way from sill to belt */
  hip?: number; edgeR?: number; split?: number;
}
export interface RoadCurves { top: Curve; edge: Curve; edgeW: Curve; belt: Curve; wide: Curve; sill: Curve; x0: number; x1: number }
export const curves = (s: RoadSpec): RoadCurves => ({ top: curve(s.top), edge: curve(s.edge), edgeW: curve(s.edgeW), belt: curve(s.belt), wide: curve(s.wide), sill: curve(s.sill), x0: Math.min(...s.wide.map(k => k[0])), x1: Math.max(...s.wide.map(k => k[0])) });

/** How finely to build: 0 = distant, 1 = parked nearby and traffic, 2 = the player's. */
export type Level = 0 | 1 | 2;
export function roadBody(m: Mesher, s: RoadSpec, level: Level = 2) {
  const c = curves(s);
  m.low = level === 0;
  const sec = (x: number): Corner[] => {
    const bot = c.sill(x), w = c.wide(x), top = Math.max(bot + 0.06, c.top(x)), ye = Math.min(top - 0.003, c.edge(x)), yb = Math.max(bot + 0.03, Math.min(ye - 0.012, c.belt(x))), hip = bot + (yb - bot) * (s.hip ?? 0.62), we = Math.min(w - 0.07, c.edgeW(x));
    const glass = Math.max(0, ye - yb), led = w - 0.035 - Math.min(0.045, glass * 0.6);
    return [[0, bot], [w - 0.13, bot, 0.06], [w - 0.035, bot + Math.min(0.1, (yb - bot) * 0.3), 0.06], [w, hip, 0.16], [w - 0.03, yb, 0.03 + 0.05 * (1 - Math.min(1, glass * 4))], [led, yb + Math.min(0.012, glass * 0.1), 0.02], [we, ye, s.edgeR ?? 0.09], [we * 0.55, ye + (top - ye) * 0.88, 0.2], [0, top]];
  };
  loft(m, {
    xs: stations(c.x0, c.x1, [18, 36, 64][level], level ? [s.fx, s.rx] : []), sec, arc: [2, 3, 4][level], seg: [1, 2, 3][level], split: s.split, inner: 0.45, zones: [1, 6], softCaps: true,
    bend: (x, z) => { const w = c.wide(x) || 1, k = (z / w) ** 2, f = Math.max(0, 1 - (c.x1 - x) / 0.55), b = Math.max(0, 1 - (x - c.x0) / 0.5); return s.noseBend * k * f * f - s.tailBend * k * b * b; },
    arches: [{ x: s.fx, y: s.r, r: s.arch }, { x: s.rx, y: s.r, r: s.arch }],
  });
  for (const x of [s.fx, s.rx]) wheelWell(m, x, s.r, s.arch + 0.004, 0.45, c.wide(x) - 0.035, [10, 16, 24][level]);
  return c;
}

/** Shapes most cars share, painted on the skin. */
export class RoadSkin {
  constructor(readonly k: Skin, readonly s: RoadSpec, readonly c: RoadCurves) {
    const { x0, x1 } = c;
    k.on('side', () => k.shade(x0, 0.12, x1, 0.52, 0.45));
  }
  /** side windows between two x positions, following the roof and the shoulder */
  windows(xf: number, xr: number, o: { pillars?: number[]; body?: number[]; frame?: Ink; drop?: number; rise?: number; tailLift?: number; glass?: Ink; seats?: number[] } = {}) {
    const { k, c } = this, top: Key[] = [], bot: Key[] = [], drop = o.drop ?? 0.055, rise = o.rise ?? 0.03;
    for (let i = 0; i <= 44; i++) {
      const x = xf + ((xr - xf) * i) / 44, b = c.belt(x) + rise + (o.tailLift ?? 0) * Math.max(0, (i - 30) / 14) ** 2, t = c.edge(x) - drop;
      if (t > b + 0.004) { top.push([x, t]); bot.unshift([x, b]); }
    }
    const all = [...top, ...bot], glass = o.glass ?? INK.glass;
    k.on('side', () => {
      k.line(all, 0.03, o.frame ?? INK.trim, true); k.fill(all, glass);
      // seats and headrests, just visible through the glass
      for (const x of o.seats ?? []) { const y = c.belt(x); k.fill([[x + 0.02, y + 0.04], [x - 0.13, y + 0.04], [x - 0.2, y + 0.2], [x - 0.07, y + 0.2]], { c: '#1e242b', r: 0.05, m: 0.1 }, 0.04); k.fill([[x - 0.09, y + 0.215], [x - 0.2, y + 0.215], [x - 0.225, y + 0.32], [x - 0.12, y + 0.32]], { c: '#1e242b', r: 0.05, m: 0.1 }, 0.04); }
      for (const p of o.pillars ?? []) k.fill([[p + 0.05, c.belt(p)], [p - 0.05, c.belt(p)], [p - 0.09, c.edge(p) - drop], [p + 0.0, c.edge(p) - drop]], { c: '#08090b', r: 0.12 });
      for (const p of o.body ?? []) k.fill([[p + 0.08, c.belt(p)], [p - 0.08, c.belt(p)], [p - 0.12, c.edge(p) - drop + 0.01], [p + 0.03, c.edge(p) - drop + 0.01]], INK.paint);
    });
    return this;
  }
  /** glass across the car between two x positions (windscreen, glass roof, rear window), `inset` from the roof edge */
  screen(xa: number, xb: number, inset = 0.05, bowA = 0, bowB = 0, ink: Ink = INK.glass, frame = true) {
    const { k, c } = this, r: Key[] = [], n = 16;
    for (let i = 0; i <= n; i++) { const x = xa + ((xb - xa) * i) / n; r.push([x, c.edgeW(x) - inset]); }
    const l = [...r].reverse().map(([x, z]) => [x, -z] as Key), pts = [...r, [xb + bowB, c.edgeW(xb) * 0.5] as Key, [xb + bowB, -c.edgeW(xb) * 0.5] as Key, ...l, [xa + bowA, -c.edgeW(xa) * 0.5] as Key, [xa + bowA, c.edgeW(xa) * 0.5] as Key];
    k.on('top', () => { if (frame) k.line(pts, 0.03, INK.trim, true); k.fill(pts, ink); });
    return this;
  }
  /** shut line from the shoulder down to the sill, optionally wrapping over the arch */
  door(pts: Key[]) { this.k.on('side', () => this.k.line(pts, 0.008, INK.gap, false, 0.06)); return this; }
  handle(x: number, y: number, ink: Ink = INK.trim) { this.k.on('side', () => { this.k.rect(x - 0.11, y - 0.02, 0.22, 0.045, INK.crease, 0.02); this.k.rect(x - 0.1, y - 0.012, 0.2, 0.024, ink, 0.012); }); return this; }
  arches(w: number, ink: Ink) { const { k, s } = this; k.on('side', () => { for (const x of [s.fx, s.rx]) { const p: Key[] = []; for (let i = 0; i <= 28; i++) { const a = -0.35 + ((Math.PI + 0.7) * i) / 28; p.push([x + Math.cos(a) * s.arch, s.r + Math.sin(a) * s.arch]); } k.line(p, w * 2, ink); } }); return this; }
}

export function mirrors(m: Mesher, x: number, y: number, z: number, color = 0xffffff, fin = F.paint, size = 1) {
  const g = new THREE.SphereGeometry(1, ...(m.low ? [6, 4] : [14, 10])), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)].map(q => Math.sign(q) * Math.abs(q) ** 0.62); p.setXYZ(i, v[0] * 0.075 * size * (v[0] < 0 ? 0.55 : 1), v[1] * 0.062 * size, v[2] * 0.115 * size); }
  g.computeVertexNormals();
  m.add(g, color, fin, { at: [x, y, z + 0.1 * size], mirror: true });
  if (m.low) return;
  m.add(block(0.012, 0.1 * size, 0.18 * size, 0.004), 0x8d99a3, F.chrome, { at: [x - 0.041 * size, y, z + 0.1 * size], mirror: true });
  m.add(block(0.07, 0.025, 0.1, 0.006), 0x101113, F.plastic, { at: [x + 0.01, y - 0.06 * size, z], mirror: true });
}

export function numberPlate(k: Skin, x: number, y: number, text: string) { k.rect(x - 0.18, y - 0.062, 0.36, 0.124, INK.plate, 0.012); k.text(text, x, y - 0.002, 0.1, { c: '#15171a', r: 0.5 }, { font: 'Arial Narrow, Arial, sans-serif', squash: 0.92 }); }
