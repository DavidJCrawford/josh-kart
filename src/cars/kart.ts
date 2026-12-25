import * as THREE from 'three';
import { block, curve, F, foil, loft, Mesher, panel, pipe, plate, stations, type Corner } from './shape';
import type { VehicleId } from '../game/vehicles';
import type { WheelStyle } from './wheels';
import { Skin } from './skin';

export interface KartStyle { id: string; name: string; body: number; accent: number; helmet: number; number: number }

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const CHROME = 0xe6eaee, STEEL = 0x8d949b, DARK = 0x17181b, SEAT = 0x24262b;


/** Three original designs; no badges or characters from anyone else's game. All face +x, in metres. */
export interface Axle { x: number; z: number; r: number; w: number; rim: number }
export interface KartShape {
  front: Axle; rear: Axle; wheel: WheelStyle; lugs?: boolean; scale?: number;
  /** where the driver sits, where the ice cream is strapped on, and where the flames come out (z either side) */
  seat: [number, number]; cone: [number, number]; flame: [number, number, number];
  body(px: number, st: KartStyle): { m: Mesher; k: Skin };
  /** a part that turns on its own: Zippy's wind-up key */
  key?: { at: [number, number, number]; build(st: KartStyle): Mesher };
}

const pillow = (r: number, len: number, sx: number, sy: number, sz: number) => new THREE.CapsuleGeometry(r, len, 8, 22).rotateZ(Math.PI / 2).scale(sx, sy, sz);
const axles = (m: Mesher, s: { front: Axle; rear: Axle }, r = 0.045) => { for (const a of [s.front, s.rear]) m.add(new THREE.CylinderGeometry(r, r, a.z * 2, 10).rotateX(Math.PI / 2), STEEL, F.alloy, { at: [a.x, a.r, 0] }); };
/** steering wheel and seat, placed for a driver at (x, y) */
function cockpit(m: Mesher, x: number, y: number, st: KartStyle, high = 1) {
  const back = new THREE.Shape(); back.moveTo(-0.27, 0); back.lineTo(-0.31, 0.42 * high); back.quadraticCurveTo(-0.28, 0.66 * high, 0, 0.67 * high); back.quadraticCurveTo(0.28, 0.66 * high, 0.31, 0.42 * high); back.lineTo(0.27, 0); back.closePath();
  const seat = (d: number, b: number) => new THREE.ExtrudeGeometry(back, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 14 }).rotateY(Math.PI / 2);
  m.add(seat(0.05, 0.035), st.accent, F.gloss, { at: [x - 0.32, y - 0.1, 0], rot: [0, 0, 0.16] });
  m.add(seat(0.04, 0.005).scale(1, 0.92, 0.88), SEAT, F.plastic, { at: [x - 0.225, y - 0.08, 0], rot: [0, 0, 0.16] });
  m.add(pipe([[x + 0.76, y + 0.04, 0], [x + 0.46, y + 0.26, 0]], 0.022, 4, 8, true), STEEL, F.alloy);
  m.add(new THREE.TorusGeometry(0.155, 0.025, 10, 26).rotateY(Math.PI / 2), DARK, F.plastic, { at: [x + 0.44, y + 0.28, 0], rot: [0, 0, 0.62] });
}
const nozzle = (s: number) => new THREE.LatheGeometry([[0.055, 0], [0.06, 0.1], [0.085, 0.2], [0.13, 0.27], [0.135, 0.285], [0.105, 0.28], [0.06, 0.2], [0.045, 0.1]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 24);

/** BOLT: long, low and pointed, with wings front and back and one big jet pipe. */
const bolt: KartShape = {
  front: { x: 1.0, z: 0.76, r: 0.28, w: 0.3, rim: 0.18 }, rear: { x: -0.86, z: 0.8, r: 0.42, w: 0.52, rim: 0.25 }, wheel: 'f1',
  seat: [-0.3, 0.32], cone: [-0.86, 0.66], flame: [-1.75, 0.52, 0.05],
  body(px, st) {
    const k = new Skin(px, -1.7, 3.7, 1.2, 2.2), m = new Mesher(k), acc = hex(st.accent);
    k.on('top', () => {
      k.fill([[1.8, -0.02], [1.15, 0.02], [1.2, 0.1], [0.35, 0.02], [0.42, 0.2], [0.05, 0.12], [0.05, -0.12], [0.62, -0.1], [0.55, -0.02], [1.3, -0.12], [1.22, -0.05], [1.8, -0.06]], { c: hex(st.helmet), r: 0.22 });
      k.disc(0.6, 0, 0.2, { c: '#15171c', r: 0.3 }); k.disc(0.6, 0, 0.18, { c: '#ffffff', r: 0.25 }); k.text(String(st.number), 0.595, 0, 0.27, { c: '#15171c', r: 0.3 }, { turn: -Math.PI / 2 });
    });
    k.on('side', () => k.fill([[1.7, 0.2], [0.1, 0.32], [0.1, 0.39], [1.7, 0.235]], { c: acc, r: 0.22 }));
    const wide = curve([[0.05, 0.47], [0.5, 0.4], [1.1, 0.22], [1.6, 0.11], [1.78, 0.06]]), high = curve([[0.05, 0.6], [0.5, 0.5], [1.1, 0.34], [1.6, 0.24], [1.78, 0.19]]);
    loft(m, { xs: stations(0.05, 1.78, 18), arc: 6, seg: 2, softCaps: true, sec: (x): Corner[] => { const w = wide(x), h = high(x); return [[0, 0.12], [w * 0.9, 0.13, 0.05], [w, 0.22, 0.08], [w * 0.72, h * 0.94, 0.14], [0, h + 0.02]]; } });
    m.add(plate([[1.0, -0.5], [1.0, 0.5], [-1.15, 0.56], [-1.15, -0.56]], 0.17, 0.05), 0x191b1f, F.carbon);
    // tub, and a smooth engine cover that sweeps down to the jet pipe
    loft(m, { xs: stations(-0.75, 0.12, 8), arc: 5, seg: 2, sec: x => { const t = (0.12 - x) / 0.87, w = 0.47 + 0.05 * Math.sin(t * Math.PI); return [[0, 0.14], [w, 0.14, 0.05], [w + 0.02, 0.36, 0.1], [w - 0.06, 0.44 + 0.04 * t, 0.05], [w - 0.13, 0.34, 0.04], [0, 0.26]]; } });
    const cw = curve([[-1.42, 0.17], [-1.1, 0.3], [-0.7, 0.42]]), ch = curve([[-1.42, 0.6], [-1.1, 0.68], [-0.72, 0.74]]);
    loft(m, { xs: stations(-1.42, -0.7, 10), arc: 6, seg: 2, softCaps: true, fin: F.paint, sec: (x): Corner[] => { const w = cw(x), h = ch(x); return [[0, 0.2], [w, 0.24, 0.08], [w * 1.02, 0.42, 0.12], [w * 0.55, h, 0.14], [0, h + 0.01]]; } });
    // side pods with dark intakes
    m.add(pillow(0.17, 0.72, 1, 0.86, 0.95), 0xffffff, F.paint, { at: [-0.04, 0.31, 0.62], mirror: true });
    m.add(new THREE.CylinderGeometry(0.115, 0.13, 0.05, 20).rotateZ(-Math.PI / 2), DARK, F.plastic, { at: [0.47, 0.32, 0.62], mirror: true });
    m.add(block(0.74, 0.035, 0.03, 0.01), st.accent, F.gloss, { at: [-0.04, 0.31, 0.785], mirror: true });
    axles(m, bolt, 0.035);
    for (const s of [-1, 1]) for (const [x, z] of [[0.86, 0.2], [1.14, 0.16]]) m.add(pipe([[x, 0.3, s * z], [1.0, 0.28, s * 0.66]], 0.02, 3, 8, true), 0x191b1f, F.carbon);
    // front wing, two elements with end plates
    m.add(plate([[1.86, -0.78], [1.94, 0], [1.86, 0.78], [1.56, 0.86], [1.6, 0], [1.56, -0.86]], 0.13, 0.035), st.accent, F.gloss);
    m.add(plate([[1.66, -0.8], [1.66, -0.2], [1.5, -0.18], [1.48, -0.84]], 0.235, 0.028), 0xffffff, F.paint, { mirror: true });
    m.add(block(0.44, 0.22, 0.035, 0.012), 0xffffff, F.paint, { at: [1.66, 0.19, 0.84], mirror: true });
    // tall rear wing
    m.add(foil([[-1.12, 0.97, -0.8, 0.42, 0.16], [-1.12, 0.97, 0, 0.42, 0.16], [-1.12, 0.97, 0.8, 0.42, 0.16]], 0.12), 0xffffff, F.paint);
    m.add(foil([[-1.42, 1.1, -0.8, 0.22, 0.5], [-1.42, 1.1, 0.8, 0.22, 0.5]], 0.12), st.accent, F.gloss);
    m.add(panel([[-1.02, 0.78], [-1.72, 0.84], [-1.72, 1.3], [-1.5, 1.3], [-1.02, 1.04]], 0.04, 0.012), st.accent, F.gloss, { at: [0, 0, 0.82], mirror: true });
    m.add(panel([[-1.12, 0.5], [-1.38, 0.5], [-1.48, 0.98], [-1.24, 0.98]], 0.035, 0.008), 0x191b1f, F.carbon, { at: [0, 0, 0.2], mirror: true });
    // jet pipe with a lit ring of tail lamps
    m.add(nozzle(1.7), CHROME, F.chrome, { at: [-1.25, 0.44, 0], rot: [0, 0, 1.4] }); m.add(new THREE.CircleGeometry(0.16, 22).rotateX(-Math.PI / 2), 0x08080a, F.dark, { at: [-1.7, 0.516, 0], rot: [0, 0, 1.4] });
    m.add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16).rotateZ(Math.PI / 2), 0xd01510, F.lamp, { at: [-1.42, 0.36, 0.26], mirror: true });
    cockpit(m, -0.3, 0.32, st);
    return { m, k };
  },
};

/** ZIPPY: a round wind-up bug: domed mudguards, big headlamp eyes, a smile, spots and a key in its back. */
const zippy: KartShape = {
  front: { x: 0.66, z: 0.66, r: 0.3, w: 0.26, rim: 0.2 }, rear: { x: -0.66, z: 0.68, r: 0.32, w: 0.3, rim: 0.21 }, wheel: 'steel', scale: 1.12,
  seat: [-0.24, 0.42], cone: [-0.78, 0.7], flame: [-1.3, 0.32, 0.26],
  key: { at: [-1.3, 0.68, 0], build(st) {
    const m = new Mesher(), c = st.accent === 0xffffff ? 0xffc21f : 0xe9edf0;
    m.add(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 14).rotateZ(Math.PI / 2), STEEL, F.alloy, { at: [0.08, 0, 0] });
    m.add(new THREE.TorusGeometry(0.14, 0.05, 12, 26).rotateY(Math.PI / 2), c, F.gloss, { at: [-0.09, 0, 0.17], mirror: true }); m.add(new THREE.SphereGeometry(0.075, 16, 12), c, F.gloss, { at: [-0.08, 0, 0] });
    return m;
  } },
  body(px, st) {
    const k = new Skin(px, -1.3, 2.6, 1.2, 2.1), m = new Mesher(k), acc = { c: hex(st.accent), r: 0.2 };
    k.on('top', () => { for (const [x, z, r] of [[0.7, 0.24, 0.1], [0.5, 0.42, 0.075], [0.92, 0.06, 0.07], [-0.86, 0.3, 0.1], [-0.6, 0.48, 0.07], [-1.02, 0.1, 0.06]]) for (const s of [-1, 1]) k.disc(x, z * s, r, acc); });
    k.on('front', () => { // a cheerful grin
      k.fill([[-0.27, 0.4], [0.27, 0.4], [0.2, 0.27], [0, 0.23], [-0.2, 0.27]], { c: '#15171c', r: 0.4 }, 0.06); k.fill([[-0.21, 0.385], [0.21, 0.385], [0.18, 0.335], [-0.18, 0.335]], { c: '#ffffff', r: 0.2 }, 0.02);
    });
    k.on('side', () => { k.disc(-0.02, 0.45, 0.15, { c: '#ffffff', r: 0.25 }); k.text(String(st.number), -0.02, 0.445, 0.22, { c: '#15171c', r: 0.3 }); });
    const e = (x: number, p: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 1.2, p)), 0.5);
    loft(m, { xs: stations(-1.19, 1.19, 30), arc: 7, seg: 2, softCaps: true, sec: (x): Corner[] => { const w = 0.6 * e(x, 2.6) + 0.02, h = 0.24 + 0.42 * e(x, 2.3), lo = 0.24 - 0.09 * e(x, 3); return [[0, lo], [w * 0.8, lo, 0.1], [w, 0.33, 0.2], [w * 0.86, h * 0.92, 0.26], [0, h + 0.03]]; } });
    axles(m, zippy);
    for (const a of [zippy.front, zippy.rear]) { // domed mudguards with a bright lip
      m.add(new THREE.SphereGeometry(a.r + 0.11, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.06, 1, 0.56), 0xffffff, F.paint, { at: [a.x, a.r + 0.03, a.z], mirror: true });
      m.add(new THREE.TorusGeometry(a.r + 0.11, 0.022, 8, 36).rotateX(Math.PI / 2).scale(1.06, 1, 0.56), st.accent, F.gloss, { at: [a.x, a.r + 0.03, a.z], mirror: true });
    }
    // cockpit: a dark opening with a padded rim, and a little curved windscreen
    m.add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 36).scale(1.12, 1, 0.98), 0x101114, F.dark, { at: [-0.14, 0.7, 0] });
    m.add(new THREE.TorusGeometry(0.41, 0.045, 10, 40).rotateX(Math.PI / 2).scale(1.12, 1, 0.98), st.accent, F.gloss, { at: [-0.14, 0.705, 0] });
    m.add(new THREE.CylinderGeometry(0.41, 0.46, 0.17, 30, 1, true, Math.PI / 2 - 0.95, 1.9).scale(1.06, 1, 1), 0x9fdcf2, F.glass, { at: [-0.1, 0.8, 0] });
    m.add(new THREE.TorusGeometry(0.4, 0.018, 8, 30, 1.9).rotateX(-Math.PI / 2).rotateY(0.95).scale(1.06, 1, 1), CHROME, F.chrome, { at: [-0.1, 0.89, 0] });
    // headlamp eyes on stalks
    for (const s of [-1, 1]) {
      m.add(new THREE.SphereGeometry(0.15, 24, 18), 0xffffff, F.paint, { at: [0.84, 0.66, s * 0.27] }); m.add(new THREE.TorusGeometry(0.115, 0.022, 8, 26).rotateY(Math.PI / 2), CHROME, F.chrome, { at: [0.935, 0.67, s * 0.275], rot: [0, 0, 0.15] });
      m.add(new THREE.SphereGeometry(0.115, 22, 14).scale(0.55, 1, 1), 0xffffff, F.lamp, { at: [0.94, 0.67, s * 0.275] }); m.add(new THREE.SphereGeometry(0.05, 14, 10).scale(0.5, 1, 1), 0x15171c, F.gloss, { at: [1.0, 0.68, s * 0.255] });
      m.add(new THREE.SphereGeometry(0.065, 16, 12).scale(0.6, 1, 1), 0xd01510, F.lamp, { at: [-1.06, 0.5, s * 0.3] });
      m.add(nozzle(0.8), CHROME, F.chrome, { at: [-1.04, 0.29, s * 0.26], rot: [0, 0, 1.45] }); m.add(new THREE.CircleGeometry(0.075, 16).rotateX(-Math.PI / 2), 0x08080a, F.dark, { at: [-1.255, 0.316, s * 0.26], rot: [0, 0, 1.45] });
    }
    // rubber bumpers
    m.add(pipe([[0.98, 0.19, -0.42], [1.2, 0.19, -0.22], [1.25, 0.19, 0], [1.2, 0.19, 0.22], [0.98, 0.19, 0.42]], 0.05, 30, 12), st.accent, F.gloss); m.add(pipe([[-0.98, 0.2, -0.42], [-1.2, 0.2, -0.22], [-1.25, 0.2, 0], [-1.2, 0.2, 0.22], [-0.98, 0.2, 0.42]], 0.05, 30, 12), st.accent, F.gloss);
    cockpit(m, -0.24, 0.42, st, 0.9);
    return { m, k };
  },
};

/** STOMPER: a monster buggy: huge knobbly tyres, springs, bull bar, roll bar with lamps and two exhaust stacks. */
const stomper: KartShape = {
  front: { x: 0.84, z: 0.84, r: 0.5, w: 0.46, rim: 0.25 }, rear: { x: -0.84, z: 0.86, r: 0.55, w: 0.52, rim: 0.27 }, wheel: 'billet', lugs: true,
  seat: [-0.22, 0.86], cone: [-0.98, 1.12], flame: [-0.98, 1.72, 0.4],
  body(px, st) {
    const k = new Skin(px, -1.5, 3.0, 1.5, 2.2), m = new Mesher(k);
    const flame = (c: string, g: number) => k.fill([[1.35, 0.62], [1.35, 0.92 - g], [0.95, 0.96 - g], [0.55, 1.02 - g * 1.6], [0.7, 0.91 - g * 0.6], [0.1, 0.98 - g * 1.6], [0.36, 0.84], [-0.35, 0.87 - g], [0.0, 0.76], [-0.6, 0.72 - g * 0.4], [0.2, 0.62]], { c, r: 0.22 });
    k.on('side', () => { flame('#ffcf24', 0); flame('#ff7a1a', 0.045); });
    k.on('top', () => { k.fill([[1.4, -0.12], [1.4, 0.12], [0.2, 0.16], [0.2, -0.16]], { c: hex(st.accent), r: 0.25 }); k.text(String(st.number), 0.72, 0, 0.3, { c: '#15171c', r: 0.3 }, { turn: -Math.PI / 2 }); });
    k.on('front', () => { // teeth
      k.fill([[-0.36, 0.63], [0.36, 0.63], [0.36, 0.87], [-0.36, 0.87]], { c: '#15171c', r: 0.4 }, 0.03);
      for (let i = 0; i < 6; i++) { const z = -0.33 + i * 0.11; k.fill([[z, 0.86], [z + 0.11, 0.86], [z + 0.055, 0.765]], { c: '#ffffff', r: 0.2 }); k.fill([[z, 0.64], [z + 0.11, 0.64], [z + 0.055, 0.735]], { c: '#ffffff', r: 0.2 }); }
    });
    // blunt bonnet and an open tub
    const h = curve([[0.12, 1.08], [0.7, 1.02], [1.15, 0.94], [1.3, 0.88]]);
    loft(m, { xs: stations(0.12, 1.3, 12), arc: 6, seg: 2, softCaps: true, sec: (x): Corner[] => { const w = 0.45 - 0.05 * Math.max(0, x - 0.6); return [[0, 0.58], [w * 0.94, 0.58, 0.05], [w, 0.72, 0.1], [w * 0.92, h(x), 0.1], [0, h(x) + 0.04]]; } });
    loft(m, { xs: stations(-1.15, 0.16, 10), arc: 5, seg: 2, sec: () => [[0, 0.58], [0.46, 0.58, 0.05], [0.49, 0.84, 0.08], [0.44, 0.96, 0.05], [0.36, 0.86, 0.04], [0, 0.72]] });
    m.add(block(0.4, 0.13, 0.36, 0.04), DARK, F.plastic, { at: [0.72, 1.1, 0] }); m.add(block(0.03, 0.08, 0.3, 0.01), CHROME, F.chrome, { at: [0.93, 1.11, 0] }); // bonnet scoop
    // ladder chassis, axles, and springs over each wheel
    m.add(block(2.3, 0.12, 0.1, 0.02), 0x2b2e33, F.alloy, { at: [0, 0.5, 0.28], mirror: true }); axles(m, stomper, 0.075);
    for (const a of [stomper.front, stomper.rear]) { m.add(new THREE.SphereGeometry(0.15, 18, 12), 0x2b2e33, F.alloy, { at: [a.x, a.r, 0] }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) m.add(new THREE.TorusGeometry(0.075, 0.018, 6, 16).rotateX(Math.PI / 2), st.helmet, F.gloss, { at: [a.x, a.r + 0.07 + i * 0.045, s * 0.47], rot: [0.12, 0, 0] });
      // fat wheel-arch flares on brackets
      m.add(new THREE.TorusGeometry(a.r + 0.13, 0.05, 10, 26, Math.PI * 0.72).rotateZ(Math.PI * 0.14).scale(1, 1, 4.4), 0xffffff, F.paint, { at: [a.x, a.r + 0.02, a.z - 0.02], mirror: true });
      m.add(pipe([[a.x, a.r + 0.32, 0.4], [a.x, a.r + 0.14, 0.7]], 0.03, 3, 8, true), 0x2b2e33, F.alloy, { mirror: true }); }
    // bull bar with two spot lamps, and a back bumper
    m.add(pipe([[1.2, 0.5, -0.5], [1.48, 0.5, -0.42], [1.52, 0.5, 0], [1.48, 0.5, 0.42], [1.2, 0.5, 0.5]], 0.06, 34, 12), CHROME, F.chrome);
    m.add(pipe([[1.48, 0.5, -0.27], [1.5, 0.92, -0.25], [1.47, 1.02, 0], [1.5, 0.92, 0.25], [1.48, 0.5, 0.27]], 0.045, 34, 12), CHROME, F.chrome);
    m.add(pipe([[-1.1, 0.55, -0.5], [-1.4, 0.55, -0.42], [-1.42, 0.55, 0], [-1.4, 0.55, 0.42], [-1.1, 0.55, 0.5]], 0.06, 30, 12), CHROME, F.chrome);
    const lamp = (x: number, y: number, z: number, r: number) => { m.add(new THREE.CylinderGeometry(r, r * 0.8, 0.1, 20).rotateZ(-Math.PI / 2), DARK, F.plastic, { at: [x, y, z] }); m.add(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.02, 20).rotateZ(-Math.PI / 2), 0xfff3cf, F.lamp, { at: [x + 0.052, y, z] }); };
    for (const s of [-1, 1]) lamp(1.32, 0.98, s * 0.36, 0.1);
    // roll bar behind the driver with a row of lamps
    m.add(pipe([[-0.66, 0.8, -0.45], [-0.68, 1.6, -0.42], [-0.7, 1.94, -0.3], [-0.7, 1.97, 0], [-0.7, 1.94, 0.3], [-0.68, 1.6, 0.42], [-0.66, 0.8, 0.45]], 0.05, 50, 12), st.accent, F.gloss);
    m.add(pipe([[-0.69, 1.8, 0.38], [-1.12, 0.9, 0.4]], 0.04, 4, 10, true), st.accent, F.gloss, { mirror: true });
    for (const z of [-0.27, -0.09, 0.09, 0.27]) lamp(-0.62, 2.08, z, 0.085);
    // engine block with a chrome air cleaner, and two upright stacks
    m.add(block(0.4, 0.3, 0.5, 0.04), 0x3a3e44, F.alloy, { at: [-0.98, 0.92, 0] }); m.add(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 24), CHROME, F.chrome, { at: [-0.98, 1.1, 0] });
    for (const s of [-1, 1]) {
      m.add(pipe([[-0.9, 0.95, s * 0.26], [-0.98, 0.98, s * 0.4], [-0.98, 1.1, s * 0.42], [-0.98, 1.5, s * 0.42]], 0.055, 22, 12), CHROME, F.chrome); m.add(nozzle(0.95), CHROME, F.chrome, { at: [-0.98, 1.4, s * 0.42], rot: [0, 0, 0.12] });
      m.add(new THREE.CircleGeometry(0.09, 16).rotateX(-Math.PI / 2), 0x08080a, F.dark, { at: [-1.01, 1.663, s * 0.42], rot: [0, 0, 0.12] });
      m.add(block(0.04, 0.1, 0.16, 0.01), 0xd01510, F.lamp, { at: [-1.17, 0.74, s * 0.33] });
    }
    cockpit(m, -0.22, 0.86, st);
    return { m, k };
  },
};
export const SHAPES: Record<VehicleId, KartShape> = { bolt, zippy, stomper };

/** Knobbly tread for the big tyres. */
export function lugs(m: Mesher, a: Axle) {
  const n = 18;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = ((i + (s > 0 ? 0.5 : 0)) / n) * Math.PI * 2; m.add(new THREE.BoxGeometry(0.055, 0.085, a.w * 0.44).translate(a.r + 0.012, 0, s * a.w * 0.24), 0x17181b, F.rubber, { rot: [0, 0, t] }); }
  return m;
}

/** The driver, sitting at the origin of their own group so they can lean into corners. */
export function driver(st: KartStyle, v: VehicleId) {
  const m = new Mesher(), suit = { bolt: 0x27418f, zippy: 0xe8622a, stomper: 0x4a3a78 }[v], glove = 0xf6f6f2, shoe = 0x6a3b22;
  const ball = (r: number, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
  // body and a collar in the kart's colour
  m.add(new THREE.CapsuleGeometry(0.2, 0.2, 8, 22).scale(0.92, 1, 1.08), suit, F.plastic, { at: [0, 0.24, 0], rot: [0, 0, 0.1] });
  m.add(new THREE.TorusGeometry(0.115, 0.045, 10, 22).rotateX(Math.PI / 2), st.body, F.plastic, { at: [-0.03, 0.48, 0] });
  m.add(block(0.02, 0.16, 0.17, 0.006), st.accent, F.plastic, { at: [-0.235, 0.31, 0], rot: [0, 0, 0.1] });
  for (const s of [-1, 1]) {
    // arms out to the steering wheel, legs forward under the cowl
    m.add(pipe([[-0.02, 0.4, s * 0.2], [0.17, 0.27, s * 0.3], [0.4, 0.33, s * 0.17]], 0.062, 16, 10), suit, F.plastic);
    m.add(ball(0.08, 16, 12), glove, F.plastic, { at: [0.44, 0.35, s * 0.155] }); m.add(new THREE.TorusGeometry(0.066, 0.024, 8, 16).rotateY(Math.PI / 2), glove, F.plastic, { at: [0.37, 0.325, s * 0.18] });
    m.add(pipe([[0.05, 0.1, s * 0.11], [0.36, 0.16, s * 0.16], [0.66, 0.03, s * 0.16]], 0.078, 16, 10), suit, F.plastic);
    m.add(ball(0.1, 16, 12).scale(1.3, 0.8, 0.85), shoe, F.plastic, { at: [0.72, 0.02, s * 0.16] });
  }
  // a big round helmet: shell, two stripes, dark visor and a peak
  const Y = 0.76, R = 0.285;
  m.add(ball(R, 40, 28).scale(1.05, 1, 0.98), st.helmet, F.gloss, { at: [0, Y, 0] });
  for (const z of [-0.055, 0.055]) m.add(new THREE.TorusGeometry(R * 1.022, 0.021, 8, 44, Math.PI * 1.02).scale(1.03, 1, 1), st.body, F.gloss, { at: [0, Y, z], rot: [0, 0, 0.35] });
  const visor = new THREE.SphereGeometry(R * 1.03, 36, 14, -0.98, 1.96, 1.2, 0.68).rotateY(Math.PI).scale(1.05, 1, 0.98);
  m.add(visor, 0x10151d, F.glass, { at: [0.004, Y, 0] });
  m.add(new THREE.TorusGeometry(R * 0.985, 0.022, 8, 40, 2.0).rotateX(Math.PI / 2).rotateY(1.0).scale(1.05, 1, 0.98), st.accent, F.gloss, { at: [0.012, Y + 0.105, 0] });
  m.add(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 16).rotateX(Math.PI / 2), st.accent, F.gloss, { at: [0, Y - 0.02, R * 0.985], mirror: true });
  // something on top to tell the three drivers apart
  if (v === 'bolt') m.add(panel([[0.16, 0.24], [0.02, 0.36], [-0.3, 0.42], [-0.36, 0.3], [-0.24, 0.12]], 0.05, 0.015), st.accent, F.gloss, { at: [0, Y, 0] }); // a racing fin
  else if (v === 'zippy') for (const s of [-1, 1]) { m.add(pipe([[0.02, Y + 0.24, s * 0.1], [0.04, Y + 0.42, s * 0.16], [0.12, Y + 0.52, s * 0.22]], 0.016, 12, 8), DARK, F.plastic); m.add(ball(0.055, 16, 12), st.accent, F.gloss, { at: [0.13, Y + 0.54, s * 0.225] }); } // feelers
  else for (const s of [-1, 1]) { m.add(new THREE.CylinderGeometry(0.075, 0.085, 0.06, 16).rotateX(Math.PI / 2), 0x6a4a2c, F.plastic, { at: [0, Y + 0.13, s * 0.27], rot: [-s * 0.4, 0, 0] }); for (let i = 0; i < 16; i++) { const t0 = i / 16; m.add(ball(0.07 * (1 - t0 * 0.85), 12, 8), 0xf3ead2, F.gloss, { at: [0.02 + t0 * 0.03, Y + 0.15 + t0 * t0 * 0.24, s * (0.3 + 0.15 * Math.sin(t0 * 1.7))] }); } } // horns
  return m;
}

/** A very large ice cream, strapped on behind the seat. */
export function iceCream() {
  const m = new Mesher();
  m.add(new THREE.ConeGeometry(0.17, 0.46, 20, 1, false).rotateX(Math.PI), 0xd9a05b, F.plastic, { at: [0, 0.23, 0] });
  for (let i = 0; i < 4; i++) m.add(new THREE.TorusGeometry(0.055 + i * 0.034, 0.008, 6, 20).rotateX(Math.PI / 2), 0xb77d3c, F.plastic, { at: [0, 0.14 + i * 0.09, 0] });
  for (const [y, r, c] of [[0.52, 0.2, 0xf7b6cf], [0.72, 0.165, 0xfdf6e3], [0.89, 0.12, 0xf7b6cf]] as const) m.add(new THREE.SphereGeometry(r, 22, 14).scale(1, 0.78, 1), c, F.plastic, { at: [0, y, 0] });
  m.add(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), 0x6b3d20, F.plastic, { at: [0.02, 1.0, 0.08], rot: [0.35, 0, -0.15] });
  m.add(new THREE.SphereGeometry(0.05, 14, 10), 0xc4161c, F.gloss, { at: [0, 1.0, 0] });
  return m;
}
