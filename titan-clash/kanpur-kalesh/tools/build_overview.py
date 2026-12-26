#!/usr/bin/env python3
"""The river, lakes and large parks as coarse outlines for the map screen and minimap.
Usage: python -I build_overview.py <dir with water.parquet and landuse.parquet> <out dir (kanpur-kalesh/map)>
Writes over.bin.gz: per ring [uint8 kind (1 water, 2 green), uint16 points, then uint16 x*2, y*2 in metres from the SW corner]."""
import sys, math, gzip, struct
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
from shapely.geometry import box
SRC, OUT = sys.argv[1], sys.argv[2]
LON0, LAT0, LON1, LAT1 = 80.26, 26.38, 80.46, 26.52
KX, KY = 111320 * math.cos(math.radians(26.45)), 110800.0
W, H = (LON1 - LON0) * KX, (LAT1 - LAT0) * KY
def proj(g): return shapely.transform(g, lambda a: np.column_stack(((a[:, 0] - LON0) * KX, (a[:, 1] - LAT0) * KY)))
out = bytearray(); n = [0, 0, 0]
def add(g, kind, tol, amin):
    g = g.buffer(0).intersection(box(0, 0, W, H)).simplify(tol)
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.geom_type != 'Polygon' or p.is_empty or p.area < amin: continue
        c = list(p.exterior.coords)[:-1]
        if len(c) < 3 or len(c) > 60000: continue
        out.extend(struct.pack('<BH', kind, len(c)) + b''.join(struct.pack('<HH', min(65535, max(0, int(x * 2))), min(65535, max(0, int(y * 2)))) for x, y in c)); n[kind] += 1
for r in pq.read_table(SRC + '/water.parquet').to_pylist():
    g = proj(wkb.loads(r['geometry']))
    if g.geom_type in ('LineString', 'MultiLineString'): g = g.buffer(4 if r.get('class') in ('canal', 'drain', 'stream') else 6)
    if g.geom_type in ('Polygon', 'MultiPolygon') and g.area >= 1500: add(g, 1, 8, 1500)
for r in pq.read_table(SRC + '/landuse.parquet').to_pylist():
    if not (r.get('subtype') in ('park', 'recreation', 'golf', 'pitch', 'protected') or r.get('class') in ('park', 'garden', 'pitch', 'stadium', 'playground', 'forest')): continue
    g = proj(wkb.loads(r['geometry']))
    if g.geom_type in ('Polygon', 'MultiPolygon') and g.area >= 8000: add(g, 2, 10, 8000)
z = gzip.compress(bytes(out), 9); open(OUT + '/over.bin.gz', 'wb').write(z); print('water rings', n[1], 'green rings', n[2], 'bytes', len(z))
