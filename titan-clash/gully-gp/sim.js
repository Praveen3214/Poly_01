/* Gully Grand Prix: the rules. An auto-rickshaw dash across the made-up town of Mirchipur.
   Everything here is whole numbers, so two phones compute exactly the same race (see ../net.js).
   The road is a list of 8 m pieces; a racer is a distance along it (d) and a sideways offset (x).
   The course (road, traffic, things on the road) is built from the seed and never changes;
   the state S holds only what moves. Traffic positions are a function of time, so they cost no state. */
(function () {
  'use strict';
  const U = 1024;                 // units in a metre
  const NR = 8;                   // racers on the grid
  const SEG = 8 * U;              // one road piece
  const TOP = 444, BTOP = 584, TTOP = 650;     // units a tick: about 94, 123 and 137 km/h on the dial
  const ACC = 2, BACC = 5, BRK = 9;
  const BMAX = 600, BSEG = 120;   // boost meter: 5 segments, a full meter burns for 5 s
  const CW = 720, CL = 1330;      // half width and half length of an auto
  const READY = 240, CD0 = 60;    // 1 s of "get set", then 3-2-1
  const JINX = 240, SMOKE = 190, SHIELD = 480, MAGNET = 360, TURBO = 150, CHALLAN = 210, HORN = 90, SLIDE = 70;
  const BRKV = 300;               // fastest safe speed over a speed breaker
  const SIGP = 720, SIGA = 330, SIGR = 420;    // signal: green, amber from SIGA, red from SIGR, of SIGP ticks
  const IT = { HORN: 1, TURBO: 2, SHIELD: 3, OIL: 4, SMOKE: 5, MAGNET: 6 };
  const OB = { POT: 1, JINX: 2, BRK: 3, PUD: 4, CRATE: 5, CHAI: 6 };
  const TK = { SC: 1, CAR: 2, BUS: 3, COW: 4, CART: 5, XS: 6 };
  const TBOX = [[0, 0], [920, 420], [2000, 860], [4500, 1250], [640, 1050], [1000, 800], [460, 900]];   // half length, half width by kind
  const SK = { SPIN: 1, HORN: 2, STALL: 3, BUMP: 4 };
  const Z = { START: 0, BAZAAR: 1, SIGNAL: 2, TWOWAY: 3, GULLY: 4, FLY: 5, WORKS: 6, LAKE: 7, MELA: 8, OUT: 9 };
  const ZN = ['Auto Stand', 'Bazaar Road', 'Ghanta Chowk', 'Station Road', 'Purani Gully', 'Flyover', 'Road Works', 'Lake Road', 'Mela Road', 'Mela Ground'];
  /* the road: [pieces, curve (+ is a right turn), zone, half width in metres] */
  const SECT = [
    [14, 0, 0, 5.5],
    [10, 22, 1, 5.5], [6, 0, 1, 5.5], [10, -34, 1, 5.5], [4, 0, 1, 5.5], [8, 28, 1, 5.5],
    [10, 0, 2, 5.5],
    [12, 44, 1, 5.5],
    [10, 0, 3, 5.5], [8, -26, 3, 5.5], [10, 0, 3, 5.5], [8, 30, 3, 5.5],
    [8, -64, 4, 3.9], [6, 0, 4, 3.9], [6, 50, 4, 3.9], [4, 0, 4, 3.9], [6, -50, 4, 3.9], [6, 0, 4, 3.9],
    [6, 0, 5, 4.7], [14, 36, 5, 4.7], [6, 0, 5, 4.7],
    [14, -16, 6, 4.7],
    [10, -44, 7, 5.5], [6, 0, 7, 5.5], [12, 40, 7, 5.5], [6, 0, 7, 5.5], [8, -30, 7, 5.5],
    [10, 10, 8, 6], [24, 0, 8, 6],
    [18, 0, 9, 6]
  ];
  /* two more ways round town. Every course has every stretch once; the road works always follow the flyover. */
  const SECT1 = [
    [14, 0, 0, 5.5],
    [10, 0, 3, 5.5], [8, 30, 3, 5.5], [10, 0, 3, 5.5], [8, -26, 3, 5.5],
    [6, 0, 5, 4.7], [14, -36, 5, 4.7], [6, 0, 5, 4.7],
    [14, 16, 6, 4.7],
    [10, -22, 1, 5.5], [6, 0, 1, 5.5], [10, 34, 1, 5.5], [4, 0, 1, 5.5], [8, -28, 1, 5.5],
    [10, 0, 2, 5.5],
    [10, 44, 7, 5.5], [6, 0, 7, 5.5], [12, -40, 7, 5.5], [6, 0, 7, 5.5], [8, 30, 7, 5.5],
    [8, 64, 4, 3.9], [6, 0, 4, 3.9], [6, -50, 4, 3.9], [4, 0, 4, 3.9], [6, 50, 4, 3.9], [6, 0, 4, 3.9],
    [10, -10, 8, 6], [24, 0, 8, 6],
    [18, 0, 9, 6]
  ];
  const SECT2 = [
    [14, 0, 0, 5.5],
    [10, 40, 7, 5.5], [6, 0, 7, 5.5], [12, -44, 7, 5.5], [6, 0, 7, 5.5], [8, 26, 7, 5.5],
    [8, 58, 4, 3.9], [6, 0, 4, 3.9], [6, -54, 4, 3.9], [4, 0, 4, 3.9], [6, 46, 4, 3.9], [6, 0, 4, 3.9],
    [10, 0, 2, 5.5],
    [10, -26, 1, 5.5], [6, 0, 1, 5.5], [10, 30, 1, 5.5], [4, 0, 1, 5.5], [8, -32, 1, 5.5],
    [10, 0, 3, 5.5], [8, 28, 3, 5.5], [10, 0, 3, 5.5], [8, -30, 3, 5.5],
    [6, 0, 5, 4.7], [14, 34, 5, 4.7], [6, 0, 5, 4.7],
    [14, -18, 6, 4.7],
    [10, 12, 8, 6], [24, 0, 8, 6],
    [18, 0, 9, 6]
  ];
  const SECTS = [SECT, SECT1, SECT2], NK = 3;
  const CN = ['Mirchipur Darshan', 'Shaam ki Sawari', 'Baarish Express'], CD = ['The town tour by day', 'The long way round at dusk', 'Monsoon run: puddles everywhere'];
  /* which course a seed gives, and a seed that gives the course you want */
  const kindOf = seed => (((seed | 0) % NK) + NK) % NK;
  const seedFor = (kind, raw) => { raw = (raw >>> 0) % 600000000 + 1; return raw * NK + kind; };
  /* computer drivers: how far they look (m), top speed (of 256), stops at red (of 100), slows for breakers (of 100),
     ticks to adapt to reversed steering, lane noise, boost they save up before using, item delay */
  const LV = [
    { look: 20, top: 190, obey: 55, brk: 30, react: 150, err: 680, bmin: 640, idl: 460, miss: 16 },
    { look: 32, top: 228, obey: 85, brk: 70, react: 80, err: 300, bmin: 360, idl: 200, miss: 6 },
    { look: 46, top: 251, obey: 97, brk: 95, react: 30, err: 110, bmin: 240, idl: 90, miss: 2 }
  ];
  const LVN = ['Learner', 'Regular', 'Ustad'];
  /* computer drivers ease off when they lead the front player: [most they slow (of 256), lead in metres where it starts, metres over which it grows] */
  const BAND = [[84, 8, 70], [42, 30, 100], [13, 150, 1]];

  /* ---------- courses made from a real map ("Race near me") ----------
     A custom course keeps the town's ten stretches, each once, but in its own order, with its own bends and names.
     The spec is plain whole numbers and short strings (see ../gully-gp/near.js); it is checked hard here because it can
     arrive from another phone. It is registered once and the race state only carries its number (S.cc). */
  const BLK = [[14, 5.5], [50, 5.5], [10, 5.5], [36, 5.5], [36, 3.9], [26, 4.7], [14, 4.7], [42, 5.5], [34, 6], [18, 6]];   // pieces and half width of each stretch
  const CNP = 280;                // pieces in a custom course (2240 m of road, the line at 2096 m)
  const NAME = /^[\p{L}\p{M}\p{N} .,\-()\/]{1,28}$/u;
  const okName = s => typeof s === 'string' && NAME.test(s) && /[\p{L}\p{N}]/u.test(s) && s === s.trim();
  const isInt = (v, lo, hi) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  /* returns a clean copy of a good spec, or null */
  function validCourse(sp) {
    try {
      if (!sp || typeof sp !== 'object' || Array.isArray(sp) || sp.v !== 1) return null;
      if (!okName(sp.nm) || !isInt(sp.lk, 0, 2)) return null;
      if (!Array.isArray(sp.o) || sp.o.length !== 6 || sp.o.slice().sort().join() !== '1,2,3,4,5,7' || !sp.o.every(v => isInt(v, 1, 7))) return null;
      if (!Array.isArray(sp.cv) || sp.cv.length !== CNP || !sp.cv.every(v => isInt(v, -64, 64))) return null;
      if (!Array.isArray(sp.zn) || sp.zn.length !== 10 || !sp.zn.every(okName)) return null;
      if (!Array.isArray(sp.pl) || sp.pl.length > 12) return null;
      for (const q of sp.pl) if (!Array.isArray(q) || q.length !== 4 || !isInt(q[0], 0, 2096) || !isInt(q[1], 0, 1) || !isInt(q[2], 0, 15) || !okName(q[3])) return null;
      if (!Array.isArray(sp.mp) || sp.mp.length > 160 || sp.mp.length < 4 || (sp.mp.length & 1) || !sp.mp.every(v => isInt(v, -6000, 6000))) return null;
      return { v: 1, nm: sp.nm, lk: sp.lk, o: sp.o.slice(), cv: sp.cv.slice(), zn: sp.zn.slice(), pl: sp.pl.map(q => q.slice()), mp: sp.mp.slice() };
    } catch (e) { return null; }
  }
  const custom = new Map();
  function hashCourse(sp) { const t = JSON.stringify(sp); let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } h = (h | 0) & 0x3fffffff; return h || 1; }
  /* registers a spec; returns its number (never 0), or 0 if the spec is bad */
  function setCustom(sp) { const c = validCourse(sp); if (!c) return 0; const h = hashCourse(c); custom.set(h, c); if (custom.size > 8) custom.delete(custom.keys().next().value); return h; }
  const getCustom = h => custom.get(h) || null;
  function customSect(sp) {
    const order = [0]; for (const z of sp.o) { order.push(z); if (z === 5) order.push(6); } order.push(8, 9);
    const out = []; let i = 0;
    for (const z of order) { const [n, w] = BLK[z]; for (let k = 0; k < n; k++, i++) out.push([1, z === 0 || z === 9 ? 0 : sp.cv[i], z, w]); }
    return out;
  }

  /* ---------- the course ---------- */
  const cache = new Map();
  const courseOf = S => course(S.seed, S.cc);
  function course(seed, cc) {
    const sp = cc ? custom.get(cc) : null, key = sp ? seed + '/' + cc : seed;
    let C = cache.get(key); if (C) return C;
    let rs = (seed | 0) || 1;
    const rn = n => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; rs |= 0; return (rs >>> 0) % n; };
    const cv = [], xl = [], xr = [], zn = [], za = [], zb = [];
    const kind = sp ? sp.lk : kindOf(seed), wet = kind === 2;
    for (const [n, c, z, w] of sp ? customSect(sp) : SECTS[kind]) for (let k = 0; k < n; k++) { cv.push(c); xr.push(Math.round(w * U)); zn.push(z); }
    const n = cv.length;
    for (let p = 0; p < 3; p++) { const o = cv.slice(); for (let i = 1; i < n - 1; i++) cv[i] = (o[i - 1] + 2 * o[i] + o[i + 1] + 2) >> 2; }
    for (let p = 0; p < 2; p++) { const o = xr.slice(); for (let i = 1; i < n - 1; i++) xr[i] = (o[i - 1] + 2 * o[i] + o[i + 1] + 2) >> 2; }
    for (let i = 0; i < n; i++) xl.push(-xr[i]);
    for (let z = 0; z < 10; z++) { za.push(zn.indexOf(z) * SEG); zb.push((zn.lastIndexOf(z) + 1) * SEG); }
    // road works close the right half of the road, with a taper at each end
    { const a = zn.indexOf(Z.WORKS), b = zn.lastIndexOf(Z.WORKS); for (let i = a; i <= b + 1; i++) { const f = Math.min(i - a, b + 1 - i), w = xr[i]; xr[i] = f >= 4 ? 400 : w - (((w - 400) * f / 4) | 0); } }
    const L = za[Z.OUT], END = n * SEG - 2 * SEG;
    C = { seed, cc: sp ? cc : 0, sp, zname: sp ? sp.zn : ZN, kind, wet: wet ? 1 : 0, n, cv, xl, xr, zn, za, zb, L, END, ob: [], tr: [], nchai: 0 };
    C.sig = { d: za[Z.SIGNAL] + 5 * SEG, off: rn(SIGP) };
    const lo = d => wallLo(C, d) + CW + 250, hi = d => wallHi(C, d) - CW - 250;
    const lane = (d, li) => { const a = lo(d), b = hi(d); return a + (((b - a) * li / 4) | 0); };
    const put = (k, d, x, r) => C.ob.push({ k, d, x, r, i: 0 });
    // crate rows at fixed places, four across
    const rows = [za[1] + 150 * U, za[2] + 70 * U, za[3] + 140 * U, zb[4] - 20 * U, za[5] + 120 * U, za[7] + 150 * U, za[8] + 30 * U];
    for (const d of rows) for (let k = 0; k < 4; k++) { const a = lo(d), b = hi(d); put(OB.CRATE, d, a + (((b - a) * (1 + 2 * k) / 8) | 0), 1000); }
    const nearRow = d => rows.some(r => Math.abs(r - d) < 18 * U);
    // one thing at most in each 14 m slot, so nothing overlaps and there is always a way through
    const W = [null,
      [[0, 4], [OB.POT, 3], [OB.CHAI, 3], [OB.JINX, 1]],
      null,
      [[0, 4], [OB.POT, 2], [OB.CHAI, 4]],
      [[0, 3], [OB.POT, 2], [OB.JINX, 2], [OB.PUD, 1], [OB.CHAI, 2]],
      [[0, 3], [OB.CHAI, 4]],
      [[0, 4], [OB.CHAI, 2], [OB.POT, 1]],
      [[0, 3], [OB.POT, 2], [OB.PUD, 3], [OB.JINX, 2], [OB.CHAI, 3]],
      [[0, 6], [OB.CHAI, 3]]];
    if (wet) for (const z of [1, 3, 4, 7, 8]) { W[z] = W[z].filter(w => w[0] !== OB.PUD && w[0] !== OB.POT).concat([[OB.PUD, 3], [OB.POT, 1]]); }
    const brk = [za[4] + 44 * U, za[4] + 150 * U, za[8] + 12 * U];
    C.brk = brk;
    for (const d of brk) put(OB.BRK, d, 0, 0);
    const chai = (d, x) => { for (let k = 0; k < 4; k++) { const dd = d + k * 3 * U; put(OB.CHAI, dd, Math.max(lo(dd), Math.min(hi(dd), x)), 800); } };
    chai(70 * U, 0);
    for (let z = 1; z <= 8; z++) {
      if (!W[z]) continue;
      const tot = W[z].reduce((s, w) => s + w[1], 0);
      for (let d = za[z] + 20 * U; d < zb[z] - 16 * U && d < L - 40 * U; d += 14 * U) {
        let r = rn(tot), k = 0; for (const w of W[z]) { if (r < w[1]) { k = w[0]; break; } r -= w[1]; }
        let li = rn(5);
        if (!k || nearRow(d) || brk.some(b => d > b - 24 * U && d < b + 14 * U) || Math.abs(d - C.sig.d) < 40 * U) continue;
        if (z === Z.TWOWAY && k === OB.POT) li = rn(2);
        const x = lane(d + 4 * U, li);
        if (k === OB.CHAI) chai(d, x);
        else if (k === OB.PUD) { put(OB.PUD, d + 2 * U, x, 2100); put(OB.PUD, d + 6 * U, x + (rn(2) ? 500 : -500), 2100); }
        else if (k === OB.POT) put(OB.POT, d + 4 * U, x, 950);
        else put(OB.JINX, d + 4 * U, li === 0 ? lane(d, 1) : li === 4 ? lane(d, 3) : x, 760);
      }
    }
    C.ob.sort((a, b) => a.d - b.d || a.x - b.x);
    C.ob.forEach((o, i) => { if (o.k === OB.CHAI) o.i = C.nchai++; });
    C.ob.push({ k: 0, d: 1 << 30, x: 0, r: 0, i: 0 });   // a stop so a pointer never runs off the end
    /* traffic. Movers that go our way never loop: they are placed so that a racer at a fair pace meets them
       where they belong. m is that meeting place. */
    const REF = 418;   // a fair pace, units a tick
    const mover = (k, m, sp, li, amp) => { const t = (m / REF) | 0, d0 = m - sp * t; if (d0 < 70 * U) return; C.tr.push({ k, d0, sp, li, a: 0, b: 0, amp, per: 240 + rn(240), ph: rn(480), x: 0 }); };
    for (let i = 0; i < 10; i++) mover(TK.SC, za[1] + (30 + rn(250)) * U, 150 + rn(70), rn(5), 300 + rn(300));
    for (let i = 0; i < 4; i++) mover(TK.SC, za[3] + (10 + rn(270)) * U, 150 + rn(60), rn(2), 200);
    for (let i = 0; i < 3; i++) mover(TK.SC, za[4] + (30 + rn(240)) * U, 130 + rn(40), rn(5), 250);
    for (let i = 0; i < 3; i++) mover(TK.CAR, za[5] + (30 + i * 60 + rn(40)) * U, 250 + rn(40), 1 + rn(3), 0);
    for (let i = 0; i < 2; i++) mover(TK.BUS, za[7] + (60 + i * 130 + rn(50)) * U, 130 + rn(20), 1 + 2 * i, 0);
    for (let i = 0; i < 5; i++) mover(TK.SC, za[7] + (20 + rn(300)) * U, 150 + rn(60), rn(5), 300);
    // the scooter crowd on Mela Road: rows 11 m apart, two scooters a row
    for (let r = 0; r < 17; r++) { const a = rn(5); let b = (a + 2 + rn(2)) % 5; const m = za[8] + (26 + r * 13) * U; mover(TK.SC, m + rn(2 * U), 170 + rn(24), a, 220); mover(TK.SC, m + 4 * U + rn(2 * U), 170 + rn(24), b, 220); }
    // things that stay where they are
    const still = (k, d, li, amp, per) => C.tr.push({ k, d0: d, sp: 0, li, a: 0, b: 0, amp, per: per || 600, ph: rn(600), x: 0 });
    still(TK.BUS, za[1] + 112 * U, 0, 0);
    still(TK.CART, za[4] + 96 * U, 4, 0); still(TK.CART, za[4] + 200 * U, 0, 0);
    still(TK.COW, za[4] + 128 * U, 2, 1900, 660); still(TK.COW, za[7] + 236 * U, 2, 2600, 720);
    // oncoming traffic on Station Road loops inside its stretch
    for (let i = 0; i < 9; i++) C.tr.push({ k: i % 3 === 0 ? TK.CAR : TK.SC, d0: rn(300) * U, sp: -(170 + rn(70)), li: 3 + (i & 1), a: za[3] + 6 * U, b: zb[3] - 6 * U, amp: 0, per: 600, ph: 0, x: 0 });
    // cross traffic that runs while our signal is red
    for (let i = 0; i < 4; i++) C.tr.push({ k: TK.XS, d0: C.sig.d + (3 + 2 * i) * U, sp: 0, li: i, a: 0, b: 0, amp: 0, per: 600, ph: i * 48 + rn(20), x: 0 });
    cache.set(key, C); if (cache.size > 6) cache.delete(cache.keys().next().value);
    return C;
  }
  function wallLo(C, d) { const i = d < 0 ? 0 : (d / SEG) | 0; if (i >= C.n - 1) return C.xl[C.n - 1]; return C.xl[i] + (((C.xl[i + 1] - C.xl[i]) * (d - i * SEG) / SEG) | 0); }
  function wallHi(C, d) { const i = d < 0 ? 0 : (d / SEG) | 0; if (i >= C.n - 1) return C.xr[C.n - 1]; return C.xr[i] + (((C.xr[i + 1] - C.xr[i]) * (d - i * SEG) / SEG) | 0); }
  const curveAt = (C, d) => C.cv[d < 0 ? 0 : Math.min(C.n - 1, (d / SEG) | 0)];
  const zoneAt = (C, d) => C.zn[d < 0 ? 0 : Math.min(C.n - 1, (d / SEG) | 0)];
  const signal = (C, t) => { const c = (t + C.sig.off) % SIGP; return c >= SIGR ? 2 : c >= SIGA ? 1 : 0; };
  /* where traffic vehicle j is at race tick t: fills o.d, o.x, o.on (can be hit) */
  function trafficAt(C, j, t, o) {
    const T = C.tr[j], B = TBOX[T.k]; let d, x, on = 1;
    if (T.k === TK.XS) {   // crosses the junction during red, otherwise waits off the road
      const c = (t + C.sig.off) % SIGP, lo = wallLo(C, T.d0), hi = wallHi(C, T.d0), q = c - SIGR - T.ph;
      d = T.d0; const span = hi - lo + 6 * U;
      if (q < 0 || q * 62 > span) { x = (T.li & 1) ? hi + 3 * U : lo - 3 * U; on = 0; } else x = (T.li & 1) ? hi + 3 * U - q * 62 : lo - 3 * U + q * 62;
      o.d = d; o.x = x; o.on = on; return o;
    }
    if (T.sp < 0) { const span = T.b - T.a, p = (T.d0 - T.sp * t) % span; d = T.b - p; if (p < 8 * U || p > span - 8 * U) on = 0; }
    else { d = T.d0 + T.sp * t; if (d > C.L + 30 * U) { d = C.L + 30 * U; on = 0; } }
    const lo = wallLo(C, d) + B[1] + 200; let hi = wallHi(C, d) - B[1] - 200;
    if (T.sp > 0 && d > C.za[Z.TWOWAY] && d < C.zb[Z.TWOWAY]) {   // on the two-way road, traffic going our way keeps to the left half
      const e = Math.min(d - C.za[Z.TWOWAY], C.zb[Z.TWOWAY] - d, 20 * U), h2 = -B[1] - 200;
      if (h2 < hi) hi += ((h2 - hi) * e / (20 * U)) | 0;
    }
    x = lo + (((hi - lo) * T.li / 4) | 0);
    if (T.amp) { const q = (t + T.ph) % T.per, h = T.per >> 1, w = q < h ? q : T.per - q; x += (T.amp * (2 * w - h) / h) | 0; x = x < lo ? lo : x > hi ? hi : x; }
    o.d = d; o.x = x; o.on = on; return o;
  }

  /* ---------- a race ---------- */
  /* o: humans 0, 1 or 2 (they are racers 0 and 1), lv rival level 0..2 */
  function newRace(seed, o) {
    o = o || {}; const hm = o.humans == null ? 1 : o.humans, lv = o.lv == null ? 1 : o.lv, cc = o.course && custom.has(o.course) ? o.course : 0, C = course(seed, cc);
    const S = { seed, cc, hm, lv, all: o.all ? 1 : 0, t: 0, ph: 'ready', pt: 0, rs: (seed ^ 0x5bd1e995) | 0 || 7, r: [], oil: [], ck: [], nf: 0, ft: 0, ot: 0, win: -1, ev: [] };
    for (let i = 0; i < (C.nchai + 31) >> 5; i++) S.ck.push(0);
    // grid: two columns, humans share the third row (one human takes the right of it)
    const slots = hm === 2 ? [4, 5, 0, 1, 2, 3, 6, 7] : hm === 1 ? [5, 0, 1, 2, 3, 4, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    for (let i = 0; i < NR; i++) {
      const s = slots[i], cpu = i >= hm;
      S.r.push({ d: 46 * U - (s >> 1) * 5 * U - (s & 1) * 2 * U, x: (s & 1) ? 1700 : -1700, v: 0, vx: 0, bo: 0, it: 0, sq: 0, oi: 0,
        st: 0, sk: 0, sh: 0, jx: 0, sm: 0, mg: 0, ch: 0, sl: 0, tb: 0, gh: 0, fin: 0, pl: 0, ws: 0, nm: 0, fs: 0, ps: 0, sp: 0, bz: 0, bn: 0,
        cpu: cpu ? 1 : 0, lv: cpu ? (o.lvs ? o.lvs[i] : hm === 0 ? i % 3 : lv) : 0, tx: 0, au: 0, ao: 0, ar: cpu ? rnd(S, 1 << 20) : 0, by: -1 });
    }
    return S;
  }
  function rnd(S, n) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % n; }
  /* input: bits 0-2 steer (0 straight, 1-3 left: a touch, half, full lock; 4-6 the same to the right), bit 3 brake, bit 4 boost,
     bits 5-6 item counter. steer is -3..3. Inside the race steering is counted in sixths of full lock, so the computer
     drivers (bits 8-11 of what they press) can use half lock as well. */
  const enc = (steer, brake, boost, seq) => { steer = steer < -3 ? -3 : steer > 3 ? 3 : steer | 0; return (steer < 0 ? -steer : steer > 0 ? steer + 3 : 0) | (brake ? 8 : 0) | (boost ? 16 : 0) | ((seq & 3) << 5); };
  const STEER = [0, -2, -4, -6, 2, 4, 6, 0];
  const aiEnc = (s, brake, boost) => enc(s < 0 ? (s < -1 ? -3 : -2) : s > 0 ? (s > 1 ? 3 : 2) : 0, brake, boost, 0) | ((s * 3 + 6) << 8);
  function place(S, i) { const a = S.r[i]; let p = 1; for (let j = 0; j < NR; j++) { if (j === i) continue; const b = S.r[j]; if (a.fin ? (b.fin && (b.pl < a.pl)) : (b.fin || b.d > a.d || (b.d === a.d && j < i))) p++; } return p; }

  const TP = { d0: new Int32Array(128), d1: new Int32Array(128), x: new Int32Array(128), on: new Uint8Array(128) }, tmp = { d: 0, x: 0, on: 0 };
  const WT = [null, [0, 0, 4, 5, 2, 3], [3, 2, 3, 3, 2, 2], [4, 4, 2, 2, 3, 2], [4, 6, 1, 1, 3, 2]];   // item weights by place band: horn, turbo, shield, oil, smoke, magnet

  function hit(S, r, i, kind, ticks, e, a) {   // something knocks racer i about; a garland takes one blow
    if (r.sh > 0) { r.sh = 0; r.gh = 45; S.ev.push({ t: 'block', i }); return false; }
    r.st = ticks; r.sk = kind; if (e) S.ev.push({ t: e, i, a: a || 0 }); return true;
  }
  function useItem(S, C, r, i) {
    const it = r.it; if (!it || r.st > 0 || r.fin) return;
    r.it = 0; let tg = -1;
    if (it === IT.HORN || it === IT.SMOKE) {
      let best = 1 << 30;
      for (let j = 0; j < NR; j++) { const q = S.r[j]; if (j === i || q.fin) continue; const g = q.d - r.d; if (g > 0 && g < 90 * U && g < best) { best = g; tg = j; } }
      if (tg < 0 && it === IT.SMOKE) { best = 1 << 30; for (let j = 0; j < NR; j++) { const q = S.r[j]; if (j === i || q.fin) continue; const g = r.d - q.d; if (g >= 0 && g < 40 * U && g < best) { best = g; tg = j; } } }
    }
    S.ev.push({ t: 'use', i, a: it + (tg + 1) * 8 });
    if (it === IT.HORN) { if (tg >= 0) { const q = S.r[tg]; q.by = i; hit(S, q, tg, SK.HORN, HORN, 'horned'); } }
    else if (it === IT.SMOKE) { if (tg >= 0) { const q = S.r[tg]; q.by = i; if (q.sh > 0) { q.sh = 0; S.ev.push({ t: 'block', i: tg }); } else { q.sm = SMOKE; S.ev.push({ t: 'smoked', i: tg }); } } }
    else if (it === IT.TURBO) r.tb = TURBO;
    else if (it === IT.SHIELD) r.sh = SHIELD;
    else if (it === IT.MAGNET) r.mg = MAGNET;
    else if (it === IT.OIL) { if (S.oil.length >= 6) S.oil.shift(); S.oil.push({ d: r.d - 3 * U, x: r.x, t: S.t, by: i }); }
  }

  /* what a computer driver presses this tick */
  function ai(S, C, r, i) {
    const P = LV[r.lv], smoke = r.sm > 0, look = (smoke ? P.look * 35 / 100 | 0 : P.look) * U + r.v * 20;
    if ((S.t + i) % 3) return r.ao;
    const d = r.d, da = d + 14 * U;
    const lo = Math.max(wallLo(C, d), wallLo(C, da), wallLo(C, d + 30 * U)) + CW + 450, hi = Math.min(wallHi(C, d), wallHi(C, da), wallHi(C, d + 30 * U)) - CW - 450;
    const cva = curveAt(C, d + 20 * U), zone = zoneAt(C, d);
    const line = Math.max(lo, Math.min(hi, cva * 40));
    let best = 1 << 30, bx = r.x, nearest = 1 << 30;
    const want = r.it === 0, thirsty = r.bo < BMAX - BSEG;
    for (let k = 0; k < 7; k++) {
      const lx = lo + (((hi - lo) * k / 6) | 0);
      let c = (Math.abs(lx - r.x) >> 5) + (Math.abs(lx - r.tx) >> 4) + (Math.abs(lx - line) >> 6) + ((Math.imul(S.t >> 6, 73856093) ^ Math.imul(i + 1, 19349663) ^ Math.imul(k + 1, 83492791) ^ r.ar) >>> 0) % P.err;
      if (zone === Z.TWOWAY && lx > -CW) c += r.lv === 2 && r.bo < BSEG * 2 ? 150 : 900;
      for (let j = 0; j < C.tr.length; j++) {
        if (!TP.on[j]) continue;
        const T = C.tr[j], B = TBOX[T.k]; let rel = TP.d1[j] - d;
        const reach = T.sp < 0 ? look * 2 : T.sp === 0 ? look + 6 * U : look;
        if (rel < -B[0] - CL || rel > reach) continue;
        const gap = Math.abs(lx - TP.x[j]) - B[1] - CW - (T.k === TK.COW ? 900 : 250);
        if (gap < 0) { c += 900 + (((reach - rel) * 3000 / reach) | 0); if (rel < nearest && Math.abs(r.x - TP.x[j]) < B[1] + CW + 200) nearest = rel; }
        else {
          if (gap < 500) c += 200;
          // a lane on the far side of something close: no room to cut across in front of it
          const ox = TP.x[j] - r.x; if ((ox > 0 ? lx > TP.x[j] : lx < TP.x[j]) && rel > 0 && rel - B[0] - CL < (Math.abs(ox) + B[1] + CW) * (T.sp < 0 ? 7 : 4)) c += 2600;
        }
      }
      for (let q = r.oi; ; q++) {
        const o = C.ob[q]; if (o.d > d + look) break;
        if (o.k === OB.BRK) continue;
        const gap = Math.abs(lx - o.x) - o.r - CW;
        if (o.k === OB.CRATE) { if (want && gap < -300) c -= 420; }
        else if (o.k === OB.CHAI) { if (thirsty && gap < -200 && !((S.ck[o.i >> 5] >> (o.i & 31)) & 1)) c -= 110; }
        else if (gap < 150) c += o.k === OB.POT ? 700 : o.k === OB.PUD ? 500 : 1500;
      }
      for (const o of S.oil) { const rel = o.d - d; if (rel > 0 && rel < look && Math.abs(lx - o.x) < 900 + CW) c += 1500; }
      for (let j = 0; j < NR; j++) {
        if (j === i) continue; const q = S.r[j], rel = q.d - d; if (rel < 1 * U || rel > 22 * U || q.fin) continue;
        const gx = Math.abs(lx - q.x);
        if (gx < 2 * CW + 200) c += rel < 9 * U && q.v < r.v + 10 ? 700 : -60;
      }
      if (c < best) { best = c; bx = lx; }
    }
    r.tx = bx;
    if (smoke) r.tx += ((S.t >> 5) + i) & 1 ? 900 : -900;
    // steer towards the lane, leading a little
    const ml = ((r.v > TOP ? TOP + ((r.v - TOP) >> 1) : r.v) * 59 >> 8) + 1, dr = (curveAt(C, d) * r.v >> 6) * r.v >> 12, e = r.tx - r.x;
    const wantv = (e > 900 ? 900 : e < -900 ? -900 : e) / 7 + dr | 0;     // sideways speed that gets there, plus what the bend takes away
    let s = wantv * 4 > ml * 3 ? 2 : wantv * 4 > ml ? 1 : wantv * 4 < -ml * 3 ? -2 : wantv * 4 < -ml ? -1 : 0;
    if (r.jx > 0 && JINX - r.jx >= P.react) s = -s;     // has worked out that left is right
    let brake = 0, boost = 0;
    const sd = ((r.v * r.v / (2 * BRK)) | 0) + 3 * U;
    // the signal
    const ds = C.sig.d - d;
    if (ds > 0 && ds < sd + 12 * U && (r.ar % 100) < P.obey) {
      const eta = r.v > 40 ? (ds / r.v) | 0 : 0, c = (S.t + eta + C.sig.off) % SIGP;
      if (c >= SIGR - 6 && c < SIGP - 20 && ds < sd + 2 * U) brake = 1;
    }
    // speed breakers
    if (((r.ar >> 8) % 100) < P.brk && r.v > BRKV) for (const b of C.brk) { const g = b - d; if (g > 0 && g < (((r.v * r.v - BRKV * BRKV) / (2 * BRK)) | 0) + 3 * U) brake = 1; }
    // boxed in
    if (nearest < 7 * U && r.v > 260) brake = 1;
    if (!brake && r.bo > 0 && r.st === 0) {
      const was = (r.ao >> 4) & 1, cnow = Math.abs(curveAt(C, d + 10 * U));
      if (was ? cnow < 56 && best < 1300 : (r.bo >= P.bmin && cnow < 30 && best < 900 && !(ds > 0 && ds < 120 * U && signal(C, S.t) > 0) && zone !== Z.WORKS)) boost = 1;
      for (const b of C.brk) { const g = b - d; if (g > 0 && g < 70 * U) boost = 0; }
    }
    // items
    let use = 0;
    if (r.it) {
      if (r.au > 0) r.au -= 3;
      else {
        const it = r.it; let ahead = 0, behind = 0;
        for (let j = 0; j < NR; j++) { if (j === i) continue; const g = S.r[j].d - d; if (S.r[j].fin) continue; if (g > 0 && g < 80 * U) ahead = 1; if (g < 0 && g > -22 * U) behind = 1; }
        if (it === IT.SHIELD || it === IT.MAGNET) use = 1;
        else if (it === IT.TURBO) use = Math.abs(cva) < 30 && best < 900 ? 1 : 0;
        else if (it === IT.OIL) use = behind || r.au < -360 ? 1 : 0;
        else use = ahead || (it === IT.SMOKE && behind) || r.au < -600 ? 1 : 0;
      }
    }
    r.ao = aiEnc(s, brake, boost) | (use ? 128 : 0);
    return r.ao;
  }

  function step(S, inp) {
    S.ev = []; const C = course(S.seed, S.cc);
    const over = S.ph === 'over';
    if (S.ph === 'ready') {
      S.pt++;
      if (S.pt === CD0 || S.pt === CD0 + 60 || S.pt === CD0 + 120) S.ev.push({ t: 'cd' + (3 - (S.pt - CD0) / 60) });
      for (let i = 0; i < NR; i++) {
        const r = S.r[i]; let boost = 0;
        if (!r.cpu) { const m = inp[i] | 0; boost = (m >> 4) & 1; r.sq = (m >> 5) & 3; }
        else if (S.pt === CD0 + 100 && rnd(S, 100) < LV[r.lv].miss) boost = 1;
        if (boost && S.pt >= CD0 && S.pt < READY && !r.fs) { r.fs = 1; S.ev.push({ t: 'false', i }); }
        r.bz = boost;
      }
      if (S.pt >= READY) { S.ph = 'race'; S.pt = 0; S.ev.push({ t: 'go' }); for (let i = 0; i < NR; i++) { const r = S.r[i]; if (r.fs) { r.st = 70; r.sk = SK.STALL; } } }
      return;
    }
    S.t++; S.pt++;
    const t = S.t, nt = C.tr.length;
    for (let j = 0; j < nt; j++) { trafficAt(C, j, t - 1, tmp); TP.d0[j] = tmp.d; trafficAt(C, j, t, tmp); TP.d1[j] = tmp.d; TP.x[j] = tmp.x; TP.on[j] = tmp.on; }
    const red = signal(C, t) === 2;
    // rubber band, kept mild: the pack eases off or presses on by 3% when far from the humans
    let hf = 0, hb = 1 << 30; for (let i = 0; i < S.hm; i++) { const q = S.r[i]; if (q.d > hf) hf = q.d; if (q.d < hb) hb = q.d; }
    for (let i = 0; i < NR; i++) {
      const r = S.r[i];
      let m = r.fin ? (r.v > 60 ? 8 : 0) : r.cpu ? ai(S, C, r, i) : (inp[i] | 0);
      let s = r.cpu && !r.fin ? ((m >> 8) & 15) - 6 : STEER[m & 7]; const brake = (m >> 3) & 1; let boost = (m >> 4) & 1;
      if (!r.cpu) { const sq = (m >> 5) & 3; if (sq !== r.sq) { r.sq = sq; if (sq) useItem(S, C, r, i); } if (boost && !r.bz && S.pt <= 15 && !over && !r.fs && !r.ps) { r.ps = 1; r.tb = 45; S.ev.push({ t: 'perfect', i }); } r.bz = boost; }
      else if (m & 128) { useItem(S, C, r, i); r.ao &= ~128; }
      if (r.sh > 0) r.sh--; if (r.jx > 0) r.jx--; if (r.sm > 0) r.sm--; if (r.mg > 0) r.mg--; if (r.ch > 0) r.ch--; if (r.sl > 0) r.sl--; if (r.tb > 0) r.tb--; if (r.gh > 0) r.gh--;
      if (r.jx > 0) s = -s;
      let top = TOP, acc = ACC; r.sp = 0;
      if (r.cpu && !r.fin) { top = TOP * LV[r.lv].top >> 8; top += (i % 3) * 4 - 4; if (S.hm) { const E = BAND[r.lv], gap = r.d - hf - E[1] * U; if (r.d < hb - 150 * U) top += 13; else if (gap > 0) top -= Math.min(E[0], (gap * E[0] / (E[2] * U)) | 0); } }
      // slipstream: tucked in behind another racer
      for (let j = 0; j < NR; j++) { if (j === i) continue; const q = S.r[j], g = q.d - r.d; if (g > 3 * U && g < 13 * U && Math.abs(q.x - r.x) < 1200 && q.v > 200 && !q.fin) { r.sp = 1; break; } }
      if (r.sp && !r.fin) { top += 26; if (t & 1) r.bo = Math.min(BMAX, r.bo + 1); }
      const zone = zoneAt(C, r.d);
      r.ws = zone === Z.TWOWAY && r.x > 300 && r.v > 300 && r.d > C.za[Z.TWOWAY] + 10 * U ? 1 : 0;
      if (r.ws && (t & 1)) r.bo = Math.min(BMAX, r.bo + 1);
      if (r.st > 0) {
        r.st--; boost = 0;
        if (r.sk === SK.STALL) { r.v = 0; s = 0; }
        else if (r.sk === SK.SPIN) { r.v = Math.max(70, r.v - 14); s = 0; }
        else if (r.sk === SK.BUMP) s = 0;
        else { top = TOP * 2 / 5 | 0; if (s > 3) s = 3; if (s < -3) s = -3; }
        if (r.st === 0) r.sk = 0;
      }
      if (r.ch > 0) { top = Math.min(top, TOP * 45 / 100 | 0); boost = 0; }
      else if (r.tb > 0) { top = TTOP; acc = BACC + 2; }
      else if (boost && r.bo > 0 && !r.fin) { r.bo = Math.max(0, r.bo - 2); top = BTOP + (r.sp ? 16 : 0); acc = BACC; }
      else boost = 0;
      r.bn = boost || r.tb > 0 ? 1 : 0;
      if (r.sk === SK.STALL || r.sk === SK.SPIN) { /* speed already set */ }
      else if (brake) r.v = Math.max(0, r.v - BRK);
      else if (r.v < top) r.v = Math.min(top, r.v + acc);
      else if (r.v > top) r.v = Math.max(top, r.v - 4);
      // sideways
      // sideways speed grows with road speed, but only half as fast above normal top speed, so a boost is not twitchy;
      // braking lets the auto turn in a little tighter
      const lv = r.v > TOP ? TOP + ((r.v - TOP) >> 1) : r.v, maxLat = (lv * 59 >> 8) + (brake && r.v > 80 ? 24 : 0), target = (s * maxLat / 6) | 0, grip = r.sl > 0 ? 2 : 9;
      if (r.vx < target) r.vx = Math.min(target, r.vx + grip); else if (r.vx > target) r.vx = Math.max(target, r.vx - grip);
      let drift = (curveAt(C, r.d) * r.v >> 6) * r.v >> 12; if (r.sl > 0) drift += drift >> 1;
      const d0 = r.d;
      r.x += r.vx - drift; r.d += r.v;
      const lo = wallLo(C, r.d) + CW, hi = wallHi(C, r.d) - CW;
      if (r.x < lo || r.x > hi) {
        const into = r.x < lo ? -(r.vx - drift) : r.vx - drift;
        r.x = r.x < lo ? lo : hi;
        if (into > 70 && r.v > 200) { r.v = r.v * 215 >> 8; r.vx = -(r.vx >> 1); S.ev.push({ t: 'wall', i }); }
        else if (r.v > 170) { r.v = r.v * 251 >> 8; if (t % 8 === 0) S.ev.push({ t: 'scrape', i }); r.vx = 0; }
      }
      if (r.fin) { if (r.d > C.END) { r.d = C.END; r.v = 0; } continue; }
      // things on the road, each met once as it is passed
      const reach = r.mg > 0 ? 3200 : 0;
      for (; C.ob[r.oi].d <= r.d; r.oi++) {
        const o = C.ob[r.oi], gx = Math.abs(r.x - o.x);
        if (o.k === OB.BRK) { if (r.v > BRKV) { r.v = 200; S.ev.push({ t: 'breaker', i }); } }
        else if (o.k === OB.CRATE) { if (gx < o.r + CW + reach && !r.it) { const p = place(S, i), w = WT[p === 1 ? 1 : p <= 3 ? 2 : p <= 6 ? 3 : 4]; let tot = 0; for (const x of w) tot += x; let q = rnd(S, tot), k = 0; while (q >= w[k]) q -= w[k++]; r.it = k + 1; r.au = 40 + rnd(S, LV[r.lv].idl); S.ev.push({ t: 'pick', i, a: r.it }); } }
        else if (o.k === OB.CHAI) { if (gx < o.r + CW + reach && !((S.ck[o.i >> 5] >> (o.i & 31)) & 1)) { S.ck[o.i >> 5] |= 1 << (o.i & 31); r.bo = Math.min(BMAX, r.bo + BSEG); S.ev.push({ t: 'chai', i }); } }
        else if (gx < o.r + CW - 150 && r.gh === 0) {
          if (o.k === OB.POT) { r.v = r.v * 154 >> 8; r.vx += (o.i + r.oi) & 1 ? 45 : -45; S.ev.push({ t: 'pot', i }); }
          else if (o.k === OB.PUD) { if (r.sl === 0) S.ev.push({ t: 'puddle', i }); r.sl = SLIDE; r.vx += r.x > o.x ? 50 : -50; }
          else if (o.k === OB.JINX) { if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'block', i }); } else { r.jx = JINX; S.ev.push({ t: 'jinx', i }); } }
        }
      }
      // oil left by other racers
      for (let k = S.oil.length - 1; k >= 0; k--) {
        const o = S.oil[k]; if (t - o.t > 1500) { S.oil.splice(k, 1); continue; }
        if (o.d > d0 - CL && o.d <= r.d + CL && Math.abs(o.x - r.x) < 900 + CW && r.gh === 0 && !(o.by === i && t - o.t < 90)) { S.oil.splice(k, 1); r.by = o.by; if (hit(S, r, i, SK.SPIN, 60, 'oil')) { r.v = Math.max(70, r.v >> 1); r.gh = 110; } }
      }
      // traffic: a touch or a near miss
      if (r.gh === 0 || r.v > 250) for (let j = 0; j < nt; j++) {
        const rel1 = TP.d1[j] - r.d; if (rel1 > 30 * U || rel1 < -30 * U || !TP.on[j]) continue;
        const T = C.tr[j], B = TBOX[T.k], gx = Math.abs(TP.x[j] - r.x) - B[1] - CW;
        if (rel1 < B[0] + CL && rel1 > -B[0] - CL && gx < 0) {
          if (r.gh > 0) continue;
          if (T.k === TK.SC || T.k === TK.XS) { if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'block', i }); } else { r.v = r.v * 166 >> 8; r.st = 16; r.sk = SK.BUMP; r.vx = r.x > TP.x[j] ? 40 : -40; S.ev.push({ t: 'bump', i }); } r.gh = 50; }
          else { const on = T.sp < 0; if (hit(S, r, i, SK.SPIN, on ? 96 : 60, 'spin', T.k + (on ? 16 : 0))) { r.v = 80; r.bo = on ? r.bo >> 1 : Math.max(0, r.bo - BSEG); r.vx = r.x > TP.x[j] ? 60 : -60; } r.gh = on ? 150 : 110; }
        } else if (r.gh === 0 && r.v > 250 && T.k !== TK.CART && gx >= 0 && gx < 1300) {
          const rel0 = TP.d0[j] - d0, dv = TP.d1[j] - TP.d0[j];
          if (rel0 > 0 && rel1 <= 0 && dv < 2 * U && dv > -2 * U) { r.bo = Math.min(BMAX, r.bo + (T.sp < 0 ? BSEG : BSEG >> 1)); r.nm++; S.ev.push({ t: 'near', i, a: T.sp < 0 ? 1 : 0 }); }
        }
      }
      // the signal
      if (d0 < C.sig.d && r.d >= C.sig.d && red) { r.ch = CHALLAN; r.bo = 0; S.ev.push({ t: 'challan', i }); }
      // the line
      if (r.d >= C.L && over) { r.fin = t; r.sh = 0; r.gh = 9999; }
      else if (r.d >= C.L) { r.fin = t; r.pl = ++S.nf; r.sh = 0; r.gh = 9999; S.ev.push({ t: 'fin', i, a: r.pl }); if (i < S.hm && !S.ft) S.ft = t; }
    }
    // racers rub and nudge each other
    for (let i = 0; i < NR; i++) for (let j = i + 1; j < NR; j++) {
      const a = S.r[i], b = S.r[j]; if (a.fin || b.fin) continue;
      const dd = a.d - b.d, dx = a.x - b.x, ox = 2 * CW - Math.abs(dx);
      if (ox <= 0 || dd > 2 * CL - 300 || dd < -(2 * CL - 300)) continue;
      const p = (ox >> 1) + 1; if (dx >= 0) { a.x += p; b.x -= p; } else { a.x -= p; b.x += p; }
      const sw = a.vx; a.vx = b.vx; b.vx = sw;
      const back = dd < 0 ? a : b, front = dd < 0 ? b : a;
      if (Math.abs(dx) < CW && back.v > front.v) back.v = Math.max(0, front.v - 8);
    }
    if (over) return;
    // is it over?
    let done = S.hm > 0; for (let i = 0; i < S.hm; i++) if (!S.r[i].fin) done = false;
    if (S.hm === 0) done = S.nf >= (S.all ? NR : 3);
    if (!done && S.ft && t - S.ft > 1200) done = true;
    if (!done && t > 14400) done = true;
    if (done) {
      const rest = []; for (let i = 0; i < NR; i++) if (!S.r[i].fin) rest.push(i);
      rest.sort((p, q) => S.r[q].d - S.r[p].d || p - q); for (const i of rest) S.r[i].pl = ++S.nf;
      if (S.hm === 2) { const a = S.r[0], b = S.r[1]; S.win = a.pl < b.pl ? 0 : 1; }
      S.ph = 'over'; S.pt = 0; S.ot = t; S.ev.push({ t: 'end' });
    }
  }

  /* for tests: what the computer's driving logic would press for racer i, without touching the race */
  function think(S, i, lv, mem) {
    const C = course(S.seed, S.cc);
    for (let j = 0; j < C.tr.length; j++) { trafficAt(C, j, S.t, tmp); TP.d0[j] = TP.d1[j] = tmp.d; TP.x[j] = tmp.x; TP.on[j] = tmp.on; }
    const r = Object.assign({}, S.r[i], mem); r.lv = lv; r.cpu = 1; if (!S.r[i].it) r.au = 30;
    const keep = S.rs, m = S.ph === 'race' ? ai(S, C, r, i) : 0; S.rs = keep;
    mem.tx = r.tx; mem.ao = r.ao & 0xf7f; mem.au = r.au; mem.ar = 0;
    return m;
  }
  const api = { U, NR, SEG, TOP, BTOP, TTOP, BMAX, BSEG, CW, CL, READY, CD0, JINX, SMOKE, SHIELD, MAGNET, TURBO, CHALLAN, HORN, SLIDE, BRKV, SIGP, SIGA, SIGR,
    IT, OB, TK, TBOX, SK, Z, ZN, SECT, SECTS, NK, CN, CD, kindOf, seedFor, LV, LVN, course, courseOf, validCourse, setCustom, getCustom, hashCourse, BLK, CNP, okName, zoneName: (C, d) => C.zname[zoneAt(C, d)], wallLo, wallHi, curveAt, zoneAt, signal, trafficAt, newRace, step, enc, place, think, kmh: v => Math.round(v * 60 * 3.6 / U) };
  if (typeof window !== 'undefined') window.GGP = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
