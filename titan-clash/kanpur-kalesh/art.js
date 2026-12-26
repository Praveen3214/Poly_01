/* Kanpur Kalesh: every picture in the town is painted here, by code, when the game loads.
   Three sheets: house and shop fronts (with a second sheet of what glows at night), the ground, and the sky.
   No picture files; nothing copied from anywhere. */
(function () {
  'use strict';
  const { THREE } = window.T3;
  const FONT = "'Baloo 2', Nunito, 'Noto Sans Devanagari', Arial, sans-serif";
  function rng(s) { s = (s | 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  let hindiOk = null;
  function canHindi() { if (hindiOk != null) return hindiOk; try { const g = document.createElement('canvas').getContext('2d'); g.font = '40px ' + FONT; hindiOk = Math.abs(g.measureText('मि').width - g.measureText('\uffff\uffff').width) > 1 && Math.abs(g.measureText('चाय').width - g.measureText('पान').width) > 0.5; } catch (e) { hindiOk = false; } return hindiOk; }
  function fit(g, text, w, px, wt) { let fs = px; g.font = (wt || '800') + ' ' + fs + 'px ' + FONT; while (g.measureText(text).width > w && fs > 8) { fs -= 1; g.font = (wt || '800') + ' ' + fs + 'px ' + FONT; } return fs; }

  /* ================= fronts: 4 across, 12 down; one cell is 10 m wide and one storey (3.1 m) tall ================= */
  const FW = 2048, CW = 512, CH = 170, FCOLS = 4;
  const CELL = { house: 0, upper: 8, shop: 16, flat: 24, side: 28, chowki: 32, school: 33, temple: 34, garage: 35, cinema: 36, stand: 37, lawn: 38, cottage: 39, bimal: 40, bimalUp: 42, chowkiUp: 43 };
  function facadeUV(cell, wide) { const c = cell % FCOLS, r = (cell / FCOLS) | 0, w = wide || 1, px = 3 / FW; return [c / FCOLS + px, 1 - (r + 1) * CH / FW + px, (c + w) / FCOLS - px, 1 - (r + 1) * CH / FW + px, (c + w) / FCOLS - px, 1 - r * CH / FW - px, c / FCOLS + px, 1 - r * CH / FW - px]; }

  function facade() {
    const cv = document.createElement('canvas'); cv.width = cv.height = FW; const g = cv.getContext('2d');
    const ev = document.createElement('canvas'); ev.width = ev.height = FW / 2; const e = ev.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, FW / 2, FW / 2);
    g.fillStyle = '#efe8dc'; g.fillRect(0, 0, FW, FW);
    const hi = canHindi(); let R = rng(7);
    const lit = (x, y, w, h, c, a) => { e.globalAlpha = a == null ? 1 : a; e.fillStyle = c; e.fillRect(x / 2, y / 2, w / 2, h / 2); e.globalAlpha = 1; };
    const glowCopy = (x, y, w, h, a) => { e.globalAlpha = a; e.drawImage(cv, x, y, w, h, x / 2, y / 2, w / 2, h / 2); e.globalAlpha = 1; };
    /* plaster: near white so the wall colour comes from the building, with damp, dust and the odd crack */
    function wall(x, y, w, h, tone) {
      g.fillStyle = tone || '#f6f1e7'; g.fillRect(x, y, w, h);
      for (let k = 0; k < 26; k++) { g.fillStyle = R() < 0.5 ? 'rgba(120,96,70,.05)' : 'rgba(255,255,255,.07)'; const ww = 20 + R() * 120, hh = 8 + R() * 50; g.fillRect(x + R() * (w - ww), y + R() * (h - hh), ww, hh); }
      let gr = g.createLinearGradient(0, y + h - 46, 0, y + h); gr.addColorStop(0, 'rgba(70,50,40,0)'); gr.addColorStop(1, 'rgba(70,50,40,.34)'); g.fillStyle = gr; g.fillRect(x, y + h - 46, w, 46);
      gr = g.createLinearGradient(0, y, 0, y + 20); gr.addColorStop(0, 'rgba(40,30,50,.28)'); gr.addColorStop(1, 'rgba(40,30,50,0)'); g.fillStyle = gr; g.fillRect(x, y, w, 20);
      for (let k = 0; k < 3; k++) if (R() < 0.6) { const sx = x + 20 + R() * (w - 40), sh = 30 + R() * 70; gr = g.createLinearGradient(0, y, 0, y + sh); gr.addColorStop(0, 'rgba(60,70,60,.22)'); gr.addColorStop(1, 'rgba(60,70,60,0)'); g.fillStyle = gr; g.fillRect(sx, y, 5 + R() * 9, sh); }
      if (R() < 0.5) { g.strokeStyle = 'rgba(70,55,50,.35)'; g.lineWidth = 1; g.beginPath(); let cx = x + 30 + R() * (w - 60), cy = y + 10 + R() * 40; g.moveTo(cx, cy); for (let k = 0; k < 5; k++) { cx += (R() - 0.5) * 22; cy += 8 + R() * 14; g.lineTo(cx, cy); } g.stroke(); }
    }
    const floorLine = (x, y, w) => { g.fillStyle = 'rgba(60,45,60,.5)'; g.fillRect(x, y, w, 3); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y + 3, w, 2); };
    /* a window: frame, dark glass, bars, a sill; some have louvred shutters or a curtain; some are lit after dark */
    function win(x, y, w, h, o) {
      o = o || {}; const fc = o.frame || ['#6b4a34', '#3f6f8f', '#2f7f6a', '#7a3b3b', '#555a66'][(R() * 5) | 0];
      g.fillStyle = 'rgba(40,30,40,.35)'; g.fillRect(x - 5, y + h, w + 10, 8);
      g.fillStyle = '#e9e2d4'; g.fillRect(x - 7, y + h, w + 14, 5);
      g.fillStyle = fc; g.fillRect(x - 4, y - 4, w + 8, h + 8);
      const on = o.lit != null ? o.lit : R() < 0.45, gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#31455e'); gr.addColorStop(0.5, '#51708c'); gr.addColorStop(1, '#263448'); g.fillStyle = gr; g.fillRect(x, y, w, h);
      if (o.curtain || R() < 0.4) { g.fillStyle = ['#d9617a', '#e9b44c', '#6fb39a', '#c9c2e8'][(R() * 4) | 0]; g.globalAlpha = 0.75; g.fillRect(x, y, w * 0.42, h); g.globalAlpha = 1; }
      if (on) lit(x, y, w, h, ['#ffd27a', '#ffe2a8', '#ffc163', '#cfe6ff'][(R() * 4) | 0], 0.95);
      g.strokeStyle = 'rgba(20,20,30,.75)'; g.lineWidth = 1.6; if (o.bars !== false) { for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x + w * k / 6, y); g.lineTo(x + w * k / 6, y + h); g.stroke(); } for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(x, y + h * k / 3); g.lineTo(x + w, y + h * k / 3); g.stroke(); } }
      g.fillStyle = fc; g.fillRect(x + w / 2 - 2, y, 4, h);
      if (o.shut) { const sc = ['#2f8f6f', '#3f7fbf', '#8a5a3a'][(R() * 3) | 0]; for (const sx of [x - 4 - w * 0.36, x + w + 4]) { g.fillStyle = sc; g.fillRect(sx, y - 3, w * 0.36, h + 6); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1; for (let k = 1; k < 9; k++) { g.beginPath(); g.moveTo(sx + 2, y + h * k / 9); g.lineTo(sx + w * 0.36 - 2, y + h * k / 9); g.stroke(); } } }
      if (o.shade) { g.fillStyle = 'rgba(30,20,40,.3)'; g.fillRect(x - 8, y - 16, w + 16, 10); g.fillStyle = '#d9d2c6'; g.fillRect(x - 10, y - 20, w + 20, 6); }
    }
    function door(x, y, w, h, kind) {
      const c = ['#7a4a2c', '#2f6f8a', '#3f7a4a', '#8a3a2c', '#5a4a7a'][(R() * 5) | 0];
      g.fillStyle = '#d8d0c0'; g.fillRect(x - 8, y - 8, w + 16, h + 8);
      if (kind === 1) {                    // an iron gate
        g.fillStyle = '#2a2a34'; g.fillRect(x, y, w, h); g.strokeStyle = c; g.lineWidth = 3; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(x + w * k / 8, y); g.lineTo(x + w * k / 8, y + h); g.stroke(); } g.lineWidth = 5; g.strokeRect(x + 2, y + 2, w - 4, h - 4); g.beginPath(); g.moveTo(x, y + h * 0.45); g.lineTo(x + w, y + h * 0.45); g.stroke();
      } else {
        g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + w / 2 - 1.5, y, 3, h);
        g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; for (const dx of [0, w / 2]) for (const [py, ph] of [[0.06, 0.38], [0.52, 0.42]]) g.strokeRect(x + dx + 6, y + h * py, w / 2 - 12, h * ph);
        g.fillStyle = '#e8c15a'; g.fillRect(x + w / 2 - 9, y + h * 0.5, 4, 9); g.fillRect(x + w / 2 + 5, y + h * 0.5, 4, 9);
      }
      g.fillStyle = '#bdb4a4'; g.fillRect(x - 12, y + h - 5, w + 24, 5);
      if (R() < 0.5) { for (let k = 0; k < 9; k++) { g.fillStyle = k & 1 ? '#f59a1a' : '#3fa34d'; g.beginPath(); g.arc(x - 4 + (w + 8) * k / 8, y - 9 + Math.sin(k / 8 * Math.PI) * 6, 3.6, 0, 7); g.fill(); } }
    }
    function pipe(x, y, h) { g.fillStyle = '#8a8f96'; g.fillRect(x, y, 6, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 6, y, 3, h); for (let k = 0; k < 3; k++) { g.fillStyle = '#6a6f76'; g.fillRect(x - 2, y + 20 + k * 55, 10, 4); } }
    function meter(x, y) { g.fillStyle = '#b9b2a2'; g.fillRect(x, y, 26, 34); g.fillStyle = '#3a3a44'; g.fillRect(x + 4, y + 5, 18, 12); g.strokeStyle = '#2a2a30'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 13, y); g.lineTo(x + 13, y - 60); g.stroke(); }
    function poster(x, y, w, h, k) {
      const P = [['#f5c518', '#b3201c', 'मेला', 'MELA'], ['#e94f37', '#fff4d8', 'कोचिंग', 'COACHING'], ['#1f8a70', '#fff4d8', 'कबड्डी', 'KABADDI'], ['#3657c9', '#ffd23a', 'नाटक', 'NATAK'], ['#f2ead8', '#3a2a4a', 'किराये पर', 'TO LET']][k % 5];
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((R() - 0.5) * 0.08); g.fillStyle = P[0]; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = P[1]; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = hi ? P[2] : P[3]; fit(g, t, w - 8, h * 0.5, '800'); g.fillText(t, 0, 1); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-w / 2, -h / 2, w, 3); g.restore();
    }
    function wallAd(x, y, w, h, k) {
      const A = [['#1e5fa8', '#fff', '#ffd23a', 'चमेली साबुन', 'CHAMELI SOAP'], ['#c8281e', '#fff', '#ffe14a', 'राजा चाय', 'RAJA CHAI'], ['#f5c518', '#1b1440', '#b3201c', 'टनाटन सीमेंट', 'TANATAN CEMENT'], ['#0f8a5f', '#fff', '#ffe14a', 'पप्पू कोचिंग', 'PAPPU COACHING']][k % 4];
      g.fillStyle = A[0]; g.fillRect(x, y, w, h); g.fillStyle = A[2]; g.fillRect(x, y + h - 10, w, 10); g.fillStyle = A[1]; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = hi ? A[3] : A[4]; fit(g, t, w - 16, h * 0.56, '800'); g.fillText(t, x + w / 2, y + h * 0.46);
      g.fillStyle = 'rgba(255,255,255,.08)'; for (let q = 0; q < 14; q++) g.fillRect(x + R() * w, y + R() * h, 10 + R() * 30, 2 + R() * 5);
    }
    const origin = cell => [(cell % FCOLS) * CW, ((cell / FCOLS) | 0) * CH];

    /* ---- eight house ground floors ---- */
    for (let k = 0; k < 8; k++) {
      R = rng(101 + k * 17); const [x, y] = origin(CELL.house + k); wall(x, y, CW, CH);
      g.fillStyle = ['#b9a48c', '#8f8f9a', '#b5846a', '#9aa39a'][k % 4]; g.fillRect(x, y + CH - 24, CW, 24); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + CH - 24, CW, 3);
      const dx = [70, 300, 200, 60, 330, 150, 220, 90][k], dw = k % 3 === 1 ? 150 : 96;
      door(x + dx, y + 46, dw, CH - 46, k % 3 === 1 ? 1 : 0);
      const wx = dx > 200 ? 60 : dx + dw + 70; win(x + wx, y + 52, 96, 70, { shade: true, shut: k % 2 === 0 }); if (k % 4 !== 3 && wx + 250 < CW - 20 && Math.abs(wx + 170 - dx) > dw + 30) win(x + wx + 170, y + 52, 80, 70, { shade: true });
      if (k % 2) meter(x + (dx > 200 ? dx - 40 : dx + dw + 22), y + 70); if (k % 3 === 0) pipe(x + CW - 24, y, CH);
      if (k === 2 || k === 5) poster(x + (dx > 200 ? 200 : 400), y + 86, 70, 44, k);
      if (k === 6) { g.fillStyle = '#c9603a'; for (const px of [20, 440]) { g.fillRect(x + px, y + CH - 52, 30, 28); g.fillStyle = '#3f9a4a'; g.beginPath(); g.arc(x + px + 15, y + CH - 62, 18, 0, 7); g.fill(); g.fillStyle = '#c9603a'; } }
      floorLine(x, y, CW);
    }
    /* ---- eight upper storeys: windows, some with a balcony door ---- */
    for (let k = 0; k < 8; k++) {
      R = rng(301 + k * 13); const [x, y] = origin(CELL.upper + k); wall(x, y, CW, CH);
      if (k % 4 === 1) { door(x + 196, y + 40, 100, CH - 46, 0); win(x + 46, y + 44, 100, 80, { shade: true, shut: true }); win(x + 366, y + 44, 100, 80, { shade: true, shut: true }); }
      else if (k % 4 === 2) { for (let q = 0; q < 3; q++) win(x + 52 + q * 160, y + 40, 88, 88, { shade: true, curtain: q === 1 }); }
      else if (k % 4 === 3) { win(x + 60, y + 44, 150, 78, { shade: true }); win(x + 310, y + 44, 120, 78, { shade: true, shut: true }); g.fillStyle = '#c9c4ba'; g.fillRect(x + 232, y + 96, 54, 34); g.fillStyle = '#8a8f96'; for (let q = 0; q < 5; q++) g.fillRect(x + 236, y + 100 + q * 6, 46, 2); }
      else { win(x + 70, y + 42, 110, 84, { shade: true, shut: true }); win(x + 330, y + 42, 110, 84, { shade: true, shut: true }); if (k === 4) poster(x + 224, y + 70, 64, 40, 3); }
      if (k === 5 || k === 0) pipe(x + CW - 24, y, CH); if (k === 6) wallAd(x + 190, y + 40, 130, 70, 1);
      floorLine(x, y, CW);
    }
    /* ---- eight shop fronts: full colour (the building colour is not laid over these) ---- */
    const GOODS = ['#e23d28', '#f5b301', '#2a9d8f', '#3657c9', '#ff7a1a', '#e85d9f', '#7bbf3a', '#fff3d6', '#8a4fd6'];
    function shop(cell, kind, seed) {
      R = rng(seed); const [x, y] = origin(cell), px = 30, ox = x + px, ow = CW - px * 2, top = y + 26, oh = CH - 26;
      g.fillStyle = '#d6cdbd'; g.fillRect(x, y, CW, CH); g.fillStyle = '#bfb5a3'; g.fillRect(x, y, px, CH); g.fillRect(x + CW - px, y, px, CH); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + px - 4, y, 4, CH); g.fillRect(x + CW - px, y, 4, CH);
      g.fillStyle = '#8f8a84'; g.fillRect(x, y, CW, 26); g.fillStyle = 'rgba(0,0,0,.25)'; for (let q = 0; q < 6; q++) g.fillRect(x, y + 4 + q * 4, CW, 1.5);
      if (kind === 0 || kind === 7) {       // shutter down
        const c = kind ? '#4f7f9f' : ['#8f949c', '#6f8f6f', '#9a7f5f'][(R() * 3) | 0]; g.fillStyle = c; g.fillRect(ox, top, ow, oh); g.fillStyle = 'rgba(0,0,0,.2)'; for (let q = 0; q < 24; q++) g.fillRect(ox, top + q * 6, ow, 2); g.fillStyle = 'rgba(255,255,255,.12)'; for (let q = 0; q < 24; q++) g.fillRect(ox, top + q * 6 + 3, ow, 1.5);
        g.fillStyle = '#3a3a40'; g.fillRect(ox + ow / 2 - 12, top + oh - 20, 24, 12); if (kind === 7) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, hi ? 'बंद' : 'CLOSED', 160, 34); g.globalAlpha = 0.7; g.fillText(hi ? 'बंद' : 'CLOSED', ox + ow / 2, top + oh * 0.4); g.globalAlpha = 1; }
        for (let q = 0; q < 2; q++) poster(ox + 30 + R() * (ow - 130), top + 20 + R() * 50, 62, 40, (R() * 5) | 0);
      } else {
        const gr = g.createLinearGradient(0, top, 0, top + oh); gr.addColorStop(0, '#3a2c3a'); gr.addColorStop(1, '#5a4650'); g.fillStyle = gr; g.fillRect(ox, top, ow, oh);
        g.fillStyle = '#fff6d8'; g.fillRect(ox + 20, top + 6, ow - 40, 5);                                                     // tube light
        if (kind === 1 || kind === 4) {     // kirana: shelves of boxes and jars, strings of packets, sacks
          for (let s = 0; s < 3; s++) { const sy = top + 20 + s * 30; g.fillStyle = '#8a6a4a'; g.fillRect(ox + 10, sy + 24, ow - 20, 4); for (let q = 0; q < 22; q++) { g.fillStyle = GOODS[(R() * 9) | 0]; const bw = 12 + R() * 8, bh = 12 + R() * 11; g.fillRect(ox + 14 + q * ((ow - 28) / 22), sy + 24 - bh, bw, bh); } }
          for (let q = 0; q < 7; q++) { const sx = ox + 26 + q * ((ow - 52) / 6); for (let v = 0; v < 6; v++) { g.fillStyle = GOODS[(q + v * 2) % 9]; g.fillRect(sx - 5, top + 10 + v * 11, 10, 9); } }
          g.fillStyle = '#a8763e'; g.fillRect(ox, top + oh - 34, ow, 34); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(ox, top + oh - 34, ow, 3);
          for (let q = 0; q < 4; q++) { g.fillStyle = ['#e9d9b0', '#d9b98a', '#f1e6c8'][q % 3]; rr(g, ox + 20 + q * 54, top + oh - 62, 46, 30, 8); g.fill(); g.fillStyle = ['#c9a23a', '#8a5a2a', '#e9e2d0', '#b5522d'][q]; g.beginPath(); g.ellipse(ox + 43 + q * 54, top + oh - 60, 18, 6, 0, 0, 7); g.fill(); }
        } else if (kind === 2) {            // sweets: a glass counter with trays
          g.fillStyle = '#c8e6ee'; g.globalAlpha = 0.5; g.fillRect(ox + 8, top + oh - 70, ow - 16, 44); g.globalAlpha = 1; for (let t = 0; t < 2; t++) for (let q = 0; q < 9; q++) { g.fillStyle = ['#f5b301', '#fff3d6', '#f08a3a', '#e85d9f', '#9ad06a', '#c98d3a'][(q + t * 2) % 6]; rr(g, ox + 16 + q * ((ow - 32) / 9), top + oh - 64 + t * 20, (ow - 32) / 9 - 6, 13, 3); g.fill(); }
          g.fillStyle = '#b3201c'; g.fillRect(ox, top + oh - 26, ow, 26); g.fillStyle = '#ffd23a'; g.fillRect(ox, top + oh - 26, ow, 4);
          for (let q = 0; q < 12; q++) { g.fillStyle = GOODS[q % 9]; g.fillRect(ox + 14 + q * ((ow - 28) / 12), top + 22, (ow - 28) / 12 - 5, 22); }
          g.fillStyle = '#d9d2c6'; g.beginPath(); g.ellipse(ox + ow - 70, top + oh - 78, 34, 9, 0, 0, 7); g.fill(); g.fillStyle = '#f5b301'; g.beginPath(); g.ellipse(ox + ow - 70, top + oh - 84, 26, 10, 0, 3.14, 6.29); g.fill();
        } else if (kind === 3) {            // cloth: bolts and hanging lengths
          for (let q = 0; q < 14; q++) { g.fillStyle = GOODS[(q * 2 + 1) % 9]; const bx = ox + 10 + q * ((ow - 20) / 14); g.fillRect(bx, top + 14, (ow - 20) / 14 - 3, 56 + (q % 3) * 14); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(bx, top + 14, 4, 56 + (q % 3) * 14); }
          for (let s = 0; s < 2; s++) for (let q = 0; q < 16; q++) { g.fillStyle = GOODS[(q + s * 4) % 9]; rr(g, ox + 12 + q * ((ow - 24) / 16), top + oh - 52 + s * 16, (ow - 24) / 16 - 3, 12, 5); g.fill(); }
          g.fillStyle = '#6a4a6a'; g.fillRect(ox, top + oh - 20, ow, 20);
        } else if (kind === 5) {            // phones and gadgets behind glass
          g.fillStyle = '#eaf3f8'; g.fillRect(ox + 6, top + 14, ow - 12, oh - 40); for (let s = 0; s < 3; s++) { g.fillStyle = '#c8d6e0'; g.fillRect(ox + 6, top + 42 + s * 30, ow - 12, 3); for (let q = 0; q < 16; q++) { g.fillStyle = ['#1b1b24', '#3657c9', '#e23d28', '#f5b301'][(q + s) % 4]; rr(g, ox + 16 + q * ((ow - 32) / 16), top + 20 + s * 30, 12, 20, 2); g.fill(); } }
          g.fillStyle = '#2a4fa8'; g.fillRect(ox, top + oh - 26, ow, 26);
        } else {                            // tea and snacks: a counter, kettles, jars, a frying pan
          g.fillStyle = '#7a5a3a'; g.fillRect(ox, top + oh - 44, ow, 44); g.fillStyle = '#9a744a'; g.fillRect(ox, top + oh - 44, ow, 6);
          for (let q = 0; q < 9; q++) { const jx = ox + 24 + q * 46; g.fillStyle = 'rgba(210,235,240,.75)'; rr(g, jx, top + oh - 78, 28, 34, 6); g.fill(); g.fillStyle = GOODS[q % 9]; rr(g, jx + 3, top + oh - 64, 22, 18, 4); g.fill(); g.fillStyle = '#e23d28'; g.fillRect(jx + 2, top + oh - 82, 24, 6); }
          g.fillStyle = '#b8bcc4'; g.beginPath(); g.ellipse(ox + ow - 60, top + oh - 52, 40, 10, 0, 0, 7); g.fill(); g.fillStyle = '#e9b44c'; g.beginPath(); g.ellipse(ox + ow - 60, top + oh - 55, 30, 6, 0, 0, 7); g.fill();
          for (let q = 0; q < 8; q++) { g.fillStyle = GOODS[q % 9]; g.fillRect(ox + 18 + q * 54, top + 18, 40, 30); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(ox + 18 + q * 54, top + 18, 40, 5); }
        }
        g.fillStyle = '#9a9aa4'; g.fillRect(ox, top, ow, 9); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(ox, top + 9, ow, 2);         // the rolled-up shutter
        glowCopy(ox, top, ow, oh, 0.95);
      }
      floorLine(x, y, CW);
    }
    [1, 0, 2, 3, 6, 5, 4, 7].forEach((kind, k) => shop(CELL.shop + k, kind, 500 + k * 31));
    /* ---- four storeys of flats and offices ---- */
    for (let k = 0; k < 4; k++) {
      R = rng(700 + k * 19); const [x, y] = origin(CELL.flat + k); wall(x, y, CW, CH);
      if (k === 0) for (let q = 0; q < 4; q++) win(x + 40 + q * 120, y + 46, 76, 80, { shade: true, bars: q & 1 ? false : true });
      else if (k === 1) { g.fillStyle = '#31455e'; g.fillRect(x + 30, y + 34, CW - 60, 96); const gr = g.createLinearGradient(x, y, x + CW, y + CH); gr.addColorStop(0, 'rgba(160,210,240,.5)'); gr.addColorStop(1, 'rgba(30,50,80,.2)'); g.fillStyle = gr; g.fillRect(x + 30, y + 34, CW - 60, 96); g.strokeStyle = '#cfd6dc'; g.lineWidth = 4; for (let q = 0; q <= 6; q++) { g.beginPath(); g.moveTo(x + 30 + q * (CW - 60) / 6, y + 34); g.lineTo(x + 30 + q * (CW - 60) / 6, y + 130); g.stroke(); } g.strokeRect(x + 30, y + 34, CW - 60, 96); for (let q = 0; q < 6; q++) if (R() < 0.5) lit(x + 32 + q * (CW - 60) / 6, y + 36, (CW - 60) / 6 - 4, 92, '#fff0c8', 0.8); }
      else if (k === 2) { door(x + 60, y + 40, 90, CH - 46, 0); win(x + 200, y + 46, 90, 76, { shade: true }); win(x + 350, y + 46, 110, 76, { shade: true, shut: true }); g.fillStyle = '#c9c4ba'; g.fillRect(x + 298, y + 100, 44, 30); }
      else { for (let q = 0; q < 3; q++) win(x + 44 + q * 160, y + 40, 110, 84, { shade: true, curtain: true }); wallAd(x + 8, y + 132, 150, 30, 2); }
      if (k !== 1) pipe(x + CW - 22, y, CH); floorLine(x, y, CW);
    }
    /* ---- four blank side walls ---- */
    for (let k = 0; k < 4; k++) { R = rng(900 + k * 23); const [x, y] = origin(CELL.side + k); wall(x, y, CW, CH); if (k === 1) wallAd(x + 120, y + 30, 270, 110, 0); if (k === 2) { poster(x + 80, y + 60, 76, 48, 0); poster(x + 170, y + 66, 70, 44, 2); poster(x + 330, y + 58, 76, 48, 4); } if (k === 3) { pipe(x + 90, y, CH); win(x + 300, y + 50, 70, 60, { shade: true }); } floorLine(x, y, CW); }

    /* ---- set pieces ---- */
    const board = (x, y, w, h, c1, c2, a, b) => { g.fillStyle = c1; rr(g, x, y, w, h, 6); g.fill(); g.strokeStyle = c2; g.lineWidth = 3; g.strokeRect(x + 4, y + 4, w - 8, h - 8); g.fillStyle = c2; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = hi ? a : b; fit(g, t, w - 20, h * 0.62, '800'); g.fillText(t, x + w / 2, y + h / 2 + 1); };
    { R = rng(1201); const [x, y] = origin(CELL.chowki); wall(x, y, CW, CH, '#f3ead2'); g.fillStyle = '#b3201c'; g.fillRect(x, y + CH - 58, CW, 58); g.fillStyle = '#1e3a8a'; g.fillRect(x, y + CH - 62, CW, 8); door(x + 206, y + 44, 100, CH - 46, 0); win(x + 50, y + 50, 100, 64, { shade: true, lit: true }); win(x + 362, y + 50, 100, 64, { shade: true, lit: true }); g.fillStyle = '#3a3a44'; g.fillRect(x + 316, y + 96, 30, 40); g.fillStyle = '#e8e2d0'; g.fillRect(x + 320, y + 100, 22, 14); floorLine(x, y, CW); }
    { R = rng(1202); const [x, y] = origin(CELL.chowkiUp); wall(x, y, CW, CH, '#f3ead2'); g.fillStyle = '#1e3a8a'; g.fillRect(x, y + 20, CW, 8); win(x + 60, y + 50, 110, 70, { shade: true }); win(x + 342, y + 50, 110, 70, { shade: true }); g.fillStyle = '#b3201c'; g.beginPath(); g.arc(x + 256, y + 84, 30, 0, 7); g.fill(); g.fillStyle = '#ffd23a'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r2 = k & 1 ? 9 : 22; g.lineTo(x + 256 + Math.cos(a) * r2, y + 84 + Math.sin(a) * r2); } g.fill(); floorLine(x, y, CW); }
    { R = rng(1203); const [x, y] = origin(CELL.school); wall(x, y, CW, CH, '#fff1c2'); g.fillStyle = '#c9603a'; g.fillRect(x, y + CH - 44, CW, 44); g.fillStyle = '#2a2a34'; g.fillRect(x + 156, y + 40, 200, CH - 40); g.strokeStyle = '#3f7fbf'; g.lineWidth = 4; for (let k = 0; k <= 12; k++) { g.beginPath(); g.moveTo(x + 156 + k * 200 / 12, y + 40); g.lineTo(x + 156 + k * 200 / 12, y + CH); g.stroke(); } g.fillStyle = '#3f7fbf'; g.beginPath(); g.moveTo(x + 150, y + 44); g.quadraticCurveTo(x + 256, y - 2, x + 362, y + 44); g.lineTo(x + 362, y + 30); g.quadraticCurveTo(x + 256, y - 16, x + 150, y + 30); g.fill();
      g.fillStyle = '#1b1440'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 15px ' + FONT; g.fillText(hi ? 'विद्या ददाति विनयम्' : 'LEARN · PLAY · SHINE', x + 256, y + 28); for (const px of [30, 400]) { g.fillStyle = '#2f8f5f'; g.fillRect(x + px, y + 56, 84, 54); g.fillStyle = '#fff'; g.font = '800 13px ' + FONT; g.fillText(hi ? 'क ख ग' : 'A B C', x + px + 42, y + 74); g.fillText('1 2 3', x + px + 42, y + 94); } floorLine(x, y, CW); }
    { R = rng(1204); const [x, y] = origin(CELL.temple); wall(x, y, CW, CH, '#fff3e0'); g.fillStyle = '#e8862a'; g.fillRect(x, y + CH - 30, CW, 30); for (const px of [60, 256, 452]) { g.fillStyle = '#5a3a2a'; g.beginPath(); g.moveTo(x + px - 50, y + CH); g.lineTo(x + px - 50, y + 80); g.quadraticCurveTo(x + px, y + 14, x + px + 50, y + 80); g.lineTo(x + px + 50, y + CH); g.fill(); g.fillStyle = '#2a1a22'; g.beginPath(); g.moveTo(x + px - 40, y + CH); g.lineTo(x + px - 40, y + 84); g.quadraticCurveTo(x + px, y + 30, x + px + 40, y + 84); g.lineTo(x + px + 40, y + CH); g.fill(); lit(x + px - 36, y + 70, 72, CH - 74, '#ffb04a', 0.8); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(x + px, y + 62, 7, 0, 7); g.fill(); }
      for (let k = 0; k < 40; k++) { g.fillStyle = k & 1 ? '#f59a1a' : '#ffd23a'; g.beginPath(); g.arc(x + 8 + k * 12.6, y + 14 + Math.abs(Math.sin(k * 0.5)) * 8, 4, 0, 7); g.fill(); } floorLine(x, y, CW); }
    { R = rng(1205); const [x, y] = origin(CELL.garage); g.fillStyle = '#c9c2b4'; g.fillRect(x, y, CW, CH); g.fillStyle = '#2a2630'; g.fillRect(x + 24, y + 22, CW - 48, CH - 22); g.fillStyle = '#4a4650'; g.fillRect(x + 24, y + CH - 30, CW - 48, 30); for (let k = 0; k < 5; k++) { g.fillStyle = '#1b1b22'; g.beginPath(); g.arc(x + 70 + k * 40, y + CH - 44 - (k % 2) * 30, 17, 0, 7); g.fill(); g.fillStyle = '#6a6a74'; g.beginPath(); g.arc(x + 70 + k * 40, y + CH - 44 - (k % 2) * 30, 7, 0, 7); g.fill(); } g.fillStyle = '#e23d28'; g.fillRect(x + 300, y + 60, 150, 20); g.fillStyle = '#8a8f96'; g.fillRect(x + 300, y + 86, 150, 6); for (let k = 0; k < 8; k++) { g.fillStyle = GOODS[k]; g.fillRect(x + 304 + k * 18, y + 96, 14, 24); } g.fillStyle = '#f5b301'; g.fillRect(x, y, CW, 22); g.fillStyle = '#1b1440'; for (let k = 0; k < 16; k++) { g.beginPath(); g.moveTo(x + k * 32, y); g.lineTo(x + k * 32 + 16, y); g.lineTo(x + k * 32 + 4, y + 22); g.lineTo(x + k * 32 - 12, y + 22); g.fill(); } glowCopy(x + 24, y + 22, CW - 48, CH - 22, 0.7); }
    { R = rng(1206); const [x, y] = origin(CELL.cinema); wall(x, y, CW, CH, '#f6dfe8'); for (let k = 0; k < 3; k++) { g.fillStyle = ['#e23d28', '#f5b301', '#3657c9'][k]; g.fillRect(x + 24 + k * 160, y + 26, 144, CH - 60); g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(x + 96 + k * 160, y + 74, 28, 0, 7); g.fill(); g.fillStyle = '#1b1440'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 17px ' + FONT; g.fillText(hi ? ['धमाल', 'गली बॉय नहीं', 'चाय पे चर्चा'][k] : ['DHAMAAL', 'GULLY GANG', 'CHAI PE'][k], x + 96 + k * 160, y + 124, 136); lit(x + 24 + k * 160, y + 26, 144, CH - 60, '#ffe2b0', 0.5); } g.fillStyle = '#3a2a3a'; g.fillRect(x, y + CH - 30, CW, 30); for (let k = 0; k < 26; k++) { g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(x + 10 + k * 19.7, y + 12, 4, 0, 7); g.fill(); lit(x + 4 + k * 19.7, y + 6, 12, 12, '#ffe14a'); } }
    { R = rng(1207); const [x, y] = origin(CELL.stand); g.fillStyle = '#d9d2c2'; g.fillRect(x, y, CW, CH); g.fillStyle = '#3a3440'; g.fillRect(x + 20, y + 30, CW - 40, CH - 30); for (let k = 0; k < 4; k++) { g.fillStyle = '#c9c2b4'; g.fillRect(x + 20 + k * 157, y + 30, 14, CH - 30); } g.fillStyle = '#f5b301'; g.fillRect(x, y, CW, 30); g.fillStyle = '#1b1440'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 20px ' + FONT; g.fillText(hi ? 'सवारी · सवारी · सवारी' : 'SAWAARI · SAWAARI', x + 256, y + 16); poster(x + 60, y + 60, 90, 50, 1); poster(x + 360, y + 64, 90, 50, 3); }
    { R = rng(1208); const [x, y] = origin(CELL.lawn); for (let k = 0; k < 16; k++) { g.fillStyle = k & 1 ? '#e23d28' : '#ffc23a'; g.fillRect(x + k * 32, y, 32, CH); } g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < 16; k++) g.fillRect(x + k * 32 + 26, y, 6, CH); g.fillStyle = '#7a1f3a'; g.beginPath(); g.moveTo(x + 176, y + CH); g.lineTo(x + 176, y + 70); g.quadraticCurveTo(x + 256, y + 10, x + 336, y + 70); g.lineTo(x + 336, y + CH); g.fill(); for (let k = 0; k < 42; k++) { g.fillStyle = k & 1 ? '#fff4d8' : '#ffd23a'; g.beginPath(); g.arc(x + 6 + k * 12.2, y + 10 + Math.abs(Math.sin(k * 0.45)) * 12, 4, 0, 7); g.fill(); lit(x + k * 12.2, y + 4, 12, 22, '#ffe9a0', 0.9); } }
    { R = rng(1209); const [x, y] = origin(CELL.cottage); wall(x, y, CW, CH); g.fillStyle = '#b5846a'; g.fillRect(x, y + CH - 22, CW, 22); door(x + 208, y + 48, 96, CH - 48, 0); win(x + 54, y + 54, 100, 70, { shade: true, shut: true }); win(x + 358, y + 54, 100, 70, { shade: true, shut: true }); for (const px of [16, 470]) { g.fillStyle = '#c9603a'; g.fillRect(x + px, y + CH - 46, 26, 24); g.fillStyle = '#e85d9f'; g.beginPath(); g.arc(x + px + 13, y + CH - 54, 14, 0, 7); g.fill(); g.fillStyle = '#3f9a4a'; g.beginPath(); g.arc(x + px + 6, y + CH - 48, 9, 0, 7); g.fill(); } floorLine(x, y, CW); }

    /* ---- Bimal Pan Palace: two cells wide and two tall, so it is four times as sharp as anything else in the street ---- */
    { R = rng(1300); const [x, y] = origin(CELL.bimal), W2 = CW * 2, H2 = CH * 2;
      g.fillStyle = '#0e6f5c'; g.fillRect(x, y, W2, H2);
      for (let k = 0; k < 2; k++) { g.fillStyle = '#f2e6c8'; g.fillRect(x + (k ? W2 - 70 : 0), y, 70, H2); g.fillStyle = '#b3201c'; for (let q = 0; q < 9; q++) { g.beginPath(); g.arc(x + (k ? W2 - 35 : 35), y + 24 + q * 38, 11, 0, 7); g.fill(); } g.fillStyle = '#ffb400'; for (let q = 0; q < 9; q++) { g.beginPath(); g.arc(x + (k ? W2 - 35 : 35), y + 24 + q * 38, 5, 0, 7); g.fill(); } }
      const ox = x + 70, ow = W2 - 140, top = y + 20, oh = H2 - 20, gr = g.createLinearGradient(0, top, 0, top + oh); gr.addColorStop(0, '#2a1a2a'); gr.addColorStop(1, '#4a2f3a'); g.fillStyle = gr; g.fillRect(ox, top, ow, oh);
      g.fillStyle = '#f7d9a0'; g.fillRect(ox + 10, top + 8, ow - 20, 6);                                                         // tube lights
      // a mirror-tiled back wall and shelves
      for (let ty2 = 0; ty2 < 3; ty2++) for (let q = 0; q < 20; q++) { g.fillStyle = (q + ty2) & 1 ? '#3f8f84' : '#2f7a70'; g.fillRect(ox + 12 + q * ((ow - 24) / 20), top + 26 + ty2 * 30, (ow - 24) / 20 - 2, 28); }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(ox + 12, top + 26, ow - 24, 6);
      for (let s = 0; s < 2; s++) { const sy = top + 126 + s * 44; g.fillStyle = '#7a4a2c'; g.fillRect(ox + 16, sy + 34, ow - 32, 6); for (let q = 0; q < 26; q++) { const jx = ox + 22 + q * ((ow - 44) / 26); if ((q + s) % 5 === 4) { g.fillStyle = GOODS[(q * 3) % 9]; g.fillRect(jx, sy + 6, 22, 28); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(jx, sy + 6, 22, 5); } else { g.fillStyle = 'rgba(214,238,244,.8)'; rr(g, jx, sy + 4, 22, 30, 6); g.fill(); g.fillStyle = ['#b3201c', '#e9b44c', '#3fa34d', '#e85d9f', '#f08a3a', '#8a5a2a'][(q + s * 2) % 6]; rr(g, jx + 2, sy + 14, 18, 18, 4); g.fill(); g.fillStyle = '#c8281e'; g.fillRect(jx + 1, sy, 20, 6); } } }
      // strings of packets and a row of hanging garlands
      for (let q = 0; q < 12; q++) { const sx = ox + 40 + q * ((ow - 80) / 11); g.strokeStyle = '#d9c9a0'; g.lineWidth = 1; g.beginPath(); g.moveTo(sx, top + 14); g.lineTo(sx, top + 110); g.stroke(); for (let v = 0; v < 7; v++) { g.fillStyle = GOODS[(q * 2 + v) % 9]; rr(g, sx - 8, top + 18 + v * 13, 16, 11, 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(sx - 8, top + 18 + v * 13, 16, 3); } }
      for (let q = 0; q < 70; q++) { const t = q / 69, gx = ox + 6 + t * (ow - 12), gy = top + 4 + Math.abs(Math.sin(t * Math.PI * 5)) * 20; g.fillStyle = q % 3 === 0 ? '#fff4d8' : q % 3 === 1 ? '#f59a1a' : '#ffd23a'; g.beginPath(); g.arc(gx, gy, 5.5, 0, 7); g.fill(); }
      // the counter: brass tray, heaped leaves, a row of little tins, a striped front
      const cy = top + oh - 96; g.fillStyle = '#8a5a34'; g.fillRect(ox, cy, ow, 96); g.fillStyle = '#b07a44'; g.fillRect(ox, cy, ow, 10);
      for (let q = 0; q < 30; q++) { g.fillStyle = q & 1 ? '#b3201c' : '#ffb400'; g.fillRect(ox + q * (ow / 30), cy + 62, ow / 30, 34); } g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(ox, cy + 62, ow, 4);
      g.fillStyle = '#d9b45a'; g.beginPath(); g.ellipse(ox + ow * 0.3, cy + 6, 120, 16, 0, 0, 7); g.fill(); g.fillStyle = '#f0d27a'; g.beginPath(); g.ellipse(ox + ow * 0.3, cy + 3, 104, 11, 0, 0, 7); g.fill();
      for (let q = 0; q < 26; q++) { const lx = ox + ow * 0.3 - 90 + (q % 13) * 14 + ((q / 13) | 0) * 7, ly = cy - 2 - ((q / 13) | 0) * 7; g.fillStyle = q & 1 ? '#2f9a4a' : '#3fb85a'; g.beginPath(); g.moveTo(lx, ly + 8); g.quadraticCurveTo(lx - 11, ly - 4, lx, ly - 12); g.quadraticCurveTo(lx + 11, ly - 4, lx, ly + 8); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(lx, ly + 6); g.lineTo(lx, ly - 9); g.stroke(); }
      for (let q = 0; q < 10; q++) { const tx2 = ox + ow * 0.55 + q * 34; g.fillStyle = '#c9c9d2'; rr(g, tx2, cy - 16, 26, 20, 4); g.fill(); g.fillStyle = ['#b3201c', '#8a5a2a', '#e9e2d0', '#3fa34d', '#f5b301'][q % 5]; g.beginPath(); g.ellipse(tx2 + 13, cy - 15, 11, 4, 0, 0, 7); g.fill(); }
      g.fillStyle = '#fff4d8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 26px ' + FONT; g.fillText(hi ? 'मीठा · सादा · बनारसी' : 'MEETHA · SAADA · BANARASI', ox + ow / 2, cy + 38, ow - 60);
      g.fillStyle = '#b9b0a0'; g.fillRect(x, y + H2 - 8, W2, 8);
      glowCopy(ox, top, ow, oh, 1); lit(ox + 10, top + 8, ow - 20, 6, '#fff6d8'); }
    { R = rng(1301); const [x, y] = origin(CELL.bimalUp); wall(x, y, CW, CH, '#fbe9c8'); win(x + 50, y + 46, 110, 80, { shade: true, shut: true, lit: true }); win(x + 352, y + 46, 110, 80, { shade: true, shut: true, lit: true }); g.fillStyle = '#b3201c'; g.beginPath(); g.arc(x + 256, y + 86, 34, 0, 7); g.fill(); g.fillStyle = '#3fb85a'; g.beginPath(); g.moveTo(x + 256, y + 110); g.quadraticCurveTo(x + 228, y + 80, x + 256, y + 60); g.quadraticCurveTo(x + 284, y + 80, x + 256, y + 110); g.fill(); floorLine(x, y, CW); }

    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const glow = new THREE.CanvasTexture(ev); glow.colorSpace = THREE.SRGBColorSpace;
    return { map, glow };
  }

  /* ================= the ground: 8 by 8 squares, each one 10 m of town ================= */
  const GW = 2048, GC = 256, GN = 8;
  const GCELL = { road: 0, plain: 16, dirt: 20, grass: 22, plaza: 24, field: 26, rail: 27, water: 28, corner: 30, concrete: 31, roof: 32, tin: 36, zebraH: 38, zebraV: 39 };
  function groundUV(cell) { const c = cell % GN, r = (cell / GN) | 0, px = 2.5 / GW; return [c / GN + px, 1 - r / GN - px, (c + 1) / GN - px, 1 - r / GN - px, (c + 1) / GN - px, 1 - (r + 1) / GN + px, c / GN + px, 1 - (r + 1) / GN + px]; }   // corners: (x0,z0) (x1,z0) (x1,z1) (x0,z1)
  function ground() {
    const cv = document.createElement('canvas'); cv.width = cv.height = GW; const g = cv.getContext('2d'); let R = rng(11);
    const origin = cell => [(cell % GN) * GC, ((cell / GN) | 0) * GC], M = GC / 10;      // pixels a metre
    function speck(x, y, n, cols, s0, s1) { for (let k = 0; k < n; k++) { g.fillStyle = cols[(R() * cols.length) | 0]; const s = s0 + R() * (s1 - s0); g.fillRect(x + R() * (GC - s), y + R() * (GC - s), s, s); } }
    function asphalt(x, y, v) {
      g.fillStyle = '#5a5964'; g.fillRect(x, y, GC, GC); speck(x, y, 900, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.07)', 'rgba(120,110,100,.08)'], 1, 3);
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(40,38,48,.12)'; g.beginPath(); g.ellipse(x + GC * (0.3 + 0.4 * (k & 1)), y + R() * GC, 14 + R() * 12, 50 + R() * 60, 0, 0, 7); g.fill(); }
      if (v === 1 || v === 3) { g.fillStyle = 'rgba(46,44,54,.55)'; const px = x + 30 + R() * 110, py = y + 30 + R() * 110; rr(g, px, py, 50 + R() * 50, 40 + R() * 40, 5); g.fill(); g.strokeStyle = 'rgba(30,28,36,.5)'; g.lineWidth = 2; g.stroke(); }
      if (v === 2 || v === 3) { g.strokeStyle = 'rgba(30,28,36,.55)'; g.lineWidth = 1.5; g.beginPath(); let cx = x + 20 + R() * 200, cy = y + 10; g.moveTo(cx, cy); for (let k = 0; k < 9; k++) { cx += (R() - 0.5) * 50; cy += 14 + R() * 20; g.lineTo(Math.max(x + 4, Math.min(x + GC - 4, cx)), Math.min(y + GC - 4, cy)); } g.stroke(); }
      if (v === 4) { g.fillStyle = '#44434c'; g.beginPath(); g.arc(x + 128, y + 128, 16, 0, 7); g.fill(); g.strokeStyle = '#2f2e36'; g.lineWidth = 3; g.stroke(); g.lineWidth = 1.5; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + 116, y + 128 + k * 5); g.lineTo(x + 140, y + 128 + k * 5); g.stroke(); } }
    }
    function pavers(x, y, w, h) { g.fillStyle = '#c9b9a4'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(90,70,60,.3)'; g.lineWidth = 1; for (let k = 0; k <= Math.max(w, h); k += 9) { g.beginPath(); if (w >= h) { g.moveTo(x + k, y); g.lineTo(x + k, y + h); } else { g.moveTo(x, y + k); g.lineTo(x + w, y + k); } g.stroke(); } g.fillStyle = 'rgba(80,60,50,.12)'; for (let k = 0; k < 8; k++) g.fillRect(x + R() * w, y + R() * h, 4 + R() * 10, 3 + R() * 6); }
    const FP = Math.round(1.15 * M), KB = Math.round(0.3 * M);        // footpath and kerb, in pixels
    /* kerb stones, black and yellow, along a strip */
    function kerb(x, y, w, h) { const along = w >= h, n = Math.max(1, Math.round((along ? w : h) / 13)); for (let k = 0; k < n; k++) { g.fillStyle = k & 1 ? '#f2c318' : '#26242c'; if (along) g.fillRect(x + k * w / n, y, w / n + 0.5, h); else g.fillRect(x, y + k * h / n, w, h / n + 0.5); } g.fillStyle = 'rgba(255,255,255,.18)'; if (along) g.fillRect(x, y, w, 1.5); else g.fillRect(x, y, 1.5, h); }
    /* sixteen road squares: bit 0 kerb on +x, 1 on +z, 2 on -x, 3 on -z (canvas right, bottom, left, top) */
    for (let m = 0; m < 16; m++) {
      R = rng(40 + m); const [x, y] = origin(GCELL.road + m); asphalt(x, y, m % 4 === 3 ? 2 : m % 5 === 1 ? 1 : 0);
      const e = [m & 1, m & 2, m & 4, m & 8];
      if (e[0]) { pavers(x + GC - FP, y, FP, GC); kerb(x + GC - FP - KB, y, KB, GC); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + GC - FP - KB - 5, y, 5, GC); }
      if (e[2]) { pavers(x, y, FP, GC); kerb(x + FP, y, KB, GC); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + FP + KB, y, 5, GC); }
      if (e[1]) { pavers(x, y + GC - FP, GC, FP); kerb(x, y + GC - FP - KB, GC, KB); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y + GC - FP - KB - 5, GC, 5); }
      if (e[3]) { pavers(x, y, GC, FP); kerb(x, y + FP, GC, KB); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y + FP + KB, GC, 5); }
      /* round the outside of a bend: where two kerbs meet, sweep the kerb round in a curve and pave the corner */
      const RC = Math.round(3.2 * M), D = FP + KB;
      for (const [a, b, sx, sy] of [[0, 1, 1, 1], [2, 1, -1, 1], [2, 3, -1, -1], [0, 3, 1, -1]]) if (e[a] && e[b]) {
        const qx = sx > 0 ? x + GC : x, qy = sy > 0 ? y + GC : y, cx = qx - sx * (D + RC), cy = qy - sy * (D + RC), a0 = sx > 0 ? (sy > 0 ? 0 : Math.PI * 1.5) : (sy > 0 ? Math.PI / 2 : Math.PI);
        g.save(); g.beginPath(); g.rect(Math.min(cx, cx + sx * (RC + KB)), Math.min(cy, cy + sy * (RC + KB)), RC + KB, RC + KB); g.clip();
        g.fillStyle = '#c9b9a4'; g.beginPath(); g.rect(cx - RC - KB, cy - RC - KB, 2 * (RC + KB), 2 * (RC + KB)); g.arc(cx, cy, RC, 0, 6.2832); g.fill('evenodd');
        g.strokeStyle = 'rgba(90,70,60,.3)'; g.lineWidth = 1; for (let k = 1; k < 7; k++) { const an = a0 + k * Math.PI / 14; g.beginPath(); g.moveTo(cx + Math.cos(an) * (RC + KB), cy + Math.sin(an) * (RC + KB)); g.lineTo(cx + Math.cos(an) * (RC + KB + 40), cy + Math.sin(an) * (RC + KB + 40)); g.stroke(); }
        g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, RC - 2.5, a0, a0 + Math.PI / 2); g.stroke();
        const n = 10; for (let k = 0; k < n; k++) { const b0 = a0 + k * Math.PI / 2 / n; g.strokeStyle = k & 1 ? '#f2c318' : '#26242c'; g.lineWidth = KB; g.beginPath(); g.arc(cx, cy, RC + KB / 2, b0, b0 + Math.PI / 2 / n + 0.01); g.stroke(); }
        g.restore();
      }
      /* a dashed centre line on a plain straight */
      if (m === 10) { g.fillStyle = 'rgba(255,246,214,.92)'; for (const u of [0.12, 0.62]) g.fillRect(x + GC * u, y + GC / 2 - 2.5, GC * 0.26, 5); }
      if (m === 5) { g.fillStyle = 'rgba(255,246,214,.92)'; for (const u of [0.12, 0.62]) g.fillRect(x + GC / 2 - 2.5, y + GC * u, 5, GC * 0.26); }
    }
    for (let k = 0; k < 4; k++) { R = rng(80 + k); const [x, y] = origin(GCELL.plain + k); asphalt(x, y, [0, 1, 2, 4][k]); }
    for (let k = 0; k < 2; k++) { R = rng(90 + k); const [x, y] = origin(GCELL.dirt + k); g.fillStyle = k ? '#d6b27e' : '#dcb983'; g.fillRect(x, y, GC, GC); speck(x, y, 500, ['rgba(120,90,50,.12)', 'rgba(255,240,200,.14)', 'rgba(90,70,40,.1)'], 2, 7); for (let q = 0; q < 12; q++) { g.fillStyle = 'rgba(130,160,70,.5)'; g.beginPath(); g.ellipse(x + 10 + R() * 236, y + 10 + R() * 236, 4 + R() * 7, 3 + R() * 4, R() * 3, 0, 7); g.fill(); } for (let q = 0; q < 14; q++) { g.fillStyle = 'rgba(120,100,80,.5)'; g.beginPath(); g.arc(x + 8 + R() * 240, y + 8 + R() * 240, 1.5 + R() * 2.5, 0, 7); g.fill(); } }
    for (let k = 0; k < 2; k++) { R = rng(95 + k); const [x, y] = origin(GCELL.grass + k); g.fillStyle = k ? '#74c152' : '#6ab94a'; g.fillRect(x, y, GC, GC); speck(x, y, 1100, ['rgba(40,110,40,.18)', 'rgba(190,230,110,.2)', 'rgba(90,160,60,.2)'], 2, 6); for (let q = 0; q < 10; q++) { g.fillStyle = ['#fff4d8', '#ffd23a', '#ff9ac8'][q % 3]; g.beginPath(); g.arc(x + 10 + R() * 236, y + 10 + R() * 236, 2.2, 0, 7); g.fill(); } }
    for (let k = 0; k < 2; k++) { R = rng(98 + k); const [x, y] = origin(GCELL.plaza + k); g.fillStyle = k ? '#e3c69a' : '#ead2a6'; g.fillRect(x, y, GC, GC); g.strokeStyle = 'rgba(120,90,60,.3)'; g.lineWidth = 1.5; for (let q = 0; q <= 8; q++) { g.beginPath(); g.moveTo(x + q * 32, y); g.lineTo(x + q * 32, y + GC); g.stroke(); g.beginPath(); g.moveTo(x, y + q * 32); g.lineTo(x + GC, y + q * 32); g.stroke(); } for (let q = 0; q < 64; q++) if (R() < 0.3) { g.fillStyle = R() < 0.5 ? 'rgba(180,90,60,.22)' : 'rgba(255,255,255,.14)'; g.fillRect(x + (q % 8) * 32 + 1, y + ((q / 8) | 0) * 32 + 1, 30, 30); } }
    { R = rng(101); const [x, y] = origin(GCELL.field); g.fillStyle = '#a9c24a'; g.fillRect(x, y, GC, GC); for (let q = 0; q < 10; q++) { g.fillStyle = q & 1 ? '#8fb53a' : '#c9b84a'; g.fillRect(x + 8, y + 6 + q * 25, GC - 16, 15); } speck(x, y, 400, ['rgba(60,100,30,.2)', 'rgba(230,220,120,.2)'], 2, 5); }
    { R = rng(102); const [x, y] = origin(GCELL.rail); g.fillStyle = '#8a7f78'; g.fillRect(x, y, GC, GC); speck(x, y, 1200, ['rgba(40,30,30,.25)', 'rgba(220,210,200,.2)', 'rgba(110,80,60,.25)'], 2, 5); for (let q = 0; q < 10; q++) { g.fillStyle = '#5a4030'; g.fillRect(x + 8 + q * 25, y + 62, 13, 132); } for (const zz of [88, 168]) { g.fillStyle = '#3a3640'; g.fillRect(x, y + zz - 4, GC, 8); g.fillStyle = '#c9c9d2'; g.fillRect(x, y + zz - 2, GC, 3); } }
    { R = rng(103); const [x, y] = origin(GCELL.water); g.fillStyle = '#2aa9d6'; g.fillRect(x, y, GC, GC); for (let q = 0; q < 60; q++) { g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,.3)' : 'rgba(10,80,130,.25)'; g.lineWidth = 2; const wx = x + R() * 220, wy = y + 6 + R() * 244; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 12, wy - 5, wx + 26, wy); g.stroke(); } }
    { R = rng(104); const [x, y] = origin(GCELL.corner); g.clearRect(x, y, GC, GC); pavers(x, y, GC, GC); }
    { R = rng(105); const [x, y] = origin(GCELL.concrete); g.fillStyle = '#cfc8ba'; g.fillRect(x, y, GC, GC); speck(x, y, 500, ['rgba(0,0,0,.06)', 'rgba(255,255,255,.1)'], 2, 8); g.strokeStyle = 'rgba(80,70,60,.3)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, GC / 2, GC / 2); g.strokeRect(x + GC / 2, y + GC / 2, GC / 2 - 1, GC / 2 - 1); for (let q = 0; q < 3; q++) { g.fillStyle = 'rgba(40,40,50,.2)'; g.beginPath(); g.ellipse(x + 40 + R() * 180, y + 40 + R() * 180, 12 + R() * 18, 8 + R() * 10, R() * 3, 0, 7); g.fill(); } }
    /* four roofs, near white so the building colour shows through: screed, patches, a drain stain, tiles */
    for (let k = 0; k < 4; k++) { R = rng(110 + k); const [x, y] = origin(GCELL.roof + k); g.fillStyle = '#e9e2d6'; g.fillRect(x, y, GC, GC); speck(x, y, 600, ['rgba(0,0,0,.06)', 'rgba(255,255,255,.12)', 'rgba(90,80,60,.08)'], 2, 9); g.strokeStyle = 'rgba(60,50,50,.4)'; g.lineWidth = 7; g.strokeRect(x + 3.5, y + 3.5, GC - 7, GC - 7); for (let q = 0; q < 4; q++) { g.fillStyle = 'rgba(50,60,60,.16)'; g.beginPath(); g.ellipse(x + 30 + R() * 196, y + 30 + R() * 196, 16 + R() * 34, 10 + R() * 20, R() * 3, 0, 7); g.fill(); }
      if (k === 1) { g.strokeStyle = 'rgba(120,60,40,.35)'; g.lineWidth = 1.5; for (let q = 1; q < 8; q++) { g.beginPath(); g.moveTo(x + q * 32, y + 8); g.lineTo(x + q * 32, y + GC - 8); g.stroke(); g.beginPath(); g.moveTo(x + 8, y + q * 32); g.lineTo(x + GC - 8, y + q * 32); g.stroke(); } } if (k === 2) { g.fillStyle = 'rgba(30,60,90,.3)'; rr(g, x + 40, y + 50, 90, 60, 6); g.fill(); } if (k === 3) { g.fillStyle = 'rgba(70,60,50,.3)'; g.fillRect(x + 150, y + 20, 70, 110); } }
    for (let k = 0; k < 2; k++) { R = rng(120 + k); const [x, y] = origin(GCELL.tin + k); g.fillStyle = k ? '#d9603a' : '#9aa6b0'; g.fillRect(x, y, GC, GC); for (let q = 0; q < 32; q++) { g.fillStyle = q & 1 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.14)'; g.fillRect(x + q * 8, y, 4, GC); } for (let q = 0; q < 8; q++) { g.fillStyle = 'rgba(110,60,30,.25)'; g.fillRect(x + R() * 230, y + R() * 200, 8 + R() * 16, 20 + R() * 50); } }
    /* zebra crossings on plain asphalt, along x and along z */
    for (let k = 0; k < 2; k++) { R = rng(130 + k); const [x, y] = origin(GCELL.zebraH + k); asphalt(x, y, 0); g.fillStyle = 'rgba(255,248,224,.94)'; for (let q = 0; q < 7; q++) { if (k) g.fillRect(x + 14 + q * 34, y + 70, 20, 116); else g.fillRect(x + 70, y + 14 + q * 34, 116, 20); } }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return { map };
  }

  /* ================= the sky: one wide painting wrapped right round ================= */
  function sky(k) {
    const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), R = rng(200 + k);
    const ST = [[['#1b78c8', 0], ['#4fa8e0', 0.3], ['#a8dcf0', 0.46], ['#f6ecd0', 0.52], ['#f0dcb4', 1]], [['#2a4a98', 0], ['#7a6ab8', 0.26], ['#ff9a6a', 0.43], ['#ffd08a', 0.5], ['#ffc48a', 1]], [['#040820', 0], ['#0e1a44', 0.3], ['#243468', 0.48], ['#2a3566', 0.52], ['#1c2448', 1]]][k];
    const gr = g.createLinearGradient(0, 0, 0, H); ST.forEach(s => gr.addColorStop(s[1], s[0])); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sunX = [300, 250, 700][k], sunY = [70, 208, 96][k];
    if (k === 2) { for (let q = 0; q < 320; q++) { const y = R() * H * 0.48; g.fillStyle = 'rgba(255,255,255,' + (0.3 + R() * 0.7) * (1 - y / (H * 0.5)) + ')'; const s = R() < 0.1 ? 2 : 1; g.fillRect(R() * W, y, s, s); } }
    const halo = g.createRadialGradient(sunX, sunY, 4, sunX, sunY, k === 1 ? 260 : 150); halo.addColorStop(0, ['rgba(255,255,240,.95)', 'rgba(255,230,160,.95)', 'rgba(220,230,255,.5)'][k]); halo.addColorStop(0.12, ['rgba(255,250,220,.5)', 'rgba(255,190,110,.6)', 'rgba(180,200,255,.2)'][k]); halo.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    g.fillStyle = ['#fffdf0', '#fff0c0', '#f4f2e6'][k]; g.beginPath(); g.arc(sunX, sunY, [16, 20, 15][k], 0, 7); g.fill();
    if (k === 2) { g.fillStyle = '#0e1a44'; g.beginPath(); g.arc(sunX + 7, sunY - 4, 13, 0, 7); g.fill(); }
    const cc = [['rgba(255,255,255,.9)', 'rgba(230,240,250,.55)'], ['rgba(255,214,170,.9)', 'rgba(210,130,150,.55)'], ['rgba(60,74,120,.6)', 'rgba(30,40,80,.5)']][k];
    for (let q = 0; q < 16; q++) { const cx = R() * W, cy = 60 + R() * 150, s = 0.6 + R() * 1.3; for (let p = 0; p < 7; p++) { g.fillStyle = p < 3 ? cc[1] : cc[0]; g.beginPath(); g.ellipse(cx + (p - 3) * 22 * s + R() * 8, cy + (p < 3 ? 7 : 0) - Math.sin(p / 6 * Math.PI) * 10 * s, 30 * s, 11 * s, 0, 0, 7); g.fill(); } }
    // haze along the horizon so the far end of a street melts into the sky
    const hz = g.createLinearGradient(0, H * 0.4, 0, H * 0.56); hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, ['rgba(246,232,204,.9)', 'rgba(255,208,150,.9)', 'rgba(40,52,100,.9)'][k]); g.fillStyle = hz; g.fillRect(0, H * 0.4, W, H * 0.2);
    g.drawImage(cv, 0, 0, 12, H, W - 12, 0, 12, H);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
  }
  /* a soft round glow, for lamps and the light spilling out of shops */
  function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

  window.MMArt = { facade, facadeUV, CELL, ground, groundUV, GCELL, sky, glowTex, canHindi, rng, FONT };
})();
