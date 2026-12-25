import { SITE, START_D, type V2 } from './site';
import { sdf, zoneAt, type Masks } from './masks';

export enum Surface { Asphalt = 0, Gravel = 1, Path = 2, Grass = 3 }

export interface TrackSample extends V2 {
  /** unit tangent */
  tx: number; tz: number;
  /** distance from the start of the route, m */
  d: number;
  halfWidth: number;
  /** signed curvature (1/m), + = turning right */
  curv: number;
}

const FINISH_BACK = 14;
/** splits: out of the school, the McCorquindale corner, back on Borman Road */
const SPLITS = [700, 940, 1290];

/**
 * One long lap, not a circuit: out of Maia Place, round the roundabout, through the school car park, up
 * Hare Puke Drive, round McCorquindale Drive and home along Borman Road. The roundabout is used three times
 * and Borman Road twice, so progress is always searched for near the last known position.
 */
export class Track {
  readonly samples: TrackSample[] = [];
  readonly length: number;
  readonly start = START_D;
  readonly finish: number;
  /** sample indices of the timing splits; the last one is the finish */
  readonly splits: number[] = [];
  private masks: Masks | null = null;

  constructor() {
    const r = SITE.route, n = r.length / 3;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = r[b * 3] - r[a * 3], dz = r[b * 3 + 1] - r[a * 3 + 1], l = Math.hypot(dx, dz) || 1;
      this.samples.push({ x: r[i * 3], z: r[i * 3 + 1], tx: dx / l, tz: dz / l, d: i, halfWidth: r[i * 3 + 2], curv: 0 });
    }
    this.samples.forEach((s, i) => {
      const a = this.samples[Math.max(0, i - 4)], b = this.samples[Math.min(n - 1, i + 4)];
      s.curv = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / 8;
    });
    this.length = n - 1;
    this.finish = n - 1 - FINISH_BACK;
    this.splits.push(...SPLITS, this.finish);
  }

  get count() { return this.samples.length; }
  clamp(i: number) { return Math.max(0, Math.min(this.samples.length - 1, Math.round(i))); }

  /** Nearest sample searched around a previous index (for progress). */
  nearestLocal(x: number, z: number, around: number, back = 30, ahead = 45): number {
    let bi = around, bd = Infinity;
    for (let i = Math.max(0, around - back); i <= Math.min(this.samples.length - 1, around + ahead); i++) {
      const s = this.samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }

  /** Distance to the nearest part of the route, anywhere. */
  distTo(x: number, z: number) {
    let bd = Infinity;
    for (const s of this.samples) bd = Math.min(bd, (s.x - x) ** 2 + (s.z - z) ** 2);
    return Math.sqrt(bd);
  }

  setMasks(m: Masks) { this.masks = m; }

  surfaceAt(x: number, z: number): Surface {
    const m = this.masks;
    if (!m) return Surface.Asphalt;
    if (sdf(m.ground, 0, x, z) > -0.25) return Surface.Asphalt;
    if (sdf(m.ground, 1, x, z) > -0.1) return Surface.Path;
    if (zoneAt(m.zones, 2, x, z) > 0.45) return Surface.Gravel;
    return Surface.Grass;
  }
}
