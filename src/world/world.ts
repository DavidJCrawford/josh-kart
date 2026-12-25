import * as THREE from 'three';
import type { Masks } from '../game/masks';
import type { Track } from '../game/track';
import { Builder } from './materials';
import { buildGround, buildKerbs, buildWater } from './ground';
import { buildBuildings, buildingSigns } from './buildings';
import { buildArch, buildMarkings, buildProps } from './props';
import { reflections } from '../cars/material';
import { buildHorizon, carReflections, HORIZON, Sky, SUN_DIR } from './sky';
import { buildHedges, Trees, windUniform } from './trees';
import { Grass } from './grass';
import { Signs } from './signs';
import { Parked, Traffic } from './cars';

/** How much scenery to draw. `high` is the target (an M-series MacBook); `mid` is for phones and tablets. */
export interface Detail { name: 'high' | 'mid'; shadow: number; shadowSpan: number; grass: number; small: boolean }
export const DETAIL: Record<'high' | 'mid', Detail> = {
  high: { name: 'high', shadow: 3072, shadowSpan: 80, grass: 38000, small: false },
  mid: { name: 'mid', shadow: 2048, shadowSpan: 60, grass: 9000, small: true },
};

export class World {
  readonly scene = new THREE.Scene();
  readonly lamps: THREE.MeshStandardMaterial[];
  readonly traffic: Traffic;
  readonly sun = new THREE.DirectionalLight(0xffedcb, 3.7);
  private sky = new Sky(); private horizon = buildHorizon();
  readonly parked: Parked; private trees: Trees; private grass: Grass;
  private right = new THREE.Vector3(); private up = new THREE.Vector3();

  constructor(track: Track, masks: Masks, renderer: THREE.WebGLRenderer, readonly detail: Detail) {
    const s = this.scene;
    s.fog = new THREE.Fog(HORIZON, 160, 1250);
    s.environment = this.sky.environment(renderer); s.environmentIntensity = 0.36;
    reflections.map = carReflections(renderer, this.sky);
    s.add(this.sky.mesh, this.horizon, buildGround(masks), buildWater());
    const b = new Builder(), signs = new Signs(detail.small);
    const placed = buildBuildings(b); buildingSigns(signs, placed);
    buildProps(b, signs, track, masks);
    const arch = buildArch(track, b, signs); s.add(arch.group); this.lamps = arch.lamps;
    s.add(b.build());
    const flat = new Builder(); buildKerbs(flat); buildMarkings(flat, signs, track, masks); s.add(flat.build(false));
    s.add(signs.build(renderer.capabilities.getMaxAnisotropy()));
    this.parked = new Parked(detail.small ? 16 : 32, detail.small); s.add(this.parked.group);
    s.add(buildHedges());
    this.trees = new Trees(detail.small, detail.shadowSpan * 1.15); s.add(this.trees.group);
    this.grass = new Grass(detail.grass); s.add(this.grass.mesh);
    this.traffic = new Traffic(track, 10, detail.small); s.add(this.traffic.group);

    const sun = this.sun, d = detail.shadowSpan;
    sun.castShadow = true; sun.shadow.mapSize.set(detail.shadow, detail.shadow);
    Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 420 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
    s.add(sun, sun.target, new THREE.HemisphereLight(0xf1efe4, 0x9a9468, 0.95));
    this.right.crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(); this.up.crossVectors(SUN_DIR, this.right);
  }

  /** Move everything that follows the camera. dx,dz = the way it is looking. */
  follow(cam: THREE.Camera, time: number, force = false) {
    const e = cam.matrixWorld.elements; let dx = -e[8], dz = -e[10]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const p = cam.position;
    windUniform.value = time;
    this.sky.update(time); this.horizon.position.set(p.x, 0, p.z);
    this.trees.update(p.x, p.z, dx, dz, force); this.parked.update(p.x, p.z, dx, dz, force); this.grass.update(p.x, p.z, dx, dz);
    // centre the shadows ahead of the camera, snapped to whole shadow texels so edges don't crawl
    const k = this.detail.shadowSpan, c = new THREE.Vector3(p.x + dx * k * 0.72, 0, p.z + dz * k * 0.72), texel = (k * 2) / this.detail.shadow;
    const a = Math.round(c.dot(this.right) / texel) * texel - c.dot(this.right), b = Math.round(c.dot(this.up) / texel) * texel - c.dot(this.up);
    c.addScaledVector(this.right, a).addScaledVector(this.up, b);
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(SUN_DIR, 210); this.sun.target.updateMatrixWorld();
  }
}
