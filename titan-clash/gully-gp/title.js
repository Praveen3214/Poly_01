/* Gully Grand Prix: the painted title screen. Everything is drawn here with canvas paths; there are no picture files. */
(function () {
  'use strict';
  const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const T = { cv: null, g: null, w: 0, h: 0, on: false, t: 0, last: 0, frames: 0 };
  const INK = '#2a1533', CREAM = '#fff3d6', RED = '#e23d28', GOLD = '#f5b301', TEAL = '#0a7e8c';
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const hash = i => { let x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

  function skyline(g, w, base, s, col, t) {   // far roofs: a clock tower, a water tank, a spire, the mela wheel
    g.fillStyle = col;
    for (let i = 0; i < 26; i++) { const bw = (30 + hash(i) * 50) * s, bh = (30 + hash(i + 50) * 90) * s, x = i * 62 * s - 20 * s; g.fillRect(x, base - bh, bw, bh + 4); if (hash(i + 9) > 0.6) g.fillRect(x + bw * 0.2, base - bh - 12 * s, bw * 0.3, 12 * s); }
    const cx = w * 0.2; g.fillRect(cx - 13 * s, base - 190 * s, 26 * s, 190 * s); g.beginPath(); g.moveTo(cx - 20 * s, base - 190 * s); g.lineTo(cx, base - 232 * s); g.lineTo(cx + 20 * s, base - 190 * s); g.fill();
    g.save(); g.fillStyle = CREAM; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx, base - 166 * s, 9 * s, 0, 7); g.fill(); g.restore();
    const tx = w * 0.56; g.fillRect(tx - 30 * s, base - 150 * s, 60 * s, 42 * s); for (const o of [-24, 20]) g.fillRect(tx + o * s, base - 110 * s, 5 * s, 110 * s);
    const sx = w * 0.4; for (let q = 0; q < 5; q++) g.fillRect(sx - (26 - q * 5) * s, base - (70 + q * 18) * s, (52 - q * 10) * s, 20 * s);
    const fx = w * 0.84, fy = base - 120 * s, R = 78 * s; g.strokeStyle = col; g.lineWidth = 5 * s; g.beginPath(); g.arc(fx, fy, R, 0, 7); g.stroke();
    for (let q = 0; q < 10; q++) { const a = q / 10 * 6.283 + t * 0.15; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + Math.cos(a) * R, fy + Math.sin(a) * R); g.stroke(); g.fillRect(fx + Math.cos(a) * R - 7 * s, fy + Math.sin(a) * R - 2 * s, 14 * s, 13 * s); }
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx - 34 * s, base); g.moveTo(fx, fy); g.lineTo(fx + 34 * s, base); g.stroke();
  }
  function shops(g, w, base, s, t) {
    const cols = ['#f6e3c8', '#f5cfa8', '#bfe3e0', '#f7d6dc', '#d9e8b9', '#ffe9a8', '#cfd8f2'], aw = [RED, TEAL, GOLD, '#e85d9f', '#3fa34d', '#7b4fd6'];
    let x = -((t * 14 * s) % (150 * s)) - 60 * s, i = Math.floor(t * 14 / 150);
    for (; x < w + 20; i++) {
      const bw = 150 * s, bh = (150 + hash(i) * 110) * s; g.fillStyle = cols[((i % 7) + 7) % 7]; g.fillRect(x, base - bh, bw - 4 * s, bh);
      g.fillStyle = '#31506b'; for (let r = 0; r < Math.floor((bh - 70 * s) / (46 * s)); r++) for (let c = 0; c < 3; c++) g.fillRect(x + (18 + c * 44) * s, base - bh + (16 + r * 46) * s, 24 * s, 28 * s);
      g.fillStyle = '#3a2a2e'; g.fillRect(x + 10 * s, base - 62 * s, bw - 24 * s, 62 * s);
      const a = aw[((i % 6) + 6) % 6]; for (let q = 0; q < 6; q++) { g.fillStyle = q & 1 ? CREAM : a; g.beginPath(); g.moveTo(x + (4 + q * 23.5) * s, base - 74 * s); g.lineTo(x + (4 + (q + 1) * 23.5) * s, base - 74 * s); g.lineTo(x + ((q + 1) * 23.5 - 2) * s, base - 50 * s); g.lineTo(x + (q * 23.5 - 2) * s, base - 50 * s); g.fill(); }
      x += bw;
    }
  }
  function bunting(g, w, y, s, t) {
    const cs = [RED, GOLD, '#12a5b5', '#e85d9f', '#3fa34d', '#ff7a1a'];
    for (let row = 0; row < 2; row++) {
      const n = Math.ceil(w / (34 * s)) + 1; g.strokeStyle = INK; g.lineWidth = 2 * s; g.beginPath();
      const yy = i => y + row * 46 * s + Math.sin(i / n * 3.1416) * 44 * s + Math.sin(t * 1.6 + i * 0.5 + row) * 3 * s;
      for (let i = 0; i <= n; i++) { const x = i * 34 * s - 10 * s; if (i) g.lineTo(x, yy(i)); else g.moveTo(x, yy(i)); } g.stroke();
      for (let i = 0; i < n; i++) { const x = i * 34 * s - 10 * s, sw = Math.sin(t * 2.2 + i * 0.9 + row) * 4 * s; g.fillStyle = cs[(i + row * 2) % 6]; g.beginPath(); g.moveTo(x + 3 * s, yy(i) + 1); g.lineTo(x + 31 * s, yy(i + 1) + 1); g.lineTo(x + 17 * s + sw, (yy(i) + yy(i + 1)) / 2 + 30 * s); g.fill(); }
    }
  }
  function wheel(g, x, y, r, a) {
    g.fillStyle = '#1d1b22'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#d9d0bc'; g.beginPath(); g.arc(x, y, r * 0.55, 0, 7); g.fill();
    g.strokeStyle = '#8f8a99'; g.lineWidth = r * 0.12; for (let q = 0; q < 5; q++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + q * 1.2566) * r * 0.52, y + Math.sin(a + q * 1.2566) * r * 0.52); g.stroke(); }
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, r * 0.16, 0, 7); g.fill();
  }
  function auto(g, x, y, s, t) {   // our auto, side on, driving to the right; (x, y) is where the back wheel meets the road
    const bob = Math.sin(t * 9) * 2.2 * s, spin = t * 11;
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(42,21,51,.28)'; g.beginPath(); g.ellipse(120 * s, 4 * s, 170 * s, 13 * s, 0, 0, 7); g.fill();
    for (let q = 0; q < 4; q++) { const k = ((t * 1.4 + q * 0.25) % 1); g.fillStyle = `rgba(255,243,214,${0.5 * (1 - k)})`; g.beginPath(); g.arc(-40 * s - k * 110 * s, -34 * s - k * 30 * s, (10 + k * 26) * s, 0, 7); g.fill(); }   // exhaust
    g.translate(0, bob); g.lineJoin = 'round';
    // canopy
    g.fillStyle = CREAM; g.strokeStyle = INK; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(-22 * s, -98 * s); g.quadraticCurveTo(-26 * s, -206 * s, 60 * s, -214 * s); g.lineTo(196 * s, -206 * s); g.quadraticCurveTo(214 * s, -202 * s, 218 * s, -182 * s); g.lineTo(84 * s, -176 * s); g.quadraticCurveTo(70 * s, -150 * s, 70 * s, -98 * s); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = GOLD; g.beginPath(); g.moveTo(-23 * s, -112 * s); g.lineTo(70 * s, -112 * s); g.lineTo(70 * s, -98 * s); g.lineTo(-22 * s, -98 * s); g.fill();
    // the passenger in the back, scarf flying
    g.fillStyle = '#e85d9f'; rr(g, 4 * s, -128 * s, 44 * s, 44 * s, 10 * s); g.fill(); g.fillStyle = '#c98d62'; g.beginPath(); g.arc(28 * s, -146 * s, 17 * s, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(24 * s, -152 * s, 18 * s, 2.6, 5.9); g.fill();
    g.strokeStyle = '#ffd23a'; g.lineWidth = 9 * s; g.lineCap = 'round'; g.beginPath(); g.moveTo(12 * s, -126 * s); g.quadraticCurveTo(-30 * s, -140 * s + Math.sin(t * 7) * 8 * s, -74 * s, -120 * s + Math.sin(t * 7 + 1) * 14 * s); g.stroke();
    g.fillStyle = '#c98d62'; g.beginPath(); g.arc(50 * s, -166 * s + Math.sin(t * 6) * 3 * s, 7 * s, 0, 7); g.fill();
    // the driver
    g.fillStyle = '#b9a06a'; rr(g, 100 * s, -134 * s, 42 * s, 50 * s, 10 * s); g.fill(); g.fillStyle = '#9c6a43'; g.beginPath(); g.arc(124 * s, -152 * s, 17 * s, 0, 7); g.fill();
    g.fillStyle = CREAM; g.beginPath(); g.arc(124 * s, -158 * s, 18 * s, 3.3, 6.2); g.fill(); g.fillRect(104 * s, -162 * s, 44 * s, 5 * s);
    g.fillStyle = INK; g.beginPath(); g.ellipse(134 * s, -144 * s, 9 * s, 3.4 * s, 0.1, 0, 7); g.fill(); g.beginPath(); g.arc(132 * s, -154 * s, 2.4 * s, 0, 7); g.fill();
    g.strokeStyle = '#b9a06a'; g.lineWidth = 10 * s; g.beginPath(); g.moveTo(134 * s, -120 * s); g.lineTo(172 * s, -116 * s); g.stroke();
    // windscreen
    g.strokeStyle = INK; g.lineWidth = 6 * s; g.fillStyle = 'rgba(159,216,232,.55)'; g.beginPath(); g.moveTo(182 * s, -98 * s); g.lineTo(196 * s, -190 * s); g.lineTo(214 * s, -186 * s); g.lineTo(210 * s, -98 * s); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(172 * s, -116 * s); g.lineTo(186 * s, -122 * s); g.stroke();
    // body
    g.fillStyle = RED; g.beginPath(); g.moveTo(-34 * s, -30 * s); g.quadraticCurveTo(-40 * s, -100 * s, -18 * s, -100 * s); g.lineTo(212 * s, -100 * s); g.quadraticCurveTo(262 * s, -92 * s, 276 * s, -52 * s); g.lineTo(276 * s, -30 * s); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = GOLD; g.fillRect(-32 * s, -66 * s, 300 * s, 9 * s); g.fillStyle = INK; g.fillRect(-34 * s, -34 * s, 310 * s, 8 * s);
    // truck-art flowers on the side
    for (const fx of [40, 96, 152]) { g.fillStyle = CREAM; for (let q = 0; q < 6; q++) { g.beginPath(); g.arc(fx * s + Math.cos(q * 1.047) * 9 * s, -84 * s + Math.sin(q * 1.047) * 9 * s, 5.4 * s, 0, 7); g.fill(); } g.fillStyle = GOLD; g.beginPath(); g.arc(fx * s, -84 * s, 5 * s, 0, 7); g.fill(); }
    g.fillStyle = '#fff3a0'; g.strokeStyle = INK; g.lineWidth = 4 * s; g.beginPath(); g.ellipse(268 * s, -74 * s, 9 * s, 12 * s, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,243,160,.35)'; g.beginPath(); g.moveTo(276 * s, -84 * s); g.lineTo(420 * s, -110 * s); g.lineTo(420 * s, -30 * s); g.lineTo(276 * s, -64 * s); g.fill();
    g.fillStyle = '#ff4a3a'; rr(g, -40 * s, -82 * s, 10 * s, 18 * s, 3 * s); g.fill();
    // mudguards and wheels
    g.fillStyle = INK; g.beginPath(); g.arc(0, -22 * s, 40 * s, 3.1416, 0); g.fill(); g.beginPath(); g.arc(236 * s, -22 * s, 38 * s, 3.1416, 0); g.fill();
    g.translate(0, -bob); wheel(g, 0, -30 * s, 30 * s, spin); wheel(g, 236 * s, -28 * s, 28 * s, spin);
    g.restore();
  }
  function cow(g, x, y, s, t) {
    g.save(); g.translate(x, y); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5 * s; g.fillStyle = '#f4efe2';
    for (const lx of [-58, -34, 26, 48]) { g.fillRect(lx * s, -50 * s, 14 * s, 50 * s); g.strokeRect(lx * s, -50 * s, 14 * s, 50 * s); }
    rr(g, -70 * s, -110 * s, 140 * s, 70 * s, 26 * s); g.fill(); g.stroke(); g.fillStyle = '#7a5636'; g.beginPath(); g.ellipse(-20 * s, -92 * s, 26 * s, 14 * s, 0.3, 0, 7); g.fill();
    g.save(); g.translate(74 * s, -112 * s); g.rotate(Math.sin(t * 1.3) * 0.08); g.fillStyle = '#f4efe2'; rr(g, -18 * s, -30 * s, 56 * s, 46 * s, 14 * s); g.fill(); g.stroke(); g.fillStyle = '#e8a9a0'; rr(g, 18 * s, -8 * s, 24 * s, 22 * s, 8 * s); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(6 * s, -14 * s, 3.4 * s, 0, 7); g.fill();
    g.strokeStyle = '#c9c0ae'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(-8 * s, -30 * s); g.quadraticCurveTo(-16 * s, -50 * s, 0, -54 * s); g.stroke(); g.restore();
    for (let q = 0; q < 9; q++) { g.fillStyle = q & 1 ? '#ff8a1a' : '#ffd23a'; g.beginPath(); g.arc((52 + Math.sin(q * 0.7) * 6) * s, (-104 + q * 6) * s, 6 * s, 0, 7); g.fill(); }
    g.restore();
  }
  function draw(now) {
    const g = T.g, w = T.w, h = T.h, t = T.t, land = w > h * 1.15, s = Math.min(w / (land ? 1000 : 560), h / (land ? 470 : 900));
    const road = h - (land ? 74 : 150) * s;
    const sky = g.createLinearGradient(0, 0, 0, road); sky.addColorStop(0, '#1b7fb0'); sky.addColorStop(0.42, '#7fd0d8'); sky.addColorStop(0.72, '#ffe2b0'); sky.addColorStop(1, '#f7b871'); g.fillStyle = sky; g.fillRect(0, 0, w, road);
    // the sun and its rays
    const sx = land ? w * 0.72 : w * 0.5, sy = road - (land ? 150 : 250) * s; g.save(); g.translate(sx, sy); g.rotate(t * 0.05);
    for (let q = 0; q < 16; q++) { g.fillStyle = 'rgba(255,246,214,.2)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(q * 0.3927) * w, Math.sin(q * 0.3927) * w); g.lineTo(Math.cos(q * 0.3927 + 0.17) * w, Math.sin(q * 0.3927 + 0.17) * w); g.fill(); } g.restore();
    const sg = g.createRadialGradient(sx, sy, 10 * s, sx, sy, 120 * s); sg.addColorStop(0, '#fffbe6'); sg.addColorStop(0.5, '#ffe9a8'); sg.addColorStop(1, 'rgba(255,233,168,0)'); g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 120 * s, 0, 7); g.fill();
    for (let q = 0; q < 5; q++) { const cx = ((hash(q) * w * 1.4 + t * (6 + q * 2) * s) % (w * 1.4)) - w * 0.2, cy = (40 + hash(q + 3) * 130) * s; g.fillStyle = 'rgba(255,252,244,.8)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(cx + (k - 2) * 26 * s, cy + Math.sin(k * 1.9) * 7 * s, (20 + (k % 3) * 8) * s, 0, 7); g.fill(); } }
    skyline(g, w, road - 40 * s, s * (land ? 1 : 0.8), '#e0b98f', t);
    shops(g, w, road, s * (land ? 0.9 : 0.8), still ? 0 : t);
    bunting(g, w, (land ? 8 : 150) * s, s, t);
    // footpath and road
    g.fillStyle = '#d2bd9c'; g.fillRect(0, road, w, 14 * s); g.fillStyle = '#2b2733'; for (let x = -((t * 240 * s) % (60 * s)); x < w; x += 60 * s) g.fillRect(x, road + 14 * s, 30 * s, 8 * s); g.fillStyle = CREAM; for (let x = -((t * 240 * s) % (60 * s)) + 30 * s; x < w; x += 60 * s) g.fillRect(x, road + 14 * s, 30 * s, 8 * s);
    g.fillStyle = '#54525f'; g.fillRect(0, road + 22 * s, w, h - road);
    g.fillStyle = '#f4efe2'; for (let x = -((t * 420 * s) % (150 * s)); x < w; x += 150 * s) g.fillRect(x, road + (land ? 52 : 92) * s, 80 * s, 7 * s);
    if (land) { cow(g, w * 0.46, road + 12 * s, s * 0.62, t); auto(g, w * 0.6, road + 58 * s, s * 0.98, t); }
    else { cow(g, w * 0.84, road + 12 * s, s * 0.6, t); auto(g, w * 0.5 - 150 * s, road + 104 * s, s * 1.1, t); }
    // speed lines and falling marigold petals
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3 * s; g.lineCap = 'round'; for (let q = 0; q < 7; q++) { const k = (t * 1.7 + hash(q) * 3) % 1, y = road - (20 + hash(q + 20) * 190) * s; g.beginPath(); g.moveTo(w * (1 - k) + 60 * s, y); g.lineTo(w * (1 - k) - 20 * s, y); g.stroke(); }
    for (let q = 0; q < 34; q++) { const k = (t * (0.05 + hash(q) * 0.05) + hash(q + 70)) % 1, x = (hash(q + 40) * w + Math.sin(t * 1.2 + q) * 30 * s + w - k * 120 * s) % w, y = k * (h + 40) - 20; g.save(); g.translate(x, y); g.rotate(t * 2 + q); g.fillStyle = q % 3 ? '#ff9a1a' : '#ffd23a'; g.beginPath(); g.ellipse(0, 0, 7 * s, 4 * s, 0, 0, 7); g.fill(); g.restore(); }
    // a soft shade behind the menu so it stays readable
    const sh = land ? g.createLinearGradient(0, 0, w * 0.6, 0) : g.createLinearGradient(0, 0, 0, h * 0.72); sh.addColorStop(0, 'rgba(42,21,51,.78)'); sh.addColorStop(0.7, 'rgba(42,21,51,.4)'); sh.addColorStop(1, 'rgba(42,21,51,0)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
    T.frames++;
  }
  function size() { const c = T.cv; if (!c) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); T.w = c.width; T.h = c.height; if (T.on || still) draw(); }
  function loop(now) { if (!T.on) return; const dt = Math.max(0, Math.min(0.05, (now - T.last) / 1000 || 0)); T.last = now; if (!still) T.t += dt; if (!still || T.frames === 0) draw(now); requestAnimationFrame(loop); }
  T.init = cv => { T.cv = cv; T.g = cv.getContext('2d'); addEventListener('resize', size); size(); };
  T.show = on => { if (on === T.on) return; T.on = on; if (on) { T.last = performance.now(); size(); requestAnimationFrame(loop); } };
  window.GGPT = T;
})();
