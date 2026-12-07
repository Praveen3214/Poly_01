/* Blast Maze: the rules. Deterministic integer maths only, so two phones given the same inputs stay identical.
   The board is 15 x 13 cells with a solid border. A cell is 1000 units; a player stands on cell centres along rows and columns.
   Input per player per frame: direction (0 none, 1 up, 2 down, 3 left, 4 right) + 8 when the drop button is held. */
(function (root) {
  'use strict';
  const GW = 15, GH = 13, C = 1000, HALF = 500;
  const FUSE = 150, FLAME = 32, ROUND_WIN = 3, CLOSE_AT = 60 * 60, CLOSE_EVERY = 14;
  const E = 0, PILLAR = 1, CRATE = 2, WALL = 3;
  const IT = { BOMB: 1, FIRE: 2, SPEED: 3, KICK: 4 };
  const SPEEDS = [40, 48, 56, 64];
  const DIRS = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]];

  function rnd(S) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % 10007; } // 0..10006
  const idx = (x, y) => y * GW + x;

  // the order in which the closing walls fall: a spiral from the outside in, leaving the middle open
  const SPIRAL = (() => {
    const out = []; let x0 = 1, y0 = 1, x1 = GW - 2, y1 = GH - 2;
    while (x1 - x0 >= 4 && y1 - y0 >= 2) {
      for (let x = x0; x <= x1; x++) out.push(idx(x, y0));
      for (let y = y0 + 1; y <= y1; y++) out.push(idx(x1, y));
      for (let x = x1 - 1; x >= x0; x--) out.push(idx(x, y1));
      for (let y = y1 - 1; y > y0; y--) out.push(idx(x0, y));
      x0++; y0++; x1--; y1--;
    }
    return out;
  })();

  function newMatch(seed) {
    const S = { rs: seed | 0 || 1, fr: 0, sc: [0, 0], rd: 0, ph: 'play', pf: 0, win: -1, rw: -1, ev: [] };
    newRound(S); return S;
  }
  function newRound(S) {
    const g = new Array(GW * GH).fill(E), hid = new Array(GW * GH).fill(0);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1 || (x % 2 === 0 && y % 2 === 0)) g[idx(x, y)] = PILLAR;
    }
    const safe = new Set([idx(1, 1), idx(2, 1), idx(1, 2), idx(GW - 2, GH - 2), idx(GW - 3, GH - 2), idx(GW - 2, GH - 3)]);
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== E || safe.has(i)) continue;
      if (rnd(S) < 7200) { g[i] = CRATE; const r = rnd(S); if (r < 3300) hid[i] = r < 1250 ? IT.BOMB : r < 2500 ? IT.FIRE : r < 2950 ? IT.SPEED : IT.KICK; }
    }
    S.g = g; S.hid = hid; S.it = new Array(GW * GH).fill(0); S.fl = new Array(GW * GH).fill(0); S.fo = new Array(GW * GH).fill(0); S.drop = [];
    S.b = []; S.bid = 1; S.rt = 0; S.ci = 0; S.cdone = 0; S.ph = 'ready'; S.pf = 0; S.rw = -1;
    S.p = [mkPlayer(1, 1), mkPlayer(GW - 2, GH - 2)];
  }
  const mkPlayer = (cx, cy) => ({ x: cx * C + HALF, y: cy * C + HALF, d: 2, mv: 0, al: 1, max: 1, rng: 2, spd: 0, kick: 0, pb: 0, df: 0 });

  const cellOf = v => (v / C) | 0;
  function bombAt(S, i) { for (const b of S.b) if (b.c === i) return b; return null; }
  // can player pi walk into cell i?
  function open(S, i, pi) {
    const t = S.g[i]; if (t !== E) return false;
    const b = bombAt(S, i); if (b && !(pi >= 0 && b.pass[pi])) return false;
    return true;
  }

  function step(S, inp) {
    S.ev = []; S.fr++;
    if (S.ph === 'over') { S.pf++; return; }
    if (S.ph === 'end') { // a short pause between rounds
      if (++S.pf >= 150) { if (S.sc[0] >= ROUND_WIN || S.sc[1] >= ROUND_WIN) { S.ph = 'over'; S.win = S.sc[0] > S.sc[1] ? 0 : 1; S.pf = 0; S.ev.push({ t: 'match', i: S.win }); } else { S.rd++; newRound(S); S.ev.push({ t: 'round' }); } }
      return;
    }
    if (S.ph === 'ready') { for (let i = 0; i < 2; i++) S.p[i].pb = inp[i] | 0; if (++S.pf >= 100) { S.ph = 'play'; S.pf = 0; S.ev.push({ t: 'go' }); } return; }
    S.rt++;
    for (let i = 0; i < 2; i++) dropBomb(S, i, inp[i] | 0);
    for (let i = 0; i < 2; i++) movePlayer(S, i, inp[i] | 0);
    slideBombs(S);
    // fuses
    for (const b of S.b) b.t--;
    let guard = 0;
    while (guard++ < 40) { const b = S.b.find(b => b.t <= 0); if (!b) break; explode(S, b); }
    // flames burn out; hidden power-ups appear when their crate's flame is gone
    for (let i = 0; i < S.fl.length; i++) if (S.fl[i] > 0 && --S.fl[i] === 0 && S.hid[i] && S.g[i] === E) { S.it[i] = S.hid[i]; S.hid[i] = 0; }
    // pick up
    for (let i = 0; i < 2; i++) { const p = S.p[i]; if (!p.al) continue; const c = idx(cellOf(p.x), cellOf(p.y)), k = S.it[c]; if (!k) continue;
      S.it[c] = 0; if (k === IT.BOMB) p.max = Math.min(8, p.max + 1); else if (k === IT.FIRE) p.rng = Math.min(8, p.rng + 1); else if (k === IT.SPEED) p.spd = Math.min(3, p.spd + 1); else if (k === IT.KICK) p.kick = 1;
      S.ev.push({ t: 'pick', i, k }); }
    closeWalls(S);
    // burned?
    for (let i = 0; i < 2; i++) { const p = S.p[i]; if (!p.al) continue; const c = idx(cellOf(p.x), cellOf(p.y)); if (S.fl[c] > 0 || S.g[c] === WALL) { p.al = 0; p.df = S.fr; S.ev.push({ t: 'die', i, by: S.g[c] === WALL ? -1 : S.fo[c] }); } }
    const a0 = S.p[0].al, a1 = S.p[1].al;
    if (!a0 || !a1) {
      // a player who dies a moment after the other still shares the round: wait a few frames before deciding
      if (S.rw === -1) S.rw = S.fr;
      if (S.fr - S.rw >= 10 || (!a0 && !a1)) {
        S.ph = 'end'; S.pf = 0; const w = a0 && !a1 ? 0 : a1 && !a0 ? 1 : -1; S.rwin = w; if (w >= 0) S.sc[w]++;
        S.ev.push({ t: 'rend', i: w });
      }
    }
  }

  function movePlayer(S, i, inp) {
    const p = S.p[i]; if (!p.al) return; const d = inp & 7; p.mv = 0; if (d < 1 || d > 4) return;
    p.d = d; const [dx, dy] = DIRS[d]; let sp = SPEEDS[p.spd];
    const cx = cellOf(p.x), cy = cellOf(p.y);
    if (dx) {
      // line up with a row first; slip round a corner when the way ahead is blocked but a neighbouring row is open
      const off = p.y - (cy * C + HALF);
      if (off !== 0) {
        let ty = cy;
        if (!open(S, idx(cx + dx, cy), i) && off !== 0) { const ny = cy + (off > 0 ? 1 : -1); if (open(S, idx(cx + dx, ny), i) && open(S, idx(cx, ny), i)) ty = ny; }
        const tc = ty * C + HALF, mv = Math.min(sp, Math.abs(tc - p.y)); p.y += Math.sign(tc - p.y) * mv; sp -= mv; p.mv = 1;
        if (p.y !== tc) return;
      }
      const ccx = cellOf(p.x), centre = ccx * C + HALF, ahead = idx(ccx + dx, cellOf(p.y));
      let nx = p.x + dx * sp;
      if (!open(S, ahead, i)) {
        if ((dx > 0 && nx > centre) || (dx < 0 && nx < centre)) nx = centre;
        tryKick(S, i, ahead, dx, 0);
      }
      if (nx !== p.x) p.mv = 1; p.x = nx;
    } else {
      const off = p.x - (cx * C + HALF);
      if (off !== 0) {
        let tx = cx;
        if (!open(S, idx(cx, cy + dy), i)) { const nx = cx + (off > 0 ? 1 : -1); if (open(S, idx(nx, cy + dy), i) && open(S, idx(nx, cy), i)) tx = nx; }
        const tc = tx * C + HALF, mv = Math.min(sp, Math.abs(tc - p.x)); p.x += Math.sign(tc - p.x) * mv; sp -= mv; p.mv = 1;
        if (p.x !== tc) return;
      }
      const ccy = cellOf(p.y), centre = ccy * C + HALF, ahead = idx(cellOf(p.x), ccy + dy);
      let ny = p.y + dy * sp;
      if (!open(S, ahead, i)) {
        if ((dy > 0 && ny > centre) || (dy < 0 && ny < centre)) ny = centre;
        tryKick(S, i, ahead, 0, dy);
      }
      if (ny !== p.y) p.mv = 1; p.y = ny;
    }
    // once a player has stepped off a fresh charge, it blocks them like any other
    for (const b of S.b) if (b.pass[i]) { const bx = (b.c % GW) * C + HALF, by = ((b.c / GW) | 0) * C + HALF; if (Math.abs(p.x - bx) >= 800 || Math.abs(p.y - by) >= 800) b.pass[i] = 0; }
  }
  function tryKick(S, i, cell, dx, dy) {
    const p = S.p[i]; if (!p.kick) return; const b = bombAt(S, cell); if (!b || b.vx || b.vy || b.pass[i]) return;
    b.vx = dx; b.vy = dy; b.ox = 0; b.oy = 0; S.ev.push({ t: 'kick', i });
  }
  function slideBombs(S) {
    for (const b of S.b) {
      if (!b.vx && !b.vy) continue;
      b.ox += b.vx * 90; b.oy += b.vy * 90;
      if (Math.abs(b.ox) >= C || Math.abs(b.oy) >= C) {
        const nx = (b.c % GW) + b.vx, ny = ((b.c / GW) | 0) + b.vy; b.c = idx(nx, ny); b.ox = 0; b.oy = 0;
      }
      if (b.ox === 0 && b.oy === 0) {
        const nx = (b.c % GW) + b.vx, ny = ((b.c / GW) | 0) + b.vy, n = idx(nx, ny);
        let blocked = S.g[n] !== E || bombAt(S, n) || S.it[n];
        for (const p of S.p) if (p.al && idx(cellOf(p.x), cellOf(p.y)) === n) blocked = true;
        if (blocked) { b.vx = 0; b.vy = 0; }
      }
    }
  }
  function dropBomb(S, i, inp) {
    const p = S.p[i], press = (inp & 8) && !(p.pb & 8); p.pb = inp;
    if (!press || !p.al) return;
    const c = idx(cellOf(p.x), cellOf(p.y)); if (bombAt(S, c)) return;
    let mine = 0; for (const b of S.b) if (b.o === i) mine++;
    if (mine >= p.max) return;
    const pass = [0, 0]; S.p.forEach((q, k) => { if (q.al && idx(cellOf(q.x), cellOf(q.y)) === c) pass[k] = 1; });
    S.b.push({ id: S.bid++, c, t: FUSE, o: i, r: p.rng, pass, vx: 0, vy: 0, ox: 0, oy: 0 });
    S.ev.push({ t: 'drop', i });
  }
  function explode(S, b) {
    S.b.splice(S.b.indexOf(b), 1);
    const bx = b.c % GW, by = (b.c / GW) | 0; S.fl[b.c] = FLAME; S.fo[b.c] = b.o; const cells = [b.c];
    for (let d = 1; d <= 4; d++) {
      const [dx, dy] = DIRS[d];
      for (let k = 1; k <= b.r; k++) {
        const x = bx + dx * k, y = by + dy * k, i = idx(x, y), t = S.g[i];
        if (t === PILLAR || t === WALL) break;
        S.fo[i] = b.o;
        if (t === CRATE) { S.g[i] = E; S.fl[i] = FLAME; cells.push(i); S.ev.push({ t: 'crate', c: i }); break; }
        const o = bombAt(S, i); if (o) { o.t = 0; S.fl[i] = FLAME; cells.push(i); break; }
        if (S.it[i]) { S.it[i] = 0; S.fl[i] = FLAME; cells.push(i); break; }
        S.fl[i] = FLAME; cells.push(i);
      }
    }
    S.ev.push({ t: 'boom', i: b.o, big: b.r > 3 ? 1 : 0, c: b.c, cells });
  }
  function closeWalls(S) {
    if (S.rt < CLOSE_AT) return;
    if (S.ci >= SPIRAL.length && !S.cdone) S.cdone = S.rt;
    if (S.cdone && S.rt - S.cdone >= 600 && S.ph === 'play') { S.ph = 'end'; S.pf = 0; S.rwin = -1; S.ev.push({ t: 'rend', i: -1 }); return; }
    if (S.rt === CLOSE_AT) S.ev.push({ t: 'close' });
    if ((S.rt - CLOSE_AT) % CLOSE_EVERY !== 0) return;
    while (S.ci < SPIRAL.length && S.g[SPIRAL[S.ci]] === PILLAR) S.ci++;
    if (S.ci >= SPIRAL.length) return;
    const i = SPIRAL[S.ci++]; S.g[i] = WALL; S.hid[i] = 0; S.it[i] = 0; S.fl[i] = 0;
    const b = bombAt(S, i); if (b) S.b.splice(S.b.indexOf(b), 1);
    S.drop.push(i); if (S.drop.length > 4) S.drop.shift();
    S.ev.push({ t: 'wall', c: i });
  }

  /* ---------- the computer player ---------- */
  // Works on a copy of what any player can see. Returns an input value. level 0 easy .. 2 hard.
  function cpu(S, me, level, mem) { const v = think(S, me, level, mem); mem.lastDir = v & 7; return v; }
  function think(S, me, level, mem) {
    const p = S.p[me], o = S.p[1 - me]; if (!p.al || S.ph !== 'play') return 0;
    mem.t = (mem.t || 0) + 1;
    // when will each cell be on fire? (frames from now; 0 = burning now)
    const danger = new Array(GW * GH).fill(999);
    for (let i = 0; i < S.fl.length; i++) if (S.fl[i] > 0) danger[i] = 0;
    const bombs = S.b.map(b => ({ c: b.c, t: b.t, r: b.r })).sort((a, b) => a.t - b.t);
    const mark = (b, extra) => { const bx = b.c % GW, by = (b.c / GW) | 0, t = Math.min(b.t, danger[b.c]); danger[b.c] = Math.min(danger[b.c], t);
      for (let d = 1; d <= 4; d++) { const [dx, dy] = DIRS[d]; for (let k = 1; k <= b.r; k++) { const i = idx(bx + dx * k, by + dy * k), g = S.g[i]; if (g === PILLAR || g === WALL) break; danger[i] = Math.min(danger[i], t); if (g === CRATE || (extra && extra === i)) break; const ob = bombs.find(q => q.c === i); if (ob && ob.t > t) ob.t = t; } } };
    for (const b of bombs) mark(b);
    if (S.rt >= CLOSE_AT - 240) for (let k = S.ci; k < Math.min(SPIRAL.length, S.ci + 14); k++) danger[SPIRAL[k]] = Math.min(danger[SPIRAL[k]], Math.max(0, CLOSE_AT - S.rt) + (k - S.ci) * CLOSE_EVERY);
    const here = idx(cellOf(p.x), cellOf(p.y)), spd = SPEEDS[p.spd], perCell = Math.ceil(C / spd) + 2;
    const walk = i => S.g[i] === E && (!bombAt(S, i) || i === here);
    // finish the step to the middle of a cell before deciding again
    const offx = p.x - ((here % GW) * C + HALF), offy = p.y - (((here / GW) | 0) * C + HALF);
    if ((Math.abs(offx) > 0 || Math.abs(offy) > 0) && mem.lastDir) {
      const [dx, dy] = DIRS[mem.lastDir];
      if ((dx && Math.sign(offx) === -dx) || (dy && Math.sign(offy) === -dy)) return mem.lastDir | (mem.dropNext ? 8 : 0);
    }
    // breadth-first search from here, returning distances and first steps
    function bfs(dg) {
      const dist = new Array(GW * GH).fill(-1), first = new Array(GW * GH).fill(0); dist[here] = 0; const q = [here];
      while (q.length) { const c = q.shift(); for (let d = 1; d <= 4; d++) { const n = c + DIRS[d][0] + DIRS[d][1] * GW; if (dist[n] >= 0 || !walk(n)) continue; const enter = dist[c] * perCell + (perCell >> 1) - 6, exit = (dist[c] + 1) * perCell + (perCell >> 1) + 6; if (dg[n] < 999 && dg[n] <= exit && dg[n] + FLAME + 2 >= enter) continue; dist[n] = dist[c] + 1; first[n] = c === here ? d : first[c]; q.push(n); } }
      return { dist, first };
    }
    const toward = d => d; // direction value
    const go = (dist, first, goodFn) => { let best = -1, bd = 1e9; for (let i = 0; i < dist.length; i++) if (dist[i] >= 0 && goodFn(i)) { const v = dist[i]; if (v < bd) { bd = v; best = i; } } return best; };
    const align = d => d; // the rules line the player up with the row or column on their own
    const { dist, first } = bfs(danger);
    // 1. get out of danger
    if (danger[here] < 999) {
      const t = go(dist, first, i => danger[i] === 999);
      if (t >= 0 && t !== here) return align(first[t]);
      return mem.lastDir || 0;
    }
    // reaction time: easier computers think less often
    const think = [9, 5, 2][level];
    if (mem.t % think !== 0 && mem.lastDir && mem.hold > 0) { const n = here + DIRS[mem.lastDir][0] + DIRS[mem.lastDir][1] * GW; if (danger[n] === 999) { mem.hold--; return mem.lastDir; } }
    // 2. drop a charge if it would hit the opponent or a crate and there is a way out
    const ox = cellOf(o.x), oy = cellOf(o.y), hx = here % GW, hy = (here / GW) | 0;
    const inLine = o.al && ((ox === hx && Math.abs(oy - hy) <= p.rng) || (oy === hy && Math.abs(ox - hx) <= p.rng)) && clearLine(S, hx, hy, ox, oy);
    let nearCrate = false; for (let d = 1; d <= 4; d++) if (S.g[here + DIRS[d][0] + DIRS[d][1] * GW] === CRATE) nearCrate = true;
    let mine = 0; for (const b of S.b) if (b.o === me) mine++;
    if ((inLine || nearCrate) && mine < p.max && !bombAt(S, here) && (level > 0 || mem.t % 3 === 0)) {
      const d2 = danger.slice(); mark({ c: here, t: FUSE, r: p.rng }, -1);
      const after = danger; const b2 = bfs(after); const esc = go(b2.dist, b2.first, i => after[i] === 999);
      for (let i = 0; i < d2.length; i++) danger[i] = d2[i];
      if (esc >= 0 && b2.dist[esc] * perCell < FUSE - 25) { mem.lastDir = b2.first[esc]; mem.hold = 3; return 8 | b2.first[esc]; }
    }
    // 3. go for a power-up, a crate to blast, or the opponent
    const ok = i => danger[i] === 999;
    let t = go(dist, first, i => S.it[i] > 0 && ok(i));
    if (t < 0 || dist[t] > 7) {
      const crateSpot = i => { for (let d = 1; d <= 4; d++) if (S.g[i + DIRS[d][0] + DIRS[d][1] * GW] === CRATE) return true; return false; };
      const t2 = go(dist, first, i => i !== here && ok(i) && crateSpot(i));
      const hunt = level >= 1 && (p.max >= 2 || S.rt > 1800) ? go(dist, first, i => i !== here && ok(i) && Math.abs((i % GW) - ox) + Math.abs(((i / GW) | 0) - oy) <= 1) : -1;
      t = hunt >= 0 && (t2 < 0 || dist[hunt] < dist[t2] + 4) ? hunt : t2 >= 0 ? t2 : hunt;
    }
    // when the walls are coming, head for the part of the maze that stays open longest
    if (S.rt >= CLOSE_AT - 300) { const late = i => { const k = SPIRAL.indexOf(i); return k < 0 || k > S.ci + 40; }; if (!late(here)) { const c = go(dist, first, i => ok(i) && late(i)); if (c >= 0) t = c; } }
    if (t >= 0 && t !== here) { const d = first[t], n = here + DIRS[d][0] + DIRS[d][1] * GW; if (danger[n] < 999 && danger[n] < perCell * 3) { mem.lastDir = 0; return 0; } mem.lastDir = toward(d); mem.hold = 2; return mem.lastDir; }
    mem.lastDir = 0; return 0;
  }
  function clearLine(S, x0, y0, x1, y1) {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0); let x = x0, y = y0;
    while (x !== x1 || y !== y1) { x += dx; y += dy; const g = S.g[idx(x, y)]; if (g !== E) return false; }
    return true;
  }

  const API = { GW, GH, C, HALF, FUSE, FLAME, ROUND_WIN, CLOSE_AT, CLOSE_EVERY, E, PILLAR, CRATE, WALL, IT, SPIRAL, newMatch, step, cpu, idx };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BM = API;
})(typeof window !== 'undefined' ? window : globalThis);
