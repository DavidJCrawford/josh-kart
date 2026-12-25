import * as THREE from 'three';
import { block, F, loft, Mesher, pipe, plate, stations, type Corner } from './shape';
import { INK, Skin } from './skin';

export interface KartStyle { id: string; name: string; body: number; accent: number; helmet: number; number: number }

/** Where the wheels go, and their sizes. */
export const AXLES = { front: { x: 0.86, z: 0.72, r: 0.31, w: 0.3, rim: 0.17 }, rear: { x: -0.82, z: 0.76, r: 0.4, w: 0.42, rim: 0.22 } };
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const CHROME = 0xe6eaee, STEEL = 0x8d949b, DARK = 0x17181b, SEAT = 0x24262b;

/**
 * A cartoon racing kart, 2.8 m long: a fat rounded nose, bubble side pods, chunky tyres, chrome bumpers and a
 * pair of big flared exhausts. An original design; no badges or characters from anyone else's game.
 */
export function kartBody(px: number, st: KartStyle) {
  const k = new Skin(px, -1.5, 3.1, 1.2, 2.1), m = new Mesher(k), white = hex(st.accent);
  // stripes and number painted on the nose; the rest shows the kart's own paint
  k.on('top', () => {
    k.fill([[1.7, -0.17], [1.7, 0.17], [0.1, 0.25], [0.1, -0.25]], { c: white, r: 0.25 });
    k.disc(0.82, 0, 0.245, { c: hex(st.body), r: 0.25 }); k.disc(0.82, 0, 0.215, { c: '#ffffff', r: 0.25 });
    k.text(String(st.number), 0.815, 0, 0.33, { c: '#15171c', r: 0.3 }, { turn: -Math.PI / 2 });
  });
  k.on('front', () => {
    k.fill([[-0.15, 0], [0.15, 0], [0.15, 1], [-0.15, 1]], { c: white, r: 0.25 });
    k.fill([[-0.3, 0.2], [0.3, 0.2], [0.25, 0.315], [-0.25, 0.315]], INK.trim, 0.03);
    for (const s of [-1, 1]) { k.disc(s * 0.29, 0.43, 0.082, INK.chrome); k.disc(s * 0.29, 0.43, 0.062, INK.drl); }
  });
  k.on('side', () => { k.line([[1.38, 0.3], [0.9, 0.36], [0.2, 0.38]], 0.022, INK.crease); });

  // nose: a smooth dome that rises to a cowl in front of the steering wheel
  const wide = (x: number) => 0.44 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (x - 0.1) / 1.33), 3.2)), 0.42) + 0.06;
  const high = (x: number) => 0.26 + 0.36 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (x - 0.1) / 1.33), 2.3)), 0.6);
  loft(m, { xs: stations(0.1, 1.42, 18), arc: 6, seg: 2, softCaps: true, sec: (x): Corner[] => { const w = wide(x), h = high(x); return [[0, 0.17], [w * 0.9, 0.18, 0.07], [w, 0.3, 0.12], [w * 0.8, h * 0.94 + 0.02, 0.22], [0, h + 0.03]]; } });
  // floor pan, and a painted tub round the seat
  m.add(plate([[1.1, -0.5], [1.1, 0.5], [-1.1, 0.56], [-1.1, -0.56]], 0.23, 0.07), DARK, F.plastic);
  loft(m, { xs: stations(-1.12, 0.16, 10), arc: 5, seg: 2, sec: x => { const t = Math.max(0, Math.min(1, (0.16 - x) / 1.28)), w = 0.46 + 0.08 * Math.sin(t * Math.PI); return [[0, 0.2], [w, 0.2, 0.05], [w + 0.03, 0.42, 0.1], [w - 0.05, 0.47 + 0.05 * t, 0.05], [w - 0.12, 0.4, 0.04], [0, 0.32]]; } });
  // side pods between the wheels
  const pod = new THREE.CapsuleGeometry(0.17, 0.56, 8, 20).rotateZ(Math.PI / 2).scale(1, 1.06, 0.92);
  m.add(pod, 0xffffff, F.paint, { at: [0.02, 0.36, 0.64], mirror: true });
  m.add(new THREE.CapsuleGeometry(0.172, 0.5, 6, 20).rotateZ(Math.PI / 2).scale(1.0, 0.34, 0.95), st.accent, F.gloss, { at: [0.02, 0.37, 0.642], mirror: true });
  m.add(new THREE.CylinderGeometry(0.1, 0.115, 0.05, 20).rotateZ(-Math.PI / 2), DARK, F.plastic, { at: [0.45, 0.37, 0.64], mirror: true });
  // axles
  for (const a of [AXLES.front, AXLES.rear]) m.add(new THREE.CylinderGeometry(0.045, 0.045, a.z * 2, 10).rotateX(Math.PI / 2), STEEL, F.alloy, { at: [a.x, a.r, 0] });
  // chrome bumpers wrapped round the nose and tail
  m.add(pipe([[1.0, 0.2, -0.62], [1.42, 0.21, -0.46], [1.58, 0.21, 0], [1.42, 0.21, 0.46], [1.0, 0.2, 0.62]], 0.052, 40, 12), CHROME, F.chrome);
  m.add(pipe([[1.36, 0.33, -0.36], [1.52, 0.34, 0], [1.36, 0.33, 0.36]], 0.034, 24, 10), CHROME, F.chrome);
  m.add(pipe([[-1.02, 0.26, -0.52], [-1.36, 0.27, -0.46], [-1.42, 0.27, 0], [-1.36, 0.27, 0.46], [-1.02, 0.26, 0.52]], 0.05, 36, 12), CHROME, F.chrome);
  // seat: high rounded back with a painted rim
  const back = new THREE.Shape(); back.moveTo(-0.27, 0); back.lineTo(-0.31, 0.42); back.quadraticCurveTo(-0.28, 0.66, 0, 0.67); back.quadraticCurveTo(0.28, 0.66, 0.31, 0.42); back.lineTo(0.27, 0); back.closePath();
  const seat = (d: number, b: number) => new THREE.ExtrudeGeometry(back, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 14 }).rotateY(Math.PI / 2);
  m.add(seat(0.05, 0.035), 0xffffff, F.paint, { at: [-0.66, 0.32, 0], rot: [0, 0, 0.16] });
  m.add(seat(0.04, 0.005).scale(1, 0.92, 0.88), SEAT, F.plastic, { at: [-0.565, 0.34, 0], rot: [0, 0, 0.16] });
  m.add(block(0.46, 0.1, 0.56, 0.04), SEAT, F.plastic, { at: [-0.32, 0.4, 0] });
  // engine behind the seat, with its fins, air filter and coloured cover
  m.add(block(0.42, 0.26, 0.5, 0.04), 0x3a3e44, F.alloy, { at: [-0.98, 0.45, 0] });
  for (let i = 0; i < 6; i++) m.add(block(0.36, 0.014, 0.54, 0.004), STEEL, F.alloy, { at: [-0.98, 0.37 + i * 0.035, 0] });
  m.add(block(0.32, 0.09, 0.34, 0.035), st.accent, F.gloss, { at: [-0.98, 0.62, 0] });
  m.add(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 18), st.helmet, F.gloss, { at: [-0.96, 0.72, 0] });
  m.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 18), CHROME, F.chrome, { at: [-0.96, 0.8, 0] });
  // two big flared exhausts, tipped up at the back
  const flare = new THREE.LatheGeometry([[0.055, 0], [0.06, 0.1], [0.085, 0.2], [0.13, 0.27], [0.135, 0.285], [0.105, 0.28], [0.06, 0.2], [0.045, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 22);
  for (const s of [-1, 1]) {
    m.add(pipe([[-0.86, 0.36, s * 0.24], [-1.06, 0.34, s * 0.34], [-1.24, 0.42, s * 0.36], [-1.36, 0.53, s * 0.36]], 0.056, 24, 12), CHROME, F.chrome);
    m.add(flare.clone(), CHROME, F.chrome, { at: [-1.34, 0.51, s * 0.36], rot: [0, 0, 0.8] });
    m.add(new THREE.CircleGeometry(0.1, 18).rotateX(-Math.PI / 2), 0x08080a, F.dark, { at: [-1.51, 0.675, s * 0.36], rot: [0, 0, 0.8] });
    // tail lamps
    m.add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 18).rotateZ(Math.PI / 2), 0xd01510, F.lamp, { at: [-1.2, 0.44, s * 0.17] });
  }
  // steering column and wheel
  m.add(pipe([[0.42, 0.46, 0], [0.12, 0.68, 0]], 0.022, 4, 8, true), STEEL, F.alloy);
  m.add(new THREE.TorusGeometry(0.155, 0.025, 10, 26).rotateY(Math.PI / 2), DARK, F.plastic, { at: [0.1, 0.7, 0], rot: [0, 0, 0.62] });
  m.add(block(0.02, 0.05, 0.28, 0.006), STEEL, F.alloy, { at: [0.105, 0.7, 0], rot: [0, 0, 0.62] });
  return { m, k };
}

/** The driver, sitting at the origin of their own group so they can lean into corners. */
export function driver(st: KartStyle) {
  const m = new Mesher(), suit = 0x27418f, glove = 0xf6f6f2, shoe = 0x6a3b22;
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
