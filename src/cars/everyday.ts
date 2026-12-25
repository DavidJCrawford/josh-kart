import * as THREE from 'three';
import { block, box, F, loft, Mesher, pipe, stations, wheelWell, type Corner, type Key } from './shape';
import { INK, Skin, type Ink } from './skin';
import { mirrors, numberPlate, roadBody, RoadSkin, type Level, type RoadSpec } from './road';
import { MODEL3, modelThree } from './electric';
import { wheel, type WheelSpec } from './wheels';

/** The cars you actually see in a Hamilton car park. Shapes follow a small Toyota hybrid hatch, a Corolla
 *  saloon, a RAV4, a Ford Ranger, a HiAce and a Model 3, without badges. */
export const KINDS = ['hatch', 'suv', 'ute', 'van', 'sedan', 'electric'] as const;
/** the mini is a one-off: parked behind the glass office, never in traffic */
export type Kind = (typeof KINDS)[number];

const HATCH: RoadSpec = {
  top: [[-2, 0.72], [-1.985, 0.92], [-1.93, 1.08], [-1.78, 1.29], [-1.62, 1.41], [-1.3, 1.45], [-0.6, 1.478], [-0.1, 1.472], [0.25, 1.42], [0.6, 1.275], [0.95, 1.09], [1.15, 1.0], [1.5, 0.935], [1.8, 0.835], [1.94, 0.72], [2, 0.56]],
  edge: [[-2, 0.7], [-1.93, 1.03], [-1.78, 1.23], [-1.62, 1.345], [-1.3, 1.385], [-0.6, 1.415], [-0.1, 1.405], [0.25, 1.345], [0.6, 1.195], [0.9, 1.04], [1.1, 0.965], [1.5, 0.895], [1.8, 0.79], [1.94, 0.68], [2, 0.54]],
  edgeW: [[-2, 0.6], [-1.6, 0.6], [-0.5, 0.6], [0.3, 0.605], [0.8, 0.645], [1.1, 0.665], [1.6, 0.6], [2, 0.42]],
  belt: [[-2, 0.66], [-1.9, 0.99], [-1.5, 0.995], [-0.6, 0.955], [0.5, 0.91], [1.1, 0.885], [1.5, 0.84], [1.8, 0.71], [2, 0.5]],
  wide: [[-2, 0.68], [-1.93, 0.77], [-1.7, 0.83], [-1.3, 0.85], [0, 0.845], [1.2, 0.848], [1.6, 0.82], [1.85, 0.74], [2, 0.58]],
  sill: [[-2, 0.4], [-1.9, 0.26], [-1.6, 0.2], [1.5, 0.19], [1.85, 0.2], [2, 0.3]], fx: 1.24, rx: -1.31, r: 0.31, arch: 0.355, noseBend: 0.22, tailBend: 0.1,
};
const SEDAN: RoadSpec = {
  top: [[-2.32, 0.7], [-2.3, 0.92], [-2.24, 1.04], [-2.1, 1.075], [-1.8, 1.095], [-1.6, 1.15], [-1.2, 1.325], [-0.85, 1.41], [-0.3, 1.45], [0.05, 1.44], [0.4, 1.36], [0.8, 1.185], [1.1, 1.04], [1.3, 0.98], [1.7, 0.92], [2.05, 0.82], [2.2, 0.72], [2.28, 0.56]],
  edge: [[-2.32, 0.68], [-2.24, 0.99], [-2.05, 1.03], [-1.75, 1.05], [-1.55, 1.09], [-1.15, 1.255], [-0.8, 1.345], [-0.3, 1.385], [0.05, 1.37], [0.4, 1.285], [0.75, 1.12], [1.02, 0.99], [1.3, 0.93], [1.7, 0.87], [2.05, 0.77], [2.2, 0.67], [2.28, 0.54]],
  edgeW: [[-2.32, 0.6], [-1.9, 0.68], [-1.5, 0.64], [-0.9, 0.59], [0, 0.6], [0.6, 0.645], [1.05, 0.7], [1.6, 0.65], [2.28, 0.44]],
  belt: [[-2.32, 0.66], [-2.2, 0.95], [-1.7, 0.985], [-0.8, 0.955], [0.6, 0.905], [1.2, 0.88], [1.6, 0.83], [2, 0.71], [2.28, 0.5]],
  wide: [[-2.32, 0.68], [-2.24, 0.78], [-2, 0.855], [-1.4, 0.89], [0, 0.883], [1.35, 0.888], [1.8, 0.86], [2.1, 0.78], [2.28, 0.6]],
  sill: [[-2.32, 0.42], [-2.2, 0.28], [-1.9, 0.2], [1.8, 0.19], [2.15, 0.21], [2.28, 0.31]], fx: 1.35, rx: -1.35, r: 0.325, arch: 0.37, noseBend: 0.22, tailBend: 0.13,
};
const SUV: RoadSpec = {
  top: [[-2.3, 0.75], [-2.29, 1.02], [-2.22, 1.2], [-2.05, 1.46], [-1.9, 1.59], [-1.5, 1.645], [-0.6, 1.685], [0, 1.675], [0.3, 1.63], [0.65, 1.46], [1, 1.24], [1.18, 1.145], [1.5, 1.1], [1.9, 1.045], [2.15, 0.96], [2.26, 0.83], [2.3, 0.66]],
  edge: [[-2.3, 0.73], [-2.22, 1.14], [-2.05, 1.39], [-1.9, 1.52], [-1.5, 1.58], [-0.6, 1.615], [0, 1.6], [0.3, 1.55], [0.65, 1.37], [0.95, 1.17], [1.15, 1.085], [1.5, 1.05], [1.9, 0.99], [2.15, 0.91], [2.26, 0.79], [2.3, 0.64]],
  edgeW: [[-2.3, 0.7], [-1.9, 0.66], [-0.6, 0.655], [0.3, 0.665], [0.9, 0.725], [1.2, 0.755], [1.8, 0.72], [2.3, 0.6]],
  belt: [[-2.3, 0.7], [-2.18, 1.1], [-1.5, 1.1], [-0.6, 1.065], [0.6, 1.03], [1.2, 1.01], [1.7, 0.96], [2.1, 0.85], [2.3, 0.6]],
  wide: [[-2.3, 0.78], [-2.22, 0.86], [-2, 0.91], [-1.35, 0.93], [0, 0.915], [1.35, 0.93], [1.85, 0.905], [2.15, 0.84], [2.3, 0.72]],
  sill: [[-2.3, 0.5], [-2.2, 0.36], [-1.9, 0.27], [1.8, 0.26], [2.15, 0.3], [2.3, 0.42]], fx: 1.36, rx: -1.33, r: 0.36, arch: 0.42, noseBend: 0.17, tailBend: 0.09, hip: 0.68,
};
const UTE_TAIL = -0.98;
const UTE: RoadSpec = {
  top: [[UTE_TAIL, 1.66], [-0.93, 1.74], [-0.7, 1.79], [0, 1.815], [0.35, 1.8], [0.62, 1.7], [0.95, 1.47], [1.2, 1.29], [1.32, 1.235], [1.7, 1.205], [2.2, 1.16], [2.42, 1.09], [2.52, 0.95], [2.56, 0.72]],
  edge: [[UTE_TAIL, 1.61], [-0.93, 1.68], [-0.7, 1.72], [0, 1.745], [0.35, 1.73], [0.6, 1.62], [0.92, 1.38], [1.15, 1.2], [1.35, 1.165], [1.8, 1.14], [2.2, 1.1], [2.42, 1.03], [2.52, 0.9], [2.56, 0.7]],
  edgeW: [[UTE_TAIL, 0.66], [0.35, 0.67], [0.95, 0.735], [1.3, 0.79], [2, 0.77], [2.56, 0.7]],
  belt: [[UTE_TAIL, 1.165], [0.5, 1.135], [1.3, 1.105], [1.9, 1.06], [2.3, 0.98], [2.56, 0.66]],
  wide: [[UTE_TAIL, 0.935], [0, 0.94], [1.65, 0.955], [2.1, 0.94], [2.4, 0.89], [2.56, 0.82]],
  sill: [[UTE_TAIL, 0.4], [2.2, 0.38], [2.45, 0.44], [2.56, 0.52]], fx: 1.64, rx: -1.6, r: 0.39, arch: 0.455, noseBend: 0.14, tailBend: 0, hip: 0.66, edgeR: 0.08,
};
const VAN: RoadSpec = {
  top: [[-2.36, 1.1], [-2.35, 1.6], [-2.3, 1.86], [-2.18, 1.95], [-1.5, 1.98], [0.6, 1.975], [1.05, 1.94], [1.25, 1.86], [1.55, 1.58], [1.85, 1.25], [2, 1.1], [2.15, 1.0], [2.28, 0.86], [2.34, 0.66]],
  edge: [[-2.36, 1.08], [-2.34, 1.55], [-2.28, 1.8], [-2.15, 1.88], [-1.5, 1.905], [0.6, 1.9], [1.0, 1.86], [1.2, 1.78], [1.5, 1.49], [1.78, 1.19], [1.95, 1.05], [2.15, 0.95], [2.28, 0.82], [2.34, 0.64]],
  edgeW: [[-2.36, 0.73], [0.8, 0.735], [1.3, 0.74], [1.9, 0.76], [2.34, 0.62]],
  belt: [[-2.36, 1.04], [-1, 1.04], [1.3, 1.02], [1.8, 0.985], [2.1, 0.86], [2.34, 0.6]],
  wide: [[-2.36, 0.8], [-2.28, 0.84], [-1.8, 0.847], [1.5, 0.847], [1.95, 0.83], [2.2, 0.77], [2.34, 0.67]],
  sill: [[-2.36, 0.42], [-2.2, 0.32], [-1.9, 0.25], [1.9, 0.24], [2.2, 0.27], [2.34, 0.36]], fx: 1.4, rx: -1.17, r: 0.33, arch: 0.385, noseBend: 0.16, tailBend: 0.03, hip: 0.6, edgeR: 0.1, split: 0.8,
};
const SPECS: Record<Kind, RoadSpec> = { hatch: HATCH, suv: SUV, ute: UTE, van: VAN, sedan: SEDAN, electric: MODEL3 };
/** half length, for collisions */
export const HALF_LENGTH: Record<Kind, number> = { hatch: 2.0, suv: 2.3, ute: 2.68, van: 2.36, sedan: 2.32, electric: 2.4 };
const WHEELS: Record<Kind, WheelSpec> = {
  hatch: { r: 0.31, w: 0.195, rim: 0.2, style: 'alloy' }, sedan: { r: 0.325, w: 0.21, rim: 0.222, style: 'alloy' }, suv: { r: 0.36, w: 0.235, rim: 0.235, style: 'alloy', color: 0x6d7278 },
  ute: { r: 0.39, w: 0.265, rim: 0.235, style: 'alloy', color: 0x34373b }, van: { r: 0.33, w: 0.195, rim: 0.195, style: 'steel', color: 0xb9bdc1 }, electric: { r: 0.335, w: 0.235, rim: 0.24, style: 'turbine', color: 0x5b6066 },
};
export interface Everyday { body: Mesher; wheel: Mesher; hubs: [number, number, number][]; skin: Skin }

const smoke: Ink = { c: '#07090c', r: 0.05, m: 0.1 }, cladding: Ink = { c: '#1a1b1d', r: 0.75 };

export function everyday(kind: Kind, px: number, level: Level): Everyday {
  const s = SPECS[kind], spec = { ...WHEELS[kind], low: level === 0, mid: level < 2 }, wh = wheel(spec);
  let m: Mesher, k: Skin;
  if (kind === 'electric') ({ m, k } = modelThree(px, level));
  else {
    const X0 = kind === 'ute' ? -2.8 : -2.45;
    k = new Skin(px, X0, kind === 'ute' ? 5.5 : 4.9, kind === 'van' ? 2.02 : kind === 'ute' ? 1.86 : 1.72); m = new Mesher(k);
    const c = roadBody(m, s, level), r = new RoadSkin(k, s, c);
    (kind === 'hatch' ? hatch : kind === 'sedan' ? sedan : kind === 'suv' ? suv : kind === 'ute' ? ute : van)(k, r, m, level);
  }
  const wz = Math.max(...s.wide.map(q => q[1])) - spec.w / 2 - 0.022;
  return { body: m, wheel: wh, hubs: [[s.fx, spec.r, wz], [s.rx, spec.r, wz], [s.fx, spec.r, -wz], [s.rx, spec.r, -wz]], skin: k };
}
/** The whole car as one mesh, for the parked ones. From far away plain discs do for wheels. */
export function whole(e: Everyday, speck = false) {
  const g = new THREE.CylinderGeometry(e.hubs[0][1], e.hubs[0][1], 0.2, 10).rotateX(Math.PI / 2);
  for (const h of e.hubs) if (speck) e.body.add(g.clone(), 0x202224, F.rubber, { at: h }); else e.body.merge(e.wheel, h, h[2] < 0);
  return e.body;
}

type Painter = (k: Skin, r: RoadSkin, m: Mesher, level: Level) => void;
const both = (f: (s: number) => void) => { f(1); f(-1); };
const mir = (p: Key[], s: number) => p.map(([z, y]) => [z * s, y] as Key);

/** headlight: dark housing, lens, bright strip; drawn on the front and wrapped round the side */
function lamps(k: Skin, front: Key[], side: Key[], top?: Key[]) {
  k.on('front', () => both(s => { k.fill(mir(front, s), INK.trim, 0.02); const cx = front.reduce((a, p) => a + p[0], 0) / front.length, cy = front.reduce((a, p) => a + p[1], 0) / front.length; k.fill(mir(front.map(([z, y]) => [cx + (z - cx) * 0.84, cy + (y - cy) * 0.7]), s), INK.lens, 0.02); k.disc(cx * s, cy, 0.028, INK.drl); }));
  k.on('side', () => { k.fill(side, INK.trim, 0.02); const cx = side.reduce((a, p) => a + p[0], 0) / side.length, cy = side.reduce((a, p) => a + p[1], 0) / side.length; k.fill(side.map(([z, y]) => [cx + (z - cx) * 0.86, cy + (y - cy) * 0.7]), INK.lens, 0.02); });
  if (top) k.on('top', () => both(s => k.fill(mir(top, s).map(([z, x]) => [x, z]), INK.lens, 0.02)));
}
function tails(k: Skin, rear: Key[], side: Key[]) {
  k.on('rear', () => both(s => { k.fill(mir(rear, s), INK.tailDark, 0.015); const cx = rear.reduce((a, p) => a + p[0], 0) / rear.length, cy = rear.reduce((a, p) => a + p[1], 0) / rear.length; k.fill(mir(rear.map(([z, y]) => [cx + (z - cx) * 0.8, cy + (y - cy) * 0.55]), s), INK.tail, 0.015); }));
  k.on('side', () => k.fill(side, INK.tailDark, 0.015));
}
function grille(k: Skin, p: Key[], bars: number, ink: Ink = INK.black) {
  k.on('front', () => { k.fill(p, ink, 0.03); const y0 = Math.min(...p.map(q => q[1])), y1 = Math.max(...p.map(q => q[1])), w = Math.max(...p.map(q => q[0])) * 0.82; for (let i = 1; i <= bars; i++) k.rect(-w, y0 + ((y1 - y0) * i) / (bars + 1), w * 2, 0.008, { c: '#3a3d42', r: 0.4 }); });
}

const hatch: Painter = (k, r, m) => {
  r.windows(1.0, -1.72, { pillars: [-0.2], drop: 0.05, tailLift: 0.06, seats: [0.05, -0.8] }).screen(1.1, 0.27, 0.06, 0.06, 0.03);
  r.door([[0.92, 0.9], [0.9, 0.34], [0.8, 0.25], [-0.18, 0.25]]).door([[-0.2, 0.95], [-0.19, 0.25]]).door([[-0.19, 0.25], [-0.8, 0.25], [-0.95, 0.45], [-1.12, 0.7], [-1.18, 0.98]]).handle(-0.03, 0.83, INK.paint).handle(-0.98, 0.865, INK.paint);
  k.on('side', () => { k.line([[1.0, 0.72], [-0.4, 0.75], [-1.6, 0.8]], 0.014, INK.crease); k.line([[0.88, 0.4], [-0.9, 0.42]], 0.02, INK.crease); });
  k.on('top', () => both(s => k.line([[1.18, 0.7 * s], [1.6, 0.6 * s], [1.76, 0]], 0.008, INK.gap, false, 0.2)));
  lamps(k, [[0.42, 0.66], [0.8, 0.8], [0.82, 0.66], [0.5, 0.58]], [[2.05, 0.6], [1.62, 0.8], [1.5, 0.83], [1.62, 0.7], [2.05, 0.56]], [[0.5, 1.96], [0.78, 1.86], [0.8, 1.55], [0.7, 1.62]]);
  grille(k, [[-0.52, 0.3], [-0.42, 0.52], [0.42, 0.52], [0.52, 0.3], [0.4, 0.23], [-0.4, 0.23]], 4);
  tails(k, [[0.6, 0.86], [0.86, 1.0], [0.88, 0.68], [0.62, 0.7]], [[-2.05, 1.02], [-1.74, 0.98], [-1.84, 0.7], [-2.05, 0.68]]);
  k.on('front', () => numberPlate(k, 0, 0.42, 'KIWI 1')).on('rear', () => {
    k.fill([[-0.6, 1.02], [0.6, 1.02], [0.52, 1.36], [-0.52, 1.36]], INK.trim, 0.05); k.fill([[-0.57, 1.04], [0.57, 1.04], [0.5, 1.34], [-0.5, 1.34]], INK.glass, 0.05);
    k.line([[-0.62, 1.0], [-0.55, 0.5], [0.55, 0.5], [0.62, 1.0]], 0.008, INK.gap, false, 0.06); numberPlate(k, 0, 0.74, 'KIWI 1'); k.rect(-0.6, 0.2, 1.2, 0.16, INK.black, 0.04);
  }).on('top', () => { k.fill([[-1.66, -0.5], [-1.66, 0.5], [-2, 0.56], [-2, -0.56]], INK.glass); });
  mirrors(m, 0.78, 0.98, 0.8);
};
const sedan: Painter = (k, r, m) => {
  r.windows(1.02, -1.66, { pillars: [-0.16], tailLift: 0.05, seats: [0.12, -0.76] }).screen(1.22, 0.32, 0.055, 0.06, 0.03).screen(-0.92, -1.72, 0.07, 0.03, -0.05);
  r.door([[0.98, 0.9], [0.96, 0.32], [0.86, 0.25], [-0.12, 0.25]]).door([[-0.14, 0.95], [-0.13, 0.25]]).door([[-0.13, 0.25], [-0.82, 0.25], [-0.96, 0.44], [-1.08, 0.7], [-1.26, 0.97]]).handle(0.03, 0.82, INK.paint).handle(-0.96, 0.85, INK.paint);
  k.on('side', () => { k.line([[1.75, 0.76], [0, 0.78], [-2.0, 0.84]], 0.014, INK.crease); k.line([[0.9, 0.4], [-0.95, 0.41]], 0.02, INK.crease); });
  k.on('top', () => both(s => { k.line([[1.3, 0.74 * s], [1.85, 0.64 * s], [2.05, 0]], 0.008, INK.gap, false, 0.2); k.line([[-1.78, 0.7 * s], [-2.2, 0.66 * s]], 0.008, INK.gap); }));
  lamps(k, [[0.36, 0.67], [0.86, 0.79], [0.88, 0.68], [0.5, 0.6]], [[2.32, 0.62], [1.86, 0.78], [1.74, 0.8], [1.86, 0.7], [2.32, 0.57]], [[0.52, 2.2], [0.8, 2.08], [0.84, 1.82], [0.72, 1.92]]);
  grille(k, [[-0.72, 0.24], [-0.55, 0.52], [0.55, 0.52], [0.72, 0.24]], 5);
  tails(k, [[0.42, 0.9], [0.9, 0.96], [0.9, 0.76], [0.5, 0.78]], [[-2.4, 0.97], [-2.02, 0.95], [-2.12, 0.77], [-2.4, 0.76]]);
  k.on('front', () => numberPlate(k, 0, 0.42, 'YEAH N')).on('rear', () => { k.line([[-0.66, 1.0], [-0.58, 0.58], [0.58, 0.58], [0.66, 1.0]], 0.008, INK.gap, false, 0.06); numberPlate(k, 0, 0.72, 'YEAH N'); k.rect(-0.7, 0.2, 1.4, 0.16, INK.black, 0.04); });
  mirrors(m, 0.8, 0.98, 0.85);
};
const suv: Painter = (k, r, m, level) => {
  r.arches(0.075, cladding);
  k.on('side', () => k.fill([[1.05, 0.2], [1.0, 0.44], [-0.95, 0.44], [-1.0, 0.2]], cladding));
  r.windows(1.04, -2.0, { pillars: [-0.2, -1.12], tailLift: 0.07, seats: [0.08, -0.78] }).screen(1.2, 0.32, 0.06, 0.05, 0.02);
  r.door([[0.98, 1.02], [0.95, 0.4], [0.86, 0.3], [-0.16, 0.3]]).door([[-0.18, 1.08], [-0.17, 0.3]]).door([[-0.17, 0.3], [-0.82, 0.3], [-0.92, 0.5], [-1.08, 0.78], [-1.14, 1.1]]).handle(0.0, 0.93, INK.paint).handle(-0.96, 0.96, INK.paint);
  k.on('side', () => { k.line([[1.7, 0.9], [0.2, 0.86], [-2, 0.95]], 0.016, INK.crease); k.line([[0.9, 0.56], [-0.9, 0.56]], 0.02, INK.crease); });
  k.on('top', () => both(s => { k.line([[1.24, 0.78 * s], [1.95, 0.7 * s], [2.12, 0]], 0.008, INK.gap, false, 0.15); k.line([[1.3, 0.4 * s], [2.05, 0.34 * s]], 0.03, INK.crease); }));
  lamps(k, [[0.44, 0.88], [0.9, 0.96], [0.9, 0.8], [0.56, 0.78]], [[2.35, 0.94], [1.86, 0.95], [1.95, 0.82], [2.35, 0.78]]);
  grille(k, [[-0.46, 0.62], [-0.5, 0.86], [0.5, 0.86], [0.46, 0.62], [0.36, 0.56], [-0.36, 0.56]], 5);
  k.on('front', () => { k.fill([[-0.95, 0.2], [0.95, 0.2], [0.85, 0.5], [0.4, 0.48], [-0.4, 0.48], [-0.85, 0.5]], cladding); k.rect(-0.4, 0.34, 0.8, 0.04, INK.silver); numberPlate(k, 0, 0.52, 'CHUR 7'); });
  tails(k, [[0.5, 1.0], [0.92, 1.12], [0.92, 0.9], [0.56, 0.88]], [[-2.35, 1.12], [-1.98, 1.1], [-2.06, 0.92], [-2.35, 0.9]]);
  k.on('rear', () => {
    k.fill([[-0.66, 1.16], [0.66, 1.16], [0.58, 1.52], [-0.58, 1.52]], INK.trim, 0.05); k.fill([[-0.63, 1.18], [0.63, 1.18], [0.56, 1.5], [-0.56, 1.5]], INK.glass, 0.05); k.rect(-0.95, 0.2, 1.9, 0.36, cladding); k.rect(-0.45, 0.34, 0.9, 0.05, INK.silver);
    k.line([[-0.7, 1.16], [-0.64, 0.64], [0.64, 0.64], [0.7, 1.16]], 0.008, INK.gap, false, 0.06); numberPlate(k, 0, 0.8, 'CHUR 7');
  }).on('top', () => k.fill([[-1.95, -0.56], [-1.95, 0.56], [-2.35, 0.64], [-2.35, -0.64]], INK.glass));
  mirrors(m, 0.8, 1.14, 0.87, 0x15171a, F.gloss, 1.12);
  if (level) for (const s of [1, -1]) m.add(pipe([[0.18, 1.59, 0.6 * s], [0.08, 1.645, 0.6 * s], [-0.6, 1.672, 0.6 * s], [-1.4, 1.64, 0.6 * s], [-1.55, 1.57, 0.6 * s]], 0.016, 14, 6), 0x9aa0a6, F.alloy);
};
const ute: Painter = (k, r, m, level) => {
  // tray: outer skin with a soft cover, separate from the cab
  const RAIL = 1.2, B0 = -2.66, B1 = UTE_TAIL - 0.03;
  loft(m, { xs: stations(B0, B1, level ? 16 : 7), arc: level ? 3 : 2, seg: level ? 2 : 1, inner: 0.45, zones: [1, 5], split: 0.85, arches: [{ x: UTE.rx, y: UTE.r, r: UTE.arch }], bend: (x, z) => -0.05 * (z / 0.93) ** 4 * Math.max(0, 1 - (x - B0) / 0.3),
    sec: (): Corner[] => [[0, 0.46], [0.8, 0.46, 0.06], [0.9, 0.52, 0.06], [0.94, 0.92, 0.16], [0.915, RAIL - 0.01, 0.03], [0.86, RAIL, 0.02], [0.845, RAIL - 0.025, 0.01], [0, RAIL - 0.02]] });
  wheelWell(m, UTE.rx, UTE.r, UTE.arch + 0.004, 0.45, 0.9, level ? 16 : 10);
  m.add(box(4.6, 0.16, 1.1), 0x0a0b0c, F.dark, { at: [-0.1, 0.44, 0] });
  m.add(block(0.14, 0.16, 1.72, 0.02), 0x24272a, F.plastic, { at: [-2.72, 0.56, 0] });
  if (level) for (const s of [1, -1]) { m.add(block(1.75, 0.045, 0.16, 0.015), 0x1a1b1d, F.plastic, { at: [0.12, 0.4, 0.95 * s] }); m.add(pipe([[UTE_TAIL - 0.06, 1.2, 0.8 * s], [-1.1, 1.62, 0.66 * s], [-1.1, 1.66, 0], [-1.1, 1.62, -0.66 * s]], 0.03, 20, 7), 0x15171a, F.gloss); }
  r.arches(0.085, cladding);
  r.windows(1.12, -0.93, { pillars: [0.02], rise: 0.035, drop: 0.055, seats: [0.3, -0.55] }).screen(1.34, 0.42, 0.06, 0.05, 0.02);
  r.door([[1.08, 1.12], [1.06, 0.52], [0.98, 0.44], [0.06, 0.44]]).door([[0.04, 1.16], [0.05, 0.44]]).door([[0.05, 0.44], [-0.78, 0.44], [-0.9, 0.56], [-0.92, 1.16]]).handle(0.2, 1.03, INK.trim).handle(-0.76, 1.05, INK.trim);
  k.on('side', () => { k.line([[2.0, 0.98], [0, 0.96], [-2.6, 1.0]], 0.016, INK.crease); k.line([[1.0, 0.6], [-0.85, 0.6]], 0.02, INK.crease); });
  k.on('top', () => { k.rect(-2.64, -0.83, 1.66, 1.66, { c: '#111214', r: 0.8 }); for (const x of [-1.4, -1.8, -2.2]) k.line([[x, -0.8], [x, 0.8]], 0.02, { c: '#1c1e20', r: 0.8 }); both(s => { k.line([[1.36, 0.82 * s], [2.2, 0.76 * s], [2.36, 0]], 0.008, INK.gap, false, 0.12); k.line([[1.45, 0.5 * s], [2.3, 0.44 * s]], 0.04, INK.crease); }); });
  lamps(k, [[0.62, 1.03], [0.92, 1.03], [0.92, 0.78], [0.8, 0.76], [0.66, 0.84]], [[2.65, 1.03], [2.3, 1.03], [2.34, 0.8], [2.65, 0.76]]);
  grille(k, [[-0.6, 0.66], [-0.6, 1.02], [0.6, 1.02], [0.6, 0.66]], 3);
  k.on('front', () => { k.rect(-0.58, 0.82, 1.16, 0.06, INK.silver, 0.01); k.rect(-0.95, 0.3, 1.9, 0.3, cladding, 0.04); k.rect(-0.45, 0.42, 0.9, 0.07, INK.silver, 0.02); numberPlate(k, 0, 0.62, 'MUDDY'); });
  tails(k, [[0.78, 1.14], [0.95, 1.14], [0.95, 0.76], [0.78, 0.76]], [[-2.8, 1.14], [-2.52, 1.14], [-2.54, 0.76], [-2.8, 0.76]]);
  k.on('rear', () => { k.fill([[-0.58, 1.26], [0.58, 1.26], [0.54, 1.62], [-0.54, 1.62]], INK.glass, 0.05); k.line([[-0.76, 1.18], [-0.76, 0.66], [0.76, 0.66], [0.76, 1.18]], 0.01, INK.gap); k.rect(-0.14, 1.04, 0.28, 0.06, INK.trim, 0.015); k.text('GUMBOOT', 0, 0.88, 0.13, INK.crease); numberPlate(k, 0, 0.71, 'MUDDY'); });
  mirrors(m, 0.92, 1.27, 0.9, 0x15171a, F.gloss, 1.3);
};
const van: Painter = (k, r, m) => {
  r.windows(1.78, 0.62, { rise: 0.05, drop: 0.09, seats: [0.98] }).screen(1.98, 1.22, 0.05, 0.06, 0.02, smoke);
  r.door([[1.62, 1.0], [1.72, 0.7], [1.72, 0.6], [1.0, 0.6]]).door([[0.56, 1.9], [0.58, 0.3], [0.95, 0.3], [1.0, 0.5]]).door([[-0.62, 1.88], [-0.62, 0.3], [0.55, 0.3]]).handle(0.72, 0.98, INK.trim).handle(0.42, 0.98, INK.trim);
  k.on('side', () => { k.line([[-0.62, 1.06], [-2.3, 1.06]], 0.02, INK.crease); k.line([[1.6, 0.72], [-2.3, 0.74]], 0.018, INK.crease); k.fill([[0.45, 1.2], [-0.5, 1.2], [-0.5, 1.78], [0.45, 1.78]], INK.crease, 0.06); k.fill([[-0.78, 1.2], [-2.12, 1.2], [-2.12, 1.78], [-0.78, 1.78]], INK.crease, 0.06); k.fill([[2.4, 0.2], [1.85, 0.2], [1.9, 0.42], [2.4, 0.44]], cladding); k.fill([[-2.4, 0.2], [-1.6, 0.2], [-1.64, 0.4], [-2.4, 0.42]], cladding); });
  k.on('top', () => { for (let x = -1.9; x < 0.9; x += 0.35) k.line([[x, -0.6], [x, 0.6]], 0.025, INK.crease); });
  lamps(k, [[0.46, 0.86], [0.78, 0.92], [0.8, 0.7], [0.52, 0.68]], [[2.4, 0.9], [2.06, 0.93], [2.12, 0.7], [2.4, 0.66]], [[0.5, 2.3], [0.76, 2.2], [0.78, 2.06], [0.66, 2.14]]);
  grille(k, [[-0.42, 0.7], [-0.42, 0.83], [0.42, 0.83], [0.42, 0.7]], 2);
  k.on('front', () => { k.rect(-0.95, 0.2, 1.9, 0.24, cladding, 0.03); numberPlate(k, 0, 0.54, 'TOOLZ'); });
  tails(k, [[0.68, 1.12], [0.84, 1.12], [0.84, 0.66], [0.68, 0.66]], [[-2.45, 1.12], [-2.22, 1.12], [-2.24, 0.66], [-2.45, 0.66]]);
  k.on('rear', () => { k.fill([[-0.66, 1.2], [0.66, 1.2], [0.6, 1.76], [-0.6, 1.76]], INK.glass, 0.07); k.line([[-0.7, 1.86], [-0.66, 0.5], [0.66, 0.5], [0.7, 1.86]], 0.009, INK.gap, false, 0.05); k.rect(-0.95, 0.2, 1.9, 0.24, cladding); numberPlate(k, 0, 0.92, 'TOOLZ'); k.rect(-0.12, 1.04, 0.24, 0.04, INK.trim); });
  mirrors(m, 1.62, 1.18, 0.82, 0x15171a, F.gloss, 1.25);
};
