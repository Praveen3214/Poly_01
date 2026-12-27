/* Kanpur Kalesh: close-up building detail. Near the player every real footprint gets real depth: an outer wall with window
   and door openings cut into it (glass set back behind), projecting floor bands, sunshades and sills, balconies with
   parapet railings, corner posts, a roof parapet, stair-head rooms, water tanks, dishes, washing lines and tin sheds, and at
   street level awnings, hanging boards, steps, porches, pots, pipes and meter boxes. The painted fronts stay on the ground
   floor so a building looks the same from far and near. Drawing only: the game's walls are untouched. */
(function () {
  'use strict';
  const { THREE } = window.T3, Art = window.MMArt;
  const D = {}, E = 0.22; // E: how far the detailed wall stands in front of the plain one
  const C = h => new THREE.Color(h), mul = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);
  const PAL = [0xf3e3c3, 0xf7d9c4, 0xdcecf2, 0xe4f0d8, 0xf9e7a8, 0xf2cfd6, 0xe8dcc8, 0xd9e2f5, 0xfff1d6, 0xe9d5b5, 0xcfe6df, 0xf6c9a8].map(C);
  const SIDE = PAL.map(c => mul(c, 0.9)), TRIM = PAL.map(c => mul(c, 0.72)), AO = PAL.map(c => mul(c, 0.66)), SOF = PAL.map(c => mul(c, 0.46)), REV = PAL.map(c => mul(c, 0.6));
  const ACC = [0xb8452e, 0x2f6f9a, 0x3f8a5a, 0x8a5a2a, 0x7a3a8a, 0xc88a1a, 0x9a3a4a, 0x2a7a7a].map(C), ACCD = ACC.map(c => mul(c, 0.7));
  const CLOTH = [0xd8342c, 0x2f6fd0, 0xf2c21a, 0x1f8a5a, 0xf2f0ea, 0xe8782a, 0xd02a7a, 0x30b0b0].map(C);
  const GLASS = [0x2c3a48, 0x34424e, 0x26323c, 0x3a4652].map(C), CURT = [0xe8d8b0, 0xd8b0a0, 0xb0c8d8, 0xc8d8a8, 0xf0e0c0, 0xd0b8d8].map(C), DOORC = [0x5a3a26, 0x3a5a4a, 0x2a4a6a, 0x6a2a2a, 0x4a4a52].map(C);
  const GREY = C(0xa8a49c), GREYD = C(0x7c7872), DARK = C(0x26262a), TANK = C(0x1c1c20), TANKW = C(0xe8e6de), TIN = C(0x9aa4ac), TIND = C(0x6e7880), STEEL = C(0xb8bcc2), POT = C(0xb0603a), LEAF = C(0x4f9a3c), LEAF2 = C(0x3a7e30), WOOD = C(0x6a4a2c), WIRE = C(0x1a1a1e), CONC = C(0xb4aea4);
  let G = null, ax = 0, az = 0, tx = 1, tz = 0, nx = 0, nz = 1, PU0 = 0, PV0 = 0;
  const UVC = {};
  function fuv(cell, c0, wide) { const k = cell + '_' + c0 + '_' + wide; if (UVC[k]) return UVC[k]; const a = Art.facadeUV(cell - cell % 4), u0 = c0 / 4 + 3 / 2048, u1 = (c0 + wide) / 4 - 3 / 2048; return UVC[k] = [u0, a[1], u1, a[3], u1, a[5], u0, a[7]]; }
  function frame(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0) || 1; ax = x0; az = z0; tx = (x1 - x0) / L; tz = (z1 - z0) / L; nx = -tz; nz = tx; return L; }
  // one corner: s along the wall, y up, o outwards from it
  function v(s, y, o, Nx, Ny, Nz, c) { G.add(ax + tx * s + nx * o, y, az + tz * s + nz * o, Nx, Ny, Nz, PU0, PV0, c); }
  function fF(s0, s1, y0, y1, o, c, cb) { const b = cb || c; v(s0, y0, o, nx, 0, nz, b); v(s1, y0, o, nx, 0, nz, b); v(s1, y1, o, nx, 0, nz, c); v(s0, y0, o, nx, 0, nz, b); v(s1, y1, o, nx, 0, nz, c); v(s0, y1, o, nx, 0, nz, c); }
  function fB(s0, s1, y0, y1, o, c) { v(s1, y0, o, -nx, 0, -nz, c); v(s0, y0, o, -nx, 0, -nz, c); v(s0, y1, o, -nx, 0, -nz, c); v(s1, y0, o, -nx, 0, -nz, c); v(s0, y1, o, -nx, 0, -nz, c); v(s1, y1, o, -nx, 0, -nz, c); }
  function fT(s0, s1, o0, o1, y, c) { v(s0, y, o0, 0, 1, 0, c); v(s0, y, o1, 0, 1, 0, c); v(s1, y, o1, 0, 1, 0, c); v(s0, y, o0, 0, 1, 0, c); v(s1, y, o1, 0, 1, 0, c); v(s1, y, o0, 0, 1, 0, c); }
  function fU(s0, s1, o0, o1, y, c) { v(s0, y, o0, 0, -1, 0, c); v(s1, y, o0, 0, -1, 0, c); v(s1, y, o1, 0, -1, 0, c); v(s0, y, o0, 0, -1, 0, c); v(s1, y, o1, 0, -1, 0, c); v(s0, y, o1, 0, -1, 0, c); }
  function fL(s, y0, y1, o0, o1, c) { v(s, y0, o0, -tx, 0, -tz, c); v(s, y0, o1, -tx, 0, -tz, c); v(s, y1, o1, -tx, 0, -tz, c); v(s, y0, o0, -tx, 0, -tz, c); v(s, y1, o1, -tx, 0, -tz, c); v(s, y1, o0, -tx, 0, -tz, c); }
  function fR(s, y0, y1, o0, o1, c) { v(s, y0, o1, tx, 0, tz, c); v(s, y0, o0, tx, 0, tz, c); v(s, y1, o0, tx, 0, tz, c); v(s, y0, o1, tx, 0, tz, c); v(s, y1, o0, tx, 0, tz, c); v(s, y1, o1, tx, 0, tz, c); }
  // a box in the wall's frame; fl: 1 front, 2 top, 4 underside, 8 ends, 16 back
  function box(s0, s1, y0, y1, o0, o1, c, fl, cu) { if (fl & 1) fF(s0, s1, y0, y1, o1, c); if (fl & 2) fT(s0, s1, o0, o1, y1, c); if (fl & 4) fU(s0, s1, o0, o1, y0, cu || c); if (fl & 8) { fL(s0, y0, y1, o0, o1, c); fR(s1, y0, y1, o0, o1, c); } if (fl & 16) fB(s0, s1, y0, y1, o0, c); }
  // a painted piece of the front sheet
  function paint(s0, s1, y0, y1, o, uv, c, cb) { const p = (s, y, u, w, cc) => G.add(ax + tx * s + nx * o, y, az + tz * s + nz * o, nx, 0, nz, u, w, cc); p(s0, y0, uv[0], uv[1], cb); p(s1, y0, uv[2], uv[3], cb); p(s1, y1, uv[4], uv[5], c); p(s0, y0, uv[0], uv[1], cb); p(s1, y1, uv[4], uv[5], c); p(s0, y1, uv[6], uv[7], c); }
  // a thin sheet seen from both sides, between two edges given as (s, y, o)
  function sheet(s0, s1, ya, oa, yb, ob, c, cu) { const ny = 0.97; v(s0, ya, oa, nx * 0.25, ny, nz * 0.25, c); v(s0, yb, ob, nx * 0.25, ny, nz * 0.25, c); v(s1, yb, ob, nx * 0.25, ny, nz * 0.25, c); v(s0, ya, oa, nx * 0.25, ny, nz * 0.25, c); v(s1, yb, ob, nx * 0.25, ny, nz * 0.25, c); v(s1, ya, oa, nx * 0.25, ny, nz * 0.25, c); const d = cu || c; v(s0, ya, oa, 0, -1, 0, d); v(s1, ya, oa, 0, -1, 0, d); v(s1, yb, ob, 0, -1, 0, d); v(s0, ya, oa, 0, -1, 0, d); v(s1, yb, ob, 0, -1, 0, d); v(s0, yb, ob, 0, -1, 0, d); }
  D.init = function () { const a = Art.facadeUV(28); PU0 = a[0] + 0.022; PV0 = (a[1] + a[5]) / 2; };
  /* b: { pts [x,z...] in metres with walls facing outwards, h, seed, main, rx, rz (nearest road point) }.
     Gm takes everything but the windows that are lit at night, which go to Gl. q: 0 fastest, 1 medium, 2 best. */
  D.building = function (Gm, Gl, b, q) {
    if (!PU0) D.init();
    let pts = b.pts; const n = pts.length >> 1, h = b.h, seed = b.seed, ci = seed % 12, col = PAL[ci], side = SIDE[ci], trim = TRIM[ci], ao = AO[ci], sof = SOF[ci], rev = REV[ci], acc = ACC[seed % 8], accd = ACCD[seed % 8];
    const floors = Math.max(1, Math.round(h / 3.1)), fh = h / floors, shop = b.main && (seed & 3) !== 0, flat = floors >= 4;
    let cx = 0, cz = 0, area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; cx += pts[i * 2]; cz += pts[i * 2 + 1]; area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]; } cx /= n; cz /= n; /* walls face outwards only when the outline runs one way round: turn the others */ if (area > 0) { const r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { r[i * 2] = pts[(n - 1 - i) * 2]; r[i * 2 + 1] = pts[(n - 1 - i) * 2 + 1]; } pts = r; } D.flip = (D.flip || 0) + (area > 0 ? 1 : 0); D.all = (D.all || 0) + 1; area = Math.abs(area) / 2;
    let rdx = b.rx - cx, rdz = b.rz - cz; const rl = Math.hypot(rdx, rdz) || 1; rdx /= rl; rdz /= rl; const small = area < 16, PH = floors === 1 && (seed & 1) ? 0.6 : 0.95, top = h + PH;
    let bestL = 0, bestI = -1, sx0 = 0, sz0 = 0, sx1 = 0, sz1 = 0;
    // a road that runs through the outline (a compound mapped as one building): no inside faces, nothing on the roof
    let thru = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = pts[i * 2], zi = pts[i * 2 + 1], xj = pts[j * 2], zj = pts[j * 2 + 1]; if ((zi > b.rz) !== (zj > b.rz) && b.rx < (xj - xi) * (b.rz - zi) / (zj - zi) + xi) thru = !thru; }
    for (let i = 0; i < n; i++) {
      G = Gm; const j = (i + 1) % n, L = frame(pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1]); if (L < 0.6) continue;
      const facing = nx * rdx + nz * rdz, front = facing > 0.45 && L > 2.4 && rl < 60, wcol = front ? col : side; if (L > bestL) { bestL = L; bestI = i; sx0 = pts[i * 2]; sz0 = pts[i * 2 + 1]; sx1 = pts[j * 2]; sz1 = pts[j * 2 + 1]; }
      // ground floor: the painted front, moved out to the new wall face and darkened towards the ground
      const parts = Math.max(1, Math.ceil(L / 40));
      for (let k = 0; k < parts; k++) { const t0 = k / parts, t1 = (k + 1) / parts, wide = Math.min(4, Math.max(0.3, L / parts / 10)), c0 = wide > 3 ? 0 : ((seed + i * 3 + k) % 4) * (4 - wide) / 3, row = L < 3 ? 7 : shop ? 4 + ((seed >> 2) + i & 1) : (seed >> 3 & 1); paint(L * t0, L * t1, 0, fh, E, fuv(row * 4, c0, wide), col, ao); }
      // the corner post hides the join between this wall and the one before
      fF(-E - 0.05, 0.16, 0, top, E + 0.05, trim, ao); if (!thru) fL(-E - 0.05, 0, top, -0.2, E + 0.05, trim);
      // upper storeys
      for (let f = 1; f < floors; f++) {
        const y0 = f * fh, y1 = y0 + fh, nw = q === 0 || small || L < 2.2 ? 0 : front ? Math.max(1, Math.floor((L - 0.5) / 2.9)) : L >= 4.5 && (q > 1 || ((seed + i + f) & 1)) ? Math.max(1, Math.floor(L / 5.5)) : 0;
        if (!nw) { fF(0, L, y0, y1, E, wcol); continue; }
        const sill = y0 + 0.95, lint = Math.min(y1 - 0.28, y0 + 2.3), sp = L / nw, ww = Math.min(1.3, sp - 0.9) / 2, bal = front && L > 3.2 && (((seed >> f) + i) & 1) === 0, kb = bal ? ((seed >> 4) + f) % nw : -1; let prev = 0;
        fF(0, L, lint, y1, E, wcol); // above the openings
        for (let k = 0; k < nw; k++) {
          const cs = (k + 0.5) * sp, door = k === kb, hw = door ? 0.5 : ww, s0 = cs - hw, s1 = cs + hw, yb = door ? y0 + 0.14 : sill, lit = ((seed * 7 + i * 13 + f * 5 + k * 3) % 10) < 3, gc = door ? DOORC[(seed + k) % 5] : lit ? CURT[(seed + k + f) % 6] : GLASS[(seed + k + i) % 4];
          fF(prev, s0, y0, lint, E, wcol); if (!door) fF(s0, s1, y0, sill, E, wcol); else fF(s0, s1, y0, yb, E, wcol); prev = s1;
          fR(s0, yb, lint, 0.05, E, rev); fL(s1, yb, lint, 0.05, E, rev); fU(s0, s1, 0.05, E, lint, sof); if (q > 1 && !door) fT(s0, s1, 0.05, E, yb, rev);
          G = lit && !door && Gl ? Gl : Gm; fF(s0, s1, yb, lint, 0.05, gc); G = Gm;
          if (!door) { box(s0 - 0.1, s1 + 0.1, sill - 0.09, sill, E, E + 0.13, trim, 3); if (q > 1 || front) fF(cs - 0.03, cs + 0.03, sill, lint, 0.12, trim); } // sill and a centre bar
          if (front || q > 1) box(s0 - 0.22, s1 + 0.22, lint + 0.03, lint + 0.11, E, E + 0.5, trim, q > 1 ? 15 : 7, sof);
        }
        fF(prev, L, y0, lint, E, wcol);
        if (bal) { // a balcony: the slab, a solid railing with a cap, shade underneath
          const cs = (kb + 0.5) * sp, s0 = Math.max(0.15, cs - 1.5), s1 = Math.min(L - 0.15, cs + 1.5), o1 = E + 1.05, rc = (seed + f) & 2 ? acc : trim, rd = (seed + f) & 2 ? accd : sof;
          box(s0, s1, y0 - 0.04, y0 + 0.12, E, o1, trim, 15, sof); fF(s0, s1, y0 + 0.12, y0 + 1.0, o1, rc); fB(s0, s1, y0 + 0.12, y0 + 1.0, o1 - 0.08, rd); fL(s0, y0 + 0.12, y0 + 1.0, E, o1, rc); fR(s0 + 0.08, y0 + 0.12, y0 + 1.0, E, o1, rd); fR(s1, y0 + 0.12, y0 + 1.0, E, o1, rc); fL(s1 - 0.08, y0 + 0.12, y0 + 1.0, E, o1, rd); fT(s0, s1, o1 - 0.1, o1 + 0.02, y0 + 1.0, trim);
          if (q > 0 && (seed + f) & 4) { sheet(s0 + 0.5, s0 + 1.1, y0 + 1.02, o1 + 0.03, y0 + 0.5, o1 + 0.05, CLOTH[(seed + f) % 8]); }
        } else if (front) box(-E, L + E, y0 - 0.07, y0 + 0.07, E, E + 0.12, trim, 7, sof); // the floor band
        if (q > 0 && !front && L > 4 && ((seed + i * 5 + f) % 7) === 0) box(L * 0.3, L * 0.3 + 0.8, y0 + 0.2, y0 + 0.75, E, E + 0.36, TANKW, 15, GREYD); // an AC box
      }
      // street level
      if (front && shop) {
        const cl = CLOTH[(seed + i) % 8], cd = mul(cl, 0.6), a0 = 0.25, a1 = L - 0.25; sheet(a0, a1, Math.min(fh, 3.0) - 0.28, E, Math.min(fh, 3.0) - 0.72, E + 1.5, cl, cd); fF(a0, a1, Math.min(fh, 3.0) - 0.92, Math.min(fh, 3.0) - 0.72, E + 1.5, cd);
        box(0.2, L - 0.2, 0, 0.17, E, E + 0.5, CONC, 3); if (floors > 1 || PH > 0.6) { const bs = L * (0.2 + ((seed >> 3) & 3) * 0.2), by = Math.min(fh, 3.0) + 0.25; fL(bs, by, by + 0.8, E, E + 0.95, acc); fR(bs + 0.07, by, by + 0.8, E, E + 0.95, accd); fF(bs, bs + 0.07, by, by + 0.8, E + 0.95, accd); }
      } else if (front) {
        const m = L / 2; box(m - 1.0, m + 1.0, 0, 0.16, E, E + 0.55, CONC, 11); if (L > 3.4) { box(m - 1.4, m + 1.4, Math.min(fh, 3.0) - 0.42, Math.min(fh, 3.0) - 0.3, E, E + 1.0, trim, 15, sof); if (q > 1) { box(m - 1.33, m - 1.23, 0.16, Math.min(fh, 3.0) - 0.42, E + 0.82, E + 0.92, trim, 9); box(m + 1.23, m + 1.33, 0.16, Math.min(fh, 3.0) - 0.42, E + 0.82, E + 0.92, trim, 9); } }
        if (q > 0) for (let k = 0; k < 2; k++) if ((seed >> k) & 1) { const ps = k ? L - 0.7 : 0.45; box(ps, ps + 0.34, 0, 0.3, E + 0.1, E + 0.44, POT, 11); box(ps - 0.08, ps + 0.42, 0.3, 0.78, E + 0.02, E + 0.52, k ? LEAF : LEAF2, 11); }
      }
      if (q > 0 && L > 3 && ((seed + i) & 3) === 1) box(L - 0.5, L - 0.4, 0, h, E, E + 0.1, GREYD, 9); // a drain pipe
      if (q > 0 && front && ((seed >> 5) & 1)) box(0.5, 0.86, 1.2, 1.7, E, E + 0.14, GREY, 11);       // a meter box
      // the roof wall, with a cap and an inside face
      fF(-E, L + E, h, top, E, trim); fT(-E, L + E, E - 0.22, E, top, wcol); if (!thru) fB(0, L, h, top, E - 0.22, rev);
    }
    // on the roof (simple four-sided roofs only)
    if (q > 0 && n === 4 && bestI >= 0 && area > 24 && !thru) {
      const L = frame(sx0, sz0, sx1, sz1), dep = area / L, r = seed >> 2;
      if (L > 4.5 && dep > 4.5) {
        const sA = 0.5, sB = L - 0.5; let s = sA;
        if (floors > 1 || (r & 1)) { // the stair-head room with its door, and a tank on top or beside
          const w = Math.min(2.5, L * 0.4), d0 = -Math.min(dep - 0.6, 3.0), y1 = h + 2.3; box(s, s + w, h, y1, d0, -0.5, side, 27); fT(s - 0.12, s + w + 0.12, d0 - 0.12, -0.38, y1, trim); fR(s + w + 0.001, h, h + 1.9, d0 + 0.5, d0 + 1.35, DOORC[seed % 5]);
          if (r & 2) { box(s + 0.4, s + 1.5, y1 + 0.35, y1 + 1.45, d0 + 0.4, d0 + 1.5, TANK, 27); box(s + 0.5, s + 1.4, y1, y1 + 0.35, d0 + 0.5, d0 + 1.4, GREYD, 25); } s += w + 0.6;
        }
        if (s + 1.3 < sB && (r & 4)) { box(s, s + 1.2, h + 0.5, h + 1.6, -1.9, -0.7, r & 8 ? TANKW : TANK, 27); box(s + 0.1, s + 1.1, h, h + 0.5, -1.8, -0.8, GREYD, 25); s += 1.9; }
        if (s + 2.6 < sB && (r & 16)) { // a washing line
          const ya = h + 1.9, o = -Math.min(dep - 0.8, 2.2); box(s, s + 0.07, h, ya, o - 0.03, o + 0.04, STEEL, 25); box(s + 2.5, s + 2.57, h, ya, o - 0.03, o + 0.04, STEEL, 25); fF(s, s + 2.5, ya - 0.05, ya - 0.02, o, WIRE); fB(s, s + 2.5, ya - 0.05, ya - 0.02, o, WIRE);
          for (let k = 0; k < 3; k++) { const c = CLOTH[(seed + k * 3) % 8], a = s + 0.25 + k * 0.75, hh = 0.6 + ((seed >> k) & 1) * 0.35; fF(a, a + 0.55, ya - 0.05 - hh, ya - 0.04, o + 0.01, c); fB(a, a + 0.55, ya - 0.05 - hh, ya - 0.04, o - 0.01, c); } s += 3.1;
        }
        if (s + 2.4 < sB && (r & 32) && dep > 5) { // a tin shed on four posts
          const o0 = -Math.min(dep - 0.7, 3.4), o1 = -0.7; for (const [ps, po] of [[s, o0], [s + 2.2, o0], [s, o1], [s + 2.2, o1]]) box(ps, ps + 0.08, h, h + 2.0, po, po + 0.08, STEEL, 25); sheet(s - 0.2, s + 2.5, h + 2.3, o0 - 0.2, h + 1.95, o1 + 0.3, TIN, TIND); s += 2.9;
        }
        if (q > 0 && (r & 64)) { const ds = Math.min(sB - 0.4, Math.max(sA, L * 0.75)), o = -Math.min(dep - 0.6, 1.2); box(ds, ds + 0.05, h, h + 1.3, o, o + 0.05, STEEL, 25); sheet(ds - 0.35, ds + 0.4, h + 1.75, o - 0.15, h + 1.15, o + 0.25, TANKW, GREY); } // a dish
      }
    }
    G = null;
  };
  /* one electricity pole (x, z in metres, facing along ux, uz) and the sagging wires back to the pole before it */
  D.pole = function (Gm, x, z, ux, uz, px, pz, has, seed) {
    G = Gm; const H = 7.2; frame(x, z, x + ux, z + uz); box(-0.09, 0.09, 0, H, -0.09, 0.09, CONC, 25); box(-0.06, 0.06, H - 0.5, H - 0.38, -0.8, 0.8, WOOD, 31); if ((seed & 3) === 0) box(-0.2, 0.2, H - 2.7, H - 2.0, -0.24, 0.14, GREYD, 31);
    if (has) { const L = frame(px, pz, x, z), seg = 3; for (const o of [-0.7, 0.7]) for (let k = 0; k < seg; k++) { const a = k / seg, c = (k + 1) / seg, ya = H - 0.34 - Math.sin(a * Math.PI) * 0.7, yc = H - 0.34 - Math.sin(c * Math.PI) * 0.7; v(L * a, ya, o, 0, 1, 0, WIRE); v(L * c, yc, o, 0, 1, 0, WIRE); v(L * c, yc + 0.05, o, 0, 1, 0, WIRE); v(L * a, ya, o, 0, 1, 0, WIRE); v(L * c, yc + 0.05, o, 0, 1, 0, WIRE); v(L * a, ya + 0.05, o, 0, 1, 0, WIRE); v(L * c, yc, o, 0, 1, 0, WIRE); v(L * a, ya, o, 0, 1, 0, WIRE); v(L * c, yc + 0.05, o, 0, 1, 0, WIRE); v(L * c, yc + 0.05, o, 0, 1, 0, WIRE); v(L * a, ya, o, 0, 1, 0, WIRE); v(L * a, ya + 0.05, o, 0, 1, 0, WIRE); } }
    G = null;
  };
  window.KKDetail = D;
})();
