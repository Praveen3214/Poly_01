/* Siege Rush: the rules. Deterministic integer maths only, so both phones stay identical under rollback.
   The field is 36 x 20 cells, 1000 units per cell. Side 0's keep is on the left, side 1's on the right.
   Input per player: 0, or a deploy order 1 + cell + unit*1024 + (counter & 7)*8192. A player keeps sending the same
   value until their next order, so a new order is simply a changed value. */
(function (root) {
  'use strict';
  const FW = 36, FH = 20, C = 1000, MIDX = 18000, MIDY = 10000;
  const TIME = 180 * 60, DOUBLE_AT = 120 * 60, OT = 60 * 60, EMAX = 10000;
  const isqrt = n => Math.floor(Math.sqrt(n));
  // what each card does. hp, damage, frames between attacks, reach, speed per frame, sight, body radius (all in units)
  const U = [
    { n: 'Footmen', icon: '🛡️', cost: 3, cnt: 3, hp: 260, dmg: 55, rate: 60, rng: 500, spd: 18, sight: 5500, r: 300, air: 0, desc: 'Three sturdy fighters' },
    { n: 'Archers', icon: '🏹', cost: 3, cnt: 2, hp: 150, dmg: 48, rate: 66, rng: 5000, spd: 18, sight: 6000, r: 300, air: 1, proj: 170, desc: 'Shoot from range, hit flyers' },
    { n: 'Brute', icon: '🦍', cost: 5, cnt: 1, hp: 1750, dmg: 130, rate: 90, rng: 600, spd: 13, sight: 5000, r: 520, air: 0, desc: 'Huge and tough, hits hard' },
    { n: 'Ram', icon: '🪵', cost: 4, cnt: 1, hp: 1200, dmg: 270, rate: 110, rng: 400, spd: 22, sight: 9000, r: 450, air: 0, bld: 1, desc: 'Ignores troops, smashes towers' },
    { n: 'Catapult', icon: '🪨', cost: 5, cnt: 1, hp: 480, dmg: 170, rate: 150, rng: 7500, spd: 10, sight: 8000, r: 480, air: 0, splash: 1300, proj: 120, desc: 'Long range, hits a crowd' },
    { n: 'Hawks', icon: '🦅', cost: 3, cnt: 3, hp: 100, dmg: 34, rate: 48, rng: 700, spd: 32, sight: 6000, r: 260, air: 1, fly: 1, desc: 'Fast flyers, only archers and towers reach them' },
    { n: 'Fire rain', icon: '☄️', cost: 4, spell: 1, rad: 2600, dmg: 290, bdmg: 110, delay: 36, desc: 'Burns everything in a circle' },
    { n: 'Barricade', icon: '🧱', cost: 2, bar: 1, hp: 900, r: 700, desc: 'Draws attackers away, crumbles in 30 s' }
  ];
  const KEEP = 10, TOWER = 11, BAR = 12;
  const BLD = { [KEEP]: { hp: 3000, r: 1500, rng: 7000, dmg: 90, rate: 54 }, [TOWER]: { hp: 1600, r: 1050, rng: 7000, dmg: 62, rate: 48 } };
  const LANE_Y = [4000, 16000];
  const sx = (s, x) => s === 0 ? x : FW * C - x;

  function newMatch(seed) {
    const S = { rs: seed | 0 || 1, t: 0, ph: 'play', win: -1, en: [5000, 5000], li: [0, 0], e: [], p: [], sp: [], nid: 1, taken: [0, 0], ot: 0, ev: [], why: '' };
    for (const s of [0, 1]) {
      addB(S, s, KEEP, sx(s, 3000), MIDY);
      addB(S, s, TOWER, sx(s, 8500), LANE_Y[0]);
      addB(S, s, TOWER, sx(s, 8500), LANE_Y[1]);
    }
    return S;
  }
  function addB(S, s, k, x, y) { const b = BLD[k]; S.e.push({ id: S.nid++, s, k, x, y, hp: b.hp, mhp: b.hp, cd: 0, tg: 0, r: b.r, fly: 0, lane: y < MIDY ? 0 : 1 }); }
  const isB = e => e.k >= KEEP;

  /* ---------- deploying ---------- */
  function decode(v) { v -= 1; const cell = v % 1024, k = ((v / 1024) | 0) % 8; return { k, cx: cell % FW, cy: (cell / FW) | 0 }; }
  function encode(k, cx, cy, cnt) { return 1 + (cy * FW + cx) + k * 1024 + (cnt & 7) * 8192; }
  function zoneOk(S, s, x, y) {
    if (x < 600 || x > FW * C - 600 || y < 600 || y > FH * C - 600) return false;
    const own = s === 0 ? x : FW * C - x;      // distance from my back edge
    let lim = 17000;
    const lane = y < MIDY ? 0 : 1;
    if (!S.e.some(e => e.k === TOWER && e.s !== s && e.lane === lane)) lim = 26000;   // took their tower in this lane: push the line forward
    if (own > lim) return false;
    for (const e of S.e) if (isB(e) && Math.abs(e.x - x) < e.r + 300 && Math.abs(e.y - y) < e.r + 300) return false;
    return true;
  }
  function deploy(S, s, v) {
    const { k, cx, cy } = decode(v), u = U[k]; if (!u || cx >= FW || cy >= FH) return;
    const x = cx * C + 500, y = cy * C + 500;
    if (S.en[s] < u.cost * 1000) { S.ev.push({ t: 'nope', i: s }); return; }
    if (!u.spell && !zoneOk(S, s, x, y)) { S.ev.push({ t: 'nope', i: s }); return; }
    S.en[s] -= u.cost * 1000;
    if (u.spell) { S.sp.push({ id: S.nid++, s, x, y, t: u.delay }); S.ev.push({ t: 'cast', i: s, k }); return; }
    if (u.bar) { S.e.push({ id: S.nid++, s, k: BAR, x, y, hp: u.hp, mhp: u.hp, cd: 0, tg: 0, r: u.r, fly: 0, lane: y < MIDY ? 0 : 1 }); S.ev.push({ t: 'dep', i: s, k }); return; }
    const OFF = u.cnt === 3 ? [[0, -450], [-380, 330], [380, 330]] : u.cnt === 2 ? [[0, -350], [0, 350]] : [[0, 0]];
    const fwd = s === 0 ? 1 : -1;
    for (const [ox, oy] of OFF) {
      S.e.push({ id: S.nid++, s, k, x: x + ox * fwd, y: y + oy, hp: u.hp, mhp: u.hp, cd: 20, tg: 0, r: u.r, fly: u.fly | 0, lane: y < MIDY ? 0 : 1, wt: 30 });
    }
    S.ev.push({ t: 'dep', i: s, k });
  }

  /* ---------- one frame ---------- */
  function step(S, inp) {
    S.ev = [];
    if (S.ph === 'over') { S.t++; return; }
    S.t++;
    for (const s of [0, 1]) { const v = inp[s] | 0; if (v && v !== S.li[s]) { S.li[s] = v; deploy(S, s, v); } else if (!v) S.li[s] = 0; }
    // energy: doubled in the last minute and in overtime
    const fast = S.t > DOUBLE_AT;
    if (S.t === DOUBLE_AT + 1) S.ev.push({ t: 'x2' });
    for (const s of [0, 1]) S.en[s] = Math.min(EMAX, S.en[s] + (fast ? 12 : 6) + (S.bonus ? S.bonus[s] * (fast ? 2 : 1) : 0));
    const byId = new Map(); for (const e of S.e) byId.set(e.id, e);
    for (const e of S.e) think(S, e, byId);
    separate(S);
    // shots in flight
    for (let i = S.p.length - 1; i >= 0; i--) {
      const p = S.p[i], tg = byId.get(p.tg); if (tg && tg.hp > 0) { p.tx = tg.x; p.ty = tg.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = isqrt(dx * dx + dy * dy);
      if (d <= p.v) {
        if (p.sp) { for (const e of S.e) if (e.s !== p.s && !e.fly && e.hp > 0 && dist2(e.x, e.y, p.tx, p.ty) <= (p.sp + e.r) * (p.sp + e.r)) hurt(S, e, p.d); S.ev.push({ t: 'thud', i: p.s }); }
        else if (tg && tg.hp > 0) hurt(S, tg, p.d);
        S.p.splice(i, 1);
      } else { p.x += (dx * p.v / d) | 0; p.y += (dy * p.v / d) | 0; }
    }
    // fire rain lands
    for (let i = S.sp.length - 1; i >= 0; i--) {
      const f = S.sp[i]; if (--f.t > 0) continue;
      const R = U[6].rad; for (const e of S.e) if (e.s !== f.s && e.hp > 0 && dist2(e.x, e.y, f.x, f.y) <= (R + e.r) * (R + e.r)) hurt(S, e, isB(e) ? U[6].bdmg : U[6].dmg);
      S.ev.push({ t: 'burn', i: f.s, x: f.x, y: f.y }); S.sp.splice(i, 1);
    }
    // barricades crumble
    for (const e of S.e) if (e.k === BAR && (S.t & 1) === 0) e.hp -= 1;
    // the fallen
    let keepDown = -1;
    for (let i = S.e.length - 1; i >= 0; i--) {
      const e = S.e[i]; if (e.hp > 0) continue;
      S.e.splice(i, 1);
      if (e.k === KEEP) { keepDown = e.s; S.taken[1 - e.s] = 3; S.ev.push({ t: 'fall', i: e.s, k: e.k, x: e.x, y: e.y }); }
      else if (e.k === TOWER) { S.taken[1 - e.s]++; S.ev.push({ t: 'fall', i: e.s, k: e.k, x: e.x, y: e.y }); }
      else S.ev.push({ t: 'die', i: e.s, k: e.k, x: e.x, y: e.y, big: e.k === 2 || e.k === 3 ? 1 : 0 });
    }
    // how it ends
    if (keepDown >= 0) return finish(S, 1 - keepDown, 'keep');
    if (S.t === TIME) {
      if (S.taken[0] !== S.taken[1]) return finish(S, S.taken[0] > S.taken[1] ? 0 : 1, 'towers');
      S.ot = 1; S.ev.push({ t: 'ot' });
    } else if (S.ot && S.taken[0] !== S.taken[1]) return finish(S, S.taken[0] > S.taken[1] ? 0 : 1, 'sudden');
    else if (S.ot && S.t >= TIME + OT) {
      const left = s => { let a = 0, m = 0; for (const e of S.e) if (e.s === s && (e.k === KEEP || e.k === TOWER)) { a += e.hp; } for (const k of [KEEP, TOWER, TOWER]) m += BLD[k].hp; return (a * 1000 / m) | 0; };
      const a = left(0), b = left(1); return finish(S, a === b ? -1 : a > b ? 0 : 1, 'health');
    }
  }
  function finish(S, w, why) { S.ph = 'over'; S.win = w; S.why = why; S.ev.push({ t: 'end', i: w }); }
  const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  function hurt(S, e, d) { e.hp -= d; e.hit = S.t; }

  function canHit(a, b) {
    if (b.s === a.s || b.hp <= 0) return false;
    if (isB(a)) return true;                        // towers hit anything
    const u = U[a.k];
    if (u.bld) return isB(b);
    if (b.fly && !u.air) return false;
    return true;
  }
  function think(S, e, byId) {
    if (e.hp <= 0 || e.k === BAR) return;
    if (e.cd > 0) e.cd--;
    if (e.wt > 0) { e.wt--; return; }              // a moment to get ready after landing
    const tower = isB(e), u = tower ? BLD[e.k] : U[e.k];
    const sight = tower ? u.rng : u.sight;
    let tg = byId.get(e.tg);
    if (!tg || tg.hp <= 0 || !canHit(e, tg) || ((S.t + e.id) % 12 === 0)) {
      // nearest thing it may attack within sight
      let best = null, bd = 0;
      for (const o of S.e) { if (!canHit(e, o)) continue; const d = isqrt(dist2(e.x, e.y, o.x, o.y)) - o.r; if (d <= sight && (!best || d < bd)) { best = o; bd = d; } }
      if (!best && !tower) {
        // nothing close: march on the tower in my lane, then the keep
        for (const o of S.e) if (o.s !== e.s && o.k === TOWER && o.lane === e.lane) best = o;
        if (!best) for (const o of S.e) if (o.s !== e.s && o.k === KEEP) best = o;
      }
      // keep fighting what we were already hitting if it is still in reach
      if (tg && tg.hp > 0 && canHit(e, tg) && best && best !== tg) { const dOld = isqrt(dist2(e.x, e.y, tg.x, tg.y)) - tg.r - e.r; if (dOld <= u.rng) best = tg; }
      tg = best; e.tg = tg ? tg.id : 0;
    }
    if (!tg) return;
    const dx = tg.x - e.x, dy = tg.y - e.y, d = isqrt(dx * dx + dy * dy), gap = d - tg.r - (tower ? 0 : e.r);
    if (gap <= u.rng) {
      if (e.cd === 0) {
        e.cd = u.rate;
        if (tower) S.p.push({ s: e.s, x: e.x, y: e.y, tx: tg.x, ty: tg.y, tg: tg.id, d: u.dmg, v: 230, sp: 0, k: 'arrow' });
        else if (u.proj) S.p.push({ s: e.s, x: e.x, y: e.y, tx: tg.x, ty: tg.y, tg: u.splash ? 0 : tg.id, d: u.dmg, v: u.proj, sp: u.splash | 0, k: u.splash ? 'rock' : 'arrow' });
        else { hurt(S, tg, u.dmg); e.sw = S.t; }
        if (!tower) e.at = S.t;
      }
    } else if (!tower && d > 0) {
      const v = Math.min(u.spd, gap - u.rng + 1);
      e.x += (dx * v / d) | 0; e.y += (dy * v / d) | 0; e.mv = S.t;
    }
  }
  // ground troops do not overlap each other or walk through buildings
  function separate(S) {
    const A = S.e;
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.fly) continue;
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j]; if (b.fly) continue; const ab = isB(a), bb = isB(b); if (ab && bb) continue;
        const dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r; if (dx >= R || dx <= -R || dy >= R || dy <= -R) continue;
        const d2 = dx * dx + dy * dy; if (d2 >= R * R) continue;
        const d = isqrt(d2) || 1, push = R - d, ux = d2 ? dx : (a.id & 1 ? 1 : -1), uy = d2 ? dy : 0, ud = d2 ? d : 1;
        if (ab) { b.x += (ux * push / ud) | 0; b.y += (uy * push / ud) | 0; }
        else if (bb) { a.x -= (ux * push / ud) | 0; a.y -= (uy * push / ud) | 0; }
        else { const h = (push >> 1) + 1; a.x -= (ux * h / ud) | 0; a.y -= (uy * h / ud) | 0; b.x += (ux * h / ud) | 0; b.y += (uy * h / ud) | 0; }
      }
    }
    for (const e of A) { if (isB(e)) continue; e.x = Math.max(300, Math.min(FW * C - 300, e.x)); e.y = Math.max(300, Math.min(FH * C - 300, e.y)); }
  }

  /* ---------- the computer general (plays any side; works on what both players can see) ---------- */
  function cpu(S, s, level, mem) {
    if (S.ph !== 'play') return mem.v || 0;
    mem.t = (mem.t || 0) + 1; mem.cnt = mem.cnt || 0;
    if (mem.r == null) mem.r = (S.rs * 7 + s * 101 + 13) | 0;
    const rnd = n => { let x = mem.r | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; mem.r = x | 0; return (x >>> 0) % n; };
    if (mem.wait > 0) { mem.wait--; return mem.v || 0; }
    const every = [50, 30, 18][level];
    if (mem.t % every !== 0) return mem.v || 0;
    mem.wait = rnd(every);
    const en = (S.en[s] / 1000) | 0, own = x => s === 0 ? x : FW * C - x, X = x => s === 0 ? x : FW * C - x;
    const order = (k, x, y) => { const cx = Math.max(1, Math.min(FW - 2, (x / C) | 0)), cy = Math.max(1, Math.min(FH - 2, (y / C) | 0)); if (!U[k].spell && !zoneOk(S, s, cx * C + 500, cy * C + 500)) return null; mem.cnt++; mem.v = encode(k, cx, cy, mem.cnt); return mem.v; };
    // threats: enemy troops on my side, weighed by what they cost
    const val = e => U[e.k] ? U[e.k].cost / U[e.k].cnt : 0;
    const foes = S.e.filter(e => e.s !== s && !isB(e) && own(e.x) < 19000);
    if (foes.length) {
      let fx = 0, fy = 0, threat = 0; for (const f of foes) { fx += f.x; fy += f.y; threat += val(f); } fx = (fx / foes.length) | 0; fy = (fy / foes.length) | 0;
      let guard = 0; for (const e of S.e) if (e.s === s && !isB(e) && isqrt(dist2(e.x, e.y, fx, fy)) < 6500) guard += val(e);
      if (threat > guard * (level === 2 ? 0.8 : 1) || level === 0) {
        const fly = foes.filter(f => f.fly).length, big = foes.some(f => f.k === 2 || f.k === 3), packed = foes.filter(f => isqrt(dist2(f.x, f.y, fx, fy)) < 2400).length;
        let k = -1;
        if (level > 0 && packed >= 3 && en >= 4 && own(fx) > 4000) { const v = order(6, fx, fy); if (v) return v; }
        if (fly && en >= 3) k = 1; else if (big) k = level >= 2 && en >= 2 && foes.some(f => f.k === 3) && en < 3 ? 7 : 0; else k = level === 0 ? rnd(2) : rnd(3) === 0 ? 1 : 0;
        if (k >= 0 && en >= U[k].cost) {
          const y = Math.max(1500, Math.min(FH * C - 1500, fy)), x = X(Math.max(3500, Math.min(15500, own(fx) - (k === 1 ? 3500 : 1500))));
          const v = order(k, x, y); if (v) return v;
        }
        if (level > 0 && en < 6) return mem.v || 0;   // saving up to defend
      }
    }
    // attack when the purse is full
    const want = [7, 9, 8][level] - rnd(2);
    if (en >= want) {
      const towerHp = l => { const t = S.e.find(e => e.s !== s && e.k === TOWER && e.lane === l); return t ? t.hp : 0; };
      const lane = mem.lane != null && mem.push > 0 ? mem.lane : towerHp(0) <= towerHp(1) ? 0 : 1;
      const y = LANE_Y[lane] + (lane ? -500 : 500) + (rnd(3) - 1) * 1000;
      if (!(mem.push > 0)) { mem.lane = lane; mem.push = 2; const k = level === 0 ? [0, 1, 2, 3, 5][rnd(5)] : en >= 5 ? [2, 4, 2, 3][rnd(4)] : rnd(2) ? 3 : 5; const v = order(k, X(level === 0 ? 12000 : 15000), y); if (v) return v; }
      else { mem.push--; const k = mem.push === 1 ? 1 : [5, 0, 1][rnd(3)]; const v = order(k, X(13000), y); if (v) return v; }
    }
    return mem.v || 0;
  }

  const API = { FW, FH, C, MIDX, MIDY, TIME, DOUBLE_AT, OT, EMAX, U, KEEP, TOWER, BAR, BLD, LANE_Y, newMatch, step, cpu, encode, decode, zoneOk, isB };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SR = API;
})(typeof window !== 'undefined' ? window : globalThis);
