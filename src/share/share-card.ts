import { fmt } from '../game/race';
import { SPLIT_NAMES } from '../game/places';
import type { ResultsData } from '../ui/ui';

const C = {
  ink: '#1d2547', paper: '#f7f8fb', red: '#e0402f', yellow: '#fbd94a', paperDim: '#e6e9f0', soft: '#4a5272',
};
const DISPLAY = "'Bricolage Grotesque Variable', 'Arial Black', sans-serif";
const UI = "'Figtree Variable', system-ui, sans-serif";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Composes the 1080x1080 share card (ADR-004). `frame` is a copy of the last
 * WebGL frame taken right after a render.
 */
export async function renderShareCard(frame: HTMLCanvasElement, d: ResultsData, kartColor: string): Promise<Blob> {
  await document.fonts.ready;
  const S = 1080;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, S, S);

  // Race frame, cover-fit into the top area
  const topH = 600;
  const scale = Math.max(S / frame.width, topH / frame.height);
  const fw = frame.width * scale, fh = frame.height * scale;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, S, topH); ctx.clip();
  ctx.drawImage(frame, (S - fw) / 2, (topH - fh) / 2, fw, fh);
  const g = ctx.createLinearGradient(0, topH - 220, 0, topH);
  g.addColorStop(0, 'rgba(29,37,71,0)');
  g.addColorStop(1, 'rgba(29,37,71,0.75)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, topH);
  ctx.restore();

  // Title sticker
  ctx.save();
  ctx.translate(56, 64);
  ctx.rotate(-0.045);
  ctx.font = `800 44px ${DISPLAY}`;
  const title = 'Flagstaff Racers';
  const tw = ctx.measureText(title).width;
  roundRect(ctx, -6, -6, tw + 52, 76, 18);
  ctx.fillStyle = C.red; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.paper; ctx.stroke();
  ctx.fillStyle = C.paper; ctx.textBaseline = 'middle';
  ctx.fillText(title, 20, 33);
  ctx.restore();

  // Time over the frame
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 150px ${DISPLAY}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16; ctx.strokeStyle = C.ink;
  const time = fmt(d.totalTicks);
  ctx.strokeText(time, 56, topH - 48);
  ctx.fillStyle = C.paper;
  ctx.fillText(time, 56, topH - 48);

  // PB badge
  if (d.newBestRace) {
    ctx.save();
    ctx.translate(S - 70, topH - 150);
    ctx.rotate(0.07);
    ctx.font = `800 40px ${DISPLAY}`;
    const t = 'New PB!';
    const w = ctx.measureText(t).width;
    roundRect(ctx, -w - 40, -10, w + 40, 66, 16);
    ctx.fillStyle = C.yellow; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = C.ink; ctx.textBaseline = 'middle';
    ctx.fillText(t, -w - 20, 24);
    ctx.restore();
  }

  // Checkered band
  const band = 36;
  for (let x = 0; x < S / 18; x++) for (let y = 0; y < 2; y++) {
    ctx.fillStyle = (x + y) % 2 ? C.ink : C.paper;
    ctx.fillRect(x * 18, topH + y * 18, 18, 18);
  }
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, topH + band, S, 6);

  // Driver line
  const y0 = topH + band + 80;
  ctx.fillStyle = kartColor;
  roundRect(ctx, 56, y0 - 44, 56, 56, 14); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.font = `800 52px ${DISPLAY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(d.nickname || 'Driver', 132, y0);
  ctx.font = `700 30px ${UI}`;
  ctx.fillStyle = C.soft;
  ctx.fillText(`${d.kartName} · one lap of the neighbourhood`, 132, y0 + 44);

  // Split times
  const ly = y0 + 96, n = d.splitTicks.length, colW = (S - 112 - 16 * (n - 1)) / n;
  d.splitTicks.forEach((t, i) => {
    const x = 56 + i * (colW + 16), last = i === n - 1;
    roundRect(ctx, x, ly, colW, 116, 18);
    ctx.fillStyle = last ? C.yellow : C.paperDim; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.font = `700 24px ${UI}`;
    ctx.fillText(SPLIT_NAMES[i], x + 18, ly + 42);
    ctx.font = `800 38px ${DISPLAY}`;
    ctx.fillText(fmt(t), x + 18, ly + 92);
  });

  // Footer
  ctx.font = `800 34px ${DISPLAY}`;
  ctx.fillStyle = C.ink;
  ctx.fillText('Can you beat me?', 56, S - 52);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}

/** No link and no street names: the start line is somebody's home. */
export const shareText = (d: ResultsData) =>
  `${d.place === 1 ? '🏆 I won in' : '🏁 I finished a lap in'} ${fmt(d.totalTicks)} in Flagstaff Racers! Can you beat me?`;
