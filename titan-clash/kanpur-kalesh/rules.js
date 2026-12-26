/* Kanpur Kalesh: one tick of the town. Whole numbers only. step(S, [input0, input1]) moves everything on by 1/60 s.
   input bits: 0-5 direction (64 ways), 6-7 walk/run, 8-11 steering + 8, 12 gas, 13 brake, 14 jump, 15 shove or horn, 16 drift, 17 turbo, 18 slow motion,
   19-20 action count, 21-22 grab/throw count, 23-24 phatakha count (counts, not pulses: a press is seen even if a frame is lost). */
(function () {
  'use strict';
  const G = typeof module !== 'undefined' && module.exports ? require('./sim.js') : window.MM;
  const { N, P, T, V1, NV, NP, NJ, SIN, COS, atan2i, dist, tileOf, mid, ROAD, BLD, WATER, FIELD, PK, PR, PSOLID, VT, HEAT, level, F, JOBS, field, los, typeAt, tidx, farTile, spawnV, spawnP, seat, nextFare, rnd } = G;
  const { DX, DY, adiff, solidT, freeV, freeP, freeJ, PPTS, inMap } = G._int;
  const M_ = () => G.map;
  const abs = v => v < 0 ? -v : v, tr = v => v < 0 ? Math.ceil(v) : Math.floor(v);
  const HN = [0, 0];
  const ev = (S, t, i, o) => { const e = { t, i: i | 0 }; if (o) Object.assign(e, o); S.ev.push(e); };

  /* push a round thing out of the walls; true when it touched one (HN holds the way out, length 1024) */
  function hitTiles(e, r) {
    let hit = false; const tx = tileOf(e.x), ty = tileOf(e.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const ax = tx + dx, ay = ty + dy; if (!solidT(ax, ay)) continue;
      const x0 = ax * T, y0 = ay * T, cx = e.x < x0 ? x0 : e.x > x0 + T ? x0 + T : e.x, cy = e.y < y0 ? y0 : e.y > y0 + T ? y0 + T : e.y, ddx = e.x - cx, ddy = e.y - cy, d2 = ddx * ddx + ddy * ddy;
      if (d2 >= r * r) continue;
      if (d2 === 0) {
        const l = e.x - x0, rr = x0 + T - e.x, u = e.y - y0, dn = y0 + T - e.y, m = Math.min(l, rr, u, dn);
        if (m === l && !solidT(ax - 1, ay)) { e.x = x0 - r; HN[0] = -1024; HN[1] = 0; } else if (m === rr && !solidT(ax + 1, ay)) { e.x = x0 + T + r; HN[0] = 1024; HN[1] = 0; }
        else if (u <= dn && !solidT(ax, ay - 1)) { e.y = y0 - r; HN[0] = 0; HN[1] = -1024; } else if (!solidT(ax, ay + 1)) { e.y = y0 + T + r; HN[0] = 0; HN[1] = 1024; }
        else if (!solidT(ax - 1, ay)) { e.x = x0 - r; HN[0] = -1024; HN[1] = 0; } else { e.x = x0 + T + r; HN[0] = 1024; HN[1] = 0; }
      } else { const d = dist(ddx, ddy) || 1, push = r - d + 1; e.x += tr(ddx * push / d); e.y += tr(ddy * push / d); HN[0] = tr(ddx * 1024 / d); HN[1] = tr(ddy * 1024 / d); }
      hit = true;
    }
    return hit;
  }
  function axisOf(M) { if (M.ax) return M.ax; const ax = M.ax = new Uint8Array(N * N); for (const i of M.roads) { const x = i % N, y = (i / N) | 0, r = (dx, dy) => inMap(x + dx, y + dy) && M.t[(y + dy) * N + x + dx] === ROAD; const h = r(1, 0) && r(-1, 0), v = r(0, 1) && r(0, -1); ax[i] = h && !v ? 1 : v && !h ? 2 : 0; } return ax; }

  /* ---------- heat ---------- */
  function addHeat(S, pi, n) {
    if (S.mode >= 2 || pi < 0 || pi >= S.np) return; const p = S.p[pi], l0 = level(p.heat);
    p.heat = Math.min(300, p.heat + (p.seen ? n : Math.floor((n + 2) / 3))); const l1 = level(p.heat);
    if (l1 > l0) ev(S, 'heat', pi, { n: l1 });
  }
  function coolOff(S, pi) { const p = S.p[pi]; p.heat = 0; p.hide = 0; p.ck = 0; for (const q of S.q) if (q.k === 1 && q.tg === pi) q.tg = -1; for (const v of S.v) if (v.k >= 0 && v.dr === 3 && v.tg === pi) v.tg = -1; }
  function bust(S, pi) {
    const p = S.p[pi], M = M_(), fine = Math.min(p.cash, 20 * level(p.heat)); p.cash -= fine; drop(S, pi);
    if (p.v >= 0) { S.v[p.v].dr = -1; p.v = -1; }
    const c = M.poi.chowki; p.x = mid(c % N) + (pi ? 1800 : -1800); p.y = mid((c / N) | 0) + 2600; p.z = 0; p.vx = p.vy = p.vz = 0; p.st = 2; p.tm = 150; p.ox = p.x; p.oy = p.y;
    coolOff(S, pi); ev(S, 'bust', pi, { n: fine });
    if (S.m.k && !S.m.res && pi === 0) failJob(S, 4);
  }

  /* ---------- flying through the air (people and players share this) ---------- */
  function launch(e, vx, vy, vz, by) { e.st = 1; e.vx = vx; e.vy = vy; e.vz = vz; e.tm = 55; e.lx = e.x; e.ly = e.y; if (by != null && 'by' in e) e.by = by; if (e.z <= 0) e.z = 1; }
  /* true once the body has come to rest and lain there a moment */
  function tumble(e) {
    if (e.z > 0 || e.vx || e.vy) {
      e.x += e.vx; e.y += e.vy; e.z += e.vz; e.vz -= 3;
      if (hitTiles(e, 300)) { e.vx = -(e.vx >> 1); e.vy = -(e.vy >> 1); }
      if (e.z <= 0) { e.z = 0; if (e.vz < -36) { e.vz = tr(-e.vz / 3); e.z = 1; e.vx = tr(e.vx * 3 / 4); e.vy = tr(e.vy * 3 / 4); } else { e.vz = 0; e.vx = tr(e.vx * 5 / 8); e.vy = tr(e.vy * 5 / 8); if (abs(e.vx) + abs(e.vy) < 10) { e.vx = e.vy = 0; } } }
      return false;
    }
    return --e.tm <= 0;
  }
  function drop(S, pi) { const p = S.p[pi]; if (p.ca === 1) { const q = S.q[p.ci]; if (q.k >= 0 && q.st === 4) { q.st = 2; q.tm = 40; q.z = 0; } } p.ca = 0; }

  /* ---------- things standing about ---------- */
  function scatter(S, n, pi) {
    const M = M_(), pr = M.props[n], k = pr.k; if (S.pr[n] || PSOLID[k] || k === PK.ramp) return;
    S.pr[n] = S.t || 1; ev(S, 'scat', n, { k, by: pi });
    if (pi >= 0) { if (k === PK.stall || k === PK.cart) addHeat(S, pi, 8); else if (k !== PK.cutout && k !== PK.cone) addHeat(S, pi, 2); }
    const m = S.m; if (m.k === 4 && !m.res && pi === 0) { m.c2 = Math.min(5, (m.c > 0 ? m.c2 : 0) + 1); m.c = 120; m.sc += PPTS[k] * m.c2; }
  }
  /* hits against stalls, trees and ramps for something rolling or flying low; e has x, y; r is its radius */
  function nearProps(S, e, r, fn) {
    const M = M_(), tx = tileOf(e.x), ty = tileOf(e.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ax = tx + dx, ay = ty + dy; if (!inMap(ax, ay)) continue; const L = M.pt[ay * N + ax]; if (!L) continue; for (const n of L) { if (S.pr[n]) continue; const pr = M.props[n], ddx = e.x - pr.x, ddy = e.y - pr.y, rr = r + PR[pr.k]; if (abs(ddx) < rr + 1600 && abs(ddy) < rr + 1600) fn(n, pr, ddx, ddy, rr); } }
  }

  /* ---------- driving ---------- */
  function drive(S, v, steer, gas, brake, drift, turbo, up) {
    const t = VT[v.k], a = v.a >> 4, c = COS[a], s = SIN[a];
    let f = (v.vx * c + v.vy * s) >> 10, l = (-v.vx * s + v.vy * c) >> 10;
    if (v.z <= 0) {
      let max = t.max, acc = t.acc; if (up) { max += Math.floor(max * up * 6 / 100); acc += up * 2; }
      if (v.hp <= 0) max = Math.floor(max * 3 / 10); if (turbo) { max = Math.floor(max * 14 / 10); acc = acc * 2; }
      const tt = typeAt(v.x, v.y); if (tt === FIELD) max = Math.floor(max * 7 / 10);
      if (gas && f < max) f += acc;
      if (brake) { if (f > 60) f -= acc * 2 + 12; else if (f > -Math.floor(t.max / 3)) f -= Math.floor(acc * 2 / 3) + 2; }
      f -= tr(f / 128) + (f > 2 ? 2 : f < -2 ? -2 : 0);
      if (!gas && !brake && abs(f) < 6) f = 0;
      if (f > max) f -= ((f - max) >> 3) + 1;
      const sp = abs(f); let da = tr(steer * t.turn * (sp > 1000 ? 1000 : sp) / 1000);
      if (drift) da = tr(da * 3 / 2); if (sp > 3200) da = tr(da * 3 / 4); if (f < 0) da = -da;
      v.a = (v.a + da) & 16383;
      const g = drift ? 244 : 150; l = l < 0 ? -((-l * g) >> 8) : (l * g) >> 8;
    }
    v.vx = tr((f * c - l * s) / 1024); v.vy = tr((f * s + l * c) / 1024); v.st = steer; v.fw = f; v.lt = l;
  }
  function bounce(v, e) { const vn = tr((v.vx * HN[0] + v.vy * HN[1]) / 1024); if (vn >= 0) return 0; const k = tr(vn * (100 + e) / 100); v.vx -= tr(HN[0] * k / 1024); v.vy -= tr(HN[1] * k / 1024); return -vn; }
  function dent(S, vi, hit, pi) {
    const v = S.v[vi]; if (hit < 700) return; const was = v.hp; v.hp = Math.max(0, v.hp - Math.min(30, Math.floor(hit / 260)));
    if (was > 0 && v.hp <= 0) ev(S, 'smoke', vi);
    if (pi >= 0) { const p = S.p[pi]; if (p.fs === 2) p.fc = Math.max(0, p.fc - 12); if (p.dr > 0) { p.dr = 0; p.dm = 0; ev(S, 'driftx', pi); } }
  }

  function control(S, pi, inp) {
    const p = S.p[pi], M = M_(), act = (inp >> 19) & 3, grab = (inp >> 21) & 3, crk = (inp >> 23) & 3;
    let doAct = act !== p.la, doGrab = grab !== p.lg, doCrk = crk !== p.lc; p.la = act; p.lg = grab; p.lc = crk;
    const frozen = S.vs && (S.vs.go > 0 || S.vs.res || (S.vs.k === 3 && S.vs.hs > 0 && S.vs.it === pi));
    if (frozen) { inp = 0; doAct = doGrab = doCrk = false; }
    if (p.pc > 0) p.pc--; if (p.kd > 0) p.kd--;
    p.sm = 0; if ((inp >> 18) & 1 && p.slo > 1 && S.np === 1) { p.slo -= 2; p.sm = 1; } else if (p.slo < 300 && !(S.t % 3)) p.slo++;
    p.mv = 0;
    if (p.st === 2) { if (--p.tm <= 0) p.st = 0; return; }
    if (p.st === 3) { if (--p.tm <= 0) p.st = 0; return; }
    if (p.st === 1) { if (tumble(p)) { p.st = 3; p.tm = 22; const d = dist(p.x - p.lx, p.y - p.ly); if (d > 3000) ev(S, 'pland', pi, { n: Math.floor(d / P) }); } if (typeAt(p.x, p.y) === WATER && p.z < 300) dip(S, pi); return; }
    if (p.v >= 0) {
      const v = S.v[p.v], steer = ((inp >> 8) & 15) - 8, gas = (inp >> 12) & 1, brake = (inp >> 13) & 1, drift = (inp >> 16) & 1; let turbo = (inp >> 17) & 1;
      if (turbo && p.bst > 2 && v.z <= 0) p.bst -= 2; else { turbo = 0; if (p.bst < 300 && !(S.t & 1)) p.bst++; }
      if (v.stun > 0) v.stun--;
      drive(S, v, steer < -7 ? -7 : steer, gas, brake, drift, turbo, p.up);
      v.tb = turbo; v.df = drift;
      if ((inp >> 15) & 1) { if (!v.horn) ev(S, 'horn', p.v, { k: v.k }); v.horn = 12; }
      // drifting: sideways speed with forward speed earns points; the chain grows the longer the slide is held
      const f = abs(v.fw), l = abs(v.lt);
      if (v.z <= 0 && l > 420 && f > 1300) { p.dm++; p.dq = 0; p.dr += (l >> 7) * (1 + Math.min(4, Math.floor(p.dm / 80))); }
      else if (p.dr > 0 && ++p.dq > 36) { const n = Math.floor(p.dr / 10); if (n > 0) { ev(S, 'drift', pi, { n }); p.sc += n; if (S.m.k === 3 && !S.m.res && pi === 0) S.m.sc += n; } p.dr = 0; p.dm = 0; p.dq = 0; }
      if (doAct) {
        const sp = dist(v.vx, v.vy), a = v.a >> 4, r = VT[v.k].r + 700; p.v = -1; v.dr = -1; v.tb = 0; v.df = 0;
        let ex = v.x + ((SIN[a] * r) >> 10), ey = v.y - ((COS[a] * r) >> 10);
        if (solidT(tileOf(ex), tileOf(ey))) { ex = v.x - ((SIN[a] * r) >> 10); ey = v.y + ((COS[a] * r) >> 10); if (solidT(tileOf(ex), tileOf(ey))) { ex = v.x; ey = v.y; } }
        p.x = ex; p.y = ey; p.a = a; p.z = v.z;
        if (sp > 5 * V1 / 2) { launch(p, tr(v.vx / 24), tr(v.vy / 24), 48); ev(S, 'bail', pi, { n: Math.floor(sp / V1) }); } else ev(S, 'exit', pi);
      }
      return;
    }
    /* on foot */
    const mag = (inp >> 6) & 3, dir = inp & 63;
    if (mag) { const sp = mag === 1 ? 36 : p.ca ? 70 : 104; p.a = dir * 16; p.x += tr(COS[p.a] * sp / 1024); p.y += tr(SIN[p.a] * sp / 1024); p.mv = mag; }
    if ((inp >> 14) & 1 && p.z <= 0) { p.vz = 78; p.z = 1; ev(S, 'jump', pi); }
    if (p.z > 0) { p.z += p.vz; p.vz -= 3; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
    hitTiles(p, 350);
    nearProps(S, p, 330, (n, pr, ddx, ddy, rr) => { if (pr.k === PK.ramp || p.z > 1400) return; const d = dist(ddx, ddy); if (d < rr && d > 0) { p.x += tr(ddx * (rr - d) / d); p.y += tr(ddy * (rr - d) / d); } });
    for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0) continue; const ddx = p.x - v.x, ddy = p.y - v.y, rr = VT[v.k].r + 300; if (abs(ddx) < rr && abs(ddy) < rr) { const d = dist(ddx, ddy) || 1; if (d < rr && p.z < 900) { p.x += tr(ddx * (rr - d) / d); p.y += tr(ddy * (rr - d) / d); } } }
    const tt = typeAt(p.x, p.y);
    if (tt === WATER && p.z < 300) { dip(S, pi); return; }
    if (!(S.t % 30) && tt !== WATER && p.z <= 0) { p.ox = p.x; p.oy = p.y; }
    const fx = p.x + ((COS[p.a] * 1100) >> 10), fy = p.y + ((SIN[p.a] * 1100) >> 10);
    if ((inp >> 15) & 1 && !p.pc && !p.ca) {            // a shove
      p.pc = 24; let hit = 0;
      for (let i = 0; i < NP && !hit; i++) { const q = S.q[i]; if (q.k < 0 || q.st === 1 || q.st === 4) continue; if (dist(q.x - fx, q.y - fy) > 1300) continue; hit = 1;
        if (q.k === 2) { launch(p, -((COS[p.a] * 70) >> 10), -((SIN[p.a] * 70) >> 10), 44); ev(S, 'moo', i, { big: 1 }); }
        else { launch(q, (COS[p.a] * 110) >> 10, (SIN[p.a] * 110) >> 10, 46, pi); addHeat(S, pi, q.k === 1 ? 45 : 12); ev(S, 'hit', i, { by: pi, k: q.k }); } }
      for (let i = 0; i < S.np && !hit; i++) { const o = S.p[i]; if (i === pi || o.v >= 0 || o.st) continue; if (dist(o.x - fx, o.y - fy) < 1300) { hit = 1; launch(o, (COS[p.a] * 100) >> 10, (SIN[p.a] * 100) >> 10, 44); drop(S, i); ev(S, 'ouch', i, { by: pi }); } }
      nearProps(S, { x: fx, y: fy }, 600, (n, pr, ddx, ddy, rr) => { if (dist(ddx, ddy) < rr) { scatter(S, n, pi); hit = 1; } });
      ev(S, 'punch', pi, { big: hit });
    }
    if (doGrab) {
      if (p.ca === 1) { const q = S.q[p.ci]; p.ca = 0; if (q.k >= 0 && q.st === 4) { q.x = fx; q.y = fy; q.z = 1500; launch(q, (COS[p.a] * 170) >> 10, (SIN[p.a] * 170) >> 10, 62, pi); addHeat(S, pi, 12); ev(S, 'throw', pi, { k: 0 }); } }
      else if (p.ca) { for (const j of S.j) if (!j.k) { Object.assign(j, { k: p.ca === 3 ? 2 : 1, x: fx, y: fy, z: 1500, vx: (COS[p.a] * 190) >> 10, vy: (SIN[p.a] * 190) >> 10, vz: 44, tm: 0, o: pi }); break; } ev(S, 'throw', pi, { k: p.ca }); p.ca = 0; }
      else {
        let bi = -1, bd = 1700;
        for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k !== 0 && q.k !== 3 && q.k !== 8) continue; if (q.st === 1 || q.st === 4) continue; const d = dist(q.x - fx, q.y - fy); if (d < bd) { bd = d; bi = i; } }
        if (bi >= 0) { const q = S.q[bi]; q.st = 4; q.tg = pi; p.ca = 1; p.ci = bi; ev(S, 'grab', pi, { k: 0 }); }
        else { let bn = -1; bd = 1900; nearProps(S, { x: fx, y: fy }, 0, (n, pr, ddx, ddy) => { if (pr.k !== PK.crate && pr.k !== PK.matka && pr.k !== PK.cone && pr.k !== PK.bin) return; const d = dist(ddx, ddy); if (d < bd) { bd = d; bn = n; } }); if (bn >= 0) { S.pr[bn] = S.t; p.ca = M.props[bn].k === PK.matka ? 3 : 2; ev(S, 'grab', pi, { k: p.ca, n: bn }); } }
      }
    }
    if (doCrk && !p.kd && (p.crk > 0 || S.mode >= 2)) { for (const j of S.j) if (!j.k) { if (S.mode < 2) p.crk--; p.kd = 50; Object.assign(j, { k: 3, x: fx, y: fy, z: 1300, vx: (COS[p.a] * 150) >> 10, vy: (SIN[p.a] * 150) >> 10, vz: 58, tm: 0, o: pi }); ev(S, 'crk', pi); break; } }
    if (doAct) {
      // a samosa for the constable, a ride, or a snack: whichever is nearest to hand
      if (p.heat > 0) { for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k === 1 && q.st === 0 && dist(q.x - p.x, q.y - p.y) < 3600) { if (p.snack > 0 && level(p.heat) <= 2) { p.snack--; coolOff(S, pi); ev(S, 'bribe', pi); } else ev(S, 'nobribe', pi, { n: p.snack }); return; } } }
      let bi = -1, bd = 1e9; for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0 || v.z > 0) continue; const d = dist(v.x - p.x, v.y - p.y) - VT[v.k].r; if (d < 1900 && d < bd) { bd = d; bi = i; } }
      if (bi >= 0) {
        const v = S.v[bi]; if (v.dr === 3 || v.dr === 4 || (v.dr >= 0 && v.dr < 2)) { ev(S, 'locked', pi); return; }
        const had = v.dr === 2; drop(S, pi);
        if (had) { const a = v.a >> 4, qi = spawnP(S, 8, v.x - ((SIN[a] * 1900) >> 10), v.y + ((COS[a] * 1900) >> 10), 0); if (qi >= 0) { const q = S.q[qi]; q.st = 2; q.tm = 100; hitTiles(q, 300); } addHeat(S, pi, 10); }
        seat(S, pi, bi); p.z = 0; ev(S, 'borrow', pi, { big: had ? 1 : 0, k: v.k }); return;
      }
      for (const s of M.vend) if (dist(s.x - p.x, s.y - p.y) < 4200) { if (p.cash >= 10 && p.snack < 9) { p.cash -= 10; p.snack++; ev(S, 'snack', pi, { n: p.snack }); } else ev(S, 'broke', pi); return; }
    }
  }
  function dip(S, pi) { const p = S.p[pi]; drop(S, pi); ev(S, 'dip', pi, { x: p.x, y: p.y }); p.x = p.ox; p.y = p.oy; p.z = 0; p.vx = p.vy = p.vz = 0; p.st = 3; p.tm = 50; }

  /* ---------- everything on wheels ---------- */
  function nextHop(S, e, mode, f) {      // choose the next tile for something following the roads. mode 0 wander, 1 towards (smallest f), 2 away (largest f)
    const M = M_(), i0 = e.ty * N + e.tx; let best = -1, bv = 0, n = 0; const opt = [];
    for (let d = 0; d < 4; d++) { const x = e.tx + DX[d], y = e.ty + DY[d]; if (!inMap(x, y) || M.t[y * N + x] !== ROAD) continue; const back = d === ((e.d + 2) & 3);
      if (mode === 0) { if (!back) opt.push(d); n++; }
      else { const fv = f[y * N + x]; if (fv < 0) continue; const sc = mode === 1 ? -fv * 4 - (back ? 1 : 0) : fv * 4 - (back ? 9 : 0); if (best < 0 || sc > bv) { best = d; bv = sc; } } }
    if (mode === 0) { if (!opt.length) best = n ? (e.d + 2) & 3 : -1; else if (opt.includes(e.d) && rnd(S, 100) < 62) best = e.d; else best = opt[rnd(S, opt.length)]; }
    if (best < 0) { const j = M.near[i0]; if (j !== i0) { e.tx = j % N; e.ty = (j / N) | 0; } return; }
    if (mode === 1 && f[i0] === 0) return;
    e.d = best; e.tx += DX[best]; e.ty += DY[best];
  }
  function aiDrive(S, vi) {
    const v = S.v[vi], M = M_(), t = VT[v.k];
    if (v.stun > 0) { v.stun--; drive(S, v, 0, 0, 1, 0, 0, 0); return; }
    const cx = tileOf(v.x), cy = tileOf(v.y);
    let px, py, ts = v.sp || 7 * V1, direct = false;
    if (v.dr === 3 && v.tg >= 0) { const p = S.p[v.tg], d = dist(p.x - v.x, p.y - v.y); if (d < 26 * P && los(v.x, v.y, p.x, p.y)) { direct = true; px = p.x; py = p.y; } ts = 16 * V1; if (cx === v.tx && cy === v.ty) nextHop(S, v, 1, field(tidx(p.x, p.y))); }
    else if (v.dr === 4) { if (cx === v.tx && cy === v.ty) nextHop(S, v, 1, field(v.g)); }
    else if (cx === v.tx && cy === v.ty) nextHop(S, v, 0, null);
    if (!direct) { px = mid(v.tx) + DY[v.d] * 2000; py = mid(v.ty) - DX[v.d] * 2000; }
    const want = atan2i(py - v.y, px - v.x), df = adiff(want, v.a >> 4); let steer = tr(df / 10); steer = steer > 7 ? 7 : steer < -7 ? -7 : steer;
    if (abs(df) > 90) ts = Math.floor(ts / 2);
    if (v.dr === 2) {
      // a red lamp ahead, or someone in the way
      const ti = v.ty * N + v.tx;
      if (M.sig[ti] && !(cx === v.tx && cy === v.ty) && (((Math.floor(S.t / 420) + v.tx + v.ty) & 1) !== (v.d & 1))) { const d = dist(mid(v.tx) - v.x, mid(v.ty) - v.y); if (d < 10 * P && d > 6 * P) ts = 0; }
      const a = v.a >> 4; let block = false;
      for (let k = 0; k < 2 && !block; k++) {
        const lx = v.x + ((COS[a] * (3600 + k * 3000)) >> 10), ly = v.y + ((SIN[a] * (3600 + k * 3000)) >> 10);
        for (let i = 0; i < S.np; i++) { const p = S.p[i]; if (p.v !== vi && abs(p.x - lx) < 2000 && abs(p.y - ly) < 2000) block = true; }
        for (let i = 0; i < NP && !block; i++) { const q = S.q[i]; if (q.k < 0 || q.st === 1) continue; const rr = q.k === 2 ? 1400 : 1700; if (abs(q.x - lx) < rr && abs(q.y - ly) < rr) block = true; }
        for (let i = 0; i < NV && !block; i++) { const o = S.v[i]; if (i === vi || o.k < 0) continue; if (abs(o.x - lx) < 2100 && abs(o.y - ly) < 2100) block = true; }
      }
      if (block) { ts = 0; v.wt++; if (v.wt % 150 === 100) { v.horn = 14; ev(S, 'horn', vi, { k: v.k }); } if (v.wt > 420) { v.wt = 0; v.d = (v.d + 2) & 3; v.tx = cx + DX[v.d]; v.ty = cy + DY[v.d]; if (!inMap(v.tx, v.ty) || M.t[v.ty * N + v.tx] !== ROAD) { v.tx = cx; v.ty = cy; } } } else if (v.wt > 0) v.wt--;
    }
    const f = (v.vx * COS[v.a >> 4] + v.vy * SIN[v.a >> 4]) >> 10;
    drive(S, v, steer, f < ts ? 1 : 0, f > ts + 250 ? 1 : 0, 0, 0, 0);
    if (v.dr >= 3) { v.wt = abs(f) < 200 ? v.wt + 1 : 0; if (v.wt > 90) { v.wt = 0; v.vx = -((COS[v.a >> 4] * 900) >> 10); v.vy = -((SIN[v.a >> 4] * 900) >> 10); v.a = (v.a + 2048) & 16383; } }   // wedged against a wall: back off and swing round
  }
  function vehicles(S) {
    const M = M_();
    for (let i = 0; i < NV; i++) {
      const v = S.v[i]; if (v.k < 0) continue; const t = VT[v.k];
      if (v.horn > 0) v.horn--;
      if (v.dr >= 2) aiDrive(S, i); else if (v.dr < 0) drive(S, v, 0, 0, dist(v.vx, v.vy) > 300 ? 0 : 1, 0, 0, 0);
      const pi = v.dr >= 0 && v.dr < 2 ? v.dr : -1;
      v.x += tr(v.vx / 16); v.y += tr(v.vy / 16);
      if (v.z > 0) { v.z += v.vz; v.vz -= 3; if (v.z <= 0) { v.z = 0; v.vz = 0; ev(S, 'vland', i, { by: pi }); } }
      if (hitTiles(v, t.r)) { const hit = bounce(v, 30); if (hit > 500) { ev(S, 'crash', i, { big: hit > 2400 ? 1 : 0, by: pi }); dent(S, i, hit, pi); } }
      if (v.z < 700) nearProps(S, v, t.r, (n, pr, ddx, ddy, rr) => {
        const d = dist(ddx, ddy); if (d >= rr) return;
        if (pr.k === PK.ramp) { if (pi >= 0 && v.z <= 0 && d < 1900) { const sp = (v.vx * COS[pr.a] + v.vy * SIN[pr.a]) >> 10; if (sp > 1500) { v.vz = 58 + (sp >> 6); v.z = 1; ev(S, 'ramp', i, { by: pi }); } } return; }
        if (PSOLID[pr.k]) { if (d > 0) { v.x += tr(ddx * (rr - d) / d); v.y += tr(ddy * (rr - d) / d); HN[0] = tr(ddx * 1024 / d); HN[1] = tr(ddy * 1024 / d); const hit = bounce(v, 30); if (hit > 500) { ev(S, 'crash', i, { big: hit > 2400 ? 1 : 0, by: pi }); dent(S, i, hit, pi); } } return; }
        if (dist(v.vx, v.vy) > 350) { scatter(S, n, pi); v.vx = tr(v.vx * 15 / 16); v.vy = tr(v.vy * 15 / 16); }
      });
      if (typeAt(v.x, v.y) === WATER && v.z < 300) {         // into the river: fished out, a bit worse for wear
        ev(S, 'dip', pi < 0 ? 9 : pi, { x: v.x, y: v.y, veh: 1 });
        if (pi >= 0) { const p = S.p[pi]; v.x = p.ox; v.y = p.oy; v.vx = v.vy = 0; v.z = 0; v.vz = 0; v.hp = Math.max(0, v.hp - 10); } else if (v.keep) { const j = M.near[tidx(v.x, v.y)]; v.x = mid(j % N); v.y = mid((j / N) | 0); v.vx = v.vy = 0; } else { v.k = -1; continue; }
      }
      if (pi >= 0) {
        const p = S.p[pi]; p.x = v.x; p.y = v.y; p.z = v.z; p.a = v.a >> 4;
        if (v.z > 0) p.air++; else { if (p.air > 30) ev(S, 'air', pi, { n: p.air }); p.air = 0; }
        const ti = tidx(v.x, v.y), tt = M.t[ti];
        if (!(S.t % 30) && tt !== WATER && v.z <= 0) { p.ox = v.x; p.oy = v.y; }
        if (S.mode < 2) {
          const sp = dist(v.vx, v.vy);
          if (ti !== p.rl) { if (M.sig[ti] && sp > 3 * V1) { const ax = abs(v.vx) > abs(v.vy) ? 0 : 1; if (((Math.floor(S.t / 420) + (ti % N) + ((ti / N) | 0)) & 1) !== ax) { addHeat(S, pi, 9); ev(S, 'red', pi); } } p.rl = ti; }
          const ax = axisOf(M)[ti];
          if (ax && sp > 4 * V1) { const wrong = ax === 1 ? (v.vx > 0 ? v.y - mid(tileOf(v.y)) > 900 : mid(tileOf(v.y)) - v.y > 900) : (v.vy > 0 ? mid(tileOf(v.x)) - v.x > 900 : v.x - mid(tileOf(v.x)) > 900); if (wrong) { if (++p.wr >= 200) { p.wr = 0; addHeat(S, pi, 6); ev(S, 'wrong', pi); } } else if (p.wr > 0) p.wr--; }
          if (ti === M.gz && v.z <= 0) { if (p.heat > 0 && !p.seen && p.cash >= 30) { p.cash -= 30; v.pn = (v.pn + 1 + rnd(S, 4)) % 6; v.hp = 100; coolOff(S, pi); ev(S, 'paint', pi); } else if (v.hp < 100 && p.heat === 0 && p.cash >= 20) { p.cash -= 20; v.hp = 100; ev(S, 'fix', pi); } }
        }
      }
    }
    // vehicles against each other
    for (let i = 0; i < NV; i++) { const a = S.v[i]; if (a.k < 0) continue; for (let j = i + 1; j < NV; j++) { const b = S.v[j]; if (b.k < 0) continue;
      const ddx = b.x - a.x, ddy = b.y - a.y, rr = VT[a.k].r + VT[b.k].r; if (abs(ddx) >= rr || abs(ddy) >= rr || abs(a.z - b.z) > 900) continue; const d = dist(ddx, ddy) || 1; if (d >= rr) continue;
      const ma = VT[a.k].mass, mb = VT[b.k].mass, nx = tr(ddx * 1024 / d), ny = tr(ddy * 1024 / d), push = rr - d + 1;
      a.x -= tr(nx * push * mb / (ma + mb) / 1024); a.y -= tr(ny * push * mb / (ma + mb) / 1024); b.x += tr(nx * push * ma / (ma + mb) / 1024); b.y += tr(ny * push * ma / (ma + mb) / 1024);
      const rv = tr(((b.vx - a.vx) * nx + (b.vy - a.vy) * ny) / 1024); if (rv >= 0) continue;
      const k = tr(rv * 14 / 10), ka = tr(k * mb / (ma + mb)), kb = tr(k * ma / (ma + mb));
      a.vx += tr(nx * ka / 1024); a.vy += tr(ny * ka / 1024); b.vx -= tr(nx * kb / 1024); b.vy -= tr(ny * kb / 1024);
      const hit = -rv, pa = a.dr >= 0 && a.dr < 2 ? a.dr : -1, pb = b.dr >= 0 && b.dr < 2 ? b.dr : -1;
      if (hit > 450) {
        ev(S, 'bump', i, { j, big: hit > 2200 ? 1 : 0, by: pa >= 0 ? pa : pb }); dent(S, i, hit, pa); dent(S, j, hit, pb);
        if (a.dr === 2) a.stun = 80; if (b.dr === 2) b.stun = 80;
        if (pa >= 0 && pb < 0 && b.dr !== 3 && b.dr !== 4) addHeat(S, pa, b.dr === 2 ? 12 : 5); if (pb >= 0 && pa < 0 && a.dr !== 3 && a.dr !== 4) addHeat(S, pb, a.dr === 2 ? 12 : 5);
        const m = S.m; if (m.k === 6 && !m.res && hit > 1100 && !m.c && (i === m.v || j === m.v) && (pa === 0 || pb === 0)) { m.n++; m.c = 50; S.v[m.v].stun = 40; ev(S, 'ram', 0, { n: m.n }); }
      }
    } }
    // vehicles against people, animals and players on foot
    for (let i = 0; i < NV; i++) {
      const v = S.v[i]; if (v.k < 0 || v.z > 700) continue; const t = VT[v.k], sp = dist(v.vx, v.vy), pi = v.dr >= 0 && v.dr < 2 ? v.dr : -1;
      for (let j = 0; j < NP; j++) {
        const q = S.q[j]; if (q.k < 0 || q.st === 1 || q.st === 4) continue; const rr = t.r + (q.k === 2 ? 700 : 300), ddx = q.x - v.x, ddy = q.y - v.y; if (abs(ddx) >= rr || abs(ddy) >= rr) continue; const d = dist(ddx, ddy) || 1; if (d >= rr) continue;
        if (q.k === 2) { v.x -= tr(ddx * (rr - d) / d); v.y -= tr(ddy * (rr - d) / d); HN[0] = -tr(ddx * 1024 / d); HN[1] = -tr(ddy * 1024 / d); const hit = bounce(v, 20); if (hit > 400) { ev(S, 'moo', j, { big: 0 }); dent(S, i, hit, pi); } continue; }
        if (pi >= 0 && sp > 450) { launch(q, tr(v.vx * 5 / 64) + tr(ddx * 30 / d), tr(v.vy * 5 / 64) + tr(ddy * 30 / d), Math.min(112, 40 + (sp >> 6)), pi); addHeat(S, pi, q.k === 1 ? 40 : 14); ev(S, 'hit', j, { by: pi, k: q.k }); v.vx = tr(v.vx * 15 / 16); v.vy = tr(v.vy * 15 / 16); }
        else { q.x += tr(ddx * (rr - d) / d); q.y += tr(ddy * (rr - d) / d); }
      }
      for (let j = 0; j < S.np; j++) {
        const p = S.p[j]; if (p.v >= 0 || p.st === 1 || p.st === 2 || p.z > 900) continue; const rr = t.r + 300, ddx = p.x - v.x, ddy = p.y - v.y; if (abs(ddx) >= rr || abs(ddy) >= rr) continue; const d = dist(ddx, ddy) || 1; if (d >= rr) continue;
        if (sp > 700 && pi !== j) { launch(p, tr(v.vx * 4 / 64) + tr(ddx * 30 / d), tr(v.vy * 4 / 64) + tr(ddy * 30 / d), Math.min(90, 36 + (sp >> 6))); drop(S, j); ev(S, 'ouch', j, { by: pi }); }
      }
    }
  }

  /* ---------- people and animals ---------- */
  function walkTo(q, px, py, sp, r) { const a = atan2i(py - q.y, px - q.x); q.a = a; q.x += tr(COS[a] * sp / 1024); q.y += tr(SIN[a] * sp / 1024); if (r) hitTiles(q, r); }
  function hop(S, q, sp, mode, f) {
    const px = mid(q.tx) + DY[q.d] * 3600 * q.s, py = mid(q.ty) - DX[q.d] * 3600 * q.s;
    if (abs(px - q.x) + abs(py - q.y) < 1100) { nextHop(S, q, mode, f); return; }
    walkTo(q, px, py, sp, 0);
  }
  function people(S) {
    const M = M_();
    for (let i = 0; i < NP; i++) {
      const q = S.q[i]; if (q.k < 0) continue;
      if (q.st === 1) {
        if (tumble(q)) { q.st = 2; q.tm = q.k === 4 || q.k === 5 ? 20 : 55; const d = dist(q.x - q.lx, q.y - q.ly); ev(S, 'land', i, { n: Math.floor(d / P), by: q.by, k: q.k }); q.by = -1; }
        if (typeAt(q.x, q.y) === WATER && q.z < 300) { ev(S, 'dip', 9, { x: q.x, y: q.y }); if (q.keep) { const j = M.near[tidx(q.x, q.y)]; q.x = mid(j % N); q.y = mid((j / N) | 0); q.vx = q.vy = 0; } else q.k = -1; }
        continue;
      }
      if (q.st === 2) { if (--q.tm <= 0) { q.st = 0; q.tx = tileOf(q.x); q.ty = tileOf(q.y); const j = q.ty * N + q.tx; if (!inMap(q.tx, q.ty) || M.t[j] !== ROAD) { const n = M.near[tidx(q.x, q.y)]; q.tx = n % N; q.ty = (n / N) | 0; } } continue; }
      if (q.st === 4) { const p = S.p[q.tg]; if (!p || p.ca !== 1 || p.ci !== i) { q.st = 2; q.tm = 30; q.z = 0; continue; } q.x = p.x + ((COS[p.a] * 500) >> 10); q.y = p.y + ((SIN[p.a] * 500) >> 10); q.z = 1500; q.a = p.a; continue; }
      if (q.st === 3) { const a = atan2i(q.y - q.ly, q.x - q.lx); q.a = a; q.x += tr(COS[a] * 92 / 1024); q.y += tr(SIN[a] * 92 / 1024); hitTiles(q, 300); if (--q.tm <= 0) { q.st = 2; q.tm = 1; } continue; }
      switch (q.k) {
        case 2: if (q.tm > 0) { q.tm--; q.x += tr(COS[q.a] * 10 / 1024); q.y += tr(SIN[q.a] * 10 / 1024); hitTiles(q, 700); } else if ((S.t + i * 97) % 900 === 0) { q.tm = 100 + rnd(S, 120); q.a = rnd(S, 1024); } break;
        case 1: {
          if (q.tg >= 0) { const p = S.p[q.tg], d = dist(p.x - q.x, p.y - q.y);
            if (d < 22 * P && los(q.x, q.y, p.x, p.y)) { if (d > 900) walkTo(q, p.x, p.y, 99, 300); q.tx = tileOf(q.x); q.ty = tileOf(q.y); }
            else { const j = q.ty * N + q.tx; if (!inMap(q.tx, q.ty) || M.t[j] !== ROAD) { const n = M.near[tidx(q.x, q.y)]; q.tx = n % N; q.ty = (n / N) | 0; } hop(S, q, 99, 1, field(tidx(p.x, p.y))); hitTiles(q, 300); }
            if (!((S.t + i * 13) % 140)) ev(S, 'whistle', i);
          } else hop(S, q, 30, 0, null); break; }
        case 4: case 5: { const p = S.p[0]; hop(S, q, q.k === 4 ? 74 : 82, 2, field(tidx(p.x, p.y))); break; }
        case 7: { const p = S.p[0], d = dist(p.x - q.x, p.y - q.y); if (d > 5 * P) { if (d < 30 * P && los(q.x, q.y, p.x, p.y)) { walkTo(q, p.x, p.y, 60, 300); q.tx = tileOf(q.x); q.ty = tileOf(q.y); } else { const j = q.ty * N + q.tx; if (!inMap(q.tx, q.ty) || M.t[j] !== ROAD) { const n = M.near[tidx(q.x, q.y)]; q.tx = n % N; q.ty = (n / N) | 0; } q.s = 0; hop(S, q, 60, 1, field(tidx(p.x, p.y))); hitTiles(q, 300); } q.mv = 1; } else q.mv = 0; break; }
        case 3: hop(S, q, 52, 0, null); break;
        default: hop(S, q, 24 + (q.lk & 7), 0, null);
      }
    }
  }

  /* ---------- crates, pots and phatakhas in the air ---------- */
  function blast(S, j) {
    const M = M_(); ev(S, 'bang', j.o, { x: j.x, y: j.y }); addHeat(S, j.o, 10);
    for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k < 0 || q.st === 1 || q.st === 4 || q.k === 7) continue; const ddx = q.x - j.x, ddy = q.y - j.y, d = dist(ddx, ddy) || 1; if (d < 2600 && q.k !== 2) { launch(q, tr(ddx * 90 / d), tr(ddy * 90 / d), 70, j.o); ev(S, 'hit', i, { by: j.o, k: q.k }); } else if (d < 7 * P && q.k !== 4 && q.k !== 5 && !(q.k === 1 && q.tg >= 0)) { q.st = 3; q.tm = 110; q.lx = j.x; q.ly = j.y; } }
    for (let i = 0; i < S.np; i++) { const p = S.p[i]; if (p.v >= 0 || p.st) continue; const ddx = p.x - j.x, ddy = p.y - j.y, d = dist(ddx, ddy) || 1; if (d < 2400) { launch(p, tr(ddx * 80 / d), tr(ddy * 80 / d), 62); drop(S, i); ev(S, 'ouch', i, { by: j.o }); } }
    for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0) continue; const ddx = v.x - j.x, ddy = v.y - j.y, d = dist(ddx, ddy) || 1; if (d < 4200) { if (v.dr >= 2) v.stun = 70; v.vx += tr(ddx * 500 / d); v.vy += tr(ddy * 500 / d); } }
    nearProps(S, j, 0, (n, pr, ddx, ddy) => { if (dist(ddx, ddy) < 3200) scatter(S, n, j.o); });
  }
  function flying(S) {
    for (const j of S.j) {
      if (!j.k) continue;
      if (j.k === 3 && j.z <= 0) { if (--j.tm <= 0) { blast(S, j); j.k = 0; } continue; }
      const ox = j.x, oy = j.y; j.x += j.vx; j.y += j.vy; j.z += j.vz; j.vz -= 3;
      if (solidT(tileOf(j.x), tileOf(j.y))) { j.x = ox; j.y = oy; j.vx = -(j.vx >> 1); j.vy = -(j.vy >> 1); }
      let broke = false;
      if (j.k < 3 && j.z < 2000) {
        for (let i = 0; i < NP && !broke; i++) { const q = S.q[i]; if (q.k < 0 || q.st === 1 || q.st === 4 || q.k === 7) continue; if (abs(q.x - j.x) < 900 && abs(q.y - j.y) < 900) { broke = true; if (q.k !== 2) { launch(q, j.vx >> 1, j.vy >> 1, 50, j.o); addHeat(S, j.o, q.k === 1 ? 40 : 12); ev(S, 'hit', i, { by: j.o, k: q.k }); } else ev(S, 'moo', i, { big: 0 }); } }
        for (let i = 0; i < S.np && !broke; i++) { const p = S.p[i]; if (i === j.o || p.v >= 0 || p.st) continue; if (abs(p.x - j.x) < 900 && abs(p.y - j.y) < 900) { broke = true; launch(p, j.vx >> 1, j.vy >> 1, 46); drop(S, i); ev(S, 'ouch', i, { by: j.o }); } }
        for (let i = 0; i < NV && !broke; i++) { const v = S.v[i]; if (v.k < 0) continue; const r = VT[v.k].r; if (abs(v.x - j.x) < r && abs(v.y - j.y) < r) { broke = true; if (v.dr >= 2) v.stun = 60; if (v.dr === 2) addHeat(S, j.o, 8); const m = S.m; if (m.k === 6 && !m.res && i === m.v && !m.c) { m.n++; m.c = 50; ev(S, 'ram', 0, { n: m.n }); } } }
      }
      if (j.z <= 0) { j.z = 0; if (j.k === 3) { j.vx = j.vy = j.vz = 0; j.tm = 45; } else broke = true; }
      if (broke) { ev(S, 'smash', j.o, { k: j.k, x: j.x, y: j.y }); nearProps(S, j, 0, (n, pr, ddx, ddy) => { if (dist(ddx, ddy) < 1700) scatter(S, n, j.o); }); j.k = 0; }
    }
  }

  /* ---------- the law ---------- */
  function nearRoad(S, pi, lo, hi) {      // a road tile lo..hi tiles from a player (and not on top of the other one)
    const M = M_(), p = S.p[pi], px = tileOf(p.x), py = tileOf(p.y);
    for (let k = 0; k < 4; k++) { const x = px + rnd(S, hi * 2 + 1) - hi, y = py + rnd(S, hi * 2 + 1) - hi; if (!inMap(x, y) || M.t[y * N + x] !== ROAD) continue; const c = Math.max(abs(x - px), abs(y - py)); if (c < lo) continue;
      if (S.np > 1) { const o = S.p[1 - pi]; if (Math.max(abs(x - tileOf(o.x)), abs(y - tileOf(o.y))) < lo) continue; } return y * N + x; }
    return -1;
  }
  function law(S) {
    for (let pi = 0; pi < S.np; pi++) {
      const p = S.p[pi]; let seen = 0, mine = 0, jeeps = 0;
      for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k !== 1) continue; if (q.tg === pi) mine++; if (q.st !== 0) continue; const d = dist(q.x - p.x, q.y - p.y); if (d < 45 * P && los(q.x, q.y, p.x, p.y)) seen = 1;
        if (p.heat > 0 && q.tg === pi && p.st !== 2) { if (p.v < 0 ? d < 1400 : d < 2700 && dist(S.v[p.v].vx, S.v[p.v].vy) < 2 * V1) p.ck += p.v < 0 ? 60 : 6; } }
      for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0 || v.dr !== 3) continue; if (v.tg === pi) jeeps++; const d = dist(v.x - p.x, v.y - p.y); if (d < 45 * P && los(v.x, v.y, p.x, p.y)) seen = 1;
        if (p.heat > 0 && v.tg === pi && d < 4800 && p.st !== 2 && (p.v < 0 || dist(S.v[p.v].vx, S.v[p.v].vy) < 2 * V1)) p.ck += p.v < 0 ? 20 : 6; }
      p.seen = seen;
      if (S.mode >= 2 || !p.heat) { p.ck = 0; continue; }
      if (p.ck >= 60) { bust(S, pi); continue; } else if (p.ck > 0) p.ck -= 2;
      const L = level(p.heat);
      if (seen) p.hide = 0; else { p.hide += 6; if (p.hide > 420 + L * 150) { coolOff(S, pi); ev(S, 'clear', pi); continue; } }
      if (S.t % 90 < 6) {
        const wantF = Math.min(L, 3), wantJ = L >= 5 ? 2 : L >= 3 ? 1 : 0;
        if (mine < wantF) { let got = false; for (let i = 0; i < NP && !got; i++) { const q = S.q[i]; if (q.k === 1 && q.tg < 0 && q.st === 0 && dist(q.x - p.x, q.y - p.y) < 70 * P) { q.tg = pi; got = true; } } if (!got) { const c = nearRoad(S, pi, 3, 6); if (c >= 0) { const qi = spawnP(S, 1, mid(c % N), mid((c / N) | 0), 0); if (qi >= 0) S.q[qi].tg = pi; } } }
        else if (jeeps < wantJ) { const c = nearRoad(S, pi, 4, 7); if (c >= 0) { const vi = spawnV(S, 5, mid(c % N), mid((c / N) | 0), 0, 3, 0); if (vi >= 0) { S.v[vi].tg = pi; S.v[vi].pn = 0; } } }
      }
    }
  }

  /* ---------- who is about ---------- */
  function spawn(S) {
    const M = M_(), ph = Math.floor(S.t / 10), pi = ph % S.np;
    let far = 0;
    const away = (x, y) => { let m = 99; for (let i = 0; i < S.np; i++) { const p = S.p[i], c = Math.max(abs(tileOf(x) - tileOf(p.x)), abs(tileOf(y) - tileOf(p.y))); if (c < m) m = c; } return m; };
    let nt = 0, np = 0, nw = 0, nc = 0, nd = 0, nk = 0;
    for (let i = 0; i < NV; i++) { const v = S.v[i]; if (v.k < 0) continue; if (v.dr < 0 || v.dr >= 2) { if (!v.keep && away(v.x, v.y) > 14) { v.k = -1; continue; } } if (v.dr === 2) nt++; else if (v.dr < 0 && !v.keep) np++; }
    for (let i = 0; i < NP; i++) { const q = S.q[i]; if (q.k < 0) continue; if (!q.keep && q.st !== 4 && away(q.x, q.y) > 13) { q.k = -1; continue; } if (q.k === 0 || q.k === 8) nw++; else if (q.k === 2) nc++; else if (q.k === 3) nd++; else if (q.k === 1) nk++; }
    const lite = S.mode >= 2, maxT = lite ? 5 : 7, maxW = lite ? 5 : 8;
    const kind = ph & 3;
    if (kind === 2) {
      const p0 = S.p[pi], gx = Math.max(0, Math.min(15, (tileOf(p0.x) >> 4) + rnd(S, 3) - 1)), gy = Math.max(0, Math.min(15, (tileOf(p0.y) >> 4) + rnd(S, 3) - 1)), PL = M.parkc[gy * 16 + gx];
      if (np < 3 && PL.length) { const s = PL[rnd(S, PL.length)], a = away(s.x, s.y); if (a >= 2 && a <= 9) { let clear = true; for (const v of S.v) if (v.k >= 0 && abs(v.x - s.x) < 4000 && abs(v.y - s.y) < 4000) clear = false; if (clear) spawnVfree(S, s.k, s.x, s.y, s.a, -1); } }
      return;
    }
    const c = nearRoad(S, pi, 7, 11); if (c < 0) return; const x = c % N, y = (c / N) | 0;
    if (kind === 0) {
      if (nt >= maxT) return; const ds = []; for (let d = 0; d < 4; d++) if (inMap(x + DX[d], y + DY[d]) && M.t[(y + DY[d]) * N + x + DX[d]] === ROAD) ds.push(d); if (!ds.length) return;
      const d = ds[rnd(S, ds.length)], r = rnd(S, 100), k = r < 36 ? 0 : r < 60 ? 1 : r < 80 ? 2 : r < 90 ? 3 : 4, vx = mid(x) + DY[d] * 2000, vy = mid(y) - DX[d] * 2000;
      for (const v of S.v) if (v.k >= 0 && abs(v.x - vx) < 5000 && abs(v.y - vy) < 5000) return;
      const vi = spawnVfree(S, k, vx, vy, d * 256, 2); if (vi >= 0) { const v = S.v[vi]; v.d = d; v.tx = x; v.ty = y; v.sp = (k === 3 ? 4 : k === 4 ? 6 : 7 + rnd(S, 3)) * V1; }
    } else {
      const k = nc < (lite ? 1 : 2) && rnd(S, 5) === 0 ? 2 : nk < 1 && !lite && rnd(S, 4) === 0 ? 1 : nd < 1 && rnd(S, 6) === 0 ? 3 : nw < maxW ? 0 : -1; if (k < 0) return;
      let free = -1; for (let i = 0; i < NP - 4; i++) if (S.q[i].k < 0) { free = i; break; } if (free < 0) return;       // the last four places are kept for constables, drivers and job folk
      const q = S.q[free]; Object.assign(q, freeP(), { k, x: mid(x), y: mid(y), lk: rnd(S, 4096), tx: x, ty: y, d: rnd(S, 4), s: rnd(S, 2) ? 1 : -1 });
      if (k !== 2) { q.x += DY[q.d] * 3600 * q.s; q.y -= DX[q.d] * 3600 * q.s; } else q.a = rnd(S, 1024);
    }
  }
  function spawnVfree(S, k, x, y, a, dr) { for (let i = 0; i < NV - 3; i++) if (S.v[i].k < 0) { Object.assign(S.v[i], freeV(), { k, x, y, a: (a & 1023) << 4, dr, pn: rnd(S, 6), tx: tileOf(x), ty: tileOf(y), d: ((a + 128) >> 8) & 3 }); return i; } return -1; }

  /* ---------- fares (a job alone, a contest on two phones) ---------- */
  function fares(S, pi) {
    const p = S.p[pi]; if (!p.fs || p.v < 0) return; const v = S.v[p.v], M = M_();
    if (dist(mid(p.ft % N) - p.x, mid((p.ft / N) | 0) - p.y) > 7 * P || dist(v.vx, v.vy) > 2 * V1) return;
    if (p.fs === 1) { const from = p.ft; p.fs = 2; p.ft = farTile(S, from, 7, 16); p.fd = Math.max(1, field(p.ft)[M.near[from]]); p.fc = 100; ev(S, 'board', pi); }
    else { const pay = Math.floor((12 + p.fd * 2) * (50 + (p.fc >> 1)) / 100 * (v.k === 1 ? 3 : 2) / 2); p.cash += pay; p.fn++; ev(S, 'paid', pi, { n: pay, k: p.fc }); nextFare(S, pi); if (S.m.k === 2 && !S.m.res && pi === 0 && S.m.need < 99) S.m.tm += 25 * 60; }
  }

  /* ---------- jobs ---------- */
  function clearJob(S) {
    const m = S.m; if (!m.k) return;
    for (const v of S.v) if (v.k >= 0) { if (v.dr === 4) { v.dr = 2; v.sp = 7 * V1; v.keep = 0; } if (v.keep === 2) v.keep = 0; }
    for (const q of S.q) if (q.k >= 0 && q.keep) { q.keep = 0; if (q.k === 4 || q.k === 5 || q.k === 7) q.k = 0; }
    S.p[0].fs = 0;
  }
  function failJob(S, why) { const m = S.m; if (!m.k || m.res) return; m.res = 2; m.why = why; ev(S, 'fail', m.id, { n: why }); clearJob(S); }
  function winJob(S) {
    const m = S.m, J = JOBS[m.id], p = S.p[0]; let st;
    if (m.f & F.CARE) { const hp = S.v[m.v].hp; st = hp >= 92 ? 3 : hp >= 70 ? 2 : 1; }
    else if ((m.k === 3 || m.k === 4) && m.goal > 0) st = m.sc >= m.goal * 2 ? 3 : m.sc * 10 >= m.goal * 14 ? 2 : 1;
    else if (m.goal === 0 && (m.k === 3 || m.k === 4)) st = m.sc >= 600 ? 3 : m.sc >= 250 ? 2 : 1;
    else if (m.need === 99) st = p.fn >= 6 ? 3 : p.fn >= 3 ? 2 : 1;
    else { const left = Math.floor(m.tm * 100 / m.tot); st = left >= 40 ? 3 : left >= 18 ? 2 : 1; }
    m.res = 1; m.stars = st; p.cash += J.pay * st; ev(S, 'win', m.id, { n: st, k: J.pay * st }); clearJob(S);
  }
  function along(c, goal, n, up) { const M = M_(), f = field(goal); c = M.near[c]; for (let k = 0; k < n; k++) { let b = c, bv = f[c]; const x = c % N, y = (c / N) | 0; for (let d = 0; d < 4; d++) { const j = (y + DY[d]) * N + x + DX[d]; if (inMap(x + DX[d], y + DY[d]) && f[j] >= 0 && (up ? f[j] > bv : f[j] < bv)) { b = j; bv = f[j]; } } if (b === c) break; c = b; } return c; }
  /* start a job for player 0 (alone or together). The player is taken to where it begins. */
  function startJob(S, id) {
    const J = JOBS[id], M = M_(), p = S.p[0]; if (!J || S.mode >= 2) return false;
    if (S.m.k && !S.m.res) failJob(S, 9);
    drop(S, 0); if (p.st === 2) return false;
    if (J.from) { if (p.v >= 0) { S.v[p.v].dr = -1; p.v = -1; } const c = M.poi[J.from]; p.x = mid(c % N) - 2600; p.y = mid((c / N) | 0); p.z = 0; p.st = 0; p.vx = p.vy = p.vz = 0; p.ox = p.x; p.oy = p.y; hitTiles(p, 350); }
    const here = tidx(p.x, p.y);
    const m = S.m = { k: J.ty, id, tm: J.time * 60, tot: J.time * 60, i: 0, p: [], f: J.f | 0, n: 0, need: J.need | 0, sc: 0, goal: J.goal | 0, v: -1, q: -1, c: 0, c2: 0, j: 0, res: 0, stars: 0, why: 0 };
    if (J.pts) for (const r of J.pts) m.p.push(M.poi[r]);
    else if (J.f & F.RAND) { let c = here; for (let k = 0; k < J.n; k++) { c = farTile(S, c, J.f & F.FOOT ? 3 : 6, J.f & F.FOOT ? 6 : 13); m.p.push(c); } }
    // the real town is bigger than the clock was set for: give each run the time its road distance needs
    if (J.pts) { let d = 0, c = M.near[here]; for (const t of m.p) { const f = field(t); d += f[c] > 0 ? f[c] : 0; c = M.near[t]; } const sp = J.veh < 0 ? 30 : 90, secs = Math.ceil(d * 100 * 13 / (sp * 10)) + 15 + ((m.f & F.STOP) ? 6 * m.p.length : 0) - (J.bonus | 0) * (m.p.length - 1); if (secs > J.time) m.tm = m.tot = secs * 60; }
    if (J.veh >= 0) {
      const vi = spawnV(S, J.veh, p.x + 2600 + VT[J.veh].r, p.y, 0, -1, 2); m.v = vi; if (vi >= 0) { S.v[vi].hp = 100; if (id !== 1) seat(S, 0, vi); }
    }
    if (m.f & F.RIVAL) { const vi = spawnV(S, 0, p.x + 2600, p.y + 3400, 0, 4, 2); if (vi >= 0) { const v = S.v[vi]; v.g = m.p[0]; v.sp = 13 * V1; v.pn = 5; m.v = vi; } }
    if (m.k === 6) { const c = along(here, M.poi.escape, 5, false), vi = spawnV(S, 5, mid(c % N), mid((c / N) | 0), 0, 4, 2); if (vi >= 0) { const v = S.v[vi]; v.g = M.poi.escape; v.sp = 14 * V1; v.pn = 5; m.v = vi; } }
    if (m.k === 5) { const c = along(here, here, 4, true); m.q = spawnP(S, J.runner, mid(c % N), mid((c / N) | 0), 1); }
    if (m.f & F.BAND) m.q = spawnP(S, 7, p.x - 3000, p.y + 1500, 1);
    if (m.k === 2) { p.fn = 0; nextFare(S, 0); }
    if (id === 9) for (const n of M.cuts) delete S.pr[n];
    ev(S, 'job', id); return true;
  }
  function jobStep(S) {
    const m = S.m; if (!m.k || m.res) return; const M = M_(), p = S.p[0], inV = p.v >= 0, sp = inV ? dist(S.v[p.v].vx, S.v[p.v].vy) : 0;
    m.tm--; if (m.c > 0) m.c--;
    if (m.k === 1) {
      const tg = m.p[m.i], d = dist(p.x - mid(tg % N), p.y - mid((tg / N) | 0)); let ok = d < (m.f & F.FOOT ? 3000 : 6200);
      if (ok && (m.f & F.VEH) && (!inV || ((m.f & F.CARE) && p.v !== m.v))) ok = false;
      if (ok && (m.f & F.FOOT) && inV) ok = false;
      if (ok && (m.f & F.STOP) && sp > 3 * V1) ok = false;
      if (ok && (m.f & F.AIR) && p.z < 500) ok = false;
      if (ok && (m.f & F.BAND)) { const q = S.q[m.q]; if (!q || q.k !== 7 || dist(q.x - p.x, q.y - p.y) > 24 * P) { ok = false; if (!(S.t % 150)) ev(S, 'wait', 0); } }
      if (ok) { m.i++; ev(S, 'cp', 0, { n: m.i, k: m.p.length }); const J = JOBS[m.id]; if (J.bonus && m.i < m.p.length) m.tm += J.bonus * 60; if (m.i >= m.p.length) { winJob(S); return; } }
      if (m.f & F.CARE) { const v = S.v[m.v]; if (!v || v.k < 0 || v.hp <= 40) { failJob(S, 2); return; } }
      if (m.f & F.RIVAL) { const r = S.v[m.v], rt = m.p[m.j]; if (r && r.k >= 0 && dist(r.x - mid(rt % N), r.y - mid((rt / N) | 0)) < 7 * P) { m.j++; if (m.j >= m.p.length) { failJob(S, 3); return; } r.g = m.p[m.j]; } }
    } else if (m.k === 2) { m.n = p.fn; if (p.fn >= m.need) { winJob(S); return; } }
    else if (m.k === 5) {
      const q = S.q[m.q]; if (!q || q.k < 0) { failJob(S, 5); return; }
      if (q.st === 0 && !m.c && dist(q.x - p.x, q.y - p.y) < (inV ? VT[S.v[p.v].k].r + 1300 : 1900)) { m.n++; m.c = 100; launch(q, 0, 0, 52, -1); ev(S, 'catch', 0, { n: m.n, k: q.k }); if (m.n >= m.need) { winJob(S); return; } }
    } else if (m.k === 6) {
      const r = S.v[m.v]; if (!r || r.k < 0) { failJob(S, 5); return; }
      if (m.n >= m.need) { r.stun = 600; winJob(S); return; }
      if (field(M.poi.escape)[M.near[tidx(r.x, r.y)]] <= 1) { failJob(S, 3); return; }
    }
    if (m.tm <= 0) { if (m.k === 3 || m.k === 4) { if (m.sc >= m.goal) winJob(S); else failJob(S, 6); } else if (m.k === 2 && m.need === 99) winJob(S); else failJob(S, 1); }
  }

  /* ---------- two phones: race, chor-sipahi, most fares ---------- */
  function versus(S) {
    const vs = S.vs; if (!vs || vs.res) return; const M = M_();
    if (vs.go > 0) { if (--vs.go === 0) ev(S, 'go', 0); return; }
    vs.tm--;
    const done = r => { vs.res = r; ev(S, 'over', r); };
    if (vs.k === 2) {
      for (let i = 0; i < 2; i++) { const p = S.p[i], tg = vs.pts[p.cp]; if (dist(p.x - mid(tg % N), p.y - mid((tg / N) | 0)) < 7 * P) { p.cp++; ev(S, 'cp', i, { n: p.cp, k: vs.pts.length }); if (p.cp >= vs.pts.length) { done(1 + i); return; } } }
      if (vs.tm <= 0) { const a = S.p[0], b = S.p[1]; if (a.cp !== b.cp) done(a.cp > b.cp ? 1 : 2); else if (!a.cp) done(3); else { const tg = vs.pts[a.cp], da = dist(a.x - mid(tg % N), a.y - mid((tg / N) | 0)), db = dist(b.x - mid(tg % N), b.y - mid((tg / N) | 0)); done(da === db ? 3 : da < db ? 1 : 2); } }
    } else if (vs.k === 3) {
      const it = vs.it, th = 1 - it, a = S.p[it], b = S.p[th];
      if (vs.hs > 0) { vs.hs--; if (!vs.hs) ev(S, 'go', 1); }
      vs.sv[th]++;
      const tagged = !vs.hs && dist(a.x - b.x, a.y - b.y) < (a.v >= 0 || b.v >= 0 ? 3400 : 2300) && abs(a.z - b.z) < 1500;
      if (tagged || vs.tm <= 0) {
        ev(S, tagged ? 'tag' : 'safe', th, { n: Math.floor(vs.sv[th] / 60) }); vs.r++;
        if (vs.r >= 2) { done(vs.sv[0] === vs.sv[1] ? 3 : vs.sv[0] > vs.sv[1] ? 1 : 2); return; }
        vs.it = th; vs.tm = 75 * 60; vs.hs = 300; vs.go = 120;
        for (let i = 0; i < 2; i++) { const p = S.p[i]; drop(S, i); if (p.v >= 0) { S.v[p.v].dr = -1; p.v = -1; } const c = M.poi.chowk; p.x = mid(c % N) + (i ? 2400 : -2400); p.y = mid((c / N) | 0); p.z = 0; p.st = 0; p.vx = p.vy = p.vz = 0; p.ox = p.x; p.oy = p.y; }
        ev(S, 'round', vs.r);
      }
    } else if (vs.tm <= 0) { const a = S.p[0].fn, b = S.p[1].fn; done(a === b ? (S.p[0].cash === S.p[1].cash ? 3 : S.p[0].cash > S.p[1].cash ? 1 : 2) : a > b ? 1 : 2); }
  }

  function step(S, inp) {
    S.ev = []; S.t++; const M = M_();
    for (let i = 0; i < S.np; i++) control(S, i, inp[i] | 0);
    vehicles(S); people(S); flying(S);
    if (!(S.t % 6)) law(S);
    if (!(S.t % 10)) spawn(S);
    for (let i = 0; i < S.np; i++) fares(S, i);
    if (S.mode < 2) {
      for (let i = 0; i < S.np; i++) { const p = S.p[i]; for (let n = 0; n < M.sam.length; n++) { if ((S.sam[n >= 15 ? 1 : 0] >> (n % 15)) & 1) continue; const s = M.sam[n]; if (abs(s.x - p.x) < 1700 && abs(s.y - p.y) < 1700) { S.sam[n >= 15 ? 1 : 0] |= 1 << (n % 15); p.cash += 20; let c = 0; for (let k = 0; k < 30; k++) c += (S.sam[k >= 15 ? 1 : 0] >> (k % 15)) & 1; ev(S, 'sam', i, { n: c, k: n }); } } }
      jobStep(S);
    } else versus(S);
    if (!(S.t % 60)) { const pr = S.pr; for (const n in pr) if (S.t - pr[n] > 2700) { const q = M.props[n]; let nearby = false; for (let i = 0; i < S.np; i++) if (abs(S.p[i].x - q.x) < 3 * T && abs(S.p[i].y - q.y) < 3 * T) nearby = true; if (!nearby) delete pr[n]; } }
    return S;
  }

  Object.assign(G, { step, startJob, failJob, addHeat, bust, hitTiles, scatter, launch, coolOff });
})();
