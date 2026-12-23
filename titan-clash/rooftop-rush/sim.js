/* Rooftop Rush: the rules. Whole numbers only, so two phones always agree.
   Distances are in thousandths of a tile (1000 = one tile, about the width of two runners).
   The course is built from the seed and never changes, so it lives outside the state. */
(function () {
  'use strict';
  const READY = 180, TMAX = 5400, LIVES = 3;
  const G = 12, JV = 240, DJV = 205, CUT = 110, VFALL = -430, FD = -330, BOUNCE = 330;
  const VMAX = 216, RAMP = 7000, STEP = 300;
  const HW = 250, HS = 1500, HSL = 700;               // half width, standing height, sliding height
  const K = { COIN: 1, KITE: 2, CRATE: 3, TANK: 4, LINE: 5, WET: 6, MONKEY: 7, CHARPAI: 8, PIGEON: 9 };
  const P = { MAG: 1, SHD: 2, SNK: 3, SLO: 4, PEEL: 5, SMOKE: 6 };
  const PN = ['', 'Magnet', 'Umbrella', 'Sneakers', 'Slow motion', 'Banana peel', 'Smoke bomb'];
  const LINE_LO = 800, LINE_HI = 1500, TANK_H = 900, TANK_W = 900, LINE_W = 1200, MONK_W = 600, MONK_H = 800, CHAR_W = 1300;

  const spd = (v0, x) => { const v = v0 + ((x / RAMP) | 0); return v > VMAX ? VMAX : v; };
  function mix(a, b) { let h = (a ^ Math.imul(b | 0, 0x9E3779B1)) | 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; }

  /* ---------- the course ---------- */
  const cache = new Map();
  function course(seed, v0) {
    const key = seed + '|' + v0; let C = cache.get(key);
    if (!C) {
      if (cache.size > 6) cache.delete(cache.keys().next().value);
      C = { seed, v0, roofs: [], items: [], rs: (seed | 0) || 1, x: 0, y: 800, n: 0, crate: 0, kite: 0 };
      cache.set(key, C); ensure(C, 60000);
    }
    return C;
  }
  function rnd(C, n) { let x = C.rs; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; C.rs = x | 0; return (x >>> 0) % n; }
  const rng = (C, a, b) => a + rnd(C, b - a + 1);
  function ensure(C, to) { while (C.x < to) roof(C); }
  function roof(C) {
    const x0 = C.x, y = C.y, n = C.n++, v = spd(C.v0, x0), its = [];
    const tier = x0 < 50000 ? 0 : x0 < 130000 ? 1 : x0 < 260000 ? 2 : 3;
    const coins = (cx, cy, k, dx, arc) => { for (let j = 0; j < k; j++) its.push([cx + j * dx, cy + (arc ? ((arc * (j * (k - 1 - j) * 4)) / ((k - 1) * (k - 1) || 1)) | 0 : 0), K.COIN, 0, 0]); };
    let p = x0 + v * 30;
    if (n === 0) { p = x0 + 9000; coins(x0 + 4500, y + 600, 6, 600, 0); }
    else {
      const slots = (tier > 0 && rnd(C, 100) < 28) ? 0 : rng(C, 1, tier === 0 ? 2 : 3);
      for (let s = 0; s < slots; s++) {
        let r = rnd(C, 100), kind;
        if (x0 - C.crate > v * 60 * 13 && s === 0) { kind = 'crate'; C.crate = x0; }
        else if (tier === 0) kind = r < 40 ? 'coins' : r < 80 ? 'tank' : 'line';
        else if (tier === 1) kind = r < 20 ? 'coins' : r < 42 ? 'tank' : r < 64 ? 'line' : r < 78 ? 'wet' : r < 90 ? 'monkey' : 'charpai';
        else kind = r < 12 ? 'coins' : r < 32 ? 'tank' : r < 54 ? 'line' : r < 68 ? 'wet' : r < 82 ? 'monkey' : r < 92 ? 'charpai' : 'kite';
        if (kind === 'kite' && x0 - C.kite < 60000) kind = 'coins';
        if (kind === 'coins') { coins(p, y + 600, 5, 550, 0); p += 2750; }
        else if (kind === 'tank') { its.push([p, y, K.TANK, TANK_W, TANK_H]); coins(p - 900, y + 1300, 5, 650, 500); p += TANK_W; }
        else if (kind === 'line') { its.push([p, y, K.LINE, LINE_W, 0]); coins(p - 300, y + 330, 4, 600, 0); p += LINE_W; }
        else if (kind === 'wet') { const w = 1400 + rnd(C, 3) * 300; its.push([p, y, K.WET, w, 0]); coins(p - 300, y + 1100, 5, (w + 600) / 4 | 0, 500); p += w; }
        else if (kind === 'monkey') { its.push([p, y, K.MONKEY, MONK_W, MONK_H]); coins(p - 1000, y + 1250, 5, 650, 450); p += MONK_W; }
        else if (kind === 'charpai') { its.push([p, y, K.CHARPAI, CHAR_W, 0]); const d = v * 13; coins(p + CHAR_W / 2 + d, y + 2600, 5, d, 1500); p += CHAR_W + v * 70; }
        else if (kind === 'crate') { its.push([p, y + 750, K.CRATE, 0, 0]); p += 500; }
        else if (kind === 'kite') { C.kite = x0; its.push([p, y + 2250, K.KITE, 0, 0]); p += 500; }
        p += v * rng(C, tier < 2 ? 36 : 30, tier < 2 ? 60 : 50);
      }
      if (rnd(C, 3) === 0) its.push([x0 + ((p - x0) >> 1), y, K.PIGEON, 0, 0]);
    }
    const x1 = p + v * 8;
    // the way across to the next roof: a jump, or a zip-line over a wide street
    const zip = tier >= 1 && n > 3 && rnd(C, 100) < 11;
    let gap, ny;
    if (zip) { gap = rng(C, 9, 13) * 1000; ny = Math.max(0, y - rng(C, 1, 3) * 400); const k = 6; for (let j = 1; j <= k; j++) { const f = j / (k + 1); its.push([x1 + ((gap + 600) * f | 0), (y + 100 + ((ny + 300 - y - 100) * f | 0)) + 700, K.COIN, 0, 0]); } }
    else {
      const dy = (rnd(C, 5) - 2) * 400; ny = Math.max(0, Math.min(2800, y + (n < 2 ? 0 : dy)));
      const gmax = ((v * 6 / 10 | 0) * (ny > y ? 26 : 40)), gmin = 1200;
      gap = gmin + rnd(C, Math.max(1, gmax - gmin + 1)); if (n < 2) gap = 1400;
      if (gap > 2600 && rnd(C, 2)) coins(x1 + gap / 2 - 600, Math.max(y, ny) + 1500, 3, 600, 300);
    }
    its.sort((a, b) => a[0] - b[0]);
    for (const it of its) C.items.push(it);
    C.roofs.push({ x0, x1, y, zip, n });
    C.x = x1 + gap; C.y = ny;
  }

  /* ---------- a run ---------- */
  function runner() { return { x: 2500, y: 800, vy: 0, g: 1, co: 0, jb: 0, sb: 0, dj: 1, jc: 0, sl: 0, hp: LIVES, al: 1, inv: 0, sw: 0, fz: 0, mg: 0, sh: 0, sn: 0, sm: 0, sk: 0, it: 0, zp: 0, ri: 0, ip: 0, gt: [], js: 0, ss: 0, is: 0, cn: 0, kt: 0, ln: 0, bn: 0, zn: 0, pu: 0 }; }
  function newRun(seed, o) {
    o = o || {}; const duel = o.duel ? 1 : 0, v0 = duel ? 105 : (o.v0 || 100);
    const S = { seed, v0, duel, ph: 'ready', pt: 0, t: 0, win: -1, r: [runner()], pe: [], ev: [] };
    if (duel) { S.r.push(runner()); S.r[1].x = 1700; }
    course(seed, v0); return S;
  }
  const speed = (S, r) => { let f = 100; if (r.sn > 0) f = 125; if (r.sw > 0 || r.sm > 0) f = r.sn > 0 ? 100 : r.sw > 0 ? 65 : 60; return (spd(S.v0, r.x) * f / 100) | 0; };
  const height = r => r.sl > 0 ? HSL : HS;

  function stumble(S, r, i, why) {
    if (r.inv > 0) return false;
    if (r.sh > 0) { r.sh = 0; r.inv = 60; S.ev.push({ t: 'shield', i }); return false; }
    r.hp--; r.inv = 100; r.sw = 50; S.ev.push({ t: 'hit', i, k: why });
    if (r.hp <= 0) r.al = 0;
    return true;
  }
  function fell(S, C, r, i) {
    const R = C.roofs[r.ri], T = (R.x0 <= r.x) ? R : R;   // the roof ahead (or the one whose wall was hit)
    if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'shield', i }); } else { r.hp--; S.ev.push({ t: 'fall', i }); }
    if (r.hp <= 0) { r.al = 0; return; }
    r.x = T.x0 + 300; r.y = T.y; r.vy = 0; r.g = 1; r.sl = 0; r.zp = 0; r.fz = 36; r.inv = 120; r.jb = 0; r.sb = 0; r.co = 0;
  }
  function roofAt(C, x) { ensure(C, x + 30000); const rs = C.roofs; let lo = 0, hi = rs.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (rs[m].x1 <= x) lo = m + 1; else hi = m; } return lo; }

  function runStep(S, C, r, i, inp) {
    ensure(C, r.x + 40000);
    const jh = inp & 1, sh = inp & 2, js = (inp >> 2) & 3, ss = (inp >> 4) & 3, is = (inp >> 6) & 3;
    const jp = js !== r.js, sp = ss !== r.ss, ip = is !== r.is; r.js = js; r.ss = ss; r.is = is;
    if (r.inv > 0) r.inv--; if (r.sw > 0) r.sw--; if (r.mg > 0) r.mg--; if (r.sn > 0) r.sn--; if (r.sm > 0) r.sm--; if (r.sk > 0) r.sk--;
    if (jp) r.jb = 8; else if (r.jb > 0) r.jb--;
    if (sp) r.sb = 8; else if (r.sb > 0) r.sb--;
    // a trick on the other runner
    if (ip && r.it && S.duel) {
      const o = S.r[1 - i];
      if (r.it === P.SMOKE) { if (o.sh > 0) { o.sh = 0; S.ev.push({ t: 'shield', i: 1 - i }); } else { o.sk = 200; } S.ev.push({ t: 'smoke', i }); }
      else {
        const ov = speed(S, o); let tx = o.x < r.x - ov * 40 ? r.x - 400 : o.x + ov * 70; /* behind me if they are well back, else ahead of them */ let ri = roofAt(C, tx), R = C.roofs[ri];
        if (R.x0 > tx - 300) tx = R.x0 + 700; if (tx > R.x1 - 300) { R = C.roofs[ri + 1]; tx = R.x0 + 700; }
        if (S.pe.length >= 4) S.pe.shift();
        S.pe.push({ x: tx, y: R.y, o: i, a: 30 }); S.ev.push({ t: 'peel', i });
      }
      r.it = 0;
    }
    if (r.fz > 0) { r.fz--; return; }
    const rs = C.roofs, v = speed(S, r);
    if (r.zp) {   // riding the wire
      const R = rs[r.ri], N = rs[r.ri + 1], ex = N.x0 + 600, y0 = R.y + 100, y1 = N.y + 300;
      r.x += (v * 13 / 10) | 0;
      if (r.x >= ex) { r.x = ex; r.y = y1; r.zp = 0; r.vy = 0; r.g = 0; r.dj = 1; r.zn++; r.ri++; S.ev.push({ t: 'zipend', i }); }
      else r.y = y0 + (((y1 - y0) * ((r.x - R.x1) >> 4)) / ((ex - R.x1) >> 4) | 0);
      items(S, C, r, i); return;
    }
    // jump, double jump, slide, fast drop
    if (r.jb > 0) {
      if (r.g || r.co > 0) { r.vy = JV; r.g = 0; r.co = 0; r.jb = 0; r.dj = 1; r.jc = 1; r.sl = 0; S.ev.push({ t: 'jump', i }); }
      else if (jp && r.dj) { r.vy = DJV; r.dj = 0; r.jb = 0; r.jc = 1; S.ev.push({ t: 'dj', i }); }
    }
    if (r.jc && !jh) { if (r.vy > CUT) r.vy = CUT; r.jc = 0; }
    if (r.sb > 0) {
      if (r.g) { r.sl = 28; r.sb = 0; S.ev.push({ t: 'slide', i }); }
      else if (sp && r.vy > FD) { r.vy = FD; r.jc = 0; }
    }
    if (r.sl > 0) { r.sl--; if (r.sl === 0 && sh && r.g) r.sl = 1; }
    const py = r.y;
    r.x += v;
    while (rs[r.ri].x1 <= r.x) r.ri++;
    let R = rs[r.ri], on = R.x0 <= r.x;
    // the start of a zip-line at the end of the roof behind
    if (!on && r.ri > 0) { const B = rs[r.ri - 1]; if (B.zip && r.x - B.x1 < 600 && r.y >= B.y - 60) { r.ri--; r.zp = 1; r.g = 0; r.sl = 0; r.vy = 0; S.ev.push({ t: 'zip', i }); return; } }
    if (r.g) {
      if (on) r.y = R.y; else { r.g = 0; r.co = 6; r.vy = 0; r.dj = 1; }
    } else {
      if (r.co > 0) r.co--;
      r.vy -= G; if (r.vy < VFALL) r.vy = VFALL; r.y += r.vy;
      if (on) {
        if (r.y <= R.y) {
          if (py >= R.y - STEP || r.y >= R.y - STEP) { r.y = R.y; r.vy = 0; r.g = 1; r.jc = 0; r.co = 0; S.ev.push({ t: 'land', i }); if (sh) r.sl = 20; }
          else { fell(S, C, r, i); return; }
        }
      } else if (r.y < R.y - 2600 && r.y < rs[r.ri ? r.ri - 1 : 0].y - 2600) { fell(S, C, r, i); return; }
    }
    items(S, C, r, i);
  }

  function give(S, r, i, id) {
    const o = S.duel ? S.r[1 - i] : null, h = mix(S.seed, id * 2 + 1) % 100; let k;
    if (!S.duel) k = h < 30 ? P.MAG : h < 55 ? P.SHD : h < 80 ? P.SNK : P.SLO;
    else { const behind = o.x > r.x; k = h < 18 ? P.MAG : h < 36 ? P.SHD : h < (behind ? 62 : 48) ? P.SNK : h < (behind ? 82 : 76) ? P.PEEL : P.SMOKE; }
    if (k === P.MAG) r.mg = 480; else if (k === P.SHD) r.sh = 1; else if (k === P.SNK) r.sn = 330; else if (k === P.SLO) r.sm = 300; else r.it = k;
    r.pu++; S.ev.push({ t: 'crate', i, k });
  }
  function items(S, C, r, i) {
    const its = C.items, top = r.y + height(r), l = r.x - HW, rt = r.x + HW;
    while (r.ip < its.length && its[r.ip][0] + 3400 < r.x) r.ip++;
    if (r.gt.length && r.gt[0] < r.ip) r.gt = r.gt.filter(k => k >= r.ip);
    const reach = r.mg > 0 ? 2600 : 0;
    for (let k = r.ip; k < its.length; k++) {
      const it = its[k], x = it[0]; if (x > r.x + 3000) break;
      const kind = it[2]; if (kind === K.PIGEON || r.gt.indexOf(k) >= 0) continue;
      if (kind === K.COIN || kind === K.KITE || kind === K.CRATE) {
        const dx = x - r.x, dy = it[1] - (r.y + 700), ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy;
        const hit = (ax < 520 && ay < 850) || (kind !== K.CRATE && reach && ax < reach && ay < reach);
        if (!hit) continue; r.gt.push(k);
        if (kind === K.COIN) { r.cn++; S.ev.push({ t: 'coin', i, big: k }); }
        else if (kind === K.KITE) { r.cn += 5; r.kt++; S.ev.push({ t: 'kite', i }); }
        else give(S, r, i, k);
        continue;
      }
      const w = it[3]; if (rt <= x || l >= x + w) continue;   // not level with it yet
      if (kind === K.TANK || kind === K.MONKEY) {
        if (r.y >= it[1] + it[4]) continue;
        if (r.zp) continue;
        if (kind === K.TANK) { if (r.inv === 0) { r.gt.push(k); stumble(S, r, i, K.TANK); if (!r.al) return; } }
        else { r.gt.push(k); if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'shield', i }); } else { const n = r.cn < 5 ? r.cn : 5; r.cn -= n; S.ev.push({ t: 'monkey', i, n }); } }
      } else if (kind === K.LINE) {
        if (r.y >= it[1] + LINE_HI) continue;
        if (top <= it[1] + LINE_LO) { if (r.sl > 0) { r.gt.push(k); r.ln++; S.ev.push({ t: 'duck', i }); } continue; }
        if (r.inv === 0) { r.gt.push(k); stumble(S, r, i, K.LINE); if (!r.al) return; }
      } else if (kind === K.WET) {
        if (r.g && r.sn === 0) { r.gt.push(k); if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'shield', i }); } else { r.sw = 45; S.ev.push({ t: 'slip', i }); } }
      } else if (kind === K.CHARPAI) {
        if (r.g) { r.gt.push(k); r.vy = BOUNCE; r.g = 0; r.dj = 1; r.jc = 0; r.sl = 0; r.bn++; S.ev.push({ t: 'bounce', i }); }
      }
    }
    // banana peels left by the other runner
    for (let k = 0; k < S.pe.length; k++) {
      const p = S.pe[k]; if (p.o === i || p.a > 0 || r.zp) continue;
      const dx = p.x - r.x; if (dx > 400 || dx < -400 || r.y < p.y || r.y > p.y + 700) continue;   // a proper jump clears it, a low hop does not
      S.pe.splice(k, 1); k--;
      if (r.sh > 0) { r.sh = 0; S.ev.push({ t: 'shield', i }); } else if (r.inv === 0) { r.sw = 70; r.sl = 0; S.ev.push({ t: 'peeled', i }); }
    }
  }

  function step(S, inp) {
    S.ev = [];
    const C = course(S.seed, S.v0);
    if (S.ph === 'ready') { S.pt++; for (let i = 0; i < S.r.length; i++) { const r = S.r[i], q = inp[i] | 0; r.js = (q >> 2) & 3; r.ss = (q >> 4) & 3; r.is = (q >> 6) & 3; } if (S.pt >= READY) { S.ph = 'run'; S.pt = 0; S.ev.push({ t: 'go', i: 0 }); } return; }
    if (S.ph === 'over') { S.pt++; return; }
    S.t++;
    for (const p of S.pe) if (p.a > 0) p.a--;
    for (let i = 0; i < S.r.length; i++) if (S.r[i].al) runStep(S, C, S.r[i], i, inp[i] | 0);
    if (!S.duel) { if (!S.r[0].al) { S.ph = 'over'; S.pt = 0; S.win = -1; S.ev.push({ t: 'over', i: 0 }); } return; }
    const a = S.r[0], b = S.r[1];
    if (!a.al || !b.al || S.t >= TMAX) {
      let w;
      if (a.al !== b.al) w = a.al ? 0 : 1; else w = a.x > b.x ? 0 : b.x > a.x ? 1 : a.cn > b.cn ? 0 : b.cn > a.cn ? 1 : -1;
      S.win = w; S.ph = 'over'; S.pt = 0; S.ev.push({ t: 'over', i: 0 });
    }
  }

  /* ---------- a simple computer runner: for the title scene and for tests ---------- */
  // mem: {j,s,js,ss,is,hold}. skill 0..100: how often it reacts in time.
  function auto(S, i, mem, skill) {
    const r = S.r[i]; if (!r || !r.al) return 0;
    const C = course(S.seed, S.v0), R = C.roofs[r.ri], v = speed(S, r) || 1, on = R.x0 <= r.x;
    if (mem.js == null) { mem.js = 0; mem.ss = 0; mem.is = 0; mem.j = 0; mem.s = 0; mem.hold = 0; }
    let wantJ = 0, wantS = 0, hold = 0;
    const lucky = (S.t % 16) ? mem.ok : (mem.ok = (mix(S.seed + i * 7919, S.t >> 4) % 100) < (skill == null ? 100 : skill));
    if (r.g && S.ph === 'run') {
      const e = R.x1 - r.x;
      if (!R.zip && e < v * 3 && e >= 0) { wantJ = 1; hold = 22; }
      const its = C.items;
      for (let k = r.ip; k < its.length; k++) {
        const it = its[k]; if (it[0] > r.x + v * 30) break; if (r.gt.indexOf(k) >= 0) continue;
        const d = it[0] - HW - r.x, kd = it[2];
        if (kd === K.TANK || kd === K.MONKEY) { if (d < v * 7 && d > -it[3]) { wantJ = 1; hold = 10; } }
        else if (kd === K.WET) { if (d < v * 4 && d > -200) { wantJ = 1; hold = 20; } }
        else if (kd === K.LINE) { if (d < v * 5 && r.x < it[0] + it[3] + HW + 100) wantS = 1; }
      }
      for (const p of S.pe) if (p.o !== i && p.y === r.y) { const d = p.x - r.x; if (d > 0 && d < v * 6) { wantJ = 1; hold = 6; } }
    } else if (!r.g && !r.zp && S.ph === 'run') {
      // over a gap and dropping below the roof ahead: use the second jump
      if (!on && r.dj && r.vy < 0 && r.y < R.y + 250) { wantJ = 1; hold = 14; }
      for (let k = r.ip; k < C.items.length; k++) { const it = C.items[k]; if (it[0] > r.x + v * 12) break; if (it[2] === K.LINE && r.gt.indexOf(k) < 0 && it[0] - r.x < v * 6 && r.y < it[1] + LINE_HI && on) wantS = 1; }
    }
    if (!lucky) { wantJ = 0; wantS = 0; }
    if (wantJ && !mem.j) { mem.js = (mem.js + 1) & 3; mem.hold = hold; }
    if (mem.hold > 0) { mem.hold--; wantJ = 1; }
    if (wantS && !mem.s) mem.ss = (mem.ss + 1) & 3;
    mem.j = wantJ; mem.s = wantS;
    if (r.it && S.duel && (S.t + i * 37) % 90 === 0) mem.is = (mem.is + 1) & 3;
    return (wantJ ? 1 : 0) | (wantS ? 2 : 0) | (mem.js << 2) | (mem.ss << 4) | (mem.is << 6);
  }

  window.RRS = { READY, TMAX, LIVES, K, P, PN, HW, HS, HSL, LINE_LO, LINE_HI, TANK_H, VMAX, G, JV, spd, mix, course, ensure, roofAt, newRun, step, speed, height, auto };
})();
