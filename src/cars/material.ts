import * as THREE from 'three';

/** 0..1, shared by the player's brake lights */
export const brakeGlow = { value: 0 };

/** what the cars reflect; set once the sky exists */
export const reflections: { map: THREE.Texture | null } = { map: null };

export interface CarMaterialOptions { skin: { color: THREE.Texture; finish: THREE.Texture } | null; paint?: number; coat?: boolean; ghost?: number; brake?: { value: number }; /** leave reflections to the scene (pictures made by another renderer) */ plainSky?: boolean }

/** One material for a whole car. Paint colour comes from `paint` and, for instanced cars, the instance colour. */
export function carMaterial(o: CarMaterialOptions) {
  const base = { vertexColors: true, transparent: o.ghost !== undefined, opacity: o.ghost ?? 1, depthWrite: o.ghost === undefined, envMap: o.plainSky ? null : reflections.map, envMapIntensity: 0.75 };
  const m = o.coat ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 0.7 }) : new THREE.MeshStandardMaterial(base);
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const u = { tCol: { value: o.skin?.color ?? blank }, tFin: { value: o.skin?.finish ?? blank }, uPaint: { value: new THREE.Color(o.paint ?? 0xffffff) }, uBrake: o.brake ?? { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish; varying vec4 vFin; varying vec2 vSkin; varying vec3 vPaint; uniform vec3 uPaint;')
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.0); vFin = finish; vSkin = uv; vPaint = uPaint;
        #ifdef USE_INSTANCING_COLOR
          vPaint *= instanceColor.rgb;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFin; varying vec2 vSkin; varying vec3 vPaint; uniform sampler2D tCol, tFin; uniform float uBrake;')
      .replace('#include <color_fragment>', `vec4 fin = vFin; vec3 car = vColor.rgb;
        if (vFin.w > 1.5) { vec4 t = texture2D(tCol, vSkin); car = t.rgb + vPaint * (1.0 - t.a); fin.xyz = texture2D(tFin, vSkin).xyz; } else if (vFin.w > 0.5) car *= vPaint;
        diffuseColor.rgb = car;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fin.y;')
      .replace('#include <emissivemap_fragment>', 'if (fin.z > 0.05) totalEmissiveRadiance += car * fin.z * (car.r > car.b * 2.0 ? 0.35 + 3.0 * uBrake : 0.9);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - smoothstep(0.36, 0.5, fin.x);\n#endif');
  };
  m.addEventListener('dispose', () => { o.skin?.color.dispose(); o.skin?.finish.dispose(); blank.dispose(); });
  return m;
}
