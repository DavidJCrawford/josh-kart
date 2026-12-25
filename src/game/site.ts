import raw from '../data/site.json';

/** Everything the map pipeline produced (scripts/build_map.py). Metres: x east, z south. */
export interface Building { id: number; p: number[]; a: number; n: string; lv: number; d: number; r?: number[][]; /** open canopy or shade sail */ o?: 1; /** an ordinary house */ h?: 1; /** garage door: which wall, from and to (m) */ g?: [number, number, number] }
export type TreeKind = 'p' | 'b' | 'y' | 'r' | 'c' | 'w' | 'n' | 's';
export interface Site {
  attribution: string;
  extent: [number, number, number];
  route: number[];
  kerbs: number[][];
  buildings: Building[];
  trees: [number, number, number, TreeKind][];
  cars: [number, number, number][];
  water: number[][];
  /** centre lines of the two-way roads */
  centre: Record<'bormanW' | 'bormanE' | 'hareS' | 'hareN' | 'mcc', number[]>;
  /** timber fences between back gardens */
  fences: number[][];
  /** fences on the map, by OpenStreetMap id */
  mapped: Record<string, number[]>;
  /** x, z and radius of the planted island */
  roundabout: [number, number, number];
  /** painted parking bays */
  spaces: number[][];
}
export const SITE = raw as unknown as Site;

export interface V2 { x: number; z: number }
export const pairs = (a: number[]): V2[] => { const o: V2[] = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], z: a[i + 1] }); return o; };

export function pointInPoly(x: number, z: number, poly: V2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** A polyline you can walk along by distance. */
export class Path {
  readonly len: number;
  private cum: number[] = [0];
  constructor(readonly pts: V2[]) {
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    this.len = this.cum[pts.length - 1];
  }
  /** position and unit direction at distance d, shifted `side` metres to the right */
  at(d: number, side = 0) {
    d = Math.max(0, Math.min(this.len, d));
    let lo = 0, hi = this.pts.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.cum[m] <= d) lo = m; else hi = m - 1; }
    const a = this.pts[lo], b = this.pts[lo + 1], l = this.cum[lo + 1] - this.cum[lo] || 1, t = (d - this.cum[lo]) / l;
    const tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    return { x: a.x + (b.x - a.x) * t - tz * side, z: a.z + (b.z - a.z) * t + tx * side, tx, tz, heading: Math.atan2(tz, tx) };
  }
}

/** metres into the route where the clock starts: at the head of Maia Place */
export const START_D = 14;

/** Small seeded random generator so scenery is the same every time. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
