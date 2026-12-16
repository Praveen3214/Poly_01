/* Pipe Duel: the rules. Deterministic integer maths only, so both phones stay identical under rollback.
   A 9 x 9 board. Each player has a source in opposite corners and lays pipe from a hand of three pieces,
   always next to their own pipe. After a short build time both flows start; a flow fills one tile at a time.
   If the next tile isn't one of its own pipes with an opening facing it, the flow backs up (5 s in all per
   round) and then bursts. The last flow still running takes the round; first to 3 rounds wins.
   Input per player: 0, or an order 1 + cell + slot*128 + (counter & 7)*512. A player keeps sending the same
   value until their next order, so a new order is simply a changed value. */
(function (root) {
  'use strict';
  const W = 9, H = 9, N = W * H;
  const START = 480;            // 8 s to build before the flows start
  const T0 = 150, TMIN = 48, SPEED = 90;   // frames to fill a tile: 2.5 s at first, one frame quicker every 1.5 s
  const COOL = 40;              // frames between placements
  const PUMP_T = 300;           // a surge doubles the rival's flow for 5 s
  const BACKUP = 300;           // a blocked flow backs up for up to 5 s in all before the pipe bursts
  const GAP = 210, WIN = 3;     // 3.5 s between rounds; first to 3
  // directions: 0 north (y-1), 1 east (x+1), 2 south, 3 west. A pipe is a 4-bit mask of its openings.
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const PIPES = [10, 5, 3, 6, 12, 9, 15];      // across, up-down, four bends, a crossing
  const WEIGHT = [3, 3, 2, 2, 2, 2, 1];
  const ROCK = 16, VALVE = 16, PUMP = 17, SRC = 18;
  const SRCS = [{ x: 1, y: H - 2, out: 1 }, { x: W - 2, y: 1, out: 3 }];   // a half turn of each other
  const rot2 = m => m >= 16 ? m : ((m << 2) | (m >> 2)) & 15;
  const isPipe = k => k > 0 && k < 16;
  const nb = (c, d) => { const x = c % W + DX[d], y = (c / W | 0) + DY[d]; return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x; };
  // which channel of a tile a flow entering from side e uses (only a crossing has two), and where it leaves
  const chan = (k, e) => k === 15 ? e & 1 : 0;
  const exitOf = (k, e) => k === 15 ? e ^ 2 : 31 - Math.clz32(k & ~(1 << e) & 15);
  const mix = (a, b) => { let h = Math.imul(a ^ Math.imul(b + 1, 0x9E3779B1 | 0), 0x85EBCA6B | 0); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35 | 0); h ^= h >>> 16; return h; };

  // the n-th piece dealt in a round: the same for both players (the second player's is turned half round, like their corner)
  function deal(seed, n, s) {
    let p;
    if (n === 0) p = 10;
    else if (n % 10 === 9) p = ((n / 10) | 0) % 2 === 0 ? VALVE : PUMP;
    else { let r = (mix(seed, n) >>> 0) % 15, i = 0; while (r >= WEIGHT[i]) r -= WEIGHT[i++]; p = PIPES[i]; }
    return s === 1 ? rot2(p) : p;
  }
  const tileTime = rt => Math.max(TMIN, T0 - (((rt - START) / SPEED) | 0));

  function newMatch(seed) {
    const S = { seed: seed | 0 || 1, t: 0, round: 0, score: [0, 0], win: -1, li: [0, 0], ev: [] };
    newRound(S); return S;
  }
  function newRound(S) {
    const rs = mix(S.seed, 1000 + S.round) | 0 || 1;
    Object.assign(S, { rs, rt: 0, ph: 'build', rw: -1, why: '', gt: 0, k: new Array(N).fill(0), o: new Array(N).fill(-1), f: new Array(N).fill(0),
      h: [[0, 0, 0], [0, 0, 0]], dn: [3, 3], cd: [0, 0], pump: [0, 0], n: [0, 0], bk: [BACKUP, BACKUP], stuck: [0, 0], fl: [] });
    for (const s of [0, 1]) {
      const q = SRCS[s], c = q.y * W + q.x; S.k[c] = SRC; S.o[c] = s; S.f[c] = 1;
      S.fl.push({ c, e: -1, x: q.out, p: 0, T: T0, run: 1 });
      for (let i = 0; i < 3; i++) S.h[s][i] = deal(rs, i, s);
    }
  }

  // can side s's flow pass from its neighbour into tile c through side e?
  function accepts(S, s, c, e) { if (c < 0) return false; const k = S.k[c]; return isPipe(k) && S.o[c] === s && (k >> e & 1) === 1 && (S.f[c] >> chan(k, e) & 1) === 0; }
  // the two tiles a rival's flow will pour into next are safe from you: you can't block or seal them
  function ahead(S, c, s) {
    const f = S.fl[1 - s]; if (!f.run) return false;
    const a = nb(f.c, f.x); if (a === c) return true;
    return accepts(S, 1 - s, a, f.x ^ 2) && nb(a, exitOf(S.k[a], f.x ^ 2)) === c;
  }
  // new pipe goes next to your own pipe or source
  function touches(S, s, c) { for (let d = 0; d < 4; d++) { const b = nb(c, d); if (b >= 0 && S.o[b] === s && (isPipe(S.k[b]) || S.k[b] === SRC)) return true; } return false; }
  function legal(S, s, piece, c) {
    if (S.ph !== 'build' && S.ph !== 'flow') return false;
    if (piece === PUMP) return S.ph === 'flow';
    if (!(c >= 0 && c < N)) return false;
    const k = S.k[c];
    if (piece === VALVE) return k === 0 && !ahead(S, c, s);           // a valve seals any empty tile
    if (k === 0) return touches(S, s, c) && !ahead(S, c, s);
    return isPipe(k) && S.o[c] === s && S.f[c] === 0;                // or swap one of your own that is still dry
  }
  const encode = (c, slot, cnt) => 1 + c + slot * 128 + (cnt & 7) * 512;
  const decode = v => { v -= 1; return { c: v % 128, slot: ((v / 128) | 0) % 4 }; };

  function place(S, s, o) {
    const piece = S.h[s][o.slot], c = o.c;
    if (piece === PUMP) { S.pump[1 - s] = PUMP_T; S.ev.push({ t: 'pump', i: s }); }
    else if (piece === VALVE) { S.k[c] = ROCK; S.o[c] = s; S.ev.push({ t: 'valve', i: s, c }); }
    else { const rep = S.k[c] !== 0; S.k[c] = piece; S.o[c] = s; S.ev.push({ t: 'place', i: s, c, k: piece, rep }); }
    S.cd[s] = COOL;
    S.h[s][o.slot] = deal(S.rs, S.dn[s]++, s);
  }

  /* ---------- one frame ---------- */
  function step(S, inp) {
    S.ev = []; S.t++;
    if (S.ph === 'over') return;
    if (S.ph === 'gap') {
      for (const s of [0, 1]) S.li[s] = inp[s] | 0;      // orders sent between rounds are dropped
      if (++S.gt < GAP) return;
      if (Math.max(S.score[0], S.score[1]) >= WIN) { S.ph = 'over'; S.win = S.score[0] > S.score[1] ? 0 : 1; S.ev.push({ t: 'end', i: S.win }); return; }
      S.round++; newRound(S); S.ev.push({ t: 'round' }); return;
    }
    S.rt++;
    // orders: both decided against the same board, and two orders for the same tile on the same frame both bounce
    const ord = [null, null];
    for (const s of [0, 1]) {
      const v = inp[s] | 0;
      if (v && v !== S.li[s]) {
        S.li[s] = v; const o = decode(v);
        if (o.slot > 2 || S.cd[s] > 0 || !legal(S, s, S.h[s][o.slot], o.c)) S.ev.push({ t: 'nope', i: s });
        else ord[s] = o;
      } else if (!v) S.li[s] = 0;
    }
    if (ord[0] && ord[1] && ord[0].c === ord[1].c && S.h[0][ord[0].slot] !== PUMP && S.h[1][ord[1].slot] !== PUMP) { S.ev.push({ t: 'nope', i: 0 }, { t: 'nope', i: 1 }); ord[0] = ord[1] = null; }
    for (const s of [0, 1]) if (ord[s]) place(S, s, ord[s]);
    for (const s of [0, 1]) { if (S.cd[s] > 0) S.cd[s]--; if (S.pump[s] > 0) S.pump[s]--; }
    if (S.rt === START) { S.ph = 'flow'; S.ev.push({ t: 'go' }); }
    if (S.ph !== 'flow') return;
    // the flows
    const spill = [false, false];
    for (const s of [0, 1]) {
      const f = S.fl[s]; f.p += S.pump[s] > 0 ? 2 : 1;
      if (f.p < f.T) continue;
      const c = nb(f.c, f.x), e = f.x ^ 2;
      if (accepts(S, s, c, e)) {
        const k = S.k[c]; S.f[c] |= 1 << chan(k, e);
        f.p = S.stuck[s] ? 0 : f.p - f.T; f.c = c; f.e = e; f.x = exitOf(k, e); f.T = tileTime(S.rt); S.n[s]++; S.stuck[s] = 0;
        S.ev.push({ t: 'enter', i: s, c });
        continue;
      }
      const why = c < 0 ? 'edge' : S.k[c] === 0 ? 'open' : S.k[c] === ROCK ? 'valve' : S.o[c] !== s ? 'block' : 'kink';
      f.p = f.T;
      if (S.bk[s] > 0) {
        // backing up: the pressure gauge drains (twice as fast under a surge) until there is somewhere to go
        S.bk[s] = Math.max(0, S.bk[s] - (S.pump[s] > 0 ? 2 : 1));
        if (!S.stuck[s]) { S.stuck[s] = 1; S.ev.push({ t: 'stuck', i: s, c: f.c, d: f.x, why }); }
      } else {
        f.run = 0; spill[s] = true;
        S.ev.push({ t: 'spill', i: s, c: f.c, d: f.x, why });
        S.why = S.why ? 'both' : why;
      }
    }
    // both burst on the same frame: the longer line takes the round
    if (spill[0] || spill[1]) {
      S.rw = spill[0] && spill[1] ? (S.n[0] === S.n[1] ? -1 : S.n[0] > S.n[1] ? 0 : 1) : spill[0] ? 1 : 0;
      if (S.rw >= 0) S.score[S.rw]++;
      S.ph = 'gap'; S.gt = 0; S.ev.push({ t: 'rend', i: S.rw, why: S.why });
    }
  }

  /* ---------- reading the board (the view and the computer both use these) ---------- */
  // follow side s's pipes from its flow: how many tiles are ready ahead, and where the line runs out
  function chain(S, s) {
    const f = S.fl[s], seen = new Set(); let c = f.c, x = f.x, n = 0;
    for (let g = 0; g < 2 * N; g++) {
      const d = nb(c, x), e = x ^ 2;
      if (!accepts(S, s, d, e) || seen.has(d * 2 + chan(S.k[d], e))) return { n, last: c, end: d, dir: x };
      seen.add(d * 2 + chan(S.k[d], e)); c = d; x = exitOf(S.k[d], e); n++;
    }
    return { n, last: c, end: -1, dir: x };
  }
  // frames until side s bursts if nobody touches the board (backing up included)
  function slack(S, s, ch) {
    const f = S.fl[s]; if (!f.run) return 0; ch = ch || chain(S, s);
    const rate = S.pump[s] > 0 ? 2 : 1, wait = S.ph === 'build' ? START - S.rt : 0, T = tileTime(Math.max(S.rt, START));
    return wait + Math.ceil((f.T - f.p) / rate) + ch.n * T + Math.ceil(S.bk[s] / rate);
  }
  // empty tiles reachable from c (capped)
  function room(S, c, cap) {
    if (c < 0 || S.k[c] !== 0) return 0;
    const seen = new Uint8Array(N), q = [c]; seen[c] = 1; let n = 0;
    while (q.length && n < cap) { const a = q.pop(); n++; for (let d = 0; d < 4; d++) { const b = nb(a, d); if (b >= 0 && !seen[b] && S.k[b] === 0) { seen[b] = 1; q.push(b); } } }
    return n;
  }

  /* ---------- the computer plumber (plays any side; sees only what both players can see) ---------- */
  // how good a line is: tiles ready ahead, open room past its end, time left, and (when sharp) whether the rival can reach its end
  function score(S, s, wOpp, wise) {
    const val = (q, who) => {
      const n = q.n, r = room(S, q.end, 30), sl = slack(S, who, q);
      let v = 16 * Math.min(n, 2) + 6 * Math.min(n, 5) + 2 * Math.min(n, 12) + (r === 0 ? -28 : 2.2 * Math.min(r, 12) + 0.35 * Math.min(r, 30)) + (sl < 200 ? -30 : 0);
      if (wise) { if (r > 0 && touches(S, 1 - who, q.end)) v -= 10; v += Math.min(sl, 600) / 30; }
      return v;
    };
    return val(chain(S, s), s) - wOpp * val(chain(S, 1 - s), 1 - s);
  }
  function cpu(S, s, level, mem) {
    if (S.ph !== 'build' && S.ph !== 'flow') { mem.wait = 20; return mem.v || 0; }
    mem.cnt = mem.cnt || 0; mem.idle = mem.idle || 0;
    if (mem.r == null) mem.r = (S.seed * 7 + s * 101 + 13) | 0 || 1;
    const rnd = () => { let x = mem.r | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; mem.r = x | 0; return (x >>> 0) / 4294967296; };
    const every = [44, 28, 10][level];
    if (mem.wait > 0) mem.wait--;
    if (S.cd[s] > 0 || mem.wait > 0) return mem.v || 0;
    mem.wait = every + ((rnd() * every / 2) | 0);
    const wOpp = [0.45, 0.85, 1][level], noise = [14, 5, 6][level], wise = level === 2;
    const base = score(S, s, wOpp, wise), cand = [];
    for (let slot = 0; slot < 3; slot++) {
      const p = S.h[s][slot];
      if (p === PUMP) {
        if (S.ph !== 'flow' || S.pump[1 - s] > 0) continue;
        const sl = slack(S, 1 - s), T = tileTime(S.rt);
        cand.push({ slot, c: 0, g: sl < 2 * T + 60 ? 40 : sl < 4 * T ? 6 : -4 });
        continue;
      }
      for (let c = 0; c < N; c++) {
        if (!legal(S, s, p, c)) continue;
        const k0 = S.k[c], o0 = S.o[c];
        S.k[c] = p === VALVE ? ROCK : p; S.o[c] = s;
        let g = score(S, s, wOpp, wise) - base;
        S.k[c] = k0; S.o[c] = o0;
        if (p === VALVE) g -= 6;                          // keep it for a good moment
        cand.push({ slot, c, g: g + (rnd() - 0.5) * noise });
      }
    }
    if (!cand.length) return mem.v || 0;
    cand.sort((a, b) => b.g - a.g);
    let pick = cand[0];
    if (level === 0 && cand.length > 2 && rnd() < 0.35) pick = cand[1 + ((rnd() * 2) | 0)];
    // nothing helps: hold a while, then let the least harmful piece go
    if (pick.g <= 0.5) { const hurry = slack(S, s) < 3 * tileTime(Math.max(S.rt, START)); mem.idle += every; if (!hurry && mem.idle < 60) return mem.v || 0; }
    mem.idle = 0; mem.cnt++; mem.v = encode(pick.c, pick.slot, mem.cnt); return mem.v;
  }

  const API = { W, H, N, START, T0, TMIN, COOL, PUMP_T, BACKUP, GAP, WIN, DX, DY, ROCK, VALVE, PUMP, SRC, SRCS, PIPES, newMatch, step, cpu, encode, decode, legal, touches, ahead, accepts, chain, slack, room, nb, chan, exitOf, isPipe, tileTime, deal, rot2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PD = API;
})(typeof window !== 'undefined' ? window : globalThis);
