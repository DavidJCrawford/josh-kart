"""Build the game's map from the OpenStreetMap extract.

Reads  data/osm-flagstaff.json (OpenStreetMap contributors, ODbL)
Writes src/data/site.json      route, kerbs, buildings, trees, parked cars, fences...
       src/assets/ground.png   R = signed distance to asphalt, G = signed distance to footpaths and drives, B = signed distance to buildings
       src/assets/zones.png    R = dryness of the grass, G = tree shade, B = bare soil / bark

Local metres: x east, z south, origin at -37.7200, 175.2409 (the Borman Road roundabout).
Run:  python scripts/build_map.py [preview.png]   (numpy, scipy, shapely, pillow), then  node scripts/roofs.mjs
"""
import json, math, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import unary_union, voronoi_diagram
from shapely.prepared import prep
from shapely.strtree import STRtree
from shapely import affinity

ROOT = Path(__file__).resolve().parent.parent
rnd = random.Random(7)
X0, Z0, SIZE = -400.0, -420.0, 800.0
KX, KZ = 111319.5 * math.cos(math.radians(37.72)), 111319.5
xy = lambda p: ((p[0] - 175.2409) * KX, -(p[1] + 37.72) * KZ)
els = json.load(open(ROOT / 'data/osm-flagstaff.json'))['elements']
for e in els: e['p'] = [xy(p) for p in e['geometry']]
ways = {e['id']: e for e in els if e['type'] == 'way'}
nodes = [e for e in els if e['type'] == 'node']
r1 = lambda v: round(float(v), 1)
r2 = lambda v: round(float(v), 2)
flat = lambda pts, f=r2: [f(c) for p in pts for c in p]
def smooth_line(pts, step=1.0, sigma=5.0):
    l = LineString(pts); n = max(2, int(l.length / step))
    s = np.array([l.interpolate(k * l.length / n).coords[0] for k in range(n + 1)])
    return np.stack([gaussian_filter1d(s[:, k], sigma / step, mode='nearest') for k in (0, 1)], 1)
def left(pts, off, off2=None):
    """shift a line to the driver's left (off -> off2 along it)"""
    out = []; off2 = off if off2 is None else off2
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; l = math.dist(a, b) or 1; o = off + (off2 - off) * i / max(1, len(pts) - 1)
        out.append((p[0] + (b[1] - a[1]) / l * o, p[1] - (b[0] - a[0]) / l * o))
    return out
def section(i, start, end):
    """the part of way i from the node nearest start to the node nearest end, with a point every 4 m or so"""
    p = ways[i]['p']; n = lambda q: min(range(len(p)), key=lambda k: math.dist(p[k], q)); a, b = n(start), n(end)
    q = p[a:b + 1] if a <= b else p[b:a + 1][::-1]
    return list(LineString(q).segmentize(4).coords)

# ---------- the race route ----------
MAIA, BORMAN_W, BORMAN_E, HARE_S, HARE_N, MCC, RING, LOOP = 477074772, 285869239, 227614316, 153843347, 597540443, 285869244, 285869242, 1369581253
ring = np.array(ways[RING]['p'][:-1]); RC = ring.mean(0); RR = np.hypot(*(ring - RC).T).mean()
def around(a0, a1):
    """clockwise (seen from above) round the roundabout, compass degrees"""
    if a1 <= a0: a1 += 360
    return [(RC[0] + RR * math.sin(math.radians(a)), RC[1] - RR * math.cos(math.radians(a))) for a in np.arange(a0, a1 + 1, 10)]
HOME = (-277.3, -146.5)
legs = [  # line, half the width you race on
    ([HOME, (-277.6, -130), (-278.6, -110), (-280.2, -84)], 3.4),
    (left(section(BORMAN_W, (-270, -69), (-85, -32.5)), 3.3), 3.4),
    (left(ways[1005100155]['p'], 3.0, 0.4), 3.2), (ways[641744503]['p'][:-1], 3.2),
    (around(322, 142), 3.6),
    (ways[641744490]['p'][1:-1], 3.2), (left(section(HARE_S, (-6.3, 53), (1.8, 128)), 0.8), 4.6),
    (ways[LOOP]['p'][1:-1], 2.9),
    (ways[641744492]['p'][2:-1], 3.1),
    (around(230, 352), 3.6),
    (ways[641744501]['p'][1:], 3.2), (left(section(HARE_N, (13.3, -48), (75, -163)), 0.8), 4.6),
    (left(section(MCC, (90, -167), (293, 14)), 0.7), 3.8),
    (left(section(BORMAN_E, (288, 28), (100.8, 36.2)), 1.6, 0.4), 5.0),
    (ways[1005099903]['p'], 3.2), (ways[641744496]['p'][:-1], 3.2),
    (around(138, 248), 3.6),
    (ways[641744504]['p'][1:], 3.2), (left(ways[1005100154]['p'], 0.4, 3.0), 3.2),
    (left(section(BORMAN_W, (-85, -32.5), (-272, -69)), 3.3), 3.4),
    ([(-280.6, -80), (-278.6, -110), (-277.6, -130), HOME], 3.4),
]
clean, hw = [], []
for pts, w in legs:
    for p in pts:
        if not clean or math.dist(p, clean[-1]) > 1.2: clean.append(tuple(p)); hw.append(w)
R = smooth_line(clean, 1.0, 3.6)
for _ in range(60):   # open out any bend tighter than 8 m, so the lap flows
    R = np.array([q.coords[0] for q in [LineString(R).interpolate(k) for k in np.arange(0, LineString(R).length, 1.0)]])
    k = np.abs(np.gradient(np.unwrap(np.arctan2(np.gradient(R[:, 1]), np.gradient(R[:, 0]))))); k[:4] = k[-4:] = 0
    if k.max() < 1 / 8: break
    w = np.clip(gaussian_filter1d((k > 1 / 8.4).astype(float), 5) * 4, 0, 1)[:, None]
    R = R * (1 - w) + np.stack([gaussian_filter1d(R[:, c], 2.5, mode='nearest') for c in (0, 1)], 1) * w
l = LineString(R); N = int(l.length)
R = np.array([l.interpolate(k).coords[0] for k in range(N + 1)])
CL = np.array(clean)
half = np.zeros(N + 1); i0 = 0
for k in range(N + 1):   # width from the nearest point of the leg being driven
    w = slice(max(0, i0 - 3), i0 + 12); i0 = w.start + int(np.hypot(*(CL[w] - R[k]).T).argmin()); half[k] = hw[i0]
half = gaussian_filter1d(half, 4, mode='nearest')
print('route', N, 'm')

# ---------- asphalt ----------
def road_w(e):
    i, t = e['id'], e['tags']; h = t['highway']
    special = {MAIA: 7.4, BORMAN_W: 14.6, BORMAN_E: 13.2, HARE_S: 11.0, HARE_N: 11.0, MCC: 9.2, RING: 8.4, LOOP: 6.0, 1369581254: 6.2, 991592617: 6.4}
    if i in special: return special[i]
    if h == 'secondary': return 13 if t.get('oneway') != 'yes' else 7.0
    if h == 'tertiary': return 10.5 if t.get('oneway') != 'yes' else 6.8
    if h in ('residential', 'unclassified'): return 7.2
    if h == 'construction': return 7.0
    if h == 'living_street': return 5.4
    if h == 'service': return {'parking_aisle': 6.2, 'driveway': 3.4}.get(t.get('service'), 5.2)
    return 0
def tapered(pts, ws):
    return unary_union([unary_union([Point(a).buffer(wa / 2, 12), Point(b).buffer(wb / 2, 12)]).convex_hull for (a, wa), (b, wb) in zip(zip(pts, ws), zip(pts[1:], ws[1:]))])
roads, public = [], []
for e in ways.values():
    t = e['tags']
    if 'highway' not in t or not road_w(e) or len(e['p']) < 2: continue
    ln = LineString(e['p'])
    if t['highway'] != 'service' and ln.length > 12 and e['id'] != RING: ln = LineString(smooth_line(e['p'], 1.5, 3))
    g = ln.buffer(road_w(e) / 2, 12); roads.append(g)
    if t['highway'] != 'service': public.append(g)
BULB = Point(-276.9, -142.6)
for g in [BULB.buffer(8.6), tapered([(-277.5, -131), (-277.1, -140)], [8, 14])] + [Point(e['p'][0]).buffer(8.2) for e in nodes if e['tags'].get('highway') == 'turning_circle']: roads.append(g); public.append(g)
race = tapered([tuple(p) for p in R[::2]], [h * 2 for h in half[::2]]); roads.append(race)
buildings_poly = {e['id']: Polygon(e['p']).buffer(0) for e in ways.values() if 'building' in e['tags'] and len(e['p']) > 3}
OPEN = {i for i in buildings_poly if ways[i]['tags']['building'] == 'roof' or ways[i]['tags'].get('amenity') == 'shelter'}   # canopies and shade sails: you can drive under these
solid = {i: b for i, b in buildings_poly.items() if i not in OPEN}
bld_union = unary_union([b.buffer(0.3) for b in solid.values()])
spaces = [Polygon(e['p']).buffer(0) for e in ways.values() if e['tags'].get('amenity') == 'parking_space' and len(e['p']) > 3]
lots = [Polygon(e['p']).buffer(0) for e in ways.values() if e['tags'].get('amenity') == 'parking' and len(e['p']) > 3]
asphalt = unary_union(roads + lots + [s.buffer(0.15) for s in spaces])
rb = Point(*RC); asphalt = asphalt.union(rb.buffer(RR + 4.2)).difference(rb.buffer(RR - 4.0))     # the roundabout and its planted island
asphalt = asphalt.difference(bld_union).buffer(1.6).buffer(-3.2).buffer(1.6)                     # round the junction corners
asphalt = asphalt.union(race).union(public[-1]).intersection(box(X0 + 3, Z0 + 3, X0 + SIZE - 3, Z0 + SIZE - 3))
public_u = unary_union(public)

# ---------- footpaths: mapped ones, a berm and path along every street, and drives to the houses ----------
paths = [LineString(e['p']).buffer(1.6 if e['tags']['highway'] in ('cycleway', 'pedestrian') else 0.9) for e in ways.values() if e['tags'].get('highway') in ('footway', 'cycleway', 'path', 'pedestrian') and len(e['p']) > 1]
walk = public_u.buffer(3.5).difference(public_u.buffer(2.0)).difference(Point(*RC).buffer(RR + 3))
paths.append(walk.difference(unary_union([Polygon(ways[678976602]['p']).buffer(-4)])))
# drives on Maia Place, traced from overhead: pixels on a view centred at (-278.2, -116.9), 7.74 px a metre
S = lambda *q: Polygon([(-278.2 + (a - 640) / 7.74, -116.9 + (b - 411) / 7.74) for a, b in zip(q[::2], q[1::2])])
drives = {
    7: Polygon([(-301.6, -149.6), (-296.8, -150.4), (-291, -150), (-284.2, -147.6), (-283.6, -141.4), (-291.5, -142.6), (-301.6, -143.2)]),
    5: S(490, 212, 545, 220, 580, 232, 606, 262, 592, 276, 560, 288, 545, 298, 487, 296),
    3: S(476, 374, 577, 372, 578, 402, 614, 400, 614, 436, 562, 436, 548, 456, 480, 456),
    1: S(318, 512, 346, 512, 350, 600, 395, 612, 395, 640, 528, 640, 528, 656, 410, 656, 408, 722, 350, 722, 350, 676, 318, 672),
    9: S(508, 28, 540, 40, 604, 118, 588, 138, 560, 118, 500, 50),
    12: S(648, 40, 728, 40, 716, 140, 640, 140),
    10: S(782, 20, 800, 52, 712, 150, 692, 130, 758, 50),
    8: S(700, 172, 720, 165, 790, 168, 790, 216, 708, 216),
    6: S(708, 250, 728, 236, 800, 238, 800, 314, 724, 326, 712, 296, 688, 294),
    4: S(662, 402, 700, 394, 782, 392, 782, 444, 712, 448, 692, 440, 662, 440),
    2: S(640, 548, 690, 530, 728, 532, 730, 582, 640, 588),
}
paths += list(drives.values())
MAIA_HOUSES = {1326385812, 1318749061, 1244963785, 1318749058, 1244963790, 1244963791, 1318398477, 1318398476, 1318398475, 1318398474, 1318398473}
race_line = LineString(R)
SCHOOL = Polygon(ways[630370335]['p']).buffer(0)
VILLAGE = Polygon(ways[678976605]['p']).buffer(0)
def ring_of(p):
    q = list(p.simplify(0.25).exterior.coords)[:-1]
    return q[::-1] if Polygon(q).exterior.is_ccw else q
tree_b = STRtree(list(solid.values())); ids_b = list(solid)
fronts = {}
pub_edge = public_u.simplify(0.3)
for i, b in solid.items():
    c = b.centroid; ways[i]['house'] = 60 < b.area < 520 and not SCHOOL.contains(c) and not VILLAGE.contains(c) and i != 1369581334
    if not ways[i]['house'] or i in MAIA_HOUSES or race_line.distance(c) > 130: continue
    q = ring_of(b); best = None
    for k, a in enumerate(q):   # the wall that looks at the street, with room for a garage door
        z = q[(k + 1) % len(q)]; L = math.dist(a, z)
        if L < 3.4: continue
        m = ((a[0] + z[0]) / 2, (a[1] + z[1]) / 2); nx, nz = (z[1] - a[1]) / L, -(z[0] - a[0]) / L
        if b.contains(Point(m[0] + nx * 0.3, m[1] + nz * 0.3)): nx, nz = -nx, -nz
        w = 4.9 if L > 5.6 else 2.8; ux, uz = (z[0] - a[0]) / L, (z[1] - a[1]) / L
        for s in ((0.4, 0.4 + w), (L - 0.4 - w, L - 0.4)):
            mid = (a[0] + ux * (s[0] + s[1]) / 2, a[1] + uz * (s[0] + s[1]) / 2)
            ray = LineString([(mid[0] + nx * 0.4, mid[1] + nz * 0.4), (mid[0] + nx * 24, mid[1] + nz * 24)]).intersection(pub_edge)
            if ray.is_empty: continue
            far = Point(mid).distance(ray)
            drive = LineString([mid, (mid[0] + nx * (far + 0.6), mid[1] + nz * (far + 0.6))]).buffer(w / 2 + 0.2, cap_style=2)
            if any(ids_b[j] != i and solid[ids_b[j]].intersects(drive) for j in tree_b.query(drive)): continue
            score = far - w
            if best is None or score < best[0]: best = (score, k, s, drive, far, (nx, nz), mid)
    if best: fronts[i] = best; paths.append(best[3])
paths_u = unary_union(paths).difference(asphalt).difference(bld_union).buffer(-0.05).buffer(0.05)

# ---------- rasters ----------
def raster(geom, px):
    im = Image.new('L', (px, px), 0); d = ImageDraw.Draw(im); s = px / SIZE
    for g in (geom.geoms if hasattr(geom, 'geoms') else [geom]):
        if g.is_empty or g.geom_type != 'Polygon': continue
        d.polygon([((x - X0) * s, (z - Z0) * s) for x, z in g.exterior.coords], fill=255)
        for h in g.interiors: d.polygon([((x - X0) * s, (z - Z0) * s) for x, z in h.coords], fill=0)
    return np.asarray(im) > 127
def sdf(geom, px, ss, rng):
    """signed distance in metres (+ inside), from a supersampled raster, as 8 bits over +-rng"""
    m = raster(geom, px * ss); mpp = SIZE / (px * ss)
    d = (distance_transform_edt(m) - distance_transform_edt(~m)) * mpp
    d = d.reshape(px, ss, px, ss).mean((1, 3))
    return np.clip(np.round((d / rng * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
from concurrent.futures import ThreadPoolExecutor
hard = unary_union(list(solid.values()))
with ThreadPoolExecutor(3) as ex:
    a, p, b = ex.map(lambda q: sdf(*q), [(asphalt, 4096, 2, 4.0), (paths_u, 4096, 2, 4.0), (hard, 4096, 1, 4.0)])
Image.fromarray(np.stack([a, p, b], 2)).save(ROOT / 'src/assets/ground.png', optimize=True)

# ---------- trees ----------
# kinds: b broadleaf, y light green, r bronze/purple, c conifer, w birch, n dark native / magnolia, s small street tree
trees = []; HARD, PATHS, ASPHALT = prep(hard.buffer(1.0)), prep(paths_u.buffer(0.45)), prep(asphalt.buffer(0.55))
water = [Polygon(e['p']) for e in ways.values() if e['tags'].get('natural') == 'water']; WATER = prep(unary_union(water).buffer(0.8))
def add_tree(x, z, r, k, gap=0.8, force=False):
    q = Point(x, z)
    if not (X0 + 6 < x < X0 + SIZE - 6 and Z0 + 6 < z < Z0 + SIZE - 6) or HARD.intersects(q): return
    if ASPHALT.intersects(q) or (not force and PATHS.intersects(q)) or WATER.intersects(q): return
    if any(math.dist((x, z), t[:2]) < max(1.5, gap * min(r, t[2])) for t in trees): return
    trees.append((x, z, r, k))
# Maia Place, as in Street View: the magnolias outside 7, 5, 8, 4 and 2
for x, z, r in [(-286.6, -153.0, 1.15), (-285.6, -132.4, 1.0), (-270, -135.6, 1.1), (-272.4, -103.6, 1.1), (-284.4, -106.8, 1.1), (-270.8, -86.6, 1.2)]: add_tree(x, z, r, 'n', force=True)
for x, z, r, k in [(-291.6, -153.2, 0.9, 's'), (-263.4, -97.2, 1.0, 'w'), (-262.4, -87, 1.3, 'y'), (-242, -84.2, 1.3, 'b'), (-258, -152.6, 0.9, 'b')]: add_tree(x, z, r, k, force=True)
def street(i, off, gap, r, kind='n', s=None):
    ln = LineString(ways[i]['p'])
    for side in (-1, 1):
        d = 9 + rnd.random() * 6
        while d < ln.length - 6:
            q, q2 = ln.interpolate(d), ln.interpolate(d + 1); tx, tz = q2.x - q.x, q2.y - q.y; o = side * (road_w(ways[i]) / 2 + off)
            if s is None or s(q.x, q.y): add_tree(q.x - tz * o, q.y + tx * o, r * rnd.uniform(0.75, 1.2), kind)
            d += gap * rnd.uniform(0.85, 1.25)
for i in (BORMAN_W, BORMAN_E, 1005100154, 1005100155, 641744503, 1005099903, 1005099904, 641744496, 641744494): street(i, 1.05, 19, 1.9)
for i in (HARE_S, HARE_N): street(i, 1.05, 22, 1.7, 's')
street(MCC, 1.05, 17, 1.7)
for e in nodes:
    if e['tags'].get('natural') == 'tree': add_tree(*e['p'][0], rnd.uniform(1.8, 3.0), rnd.choice('bnnb'), 1.0)
# the wetland and pond margins: flax, manuka, cabbage trees
wet = Polygon(ways[678976602]['p']).buffer(-2); minx, minz, maxx, maxz = wet.bounds; WET = prep(wet)
for _ in range(1500):
    x, z = rnd.uniform(minx, maxx), rnd.uniform(minz, maxz)
    if WET.contains(Point(x, z)) and rnd.random() < 0.55: add_tree(x, z, rnd.uniform(0.7, 1.7) * (1.4 if rnd.random() < 0.12 else 1), rnd.choice('nnbbyw'), 1.7)
for w_ in water:
    rg = w_.buffer(3).exterior; d = 0
    while d < rg.length: q = rg.interpolate(d); add_tree(q.x + rnd.uniform(-1, 1), q.y + rnd.uniform(-1, 1), rnd.uniform(0.8, 1.6), rnd.choice('nbby')); d += rnd.uniform(3, 7)
# planting between the school car park and Hare Puke Drive, and round its south end
for ln, k_ in [([(-14, 50), (-9.5, 80), (-4.5, 120)], 's'), ([(-60, 134), (-10, 153)], 'b'), ([(-46, 150), (-90, 126), (-128, 103)], 'n'), ([(-64, 126), (-48, 132)], 'n')]:
    ln = LineString(ln); d = 2
    while d < ln.length: q = ln.interpolate(d); add_tree(q.x + rnd.uniform(-1, 1), q.y + rnd.uniform(-1, 1), rnd.uniform(1.0, 1.9), k_); d += rnd.uniform(6, 11)
# back gardens
for i, b_ in solid.items():
    if not ways[i].get('house') or race_line.distance(b_) > 90 or rnd.random() < 0.35: continue
    c = b_.centroid; a_ = rnd.random() * 6.28; rr = math.sqrt(b_.area) * 0.5 + rnd.uniform(2, 5); q = (c.x + math.cos(a_) * rr, c.y + math.sin(a_) * rr)
    if race_line.distance(Point(q)) > 9: add_tree(*q, rnd.uniform(0.8, 1.9), rnd.choice('bbyrcn'))
for ln in [[(-390, 60), (-240, 62)], [(-250, 200), (-60, 300)], [(-390, 190), (-330, 300)], [(120, 260), (330, 230)], [(330, -300), (380, -60)]]:
    ln = LineString(ln); d = 0
    while d < ln.length: q = ln.interpolate(d); add_tree(q.x + rnd.uniform(-4, 4), q.y + rnd.uniform(-4, 4), rnd.uniform(2.5, 5), rnd.choice('bbn')); d += rnd.uniform(12, 26)
print('trees', len(trees))

# ---------- kerbs: the outline of the asphalt ----------
kerbs = []
def rings(g):
    for q in (g.geoms if hasattr(g, 'geoms') else [g]):
        yield q.exterior; yield from q.interiors
edge = box(X0 + 5, Z0 + 5, X0 + SIZE - 5, Z0 + SIZE - 5)
for rg in rings(asphalt.simplify(0.1)):
    if Polygon(rg).area < 4: continue
    seg = LineString(rg.coords).intersection(edge)
    for s in (seg.geoms if hasattr(seg, 'geoms') else [seg]):
        if s.geom_type == 'LineString' and s.length > 2: kerbs.append(flat(s.coords))

# ---------- side and back fences: half way between neighbouring houses, stopping short of the street ----------
near = {i: b for i, b in solid.items() if ways[i].get('house') and race_line.distance(b) < 75}
pts, owner = [], {}
for i, b_ in near.items():
    for d in np.arange(0, b_.exterior.length, 2.0):
        q = b_.exterior.interpolate(d); k = (round(q.x, 3), round(q.y, 3)); pts.append(k); owner[k] = i
cells = {}
PT = STRtree([Point(q) for q in pts])
for g in voronoi_diagram(MultiPoint(pts)).geoms:
    for j in PT.query(g):
        if g.contains(Point(pts[j])): cells.setdefault(owner[pts[j]], []).append(g); break
cells = {i: unary_union(g) for i, g in cells.items()}
no_fence = unary_union([public_u.buffer(6.2), asphalt.buffer(1.0), paths_u.buffer(0.3), hard.buffer(0.5), Polygon(ways[678976602]['p']), SCHOOL])
ids = list(cells); fences = []
for n_, i in enumerate(ids):
    for j in ids[n_ + 1:]:
        if near[i].distance(near[j]) > 14 or near[i].distance(near[j]) < 0.6: continue
        s = cells[i].intersection(cells[j]).intersection(near[i].buffer(11)).intersection(near[j].buffer(11))
        if s.is_empty or s.length < 3: continue
        from shapely.ops import linemerge
        s = linemerge([g for g in (s.geoms if hasattr(s, 'geoms') else [s]) if g.geom_type == 'LineString']) if hasattr(s, 'geoms') else s
        for g in (s.geoms if hasattr(s, 'geoms') else [s]):
            g = g.simplify(1.0).difference(no_fence)
            for q in (g.geoms if hasattr(g, 'geoms') else [g]):
                if q.geom_type == 'LineString' and q.length > 2.5: fences.append(flat(q.coords))
print('fences', len(fences))

# ---------- parked cars ----------
cars = []
NOGO = prep(unary_union([race.buffer(0.5), bld_union]))
def try_car(x, z, rot, gap=2.35):
    c = affinity.translate(affinity.rotate(box(-2.15, -0.92, 2.15, 0.92), rot, origin=(0, 0), use_radians=True), x, z)
    if NOGO.intersects(c) or any(math.dist((x, z), o[:2]) < gap for o in cars) or any(math.dist((x, z), t[:2]) < 2.2 for t in trees): return False
    cars.append((x, z, rot)); return True
for sp in spaces:
    q = list(sp.minimum_rotated_rectangle.exterior.coords); a_, b_, c_ = q[:3]
    if math.dist(a_, b_) < math.dist(b_, c_): a_, b_ = b_, c_
    school = sp.centroid.x > -75 and sp.centroid.y < 128
    if rnd.random() < (0.8 if school else 0.3): try_car(sp.centroid.x, sp.centroid.y, math.atan2(b_[1] - a_[1], b_[0] - a_[0]) + (math.pi if rnd.random() < 0.4 else 0))
# Borman Village: rows either side of the drive
for a_, b_ in [((61, -38), (57.5, 2)), ((75, -46), (71, 0)), ((44, -45), (60, -44)), ((64, -84), (98, -82)), ((78, -44), (75, -6))]:
    ln = LineString([a_, b_]); n = int(ln.length // 2.7); th = math.atan2(b_[1] - a_[1], b_[0] - a_[0])
    for k in range(n):
        q = ln.interpolate((k + 0.5) * 2.7)
        if rnd.random() < 0.62: try_car(q.x, q.y, th + math.pi / 2)
# in the drives
SKIP_DRIVE = 0.42
for i, f in fronts.items():
    if rnd.random() > SKIP_DRIVE or race_line.distance(solid[i]) > 100 or f[4] < 5.2: continue
    (nx, nz), m = f[5], f[6]; o = min(f[4] - 2.6, 3.2) ; try_car(m[0] + nx * o, m[1] + nz * o, math.atan2(nz, nx) + (math.pi if rnd.random() < 0.6 else 0))
# a few at the kerb
for i, off, sect in [(HARE_N, 4.4, (30, 130)), (MCC, 3.5, (60, 200))]:
    ln = LineString(ways[i]['p']); d = sect[0]
    while d < sect[1]:
        q, q2 = ln.interpolate(d), ln.interpolate(d + 1); tx, tz = q2.x - q.x, q2.y - q.y
        if rnd.random() < 0.4: try_car(q.x - tz * off, q.y + tx * off, math.atan2(tz, tx), 6)
        d += 9
print('cars', len(cars))

# ---------- zones ----------
Z = 1024; s = Z / SIZE; rng = np.random.default_rng(3)
noise = lambda sig: (lambda n: (n - n.min()) / (n.max() - n.min()))(gaussian_filter(rng.random((Z, Z)), sig, mode='wrap'))
dry = 0.12 + 0.3 * noise(10) + 0.12 * noise(3)
def zone(poly, value, blur=2.0): return gaussian_filter(raster(poly, Z).astype(float), blur), value
wt = Polygon(ways[678976602]['p'])
for poly, v, bl in [(walk.buffer(1.4), 0.62, 1.5), (SCHOOL, 0.35, 3), (Polygon([(-400, -58), (-196, -50), (-190, 200), (-400, 260)]), 0.66, 6), (wt, 0.7, 2)]:
    m, val = zone(poly, v, bl); dry = dry * (1 - m) + (val * (0.75 + 0.5 * noise(7))) * m
m, _ = zone(BULB.buffer(24).difference(BULB.buffer(9)), 0, 2); dry = dry * (1 - m) + 0.16 * m      # the lawns round the head of Maia Place are green
im = Image.new('L', (Z, Z), 0); d = ImageDraw.Draw(im)
for x, z, r, k in trees: d.ellipse([((x - r * .8) - X0) * s, ((z - r * .8) - Z0) * s, ((x + r * .8) - X0) * s, ((z + r * .8) - Z0) * s], fill=210)
shade = gaussian_filter(np.asarray(im) / 255.0, 1.6)
im = Image.new('L', (Z, Z), 0); d = ImageDraw.Draw(im)
for x, z, r, k in trees: d.ellipse([(x - .8 - X0) * s, (z - .8 - Z0) * s, (x + .8 - X0) * s, (z + .8 - Z0) * s], fill=170)
soil = gaussian_filter(np.asarray(im) / 255.0, 0.8)
site_dirt = unary_union([Polygon(ways[i]['p']).buffer(-3) for i in (909195669, 1326385803)] + [Polygon([(-235, -190), (-170, -186), (-168, -153), (-233, -158)])]).difference(unary_union([b.buffer(5) for b in solid.values()]))
beds = unary_union([rb.buffer(RR - 4.4), box(-34, -14, -14, -2).buffer(0)]).intersection(rb.buffer(RR - 4.4))
planted = lots[0].buffer(0)
park_beds = Polygon([(-48, 48), (-9, 46), (-1, 138), (-56, 122)]).difference(asphalt).difference(paths_u)      # bark gardens in the school car park
soil = np.maximum.reduce([soil, gaussian_filter(raster(site_dirt, Z).astype(float), 2) * 0.62, gaussian_filter(raster(beds, Z).astype(float), 0.6) * 0.9, gaussian_filter(raster(park_beds, Z).astype(float), 0.6) * 0.85])
Image.fromarray((np.clip(np.stack([dry, shade, soil], 2), 0, 1) * 255).astype(np.uint8)).save(ROOT / 'src/assets/zones.png', optimize=True)

# ---------- everything else ----------
blds = []
for i, p in buildings_poly.items():
    if p.area < 9 or p.geom_type != 'Polygon': continue
    c = p.centroid; d = race_line.distance(p)
    if d > 330 or (p.area < 30 and d > 60): continue
    t = ways[i]['tags']; o = {'id': i, 'p': flat(ring_of(p) if i not in OPEN else ring_of(p.simplify(0.6))), 'a': r1(p.area), 'n': t.get('name', ''), 'lv': int(t.get('building:levels', 0) or 0), 'd': r1(d)}
    if i in OPEN: o['o'] = 1
    if ways[i].get('house'): o['h'] = 1
    if i in fronts: o['g'] = [fronts[i][1], r2(fronts[i][2][0]), r2(fronts[i][2][1])]
    blds.append(o)
osm_fences = {str(i): flat(ways[i]['p']) for i in (1326385782, 1369581285, 1369581287, 1369581289, 1369581305, 1369581307, 1369581308)}
centre = {k: flat(smooth_line(ways[i]['p'], 2, 3), r1) for k, i in (('bormanW', BORMAN_W), ('bormanE', BORMAN_E), ('hareS', HARE_S), ('hareN', HARE_N), ('mcc', MCC))}
site = {
    'attribution': 'Map data (c) OpenStreetMap contributors, ODbL 1.0', 'extent': [X0, Z0, SIZE],
    'route': [c for k in range(N + 1) for c in (r2(R[k, 0]), r2(R[k, 1]), r2(half[k]))],
    'kerbs': kerbs, 'buildings': blds, 'trees': [[r1(x), r1(z), r1(r), k] for x, z, r, k in trees], 'cars': [[r1(x), r1(z), r2(a)] for x, z, a in cars],
    'water': [flat(w_.exterior.coords, r1) for w_ in water], 'centre': centre, 'fences': fences, 'mapped': osm_fences,
    'roundabout': [r2(RC[0]), r2(RC[1]), r2(RR - 4.0)], 'spaces': [flat(list(q.exterior.coords)[:-1]) for q in spaces],
}
json.dump(site, open(ROOT / 'src/data/site.json', 'w'), separators=(',', ':'))
for f in ('src/data/site.json', 'src/assets/ground.png', 'src/assets/zones.png'): print(f, (ROOT / f).stat().st_size // 1024, 'KB')
print('buildings', len(blds), 'kerbs', len(kerbs), 'fronts', len(fronts), 'roundabout', site['roundabout'])
k = np.abs(np.gradient(np.unwrap(np.arctan2(np.gradient(R[:, 1]), np.gradient(R[:, 0]))))); print('tightest bends', [(int(i), r1(1 / k[i])) for i in range(5, N - 5) if k[i] > 0.09 and k[i] == k[max(0, i - 9):i + 10].max()])
# preview for checking by eye
if sys.argv[1:]:
    P = 3200; s = P / SIZE; g = np.asarray(Image.open(ROOT / 'src/assets/ground.png').resize((P, P))); zz = np.asarray(Image.open(ROOT / 'src/assets/zones.png').resize((P, P)))
    im = np.full((P, P, 3), (120, 170, 90), np.uint8); im[zz[..., 0] > 128] = (185, 175, 110); im[zz[..., 2] > 110] = (130, 95, 65); im[g[..., 1] > 127] = (205, 200, 190); im[g[..., 0] > 127] = (90, 92, 98); im[g[..., 2] > 127] = (235, 230, 220)
    im = Image.fromarray(im); d = ImageDraw.Draw(im); T = lambda x, z: ((x - X0) * s, (z - Z0) * s)
    for x, z, r, k in trees: a_, b_ = T(x, z); d.ellipse([a_ - r * s, b_ - r * s, a_ + r * s, b_ + r * s], outline=(10, 90, 20), width=2)
    for x, z, a_ in cars: d.line([T(x - 2 * math.cos(a_), z - 2 * math.sin(a_)), T(x + 2 * math.cos(a_), z + 2 * math.sin(a_))], fill=(40, 60, 200), width=6)
    for f in fences + list(osm_fences.values()): d.line([T(f[i], f[i + 1]) for i in range(0, len(f), 2)], fill=(130, 60, 10), width=2)
    d.line([T(*p) for p in R], fill=(255, 40, 40), width=2)
    for k in range(0, N, 100): d.text(T(*R[k]), str(k), fill=(255, 255, 0))
    im.save(sys.argv[1])
