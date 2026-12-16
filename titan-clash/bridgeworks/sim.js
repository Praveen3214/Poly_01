/* Bridgeworks: the rules. A rhombus of n×n hexes; side 0 (copper) joins column 0 to column n-1,
   side 1 (teal) joins row 0 to row n-1. Whole numbers only, so two phones always agree (see ../common/duel.js).
   Cells hold 0 (empty), 1 (copper) or 2 (teal). Cell index = row * n + column.
   Input per player: 0 nothing, 1..n² place on cell (input-1), n²+1 take over the first piling. */
(function () {
  'use strict';
  const READY = 130;                      // ticks before the first move (shows who starts)
  const CLOCK = { 7: 75 * 60, 9: 120 * 60 }; // each player's time bank, in ticks
  const SIZES = [7, 9];
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];
  const NB = {};
  function neighbors(n) {
    if (NB[n]) return NB[n];
    const out = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const a = [];
      for (const d of DIRS) { const rr = r + d[0], cc = c + d[1]; if (rr >= 0 && cc >= 0 && rr < n && cc < n) a.push(rr * n + cc); }
      out.push(a);
    }
    return NB[n] = out;
  }
  const onEdge = (n, p, e, i) => p === 0 ? (i % n) === (e ? n - 1 : 0) : ((i / n) | 0) === (e ? n - 1 : 0);

  /* the shortest chain of side p's pilings joining its two banks, or null */
  function winLine(cells, n, p) {
    const N = n * n, nb = neighbors(n), v = p + 1, prev = new Array(N).fill(-2), q = [];
    for (let i = 0; i < N; i++) if (cells[i] === v && onEdge(n, p, 0, i)) { prev[i] = -1; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      if (onEdge(n, p, 1, u)) { const line = []; for (let x = u; x >= 0; x = prev[x]) line.push(x); return line.reverse(); }
      for (const w of nb[u]) if (cells[w] === v && prev[w] === -2) { prev[w] = u; q.push(w); }
    }
    return null;
  }

  function newGame(seed, n, first) {
    n = SIZES.includes(n) ? n : 7;
    const cells = new Array(n * n).fill(0);
    return { seed: seed | 0, n, cells, turn: first ? 1 : 0, first: first ? 1 : 0, moves: 0, clock: [CLOCK[n], CLOCK[n]], canSwap: 0, ph: 'ready', pt: 0, win: -1, why: '', line: [], last: -1, ev: [] };
  }

  function finish(S, w, why) { S.win = w; S.why = why; S.ph = 'over'; S.pt = 0; S.canSwap = 0; S.ev.push({ t: 'end', i: w }); }

  function step(S, inp) {
    S.ev = [];
    if (S.ph === 'ready') { if (++S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go', i: S.turn }); } return S; }
    if (S.ph !== 'play') { S.pt++; return S; }
    S.pt++;
    const p = S.turn, n = S.n, N = n * n, m = inp[p] | 0;
    if (m >= 1 && m <= N && S.cells[m - 1] === 0) {
      const c = m - 1;
      S.cells[c] = p + 1; S.last = c; S.moves++; S.canSwap = S.moves === 1 ? 1 : 0; S.turn = 1 - p;
      S.ev.push({ t: 'put' + p, i: c });
      const line = winLine(S.cells, n, p);
      if (line) { S.line = line; finish(S, p, 'chain'); }
      return S;
    }
    if (m === N + 1 && S.canSwap && S.last >= 0) {
      // take over: their piling at (r, c) becomes mine at the mirrored hex (c, r)
      const c = S.last, r0 = (c / n) | 0, c0 = c % n, d = c0 * n + r0;
      S.cells[c] = 0; S.cells[d] = p + 1; S.last = d; S.moves++; S.canSwap = 0; S.turn = 1 - p;
      S.ev.push({ t: 'swap' + p, i: d });
      return S;
    }
    if (--S.clock[p] <= 0) { S.clock[p] = 0; finish(S, 1 - p, 'time'); }
    return S;
  }

  const API = { READY, CLOCK, SIZES, neighbors, onEdge, winLine, newGame, step };
  if (typeof window !== 'undefined') window.BWS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
