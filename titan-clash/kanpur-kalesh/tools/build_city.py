#!/usr/bin/env python3
"""Turns the Overture Maps extracts for Kanpur (roads, buildings, water, land use, places) into the game's map files.
Usage: python -I build_city.py <dir with *.parquet> <out dir (kanpur-kalesh/map)>
Needs pyarrow, shapely, numpy, pillow. Data: (c) OpenStreetMap contributors, Overture Maps Foundation (release 2026-12-16.0)."""
import sys, os, re, json, math, gzip, struct, collections, statistics
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
from shapely.geometry import box, LineString, Polygon
from PIL import Image, ImageDraw
SRC, OUT = sys.argv[1], sys.argv[2]
LON0, LAT0, LON1, LAT1 = 80.26, 26.38, 80.46, 26.52
KX, KY = 111320 * math.cos(math.radians(26.45)), 110800.0
W, H = (LON1 - LON0) * KX, (LAT1 - LAT0) * KY
TILE = 500; TX, TY = math.ceil(W / TILE), math.ceil(H / TILE)
CELL = 3.0; GW, GH = math.ceil(W / CELL), math.ceil(H / CELL)
BIMAL = (26.42358, 80.38825)
def xy(lon, lat): return ((lon - LON0) * KX, (lat - LAT0) * KY)
def proj(g): return shapely.transform(g, lambda a: np.column_stack(((a[:, 0] - LON0) * KX, (a[:, 1] - LAT0) * KY)))
def clean(s, n=28):
    s = re.sub(r'[^A-Za-z0-9 .\'&-]', '', str(s or '')); s = re.sub(r'\s+', ' ', s).strip()
    return s[:n].strip()
CLS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'residential': 4, 'unclassified': 4, 'living_street': 4, 'service': 5, 'unknown': 5, 'track': 5}
WID = [16, 14, 11, 9, 6, 4.5]
print('roads...', flush=True)
rows = pq.read_table(SRC + '/roads.parquet').to_pylist()
segs = []; rails = []
for r in rows:
    g = proj(wkb.loads(r['geometry']))
    if g.geom_type != 'LineString': continue
    if r['subtype'] == 'rail':
        if r['class'] in ('standard_gauge', 'unknown'): rails.append(g.simplify(2))
        continue
    c = CLS.get(r['class'])
    if r['subtype'] != 'road' or c is None: continue
    pts = [(round(x * 2), round(y * 2)) for x, y in g.coords]
    if any(not (4 <= x < W * 2 - 4 and 4 <= y < H * 2 - 4) for x, y in pts): continue
    segs.append((pts, c, clean((r['names'] or {}).get('primary')).title()))
use = collections.Counter()
for pts, c, n in segs:
    for p in set(pts): use[p] += 1
    use[pts[0]] += 1; use[pts[-1]] += 1
edges = []
for pts, c, n in segs:
    cur = [pts[0]]
    for p in pts[1:]:
        if p == cur[-1]: continue
        cur.append(p)
        if use[p] > 1:
            if len(cur) > 1: edges.append((cur, c, n))
            cur = [p]
    if len(cur) > 1: edges.append((cur, c, n))
# keep the largest connected piece so every road can be reached
par = {}
def find(a):
    while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
    return a
for e in edges: par[find(e[0][0])] = find(e[0][-1])
cnt = collections.Counter(find(e[0][0]) for e in edges); main = cnt.most_common(1)[0][0]
edges = [e for e in edges if find(e[0][0]) == main and e[0][0] != e[0][-1]]
nid = {}; nodes = []
def node(p):
    if p not in nid: nid[p] = len(nodes); nodes.append(p)
    return nid[p]
names = ['']; nmi = {'': 0}
A = []; B = []; C = []; NM = []; P0 = []; PN = []; PTS = []; km = 0
for pts, c, n in edges:
    ls = LineString(pts).simplify(2.0)  # units are half metres
    q = [(int(x), int(y)) for x, y in ls.coords]; km += ls.length / 2000
    if n and (len(n) < 4 or re.search(r'\d{3}', n)): n = ''
    if n not in nmi:
        if len(names) < 65000: nmi[n] = len(names); names.append(n)
        else: n = ''
    A.append(node(q[0])); B.append(node(q[-1])); C.append(c); NM.append(nmi[n]); P0.append(len(PTS) // 2); PN.append(len(q) - 2)
    for p in q[1:-1]: PTS += p
print('edges', len(A), 'nodes', len(nodes), 'inner pts', len(PTS) // 2, 'km', round(km), 'names', len(names), flush=True)
def pad4(b): return b + b'\0' * ((4 - len(b) % 4) % 4)
hdr = {'v': 2, 'w': W, 'h': H, 'nE': len(A), 'nN': len(nodes), 'nP': len(PTS) // 2, 'names': names, 'wid': WID, 'km': round(km)}
hb = pad4(json.dumps(hdr, separators=(',', ':')).encode())
body = b''.join([np.array(A, '<u4').tobytes(), np.array(B, '<u4').tobytes(), np.array(P0, '<u4').tobytes(), np.array(nodes, '<u2').tobytes(), pad4(np.array(PTS, '<u2').tobytes()), pad4(np.array(NM, '<u2').tobytes()), pad4(np.array(PN, '<u2').tobytes()), np.array(C, 'u1').tobytes()])
open(OUT + '/roads.bin.gz', 'wb').write(gzip.compress(struct.pack('<I', len(hb)) + hb + body, 9))

print('buildings...', flush=True)
tiles = collections.defaultdict(lambda: {'b': bytearray(), 'nb': 0, 'p': bytearray(), 'np': 0})
img = Image.new('L', (GW, GH), 0); dr = ImageDraw.Draw(img)
def gpx(c): return [(x / CELL, GH - y / CELL) for x, y in c]
t = pq.read_table(SRC + '/buildings.parquet', columns=['height', 'num_floors', 'geometry'])
geo = t['geometry'].to_pylist(); hh = t['height'].to_pylist(); nf = t['num_floors'].to_pylist(); nb = 0
for i, gb in enumerate(geo):
    g = proj(wkb.loads(gb))
    if g.geom_type == 'MultiPolygon': g = max(g.geoms, key=lambda a: a.area)
    if g.geom_type != 'Polygon' or g.area < 14: continue
    g = Polygon(g.exterior).simplify(0.8)
    if g.is_empty or g.geom_type != 'Polygon' or g.area < 14: continue
    cx, cy = g.centroid.x, g.centroid.y
    if not (2 < cx < W - 2 and 2 < cy < H - 2): continue
    dr.polygon(gpx(g.exterior.coords), fill=255)
    a = g.area; hsh = (int(cx * 7) * 73856093 ^ int(cy * 7) * 19349663) & 0xffff
    h = hh[i] or ((nf[i] or 0) * 3.2) or (3.2 * (1 + (hsh % 100 < 55) + (hsh % 100 < 12) + (a > 400) * (hsh % 3)))
    h = max(3.0, min(60.0, h)); tx, ty = int(cx // TILE), int(cy // TILE); T = tiles[(tx, ty)]; ox, oy = tx * TILE, ty * TILE
    mr = g.minimum_rotated_rectangle
    if mr.geom_type == 'Polygon' and a / max(1, mr.area) > 0.8:
        c = list(mr.exterior.coords); e1 = (c[1][0] - c[0][0], c[1][1] - c[0][1]); e2 = (c[2][0] - c[1][0], c[2][1] - c[1][1])
        w, d = math.hypot(*e1), math.hypot(*e2); ang = math.atan2(e1[1], e1[0])
        T['b'] += struct.pack('<BBBhhHHh', 0, int(h * 2), hsh & 255, int((mr.centroid.x - ox) * 8), int((mr.centroid.y - oy) * 8), min(65535, int(w * 8)), min(65535, int(d * 8)), int(ang * 10000))
    else:
        g2 = g; tol = 1.2
        while len(g2.exterior.coords) > 13 and tol < 8: g2 = g.simplify(tol); tol *= 1.6
        c = list(g2.exterior.coords)[:-1][:12]
        if not g2.exterior.is_ccw: c = c[::-1]
        T['b'] += struct.pack('<BBB', len(c), int(h * 2), hsh & 255) + b''.join(struct.pack('<hh', max(-32768, min(32767, int((x - ox) * 8))), max(-32768, min(32767, int((y - oy) * 8)))) for x, y in c)
    T['nb'] += 1; nb += 1
print('buildings kept', nb, flush=True)
def addpoly(g, kind):
    g = g.buffer(0)
    if g.is_empty: return
    b = g.bounds
    for tx in range(max(0, int(b[0] // TILE)), min(TX - 1, int(b[2] // TILE)) + 1):
        for ty in range(max(0, int(b[1] // TILE)), min(TY - 1, int(b[3] // TILE)) + 1):
            q = g.intersection(box(tx * TILE, ty * TILE, (tx + 1) * TILE, (ty + 1) * TILE))
            for p in (q.geoms if hasattr(q, 'geoms') else [q]):
                if p.geom_type != 'Polygon' or p.area < 30: continue
                p = Polygon(p.exterior).simplify(1.5)
                if p.geom_type != 'Polygon' or p.is_empty: continue
                c = list(p.exterior.coords)[:-1]
                if len(c) > 250 or len(c) < 3: continue
                if not p.exterior.is_ccw: c = c[::-1]
                T = tiles[(tx, ty)]; T['p'] += struct.pack('<BH', kind, len(c)) + b''.join(struct.pack('<hh', int((x - tx * TILE) * 8), int((y - ty * TILE) * 8)) for x, y in c); T['np'] += 1
nw = 0
for r in pq.read_table(SRC + '/water.parquet').to_pylist():
    g = proj(wkb.loads(r['geometry']))
    if g.geom_type in ('LineString', 'MultiLineString'): g = g.buffer(4 if r.get('class') in ('canal', 'drain', 'stream') else 6)
    if g.geom_type not in ('Polygon', 'MultiPolygon') or g.area < 200: continue
    g = g.buffer(0).intersection(box(0, 0, W, H)); nw += 1
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.geom_type == 'Polygon' and not p.is_empty and len(p.exterior.coords) > 3:
            dr.polygon(gpx(p.exterior.coords), fill=255)
            for it in p.interiors:
                if len(it.coords) > 3: dr.polygon(gpx(it.coords), fill=0)
    addpoly(g, 1)
ng = 0
for r in pq.read_table(SRC + '/landuse.parquet').to_pylist():
    k = 2 if (r.get('subtype') in ('park', 'recreation', 'golf', 'pitch', 'protected', 'horticulture', 'agriculture', 'grass', 'cemetery') or r.get('class') in ('park', 'garden', 'grass', 'pitch', 'stadium', 'playground', 'forest', 'meadow', 'farmland', 'recreation_ground', 'village_green', 'cemetery')) else 0
    g = proj(wkb.loads(r['geometry']))
    if not k or g.geom_type not in ('Polygon', 'MultiPolygon') or g.area < 300: continue
    addpoly(g.intersection(box(0, 0, W, H)), k); ng += 1
print('water', nw, 'green', ng, flush=True)
# roads and rails always stay open (this also makes the bridges)
for i in range(len(A)):
    pts = [nodes[A[i]]] + [(PTS[2 * j], PTS[2 * j + 1]) for j in range(P0[i], P0[i] + PN[i])] + [nodes[B[i]]]
    dr.line([(x / 2 / CELL, GH - y / 2 / CELL) for x, y in pts], fill=0, width=max(2, round((WID[C[i]] + 3) / CELL)), joint='curve')
railb = bytearray()
for g in rails:
    c = list(g.coords)
    if any(not (0 <= x < W and 0 <= y < H) for x, y in c) or len(c) > 65000: continue
    dr.line(gpx(c), fill=0, width=2); railb += struct.pack('<H', len(c)) + b''.join(struct.pack('<HH', int(x * 2), int(y * 2)) for x, y in c)
arr = np.array(img)[::-1] > 0  # row 0 = south
# PIL's wide lines leave gaps, so every road is also opened cell by cell: points every 1.5 m, across the road's width
SP_ = []; HWd = []
for i in range(len(A)):
    pts = np.array([nodes[A[i]]] + [(PTS[2 * j], PTS[2 * j + 1]) for j in range(P0[i], P0[i] + PN[i])] + [nodes[B[i]]], float) / 2
    for k in range(len(pts) - 1):
        d = pts[k + 1] - pts[k]; n = int(np.ceil(np.hypot(*d) / 1.5)); SP_.append(pts[k] + d * np.linspace(0, 1, n + 1)[:, None]); HWd.append(np.full(n + 1, WID[C[i]] / 2 + 1.0))
SP_ = np.vstack(SP_); HWd = np.concatenate(HWd)
for fx in np.linspace(-1, 1, 9):
    for fy in np.linspace(-1, 1, 9):
        if fx * fx + fy * fy > 1.05: continue
        cx = np.floor((SP_[:, 0] + fx * HWd) / CELL).astype(int).clip(0, GW - 1); cy = np.floor((SP_[:, 1] + fy * HWd) / CELL).astype(int).clip(0, GH - 1); arr[cy, cx] = False
print('open fraction', round(1 - arr.mean(), 3), flush=True)
arr[0, :] = arr[-1, :] = True; arr[:, 0] = arr[:, -1] = True
bits = np.packbits(arr, axis=1, bitorder='little')
open(OUT + '/grid.bin.gz', 'wb').write(gzip.compress(struct.pack('<IIf', GW, GH, CELL) + bits.tobytes(), 9))
open(OUT + '/rail.bin.gz', 'wb').write(gzip.compress(bytes(railb), 9))
img.resize((GW // 4, GH // 4)).save(OUT + '/../tools/grid-preview.png')
tot = 0; idx = []
os.makedirs(OUT + '/t', exist_ok=True)
for (tx, ty), T in tiles.items():
    if not (0 <= tx < TX and 0 <= ty < TY): continue
    d = struct.pack('<HH', T['nb'], T['np']) + bytes(T['b']) + bytes(T['p'])
    open('%s/t/%d_%d.bin' % (OUT, tx, ty), 'wb').write(d); tot += len(d); idx.append(tx + ty * TX)
print('tiles', len(idx), 'bytes', tot, 'avg', tot // max(1, len(idx)), flush=True)

print('places...', flush=True)
KIND = {'hindu_place_of_worship': 1, 'muslim_place_of_worship': 2, 'sikh_place_of_worship': 3, 'christian_place_of_worship': 4, 'park': 5, 'high_school': 6, 'college_university': 6, 'elementary_school': 6, 'train_station': 7, 'historic_site': 8, 'stadium_arena': 9}
SKIP = re.compile(r'hospital|institute|academy|computer|coaching|centre|center|trust|group|classes|pvt|ltd|national park|welfare|vatika|apartment|market|iit|hall \d|university|king|export|desk|learners|play ?school|preschool|kids|bank|shop|store|hotel|agency|ticket|booking|counter|office|travels', re.I)
ALIAS = {'Lalbangla': 'Lal Bangla', 'Shiv Katra': 'Shivkatra', 'Harjindar Nagar': 'Harjinder Nagar', 'Chandar Nagar': 'Chandra Nagar', 'Rama Devi Chauraha': 'Ramadevi Chauraha', 'Kda Colony': 'KDA Colony', 'Kda Chauraha': 'KDA Chauraha', 'Jk Colony': 'JK Colony', 'Rama Devi': 'Ramadevi', 'Shyamnagar': 'Shyam Nagar', 'Kidwainagar': 'Kidwai Nagar', 'Govindnagar': 'Govind Nagar', 'Swaroopnagar': 'Swaroop Nagar', 'Swarup Nagar': 'Swaroop Nagar'}
LOCRE = re.compile(r'(Nagar|Bangla|pur|katra|Colony|Vihar|Enclave|Chauraha|Jajmau|Chakeri|Puram|Ganj|Ramadevi|Cantt|Cantonment|Mau|Bagh|Park|Pura|Tola|Gaon|Barra|Panki|Naubasta|Kalyanpur|Lines|Bazar|Road|Jheel|Mandi|Purwa|Khera)$', re.I)
lm = []; locs = collections.defaultdict(list); seen = set()
for p in pq.read_table(SRC + '/places.parquet').to_pylist():
    g = wkb.loads(p['geometry']); x, y = xy(g.x, g.y)
    if not (50 < x < W - 50 and 50 < y < H - 50): continue
    for a in p['addresses'] or []:
        for part in re.split(r'[,;/]', a.get('freeform') or ''):
            part = clean(part, 26).title(); part = ALIAS.get(part, part)
            if 4 < len(part) < 22 and LOCRE.search(part) and not re.search(r'\d|Kanpur|Near|Opp|Behind|Uttar|Main|Shop|Floor|Plot|Block|House', part): locs[part].append((x, y))
    k = KIND.get(p['basic_category']); nm = clean((p['names'] or {}).get('primary'), 30)
    if not k or (p['confidence'] or 0) < 0.6 or len(nm) < 5 or SKIP.search(nm) or nm.lower() in seen: continue
    if k == 6 and (p['confidence'] or 0) < 0.8: continue
    seen.add(nm.lower()); lm.append([nm, k, round(x), round(y)])
loc = []
for nm, v in sorted(locs.items(), key=lambda kv: -len(kv[1])):
    if len(v) < 6: continue
    x = statistics.median(a for a, b in v); y = statistics.median(b for a, b in v); sp = statistics.median(math.hypot(a - x, b - y) for a, b in v)
    if sp > 1300: continue
    if all(math.hypot(x - l[1], y - l[2]) > (350 if len(v) > 40 else 600) for l in loc) and len(loc) < 220: loc.append([nm, round(x), round(y), len(v)])
bx, by = xy(BIMAL[1], BIMAL[0])
meta = {'v': 2, 'w': round(W), 'h': round(H), 'tile': TILE, 'tx': TX, 'ty': TY, 'tiles': sorted(idx), 'loc': loc, 'lm': lm, 'bimal': [round(bx, 1), round(by, 1)], 'km': round(km), 'nb': nb,
        'credit': '\u00a9 OpenStreetMap contributors, Overture Maps Foundation', 'll': [LON0, LAT0, KX, KY]}
open(OUT + '/meta.json', 'w', encoding='utf8').write(json.dumps(meta, separators=(',', ':'), ensure_ascii=False))
print('localities', len(loc), 'landmarks', len(lm)); print([l[0] for l in loc][:120])
for f in ('roads.bin.gz', 'grid.bin.gz', 'rail.bin.gz', 'meta.json'): print(f, os.path.getsize(OUT + '/' + f))
