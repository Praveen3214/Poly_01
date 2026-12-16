/* Depth Charge: the rules. A deterministic, integer-only simulation, so two phones that feed it the
   same inputs always agree (see ../common/duel.js). It also runs in node for tests.
   Each side hides four subs on its own 8×8 sea. Every turn both sides pick one action at the same time. */
(function () {
  'use strict';
  const N = 8, NN = N * N, LENS = [4, 3, 3, 2], K = LENS.length;
  const PLACE_T = 40 * 60;   // time to arrange the fleet
  const GRACE = 180;         // after that, a side with no layout gets a random one
  const AIM_T = 12 * 60;     // time to pick an action each turn
  const SHOW_T = 100;        // the show after both actions are in
  const SHOW_HIT = 30;       // tick of the show at which results appear
  const SONARS = 2, CHARGES = 1;
  const TORP = 1, SONAR = 2, CHARGE = 3;

  /* random numbers kept in the state */
  function rint(S, m) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % m; }

  /* a sub is {c, o}: its first square and 0 = lying across, 1 = lying down */
  function cells(c, o, len) { const out = []; for (let i = 0; i < len; i++) out.push(o ? c + i * N : c + i); return out; }
  function fits(c, o, len) { if (!(c >= 0 && c < NN)) return false; const x = c % N, y = (c / N) | 0; return o ? y + len <= N : x + len <= N; }
  function validLayout(L) {
    if (!L || L.length !== K) return false; const occ = new Uint8Array(NN);
    for (let k = 0; k < K; k++) { const s = L[k]; if (!s || !fits(s.c, s.o, LENS[k])) return false; for (const q of cells(s.c, s.o, LENS[k])) { if (occ[q]) return false; occ[q] = 1; } }
    return true;
  }
  /* next(m) gives a whole number from 0 to m-1 */
  function randLayout(next) {
    for (;;) {
      const L = [], occ = new Uint8Array(NN); let ok = true;
      for (let k = 0; k < K && ok; k++) {
        let placed = false;
        for (let t = 0; t < 60 && !placed; t++) {
          const o = next(2), len = LENS[k], x = next(o ? N : N - len + 1), y = next(o ? N - len + 1 : N), c = y * N + x, cs = cells(c, o, len);
          if (cs.some(q => occ[q])) continue;
          cs.forEach(q => { occ[q] = 1; }); L.push({ c, o }); placed = true;
        }
        ok = placed;
      }
      if (ok) return L;
    }
  }
  /* the 3×3 block around a square, clipped at the edges */
  function area(c) { const x = c % N, y = (c / N) | 0, out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < N && Y >= 0 && Y < N) out.push(Y * N + X); } return out; }
  function occOf(L) { const occ = new Int8Array(NN).fill(-1); L.forEach((s, k) => { for (const q of cells(s.c, s.o, LENS[k])) occ[q] = k; }); return occ; }

  /* inputs: bits 0-1 say what kind (1 = a sub of my layout, 2 = my action this turn) */
  const encPlace = (idx, c, o) => 1 | (idx << 2) | (c << 4) | (o << 10);
  const encAim = (a, c, lock, turn) => 2 | (a << 2) | (c << 4) | ((lock ? 1 : 0) << 10) | ((turn & 31) << 11);

  function newMatch(seed) {
    return {
      rs: (seed | 0) || 1, ph: 'place', pt: 0, turn: 0,
      subs: [[], []], pd: [[-1, -1, -1, -1], [-1, -1, -1, -1]], lock: [0, 0], aim: [0, 0],
      sh: [new Array(NN).fill(0), new Array(NN).fill(0)],   // what each side knows of the other's sea: 0 unknown, 1 miss, 2 hit, 3 hit on a sunk sub
      notes: [[], []],                                       // sonar results: centre, sub squares still unhit in the block, turn (three numbers each)
      tools: [[SONARS, CHARGES], [SONARS, CHARGES]], sunk: [[0, 0, 0, 0], [0, 0, 0, 0]],
      last: [null, null], win: -1, ev: []
    };
  }
  function legal(S, p, a, c) {
    if (!(c >= 0 && c < NN)) return false;
    if (a === TORP) return S.sh[p][c] === 0;
    if (a === SONAR) return S.tools[p][0] > 0;
    if (a === CHARGE) return S.tools[p][1] > 0;
    return false;
  }
  /* a sonar note counts down as the squares it found are hit */
  function countDown(notes, x) { for (let i = 0; i < notes.length; i += 3) { const c = notes[i]; if (Math.abs(c % N - x % N) <= 1 && Math.abs(((c / N) | 0) - ((x / N) | 0)) <= 1) notes[i + 1]--; } }
  function apply(S, p, a, c, auto) {
    const q = 1 - p, sh = S.sh[p], occ = occOf(S.subs[q]), nw = []; let h = 0, sm = 0, cnt = 0;
    if (a === SONAR) { S.tools[p][0]--; for (const x of area(c)) if (occ[x] >= 0 && sh[x] < 2) cnt++; S.notes[p].push(c, cnt, S.turn); }
    else {
      if (a === CHARGE) S.tools[p][1]--;
      for (const x of (a === CHARGE ? area(c) : [c])) { if (sh[x] !== 0) continue; nw.push(x); if (occ[x] >= 0) { sh[x] = 2; h++; countDown(S.notes[p], x); } else sh[x] = 1; }
      for (let k = 0; k < K; k++) if (!S.sunk[q][k]) { const cs = cells(S.subs[q][k].c, S.subs[q][k].o, LENS[k]); if (cs.every(x => sh[x] >= 2)) { S.sunk[q][k] = 1; sm |= 1 << k; for (const x of cs) sh[x] = 3; } }
    }
    S.last[p] = { a, c, h, s: sm, n: cnt, nw, auto: auto ? 1 : 0 };
  }

  function step(S, inp) {
    S.ev = [];
    if (S.ph === 'place') {
      for (let p = 0; p < 2; p++) {
        const v = inp[p] | 0; if (S.lock[p] || (v & 3) !== 1) continue;
        const idx = (v >> 2) & 3, c = (v >> 4) & 63, o = (v >> 10) & 1;
        if (fits(c, o, LENS[idx])) S.pd[p][idx] = c | (o << 6);
        const d = S.pd[p];
        if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0 && d[3] >= 0) {
          const L = d.map(q => ({ c: q & 63, o: q >> 6 }));
          if (validLayout(L)) { S.subs[p] = L; S.lock[p] = 1; S.ev.push({ t: 'lk', i: p }); } else S.pd[p] = [-1, -1, -1, -1];
        }
      }
      S.pt++;
      if (S.pt >= PLACE_T + GRACE) for (let p = 0; p < 2; p++) if (!S.lock[p]) { S.subs[p] = randLayout(m => rint(S, m)); S.lock[p] = 1; }
      if (S.lock[0] && S.lock[1]) { S.ph = 'aim'; S.pt = 0; S.turn = 1; S.lock = [0, 0]; S.aim = [0, 0]; S.pd = [[], []]; S.ev.push({ t: 'start', i: 0 }); }
      return S;
    }
    if (S.ph === 'aim') {
      for (let p = 0; p < 2; p++) {
        const v = inp[p] | 0; if (S.lock[p] || (v & 3) !== 2 || ((v >> 11) & 31) !== (S.turn & 31)) continue;
        const a = (v >> 2) & 3, c = (v >> 4) & 63;
        if (!legal(S, p, a, c)) continue;
        S.aim[p] = a | (c << 2);
        if ((v >> 10) & 1) { S.lock[p] = 1; S.ev.push({ t: 'lk', i: p }); }
      }
      S.pt++;
      if ((S.lock[0] && S.lock[1]) || S.pt >= AIM_T) {
        for (let p = 0; p < 2; p++) {
          let a = S.aim[p] & 3, c = S.aim[p] >> 2, auto = 0;
          if (!a) { const free = []; for (let x = 0; x < NN; x++) if (S.sh[p][x] === 0) free.push(x); a = TORP; c = free.length ? free[rint(S, free.length)] : 0; auto = 1; }
          apply(S, p, a, c, auto);
        }
        const w0 = S.sunk[1].every(v => v), w1 = S.sunk[0].every(v => v);
        S.win = w0 && w1 ? 2 : w0 ? 0 : w1 ? 1 : -1;
        S.ph = 'show'; S.pt = 0;
      }
      return S;
    }
    if (S.ph === 'show') {
      S.pt++;
      if (S.pt === 12) S.ev.push({ t: 'res', i: S.turn });   // by now the inputs that made this result are final on both phones
      if (S.pt >= SHOW_T) {
        if (S.win >= 0) { S.ph = 'over'; S.pt = 0; S.ev.push({ t: 'end', i: S.win }); }
        else { S.turn++; S.ph = 'aim'; S.pt = 0; S.lock = [0, 0]; S.aim = [0, 0]; S.ev.push({ t: 'turn', i: S.turn }); }
      }
      return S;
    }
    return S;
  }

  /* What side p may know. The computer player and the screen are given this, never the whole state. */
  function view(S, p) {
    const q = 1 - p, wrecks = [];
    for (let k = 0; k < K; k++) if (S.sunk[q][k]) wrecks.push({ k, c: S.subs[q][k].c, o: S.subs[q][k].o });
    return {
      n: N, lens: LENS, ph: S.ph, pt: S.pt, turn: S.turn, win: S.win,
      sh: S.sh[p], notes: S.notes[p], tools: S.tools[p], esunk: S.sunk[q], wrecks, lock: S.lock[p], themLock: S.lock[q], last: S.last[p],
      mine: { subs: S.subs[p], sh: S.sh[q], sunk: S.sunk[p], last: S.last[q] ? { a: S.last[q].a, c: S.last[q].a === SONAR ? -1 : S.last[q].c, h: S.last[q].h, s: S.last[q].s, nw: S.last[q].nw } : null }
    };
  }

  const API = { N, NN, LENS, K, PLACE_T, GRACE, AIM_T, SHOW_T, SHOW_HIT, SONARS, CHARGES, TORP, SONAR, CHARGE, cells, fits, validLayout, randLayout, area, occOf, encPlace, encAim, newMatch, legal, step, view, rint };
  if (typeof window !== 'undefined') window.DCS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
