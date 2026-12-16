/* Light Trails: the game rules as a deterministic, integer-only simulation.
   step(S, [in0, in1]) advances one 60 Hz tick. The same code runs on both phones (rollback, see ../net.js),
   against the computer, and in node for tests.
   Input bits: 0-2 wanted direction + 1 (0 = none), 3 = boost held, 4 = hop. */
(function () {
  'use strict';
  const W = 40, H = 40, CELLS = W * H;
  const WIN = 5;          // round wins that take the match
  const READY = 180;      // ticks of 3-2-1 before a round
  const GAP = 130;        // ticks shown after a crash
  const SPD = 10, WALK = 2, RUN = 4;   // a step happens each time the counter reaches SPD: 5 ticks a square, 2.5 when boosting
  const BOOST = 150;      // ticks of boost in a full meter
  const REFILL = 3;       // the meter gains one tick every REFILL ticks while resting
  const HOPF = 4096;      // added to a trail entry that was reached by a hop
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];   // 0 up, 1 right, 2 down, 3 left

  function rnd(S, n) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % n; }

  function newMatch(seed) {
    const S = { seed: seed | 0, rs: (seed | 0) || 7, t: 0, round: 0, ph: 'ready', pt: 0, score: [0, 0], rw: -2, win: -1, g: [], ob: [], p: [], ev: [] };
    setup(S); return S;
  }
  function player(x, y, d) { return { x, y, d, w: -1, q: -1, li: 0, hb: 0, hq: 0, hop: 1, ct: 0, bm: BOOST, bo: 0, al: 1, air: 0, tr: [y * W + x] }; }
  function setup(S) {
    const g = new Array(CELLS).fill(0); S.ob = [];
    const sx = 8 + rnd(S, W - 16), sy = H - 6;
    if (S.round > 0) {   // lanterns: 2x2 blocks in mirrored pairs, kept clear of the start lanes
      const pairs = 3 + rnd(S, 3);
      for (let tries = 0; S.ob.length < pairs * 2 && tries < 80; tries++) {
        const x = 3 + rnd(S, W - 7), y = 8 + rnd(S, H - 18), mx = W - 2 - x, my = H - 2 - y;
        if (Math.abs(x - mx) < 4 && Math.abs(y - my) < 4) continue;
        if (Math.abs(x - sx) < 3 && y > sy - 14) continue;
        let clash = false; for (const o of S.ob) { const ox = o % W, oy = (o / W) | 0; if ((Math.abs(ox - x) < 4 && Math.abs(oy - y) < 4) || (Math.abs(ox - mx) < 4 && Math.abs(oy - my) < 4)) clash = true; }
        if (clash) continue;
        S.ob.push(y * W + x, my * W + mx);
      }
      for (const o of S.ob) { g[o] = 3; g[o + 1] = 3; g[o + W] = 3; g[o + W + 1] = 3; }
    }
    S.p = [player(sx, sy, 0), player(W - 1 - sx, H - 1 - sy, 2)];
    g[S.p[0].tr[0]] = 1; g[S.p[1].tr[0]] = 2;
    S.g = g; S.rw = -2;
  }

  function read(S, i, v) {
    const p = S.p[i], dv = v & 7;
    if (dv >= 1 && dv <= 4 && dv !== p.li) { if (p.w < 0) p.w = dv - 1; else p.q = dv - 1; }
    p.li = dv;
    const hb = (v >> 4) & 1; if (hb && !p.hb && p.hop) p.hq = 1; p.hb = hb;
  }

  function step(S, inp) {
    S.ev = []; S.t++;
    if (S.ph === 'ready') {
      read(S, 0, inp[0] | 0); read(S, 1, inp[1] | 0);
      if (++S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go' }); }
      return S;
    }
    if (S.ph === 'play') {
      S.pt++;
      const plan = [-1, -1], hopd = [0, 0], dead = [0, 0];
      for (let i = 0; i < 2; i++) {
        const p = S.p[i], v = inp[i] | 0; read(S, i, v);
        if (p.air > 0) p.air--;
        p.bo = (v & 8) && p.bm > 0 ? 1 : 0;
        if (p.bo) p.bm--; else if (p.bm < BOOST && S.t % REFILL === 0) p.bm++;
        p.ct += p.bo ? RUN : WALK;
        if (p.ct < SPD) continue;
        p.ct -= SPD;
        for (let k = 0; k < 2; k++) {   // take the next wanted turn; skip ones that make no sense
          const w = p.w; p.w = p.q; p.q = -1; if (w < 0) break;
          if (w !== p.d && w !== ((p.d + 2) & 3)) { p.d = w; S.ev.push({ t: 'turn', i }); break; }
        }
        const n = p.hq && p.hop ? 2 : 1, tx = p.x + DX[p.d] * n, ty = p.y + DY[p.d] * n;
        hopd[i] = n === 2 ? 1 : 0;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H || S.g[ty * W + tx]) dead[i] = 1; else plan[i] = ty * W + tx;
      }
      if (plan[0] >= 0 && plan[0] === plan[1]) { dead[0] = dead[1] = 1; }
      for (let i = 0; i < 2; i++) {
        const p = S.p[i];
        if (dead[i]) { p.al = 0; S.ev.push({ t: 'crash', i }); continue; }
        if (plan[i] < 0) continue;
        p.x = plan[i] % W; p.y = (plan[i] / W) | 0; S.g[plan[i]] = i + 1; p.tr.push(plan[i] + (hopd[i] ? HOPF : 0));
        if (hopd[i]) { p.hop = 0; p.hq = 0; p.air = 14; S.ev.push({ t: 'hop', i }); }
      }
      if (dead[0] || dead[1]) {
        S.rw = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;
        if (S.rw >= 0) S.score[S.rw]++;
        S.ph = 'gap'; S.pt = 0; S.ev.push({ t: 'rend', i: S.rw });
      }
      return S;
    }
    if (S.ph === 'gap') {
      if (++S.pt >= GAP) {
        if (S.rw >= 0 && S.score[S.rw] >= WIN) { S.ph = 'over'; S.win = S.rw; S.pt = 0; S.ev.push({ t: 'end', i: S.win }); }
        else { S.round++; setup(S); S.ph = 'ready'; S.pt = 0; S.ev.push({ t: 'round', i: S.round & 7 }); }
      }
      return S;
    }
    if (S.pt < 100000) S.pt++;
    return S;
  }

  /* ---------- the computer player ---------- */
  const own = new Int8Array(CELLS), dist = new Int16Array(CELLS), qu = new Int16Array(CELLS), sg = new Int8Array(CELLS), seen = new Int32Array(CELLS);
  let stamp = 0;
  const free = (g, x, y) => x >= 0 && y >= 0 && x < W && y < H && !g[y * W + x];
  // squares each head reaches first: [mine, theirs, do the two areas meet]
  function vor(g, a, b) {
    own.fill(0); let h = 0, t = 0, ca = 0, cb = 0, touch = 0;
    own[a] = 1; dist[a] = 0; qu[t++] = a; own[b] = 2; dist[b] = 0; qu[t++] = b;
    while (h < t) {
      const c = qu[h++], o = own[c], x = c % W, y = (c / W) | 0, d = dist[c] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx; if (g[n]) continue;
        if (!own[n]) { own[n] = o; dist[n] = d; qu[t++] = n; if (o === 1) ca++; else if (o === 2) cb++; }
        else if (own[n] !== o) { touch = 1; if (dist[n] === d && own[n] !== 3 && o !== 3) { if (own[n] === 1) ca--; else cb--; own[n] = 3; } }
      }
    }
    return [ca, cb, touch];
  }
  function area(g, start, cap) {
    if (g[start]) return 0;
    stamp++; let h = 0, t = 0, n = 1; qu[t++] = start; seen[start] = stamp;
    while (h < t && n < cap) {
      const c = qu[h++], x = c % W, y = (c / W) | 0;
      for (let k = 0; k < 4; k++) { const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const m = ny * W + nx; if (g[m] || seen[m] === stamp) continue; seen[m] = stamp; qu[t++] = m; n++; }
    }
    return n;
  }
  // room really left after stepping onto c: the biggest area behind any one of its exits
  function room(g, c, cap) {
    const x = c % W, y = (c / W) | 0; g[c] = 1; let best = 0, exits = 0;
    for (let k = 0; k < 4; k++) { const nx = x + DX[k], ny = y + DY[k]; if (!free(g, nx, ny)) continue; exits++; const a = area(g, ny * W + nx, cap); if (a > best) best = a; }
    g[c] = 0; return [best, exits];
  }
  const mrand = mem => { let x = mem.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; mem.rs = x | 0; return (x >>> 0) / 4294967296; };

  /* returns this tick's input for player s. lv 0 wanders, 1 keeps to open space, 2 fights for territory */
  function cpu(S, s, lv, mem) {
    if (S.ph !== 'play') { mem.key = -1; return 0; }
    const p = S.p[s]; if (!p.al) return 0;
    if (!mem.rs) mem.rs = ((S.seed ^ (s * 7919 + 13)) | 0) || 5;
    const key = S.round * 100000 + p.tr.length;
    if (mem.key === key) return mem.out;
    mem.key = key;
    const g = S.g, d = p.d, dirs = [d, (d + 1) & 3, (d + 3) & 3];
    const ok = dirs.map(k => free(g, p.x + DX[k], p.y + DY[k]));
    let pick = d, boost = 0, hop = 0;
    const hopOut = () => {   // every way is shut: hop if a landing square is open
      if (!p.hop) return false; let best = -1, bd = -1;
      for (const k of dirs) { const x = p.x + DX[k] * 2, y = p.y + DY[k] * 2; if (!free(g, x, y)) continue; sg.set(g); const a = room(sg, y * W + x, 300)[0]; if (a > best) { best = a; bd = k; } }
      if (bd < 0) return false; pick = bd; hop = 1; return true;
    };
    if (lv === 0) {   // looks only a square or two ahead, and now and then not at all
      const run = k => { let n = 0; while (n < 8 && free(g, p.x + DX[k] * (n + 1), p.y + DY[k] * (n + 1))) n++; return n; };
      const sides = [dirs[1], dirs[2]].filter((k, j) => ok[j + 1]);
      const near = run(d) <= ((mrand(mem) * 2) | 0);
      if (near && mrand(mem) > 0.05 && sides.length) pick = mrand(mem) < 0.2 ? sides[(mrand(mem) * sides.length) | 0] : sides.reduce((a, k) => run(k) > run(a) ? k : a, sides[0]);
      else if (!near && mrand(mem) < 0.04 && sides.length) { const k = sides[(mrand(mem) * sides.length) | 0]; if (run(k) > 2) pick = k; }
    } else if (lv === 1) {
      let ahead = 0; while (ahead < 6 && free(g, p.x + DX[d] * (ahead + 1), p.y + DY[d] * (ahead + 1))) ahead++;
      const open = dirs.filter((k, j) => ok[j]);
      if (!open.length) { if (mrand(mem) < 0.7) hopOut(); }
      else if (ahead <= 1 + ((mrand(mem) * 2) | 0) || mrand(mem) < 0.035) {
        if (mrand(mem) < 0.08) pick = open[(mrand(mem) * open.length) | 0];
        else { sg.set(g); let best = -1; for (const k of open) { const a = room(sg, (p.y + DY[k]) * W + p.x + DX[k], 500)[0] + mrand(mem) * 6; if (a > best) { best = a; pick = k; } } }
      }
      if (ahead >= 6 && p.bm > 100 && mrand(mem) < 0.02) mem.run = 8;
      if (mem.run > 0) { mem.run--; boost = ahead >= 4 ? 1 : 0; }
    } else {
      const o = S.p[1 - s], od = o.d, odirs = [od, (od + 1) & 3, (od + 3) & 3];
      sg.set(g);
      const reply = [];
      for (const k of odirs) { const x = o.x + DX[k], y = o.y + DY[k]; if (free(g, x, y)) reply.push(y * W + x); }
      let best = -1e9, bestSep = false, straight = -1e9;
      for (let j = 0; j < 3; j++) {
        if (!ok[j]) continue; const k = dirs[j], m = (p.y + DY[k]) * W + p.x + DX[k];
        sg[m] = 1; let worst = 1e9, sep = true, reach = 0;
        if (!reply.length) { worst = 400; sep = false; }
        for (const r of reply) {
          if (r === m) { worst = Math.min(worst, -4); sep = false; continue; }
          sg[r] = 1; const v = vor(sg, m, r); sg[r] = 0;
          if (v[2]) sep = false;
          if (v[0] - v[1] < worst) { worst = v[0] - v[1]; reach = v[0]; }
        }
        sg[m] = 0;
        const rm = room(sg, m, 1600);
        // territory first; never walk into a pocket; once walled off, fill the space neatly (keep it in one piece, hug the edges)
        let sc = worst + Math.min(0, rm[0] - 40) * 3;
        if (sep) sc += (rm[0] - reach) * 2 - rm[1] * 0.3; else if (j === 0) sc += 0.3;
        if (j === 0) straight = sc;
        if (sc > best) { best = sc; pick = k; bestSep = sep; }
      }
      if (best === -1e9) hopOut();
      else {
        const mine = (p.y + DY[pick]) * W + p.x + DX[pick]; sg.set(g);
        const rm = room(sg, mine, 1600)[0];
        if (rm < 14 && p.hop) {   // boxed in: is there much more room on the far side of a wall?
          let bd = -1, ba = rm * 2 + 12;
          for (const k of dirs) { const x = p.x + DX[k] * 2, y = p.y + DY[k] * 2; if (!free(g, x, y)) continue; const a = room(sg, y * W + x, 600)[0]; if (a > ba) { ba = a; bd = k; } }
          if (bd >= 0) { pick = bd; hop = 1; }
        }
        // boost when two squares ahead claims clearly more ground than one
        if (!hop && !bestSep && pick === d && p.bm > 20 && reply.length) {
          const x2 = p.x + DX[d] * 2, y2 = p.y + DY[d] * 2;
          if (free(g, x2, y2)) {
            const m1 = (p.y + DY[d]) * W + p.x + DX[d], m2 = y2 * W + x2; sg[m1] = 1; sg[m2] = 1; let worst = 1e9;
            for (const r of reply) { if (r === m1 || r === m2) { worst = -4; continue; } sg[r] = 1; const v = vor(sg, m2, r); sg[r] = 0; worst = Math.min(worst, v[0] - v[1]); }
            sg[m1] = 0; sg[m2] = 0;
            if (worst > straight + 5 || mem.run > 0) boost = 1;
            mem.run = worst > straight + 5 ? 3 : Math.max(0, (mem.run | 0) - 1);
          }
        }
      }
    }
    mem.out = (pick !== d ? pick + 1 : 0) | (boost ? 8 : 0) | (hop ? 16 : 0);
    return mem.out;
  }

  const API = { W, H, WIN, READY, GAP, SPD, WALK, RUN, BOOST, REFILL, HOPF, DX, DY, newMatch, step, cpu };
  if (typeof window !== 'undefined') window.LTS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
