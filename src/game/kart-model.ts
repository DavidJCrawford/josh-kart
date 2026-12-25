import * as THREE from 'three';
import { brakeGlow, carMaterial } from '../cars/material';
import { AXLES, driver, iceCream, kartBody, type KartStyle } from '../cars/kart';
import { Mesher } from '../cars/shape';
import { wheel } from '../cars/wheels';
export { brakeGlow };
export type { KartStyle };

export const KARTS: KartStyle[] = [
  { id: 'rocket', name: 'Rocket', body: 0xe23b2e, accent: 0xffffff, helmet: 0xffd23f, number: 7 },
  { id: 'sunny', name: 'Sunny', body: 0xffcc1f, accent: 0x1d2a4d, helmet: 0xe23b2e, number: 1 },
  { id: 'splash', name: 'Splash', body: 0x2f7fe0, accent: 0xffffff, helmet: 0x7be0ff, number: 3 },
  { id: 'pickle', name: 'Pickle', body: 0x3fbf5a, accent: 0xffffff, helmet: 0xffd23f, number: 8 },
  { id: 'tangerine', name: 'Tangerine', body: 0xff8a1f, accent: 0x1d2a4d, helmet: 0x2f7fe0, number: 5 },
  { id: 'bubblegum', name: 'Bubblegum', body: 0xff6fb5, accent: 0xffffff, helmet: 0x8a5cff, number: 9 },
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
  setOpacity(o: number): void;
  dispose(): void;
}

/** How see-through the ghost is (0 = invisible). Kept low so it never distracts. */
export const GHOST_OPACITY = 0.2;

/** Josh's kart, facing +X, in metres. The body, driver and each wheel are one draw call each. */
export function makeKart(style: KartStyle, ghost = false, px = ghost ? 512 : 1024): KartView {
  const o = { ghost: ghost ? GHOST_OPACITY : undefined, coat: !ghost }, root = new THREE.Group(), body = new THREE.Group(), trash: { dispose(): void }[] = [];
  const { m, k } = kartBody(px, style);
  const bodyMat = carMaterial({ ...o, skin: k.textures(), paint: style.body, brake: ghost ? undefined : brakeGlow }), plain = carMaterial({ ...o, coat: false, skin: null });
  trash.push(bodyMat, plain);
  root.add(body);
  const add = (mesher: Mesher, mat: THREE.Material, parent: THREE.Object3D) => {
    const g = mesher.build(), q = new THREE.Mesh(g, mat); trash.push(g); parent.add(q);
    if (ghost) { // depth first, so the faint ghost draws as one clean layer without its inner parts showing through
      const pre = new THREE.MeshBasicMaterial({ colorWrite: false }), pm = new THREE.Mesh(g, pre); trash.push(pre); pm.renderOrder = 3; q.add(pm); q.renderOrder = 4;
    } else q.castShadow = q.receiveShadow = true;
    return q;
  };
  add(m, bodyMat, body);
  const drv = add(driver(style), plain, body); drv.position.set(-0.34, 0.42, 0);
  const cone = add(iceCream(), plain, body); cone.position.set(-0.98, 0.78, 0); cone.rotation.z = 0.12; cone.visible = false;

  const wheels: KartView['wheels'] = [], frontWheels: THREE.Object3D[] = [];
  for (const [a, front] of [[AXLES.front, true], [AXLES.rear, false]] as const) {
    const right = wheel({ r: a.r, w: a.w, rim: a.rim, style: 'alloy', color: style.accent === 0xffffff ? 0xf2f3f4 : style.helmet }), left = new Mesher().merge(right, [0, 0, 0], true);
    for (const [q, s] of [[right, 1], [left, -1]] as const) {
      const w = add(q, plain, root); w.position.set(a.x, a.r, a.z * s); w.rotation.order = 'YXZ';
      wheels.push({ o: w, r: a.r }); if (front) frontWheels.push(w);
    }
  }
  return {
    root, body, driver: drv, iceCream: cone, wheels, frontWheels,
    setOpacity(v: number) { bodyMat.opacity = plain.opacity = v; },
    dispose() { trash.forEach(t => t.dispose()); },
  };
}
