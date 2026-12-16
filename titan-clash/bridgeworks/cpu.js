/* Bridgeworks: the computer players. Only ever runs on one phone, so it may use the clock and random numbers.
   Level 0 looks one move ahead and is careless; level 1 looks two moves ahead with a "pilings still needed" count
   (two-way links count as joined); level 2 looks deeper and checks its best ideas with many fast play-throughs. */
(function () {
  'use strict';
  const INF = 999, WIN = 100000;
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];
  const TB = {};
  function tables(n) {
    if (TB[n]) return TB[n];
    const N = n * n, nb = [], br = [], carr = [], id = (r, c) => r * n + c;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const a = []; for (const d of DIRS) { const rr = r + d[0], cc = c + d[1]; if (rr >= 0 && cc >= 0 && rr < n && cc < n) a.push(id(rr, cc)); }
      nb.push(a); br.push([]); carr.push([]);
    }
    // two-way links ("bridges"): two hexes that share exactly two neighbours
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      if (nb[i].includes(j)) continue;
      const com = nb[i].filter(x => nb[j].includes(x));
      if (com.length === 2) { br[i].push([j, com[0], com[1]]); br[j].push([i, com[0], com[1]]); carr[com[0]].push([i, j, com[1]]); carr[com[1]].push([i, j, com[0]]); }
    }
    // banks: edge[p][e] = hexes on that bank; et[p][e] = [hex, a, b]: a hex one step in that reaches the bank two ways
    const edge = [[[], []], [[], []]], et = [[[], []], [[], []]], ecarr = [[], []];
    for (let k = 0; k < n; k++) { edge[0][0].push(id(k, 0)); edge[0][1].push(id(k, n - 1)); edge[1][0].push(id(0, k)); edge[1][1].push(id(n - 1, k)); }
    for (let k = 0; k < n - 1; k++) {
      et[0][0].push([id(k, 1), id(k, 0), id(k + 1, 0)]);
      et[0][1].push([id(k + 1, n - 2), id(k + 1, n - 1), id(k, n - 1)]);
      et[1][0].push([id(1, k), id(0, k), id(0, k + 1)]);
      et[1][1].push([id(n - 2, k + 1), id(n - 1, k + 1), id(n - 1, k)]);
    }
    for (let p = 0; p < 2; p++) { for (let i = 0; i < N; i++) ecarr[p].push([]); for (let e = 0; e < 2; e++) for (const [c, a, b] of et[p][e]) { ecarr[p][a].push([c, b]); ecarr[p][b].push([c, a]); } }
    const ring = new Int8Array(N); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) ring[id(r, c)] = Math.min(r, c, n - 1 - r, n - 1 - c);
    return TB[n] = { n, N, nb, br, carr, edge, et, ecarr, ring, dq: new Int16Array(40 * N), done: new Uint8Array(N),
      d: [[new Int16Array(N), new Int16Array(N)], [new Int16Array(N), new Int16Array(N)]], b: new Int8Array(N), stack: new Int16Array(N), mark: new Uint8Array(N) };
  }

  /* pilings side p still needs to reach each hex from bank e (0-1 shortest paths; links count as joined) */
  function dist(t, b, p, e, d) {
    const own = p + 1, opp = 2 - p, dq = t.dq, done = t.done, nb = t.nb, br = t.br; let head = 20 * t.N, tail = head;
    d.fill(INF); done.fill(0);
    for (const i of t.edge[p][e]) { const v = b[i]; if (v === opp) continue; if (v === own) { d[i] = 0; dq[--head] = i; } else { d[i] = 1; dq[tail++] = i; } }
    for (const [c, a, a2] of t.et[p][e]) { if (b[a] || b[a2] || b[c] === opp) continue; const w = b[c] === own ? 0 : 1; if (w < d[c]) { d[c] = w; if (w) dq[tail++] = c; else dq[--head] = c; } }
    while (head < tail) {
      const u = dq[head++]; if (done[u]) continue; done[u] = 1; const du = d[u], uo = b[u] === own, L = nb[u], B = br[u];
      for (let k = 0; k < L.length; k++) { const v = L[k], bv = b[v]; if (bv === opp || done[v]) continue; if (bv === own) { if (du < d[v]) { d[v] = du; dq[--head] = v; } } else if (du + 1 < d[v]) { d[v] = du + 1; dq[tail++] = v; } }
      for (let k = 0; k < B.length; k++) {
        const x = B[k], v = x[0], bv = b[v]; if (bv === opp || done[v] || b[x[1]] || b[x[2]]) continue;
        if (bv === own) { if (du < d[v]) { d[v] = du; dq[--head] = v; } } else if (uo && du + 1 < d[v]) { d[v] = du + 1; dq[tail++] = v; }
      }
    }
  }
  function endDist(t, b, p, e, d) {
    let m = INF; for (const i of t.edge[p][1 - e]) if (d[i] < m) m = d[i];
    for (const [c, a, a2] of t.et[p][1 - e]) if (!b[a] && !b[a2] && d[c] < m) m = d[c];
    return m;
  }
  /* is side p really joined bank to bank? */
  function joined(t, b, p) {
    const own = p + 1, st = t.stack, mk = t.mark; let sp = 0; mk.fill(0);
    for (const i of t.edge[p][0]) if (b[i] === own) { mk[i] = 1; st[sp++] = i; }
    const n = t.n;
    while (sp) { const u = st[--sp]; if (p === 0 ? u % n === n - 1 : u >= t.N - n) return true; const L = t.nb[u]; for (let k = 0; k < L.length; k++) { const v = L[k]; if (b[v] === own && !mk[v]) { mk[v] = 1; st[sp++] = v; } } }
    return false;
  }

  /* look at a position: needs[p] and the empty hexes that lie on a shortest way across for either side */
  function look(t, b, wantCand) {
    const D = [0, 0];
    for (let p = 0; p < 2; p++) { dist(t, b, p, 0, t.d[p][0]); D[p] = endDist(t, b, p, 0, t.d[p][0]); }
    if (!wantCand) return { D };
    const cand = [], on = [[], []];
    for (let p = 0; p < 2; p++) dist(t, b, p, 1, t.d[p][1]);
    for (let i = 0; i < t.N; i++) {
      if (b[i]) continue; let k = 0;
      for (let p = 0; p < 2; p++) if (D[p] < INF && t.d[p][0][i] + t.d[p][1][i] - 1 === D[p]) { k++; on[p].push(i); }
      if (k) cand.push([i, k]);
    }
    return { D, cand, on };
  }
  // value for side p when it is `mover`'s turn
  const score = (D, p, mover) => { if (D[p] === 0) return WIN / 2; if (D[1 - p] === 0) return -WIN / 2; return 32 * (D[1 - p] - D[p]) + (mover === p ? 14 : -14); };

  function negamax(t, b, p, depth, alpha, beta, K, st) {
    if (st) st.nodes++;
    if (depth === 0) { const L = look(t, b, false); return score(L.D, p, p); }
    const L = look(t, b, true), D = L.D;
    if (D[p] === 0) return WIN / 2 + depth; if (D[1 - p] === 0) return -WIN / 2 - depth;
    let cand = L.cand; if (!cand.length) { for (let i = 0; i < t.N; i++) if (!b[i]) cand.push([i, 0]); if (!cand.length) return 0; }
    cand.sort((x, y) => y[1] - x[1] || t.ring[y[0]] - t.ring[x[0]]); if (cand.length > K) cand.length = K;
    let best = -INF * WIN;
    for (const c of cand) {
      b[c[0]] = p + 1; const v = -negamax(t, b, 1 - p, depth - 1, -beta, -alpha, K, st); b[c[0]] = 0;
      if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) break;
    }
    return best;
  }

  /* ---------- fast play-throughs (level 2) ---------- */
  let rs = (Math.random() * 4294967296) >>> 0 || 1;
  const rnd = () => { rs ^= rs << 13; rs >>>= 0; rs ^= rs >>> 17; rs ^= rs << 5; rs >>>= 0; return rs; };
  function Tree(t, b0, p, moves) {
    const N = t.N, T = { t, b0: Int8Array.from(b0), p, n: [0], w: [0], pl: [p], mv: [moves || emptyList(b0, N)], ch: [null], an: [new Float32Array(N)], aw: [new Float32Array(N)], iters: 0, b: new Int8Array(N), order: new Int16Array(N), path: [] };
    T.ch[0] = new Int32Array(T.mv[0].length).fill(-1);
    return T;
  }
  const emptyList = (b, N) => { const a = []; for (let i = 0; i < N; i++) if (!b[i]) a.push(i); return Int16Array.from(a); };
  function iterate(T) {
    const t = T.t, N = t.N, b = T.b, path = T.path; b.set(T.b0); path.length = 0; path.push(0);
    let node = 0, pl = T.p, last = -1;
    for (;;) {
      const mv = T.mv[node], ch = T.ch[node]; if (!mv.length) break;
      const an = T.an[node], aw = T.aw[node]; let bi = -1, bv = -1;
      for (let k = 0; k < mv.length; k++) {
        const m = mv[k]; if (b[m]) continue; const c = ch[k], nc = c < 0 ? 0 : T.n[c], a = an[m]; let v;
        if (nc === 0) v = a > 0 ? aw[m] / a : 0.5; else { const q = T.w[c] / nc, beta = a / (a + nc + a * nc * 0.0025); v = a > 0 ? (1 - beta) * q + beta * aw[m] / a : q; }
        v += (rnd() & 1023) * 1e-6; if (v > bv) { bv = v; bi = k; }
      }
      if (bi < 0) break;
      const m = mv[bi]; b[m] = pl + 1; last = m; let c = ch[bi];
      if (c < 0) {
        c = T.n.length; ch[bi] = c; T.n.push(0); T.w.push(0); T.pl.push(1 - pl);
        const rest = []; for (let k = 0; k < mv.length; k++) if (!b[mv[k]]) rest.push(mv[k]);
        // below the root every empty hex may be played (the root may be narrowed to chosen hexes)
        if (node === 0 && mv.length < T.rootEmpty) { for (let i = 0; i < N; i++) if (!b[i] && !rest.includes(i)) rest.push(i); }
        T.mv.push(Int16Array.from(rest)); T.ch.push(null); T.an.push(null); T.aw.push(null);
        path.push(c); pl = 1 - pl; break;
      }
      if (!T.ch[c]) { T.ch[c] = new Int32Array(T.mv[c].length).fill(-1); T.an[c] = new Float32Array(N); T.aw[c] = new Float32Array(N); }
      path.push(c); node = c; pl = 1 - pl;
    }
    // play to the end: answer a poke into one of my links, otherwise a random empty hex
    const order = T.order; let cnt = 0; for (let i = 0; i < N; i++) if (!b[i]) order[cnt++] = i;
    for (let i = cnt - 1; i > 0; i--) { const j = rnd() % (i + 1), x = order[i]; order[i] = order[j]; order[j] = x; }
    let left = cnt, oi = 0;
    while (left > 0) {
      const me = pl + 1; let m = -1;
      if (last >= 0) {
        const C = t.carr[last]; for (let k = 0; k < C.length; k++) { const x = C[k]; if (b[x[0]] === me && b[x[1]] === me && !b[x[2]]) { m = x[2]; break; } }
        if (m < 0) { const E = t.ecarr[pl][last]; for (let k = 0; k < E.length; k++) { const x = E[k]; if (b[x[0]] === me && !b[x[1]]) { m = x[1]; break; } } }
      }
      if (m < 0) { while (b[order[oi]]) oi++; m = order[oi++]; }
      b[m] = me; last = m; left--; pl = 1 - pl;
    }
    const w0 = joined(t, b, 0) ? 0 : 1;
    for (let k = 0; k < path.length; k++) {
      const nd = path[k]; T.n[nd]++; if (T.pl[nd] !== w0) T.w[nd]++;      // w counts wins for the side that moved into the node
      const an = T.an[nd]; if (!an) continue; const aw = T.aw[nd], q = T.pl[nd], mv = T.mv[nd], won = q === w0 ? 1 : 0;
      for (let j = 0; j < mv.length; j++) { const m = mv[j]; if (b[m] === q + 1) { an[m]++; aw[m] += won; } }
    }
    T.iters++;
  }
  function treeBest(T) { const mv = T.mv[0], ch = T.ch[0]; let bi = 0, bn = -1; for (let k = 0; k < mv.length; k++) { const c = ch[k], n = c < 0 ? 0 : T.n[c]; if (n > bn) { bn = n; bi = k; } } return mv[bi]; }

  /* ---------- choosing a move ---------- */
  const LV = [
    { depth: 1, K: 99, noise: 48, blunder: 0.1 },
    { depth: 2, K: 14, noise: 6, blunder: 0 },
    { depth: 2, K: 12, noise: 0, blunder: 0, top: 6, ms: 800, iters: 40000 }
  ];
  function opening(t, lv) {
    const n = t.n, mid = (n - 1) >> 1;
    if (lv === 0) return (mid + ((Math.random() * 3) | 0) - 1) * n + mid + ((Math.random() * 3) | 0) - 1;   // the centre: strong, so worth taking over
    const fair = []; for (let k = 1; k < n - 1; k++) fair.push(k * n, k * n + n - 1, k, (n - 1) * n + k);
    return fair[(Math.random() * fair.length) | 0];
  }
  const takeOver = (t, cell, lv) => lv === 0 ? Math.random() < 0.25 : t.ring[cell] >= 1;

  /* think(S, side, level, opts) -> job; call job.step(ms) each frame until it returns an input (> 0).
     opts.iters fixes the number of play-throughs for level 2 (used by the test harness instead of a time budget). */
  function think(S, side, lv, opts) {
    opts = opts || {}; const t = tables(S.n), N = t.N, C = LV[lv], b = Int8Array.from(S.cells);
    let result = 0, stage = 0, cand = null, ci = 0, vals = [], T = null, t0 = 0, st = { nodes: 0 };
    if (S.moves === 0) result = opening(t, lv) + 1;
    else if (S.canSwap && S.last >= 0 && takeOver(t, S.last, lv)) result = N + 1;
    const job = { done: false, lv, st, step(ms) {
      if (result) { job.done = true; return result; }
      const end = performance.now() + (ms || 8);
      if (stage === 0) {
        if (C.blunder && Math.random() < C.blunder) { const e = emptyList(b, N); result = e[(Math.random() * e.length) | 0] + 1; return 0; }
        const L = look(t, b, true); cand = L.cand;
        if (C.depth === 1 || !cand.length) { cand = []; for (let i = 0; i < N; i++) if (!b[i]) cand.push([i, 0]); }
        cand.sort((x, y) => y[1] - x[1] || t.ring[y[0]] - t.ring[x[0]]); stage = 1; t0 = performance.now();
      }
      if (stage === 1) {
        while (ci < cand.length) {
          const m = cand[ci][0]; b[m] = side + 1; let v;
          if (joined(t, b, side)) v = WIN; else v = -negamax(t, b, 1 - side, C.depth - 1, -INF * WIN, INF * WIN, C.K, st);
          b[m] = 0; vals.push([m, v + (C.noise ? (Math.random() - 0.5) * 2 * C.noise : Math.random() * 0.5) + t.ring[m] * 0.6]); ci++;
          if (performance.now() > end) return 0;
        }
        vals.sort((x, y) => y[1] - x[1]);
        if (!C.top || vals[0][1] >= WIN / 4 || vals.length === 1) { result = vals[0][0] + 1; return 0; }
        // level 2: test the best few ideas with play-throughs
        const top = vals.slice(0, C.top).filter(v => v[1] > vals[0][1] - 70 && v[1] > -WIN / 4).map(v => v[0]);
        if (top.length < 2) { result = vals[0][0] + 1; return 0; }
        T = Tree(t, b, side, Int16Array.from(top)); T.rootEmpty = emptyList(b, N).length; stage = 2;
      }
      if (stage === 2) {
        const cap = opts.iters || C.iters;
        do { for (let k = 0; k < 32 && T.iters < cap; k++) iterate(T); } while (T.iters < cap && performance.now() < end);
        if (T.iters >= cap || (!opts.iters && performance.now() - t0 > C.ms)) { job.iters = T.iters; result = treeBest(T) + 1; }
      }
      return 0;
    } };
    return job;
  }
  /* run a job to the end at once (tests, the title-screen demo) */
  function pick(S, side, lv, opts) { const j = think(S, side, lv, opts); let m = 0, guard = 0; while (!(m = j.step(1e9)) && guard++ < 1e6); return m; }

  const API = { tables, look, dist, endDist, joined, negamax, think, pick, LV, Tree, iterate, treeBest };
  if (typeof window !== 'undefined') window.BWC = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
