/* Plumb Lines: puzzle helpers and the race rules. The race is deterministic integer maths (for rollback online play):
   each phone sends how far along it is and whether it has solved this round's puzzle; the first solve takes the round.
   Input per player: 0, or 1 + progress(0..100) + 128*solved + 256*(round & 31). */
(function (root) {
  'use strict';
  const READY = 180, GAP = 240, LIMIT = 300 * 60, WIN = 2;   // 3 s count-in, 4 s between rounds, 5 min per round, best of 3
  const mix = (a, b) => { let h = Math.imul(a ^ Math.imul(b + 1, 0x9E3779B1 | 0), 0x85EBCA6B | 0); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35 | 0); h ^= h >>> 16; return h; };

  // a puzzle string -> {n, ends: [[a,b]...], sol: [[cells of colour k in order]...]}
  function parse(str) {
    const n = Math.round(Math.sqrt(str.length)), N = n * n, ends = [], col = new Int8Array(N), sol = [];
    for (let c = 0; c < N; c++) { const ch = str[c], k = ch.toLowerCase().charCodeAt(0) - 97; col[c] = k; if (ch !== ch.toLowerCase()) (ends[k] = ends[k] || []).push(c); }
    const nb = c => { const x = c % n, y = (c / n) | 0, a = []; if (y > 0) a.push(c - n); if (x < n - 1) a.push(c + 1); if (y < n - 1) a.push(c + n); if (x > 0) a.push(c - 1); return a; };
    ends.forEach((e, k) => { const p = [e[0]]; let prev = -1, cur = e[0]; while (cur !== e[1]) { const nx = nb(cur).find(d => d !== prev && col[d] === k && !p.includes(d)); if (nx == null) break; prev = cur; cur = nx; p.push(cur); } sol[k] = p; });
    return { n, ends, sol };
  }
  // one of the eight turns and flips of a board, so race puzzles look fresh
  function turn(str, t) {
    const n = Math.round(Math.sqrt(str.length)), out = new Array(str.length);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let X = x, Y = y; if (t & 1) { const q = X; X = Y; Y = q; } if (t & 2) X = n - 1 - X; if (t & 4) Y = n - 1 - Y;
      out[Y * n + X] = str[y * n + x];
    }
    return out.join('');
  }

  /* ---------- the race ---------- */
  function newMatch(seed, n) { return { seed: seed | 0 || 1, n, t: 0, round: 0, ph: 'ready', pt: 0, score: [0, 0], prog: [0, 0], rw: -1, win: -1, ev: [] }; }
  function puzzle(S, pool) {
    const list = pool[S.n], base = (mix(S.seed, 7) >>> 0) % list.length;
    return turn(list[(base + S.round * 7) % list.length], (mix(S.seed, 100 + S.round) >>> 0) & 7);
  }
  const encode = (prog, solved, round) => 1 + Math.max(0, Math.min(100, prog | 0)) + (solved ? 128 : 0) + (round & 31) * 256;
  function step(S, inp) {
    S.ev = []; S.t++;
    if (S.ph === 'over') return;
    S.pt++;
    if (S.ph === 'ready') { if (S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go' }); } return; }
    if (S.ph === 'gap') {
      if (S.pt < GAP) return;
      if (Math.max(S.score[0], S.score[1]) >= WIN) { S.ph = 'over'; S.win = S.score[0] > S.score[1] ? 0 : 1; S.ev.push({ t: 'end', i: S.win }); return; }
      S.round++; S.ph = 'ready'; S.pt = 0; S.prog = [0, 0]; S.rw = -1; S.ev.push({ t: 'round' }); return;
    }
    const sv = [false, false];
    for (const s of [0, 1]) {
      const v = inp[s] | 0; if (!v) continue;
      const w = v - 1, r = (w >> 8) & 31; if (r !== (S.round & 31)) continue;
      S.prog[s] = w & 127; if (w & 128) { sv[s] = true; S.prog[s] = 100; }
    }
    let rw = -2;
    if (sv[0] || sv[1]) rw = sv[0] && sv[1] ? -1 : sv[0] ? 0 : 1;
    else if (S.pt >= LIMIT) rw = S.prog[0] === S.prog[1] ? -1 : S.prog[0] > S.prog[1] ? 0 : 1;   // out of time: the one further along
    if (rw > -2) { S.rw = rw; if (rw >= 0) S.score[rw]++; S.ph = 'gap'; S.pt = 0; S.ev.push({ t: 'rend', i: rw }); }
  }
  // the computer racer: finishes after a while that depends on the board and how sharp it is
  function cpu(S, lv, mem) {
    if (S.ph !== 'play') { mem.r = -1; return mem.v || 0; }
    if (mem.r !== S.round) { mem.r = S.round; const k = 0.85 + ((mix(S.seed, 300 + S.round) >>> 0) % 31) / 100; mem.fin = Math.round(S.n * S.n * [2.3, 1.45, 0.95][lv] * 60 * k); }
    const p = Math.min(99, Math.floor(S.pt / mem.fin * 100)); mem.v = encode(p, S.pt >= mem.fin, S.round); return mem.v;
  }

  const API = { READY, GAP, LIMIT, WIN, parse, turn, newMatch, puzzle, encode, step, cpu };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PLR = API;
})(typeof window !== 'undefined' ? window : globalThis);
