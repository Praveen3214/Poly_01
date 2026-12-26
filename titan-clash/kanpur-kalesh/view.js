/* Kanpur Kalesh: drawing the town with three.js. Reads the game; never changes it.
   Everything is built from boxes, cylinders and painted canvases: no model or picture files. */
(function () {
  'use strict';
  const { THREE } = window.T3, L = window.Look, G = window.MM, K = window.MMModels, Art = window.MMArt, { MB, tex, dim } = K;
  const N = G.N, P = G.P, TAU = Math.PI * 2, DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const V = { ren: null, scene: null, cam: null, M: null, chunks: [], yaw: -Math.PI / 2, pitch: 0.42, dist: 6.5, t: 0, q: 'med', far: 210, propR: 8, tod: 0, still: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), shake: 0, build: null };
  const rad = a => a * TAU / 1024;
  const TINT = [0xff8a5c, 0xffc23a, 0x4fc3e8, 0x7ad16a, 0xf06aa0, 0xb48cf2, 0xfff0c8, 0xff6a4a, 0x35c2b0, 0xf5d76e, 0xe8e2d0, 0x6aa8f0, 0xffa64d, 0x9ad06a];
  const PASTEL = [0xffd9c2, 0xcfe8ff, 0xd9f2c9, 0xfff0b8, 0xf2d0e6, 0xe2dcff];
  const AWN = [[0xe23d28, 0xfff3d6], [0x12a5b5, 0xfff3d6], [0xf5b301, 0x2a1533], [0x3fa34d, 0xfff3d6], [0x7b4fd6, 0xf5e9c8], [0xff7a1a, 0xfff3d6]];
  const SHOPS = ['भोलू चाय|BHOLU CHAI', 'मिर्ची मसाला|MIRCHI MASALA', 'गुड्डू पान|GUDDU PAAN', 'चिंटू किराना|CHINTU KIRANA', 'रॉयल लस्सी|ROYAL LASSI', 'शर्मा मिठाई|SHARMA SWEETS', 'पप्पू टेलर|PAPPU TAILORS', 'मुन्नी ब्यूटी|MUNNI BEAUTY',
    'बिट्टू मोबाइल|BITTU MOBILE', 'लड्डू स्टूडियो|LADDU PHOTO', 'गोलगप्पा किंग|GOLGAPPA KING', 'टिंकू साइकिल|TINKU CYCLES', 'नया फैशन|NAYA FASHION', 'जय हिंद बुक्स|JAI HIND BOOKS', 'चमेली फूल|CHAMELI FLOWERS', 'हीरा हार्डवेयर|HEERA HARDWARE'];
  const SPECIAL = [null, 'टेम्पो स्टैंड|TEMPO STAND', 'चांदनी टॉकीज़|CHANDNI TALKIES', 'सरस्वती विद्यालय|SARASWATI SCHOOL', 'पेट्रोल|PETROL · HAWA FREE', 'पुलिस चौकी|POLICE CHOWKI', 'बबलू मोटर्स|BABLOO MOTORS', 'बिमल पान पैलेस|BIMAL PAN PALACE', 'शुभ विवाह|SHUBH VIVAH'];
  const FONT = "'Baloo 2', Nunito, 'Noto Sans Devanagari', Arial, sans-serif";
  let hindiOk = null;
  function canHindi() { if (hindiOk != null) return hindiOk; try { const g = document.createElement('canvas').getContext('2d'); g.font = '40px ' + FONT; hindiOk = Math.abs(g.measureText('मि').width - g.measureText('\uffff\uffff').width) > 1 && Math.abs(g.measureText('चाय').width - g.measureText('पान').width) > 0.5; } catch (e) { hindiOk = false; } return hindiOk; }
  const css = h => '#' + h.toString(16).padStart(6, '0');

  /* one painted sheet of shop boards: 4 across, 16 down */
  function signAtlas(M) {
    const names = SHOPS.concat(SPECIAL.slice(1)); for (const l of M.labels) if (names.length < 64) names.push(l.name);
    V.nSign = names.length; V.labelCell = SHOPS.length + SPECIAL.length - 1;
    return tex(1024, 1024, (g) => {
      g.fillStyle = '#2a1533'; g.fillRect(0, 0, 1024, 1024); const hi = canHindi();
      names.forEach((nm, i) => {
        const x = (i % 4) * 256, y = ((i / 4) | 0) * 64, [a, b] = AWN[i % 6], parts = String(nm).split('|'), big = hi || parts.length < 2 ? parts[0] : parts[1], small = parts.length > 1 && hi ? parts[1] : '';
        g.fillStyle = css(a); g.fillRect(x, y, 256, 64); g.strokeStyle = css(b); g.lineWidth = 4; g.strokeRect(x + 4, y + 4, 248, 56);
        g.fillStyle = css(b); g.textAlign = 'center'; g.textBaseline = 'middle';
        let fs = small ? 30 : 34; g.font = '800 ' + fs + 'px ' + FONT; while (g.measureText(big).width > 232 && fs > 12) { fs -= 2; g.font = '800 ' + fs + 'px ' + FONT; }
        g.fillText(big, x + 128, y + (small ? 25 : 33)); if (small) { g.font = '800 13px Nunito, Arial, sans-serif'; g.fillText(small, x + 128, y + 49); }
      });
    });
  }
  const cellUV = i => { const c = i % 4, r = (i / 4) | 0; return [c / 4, 1 - (r + 1) / 16, (c + 1) / 4, 1 - (r + 1) / 16, (c + 1) / 4, 1 - r / 16, c / 4, 1 - r / 16]; };

  /* ---------- the town, built a piece at a time so the loading bar can move ---------- */
  const PLASTER = [0xf6dcb2, 0xf9c49c, 0xbfe6cf, 0xa6daee, 0xfab4b4, 0xfff0a0, 0xdcc8f4, 0xf2e8d8, 0xffb866, 0x7fd6c8, 0xff9aa6, 0xc8e684, 0x8fc4ff, 0xffd060, 0xf7a072, 0x9ad8b0];
  const hOf = (M, j) => M.t[j] !== G.BLD || M.sp[j] === 4 ? 0 : M.h[j] * 3.1;
  function buildChunk(M, cx, cy) {
    const mb = MB(), fb = MB(true), gb = MB(true), sb = MB(true), pb = MB(true), tt = M.t, T = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? G.BLD : tt[y * N + x];
    for (const b of [mb, fb, gb, sb, pb]) b.at(0, 0, 0, 0);
    const flat = (b, x0, z0, x1, z1, y, hex) => b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, true);
    const gflat = (x0, z0, x1, z1, y, cell, hex, rot) => { const q = Art.groundUV(cell); let u = [q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]]; if (rot) for (let k = 0; k < rot; k++) u = [u[2], u[3], u[4], u[5], u[6], u[7], u[0], u[1]]; gb.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex == null ? 0xffffff : hex, true, u); };
    const pool = (x, z, sx, sz, hex) => pb.quad([x - sx, 0.06, z + sz], [x + sx, 0.06, z + sz], [x + sx, 0.06, z - sz], [x - sx, 0.06, z - sz], hex, true);
    for (let ty = cy * 8; ty < cy * 8 + 8; ty++) for (let tx = cx * 8; tx < cx * 8 + 8; tx++) {
      const i = ty * N + tx, t = tt[i], x0 = tx * 10, z0 = ty * 10, hsh = (tx * 73 + ty * 151 + M.col[i]) & 255, h2 = (tx * 197 + ty * 89 + 13) & 255;
      const face = (d, u0, u1, y0, y1, out, hex, b, uv) => {       // a panel on side d of this tile, u across (-5..5, left to right seen from outside)
        const nx = DX[d], nz = DY[d], rx = nz, rz = -nx, cx2 = x0 + 5 + nx * (5 + out), cz2 = z0 + 5 + nz * (5 + out);
        (b || mb).quad([cx2 + rx * u0, y0, cz2 + rz * u0], [cx2 + rx * u1, y0, cz2 + rz * u1], [cx2 + rx * u1, y1, cz2 + rz * u1], [cx2 + rx * u0, y1, cz2 + rz * u0], hex, true, uv);
      };
      /* a box against side d: u across, y up, out from the wall; sizes w, hh, depth */
      const stick = (d, u, y, out, w, hh, dep, hex, top) => { const nx = DX[d], nz = DY[d], rx = nz, rz = -nx; mb.at(x0 + 5 + nx * (5 + out) + rx * u, 0, z0 + 5 + nz * (5 + out) + rz * u, 0); mb.box(0, y, 0, nx ? dep : w, hh, nx ? w : dep, hex, '', top); mb.at(0, 0, 0, 0); };
      if (t === G.BLD) {
        const sp = M.sp[i], fl = M.h[i], H = fl * 3.1, base = sp === 1 ? 0xfff0c8 : sp === 2 ? 0xf2a0c8 : sp === 3 ? 0xffe08a : sp === 5 ? 0xfff6e0 : sp === 6 ? 0x9ac4f4 : sp === 7 ? 0xffc890 : sp === 8 ? 0xffc23a : sp >= 10 ? 0xfff4e0 : PLASTER[hsh % PLASTER.length];
        if (sp === 4) {            // the petrol pump: a roof on pillars with the pumps under it
          for (const [px, pz] of [[1, 1], [9, 1], [1, 9], [9, 9]]) { mb.at(x0 + px, 0, z0 + pz, 0); mb.box(0, 2.1, 0, 0.4, 4.2, 0.4, 0xfff8e6); }
          mb.at(x0 + 5, 0, z0 + 5, 0); mb.box(0, 4.45, 0, 10, 0.5, 10, 0xe23d28, '', 0xfff3d6); mb.box(0, 0.9, 0, 0.9, 1.8, 0.6, 0xf5b301); mb.box(0, 1.3, -0.31, 0.5, 0.4, 0.02, 0x2c2a33, ''); mb.box(0, 0.12, 0, 2.4, 0.24, 1.4, 0xd9d2c2); mb.at(0, 0, 0, 0);
          gflat(x0, z0, x0 + 10, z0 + 10, 0, Art.GCELL.concrete); pool(x0 + 5, z0 + 5, 7, 7, 0xd0c498); continue;
        }
        for (let d = 0; d < 4; d++) {
          const j = (ty + DY[d]) * N + tx + DX[d], nt = T(tx + DX[d], ty + DY[d]), nb = nt === G.BLD ? hOf(M, j) : 0;
          if (nb >= H) continue;
          const street = nt === G.ROAD || nt === G.PLAZA, main = street && nt === G.ROAD && M.cls[j] >= 2, hd = (hsh + d * 37) & 255;
          const isShop = street && !sp && (main ? hd % 10 < 8 : hd % 10 < 3), special = street && sp && sp !== 9;
          for (let f = 0; f < fl; f++) {
            const y0 = f * 3.1, y1 = y0 + 3.1; if (y1 <= nb + 0.01) continue;
            let cell, tint = base, wide = 1, tall = 1;
            if (nt === G.BLD) cell = Art.CELL.side + (hd + f) % 4;
            else if (f === 0) {
              if (special) { cell = sp === 7 ? Art.CELL.bimal : sp === 5 ? Art.CELL.chowki : sp === 3 ? Art.CELL.school : sp === 6 ? Art.CELL.garage : sp === 2 ? Art.CELL.cinema : sp === 1 ? Art.CELL.stand : sp === 8 ? Art.CELL.lawn : Art.CELL.temple; tint = 0xffffff; if (sp === 7) wide = tall = 2; }
              else if (sp === 9) cell = Art.CELL.cottage;
              else if (isShop) { cell = Art.CELL.shop + hd % 8; tint = 0xffffff; }
              else cell = street ? Art.CELL.house + hd % 8 : (hd & 1 ? Art.CELL.side + hd % 4 : Art.CELL.house + hd % 8);
            } else if (sp === 7) cell = Art.CELL.bimalUp; else if (sp === 5) cell = Art.CELL.chowkiUp;
            else cell = fl >= 3 && !sp ? Art.CELL.flat + (hd + f) % 4 : Art.CELL.upper + (hd + f * 3) % 8;
            let uv = Art.facadeUV(cell, wide); if (tall === 2) { const q = Art.facadeUV(cell + 4, wide); uv = [q[0], q[1], q[2], q[3], uv[4], uv[5], uv[6], uv[7]]; }
            fb.shade(0, Math.max(H, 6), 0.9, 1.05); face(d, -5, 5, y0, y1, 0, tint, fb, uv); fb.shade();
            // a balcony where the storey has a door, a ledge under the rest
            if (f > 0 && nt !== G.BLD && cell >= Art.CELL.upper && cell < Art.CELL.upper + 8 && (cell - Art.CELL.upper) % 4 === 1) { stick(d, 0, y0 + 0.06, 0.5, 5.6, 0.12, 1.0, dim(base, 0.8)); stick(d, 0, y0 + 1.02, 0.96, 5.6, 0.07, 0.07, 0x3a3440); stick(d, 0, y0 + 0.5, 0.96, 5.5, 0.72, 0.04, dim(base, 0.72)); }
            else if (f > 0 && nt !== G.BLD && (hd + f) % 3 === 0) stick(d, 0, y0 + 0.02, 0.18, 10, 0.1, 0.36, dim(base, 0.85));
            if (f > 0 && street && (hd + f * 7) % 9 === 0) stick(d, ((hd >> 3) % 5) - 2, y0 + 1.0, 0.3, 0.9, 0.6, 0.6, 0xd6d2c8, 0xb8b4aa);        // an air conditioner
          }
          // the parapet round the roof
          { const nx = DX[d], nz = DY[d]; mb.at(x0 + 5 + nx * 4.88, 0, z0 + 5 + nz * 4.88, 0); mb.box(0, H + 0.3, 0, nx ? 0.24 : 10, 0.6, nx ? 10 : 0.24, dim(base, 0.93), '', dim(base, 0.7)); mb.at(0, 0, 0, 0); }
          if (nt === G.BLD) continue;
          const nx = DX[d], nz = DY[d], rx = nz, rz = -nx, ax = x0 + 5 + nx * 5, az = z0 + 5 + nz * 5, aw = AWN[(hsh + d) % 6];
          if (sp === 7 && street) {     // Bimal Pan Palace: a deep striped awning, a bench, a spittoon-free pavement, garlands, a counter that sticks out
            for (let k = 0; k < 8; k++) { const u0 = -5 + k * 1.25, u1 = u0 + 1.25, c = k & 1 ? 0xfff3d6 : 0xc8281e; mb.quad([ax + rx * u0 + nx * 2.2, 2.75, az + rz * u0 + nz * 2.2], [ax + rx * u1 + nx * 2.2, 2.75, az + rz * u1 + nz * 2.2], [ax + rx * u1, 3.35, az + rz * u1], [ax + rx * u0, 3.35, az + rz * u0], c, true); mb.quad([ax + rx * u0, 3.35, az + rz * u0], [ax + rx * u1, 3.35, az + rz * u1], [ax + rx * u1 + nx * 2.2, 2.75, az + rz * u1 + nz * 2.2], [ax + rx * u0 + nx * 2.2, 2.75, az + rz * u0 + nz * 2.2], dim(c, 0.7), true); mb.quad([ax + rx * u0 + nx * 2.2, 2.45, az + rz * u0 + nz * 2.2], [ax + rx * u1 + nx * 2.2, 2.45, az + rz * u1 + nz * 2.2], [ax + rx * u1 + nx * 2.2, 2.75, az + rz * u1 + nz * 2.2], [ax + rx * u0 + nx * 2.2, 2.75, az + rz * u0 + nz * 2.2], c, true); }
            for (const u of [-4.7, 4.7]) stick(d, u, 1.38, 2.1, 0.09, 2.76, 0.09, 0x2f6f5c);
            stick(d, 0, 0.93, 0.3, 8.4, 0.08, 0.6, 0xb07a44, 0xd9b45a); for (let k = 0; k < 7; k++) stick(d, 0.6 + k * 0.5, 1.1, 0.34, 0.24, 0.26, 0.24, [0xc8281e, 0xe9b44c, 0x3fa34d, 0xe85d9f, 0xf08a3a, 0xd6eef4, 0x8a5a2a][k], 0xc8281e); stick(d, -2.2, 1.02, 0.34, 2.0, 0.1, 0.44, 0xd9b45a, 0x3fb85a);
            stick(d, 3.6, 0.42, 1.2, 1.9, 0.08, 0.5, 0x7a4a2c); for (const u of [2.8, 4.4]) stick(d, u, 0.2, 1.2, 0.08, 0.4, 0.44, 0x5a3a22);
            for (let k = 0; k < 16; k++) { const u = -4.6 + k * 0.613, yy = 2.42 - Math.abs(Math.sin(k * 0.8)) * 0.3; stick(d, u, yy, 2.16, 0.16, 0.16, 0.16, k % 3 === 0 ? 0xfff4d8 : k % 3 === 1 ? 0xf59a1a : 0xffd23a); }
            face(d, -4.8, 4.8, 3.4, 5.0, 0.12, 0xffffff, sb, cellUV(SHOPS.length + 6)); stick(d, 0, 4.2, 0.05, 9.9, 1.8, 0.1, 0x2a1533);
            pool(ax + nx * 3, az + nz * 3, nx ? 4 : 6.5, nx ? 6.5 : 4, 0xe6c486); continue;
          }
          if (sp === 8) continue;
          if (isShop || (special && sp !== 3 && sp < 10)) {
            const open = !isShop || (hd % 8 !== 1 && hd % 8 !== 7), dep = 1.3 + (hd % 3) * 0.2;
            for (let k = 0; k < 4; k++) { const u0 = -4.5 + k * 2.25, u1 = u0 + 2.25, c = aw[k & 1]; mb.quad([ax + rx * u0 + nx * dep, 2.5, az + rz * u0 + nz * dep], [ax + rx * u1 + nx * dep, 2.5, az + rz * u1 + nz * dep], [ax + rx * u1, 3.0, az + rz * u1], [ax + rx * u0, 3.0, az + rz * u0], c, true); mb.quad([ax + rx * u0, 3.0, az + rz * u0], [ax + rx * u1, 3.0, az + rz * u1], [ax + rx * u1 + nx * dep, 2.5, az + rz * u1 + nz * dep], [ax + rx * u0 + nx * dep, 2.5, az + rz * u0 + nz * dep], dim(c, 0.72), true); mb.quad([ax + rx * u0 + nx * dep, 2.3, az + rz * u0 + nz * dep], [ax + rx * u1 + nx * dep, 2.3, az + rz * u1 + nz * dep], [ax + rx * u1 + nx * dep, 2.5, az + rz * u1 + nz * dep], [ax + rx * u0 + nx * dep, 2.5, az + rz * u0 + nz * dep], c, true); }
            let cell = sp && sp < 10 ? SHOPS.length + sp - 1 : (hsh + d * 3 + tx) % SHOPS.length;
            if (!sp || sp >= 10) for (let q = 0; q < M.labels.length; q++) { const lb = M.labels[q]; if (Math.abs(lb.x - tx) <= 1 && Math.abs(lb.y - ty) <= 1 && V.labelCell + q < V.nSign) cell = V.labelCell + q; }
            const big = sp === 2, bot = big ? Math.min(H - 2.3, 6.2) : 3.05, top = bot + (big ? 2.2 : 0.95), w = big ? 4.4 : 3.8;
            face(d, -w, w, bot, top, 0.14, 0xffffff, sb, cellUV(cell)); stick(d, 0, (bot + top) / 2, 0.06, w * 2 + 0.2, top - bot + 0.16, 0.12, 0x2a1533);
            if (open) pool(ax + nx * 2.4, az + nz * 2.4, nx ? 3.2 : 4.6, nx ? 4.6 : 3.2, [0xd8b878, 0xd6c8a0, 0xdcae58, 0xa0bcd8][hd % 4]);
            if (open && hd % 4 === 0) { stick(d, -3.4, 0.45, 0.7, 1.2, 0.9, 0.8, 0xc9a26a, K.FRUIT[hd % 6]); stick(d, 3.3, 0.3, 0.6, 0.9, 0.6, 0.7, 0x8a6a4a, K.FRUIT[(hd + 2) % 6]); }
          } else if (street && !sp) { const k = hd % 8, dxm = [70, 300, 200, 60, 330, 150, 220, 90][k], dw = k % 3 === 1 ? 150 : 96, u = (dxm + dw / 2) / 51.2 - 5; stick(d, u, 0.1, 0.35, dw / 51.2 + 0.5, 0.2, 0.7, 0xb9b0a0); }
          if (sp >= 10 && street) { for (const u of [-3.8, 3.8]) stick(d, u, 0.2, 0.5, 1.6, 0.4, 1.0, 0xe8862a); stick(d, 0, 0.12, 0.8, 5, 0.24, 1.6, 0xfff3e0); }
          if (sp === 3 && street) { for (const u of [-2.3, 2.3]) stick(d, u, 1.9, 0.25, 0.7, 3.8, 0.7, 0xc9603a, 0xfff1c2); }
          if (sp === 5 && street) { stick(d, 0, 3.2, 0.9, 6, 0.14, 1.8, 0x1e3a8a); for (const u of [-2.8, 2.8]) stick(d, u, 1.6, 1.7, 0.16, 3.2, 0.16, 0xfff6e0); face(d, -2.6, 2.6, 3.3, 4.2, 1.82, 0xffffff, sb, cellUV(SHOPS.length + 4)); stick(d, 3.9, 0.5, 0.6, 0.5, 1.0, 0.5, 0xb3201c, 0xfff6e0); pool(ax + nx * 2.4, az + nz * 2.4, 4, 4, 0xc8c0a0); }
        }
        if (sp === 9) { const r = (hsh & 1) ? 0xd9603a : 0xb5522d; mb.quad([x0, H, z0 + 10], [x0 + 10, H, z0 + 10], [x0 + 10, H + 2.2, z0 + 5], [x0, H + 2.2, z0 + 5], r, true); mb.quad([x0 + 10, H, z0], [x0, H, z0], [x0, H + 2.2, z0 + 5], [x0 + 10, H + 2.2, z0 + 5], dim(r, 0.85), true); mb.tri([x0, H, z0], [x0, H, z0 + 10], [x0, H + 2.2, z0 + 5], base, true); mb.tri([x0 + 10, H, z0 + 10], [x0 + 10, H, z0], [x0 + 10, H + 2.2, z0 + 5], base, true); }
        else if (sp === 8) { mb.at(x0 + 5, 0, z0 + 5, 0); mb.cyl(0, H, 0, 7.1, 2.6, base, 4, 0.2); mb.at(0, 0, 0, 0); }
        else {
          gflat(x0, z0, x0 + 10, z0 + 10, H, Art.GCELL.roof + hsh % 4, dim(base, 0.92), h2 & 3);
          if (sp === 1) { mb.at(x0 + 5, 0, z0 + 5, 0); mb.box(0, H + 0.25, 0, 10, 0.5, 10, 0xe2553a); mb.at(0, 0, 0, 0); }
          else if (sp >= 10) { mb.at(x0 + 5, 0, z0 + 5, 0);
            if (sp === 10) { mb.cyl(0, H, 0, 2.6, 1.2, 0xfff0d0, 8, 2.2); mb.cyl(0, H + 1.2, 0, 2.2, 2.2, 0xffe6c0, 8, 1.5); mb.cyl(0, H + 3.4, 0, 1.5, 1.8, 0xfff0d0, 8, 0.5); mb.cyl(0, H + 5.2, 0, 0.5, 0.5, 0xf5b301, 8, 0.3); mb.cyl(0, H + 5.7, 0, 0.06, 1.5, 0x6a6a70, 4); mb.box(0.45, H + 6.8, 0, 0.9, 0.55, 0.05, 0xff8a1a, ''); }
            else if (sp === 13) { mb.box(0, H + 1.2, 0, 3, 2.4, 3, 0xfff0d0); mb.box(0, H + 3.6, 0, 0.25, 2.4, 0.25, 0x8a5a3a); mb.box(0, H + 4.1, 0, 1.3, 0.25, 0.25, 0x8a5a3a); }
            else { const c = sp === 11 ? 0x3fa34d : 0xfff8ea; mb.cyl(0, H, 0, 2.8, 1.3, c, 10, 2.6); mb.cyl(0, H + 1.3, 0, 2.6, 1.1, c, 10, 1.9); mb.cyl(0, H + 2.4, 0, 1.9, 0.7, c, 10, 0.5); mb.cyl(0, H + 3.1, 0, 0.07, 1.2, 0xf5b301, 4); for (const [lx, lz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { mb.cyl(lx, H, lz, 0.4, 3, 0xfff8ea, 6); mb.cyl(lx, H + 3, lz, 0.5, 0.7, c, 6, 0.2); } }
            mb.at(0, 0, 0, 0); }
          else if (!sp || sp === 7) {
            const k = h2 % 10;
            if (k < 4) { mb.at(x0 + 2.5 + (h2 % 5), 0, z0 + 2.5 + ((h2 >> 3) % 5), 0); for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) mb.box(lx, H + 0.5, lz, 0.1, 1, 0.1, 0x6a6a70); mb.cyl(0, H + 1, 0, 0.75, 1.3, h2 & 1 ? 0x2a6fdb : 0x2c2a33, 8, 0.75, h2 & 1 ? 0x4a8ff0 : 0x4a4850); mb.cyl(0, H + 2.3, 0, 0.3, 0.12, 0x2c2a33, 6); mb.at(0, 0, 0, 0); }
            if (k >= 3 && k < 6) { mb.at(x0 + 2.4, 0, z0 + 7.4, 0); mb.box(0, H + 1.2, 0, 3.2, 2.4, 3.2, dim(base, 0.95), '', dim(base, 0.75)); mb.box(0, H + 1.0, -1.62, 0.9, 2.0, 0.04, 0x7a4a2c, ''); mb.at(0, 0, 0, 0); }
            if (k === 6 || k === 7) { const zz = z0 + 3 + (h2 % 4); for (const xx of [x0 + 1.2, x0 + 8.8]) { mb.at(xx, 0, zz, 0); mb.box(0, H + 1, 0, 0.08, 2, 0.08, 0x8a8f96); } mb.at(0, 0, 0, 0); for (let c = 0; c < 6; c++) { const xx = x0 + 1.9 + c * 1.15, hh = 0.7 + ((h2 >> c) & 1) * 0.4, cc = K.SHIRT[(h2 + c * 3) % 10]; mb.quad([xx, H + 1.9 - hh, zz], [xx + 0.85, H + 1.9 - hh, zz], [xx + 0.85, H + 1.9, zz], [xx, H + 1.9, zz], cc, true); mb.quad([xx + 0.85, H + 1.9 - hh, zz], [xx, H + 1.9 - hh, zz], [xx, H + 1.9, zz], [xx + 0.85, H + 1.9, zz], dim(cc, 0.8), true); } }
            if (k === 8) { mb.at(x0 + 7, 0, z0 + 3, 0); mb.cyl(0, H, 0, 0.05, 1.1, 0x6a6a70, 4); mb.cyl(0, H + 1.0, 0.25, 0.1, 0.5, 0xd9d6ce, 8, 0.75); mb.at(0, 0, 0, 0); }
            if (fl >= 2 && h2 % 13 === 0) { mb.at(x0 + 5, 0, z0 + 5, (h2 & 1) * Math.PI / 2); for (const u of [-3, 3]) mb.box(u, H + 1.7, 0, 0.14, 3.4, 0.14, 0x4a4658); mb.at(0, 0, 0, 0); const q = cellUV((h2 >> 2) % SHOPS.length), horiz = !(h2 & 1); for (const s of [1, -1]) { const a = horiz ? [x0 + 5 - 3.4 * s, H + 1.6, z0 + 5 + 0.08 * s] : [x0 + 5 - 0.08 * s, H + 1.6, z0 + 5 - 3.4 * s], b = horiz ? [x0 + 5 + 3.4 * s, H + 1.6, z0 + 5 + 0.08 * s] : [x0 + 5 - 0.08 * s, H + 1.6, z0 + 5 + 3.4 * s]; sb.quad(a, b, [b[0], H + 3.4, b[2]], [a[0], H + 3.4, a[2]], 0xffffff, true, q); } }
          }
        }
        continue;
      }
      if (t === G.WATER) { gflat(x0, z0, x0 + 10, z0 + 10, -0.55, Art.GCELL.water, 0xffffff, h2 & 3); for (let d = 0; d < 4; d++) { const nt = T(tx + DX[d], ty + DY[d]); if (nt !== G.WATER) { const nx = DX[d], nz = DY[d], rx = nz, rz = -nx, ax = x0 + 5 + nx * 5, az = z0 + 5 + nz * 5; mb.quad([ax + rx * 5, -0.55, az + rz * 5], [ax - rx * 5, -0.55, az - rz * 5], [ax - rx * 5, 0, az - rz * 5], [ax + rx * 5, 0, az + rz * 5], 0xb98a5a, true); } } continue; }
      if (t === G.ROAD) {
        const R = (dx, dy) => T(tx + dx, ty + dy) === G.ROAD; let mask = 0; for (let d = 0; d < 4; d++) if (!R(DX[d], DY[d])) mask |= 1 << d;
        const sigN = [0, 1, 2, 3].some(d => { const x = tx + DX[d], y = ty + DY[d]; return x >= 0 && y >= 0 && x < N && y < N && M.sig[y * N + x]; });
        gflat(x0, z0, x0 + 10, z0 + 10, 0, mask ? Art.GCELL.road + mask : Art.GCELL.plain + (h2 % 7 < 4 ? 0 : h2 % 4), 0xffffff, mask ? 0 : h2 & 3);
        // where a building pokes into a junction, pave the little square at its corner
        if (!(mask & 3) && !R(1, 1)) cornerPave(mb, x0 + 10, z0 + 10, -1, -1); if (!(mask & 6) && !R(-1, 1)) cornerPave(mb, x0, z0 + 10, 1, -1); if (!(mask & 12) && !R(-1, -1)) cornerPave(mb, x0, z0, 1, 1); if (!(mask & 9) && !R(1, -1)) cornerPave(mb, x0 + 10, z0, -1, 1);
        const alongX = mask === 10, alongZ = mask === 5;
        if ((alongX || alongZ) && sigN && !M.sig[i]) for (let k = 0; k < 6; k++) { const u = 1.9 + k * 1.1; if (alongX) flat(mb, x0 + 3.2, z0 + u, x0 + 6.8, z0 + u + 0.6, 0.025, 0xfff6e0); else flat(mb, x0 + u, z0 + 3.2, x0 + u + 0.6, z0 + 6.8, 0.025, 0xfff6e0); }
        else if ((alongX || alongZ) && M.cls[i] < 2 && h2 % 19 === 0) for (let k = 0; k < 8; k++) { const u = 1.5 + k * 0.875, c = k & 1 ? 0xf2c318 : 0x26242c; mb.at(alongX ? x0 + 5 : x0 + u + 0.44, 0, alongX ? z0 + u + 0.44 : z0 + 5, 0); mb.box(0, 0.05, 0, alongX ? 0.7 : 0.875, 0.1, alongX ? 0.875 : 0.7, c); mb.at(0, 0, 0, 0); }
        if (!mask && M.cls[i] >= 2) { const hz = R(2, 0) && R(-2, 0), vt = R(0, 2) && R(0, -2); if (hz && !vt && (ty & 1)) for (const u of [1.5, 6.5]) flat(mb, x0 + u, z0 - 0.1, x0 + u + 2, z0 + 0.1, 0.02, 0xfff3d6); else if (vt && !hz && (tx & 1)) for (const u of [1.5, 6.5]) flat(mb, x0 - 0.1, z0 + u, x0 + 0.1, z0 + u + 2, 0.02, 0xfff3d6); }
        for (let d = 0; d < 4; d++) { const nt = T(tx + DX[d], ty + DY[d]); if (nt !== G.WATER) continue; const nx = DX[d], nz = DY[d], ax = x0 + 5 + nx * 4.85, az = z0 + 5 + nz * 4.85; mb.at(ax, 0, az, 0); mb.box(0, 0.55, 0, nx ? 0.3 : 10, 1.1, nx ? 10 : 0.3, 0xfff3d6); mb.box(0, 1.15, 0, nx ? 0.4 : 10, 0.14, nx ? 10 : 0.4, 0xe23d28); mb.at(0, 0, 0, 0); }
        if (M.sig[i]) for (const [px, pz] of [[0.6, 0.6], [9.4, 0.6], [0.6, 9.4], [9.4, 9.4]]) { mb.at(x0 + px, 0, z0 + pz, 0); mb.cyl(0, 0, 0, 0.1, 3.6, 0x3a3550, 5); mb.box(0, 3.3, 0, 0.36, 0.9, 0.36, 0x2c2a33); mb.at(0, 0, 0, 0); }
        /* wires overhead along one kerb, a pole every third square, and now and then bunting across the lane */
        if (alongX || alongZ) {
          const a = alongX ? tx : ty, side = ((alongX ? ty : tx) & 1) ? 0.75 : 9.25, ph = a % 3, yAt = f => 6.4 - Math.sin(Math.PI * ((ph + f) / 3)) * 0.55;
          const P3 = (f, o) => alongX ? [x0 + f * 10, yAt(f) + (o || 0), z0 + side] : [x0 + side, yAt(f) + (o || 0), z0 + f * 10];
          for (const o of [0]) for (let s = 0; s < 2; s++) { const p0 = P3(s / 2, o), p1 = P3((s + 1) / 2, o); mb.quad(p0, p1, [p1[0], p1[1] + 0.035, p1[2]], [p0[0], p0[1] + 0.035, p0[2]], 0x26242c, true); mb.quad(p1, p0, [p0[0], p0[1] + 0.035, p0[2]], [p1[0], p1[1] + 0.035, p1[2]], 0x26242c, true); }
          if (ph === 0) { mb.at(alongX ? x0 + 0.2 : x0 + side, 0, alongX ? z0 + side : z0 + 0.2, 0); mb.cyl(0, 0, 0, 0.11, 6.7, 0x7a7068, 6, 0.08); mb.box(0, 6.2, 0, alongX ? 0.1 : 1.3, 0.1, alongX ? 1.3 : 0.1, 0x5a5048); if (h2 % 3 === 0) mb.box(0, 4.6, 0, 0.5, 0.7, 0.4, 0x8a8f96); mb.at(0, 0, 0, 0); }
          if (M.cls[i] < 2 && h2 % 9 === 0) for (let k = 0; k < 9; k++) { const u = 0.6 + k, yy = 5.2 - Math.sin(Math.PI * (k + 0.5) / 9) * 0.6, c = [0xff3b4e, 0xffd23a, 0x3fd06a, 0x35b8ff, 0xff8a1a, 0xe85d9f][(k + h2) % 6], A2 = alongX ? [x0 + 5, yy, z0 + u] : [x0 + u, yy, z0 + 5], B2 = alongX ? [x0 + 5, yy, z0 + u + 0.8] : [x0 + u + 0.8, yy, z0 + 5], C2 = alongX ? [x0 + 5, yy - 0.7, z0 + u + 0.4] : [x0 + u + 0.4, yy - 0.7, z0 + 5]; mb.tri(A2, B2, C2, c, true); mb.tri(B2, A2, C2, dim(c, 0.85), true); }
        }
      } else {
        const cell = t === 0 ? Art.GCELL.dirt + (h2 & 1) : t === G.GRASS ? Art.GCELL.grass + (h2 & 1) : t === G.PLAZA ? Art.GCELL.plaza + ((tx + ty) & 1) : t === G.FIELD ? Art.GCELL.field : t === G.RAIL ? Art.GCELL.rail : Art.GCELL.dirt;
        gflat(x0, z0, x0 + 10, z0 + 10, 0, cell, 0xffffff, t === G.RAIL || t === G.FIELD ? 0 : h2 & 3);
        if (t === G.GRASS && h2 % 5 === 0) { mb.at(x0 + 2 + (h2 % 6), 0, z0 + 2 + ((h2 >> 3) % 6), 0); for (let k = 0; k < 3; k++) mb.cyl(Math.cos(k * 2.1) * 0.5, 0, Math.sin(k * 2.1) * 0.5, 0.55, 0.7, [0x3fae4a, 0x58c24a, 0x2f9a52][k], 6, 0.2); mb.at(0, 0, 0, 0); }
      }
      if (i === M.gz) { flat(mb, x0 + 1, z0 + 1, x0 + 9, z0 + 9, 0.03, 0xf5b301); flat(mb, x0 + 1.6, z0 + 1.6, x0 + 8.4, z0 + 8.4, 0.04, 0x2c2a33); }
      const Lp = M.pt[i]; if (Lp) for (const n of Lp) { const p = M.props[n]; if (p.k !== G.PK.tree && p.k !== G.PK.lamp && p.k !== G.PK.tower) continue; mb.at(p.x / P, 0, p.y / P, rad(p.a) + Math.PI / 2); if (p.k === G.PK.tree) K.tree(mb, n); else if (p.k === G.PK.lamp) { K.lamp(mb); const a = rad(p.a) + Math.PI / 2, lx = p.x / P + Math.sin(a) * 0.95, lz = p.y / P - Math.cos(a) * 0.95; pool(lx, lz, 6.5, 6.5, 0xd8c078); pb.quad([lx - 0.9, 3.6, lz], [lx + 0.9, 3.6, lz], [lx + 0.9, 5.4, lz], [lx - 0.9, 5.4, lz], 0xfff0c0, true); pb.quad([lx, 3.6, lz - 0.9], [lx, 3.6, lz + 0.9], [lx, 5.4, lz + 0.9], [lx, 5.4, lz - 0.9], 0xfff0c0, true); } else K.tower(mb); mb.at(0, 0, 0, 0); }
    }
    const grp = new THREE.Group(), add = (b, mat, cast, recv) => { if (!b.size) return; const m = new THREE.Mesh(b.geo(), mat); m.matrixAutoUpdate = false; m.castShadow = !!cast; m.receiveShadow = !!recv; grp.add(m); return m; };
    add(gb, V.matGnd, true, true); add(fb, V.matFac, true, true); add(mb, L.VC, true, true); add(sb, V.matSign); const pm = add(pb, V.matPool); if (pm) { pm.renderOrder = 2; pm.userData.pool = true; pm.visible = V.tod > 0; }
    grp.userData = { x: cx * 80 + 40, z: cy * 80 + 40, tris: mb.size + fb.size + gb.size + sb.size + pb.size };
    return grp;
  }
  /* a square of paving with two kerbs, tucked into the corner (x, z) of a road square; sx, sz point into the square */
  function cornerPave(mb, x, z, sx, sz) {
    const D = 1.45, K2 = 0.3, y = 0.022, q = (ax, az, bx, bz, hex) => { const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz); mb.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, true); };
    q(x, z, x + sx * (D - K2), z + sz * (D - K2), 0xc9b9a4);
    for (let k = 0; k < 3; k++) { const c = k & 1 ? 0xf2c318 : 0x26242c, a = k * D / 3, b = (k + 1) * D / 3; q(x + sx * (D - K2), z + sz * a, x + sx * D, z + sz * b, c); q(x + sx * a, z + sz * (D - K2), x + sx * Math.min(b, D - K2), z + sz * D, c); }
  }
  /* start building a town; call buildStep() until it returns 1 */
  function setMap(M) {
    for (const c of V.chunks) dropChunk(c);
    V.chunks = []; V.cmap = new Map(); V.M = M; if (V.matSign.map) V.matSign.map.dispose(); V.matSign.map = signAtlas(M); V.matSign.needsUpdate = true;
    { const c = M.spawn, cx = (c % N) >> 3, cy = ((c / N) | 0) >> 3, L = []; for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) if (x >= 0 && y >= 0 && x < N / 8 && y < N / 8) L.push([x, y]); V.build = { i: 0, L }; } V.propTile = -1; V.prev = new Map(); V.route = null; if (V.routeM) V.routeM.visible = false;
  }
  function dropChunk(c) { V.scene.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  function addChunk(x, y) { const g = buildChunk(V.M, x, y); g.userData.id = y * 64 + x; V.scene.add(g); V.chunks.push(g); V.cmap.set(g.userData.id, g); }
  function buildStep() { const b = V.build; if (!b) return 1; const [x, y] = b.L[b.i]; addChunk(x, y); b.i++; if (b.i >= b.L.length) { V.build = null; return 1; } return b.i / b.L.length; }
  /* the town is far too big to hold all at once: raise the blocks near the camera, one a frame, and let go of the far ones */
  function stream(mx, my) {
    const R = Math.ceil((V.far + 40) / 80), cx = Math.floor(mx / 80), cy = Math.floor(my / 80), NC = N / 8; let bx = -1, by = -1, bd = 1e9;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (x < 0 || y < 0 || x >= NC || y >= NC || V.cmap.has(y * 64 + x)) continue; const d = (x - cx) * (x - cx) + (y - cy) * (y - cy); if (d < bd && d <= R * R + 1) { bd = d; bx = x; by = y; } }
    if (bx >= 0) addChunk(bx, by);
    if (V.chunks.length > (2 * R + 3) * (2 * R + 3)) { let far = -1, fd = 0; V.chunks.forEach((c, k) => { const d = Math.max(Math.abs(c.userData.x / 80 - 0.5 - cx), Math.abs(c.userData.z / 80 - 0.5 - cy)); if (d > fd) { fd = d; far = k; } }); if (far >= 0 && fd > R + 1) { const c = V.chunks[far]; V.cmap.delete(c.userData.id); dropChunk(c); V.chunks.splice(far, 1); } }
  }

  /* ---------- set-up ---------- */
  const VPAINT = [
    [0xe23d28, 0x2a6fdb, 0xf1ead8, 0xf5b301, 0x1f8a70, 0xb23a8a],
    [[0xf5b301, 0x2c2a33, 0x3fa34d], [0x3fa34d, 0xf5e9c8, 0xf5b301], [0x12a5b5, 0xfff3d6, 0xe23d28], [0xe85d9f, 0xfff3d6, 0x12a5b5], [0xff7a1a, 0x2a1533, 0xfff3d6], [0x7b4fd6, 0xf5e9c8, 0xf5b301]],
    [0xf1ead8, 0xe23d28, 0x3657c9, 0xf5b301, 0x2fa37a, 0x7b4fd6],
    [0x2c2a33, 0xe23d28, 0x2a6fdb, 0x3fa34d, 0xf5b301, 0xb23a8a],
    [[0x2a6fdb, 0xf5b301], [0xe23d28, 0xfff3d6], [0x3fa34d, 0xf5b301], [0xff7a1a, 0x2a6fdb], [0xf1ead8, 0xe23d28], [0x7b4fd6, 0xf5b301]],
    [[0xf4f0e6, 0x2a4a9a, 1], [0x5a7a3a, 0x3a4a2a, 0], [0x8a6a4a, 0x4a3a2a, 0], [0x3a6a8a, 0x2a3a4a, 0], [0xb23a3a, 0x3a2a2a, 0], [0x7b4fd6, 0xf5b301, 0]]];
  const geoCache = {};
  function vehGeo(k, pn) { const key = k * 8 + pn; if (geoCache[key]) return geoCache[key]; const c = VPAINT[k][pn % 6]; let g;
    if (k === 0) g = K.scooterGeo(c); else if (k === 1) { const m = MB(); m.at(0, 0, 0, 0); K.autoParts(m, c[0], c[1], c[2], true); g = m.geo(); } else if (k === 2) g = K.carGeo(c, c); else if (k === 3) g = K.cycleGeo(c); else if (k === 4) g = K.tempoGeo(c[0], c[1]); else g = K.jeepGeo(c[0], c[1], c[2]);
    return (geoCache[key] = g); }
  const PKEYS = ['stall', 'crate', 'matka', 'cone', 'cutout', null, null, 'bench', 'ramp', 'cart', 'bin', null, 'charpai', 'sign'];
  const dummy = new THREE.Object3D(), col = new THREE.Color(), m4 = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB2 = new THREE.Matrix4(), mR = new THREE.Matrix4(), v3 = new THREE.Vector3();
  function init(canvas) {
    V.ren = L.renderer(canvas, { maxDpr: 2 }); V.ren.shadowMap.enabled = true; V.ren.shadowMap.type = THREE.PCFShadowMap; V.ren.toneMapping = THREE.NoToneMapping;
    V.scene = new THREE.Scene(); V.scene.fog = new THREE.Fog(0xf3dcb4, 60, 210);
    V.li = L.lights(V.scene, { sky: 0xfff6e6, ground: 0xb08a5a, hemi: 1.55, sun: 0xfff1d0, power: 2.3, pos: [-40, 70, 30] }); V.li.sun.castShadow = false; V.sunDir = new THREE.Vector3(-40, 70, 30).normalize();
    V.li.rim = new THREE.DirectionalLight(0x9fd0ff, 0.5); V.li.rim.position.set(50, 30, -40); V.scene.add(V.li.rim);
    V.cam = new THREE.PerspectiveCamera(60, 1, 0.3, 320);
    { const f = Art.facade(), gr = Art.ground(); V.texMem = (2048 * 2048 * 4 * 1.33 * 2 + 1024 * 1024 * 4 * 1.33 * 2 + 3 * 1024 * 512 * 4) / 1048576;
      V.glowMap = f.glow; V.matFac = new THREE.MeshLambertMaterial({ map: f.map, vertexColors: true, emissive: 0x000000, emissiveMap: null, emissiveIntensity: 0 });
      V.matGnd = new THREE.MeshLambertMaterial({ map: gr.map, vertexColors: true });
      V.matPool = new THREE.MeshBasicMaterial({ map: Art.glowTex(), vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }); }
    V.matSign = new THREE.MeshBasicMaterial({ map: null });
    V.skies = [null, null, null];
    // vehicles: one body each; the geometry is swapped when the kind or paint changes
    V.veh = []; for (let i = 0; i < G.NV; i++) { const g = new THREE.Group(), body = new THREE.Mesh(vehGeo(0, 0), L.VC); body.castShadow = true; g.add(body); g.visible = false; V.scene.add(g); V.veh.push({ g, body, key: -1, roll: 0 }); }
    V.cows = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(i ? V.cows[0].geometry : K.cowGeo(), L.VC); m.visible = false; V.scene.add(m); V.cows.push(m); }
    V.dogs = []; for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(K.dogGeo(i ? 0x8a6a4a : 0xd9b98a, i ? 0x5a4030 : 0x9a7a52), L.VC); m.visible = false; V.scene.add(m); V.dogs.push(m); }
    V.goat = new THREE.Mesh(K.goatGeo(), L.VC); V.goat.visible = false; V.scene.add(V.goat);
    // people: every body part is one box in a single instanced mesh
    V.boxM = new THREE.InstancedMesh(roundBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), NBOX); V.boxM.frustumCulled = false; V.boxM.castShadow = true; V.boxM.setColorAt(0, col.set(0xffffff)); V.scene.add(V.boxM);
    // loose things in the street, drawn only near the camera
    V.props = PKEYS.map((k, i) => { if (!k) return null; const im = new THREE.InstancedMesh(k === 'cart' ? K.cartGeo() : K.PROP[k](i), L.VC, k === 'ramp' ? 8 : 90); im.frustumCulled = false; im.count = 0; im.castShadow = true; V.scene.add(im); return im; });
    V.vendM = new THREE.InstancedMesh(K.PROP.vendor(), L.VC, 8); V.vendM.frustumCulled = false; V.vendM.count = 0; V.scene.add(V.vendM);
    V.samM = new THREE.InstancedMesh(K.PROP.samosa(), new THREE.MeshBasicMaterial({ vertexColors: true }), 30); V.samM.frustumCulled = false; V.scene.add(V.samM);
    V.carry = [0, 1].map(() => { const g = new THREE.Group(), a = new THREE.Mesh(K.PROP.crate(), L.VC), b = new THREE.Mesh(K.PROP.matka(), L.VC); g.add(a, b); g.visible = false; V.scene.add(g); return { g, a, b }; });
    V.fly = []; for (let i = 0; i < G.NJ; i++) { const g = new THREE.Group(), a = new THREE.Mesh(V.carry[0].a.geometry, L.VC), b = new THREE.Mesh(V.carry[0].b.geometry, L.VC), c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 })); g.add(a, b, c); g.visible = false; V.scene.add(g); V.fly.push({ g, a, b, c }); }
    V.sigM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.28, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 64); V.sigM.frustumCulled = false; V.sigM.count = 0; V.sigM.setColorAt(0, col.set(0xffffff)); V.scene.add(V.sigM);
    { const t = tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(20,10,30,.6)'); gr.addColorStop(0.6, 'rgba(20,10,30,.38)'); gr.addColorStop(1, 'rgba(20,10,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
      const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
      V.shadowM = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 64); V.shadowM.frustumCulled = false; V.shadowM.renderOrder = 1; V.scene.add(V.shadowM);
      const lt = tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 60, 2, 32, 30, 34); gr.addColorStop(0, 'rgba(255,240,180,.9)'); gr.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
      const lg = new THREE.PlaneGeometry(1, 1); lg.rotateX(-Math.PI / 2);
      V.lightM = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), G.NV + 24); V.lightM.frustumCulled = false; V.lightM.renderOrder = 2; V.lightM.count = 0; V.scene.add(V.lightM); }
    // where to go next: a tall beam and a ring; smaller markers for jobs and shops
    V.beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, fog: false })); V.beam.visible = false; V.beam.renderOrder = 3; V.scene.add(V.beam);
    V.ring = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.22, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd23a, fog: false })); V.ring.rotation.x = Math.PI / 2; V.ring.visible = false; V.scene.add(V.ring);
    V.marks = []; for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(V.geoMark || (V.geoMark = new THREE.OctahedronGeometry(0.55)), new THREE.MeshBasicMaterial({ color: 0xffffff })); m.visible = false; V.scene.add(m); V.marks.push(m); }
    V.routeM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x12d5e5, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); V.routeM.frustumCulled = false; V.routeM.visible = false; V.scene.add(V.routeM);
    V.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); V.tag.visible = false; V.tag.renderOrder = 9; V.scene.add(V.tag);
    // particles: dust, smoke, sparks, fruit, splashes and confetti in one cloud of soft points
    { const n = 360, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 400 } },
        vertexShader: 'attribute vec4 aCol; attribute float aSize; varying vec4 vCol; uniform float uScale; void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(0.1, -mv.z); }',
        fragmentShader: 'varying vec4 vCol; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vCol.rgb, vCol.a * smoothstep(0.5, 0.3, d));\n#include <colorspace_fragment>\n}' });
      V.pts = new THREE.Points(geo, mat); V.pts.frustumCulled = false; V.pts.renderOrder = 4; V.scene.add(V.pts);
      V.pp = Array.from({ length: n }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, r: 1, gg: 1, b: 1, a: 1, s0: 0.3, s1: 0.3 })); V.ppi = 0; }
    setTod(0); resize(); return V;
  }
  function setTag(text) { if (V.tagText === text) return; V.tagText = text; const t = tex(256, 64, (g) => { g.font = '900 30px Nunito, Arial, sans-serif'; const w = Math.min(244, g.measureText(text).width + 28); g.fillStyle = 'rgba(42,21,51,.85)'; g.beginPath(); g.roundRect ? g.roundRect(128 - w / 2, 10, w, 44, 14) : g.rect(128 - w / 2, 10, w, 44); g.fill(); g.fillStyle = '#ffd23a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33, 230); }); if (V.tag.material.map) V.tag.material.map.dispose(); V.tag.material.map = t; V.tag.material.needsUpdate = true; V.tag.scale.set(4, 1, 1); }
  /* 0 afternoon, 1 golden hour, 2 night */
  function setTod(k) {
    V.tod = k; const li = V.li, f = [0xf6e8cc, 0xffd096, 0x283464][k];
    if (!V.skies[k]) { V.skies[k] = Art.sky(k); V.skies[k].mapping = THREE.UVMapping; V.skies[k].needsUpdate = true; }
    if (!V.dome) { V.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false })); V.dome.renderOrder = -10; V.dome.frustumCulled = false; V.scene.add(V.dome); }
    V.dome.material.map = V.skies[k]; V.dome.material.needsUpdate = true; V.scene.background = new THREE.Color(f); V.scene.fog.color.set(f);
    { const g = k ? V.glowMap : null; if (V.matFac.emissiveMap !== g) { V.matFac.emissiveMap = g; V.matFac.emissive.set(g ? 0xffffff : 0); V.matFac.needsUpdate = true; } }
    li.hemi.intensity = [1.55, 1.75, 1.35][k]; li.hemi.color.set([0xfff6e6, 0xffe6cc, 0x8fa8ff][k]); li.hemi.groundColor.set([0xc09a6a, 0xd09a70, 0x3a3a6a][k]);
    li.sun.intensity = [2.5, 2.6, 0.8][k]; li.sun.color.set([0xfff1d0, 0xffb060, 0xa8c0ff][k]); V.sunDir.set(...[[-38, 70, 26], [-64, 40, 24], [30, 60, -30]][k]).normalize();
    li.rim.intensity = [0.45, 0.4, 0.3][k]; li.rim.color.set([0x9fd0ff, 0x8f9aff, 0x6a7aff][k]);
    V.matFac.emissiveIntensity = [0, 0.5, 1.2][k]; V.matPool.opacity = [0, 0.3, 0.8][k];
    V.matSign.color.set([0xffffff, 0xfff0e0, 0xf4f0ff][k]); V.samM.material.color.set(0xffffff);
    for (const c of V.chunks) for (const m of c.children) if (m.userData.pool) m.visible = k > 0;
    const vg = document.getElementById('grade'); if (vg) vg.dataset.tod = k;
  }
  function setQuality(q) {
    V.q = q; V.far = q === 'low' ? 150 : q === 'high' ? 270 : 210; V.propR = q === 'low' ? 6 : q === 'high' ? 10 : 8; V.scene.fog.near = V.far * 0.34; V.scene.fog.far = V.far; V.cam.far = V.far + 60; V.cam.updateProjectionMatrix(); V.ren.setPixelRatio(q === 'low' ? 1 : Math.min(q === 'high' ? 2 : 1.5, window.devicePixelRatio || 1)); V.propTile = -1;
    const sun = V.li.sun, on = q !== 'low', sz = q === 'high' ? 2048 : 1024, box = q === 'high' ? 46 : 30; V.shBox = box;
    sun.castShadow = on; if (on) { if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } Object.assign(sun.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 10, far: 260 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; if ('intensity' in sun.shadow) sun.shadow.intensity = 0.62; }
    V.shadowM.visible = !on; { const an = q === 'high' ? 4 : 1; for (const m of [V.matFac, V.matGnd]) if (m.map.anisotropy !== an) { m.map.anisotropy = an; m.map.needsUpdate = true; } }
    const vg = document.getElementById('grade'); if (vg) vg.hidden = q === 'low';
    resize();
  }
  function resize() { const w = window.innerWidth, h = window.innerHeight; V.ren.setSize(w, h, false); V.cam.aspect = w / h; V.cam.fov = w / h < 1 ? 74 : 60; V.cam.updateProjectionMatrix(); V.pts.material.uniforms.uScale.value = h * 0.9; }

  /* ---------- particles ---------- */
  function puff(x, y, z, n, o) {
    if (V.q === 'low') n = Math.ceil(n / 2);
    for (let k = 0; k < n; k++) { const p = V.pp[V.ppi]; V.ppi = (V.ppi + 1) % V.pp.length; const a = Math.random() * TAU, sp = (o.sp || 1) * (0.4 + Math.random() * 0.8), c = o.cols ? o.cols[(Math.random() * o.cols.length) | 0] : o.c; col.set(c);
      p.x = x + (Math.random() - 0.5) * (o.spread || 0.4); p.y = y + Math.random() * (o.h || 0.3); p.z = z + (Math.random() - 0.5) * (o.spread || 0.4); p.vx = Math.cos(a) * sp + (o.vx || 0); p.vz = Math.sin(a) * sp + (o.vz || 0); p.vy = (o.up || 1) * (0.5 + Math.random());
      p.g = o.g == null ? 6 : o.g; p.drag = o.drag || 1; p.r = col.r; p.gg = col.g; p.b = col.b; p.a = o.a || 1; p.s0 = o.s0 || 0.3; p.s1 = o.s1 == null ? p.s0 : o.s1; p.max = p.life = (o.life || 0.8) * (0.7 + Math.random() * 0.6); }
  }
  const FXK = {
    dust: { c: 0xd9b98a, sp: 1.6, up: 1.2, g: 1, drag: 2, life: 0.7, s0: 0.5, s1: 1.4, a: 0.6 }, smoke: { c: 0x4a4658, sp: 0.5, up: 2, g: -1, drag: 1, life: 1.2, s0: 0.5, s1: 1.6, a: 0.55 },
    spark: { cols: [0xffe14a, 0xff9a1a, 0xfff8e6], sp: 5, up: 4, g: 12, life: 0.5, s0: 0.22, s1: 0.05 }, fruit: { cols: K.FRUIT, sp: 4.5, up: 6, g: 14, life: 1.3, s0: 0.42, s1: 0.36 },
    wood: { cols: [0xc9a26a, 0x9a6a3a, 0xd9b47a], sp: 4, up: 5, g: 14, life: 1.1, s0: 0.4, s1: 0.3 }, clay: { cols: [0xb5522d, 0xc9642f, 0x8a3a1d], sp: 4, up: 5, g: 14, life: 1.1, s0: 0.36, s1: 0.26 },
    splash: { cols: [0x8fe0ff, 0xffffff, 0x4fc3e8], sp: 3.5, up: 8, g: 14, life: 1.1, s0: 0.4, s1: 0.2, spread: 1.6 }, bang: { cols: [0xfff8e6, 0xffe14a, 0xff7a1a, 0xff3b30], sp: 9, up: 6, g: 8, life: 0.7, s0: 0.5, s1: 0.1 },
    conf: { cols: [0xff3b4e, 0xffd23a, 0x4fe06a, 0x35b8ff, 0xb45cff, 0xff8a1a], sp: 4, up: 9, g: 7, drag: 1.2, life: 2.2, s0: 0.3, s1: 0.26, spread: 3 }, paper: { cols: [0x7b4fd6, 0xf5b301, 0xe0a877], sp: 4, up: 5, g: 10, life: 1.2, s0: 0.42, s1: 0.3 },
    star: { cols: [0xffe14a, 0xfff8e6], sp: 2.4, up: 3, g: 2, life: 0.6, s0: 0.3, s1: 0.05 }
  };
  const fxAt = (kind, x, y, z, n) => puff(x, y, z, n, FXK[kind]);
  /* something happened in the game: throw up the right cloud */
  function event(e, S) {
    const M = V.M, at = (o, h, kind, n) => fxAt(kind, o.x / P, h, o.y / P, n);
    switch (e.t) {
      case 'scat': { const p = M.props[e.i], k = p.k; at(p, 0.6, k === 0 || k === 9 ? 'fruit' : k === 2 ? 'clay' : k === 4 || k === 13 ? 'paper' : 'wood', k === 0 ? 26 : 14); at(p, 0.2, 'dust', 6); break; }
      case 'crash': case 'bump': { const v = S.v[e.i]; if (v) { at(v, 0.7, 'spark', e.big ? 16 : 7); at(v, 0.3, 'dust', 5); if (e.big) V.shake = Math.max(V.shake, 0.5); } break; }
      case 'hit': case 'ouch': { const q = e.t === 'hit' ? S.q[e.i] : S.p[e.i]; if (q) at(q, 1.2, 'star', 10); break; }
      case 'land': { const q = S.q[e.i]; if (q) at(q, 0.1, 'dust', 8); break; }
      case 'pland': case 'jump': case 'exit': case 'borrow': { const p = S.p[e.i]; if (p) at(p, 0.1, 'dust', e.t === 'jump' ? 3 : 6); break; }
      case 'vland': { const v = S.v[e.i]; if (v) { at(v, 0.2, 'dust', 16); V.shake = Math.max(V.shake, 0.35); } break; }
      case 'dip': fxAt('splash', e.x / P, -0.2, e.y / P, 30); break;
      case 'bang': fxAt('bang', e.x / P, 0.4, e.y / P, 40); fxAt('smoke', e.x / P, 0.6, e.y / P, 8); V.shake = Math.max(V.shake, 0.4); break;
      case 'smash': fxAt(e.k === 2 ? 'clay' : 'wood', e.x / P, 0.4, e.y / P, 16); break;
      case 'sam': case 'paid': case 'cp': case 'snack': { const p = S.p[e.i]; if (p) at(p, 1.4, 'star', 12); break; }
      case 'win': { const p = S.p[0]; at(p, 2, 'conf', 60); break; }
      case 'paint': { const p = S.p[e.i]; at(p, 1, 'conf', 30); break; }
      case 'moo': { const q = S.q[e.i]; if (q) at(q, 1.5, 'star', 5); break; }
    }
  }

  /* ---------- people: every part is one soft-cornered block in a single instanced mesh ---------- */
  const NBOX = 900;
  function roundBox() {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), pos = g.attributes.position, nor = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3(), r = 0.62;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); const s = v.clone().normalize(); v.lerp(s.clone().multiplyScalar(0.6), r); n.lerp(s, 0.8).normalize(); pos.setXYZ(i, v.x, v.y, v.z); nor.setXYZ(i, n.x, n.y, n.z); }
    return g;
  }
  let nb = 0;
  function part(root, px, py, pz, rx, rz, sx, sy, sz, oy, c, oz) {
    if (nb >= NBOX) return;
    mA.makeTranslation(px, py, pz); m4.multiplyMatrices(root, mA);
    if (rx) { mA.makeRotationX(rx); m4.multiply(mA); } if (rz) { mA.makeRotationZ(rz); m4.multiply(mA); }
    mA.makeTranslation(0, oy, oz || 0); m4.multiply(mA); mA.makeScale(sx, sy, sz); m4.multiply(mA);
    V.boxM.setMatrixAt(nb, m4); V.boxM.setColorAt(nb, col.set(c)); nb++;
  }
  /* o: x, y, z (metres), a (game angle, radians), pose, t (phase), look {shirt, pants, skin, hair, hat, hatc, style, long}, sc.
     style: 0 shirt and trousers, 1 kurta, 2 sari, 3 kurta with a dupatta. The front of a person is -z. */
  function person(o) {
    const lk = o.look, t = o.t || 0, st = lk.style || 0; let y = o.y || 0, la = 0, ra = 0, ll = 0, rl = 0, raz = 0, laz = 0, lean = 0, bob = 0;
    dummy.position.set(o.x, y, o.z); dummy.rotation.set(0, -o.a - Math.PI / 2, 0); dummy.scale.setScalar(o.sc || 1);
    switch (o.pose) {
      case 1: ll = Math.sin(t) * 0.55; rl = -ll; la = -ll * 0.7; ra = ll * 0.7; bob = Math.abs(Math.cos(t)) * 0.03; break;
      case 2: ll = Math.sin(t) * 1.0; rl = -ll; la = -ll * 1.1; ra = ll * 1.1; lean = -0.16; bob = Math.abs(Math.cos(t)) * 0.06; break;
      case 3: dummy.rotation.set(t * 1.3, -o.a - Math.PI / 2 + t * 0.7, t * 0.9); dummy.position.y = y + 0.8; ll = 0.9 + Math.sin(t * 3) * 0.5; rl = -0.7 + Math.cos(t * 3) * 0.5; la = 2.4 + Math.sin(t * 4) * 0.6; ra = 2.6 + Math.cos(t * 4) * 0.6; raz = 0.5; laz = -0.5; break;
      case 4: dummy.rotation.set(-Math.PI / 2, -o.a - Math.PI / 2, 0); dummy.position.y = y + 0.16; la = 2.6; ra = 2.9; laz = -0.6; raz = 0.6; ll = 0.2; rl = -0.2; break;
      case 5: ll = rl = 1.3; la = ra = 1.05; lean = -0.1; break;
      case 6: ra = 3.0 + Math.sin(t * 3) * 0.35; raz = 0.25; break;
      case 7: dummy.rotation.set(Math.PI / 2, -o.a - Math.PI / 2, 0); dummy.position.y = y + 0.4; ll = Math.sin(t * 2.4) * 0.8; rl = -ll; la = 2.2 + Math.sin(t * 3) * 0.6; ra = 2.2 - Math.sin(t * 3) * 0.6; break;
      case 8: ra = 2.8 + Math.sin(t * 2) * 0.4; raz = 0.3; break;
      case 9: la = ra = 1.3 + Math.sin(t * 2) * 0.25; ll = Math.sin(t) * 0.5; rl = -ll; break;
      case 10: la = ra = 2.5; laz = -0.3; raz = 0.3; ll = Math.sin(t) * 0.6; rl = -ll; break;
      case 11: ra = 1.5 - Math.min(1, Math.max(0, o.k || 0)) * 1.4 + 1.4; raz = 0; break;
      default: la = Math.sin(t * 0.25) * 0.04; ra = -la;
    }
    if (bob) dummy.position.y += bob; if (lean) dummy.rotation.x += lean;
    dummy.updateMatrix(); mR.copy(dummy.matrix);
    const slv = lk.sleeve || lk.shirt, shoe = lk.shoe || 0x2c2a33;
    if (st === 2) {                                   // a sari: one long skirt that sways, a blouse, the pallu over one shoulder
      const sw = (ll + rl) * 0.5 + (ll - rl) * 0.12;
      part(mR, 0, 0.92, 0, sw * 0.5, 0, 0.44, 0.92, 0.34, -0.44, lk.shirt); part(mR, 0, 0.1, -0.02, 0, 0, 0.3, 0.08, 0.36, 0, shoe);
      part(mR, 0, 1.14, 0, 0, 0, 0.4, 0.5, 0.25, 0, lk.hatc || 0xb23a8a); part(mR, 0.02, 1.2, 0, 0, -0.62, 0.15, 0.66, 0.29, 0, lk.shirt); part(mR, 0.2, 1.3, 0.13, 0.12, 0, 0.14, 0.7, 0.05, -0.3, lk.shirt);
    } else {
      part(mR, -0.105, 0.86, 0, ll, 0, 0.17, 0.82, 0.19, -0.41, lk.pants); part(mR, 0.105, 0.86, 0, rl, 0, 0.17, 0.82, 0.19, -0.41, lk.pants);
      part(mR, -0.105, 0.86, 0, ll, 0, 0.16, 0.1, 0.3, -0.8, shoe, -0.05); part(mR, 0.105, 0.86, 0, rl, 0, 0.16, 0.1, 0.3, -0.8, shoe, -0.05);
      part(mR, 0, 0.9, 0, 0, 0, 0.4, 0.24, 0.24, 0, st ? lk.shirt : lk.pants);
      part(mR, 0, 1.17, 0, 0, 0, 0.44, 0.54, 0.26, 0, lk.shirt);
      if (st === 1 || st === 3) part(mR, 0, 0.74, 0, (ll + rl) * 0.2, 0, 0.42, 0.34, 0.25, 0, lk.shirt);
      if (st === 3) { part(mR, 0, 1.36, -0.02, 0, 0, 0.5, 0.1, 0.3, 0, lk.hatc || 0xf5b301); part(mR, -0.19, 1.34, 0.12, 0.1, 0, 0.1, 0.62, 0.04, -0.3, lk.hatc || 0xf5b301); }
      if (lk.belt) part(mR, 0, 0.98, 0, 0, 0, 0.45, 0.07, 0.27, 0, lk.belt);
    }
    part(mR, -0.29, 1.4, 0, la, laz, 0.13, 0.3, 0.15, -0.14, slv); part(mR, 0.29, 1.4, 0, ra, raz, 0.13, 0.3, 0.15, -0.14, slv);
    part(mR, -0.29, 1.4, 0, la, laz, 0.1, 0.34, 0.11, -0.42, lk.skin); part(mR, 0.29, 1.4, 0, ra, raz, 0.1, 0.34, 0.11, -0.42, lk.skin);
    part(mR, 0, 1.46, 0, 0, 0, 0.12, 0.1, 0.12, 0, lk.skin);
    part(mR, 0, 1.62, 0, 0, 0, 0.27, 0.3, 0.27, 0, lk.skin);
    part(mR, 0, 1.7, 0.03, 0, 0, 0.3, 0.2, 0.29, 0, lk.hair); part(mR, 0, 1.6, 0.11, 0, 0, 0.28, lk.long ? 0.46 : 0.26, 0.12, lk.long ? -0.08 : 0, lk.hair);
    part(mR, -0.06, 1.63, -0.125, 0, 0, 0.04, 0.05, 0.03, 0, 0x1d1b22); part(mR, 0.06, 1.63, -0.125, 0, 0, 0.04, 0.05, 0.03, 0, 0x1d1b22);
    if (lk.tache) part(mR, 0, 1.555, -0.13, 0, 0, 0.12, 0.03, 0.03, 0, lk.hair);
    if (lk.hat === 1) { part(mR, 0, 1.79, 0, 0, 0, 0.31, 0.12, 0.33, 0, lk.hatc); part(mR, 0, 1.77, -0.2, 0, 0, 0.26, 0.03, 0.16, 0, lk.hatc); }          // cap
    else if (lk.hat === 2) { part(mR, 0, 1.82, 0.01, 0, 0, 0.36, 0.2, 0.36, 0, lk.hatc); part(mR, 0.1, 1.95, 0.08, 0, 0, 0.14, 0.14, 0.14, 0, lk.hatc); }    // pagdi
    else if (lk.hat === 3) { part(mR, 0, 1.79, 0, 0, 0, 0.56, 0.04, 0.56, 0, lk.hatc); part(mR, 0, 1.85, 0, 0, 0, 0.28, 0.14, 0.28, 0, lk.hatc); }           // sun hat
    else if (lk.hat === 4) { part(mR, 0, 1.75, 0.01, 0, 0, 0.34, 0.26, 0.35, 0, lk.hatc); }                                                                  // helmet
    else if (lk.hat === 5) { part(mR, 0, 1.87, 0, 0, 0, 0.2, 0.26, 0.2, 0, lk.hatc); part(mR, 0, 2.03, 0, 0, 0, 0.08, 0.1, 0.08, 0, 0xf5b301); }             // party hat
    if (o.item === 1) part(mR, 0, 1.15, -0.32, 0, 0, 0.5, 0.36, 0.3, 0, 0xc98d3a);                                                                          // a drum
  }
  const SKIN = K.SKIN, SHIRT = K.SHIRT, PANTS = K.PANTS;
  const LOOKS = new Map();
  const lookOf = (lk, k) => { if (k === 1) return COP; if (k === 5) return THIEF; if (k === 7) return BAND; let o = LOOKS.get(lk); if (!o) { const st = [0, 0, 0, 1, 1, 2, 2, 3][(lk >> 5) & 7], grey = (lk >> 2) % 9 === 0; o = { shirt: st === 2 ? SARI[lk % 8] : SHIRT[lk % 10], pants: st === 1 || st === 3 ? 0xf1ead8 : PANTS[(lk >> 4) % 5], skin: SKIN[(lk >> 7) % 4], hair: grey ? 0xcfc8bc : (lk >> 9) & 1 ? 0x2c2a33 : 0x3a2a22, hat: st >= 2 ? 0 : (lk >> 10) % 7 === 0 ? 3 : (lk >> 10) % 7 === 1 ? 2 : (lk >> 10) % 7 === 2 ? 1 : 0, hatc: st >= 2 ? SARI[(lk >> 3) % 8] : SHIRT[(lk >> 3) % 10], style: st, long: st >= 2, tache: st < 2 && (lk & 3) === 1, sleeve: st === 2 ? SARI[(lk >> 3) % 8] : 0, shoe: (lk & 1) ? 0x2c2a33 : 0x6a4a3a }; LOOKS.set(lk, o); } return o; };
  const SARI = [0xe23d6a, 0xf59a1a, 0x2a9d8f, 0x7b4fd6, 0xe85d9f, 0x3fa34d, 0xf5c518, 0x2a6fdb];
  const COP = { shirt: 0xc9a86a, pants: 0xb08a4a, skin: SKIN[1], hair: 0x2c2a33, hat: 1, hatc: 0x6a5a2a, belt: 0x4a3020, tache: 1 }, THIEF = { shirt: 0x2c2a33, pants: 0x3a3550, skin: SKIN[0], hair: 0x2c2a33, hat: 1, hatc: 0xe23d28 }, BAND = { shirt: 0xe23d28, pants: 0xfff3d6, skin: SKIN[2], hair: 0x2c2a33, hat: 2, hatc: 0xf5b301 };

  /* smooth movement between ticks: remembers where each thing was a tick ago */
  const LP = { x: 0, y: 0, z: 0, a: 0 };
  function lerp(key, x, y, z, a, al, fresh) {
    let p = V.prev.get(key); if (!p) { p = { px: x, py: y, pz: z, pa: a, cx: x, cy: y, cz: z, ca: a }; V.prev.set(key, p); }
    if (fresh) { p.px = p.cx; p.py = p.cy; p.pz = p.cz; p.pa = p.ca; p.cx = x; p.cy = y; p.cz = z; p.ca = a; if (Math.abs(p.cx - p.px) + Math.abs(p.cy - p.py) > 4 * P) { p.px = x; p.py = y; p.pz = z; p.pa = a; } }
    let da = p.ca - p.pa; if (da > 512) da -= 1024; else if (da < -512) da += 1024;
    LP.x = (p.px + (p.cx - p.px) * al) / P; LP.y = (p.py + (p.cy - p.py) * al) / P; LP.z = (p.pz + (p.cz - p.pz) * al) / P; LP.a = rad(p.pa + da * al); return LP;
  }
  let ns = 0, nl = 0;
  function shadow(x, z, yaw, sx, sz) { if (ns >= 64) return; dummy.position.set(x, 0.05, z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(sx, 1, sz); dummy.updateMatrix(); V.shadowM.setMatrixAt(ns++, dummy.matrix); }

  function fillProps(S, cx, cy) {
    const M = V.M, R = V.propR, cnt = V.props.map(() => 0);
    for (let y = Math.max(0, cy - R); y <= Math.min(N - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(N - 1, cx + R); x++) {
      const Lp = M.pt[y * N + x]; if (!Lp) continue;
      for (const n of Lp) { if (S.pr[n]) continue; const p = M.props[n], im = V.props[p.k]; if (!im || cnt[p.k] >= im.instanceMatrix.count) continue; dummy.position.set(p.x / P, 0, p.y / P); dummy.rotation.set(0, p.k === G.PK.ramp ? -rad(p.a) : -rad(p.a) - Math.PI / 2, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); im.setMatrixAt(cnt[p.k]++, dummy.matrix); }
    }
    V.props.forEach((im, k) => { if (im) { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; } });
    let nv = 0; for (const s of M.vend) { dummy.position.set(s.x / P, 0, s.y / P); dummy.rotation.set(0, -rad(s.a) - Math.PI / 2, 0); dummy.updateMatrix(); V.vendM.setMatrixAt(nv++, dummy.matrix); } V.vendM.count = nv; V.vendM.instanceMatrix.needsUpdate = true;
    let ng = 0; for (let y = Math.max(0, cy - R); y <= Math.min(N - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(N - 1, cx + R); x++) if (M.sig[y * N + x]) for (const [px, pz] of [[0.6, 0.6], [9.4, 0.6], [0.6, 9.4], [9.4, 9.4]]) for (let ax = 0; ax < 2; ax++) { if (ng >= 64) break; dummy.position.set(x * 10 + px, ax ? 3.5 : 3.1, y * 10 + pz); dummy.rotation.set(0, ax ? 0 : Math.PI / 2, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); V.sigM.setMatrixAt(ng, dummy.matrix); V.sigM.userData[ng] = (x + y) * 2 + ax; ng++; }
    V.sigM.count = ng; V.sigM.instanceMatrix.needsUpdate = true;
  }
  function setRoute(path) {
    if (path === V.route) return; V.route = path; if (!path || path.length < 2) { V.routeM.visible = false; return; }
    const pos = []; for (let k = 0; k < path.length - 1; k++) { const a = path[k], b = path[k + 1], ax = (a % N) * 10 + 5, az = ((a / N) | 0) * 10 + 5, bx = (b % N) * 10 + 5, bz = ((b / N) | 0) * 10 + 5, dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * 0.7, nz = dx / l * 0.7, ex = dx / l * 0.7, ez = dz / l * 0.7;
      pos.push(ax + nx - ex, 0.07, az + nz - ez, bx + nx + ex, 0.07, bz + nz + ez, bx - nx + ex, 0.07, bz - nz + ez, ax + nx - ex, 0.07, az + nz - ez, bx - nx + ex, 0.07, bz - nz + ez, ax - nx - ex, 0.07, az - nz - ez); }
    V.routeM.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); V.routeM.geometry = g; V.routeM.material.side = THREE.DoubleSide; V.routeM.visible = true;
  }

  /* ---------- a frame ---------- */
  /* o: me, al (0..1 between ticks), dt (seconds), looks [mine, friend's], names, target {x, y, c}, marks [{x, y, c}], pass {x, y}, route, cine */
  function frame(S, o) {
    const M = V.M; if (!M || !S) { V.ren.render(V.scene, V.cam); return; }
    const me = o.me | 0, al = o.al == null ? 1 : o.al, fresh = S.t !== V.lastT, dt = o.dt || 1 / 60; V.lastT = S.t; V.t += dt;
    nb = 0; ns = 0; nl = 0; const night = V.tod === 2, wt = V.t * 9;
    // vehicles
    let cowN = 0, dogN = 0, goat = false;
    for (let i = 0; i < G.NV; i++) {
      const v = S.v[i], R = V.veh[i]; if (v.k < 0) { R.g.visible = false; V.prev.delete('v' + i); continue; }
      const key = v.k * 8 + v.pn; if (R.key !== key) { R.key = key; R.body.geometry = vehGeo(v.k, v.pn); }
      const p = lerp('v' + i, v.x, v.y, v.z, v.a >> 4, al, fresh), sp = Math.hypot(v.vx, v.vy) / G.V1;
      R.g.visible = true; R.g.position.set(p.x, p.z, p.y); R.g.rotation.y = -p.a - Math.PI / 2;
      R.roll += ((v.st || 0) * -0.012 * Math.min(1, sp / 6) * (v.k === 0 || v.k === 3 ? 2.2 : 1) - R.roll) * 0.2;
      R.body.rotation.z = R.roll + (v.hp <= 0 ? Math.sin(V.t * 30 + i) * 0.012 : 0); R.body.rotation.x = v.z > 0 ? -Math.max(-0.4, Math.min(0.4, v.vz / 200)) : 0;
      R.body.scale.set(1, v.hp < 60 ? 0.9 + v.hp * 0.0017 : 1, 1); R.body.position.y = sp > 1 && !V.still ? Math.abs(Math.sin(V.t * 22 + i)) * 0.015 : 0;
      const t = G.VT[v.k]; shadow(p.x, p.y, -p.a - Math.PI / 2, t.r / P * 1.9, t.r / P * (v.k === 0 || v.k === 3 ? 3 : 3.4));
      if (night && v.dr >= 0 && nl < G.NV) { dummy.position.set(p.x + Math.cos(p.a) * 5.5, 0.06, p.y + Math.sin(p.a) * 5.5); dummy.rotation.set(0, -p.a + Math.PI / 2, 0); dummy.scale.set(5, 1, 9); dummy.updateMatrix(); V.lightM.setMatrixAt(nl++, dummy.matrix); }
      if (v.hp <= 30 && Math.random() < (v.hp <= 0 ? 0.5 : 0.15)) fxAt('smoke', p.x + Math.cos(p.a) * 0.8, 0.9, p.y + Math.sin(p.a) * 0.8, 1);
      if ((v.df || Math.abs(v.lt || 0) > 500) && sp > 4 && v.z <= 0 && Math.random() < 0.6) fxAt('dust', p.x - Math.cos(p.a) * 0.9, 0.1, p.y - Math.sin(p.a) * 0.9, 1);
      if (v.tb && Math.random() < 0.8) puff(p.x - Math.cos(p.a) * 1.2, 0.5, p.y - Math.sin(p.a) * 1.2, 1, FXK.spark);
      // someone sits on a scooter or cycle; drivers of the rest are hidden inside
      if ((v.k === 0 || v.k === 3) && v.dr >= 0) { const isP = v.dr < 2, lk = isP ? o.looks[v.dr] : v.dr === 4 ? RIVAL : lookOf((i * 977 + v.pn * 131) & 4095, 0); person({ x: p.x + Math.cos(p.a) * -0.2, y: p.z + (v.k === 0 ? 0.08 : 0.12), z: p.y + Math.sin(p.a) * -0.2, a: p.a, pose: 5, look: lk }); }
    }
    // people and animals
    for (let i = 0; i < G.NP; i++) {
      const q = S.q[i]; if (q.k < 0) { V.prev.delete('q' + i); continue; }
      const p = lerp('q' + i, q.x, q.y, q.z, q.a, al, fresh);
      if (q.k === 2 || q.k === 3 || q.k === 4) {
        const m = q.k === 2 ? V.cows[cowN++] : q.k === 3 ? V.dogs[dogN++] : (goat ? null : (goat = true, V.goat)); if (!m) continue;
        m.visible = true; m.position.set(p.x, p.z + (q.st === 0 && q.k !== 2 && !V.still ? Math.abs(Math.sin(wt * 1.4 + i)) * 0.12 : 0), p.y); m.rotation.set(q.st === 1 ? V.t * 7 : 0, -p.a, q.st === 2 && q.k !== 2 ? 1.5 : 0); m.userData.on = V.t;
        shadow(p.x, p.y, -p.a, q.k === 2 ? 2.4 : 1.2, q.k === 2 ? 1.4 : 0.8); continue;
      }
      const pose = q.st === 1 ? 3 : q.st === 4 ? 7 : q.st === 2 ? (q.tm > 30 && q.k !== 8 ? 4 : 6) : q.st === 3 ? 10 : q.k === 7 ? 9 : q.k === 1 && q.tg >= 0 ? 2 : q.k === 5 ? 2 : 1;
      person({ x: p.x, y: p.z, z: p.y, a: p.a, pose, t: wt * (pose === 2 || pose === 10 ? 1.8 : pose === 9 ? 0.9 : 0.9) + i * 1.7, look: lookOf(q.lk, q.k), item: q.k === 7 ? 1 : 0 });
      if (q.k === 7) for (let k = 0; k < 4; k++) { const ox = Math.cos(p.a + 2.2 + k * 0.6) * (1.2 + (k & 1)), oz = Math.sin(p.a + 2.2 + k * 0.6) * (1.2 + (k & 1)); person({ x: p.x + ox, y: 0, z: p.y + oz, a: p.a, pose: q.mv ? 9 : 8, t: wt * 0.9 + k * 2, look: BAND, item: k & 1 }); }
      shadow(p.x, p.y, 0, 0.9, 0.9);
    }
    for (const m of V.cows) if (m.userData.on !== V.t) m.visible = false; for (const m of V.dogs) if (m.userData.on !== V.t) m.visible = false; if (V.goat.userData.on !== V.t) V.goat.visible = false;
    // players
    let mx = 0, my = 0, mz = 0, ma = 0, inVeh = false;
    for (let i = 0; i < S.np; i++) {
      const pl = S.p[i], p = lerp('p' + i, pl.x, pl.y, pl.z, pl.a, al, fresh);
      if (i === me) { mx = p.x; my = p.y; mz = p.z; ma = p.a; inVeh = pl.v >= 0; }
      const C = V.carry[i]; C.g.visible = false;
      if (pl.v < 0) {
        const pose = pl.st === 1 ? ((pl.z > 0 || pl.vx || pl.vy) ? 3 : 4) : pl.st === 3 ? 6 : pl.st === 2 ? 0 : pl.ca ? 10 : pl.pc > 12 ? 11 : pl.z > 0 ? 2 : pl.mv === 2 ? 2 : pl.mv === 1 ? 1 : 0;
        person({ x: p.x, y: p.z, z: p.y, a: p.a, pose, t: wt * (pose === 2 ? 1.9 : 1) + i, look: o.looks[i], k: (pl.pc - 12) / 12 });
        shadow(p.x, p.y, 0, 0.9, 0.9);
        if (pl.ca > 1) { C.g.visible = true; C.a.visible = pl.ca === 2; C.b.visible = pl.ca === 3; C.g.position.set(p.x, p.z + 1.95, p.y); C.g.rotation.y = -p.a; }
      }
      if (i !== me && o.names && o.names[i]) { setTag(o.names[i]); V.tag.visible = true; V.tag.position.set(p.x, p.z + (pl.v >= 0 ? 3.2 : 2.5), p.y); }
    }
    if (S.np < 2) V.tag.visible = false;
    if (o.pass) person({ x: o.pass.x / P, y: 0, z: o.pass.y / P, a: Math.atan2(my - o.pass.y / P, mx - o.pass.x / P), pose: 8, t: wt, look: lookOf(((o.pass.x * 7 + o.pass.y) >> 6) & 4095, 0) });
    for (const s of M.vend) { const a = rad(s.a); person({ x: s.x / P - Math.cos(a) * 0.9, y: 0, z: s.y / P - Math.sin(a) * 0.9, a, pose: 0, t: 0, look: VENDOR }); }
    V.boxM.count = nb; V.boxM.instanceMatrix.needsUpdate = true; if (V.boxM.instanceColor) V.boxM.instanceColor.needsUpdate = true;
    // things in the air
    for (let i = 0; i < G.NJ; i++) { const j = S.j[i], R = V.fly[i]; if (!j.k) { R.g.visible = false; continue; } R.g.visible = true; R.a.visible = j.k === 1; R.b.visible = j.k === 2; R.c.visible = j.k === 3; R.g.position.set(j.x / P, j.z / P + 0.1, j.y / P); R.g.rotation.set(j.z > 0 ? V.t * 9 : 0, V.t * 5, 0); if (j.k === 3 && j.z <= 0 && Math.random() < 0.7) puff(j.x / P, 0.3, j.y / P, 1, FXK.spark); }
    // loose props near the camera
    const tcx = Math.floor(mx / 10), tcy = Math.floor(my / 10), tk = tcy * N + tcx;
    let ch = 0; for (const n in S.pr) ch = (ch * 31 + (+n)) | 0;
    if (tk !== V.propTile || ch !== V.propHash) { V.propTile = tk; V.propHash = ch; fillProps(S, tcx, tcy); }
    for (let k = 0; k < V.sigM.count; k++) { const u = V.sigM.userData[k], ax = u & 1, green = (((Math.floor(S.t / 420) + (u >> 1)) & 1) === ax); V.sigM.setColorAt(k, col.set(green ? 0x3cff6a : 0xff3b30)); } if (V.sigM.instanceColor) V.sigM.instanceColor.needsUpdate = true;
    for (let n = 0; n < 30; n++) { const s = M.sam[n], got = !s || (S.sam[n >= 15 ? 1 : 0] >> (n % 15)) & 1; if (got || !s) dummy.scale.setScalar(0); else { dummy.scale.setScalar(1.5); dummy.position.set(s.x / P, 0.7 + Math.sin(V.t * 2 + n) * 0.15, s.y / P); dummy.rotation.set(0, V.t * 2 + n, 0); } dummy.updateMatrix(); V.samM.setMatrixAt(n, dummy.matrix); } V.samM.instanceMatrix.needsUpdate = true;
    V.shadowM.count = ns; V.shadowM.instanceMatrix.needsUpdate = true; V.lightM.count = nl; V.lightM.instanceMatrix.needsUpdate = true; V.lightM.visible = night;
    // beacons
    const tg = o.target; V.beam.visible = V.ring.visible = !!tg;
    if (tg) { V.beam.position.set(tg.x / P, 15, tg.y / P); V.ring.position.set(tg.x / P, 0.3 + Math.sin(V.t * 3) * 0.12, tg.y / P); V.beam.material.color.set(tg.c || 0xffd23a); V.ring.material.color.set(tg.c || 0xffd23a); const s = tg.r || 1; V.beam.scale.set(s, 1, s); V.ring.scale.set(s, s, 1); }
    for (let i = 0; i < V.marks.length; i++) { const m = V.marks[i], d = o.marks && o.marks[i]; m.visible = !!d; if (d) { m.position.set(d.x / P, 3.2 + Math.sin(V.t * 2.4 + i) * 0.3, d.y / P); m.rotation.y = V.t * 2; m.material.color.set(d.c); } }
    setRoute(o.route || null);
    // particles
    { const pos = V.pts.geometry.attributes.position, ac = V.pts.geometry.attributes.aCol, as = V.pts.geometry.attributes.aSize;
      for (let k = 0; k < V.pp.length; k++) { const p = V.pp[k]; if (p.life > 0) { p.life -= dt; p.vy -= p.g * dt; const dr = Math.max(0, 1 - p.drag * dt * 0.5); p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.03 && p.g > 0) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } const f = Math.max(0, p.life / p.max); pos.setXYZ(k, p.x, p.y, p.z); ac.setXYZW(k, p.r, p.gg, p.b, p.a * Math.min(1, f * 2.5)); as.setX(k, p.s1 + (p.s0 - p.s1) * f); } else as.setX(k, 0); }
      pos.needsUpdate = ac.needsUpdate = as.needsUpdate = true; }
    // camera: behind and above. Where a wall would be in the way it climbs over the roofs rather than squeezing against the wall
    if (o.cine) { mx = o.cine.x; my = o.cine.y; mz = 0; }
    const spd = inVeh && S.p[me].v >= 0 ? Math.hypot(S.v[S.p[me].v].vx, S.v[S.p[me].v].vy) / G.V1 : 0;
    const want = o.cine ? o.cine.d : inVeh ? 8.2 + Math.min(3, spd * 0.12) : 5.8; V.dist += (want - V.dist) * 0.08;
    if (o.follow && inVeh) { let d = ma - V.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; if (spd > 1.5) V.yaw += d * Math.min(0.09, 0.02 + spd * 0.004) * (o.dragging ? 0 : 1); }
    const tx = mx, ty = mz + (inVeh ? 1.55 : 1.5), tz = my, cy0 = Math.cos(V.yaw), sy0 = Math.sin(V.yaw);
    const solid = (x, y, z) => { const ix = Math.floor(x / 10), iz = Math.floor(z / 10); if (ix < 0 || iz < 0 || ix >= N || iz >= N) return true; const i = iz * N + ix; return M.t[i] === G.BLD && M.sp[i] !== 4 && y < M.h[i] * 3.1 + 1.1; };
    const reach = pitch => { const cp = Math.cos(pitch), sp2 = Math.sin(pitch); for (let s = 1; s <= 14; s++) { const d = V.dist * s / 14, x = tx - cy0 * cp * d, z = tz - sy0 * cp * d, y = ty + sp2 * d; const m = y < 3.7 && d > 2.6 ? 1.7 : 0.6; if (solid(x + m, y, z) || solid(x - m, y, z) || solid(x, y, z + m) || solid(x, y, z - m)) return Math.max(2.4, d - V.dist / 14 - 0.3); } return V.dist; };
    let bp = V.pitch, bd = V.dist;
    if (!o.cine) { let best = -9; for (let k = 0; k < 8; k++) { const pc = Math.min(1.3, V.pitch + k * 0.15), d = reach(pc), sc = Math.min(1, d / V.dist) - k * 0.1; if (sc > best) { best = sc; bd = d; bp = pc; } if (d >= V.dist * 0.97 || pc >= 1.3) break; } }
    V.camP = V.camP == null || o.cine ? bp : V.camP + (bp - V.camP) * (bp > V.camP ? 0.2 : 0.06);
    V.camD = V.camD == null || o.cine ? bd : bd < V.camD ? V.camD + (bd - V.camD) * 0.5 : V.camD + (bd - V.camD) * 0.08;
    let shx = 0, shy = 0; if (V.shake > 0.01 && !V.still) { shx = (Math.random() - 0.5) * V.shake; shy = (Math.random() - 0.5) * V.shake; V.shake *= 0.86; } else V.shake = 0;
    const cp = Math.cos(V.camP), sp2 = Math.sin(V.camP);
    V.cam.position.set(tx - cy0 * cp * V.camD + shx, Math.max(0.6, ty + sp2 * V.camD + shy), tz - sy0 * cp * V.camD);
    V.cam.lookAt(tx, ty + 0.25 - Math.max(0, V.camP - V.pitch) * 0.6, tz);
    { const base = V.cam.aspect < 1 ? 74 : 60, fv = base + (o.cine || V.still ? 0 : Math.min(12, spd * 0.5)); if (Math.abs(fv - V.cam.fov) > 0.15) { V.cam.fov += (fv - V.cam.fov) * 0.1; V.cam.updateProjectionMatrix(); } }
    if (V.dome) { V.dome.position.copy(V.cam.position); V.dome.scale.setScalar(V.far * 0.9); V.dome.rotation.y = Math.PI * 0.5; }
    { const s = V.li.sun; if (s.castShadow) { const every = V.q === 'high' ? 1 : 2; s.shadow.autoUpdate = false; if ((V.fn = (V.fn | 0) + 1) % every === 0) s.shadow.needsUpdate = true; } s.target.position.set(mx, 0, my); s.position.set(mx + V.sunDir.x * 130, V.sunDir.y * 130, my + V.sunDir.z * 130); s.target.updateMatrixWorld(); }
    if (!V.build) stream(mx, my); for (const c of V.chunks) { const dx = c.userData.x - mx, dz = c.userData.z - my; c.visible = dx * dx + dz * dz < (V.far + 70) * (V.far + 70); }
    V.ren.render(V.scene, V.cam);
  }
  const RIVAL = { shirt: 0x7b4fd6, pants: 0xf5e9c8, skin: SKIN[2], hair: 0x2c2a33, hat: 2, hatc: 0xf5b301 }, VENDOR = { shirt: 0xfff3d6, pants: 0x5b4a3a, skin: SKIN[1], hair: 0xd9d0bc, hat: 0, hatc: 0 };

  window.MMView = { V, init, setMap, buildStep, frame, event, setTod, setQuality, resize, fxAt, canHindi, SHIRT, PANTS, SKIN };
})();
