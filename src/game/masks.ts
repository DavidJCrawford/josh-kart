import groundUrl from '../assets/ground.png';
import zonesUrl from '../assets/zones.png';
import { SITE } from './site';

/**
 * The ground masks from the map pipeline, decoded to raw bytes. They are read back in small 512 px
 * tiles because some phones paint nothing at all on very large canvases (learned on School Kart).
 */
export interface Mask { data: Uint8Array; size: number }
export interface Masks { ground: Mask; zones: Mask }

async function decode(url: string, size: number): Promise<Mask> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const T = 512, k = size / bmp.width;
  const c = document.createElement('canvas'); c.width = c.height = T;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(size * size * 4);
  for (let ty = 0; ty < size; ty += T) for (let tx = 0; tx < size; tx += T) {
    const w = Math.min(T, size - tx), h = Math.min(T, size - ty);
    ctx.drawImage(bmp, tx / k, ty / k, w / k, h / k, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) data.set(px.subarray(y * w * 4, (y + 1) * w * 4), ((ty + y) * size + tx) * 4);
  }
  bmp.close();
  return { data, size };
}

export async function loadMasks(small: boolean): Promise<Masks> {
  const [ground, zones] = await Promise.all([decode(groundUrl, small ? 2048 : 4096), decode(zonesUrl, 1024)]);
  return { ground, zones };
}

const [X0, Z0, SIZE] = SITE.extent;
/** Signed distance in metres (inside is positive, clamped to 4 m): channel 0 asphalt, 1 footpaths, 2 buildings. */
export function sdf(m: Mask, ch: 0 | 1 | 2, x: number, z: number) {
  const u = Math.max(0, Math.min(m.size - 1, Math.floor(((x - X0) / SIZE) * m.size)));
  const v = Math.max(0, Math.min(m.size - 1, Math.floor(((z - Z0) / SIZE) * m.size)));
  return (m.data[(v * m.size + u) * 4 + ch] / 255 - 0.5) * 8;
}
export function zoneAt(m: Mask, ch: 0 | 1 | 2, x: number, z: number) {
  const u = Math.max(0, Math.min(m.size - 1, Math.floor(((x - X0) / SIZE) * m.size)));
  const v = Math.max(0, Math.min(m.size - 1, Math.floor(((z - Z0) / SIZE) * m.size)));
  return m.data[(v * m.size + u) * 4 + ch] / 255;
}
