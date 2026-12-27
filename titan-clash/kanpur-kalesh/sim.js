/* Kanpur Kalesh: the rules. A deterministic simulation on the real Kanpur road graph and collision grid (see world.js).
   Positions are in PU (256 per metre); speeds are in SU (4096 per metre, per tick; 60 ticks a second); angles are 0..4095.
   Only integers and + - * / sqrt reach the state, so two phones stepping the same inputs stay identical. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, W = node ? require('./world.js') : root.KKW;
  const PU = 256, M = 256, SINT = new Int32Array(4096); for (let i = 0; i < 4096; i++) SINT[i] = Math.round(Math.sin(i * Math.PI / 2048) * 4096);
  const sin = a => SINT[a & 4095], cos = a => SINT[(a + 1024) & 4095], tr = Math.trunc, abs = Math.abs;
  function atan2i(y, x) { if (!x && !y) return 0; const ax = abs(x), ay = abs(y), r = ax > ay ? ay / ax : ax / ay; let a = r * (512 + 178 * (1 - r)); if (ay > ax) a = 1024 - a; if (x < 0) a = 2048 - a; if (y < 0) a = 4096 - a; return Math.round(a) & 4095; }
  const adiff = (a, b) => { const d = (a - b) & 4095; return d > 2048 ? d - 4096 : d; };
  const dist = (dx, dy) => Math.round(Math.sqrt(dx * dx + dy * dy));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const SP = ms => Math.round(ms * 68.27), AC = a => Math.max(1, Math.round(a * 1.138));
  // vehicles: name, top speed m/s, acceleration m/s2, turn rate, grip (higher holds the road), radius m, two-wheeler
  const VK = [
    { n: 'Scooter', mx: 16, ac: 4.5, tr: 34, gr: 46, r: 0.7, two: 1 }, { n: 'Motorbike', mx: 24, ac: 6, tr: 30, gr: 40, r: 0.75, two: 1 },
    { n: 'Auto', mx: 13, ac: 3.5, tr: 30, gr: 50, r: 1.05 }, { n: 'E-rickshaw', mx: 8, ac: 2.5, tr: 30, gr: 60, r: 1.05 },
    { n: 'Hatchback', mx: 26, ac: 4.8, tr: 24, gr: 38, r: 1.3 }, { n: 'Sedan', mx: 30, ac: 5, tr: 22, gr: 34, r: 1.4 },
    { n: 'Taxi', mx: 27, ac: 4.6, tr: 23, gr: 36, r: 1.4 }, { n: 'Patrol car', mx: 29, ac: 6, tr: 24, gr: 40, r: 1.45 },
    { n: 'Tempo', mx: 17, ac: 3, tr: 20, gr: 48, r: 1.5 }, { n: 'Bus', mx: 16, ac: 2.2, tr: 14, gr: 56, r: 2.2 },
    { n: 'Cycle', mx: 6.5, ac: 2.5, tr: 40, gr: 70, r: 0.6, two: 1 }, { n: 'Tractor', mx: 10, ac: 2.5, tr: 18, gr: 60, r: 1.5 },
    { n: 'Wagon', mx: 28, ac: 5, tr: 22, gr: 36, r: 1.45 }];
  const LANE = [[4, 5, 6, 12, 2, 8, 9, 1, 0, 4, 5], [4, 5, 6, 12, 2, 2, 8, 9, 1, 0], [4, 5, 2, 2, 0, 1, 3, 8, 6], [2, 0, 0, 1, 3, 4, 10, 2], [0, 0, 10, 10, 3, 2, 1, 4], [0, 10, 10, 3, 11]];
  const CSPD = [14, 13, 11, 9, 6, 4];
  // people: 0 walker, 1 vendor with a stall, 2 constable, 3 cow, 4 dog, 5 goat, 6 named person (stands still), 7 passenger
  const NV = 40, NN = 54, NAMED = 6;
  // how busy the streets are: [moving vehicles, parked vehicles, people] for Fastest, Medium, Best; two phones always use the middle one
  const DEN = [[10, 4, 14], [18, 6, 28], [26, 8, 40]], TRAF = [100, 100, 90, 75, 40, 20], PCAP = [0, 0, 0, 24, 18, 14];
  // things to buy. k: v vehicle, e engine, b brakes, h horn, o outfit, p patakha kind, s snack (used up), w: 1 garage, 2 tailor, 5 paan shop
  const CAT = [
    { id: 'v10', n: 'Cycle', k: 'v', v: 10, c: 150, w: 1 }, { id: 'v2', n: 'Auto', k: 'v', v: 2, c: 700, w: 1 }, { id: 'v1', n: 'Motorbike', k: 'v', v: 1, c: 900, w: 1 }, { id: 'v4', n: 'Hatchback', k: 'v', v: 4, c: 1500, w: 1 }, { id: 'v5', n: 'Sedan', k: 'v', v: 5, c: 2400, w: 1 },
    { id: 'e1', n: 'Tuned engine', k: 'e', v: 1, c: 600, w: 1 }, { id: 'e2', n: 'Race engine', k: 'e', v: 2, c: 1200, w: 1, need: 'e1' }, { id: 'b1', n: 'Disc brakes', k: 'b', v: 1, c: 500, w: 1 },
    { id: 'h1', n: 'Musical horn', k: 'h', v: 1, c: 100, w: 1 }, { id: 'h2', n: 'Truck horn', k: 'h', v: 2, c: 150, w: 1 },
    { id: 'o1', n: 'Kurta pyjama', k: 'o', v: 1, c: 250, w: 2 }, { id: 'o2', n: 'Cricket whites', k: 'o', v: 2, c: 300, w: 2 }, { id: 'o3', n: 'Checked shirt and gamchha', k: 'o', v: 3, c: 350, w: 2 }, { id: 'o4', n: 'Sherwani', k: 'o', v: 4, c: 400, w: 2 },
    { id: 'p1', n: 'Anaar patakha (bigger pop)', k: 'p', v: 1, c: 200, w: 5 }, { id: 'p2', n: 'Ladi patakha (three pops)', k: 'p', v: 2, c: 300, w: 5 },
    { id: 's1', n: 'Kulhad chai: turbo refills faster for a while', k: 's', v: 1, c: 20, w: 5 }, { id: 's2', n: 'Lassi: quicker on foot for a while', k: 's', v: 2, c: 25, w: 5 }, { id: 's3', n: 'Meetha paan: fills the turbo, tempers cool sooner', k: 's', v: 3, c: 30, w: 5 }];
  const HEAT = { bump: 350, shove: 200, punch: 250, take: 600, ram: 150, stall: 250, boom: 300, cop: 800 };
  let POI = null;
  function rnd(S, n) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % n; }
  function ev(S, k, x, y, a, b) { S.ev.push([S.t, k, x | 0, y | 0, a | 0, b | 0]); if (S.ev.length > 28) S.ev.splice(0, S.ev.length - 28); }
  // ---- fixed places, worked out once from the map ----
  function ll(lat, lon) { const L = W.meta.ll; return [Math.round((lon - L[0]) * L[2] * PU), Math.round((lat - L[1]) * L[3] * PU)]; }
  function roadPt(x, y) { const n = W.nearNode(x, y); return n >= 0 ? [W.NX[n], W.NY[n], n] : [x, y, -1]; } // always a junction, so a route ends exactly on it
  function side(x, y, off) { // a spot beside the road nearest to x,y, off metres from its middle, on the side x,y is on
    const n = W.near(x, y, 4); if (!n) return [x, y]; const l = Math.sqrt(n.dx * n.dx + n.dy * n.dy) || 1; let px = -n.dy / l, py = n.dx / l; if ((x - n.x) * px + (y - n.y) * py < 0) { px = -px; py = -py; }
    for (let o = off; o > 1; o -= 1) { const sx = Math.round(n.x + px * o * M), sy = Math.round(n.y + py * o * M); if (!W.blk(sx, sy)) return [sx, sy, atan2i(-py, -px)]; } return [n.x, n.y, 0];
  }
  function locPt(name, fb) { const l = W.findLoc(name); const p = l ? [l[1] * PU, l[2] * PU] : fb; const r = roadPt(p[0], p[1]); return [r[0], r[1]]; }
  function places() {
    if (POI) return POI; const b = W.meta.bimal, bx = Math.round(b[0] * PU), by = Math.round(b[1] * PU), nb = W.near(bx, by, 2);
    const l = Math.sqrt(nb.dx * nb.dx + nb.dy * nb.dy) || 1, ux = nb.dx / l, uy = nb.dy / l; let px = -uy, py = ux; if ((bx - nb.x) * px + (by - nb.y) * py < 0) { px = -px; py = -py; }
    const rhw = W.wid[W.EC[nb.e]] / 2, F = rhw + 3.6;
    // a spot `al` metres along the road and `off` metres to the side (+ is the shop's side), with the direction that faces the road
    const at = (al, off) => { const s = off < 0 ? -1 : 1; return [Math.round(nb.x + ux * al * M + px * off * M), Math.round(nb.y + uy * al * M + py * off * M), atan2i(Math.round(-py * s * 1000), Math.round(-px * s * 1000))]; };
    // the other shop fronts go at the first spot along the road where their 6 m deep box is clear of every road and of each other
    let POI_fb = 0; const placed = [[at(0, F), 10]], fits = (q, hw) => { const fx = cos(q[2]), fy = sin(q[2]); for (let u = -hw - 1.5; u <= hw + 1.5; u += 1.625) for (const d of [1.5, 3.5, 5.5, 7.5, 9]) { const x = q[0] - tr(fx * d * M / 4096) - tr(fy * u * M / 4096), y = q[1] - tr(fy * d * M / 4096) + tr(fx * u * M / 4096), n = W.near(x, y, 2); if (n) { const lim = (W.wid[W.EC[n.e]] / 2 + 2.6) * M; if (n.d2 < lim * lim) return false; } } for (const [o, ohw] of placed) if (dist(q[0] - o[0], q[1] - o[1]) < (hw + ohw + 1.5) * M) return false; const n0 = W.near(q[0], q[1], 2); return !!n0 && n0.d2 < ((F + 2.5) * M) * ((F + 2.5) * M); };
    const put = (cands, hw) => { let q = null; for (let k = 0; k < 9 && !q; k++) for (const [al, sd] of cands) { const c = at(al, sd * (F + k * 3)); if (fits(c, hw)) { q = c; break; } } for (let al = 16; al <= 90 && !q; al += 4) for (const c0 of [[al, cands[0][1]], [-al, cands[0][1]], [al, -cands[0][1]], [-al, -cands[0][1]]]) { for (let k = 0; k < 6 && !q; k++) { const c = at(c0[0], c0[1] * (F + k * 3)); if (fits(c, hw)) q = c; } if (q) break; } POI_fb += q ? 0 : 1; q = q || at(cands[0][0], cands[0][1] * F); placed.push([q, hw]); return q; };
    const front = (q, al, out) => { const fx = cos(q[2]), fy = sin(q[2]); return [q[0] + tr(fx * out * M / 4096) - tr(fy * al * M / 4096), q[1] + tr(fy * out * M / 4096) + tr(fx * al * M / 4096), q[2]]; }; // a spot in front of a shop
    const bim = placed[0][0], chowki = put([[10, -1], [14, -1], [6, -1], [18, -1], [-8, -1], [-12, -1], [22, -1], [-16, -1]], 5), stand = put([[-22, 1], [-26, 1], [-18, 1], [-30, 1], [20, 1], [24, 1], [-34, 1], [28, 1]], 5), garage = put([[22, 1], [26, 1], [30, 1], [34, 1], [-36, 1], [-40, 1], [38, 1], [26, -1], [-26, -1]], 5), tailor = put([[-10, -1], [-14, -1], [-18, -1], [-22, -1], [26, -1], [30, -1], [34, -1], [-26, -1], [-34, 1]], 5);
    POI = { bimal: bim, mausi: front(bim, 5, 1.5), start: at(-10, rhw + 2.4), scooter: at(-14, rhw + 0.9), chowki, cop: front(chowki, 3.5, 1.5), stand: front(stand, 0, 1.2), garage: front(garage, 0, 1.2), tailor: front(tailor, 0, 1.2), road: [nb.x, nb.y], ux, uy, px, py,
      central: roadPt.apply(null, ll(26.4537, 80.3513)), greenpark: roadPt(8758 * PU, 11316 * PU), phool: roadPt(9999 * PU, 9640 * PU), moti: roadPt(5616 * PU, 11614 * PU) };
    POI.pieces = [[bim, 10], [chowki, 5], [garage, 5], [tailor, 5], [stand, 5]]; POI.run = roadPt(nb.x + tr(ux * 45 * M), nb.y + tr(uy * 45 * M)); if (dist(POI.run[0] - nb.x, POI.run[1] - nb.y) < 20 * M) POI.run = roadPt(nb.x - tr(ux * 45 * M), nb.y - tr(uy * 45 * M)); POI.fallback = POI_fb;
    // the set pieces (shop fronts): open ground from the road to the front, a solid box 6 m deep behind it
    for (const [q, hw] of POI.pieces) { const fx = cos(q[2]), fy = sin(q[2]); for (let u = -hw * 2 - 2; u <= hw * 2 + 2; u++) for (let d = -8; d <= 16; d++) W.setBlk(q[0] - tr(fx * d * M / 8192) - tr(fy * u * M / 8192), q[1] - tr(fy * d * M / 8192) + tr(fx * u * M / 8192), 0); W.addRect([q[0], q[1], fx, fy, hw * M, tr(1.1 * M), tr(7.2 * M)]); }
    let bar = null; for (let e = 0; e < W.nE; e++) if (W.names[W.ENM[e]] === 'Ganga Barrage') { const n = W.EB[e]; if (!bar || W.NY[n] > bar[1]) bar = [W.NX[n], W.NY[n]]; }
    POI.barrage = bar || locPt('Nawabganj', [bx, by]);
    const sam = [], seen = new Set(); let h = 12345;
    for (let i = 0; sam.length < 60 && i < 4000; i++) { h = (Math.imul(h, 1103515245) + 12345) | 0; const n = (h >>> 4) % W.nN, near = (W.NX[n] - bx) * (W.NX[n] - bx) + (W.NY[n] - by) * (W.NY[n] - by) < (1400 * M) * (1400 * M); if ((sam.length < 24) !== near || seen.has(n)) continue; seen.add(n); sam.push(n); }
    POI.sam = sam; POI.home = [at(-19, rhw + 0.9), at(-23, rhw + 0.9), at(-27, rhw + 0.9)];
    // real public landmarks the picture can raise a building for: where, which way they face (towards their nearest road) and how big
    const LM = [['central', 'Kanpur Central', 'station', POI.central, 140, 30], ['anwarganj', 'Kanpur Anwarganj', 'station', [6833 * PU, 8373 * PU], 80, 22], ['govindpuri', 'Govindpuri Station', 'station', [5222 * PU, 8169 * PU], 80, 22],
      ['greenpark', 'Green Park Stadium', 'stadium', [8758 * PU, 11316 * PU], 170, 170], ['barrage', 'Ganga Barrage', 'barrage', POI.barrage, 600, 16], ['phool', 'Phool Bagh', 'park', [9999 * PU, 9640 * PU], 160, 160], ['nanarao', 'Nana Rao Park', 'park', [10078 * PU, 10152 * PU], 180, 160],
      ['moti', 'Moti Jheel', 'lake', [5616 * PU, 11614 * PU], 220, 160], ['church', 'Kanpur Memorial Church', 'church', [10869 * PU, 7801 * PU], 40, 26], ['sarsaiya', 'Sarsaiya Ghat', 'ghat', [9833 * PU, 10967 * PU], 90, 24], ['sanjayvan', 'Sanjay Van', 'park', [6570 * PU, 5568 * PU], 200, 200], ['kargil', 'Kargil Park', 'park', [5466 * PU, 10630 * PU], 110, 110]];
    POI.lmk = LM.map(l => { const q = l[3], n = W.near(q[0], q[1], 3), rx = n ? n.x : q[0], ry = n ? n.y : q[1]; return { id: l[0], n: l[1], type: l[2], x: q[0], y: q[1], rx, ry, a: n ? atan2i(ry - q[1], rx - q[0]) : 0, ra: n ? atan2i(n.dy, n.dx) : 0, w: l[4], d: l[5] }; });
    return POI;
  }
  // ---- jobs: where to go is looked up by real place name ----
  const J = [null,
    { n: 'Pehla Gear', t: 'go', v: 0, pay: 80, pace: 5, at: () => [locPt('Lal Bangla'), POI.road] },
    { n: 'Garam Tiffin', t: 'go', frag: 1, pay: 150, pace: 6, at: () => [locPt('Shivkatra'), locPt('KDA Colony'), locPt('Lal Bangla')] },
    { n: 'Mausi ki Sawari', t: 'go', v: 2, pay: 200, pace: 6, at: () => [locPt('Ramadevi'), POI.road] },
    { n: 'Babloo ki Gaadi', t: 'care', v: 5, pay: 320, pace: 7, from: () => locPt('Jajmau'), at: () => [POI.garage] },
    { n: 'GT Road Dash', t: 'race', v: 4, lend: 4, pay: 420, pace: 7, from: () => locPt('Ramadevi'), at: () => [locPt('Rail Bazar')] },
    { n: 'Green Park ka Ghumar', t: 'drift', pay: 450, need: 2500, time: 100, from: () => POI.greenpark },
    { n: 'Teen Minute ka Hungama', t: 'smash', pay: 400, need: 500, time: 180 },
    { n: 'Mall Road Mail', t: 'tail', v: 8, pay: 600, pace: 3.2, from: () => locPt('Mall Road'), at: () => [locPt('Civil Lines')] },
    { n: 'Pappi Seth ke Poster', t: 'go', hold: 1, pay: 650, pace: 3.6, rand: 4, from: () => locPt('Kidwai Nagar') },
    { n: 'Barrage tak Peecha', t: 'chase', v: 12, lend: 5, pay: 1200, pace: 10, need: 3, from: () => locPt('Civil Lines'), at: () => [POI.barrage] },
    // side jobs
    { n: 'Sawari', t: 'fare', side: 1 }, { n: 'Dabba Delivery', t: 'go', side: 1, pay: 120, pace: 4.5, rand: 3 }, { n: 'Chauraha Chakkar', t: 'go', side: 1, pay: 140, pace: 4.5, rand: 5 }];
  const STORY = 10;
  function mkV(S, k, x, y, a, ai) { for (let i = 0; i < NV; i++) if (!S.V[i].on) { S.V[i] = { on: 1, k, x, y, a: a & 4095, va: a & 4095, sp: 0, dr: -1, ai: ai | 0, hp: 100, col: rnd(S, 8), e: -1, d: 0, i: 0, tx: x, ty: y, keep: 0, rt: null, ri: 0, hn: 0, dft: 0, st: 0, arr: 0, off: 0, rc: 2, ra: 0, rx: x, ry: y, own: 0, rq: 0, cd: 0 }; return i; } return -1; }
  function mkN(S, k, x, y, a, slot) { for (let i = slot == null ? NAMED : slot; i < NN; i++) if (!S.N[i].on) { S.N[i] = { on: 1, k, x, y, a: a & 4095, st: 0, tm: 0, vx: 0, vy: 0, e: -1, d: 0, i: 0, tx: x, ty: y, sd: 1, keep: 0, id: rnd(S, 4096), cd: 0, ox: x, oy: y, by: -1 }; return i; } return -1; }
  function mkP(x, y, a) { return { x, y, a, z: 0, vz: 0, st: 0, tm: 0, vx: 0, vy: 0, v: -1, g: -1, pi: 0, bm: 3, bst: 600, rs: 0, sm: 0, dp: 0, dc: 0, dt: 0, f: null, sc: 0, cp: 0, wl: 0, pin: 0, wc: 0, wx: 0, wy: 0, wd: 0, ws: 0, pk: 0, pt: 0, of: 0, hk: 0, ht: 0, bk: 0, hn: 0, cc: 0, lv: -1 }; }
  function newGame(o) {
    o = o || {}; places(); const S = { t: 0, rs: (o.seed | 0) || 7, mode: o.mode | 0, solo: o.solo ? 1 : 0, easy: o.easy ? 1 : 0, P: [], V: [], N: [], ev: [], fx: [], h: 0, seen: 0, hid: 0, job: null, res: null, smp: 0, got: [], m: null, pf: null, end: 0, den: o.solo ? clamp(o.den == null ? 1 : o.den | 0, 0, 2) : 1, calm: 0, ngt: 0, up: [0, 0], rb: 0 };
    for (let i = 0; i < NV; i++) S.V.push({ on: 0 }); for (let i = 0; i < NN; i++) S.N.push({ on: 0 });
    const P = POI, n = S.solo ? 1 : 2; for (let i = 0; i < n; i++) S.P.push(mkP(P.start[0] + tr(P.ux * i * 2 * M), P.start[1] + tr(P.uy * i * 2 * M), P.bimal[2]));
    for (let i = 0; i < n; i++) { const v = mkV(S, 0, P.scooter[0] - tr(P.ux * i * 2 * M), P.scooter[1] - tr(P.uy * i * 2 * M), atan2i(tr(P.uy * 1000), tr(P.ux * 1000)), 0); S.V[v].keep = 1; S.V[v].col = i ? 5 : 1; }
    [[P.mausi, 0], [P.garage, 1], [P.tailor, 2], [P.stand, 3], [P.cop, 4]].forEach(([p, s]) => { const i = mkN(S, s === 4 ? 2 : 6, p[0], p[1], p[2] || 0, s); S.N[i].keep = 1; S.N[i].st = 4; S.N[i].id = s; });
    if (S.solo) {
      const pf = S.pf = mig(o.pf || { rs: 0, done: {}, sm: [], c: { kd: 0, km: 0, kinds: 0, fl: 0, fares: 0, loc: [] }, feats: {} }), p = S.P[0]; p.rs = pf.rs; p.sm = pf.sm.length; for (const k of pf.sm) S.got[k] = 1;
      p.of = pf.fit; p.bk = pf.pk; p.hn = pf.horn; S.up = [pf.up.e | 0, pf.up.b | 0];
      pf.own.slice(0, 3).forEach((k, i) => { const h = P.home[i]; if (!free(h[0], h[1], 150)) return; const v = mkV(S, k, h[0], h[1], atan2i(tr(P.uy * 1000), tr(P.ux * 1000)), 0); if (v >= 0) { S.V[v].keep = 1; S.V[v].own = 1; S.V[v].col = pf.col[k] == null ? 2 : pf.col[k]; } });
      const q = pf.pos; if (q && !o.fresh && free(q[0], q[1], 90)) { p.x = q[0]; p.y = q[1]; p.a = q[2] & 4095; if (q[3] >= 0 && q[3] < VK.length) { let v = S.V.findIndex(w => w.on && w.own && w.k === q[3]); if (v < 0 && q[3] === 0) v = S.V.findIndex(w => w.on && w.keep && w.k === 0); if (v < 0) v = mkV(S, q[3], q[0], q[1], q[2], 0); if (v >= 0) { const w = S.V[v]; w.x = q[0]; w.y = q[1]; w.a = w.va = q[2] & 4095; w.keep = 1; w.col = q[4] | 0; w.hp = clamp(q[5] | 0, 30, 100); w.dr = 0; p.v = v; p.lv = v; } } }
    }
    else { S.m = { k: S.mode, tm: S.mode === 2 ? 300 * 60 : S.mode === 3 ? 60 * 60 : S.mode === 4 ? 180 * 60 : 0, it: 0, rd: 0, pts: null, win: -2 }; if (S.mode === 2) { const tg = [locPt('Ramadevi'), locPt('Jajmau'), locPt('KDA Colony'), locPt('Shyam Nagar')][(S.rs >>> 0) % 4]; S.m.pts = cps(P.road, tg, 250); } if (S.mode === 4) { S.P[0].f = { st: 0 }; S.P[1].f = { st: 0 }; } if (S.mode === 3) { S.P[1].x = P.run[0]; S.P[1].y = P.run[1]; } }
    return S;
  }
  // saved progress from an earlier version gets the new shelves, and keeps everything it had
  function mig(pf) { pf.own = pf.own || []; pf.up = pf.up || { e: 0, b: 0 }; pf.has = pf.has || {}; pf.col = pf.col || {}; pf.horn |= 0; pf.fit |= 0; pf.pk |= 0; pf.disc = pf.disc || []; pf.c = pf.c || { kd: 0, km: 0, kinds: 0, fl: 0, fares: 0, loc: [] }; pf.feats = pf.feats || {}; pf.sm = pf.sm || []; pf.done = pf.done || {}; pf.rs |= 0; pf.v = 3; return pf; }
  function cps(a, b, gap) { const r = W.route(W.nearNode(a[0], a[1]), W.nearNode(b[0], b[1])), p = W.routePts(r), out = []; let acc = 0; for (let i = 2; i < p.length; i += 2) { acc += Math.sqrt((p[i] - p[i - 2]) * (p[i] - p[i - 2]) + (p[i + 1] - p[i - 1]) * (p[i + 1] - p[i - 1])); if (acc >= gap * M) { out.push([p[i], p[i + 1]]); acc = 0; } } out.push([b[0], b[1]]); return out.slice(-14); }
  // ---- moving things ----
  function free(x, y, r) { return !(W.blk(x - r, y) || W.blk(x + r, y) || W.blk(x, y - r) || W.blk(x, y + r)); }
  function slide(o, dx, dy, r) { let hit = 0; if (dx) { if (free(o.x + dx, o.y, r)) o.x += dx; else hit = 1; } if (dy) { if (free(o.x, o.y + dy, r)) o.y += dy; else hit = 1; } return hit; }
  function setT(o, off) { // the next point to head for along the edge, shifted to the left of travel
    const p = W.pts(o.e), n = p.length >> 1, i = clamp(o.i, 0, n - 1), j = clamp(o.d ? i + 1 : i - 1, 0, n - 1); let dx = p[i * 2] - p[j * 2], dy = p[i * 2 + 1] - p[j * 2 + 1]; const l = Math.sqrt(dx * dx + dy * dy) || 1;
    o.tx = Math.round(p[i * 2] - dy / l * off); o.ty = Math.round(p[i * 2 + 1] + dx / l * off);
  }
  function nextEdge(S, o, off, tgt) {
    const p = W.pts(o.e), n = p.length >> 1; o.i += o.d ? -1 : 1;
    if (o.i >= 0 && o.i < n) { setT(o, off); return; }
    const nd = o.d ? W.EA[o.e] : W.EB[o.e]; let e = -1;
    if (o.ai === 2 && tgt && (o.rq || !o.rt || o.ri + 1 >= o.rt.length)) { const r = W.route(nd, W.nearNode(tgt.x, tgt.y)); o.rq = 0; if (r && r.edges.length) { o.rt = r.edges.slice(0, 10); o.ri = -1; } else o.rt = null; }
    if (o.rt) { o.ri++; if (o.ri >= o.rt.length) { o.arr = 1; o.i = o.d ? 0 : n - 1; return; } e = o.rt[o.ri]; }
    else {
      const ad = W.adj(nd);
      if (tgt) { let bd = Infinity; for (let k = 0; k < ad.length; k++) { if (ad[k] === o.e && ad.length > 1) continue; const q = W.other(ad[k], nd), d = (W.NX[q] - tgt.x) * (W.NX[q] - tgt.x) + (W.NY[q] - tgt.y) * (W.NY[q] - tgt.y); if (d < bd) { bd = d; e = ad[k]; } } }
      else if (ad.length === 1) e = ad[0]; else { let k = rnd(S, ad.length); if (ad[k] === o.e) k = (k + 1) % ad.length; e = ad[k]; }
    }
    o.e = e; o.d = W.EA[e] === nd ? 0 : 1; const m = W.pts(e).length >> 1; o.i = o.d ? m - 2 : 1; setT(o, off);
  }
  const laneOff = e => Math.round(W.wid[W.EC[e]] / 4 * M);
  const walkOff = (e, sd) => Math.round((W.wid[W.EC[e]] / 2 + 0.9) * M) * sd;
  function tumble(S, n, vx, vy, tm) { n.st = 1; n.tm = tm || 80; n.vx = vx; n.vy = vy; n.ox = n.x; n.oy = n.y; }
  function heat(S, k, x, y) { if (S.mode > 1 || S.calm || (S.job && S.job.id === 1)) return; S.h = Math.min(5000, S.h + (S.easy ? HEAT[k] >> 1 : HEAT[k])); if (S.hid > -300) S.hid = -300; } // tempers hold for a while after every offence
  function nearP(S, x, y) { let b = 1e18, bi = 0; for (let i = 0; i < S.P.length; i++) { const p = S.P[i], d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < b) { b = d; bi = i; } } return [bi, b]; }
  // what the action button would do for this player: ['exit'] | ['veh', i] | ['npc', i] | ['bribe', i] | null
  function target(S, pi) {
    const p = S.P[pi]; if (p.st) return null; if (p.v >= 0) return ['exit', p.v]; let b = null, bd = (3 * M) * (3 * M);
    for (let i = 0; i < NV; i++) { const v = S.V[i]; if (!v.on || v.ai === 3 || v.dr >= 0 && v.dr < 2) continue; const r = (VK[v.k].r + 1.7) * M, d = (v.x - p.x) * (v.x - p.x) + (v.y - p.y) * (v.y - p.y); if (d < r * r && d < bd) { bd = d; b = ['veh', i]; } }
    if (b) return b; bd = (2.6 * M) * (2.6 * M);
    for (let i = 0; i < NN; i++) { const n = S.N[i]; if (!n.on || n.st === 1 || n.st === 3) continue; let d = (n.x - p.x) * (n.x - p.x) + (n.y - p.y) * (n.y - p.y); if (n.k === 6) d = tr(d / 2); if (d < bd) { bd = d; b = [n.k === 2 && S.h > 0 && p.sm > 0 ? 'bribe' : 'npc', i]; } }
    return b;
  }
  function enterV(S, pi, vi) {
    const p = S.P[pi], v = S.V[vi]; if (v.ai && v.dr === 2) { const n = mkN(S, 0, v.x + tr(cos(v.a + 1024) * 2 * M / 4096), v.y + tr(sin(v.a + 1024) * 2 * M / 4096), v.a); if (n >= 0) { S.N[n].st = 2; S.N[n].tm = 150; S.N[n].by = pi; } ev(S, 'taken', v.x, v.y, n, v.k); heat(S, 'take'); }
    if (S.h > 0 && !S.seen && p.lv >= 0 && p.lv !== vi && S.mode <= 1) { S.h = Math.max(0, S.h - 1000); ev(S, 'swap', v.x, v.y, pi, v.k); } p.lv = vi;
    v.ai = 0; v.dr = pi; v.rt = null; v.keep = 1; p.v = vi; p.g = -1; ev(S, 'getin', v.x, v.y, pi, v.k);
    if (S.pf && pi === 0) S.pf.c.kinds |= 1 << v.k;
  }
  function exitV(S, pi) {
    const p = S.P[pi], v = S.V[p.v]; let sx = v.x + tr(cos(v.a + 1024) * (VK[v.k].r + 0.7) * M / 4096), sy = v.y + tr(sin(v.a + 1024) * (VK[v.k].r + 0.7) * M / 4096);
    if (!free(sx, sy, 90)) { sx = v.x - tr(cos(v.a + 1024) * (VK[v.k].r + 0.7) * M / 4096); sy = v.y - tr(sin(v.a + 1024) * (VK[v.k].r + 0.7) * M / 4096); if (!free(sx, sy, 90)) { sx = v.x; sy = v.y; } }
    p.x = sx; p.y = sy; p.a = v.a; p.v = -1; v.dr = -1;
    if (abs(v.sp) > SP(5)) { tumble(S, p, tr(v.sp * cos(v.va) / 65536 / 2), tr(v.sp * sin(v.va) / 65536 / 2), 70); p.st = 1; ev(S, 'leap', p.x, p.y, pi, 0); if (S.pf && pi === 0) S.pf.feats.leap = 1; }
    else ev(S, 'getout', p.x, p.y, pi, v.k);
  }
  function stepPlayer(S, pi, inp) {
    const p = S.P[pi], was = p.pi, hit = b => (inp >> b & 1) && !(was >> b & 1); p.pi = inp;
    if (p.bst < 600) p.bst++;
    if (p.pt > 0 && !--p.pt) p.pk = 0; if (p.cc) p.cc--; if (p.ht) p.ht--;
    if (hit(23) && p.st !== 1) toRoad(S, pi);
    if (p.st === 1) { p.tm--; slide(p, p.vx, p.vy, 90); p.vx = tr(p.vx * 15 / 16); p.vy = tr(p.vy * 15 / 16); if (p.tm <= 0) p.st = 0; return; }
    if (p.v >= 0) {
      const v = S.V[p.v], K = VK[v.k], st = (inp >> 8 & 31) - 16, gas = inp >> 13 & 1, rev = inp >> 14 & 1, dr = inp >> 15 & 1, tb = (inp >> 16 & 1) && p.bst > 4, eng = S.up[0];
      if (((S.t + pi) & 3) === 0) roadInfo(v); if (p.pk === 1 && p.bst < 600) p.bst += 2;
      let mx = tr(SP(K.mx) * (v.hp < 30 ? 6 : 10) * (100 + 8 * eng) / 1000); if (tb) { mx = tr(mx * 135 / 100); p.bst -= 5; }
      // pulling away is brisk, the top end takes its time; lanes and open ground hold a vehicle back
      const acc = Math.max(1, tr(AC(K.ac) * (100 + 15 * eng) * (100 - Math.min(85, tr(85 * abs(v.sp) / (mx + 1)))) / 10000));
      if (gas) v.sp += v.sp < 0 ? AC(K.ac * 3) : tb ? acc + (acc >> 1) + 1 : acc; else if (rev) v.sp -= v.sp > 0 ? tr(AC(K.ac * 3.2) * (S.up[1] ? 14 : 10) / 10) : AC(K.ac * 0.8); else v.sp -= clamp(v.sp, -2, 2);
      v.sp = clamp(v.sp, -tr(mx / 3), mx); const cap = v.off ? SP(10) : PCAP[v.rc] ? SP(PCAP[v.rc] + (tb ? 4 : 0)) : 0; if (cap && v.sp > cap) v.sp -= Math.max(AC(K.ac) + 2, (v.sp - cap) >> 4);
      if ((gas || rev) && abs(v.sp) < SP(0.8)) { if (++p.pin > 120) { p.pin = 0; toRoad(S, pi); return; } } else if (p.pin) p.pin--;
      const sa = abs(v.sp), slow = Math.min(sa, SP(4)) / SP(4), fast = sa > SP(12) ? 12 * 68 / (sa / 1 + 1) * 1 : 1;
      let rate = K.tr * st / 15 * slow * Math.max(0.45, Math.min(1, SP(12) / (sa + 1))); if (dr && sa > SP(4)) rate *= 1.7; if (v.sp < 0) rate = -rate;
      v.a = (v.a + Math.round(rate)) & 4095;
      if (S.easy && gas && !dr && abs(st) <= 5 && sa > SP(3) && !v.off) { let d = adiff(v.ra, v.a); if (d > 1024) d -= 2048; else if (d < -1024) d += 2048; if (abs(d) < 320) v.a = (v.a + clamp(d, -5, 5)) & 4095; } // Easy: a gentle hand keeps it along the road
      const g = dr && sa > SP(4) ? 9 : K.gr, df = adiff(v.a, v.va); v.va = (v.va + clamp(df, -g, g)) & 4095;
      const sl = abs(adiff(v.a, v.va));
      if (sl > 140 && sa > SP(5)) { v.sp -= tr(v.sp / 120); p.dt = 180; p.dc += 1 + (sl >> 6) * (1 + (p.dp > 400) + (p.dp > 1200)); if (p.dc >= 12) { p.dp += tr(p.dc / 12); p.dc %= 12; } } else if (p.dt > 0) { p.dt--; if (!p.dt) { if (p.dp > 60) ev(S, 'drift', v.x, v.y, pi, p.dp); if (S.job && S.job.t === 'drift' && pi === 0) S.job.sc += p.dp; if (S.pf && pi === 0 && p.dp >= 500) S.pf.feats.drift = 1; p.dp = 0; } }
      if (hit(17)) { ev(S, 'horn', v.x, v.y, pi, v.k); v.hn = 30; for (let i = NAMED; i < NN; i++) { const n = S.N[i]; if (!n.on || n.st || n.k === 3) continue; const dx = n.x - v.x, dy = n.y - v.y; if (dx * dx + dy * dy < (14 * M) * (14 * M) && abs(adiff(atan2i(dy, dx), v.a)) < 500) { n.st = 2; n.tm = 50; n.by = pi; } } }
      if (v.hn) v.hn--;
      if (hit(18)) exitV(S, pi);
      return;
    }
    const mag = inp >> 6 & 3, ang = (inp & 63) << 6;
    if (mag) { const s = tr((mag >= 3 ? SP(4.6) : mag === 2 ? SP(2.6) : SP(1.3)) * (p.pk === 2 ? 12 : 10) / 10); p.a = (p.a + clamp(adiff(ang, p.a), -260, 260)) & 4095; slide(p, tr(s * cos(ang) / 65536), tr(s * sin(ang) / 65536), 90); p.wl = mag; } else p.wl = 0;
    if (p.z > 0 || p.vz) { p.z += p.vz; p.vz -= 5; if (p.z <= 0) { p.z = 0; p.vz = 0; } } else if (hit(19)) p.vz = 64;
    const fx = p.x + tr(cos(p.a) * M / 4096), fy = p.y + tr(sin(p.a) * M / 4096);
    if (hit(20)) { let done = 0; for (let i = NAMED; i < NN && !done; i++) { const n = S.N[i]; if (!n.on || n.st === 1 || n.st === 3) continue; const d = (n.x - fx) * (n.x - fx) + (n.y - fy) * (n.y - fy); if (d < (1.5 * M) * (1.5 * M)) { done = 1; shoveN(S, i, p.a, 30, pi); } } ev(S, 'shove', p.x, p.y, pi, done); }
    if (hit(24)) { // a punch; three quick ones in a row floor somebody
      p.hk = p.ht > 0 ? Math.min(3, p.hk + 1) : 1; p.ht = 45; let b = -1, bd = (1.7 * M) * (1.7 * M);
      for (let i = NAMED; i < NN; i++) { const n = S.N[i]; if (!n.on || n.st === 1 && n.tm > 30 || n.st === 3 || n.k === 3) continue; const d = (n.x - fx) * (n.x - fx) + (n.y - fy) * (n.y - fy); if (d < bd) { bd = d; b = i; } }
      if (b >= 0) { const n = S.N[b]; if (n.k === 1) shoveN(S, b, p.a, 0, pi); else if (p.hk >= 3) { shoveN(S, b, p.a, 34, pi); p.hk = 0; } else { tumble(S, n, tr(cos(p.a) * 12 / 4096), tr(sin(p.a) * 12 / 4096), 24); n.by = pi; heat(S, n.k === 2 ? 'cop' : 'punch'); }
        for (let i = NAMED; i < NN; i++) { const o = S.N[i]; if (i !== b && o.on && !o.st && (o.k === 0 || o.k >= 4 && o.k <= 5) && abs(o.x - p.x) < 9 * M && abs(o.y - p.y) < 9 * M) { o.st = 2; o.tm = 110; o.by = pi; } } }
      ev(S, 'punch', p.x, p.y, pi, p.hk * 2 + (b >= 0 ? 1 : 0));
    }
    if (hit(21)) {
      if (p.g >= 0) { const n = S.N[p.g]; if (n.on && n.st === 3) { tumble(S, n, tr(cos(p.a) * 44 / 4096), tr(sin(p.a) * 44 / 4096), 100); n.by = pi; ev(S, 'throw', p.x, p.y, p.g, n.k); heat(S, 'shove'); } p.g = -1; }
      else { let b = -1, bd = (2.1 * M) * (2.1 * M); for (let i = NAMED; i < NN; i++) { const n = S.N[i]; if (!n.on || n.st === 1 || n.k === 3 || n.k === 2 || n.k === 1) continue; const d = (n.x - fx) * (n.x - fx) + (n.y - fy) * (n.y - fy); if (d < bd) { bd = d; b = i; } } if (b >= 0) { const n = S.N[b]; n.st = 3; n.by = pi; p.g = b; ev(S, 'grab', p.x, p.y, b, n.k); } else ev(S, 'nograb', p.x, p.y, pi, 0); }
    }
    if (p.g >= 0) { const n = S.N[p.g]; if (!n.on || n.st !== 3) p.g = -1; else { n.x = p.x; n.y = p.y; n.a = p.a; } }
    if (hit(22) && p.bm > 0) { p.bm--; const bx = p.x + tr(cos(p.a) * 7 * M / 4096), by = p.y + tr(sin(p.a) * 7 * M / 4096); S.fx.push([S.t + 55, bx, by, pi, p.bk]); if (p.bk === 2) { S.fx.push([S.t + 72, bx + 300, by - 200, pi, 2]); S.fx.push([S.t + 89, bx - 250, by + 280, pi, 2]); } ev(S, 'lit', bx, by, pi, p.bk); }
    if (hit(18)) { const tg = target(S, pi); if (tg) { if (tg[0] === 'veh') enterV(S, pi, tg[1]); else if (tg[0] === 'bribe') { p.sm--; S.h = Math.max(0, S.h - 1500); ev(S, 'bribe', p.x, p.y, tg[1], 0); if (S.pf) S.pf.sm.pop(); } else ev(S, 'talk', p.x, p.y, tg[1], S.N[tg[1]].k); } }
  }
  function roadInfo(v) { const n = W.near(v.x, v.y, 1); if (!n) { v.off = 1; v.rc = 2; return; } const hw = (W.wid[W.EC[n.e]] / 2 + 2.5) * M; v.off = n.d2 > hw * hw ? 1 : 0; v.rc = W.EC[n.e]; v.ra = atan2i(n.dy, n.dx); v.rx = n.x; v.ry = n.y; }
  function toRoad(S, pi) { const p = S.P[pi], q = p.v >= 0 ? S.V[p.v] : p, n = W.near(q.x, q.y, 4); if (!n) return; q.x = n.x; q.y = n.y; if (p.v >= 0) { q.sp = 0; q.a = q.va = atan2i(n.dy, n.dx); } ev(S, 'reset', q.x, q.y, pi, 0); }
  function shoveN(S, i, a, sp, pi) {
    const n = S.N[i]; if (n.k === 3) { ev(S, 'cow', n.x, n.y, i, 0); return; }
    if (n.k === 1) { if (n.st !== 5) { n.st = 5; ev(S, 'stall', n.x, n.y, i, 0); heat(S, 'stall'); S.smp += 100; if (S.job && S.job.t === 'smash') S.job.sc += 100; } return; }
    tumble(S, n, tr(cos(a) * sp / 4096), tr(sin(a) * sp / 4096), 75); n.by = pi; ev(S, 'bump', n.x, n.y, i, n.k); heat(S, n.k === 2 ? 'cop' : 'shove'); if (S.pf && pi === 0) { S.pf.c.kd++; if (S.pf.c.kd >= 15) S.pf.feats.kd = 1; }
  }
  function stepV(S, vi) {
    const v = S.V[vi], K = VK[v.k];
    if (v.ai && v.dr === 2) {
      if (v.e < 0) return; const off = laneOff(v.e); let dx = v.tx - v.x, dy = v.ty - v.y;
      if (v.ai === 2 && (S.t + vi * 37) % 90 === 0) v.rq = 1;
      if (dx * dx + dy * dy < (5 * M) * (5 * M)) { const tg = v.ai === 2 ? SIM.pos(S, nearP(S, v.x, v.y)[0]) : null; nextEdge(S, v, off, tg); dx = v.tx - v.x; dy = v.ty - v.y; }
      let want = Math.min(SP(K.mx), SP(CSPD[W.EC[v.e]] * (v.ai >= 2 ? (S.easy ? 1.5 : 1.9) : 1))); if (v.ai === 3) { want = v.cap | 0; if (v.wt > 0) { const q = S.P[0]; if (q.v >= 0 && abs(S.V[q.v].x - v.x) < 45 * M && abs(S.V[q.v].y - v.y) < 45 * M) v.wt--; want = 0; } } if (v.arr) want = 0;
      // stop for anything just ahead; stop at a red signal
      const ax = v.x + tr(cos(v.a) * (K.r + 3) * M / 4096), ay = v.y + tr(sin(v.a) * (K.r + 3) * M / 4096), rr = (K.r + 1.6) * M;
      if (v.ai === 1) {
        for (let i = 0; i < NV && want; i++) { const o = S.V[i]; if (i !== vi && o.on && (o.x - ax) * (o.x - ax) + (o.y - ay) * (o.y - ay) < rr * rr) want = 0; }
        for (let i = 0; i < S.P.length && want; i++) { const o = S.P[i]; if (o.v < 0 && (o.x - ax) * (o.x - ax) + (o.y - ay) * (o.y - ay) < rr * rr) { want = 0; if (!v.hn) { v.hn = 240; ev(S, 'honk', v.x, v.y, vi, v.k); } } }
        for (let i = 0; i < NN && want; i++) { const o = S.N[i]; if (o.on && o.st !== 3 && (o.x - ax) * (o.x - ax) + (o.y - ay) * (o.y - ay) < (rr * rr >> 1)) want = 0; }
        const nd = v.d ? W.EA[v.e] : W.EB[v.e]; if (want && W.EC[v.e] <= 3 && W.deg(nd) >= 3 && red(S.t, nd, v.e) && (W.NX[nd] - v.x) * (W.NX[nd] - v.x) + (W.NY[nd] - v.y) * (W.NY[nd] - v.y) < (16 * M) * (16 * M)) want = 0;
      }
      if (v.hn) v.hn--; v.sp += clamp(want - v.sp, -AC(K.ac * 3), AC(K.ac)); if (v.sp < 0) v.sp = 0;
      v.a = (v.a + clamp(adiff(atan2i(dy, dx), v.a), -44, 44)) & 4095; v.va = v.a;
      v.x += tr(v.sp * cos(v.a) / 65536); v.y += tr(v.sp * sin(v.a) / 65536); return;
    }
    if (v.dr < 0) { v.sp -= clamp(v.sp, -4, 4); v.va = v.a; if (!v.sp) return; }
    const dx = tr(v.sp * cos(v.va) / 65536), dy = tr(v.sp * sin(v.va) / 65536), ox = v.x, oy = v.y; if (v.cd) v.cd--;
    if (v.dr >= 0 && wallWatch(S, v)) return;
    if (slide(v, dx, dy, tr(K.r * M * 0.7))) {
      const sa = abs(v.sp), mx = v.x - ox, my = v.y - oy, sg = v.sp < 0 ? -1 : 1, d = mx || my ? adiff(atan2i(my * sg, mx * sg), v.a) : 2048, off = abs(d);
      const n = W.near(v.x, v.y, 1); let dd = 2048; if (n) { dd = adiff(atan2i(n.dy, n.dx), v.a); if (dd > 1024) dd -= 2048; else if (dd < -1024) dd += 2048; }
      if (n && abs(dd) < 800 && abs(adiff(v.va, v.a)) < 160) { // kerbs and house fronts: nudged back towards the middle of the road, turned along it, most of the speed kept
        const ux = clamp(n.x - v.x, -48, 48), uy = clamp(n.y - v.y, -48, 48), rr = tr(K.r * M * 0.7); if (free(v.x + ux, v.y, rr)) v.x += ux; if (free(v.x, v.y + uy, rr)) v.y += uy;
        v.a = (v.a + clamp(dd, -70, 70)) & 4095; v.va = v.a; v.sp -= tr(v.sp * (2 + (abs(dd) >> 6)) / 256);
        if (abs(dd) > 420 && sa > SP(7) && !v.cd) { jolt(S, vi, 6); v.cd = 40; v.hp = Math.max(0, v.hp - tr(sa / 140)); ev(S, 'crash', v.x, v.y, vi, tr(sa / 136)); } else if (!v.cd && sa > SP(3)) { v.cd = 20; ev(S, 'scrape', v.x, v.y, vi, tr(sa / 136)); }
      } else if (off < 720) { // a glancing touch: scrape along the wall and turn with it
        if (abs(adiff(v.va, v.a)) < 160) { v.a = (v.a + clamp(d, -70, 70)) & 4095; v.va = v.a; } v.sp -= tr(v.sp * (2 + (off >> 6)) / 256); // a sliding vehicle keeps its slide
        if (off > 380 && sa > SP(7) && !v.cd) { jolt(S, vi, 6); v.cd = 40; v.hp = Math.max(0, v.hp - tr(sa / 140)); ev(S, 'crash', v.x, v.y, vi, tr(sa / 136)); }
      } else { if (sa > SP(4)) jolt(S, vi, 20); if (sa > SP(4) && !v.cd) { v.cd = 40; v.hp = Math.max(0, v.hp - tr(sa / 60)); ev(S, 'crash', v.x, v.y, vi, tr(sa / 68)); } v.sp = -tr(v.sp / 4); v.va = v.a; }
    }
  }
  // moving on the speedometer but not on the ground (pinned in a corner, the wall nudge and the engine cancelling out): after three seconds the rider is put back on the road
  function wallWatch(S, v) {
    const p = S.P[v.dr]; if (!p) return false; const c = p.wc | 0;
    if (!c) { p.wx = v.x; p.wy = v.y; p.wd = 0; }
    p.wd = (p.wd | 0) + abs(tr(v.sp / 16)); p.wc = c + 1; if (p.wc < 90) return false;
    const ddx = v.x - p.wx, ddy = v.y - p.wy, far = p.wd; p.wc = 0;
    if (far > 3 * M && (ddx * ddx + ddy * ddy) * 36 < far * far) { if ((p.ws | 0) >= 1) { p.ws = 0; const bx = v.x, by = v.y; toRoad(S, v.dr); if (cos(v.a) * (bx - v.x) + sin(v.a) * (by - v.y) > 0) v.a = v.va = (v.a + 2048) & 4095; return true; } p.ws = 1; } else p.ws = 0;
    return false;
  }
  function jolt(S, vi, amt) { const j = S.job; if (j && j.fr != null && j.go && S.P[0].v === vi && S.t - (j.jt | 0) > 45) { j.jt = S.t; j.fr = Math.max(0, j.fr - amt); ev(S, 'spill', S.V[vi].x, S.V[vi].y, j.fr, amt); } }
  function red(t, nd, e) { return ((t >> 9) + nd + (e & 1)) & 1; }
  function stepN(S, i) {
    const n = S.N[i]; if (n.cd) n.cd--;
    if (n.st === 1) { n.tm--; slide(n, n.vx, n.vy, 80); n.vx = tr(n.vx * 15 / 16); n.vy = tr(n.vy * 15 / 16); if (n.tm <= 0) { const d = dist(n.x - n.ox, n.y - n.oy); if (S.pf && n.by === 0 && d > 25 * M) S.pf.feats.fling = 1; n.st = n.k === 6 || n.k === 7 ? 4 : n.k === 2 ? 0 : 2; n.tm = 120; ev(S, 'getup', n.x, n.y, i, tr(d / M)); } return; }
    if (n.k === 2 && S.mode <= 1 && n.st !== 3) {
      if (S.h >= (S.easy ? 300 : 200)) { // a constable after the nearest player (one small slip is only frowned at); the one at the chowki stays put until trouble comes close
        const [pi, d2] = nearP(S, n.x, n.y), q = SIM.pos(S, pi); if (n.keep && n.st === 4 && d2 > (60 * M) * (60 * M)) return; n.st = 0; n.tm = 0;
        const a = atan2i(q.y - n.y, q.x - n.x), sp = SP(S.easy ? 3.7 : 4.3); n.a = a; if (d2 > (1.1 * M) * (1.1 * M)) slide(n, tr(sp * cos(a) / 65536), tr(sp * sin(a) / 65536), 80); n.wl = 3; return;
      }
      if (n.keep && n.st === 0) { const c = POI.cop, dx = c[0] - n.x, dy = c[1] - n.y; if (dx * dx + dy * dy < (1.5 * M) * (1.5 * M) || ++n.tm > 900) { n.x = c[0]; n.y = c[1]; n.a = c[2] || 0; n.st = 4; n.tm = 0; n.wl = 0; } else { const a = atan2i(dy, dx); n.a = a; slide(n, tr(SP(1.6) * cos(a) / 65536), tr(SP(1.6) * sin(a) / 65536), 80); n.wl = 1; } return; }
    }
    if (n.st === 3 || n.st === 4 || n.st === 5 || n.st === 6) return;
    if (n.e < 0) return; let sp = n.k === 3 ? SP(0.5) : n.k === 4 ? SP(2.2) : SP(1.2);
    if (n.st === 2) { n.tm--; sp = SP(3.6); if (n.tm <= 0) n.st = 0; }
    let dx = n.tx - n.x, dy = n.ty - n.y; if (dx * dx + dy * dy < (1.2 * M) * (1.2 * M)) { nextEdge(S, n, walkOff(n.e, n.sd)); dx = n.tx - n.x; dy = n.ty - n.y; }
    n.a = (n.a + clamp(adiff(atan2i(dy, dx), n.a), -120, 120)) & 4095; n.x += tr(sp * cos(n.a) / 65536); n.y += tr(sp * sin(n.a) / 65536);
  }
  function spawn(S, slot) {
    const cap = DEN[S.den]; let nt = 0, np = 0, nw = 0, nc = 0, nj = 0; for (let i = 0; i < NV; i++) { const v = S.V[i]; if (!v.on) continue; if (v.ai === 1) nt++; else if (v.ai === 2) nj++; else if (!v.keep && v.dr < 0) np++; }
    for (let i = NAMED; i < NN; i++) { const n = S.N[i]; if (!n.on) continue; if (n.k === 2) nc++; else if (!n.keep) nw++; }
    const pl = S.P[(S.t >> 3) % S.P.length], pv = pl.v >= 0 ? S.V[pl.v] : null, px = pv ? pv.x : pl.x, py = pv ? pv.y : pl.y, lvl = S.mode <= 1 ? Math.ceil(S.h / 1000) : 0;
    let busy = 100; for (const l of POI.lmk) if (abs(l.rx - px) < 220 * M && abs(l.ry - py) < 220 * M) { busy = 130; break; } if (S.ngt) busy = tr(busy * 6 / 10); // busier at the landmarks, thinner at night
    const mp = cap[1], mt = Math.min(NV - mp - 10, tr(cap[0] * busy / 100)), mw = Math.min(NN - NAMED - 6, tr(cap[2] * busy / 100));
    const what = !slot && lvl >= 3 && nj < Math.min(2, lvl - 2) ? 4 : !slot && lvl && nc < Math.min(3, lvl) ? 3 : nt < mt && (S.t >> 3 & 1) ? 0 : nw < mw ? 2 : np < mp ? 1 : nt < mt ? 0 : -1; if (what < 0) return;
    let bx = px, by = py; if (pv && abs(pv.sp) > SP(6)) { const sg = pv.sp < 0 ? -1 : 1; bx += tr(cos(pv.va) * 70 * M / 4096) * sg; by += tr(sin(pv.va) * 70 * M / 4096) * sg; } // a moving player meets the street ahead
    const l = W.edgesAt(bx + (rnd(S, 3) - 1) * 32768, by + (rnd(S, 3) - 1) * 32768); if (!l || !l.length) return; const e = l[rnd(S, l.length)], p = W.pts(e), n = p.length >> 1, i = rnd(S, n), x = p[i * 2], y = p[i * 2 + 1], cls = W.EC[e];
    if (what === 0 && rnd(S, 100) >= TRAF[cls]) return; if (what === 2 && cls >= 4 && rnd(S, 100) < 30) return;
    const mn = (what >= 3 ? 28 : S.t < 150 ? 12 : what === 0 ? 55 : 32) * M; for (const q of S.P) { const qx = q.v >= 0 ? S.V[q.v].x : q.x, qy = q.v >= 0 ? S.V[q.v].y : q.y; if ((qx - x) * (qx - x) + (qy - y) * (qy - y) < mn * mn) return; }
    if ((px - x) * (px - x) + (py - y) * (py - y) > (210 * M) * (210 * M)) return;
    const d = rnd(S, 2), o = { e, d, i: d ? Math.max(0, i - 1) : Math.min(n - 1, i + 1), tx: 0, ty: 0 }; if (n < 2) return;
    if (what === 0 || what === 4) { const k = what === 4 ? 7 : LANE[cls][rnd(S, LANE[cls].length)], vi = mkV(S, k, x, y, 0, what === 4 ? 2 : 1); if (vi < 0) return; const v = S.V[vi]; v.dr = 2; v.e = e; v.d = d; v.i = o.i; setT(v, laneOff(e)); v.a = v.va = atan2i(v.ty - y, v.tx - x); v.x = v.tx - tr(cos(v.a) * 6 * M / 4096); v.y = v.ty - tr(sin(v.a) * 6 * M / 4096); v.sp = SP(CSPD[cls] / 2); if (W.blk(v.x, v.y)) v.on = 0; }
    else if (what === 1) { if (cls < 3) return; setT(o, Math.round((W.wid[cls] / 2 - 0.4) * M)); const a = atan2i(p[o.i * 2 + 1] - y, p[o.i * 2] - x); if (!free(o.tx, o.ty, 200)) return; mkV(S, [0, 0, 1, 10, 4, 2, 5, 12, 8][rnd(S, 9)], o.tx, o.ty, a, 0); }
    else { const k = what === 3 ? 2 : [0, 0, 0, 0, 0, 0, 0, 1, 1, 3, 4, 5][rnd(S, 12)], sd = rnd(S, 2) ? 1 : -1; if (k === 1 && cls < 2) return; o.sd = sd; setT(o, walkOff(e, sd) + (k === 1 ? 180 * sd : 0)); if (!free(o.tx, o.ty, 90)) return; const ni = mkN(S, k, o.tx, o.ty, rnd(S, 4096)); if (ni < 0) return; const m = S.N[ni]; m.e = e; m.d = d; m.i = o.i; m.sd = sd; m.tx = o.tx; m.ty = o.ty; if (k === 1) { m.st = 4; m.a = atan2i(y - o.ty, x - o.tx); } }
  }
  // behind a lone player who is driving along: the street there can be let go early
  function behind(S, x, y) { if (S.P.length > 1) return 0; const p = S.P[0]; if (p.v < 0) return 0; const v = S.V[p.v]; if (abs(v.sp) < SP(7)) return 0; const sg = v.sp < 0 ? -1 : 1; return ((x - v.x) * cos(v.va) + (y - v.y) * sin(v.va)) * sg < 0 ? 1 : 0; }
  function collide(S) {
    for (let i = 0; i < NV; i++) {
      const v = S.V[i]; if (!v.on) continue; const K = VK[v.k], pl = v.dr >= 0 && v.dr < 2, sa = abs(v.sp);
      for (let j = i + 1; j < NV; j++) {
        const o = S.V[j]; if (!o.on) continue; const R = (K.r + VK[o.k].r) * M * 0.85, dx = o.x - v.x, dy = o.y - v.y; if (abs(dx) > R || abs(dy) > R) continue; const d = dist(dx, dy); if (d >= R) continue;
        const nx = d ? dx / d : 1, ny = d ? dy / d : 0, push = (R - d) / 2 + 1, rel = abs(v.sp - o.sp), pj = o.dr >= 0 && o.dr < 2;
        if (!(v.ai && v.dr === 2) || pj) slide(v, -Math.round(nx * push), -Math.round(ny * push), 100); if (!(o.ai && o.dr === 2) || pl) slide(o, Math.round(nx * push), Math.round(ny * push), 100);
        if (rel > SP(3)) { const dm = tr(rel / 70); v.hp = Math.max(0, v.hp - dm); o.hp = Math.max(0, o.hp - dm); ev(S, 'ram', v.x, v.y, pl ? j : i, tr(rel / 68)); if (pl) jolt(S, i, rel > SP(6) ? 16 : 7); if (pj) jolt(S, j, rel > SP(6) ? 16 : 7); if (pl || pj) { heat(S, 'ram'); const tg = pl ? o : v, hi = pl ? j : i; if (S.job && S.job.tv === hi && S.job.t === 'chase' && !tg.st) { S.job.sc++; tg.st = 90; } S.smp += 20; if (S.job && S.job.t === 'smash') S.job.sc += 40; for (const q of S.P) if (q.f && q.f.st === 2 && (q.v === i || q.v === j)) ev(S, 'f_bump', v.x, v.y, q.f.n, 0); }
          const a = v.sp; v.sp = tr((v.sp + o.sp) / 3); o.sp = tr((a + o.sp) / 3); }
      }
      if (v.st) v.st--;
      for (let j = 0; j < NN; j++) {
        const n = S.N[j]; if (!n.on || n.st === 1 || n.st === 3 || n.st === 6) continue; const R = (K.r + 0.35) * M, dx = n.x - v.x, dy = n.y - v.y; if (abs(dx) > R + 512 || abs(dy) > R + 512) continue; const d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          if (sa > SP(2.5) && (pl || v.ai >= 2)) { if (n.k === 3) { v.sp = -tr(v.sp / 3); ev(S, 'cow', n.x, n.y, j, 0); } else if (n.k === 1) shoveN(S, j, v.va, 0, v.dr); else { tumble(S, n, tr(v.sp * cos(v.va) / 65536 * 1.1) + tr(dx / 24), tr(v.sp * sin(v.va) / 65536 * 1.1) + tr(dy / 24), 85); n.by = v.dr; ev(S, 'bump', n.x, n.y, j, n.k); if (pl) { heat(S, n.k === 2 ? 'cop' : 'bump'); if (S.pf && v.dr === 0) { S.pf.c.kd++; if (S.pf.c.kd >= 15) S.pf.feats.kd = 1; } } } }
          else if (n.k !== 1 && n.k !== 6) { const d = Math.sqrt(d2) || 1; slide(n, Math.round(dx / d * 24), Math.round(dy / d * 24), 80); }
        } else if (pl && sa > SP(8) && !n.cd && d2 < (R + 400) * (R + 400) && n.k !== 1) { n.cd = 300; ev(S, 'near', n.x, n.y, j, n.k); }
      }
      for (let j = 0; j < S.P.length; j++) { const p = S.P[j]; if (p.v >= 0 || p.st) continue; const R = (K.r + 0.35) * M, dx = p.x - v.x, dy = p.y - v.y, d2 = dx * dx + dy * dy; if (d2 >= R * R) continue; if (sa > SP(3.5)) { p.st = 1; p.tm = 60; p.vx = tr(v.sp * cos(v.va) / 65536); p.vy = tr(v.sp * sin(v.va) / 65536); ev(S, 'ouch', p.x, p.y, j, 0); } else { const d = Math.sqrt(d2) || 1; slide(p, Math.round(dx / d * 30), Math.round(dy / d * 30), 90); } }
    }
    for (const p of S.P) { if (p.v >= 0 || p.st) continue; for (let j = 0; j < NN; j++) { const n = S.N[j]; if (!n.on || n.st === 1 || n.st === 3 || n.st === 6) continue; const dx = p.x - n.x, dy = p.y - n.y, R = (n.k === 1 ? 1.2 : n.k === 3 ? 1 : 0.6) * M; if (abs(dx) > R || abs(dy) > R) continue; const d = dist(dx, dy); if (d < R) slide(p, Math.round(dx / (d || 1) * (R - d)), Math.round(dy / (d || 1) * (R - d)), 90); } }
  }
  function police(S) {
    const lvl = Math.ceil(S.h / 1000); let seen = 0;
    if (S.h < (S.easy ? 300 : 200)) { S.seen = 0; for (const p of S.P) p.cp = 0; if (S.hid++ > 0 && S.h > 0 && (S.t & 3) === 0 && !--S.h) ev(S, 'lost', S.P[0].x, S.P[0].y, 0, 0); return; } // a small slip is forgotten wherever you stand
    for (let pi = 0; pi < S.P.length; pi++) {
      const p = S.P[pi], q = SIM.pos(S, pi), px = q.x, py = q.y, inV = p.v >= 0, slow = inV ? abs(q.sp) < SP(2.5) : !p.st; let close = 0;
      for (let i = 0; i < NN; i++) {
        const n = S.N[i]; if (!n.on || n.k !== 2 || n.st === 1) continue; const dx = px - n.x, dy = py - n.y, d2 = dx * dx + dy * dy; if (d2 > (48 * M) * (48 * M)) continue;
        if (((S.t + i) & 7) === 0 ? W.los(n.x, n.y, px, py) : S.seen) { seen = 1; if (!n.cd) { n.cd = 420; ev(S, 'whistle', n.x, n.y, i, lvl); } }
        const r = (1.7 + (inV ? 1.4 : 0)) * M; if (d2 < r * r && slow) close = 1;
      }
      for (let i = 0; i < NV; i++) { const v = S.V[i]; if (!v.on || v.ai !== 2) continue; const d2 = (px - v.x) * (px - v.x) + (py - v.y) * (py - v.y); if (d2 < (45 * M) * (45 * M) && (((S.t + i) & 7) === 0 ? W.los(v.x, v.y, px, py) : S.seen)) seen = 1; if (d2 < (4.5 * M) * (4.5 * M) && slow) close = 1; }
      // held for a second and a half and it is off to the chowki
      if (close) { if (++p.cp > (inV ? 60 : S.easy ? 110 : 90)) { bust(S, pi); return; } } else if (p.cp && (S.t & 1)) p.cp--;
    }
    if ((S.t & 7) === 0 || seen) S.seen = seen;
    if (lvl >= 4 && (!S.rb || S.t - S.rb > 900)) { const p = S.P[0], v = p.v >= 0 ? S.V[p.v] : null; if (v && v.sp > SP(8)) { const n = W.near(v.x + tr(cos(v.va) * 90 * M / 4096), v.y + tr(sin(v.va) * 90 * M / 4096), 1); if (n && W.EC[n.e] <= 4 && (n.x - v.x) * (n.x - v.x) + (n.y - v.y) * (n.y - v.y) > (60 * M) * (60 * M)) { const b = mkV(S, 7, n.x, n.y, atan2i(n.dy, n.dx) + 1024, 0); if (b >= 0) { S.rb = S.t; ev(S, 'block', n.x, n.y, b, lvl); } } } }
    if (S.seen) { if (S.hid > 0) S.hid = 0; } else { S.hid++; if (S.hid > (S.easy ? 240 : 360)) { S.h = Math.max(0, S.h - (S.P[0].pk === 3 ? 6 : 3)); if (!S.h) { for (let i = 0; i < NV; i++) if (S.V[i].on && S.V[i].ai === 2) { S.V[i].ai = 1; S.V[i].rt = null; } ev(S, 'lost', S.P[0].x, S.P[0].y, 0, lvl); if (S.pf && lvl >= 4) S.pf.feats.escape = 1; } } }
  }
  function bust(S, pi) {
    const p = S.P[pi], lvl = Math.ceil(S.h / 1000), fine = Math.min(p.rs, Math.max(40 * lvl, tr(p.rs * (5 + 5 * lvl) / (S.easy ? 200 : 100)))); if (p.v >= 0) { S.V[p.v].dr = -1; S.V[p.v].sp = 0; p.v = -1; }
    p.rs -= fine; if (S.pf) { S.pf.rs = p.rs; S.pf.c.busts = (S.pf.c.busts | 0) + 1; } S.h = 0; S.hid = 0; S.seen = 0; p.cp = 0; p.g = -1; p.bm = 0; p.x = POI.chowki[0]; p.y = POI.chowki[1]; if (!free(p.x, p.y, 90)) { p.x = POI.cop[0]; p.y = POI.cop[1]; } p.st = 0;
    for (let i = NAMED; i < NN; i++) if (S.N[i].on && S.N[i].k === 2) S.N[i].on = 0; { const n = S.N[4]; if (n.on && n.k === 2) { n.x = POI.cop[0]; n.y = POI.cop[1]; n.st = 4; n.tm = 0; n.wl = 0; } }
    for (let i = 0; i < NV; i++) if (S.V[i].on && S.V[i].ai === 2) { S.V[i].ai = 1; S.V[i].rt = null; }
    ev(S, 'bust', p.x, p.y, pi, fine); if (S.job) endJob(S, 0, 'Chowki chalo! The havaldar took you to the chowki.');
  }
  // ---- jobs (one player) ----
  function routeM(a, b) { const r = W.route(W.nearNode(a[0], a[1]), W.nearNode(b[0], b[1])); return r ? r.m : dist(a[0] - b[0], a[1] - b[1]) / M * 1.4; }
  function startJob(S, id, retry) {
    const d = J[id], p = S.P[0]; if (!d || S.job) return 0; places(); const here = [p.v >= 0 ? S.V[p.v].x : p.x, p.v >= 0 ? S.V[p.v].y : p.y];
    if (id === 1) S.h = 0; if (retry && p.v < 0) seat(S); const job = { id, t: d.t, st: 0, sc: 0, tv: -1, lv: -1, pts: [], tm: 0, tot: 0, go: 0, hd: 0, far: 0 }; if (d.frag) job.fr = 100; let pts = d.at ? d.at() : []; const base = d.from ? d.from() : here;
    if (d.rand) { pts = []; for (let i = 0; i < (d.rand === 4 ? 4 : 3); i++) { const l = W.edgesAt(base[0] + (rnd(S, 7) - 3) * 32768, base[1] + (rnd(S, 7) - 3) * 32768); if (l && l.length) { const e = l[rnd(S, l.length)]; pts.push([W.NX[W.EA[e]], W.NY[W.EA[e]]]); } } if (!pts.length) pts = [POI.road]; if (d.rand === 5) pts.push(POI.road); }
    const from = d.from ? base : null; let m = 0, at = from || here; if (from) job.pts.push([from[0], from[1], 1]);
    for (const q of pts) { m += routeM(at, q); at = q; job.pts.push([q[0], q[1], 0]); }
    job.m = Math.round(m); const k = S.easy ? 1.6 : 1; job.tot = job.tm = d.time ? Math.round(d.time * 60 * k) : Math.round((m / d.pace + 25) * 60 * k); job.go = from ? 0 : 1;
    if (d.t === 'fare') { p.f = { st: 0 }; job.tm = job.tot = 0; }
    if (!from) armJob(S, job); S.job = job; ev(S, 'jobgo', p.x, p.y, id, 0); return 1;
  }
  function seat(S) { // back in the saddle for another go: the last vehicle (or the scooter) comes to the player
    const p = S.P[0]; let vi = p.lv >= 0 && S.V[p.lv].on && S.V[p.lv].dr < 0 && !S.V[p.lv].ai ? p.lv : S.V.findIndex(v => v.on && v.keep && v.dr < 0 && !v.ai); if (vi < 0) vi = mkV(S, 0, p.x, p.y, 0, 0); if (vi < 0) return;
    const v = S.V[vi], n = W.near(p.x, p.y, 2); v.x = n ? n.x : p.x; v.y = n ? n.y : p.y; v.a = v.va = n ? atan2i(n.dy, n.dx) : p.a; v.sp = 0; v.keep = 1; v.dr = 0; v.hp = Math.max(v.hp, 60); p.v = vi; p.lv = vi; p.g = -1; }
  function armJob(S, job) { // the part after reaching the start point
    const d = J[job.id], p = S.P[0]; job.go = 1;
    if (d.t === 'care' || d.t === 'race' || d.t === 'chase' || d.t === 'tail') {
      const s = job.pts[job.st - 1] || [p.x, p.y], e = job.pts[job.pts.length - 1], sd = side(s[0], s[1], 2.5);
      if (d.lend != null) { const vi = mkV(S, d.lend, sd[0], sd[1], 0, 0); if (vi >= 0) { S.V[vi].keep = 1; S.V[vi].col = 3; job.lv = vi; } }
      if (d.t === 'care') { const vi = mkV(S, d.v, sd[0], sd[1], 0, 0); if (vi >= 0) { S.V[vi].keep = 1; job.tv = vi; } }
      else { const r = W.route(W.nearNode(s[0], s[1]), W.nearNode(e[0], e[1])), vi = mkV(S, d.v, s[0], s[1], 0, 3); if (vi >= 0 && r && r.edges.length) { const v = S.V[vi]; v.dr = 2; v.keep = 1; v.rt = r.edges; v.ri = 0; v.e = r.edges[0]; v.d = W.EA[v.e] === r.nodes[0] ? 0 : 1; const n = W.pts(v.e).length >> 1; v.i = v.d ? n - 2 : 1; setT(v, laneOff(v.e)); v.a = v.va = atan2i(v.ty - v.y, v.tx - v.x); v.cap = d.t === 'race' ? SP(S.easy ? 9 : 11) : d.t === 'tail' ? SP(S.easy ? 7.5 : 9) : SP(S.easy ? 11.5 : 14); v.wt = d.t === 'race' ? 240 : 150; job.tv = vi; } }
    }
  }
  function endJob(S, win, why) {
    const job = S.job, d = J[job.id], p = S.P[0]; if (!job) return; let stars = 0, pay = 0;
    if (win) { const f = job.tot ? job.tm / job.tot : 0.5; stars = f > (S.easy ? 0.35 : 0.5) ? 3 : f > (S.easy ? 0.15 : 0.28) ? 2 : 1; if (job.fr != null) stars = Math.min(stars, job.fr > 70 ? 3 : job.fr > 35 ? 2 : 1); if (d.t === 'tail') stars = job.sc < 60 ? 3 : job.sc < 200 ? 2 : 1; if (d.t === 'care') { const hp = S.V[job.tv].hp; stars = hp > 85 ? 3 : hp > 60 ? 2 : 1; } pay = Math.round(d.pay * (0.6 + stars * 0.2)); p.rs += pay; if (S.pf) { S.pf.rs = p.rs; if (!d.side) S.pf.done[job.id] = Math.max(S.pf.done[job.id] || 0, stars); } }
    if (job.lv >= 0 && S.V[job.lv].on && S.P[0].v !== job.lv) S.V[job.lv].keep = 0; if (job.tv >= 0 && S.V[job.tv].on) { const v = S.V[job.tv]; v.keep = 0; if (v.ai) { v.ai = 1; v.rt = null; } } if (p.f && job.t === 'fare') { if (p.f.n >= 0 && S.N[p.f.n] && S.N[p.f.n].on) S.N[p.f.n].on = 0; p.f = null; }
    S.res = { id: job.id, win: win ? 1 : 0, stars, pay, why: why || '', sc: job.sc }; S.job = null; ev(S, win ? 'jobwin' : 'jobfail', p.x, p.y, job.id, stars);
  }
  function stepJob(S) {
    const job = S.job, d = J[job.id], p = S.P[0], inV = p.v >= 0, x = inV ? S.V[p.v].x : p.x, y = inV ? S.V[p.v].y : p.y;
    if (job.t === 'fare') return;
    if (job.go && job.tot) { job.tm--; if (job.tm <= 0) { endJob(S, job.t === 'drift' || job.t === 'smash' ? job.sc >= d.need : 0, job.t === 'drift' ? 'The crowd wanted more sideways.' : job.t === 'smash' ? 'Time is up and the bazaar is still tidy.' : 'Too slow. The clock ran out.'); return; } }
    if ((job.t === 'drift' || job.t === 'smash') && job.go) { if (job.sc + (job.t === 'drift' ? S.P[0].dp : 0) >= d.need) endJob(S, 1); return; } // a slide still going counts
    if (job.fr != null && job.fr <= 0) { endJob(S, 0, 'The dal is all over the footboard.'); return; }
    if (job.t === 'tail' && job.go && job.tv >= 0) { // stay behind the tempo: close enough to see it, never on its bumper
      const v = S.V[job.tv]; if (!v.on) { endJob(S, 0, 'The tempo is gone.'); return; } if (v.arr) { endJob(S, 1); return; } if (v.wt > 0) { job.t0 = S.t; return; }
      const d2 = (v.x - x) * (v.x - x) + (v.y - y) * (v.y - y); if (d2 < (10 * M) * (10 * M) && v.sp > SP(2) && S.t - (job.t0 | 0) > 300) { job.hd += 2; job.sc++; } else if (job.hd > 0) job.hd--; v.cap = d2 > (65 * M) * (65 * M) ? SP(3.5) : SP(S.easy ? 7.5 : 9); if (d2 > (120 * M) * (120 * M)) job.far += 1; else if (job.far > 0) job.far -= 2; // he dawdles, reading house numbers, when you fall behind
      if (job.hd > 300) endJob(S, 0, 'He saw you in his mirror and took another road.'); else if (job.far > 600) endJob(S, 0, 'The tempo got away from you.'); return; }
    const tg = job.pts[job.st]; if (tg) { const r = (tg[2] ? 12 : 9) * M, inR = (tg[0] - x) * (tg[0] - x) + (tg[1] - y) * (tg[1] - y) < r * r; if (d.hold && !tg[2]) { if (inR && (!inV || abs(S.V[p.v].sp) < SP(1))) { if (++job.hd < 90) return; job.hd = 0; } else { job.hd = 0; return; } }
      if (inR && (tg[2] || !d.v || inV || d.t === 'go')) {
      if (d.t === 'care' && !tg[2] && p.v !== job.tv) return; job.st++; ev(S, 'cp', x, y, job.st, job.pts.length); if (tg[2]) armJob(S, job); else if (job.st >= job.pts.length && d.t !== 'chase') { if (d.t === 'race' && job.tv >= 0 && S.V[job.tv].arr) endJob(S, 0, 'The rival got there first.'); else endJob(S, 1); return; } } }
    if (job.tv >= 0 && job.go) { const v = S.V[job.tv]; if (!v.on) { endJob(S, 0, 'The vehicle is gone.'); return; }
      if (d.t === 'care' && v.hp <= 20) { endJob(S, 0, 'The car is a wreck. Babloo is speechless.'); return; }
      if (d.t === 'race' && v.arr) { endJob(S, 0, 'The rival got there first.'); return; }
      if (d.t === 'chase') { if (job.sc >= d.need) { v.ai = 0; v.dr = -1; endJob(S, 1); return; } if (v.arr) { endJob(S, 0, 'He crossed the barrage, waving.'); return; } } }
  }
  function stepFare(S, pi) {
    const p = S.P[pi], f = p.f, inV = p.v >= 0, v = inV ? S.V[p.v] : null, x = inV ? v.x : p.x, y = inV ? v.y : p.y;
    if (f.st === 0) { const l = W.edgesAt(x + (rnd(S, 3) - 1) * 32768, y + (rnd(S, 3) - 1) * 32768); if (!l || !l.length) return; const e = l[rnd(S, l.length)], s = side(W.NX[W.EA[e]], W.NY[W.EA[e]], W.wid[W.EC[e]] / 2 + 0.6), d2 = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y); if (d2 < (40 * M) * (40 * M) || d2 > (220 * M) * (220 * M)) return; const n = mkN(S, 7, s[0], s[1], 0); if (n < 0) return; S.N[n].keep = 1; S.N[n].st = 4; f.n = n; f.st = 1; f.x = s[0]; f.y = s[1]; ev(S, 'f_call', s[0], s[1], n, pi); return; }
    const n = S.N[f.n]; if (!n || !n.on) { f.st = 0; return; }
    if (f.st === 1) { if (n.st === 1) return; if (n.st !== 4) n.st = 4; if (inV && abs(v.sp) < SP(2.5) && (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y) < (5 * M) * (5 * M)) { let tries = 0, t = null; while (!t && tries++ < 6) { const l = W.edgesAt(x + (rnd(S, 9) - 4) * 32768, y + (rnd(S, 9) - 4) * 32768); if (l && l.length) { const e = l[rnd(S, l.length)], q = [W.NX[W.EB[e]], W.NY[W.EB[e]]]; if ((q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y) > (220 * M) * (220 * M)) t = q; } } if (!t) return; n.st = 6; f.st = 2; f.x = t[0]; f.y = t[1]; f.m = Math.round(routeM([x, y], t)); f.tm = f.tot = Math.round((f.m / (S.easy ? 4 : 6) + 20) * 60); f.cd = 0; ev(S, 'f_in', x, y, f.n, pi); } return; }
    if (f.st === 2) { f.tm--; n.x = x; n.y = y; if (f.cd) f.cd--; if (!inV) { n.st = 4; f.st = 1; f.x = n.x; f.y = n.y; ev(S, 'f_left', x, y, f.n, pi); return; }
      if (!f.cd && abs(v.sp) > SP(VK[v.k].mx * 0.85)) { f.cd = 420; ev(S, 'f_fast', x, y, f.n, pi); }
      if ((f.x - x) * (f.x - x) + (f.y - y) * (f.y - y) < (9 * M) * (9 * M) && abs(v.sp) < SP(3)) { const late = f.tm < 0, pay = Math.max(20, Math.round(f.m / 9) + (late ? 0 : 30)); p.rs += pay; p.sc++; if (S.pf && pi === 0) { S.pf.rs = p.rs; S.pf.c.fares++; } const s = side(x, y, 4); n.x = s[0]; n.y = s[1]; n.st = 2; n.tm = 200; n.keep = 0; n.k = 0; n.e = W.near(x, y, 2).e; n.i = 0; n.tx = n.x; n.ty = n.y; ev(S, late ? 'f_late' : 'f_done', x, y, f.n, pay); f.st = 0; f.n = -1; } }
  }
  function stepMode(S) {
    const m = S.m; if (m.win > -2) return; if (m.tm > 0) m.tm--;
    if (m.k === 2) { for (let i = 0; i < 2; i++) { const p = S.P[i], x = p.v >= 0 ? S.V[p.v].x : p.x, y = p.v >= 0 ? S.V[p.v].y : p.y, c = m.pts[p.sc]; if (c && (c[0] - x) * (c[0] - x) + (c[1] - y) * (c[1] - y) < (11 * M) * (11 * M)) { p.sc++; ev(S, 'cp', x, y, p.sc, i); if (p.sc >= m.pts.length) { m.win = i; ev(S, 'over', x, y, i, 0); return; } } } if (!m.tm) { m.win = S.P[0].sc === S.P[1].sc ? -1 : S.P[0].sc > S.P[1].sc ? 0 : 1; ev(S, 'over', 0, 0, m.win, 0); } }
    else if (m.k === 3) { const a = S.P[m.it], b = S.P[1 - m.it], ax = a.v >= 0 ? S.V[a.v].x : a.x, ay = a.v >= 0 ? S.V[a.v].y : a.y, bx = b.v >= 0 ? S.V[b.v].x : b.x, by = b.v >= 0 ? S.V[b.v].y : b.y; let nx = 0;
      if (m.tm < 57 * 60 && (ax - bx) * (ax - bx) + (ay - by) * (ay - by) < (2.8 * M) * (2.8 * M)) { a.sc += 2; ev(S, 'tag', bx, by, m.it, 0); nx = 1; } else if (!m.tm) { b.sc += 1; ev(S, 'ranaway', bx, by, 1 - m.it, 0); nx = 1; }
      if (nx) { m.rd++; if (m.rd >= 4) { m.win = S.P[0].sc === S.P[1].sc ? -1 : S.P[0].sc > S.P[1].sc ? 0 : 1; ev(S, 'over', 0, 0, m.win, 0); return; } m.it = 1 - m.it; m.tm = 60 * 60; for (let i = 0; i < 2; i++) { const p = S.P[i]; if (p.v >= 0) { S.V[p.v].dr = -1; S.V[p.v].sp = 0; p.v = -1; } p.st = 0; const q = i === m.it ? POI.road : POI.run; p.x = q[0]; p.y = q[1]; } } }
    else if (m.k === 4) { stepFare(S, 0); stepFare(S, 1); if (!m.tm) { m.win = S.P[0].sc === S.P[1].sc ? -1 : S.P[0].sc > S.P[1].sc ? 0 : 1; ev(S, 'over', 0, 0, m.win, 0); } }
  }
  function step(S, inp) {
    S.t++; if (S.end) return S;
    for (let i = 0; i < S.P.length; i++) stepPlayer(S, i, inp[i] | 0);
    if ((S.t & 7) === 0) {
      spawn(S, 0); spawn(S, 1); spawn(S, 2);
      for (let i = 0; i < NV; i++) { const v = S.V[i]; if (!v.on || v.keep || !(v.dr < 0 || v.dr === 2)) continue; const d2 = nearP(S, v.x, v.y)[1]; if (d2 > (240 * M) * (240 * M) || d2 > (120 * M) * (120 * M) && behind(S, v.x, v.y)) v.on = 0; }
      for (let i = NAMED; i < NN; i++) { const n = S.N[i]; if (n.on && !n.keep && n.st !== 3) { const d2 = nearP(S, n.x, n.y)[1]; if (d2 > (215 * M) * (215 * M) || d2 > (110 * M) * (110 * M) && behind(S, n.x, n.y)) n.on = 0; } if (n.on && n.k === 2 && !S.h && S.mode <= 1 && nearP(S, n.x, n.y)[1] > (60 * M) * (60 * M)) n.on = 0; }
    }
    for (let i = 0; i < NV; i++) if (S.V[i].on) stepV(S, i);
    for (let i = 0; i < NN; i++) if (S.N[i].on) stepN(S, i);
    collide(S);
    for (let i = S.fx.length - 1; i >= 0; i--) { const f = S.fx[i]; if (S.t < f[0]) continue; S.fx.splice(i, 1); ev(S, 'boom', f[1], f[2], f[3], f[4] | 0); let any = 0; const r1 = (f[4] === 1 ? 6 : 4) * M, r2 = (f[4] === 1 ? 20 : 14) * M; for (let j = NAMED; j < NN; j++) { const n = S.N[j]; if (!n.on || n.st === 3) continue; const dx = n.x - f[1], dy = n.y - f[2], d2 = dx * dx + dy * dy; if (d2 < r1 * r1) { any = 1; if (n.k === 1) shoveN(S, j, 0, 0, f[3]); else if (n.k !== 3) tumble(S, n, tr(dx / 14), tr(dy / 14), 70); } else if (d2 < r2 * r2 && !n.st && n.k !== 1) { n.st = 2; n.tm = 120; any = 1; } } if (any) heat(S, 'boom'); }
    for (let i = 0; i < S.P.length; i++) { const p = S.P[i], x = p.v >= 0 ? S.V[p.v].x : p.x, y = p.v >= 0 ? S.V[p.v].y : p.y; if ((S.t & 15) === i) for (let k = 0; k < POI.sam.length; k++) { if (S.got[k]) continue; const n = POI.sam[k]; if (abs(W.NX[n] - x) < 3 * M && abs(W.NY[n] - y) < 3 * M) { S.got[k] = 1; p.sm++; p.rs += 25; ev(S, 'samosa', x, y, i, k); if (S.pf && i === 0) { S.pf.sm.push(k); S.pf.rs = p.rs; if (S.pf.sm.length >= 20) S.pf.feats.sam = 1; } } }
      if (S.pf && i === 0 && (S.t & 31) === 0) for (const l of POI.lmk) if ((abs(l.rx - x) < 60 * M && abs(l.ry - y) < 60 * M || abs(l.x - x) < 60 * M && abs(l.y - y) < 60 * M) && S.pf.disc.indexOf(l.id) < 0) { S.pf.disc.push(l.id); p.rs += 50; S.pf.rs = p.rs; ev(S, 'disc', x, y, POI.lmk.indexOf(l), 50); }
      if (S.pf && i === 0 && p.v >= 0) { p.km = (p.km | 0) + abs(S.V[p.v].sp); if (p.km > 4096 * 100) { p.km -= 4096 * 100; S.pf.c.km++; if (S.pf.c.km >= 500) S.pf.feats.km = 1; } } }
    if (S.mode <= 1) { if (S.h > 0) police(S); if (S.job) stepJob(S); if (S.solo && S.P[0].f) stepFare(S, 0); }
    else stepMode(S);
    return S;
  }
  function enc(o) { return (o.ang & 63) | (o.mag & 3) << 6 | (clamp(o.steer | 0, -15, 15) + 16) << 8 | (o.gas ? 1 : 0) << 13 | (o.rev ? 1 : 0) << 14 | (o.drift ? 1 : 0) << 15 | (o.turbo ? 1 : 0) << 16 | (o.horn ? 1 : 0) << 17 | (o.act ? 1 : 0) << 18 | (o.jump ? 1 : 0) << 19 | (o.shove ? 1 : 0) << 20 | (o.grab ? 1 : 0) << 21 | (o.boom ? 1 : 0) << 22 | (o.reset ? 1 : 0) << 23 | (o.punch ? 1 : 0) << 24; }
  const owned = (pf, c) => c.k === 'v' ? pf.own.indexOf(c.v) >= 0 : c.k === 'e' ? pf.up.e >= c.v : c.k === 'b' ? pf.up.b >= c.v : c.k === 's' ? 0 : !!pf.has[c.id];
  const SIM = { PU, VK, J, STORY, NAMED, NV, NN, CAT, DEN, mig,
    landmarks: () => places().lmk,
    // the shelves of a shop (1 garage, 2 tailor, 5 paan shop): what is owned, what is in use, what is still locked
    catalog: (S, w) => { const pf = S.pf, p = S.P[0]; return CAT.filter(c => c.w === w).map(c => ({ id: c.id, n: c.n, c: c.c, k: c.k, own: owned(pf, c) ? 1 : 0, lock: c.need && !owned(pf, CAT.find(q => q.id === c.need)) ? 1 : 0, use: c.k === 'h' ? pf.horn === c.v : c.k === 'o' ? pf.fit === c.v : c.k === 'p' ? pf.pk === c.v : c.k === 's' ? p.pk === c.v && p.pt > 0 : 0 })); },
    buyItem: (S, id) => { const c = CAT.find(q => q.id === id), pf = S.pf, p = S.P[0]; if (!c || !pf || owned(pf, c) || c.need && !owned(pf, CAT.find(q => q.id === c.need)) || p.rs < c.c) return 0; p.rs -= c.c; pf.rs = p.rs;
      if (c.k === 'v') { pf.own.push(c.v); p.cc = 0; SIM.callVehicle(S, c.v); } else if (c.k === 'e') { pf.up.e = c.v; S.up[0] = c.v; } else if (c.k === 'b') { pf.up.b = c.v; S.up[1] = c.v; } else if (c.k === 's') { p.pk = c.v; p.pt = 5400; if (c.v === 3) p.bst = 600; } else { pf.has[c.id] = 1; SIM.useItem(S, c.id); } return 1; },
    // put on something already bought ('h0', 'o0', 'p0' are the plain ones everybody has)
    useItem: (S, id) => { const pf = S.pf, p = S.P[0], k = id[0], v = +id.slice(1); if (v && !pf.has[id]) return 0; if (k === 'h') pf.horn = p.hn = v; else if (k === 'o') pf.fit = p.of = v; else if (k === 'p') pf.pk = p.bk = v; else return 0; return 1; },
    // "Babloo, send my bike": an owned vehicle is brought to the kerb beside the player
    callVehicle: (S, k) => { const pf = S.pf, p = S.P[0]; if (!pf || pf.own.indexOf(k) < 0 || p.v >= 0 || p.cc > 0) return 0; const hw = W.near(p.x, p.y, 2), s = hw ? side(p.x, p.y, W.wid[W.EC[hw.e]] / 2 + 0.9) : [p.x, p.y, 0]; if (!free(s[0], s[1], 150)) return 0;
      for (let i = 0; i < NV; i++) { const v = S.V[i]; if (v.on && v.own && v.k === k && v.dr < 0) v.on = 0; } const vi = mkV(S, k, s[0], s[1], hw ? atan2i(hw.dy, hw.dx) : 0, 0); if (vi < 0) return 0; const v = S.V[vi]; v.keep = 1; v.own = 1; v.col = pf.col[k] == null ? 2 : pf.col[k]; p.cc = 900; ev(S, 'called', v.x, v.y, vi, k); return 1; },
    paint: S => { const p = S.P[0], v = SIM.mendable(S); if (!v) return 0; v.col = (v.col + 1) % 8; if (v.own && S.pf) S.pf.col[v.k] = v.col; if (S.h > 0 && !S.seen) { S.h = Math.max(0, S.h - 2000); ev(S, 'disguise', v.x, v.y, 0, v.col); } return 1; },
    // the vehicle the garage would work on: the one you sit in, or the one you came on if it is parked close by
    mendable: S => { const p = S.P[0]; if (p.v >= 0) return S.V[p.v]; const v = p.lv >= 0 ? S.V[p.lv] : null; return v && v.on && v.dr < 0 && abs(v.x - p.x) < 30 * M && abs(v.y - p.y) < 30 * M ? v : null; },
    savePos: S => { const p = S.P[0], pf = S.pf; if (!pf || S.job || S.h > 0 || p.st) return; if (p.v >= 0) { const v = S.V[p.v]; pf.pos = [v.x, v.y, v.a, v.k, v.col, v.hp]; } else pf.pos = [p.x, p.y, p.a, -1, 0, 0]; },
    setCalm: (S, on) => { S.calm = on ? 1 : 0; if (on) S.h = 0; }, setNight: (S, on) => { if (S.solo) S.ngt = on ? 1 : 0; }, setDen: (S, d) => { if (S.solo) S.den = clamp(d | 0, 0, 2); },
    // jump to a landmark already visited (or home), when nothing is going on
    travel: (S, id) => { const p = S.P[0], pf = S.pf; if (!pf || S.h > 0 || S.job || p.st) return 0; const l = id === 'home' ? { rx: POI.road[0], ry: POI.road[1] } : POI.lmk.find(q => q.id === id); if (!l || id !== 'home' && pf.disc.indexOf(id) < 0) return 0; const n = W.near(l.rx, l.ry, 3); if (!n) return 0; const q = p.v >= 0 ? S.V[p.v] : p; q.x = n.x; q.y = n.y; if (p.v >= 0) { q.sp = 0; q.a = q.va = atan2i(n.dy, n.dx); } ev(S, 'travel', n.x, n.y, 0, 0); return 1; },
    seen: S => S.seen, copsNear: S => { let c = 0; const q = SIM.pos(S, 0); for (const n of S.N) if (n.on && n.k === 2 && abs(n.x - q.x) < 80 * M && abs(n.y - q.y) < 80 * M) c++; for (const v of S.V) if (v.on && v.ai === 2) c++; return c; }, newGame, step, enc, target, places, startJob, endJob, red, atan2i, sin, cos, SP, HEAT, world: W,
    level: S => Math.ceil(S.h / 1000), pos: (S, i) => { const p = S.P[i]; return p.v >= 0 ? S.V[p.v] : p; },
    cancelJob: S => { if (S.job) endJob(S, 0, 'You gave up the job.'); }, nextStory: S => { if (!S.pf) return 0; for (let i = 1; i <= STORY; i++) if (!S.pf.done[i]) return i; return 0; },
    buy: (S, cost) => { const p = S.P[0]; if (p.rs < cost) return 0; p.rs -= cost; S.pf.rs = p.rs; return 1; }, repair: S => { const v = SIM.mendable(S); if (v) v.hp = 100; }, refill: S => { S.P[0].bm = 6; },
    unstick: (S, pi) => toRoad(S, pi) };
  if (node) module.exports = SIM; else root.KKSim = SIM;
})(typeof self !== 'undefined' ? self : this);
