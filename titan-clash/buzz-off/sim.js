/* Buzz Off: the room (bugs, taps, scoring), the two-phone match rules and a simple practice player.
   Each phone runs its own room from a shared seed, so both get the same bugs at the same moments.
   Only score, bites, "done" and a sabotage counter travel between phones (through the rollback engine),
   packed into one whole number per tick: see enc(). */
(function (root) {
  'use strict';
  const ROUND = 3600, READY = 180, GAP = 270, GRACE = 300, WIN = 2, MAXR = 6;
  const mix = (a, b) => { let h = Math.imul(a ^ Math.imul(b + 1, 0x9E3779B1 | 0), 0x85EBCA6B | 0); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35 | 0); h ^= h >>> 16; return h; };
  const rng = o => { let x = o.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; o.rs = x | 0; return (x >>> 0) / 4294967296; };
  const T = { MOZ: 0, MID: 1, FAT: 2, ZIG: 3, GOLD: 4, FLY: 5, COIL: 6, BAT: 7, FAN: 8 };
  const RAD = [52, 40, 70, 50, 50, 46, 72, 72, 72];
  const PTS = [10, 20, 35, 25, 100, 0, 0, 0, 0];
  const SPD = [4.5, 7.2, 2.8, 5.6, 11, 2.4, 2.2, 2.2, 2.2];
  const PAD = 28, COIL_T = 360, BAT_T = 300, FAN_T = 180, COMBO_T = 90, STREAK = 10;
  const LV = [
    { name: 'Dozy', i0: 92, i1: 56, sp: 0.8, wan: 1.3, sit: 230, waves: [[1260, 5], [2520, 7]], fly: 340, gold: 2 },
    { name: 'Buzzing', i0: 66, i1: 35, sp: 1, wan: 1, sit: 155, waves: [[1200, 7], [2400, 9], [3180, 10]], fly: 280, gold: 3 },
    { name: 'Swarm', i0: 52, i1: 25, sp: 1.14, wan: 0.85, sit: 122, waves: [[1080, 9], [2160, 11], [3060, 13]], fly: 235, gold: 3 }
  ];

  /* where things are in a room W wide and H tall (the short side is always 1000) */
  function geom(W, H) {
    const bw = Math.min(W - 60, 1300), bx0 = (W - bw) / 2, hx = bx0 + 150, hy = H - 215;
    return {
      W, H, bw, bx0, bedTop: H - 300, hx, hy,
      nose: { x: hx + 18, y: hy - 82, r: 36 },
      lamp: { x: Math.round(W * 0.74), y: 250, r: 62 },
      spots: [{ x: hx + 78, y: hy - 42 }, { x: bx0 + bw * 0.52, y: H - 212 }, { x: bx0 + bw - 122, y: H - 232 }],
      air: { x0: 80, x1: W - 80, y0: 280, y1: H - 370 }
    };
  }
  function dims(w, h) {   // screen size -> room size
    const cl = v => Math.max(1300, Math.min(2300, Math.round(v)));
    return w <= h ? { W: 1000, H: cl(1000 * h / w) } : { W: cl(1000 * w / h), H: 1000 };
  }

  /* ---------- a round ---------- */
  function schedule(seed, lv) {
    const L = LV[lv], q = { rs: mix(seed, 1) | 1 }, out = [];
    const add = (t, ty, e, w) => out.push({ t: Math.round(t), ty, e, f: rng(q), sd: (mix(seed, 1000 + out.length) | 1), w: w || 0 });
    let t = 80;
    while (t < ROUND - 50) {
      const f = t / ROUND, r = rng(q);
      const wm = 50 - 22 * f, wi = 12 + 18 * f + lv * 4, wf = 12, wz = 8 + 16 * f + lv * 4, tot = wm + wi + wf + wz;
      const ty = r * tot < wm ? T.MOZ : r * tot < wm + wi ? T.MID : r * tot < wm + wi + wf ? T.FAT : T.ZIG;
      add(t, ty, (rng(q) * 3) | 0);
      t += (L.i0 + (L.i1 - L.i0) * f) * (0.7 + 0.6 * rng(q));
    }
    t = 200 + rng(q) * 150;
    while (t < ROUND - 200) { add(t, T.FLY, (rng(q) * 2) | 0); t += L.fly * (0.7 + 0.6 * rng(q)); }
    for (let i = 0; i < L.gold; i++) add(500 + (ROUND - 800) * (i + rng(q)) / L.gold, T.GOLD, (rng(q) * 2) | 0);
    const pw = [T.COIL, T.BAT, T.FAN]; for (let i = 2; i > 0; i--) { const j = (rng(q) * (i + 1)) | 0, x = pw[i]; pw[i] = pw[j]; pw[j] = x; }
    pw.push(T.COIL + ((rng(q) * 3) | 0));
    [660, 1500, 2340, 3060].forEach((b, i) => add(b + (rng(q) - 0.5) * 240, pw[i], 2));
    for (const [wt, n] of L.waves) {
      const e = (rng(q) * 3) | 0; out.push({ t: wt - 90, tele: 1, e });
      for (let i = 0; i < n; i++) { out.push({ t: wt + i * 6, ty: rng(q) < 0.7 ? T.MOZ : T.MID, e, f: rng(q), sd: mix(seed, 5000 + wt + i) | 1, w: 1 }); }
    }
    out.sort((a, b) => a.t - b.t || (a.tele ? -1 : 0));
    return out;
  }
  function newRound(seed, lv, W, H, o) {
    lv = Math.max(0, Math.min(2, lv | 0)); o = o || {};
    return { seed: seed | 0 || 1, lv, W, H, g: geom(W, H), t: 0, score: 0, combo: 0, comboT: 0, best: 0, bites: 0, over: 0, bugs: [], nid: 1,
      sched: schedule(seed | 0 || 1, lv), si: 0, coil: 0, bat: 0, fan: 0, dark: 0, sabOut: 0, sabIn: 0, sabQ: [], kills: 0, miss: 0, pen: 0, pows: 0, gold: 0, ev: [], rs: mix(seed, 99) | 1, duo: !!o.duo };
  }
  function spawn(R, s) {
    const g = R.g, a = g.air, q = { rs: s.sd }, ty = s.ty, L = LV[R.lv];
    const b = { id: R.nid++, ty, st: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty2: 0, rt: 0, wt: 0, sit: 0, hp: ty === T.FAT ? 2 : 1, rs: 0, zt: 0, zs: 1, ph: rng(q) * 6.28, age: 0, spot: -1, dir: 1, y0: 0, x0: 0, hit: 0 };
    if (ty === T.FLY || ty === T.GOLD) { b.dir = s.e & 1 ? -1 : 1; b.x = b.dir > 0 ? -70 : R.W + 70; b.y0 = b.y = a.y0 + s.f * (a.y1 - a.y0); }
    else if (ty >= T.COIL) { b.x0 = b.x = a.x0 + 80 + s.f * (a.x1 - a.x0 - 160); b.y = 150; }
    else {
      if (s.e === 0) { b.x = -60; b.y = a.y0 + s.f * (a.y1 - a.y0); } else if (s.e === 1) { b.x = R.W + 60; b.y = a.y0 + s.f * (a.y1 - a.y0); } else { b.x = a.x0 + s.f * (a.x1 - a.x0); b.y = -60; }
      b.wt = Math.round((s.w ? 150 + rng(q) * 130 : 240 + rng(q) * 200) * L.wan);
    }
    b.rs = q.rs; R.bugs.push(b); return b;
  }
  const mult10 = c => 10 + 5 * Math.min(6, Math.floor(c / 5));
  function penalty(R, n, k, x, y) { R.score = Math.max(0, R.score - n); if (R.combo) R.combo = 0; R.comboT = 0; R.pen++; R.ev.push({ k, x, y, n }); }
  function kill(R, b, zap) {
    R.combo++; R.comboT = COMBO_T; if (R.combo > R.best) R.best = R.combo;
    const pts = Math.round(PTS[b.ty] * mult10(R.combo) / 10); R.score += pts; R.kills++; if (b.ty === T.GOLD) R.gold++;
    R.ev.push({ k: 'hit', x: b.x, y: b.y, ty: b.ty, pts, combo: R.combo, zap: zap ? 1 : 0 });
    if (R.combo % STREAK === 0) { R.score += 40; R.sabOut++; R.ev.push({ k: 'streak', x: b.x, y: b.y, combo: R.combo, sab: 1 }); }   // bonus, and trouble for the friend in a duel
    b.st = 9;
  }
  function hitBug(R, b) {
    if (b.ty === T.FLY) { b.st = 2; penalty(R, 30, 'ffly', b.x, b.y); return; }
    if (b.ty >= T.COIL) {
      if (b.ty === T.COIL) R.coil = COIL_T; else if (b.ty === T.BAT) R.bat = BAT_T; else R.fan = FAN_T;
      R.pows++; R.ev.push({ k: 'pow', x: b.x, y: b.y, ty: b.ty }); b.st = 9; return;
    }
    if (b.hp > 1) { b.hp--; b.hit = 14; R.score += 10; R.comboT = COMBO_T; R.ev.push({ k: 'thud', x: b.x, y: b.y }); return; }
    kill(R, b, false);
  }
  function tap(R, x, y) {
    let best = null, bd = 1e9;
    for (const b of R.bugs) { if (b.st === 2 || b.st === 9) continue; const d = Math.hypot(b.x - x, b.y - y), rad = RAD[b.ty] + PAD; if (d < rad && d / rad < bd) { bd = d / rad; best = b; } }
    if (best) { hitBug(R, best); return; }
    const g = R.g;
    if (Math.hypot(g.nose.x - x, g.nose.y - y) < g.nose.r + 14) { penalty(R, 40, 'nose', x, y); return; }
    if (Math.hypot(g.lamp.x - x, g.lamp.y - y) < g.lamp.r + 10) { R.dark = Math.max(R.dark, 150); penalty(R, 20, 'lamp', x, y); return; }
    if (R.combo) R.ev.push({ k: 'cdrop' }); R.combo = 0; R.comboT = 0; R.miss++; R.ev.push({ k: 'miss', x, y });
  }
  function move(R, b) {
    const g = R.g, L = LV[R.lv], ty = b.ty, q = b, slow = R.coil > 0; b.age++; if (b.hit) b.hit--;
    if (b.st === 2) { b.y -= 10; b.x += Math.sin(b.age * 0.5) * 4 + (ty === T.FLY ? b.dir * 9 : 0); if (b.y < -120 || b.x < -150 || b.x > R.W + 150) b.st = 9; return; }
    if (ty === T.FLY || ty === T.GOLD) {
      b.x += b.dir * SPD[ty] * (ty === T.GOLD ? L.sp * (slow ? 0.45 : 1) : 1); b.ph += ty === T.GOLD ? 0.13 : 0.05; b.y = b.y0 + Math.sin(b.ph) * (ty === T.GOLD ? 90 : 60);
      if (b.x < -90 || b.x > R.W + 90) b.st = 9; return;
    }
    if (ty >= T.COIL) { b.y += 2.2; b.ph += 0.05; b.x = b.x0 + Math.sin(b.ph) * 40; if (b.age > 430 || b.y > g.bedTop - 80) { b.st = 9; R.ev.push({ k: 'gone', x: b.x, y: b.y }); } return; }
    if (b.st === 1) {
      if (R.fan > 0) { b.st = 0; b.spot = -1; b.wt = 170; b.rt = 0; b.sit = 0; return; }
      b.sit += slow ? 0.5 : 1;
      if (b.sit >= L.sit) { R.bites++; R.score = Math.max(0, R.score - 25); if (R.combo) R.ev.push({ k: 'cdrop' }); R.combo = 0; R.comboT = 0; R.ev.push({ k: 'bite', x: b.x, y: b.y, n: R.bites }); b.st = 2; }
      return;
    }
    if (R.fan > 0) { b.x = Math.min(R.W - 75, b.x + 11); b.ph += 0.6; b.y += Math.sin(b.ph) * 3; b.y = Math.max(g.air.y0 - 60, Math.min(g.air.y1, b.y)); b.vx = b.vy = 0; return; }
    const sp = SPD[ty] * L.sp * (1 + 0.25 * R.t / ROUND) * (slow ? 0.45 : 1);
    if (b.spot < 0) {
      if (--b.wt <= 0) { b.spot = (rng(q) * 3) | 0; const s = g.spots[b.spot]; b.tx = s.x + (rng(q) - 0.5) * 80; b.ty2 = s.y - rng(q) * 12; }
      else if (--b.rt <= 0 || Math.hypot(b.tx - b.x, b.ty2 - b.y) < 40) { b.tx = g.air.x0 + rng(q) * (g.air.x1 - g.air.x0); b.ty2 = g.air.y0 + rng(q) * (g.air.y1 - g.air.y0); b.rt = 40 + ((rng(q) * 70) | 0); }
    }
    let dx = b.tx - b.x, dy = b.ty2 - b.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    if (b.spot >= 0 && d < sp + 8) { b.x = b.tx; b.y = b.ty2; b.st = 1; b.sit = 0; b.vx = b.vy = 0; R.ev.push({ k: 'land', x: b.x, y: b.y }); return; }
    if (ty === T.ZIG && (b.spot < 0 || d > 170)) { if (--b.zt <= 0) { b.zs = -b.zs; b.zt = 13 + ((rng(q) * 11) | 0); } const c = 0.5736, s = 0.8192 * b.zs, nx = dx * c - dy * s, ny = dx * s + dy * c; dx = nx; dy = ny; }
    const k = ty === T.ZIG ? 0.45 : 0.14; b.vx += (dx * sp - b.vx) * k; b.vy += (dy * sp - b.vy) * k;
    b.ph += 0.27; const amp = (ty === T.MID ? 2.6 : ty === T.FAT ? 0.9 : 1.7) * (slow ? 0.5 : 1), w = Math.sin(b.ph) * amp;
    b.x += b.vx - dy * w; b.y += b.vy + dx * w;
  }
  /* one tick. a: {taps: [{x, y}], hold: {x, y} or null, sab: sabotage hits received so far this round} */
  function step(R, a) {
    R.ev = []; if (R.over) return R;
    a = a || {}; R.t++;
    if (R.coil) R.coil--; if (R.bat) R.bat--; if (R.fan) R.fan--; if (R.dark) R.dark--;
    if (R.combo && --R.comboT <= 0) { R.combo = 0; R.ev.push({ k: 'cdrop' }); }
    while (R.si < R.sched.length && R.sched[R.si].t <= R.t) { const s = R.sched[R.si++]; if (s.tele) R.ev.push({ k: 'tele', e: s.e }); else spawn(R, s); }
    const want = a.sab | 0;
    while (R.sabIn < want && R.sabIn < 64) {
      const n = R.sabIn++;
      if (n % 2 === 0) { const q = { rs: mix(R.seed, 7000 + n) | 1 }, e = (rng(q) * 3) | 0; R.ev.push({ k: 'sabswarm', e }); for (let i = 0; i < 6; i++) R.sabQ.push({ t: R.t + 60 + i * 6, ty: rng(q) < 0.7 ? T.MOZ : T.MID, e, f: rng(q), sd: mix(R.seed, 7100 + n * 8 + i) | 1, w: 1 }); }
      else { R.dark = Math.max(R.dark, 200); R.ev.push({ k: 'sabdark' }); }
    }
    while (R.sabQ.length && R.sabQ[0].t <= R.t) spawn(R, R.sabQ.shift());
    if (a.taps) for (const p of a.taps) tap(R, p.x, p.y);
    if (R.bat > 0 && a.hold) for (const b of R.bugs) if (b.ty <= T.GOLD && b.st !== 2 && b.st !== 9 && Math.hypot(b.x - a.hold.x, b.y - a.hold.y) < 100 + RAD[b.ty] * 0.4) kill(R, b, true);
    for (const b of R.bugs) if (b.st !== 9) move(R, b);
    if (R.bugs.some(b => b.st === 9)) R.bugs = R.bugs.filter(b => b.st !== 9);
    if (R.bites >= 3) { R.over = 2; R.ev.push({ k: 'wake' }); }
    else if (R.t >= ROUND) { R.over = 1; R.ev.push({ k: 'time' }); }
    return R;
  }
  const STARS = [[450, 1100, 1750], [600, 1900, 3900], [800, 2600, 5600]];
  const stars = (lv, score) => STARS[lv].reduce((n, v) => n + (score >= v ? 1 : 0), 0);

  /* ---------- the two-phone match ---------- */
  const enc = (score, sab, bites, done, round) => 1 | (Math.max(0, Math.min(65535, score | 0)) << 1) | ((sab & 15) << 17) | ((bites & 3) << 21) | ((done ? 1 : 0) << 23) | ((round & 7) << 24);
  function newMatch(seed, lv) { return { seed: seed | 0 || 1, lv: Math.max(0, Math.min(2, lv | 0)), t: 0, round: 0, ph: 'ready', pt: 0, w: [0, 0], sc: [0, 0], bt: [0, 0], dn: [0, 0], sab: [0, 0], sm: [0, 0], tot: [0, 0], rw: -1, win: -2, ev: [] }; }
  const roundSeed = S => mix(S.seed, 31 + S.round) | 1;
  function rstep(S, inp) {
    S.ev = []; S.t++;
    if (S.ph === 'over') { S.pt++; return; }
    S.pt++;
    if (S.ph === 'ready') { if (S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go' }); } return; }
    if (S.ph === 'gap') {
      if (S.pt < GAP) return;
      if (Math.max(S.w[0], S.w[1]) >= WIN || S.round + 1 >= MAXR) {
        S.ph = 'over'; S.pt = 0; S.win = S.w[0] > S.w[1] ? 0 : S.w[1] > S.w[0] ? 1 : S.tot[0] > S.tot[1] ? 0 : S.tot[1] > S.tot[0] ? 1 : -1; S.ev.push({ t: 'end', i: S.win }); return;
      }
      S.round++; S.ph = 'ready'; S.pt = 0; S.sc = [0, 0]; S.bt = [0, 0]; S.dn = [0, 0]; S.sab = [0, 0]; S.sm = [0, 0]; S.rw = -1; S.ev.push({ t: 'round' }); return;
    }
    for (const s of [0, 1]) {
      const v = inp[s] | 0; if (!(v & 1) || S.dn[s]) continue;
      if (((v >> 24) & 7) !== (S.round & 7)) continue;
      S.sc[s] = (v >> 1) & 65535; const m = (v >> 17) & 15, d = (m - S.sm[s]) & 15; if (d > 0 && d <= 8) S.sab[s] += d; S.sm[s] = m;
      S.bt[s] = (v >> 21) & 3; S.dn[s] = (v >> 23) & 1;
    }
    if ((S.dn[0] && S.dn[1]) || S.pt >= ROUND + GRACE) {
      S.rw = S.sc[0] > S.sc[1] ? 0 : S.sc[1] > S.sc[0] ? 1 : -1; if (S.rw >= 0) S.w[S.rw]++; S.tot[0] += S.sc[0]; S.tot[1] += S.sc[1];
      S.ph = 'gap'; S.pt = 0; S.ev.push({ t: 'rend', i: S.rw });
    }
  }

  /* ---------- a practice player (tests and the title screen) ---------- */
  const SKILL = { novice: { gap: 25, err: 56, lag: 18, lead: 0.3, care: 0.2 }, average: { gap: 17, err: 36, lag: 12, lead: 0.6, care: 0.6 }, good: { gap: 12, err: 21, lag: 8, lead: 0.85, care: 0.9 } };
  function bot(R, mem, sk) {
    const out = { taps: [], hold: null }; if (R.over) return out;
    if (!mem.rs) { mem.rs = mix(R.seed, 4242) | 1; mem.cd = 60; mem.hx = R.W / 2; mem.hy = R.H / 2; }
    const g3 = () => (rng(mem) + rng(mem) + rng(mem) - 1.5) * 1.15;
    if (mem.p && R.t >= mem.p.at) { out.taps.push({ x: mem.p.x, y: mem.p.y }); mem.p = null; mem.cd = R.t + Math.round(sk.gap * (0.7 + 0.6 * rng(mem))); }
    if (R.bat > 0) {
      let tb = null, td = 1e9; for (const b of R.bugs) if (b.ty <= T.GOLD && b.st < 2) { const d = Math.hypot(b.x - mem.hx, b.y - mem.hy); if (d < td) { td = d; tb = b; } }
      if (tb) { const m = Math.min(1, 30 / (td || 1)); mem.hx += (tb.x - mem.hx) * m; mem.hy += (tb.y - mem.hy) * m; }
      out.hold = { x: mem.hx, y: mem.hy }; return out;
    }
    if (!mem.p && R.t >= mem.cd) {
      let tb = null, ts = -1e9; const g = R.g;
      for (const b of R.bugs) {
        if (b.st >= 2 || b.ty === T.FLY) continue; if (b.x < 20 || b.x > R.W - 20 || b.y < 120) continue;
        let s = b.st === 1 ? 1000 + b.sit : b.ty === T.GOLD ? 600 : b.ty >= T.COIL ? 500 : b.spot >= 0 ? 300 : 100;
        s += rng(mem) * (sk.care < 0.5 ? 600 : 80); if (s > ts) { ts = s; tb = b; }
      }
      if (tb) {
        const fl = tb.st === 0, vx = tb.ty === T.FLY || tb.ty === T.GOLD ? tb.dir * SPD[tb.ty] : tb.vx, vy = tb.ty >= T.COIL ? 2.2 : tb.vy;
        const x = tb.x + (fl ? vx * sk.lag * sk.lead : 0) + g3() * sk.err, y = tb.y + (fl ? vy * sk.lag * sk.lead : 0) + g3() * sk.err;
        let bad = Math.hypot(g.nose.x - x, g.nose.y - y) < g.nose.r + 14 && Math.hypot(tb.x - x, tb.y - y) > RAD[tb.ty] + PAD;
        for (const b of R.bugs) if (b.ty === T.FLY && b.st === 0 && Math.hypot(b.x - x, b.y - y) < RAD[T.FLY] + PAD && Math.hypot(tb.x - x, tb.y - y) > Math.hypot(b.x - x, b.y - y)) bad = true;
        if (bad && rng(mem) < sk.care) mem.cd = R.t + 6; else mem.p = { x, y, at: R.t + sk.lag };
      } else mem.cd = R.t + 4;
    }
    return out;
  }

  const API = { ROUND, READY, GAP, GRACE, WIN, MAXR, T, RAD, PTS, SPD, PAD, LV, COIL_T, BAT_T, FAN_T, COMBO_T, STREAK, STARS, SKILL, mix, geom, dims, schedule, newRound, step, tap, stars, mult10, enc, newMatch, roundSeed, rstep, bot };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BZ = API;
})(typeof window !== 'undefined' ? window : globalThis);
