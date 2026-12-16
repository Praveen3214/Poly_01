/* Depth Charge: the computer player. It is only ever given DCS.view(S, side): what a person in its
   seat could see. It never reads the other side's layout. Three levels: 0 Cadet, 1 Officer, 2 Captain. */
(function () {
  'use strict';
  const S_ = typeof window !== 'undefined' ? window.DCS : require('./sim.js');
  const { N, NN, LENS, K, TORP, SONAR, CHARGE, cells, fits, area, randLayout, encPlace, encAim } = S_;

  function rnd(mem, m) { let x = mem.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; mem.rs = x | 0; return (x >>> 0) % m; }
  const pick = (mem, a) => a[rnd(mem, a.length)];
  const nb4 = c => { const x = c % N, y = (c / N) | 0, o = []; if (x > 0) o.push(c - 1); if (x < N - 1) o.push(c + 1); if (y > 0) o.push(c - N); if (y < N - 1) o.push(c + N); return o; };

  /* every way each sub could lie */
  const PLACES = LENS.map(len => { const out = []; for (let o = 0; o < 2; o++) for (let c = 0; c < NN; c++) if (fits(c, o, len)) out.push(cells(c, o, len)); return out; });

  function layout(mem, lv) {
    for (let t = 0; t < 40; t++) {
      const L = randLayout(m => rnd(mem, m)); if (lv < 2) return L;
      // the Captain mostly keeps its subs apart, so one find does not give away another
      const occ = new Int8Array(NN).fill(-1); L.forEach((s, k) => { for (const q of cells(s.c, s.o, LENS[k])) occ[q] = k; });
      let touch = false; for (let c = 0; c < NN && !touch; c++) if (occ[c] >= 0) for (const d of nb4(c)) if (occ[d] >= 0 && occ[d] !== occ[c]) { touch = true; break; }
      if (!touch || rnd(mem, 10) < 3) return L;
    }
    return randLayout(m => rnd(mem, m));
  }

  /* what the sonar notes tell us: squares that must be empty, and counts still to be found */
  function pings(V, mem) {
    const out = [], sh = V.sh;
    for (let i = 0; i < mem.pings.length && i * 3 + 1 < V.notes.length; i++) {
      const cs = mem.pings[i].cells; let need = V.notes[i * 3 + 1];
      for (const c of cs) if (sh[c] === 2) need++;          // the note counts down with each hit; hits on subs still afloat are still "there"
      out.push({ cs, need });
    }
    return out;
  }

  /* Captain: sample fleets that fit everything known, and count how often each unknown square holds a sub */
  function sample(V, mem, T) {
    const sh = V.sh, rem = []; for (let k = 0; k < K; k++) if (!V.esunk[k]) rem.push(k);
    const blocked = new Uint8Array(NN), P = pings(V, mem);
    for (let c = 0; c < NN; c++) if (sh[c] === 1 || sh[c] === 3) blocked[c] = 1;
    for (const p of P) if (p.need <= 0) for (const c of p.cs) if (sh[c] !== 2) blocked[c] = 1;
    const cons = P.filter(p => p.need > 0);
    const hits = []; for (let c = 0; c < NN; c++) if (sh[c] === 2) hits.push(c);
    const lists = rem.map(k => PLACES[k].filter(cs => !cs.some(c => blocked[c]) && !cs.every(c => sh[c] === 2)));
    const cnt = new Float64Array(NN), occ = new Uint8Array(NN), keep = []; let ok = 0;
    for (let t = 0; t < T; t++) {
      occ.fill(0); const free = rem.map((_, i) => i); let fail = false;
      for (const h of hits) {
        if (occ[h]) continue;
        // lay one of the subs still free across this hit
        let done = false; const start = rnd(mem, free.length);
        for (let j = 0; j < free.length && !done; j++) {
          const fi = (start + j) % free.length, i = free[fi], opts = lists[i].filter(cs => cs.includes(h) && !cs.some(c => occ[c]));
          if (!opts.length) continue;
          for (const c of pick(mem, opts)) occ[c] = 1; free.splice(fi, 1); done = true;
        }
        if (!done) { fail = true; break; }
      }
      if (fail) continue;
      for (const i of free) {
        let done = false;
        for (let tries = 0; tries < 12 && !done; tries++) { const cs = pick(mem, lists[i].length ? lists[i] : [[]]); if (!cs.length || cs.some(c => occ[c])) continue; for (const c of cs) occ[c] = 1; done = true; }
        if (!done) { fail = true; break; }
      }
      if (fail) continue;
      for (const p of cons) { let n = 0; for (const c of p.cs) n += occ[c]; if (n !== p.need) { fail = true; break; } }
      if (fail) continue;
      ok++; for (let c = 0; c < NN; c++) if (occ[c] && sh[c] === 0) cnt[c]++;
      if (keep.length < 240) keep.push(occ.slice());
    }
    return { cnt, ok, keep, blocked, lists, rem, hits };
  }
  /* a rougher count, used when sampling finds too few fleets */
  function rough(V, R) {
    const sh = V.sh, cnt = new Float64Array(NN);
    R.lists.forEach(list => { for (const cs of list) { let h = 0; for (const c of cs) if (sh[c] === 2) h++; const w = 1 + 30 * h * h; for (const c of cs) if (sh[c] === 0) cnt[c] += w; } });
    return cnt;
  }
  function best(mem, score, ok) { let b = -1, out = []; for (let c = 0; c < NN; c++) { if (!ok(c)) continue; if (score[c] > b + 1e-9) { b = score[c]; out = [c]; } else if (Math.abs(score[c] - b) <= 1e-9) out.push(c); } return out.length ? pick(mem, out) : -1; }

  function captain(V, mem) {
    const sh = V.sh, R = sample(V, mem, mem.T || 1400);
    let cnt = R.cnt, tot = R.ok; if (R.ok < 12) { cnt = rough(V, R); tot = 0; }
    const unknown = c => sh[c] === 0, left = (() => { let n = 0; for (let c = 0; c < NN; c++) if (sh[c] === 0) n++; return n; })();
    // depth charge: where the most hits are expected
    if (V.tools[1] > 0 && tot) {
      let bc = -1, be = 0; for (let c = 0; c < NN; c++) { let e = 0, u = 0; for (const x of area(c)) if (sh[x] === 0) { e += cnt[x] / tot; u++; } if (u >= 4 && e > be) { be = e; bc = c; } }
      const want = V.tools[0] > 0 && !mem.noSonar ? (mem.want || 3.0) : Math.max(1.5, 2.5 - V.turn * 0.07);
      if (bc >= 0 && be >= want) return { a: CHARGE, c: bc };
    }
    // sonar: early, while nothing is being chased, on the block we know least about
    if (V.tools[0] > 0 && !mem.noSonar && !R.hits.length && tot && R.keep.length >= 40 && left > 20) {
      let bc = -1, be = 0;
      for (let c = 0; c < NN; c++) {
        const ar = area(c).filter(x => sh[x] === 0); if (ar.length < 7) continue;
        const hist = new Array(10).fill(0); for (const occ of R.keep) { let n = 0; for (const x of ar) n += occ[x]; hist[n]++; }
        let e = 0; for (const h of hist) if (h) { const p = h / R.keep.length; e -= p * Math.log(p); }
        if (e > be) { be = e; bc = c; }
      }
      if (bc >= 0 && be > 1.0) return { a: SONAR, c: bc };
    }
    const c = best(mem, cnt, unknown);
    return { a: TORP, c: c >= 0 ? c : first(sh) };
  }
  const first = sh => { for (let c = 0; c < NN; c++) if (sh[c] === 0) return c; return 0; };

  /* squares worth trying next to open hits: the ends of a line of hits first, else any neighbour */
  function chase(V, mem) {
    const sh = V.sh, ends = [], near = [];
    for (let c = 0; c < NN; c++) if (sh[c] === 2) {
      const x = c % N, y = (c / N) | 0;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const X = x + dx, Y = y + dy; if (X >= N || Y >= N || sh[Y * N + X] !== 2) continue;
        // walk both ways along this line of hits
        let ax = x, ay = y; while (ax - dx >= 0 && ay - dy >= 0 && sh[(ay - dy) * N + ax - dx] === 2) { ax -= dx; ay -= dy; }
        let bx = X, by = Y; while (bx + dx < N && by + dy < N && sh[(by + dy) * N + bx + dx] === 2) { bx += dx; by += dy; }
        if (ax - dx >= 0 && ay - dy >= 0 && sh[(ay - dy) * N + ax - dx] === 0) ends.push((ay - dy) * N + ax - dx);
        if (bx + dx < N && by + dy < N && sh[(by + dy) * N + bx + dx] === 0) ends.push((by + dy) * N + bx + dx);
      }
      for (const d of nb4(c)) if (sh[d] === 0) near.push(d);
    }
    return ends.length ? pick(mem, ends) : near.length ? pick(mem, near) : -1;
  }

  function officer(V, mem) {
    const sh = V.sh, P = pings(V, mem), avoid = new Uint8Array(NN), hot = new Uint8Array(NN);
    for (const p of P) for (const c of p.cs) { if (p.need <= 0) avoid[c] = 1; else if (p.need >= 2) hot[c] = 1; }
    const c1 = chase(V, mem); if (c1 >= 0) return { a: TORP, c: c1 };
    // tools: one ping near the middle on turn 1, the charge where a ping found a lot (or by turn 6 anyway)
    if (V.tools[0] > 0 && (V.turn === 1 || V.turn === 4)) { const opts = []; for (let c = 0; c < NN; c++) { const x = c % N, y = (c / N) | 0; if (x >= 1 && x <= N - 2 && y >= 1 && y <= N - 2 && area(c).filter(q => sh[q] === 0 && !mem.pinged[q]).length === 9) opts.push(c); } if (opts.length) return { a: SONAR, c: pick(mem, opts) }; }
    if (V.tools[1] > 0) {
      for (let i = P.length - 1; i >= 0; i--) if (P[i].need >= 3) return { a: CHARGE, c: mem.pings[i].c };
      if (V.turn >= 6) { let bc = -1, bu = 0; for (let c = 0; c < NN; c++) { const u = area(c).filter(q => sh[q] === 0 && !avoid[q]).length + (hot[c] ? 2 : 0); if (u > bu) { bu = u; bc = c; } } if (bc >= 0) return { a: CHARGE, c: bc }; }
    }
    // hunt on a pattern spaced by the shortest sub still afloat
    let step = 9; for (let k = 0; k < K; k++) if (!V.esunk[k]) step = Math.min(step, LENS[k]);
    const off = mem.off % step, lists = [[], [], [], []];
    for (let c = 0; c < NN; c++) { if (sh[c] !== 0) continue; const on = ((c % N) + ((c / N) | 0)) % step === off; lists[avoid[c] ? 3 : hot[c] ? 0 : on ? 1 : 2].push(c); }
    for (const l of lists) if (l.length) return { a: TORP, c: pick(mem, l) };
    return { a: TORP, c: first(sh) };
  }

  function cadet(V, mem) {
    const sh = V.sh;
    if (V.tools[0] > 0 && rnd(mem, 8) === 0) return { a: SONAR, c: rnd(mem, NN) };      // pings and then forgets about it
    if (V.tools[1] > 0 && rnd(mem, 14) === 0) return { a: CHARGE, c: rnd(mem, NN) };
    if (rnd(mem, 100) < 55) { const c = chase(V, mem); if (c >= 0) return { a: TORP, c }; }
    const free = []; for (let c = 0; c < NN; c++) if (sh[c] === 0) free.push(c);
    return { a: TORP, c: free.length ? pick(mem, free) : 0 };
  }

  function think(V, lv, mem) {
    if (!mem.pings) { mem.pings = []; mem.pinged = new Uint8Array(NN); mem.off = rnd(mem, 12); }
    const A = lv >= 2 ? captain(V, mem) : lv === 1 ? officer(V, mem) : cadet(V, mem);
    if (A.a === SONAR) { const cs = area(A.c).filter(c => V.sh[c] < 2); mem.pings.push({ c: A.c, cells: cs }); for (const c of cs) mem.pinged[c] = 1; }
    return A;
  }

  /* one tick of input for the computer's side. mem starts as {rs: seed}; mem.fast skips the human-like pauses */
  function input(V, lv, mem) {
    if (V.ph === 'place') {
      if (V.lock) return 0;
      if (!mem.lay) { mem.lay = layout(mem, lv); mem.t = 0; mem.wait = mem.fast ? 1 : 90 + rnd(mem, 150); }
      mem.t++; if (mem.t < mem.wait) return 0;
      const i = mem.t % K; return encPlace(i, mem.lay[i].c, mem.lay[i].o);
    }
    if (V.ph === 'aim') {
      if (V.lock) return 0;
      if (mem.turn !== V.turn) { mem.turn = V.turn; mem.act = think(V, lv, mem); mem.t = 0; mem.wait = mem.fast ? 1 : 60 + rnd(mem, 120); }
      mem.t++; return encAim(mem.act.a, mem.act.c, mem.t >= mem.wait, V.turn);
    }
    return 0;
  }

  const API = { input, think, layout, sample };
  if (typeof window !== 'undefined') window.DCC = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
