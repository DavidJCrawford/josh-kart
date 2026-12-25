import { pairs, SITE, START_D, type V2 } from './site';
import { sdf, type Masks } from './masks';
import type { Track } from './track';
import type { Kind } from '../cars/everyday';

/**
 * Hand-placed details from Street View that OpenStreetMap doesn't have: fences, hedges, signs, lamps,
 * particular parked cars. Shared by the 3D scenery and the collision world.
 */
const v = (...n: number[]): V2[] => { const o: V2[] = []; for (let i = 0; i < n.length; i += 2) o.push({ x: n[i], z: n[i + 1] }); return o; };

/** particular parked cars: x, z, heading, kind, colour */
export const PARKED: [number, number, number, Kind, number][] = [
  [-292.6, -146.3, Math.PI - 0.03, 'suv', 0x1b2436],   // on the drive at Josh's
  [-39.5, 52.2, 1.95, 'van', 0xf4f5f5],                // the school van
];

/** timber = paling fence, black = dark board fence, security = black steel, wall = pale wall with slat panels, picket = low pickets, plaster = low wall with railings */
export type FenceKind = 'timber' | 'black' | 'brown' | 'hedge' | 'security' | 'wall' | 'picket' | 'plaster' | 'steel' | 'block';
export interface Fence { kind: FenceKind; pts: V2[]; h: number }
const mapped = (id: number) => pairs(SITE.mapped[id] ?? []);
export const FENCES: Fence[] = ([
  // Maia Place
  { kind: 'brown', h: 1.7, pts: v(-300.5, -141.95, -290.6, -141.45) },                                   // between Josh's and next door
  { kind: 'hedge', h: 0.62, pts: v(-297.6, -142.6, -290.6, -142.3) }, { kind: 'hedge', h: 0.6, pts: v(-290.4, -142.2, -290.0, -143.9) },
  { kind: 'hedge', h: 0.5, pts: v(-296.2, -150.9, -290.4, -150.6, -288.3, -153.6, -289.6, -156.6) },
  { kind: 'hedge', h: 1.9, pts: v(-296.1, -161.4, -291.6, -159.6) },
  { kind: 'black', h: 1.7, pts: v(-291.6, -160.4, -294.8, -165.2) }, { kind: 'black', h: 1.7, pts: v(-284.9, -163.6, -287.2, -168.4) }, { kind: 'black', h: 1.7, pts: v(-269.6, -161.2, -266.4, -164.6) },
  { kind: 'brown', h: 1.7, pts: v(-303.8, -121.2, -290.2, -120.6) },
  { kind: 'timber', h: 1.5, pts: v(-264.6, -139.4, -269.6, -139.6) }, { kind: 'timber', h: 1.6, pts: v(-262, -119.0, -269.2, -119.4) },
  { kind: 'hedge', h: 1.5, pts: v(-296.8, -101.3, -288.4, -100.9) },
  { kind: 'plaster', h: 1.45, pts: v(-288.2, -100.2, -287.2, -83.6, -289.6, -80.6, -306, -80.2) },       // round the corner house
  { kind: 'steel', h: 1.2, pts: v(-271.6, -91.2, -272.3, -83.4, -270.2, -80.9, -243, -79.6) }, { kind: 'block', h: 1.5, pts: v(-271.0, -100.2, -268.6, -100.1) },
  // round the retirement village on Borman Road, and the school's black steel fence
  { kind: 'wall', h: 1.75, pts: mapped(1326385782) },
  ...[1369581285, 1369581287, 1369581289, 1369581305, 1369581307].map(id => ({ kind: 'security' as const, h: 1.5, pts: mapped(id) })),
  // the white picket fence on the McCorquindale corner, and a clipped hedge round the rest home
  { kind: 'picket', h: 1.1, pts: v(84, -156.6, 74.2, -151.8) }, { kind: 'picket', h: 1.1, pts: v(85.5, -156.4, 92.6, -147.5) },
  { kind: 'hedge', h: 1.1, pts: v(8.2, 52, 9.4, 76, 11.4, 100) },
  // back gardens
  ...SITE.fences.map(f => ({ kind: 'timber' as const, h: 1.8, pts: pairs(f) })),
] as Fence[]).filter(f => f.pts.length > 1);

/** street lamps: x, z, kind (curve = tall bent mast, tee = Maia Place's flat arm, double = school car park) */
const along = (track: Track, a: number, b: number, step: number, side: number): [number, number, 'curve'][] => { const o: [number, number, 'curve'][] = []; for (let d = a; d < b; d += step) { const s = track.samples[Math.round(d)], w = s.halfWidth + 2.4; o.push([s.x + s.tz * w * side, s.z - s.tx * w * side, 'curve']); } return o; };
export const LAMPS: [number, number, 'curve' | 'tee' | 'double'][] = [
  [-285.9, -138.6, 'tee'], [-285.4, -101.6, 'tee'],
  [-33.4, 63.4, 'double'], [-41.6, 85, 'double'], [-50, 107.4, 'double'], [-11.4, 62, 'double'], [-7.6, 92, 'double'],
];
/** round things to bump into: x, z, radius */
export const solidPosts = (): [number, number, number][] => [
  // legs of the start arch (positions match props.ts)
  ...[-1, 1].map(k => { const [a, b] = [START_D - 1, START_D + 1].map(i => ({ x: SITE.route[i * 3], z: SITE.route[i * 3 + 1] })), l = Math.hypot(b.x - a.x, b.z - a.z), w = SITE.route[START_D * 3 + 2] + 0.9; return [SITE.route[START_D * 3] - ((b.z - a.z) / l) * w * k, SITE.route[START_D * 3 + 1] + ((b.x - a.x) / l) * w * k, 0.55] as [number, number, number]; }),
  ...LAMPS.map(([x, z]) => [x, z, 0.12] as [number, number, number]),
];
/** [x, z, half length, half width, rotation] */
export const SOLID_BOXES: [number, number, number, number, number][] = [
  [-26.6, 58.2, 1.1, 0.35, 0.4],       // the silver arch outside the school office
  [-265.9, -141.3, 2.9, 0.95, 0.1],   // the boat
  [-52, 232, 1.6, 1.6, 0.4],           // playground tower
];

/** Small roadside things placed by eye (x, z): signs and poles. */
export const SIGN_POSTS: Record<string, [number, number]> = {
  maia: [-285.4, -80.8], kura: [-262.4, -79.2], give: [-272.6, -79.6], borman: [-14, -19.5], hare: [14, 24], school: [-13.4, 47], schoolSouth: [-5.2, 132], mcc: [84, -152.8], noEntryA: [-13.6, 42.6], noEntryB: [-13.2, 34.2], loftus: [226, -110], borman2: [286, 20], fifty: [-215, -72],
};

/** Step every pole back from the kerb (and off footpaths) using the ground mask, before anything is built. */
export function clearRoads(m: Masks, track: Track) {
  const fix = (p: { [i: number]: unknown }) => {
    let x = p[0] as number, z = p[1] as number;
    const q = track.samples.reduce((a, b) => ((b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a));
    let dx = x - q.x, dz = z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    for (let i = 0; i < 40 && (sdf(m.ground, 0, x, z) > -0.7 || sdf(m.ground, 1, x, z) > -0.25 || sdf(m.ground, 2, x, z) > -0.5); i++) { x += dx * 0.25; z += dz * 0.25; }
    p[0] = x; p[1] = z;
  };
  // trees mapped onto the carriageway step back to the verge; the few that can't are dropped
  SITE.trees = SITE.trees.filter(t => {
    const q = track.samples.reduce((a, b) => ((b.x - t[0]) ** 2 + (b.z - t[1]) ** 2 < (a.x - t[0]) ** 2 + (a.z - t[1]) ** 2 ? b : a)), d = Math.hypot(q.x - t[0], q.z - t[1]);
    if (d > q.halfWidth + 1.4 || sdf(m.ground, 0, t[0], t[1]) < -0.6) return true;
    const ux = (t[0] - q.x) / (d || 1), uz = (t[1] - q.z) / (d || 1);
    for (let k = q.halfWidth + 1; k < q.halfWidth + 9; k += 0.5) if (sdf(m.ground, 0, q.x + ux * k, q.z + uz * k) < -1.1) { t[0] = q.x + ux * k; t[1] = q.z + uz * k; return true; }
    return false;
  });
  LAMPS.push(...along(track, 82, 330, 41, 1), ...along(track, 1640, 1860, 41, 1), ...along(track, 440, 515, 36, 1), ...along(track, 765, 930, 38, 1), ...along(track, 975, 1250, 42, 1), ...along(track, 1290, 1550, 42, 1));
  LAMPS.forEach(l => { if (l[2] !== 'double') fix(l); }); Object.values(SIGN_POSTS).forEach(fix);
}

/** places the side quests use */
export const SPOTS = {
  dairy: { x: 45, z: -36 },         // outside the dairy at Borman Village
  dropOff: { x: -42.5, z: 67.5 },     // the drop-off lane under the school canopy
  playground: { x: -47, z: 235 },
};
