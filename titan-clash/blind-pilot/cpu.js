/* Blind Pilot: the two computer partners.
   nav()   - the computer navigator. It knows the whole cave, lights the way with beacons and opens gates.
   pilot() - the computer pilot. It plays fair: it only uses squares it has seen in the light, and heads for the newest beacon.
   Both return this tick's input, exactly as a player's phone would. */
(function () {
  'use strict';
  const S0 = typeof window !== 'undefined' ? window.BPS : require('./sim.js');
  const { W, H, U, R, MR, DR, GMAX, LAMP, BEAM } = S0;
  const ctr = c => [(c % W) * U + U / 2, ((c / W) | 0) * U + U / 2];
  const rnd = mem => { let x = mem.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; mem.rs = x | 0; return (x >>> 0) / 4294967296; };
  // is the straight line from a to b free for a circle of this size?
  function clearLine(solid, ax, ay, bx, by, rad) {
    const dx = bx - ax, dy = by - ay, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (U / 4)));
    for (let i = 1; i <= n; i++) if (S0.touches(solid, Math.round(ax + dx * i / n), Math.round(ay + dy * i / n), rad)) return false;
    return true;
  }
  const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return Math.hypot(px - ax - dx * t, py - ay - dy * t); };

  /* ---------- the navigator ---------- */
  // cheapest way to the exit from every square: keeps off mines and prefers room
  function field(S, C) {
    const N = W * H, cost = new Int32Array(N), dist = new Int32Array(N).fill(1e9), next = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    for (let c = 0; c < N; c++) { if (C.g[c]) continue; let w = 0; if (C.g[c - 1]) w++; if (C.g[c + 1]) w++; if (C.g[c - W]) w++; if (C.g[c + W]) w++; cost[c] = 10 + w * 3; }
    C.mines.forEach((m, i) => { if (!S.m[i]) return; const x = m.c % W, y = (m.c / W) | 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const c = (y + j) * W + x + k; if (!C.g[c]) cost[c] += (j || k) ? 30 : 400; } });
    for (const d of C.drift) for (let k = 0; k < d.n; k++) cost[(d.cy + d.dy * k) * W + d.cx + d.dx * k] += 12;
    dist[C.exit.c] = 0;
    for (;;) {
      let b = -1, bd = 1e9; for (let c = 0; c < N; c++) if (!done[c] && dist[c] < bd) { bd = dist[c]; b = c; }
      if (b < 0) break; done[b] = 1;
      for (const m of [b - W, b + W, b - 1, b + 1]) { if (m < 0 || m >= N || C.g[m] || done[m]) continue; const nd = bd + cost[m]; if (nd < dist[m]) { dist[m] = nd; next[m] = b; } }
    }
    return next;
  }
  function nav(S, mem) {
    if (S.ph === 'over') return 0;
    const C = S0.cave(S.seed, S.diff);
    if (mem.key !== C.key) { mem.key = C.key; mem.seq = 0; mem.cell = -1; mem.hold = 0; mem.tk = 0; mem.mk = ''; mem.age = 0; }
    mem.tk++; mem.age++;
    if (mem.cell >= 0 && S.nseq === mem.seq) mem.cell = -1;
    if (mem.tk % 8 === 1) {
      const mk = S.m.join(''); if (mk !== mem.mk) { mem.mk = mk; mem.next = field(S, C); }
      const solid = (cx, cy) => S0.solidAt(S, C, cx, cy);
      const cc = Math.floor(S.y / U) * W + Math.floor(S.x / U), path = [cc];
      for (let c = mem.next[cc], n = 0; c >= 0 && n < 8; c = mem.next[c], n++) path.push(c);
      // gates: hold the next one open as the craft comes up to it, and while it is in the doorway
      mem.hold = 0;
      for (let k = 0; k < C.gates.length; k++) {
        const q = C.gates[k], ahead = path.some(c => C.gateAt[c] === k), d = Math.hypot(S.x - q.cx, S.y - q.cy);
        if ((ahead && d < 4.3 * U) || d < 1.3 * U) { mem.hold = k + 1; break; }
      }
      // a beacon as far along the way as the craft could fly in a straight line
      if (mem.cell < 0) {
        const newest = S.b.length ? S.b.reduce((a, b) => b.n > a.n ? b : a) : null;
        let want = !newest || mem.age > 300;
        if (newest) { const [bx, by] = ctr(newest.c), d = Math.hypot(S.x - bx, S.y - by); const [ox, oy] = ctr(cc); if (d < 1.5 * U || d > 7 * U || !clearLine(solid, ox, oy, bx, by, R + 100)) want = true; }
        if (want) {
          let pickI = 0;
          const [ox, oy] = ctr(cc);   // judged from the middle of the craft's square, so a craft hugging a wall is not "boxed in"
          for (let i = 1; i < path.length && i <= 6; i++) { const [px, py] = ctr(path[i]); if (!clearLine(solid, ox, oy, px, py, R + 100)) break; if (C.gateAt[path[i]] < 0) pickI = i; }
          if (!pickI) pickI = Math.min(2, path.length - 1);   // nothing in a straight line: light the next square or two anyway
          for (; pickI >= 1; pickI--) {
            const c = path[pickI]; if (C.gateAt[c] >= 0 || solid(c % W, (c / W) | 0)) continue;
            // never past a closed gate
            let shut = false; for (let i = 1; i < pickI; i++) if (solid(path[i] % W, (path[i] / W) | 0)) shut = true;
            if (shut) continue;
            // already the newest light: nothing to do. An older light there: take it away now and put it back fresh next time.
            if (newest && newest.c === c) break;
            mem.cell = c; mem.seq = (mem.seq % 7) + 1; mem.age = 0; break;
          }
        }
      }
    }
    return S0.encNav(mem.hold, mem.seq, mem.cell);
  }

  /* ---------- the pilot ---------- */
  const HW = W * 2 + 1, HH = H * 2 + 1;   // a finer grid of half squares to steer on
  function pilot(S, mem) {
    if (S.ph !== 'play') { return 0; }
    const C = S0.cave(S.seed, S.diff);
    if (mem.key !== C.key) { mem.key = C.key; mem.seen = new Uint8Array(W * H); mem.mine = C.mines.map(() => 0); mem.lane = C.drift.map(() => 0); mem.tk = 0; mem.out = 0; mem.rs = (S.seed ^ 0x5bd1e995) | 0 || 9; mem.val = new Int8Array(HW * HH); mem.ver = ''; mem.cost = new Int32Array(HW * HH); mem.par = new Int32Array(HW * HH); }
    mem.tk++;
    if (mem.tk % 6 !== 1) return mem.out;
    // look around
    const look = (x, y, rad) => { const x0 = Math.max(0, Math.floor((x - rad) / U)), x1 = Math.min(W - 1, Math.floor((x + rad) / U)), y0 = Math.max(0, Math.floor((y - rad) / U)), y1 = Math.min(H - 1, Math.floor((y + rad) / U)); for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (S0.near(cx * U + U / 2, cy * U + U / 2, x, y, rad)) mem.seen[cy * W + cx] = 1; };
    look(S.x, S.y, LAMP); for (const b of S.b) { const [bx, by] = ctr(b.c); look(bx, by, BEAM); }
    C.mines.forEach((m, i) => { if (!S.m[i]) mem.mine[i] = 0; else if (S0.lit(S, m.x, m.y)) mem.mine[i] = 1; });
    C.drift.forEach((d, i) => { if (!mem.lane[i]) { const p = S0.drifterAt(d, S.t); if (S0.lit(S, p.x, p.y)) mem.lane[i] = 1; } });   // a drifter seen once: its track is remembered
    const lanes = C.drift.filter((d, i) => mem.lane[i]), laneD = (x, y) => { let m = 1e9; for (const d of lanes) m = Math.min(m, segDist(x, y, d.ax, d.ay, d.ax + d.dx * d.L, d.ay + d.dy * d.L)); return m; };
    const gateOpen = C.gates.map((q, k) => S.go[k] >= GMAX && S0.lit(S, q.cx, q.cy));
    const known = (cx, cy) => { if (cx < 0 || cy < 0 || cx >= W || cy >= H) return true; const c = cy * W + cx; if (!mem.seen[c] || C.g[c]) return true; const k = C.gateAt[c]; return k >= 0 && !gateOpen[k]; };
    const brake = () => { const sp = Math.hypot(S.vx, S.vy); return sp < 60 ? 0 : ((Math.round(Math.atan2(-S.vy, -S.vx) / (Math.PI / 8)) + 16) & 15) + 1; };
    const newest = S.b.length ? S.b.reduce((a, b) => b.n > a.n ? b : a) : null;
    if (!newest) return (mem.out = brake());
    const [tx, ty] = ctr(newest.c);
    if (Math.hypot(S.x - tx, S.y - ty) < 0.4 * U) return (mem.out = brake());
    // which half-square points can the craft sit on, and how roomy is each
    let seenN = 0; for (let i = 0; i < W * H; i++) seenN += mem.seen[i];
    const ver = seenN + '|' + gateOpen.join('') + '|' + mem.mine.join('') + '|' + mem.lane.join('');
    if (ver !== mem.ver) { mem.ver = ver; mem.val.fill(0); }
    const mines = []; C.mines.forEach((m, i) => { if (mem.mine[i]) mines.push(m); });
    const valid = n => {   // 0 unknown, -1 blocked, else step cost
      let v = mem.val[n]; if (v) return v;
      const x = (n % HW) * (U / 2), y = ((n / HW) | 0) * (U / 2);
      if (S0.touches(known, x, y, R + 300) || mines.some(m => S0.near(x, y, m.x, m.y, R + MR + 500))) v = -1;
      else { v = S0.touches(known, x, y, R + 1700) ? (S0.touches(known, x, y, R + 800) ? 30 : 16) : 10; if (lanes.length && laneD(x, y) < R + DR + 300) v += 70; }   // keep off a drifter's track where there is another way
      return (mem.val[n] = v);
    };
    // cheapest way over the known ground, starting from the point nearest the craft
    const sx = Math.round(S.x / (U / 2)), sy = Math.round(S.y / (U / 2));
    let start = -1, sd = 1e18;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = sx + i, y = sy + j; if (x < 0 || y < 0 || x >= HW || y >= HH) continue; const n = y * HW + x; if (valid(n) < 0) continue; const d = Math.hypot(x * U / 2 - S.x, y * U / 2 - S.y); if (d < sd) { sd = d; start = n; } }
    if (start < 0) return (mem.out = brake());
    const goalN = Math.round(ty / (U / 2)) * HW + Math.round(tx / (U / 2));
    const cost = mem.cost, par = mem.par; cost.fill(1e9); cost[start] = 0; par[start] = -1;
    const heap = [[0, start]]; let best = start, bestD = Math.hypot(S.x - tx, S.y - ty), found = false;
    while (heap.length) {
      // a small binary heap
      const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r2 = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r2 < heap.length && heap[r2][0] < heap[m][0]) m = r2; if (m === i) break; const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } }
      const [d0, n] = top; if (d0 > cost[n]) continue;
      if (n === goalN) { found = true; best = n; break; }
      const x = n % HW, y = (n / HW) | 0, dg = Math.hypot(x * U / 2 - tx, y * U / 2 - ty);
      if (dg < bestD - 1) { bestD = dg; best = n; }
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + i, ny = y + j; if (nx < 0 || ny < 0 || nx >= HW || ny >= HH) continue;
        const m = ny * HW + nx, v = valid(m); if (v < 0) continue;
        const nd = d0 + v; if (nd < cost[m]) { cost[m] = nd; par[m] = n; heap.push([nd, m]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } }
      }
    }
    if (!found && best === start) return (mem.out = brake());
    const path = []; for (let n = best; n >= 0; n = par[n]) path.push(n); path.reverse();
    // aim at the furthest point of the way that can be reached in a straight line
    let ai = Math.min(1, path.length - 1);
    for (let i = 2; i < path.length && i <= 12; i++) { const x = (path[i] % HW) * (U / 2), y = ((path[i] / HW) | 0) * (U / 2); if (!clearLine(known, S.x, S.y, x, y, R + 250) || mines.some(m => segDist(m.x, m.y, S.x, S.y, x, y) < R + MR + 450)) break; if (lanes.length) { let cut = false; for (let k = 1; k <= 8 && !cut; k++) { const fx = S.x + (x - S.x) * k / 8, fy = S.y + (y - S.y) * k / 8; if (laneD(fx, fy) < R + DR + 300 && laneD(x, y) >= R + DR + 300) cut = true; } if (cut) break; } ai = i; }
    const axp = (path[ai] % HW) * (U / 2), ayp = ((path[ai] / HW) | 0) * (U / 2), dA = Math.hypot(axp - S.x, ayp - S.y), end = ai === path.length - 1;
    let v = dA > 2.6 * U ? 225 : 105 + dA * 0.0105;
    if (end) v = Math.min(v, 35 + dA * 0.045);
    // a drifter in the light, close and in the way: hold back
    for (let i = 0; i < C.drift.length; i++) { const p = S0.drifterAt(C.drift[i], S.t); if (!S0.lit(S, p.x, p.y)) continue; const d = Math.hypot(p.x - S.x, p.y - S.y); if (d < 2.8 * U && segDist(p.x, p.y, S.x, S.y, axp, ayp) < R + DR + 0.22 * U) v = d < 0.95 * U ? -1 : 0; }
    let out;
    if (v <= 0 && v !== -1) out = brake();
    else {
      let ex, ey;
      if (v === -1) { const p = C.drift.map(d => S0.drifterAt(d, S.t)).reduce((a, b) => Math.hypot(b.x - S.x, b.y - S.y) < Math.hypot(a.x - S.x, a.y - S.y) ? b : a); ex = (S.x - p.x); ey = (S.y - p.y); const l = Math.hypot(ex, ey) || 1; ex = ex / l * 120 - S.vx; ey = ey / l * 120 - S.vy; }
      else { ex = (axp - S.x) / (dA || 1) * v - S.vx; ey = (ayp - S.y) / (dA || 1) * v - S.vy; }
      out = Math.hypot(ex, ey) < 22 ? 0 : ((Math.round(Math.atan2(ey, ex) / (Math.PI / 8)) + 16) & 15) + 1;
      if (out && rnd(mem) < (mem.clumsy == null ? 0.06 : mem.clumsy)) out = ((out - 1 + (rnd(mem) < 0.5 ? 1 : 15)) & 15) + 1;
    }
    return (mem.out = out);
  }

  const API = { nav, pilot, field, clearLine };
  if (typeof window !== 'undefined') window.BPC = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
