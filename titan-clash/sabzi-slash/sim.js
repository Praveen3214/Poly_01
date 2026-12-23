/* Sabzi Slash: the rules. Whole numbers only, so a round replays exactly from its seed and the player's cuts.
   Two layers:
   - the stall (newGame/step): one cook's round. Each phone runs its own; both get the same tosses and orders from the seed.
   - the match (newMatch/mstep): what two phones share through the rollback engine: coins, orders, lives, and the
     counts of sabotage each cook has sent. Input per player: enc(G, round), a held value, never a one-frame pulse. */
(function (root) {
  'use strict';
  const mix = (a, b) => { let h = Math.imul(a ^ Math.imul(b + 1, 0x9E3779B1 | 0), 0x85EBCA6B | 0); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35 | 0); h ^= h >>> 16; return h >>> 0; };
  const isqrt = n => Math.floor(Math.sqrt(n));
  const F = 16, H = 1000;                       // positions are in sixteenths of a unit; the stall is 1000 units tall
  const ROUND = 75 * 60, PAT = 15 * 60;         // a round is 75 s; a customer waits 15 s
  const K = { TOM: 0, ONI: 1, BRI: 2, CAR: 3, CAP: 4, POT: 5, LEMON: 6, ICE: 7, PUMP: 8, ROTI: 9, PAW: 10, COAL: 11, CHILLI: 12 };
  const KN = ['Tomato', 'Onion', 'Brinjal', 'Carrot', 'Capsicum', 'Potato', 'Golden lemon', 'Ice block', 'Pumpkin', 'Roti', 'Cat\u2019s paw', 'Hot coal', 'Red chilli'];
  const RAD = [58, 56, 56, 54, 58, 56, 52, 60, 100, 68, 62, 52, 50];
  const isVeg = k => k < 6, isBad = k => k === K.ROTI || k === K.PAW || k === K.COAL;
  /* levels: how many vegetables are in play, ticks between tosses (start, end), ticks to the top of a toss,
     hazards per 100 tossed things, ticks between cat visits, coins for 1, 2 and 3 stars */
  const LV = [
    { n: 'Easy', types: 4, gap: [88, 74], up: 68, haz: 8, paw: 720, stars: [300, 600, 1000] },
    { n: 'Busy', types: 5, gap: [74, 58], up: 60, haz: 13, paw: 560, stars: [350, 750, 1200] },
    { n: 'Rush hour', types: 6, gap: [62, 46], up: 52, haz: 18, paw: 440, stars: [400, 900, 1500] }
  ];
  const LVN = LV.map(l => l.n);

  /* ---------- the stall ---------- */
  function newGame(seed, lv, W, duel) {
    const G = {
      seed: seed | 0 || 1, lv: Math.max(0, Math.min(2, lv | 0)), W: Math.max(500, Math.min(2200, W | 0 || 1000)), duel: duel ? 1 : 0,
      z: (W | 0) >= 1300 ? 24 : 16, t: 0, it: [], id: 0, w: 0, nw: 50, np: 0, rj: 0,
      sc: 0, od: 0, li: 3, sp: 0, streak: 0, oi: 0, ord: null, gr: 0, inv: 0,
      frenzy: 0, slow: 0, spicy: 0, haze: 0, rush: 0, hzOut: 0, ruOut: 0,
      cs: -1, ct: -99, cn: 0, cut: 0, done: 0, out: 0, ev: []
    };
    G.np = LV[G.lv].paw - 200 + mix(G.seed, 4001) % 160;
    newOrder(G);
    return G;
  }
  const epoch = t => Math.floor(Math.max(0, t) / 720);
  // the three vegetables the market is tossing most of in this 12 s spell
  function favs(seed, lv, e) {
    const T = LV[lv].types, a = []; for (let i = 0; i < T; i++) a.push(i);
    for (let i = T - 1; i > 0; i--) { const j = mix(seed, 3000 + e * 8 + i) % (i + 1), q = a[i]; a[i] = a[j]; a[j] = q; }
    return a.slice(0, 3);
  }
  function newOrder(G) {
    const i = G.oi++, f = favs(G.seed, G.lv, epoch(G.t + 150)), h = mix(G.seed, 1000 + i);
    const n = [0, 0, 0, 0, 0, 0], kinds = i < 1 ? 2 : 2 + (h % 2), want = i < 2 ? 3 + (h >>> 3) % 2 : 4 + (h >>> 3) % 3;
    for (let j = 0; j < kinds; j++) n[f[j]] = 1;
    for (let j = kinds; j < want; j++) { let a = mix(G.seed, 1100 + i * 8 + j) % kinds; for (let q = 0; q < kinds && n[f[a]] >= 3; q++) a = (a + 1) % kinds; n[f[a]]++; }
    let tot = 0; for (const v of n) tot += v;
    G.ord = { i, n, tot, t0: G.t }; G.gr = G.t + 25;
  }
  function toss(G, k, h, delay) {
    const L = LV[G.lv], r = RAD[k] * G.z >> 4, up = (k === K.PUMP ? L.up + 14 : L.up) + (h >>> 20) % 9;
    const top = k === K.PUMP ? 680 + (h >>> 8) % 200 : 600 + (h >>> 8) % 240;               // how high it goes, in units above the counter
    const g = Math.max(2, Math.round(2 * top * F / (up * up))), vy = -isqrt(2 * g * top * F), air = Math.round(-vy / g);
    const x0 = Math.round(G.W * (12 + (h >>> 3) % 77) / 100), x1 = Math.round(G.W * (22 + (h >>> 12) % 57) / 100);
    G.it.push({ id: ++G.id, k, x: x0 * F, y: (H + r + 10) * F, vx: Math.round((x1 - x0) * F / (2 * air)), vy, g, r, d: delay | 0, hp: k === K.PUMP ? 3 : 1, cd: 0, ph: 0, sd: 0 });
  }
  function wave(G) {
    const L = LV[G.lv], w = G.w++, hw = mix(G.seed, 5000 + w), f = favs(G.seed, G.lv, epoch(G.t)), n = 2 + hw % 3 + (G.lv === 2 && (hw >>> 5) % 3 === 0 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const h = mix(G.seed, 6000 + w * 16 + i); let k;
      if (i === 0 && w % 6 === 4) k = [K.LEMON, K.ICE, K.PUMP, K.CHILLI][mix(G.seed, 7000 + ((w / 6) | 0)) % 4];
      else if (h % 100 < L.haz && w > 1) k = (h >>> 7) % 5 < 3 ? K.COAL : K.ROTI;
      else if ((h >>> 7) % 4 === 0 && L.types > 3) { const o = []; for (let j = 0; j < L.types; j++) if (!f.includes(j)) o.push(j); k = o[(h >>> 10) % o.length]; }
      else k = f[(h >>> 10) % 3];
      toss(G, k, mix(h, 9), i * 7);
    }
    const a = L.gap[0], b = L.gap[1]; let gap = a + Math.round((b - a) * Math.min(G.t, ROUND) / ROUND);
    if (G.frenzy > 0 || G.spicy > 0) gap = Math.round(gap * 0.62);
    G.nw = G.t + gap;
  }
  function paw(G) {
    const h = mix(G.seed, 8000 + G.np), side = h % 2, y = 330 + (h >>> 4) % 380;
    G.it.push({ id: ++G.id, k: K.PAW, x: (side ? G.W + 70 : -70) * F, y: y * F, vx: 0, vy: 0, g: 0, r: RAD[K.PAW] * G.z >> 4, d: 0, hp: 1, cd: 0, ph: 0, sd: side });
    G.np = G.t + LV[G.lv].paw - 120 + (h >>> 9) % 240;
  }
  const add = (G, n) => { G.sc = Math.max(0, Math.min(8191, G.sc + n)); };
  function hurt(G, it) {
    if (G.inv > G.t) return;
    G.li--; G.inv = G.t + 45; G.streak = 0; G.ev.push({ t: 'hurt', k: it.k, x: it.x >> 4, y: it.y >> 4 });
    if (G.li <= 0) { G.li = 0; G.out = 1; G.done = 1; G.ev.push({ t: 'out' }); }
  }
  function finishOrder(G) {
    const o = G.ord, bonus = Math.max(0, 30 - Math.floor((G.t - o.t0) / 20)), pay = 20 + 5 * o.tot + bonus;
    add(G, pay); G.od = Math.min(63, G.od + 1); G.streak++;
    G.ev.push({ t: 'order', pay, bonus });
    if (G.streak % 3 === 0) { if (G.duel) G.ruOut = (G.ruOut + 1) & 7; else add(G, 25); G.ev.push({ t: 'streak', n: G.streak }); }
    newOrder(G);
  }
  function cutItem(G, it, sid, dx, dy) {
    const k = it.k, r = it.r, x = it.x >> 4, y = it.y >> 4, mult = G.spicy > 0 ? 2 : 1;
    G.cut++;
    if (isBad(k)) { if (k === K.PAW) { if (it.ph < 130) it.ph = 130; it.cd = G.t + 60; } else it.gone = 1; G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, bad: 1 }); hurt(G, it); return; }
    if (k === K.PUMP) {
      it.hp--; it.cd = G.t + 8; add(G, 5);
      if (it.hp <= 0) { it.gone = 1; add(G, 30); G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: 35 }); G.ev.push({ t: 'pump' }); }
      else G.ev.push({ t: 'chip', r, k, x, y, dx, dy, hp: it.hp });
      return;
    }
    it.gone = 1;
    if (k === K.LEMON) { G.frenzy = 300; add(G, 5); G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: 5 }); G.ev.push({ t: 'frenzy' }); return; }
    if (k === K.ICE) { G.slow = 240; add(G, 5); G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: 5 }); G.ev.push({ t: 'ice' }); return; }
    if (k === K.CHILLI) { add(G, 5); if (G.duel) G.hzOut = (G.hzOut + 1) & 7; else G.spicy = 300; G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: 5 }); G.ev.push({ t: 'chilli' }); return; }
    // a vegetable
    const o = G.ord;
    if (o.n[k] > 0) {
      o.n[k]--;
      if (sid === G.cs && G.t - G.ct < 45) G.cn++; else G.cn = 1;
      G.cs = sid; G.ct = G.t;
      const pts = (10 + (G.cn >= 3 ? 5 * (G.cn - 2) : 0)) * mult; add(G, pts);
      G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts, ok: 1, combo: G.cn });
      let left = 0; for (const v of o.n) left += v;
      if (!left) finishOrder(G);
    } else if (G.frenzy > 0) { add(G, 5 * mult); G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: 5 * mult, ok: 1 }); }
    else if (G.t < G.gr) G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id });
    else { add(G, -15); G.sp++; G.streak = 0; G.ev.push({ t: 'cut', r, k, x, y, dx, dy, id: it.id, pts: -15, spoil: 1 }); }
  }
  // does the stroke a→b pass within rr of the point c? (all in whole units)
  function near(ax, ay, bx, by, cx, cy, rr) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let px = cx - ax, py = cy - ay;
    if (l2 > 0) { let u = px * dx + py * dy; u = u < 0 ? 0 : u > l2 ? l2 : u; px = cx - (ax + dx * u / l2); py = cy - (ay + dy * u / l2); }
    return px * px + py * py <= rr * rr;
  }
  /* one tick. cuts: [[x0, y0, x1, y1, stroke id], ...] in whole units; sab: {hz, ru} sabotage arriving now */
  function step(G, cuts, sab) {
    G.ev = [];
    if (G.done) return;
    G.t++;
    if (sab) { if (sab.hz) { G.haze = 300; G.ev.push({ t: 'haze' }); } if (sab.ru) { G.rush = 300; G.ev.push({ t: 'rush' }); } }
    if (G.t >= G.nw) wave(G);
    if (G.t >= G.np) paw(G);
    if (G.rush > 0) { if (G.rush % 24 === 0) { const h = mix(G.seed, 9000 + G.rj++); toss(G, h % 3 === 0 ? K.ROTI : K.COAL, h, 0); } G.rush--; }
    if (G.frenzy > 0) G.frenzy--; if (G.spicy > 0) G.spicy--; if (G.haze > 0) G.haze--;
    const move = G.slow > 0 ? G.t % 3 === 0 : true; if (G.slow > 0) G.slow--;
    for (const it of G.it) {
      if (it.k === K.PAW) {
        if (move || it.ph >= 130) it.ph++;
        const p = it.ph, reach = p < 40 ? p * 5 : p < 130 ? 200 : Math.max(0, 200 - (p - 130) * 6);
        it.x = (it.sd ? G.W + 70 - reach : -70 + reach) * F; if (p > 165) it.gone = 1;
        continue;
      }
      if (!move) continue;
      if (it.d > 0) { it.d--; continue; }
      it.vy += it.g; it.x += it.vx; it.y += it.vy;
      if (it.vy > 0 && it.y > (H + it.r + 40) * F) it.gone = 1;
    }
    if (cuts) for (const c of cuts) {
      const dx = c[2] - c[0], dy = c[3] - c[1]; if (dx * dx + dy * dy < 324) continue;       // too short to be a cut
      for (const it of G.it) {
        if (it.gone || it.d > 0 || G.t < it.cd) continue;
        if (near(c[0], c[1], c[2], c[3], it.x >> 4, it.y >> 4, Math.round(it.r * 0.85) + 8)) { cutItem(G, it, c[4] | 0, dx, dy); if (G.done) break; }
      }
      if (G.done) break;
    }
    if (G.it.some(i => i.gone)) G.it = G.it.filter(i => !i.gone);
    if (!G.done && G.ord && G.t - G.ord.t0 > PAT) { G.streak = 0; G.ev.push({ t: 'left' }); newOrder(G); }
    if (G.t >= ROUND && !G.done) { G.done = 1; G.ev.push({ t: 'time' }); }
  }
  const stars = (lv, sc) => { const s = LV[lv].stars; return sc >= s[2] ? 3 : sc >= s[1] ? 2 : sc >= s[0] ? 1 : 0; };

  /* a computer cook: used for the scene behind the menus and for testing. skill 0..3 */
  function auto(G, skill, mem) {
    if (mem.c > 0) { mem.c--; return null; }
    const o = G.ord, wait = [26, 15, 9, 5][skill], slip = [22, 10, 4, 0][skill], care = [35, 70, 92, 100][skill];
    const h = mix(G.seed ^ 0x5bd1, G.t * 7 + (mem.n | 0));
    let best = null;
    for (const it of G.it) {
      if (it.d > 0 || G.t < it.cd || isBad(it.k)) continue;
      const y = it.y >> 4, x = it.x >> 4; if (y > 860 || y < 60 || x < 30 || x > G.W - 30) continue;
      const want = isVeg(it.k) ? (o.n[it.k] > 0 || G.frenzy > 0) : true;
      if (!want && !(h % 100 < slip)) continue;
      if (!best || y < best.y >> 4) best = it;
    }
    if (!best) return null;
    const x = best.x >> 4, y = best.y >> 4, r = best.r, a = (h >>> 8) % 4, dx = [r + 30, r + 20, 0, -(r + 20)][a], dy = [0, r, r + 30, r][a];
    const c = [x - dx, y - dy, x + dx, y + dy, (mem.n = (mem.n | 0) + 1)];
    if ((h >>> 12) % 100 < care) for (const it of G.it) if (isBad(it.k) && it.d === 0 && near(c[0], c[1], c[2], c[3], it.x >> 4, it.y >> 4, it.r + 14)) { mem.c = 3; return null; }
    mem.c = wait + (h >>> 16) % (wait + 1);
    return [c];
  }

  /* ---------- the match two phones share ---------- */
  const READY = 180, GRACE = 90, GAP = 300, WIN = 2, MAXR = 5;
  const enc = (G, round) => (1 | (G.sc & 8191) << 1 | (G.od & 63) << 14 | (G.hzOut & 7) << 20 | (G.ruOut & 7) << 23 | (G.li & 3) << 26 | (G.done ? 1 : 0) << 28 | (round & 3) << 29) | 0;
  function newMatch(seed) { return { seed: seed | 0 || 1, t: 0, round: 0, ph: 'ready', pt: 0, w: [0, 0], sc: [0, 0], od: [0, 0], li: [3, 3], hz: [0, 0], ru: [0, 0], dn: [0, 0], rw: -1, win: -2, hist: [], ev: [] }; }
  const roundSeed = (S) => (mix(S.seed, 77 + S.round) % 2000000000) + 1;
  function mstep(S, inp) {
    S.ev = []; S.t++;
    if (S.ph === 'over') return;
    S.pt++;
    if (S.ph === 'ready') { if (S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go' }); } return; }
    if (S.ph === 'gap') {
      if (S.pt < GAP) return;
      if (Math.max(S.w[0], S.w[1]) >= WIN || S.round >= MAXR - 1) { S.ph = 'over'; S.win = S.w[0] > S.w[1] ? 0 : S.w[1] > S.w[0] ? 1 : -1; S.ev.push({ t: 'end', i: S.win }); return; }
      S.round++; S.ph = 'ready'; S.pt = 0; S.sc = [0, 0]; S.od = [0, 0]; S.li = [3, 3]; S.hz = [0, 0]; S.ru = [0, 0]; S.dn = [0, 0]; S.rw = -1; S.ev.push({ t: 'round' }); return;
    }
    for (const s of [0, 1]) {
      const v = inp[s] | 0; if (!(v & 1) || ((v >>> 29) & 3) !== (S.round & 3)) continue;
      S.sc[s] = (v >>> 1) & 8191; S.od[s] = (v >>> 14) & 63; S.hz[s] = (v >>> 20) & 7; S.ru[s] = (v >>> 23) & 7; S.li[s] = (v >>> 26) & 3; S.dn[s] = (v >>> 28) & 1;
    }
    if (S.pt >= ROUND + GRACE || (S.dn[0] && S.dn[1] && S.pt > 60)) {
      const rw = S.sc[0] !== S.sc[1] ? (S.sc[0] > S.sc[1] ? 0 : 1) : S.od[0] !== S.od[1] ? (S.od[0] > S.od[1] ? 0 : 1) : -1;
      S.rw = rw; if (rw >= 0) S.w[rw]++; S.hist.push(S.sc[0], S.sc[1]); S.ph = 'gap'; S.pt = 0; S.ev.push({ t: 'rend', i: rw });
    }
  }

  const API = { F, H, ROUND, PAT, K, KN, RAD, LV, LVN, isVeg, isBad, mix, isqrt, newGame, step, favs, epoch, stars, auto, near, enc, newMatch, mstep, roundSeed, READY, GRACE, GAP, WIN, MAXR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SSS = API;
})(typeof window !== 'undefined' ? window : globalThis);
