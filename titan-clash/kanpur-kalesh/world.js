/* Kanpur Kalesh: the city. Loads the real road graph and the collision grid for the whole of Kanpur (always in memory, so the
   simulation is the same on both phones), and answers questions about them. Positions are in PU (256 per metre), x east, y north.
   Only + - * / and sqrt are used on numbers the simulation reads, so results are identical on every device. */
(function (root) {
  'use strict';
  const PU = 256, HC = 15; // hash cells of 128 m
  const W = { ready: false, PU };
  let NX, NY, EA, EB, EC, ENM, EP0, EPN, PTS, AD0, ADJ, grid, GW = 0, GH = 0, rowB = 0, hash, HW = 0, HH = 0, cache = new Map();
  W.init = function (roadsBuf, gridBuf, meta) {
    const dv = new DataView(roadsBuf), hl = dv.getUint32(0, true), hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(roadsBuf, 4, hl)).replace(/\0+$/, ""));
    let o = 4 + hl; const nE = hdr.nE, nN = hdr.nN, nP = hdr.nP, take = (T, n) => { const a = new T(roadsBuf.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += (n * T.BYTES_PER_ELEMENT + 3) & ~3; return a; };
    EA = take(Uint32Array, nE); EB = take(Uint32Array, nE); EP0 = take(Uint32Array, nE); const nd = take(Uint16Array, nN * 2); PTS = take(Uint16Array, nP * 2); ENM = take(Uint16Array, nE); EPN = take(Uint16Array, nE); EC = take(Uint8Array, nE);
    NX = new Int32Array(nN); NY = new Int32Array(nN); for (let i = 0; i < nN; i++) { NX[i] = nd[2 * i] * 128; NY[i] = nd[2 * i + 1] * 128; }
    W.nE = nE; W.nN = nN; W.names = hdr.names; W.wid = hdr.wid; W.w = hdr.w * PU; W.h = hdr.h * PU; W.wm = hdr.w; W.hm = hdr.h; W.km = hdr.km; W.meta = meta || {};
    W.NX = NX; W.NY = NY; W.EA = EA; W.EB = EB; W.EC = EC; W.ENM = ENM;
    const deg = new Uint32Array(nN + 1); for (let e = 0; e < nE; e++) { deg[EA[e] + 1]++; deg[EB[e] + 1]++; }
    for (let i = 0; i < nN; i++) deg[i + 1] += deg[i]; AD0 = deg; ADJ = new Uint32Array(nE * 2); const fill = new Uint32Array(nN);
    for (let e = 0; e < nE; e++) { ADJ[AD0[EA[e]] + fill[EA[e]]++] = e; ADJ[AD0[EB[e]] + fill[EB[e]]++] = e; }
    W.EL = new Float32Array(nE); HW = (W.w >> HC) + 1; HH = (W.h >> HC) + 1; const lists = new Array(HW * HH);
    for (let e = 0; e < nE; e++) {
      const p = W.pts(e); let L = 0, last = -1; cache.delete(e);
      for (let i = 0; i + 2 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], d = Math.sqrt(dx * dx + dy * dy); L += d; const n = Math.max(1, Math.ceil(d / 16384));
        for (let k = 0; k <= n; k++) { const c = ((p[i] + dx * k / n) >> HC) + ((p[i + 1] + dy * k / n) >> HC) * HW; if (c !== last) { (lists[c] || (lists[c] = [])).push(e); last = c; } }
      }
      W.EL[e] = L / PU;
    }
    hash = lists.map(l => l ? Uint32Array.from(new Set(l)) : null);
    const gd = new DataView(gridBuf); GW = gd.getUint32(0, true); GH = gd.getUint32(4, true); rowB = (GW + 7) >> 3; grid = new Uint8Array(gridBuf, 12);
    W.GW = GW; W.GH = GH; W.ready = true;
  };
  // an edge's points, from its A end to its B end: [x0, y0, x1, y1, ...]
  W.pts = function (e) {
    let p = cache.get(e); if (p) return p; const n = EPN[e]; p = new Int32Array(4 + n * 2); p[0] = NX[EA[e]]; p[1] = NY[EA[e]];
    for (let i = 0, j = EP0[e] * 2; i < n; i++, j += 2) { p[2 + i * 2] = PTS[j] * 128; p[3 + i * 2] = PTS[j + 1] * 128; }
    p[2 + n * 2] = NX[EB[e]]; p[3 + n * 2] = NY[EB[e]]; if (cache.size > 4000) cache.clear(); cache.set(e, p); return p;
  };
  // solid boxes added by the game (its shop fronts): [x, y, fx, fy (facing, x4096), half width, depth from, depth to], all in position units
  const rects = []; let rx0 = 1e9, rx1 = -1e9, ry0 = 1e9, ry1 = -1e9; W.rects = rects;
  W.addRect = function (r) { rects.push(r); const m = r[4] + r[6]; rx0 = Math.min(rx0, r[0] - m); rx1 = Math.max(rx1, r[0] + m); ry0 = Math.min(ry0, r[1] - m); ry1 = Math.max(ry1, r[1] + m); };
  W.blk = function (x, y) { const cx = Math.floor(x / 768), cy = Math.floor(y / 768); if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return 1; if ((grid[cy * rowB + (cx >> 3)] >> (cx & 7)) & 1) return 1;
    if (x > rx0 && x < rx1 && y > ry0 && y < ry1) for (let i = 0; i < rects.length; i++) { const r = rects[i], dx = x - r[0], dy = y - r[1], d = -Math.trunc((dx * r[2] + dy * r[3]) / 4096), u = Math.trunc((dy * r[2] - dx * r[3]) / 4096); if (d > r[5] && d < r[6] && u > -r[4] && u < r[4]) return 1; } return 0; };
  W.setBlk = function (x, y, v) { const cx = Math.floor(x / 768), cy = Math.floor(y / 768); if (cx < 1 || cy < 1 || cx >= GW - 1 || cy >= GH - 1) return; if (v) grid[cy * rowB + (cx >> 3)] |= 1 << (cx & 7); else grid[cy * rowB + (cx >> 3)] &= ~(1 << (cx & 7)); };
  W.cell = function (cx, cy) { if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return 1; return (grid[cy * rowB + (cx >> 3)] >> (cx & 7)) & 1; };
  // clear line of sight between two points (steps of 2 m)
  W.los = function (ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, n = Math.floor(Math.sqrt(dx * dx + dy * dy) / 512) + 1; for (let i = 1; i < n; i++) if (W.blk(ax + Math.floor(dx * i / n), ay + Math.floor(dy * i / n))) return 0; return 1; };
  W.adj = function (n) { return ADJ.subarray(AD0[n], AD0[n + 1]); };
  W.deg = function (n) { return AD0[n + 1] - AD0[n]; };
  W.other = function (e, n) { return EA[e] === n ? EB[e] : EA[e]; };
  W.edgesAt = function (x, y) { const cx = x >> HC, cy = y >> HC; if (cx < 0 || cy < 0 || cx >= HW || cy >= HH) return null; return hash[cx + cy * HW]; };
  // the closest point on any road within about r hash cells: { e, i (segment), x, y, d2 }
  W.near = function (x, y, r) {
    r = r == null ? 1 : r; let best = null, bd = Infinity; const cx = x >> HC, cy = y >> HC;
    for (let gy = cy - r; gy <= cy + r; gy++) for (let gx = cx - r; gx <= cx + r; gx++) {
      if (gx < 0 || gy < 0 || gx >= HW || gy >= HH) continue; const l = hash[gx + gy * HW]; if (!l) continue;
      for (let k = 0; k < l.length; k++) {
        const e = l[k], p = W.pts(e);
        for (let i = 0; i + 2 < p.length; i += 2) {
          const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, ll = dx * dx + dy * dy; let t = ll ? ((x - ax) * dx + (y - ay) * dy) / ll : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = ax + dx * t, py = ay + dy * t, d2 = (px - x) * (px - x) + (py - y) * (py - y);
          if (d2 < bd) { bd = d2; best = { e, i: i >> 1, x: Math.round(px), y: Math.round(py), d2, dx, dy }; }
        }
      }
    }
    return best;
  };
  W.nearNode = function (x, y) { const b = W.near(x, y, 2); if (!b) return -1; const a = EA[b.e], c = EB[b.e]; const da = (NX[a] - x) * (NX[a] - x) + (NY[a] - y) * (NY[a] - y), dc = (NX[c] - x) * (NX[c] - x) + (NY[c] - y) * (NY[c] - y); return da < dc ? a : c; };
  // shortest drive between two nodes: { nodes, edges, m } (main roads are preferred a little)
  const SPD = [1.9, 1.7, 1.5, 1.3, 1, 0.8];
  W.route = function (a, b) {
    if (a < 0 || b < 0) return null; const n = W.nN, g = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), via = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    const heap = [], hf = [], push = (v, f) => { let i = heap.length; heap.push(v); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = v; hf[i] = f; };
    const pop = () => { const top = heap[0], v = heap.pop(), f = hf.pop(); if (heap.length) { let i = 0; const m = heap.length; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = v; hf[i] = f; } return top; };
    const hx = NX[b], hy = NY[b], hd = v => Math.sqrt((NX[v] - hx) * (NX[v] - hx) + (NY[v] - hy) * (NY[v] - hy)) / PU / 1.9;
    g[a] = 0; push(a, hd(a)); let guard = 0;
    while (heap.length && guard++ < 400000) {
      const v = pop(); if (done[v]) continue; done[v] = 1; if (v === b) break;
      for (let k = AD0[v]; k < AD0[v + 1]; k++) { const e = ADJ[k], o = EA[e] === v ? EB[e] : EA[e]; if (done[o]) continue; const c = g[v] + W.EL[e] / SPD[EC[e]]; if (c < g[o]) { g[o] = c; from[o] = v; via[o] = e; push(o, c + hd(o)); } }
    }
    if (from[b] < 0 && a !== b) return null; const nodes = [b], edges = []; let v = b, m = 0;
    while (v !== a) { edges.push(via[v]); m += W.EL[via[v]]; v = from[v]; nodes.push(v); }
    nodes.reverse(); edges.reverse(); return { nodes, edges, m };
  };
  // the route as a list of points in PU
  W.routePts = function (r) {
    const out = []; if (!r) return out;
    for (let k = 0; k < r.edges.length; k++) { const e = r.edges[k], p = W.pts(e), fwd = EA[e] === r.nodes[k]; if (fwd) for (let i = k ? 2 : 0; i < p.length; i += 2) out.push(p[i], p[i + 1]); else for (let i = p.length - (k ? 4 : 2); i >= 0; i -= 2) out.push(p[i], p[i + 1]); }
    return out;
  };
  W.roadName = function (e) { return e >= 0 ? W.names[ENM[e]] || '' : ''; };
  W.locality = function (x, y) { const L = W.meta.loc || []; let b = '', bd = 1e18; for (const l of L) { const d = (l[1] * PU - x) * (l[1] * PU - x) + (l[2] * PU - y) * (l[2] * PU - y); if (d < bd) { bd = d; b = l[0]; } } return b; };
  W.findLoc = function (name) { const L = W.meta.loc || []; for (const l of L) if (l[0] === name) return l; return null; };
  // loading: the browser fetches and unzips; Node reads from disk
  W.load = async function (base, onProgress) {
    if (W.ready) return W; const pr = onProgress || (() => { });
    if (typeof window === 'undefined') {
      const fs = require('fs'), z = require('zlib'), ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      W.init(ab(z.gunzipSync(fs.readFileSync(base + 'roads.bin.gz'))), ab(z.gunzipSync(fs.readFileSync(base + 'grid.bin.gz'))), JSON.parse(fs.readFileSync(base + 'meta.json', 'utf8'))); return W;
    }
    const gun = async (u, k) => { const r = await fetch(u); if (!r.ok) throw new Error('map ' + r.status); pr(k); const enc = r.headers.get('content-encoding'); const raw = await r.arrayBuffer(); const b = new Uint8Array(raw); if (b[0] !== 0x1f || b[1] !== 0x8b || enc === 'gzip' && false) return raw; return await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
    const [meta, roads, gr] = await Promise.all([fetch(base + 'meta.json').then(r => r.json()), gun(base + 'roads.bin.gz', 0.3), gun(base + 'grid.bin.gz', 0.6)]);
    W.init(roads, gr, meta); pr(1); return W;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = W; else root.KKW = W;
})(typeof self !== 'undefined' ? self : this);
