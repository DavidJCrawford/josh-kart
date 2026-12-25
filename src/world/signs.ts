import * as THREE from 'three';

export interface SignLook { bg: string; fg: string; text: string; sub?: string; icon?: string; border?: string; radius?: number; weight?: number; align?: 'left' | 'center'; accent?: string; draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void }

/** All lettering in the world, packed into one texture and one mesh. */
export class Signs {
  private S = 4096;
  private c = document.createElement('canvas');
  private x = 4; private y = 4; private rowH = 0;
  private cache = new Map<string, [number, number, number, number]>();
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = [];

  constructor(small: boolean) { if (small) this.S = 2048; this.c.width = this.c.height = this.S; }

  private slot(look: SignLook, wm: number, hm: number) {
    const key = JSON.stringify([look.bg, look.fg, look.text, look.sub, look.icon, wm, hm, !!look.draw]);
    const hit = this.cache.get(key); if (hit) return hit;
    const res = (this.S / 4096) * Math.min(170, 900 / wm, 420 / hm), w = Math.max(24, Math.round(wm * res)), h = Math.max(20, Math.round(hm * res));
    if (this.x + w + 4 > this.S) { this.x = 4; this.y += this.rowH + 6; this.rowH = 0; }
    const g = this.c.getContext('2d')!;
    g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = look.bg; g.fillRect(0, 0, w, h);
    if (look.draw) look.draw(g, w, h); else this.lettering(g, look, w, h);
    g.restore();
    const r: [number, number, number, number] = [(this.x + 1) / this.S, 1 - (this.y + h - 1) / this.S, (this.x + w - 1) / this.S, 1 - (this.y + 1) / this.S];
    this.x += w + 6; this.rowH = Math.max(this.rowH, h);
    this.cache.set(key, r);
    return r;
  }

  private lettering(g: CanvasRenderingContext2D, k: SignLook, w: number, h: number) {
    if (k.accent) { g.fillStyle = k.accent; g.fillRect(0, h * 0.88, w, h * 0.12); }
    if (k.border) { g.strokeStyle = k.border; g.lineWidth = Math.max(3, h * 0.05); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2); }
    const font = (s: number) => `${k.weight ?? 800} ${s}px 'Bricolage Grotesque Variable', 'Arial Black', sans-serif`;
    const lines = k.text.split('\n'), mainH = k.sub ? h * 0.56 : h * 0.8, icon = k.icon ? h * 0.72 : 0;
    let s = (mainH / lines.length) * 0.92; g.font = font(s);
    const room = w * 0.9 - (icon ? icon * 1.1 : 0), wide = Math.max(...lines.map(l => g.measureText(l).width));
    if (wide > room) { s *= room / wide; g.font = font(s); }
    g.fillStyle = k.fg; g.textBaseline = 'middle'; g.textAlign = k.align ?? 'center';
    const tx = k.align === 'left' ? w * 0.05 + (icon ? icon * 1.1 : 0) : w / 2 + (icon ? icon * 0.5 : 0);
    const cy = k.sub ? h * 0.4 : h * 0.52;
    lines.forEach((l, i) => g.fillText(l, tx, cy + (i - (lines.length - 1) / 2) * s * 1.02));
    if (k.icon) { g.font = `${icon * 0.8}px sans-serif`; g.textAlign = 'center'; g.fillText(k.icon, w * 0.05 + icon * 0.5, h * 0.53); }
    if (k.sub) { let q = h * 0.2; g.font = `600 ${q}px 'Figtree Variable', sans-serif`; const m = g.measureText(k.sub).width; if (m > w * 0.9) { q *= (w * 0.9) / m; g.font = `600 ${q}px 'Figtree Variable', sans-serif`; } g.textAlign = k.align ?? 'center'; g.fillText(k.sub, k.align === 'left' ? w * 0.05 : w / 2, h * 0.79); }
  }

  /** A flat sign centred at x,y,z facing `face` radians (direction the front looks towards). */
  add(look: SignLook, x: number, y: number, z: number, face: number, w: number, h: number) {
    const [u0, v0, u1, v1] = this.slot(look, w, h);
    const nx = Math.cos(face), nz = Math.sin(face), rx = nz, rz = -nx; // right-hand side as the reader sees it
    const p = (a: number, b: number) => [x + rx * a * w / 2, y + b * h / 2, z + rz * a * w / 2];
    const A = p(-1, -1), B = p(1, -1), C = p(1, 1), D = p(-1, 1);
    this.pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let i = 0; i < 6; i++) this.nor.push(nx, 0, nz);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  /** Lettering lying on the road; `dir` is the way the reader is travelling. */
  floor(look: SignLook, x: number, z: number, dir: number, w: number, l: number, y = 0.03) {
    const [u0, v0, u1, v1] = this.slot(look, w, l * 0.5);
    const fx = Math.cos(dir), fz = Math.sin(dir), rx = -fz, rz = fx;
    const p = (a: number, b: number) => [x + rx * a * w / 2 + fx * b * l / 2, y, z + rz * a * w / 2 + fz * b * l / 2];
    const A = p(-1, -1), B = p(1, -1), C = p(1, 1), D = p(-1, 1);
    this.pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    for (let i = 0; i < 6; i++) this.nor.push(0, 1, 0);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }

  build(aniso: number) {
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.7, alphaTest: 0.5, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true;
    return m;
  }
}
