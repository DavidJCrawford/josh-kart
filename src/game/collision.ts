import { pairs, SITE, type V2 } from './site';
import { FENCES, PARKED, SOLID_BOXES, solidPosts } from './layout';

export interface Box { cx: number; cz: number; hx: number; hz: number; c: number; s: number }
export interface Circle { x: number; z: number; r: number }
export interface Seg { ax: number; az: number; bx: number; bz: number }
export interface Hit { nx: number; nz: number; depth: number }

const [X0, Z0, SIZE] = SITE.extent;
const LIMITS = { minX: X0 + 12, maxX: X0 + SIZE - 12, minZ: Z0 + 12, maxZ: Z0 + SIZE - 12 };

export const boxAt = (x: number, z: number, hx: number, hz: number, rot: number): Box => ({ cx: x, cz: z, hx, hz, c: Math.cos(rot), s: Math.sin(rot) });

/** Static world colliders with a coarse grid, plus a short list of moving ones. */
export class Colliders {
  boxes: Box[] = [];
  private nCars: number;
  circles: Circle[] = [];
  segs: Seg[] = [];
  private cell = 12;
  private grid = new Map<number, { b: number[]; c: number[]; s: number[] }>();

  constructor() {
    for (const b of SITE.buildings) if (!b.o) this.addLoop(pairs(b.p), true);
    this.nCars = SITE.cars.length + PARKED.length; // first in the list, so they can be left out
    for (const [x, z, rot] of SITE.cars) this.boxes.push(boxAt(x, z, 2.1, 0.88, rot));
    for (const [x, z, rot] of PARKED) this.boxes.push(boxAt(x, z, 2.2, 0.9, rot));
    for (const [x, z, r, k] of SITE.trees) this.circles.push({ x, z, r: k === 'p' ? 0.62 : k === 's' || k === 'w' ? 0.2 : Math.min(0.6, r * 0.09) });
    for (const f of FENCES) this.addLoop(f.pts, false);
    for (const b of SOLID_BOXES) this.boxes.push(boxAt(...b));
    for (const [x, z, r] of solidPosts()) this.circles.push({ x, z, r });
    this.buildGrid();
  }

  private addLoop(pts: V2[], closed: boolean) {
    for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      this.segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
    }
  }
  private key(cx: number, cz: number) { return (cx + 1000) * 4096 + (cz + 1000); }
  private insert(minX: number, minZ: number, maxX: number, maxZ: number, f: (e: { b: number[]; c: number[]; s: number[] }) => void) {
    for (let x = Math.floor(minX / this.cell); x <= Math.floor(maxX / this.cell); x++)
      for (let z = Math.floor(minZ / this.cell); z <= Math.floor(maxZ / this.cell); z++) {
        const k = this.key(x, z);
        let e = this.grid.get(k);
        if (!e) this.grid.set(k, (e = { b: [], c: [], s: [] }));
        f(e);
      }
  }
  private buildGrid() {
    const pad = 2;
    this.boxes.forEach((b, i) => { const e = Math.hypot(b.hx, b.hz) + pad; this.insert(b.cx - e, b.cz - e, b.cx + e, b.cz + e, c => c.b.push(i)); });
    this.circles.forEach((c, i) => { const r = c.r + pad; this.insert(c.x - r, c.z - r, c.x + r, c.z + r, e => e.c.push(i)); });
    this.segs.forEach((s, i) => this.insert(Math.min(s.ax, s.bx) - pad, Math.min(s.az, s.bz) - pad, Math.max(s.ax, s.bx) + pad, Math.max(s.az, s.bz) + pad, e => e.s.push(i)));
  }

  /**
   * Resolve a circle against everything; returns the strongest hit (or null). Moves pos.
   * `cars` counts parked cars, where they started; driving leaves them to `Shunt`, as they move.
   */
  resolve(pos: V2, radius: number, cars = true): Hit | null {
    let strongest: Hit | null = null;
    const apply = (h: Hit | null) => {
      if (!h) return;
      pos.x += h.nx * h.depth; pos.z += h.nz * h.depth;
      if (!strongest || h.depth > strongest.depth) strongest = h;
    };
    const e = this.grid.get(this.key(Math.floor(pos.x / this.cell), Math.floor(pos.z / this.cell)));
    if (e) {
      for (const i of e.b) if (cars || i >= this.nCars) apply(circleBox(pos, radius, this.boxes[i]));
      for (const i of e.c) {
        const c = this.circles[i], dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), min = radius + c.r;
        if (d < min && d > 1e-6) apply({ nx: dx / d, nz: dz / d, depth: min - d });
      }
      for (const i of e.s) apply(circleSeg(pos, radius, this.segs[i]));
    }
    const border = (nx: number, nz: number, depth: number) => { if (depth > 0) apply({ nx, nz, depth }); };
    border(1, 0, LIMITS.minX - (pos.x - radius)); border(-1, 0, pos.x + radius - LIMITS.maxX);
    border(0, 1, LIMITS.minZ - (pos.z - radius)); border(0, -1, pos.z + radius - LIMITS.maxZ);
    return strongest;
  }

  blocked(x: number, z: number, r: number) { return this.resolve({ x, z }, r) !== null; }
}

export function circleSeg(p: V2, r: number, s: Seg): Hit | null {
  const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - s.ax) * dx + (p.z - s.az) * dz) / l2));
  const ox = p.x - (s.ax + dx * t), oz = p.z - (s.az + dz * t), d = Math.hypot(ox, oz);
  if (d >= r || d < 1e-6) return null;
  return { nx: ox / d, nz: oz / d, depth: r - d };
}

export function circleBox(p: V2, r: number, b: Box): Hit | null {
  const dx = p.x - b.cx, dz = p.z - b.cz, lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
  const qx = Math.max(-b.hx, Math.min(b.hx, lx)), qz = Math.max(-b.hz, Math.min(b.hz, lz));
  let ox = lx - qx, oz = lz - qz;
  const d = Math.hypot(ox, oz);
  let depth: number;
  if (d > 1e-6) {
    if (d >= r) return null;
    ox /= d; oz /= d; depth = r - d;
  } else {
    const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
    if (px < pz) { ox = Math.sign(lx) || 1; oz = 0; depth = px + r; } else { ox = 0; oz = Math.sign(lz) || 1; depth = pz + r; }
  }
  return { nx: ox * b.c - oz * b.s, nz: ox * b.s + oz * b.c, depth };
}
