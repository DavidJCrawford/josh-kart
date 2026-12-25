import * as THREE from 'three';
import { F, Mesher, panel, type Finish, type Key } from './shape';

export type WheelStyle = 'f1' | 'turbine' | 'billet' | 'alloy' | 'steel';
export interface WheelSpec { r: number; w: number; rim: number; style: WheelStyle; color?: number; stripe?: number; low?: boolean; mid?: boolean }

/** A wheel centred on its hub with the outside facing +z. */
export function wheel(o: WheelSpec): Mesher {
  const m = new Mesher(), { r, w, rim } = o, h = w / 2, seg = o.low ? 14 : o.mid ? 26 : 48;
  const lathe = (pts: Key[], color: number, fin: Finish, n = seg) => m.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateX(Math.PI / 2).toNonIndexed(), color, fin);
  const face = (rr: number, z: number, color: number, fin: Finish) => m.add(new THREE.CircleGeometry(rr, seg).translate(0, 0, z), color, fin);
  // lathe runs from the inside (-z) to the outside (+z); normals face out for a profile going up in y
  const s = r - rim, tyre = 0x131416;
  if (o.low) lathe([[rim, -h], [r, -h], [r, h], [rim, h]], tyre, F.rubber);
  else {
    lathe([[rim, -h * 0.9], [rim + s * 0.3, -h], [rim + s * 0.72, -h], [r - 0.012, -h * 0.86], [r, -h * 0.7], [r, h * 0.7], [r - 0.012, h * 0.86], [rim + s * 0.72, h], [rim + s * 0.3, h], [rim, h * 0.9]], tyre, F.rubber);
    if (o.style !== 'f1' && !o.mid) for (const g of [-0.42, -0.14, 0.14, 0.42]) lathe([[r + 0.0008, g * w - 0.004], [r + 0.0008, g * w + 0.004]], 0x050505, F.dark);
  }
  m.add(new THREE.CircleGeometry(rim + 0.01, seg).rotateY(Math.PI).translate(0, 0, -h * 0.86), 0x0b0b0c, F.dark);
  const ringZ = (a: number, b: number, z: number, color: number, fin: Finish, from = 0, len = Math.PI * 2) => m.add(new THREE.RingGeometry(a, b, seg, 1, from, len).translate(0, 0, z), color, fin);
  const spokes = (n: number, pts: Key[], depth: number, z: number, color: number, fin: Finish, tilt = 0) => { for (let i = 0; i < n; i++) m.add(panel(pts, depth, o.mid || o.low ? 0 : 0.004), color, fin, { at: [0, 0, z], rot: [0, tilt, (i / n) * Math.PI * 2] }); };

  if (o.style === 'f1') {
    // satin wheel cover, slightly dished, with a coloured ring, and the tyre maker's coloured arcs
    lathe([[rim * 0.99, h * 0.93], [rim * 0.94, h * 0.97], [rim * 0.62, h * 0.86], [0.062, h * 0.8]] as Key[], 0x15161a, F.carbon);
    lathe([[0.062, h * 0.78], [0.055, h * 0.92], [0.042, h * 0.99], [0.001, h * 0.99]], 0x2a2c31, F.alloy, 20);
    ringZ(0.078, 0.094, h * 0.9, o.color ?? 0xf2c230, F.gloss);
    const a = rim + s * 0.44, b = rim + s * 0.56;
    for (const f of [0.25, 0.25 + Math.PI]) ringZ(a, b, h + 0.0015, o.stripe ?? 0xf2c230, [0.6, 0, 0, 0], f, 2.1);
    for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; m.add(new THREE.CircleGeometry(0.011, 8).translate(Math.cos(t) * rim * 0.8, Math.sin(t) * rim * 0.8, h * 0.93), 0x050506, F.dark); }
    return m;
  }
  const deep = o.style === 'billet' ? 0.62 : 0.5, zi = h * (0.9 - deep);
  const metal = o.style === 'billet' ? F.chrome : F.alloy, col = o.color ?? (o.style === 'billet' ? 0xe9edf0 : 0xb8bdc3);
  if (o.low) { face(rim, h * 0.7, 0x17181a, F.plastic); spokes(5, [[0, -rim * 0.16], [rim * 0.97, -rim * 0.1], [rim * 0.97, rim * 0.1], [0, rim * 0.16]], 0.012, h * 0.76, col, metal); return m; }
  // barrel, lip and brake disc
  lathe([[rim * 0.98, h * 0.93], [rim * 0.9, h * 0.8], [rim * 0.88, zi - 0.03]] as Key[], col, metal);
  ringZ(rim * 0.955, rim * 1.02, h * 0.935, col, metal);
  face(rim * 0.88, zi - 0.045, 0x09090a, F.dark);
  ringZ(rim * 0.3, rim * 0.72, zi - 0.03, 0x74777b, F.disc);
  const zs = h * 0.72;
  if (o.style === 'turbine') { // swept two-tone blades
    spokes(10, [[rim * 0.12, -rim * 0.06], [rim * 0.94, -rim * 0.02], [rim * 0.94, rim * 0.2], [rim * 0.5, rim * 0.07], [rim * 0.12, rim * 0.08]], 0.024, zs, col, metal);
    spokes(10, [[rim * 0.4, rim * 0.08], [rim * 0.93, rim * 0.22], [rim * 0.93, rim * 0.33], [rim * 0.55, rim * 0.16]], 0.014, zs - 0.012, 0x1d1f23, F.gloss);
  } else if (o.style === 'billet') spokes(5, [[rim * 0.1, -rim * 0.2], [rim * 0.55, -rim * 0.1], [rim * 0.95, -rim * 0.17], [rim * 0.95, rim * 0.17], [rim * 0.55, rim * 0.1], [rim * 0.1, rim * 0.2]], 0.03, h * 0.5, col, metal);
  else if (o.style === 'alloy') { for (const f of [-1, 1]) spokes(5, [[rim * 0.1, f * rim * 0.02], [rim * 0.94, f * rim * 0.13], [rim * 0.94, f * rim * 0.25], [rim * 0.1, f * rim * 0.16]], 0.024, zs, col, metal); }
  else { lathe([[rim * 0.9, h * 0.7], [rim * 0.72, h * 0.5], [rim * 0.42, h * 0.62], [0.02, h * 0.62]] as Key[], col, F.gloss); }
  const zc = o.style === 'billet' ? h * 0.62 : zs + 0.014;
  lathe([[rim * 0.19, zc - 0.03], [rim * 0.18, zc - 0.004], [rim * 0.13, zc + 0.012], [0.001, zc + 0.012]], o.style === 'billet' ? 0xf0f3f5 : 0x2a2d31, metal, 24);
  if (!o.mid) for (let i = 0; i < 5; i++) { const t = ((i + 0.5) / 5) * Math.PI * 2; m.add(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 6).rotateX(Math.PI / 2).translate(Math.cos(t) * rim * 0.25, Math.sin(t) * rim * 0.25, zc - 0.012), 0x8c9096, F.alloy); }
  return m;
}
