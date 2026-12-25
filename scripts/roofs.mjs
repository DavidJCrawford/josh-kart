// Adds hip-roof faces to src/data/site.json: each building footprint's straight skeleton (dev-time only).
import { readFileSync, writeFileSync } from 'node:fs';
import pkg from 'straight-skeleton';
const { SkeletonBuilder } = pkg;
const f = new URL('../src/data/site.json', import.meta.url);
const site = JSON.parse(readFileSync(f, 'utf8'));
let ok = 0, bad = [];
const distSeg = (x, z, ring) => {
  let d = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  });
  return d;
};
const areaOf = ring => { let a = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2; };
for (const b of site.buildings) {
  delete b.r;
  const ring = [];
  for (let i = 0; i < b.p.length; i += 2) ring.push([b.p[i], b.p[i + 1]]);
  try {
    // work close to the origin for precision
    const cx = ring[0][0], cz = ring[0][1];
    const s = SkeletonBuilder.BuildFromGeoJSON([[ring.map(p => [p[0] - cx, p[1] - cz])]]);
    const faces = s.Edges.map(e => [...e.Polygon].map(v => [v.X + cx, v.Y + cz]));
    const total = faces.reduce((a, p) => a + Math.abs(areaOf(p)), 0), want = Math.abs(areaOf(ring));
    if (!faces.length || Math.abs(total - want) / want > 0.04) throw 0;
    // vertices are x, z, distance from the wall
    b.r = faces.filter(p => p.length > 2).map(p => p.flatMap(([x, z]) => [x, z, distSeg(x, z, ring)].map(v => Math.round(v * 100) / 100)));
    ok++;
  } catch { bad.push(b.id); }
}
writeFileSync(f, JSON.stringify(site));
console.log('roofs', ok, 'flat fallback', bad.length, bad.slice(0, 30).join(' '));
