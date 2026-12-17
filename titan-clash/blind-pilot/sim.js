/* Blind Pilot: the cave, the craft and the rules. Whole numbers only, so two phones always agree.
   A cave is built from (seed, difficulty) and kept outside the game state; the state holds only what changes.
   Distances are in units: U = 4096 units per square. */
(function () {
  'use strict';
  const W = 26, H = 40, U = 4096;
  const R = 1229;            // craft radius (0.3 of a square)
  const MR = 1229, DR = 1434, CR = 1638;   // mine, drifter and crystal radius
  const READY = 180;         // ticks of "get ready" before the craft can move
  const HULL = 3, INV = 72;  // hull points; safe ticks after a knock
  const ACC = 26, DRAG = 12; // thrust per tick; speed lost per tick = speed / DRAG  (top speed = ACC * DRAG = 312 units a tick, about 4.6 squares a second)
  const HURT = 170;          // hitting rock at this speed or faster costs hull; slower just stops you
  const GMAX = 18, GHOLD = 60;   // a gate needs GMAX ticks to slide open and stays open GHOLD ticks after the switch is let go
  const LAMP = 14336, BEAM = 10240;   // lamp radius 3.5 squares, beacon light 2.5 squares
  const CBONUS = 300;        // battery ticks added by a crystal
  const EXITR = 3686;        // 0.9 of a square
  const DCOS = [256, 237, 181, 98, 0, -98, -181, -237, -256, -237, -181, -98, 0, 98, 181, 237];
  const DSIN = [0, 98, 181, 237, 256, 237, 181, 98, 0, -98, -181, -237, -256, -237, -181, -98];
  const AX = DCOS.map(c => Math.trunc(c * ACC / 256)), AY = DSIN.map(s => Math.trunc(s * ACC / 256));
  /* bw = passage width, spc = battery seconds per square of the shortest way, pad = extra seconds, dsp = drifter speed in units a tick */
  const DIFF = [
    { name: 'Calm', bw: 3, gates: 1, mines: 2, drift: 1, crys: 3, spc: 16, pad: 40, dsp: 61 },
    { name: 'Tricky', bw: 2, gates: 2, mines: 5, drift: 2, crys: 4, spc: 14, pad: 30, dsp: 82 },
    { name: 'Wild', bw: 2, gates: 3, mines: 8, drift: 4, crys: 5, spc: 11, pad: 22, dsp: 102 }
  ];

  /* ---------- building a cave ---------- */
  function rng(seed) { let x = (seed | 0) || 7; return n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x |= 0; return (x >>> 0) % n; }; }
  function flood(g, from, block) {
    const seen = new Uint8Array(W * H), q = new Int32Array(W * H); let h = 0, t = 0;
    if (g[from] || (block && block[from])) return seen;
    q[t++] = from; seen[from] = 1;
    while (h < t) {
      const c = q[h++], x = c % W;
      const nb = [c - W, c + W, x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1];
      for (const m of nb) { if (m < 0 || m >= W * H || seen[m] || g[m] || (block && block[m])) continue; seen[m] = 1; q[t++] = m; }
    }
    return seen;
  }
  // steps to every square from one square (-1 = cannot be reached)
  function steps(g, from, block) {
    const d = new Int16Array(W * H).fill(-1), q = new Int32Array(W * H); let h = 0, t = 0;
    q[t++] = from; d[from] = 0;
    while (h < t) {
      const c = q[h++], x = c % W;
      const nb = [c - W, c + W, x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1];
      for (const m of nb) { if (m < 0 || m >= W * H || d[m] >= 0 || g[m] || (block && block[m])) continue; d[m] = d[c] + 1; q[t++] = m; }
    }
    return d;
  }
  function tryGen(seed, diff) {
    const P = DIFF[diff], r = rng(seed), g = new Uint8Array(W * H).fill(1), bw = P.bw, onRoute = new Uint8Array(W * H);
    const ys = H - 2 - bw, ye = 2;
    const open = (x, y) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) g[y * W + x] = 0; };
    const brush = (x, y, w, mark) => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { open(x + i, y + j); if (mark && x + i > 0 && y + j > 0 && x + i < W - 1 && y + j < H - 1) onRoute[(y + j) * W + x + i] = 1; } };
    // gate rows, spread between the start and the exit
    const gy = [];
    for (let k = 1; k <= P.gates; k++) gy.push(Math.round(ys - (ys - ye) * k / (P.gates + 1)) + r(3) - 1);
    const okRow = (y, w) => { for (const q of gy) if (q >= y - 1 && q <= y + w) return false; return y >= ye && y <= ys; };
    // the main way: sideways runs joined by climbs. It never goes back down, and it crosses each gate row straight up.
    let x = 4 + r(W - 8 - bw), y = ys; const route = [], gates = [], runs = [], climbs = [];
    const sx = x;
    for (let j = -1; j < bw; j++) for (let i = -1; i <= bw; i++) open(x + i, y + j);   // start chamber
    route.push([x, y]);
    let guard = 0;
    while (guard++ < 40) {
      // a sideways run
      const lo = 2, hi = W - 2 - bw, mid = (lo + hi) >> 1;
      let tx = x <= mid ? mid + 2 + r(hi - mid - 1) : lo + r(mid - lo - 1);   // across to the other half of the cave
      if (Math.abs(tx - x) < 6) tx = x <= mid ? hi : lo;
      const run = { y0: y, x0: x, x1: tx }; let since = 0;
      while (x !== tx) {
        x += tx > x ? 1 : -1; brush(x, y, bw, 1); route.push([x, y]); since++;
        if (since >= 3 && Math.abs(tx - x) >= 2 && r(5) === 0) { const ny = y === run.y0 ? y - 1 : y + 1; if (okRow(ny, bw) && ny >= ye) { y = ny; brush(x, y, bw, 1); route.push([x, y]); since = 0; } }   // a small wobble, one row up and back
      }
      run.y1 = y; runs.push(run);
      if (y <= ye) break;
      // a climb
      let ny = Math.max(ye, Math.min(y, run.y0 - 1) - (bw + 2) - r(3));   // at least two squares of rock between one run and the next
      while (!okRow(ny, bw) && ny > ye) ny--;
      const climb = { x, y0: y, y1: ny, gate: false, ri: runs.length - 1 };
      while (y > ny) {
        y--; brush(x, y, bw, 1); route.push([x, y]);
        const k = gy.indexOf(y);
        if (k >= 0) { gates.push({ y, x0: x, x1: x + bw - 1 }); climb.gate = true; }
      }
      // rows of a brush wider than 1 reach below the anchor, so a gate row can also sit under it
      for (const q of gy) if (q > climb.y1 && q <= climb.y0 + bw - 1) climb.gate = true;
      climbs.push(climb);
    }
    if (y > ye || gates.length !== P.gates) return null;
    for (let j = -1; j < bw; j++) for (let i = -1; i <= bw; i++) open(x + i, y + j);   // exit chamber
    const ex = x;
    // loops: a second climb between two runs that pass over each other
    let loops = 0;
    for (let k = 0; k < climbs.length && loops < 2; k++) {
      const c = climbs[k]; if (c.gate) continue;
      const a = runs[c.ri], b = runs[c.ri + 1]; if (!b) continue;
      const lo = Math.max(Math.min(a.x0, a.x1), Math.min(b.x0, b.x1)), hi = Math.min(Math.max(a.x0, a.x1), Math.max(b.x0, b.x1));
      const opts = []; for (let cx = lo; cx <= hi; cx++) if (Math.abs(cx - c.x) >= 5 && Math.abs(cx - c.x) <= 7) opts.push(cx);   // near the climb, so it is a choice and not a big short cut
      if (!opts.length || r(3) === 0) continue;
      const cx = opts[r(opts.length)], top = Math.min(a.y0, a.y1, b.y0, b.y1), bot = Math.max(a.y0, a.y1, b.y0, b.y1);
      let bad = false; for (const q of gy) if (q >= top - 1 && q <= bot + bw) bad = true;
      if (bad) continue;
      for (let yy = top; yy <= bot; yy++) brush(cx, yy, 2, 0);
      loops++;
    }
    // side branches that end in a small chamber. A branch stops before it would break into another passage, so it stays a dead end.
    const ends = [], own = new Int16Array(W * H);
    for (let b = 1, made = 0; b <= 16 && made < 4 + diff; b++) {
      const a = route[6 + r(Math.max(1, route.length - 12))]; let bx = a[0], by = a[1], d = r(4), n = 5 + r(6), moved = 0;
      if (!okRow(by, 2)) continue;
      const meets = (x0, y0, w) => { for (let j = -2; j < w + 2; j++) for (let i = -2; i < w + 2; i++) { const xx = x0 + i, yy = y0 + j; if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const c = yy * W + xx; if (!g[c] && own[c] !== b && Math.max(Math.abs(xx - a[0]), Math.abs(yy - a[1])) > 3) return true; } return false; };
      const mark = (x0, y0, w) => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const xx = x0 + i, yy = y0 + j; if (xx > 0 && yy > 0 && xx < W - 1 && yy < H - 1) { if (g[yy * W + xx]) own[yy * W + xx] = b; g[yy * W + xx] = 0; } } };
      for (let s = 0; s < n; s++) {
        if (r(10) < 3) d = (d + (r(2) ? 1 : 3)) & 3;
        const nx = bx + [1, 0, -1, 0][d], ny = by + [0, 1, 0, -1][d];
        if (nx < 1 || nx > W - 3 || ny < 2 || ny > H - 4 || !okRow(ny, 2) || meets(nx, ny, 2)) break;
        bx = nx; by = ny; mark(bx, by, 2); moved++;
      }
      if (moved < 4) continue;
      made++;
      if (okRow(by - 1, 3) && bx >= 2 && bx <= W - 4 && by >= 3 && by <= H - 5 && !meets(bx - 1, by - 1, 3)) mark(bx - 1, by - 1, 3);
      ends.push(by * W + bx);
    }
    // soften: rock that is mostly surrounded by open space falls away (never near a gate row)
    const copy = g.slice();
    for (let yy = 1; yy < H - 1; yy++) {
      let near = false; for (const q of gy) if (Math.abs(q - yy) <= 1) near = true;
      if (near) continue;
      for (let xx = 1; xx < W - 1; xx++) {
        const c = yy * W + xx; if (!copy[c]) continue;
        let n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if ((i || j) && !copy[c + j * W + i]) n++;
        if (n >= 5) g[c] = 0;
      }
    }
    // gate rows: solid rock except the doorway
    const gateAt = new Int8Array(W * H).fill(-1);
    gates.forEach((q, k) => { for (let xx = 0; xx < W; xx++) { const c = q.y * W + xx; if (xx >= q.x0 && xx <= q.x1) { g[c] = 0; gateAt[c] = k; } else g[c] = 1; } });
    const startC = (ys + ((bw - 1) >> 1)) * W + sx + ((bw - 1) >> 1), exitC = (ye + ((bw - 1) >> 1)) * W + ex + ((bw - 1) >> 1);
    const reach = flood(g, startC);
    if (!reach[exitC]) return null;
    // a way at least two squares wide all the way
    const wide = new Uint8Array(W * H).fill(1);
    for (let yy = 0; yy < H - 1; yy++) for (let xx = 0; xx < W - 1; xx++) { const c = yy * W + xx; if (!g[c] && !g[c + 1] && !g[c + W] && !g[c + W + 1]) wide[c] = 0; }
    const wc = c => !wide[c] ? c : !wide[c - 1] ? c - 1 : !wide[c - W] ? c - W : c - W - 1;
    if (!flood(wide, wc(startC))[wc(exitC)]) return null;
    // every gate really blocks the way
    for (let k = 0; k < gates.length; k++) { const blk = new Uint8Array(W * H); for (let c = 0; c < W * H; c++) if (gateAt[c] === k) blk[c] = 1; if (flood(g, startC, blk)[exitC]) return null; }
    const dStart = steps(g, startC), far = (c, x2, y2) => { const dx = c % W - x2, dy = ((c / W) | 0) - y2; return dx * dx + dy * dy; };
    const nearGate = c => { const yy = (c / W) | 0; for (const q of gy) if (Math.abs(q - yy) <= 2) return true; return false; };
    const used = new Uint8Array(W * H);
    const pick = (ok, n, gap) => { const out = [], cand = []; for (let c = 0; c < W * H; c++) if (reach[c] && !used[c] && ok(c)) cand.push(c); for (let tries = 0; tries < 400 && out.length < n && cand.length; tries++) { const c = cand[r(cand.length)]; if (used[c]) continue; if (out.some(o => far(c, o % W, (o / W) | 0) < gap * gap)) continue; out.push(c); used[c] = 1; } return out; };
    // crystals: in the dead ends first, then anywhere off the main way
    const crys = [];
    for (const c of ends) if (crys.length < P.crys && reach[c] && !used[c] && dStart[c] > 6 && !crys.some(o => far(c, o % W, (o / W) | 0) < 9)) { crys.push(c); used[c] = 1; }
    if (crys.length < P.crys) for (const c of pick(c => !onRoute[c] && dStart[c] > 8 && !nearGate(c) && !crys.some(o => far(c, o % W, (o / W) | 0) < 16), P.crys - crys.length, 4)) crys.push(c);
    if (crys.length < P.crys) for (const c of pick(c => dStart[c] > 6 && !nearGate(c) && !crys.some(o => far(c, o % W, (o / W) | 0) < 9), P.crys - crys.length, 3)) crys.push(c);   // a tight cave: anywhere will do
    // mines: on the main way, always with a way round
    const mines = [], blk = new Uint8Array(W * H);
    const mc = pick(c => onRoute[c] && dStart[c] > 7 && far(c, exitC % W, (exitC / W) | 0) > 12 && !nearGate(c), P.mines * 3, 4);
    for (const c of mc) {
      if (mines.length >= P.mines) { used[c] = 0; continue; }
      blk[c] = 1; const f = flood(g, startC, blk);
      if (f[exitC] && crys.every(o => f[o])) mines.push(c); else { blk[c] = 0; used[c] = 0; }
    }
    // drifters: back and forth along a straight piece of passage that has a second lane beside it (a lane with no mine in it, so there is always a way past)
    const drift = [], lanes = [];
    for (let c = 0; c < W * H; c++) {
      if (!reach[c] || nearGate(c) || dStart[c] < 8) continue;
      const xx = c % W, yy = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        for (const s of [1, -1]) {
          let n = 0;
          while (n < 7) { const px = xx + dx * n, py = yy + dy * n, pc = py * W + px, lc = pc + (dx ? s * W : s); if (px >= W - 1 || py >= H - 1 || g[pc] || g[lc] || used[pc] || blk[pc] || blk[lc] || nearGate(pc) || !reach[pc] || dStart[pc] < 6) break; n++; }
          if (n >= 4) lanes.push([c, dx, dy, n]);
        }
      }
    }
    for (let tries = 0; tries < 200 && drift.length < P.drift && lanes.length; tries++) {
      const [c, dx, dy, n] = lanes[r(lanes.length)], xx = c % W, yy = (c / W) | 0;
      if (drift.some(o => far(c, o.cx, o.cy) < 49)) continue;
      drift.push({ ax: xx * U + U / 2, ay: yy * U + U / 2, dx, dy, L: (n - 1) * U, sp: P.dsp, off: r((n - 1) * U * 2), cx: xx, cy: yy, n });
    }
    const dExit = steps(g, exitC), len = dExit[startC];
    const ctr = c => ({ x: (c % W) * U + U / 2, y: ((c / W) | 0) * U + U / 2, c });
    return {
      seed, diff, W, H, g, gateAt, reach, onRoute, dExit, len,
      start: { x: sx * U + (bw * U >> 1), y: ys * U + (bw * U >> 1), c: startC },
      exit: ctr(exitC),
      gates: gates.map(q => ({ y: q.y, x0: q.x0, x1: q.x1, cx: ((q.x0 + q.x1 + 1) * U) >> 1, cy: q.y * U + U / 2 })),
      mines: mines.map(ctr), crys: crys.map(ctr), drift,
      bat: 60 * (P.pad + Math.round(len * P.spc / 10))
    };
  }
  const CACHE = new Map();
  function cave(seed, diff) {
    const key = seed + ':' + diff; let c = CACHE.get(key);
    if (c) return c;
    for (let a = 0; a < 60 && !c; a++) c = tryGen(Math.imul(seed | 0, 2654435761 | 0) + a * 40503 + diff * 977 | 0, diff);
    if (!c) c = tryGen(12345, diff);   // (never needed in testing; a known good cave as a last resort)
    c.key = key; CACHE.set(key, c); if (CACHE.size > 6) CACHE.delete(CACHE.keys().next().value);
    return c;
  }

  /* ---------- a run ---------- */
  function newRun(seed, diff, pilot) {
    diff = [0, 1, 2].includes(diff) ? diff : 1; const C = cave(seed, diff);
    return { seed, diff, pilot: pilot ? 1 : 0, ph: 'ready', pt: 0, t: 0, x: C.start.x, y: C.start.y, vx: 0, vy: 0, hd: 12, hull: HULL, inv: 0, bat: C.bat,
      m: C.mines.map(() => 1), c: C.crys.map(() => 1), cn: 0, go: C.gates.map(() => 0), gh: C.gates.map(() => 0), b: [], bn: 0, nseq: 0, res: '', time: 0, stars: 0, ev: [] };
  }
  const solidAt = (S, C, cx, cy) => { if (cx < 0 || cy < 0 || cx >= W || cy >= H) return true; const i = cy * W + cx; if (C.g[i]) return true; const k = C.gateAt[i]; return k >= 0 && S.go[k] < GMAX; };
  // does a circle at (x, y) touch anything solid? "solid" is a test on squares
  function touches(solid, x, y, rad) {
    const x0 = Math.floor((x - rad) / U), x1 = Math.floor((x + rad) / U), y0 = Math.floor((y - rad) / U), y1 = Math.floor((y + rad) / U);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (!solid(cx, cy)) continue;
      const px = x < cx * U ? cx * U : x > cx * U + U ? cx * U + U : x, py = y < cy * U ? cy * U : y > cy * U + U ? cy * U + U : y, dx = x - px, dy = y - py;
      if (dx * dx + dy * dy < rad * rad) return true;
    }
    return false;
  }
  function drifterAt(d, t) { const ph = (t * d.sp + d.off) % (2 * d.L), p = ph < d.L ? ph : 2 * d.L - ph; return { x: d.ax + d.dx * p, y: d.ay + d.dy * p }; }
  const near = (ax, ay, bx, by, rad) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy < rad * rad; };
  // what the pilot can see: inside the lamp or inside a beacon's light
  function lit(S, x, y) {
    if (near(x, y, S.x, S.y, LAMP)) return true;
    for (const b of S.b) if (near(x, y, (b.c % W) * U + U / 2, ((b.c / W) | 0) * U + U / 2, BEAM)) return true;
    return false;
  }
  const encNav = (hold, seq, cell) => (hold & 3) | ((seq & 7) << 2) | ((cell + 1) << 5);
  function knock(S, t, i) { if (S.inv > 0) return false; S.hull--; S.inv = INV; S.ev.push({ t, i }); return true; }

  function step(S, inp) {
    S.ev = [];
    const C = cave(S.seed, S.diff);
    S.pt++;
    if (S.ph === 'over') return;
    const pi = inp[S.pilot] | 0, ni = inp[1 - S.pilot] | 0;
    // the navigator: beacons
    const seq = (ni >> 2) & 7, cell = (ni >> 5) - 1;
    if (cell >= 0 && seq && seq !== S.nseq) {
      S.nseq = seq;
      if (cell < W * H && !C.g[cell] && C.gateAt[cell] < 0) {
        const at = S.b.findIndex(b => b.c === cell);   // the same square again takes the beacon away
        if (at >= 0) { S.b.splice(at, 1); S.ev.push({ t: 'bcx', i: cell }); }
        else { S.b.push({ c: cell, n: ++S.bn }); if (S.b.length > 3) S.b.shift(); S.ev.push({ t: 'bcn', i: S.bn }); }
      }
    }
    // the navigator: gates
    const hold = ni & 3;
    for (let k = 0; k < S.go.length; k++) {
      if (hold === k + 1) S.gh[k] = GHOLD; else if (S.gh[k] > 0) S.gh[k]--;
      if (S.gh[k] > 0) { if (S.go[k] < GMAX) { if (S.go[k] === 0) S.ev.push({ t: 'gate', i: k }); S.go[k]++; } }
      else if (S.go[k] === GMAX) {   // closing waits until the craft is clear of the doorway
        const q = C.gates[k], inDoor = S.x > q.x0 * U - R - 400 && S.x < (q.x1 + 1) * U + R + 400 && S.y > q.y * U - R - 400 && S.y < (q.y + 1) * U + R + 400;
        if (!inDoor) { S.go[k]--; S.ev.push({ t: 'shut', i: k }); }
      } else if (S.go[k] > 0) S.go[k]--;
    }
    if (S.ph === 'ready') { if (S.pt >= READY) { S.ph = 'play'; S.pt = 0; S.ev.push({ t: 'go' }); } return; }
    // the craft
    if (pi >= 1 && pi <= 16) { S.vx += AX[pi - 1]; S.vy += AY[pi - 1]; S.hd = pi - 1; }
    const dx = Math.trunc(S.vx / DRAG), dy = Math.trunc(S.vy / DRAG);
    S.vx -= dx || (S.vx > 0 ? 1 : S.vx < 0 ? -1 : 0); S.vy -= dy || (S.vy > 0 ? 1 : S.vy < 0 ? -1 : 0);
    const solid = (cx, cy) => solidAt(S, C, cx, cy);
    if (S.vx) { if (touches(solid, S.x + S.vx, S.y, R)) { const sp = Math.abs(S.vx); if (sp >= HURT) { knock(S, 'bump', 0); S.vx = -Math.trunc(S.vx / 2); } else S.vx = 0; } else S.x += S.vx; }
    if (S.vy) { if (touches(solid, S.x, S.y + S.vy, R)) { const sp = Math.abs(S.vy); if (sp >= HURT) { knock(S, 'bump', 1); S.vy = -Math.trunc(S.vy / 2); } else S.vy = 0; } else S.y += S.vy; }
    if (S.inv > 0) S.inv--;
    for (let i = 0; i < S.m.length; i++) if (S.m[i] && near(S.x, S.y, C.mines[i].x, C.mines[i].y, R + MR)) { S.m[i] = 0; if (!knock(S, 'mine', i)) S.ev.push({ t: 'pop', i }); }
    for (let i = 0; i < C.drift.length; i++) { const p = drifterAt(C.drift[i], S.t); if (near(S.x, S.y, p.x, p.y, R + DR)) knock(S, 'drift', i); }
    for (let i = 0; i < S.c.length; i++) if (S.c[i] && near(S.x, S.y, C.crys[i].x, C.crys[i].y, R + CR)) { S.c[i] = 0; S.cn++; S.bat += CBONUS; S.ev.push({ t: 'cry', i }); }
    S.t++; S.bat--;
    const end = res => { S.ph = 'over'; S.pt = 0; S.res = res; S.time = S.t; S.ev.push({ t: 'end', i: res === 'win' ? 1 : 0 }); };
    if (S.hull <= 0) end('hull');
    else if (near(S.x, S.y, C.exit.x, C.exit.y, EXITR)) { end('win'); S.stars = 1 + (S.hull >= 2 ? 1 : 0) + (S.hull === HULL && S.cn >= need(C) ? 1 : 0); }
    else if (S.bat <= 0) end('bat');
  }
  const need = C => (C.crys.length + 1) >> 1;   // crystals needed for the third star

  const API = { W, H, U, R, MR, DR, CR, READY, HULL, INV, ACC, DRAG, HURT, GMAX, GHOLD, LAMP, BEAM, CBONUS, EXITR, DCOS, DSIN, DIFF, cave, tryGen, newRun, step, lit, near, touches, solidAt, drifterAt, encNav, need, flood, steps };
  if (typeof window !== 'undefined') window.BPS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
