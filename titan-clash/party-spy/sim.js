/* Party Spy: the party simulation. Runs on one phone (the host) and is streamed to the other.
   Units are metres. x runs left to right (-15..15), z runs back to front (-10..10); the entrance is at the front (z = 10).
   Works in the browser (window.PS) and in Node (module.exports) so it can be tested headless. */
(function (root) {
  'use strict';

  const HX = 15, HZ = 10, DT = 1 / 30, TIME = 180, NEED = 4, MTIME = 3, GUESTS = 24;

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (R, a, b) => a + R() * (b - a);
  const pickW = (R, items, w) => { let s = 0; for (const i of items) s += w(i); let x = R() * s; for (const i of items) { x -= w(i); if (x <= 0) return i; } return items[items.length - 1]; };

  /* ---------- the venue ---------- */
  // rectangles [x0, x1, z0, z1] and circles [x, z, r] that people walk around
  const OBST = [
    { r: [-4.6, 4.6, -10, -7.8], k: 'stage' }, { r: [6.6, 9.4, -10, -8.2], k: 'dj' }, { r: [-12, -8, -10, -8.8], k: 'photo' },
    { r: [-15, -13, -6.2, 2.2], k: 'buffet' }, { r: [13, 15, -3.2, 3.2], k: 'gifts' },
    { r: [7.6, 11.6, 5.6, 6.8], k: 'bar' }, { r: [7.6, 11.6, 6.8, 10], k: 'barback' },
    { c: [-8, 6, 0.75], k: 'cake' }, { r: [-1.8, 1.8, 7.8, 8.6], k: 'desk' },
    { c: [-5.5, 2.2, 0.9], k: 'table' }, { c: [5, 1.8, 0.9], k: 'table' }, { c: [-9.6, -3.8, 0.9], k: 'table' }, { c: [9.8, -3.4, 0.9], k: 'table' }, { c: [3.6, 5.8, 0.9], k: 'table' },
    { c: [-14.2, 9.2, 0.6], k: 'plant' }, { c: [14.2, 9.2, 0.6], k: 'plant' }, { c: [-14.2, -9.3, 0.6], k: 'plant' }, { c: [14.3, -9.4, 0.6], k: 'plant' }
  ];
  const DANCE = { x: 0, z: -3, r: 3.2 };
  const F = { N: Math.PI, S: 0, E: Math.PI / 2, W: -Math.PI / 2 }; // facing: yaw so that (sin, cos) points that way
  const line = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const SPOTS = {
    buffet: line(7, i => ({ x: -12.35, z: -5.5 + i, f: F.W })),
    gifts: line(6, i => ({ x: 12.35, z: -2.5 + i, f: F.E })),
    stage: [-0.9, 0, 0.9].map(x => ({ x, z: -7.2, f: F.N })),
    dj: [7.4, 8.6].map(x => ({ x, z: -7.6, f: F.N })),
    photo: [-10.8, -9.2].map(x => ({ x, z: -8.1, f: F.S })),
    drink: [8.2, 9.2, 10.2, 11.1].map(x => ({ x, z: 4.95, f: F.S })),
    cake: line(5, i => { const a = -Math.PI / 2 + (i - 2) * 0.62 + Math.PI; return { x: -8 + Math.sin(a) * 1.25, z: 6 + Math.cos(a) * 1.25, f: a + Math.PI }; }),
    sign: [-1.1, 0, 1.1].map(x => ({ x, z: 7.2, f: F.S }))
  };
  const ACTS = {
    chat: { anim: 'talk', d: [8, 18], w: 28 }, dance: { anim: 'dance', d: [10, 22], w: 13 }, buffet: { anim: 'eat', d: [4, 8], w: 10 },
    drink: { anim: 'drink', d: [3, 6], w: 9 }, gifts: { anim: 'reach', d: [2.2, 6], w: 7 }, cake: { anim: 'lean', d: [2.2, 6], w: 6 },
    stage: { anim: 'reach', d: [2.2, 5.5], w: 5 }, sign: { anim: 'write', d: [2.2, 6], w: 5 }, dj: { anim: 'reach', d: [2.2, 5.5], w: 5 },
    photo: { anim: 'pose', d: [3, 6], w: 5 }, host: { anim: 'talk', d: [6, 14], w: 7 }, wander: { anim: 'idle', d: [2, 6], w: 6 }
  };
  const MISSIONS = [
    { k: 'gift', act: 'gifts', n: 'Swap the gift', icon: '🎁', where: 'the gift table' },
    { k: 'mic', act: 'stage', n: 'Bug the microphone', icon: '🎤', where: 'the stage' },
    { k: 'cake', act: 'cake', n: 'Switch the cake topper', icon: '🎂', where: 'the cake' },
    { k: 'list', act: 'sign', n: 'Copy the guest list', icon: '📖', where: 'the entrance desk' },
    { k: 'dj', act: 'dj', n: 'Plant a tracker on the DJ deck', icon: '🎧', where: 'the DJ booth' },
    { k: 'host', act: 'host', n: 'Lift the host\'s keycard', icon: '🔑', where: 'the host' }
  ];
  const EVENTS = [
    { t: 40, k: 'dance', n: 'First dance! Everyone to the dance floor', len: 16 },
    { t: 95, k: 'cake', n: 'Cake cutting! Gather round the cake', len: 16 },
    { t: 145, k: 'photo', n: 'Group photo at the stage!', len: 14 }
  ];
  const ANIMS = ['idle', 'walk', 'talk', 'dance', 'eat', 'drink', 'reach', 'lean', 'write', 'pose', 'cheer'];

  /* ---------- walkable grid and paths ---------- */
  const CELL = 0.4, GW = Math.round(2 * HX / CELL), GH = Math.round(2 * HZ / CELL), PAD = 0.32;
  const blocked = new Uint8Array(GW * GH);
  function solidAt(x, z, pad) {
    if (Math.abs(x) > HX - pad - 0.1 || Math.abs(z) > HZ - pad - 0.1) return true;
    for (const o of OBST) {
      if (o.r) { if (x > o.r[0] - pad && x < o.r[1] + pad && z > o.r[2] - pad && z < o.r[3] + pad) return true; }
      else { const dx = x - o.c[0], dz = z - o.c[1]; if (dx * dx + dz * dz < (o.c[2] + pad) * (o.c[2] + pad)) return true; }
    }
    return false;
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) blocked[j * GW + i] = solidAt(-HX + (i + 0.5) * CELL, -HZ + (j + 0.5) * CELL, PAD) ? 1 : 0;
  const cellOf = (x, z) => [Math.max(0, Math.min(GW - 1, Math.floor((x + HX) / CELL))), Math.max(0, Math.min(GH - 1, Math.floor((z + HZ) / CELL)))];
  const cx = i => -HX + (i + 0.5) * CELL, cz = j => -HZ + (j + 0.5) * CELL;
  const free = (x, z) => { const [i, j] = cellOf(x, z); return !blocked[j * GW + i]; };
  function nearestFree(i, j) {
    if (!blocked[j * GW + i]) return [i, j];
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < GW && b < GH && !blocked[b * GW + a]) return [a, b];
    }
    return [i, j];
  }
  function los(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.15); for (let k = 1; k < n; k++) { const t = k / n; if (solidAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.26)) return false; } return true; }
  const gScore = new Float32Array(GW * GH), came = new Int32Array(GW * GH), seen = new Uint32Array(GW * GH); let stamp = 0;
  function findPath(x0, z0, x1, z1) {
    if (los(x0, z0, x1, z1)) return [{ x: x1, z: z1 }];
    let [si, sj] = nearestFree(...cellOf(x0, z0)); const [ti, tj] = nearestFree(...cellOf(x1, z1));
    stamp++; const start = sj * GW + si, goal = tj * GW + ti;
    const heap = [], push = (n, f) => { heap.push([f, n]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
    const h = n => { const dx = Math.abs(n % GW - ti), dz = Math.abs(((n / GW) | 0) - tj); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    seen[start] = stamp; gScore[start] = 0; came[start] = -1; push(start, h(start));
    let found = false, iter = 0;
    while (heap.length && iter++ < 6000) {
      const n = pop(); if (n === goal) { found = true; break; }
      const i = n % GW, j = (n / GW) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue;
        const m = b * GW + a; if (blocked[m]) continue; if (di && dj && (blocked[j * GW + a] || blocked[b * GW + i])) continue;
        const g = gScore[n] + (di && dj ? Math.SQRT2 : 1);
        if (seen[m] !== stamp || g < gScore[m]) { seen[m] = stamp; gScore[m] = g; came[m] = n; push(m, g + h(m)); }
      }
    }
    if (!found) return [{ x: x1, z: z1 }];
    const cells = []; for (let n = goal; n !== -1; n = came[n]) cells.push(n); cells.reverse();
    const pts = cells.map(n => ({ x: cx(n % GW), z: cz((n / GW) | 0) })); pts.push({ x: x1, z: z1 });
    // keep only the corners: skip any point we can see past
    const out = []; let ax = x0, az = z0, k = 0;
    while (k < pts.length) { let far = k; for (let q = pts.length - 1; q > k; q--) if (los(ax, az, pts[q].x, pts[q].z)) { far = q; break; } out.push(pts[far]); ax = pts[far].x; az = pts[far].z; k = far + 1; }
    return out;
  }
  // places where groups stand and chat: open floor, away from furniture and the dance floor
  const GROUPS = [];
  (function () {
    const cand = [];
    for (let z = -6.5; z <= 8; z += 0.5) for (let x = -12; x <= 12; x += 0.5) {
      if (Math.hypot(x - DANCE.x, z - DANCE.z) < DANCE.r + 1.3) continue;
      let ok = true; for (let a = 0; a < 8 && ok; a++) { const t = a / 8 * Math.PI * 2; if (solidAt(x + Math.sin(t) * 1.35, z + Math.cos(t) * 1.35, 0.25)) ok = false; }
      if (ok && !solidAt(x, z, 0.4)) cand.push({ x, z });
    }
    const R = rng(7);
    while (GROUPS.length < 14 && cand.length) {
      let best = null, bd = -1;
      for (let q = 0; q < 40; q++) { const c = cand[(R() * cand.length) | 0]; let d = 99; for (const g of GROUPS) d = Math.min(d, Math.hypot(c.x - g.x, c.z - g.z)); if (d > bd) { bd = d; best = c; } }
      if (bd < 2.6 && GROUPS.length) break; GROUPS.push({ x: best.x, z: best.z, rot: R() * Math.PI });
    }
  })();

  /* ---------- a party ---------- */
  function createWorld(seed, opt = {}) {
    const R = rng(seed);
    const W = { seed, R, t: 0, agents: [], spots: {}, groups: GROUPS.map(g => ({ x: g.x, z: g.z, rot: g.rot, slots: [-1, -1, -1, -1, -1] })),
      done: {}, prog: {}, ndone: 0, alerts: [], out: [], over: null, eye: { x: 0, z: 0, r: 0 }, ev: null, evi: 0, cpuSpy: !!opt.cpuSpy };
    for (const k in SPOTS) W.spots[k] = SPOTS[k].map(s => ({ ...s, o: -1 }));
    const n = GUESTS + 1; // guests (one is the spy) + the host
    W.spy = Number.isInteger(opt.spy) ? opt.spy : (R() * GUESTS) | 0; W.host = GUESTS;
    for (let i = 0; i < n; i++) {
      let x, z; do { x = rr(R, -12, 12); z = rr(R, -6, 7); } while (!free(x, z) || Math.hypot(x - DANCE.x, z - DANCE.z) < DANCE.r);
      W.agents.push({ id: i, x, z, yaw: rr(R, -3, 3), spd: i === GUESTS ? 1.05 : rr(R, 1.1, 1.45), act: null, path: [], anim: 'idle', last: '', gi: -1, si: -1, spot: null, wait: rr(R, 0, 2.5), moved: 0, pause: 0 });
    }
    W.agents[W.host].host = true;
    return W;
  }

  /* ---------- claiming and releasing places ---------- */
  function release(W, a) {
    if (a.spot) { a.spot.o = -1; a.spot = null; }
    if (a.gi >= 0) { W.groups[a.gi].slots[a.si] = -1; a.gi = -1; a.si = -1; }
    a.act = null;
  }
  const slotPos = (g, s) => { const t = g.rot + s / 5 * Math.PI * 2; return { x: g.x + Math.sin(t) * 0.78, z: g.z + Math.cos(t) * 0.78, f: t + Math.PI }; };
  function goTo(W, a, x, z, f, act) {
    a.path = findPath(a.x, a.z, x, z); a.goal = { x, z, f }; a.act = act; a.anim = 'walk';
  }
  function groupFor(W, a, wantHost) {
    const host = W.agents[W.host];
    if (wantHost) { const g = host.gi; if (g >= 0 && W.groups[g].slots.some(s => s < 0)) return g; return -1; }
    const opts = W.groups.map((g, i) => i).filter(i => W.groups[i].slots.some(s => s < 0));
    if (!opts.length) return -1;
    return pickW(W.R, opts, i => { const m = W.groups[i].slots.filter(s => s >= 0).length; return m === 0 ? 1 : m < 4 ? 4 : 1; });
  }
  function joinGroup(W, a, g, k, dur) {
    const G = W.groups[g]; const free = G.slots.map((s, i) => s < 0 ? i : -1).filter(i => i >= 0);
    let si = free[0], bd = 1e9; for (const s of free) { const p = slotPos(G, s), d = Math.hypot(p.x - a.x, p.z - a.z); if (d < bd) { bd = d; si = s; } }
    G.slots[si] = a.id; a.gi = g; a.si = si; const p = slotPos(G, si);
    goTo(W, a, p.x, p.z, p.f, { k, dur, anim: 'talk', t: 0 });
  }
  function takeSpot(W, a, k, dur, want) {
    const list = W.spots[k].filter(s => s.o < 0); if (!list.length) return false;
    let s = list[(W.R() * list.length) | 0];
    if (want) { let bd = 1e9; for (const q of list) { const d = Math.hypot(q.x - want.x, q.z - want.z); if (d < bd) { bd = d; s = q; } } }
    s.o = a.id; a.spot = s; goTo(W, a, s.x, s.z, s.f, { k, dur, anim: ACTS[k].anim, t: 0 }); return true;
  }
  function freePoint(W, x0, x1, z0, z1, avoidDance) {
    for (let q = 0; q < 40; q++) { const x = rr(W.R, x0, x1), z = rr(W.R, z0, z1); if (!free(x, z)) continue; if (avoidDance && Math.hypot(x - DANCE.x, z - DANCE.z) < DANCE.r) continue;
      if (W.agents.some(o => Math.hypot(o.x - x, o.z - z) < 0.7)) continue; return { x, z }; }
    return { x: rr(W.R, -3, 3), z: rr(W.R, 0, 3) };
  }

  /* ---------- what a guest does next ---------- */
  const ACT_KEYS = Object.keys(ACTS);
  function chooseNext(W, a) {
    const R = W.R, ev = W.ev;
    if (ev && !a.evDone && R() < (a.host ? 1 : 0.68)) { a.evDone = ev.i; if (eventAct(W, a, ev)) return; }
    let left = W.cpuSpy && a.id === W.spy ? MISSIONS.filter(m => !W.done[m.k]).map(m => m.act) : null;
    // the computer spy works through its missions with a little cover in between
    if (left) {
      if ((a.cover | 0) > 0) { a.cover--; left = null; }
      else {
        const watched = k => { const t = k === 'host' ? W.agents[W.host] : W.spots[k][0]; return W.eye.r > 0 && Math.hypot(t.x - W.eye.x, t.z - W.eye.z) < W.eye.r + 1.5; };
        const opts = left.filter(k => (k === 'host' ? groupFor(W, a, true) >= 0 : W.spots[k].some(q => q.o < 0)) && !(watched(k) && R() < (W.spyAware != null ? W.spyAware : 0.8)));
        if (opts.length) {
          const k = opts[(R() * opts.length) | 0], dur = rr(R, 3.3, 5.5); a.last = k; a.cover = 1 + ((R() * (W.spyCover || 2)) | 0);
          if (k === 'host') { joinGroup(W, a, groupFor(W, a, true), 'host', dur); return; }
          if (takeSpot(W, a, k, dur)) return;
        }
        left = null;
      }
    }
    for (let tries = 0; tries < 8; tries++) {
      const k = pickW(R, ACT_KEYS.filter(k => k !== a.last && !(a.host && (k === 'host' || k === 'dance'))), k => {
        let w = ACTS[k].w; if (a.host && k === 'chat') w *= 3;
        return w; });
      const d = ACTS[k].d;
      let dur = rr(R, d[0], d[1]);
      a.last = k;
      if (k === 'chat' || k === 'host') { const g = groupFor(W, a, k === 'host'); if (g < 0) continue; joinGroup(W, a, g, k, dur); return; }
      if (k === 'dance') { const t = R() * Math.PI * 2, r = Math.sqrt(R()) * (DANCE.r - 0.6), x = DANCE.x + Math.sin(t) * r, z = DANCE.z + Math.cos(t) * r; goTo(W, a, x, z, rr(R, -3, 3), { k, dur, anim: 'dance', t: 0 }); return; }
      if (k === 'wander') { const p = freePoint(W, -12, 12, -6, 7.5, true); goTo(W, a, p.x, p.z, rr(R, -3, 3), { k, dur, anim: 'idle', t: 0 }); return; }
      if (takeSpot(W, a, k, dur)) return;
    }
    const p = freePoint(W, -10, 10, -5, 7, true); goTo(W, a, p.x, p.z, 0, { k: 'wander', dur: 3, anim: 'idle', t: 0 });
  }
  function eventAct(W, a, ev) {
    const end = ev.t + ev.len - W.t + rr(W.R, 0, 3);
    if (ev.k === 'dance') { const t = W.R() * Math.PI * 2, r = Math.sqrt(W.R()) * (DANCE.r - 0.5); goTo(W, a, DANCE.x + Math.sin(t) * r, DANCE.z + Math.cos(t) * r, 0, { k: 'event', dur: end, anim: 'dance', t: 0 }); return true; }
    if (ev.k === 'cake') { if (a.host) { const s = W.spots.cake[2]; if (s.o >= 0) { const o = W.agents[s.o]; release(W, o); o.path = []; o.wait = 0.2; } s.o = a.id; a.spot = s; goTo(W, a, s.x, s.z, s.f, { k: 'event', dur: end, anim: 'cheer', t: 0 }); return true; }
      for (let q = 0; q < 30; q++) { const t = rr(W.R, -1.2, 2.6), r = rr(W.R, 1.9, 3.4), x = -8 + Math.cos(t) * r, z = 6 - Math.sin(t) * r * 0.9; if (!free(x, z) || W.agents.some(o => o !== a && Math.hypot(o.x - x, o.z - z) < 0.6 && !o.path.length)) continue; goTo(W, a, x, z, Math.atan2(-8 - x, 6 - z), { k: 'event', dur: end, anim: 'cheer', t: 0 }); return true; }
      return false; }
    if (ev.k === 'photo') { for (let q = 0; q < 30; q++) { const x = rr(W.R, -4, 4), z = rr(W.R, -6.9, -4.6); if (!free(x, z) || W.agents.some(o => o !== a && Math.hypot(o.x - x, o.z - z) < 0.6)) continue; goTo(W, a, x, z, 0, { k: 'event', dur: end, anim: 'pose', t: 0 }); return true; } }
    return false;
  }

  /* ---------- the spy's own orders (from a tap) ---------- */
  // Tap near a place where guests do something and the spy goes there and does it, as long as the player likes.
  function command(W, x, z) {
    const a = W.agents[W.spy]; if (!a || W.over) return null;
    release(W, a); a.path = []; a.wait = 0; a.last = '';
    const host = W.agents[W.host];
    if (Math.hypot(host.x - x, host.z - z) < 1.1 && host.gi >= 0 && W.groups[host.gi].slots.some(s => s < 0)) { joinGroup(W, a, host.gi, 'host', Infinity); return 'host'; }
    let best = null, bd = 1.1;
    for (const k in W.spots) for (const s of W.spots[k]) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = k; } }
    if (best && takeSpot(W, a, best, Infinity, { x, z })) return best;
    let gb = -1, gd = 1.5; W.groups.forEach((g, i) => { const d = Math.hypot(g.x - x, g.z - z); if (d < gd && g.slots.some(s => s < 0)) { gd = d; gb = i; } });
    if (gb >= 0) { joinGroup(W, a, gb, 'chat', Infinity); return 'chat'; }
    if (Math.hypot(x - DANCE.x, z - DANCE.z) < DANCE.r - 0.3) { goTo(W, a, x, z, 0, { k: 'dance', dur: Infinity, anim: 'dance', t: 0 }); return 'dance'; }
    let px = x, pz = z; if (!free(px, pz)) { const [i, j] = nearestFree(...cellOf(px, pz)); px = cx(i); pz = cz(j); }
    goTo(W, a, px, pz, a.yaw, { k: 'wander', dur: Infinity, anim: 'idle', t: 0 }); return 'wander';
  }
  function accuse(W, id) {
    if (W.over) return W.over;
    W.over = id === W.spy ? { win: 'watcher', why: 'caught', acc: id } : { win: 'spy', why: 'wrong', acc: id };
    W.out.push({ t: 'over', ...W.over, spy: W.spy }); return W.over;
  }

  /* ---------- one tick ---------- */
  function step(W) {
    if (W.over) return;
    W.t += DT; const R = W.R;
    // party events pull the crowd around
    const E = EVENTS[W.evi];
    if (E && W.t >= E.t) { W.ev = { ...E, i: W.evi + 1 }; W.evi++; W.out.push({ t: 'event', k: E.k, n: E.n });
      for (const a of W.agents) { if (a.id === W.spy && !W.cpuSpy) continue; if (a.act && a.act.k !== 'event') a.act.dur = Math.min(a.act.dur, a.act.t + rr(R, 0, 2.5)); } }
    if (W.ev && W.t > W.ev.t + W.ev.len) W.ev = null;
    for (const a of W.agents) {
      const isPlayer = a.id === W.spy && !W.cpuSpy;
      if (a.path.length) {
        const p = a.path[0], dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), s = a.spd * DT;
        if (d <= s) { a.x = p.x; a.z = p.z; a.path.shift(); } else { a.x += dx / d * s; a.z += dz / d * s; }
        if (d > 0.01) turn(a, Math.atan2(dx, dz), 9);
        a.anim = 'walk'; a.moved += s;
        if (!a.path.length) { a.anim = a.act ? a.act.anim : 'idle'; }
        continue;
      }
      if (a.goal) turn(a, a.goal.f, 6);
      if (a.act) {
        a.anim = a.act.anim; a.act.t += DT;
        if (a.act.k === 'chat' || a.act.k === 'host') { const G = W.groups[a.gi]; if (G) turn(a, Math.atan2(G.x - a.x, G.z - a.z), 6); }
        if (!isPlayer && a.act.t >= a.act.dur) { release(W, a); a.wait = rr(R, 0.1, 0.9); }
      } else if (!isPlayer) {
        a.anim = 'idle';
        if ((a.wait -= DT) <= 0) chooseNext(W, a);
      }
    }
    separate(W);
    missions(W);
    // alerts reach the watcher a moment after a mission is done
    for (const al of W.alerts) if (!al.sent && W.t >= al.due) { al.sent = true; W.out.push({ t: 'alert', k: al.k, x: al.x, z: al.z, n: al.n, at: al.at }); }
    if (!W.over && W.t >= TIME) { W.over = { win: 'watcher', why: 'time' }; W.out.push({ t: 'over', ...W.over, spy: W.spy }); }
  }
  function turn(a, want, rate) { let d = want - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, rate * DT); }
  function separate(W) {
    const A = W.agents, n = A.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = A[i], b = A[j], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 > 0.3 || d2 < 1e-6) continue;
      const am = a.path.length > 0, bm = b.path.length > 0; if (!am && !bm) continue;
      const d = Math.sqrt(d2), push = (0.55 - d) * 0.35, ux = dx / d, uz = dz / d;
      if (am) { const x = a.x - ux * push - uz * push * 0.6, z = a.z - uz * push + ux * push * 0.6; if (!solidAt(x, z, 0.22)) { a.x = x; a.z = z; } }
      if (bm) { const x = b.x + ux * push + uz * push * 0.6, z = b.z + uz * push - ux * push * 0.6; if (!solidAt(x, z, 0.22)) { b.x = x; b.z = z; } }
    }
  }
  function missions(W) {
    const a = W.agents[W.spy], host = W.agents[W.host];
    for (const m of MISSIONS) {
      if (W.done[m.k]) continue;
      let on = false;
      if (m.k === 'host') on = !a.path.length && !host.path.length && a.anim === 'talk' && Math.hypot(a.x - host.x, a.z - host.z) < 1.7 && a.gi >= 0 && a.gi === host.gi;
      else on = !a.path.length && a.act && a.act.k === m.act && !!a.spot;
      W.prog[m.k] = on ? (W.prog[m.k] || 0) + DT : 0;
      if (W.prog[m.k] >= MTIME) {
        W.done[m.k] = true; W.ndone++; W.prog[m.k] = 0;
        const px = m.k === 'host' ? host.x : a.spot.x, pz = m.k === 'host' ? host.z : a.spot.z;
        W.out.push({ t: 'mission', k: m.k, n: W.ndone });
        W.alerts.push({ k: m.k, x: px, z: pz, at: W.t, due: W.t + rr(W.R, 1.8, 3.4), n: W.ndone });
        if (W.ndone >= NEED && !W.over) { W.over = { win: 'spy', why: 'missions' }; W.out.push({ t: 'over', ...W.over, spy: W.spy }); }
      }
    }
  }

  /* ---------- the computer watcher ---------- */
  // Like a person, it only remembers guests it was looking at. It hears the same delayed alerts a player does,
  // works out who it saw near each one, and accuses when one guest stands out. level 0 easy, 1 normal, 2 hard.
  function cpuWatcher(W, level = 1) {
    const n = W.agents.length, eyeR = [3.2, 3.8, 4.6][level], C = { sus: new Float32Array(n), eye: { x: 0, z: 0, r: eyeR }, nextLook: 0, alerts: 0, hist: [], histT: 0, aim: null };
    const spotsOf = MISSIONS.map(m => m.k === 'host' ? null : W.spots[m.act][0]).filter(Boolean);
    C.onAlert = al => {
      C.alerts++; const tAt = al.at != null ? al.at : W.t - 2.6, cand = new Set();
      for (const h of C.hist) { if (h.t < tAt - 4.5 || h.t > tAt + 0.5) continue; for (const [i, x, z] of h.p) { if (i === W.host && al.k !== 'host') continue; if (Math.hypot(x - al.x, z - al.z) < (al.k === 'host' ? 1.9 : 1.6)) cand.add(i); } }
      if (cand.size) for (const i of cand) C.sus[i] += 1 / cand.size;
      C.aim = { x: al.x, z: al.z, until: W.t + 4 };
    };
    C.tick = () => {
      if (W.over) return null;
      // what it can see right now
      if ((C.histT += DT) >= 0.5) { C.histT = 0; const p = []; W.agents.forEach((a, i) => { if (Math.hypot(a.x - C.eye.x, a.z - C.eye.z) < C.eye.r) p.push([i, a.x, a.z]); }); C.hist.push({ t: W.t, p }); if (C.hist.length > 24) C.hist.shift(); }
      if (W.t >= C.nextLook) {
        C.nextLook = W.t + 2.2 + W.R() * 2.8; let top = -1, tv = 0; C.sus.forEach((v, i) => { if (v > tv) { tv = v; top = i; } });
        let p; const r = W.R();
        if (C.aim && W.t < C.aim.until) p = C.aim;
        else if (top >= 0 && r < 0.45) p = W.agents[top];
        else if (r < 0.45 + 0.15 * (level + 1)) { const s = spotsOf[(W.R() * spotsOf.length) | 0]; p = s; }
        else p = { x: rr(W.R, -10, 10), z: rr(W.R, -6, 6) };
        C.eye = { x: p.x, z: p.z, r: eyeR };
      }
      W.eye = C.eye;
      const order = [...C.sus.keys()].sort((a, b) => C.sus[b] - C.sus[a]), s1 = C.sus[order[0]], s2 = C.sus[order[1]] || 0;
      const sure = s1 >= 1.4 - level * 0.15 && s1 >= s2 * 1.9;
      if (sure || (W.ndone >= NEED - 1 && s1 > 0 && W.R() < 0.02)) return order[0];
      return null;
    };
    return C;
  }

  /* ---------- compact snapshot for the other phone ---------- */
  function snapshot(W) {
    const a = []; for (const g of W.agents) a.push(Math.round(g.x * 100), Math.round(g.z * 100), Math.round(g.yaw * 100), ANIMS.indexOf(g.anim));
    return { t: 's', tm: Math.round(W.t * 100), n: W.ndone, a, ev: W.ev ? W.ev.k : '' };
  }

  const API = { solidAt, rng, createWorld, step, command, accuse, cpuWatcher, snapshot, findPath, free, OBST, SPOTS, GROUPS, DANCE, MISSIONS, EVENTS, ACTS, ANIMS, DT, TIME, NEED, MTIME, GUESTS, HX, HZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PS = API;
})(typeof window !== 'undefined' ? window : globalThis);
