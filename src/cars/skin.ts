import * as THREE from 'three';
import type { Chart, Charts, Key } from './shape';

/** What a patch of skin is made of: colour (null = the car's paint), roughness, metalness, glow. */
export interface Ink { c: string | null; r?: number; m?: number; g?: number }
export const INK = {
  paint: { c: null, r: 0.3, m: 0.1 }, glass: { c: '#0b1016', r: 0.05, m: 0.1 }, trim: { c: '#0c0d0f', r: 0.45 }, black: { c: '#101114', r: 0.75 }, gap: { c: 'rgba(0,0,0,0.78)', r: 0.8 }, crease: { c: 'rgba(0,0,0,0.16)', r: 0.3 },
  chrome: { c: '#e4e8ec', r: 0.08, m: 1 }, silver: { c: '#b9bec4', r: 0.28, m: 0.8 }, lens: { c: '#dfe6ea', r: 0.06, m: 0.3 }, drl: { c: '#ffffff', r: 0.1, g: 1 }, tail: { c: '#c4120f', r: 0.12, g: 1 }, tailDark: { c: '#4c0808', r: 0.1 }, amber: { c: '#e07a10', r: 0.15, g: 0.3 },
  plate: { c: '#f2f2ec', r: 0.5 }, carbon: { c: '#191b1f', r: 0.42, m: 0.2 },
} satisfies Record<string, Ink>;

/**
 * The painted detail of one car: a colour picture (see-through where the car's own paint shows) and a finish
 * picture, each holding a side, top, front and rear view. Draw in metres, y up.
 */
export class Skin implements Charts {
  private col: CanvasRenderingContext2D; private fin: CanvasRenderingContext2D;
  private s: number; private chart: Chart = 'side';
  constructor(readonly px: number, readonly x0: number, len: number, private H: number, private Z = 2.1, readonly twoSides = false) {
    this.s = Math.min(px / len, px / (2 * H + Z), px / (2 * Z));
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = px; return c.getContext('2d')!; };
    this.col = mk(); this.fin = mk(); this.fin.fillStyle = 'rgb(76,26,0)'; this.fin.fillRect(0, 0, px, px);
  }
  /** pixel position of a point on one of the views */
  private at(chart: Chart, x: number, y: number, z: number): [number, number] {
    const { s, H, Z } = this;
    if (chart === 'side') return [(x - this.x0) * s, (H - y) * s];
    if (chart === 'top') return [(x - this.x0) * s, (H + Z / 2 + z) * s];
    if (chart === 'left') return [(x - this.x0) * s, (H + Z + H - y) * s];
    return [(chart === 'front' ? Z / 2 + z : Z + Z / 2 + z) * s, (H + Z + H - y) * s];
  }
  uv(chart: Chart, x: number, y: number, z: number): [number, number] {
    if (this.twoSides && (chart === 'front' || chart === 'rear')) chart = 'top';
    const [u, v] = this.at(chart, x, y, z); return [u / this.px, 1 - v / this.px];
  }
  /** Choose the view to draw on. Side: (x, y). Top: (x, z). Front and rear: (z, y). */
  on(chart: Chart, draw: () => void) {
    this.chart = chart;
    const { s, H, Z, px } = this, [ox, oy] = this.at(chart, this.x0, 0, 0);
    for (const c of [this.col, this.fin]) {
      c.save(); c.beginPath();
      if (chart === 'side') c.rect(0, 0, px, H * s); else if (chart === 'top') c.rect(0, H * s, px, Z * s); else if (chart === 'left') c.rect(0, (H + Z) * s, px, H * s); else c.rect(chart === 'front' ? 0 : Z * s, (H + Z) * s, Z * s, H * s);
      c.clip();
      if (chart === 'side' || chart === 'left') c.setTransform(s, 0, 0, -s, ox - this.x0 * s, oy); else if (chart === 'top') c.setTransform(s, 0, 0, s, ox - this.x0 * s, oy); else c.setTransform(s, 0, 0, -s, ox, oy);
    }
    draw();
    for (const c of [this.col, this.fin]) c.restore();
    return this;
  }
  private ink(k: Ink, f: (c: CanvasRenderingContext2D) => void) {
    const { col, fin } = this;
    if (k.c === null) { col.save(); col.globalCompositeOperation = 'destination-out'; col.fillStyle = col.strokeStyle = '#000'; f(col); col.restore(); } else { col.fillStyle = col.strokeStyle = k.c; f(col); }
    fin.fillStyle = fin.strokeStyle = `rgb(${Math.round((k.r ?? 0.4) * 255)},${Math.round((k.m ?? 0) * 255)},${Math.round((k.g ?? 0) * 255)})`; f(fin);
  }
  /** Filled shape; `round` softens the corners. */
  fill(pts: Key[], k: Ink, round = 0) { this.ink(k, c => { trace(c, pts, true, round); c.fill(); }); return this; }
  line(pts: Key[], w: number, k: Ink, closed = false, round = 0) { this.ink(k, c => { trace(c, pts, closed, round); c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }); return this; }
  disc(x: number, y: number, r: number, k: Ink) { this.ink(k, c => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }); return this; }
  rect(x: number, y: number, w: number, h: number, k: Ink, round = 0) { return this.fill([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], k, round); }
  text(t: string, x: number, y: number, size: number, k: Ink, o: { font?: string; turn?: number; squash?: number } = {}) {
    this.ink(k, c => {
      c.save(); c.translate(x, y); if (o.turn) c.rotate(o.turn);
      const flip = this.chart === 'left' || this.chart === 'front' ? -1 : 1; // these views are seen from the other side
      c.scale((flip * size * (o.squash ?? 1)) / 100, (this.chart === 'top' ? 1 : -1) * size / 100); c.font = `800 100px ${o.font ?? "'Bricolage Grotesque Variable', 'Arial Black', sans-serif"}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0); c.restore();
    });
    return this;
  }
  /** soft darkening, e.g. towards the sills: drawn over whatever is there */
  shade(x0: number, y0: number, x1: number, y1: number, a: number) {
    const c = this.col, g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x0, Math.min(y0, y1), x1 - x0, Math.abs(y1 - y0)); return this;
  }
  textures(aniso = 8) {
    const mk = (c: CanvasRenderingContext2D, srgb: boolean) => { const t = new THREE.CanvasTexture(c.canvas); if (srgb) { t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; } t.anisotropy = aniso; return t; };
    return { color: mk(this.col, true), finish: mk(this.fin, false) };
  }
}

function trace(c: CanvasRenderingContext2D, p: Key[], closed: boolean, round: number) {
  c.beginPath();
  if (!round) { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (closed) c.closePath(); return; }
  const n = p.length;
  if (closed) { c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; c.arcTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2, Math.min(round, 0.49 * Math.hypot(q[0] - p[i][0], q[1] - p[i][1]))); } c.closePath(); } else { c.moveTo(...p[0]); for (let i = 1; i < n - 1; i++) c.arcTo(...p[i], ...p[i + 1], round); c.lineTo(...p[n - 1]); }
}
