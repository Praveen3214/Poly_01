/* Kanpur Kalesh: the rules. Whole numbers only, so two phones always agree.
   The town (a 256 x 256 grid of 10 m tiles: real roads around Lal Bangla, Kanpur) is built once from a seed and is NOT part of the game state;
   the state holds only the players, a few vehicles, a few people and animals, things in the air and the job in hand. */
(function () {
  'use strict';
  const N = 256, P = 1024, T = 10 * P, V1 = 273;          // P: units in a metre. T: units in a tile. V1: speed units (1/16 unit a tick) in one metre a second
  const NV = 14, NP = 18, NJ = 4;                        // vehicles, people and animals, flying things
  const SIN = new Int32Array(1024), COS = new Int32Array(1024), ATAN = new Int32Array(257);
  for (let i = 0; i < 1024; i++) { SIN[i] = Math.round(Math.sin(i * Math.PI / 512) * 1024); COS[i] = Math.round(Math.cos(i * Math.PI / 512) * 1024); }
  for (let i = 0; i <= 256; i++) ATAN[i] = Math.round(Math.atan(i / 256) * 512 / Math.PI);
  function atan2i(y, x) { if (!x && !y) return 0; const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y; let a = ax >= ay ? ATAN[Math.floor(ay * 256 / ax)] : 256 - ATAN[Math.floor(ax * 256 / ay)]; if (x < 0) a = 512 - a; if (y < 0) a = 1024 - a; return a & 1023; }
  const dist = (dx, dy) => Math.floor(Math.sqrt(dx * dx + dy * dy));
  const adiff = (a, b) => { let d = (a - b) & 1023; if (d > 512) d -= 1024; return d; };   // from b round to a, -512..512
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const tileOf = v => Math.floor(v / T);
  const mid = t => t * T + (T >> 1);

  /* ---------- the town ---------- */
  const ROAD = 1, BLD = 2, WATER = 3, GRASS = 4, FIELD = 5, PLAZA = 6, RAIL = 7;
  const Z = { none: 0, old: 1, mixed: 2, bazaar: 3, station: 4, cinema: 5, school: 6, park: 7, pump: 8, chowki: 9, garage: 10, dhaba: 11, wedding: 12, mela: 13, colony: 14, fields: 15, ghat: 16, river: 17, chowk: 18 };
  const ZCH = { o: 1, 2: 2, 3: 3, s: 4, c: 5, l: 6, p: 7, u: 8, k: 9, g: 10, d: 11, w: 12, e: 13, h: 14, f: 15 };
  /* things standing in the town. solid ones never move; the rest scatter when hit and come back later */
  const PK = { stall: 0, crate: 1, matka: 2, cone: 3, cutout: 4, tree: 5, lamp: 6, bench: 7, ramp: 8, cart: 9, bin: 10, tower: 11, charpai: 12, sign: 13 };
  const PR = [900, 550, 450, 300, 500, 480, 220, 600, 0, 800, 380, 2000, 700, 300];          // radius of each, units
  const PSOLID = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0];
  const PPTS = [30, 10, 15, 5, 40, 0, 0, 10, 0, 20, 10, 0, 10, 15];                           // points in a smash job
  const ROLES = ['station', 'chowk', 'bazaar', 'ghat', 'park', 'school', 'cinema', 'pump', 'chowki', 'garage', 'dhaba', 'wedding', 'mela', 'colony', 'oldtown', 'bridge', 'escape', 'fields'];
  function mrng(seed) { let x = (seed | 0) || 0x2545f491; return n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x |= 0; return (x >>> 0) % n; }; }

  function blankMap(seed) {
    return { seed: seed | 0, kind: 0, name: 'Kanpur', t: new Uint8Array(N * N), h: new Uint8Array(N * N), zn: new Uint8Array(N * N), col: new Uint8Array(N * N), sp: new Uint8Array(N * N),
      props: [], pt: [], poi: {}, roads: [], sig: new Uint8Array(N * N), park: [], sam: [], vend: [], labels: [], near: null, walk: null, gz: 0, spawn: 0, cuts: [] };
  }
  const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  /* ---------- Kanpur ----------
     The road grid comes from kanpur-data.js (real roads around Lal Bangla, 10 m tiles, made by tools/build_map.py).
     Buildings are not in the data: they are raised here along the road fronts. */
  const BIMAL = { lat: 26.42358, lon: 80.38825, road: 'Shivkatra Avenue' };        // Bimal Pan Palace, 38A Shivkatra Avenue, Lal Bangla. Change these two numbers to move it.
  const HOME = 24;                                         // job corners stay within this many tiles of Lal Bangla Chauraha
  function kanpur(M, K, r) {
    M.kind = 1; M.name = 'Kanpur'; const cls = M.cls = new Uint8Array(N * N), tt = M.t;
    { let i = 0; for (let k = 0; k + 1 < K.g.length; k += 2) { const v = K.g[k]; for (let c = K.g[k + 1]; c > 0 && i < N * N; c--, i++) { if (v >= 1 && v <= 3) { tt[i] = ROAD; cls[i] = v; } else if (v === 4) tt[i] = RAIL; } } }
    const road = (x, y) => inMap(x, y) && tt[y * N + x] === ROAD;
    const edge = (x, y) => { for (let d = 0; d < 4; d++) { const x2 = x + DX[d], y2 = y + DY[d]; if (inMap(x2, y2) && tt[y2 * N + x2] !== ROAD && tt[y2 * N + x2] !== RAIL) return d; } return -1; };
    /* the nearest road tile that has open ground beside it */
    const snap = (x, y, mc) => { for (let R = 0; R < 40; R++) { let b = -1, bd = 1e9; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== R) continue; const x2 = x + dx, y2 = y + dy; if (x2 < 4 || y2 < 4 || x2 >= N - 4 || y2 >= N - 4 || !road(x2, y2) || cls[y2 * N + x2] < mc || edge(x2, y2) < 0) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; b = y2 * N + x2; } } if (b >= 0) return b; } return -1; };
    // named roads: the road's own tiles first, then the tiles beside them
    M.rnames = []; const rn = M.rn = new Uint8Array(N * N);
    for (const row of K.rn) if (M.rnames.length < 250) M.rnames.push(String(row[0]).slice(0, 26));
    for (const R of [1, 3]) K.rn.forEach((row, n) => { if (n >= 250) return; for (let k = 1; k + 1 < row.length; k += 2) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const x = row[k] + dx, y = row[k + 1] + dy; if (road(x, y) && !rn[y * N + x]) rn[y * N + x] = n + 1; } });
    const cw = snap(K.loc[0][1], K.loc[0][2], 2), cx = cw % N, cy = (cw / N) | 0;
    const bx = Math.floor((BIMAL.lon - K.lon) * K.mx / 10 + N / 2), by = Math.floor((K.lat - BIMAL.lat) * K.my / 10 + N / 2);
    M.poi.chowk = cw; M.poi.dhaba = snap(bx, by, 1);
    { const want = M.rnames.indexOf(BIMAL.road) + 1; let bd = 150; if (want) for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) { const x = bx + dx, y = by + dy; if (x > 4 && y > 4 && x < N - 5 && y < N - 5 && road(x, y) && rn[y * N + x] === want && edge(x, y) >= 0 && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; M.poi.dhaba = y * N + x; } } } const hx = M.poi.dhaba % N, hy = (M.poi.dhaba / N) | 0;
    // parks, and one pond for a dip
    let pond = false;
    for (const l of K.lm) if (l[1] === 5) { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = l[2] + dx, y = l[3] + dy, i = y * N + x; if (dx * dx + dy * dy > 18 || x < 1 || y < 1 || x >= N - 1 || y >= N - 1 || tt[i] === ROAD || tt[i] === RAIL) continue; tt[i] = GRASS; M.zn[i] = Z.park; }
      if (!pond) { let ok = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tt[(l[3] + dy) * N + l[2] + dx] !== GRASS) ok = false; if (ok) { pond = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (l[3] + dy) * N + l[2] + dx; tt[i] = WATER; M.zn[i] = Z.river; } } } }
    // job corners: spread over the home district, each as far from the others as it can be
    const cand = []; for (let y = hy - HOME; y <= hy + HOME; y++) for (let x = hx - HOME; x <= hx + HOME; x++) if (x > 4 && y > 4 && x < N - 5 && y < N - 5 && road(x, y) && (x - hx) * (x - hx) + (y - hy) * (y - hy) <= HOME * HOME && edge(x, y) >= 0) cand.push(y * N + x);
    const pick = [cw, M.poi.dhaba], md = (a, b) => Math.abs(a % N - b % N) + Math.abs(((a / N) | 0) - ((b / N) | 0));
    // the chowki sits just across the road from the paan shop, as in real life
    { let bi = -1, bv = 1e9; for (const i of cand) { const d = md(i, M.poi.dhaba); if (d >= 2 && d <= 5 && d < bv && edge(i % N, (i / N) | 0) !== edge(hx, hy)) { bv = d; bi = i; } } if (bi < 0) for (const i of cand) { const d = md(i, M.poi.dhaba); if (d >= 3 && d < bv) { bv = d; bi = i; } } M.poi.chowki = bi; pick.push(bi); }
    const order = ['station', 'wedding', 'garage', 'mela', 'cinema', 'pump', 'school', 'bazaar', 'ghat', 'park', 'colony', 'oldtown', 'bridge', 'fields'];
    for (const k of order) { let bi = cand[0], bv = -1; for (const i of cand) { let m = 1e9; for (const q of pick) { const d = md(i, q); if (d < m) m = d; } if (m > bv) { bv = m; bi = i; } } pick.push(bi); M.poi[k] = bi; }
    { let bi = cw, bv = -1; for (let i = 0; i < N * N; i++) if (tt[i] === ROAD && cls[i] >= 2 && md(i, cw) < 100 && edge(i % N, (i / N) | 0) >= 0) { const d = md(i, M.poi.cinema); if (d > bv) { bv = d; bi = i; } } M.poi.escape = bi; }
    M.gz = M.poi.garage;
    // the buildings that go with the corners; nothing else may take their plots
    const SPB = { station: 1, cinema: 2, school: 3, pump: 4, chowki: 5, garage: 6, dhaba: 7, wedding: 8 }, held = new Set();
    const plot = (c, sp, h) => { const x = c % N, y = (c / N) | 0, d = edge(x, y); if (d < 0) return -1; const j = (y + DY[d]) * N + x + DX[d]; if (held.has(j) || tt[j] === WATER) return -1; tt[j] = BLD; M.h[j] = h; M.sp[j] = sp; held.add(j); return j; };
    for (const k in SPB) plot(M.poi[k], SPB[k], k === 'cinema' ? 3 : k === 'pump' || k === 'wedding' ? 1 : 2);
    // real landmarks: places of worship and schools, as plain friendly buildings carrying their names
    for (const l of K.lm) { const nm = String(l[0]).slice(0, 30); if (l[1] !== 5) { const c = snap(l[2], l[3], 1); if (c < 0) continue; const j = plot(c, l[1] <= 4 ? 9 + l[1] : 0, l[1] === 6 ? 3 : 2); if (j < 0) continue; M.labels.push({ x: j % N, y: (j / N) | 0, name: nm, kind: l[1] }); } else M.labels.push({ x: l[2], y: l[3], name: nm, kind: 5 }); }
    M.locs = K.loc.map(l => ({ name: String(l[0]).slice(0, 26), x: l[1] | 0, y: l[2] | 0, k: l[3] | 0 }));
    // houses in the lanes, taller shop-houses on the main roads
    const front = new Uint8Array(N * N);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (tt[i] === ROAD) { const dc = (x - cx) * (x - cx) + (y - cy) * (y - cy); M.zn[i] = dc < 30 ? Z.chowk : cls[i] >= 2 ? (dc < 3600 ? Z.bazaar : Z.mixed) : Z.colony; continue; } let m = 0; for (let d = 0; d < 4; d++) { const j = (y + DY[d]) * N + x + DX[d]; if (tt[j] === ROAD && cls[j] > m) m = cls[j]; } front[i] = m; }
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, t = tt[i]; if (t === ROAD || t === RAIL || t === WATER || t === GRASS || held.has(i)) continue;
      const m = front[i], c = r(100);
      if (m >= 2) { if (c < 84) { tt[i] = BLD; M.h[i] = 2 + r(4); } M.zn[i] = Z.bazaar; }
      else if (m === 1) { if (c < 70) { tt[i] = BLD; M.h[i] = 1 + r(2); if (r(100) < 45) M.sp[i] = 9; } M.zn[i] = Z.colony; }
      else { let b = 0; for (let d = 0; d < 4; d++) if (front[(y + DY[d]) * N + x + DX[d]]) b++; if (b && c < 28) { tt[i] = BLD; M.h[i] = 1 + r(2); M.sp[i] = 9; M.zn[i] = Z.colony; } else { tt[i] = c > 86 ? GRASS : 0; M.zn[i] = Z.mixed; } }
    }
    for (const k of ['dhaba', 'mela', 'wedding', 'park', 'ghat', 'station']) { const c = M.poi[k], x0 = c % N, y0 = (c / N) | 0, z = k === 'dhaba' ? Z.dhaba : k === 'mela' ? Z.mela : k === 'wedding' ? Z.wedding : k === 'park' ? Z.park : k === 'ghat' ? Z.ghat : Z.station, R = k === 'mela' ? 4 : 2; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const i = (y0 + dy) * N + x0 + dx; if (inMap(x0 + dx, y0 + dy) && tt[i] !== BLD) M.zn[i] = z; } }
    // traffic lamps where big roads meet, well apart
    const sg = []; for (let y = 3; y < N - 3; y++) for (let x = 3; x < N - 3; x++) { const i = y * N + x; if (tt[i] !== ROAD || cls[i] < 2 || sg.length >= 14) continue; let n = 0, lane = 0; for (let d = 0; d < 4; d++) { const j = (y + DY[d]) * N + x + DX[d]; if (tt[j] === ROAD) { n++; if (cls[j] !== cls[i]) lane++; } } if (n === 4 && lane && sg.every(q => md(q, i) > 22) && r(3) === 0) { sg.push(i); M.sig[i] = 1; } }
    // Seth's cut-outs for the smash job at the mela corner, and ramps on open ground around the home district
    const mx = M.poi.mela % N, my = (M.poi.mela / N) | 0; let nc = 0, nr = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = mx + dx, y = my + dy; if (road(x, y) && nc < 16) { M.props.push({ k: nc % 4 === 3 ? PK.crate : PK.cutout, x: mid(x) + 4400 * (nc & 1 ? 1 : -1), y: mid(y) + 4400 * (nc & 2 ? 1 : -1), a: r(1024) }); nc++; } }
    for (let g = 0; g < 4000 && nr < 10; g++) { const x = cx - 70 + r(140), y = cy - 70 + r(140), i = y * N + x; if (x < 4 || y < 4 || x >= N - 4 || y >= N - 4 || (tt[i] !== 0 && tt[i] !== GRASS)) continue; let ok = true; for (let d = 0; d < 4; d++) if (tt[(y + DY[d]) * N + x + DX[d]] === BLD) ok = false; if (ok) { M.props.push({ k: PK.ramp, x: mid(x), y: mid(y), a: r(4) * 256 }); nr++; } }
    return true;
  }

  function finish(M, r) {
    const tt = M.t, isRoad = i => tt[i] === ROAD, open = i => tt[i] !== BLD && tt[i] !== WATER;
    for (let i = 0; i < N * N; i++) { if (isRoad(i)) M.roads.push(i); if (tt[i] === BLD) M.col[i] = r(250); }
    // nearest road tile to every tile
    const near = M.near = new Int32Array(N * N).fill(-1), q = M.roads.slice(); for (const i of q) near[i] = i;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % N, y = (c / N) | 0; for (let d = 0; d < 4; d++) { const x2 = x + DX[d], y2 = y + DY[d], j = y2 * N + x2; if (inMap(x2, y2) && near[j] < 0) { near[j] = near[c]; q.push(j); } } }
    M.spawn = M.poi.dhaba;
    // where feet can reach from the start
    const walk = M.walk = new Uint8Array(N * N), w = [M.spawn]; walk[M.spawn] = 1;
    while (w.length) { const c = w.pop(), x = c % N, y = (c / N) | 0; for (let d = 0; d < 4; d++) { const x2 = x + DX[d], y2 = y + DY[d], j = y2 * N + x2; if (inMap(x2, y2) && !walk[j] && open(j)) { walk[j] = 1; w.push(j); } } }
    const P2 = (k, x, y, a) => M.props.push({ k, x: x | 0, y: y | 0, a: a | 0 });
    const taken = new Set(Object.values(M.poi)); taken.add(M.gz);
    // along the roads: stalls, crates, pots, lamps and carts stand at the edge, in front of buildings
    for (const i of M.roads) {
      const x = i % N, y = (i / N) | 0, z = M.zn[i];
      let nb = 0; for (let d = 0; d < 4; d++) if (inMap(x + DX[d], y + DY[d]) && isRoad((y + DY[d]) * N + x + DX[d])) nb++;
      if (nb > 2) continue;
      for (let d = 0; d < 4; d++) {
        const x2 = x + DX[d], y2 = y + DY[d]; if (!inMap(x2, y2)) continue; const j = y2 * N + x2, t2 = tt[j]; if (t2 === ROAD || t2 === WATER) continue;
        const along = (r(7) - 3) * 1100, ex = mid(x) + DX[d] * 4650 + (DX[d] ? 0 : along), ey = mid(y) + DY[d] * 4650 + (DY[d] ? 0 : along), face = (d * 256 + 512) & 1023, c = r(100);
        if (t2 === BLD) {
          if (z === Z.bazaar || z === Z.chowk) { if (c < 46) P2(PK.stall, ex, ey, face); else if (c < 62) P2(PK.crate, ex, ey, r(1024)); else if (c < 74) P2(PK.matka, ex, ey, 0); else if (c < 80) P2(PK.cart, ex, ey, face + 256); }
          else if (z === Z.old) { if (c < 14) P2(PK.stall, ex, ey, face); else if (c < 30) P2(PK.matka, ex, ey, 0); else if (c < 42) P2(PK.crate, ex, ey, r(1024)); else if (c < 50) P2(PK.bin, ex, ey, 0); }
          else if (z === Z.colony) { if (c < 4) P2(PK.crate, ex, ey, r(1024)); else if (c < 8) P2(PK.bin, ex, ey, 0); else if (c < 12) P2(PK.matka, ex, ey, 0); else if (c < 14) P2(PK.cart, ex, ey, face + 256); else if (c < 16) P2(PK.charpai, ex, ey, face); }
          else { if (c < 10) P2(PK.stall, ex, ey, face); else if (c < 20) P2(PK.crate, ex, ey, r(1024)); else if (c < 28) P2(PK.bin, ex, ey, 0); else if (c < 36) P2(PK.matka, ex, ey, 0); else if (c < 41) P2(PK.cart, ex, ey, face + 256); else if (c < 47) P2(PK.sign, ex, ey, face); }
        } else if (c < (z === Z.colony ? 7 : 20)) P2(PK.lamp, mid(x) + DX[d] * 4900 + (DX[d] ? 0 : along), mid(y) + DY[d] * 4900 + (DY[d] ? 0 : along), face);
        else if (c < 30 && (z === Z.park || z === Z.ghat || z === Z.station)) P2(PK.bench, mid(x) + DX[d] * 6200 + (DX[d] ? 0 : along), mid(y) + DY[d] * 6200 + (DY[d] ? 0 : along), face);
        else if (c < 36 && (z === Z.mela || z === Z.dhaba)) P2(z === Z.dhaba ? PK.charpai : PK.cone, mid(x) + DX[d] * 6600, mid(y) + DY[d] * 6600, face);
      }
      // parking: a quiet edge of a straight road
      if (nb === 2 && !taken.has(i) && r(100) < 9 && M.park.length < 1500) { const horiz = inMap(x + 1, y) && isRoad(i + 1) && x > 0 && isRoad(i - 1); const s = r(2) ? 1 : -1; M.park.push({ x: mid(x) + (horiz ? 0 : s * 3300), y: mid(y) + (horiz ? s * 3300 : 0), a: horiz ? (s > 0 ? 512 : 0) : (s > 0 ? 256 : 768), k: [0, 0, 1, 2, 3, 4][r(6)] }); }
    }
    // trees and odd things on open ground
    for (let i = 0; i < N * N; i++) {
      const t = tt[i], x = i % N, y = (i / N) | 0, z = M.zn[i]; if (t === ROAD || t === BLD || t === WATER || t === RAIL || i === M.gz) continue;
      const c = r(100), ox = mid(x) + (r(7) - 3) * 900, oy = mid(y) + (r(7) - 3) * 900;
      if (t === GRASS && c < 30) P2(PK.tree, ox, oy, r(1024)); else if (t === FIELD && c < 6) P2(PK.tree, ox, oy, r(1024)); else if (t === 0 && c < 4 && z !== Z.mela) P2(PK.tree, ox, oy, r(1024)); else if (t === PLAZA && c < 5) P2(PK.bench, ox, oy, r(4) * 256);
    }
    // samosa carts at the busy corners
    for (const k of ['station', 'bazaar', 'ghat', 'chowk', 'school', 'dhaba']) { const i = M.poi[k], x = i % N, y = (i / N) | 0; let d = 0; for (let e = 0; e < 4; e++) { const j = (y + DY[e]) * N + x + DX[e]; if (inMap(x + DX[e], y + DY[e]) && !isRoad(j)) { d = e; break; } } M.vend.push({ x: mid(x) + DX[d] * 4300, y: mid(y) + DY[d] * 4300, a: (d * 256 + 512) & 1023 }); }
    // nothing may stand on a job corner, a cart or the garage floor
    M.props = M.props.filter(p => { if (p.k === PK.ramp || p.k === PK.tower) return true; for (const v of M.vend) if (Math.abs(v.x - p.x) + Math.abs(v.y - p.y) < 2600) return false; return tileOf(p.y) * N + tileOf(p.x) !== M.gz; });
    M.parkc = Array.from({ length: 256 }, () => []); for (const s of M.park) M.parkc[(tileOf(s.y) >> 4) * 16 + (tileOf(s.x) >> 4)].push(s);
    M.pt = Array.from({ length: N * N }, () => null);
    M.props.forEach((p, n) => { const i = tileOf(p.y) * N + tileOf(p.x); (M.pt[i] || (M.pt[i] = [])).push(n); if (p.k === PK.cutout) M.cuts.push(n); });
    // thirty golden samosas: tucked into yards, parks, the ghat and the fields, wherever feet can reach
    const spots = []; for (let i = 0; i < N * N; i++) if (walk[i] && tt[i] !== ROAD && tt[i] !== RAIL && !M.pt[i]) spots.push(i);
    const used = new Set(); let guard = 0;
    while (M.sam.length < 30 && spots.length && guard++ < 4000) { const i = spots[r(spots.length)], cell = ((i % N) >> 5) + (((i / N) | 0) >> 5) * 8; if (used.has(i) || (used.has(-1 - cell) && guard < 2000)) continue; used.add(i); used.add(-1 - cell); M.sam.push({ x: mid(i % N), y: mid((i / N) | 0) }); }
    while (M.sam.length < 30) { const i = M.roads[r(M.roads.length)]; M.sam.push({ x: mid(i % N) + 3000, y: mid((i / N) | 0) + 3000 }); }
  }

  let MAP = null; const maps = new Map();
  const KD = (typeof module !== 'undefined' && module.exports) ? require('./kanpur-data.js') : window.KANPUR;
  function buildMap(seed) { const M = blankMap(seed); kanpur(M, KD, mrng(seed * 7919 + 13)); finish(M, mrng(seed * 31 + 7)); M.fields = new Map(); return M; }
  function useMap(M) { MAP = M; return M; }
  function town() { if (!maps.has(1)) maps.set(1, buildMap(1)); return maps.get(1); }

  /* distance along the roads from every road tile to one goal tile; worked out once for each goal and kept */
  function field(goal) {
    const M = MAP; goal = M.near[goal]; let f = M.fields.get(goal); if (f) return f;
    f = new Int16Array(N * N).fill(-1); const q = [goal]; f[goal] = 0;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % N, y = (c / N) | 0, d1 = f[c] + 1; for (let d = 0; d < 4; d++) { const x2 = x + DX[d], y2 = y + DY[d], j = y2 * N + x2; if (inMap(x2, y2) && f[j] < 0 && M.t[j] === ROAD) { f[j] = d1; q.push(j); } } }
    if (M.fields.size > 96) M.fields.delete(M.fields.keys().next().value);
    M.fields.set(goal, f); return f;
  }
  const solidT = (tx, ty) => tx < 0 || ty < 0 || tx >= N || ty >= N || MAP.t[ty * N + tx] === BLD;
  const typeAt = (x, y) => { const tx = tileOf(x), ty = tileOf(y); return inMap(tx, ty) ? MAP.t[ty * N + tx] : BLD; };
  const tidx = (x, y) => { const tx = tileOf(x), ty = tileOf(y); return (ty < 0 ? 0 : ty >= N ? N - 1 : ty) * N + (tx < 0 ? 0 : tx >= N ? N - 1 : tx); };
  /* can one spot see another? walks the line in 4 m steps */
  function los(ax, ay, bx, by) { const d = dist(bx - ax, by - ay), n = Math.floor(d / 4096) + 1; for (let k = 1; k < n; k++) { if (solidT(tileOf(ax + Math.floor((bx - ax) * k / n)), tileOf(ay + Math.floor((by - ay) * k / n)))) return false; } return true; }

  /* ---------- vehicles ---------- */
  /* 0 scooter, 1 auto, 2 car, 3 cycle, 4 tempo, 5 jeep */
  const VT = [
    { r: 820, max: 17 * V1, acc: 32, turn: 11, mass: 2 }, { r: 1150, max: 13 * V1, acc: 21, turn: 10, mass: 4 }, { r: 1350, max: 21 * V1, acc: 28, turn: 8, mass: 7 },
    { r: 700, max: 7 * V1, acc: 12, turn: 12, mass: 1 }, { r: 1500, max: 12 * V1, acc: 17, turn: 7, mass: 9 }, { r: 1400, max: 19 * V1, acc: 30, turn: 8, mass: 8 }];
  const HEAT = [1, 40, 90, 150, 220];                    // heat points at which each lamp lights
  const level = h => { let l = 0; while (l < 5 && h >= HEAT[l]) l++; return l; };

  /* ---------- jobs ---------- */
  const F = { VEH: 1, STOP: 2, CARE: 4, RIVAL: 8, BAND: 16, AIR: 32, FOOT: 64, RAND: 128 };
  const JOBS = {
    1: { ty: 1, veh: 0, from: 'dhaba', pts: ['chowk', 'bazaar', 'dhaba'], time: 120, f: F.VEH, pay: 60 },
    2: { ty: 1, veh: 0, from: 'dhaba', pts: ['colony', 'park'], time: 60, bonus: 30, f: F.STOP, pay: 90 },
    3: { ty: 2, veh: 1, from: 'station', need: 3, time: 220, pay: 80 },
    4: { ty: 1, veh: 2, from: 'garage', pts: ['wedding'], time: 130, f: F.VEH | F.CARE | F.STOP, pay: 120 },
    5: { ty: 5, veh: -1, from: 'fields', runner: 4, need: 3, time: 150, pay: 100 },
    6: { ty: 1, veh: -1, from: 'chowki', n: 2, time: 200, f: F.BAND | F.RAND, pay: 140 },
    7: { ty: 1, veh: 0, from: 'pump', pts: ['colony', 'bridge', 'pump'], time: 240, f: F.VEH | F.RIVAL, pay: 180 },
    8: { ty: 3, veh: 2, from: 'chowk', goal: 1200, time: 75, pay: 160 },
    9: { ty: 4, veh: 4, from: 'mela', goal: 300, time: 60, pay: 200 },
    10: { ty: 6, veh: 2, from: 'cinema', need: 5, time: 170, pay: 500 },
    11: { ty: 2, veh: -1, need: 99, time: 180, pay: 0 },
    12: { ty: 1, veh: -1, n: 4, time: 70, bonus: 30, f: F.STOP | F.RAND, pay: 70 },
    13: { ty: 1, veh: -1, n: 3, time: 150, f: F.FOOT | F.STOP | F.RAND, pay: 60 },
    14: { ty: 1, veh: -1, n: 4, time: 150, f: F.FOOT | F.AIR | F.RAND, pay: 70 },
    15: { ty: 5, veh: -1, runner: 5, need: 2, time: 110, pay: 90 },
    16: { ty: 4, veh: -1, goal: 0, time: 60, pay: 0 },
    17: { ty: 3, veh: -1, goal: 0, time: 60, pay: 0 }
  };

  /* ---------- a new game ---------- */
  function rnd(S, n) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % n; }
  const freeV = () => ({ k: -1, x: 0, y: 0, z: 0, vz: 0, a: 0, vx: 0, vy: 0, hp: 100, dr: -1, tx: 0, ty: 0, d: 0, pn: 0, keep: 0, stun: 0, horn: 0, st: 0, sp: 0, tg: -1, wt: 0, fw: 0, lt: 0, tb: 0, df: 0, g: 0 });
  const freeP = () => ({ k: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, st: 0, tm: 0, tx: 0, ty: 0, d: 0, s: 1, lk: 0, tg: -1, keep: 0, lx: 0, ly: 0, by: -1, mv: 0 });
  const freeJ = () => ({ k: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tm: 0, o: 0 });
  /* o: { seed, mode (0 alone, 1 together, 2 race, 3 chor-sipahi, 4 most fares), cash, snack, crk, up } */
  function newGame(o) {
    o = o || {}; const M = MAP, seed = (o.seed | 0) || 1, mode = o.mode | 0;
    const S = { t: 0, rs: seed ^ 0x5bd1e995, mode, np: mode ? 2 : 1, p: [], v: [], q: [], j: [], pr: {}, sam: [0, 0], m: { k: 0 }, vs: null, ev: [] };
    const sx = mid(M.spawn % N), sy = mid((M.spawn / N) | 0);
    for (let i = 0; i < S.np; i++) S.p.push({ x: sx + (i ? 2500 : -2500), y: sy + 3000, z: 0, vx: 0, vy: 0, vz: 0, a: 256, st: 0, tm: 0, v: -1, heat: 0, hide: 0, seen: 0, cash: o.cash | 0, snack: o.snack | 0, crk: o.crk == null ? 3 : o.crk | 0, up: o.up | 0,
      ck: 0, ci: 0, ca: 0, sm: 0, mv: 0, pc: 0, la: 0, lg: 0, lc: 0, bst: 300, slo: 300, dr: 0, dm: 0, dq: 0, air: 0, ox: sx, oy: sy, fs: 0, ft: 0, fc: 100, fn: 0, fd: 0, wr: 0, rl: 0, lx: 0, ly: 0, cp: 0, sc: 0, kd: 0 });
    for (let i = 0; i < NV; i++) S.v.push(freeV());
    for (let i = 0; i < NP; i++) S.q.push(freeP());
    for (let i = 0; i < NJ; i++) S.j.push(freeJ());
    if (mode >= 2) {
      const vs = S.vs = { k: mode, tm: 0, r: 0, it: 0, res: 0, go: 180, pts: [], sv: [0, 0], hs: mode === 3 ? 300 : 0 }; if (mode === 3) vs.it = 1;
      if (mode === 2) { let c = M.spawn; for (let k = 0; k < 8; k++) { c = farTile(S, c, 9, 20); vs.pts.push(c); } vs.tm = 240 * 60; for (let i = 0; i < 2; i++) seat(S, i, spawnV(S, 0, S.p[i].x, S.p[i].y + 2000, 256, -1, 1)); }
      else if (mode === 3) { vs.tm = 75 * 60; }
      else { vs.tm = 180 * 60; for (let i = 0; i < 2; i++) { seat(S, i, spawnV(S, 1, S.p[i].x, S.p[i].y + 2000, 256, -1, 1)); nextFare(S, i); } }
    }
    return S;
  }

  /* a road tile between lo and hi tiles away (by road) from tile c */
  function farTile(S, c, lo, hi) {
    const M = MAP, f = field(c); let best = M.near[c];
    const cx = c % N, cy = (c / N) | 0;
    for (let k = 0; k < 48; k++) { const x = cx + rnd(S, hi * 2 + 1) - hi, y = cy + rnd(S, hi * 2 + 1) - hi; if (x < 3 || y < 3 || x >= N - 3 || y >= N - 3) continue; const i = y * N + x; if (M.t[i] !== ROAD) continue; const d = f[i]; if (d >= lo && d <= hi) return i; if (d > f[best] && d <= hi) best = i; }
    return best;
  }
  function spawnV(S, k, x, y, a, dr, keep) {
    for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0) { Object.assign(v, freeV(), { k, x, y, a: (a & 1023) << 4, dr, keep: keep | 0, pn: rnd(S, 6), tx: tileOf(x), ty: tileOf(y), d: ((a + 128) >> 8) & 3 }); return i; } }
    // no room: take the place of a far-off passing vehicle
    for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.dr === 2 && !v.keep) { Object.assign(v, freeV(), { k, x, y, a: (a & 1023) << 4, dr, keep: keep | 0, pn: rnd(S, 6), tx: tileOf(x), ty: tileOf(y), d: ((a + 128) >> 8) & 3 }); return i; } }
    return -1;
  }
  function spawnP(S, k, x, y, keep) {
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k < 0 || (pass && !q.keep && (q.k === 0 || q.k === 3) && q.st === 0)) { Object.assign(q, freeP(), { k, x, y, keep: keep | 0, lk: rnd(S, 4096), tx: tileOf(x), ty: tileOf(y), d: rnd(S, 4), s: rnd(S, 2) ? 1 : -1 }); return i; } }
    return -1;
  }
  function seat(S, pi, vi) { if (vi < 0) return; const p = S.p[pi], v = S.v[vi]; p.v = vi; v.dr = pi; v.stun = 0; p.x = v.x; p.y = v.y; }
  function nextFare(S, pi) { const p = S.p[pi]; p.fs = 1; p.ft = farTile(S, tidx(p.x, p.y), 5, 12); p.fc = 100; }

  const api = { N, P, T, V1, NV, NP, NJ, SIN, COS, atan2i, dist, tileOf, mid, ROAD, BLD, WATER, GRASS, FIELD, PLAZA, RAIL, Z, PK, PR, PSOLID, ROLES, VT, HEAT, level, F, JOBS,
    buildMap, useMap, town, BIMAL, field, los, typeAt, tidx, newGame, farTile, spawnV, spawnP, seat, nextFare, rnd, get map() { return MAP; } };
  api._int = { DX, DY, adiff, solidT, freeV, freeP, freeJ, PPTS, inMap };
  if (typeof window !== 'undefined') window.MM = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
