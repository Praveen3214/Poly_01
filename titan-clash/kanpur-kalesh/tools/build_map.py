#!/usr/bin/env python3
"""Kanpur Kalesh: turn Overture Maps extracts (roads.parquet, places.parquet) into kanpur-data.js.

  python -I tools/build_map.py <folder with the two parquet files> <out .js>

Data: Overture Maps Foundation release 2026-12-16.0 (transportation + places), built largely from
OpenStreetMap. Credit: (c) OpenStreetMap contributors, Overture Maps Foundation. ODbL / CDLA-Permissive-2.0.
Everything read from the files is treated as untrusted text: names are cut down to plain letters and digits.
"""
import sys, json, math, re, collections, statistics
import pyarrow.parquet as pq
from shapely import wkb

SRC, OUT = sys.argv[1], sys.argv[2]
LAT0, LON0 = 26.4215, 80.3890          # the middle of the playable square (Lal Bangla)
N, TILE = 256, 10                      # 256 x 256 tiles of 10 m: 2.56 km a side
CHAURAHA = (26.4270, 80.3868)          # Lal Bangla Chauraha
MY = 110540.0; MX = 111320.0 * math.cos(math.radians(LAT0))
def xy(lon, lat): return ((lon - LON0) * MX, (LAT0 - lat) * MY)     # metres east, metres SOUTH (y grows down the map)
def tile(x, y): return (int(math.floor(x / TILE + N / 2)), int(math.floor(y / TILE + N / 2)))

OKCH = re.compile(r"[^0-9A-Za-z\u0900-\u097F .'&()-]")
def clean(s, n=30):
    s = OKCH.sub('', str(s or '')).strip(); s = re.sub(r'\s+', ' ', s)
    if s.isupper() or s.islower(): s = s.title()
    return s[:n].strip()

CLS = {'residential': 1, 'living_street': 1, 'unclassified': 1, 'tertiary': 2, 'secondary': 2, 'primary': 3, 'trunk': 3, 'motorway': 3}
roads = pq.read_table(SRC + '/roads.parquet', columns=['names', 'class', 'subtype', 'geometry', 'bbox']).to_pylist()
half = N * TILE / 2
grid = [0] * (N * N); rail = [0] * (N * N); named = collections.defaultdict(list)
def raster(pts, val, arr):
    cells = []; px = py = None
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = max(1, int(math.ceil(math.hypot(bx - ax, by - ay) / 2.5)))
        for q in range(n + 1):
            x, y = tile(ax + (bx - ax) * q / n, ay + (by - ay) * q / n)
            if px is not None and x != px and y != py: cells.append((x, py))
            cells.append((x, y)); px, py = x, y
    for x, y in cells:
        if 2 <= x < N - 2 and 2 <= y < N - 2 and arr[y * N + x] < val: arr[y * N + x] = val
    return cells
city = []
for r in roads:
    g = wkb.loads(r['geometry'])
    if g.geom_type != 'LineString': continue
    pts = [xy(lon, lat) for lon, lat in g.coords]
    israil = r['subtype'] == 'rail'; c = 4 if israil else CLS.get(r['class'], 0)
    if not c: continue
    if c >= 2:                                    # the whole city, for the big map: main roads and railways only
        s = g.simplify(0.0003); cp = [xy(lon, lat) for lon, lat in s.coords]
        city.append([c] + [int(round(v / 20)) for p in cp for v in p])
    if not any(abs(x) < half + 50 and abs(y) < half + 50 for x, y in pts): continue
    if israil: raster(pts, 1, rail); continue
    cells = raster(pts, c, grid)
    nm = clean((r['names'] or {}).get('primary'), 26)
    if nm and len(nm) > 3:
        nm = re.sub(r'\bAve\b', 'Avenue', nm).replace('Rd', 'Road').replace('Greter', 'Greater').replace('Lohiaa', 'Lohia').replace('Ramdevi', 'Ramadevi')
        named[nm].extend(cells[::6])

# thin out blobs: a lane tile inside a full 2 x 2 block of road goes when taking it away cuts nothing in two
def simple(i):
    x, y = i % N, i // N
    nb = [(x + dx, y + dy) for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)) if grid[(y + dy) * N + x + dx]]
    if len(nb) < 2: return False
    ring = {(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx or dy) and grid[(y + dy) * N + x + dx]}
    seen = {nb[0]}; st = [nb[0]]
    while st:
        cx, cy = st.pop()
        for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            q = (cx + dx, cy + dy)
            if q in ring and q not in seen: seen.add(q); st.append(q)
    return all(p in seen for p in nb)
def inblock(i):
    x, y = i % N, i // N
    for ox in (-1, 0):
        for oy in (-1, 0):
            if all(grid[(y + oy + b) * N + x + ox + a] for a in (0, 1) for b in (0, 1)): return True
    return False
for _ in range(6):
    gone = 0
    for i in range(N * N):
        x, y = i % N, i // N
        if grid[i] == 1 and 2 < x < N - 3 and 2 < y < N - 3 and inblock(i) and simple(i): grid[i] = 0; gone += 1
    if not gone: break
# keep the biggest joined-up piece
comp = [0] * (N * N); best = (0, 0); cid = 0
for i in range(N * N):
    if grid[i] and not comp[i]:
        cid += 1; n = 0; st = [i]; comp[i] = cid
        while st:
            c = st.pop(); n += 1; x, y = c % N, c // N
            for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                j = (y + dy) * N + x + dx
                if 0 <= x + dx < N and 0 <= y + dy < N and grid[j] and not comp[j]: comp[j] = cid; st.append(j)
        if n > best[0]: best = (n, cid)
for i in range(N * N):
    if grid[i] and comp[i] != best[1]: grid[i] = 0
    if not grid[i] and rail[i]: grid[i] = 4
rle = []; cur = grid[0]; n = 0
for v in grid:
    if v == cur: n += 1
    else: rle += [cur, n]; cur = v; n = 1
rle += [cur, n]

# places: only public landmarks; every shop, bank, clinic and company row is skipped
KIND = {'hindu_place_of_worship': 1, 'muslim_place_of_worship': 2, 'sikh_place_of_worship': 3, 'christian_place_of_worship': 4, 'park': 5, 'high_school': 6, 'college_university': 6, 'elementary_school': 6}
SKIP = re.compile(r'hospital|institute|academy|computer|coaching|centre|center|trust|group|classes|pvt|ltd|national park|welfare|vatika|apartment|market|iit|hall \d|university|king|export', re.I)
ALIAS = {'Lalbangla': 'Lal Bangla', 'Shiv Katra': 'Shivkatra', 'Harjindar Nagar': 'Harjinder Nagar', 'Chandar Nagar': 'Chandra Nagar', 'Rama Devi Chauraha': 'Ramadevi Chauraha', 'Kda Colony': 'KDA Colony', 'Kda Chauraha': 'KDA Chauraha', 'Jk Colony': 'JK Colony', 'Rama Devi': 'Ramadevi', 'Shyamnagar': 'Shyam Nagar'}
LOCRE = re.compile(r'(Nagar|Bangla|pur|katra|Colony|Vihar|Enclave|Chauraha|Jajmau|Chakeri|Puram|Ganj|Ramadevi|Cantt|Mau|Bagh|Park|Pura|Tola|Gaon)$', re.I)
places = pq.read_table(SRC + '/places.parquet').to_pylist()
lm = []; locs = collections.defaultdict(list); seen = set()
for p in places:
    g = wkb.loads(p['geometry']); x, y = xy(g.x, g.y)
    for a in p['addresses'] or []:
        for part in re.split(r'[,;/]', a.get('freeform') or ''):
            part = clean(part, 26).title(); part = ALIAS.get(part, part)
            if 4 < len(part) < 24 and LOCRE.search(part) and not re.search(r'\d|Kanpur|Road|Near|Opp|Behind|Uttar', part): locs[part].append((x, y))
    k = KIND.get(p['basic_category']); nm = clean((p['names'] or {}).get('primary'))
    if not k or (p['confidence'] or 0) < 0.5 or len(nm) < 5 or SKIP.search(nm) or nm.lower() in seen: continue
    if k == 6 and (p['confidence'] or 0) < 0.75: continue
    if abs(x) < half - 40 and abs(y) < half - 40: seen.add(nm.lower()); tx, ty = tile(x, y); lm.append([nm, k, tx, ty])
def med(v): return (statistics.median(a for a, b in v), statistics.median(b for a, b in v))
loc = []; cityloc = []
for nm, v in sorted(locs.items(), key=lambda kv: -len(kv[1])):
    if len(v) < 4: continue
    x, y = med(v); spread = statistics.median(math.hypot(a - x, b - y) for a, b in v)
    if spread > 1500: continue
    if abs(x) < half - 30 and abs(y) < half - 30 and len(loc) < 40:
        tx, ty = tile(x, y)
        if all(abs(tx - l[1]) + abs(ty - l[2]) > 14 for l in loc): loc.append([nm, tx, ty, 7 if nm.endswith('Chauraha') else 0])
    if len(v) >= 25 and len(cityloc) < 60 and all(math.hypot(x - c[1] * 20, y - c[2] * 20) > 900 for c in cityloc): cityloc.append([nm, int(round(x / 20)), int(round(y / 20))])
cx, cy = tile(*xy(CHAURAHA[1], CHAURAHA[0])); loc = [l for l in loc if abs(l[1] - cx) + abs(l[2] - cy) > 10]; loc.insert(0, ['Lal Bangla Chauraha', cx, cy, 7])
rn = [[nm] + [v for c in cells if 0 <= c[0] < N and 0 <= c[1] < N and grid[c[1] * N + c[0]] in (1, 2, 3) for v in c] for nm, cells in sorted(named.items())]
rn = [r for r in rn if len(r) > 6]
data = {'v': 1, 'name': 'Kanpur', 'credit': '\u00a9 OpenStreetMap contributors, Overture Maps Foundation', 'release': '2026-12-16.0', 'lat': LAT0, 'lon': LON0, 'mx': round(MX, 2), 'my': MY, 'n': N, 'tile': TILE,
        'g': rle, 'loc': loc, 'lm': lm, 'rn': rn, 'city': city, 'cityloc': cityloc}
js = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
open(OUT, 'w', encoding='utf-8').write('/* Kanpur Kalesh map data. Made by tools/build_map.py from Overture Maps ' + data['release'] + ' (transportation, places).\n   ' + data['credit'] + '. ODbL / CDLA-Permissive-2.0. Do not edit by hand. */\n(function(){var K=' + js + ';if(typeof module!=="undefined"&&module.exports)module.exports=K;else window.KANPUR=K;})();\n')
cnt = collections.Counter(grid)
print('tiles', dict(cnt), 'rle', len(rle) // 2, 'landmarks', len(lm), 'localities', len(loc), 'named roads', len(rn), 'city lines', len(city), 'city labels', len(cityloc), 'bytes', len(js.encode()))
print('square: lat %.4f..%.4f lon %.4f..%.4f' % (LAT0 - half / MY, LAT0 + half / MY, LON0 - half / MX, LON0 + half / MX))
print([l[0] for l in loc]); print([l[0] for l in lm]); print([r[0] for r in rn]); print([c[0] for c in cityloc])
