import * as THREE from 'three';
import { brakeGlow, carMaterial } from '../cars/material';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { driver, iceCream, lugs, SHAPES, type KartShape, type KartStyle } from '../cars/kart';
import { VEHICLES, type VehicleId } from './vehicles';
import { Mesher } from '../cars/shape';
import { wheel } from '../cars/wheels';
export { brakeGlow };
export type { KartStyle };

export const KARTS: KartStyle[] = [
  { id: 'rocket', name: 'Red', body: 0xe23b2e, accent: 0xffffff, helmet: 0xffd23f, number: 7 },
  { id: 'sunny', name: 'Yellow', body: 0xffcc1f, accent: 0x1d2a4d, helmet: 0xe23b2e, number: 1 },
  { id: 'splash', name: 'Blue', body: 0x2f7fe0, accent: 0xffffff, helmet: 0x7be0ff, number: 3 },
  { id: 'pickle', name: 'Green', body: 0x3fbf5a, accent: 0xffffff, helmet: 0xffd23f, number: 8 },
  { id: 'tangerine', name: 'Orange', body: 0xff8a1f, accent: 0x1d2a4d, helmet: 0x2f7fe0, number: 5 },
  { id: 'bubblegum', name: 'Pink', body: 0xff6fb5, accent: 0xffffff, helmet: 0x8a5cff, number: 9 },
];
export const kartById = (id: string) => KARTS.find(k => k.id === id) ?? KARTS[0];

export interface KartView {
  root: THREE.Group;
  body: THREE.Group;
  /** leans into corners */
  driver: THREE.Object3D;
  /** strapped on behind the seat after a stop at the dairy */
  iceCream: THREE.Object3D;
  frontWheels: THREE.Object3D[];
  wheels: { o: THREE.Object3D; r: number }[];
  shape: KartShape;
  /** turns on its own as it drives (Zippy's key) */
  key: THREE.Object3D | null;
  setOpacity(o: number): void;
  dispose(): void;
}

/** How see-through the ghost is (0 = invisible). Kept low so it never distracts. */
export const GHOST_OPACITY = 0.2;

/** A kart, facing +X, in metres. The body, driver and each wheel are one draw call each. `plainSky` is for pictures made by another renderer. */
export function makeKart(style: KartStyle, vehicle: VehicleId, ghost = false, px = ghost ? 512 : 1024, plainSky = false): KartView {
  const shape = SHAPES[vehicle];
  const o = { ghost: ghost ? GHOST_OPACITY : undefined, coat: !ghost, plainSky }, root = new THREE.Group(), body = new THREE.Group(), trash: { dispose(): void }[] = [];
  const { m, k } = shape.body(px, style);
  const bodyMat = carMaterial({ ...o, skin: k.textures(), paint: style.body, brake: ghost ? undefined : brakeGlow }), plain = carMaterial({ ...o, coat: false, skin: null });
  trash.push(bodyMat, plain);
  root.add(body); root.scale.setScalar(shape.scale ?? 1);
  const add = (mesher: Mesher, mat: THREE.Material, parent: THREE.Object3D) => {
    const g = mesher.build(), q = new THREE.Mesh(g, mat); trash.push(g); parent.add(q);
    if (ghost) { // depth first, so the faint ghost draws as one clean layer without its inner parts showing through
      const pre = new THREE.MeshBasicMaterial({ colorWrite: false }), pm = new THREE.Mesh(g, pre); trash.push(pre); pm.renderOrder = 3; q.add(pm); q.renderOrder = 4;
    } else q.castShadow = q.receiveShadow = true;
    return q;
  };
  add(m, bodyMat, body);
  const drv = add(driver(style, vehicle), plain, body); drv.position.set(...shape.seat, 0);
  const cone = add(iceCream(), plain, body); cone.position.set(...shape.cone, 0); cone.rotation.z = 0.12; cone.visible = false;

  let key: THREE.Object3D | null = null;
  if (shape.key) { key = add(shape.key.build(style), plain, body); key.position.set(...shape.key.at); }

  const wheels: KartView['wheels'] = [], frontWheels: THREE.Object3D[] = [];
  for (const [a, front] of [[shape.front, true], [shape.rear, false]] as const) {
    const right = wheel({ r: a.r, w: a.w, rim: a.rim, style: shape.wheel, color: style.accent === 0xffffff ? 0xf2f3f4 : style.helmet, stripe: style.body }), left = new Mesher().merge(shape.lugs && !ghost ? lugs(right, a) : right, [0, 0, 0], true);
    for (const [q, s] of [[right, 1], [left, -1]] as const) {
      const w = add(q, plain, root); w.position.set(a.x, a.r, a.z * s); w.rotation.order = 'YXZ';
      wheels.push({ o: w, r: a.r }); if (front) frontWheels.push(w);
    }
  }
  return {
    root, body, shape, key, driver: drv, iceCream: cone, wheels, frontWheels,
    setOpacity(v: number) { bodyMat.opacity = plain.opacity = v; },
    dispose() { trash.forEach(t => t.dispose()); },
  };
}

/** Three-quarter pictures of the karts for the picker. */
export function kartThumbs(style: KartStyle, w = 560, h = 340): Record<VehicleId, string> {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(w, h, false); r.setPixelRatio(1);
  const scene = new THREE.Scene(); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.95; scene.environmentIntensity = 0.35;
  const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose();
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6); sun.position.set(3, 8, 5); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(22, w / h, 0.1, 50); cam.position.set(6.0, 2.9, 6.4); cam.lookAt(0, 0.78, 0);
  const out = {} as Record<VehicleId, string>;
  for (const v of VEHICLES) { const k = makeKart(style, v.id, false, 512, true); scene.add(k.root); r.render(scene, cam); out[v.id] = r.domElement.toDataURL('image/png'); scene.remove(k.root); k.dispose(); }
  scene.environment.dispose(); r.dispose(); r.forceContextLoss();
  return out;
}
