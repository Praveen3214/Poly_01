/* Gully Grand Prix: drawing the town of Mirchipur with three.js. Reads the race; never changes it.
   Everything is built here from boxes, cylinders and painted canvases: no model or picture files. */
(function () {
  'use strict';
  const { THREE } = window.T3, L = window.Look, G = window.GGP, U = G.U, Z = G.Z;
  const STEP = 4;                       // metres between road nodes (two per road piece)
  const PAL = { ink: 0x2a1533, road: 0x54525f, road2: 0x5b5966, stone: 0x77675f, stone2: 0x80706a, conc: 0x8d8a90, conc2: 0x96939a, dust: 0xe0b77c, dust2: 0xe8c088,
    path: 0xf2d3a2, ground: 0x8fcf58, grass: 0x6fd04a, water: 0x1fb6e0, white: 0xfffaf0, yellow: 0xffc400, red: 0xff3b30, teal: 0x00a6b8, kerbA: 0xff3b4e, kerbB: 0xfffaf0, dirt: 0x9a5f38 };
  const RC = [[0xe23d28, 0xfff3d6, 0xf5b301], [0x12a5b5, 0xfff3d6, 0xe23d28], [0xf5b301, 0x2a1533, 0xfff3d6], [0x3fa34d, 0xf5e9c8, 0xf5b301], [0x7b4fd6, 0xf5e9c8, 0xf5b301], [0xff7a1a, 0x2a1533, 0xfff3d6], [0xe85d9f, 0xfff3d6, 0x12a5b5], [0xf1ead8, 0x2a6fdb, 0xe23d28]];   // racer body, canopy and trim colours
  const V = { ren: null, scene: null, cam: null, nodes: [], C: null, chunks: [], racers: [], traffic: [], oil: [], t: 0, camX: 0, fov: 62, lowQ: false, q: 'auto', still: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) };
  const col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  /* push painted colours towards bright and saturated; greys, near-blacks and near-whites stay as they are */
  function vivid(c) { c.getHSL(hsl, THREE.SRGBColorSpace); if (hsl.s < 0.12 || hsl.l < 0.12 || hsl.l > 0.93) return c; const s2 = Math.min(1, hsl.s * 1.14 + 0.03), l2 = hsl.l < 0.5 ? hsl.l * 1.06 : hsl.l; return c.setHSL(hsl.h, s2, l2, THREE.SRGBColorSpace); }
  function tex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

  /* ---------- a small mesh builder: coloured flat-shaded pieces merged into one mesh ---------- */
  function MB(withUV) {
    const p = [], n = [], c = [], uv = []; let ox = 0, oy = 0, oz = 0, cs = 1, sn = 0, sh = null;
    const B = {
      at(x, y, z, yaw) { ox = x; oy = y; oz = z; cs = Math.cos(yaw || 0); sn = Math.sin(yaw || 0); return B; },   // yaw is the road heading: local -z points along it
      pt(v) { return [ox + v[0] * cs - v[2] * sn, oy + v[1], oz + v[0] * sn + v[2] * cs]; },
      tri(a, b, d, hex, raw) {
        if (!raw) { a = B.pt(a); b = B.pt(b); d = B.pt(d); }
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        col.set(hex); vivid(col);
        for (const q of [a, b, d]) {
          p.push(q[0], q[1], q[2]); n.push(nx, ny, nz);
          let f = 1; if (sh) { const t = (q[1] - sh[0]) / (sh[1] - sh[0]); f = sh[2] + (sh[3] - sh[2]) * (t < 0 ? 0 : t > 1 ? 1 : t); }
          c.push(col.r * f, col.g * f, col.b * f);
        }
      },
      // darken or lighten by height: from f0 at y0 to f1 at y1 (world y). shade() with nothing turns it off
      shade(y0, y1, f0, f1) { sh = y0 == null ? null : [y0, y1, f0, f1]; return B; },
      // a skin over rings of points (each ring the same length, local space). closed: join the last point to the first.
      // hex may be a function (ring index, point index) -> colour. inside: also draw the back faces in that colour
      loft(rings, hex, closed, inside) {
        for (let r = 0; r < rings.length - 1; r++) {
          const A = rings[r], Bq = rings[r + 1], m = A.length, last = closed ? m : m - 1;
          for (let k = 0; k < last; k++) {
            const k2 = (k + 1) % m, h = typeof hex === 'function' ? hex(r, k) : hex;
            B.quad(A[k], Bq[k], Bq[k2], A[k2], h);
            if (inside != null) B.quad(A[k2], Bq[k2], Bq[k], A[k], inside);
          }
        }
      },
      // a flat fan closing a ring (centre is the average)
      cap(ring, hex, flip) { let cx = 0, cy = 0, cz = 0; for (const q of ring) { cx += q[0]; cy += q[1]; cz += q[2]; } const c0 = [cx / ring.length, cy / ring.length, cz / ring.length]; for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; if (flip) B.tri(c0, b, a, hex); else B.tri(c0, a, b, hex); } },
      quad(a, b, d, e, hex, raw, uvs) { B.tri(a, b, d, hex, raw); B.tri(a, d, e, hex, raw); if (withUV) { const q = uvs || [0, 0, 1, 0, 1, 1, 0, 1]; uv.push(q[0], q[1], q[2], q[3], q[4], q[5], q[0], q[1], q[4], q[5], q[6], q[7]); } },
      // a box centred at (x, y, z) in local space; skip: string of faces to leave out (b bottom, t top)
      box(x, y, z, sx, sy, sz, hex, skip, top) {
        const a = sx / 2, b = sy / 2, d = sz / 2, P = (i, j, k) => [x + i * a, y + j * b, z + k * d]; skip = skip || 'b';
        B.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), hex);
        B.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), hex);
        B.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), hex);
        B.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), hex);
        if (!skip.includes('t')) B.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top == null ? hex : top);
        if (!skip.includes('b')) B.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), hex);
      },
      // an upright cylinder or cone (r2 = top radius)
      cyl(x, y, z, r, h, hex, seg, r2, top) {
        seg = seg || 8; if (r2 == null) r2 = r;
        for (let i = 0; i < seg; i++) {
          const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
          B.quad([x + c0 * r, y, z + s0 * r], [x + c0 * r2, y + h, z + s0 * r2], [x + c1 * r2, y + h, z + s1 * r2], [x + c1 * r, y, z + s1 * r], hex);
          if (r2 > 0.01) B.tri([x, y + h, z], [x + c1 * r2, y + h, z + s1 * r2], [x + c0 * r2, y + h, z + s0 * r2], top == null ? hex : top);
        }
      },
      // a wheel: a short cylinder lying across the vehicle
      wheel(x, y, z, r, w, hex) {
        const seg = 8;
        for (let i = 0; i < seg; i++) {
          const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, c0 = Math.cos(a0) * r, s0 = Math.sin(a0) * r, c1 = Math.cos(a1) * r, s1 = Math.sin(a1) * r;
          B.quad([x - w, y + c0, z + s0], [x - w, y + c1, z + s1], [x + w, y + c1, z + s1], [x + w, y + c0, z + s0], hex);
          B.tri([x + w, y, z], [x + w, y + c0, z + s0], [x + w, y + c1, z + s1], 0x8f8a99); B.tri([x - w, y, z], [x - w, y + c1, z + s1], [x - w, y + c0, z + s0], 0x8f8a99);
        }
      },
      // a flat disc on the ground (shadows, potholes, puddles)
      disc(x, y, z, rx, rz, hex, seg) { seg = seg || 10; for (let i = 0; i < seg; i++) { const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832; B.tri([x, y, z], [x + Math.cos(a1) * rx, y, z + Math.sin(a1) * rz], [x + Math.cos(a0) * rx, y, z + Math.sin(a0) * rz], hex); } },
      geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (withUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeBoundingSphere(); return g; },
      get size() { return p.length / 9; }
    };
    return B;
  }
  const matVC = () => L.VC;
  let matBasicVC = null;

  /* ---------- the road in the world ---------- */
  function hill(C, d) {   // height of the road, metres (d in metres)
    if (C.sp) return 0;   // a course made from a real map stays flat: no made-up flyover or lake shore
    const fa = C.za[Z.FLY] / U, wa = C.za[Z.WORKS] / U, wb = C.zb[Z.WORKS] / U, la = C.za[Z.LAKE] / U, lb = C.zb[Z.LAKE] / U;
    const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    let y = 0;
    if (d > fa && d < wb) y = 7.5 * sm((d - fa) / 56) * (1 - sm((d - wa - 10) / (wb - wa - 14)));
    if (d > la && d < lb) y += 1.3 * Math.sin((d - la) / 46) * sm((d - la) / 40) * sm((lb - d) / 40);
    return y;
  }
  function makeNodes(C) {
    const out = []; let h = 0, x = 0, z = 0;
    for (let k = 0; k <= C.n * 2; k++) {
      const d = k * STEP; out.push({ x, z, h, y: hill(C, d), lo: G.wallLo(C, d * U) / U, hi: G.wallHi(C, d * U) / U, zn: C.zn[Math.min(C.n - 1, k >> 1)] });
      h += C.cv[Math.min(C.n - 1, k >> 1)] * 0.00123 / 2; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP;
    }
    return out;
  }
  const P = { x: 0, y: 0, z: 0, h: 0, pitch: 0 };
  function at(d, x, o) {   // world place of a spot d metres along the road and x metres to the right of its middle
    o = o || P; const N = V.nodes, f = d / STEP; let i = Math.floor(f); if (i < 0) i = 0; if (i > N.length - 2) i = N.length - 2;
    const t = f - i, a = N[i], b = N[i + 1], h = a.h + (b.h - a.h) * t;
    o.x = a.x + (b.x - a.x) * t + Math.cos(h) * x; o.z = a.z + (b.z - a.z) * t + Math.sin(h) * x; o.y = a.y + (b.y - a.y) * t; o.h = h; o.pitch = Math.atan2(b.y - a.y, STEP);
    return o;
  }
  const pv = (d, x, y) => { const o = at(d, x); return [o.x, o.y + (y || 0), o.z]; };

  /* ---------- painted canvases ---------- */
  const SHOPS = ['PINKY TAILORS', 'BHOLU CHAI', 'MIRCHI MASALA', 'LUCKY CYCLES', 'ROCKET MOBILE', 'SHARMA SWEETS', 'GUDDU PAAN', 'NEW BHARAT HARDWARE', 'TITU PHOTO STUDIO', 'DOLLY BEAUTY PARLOUR', 'CHINTU KIRANA', 'ROYAL LASSI'];
  const SHOPH = [null, 'भोलू चाय', 'मिर्ची मसाला', null, null, 'शर्मा मिठाई', 'गुड्डू पान', null, null, null, 'चिंटू किराना', 'रॉयल लस्सी'];   // the same names in Devanagari
  const TAGS = ['ALTERATION IN 1 DAY, GOSSIP FREE', 'कड़क · KADAK SINCE MORNING', 'TEEKHA GUARANTEED', 'PUNCTURE? WE NEVER JUDGE', 'RECHARGE · REPAIR · RUMOURS', 'DIET STARTS TOMORROW', 'NO SPITTING ON THE SIGN', 'NUTS, BOLTS AND FREE ADVICE', 'PASSPORT PHOTO, SMILE EXTRA', 'BRIDAL · BLEACH · BIG NEWS', 'UDHAAR KAL, CASH TODAY', 'ONE GLASS IS NEVER ENOUGH'];
  const FONT = "'Baloo 2', Nunito, 'Noto Sans Devanagari', Arial, sans-serif";
  let hindiOk = null;
  function canHindi() {   // can this device draw Devanagari? (a missing letter is drawn as the same box whatever the letter)
    if (hindiOk != null) return hindiOk;
    try { const g = document.createElement('canvas').getContext('2d'); g.font = '40px ' + FONT; hindiOk = Math.abs(g.measureText('मि').width - g.measureText('\uffff\uffff').width) > 1 && Math.abs(g.measureText('चाय').width - g.measureText('पान').width) > 0.5; } catch (e) { hindiOk = false; }
    return hindiOk;
  }
  function shopAtlas() {
    const hi = canHindi();
    return tex(1024, 1024, (g) => {
      const bg = ['#ff2e3e', '#00a6b8', '#ffc400', '#8a4dff', '#ff4fa3', '#1e7bff', '#22b84a', '#ff7a00', '#d0289e', '#00a67c', '#ff5a1f', '#3d5cff'];
      for (let i = 0; i < 12; i++) {
        const x = (i % 4) * 256, y = (i >> 2) * 256; g.save(); g.translate(x, y);
        g.fillStyle = ['#ffd9e6', '#c9f5ee', '#fff0b8', '#e2d9ff', '#ffe0c2', '#d6f0ff'][i % 6]; g.fillRect(0, 0, 256, 256);
        // sign board
        g.fillStyle = bg[i]; g.fillRect(6, 8, 244, 70); g.strokeStyle = '#2a1533'; g.lineWidth = 5; g.strokeRect(6, 8, 244, 70);
        g.fillStyle = i === 2 ? '#2a1533' : '#fff8e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const nm = hi && SHOPH[i] ? SHOPH[i] : SHOPS[i], words = nm.split(' '); let l1 = nm, l2 = ''; if (nm.length > 12) { const m = Math.ceil(words.length / 2); l1 = words.slice(0, m).join(' '); l2 = words.slice(m).join(' '); }
        const fit = (t, y2, px) => { g.font = `800 ${px}px ${FONT}`; const w = g.measureText(t).width; if (w > 228) g.font = `800 ${Math.floor(px * 228 / w)}px ${FONT}`; g.fillText(t, 128, y2); };
        if (l2) { fit(l1, 26, 26); fit(l2, 50, 26); } else fit(l1, 36, 36);
        g.globalAlpha = 0.9; fit(hi || i !== 1 ? TAGS[i] : 'KADAK SINCE MORNING', 68, 11); g.globalAlpha = 1;
        // shutter or open shop front
        if (i % 3 === 0) { const sc = ['#3fb6e8', '#ff8a3c', '#52c96a', '#f06fa8'][(i / 3) | 0]; g.fillStyle = sc; g.fillRect(20, 92, 216, 164); g.strokeStyle = 'rgba(42,21,51,.35)'; g.lineWidth = 3; for (let k = 100; k < 256; k += 12) { g.beginPath(); g.moveTo(20, k); g.lineTo(236, k); g.stroke(); } }
        else {
          g.fillStyle = '#3a2a2e'; g.fillRect(20, 92, 216, 164);
          const cs = ['#f5b301', '#e23d28', '#3fa34d', '#ff7a1a', '#f1ead8', '#12a5b5'];
          for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { g.fillStyle = cs[(k + r * 2 + i) % 6]; g.fillRect(28 + k * 29, 104 + r * 44, 23, 30); }
          g.fillStyle = '#6b4a2e'; g.fillRect(20, 226, 216, 30);
        }
        g.strokeStyle = '#2a1533'; g.lineWidth = 5; g.strokeRect(20, 92, 216, 170);
        g.restore();
      }
      const T = (t, x, y, px, c, maxw) => { g.fillStyle = c; g.font = `800 ${px}px ${FONT}`; const w = g.measureText(t).width; if (maxw && w > maxw) g.font = `800 ${Math.floor(px * maxw / w)}px ${FONT}`; g.fillText(t, x, y); };
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // the cinema's hand-painted poster (0..512, 768..1024)
      { g.save(); g.translate(0, 768); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffb23a'); gr.addColorStop(0.55, '#e2452d'); gr.addColorStop(1, '#5a1a4a'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
        g.fillStyle = 'rgba(255,240,180,.5)'; for (let k = 0; k < 14; k++) { g.beginPath(); g.moveTo(256, 150); const a = -3.14 + k * 0.242; g.lineTo(256 + Math.cos(a) * 400, 150 + Math.sin(a) * 400); g.lineTo(256 + Math.cos(a + 0.1) * 400, 150 + Math.sin(a + 0.1) * 400); g.fill(); }
        // the hero's auto, jumping
        g.save(); g.translate(256, 150); g.rotate(-0.16); g.fillStyle = '#2a1533'; g.beginPath(); g.ellipse(0, 62, 90, 9, 0, 0, 7); g.fill();
        g.fillStyle = '#f5b301'; g.beginPath(); g.moveTo(-84, 30); g.lineTo(-84, -6); g.quadraticCurveTo(-70, -52, -8, -52); g.lineTo(34, -52); g.quadraticCurveTo(52, -50, 60, -8); g.lineTo(88, 2); g.lineTo(92, 30); g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = '#2a1533'; g.stroke();
        g.fillStyle = '#2a1533'; g.beginPath(); g.moveTo(-74, -10); g.quadraticCurveTo(-64, -44, -10, -44); g.lineTo(30, -44); g.quadraticCurveTo(44, -42, 50, -10); g.closePath(); g.fill();
        g.fillStyle = '#9fd8e8'; g.fillRect(-2, -38, 40, 26); g.fillStyle = '#c98d62'; g.beginPath(); g.arc(-26, -24, 11, 0, 7); g.fill(); g.fillStyle = '#e23d28'; g.fillRect(-40, -14, 28, 20);
        for (const wx of [-56, 62]) { g.fillStyle = '#2a1533'; g.beginPath(); g.arc(wx, 34, 19, 0, 7); g.fill(); g.fillStyle = '#d9d0bc'; g.beginPath(); g.arc(wx, 34, 8, 0, 7); g.fill(); }
        g.restore();
        g.lineWidth = 9; g.strokeStyle = '#2a1533'; g.font = `800 58px ${FONT}`; g.strokeText(hi ? 'ऑटो नंबर वन' : 'AUTO NO. 1', 256, 46); T(hi ? 'ऑटो नंबर वन' : 'AUTO NO. 1', 256, 46, 58, '#fff3a0');
        T('DAILY 4 SHOWS  ·  HOUSEFULL (ALMOST)', 256, 234, 19, '#fff8e6'); g.lineWidth = 8; g.strokeStyle = '#2a1533'; g.strokeRect(4, 4, 504, 248); g.restore(); }
      // the station name board (512..768)
      { g.save(); g.translate(512, 768); g.fillStyle = '#f5c518'; g.fillRect(0, 0, 256, 128); g.lineWidth = 8; g.strokeStyle = '#1d1b22'; g.strokeRect(4, 4, 248, 120);
        if (hi) { T('मिर्चीपुर जं.', 128, 42, 40, '#1d1b22', 230); T('MIRCHIPUR JN.', 128, 92, 26, '#1d1b22', 230); } else { T('MIRCHIPUR JN.', 128, 50, 32, '#1d1b22', 230); T('ALL TRAINS LATE, ALL CHAI HOT', 128, 96, 13, '#1d1b22', 230); }
        // the cinema's name
        g.translate(0, 128); g.fillStyle = '#7a1436'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#ffd23a'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118); for (let k = 0; k < 15; k++) { g.fillStyle = k & 1 ? '#ffd23a' : '#fff8e6'; g.beginPath(); g.arc(18 + k * 15.7, 14, 3.4, 0, 7); g.arc(18 + k * 15.7, 114, 3.4, 0, 7); g.fill(); }
        T(hi ? 'चाँदनी टॉकीज़' : 'CHANDNI TALKIES', 128, 50, 36, '#ffd23a', 226); T(hi ? 'CHANDNI TALKIES' : 'AIR-COOLED (WINDOWS OPEN)', 128, 92, hi ? 22 : 13, '#fff8e6', 226); g.restore(); }
      // truck-art boards and a hoarding (768..1024)
      { g.save(); g.translate(768, 768);
        g.fillStyle = '#12805a'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 7); g.fillRect(0, 57, 256, 7); for (let k = 0; k < 8; k++) { g.fillStyle = k & 1 ? '#e23d28' : '#fff8e6'; g.beginPath(); g.moveTo(k * 32, 7); g.lineTo(k * 32 + 16, 17); g.lineTo(k * 32 + 32, 7); g.fill(); }
        T(hi ? 'धीरे चलो, घर पहुँचो' : 'DRIVE SLOW, REACH HOME', 128, 36, 24, '#fff8e6', 236);
        g.translate(0, 64); g.fillStyle = '#e23d28'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 6); g.fillRect(0, 58, 256, 6); for (const fx of [26, 230]) { g.fillStyle = '#ffd23a'; for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(fx + Math.cos(k * 0.785) * 9, 32 + Math.sin(k * 0.785) * 9, 6, 6, 0, 0, 7); g.fill(); } g.fillStyle = '#2a6fdb'; g.beginPath(); g.arc(fx, 32, 6, 0, 7); g.fill(); }
        T(hi ? 'बुरी नज़र वाले, चाय पी ले' : 'EVIL EYE? HAVE SOME CHAI', 128, 33, 20, '#fff8e6', 176);
        g.translate(0, 64); g.fillStyle = '#fff3d6'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#2a6fdb'; g.fillRect(0, 0, 256, 30); T('MIRCHIPUR NAGAR PALIKA', 128, 16, 15, '#fff8e6', 240);
        T(hi ? 'हॉर्न कम, मुस्कान ज़्यादा' : 'LESS HORN, MORE SMILE', 128, 62, 24, '#e23d28', 240); T('MELA THIS WEEK · GIANT WHEEL · JALEBI', 128, 98, 12, '#2a1533', 240); g.strokeStyle = '#2a1533'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 122); g.restore(); }
    });
  }
  function windowTex() {
    return tex(128, 128, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#e9e2d6'; g.fillRect(0, 118, 128, 10);
      g.fillStyle = '#2a5f8f'; g.fillRect(34, 26, 60, 66); g.fillStyle = '#7fd0f5'; g.fillRect(38, 30, 24, 58);
      g.strokeStyle = '#3a2a2e'; g.lineWidth = 5; g.strokeRect(34, 26, 60, 66); g.beginPath(); g.moveTo(64, 26); g.lineTo(64, 92); g.stroke();
      g.fillStyle = '#b9ad9a'; g.fillRect(26, 92, 76, 8);
    }, true);
  }
  function bannerTex(text, a, b, checks) {
    return tex(1024, 128, (g) => {
      g.fillStyle = a; g.fillRect(0, 0, 1024, 128);
      if (checks) for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff8e6' : '#2a1533'; g.fillRect(i * 16, j ? 112 : 0, 16, 16); }
      g.fillStyle = b; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 70px ${FONT}`; g.fillText(text, 512, 66);
    });
  }
  function crateTex() {
    return tex(128, 128, (g) => {
      g.fillStyle = '#f5b301'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#2a1533'; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116);
      g.fillStyle = '#e23d28'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill(); g.lineWidth = 6; g.stroke();
      g.fillStyle = '#fff8e6'; g.font = '900 64px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 64, 68);
    });
  }

  /* ---------- vehicles (front is local -z). The racers' wheels, lamps and shadows are drawn apart so they can move. ---------- */
  const INKC = 0x2c2a33, TYRE = 0x1d1b22, GLASS = 0x9fd8e8, DGLASS = 0x31506b;
  const SKIN = [0xc98d62, 0x9c6a43, 0xe0a877, 0x7d5234], SHIRT = [0xf1ead8, 0xe23d28, 0x2a6fdb, 0xf5b301, 0x3fa34d, 0xe85d9f, 0x12a5b5, 0xff7a1a, 0x7b4fd6, 0xfff3d6], PANTS = [0x3a3550, 0x5b4a3a, 0x2a4a6b, 0x6b6b70, 0x8a5a3a];
  const dim = (hex, f) => { col.set(hex); return ((Math.min(255, col.r * 255 * f) | 0) << 16) | ((Math.min(255, col.g * 255 * f) | 0) << 8) | (Math.min(255, col.b * 255 * f) | 0); };
  // an arch of points from the left foot over the top to the right foot
  const arch = (z, w, y0, h, n) => { const o = []; for (let k = 0; k <= n; k++) { const a = Math.PI - k / n * Math.PI; o.push([w * Math.cos(a), y0 + h * Math.sin(a), z]); } return o; };
  function person(m, x, y, z, shirt, pants, skin, hair, wave) {
    m.box(x - 0.1, y + 0.4, z, 0.15, 0.8, 0.18, pants); m.box(x + 0.1, y + 0.4, z, 0.15, 0.8, 0.18, pants);
    m.box(x, y + 1.1, z, 0.44, 0.62, 0.24, shirt);
    m.box(x - 0.29, y + (wave ? 1.62 : 1.08), z, 0.11, 0.56, 0.13, wave ? skin : shirt); m.box(x + 0.29, y + 1.08, z, 0.11, 0.56, 0.13, shirt);
    m.box(x, y + 1.56, z, 0.25, 0.27, 0.25, skin); m.box(x, y + 1.73, z, 0.27, 0.1, 0.27, hair);
  }
  const WHEELS = [[0, 0.29, -1.18], [-0.68, 0.29, 0.95], [0.68, 0.29, 0.95]];   // where an auto's three wheels sit
  function autoParts(m, body, roof, trim, wheels) {
    // the tub: a rounded shell that narrows to the nose
    const sec = (z, w, yb, yt) => [[-w * 0.8, yb, z], [-w, yb + 0.17, z], [-w, yt, z], [w, yt, z], [w, yb + 0.17, z], [w * 0.8, yb, z]];
    const tub = [sec(-1.44, 0.22, 0.56, 0.84), sec(-1.2, 0.44, 0.42, 0.98), sec(-0.6, 0.67, 0.3, 1.0), sec(0.5, 0.69, 0.3, 1.0), sec(1.3, 0.66, 0.34, 1.0), sec(1.42, 0.58, 0.46, 0.95)];
    m.loft(tub, (r, k) => k === 2 ? 0x4a3d48 : k === 5 ? INKC : body, true); m.cap(tub[0], body); m.cap(tub[5], body, true);
    m.box(0, 0.93, 0.4, 1.42, 0.09, 1.86, trim, 'tb');                               // belt stripe
    m.box(0, 0.5, 0.4, 1.42, 0.05, 1.86, INKC, 'tb');
    // nose: lamp, mudguard over the front wheel
    m.box(0, 0.8, -1.46, 0.3, 0.24, 0.05, INKC, ''); m.box(0, 0.8, -1.49, 0.22, 0.17, 0.03, 0xfff3a0, '');
    { const g = []; for (let k = 0; k <= 5; k++) { const a = -1.25 + k * 0.5; g.push([[-0.12, 0.29 + 0.37 * Math.cos(a), -1.18 + 0.37 * Math.sin(a)], [0.12, 0.29 + 0.37 * Math.cos(a), -1.18 + 0.37 * Math.sin(a)]]); } m.loft(g, INKC, false, body); }
    // windscreen and its frame
    m.quad([0.61, 1.0, -0.74], [-0.61, 1.0, -0.74], [-0.57, 1.76, -0.46], [0.57, 1.76, -0.46], GLASS); m.quad([-0.61, 1.0, -0.74], [0.61, 1.0, -0.74], [0.57, 1.76, -0.46], [-0.57, 1.76, -0.46], 0x7fb8c8);
    m.box(0, 1.79, -0.45, 1.22, 0.07, 0.07, INKC, ''); m.box(0, 1.0, -0.75, 1.3, 0.06, 0.06, INKC, '');
    for (const sx of [-0.6, 0.6]) { m.box(sx, 1.4, 0.3, 0.06, 0.82, 0.06, INKC, 'tb'); m.box(sx * 0.985, 1.39, -0.6, 0.05, 0.8, 0.05, INKC, 'tb'); }
    // canopy: a shallow roof over the driver, a full hood over the back seat
    const inside = dim(roof, 0.62);
    m.loft([arch(-0.62, 0.64, 1.56, 0.25, 6), arch(-0.1, 0.69, 1.52, 0.32, 6), arch(0.3, 0.7, 1.5, 0.35, 6)], roof, false, inside);
    const hood = [arch(0.3, 0.7, 1.02, 0.83, 8), arch(0.85, 0.71, 1.02, 0.83, 8), arch(1.28, 0.68, 1.02, 0.77, 8), arch(1.44, 0.6, 1.0, 0.6, 8)];
    m.loft(hood, roof, false, inside); m.cap(hood[3], roof, true);
    m.quad([-0.36, 1.18, 1.45], [0.36, 1.18, 1.45], [0.31, 1.5, 1.45], [-0.31, 1.5, 1.45], DGLASS);
    m.box(0, 1.03, 1.445, 1.2, 0.07, 0.03, trim, '');
    // seats and the driver
    m.box(0, 1.06, 0.72, 1.2, 0.12, 0.6, 0x7a5636); m.box(0, 1.34, 1.05, 1.2, 0.46, 0.12, 0x6b4a2e); m.box(0, 1.05, 0.02, 0.5, 0.1, 0.36, 0x6b4a2e);
    m.box(0, 1.36, 0.04, 0.4, 0.5, 0.26, 0xb9a06a); m.box(0, 1.72, 0.02, 0.24, 0.24, 0.25, SKIN[1]); m.box(0, 1.86, 0.02, 0.26, 0.08, 0.27, INKC);
    for (const sx of [-0.25, 0.25]) m.box(sx, 1.36, -0.24, 0.09, 0.09, 0.5, 0xb9a06a);
    m.box(0, 1.2, -0.52, 0.72, 0.05, 0.05, INKC, '');
    // back: bumper, number plate, lamp housings, mudguards
    m.box(0, 0.4, 1.46, 1.36, 0.12, 0.1, INKC, ''); m.box(0, 0.64, 1.44, 0.46, 0.18, 0.03, 0xfff8e6, ''); m.box(-0.1, 0.64, 1.46, 0.14, 0.08, 0.02, INKC, ''); m.box(0.1, 0.64, 1.46, 0.1, 0.08, 0.02, INKC, '');
    for (const sx of [-0.52, 0.52]) m.box(sx, 0.8, 1.435, 0.2, 0.14, 0.03, 0x5a1a14, '');
    for (const sx of [-0.69, 0.69]) m.box(sx, 0.6, 0.95, 0.16, 0.08, 0.72, INKC);
    // an aerial with a pennant
    m.box(0.56, 2.1, 1.2, 0.03, 0.62, 0.03, INKC, 'tb'); m.tri([0.56, 2.4, 1.2], [0.56, 2.16, 1.2], [0.56, 2.28, 1.62], trim); m.tri([0.56, 2.16, 1.2], [0.56, 2.4, 1.2], [0.56, 2.28, 1.62], trim);
    if (wheels) for (const w of WHEELS) m.wheel(w[0], w[1], w[2], 0.29, 0.09, TYRE);
  }
  function autoGeo(body, roof, trim) { const m = MB(); m.at(0, 0, 0, 0); autoParts(m, body, roof, trim, false); return m.geo(); }
  function wheelGeo() { const m = MB(); m.at(0, 0, 0, 0); m.wheel(0, 0, 0, 0.29, 0.09, TYRE); for (const sx of [-0.095, 0.095]) { m.box(sx, 0, 0, 0.02, 0.4, 0.09, 0xd9d0bc, ''); m.box(sx, 0, 0, 0.02, 0.09, 0.4, 0xd9d0bc, ''); } return m.geo(); }
  function scooterParts(m, body, shirt, box, helmet, pants) {
    const sec = (z, w, yb, yt) => [[-w, yb, z], [-w, yt, z], [w, yt, z], [w, yb, z]];
    const fl = [sec(-0.3, 0.17, 0.3, 0.44), sec(0.18, 0.2, 0.3, 0.64), sec(0.86, 0.2, 0.44, 0.76), sec(1.0, 0.12, 0.52, 0.7)];
    m.loft(fl, body, true); m.cap(fl[3], body, true);
    m.loft([sec(-0.52, 0.2, 0.36, 0.62), sec(-0.44, 0.2, 0.34, 1.0), sec(-0.32, 0.18, 0.3, 1.02)], body, true);          // apron
    m.box(0, 0.44, -0.7, 0.15, 0.12, 0.4, body); m.box(0, 0.98, -0.53, 0.2, 0.15, 0.05, 0xfff3a0, '');
    m.box(0, 1.1, -0.4, 0.64, 0.05, 0.06, INKC, ''); for (const sx of [-0.34, 0.34]) m.box(sx, 1.22, -0.42, 0.1, 0.1, 0.03, 0x8f8a99, '');
    m.box(0, 0.81, 0.46, 0.32, 0.1, 0.64, 0x3a3550);
    m.wheel(0, 0.22, -0.68, 0.22, 0.05, TYRE); m.wheel(0, 0.22, 0.7, 0.22, 0.05, TYRE);
    for (const sx of [-0.14, 0.14]) m.box(sx, 0.8, 0.14, 0.13, 0.16, 0.52, pants);
    m.box(0, 1.2, 0.32, 0.4, 0.58, 0.26, shirt); for (const sx of [-0.25, 0.25]) m.box(sx, 1.24, -0.06, 0.1, 0.1, 0.62, shirt);
    m.box(0, 1.66, 0.29, 0.27, 0.27, 0.29, helmet); m.box(0, 1.66, 0.14, 0.22, 0.1, 0.02, TYRE, '');
    if (box) { m.box(0, 1.14, 0.82, 0.54, 0.54, 0.48, box); m.box(0, 1.14, 1.065, 0.32, 0.16, 0.02, 0xfff8e6, ''); }
    m.box(0, 0.64, 1.01, 0.14, 0.08, 0.03, 0xff4a3a, '');
  }
  function scooterGeo(body, shirt, box, helmet, pants) { const m = MB(); m.at(0, 0, 0, 0); scooterParts(m, body, shirt, box, helmet || INKC, pants || 0x3a3550); return m.geo(); }
  function carGeo(body, top) {
    const m = MB(); m.at(0, 0, 0, 0);
    const sec = (z, w, yb, yt) => [[-w * 0.9, yb, z], [-w, yb + 0.14, z], [-w, yt - 0.08, z], [-w * 0.92, yt, z], [w * 0.92, yt, z], [w, yt - 0.08, z], [w, yb + 0.14, z], [w * 0.9, yb, z]];
    const b = [sec(-2.06, 0.72, 0.44, 0.74), sec(-1.86, 0.85, 0.3, 0.86), sec(1.8, 0.85, 0.3, 0.92), sec(2.06, 0.74, 0.44, 0.84)];
    m.loft(b, (r, k) => k === 7 ? INKC : body, true); m.cap(b[0], body); m.cap(b[3], body, true);
    const cab = (z, w, y) => [[-w, 0.88, z], [-w * 0.84, y, z], [w * 0.84, y, z], [w, 0.88, z]];
    m.loft([cab(-0.95, 0.8, 0.9), cab(-0.42, 0.8, 1.42), cab(0.95, 0.8, 1.42), cab(1.5, 0.8, 0.94)], (r, k) => r === 1 ? (k === 1 ? top : DGLASS) : k === 1 ? (r === 0 ? GLASS : DGLASS) : body, false);
    for (const sx of [-0.79, 0.79]) for (const z of [-0.42, 0.26, 0.95]) m.box(sx * 0.93, 1.16, z, 0.06, 0.5, 0.08, top, 'tb');
    for (const sx of [-0.82, 0.82]) for (const sz of [-1.3, 1.3]) m.wheel(sx, 0.3, sz, 0.3, 0.11, TYRE);
    for (const sx of [-0.58, 0.58]) { m.box(sx, 0.68, 2.07, 0.3, 0.14, 0.03, 0xff4a3a, ''); m.box(sx, 0.66, -2.07, 0.3, 0.14, 0.03, 0xfff3a0, ''); }
    m.box(0, 0.42, 2.08, 1.5, 0.12, 0.06, INKC, ''); m.box(0, 0.42, -2.08, 1.5, 0.12, 0.06, INKC, ''); m.box(0, 0.64, 2.08, 0.44, 0.16, 0.02, 0xfff8e6, '');
    return m.geo();
  }
  function busGeo() {
    const m = MB(); m.at(0, 0, 0, 0); const R1 = 0xc9482b, CR = 0xf1ead8;
    const sec = (z, w, yb, yt) => [[-w, yb, z], [-w, yt - 0.26, z], [-w * 0.86, yt, z], [w * 0.86, yt, z], [w, yt - 0.26, z], [w, yb, z]];
    const b = [sec(-4.52, 1.18, 0.5, 2.78), sec(-4.4, 1.25, 0.42, 2.86), sec(4.4, 1.25, 0.42, 2.86), sec(4.52, 1.18, 0.5, 2.78)];
    m.loft(b, (r, k) => k === 2 ? 0xd9d0bc : k === 5 ? INKC : CR, true); m.cap(b[0], CR); m.cap(b[3], CR, true);
    for (const sx of [-1, 1]) { m.box(sx * 1.262, 1.0, 0, 0.03, 1.1, 8.84, R1, ''); m.box(sx * 1.268, 1.6, 0, 0.03, 0.12, 8.84, 0xf5b301, ''); for (let k = -3; k <= 3; k++) m.box(sx * 1.262, 2.12, k * 1.2, 0.03, 0.66, 0.98, DGLASS, ''); }
    m.box(-1.275, 1.25, -3.3, 0.03, 1.56, 0.8, 0x3a3550, '');
    m.box(0, 1.0, -4.53, 2.36, 1.0, 0.03, R1, ''); m.box(0, 2.06, -4.535, 2.1, 0.88, 0.03, GLASS, ''); m.box(0, 2.64, -4.54, 1.5, 0.2, 0.03, 0xf5b301, '');
    m.box(0, 1.0, 4.53, 2.36, 1.0, 0.03, R1, ''); m.box(0, 2.1, 4.535, 1.9, 0.6, 0.03, DGLASS, ''); m.box(0, 1.34, 4.54, 1.6, 0.26, 0.03, 0xf5b301, '');
    for (const sx of [-0.92, 0.92]) { m.box(sx, 0.8, 4.545, 0.3, 0.2, 0.03, 0xff4a3a, ''); m.box(sx, 0.78, -4.545, 0.3, 0.2, 0.03, 0xfff3a0, ''); }
    for (const sx of [-1.15, 1.15]) for (const sz of [-3, 3]) m.wheel(sx, 0.46, sz, 0.46, 0.14, TYRE);
    for (let k = -2; k <= 2; k++) m.box(k * 0.5, 2.92, 1 + (k & 1) * 0.5, 0.42, 0.3, 0.6, [0x8a5a3a, 0x2a6fdb, 0xe23d28, 0x3fa34d, 0xf5b301][k + 2]);   // luggage on the roof
    return m.geo();
  }
  function cowGeo() {   // stands across the road: its length runs along local x, head at +x
    const m = MB(); m.at(0, 0, 0, 0); const W = 0xf4efe2, BR = 0x7a5636;
    const sec = (x, h, yb, yt) => [[x, yb, -h * 0.8], [x, yb + 0.2, -h], [x, yt - 0.14, -h], [x, yt, -h * 0.6], [x, yt, h * 0.6], [x, yt - 0.14, h], [x, yb + 0.2, h], [x, yb, h * 0.8]];
    const b = [sec(-0.78, 0.26, 0.74, 1.3), sec(-0.5, 0.33, 0.66, 1.36), sec(0.3, 0.34, 0.66, 1.36), sec(0.62, 0.26, 0.76, 1.52), sec(0.8, 0.2, 0.9, 1.4)];
    m.loft(b, (r, k) => (r === 1 && (k === 3 || k === 4)) || (r === 0 && k === 2) ? BR : W, true, null); m.cap(b[0], W); m.cap(b[4], W, true);
    m.box(1.0, 1.26, 0, 0.44, 0.36, 0.32, W, ''); m.box(1.25, 1.16, 0, 0.14, 0.2, 0.28, 0xe8a9a0, ''); m.box(1.05, 1.36, 0.165, 0.06, 0.06, 0.02, INKC, ''); m.box(1.05, 1.36, -0.165, 0.06, 0.06, 0.02, INKC, '');
    for (const sz of [-1, 1]) { m.box(0.9, 1.4, sz * 0.24, 0.1, 0.07, 0.16, BR, ''); m.cyl(0.9, 1.44, sz * 0.12, 0.045, 0.24, 0xc9c0ae, 5, 0.01); }
    for (const sx of [-0.55, 0.5]) for (const sz of [-0.19, 0.19]) { m.box(sx, 0.4, sz, 0.15, 0.6, 0.15, W, 'tb'); m.box(sx, 0.07, sz, 0.17, 0.14, 0.17, 0x4a3d48); }
    m.box(-0.83, 0.95, 0, 0.05, 0.56, 0.05, W, ''); m.box(-0.83, 0.62, 0, 0.09, 0.16, 0.09, BR, '');
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; m.box(0.68, 1.12 + Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.1, 0.1, 0.1, k & 1 ? 0xff8a1a : 0xf5b301, ''); }   // a marigold garland
    return m.geo();
  }
  function cartGeo() {
    const m = MB(); m.at(0, 0, 0, 0);
    m.box(0, 0.78, 0, 1.56, 0.12, 1.96, 0x8a5a3a); m.box(0, 0.92, 0.94, 1.56, 0.2, 0.06, 0x6b4a2e, ''); m.box(0, 0.92, -0.94, 1.56, 0.2, 0.06, 0x6b4a2e, '');
    for (const sx of [-0.84, 0.84]) for (const sz of [-0.6, 0.6]) { m.wheel(sx, 0.36, sz, 0.36, 0.04, 0x3a2a2e); m.box(sx, 0.36, sz, 0.1, 0.5, 0.06, 0xc9a66f, ''); m.box(sx, 0.36, sz, 0.1, 0.06, 0.5, 0xc9a66f, ''); }
    const cs = [0xf5b301, 0xe23d28, 0x3fa34d, 0xff7a1a, 0xf5b301, 0xc7e06a]; for (let i = 0; i < 6; i++) m.cyl(-0.45 + (i % 2) * 0.9, 0.84, -0.6 + (i >> 1) * 0.6, 0.3, 0.3, cs[i], 6, 0.1);
    m.cyl(0, 0.84, 0, 0.04, 1.6, 0x3a2a2e, 5);
    for (let i = 0; i < 8; i++) { const a0 = i / 8 * 6.2832, a1 = (i + 1) / 8 * 6.2832, c = i & 1 ? 0xe85d9f : 0xfff3d6, A = [Math.cos(a0) * 1.4, 2.3, Math.sin(a0) * 1.4], Bq = [Math.cos(a1) * 1.4, 2.3, Math.sin(a1) * 1.4]; m.tri([0, 2.72, 0], Bq, A, c); m.tri([0, 2.72, 0], A, Bq, dim(c, 0.7)); }
    person(m, 0, 0, 1.4, 0xf1ead8, 0x5b4a3a, SKIN[0], 0xd9d0bc, false);
    return m.geo();
  }

  /* ---------- the town ---------- */
  function rnd32(s) { let x = s | 0 || 1; return n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x |= 0; return (x >>> 0) % n; }; }
  /* the light on each course: day, dusk, rain */
  const TOD = [
    { sky: [['#0a78e0', 0], ['#38b4f5', 0.42], ['#aee6ff', 0.62], ['#ffe9b8', 1]], fog: 0xbfe8ff, near: 130, far: 360, hs: 0xffffff, hg: 0xd8cfe8, hemi: 1.5, sun: 0xfff4d8, power: 1.75, rim: 0x9fd0ff, rimP: 0.5, lit: 0, cloud: 0xffffff, haze: 0xd8f0ff, sunAt: [-150, 150, 300], sunS: 150 },
    { sky: [['#2a1a7a', 0], ['#a03aa8', 0.36], ['#ff5a6a', 0.58], ['#ffb23a', 0.72], ['#ff8a4a', 1]], fog: 0xf07a8a, near: 100, far: 320, hs: 0xffc0b0, hg: 0x7a50a8, hemi: 1.25, sun: 0xff8a4a, power: 1.35, rim: 0x8a6aff, rimP: 0.6, lit: 1, cloud: 0xff9ab0, haze: 0xd070a0, sunAt: [-240, 42, 300], sunS: 190 },
    { sky: [['#3f6f9a', 0], ['#6fa0c0', 0.5], ['#a8d0dc', 0.75], ['#9ccad6', 1]], fog: 0x9ccad6, near: 70, far: 270, hs: 0xe6f4ff, hg: 0x7a8aa8, hemi: 1.5, sun: 0xe6f4ff, power: 0.95, rim: 0x7fe0d0, rimP: 0.45, lit: 0.6, cloud: 0xa8bcc8, haze: 0x98b8c6, sunAt: null, sunS: 0 }
  ];
  function litTex(src, draw) { return tex(src.image.width, src.image.height, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); draw(g, w, h); }, src.wrapS === THREE.RepeatWrapping); }
  /* a course from a real map: a green road sign over the start of each stretch with the real road's name,
     and a hoarding hung over the kerb for each big place the route passes. One texture, one mesh. */
  const KINDS = ['', 'MALL', 'HOSPITAL', 'SCHOOL', 'COLLEGE', 'STATION', 'PARK', 'SOCIETY', '', 'CINEMA', 'MARKET', 'HOTEL', 'FUEL', '', '', ''];
  const KCOL = ['#7a3fd0', '#e8368f', '#e23d28', '#f08a1a', '#2a6fdb', '#12a5b5', '#3fa34d', '#b0488f', '#f5b301', '#c92a5a', '#f08a1a', '#7a3fd0', '#e23d28', '#2a6fdb', '#0a7e8c', '#3fa34d'];
  function realSigns(C, N, base, root, at, pv) {
    const sp = C.sp, cells = [];   // { text, sub, bg, fg, quad corners }
    const order = []; for (let z = 1; z <= 8; z++) order.push(z); order.sort((a, b) => C.za[a] - C.za[b]);
    let prev = sp.zn[0];
    for (const z of order) { const nm = sp.zn[z]; if (nm === prev) continue; prev = nm; const d = C.za[z] / U + 10, k = Math.min(N.length - 1, Math.round(d / STEP)), mid = (N[k].lo + base[k]) / 2, hw = Math.min(4.2, (base[k] - N[k].lo) * 0.42);
      cells.push({ text: nm, sub: '', bg: '#0c7a4a', fg: '#ffffff', q: [pv(d, mid - hw, 5.4), pv(d, mid + hw, 5.4), pv(d, mid + hw, 7.5), pv(d, mid - hw, 7.5)], posts: [[d, N[k].lo - 0.5], [d, base[k] + 0.5]], bar: [d, N[k].lo - 0.5, base[k] + 0.5] }); }
    const gd = cells.map(c => c.bar[0]);
    for (const [dm, side, kind, name] of sp.pl) { let d = Math.max(92, Math.min(C.L / U - 40, dm)); for (const g of gd) if (Math.abs(d - g) < 16) d = g + 18; const k = Math.min(N.length - 1, Math.round(d / STEP)), e = side ? base[k] : N[k].lo, sg = side ? 1 : -1, wd = Math.min(6.2, (base[k] - N[k].lo) * 0.46), x0 = e - sg * wd, x1 = e + sg * 0.6;
      cells.push({ text: name, sub: KINDS[kind] || '', bg: KCOL[kind] || '#7a3fd0', fg: '#ffffff', q: [pv(d, Math.min(x0, x1), 5.2), pv(d, Math.max(x0, x1), 5.2), pv(d, Math.max(x0, x1), 7.5), pv(d, Math.min(x0, x1), 7.5)], posts: [[d, e + sg * 0.8]], bar: [d, Math.min(x0, e + sg * 0.8), Math.max(x1, e + sg * 0.8)] }); }
    if (!cells.length) return;
    const CW2 = 512, CH2 = 128, rows = Math.ceil(cells.length / 2), TH = rows * CH2;
    const FONT = '"Baloo 2", "Noto Sans Devanagari", "Nirmala UI", Nunito, sans-serif';
    const t = tex(CW2 * 2, TH, g => {
      cells.forEach((c, i) => { const x = (i & 1) * CW2, y = (i >> 1) * CH2;
        g.fillStyle = c.bg; g.fillRect(x, y, CW2, CH2); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(x + 7, y + 7, CW2 - 14, CH2 - 14);
        g.fillStyle = c.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        let fs = c.sub ? 58 : 70; g.font = '800 ' + fs + 'px ' + FONT; const w = g.measureText(c.text).width; if (w > CW2 - 44) { fs = Math.max(26, Math.floor(fs * (CW2 - 44) / w)); g.font = '800 ' + fs + 'px ' + FONT; }
        g.fillText(c.text, x + CW2 / 2, y + (c.sub ? 76 : 68), CW2 - 36);
        if (c.sub) { g.font = '800 24px ' + FONT; g.globalAlpha = 0.9; g.fillText(c.sub, x + CW2 / 2, y + 30); g.globalAlpha = 1; } });
    });
    const pos = [], uv = [], idx = [];
    cells.forEach((c, i) => { const u0 = (i & 1) * 0.5, v1 = 1 - (i >> 1) / rows, v0 = v1 - 1 / rows, b = pos.length / 3;
      for (const p of c.q) pos.push(p[0], p[1], p[2]); uv.push(u0, v0, u0 + 0.5, v0, u0 + 0.5, v1, u0, v1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const me = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); me.frustumCulled = false; root.add(me);
    const m = MB();
    for (const c of cells) { for (const [d, x] of c.posts) { const o = at(d, x); m.at(o.x, o.y, o.z, o.h); m.cyl(0, 0, 0, 0.14, 7.6, 0x5a5f6b, 6); }
      const [d, xa, xb] = c.bar, o = at(d, (xa + xb) / 2); m.at(o.x, o.y, o.z, o.h); m.box(0, 7.58, 0, xb - xa, 0.16, 0.16, 0x5a5f6b, ''); }
    const pm = new THREE.Mesh(m.geo(), L.VC); pm.frustumCulled = false; root.add(pm);
  }
  function buildTown(C) {
    const CU = !!C.sp, ZL = CU ? -1 : Z.LAKE;   // CU: a course from a real map, which gets no lake and none of Mirchipur's own landmarks
    const N = V.nodes = makeNodes(C), rn = rnd32(90210 + C.kind * 77 + (C.cc | 0)), CH = 40;   // nodes per chunk
    const nch = Math.ceil((N.length - 1) / CH), tod = TOD[C.kind], lit = tod.lit, wet = !!C.wet;
    V.shopT = V.shopT || shopAtlas(); V.winT = V.winT || windowTex();
    const matShop = L.Toon({ map: V.shopT }), matWin = L.Toon({ map: V.winT, vertexColors: true });
    if (lit) {   // signs and some windows glow after dark
      V.shopLit = V.shopLit || litTex(V.shopT, (g, w, h) => { g.globalAlpha = 0.8; g.drawImage(V.shopT.image, 0, 0); });
      V.winLit = V.winLit || litTex(V.winT, (g) => { g.fillStyle = '#ffd98a'; g.fillRect(36, 28, 56, 62); g.fillStyle = '#b9833a'; g.fillRect(62, 28, 4, 62); });
      matShop.emissive = new THREE.Color(0xffffff); matShop.emissiveMap = V.shopLit; matShop.emissiveIntensity = 0.55 * lit;
      matWin.emissive = new THREE.Color(0xffffff); matWin.emissiveMap = V.winLit; matWin.emissiveIntensity = 0.9 * lit;
    }
    const chunks = [], T = { root: null, chunks, lamps: [], wheel: null, nodes: N, kind: C.kind, cc: C.cc | 0 };
    const ch = []; for (let i = 0; i < nch; i++) ch.push({ road: MB(), prop: MB(), shop: MB(true), win: MB(true), glow: MB() });
    const WET = { [PAL.road]: 0x3f4250, [PAL.road2]: 0x454857, [PAL.stone]: 0x5c5350, [PAL.stone2]: 0x645b58, [PAL.conc]: 0x71727c, [PAL.conc2]: 0x797a85, [PAL.dust]: 0x8a7658, [PAL.dust2]: 0x937f60 };
    const chunkOf = d => ch[Math.max(0, Math.min(nch - 1, Math.floor(d / STEP / CH)))];
    // the road surface, paint, kerbs, footpaths and ground
    const base = N.map((nd, k) => { const d = k * STEP; return -G.wallLo(C, d * U) / U; });   // the left wall is never moved, so it gives the full half width
    for (let k = 0; k < N.length - 1; k++) {
      const m = ch[Math.floor(k / CH)].road, a = N[k], b = N[k + 1], d0 = k * STEP, d1 = d0 + STEP, z = a.zn, band = (k >> 1) & 1;
      let rc = z === Z.GULLY ? (band ? PAL.stone : PAL.stone2) : z === Z.FLY || z === Z.WORKS ? (band ? PAL.conc : PAL.conc2) : z >= Z.MELA ? (band ? PAL.dust : PAL.dust2) : (band ? PAL.road : PAL.road2); if (wet) rc = WET[rc] || rc;
      const q = (x0, x1, y, hex, x0b, x1b) => m.quad(pv(d0, x0, y), pv(d0, x1, y), pv(d1, x1b == null ? x1 : x1b, y), pv(d1, x0b == null ? x0 : x0b, y), hex, true);
      q(a.lo, a.hi, 0, rc, b.lo, b.hi);
      const fa = base[k], fb = base[k + 1], elev = !CU && (z === Z.FLY || z === Z.WORKS);
      if (a.hi < fa - 0.3 || b.hi < fb - 0.3) q(a.hi, fa, -0.06, PAL.dirt, b.hi, fb);        // the dug-up half at the road works
      // paint
      if (!(k & 1) && z !== Z.OUT) {
        const mid = (a.lo + a.hi) / 2, midb = (b.lo + b.hi) / 2;
        if (z === Z.TWOWAY) { q(-0.22, -0.1, 0.02, PAL.yellow); q(0.1, 0.22, 0.02, PAL.yellow); }
        else if (a.hi > fa - 0.3) q(mid - 0.09, mid + 0.09, 0.02, PAL.white, midb - 0.09, midb + 0.09);
        if (z !== Z.GULLY && a.hi > fa - 0.3) for (const s of [-0.5, 0.5]) q(fa * s - 0.07, fa * s + 0.07, 0.02, 0xd8d2c4, fb * s - 0.07, fb * s + 0.07);
      } else if (z === Z.TWOWAY) { q(-0.22, -0.1, 0.02, PAL.yellow); q(0.1, 0.22, 0.02, PAL.yellow); }
      // wear and tear: tar patches, manhole covers, lane arrows, puddle sheen in the rain
      if (z !== Z.OUT && z !== Z.START && a.hi > fa - 0.3) {
        const hsh = (k * 2654435761) >>> 0, mid = (a.lo + a.hi) / 2, wd = a.hi - a.lo;
        if (hsh % 7 === 0) { const x0 = a.lo + 0.6 + (hsh >> 4) % 100 / 100 * (wd - 3), l = 1.2 + (hsh >> 9) % 3; m.quad(pv(d0, x0, 0.012), pv(d0, x0 + l, 0.012), pv(d1, x0 + l + 0.2, 0.012), pv(d1, x0 + 0.1, 0.012), wet ? 0x363946 : z === Z.GULLY ? 0x6b5c55 : z >= Z.MELA ? 0xab8d62 : 0x494754, true); }
        if (hsh % 23 === 3 && z < Z.MELA) { const o = at(d0 + 2, a.lo + 1.2 + (hsh >> 6) % 100 / 100 * (wd - 2.4)); m.at(o.x, o.y, o.z, o.h); m.disc(0, 0.016, 0, 0.5, 0.5, 0x3a3842, 8); m.disc(0, 0.022, 0, 0.36, 0.36, 0x5f5d68, 8); }
        if (k % 30 === 12 && (z === Z.BAZAAR || z === ZL || z === Z.FLY)) for (const sx of [-0.25, 0.25]) { const o = at(d0 + 2, mid + wd * sx); m.at(o.x, o.y, o.z, o.h); m.box(0, 0.02, 0.4, 0.16, 0.01, 1.7, 0xe6e0d2, 'b'); m.tri([-0.45, 0.022, -0.5], [0.45, 0.022, -0.5], [0, 0.022, -1.5], 0xe6e0d2); }
        if (wet && hsh % 5 === 1) { const o = at(d0 + 2, a.lo + 1 + (hsh >> 7) % 100 / 100 * (wd - 2)); m.at(o.x, o.y, o.z, o.h); m.disc(0, 0.014, 0, 0.9 + (hsh >> 3) % 3 * 0.3, 1.3, 0x5d7f9a, 7); if (hsh % 3 === 0) { const rb = [0xff6a8a, 0xffc24a, 0x7de07a, 0x4ac8ff, 0xb48aff]; for (let q = 0; q < 5; q++) m.disc((q - 2) * 0.16, 0.016 + q * 0.001, (q - 2) * 0.1, 0.62 - q * 0.1, 0.9 - q * 0.15, rb[(q + (hsh >> 4)) % 5], 7); } }
      }
      // kerbs and footpaths (or railings on the flyover)
      for (const sd of [-1, 1]) {
        const e0 = sd < 0 ? a.lo : fa, e1 = sd < 0 ? b.lo : fb, kc = (k & 1) ? PAL.kerbA : PAL.kerbB;
        const X = (e, off) => e + sd * off;
        if (elev) {
          m.quad(pv(d0, X(e0, 0), 0), pv(d0, X(e0, 0), 1.0), pv(d1, X(e1, 0), 1.0), pv(d1, X(e1, 0), 0), sd < 0 ? PAL.kerbB : PAL.kerbB, true);
          m.quad(pv(d1, X(e1, 0), 0), pv(d1, X(e1, 0), 1.0), pv(d0, X(e0, 0), 1.0), pv(d0, X(e0, 0), 0), kc, true);
          { const tq = [pv(d0, X(e0, 0), 1.0), pv(d0, X(e0, 0.35), 1.0), pv(d1, X(e1, 0.35), 1.0), pv(d1, X(e1, 0), 1.0)]; if (sd > 0) m.quad(tq[0], tq[1], tq[2], tq[3], kc, true); else m.quad(tq[3], tq[2], tq[1], tq[0], kc, true); }
          m.quad(pv(d1, X(e1, 0.35), 1.0), pv(d1, X(e1, 0.35), -1.2), pv(d0, X(e0, 0.35), -1.2), pv(d0, X(e0, 0.35), 1.0), 0x7d7a82, true);
          m.quad(pv(d0, X(e0, 0.35), 1.0), pv(d0, X(e0, 0.35), -1.2), pv(d1, X(e1, 0.35), -1.2), pv(d1, X(e1, 0.35), 1.0), 0x7d7a82, true);
        } else {
          const up = [pv(d0, X(e0, 0), 0), pv(d0, X(e0, 0), 0.25), pv(d1, X(e1, 0), 0.25), pv(d1, X(e1, 0), 0)];
          if (sd < 0) m.quad(up[3], up[2], up[1], up[0], kc, true); else m.quad(up[0], up[1], up[2], up[3], kc, true);
          const t0 = [pv(d0, X(e0, 0), 0.25), pv(d0, X(e0, 0.4), 0.25), pv(d1, X(e1, 0.4), 0.25), pv(d1, X(e1, 0), 0.25)];
          if (sd > 0) m.quad(t0[0], t0[1], t0[2], t0[3], kc, true); else m.quad(t0[3], t0[2], t0[1], t0[0], kc, true);
          const lake = z === ZL && sd < 0, pc = z >= Z.MELA ? PAL.dust2 : PAL.path;
          const f = [pv(d0, X(e0, 0.4), 0.25), pv(d0, X(e0, lake ? 2.2 : 3.6), 0.25), pv(d1, X(e1, lake ? 2.2 : 3.6), 0.25), pv(d1, X(e1, 0.4), 0.25)];
          if (sd > 0) m.quad(f[0], f[1], f[2], f[3], pc, true); else m.quad(f[3], f[2], f[1], f[0], pc, true);
          if (lake) {   // a low wall, then water
            const w = [pv(d0, X(e0, 2.2), 0.25), pv(d0, X(e0, 2.2), 0.9), pv(d1, X(e1, 2.2), 0.9), pv(d1, X(e1, 2.2), 0.25)]; m.quad(w[3], w[2], w[1], w[0], (k & 1) ? 0xf1ead8 : 0xe2d8c0, true); m.quad(w[0], w[1], w[2], w[3], (k & 1) ? 0xf1ead8 : 0xe2d8c0, true);
            const t1 = [pv(d0, X(e0, 2.2), 0.9), pv(d0, X(e0, 2.6), 0.9), pv(d1, X(e1, 2.6), 0.9), pv(d1, X(e1, 2.2), 0.9)]; m.quad(t1[3], t1[2], t1[1], t1[0], 0xd9d0bc, true);
          }
        }
        // ground beyond
        const gy = elev ? -a.y : 0, gyb = elev ? -b.y : 0, far = 150, lake = z === ZL && sd < 0, gc = lake ? PAL.water : z >= Z.MELA ? PAL.grass : PAL.ground, start = elev ? 0.35 : lake ? 2.6 : 3.6;
        const g0 = pv(d0, X(e0, start), gy + (lake ? -0.5 : elev ? 0 : 0.25)), g1 = pv(d0, X(e0, far), gy + (lake ? -0.5 : 0)), g2 = pv(d1, X(e1, far), gyb + (lake ? -0.5 : 0)), g3 = pv(d1, X(e1, start), gyb + (lake ? -0.5 : elev ? 0 : 0.25));
        if (sd > 0) m.quad(g0, g1, g2, g3, gc, true); else m.quad(g3, g2, g1, g0, gc, true);
      }
      if (elev && k % 4 === 0 && a.y > 2) { const o = at(d0, (a.lo + fa) / 2), pm = ch[Math.floor(k / CH)].prop; pm.at(o.x, 0, o.z, o.h); pm.box(0, (a.y - 1.2) / 2, 0, 3.0, a.y - 1.2, 1.6, 0x8d8a90); }
    }
    // things on the road that never move: potholes, puddles, speed breakers
    for (const o of C.ob) {
      const d = o.d / U, x = o.x / U, m = chunkOf(d).road, q = at(d, x);
      if (o.k === G.OB.POT) { m.at(q.x, q.y, q.z, q.h); m.disc(0, 0.025, 0, 1.0, 0.8, 0x77706a, 9); m.disc(0.05, 0.035, 0, 0.8, 0.62, 0x1f1c24, 9); m.disc(-0.15, 0.045, 0.1, 0.4, 0.3, 0x0e0c12, 7); }
      else if (o.k === G.OB.PUD) { m.at(q.x, q.y, q.z, q.h); m.disc(0, 0.025, 0, 2.2, 2.3, 0x3d7f9a, 12); m.disc(0.3, 0.035, -0.2, 1.5, 1.6, 0x58a9c4, 10); m.disc(-0.4, 0.045, 0.5, 0.5, 0.3, 0xc7ecf5, 6); }
      else if (o.k === G.OB.BRK) {
        const lo = G.wallLo(C, o.d) / U, hi = G.wallHi(C, o.d) / U; m.at(q.x - Math.cos(q.h) * x, q.y, q.z - Math.sin(q.h) * x, q.h);
        for (let xx = lo, i = 0; xx < hi; xx += 0.8, i++) m.box(xx + 0.4, 0.07, 0, 0.8, 0.14, 0.9, i & 1 ? 0x2a1533 : PAL.yellow, 'b');
        const pm = chunkOf(d - 26).prop; for (const [dd, sx] of [[26, lo - 1.2], [26, hi + 1.2]]) { const s = at(d - dd, sx); pm.at(s.x, s.y, s.z, s.h); pm.cyl(0, 0, 0, 0.07, 2.3, 0x3a3550, 5); pm.box(0, 2.6, 0, 1.2, 1.0, 0.08, PAL.yellow, ''); pm.box(0, 2.45, 0.05, 0.9, 0.16, 0.04, 0x2a1533, ''); pm.box(0, 2.62, 0.05, 0.5, 0.12, 0.04, 0x2a1533, ''); }
      }
    }
    // buildings
    const tints = [0xffa3c4, 0x5fdcd2, 0xffc85a, 0xc6ea74, 0xb8a3ff, 0xff9a82, 0x82ccff, 0xffe873, 0x8fe8bc, 0xfff4e0, 0xffb066, 0xf48fd8, 0xfff4e0];
    // room kept clear for the landmarks: [from, to, side]
    const LM = { cinema: C.za[Z.BAZAAR] / U + 64, station: C.za[Z.TWOWAY] / U + 44, tank: C.za[Z.FLY] / U + 150, gate: C.za[Z.GULLY] / U + 5, clock: C.sig.d / U + 16, temple: C.za[Z.LAKE] / U + 120 };
    const keep = CU ? [] : [[LM.cinema - 13, LM.cinema + 13, 1], [LM.station - 15, LM.station + 15, -1], [LM.clock - 6, LM.clock + 6, -1], [LM.temple - 9, LM.temple + 9, 1]];
    for (const sd of [-1, 1]) {
      let d = -24;
      while (d < C.n * 8 + 10) {
        const w = 7 + rn(6), dc = d + w / 2, k = Math.max(0, Math.min(N.length - 1, Math.round(dc / STEP))), nd = N[k], z = nd.zn; d += w + (rn(5) === 0 ? 2 + rn(4) : 0.3);
        if (dc < 0) continue;
        if (z === ZL && sd < 0) continue;
        if (Math.abs(dc - C.sig.d / U) < 12) continue;                 // the cross street
        if (z === Z.OUT && dc > C.L / U + 30 && sd > 0) continue;       // the fair ground
        if (keep.some(q => q[2] === sd && dc + w / 2 > q[0] && dc - w / 2 < q[1])) continue;
        const elev = !CU && (z === Z.FLY || z === Z.WORKS), edge = sd < 0 ? nd.lo : base[k];
        const off = (elev ? 9 + rn(8) : 3.9) + 4, depth = 8, floors = z === Z.GULLY ? 3 + rn(3) : elev ? 2 + rn(5) : 1 + rn(4), hgt = 3.6 + floors * 3.2;
        const o = at(dc, edge * 1 + sd * off), y0 = elev ? 0 : o.y, yaw = o.h;
        const c = chunkOf(dc), tint = tints[rn(tints.length)];
        // local frame at the building: x along the road, z across it (towards the road is -sd)
        const cs = Math.cos(yaw), sn = Math.sin(yaw), W = (lx, ly, lz) => [o.x + lz * cs + lx * sn, y0 + ly, o.z + lz * sn - lx * cs];   // lx along the road, lz to the right
        const f = -sd * depth / 2, bk = sd * depth / 2, a = -w / 2, b = w / 2;
        const front = (y1, y2, mb, hex, uvs) => { const q = sd < 0 ? [W(a, y1, f), W(b, y1, f), W(b, y2, f), W(a, y2, f)] : [W(b, y1, f), W(a, y1, f), W(a, y2, f), W(b, y2, f)]; mb.quad(q[0], q[1], q[2], q[3], hex, true, uvs); };
        const si = rn(12), u0 = (si % 4) / 4, v0 = 1 - ((si >> 2) + 1) / 4;
        front(0, 3.6, c.shop, 0xffffff, [u0, v0, u0 + 0.25, v0, u0 + 0.25, v0 + 0.25, u0, v0 + 0.25]);
        if (lit === 1) { const nc = [0xff2e7a, 0x2ee6ff, 0xffd21a, 0x7dff4a, 0xb45cff, 0xff6a1a][si % 6], ff = f - sd * 0.06, q = (y1, y2, x1, x2) => { const Q = sd < 0 ? [W(x1, y1, ff), W(x2, y1, ff), W(x2, y2, ff), W(x1, y2, ff)] : [W(x2, y1, ff), W(x1, y1, ff), W(x1, y2, ff), W(x2, y2, ff)]; c.glow.quad(Q[0], Q[1], Q[2], Q[3], dim(nc, 0.75), true); }; q(3.52, 3.66, a + 0.2, b - 0.2); q(2.5, 2.6, a + 0.2, b - 0.2); q(2.5, 3.66, a + 0.2, a + 0.32); q(2.5, 3.66, b - 0.32, b - 0.2); }
        const cols = Math.max(2, Math.round(w / 3));
        c.win.shade(y0 + 3.6, y0 + hgt, 0.86, 1.04); c.prop.shade(y0, y0 + hgt, 0.7, 1.02);
        front(3.6, hgt, c.win, tint, [0, 0, cols, 0, cols, floors, 0, floors]);
        // sides, back and roof in plain colour
        const side = (lx, flip) => { const q = [W(lx, 0, f), W(lx, 0, bk), W(lx, hgt, bk), W(lx, hgt, f)]; c.prop.quad(q[3], q[2], q[1], q[0], tint, true); c.prop.quad(q[0], q[1], q[2], q[3], tint, true); };
        side(a, sd > 0); side(b, sd < 0);
        const rf = [W(a, hgt, f), W(b, hgt, f), W(b, hgt, bk), W(a, hgt, bk)]; { const rc = [0xd9663f, 0xc9d2da, 0xe0b98a, 0x9fb7c9][rn(4)]; c.prop.quad(rf[0], rf[1], rf[2], rf[3], rc, true); c.prop.quad(rf[3], rf[2], rf[1], rf[0], rc, true); }
        // parapet, water tank, awning
        c.prop.at(o.x, y0, o.z, yaw);
        if (rn(2)) c.prop.cyl((rn(5) - 2) * 0.8, hgt, (rn(3) - 1) * 1.5, 0.8, 1.3, 0x2c2a33, 7);
        c.prop.shade();
        c.prop.box(0, hgt + 0.25, 0, depth + 0.3, 0.5, w + 0.3, dim(tint, 0.86), 'tb');                       // parapet
        if (!elev && rn(3)) { const ac = [0xe23d28, 0x0a7e8c, 0xf5b301, 0xe85d9f, 0x3fa34d][rn(5)]; for (let q = 0; q < 4; q++) c.prop.quad([-sd * (depth / 2), 3.55, -w * 0.45 + q * w * 0.225], [-sd * (depth / 2), 3.55, -w * 0.45 + (q + 1) * w * 0.225], [-sd * (depth / 2 + 1.6), 2.95, -w * 0.45 + (q + 1) * w * 0.225], [-sd * (depth / 2 + 1.6), 2.95, -w * 0.45 + q * w * 0.225], q & 1 ? 0xfff3d6 : ac); for (let q = 0; q < 4; q++) c.prop.quad([-sd * (depth / 2), 3.55, -w * 0.45 + (q + 1) * w * 0.225], [-sd * (depth / 2), 3.55, -w * 0.45 + q * w * 0.225], [-sd * (depth / 2 + 1.6), 2.95, -w * 0.45 + q * w * 0.225], [-sd * (depth / 2 + 1.6), 2.95, -w * 0.45 + (q + 1) * w * 0.225], dim(q & 1 ? 0xfff3d6 : ac, 0.7)); }
        if (floors > 1 && rn(3) < 2) { const fl = 1 + rn(floors - 1), by = 3.6 + fl * 3.2 - 2.9, bz = (rn(3) - 1) * w * 0.2, bw = Math.min(w * 0.5, 3.4); c.prop.box(-sd * (depth / 2 + 0.45), by, bz, 0.9, 0.12, bw, 0xb9ad9a, ''); c.prop.box(-sd * (depth / 2 + 0.88), by + 0.5, bz, 0.06, 0.9, bw, [0x3a3550, 0x0a7e8c, 0x8a5a3a][rn(3)], ''); if (rn(2)) for (let q = 0; q < 4; q++) c.prop.box(-sd * (depth / 2 + 0.95), by + 0.45, bz - bw * 0.36 + q * bw * 0.24, 0.04, 0.7, bw * 0.18, SHIRT[rn(SHIRT.length)], ''); }   // a balcony, with washing
        if (rn(4) === 0) c.prop.box(-sd * (depth / 2 + 0.3), 3.6 + rn(floors) * 3.2 + 1.2, (rn(2) ? 1 : -1) * w * 0.3, 0.5, 0.5, 0.8, 0xd9d0bc, '');   // a cooler box
        if (floors <= 3 && rn(5) === 0) {   // a hoarding on the roof
          const v = rn(3), uv = v === 0 ? [0.75, 0.1875, 1, 0.1875, 1, 0.25, 0.75, 0.25] : v === 1 ? [0.75, 0.125, 1, 0.125, 1, 0.1875, 0.75, 0.1875] : [0.75, 0, 1, 0, 1, 0.125, 0.75, 0.125], hh = v === 2 ? 3 : 1.6, hw = 6;
          const A = W(-hw / 2, hgt + 1.4, f), Bq = W(hw / 2, hgt + 1.4, f), Cq = W(hw / 2, hgt + 1.4 + hh, f), Dq = W(-hw / 2, hgt + 1.4 + hh, f);
          if (sd < 0) c.shop.quad(A, Bq, Cq, Dq, 0xffffff, true, uv); else c.shop.quad(Bq, A, Dq, Cq, 0xffffff, true, uv);
          for (const lx of [-hw / 2 + 0.4, hw / 2 - 0.4]) c.prop.box(-sd * (depth / 2 - 0.15), hgt + 0.7 + hh / 2, lx, 0.12, 1.4 + hh, 0.12, 0x3a3550, 'tb');
        }
      }
    }
    // street furniture
    const prop = (d, x) => { const o = at(d, x), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h); return m; };
    for (let k = 4; k < N.length - 4; k += 8) {
      const d = k * STEP, nd = N[k], z = nd.zn, sd = (k >> 3) & 1 ? 1 : -1, edge = sd < 0 ? nd.lo : base[k], elev = !CU && (z === Z.FLY || z === Z.WORKS);
      // lamp post
      { const m = prop(d, edge + sd * (elev ? 0.2 : 1.2)); const y = elev ? 1 : 0.25; m.cyl(0, y, 0, 0.09, 6.2, 0x3a3550, 5); m.box(-sd * 0.9, y + 6.2, 0, 1.9, 0.1, 0.12, 0x3a3550, ''); m.box(-sd * 1.7, y + 6.08, 0, 0.5, 0.14, 0.3, 0xfff3a0, '');
        if (lit) { const gm = chunkOf(d).glow, o = at(d, edge + sd * (elev ? 0.2 : 1.2)); gm.at(o.x, o.y, o.z, o.h); gm.box(-sd * 1.7, y + 6.0, 0, 0.7, 0.2, 0.44, 0xffe9a8, ''); gm.disc(-sd * 2.6, 0.06, 0, 5.2, 5.2, lit < 1 ? 0x2a2418 : 0x4a3a1c, 10); gm.disc(-sd * 2.6, 0.07, 0, 2.6, 2.6, lit < 1 ? 0x1c180f : 0x33280f, 8); } }
      if (elev) continue;
      // people on the footpath, and a parked cycle now and then
      if (z !== Z.OUT) for (const [dd, ss] of [[3, sd], [11, -sd], [19, sd]]) {
        if (rn(5) < 2) continue; const k2 = Math.min(N.length - 1, k + Math.round(dd / STEP)), e3 = ss < 0 ? N[k2].lo : base[k2]; if (N[k2].zn === ZL && ss < 0) { if (rn(2)) continue; }
        const lake = N[k2].zn === ZL && ss < 0, m = prop(d + dd, e3 + ss * (lake ? 1.3 : 1.5 + rn(16) / 10));
        if (rn(7) === 0 && !lake) { m.wheel(0, 0.6, -0.55, 0.35, 0.03, TYRE); m.wheel(0, 0.6, 0.55, 0.35, 0.03, TYRE); m.box(0, 0.86, 0, 0.05, 0.05, 1.1, [0xe23d28, 0x2a6fdb, 0x3fa34d][rn(3)], ''); m.box(0, 1.05, 0.3, 0.1, 0.06, 0.26, INKC, ''); m.box(0, 1.1, -0.5, 0.5, 0.04, 0.04, INKC, ''); m.box(0, 0.9, 0.3, 0.04, 0.3, 0.04, INKC, ''); continue; }
        const n2 = z === Z.MELA || z === Z.BAZAAR ? 1 + rn(3) : 1;
        for (let q = 0; q < n2; q++) { const o2 = at(d + dd + q * 0.8, e3 + ss * (lake ? 1.3 : 1.5 + rn(16) / 10)); m.at(o2.x, o2.y + 0.25, o2.z, o2.h + rn(63) / 10); person(m, 0, 0, 0, SHIRT[rn(SHIRT.length)], PANTS[rn(PANTS.length)], SKIN[rn(4)], rn(6) ? INKC : 0xd9d0bc, rn(9) === 0); }
      }
      const od = d + 16, oe = -sd, e2 = oe < 0 ? N[k + 4].lo : base[k + 4];
      if (z === ZL && oe < 0) { const m = prop(od, e2 - 1.4); m.cyl(0, 0.25, 0, 0.16, 6.5, 0x8a6a4a, 5, 0.1); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; m.tri([0, 7, 0], [Math.cos(a) * 2.6, 6.1, Math.sin(a) * 2.6], [Math.cos(a + 0.5) * 2.4, 6.3, Math.sin(a + 0.5) * 2.4], 0x3f8f4a); m.tri([0, 7, 0], [Math.cos(a + 0.5) * 2.4, 6.3, Math.sin(a + 0.5) * 2.4], [Math.cos(a) * 2.6, 6.1, Math.sin(a) * 2.6], 0x2f7a3c); } }
      else if (z === Z.BAZAAR || z === Z.START || z === Z.TWOWAY || z === ZL) {   // a gulmohar tree: green with flame-red flowers
        const m = prop(od, e2 + oe * 2.6); m.cyl(0, 0.25, 0, 0.22, 4.6, 0x6b4a2e, 6, 0.14); m.cyl(0, 4.6, 0, 1.5, 1.0, 0x3f8f4a, 7, 2.3, 0x4fa35a); m.cyl(0.2, 5.6, 0.1, 2.1, 1.1, 0xff5a2a, 7, 1.0, 0xff7a3a); m.cyl(-0.3, 6.6, -0.1, 1.1, 0.8, 0x4fa35a, 6, 0.2);
      }
      if ((z === Z.BAZAAR || z === Z.MELA) && rn(3) < 2) {   // a stall on the footpath
        const m = prop(d + 8, edge + sd * 2.2), cc = [0xe23d28, 0x12a5b5, 0xf5b301, 0xe85d9f][rn(4)];
        m.box(0, 0.75, 0, 1.4, 1.0, 2.2, 0x8a5a3a); m.box(0, 2.5, 0, 2.0, 0.12, 2.8, cc, ''); m.box(0, 2.5, 0, 2.04, 0.14, 0.7, 0xfff3d6, '');
        for (const zz of [-1.2, 1.2]) m.cyl(-sd * 0.8, 0.25, zz, 0.05, 2.25, 0x3a3550, 4);
        for (let i = 0; i < 3; i++) m.cyl(0, 1.25, -0.7 + i * 0.7, 0.3, 0.3, [0xf5b301, 0x3fa34d, 0xff7a1a][(i + rn(3)) % 3], 6, 0.1);
      }
      if (z === Z.GULLY && (k >> 3) % 2 === 1) {   // washing lines across the gully
        const m = chunkOf(d).prop, lo = nd.lo - 3.5, hi = base[k] + 3.5; m.quad(pv(d, lo, 7.6), pv(d, hi, 7.6), pv(d, hi, 7.56), pv(d, lo, 7.56), INKC, true); m.quad(pv(d, hi, 7.6), pv(d, lo, 7.6), pv(d, lo, 7.56), pv(d, hi, 7.56), INKC, true);
        for (let xx = lo + 1, i = 0; xx < hi - 1.2; xx += 1.1 + rn(6) / 10, i++) { const wd = 0.6 + rn(5) / 10, hh = 0.8 + rn(8) / 10, cc = SHIRT[rn(SHIRT.length)], A = pv(d, xx, 7.56), Bq = pv(d, xx + wd, 7.56), Cq = pv(d, xx + wd, 7.56 - hh), Dq = pv(d, xx, 7.56 - hh); m.quad(A, Bq, Cq, Dq, cc, true); m.quad(Bq, A, Dq, Cq, dim(cc, 0.8), true); }
      }
      // bunting across the road
      if ((z === Z.BAZAAR || z === Z.MELA || z === Z.OUT || z === Z.START) && (k >> 3) % 2 === 1) {   // marigold garlands (and at dusk, festoon bulbs) across the road
        const m = chunkOf(d).prop, gm = chunkOf(d).glow, lo = nd.lo - 1.5, hi = base[k] + 1.5, bc = [0xff3b6a, 0x35e0ff, 0xffd23a, 0x7dff6a, 0xc48aff];
        for (let xx = lo, i = 0; xx < hi; xx += 0.62, i++) { const y = 6.9 - Math.sin((xx - lo) / (hi - lo) * 3.1416) * 1.5, o = at(d, xx); m.at(o.x, o.y, o.z, o.h); m.box(0, y, 0, 0.34, 0.3, 0.3, i & 1 ? 0xff9a00 : 0xffd400, '');
          if (lit && i % 2 === 0) { gm.at(o.x, o.y, o.z, o.h); gm.box(0, y - 0.42, 0, 0.36, 0.36, 0.36, bc[(i >> 1) % 5], ''); } }
      }
      if (!wet && k % 56 === 20) {   // a kite over the roofs
        const sdk = (k / 56 | 0) & 1 ? 1 : -1, o = at(d, (sdk < 0 ? nd.lo : base[k]) + sdk * (5 + rn(7))), m = chunkOf(d).prop, kc = [0xff3b6a, 0xffd400, 0x35c8ff, 0x9a5cff, 0x4fe06a, 0xff7a00], c1 = kc[rn(6)], c2 = kc[rn(6)], y = 17 + rn(10), tl = 0.4 - rn(9) / 10;
        m.at(o.x, o.y, o.z, o.h + rn(63) / 10); m.shade();
        const A = [0, y + 1.5, 0], Bq = [1.1, y, tl * 0.4], Cq = [0, y - 1.7, tl], Dq = [-1.1, y, tl * 0.4];
        m.tri(A, Bq, Dq, c1); m.tri(Dq, Bq, A, c1); m.tri(Bq, Cq, Dq, c2); m.tri(Dq, Cq, Bq, c2);
        for (let q = 0; q < 5; q++) { const ty = y - 2.0 - q * 0.7, tx = Math.sin(q * 1.3) * 0.3; m.tri([tx - 0.22, ty, tl], [tx + 0.22, ty, tl], [tx, ty - 0.4, tl], kc[(q + rn(6)) % 6]); m.tri([tx + 0.22, ty, tl], [tx - 0.22, ty, tl], [tx, ty - 0.4, tl], kc[q % 6]); }
      }
      if ((z === Z.BAZAAR || z === Z.MELA || z === Z.GULLY || z === Z.OUT) && (k >> 3) % 2 === 0) {
        const m = chunkOf(d).prop, lo = nd.lo - 1.5, hi = base[k] + 1.5, cs2 = [0xff2e3e, 0xffc400, 0x00b8d4, 0xff4fa3, 0x22c24a, 0xff7a00, 0x8a4dff];
        for (let xx = lo, i = 0; xx < hi - 0.8; xx += 0.9, i++) { const sag = 6.4 - Math.sin((xx - lo) / (hi - lo) * 3.1416) * 1.1, a = pv(d, xx, sag), b = pv(d, xx + 0.8, sag), c2 = pv(d, xx + 0.4, sag - 0.7); m.tri(a, b, c2, cs2[i % 7], true); m.tri(b, a, c2, cs2[i % 7], true); }
      }
    }
    // road works: barrels and boards along the closed half
    for (let k = 0; k < N.length - 1; k++) {
      const nd = N[k]; if (nd.hi > base[k] - 0.3) continue;
      const m = prop(k * STEP, nd.hi + 0.45); m.cyl(0, 0, 0, 0.32, 0.9, 0xff7a1a, 7, 0.26); m.cyl(0, 0.3, 0, 0.33, 0.2, 0xfff3d6, 7, 0.31);
      if (k % 6 === 0) { const m2 = prop(k * STEP, nd.hi + 2.2); m2.box(0, 0.9, 0, 0.1, 1.2, 2.4, PAL.yellow, ''); m2.box(-0.06, 0.9, 0, 0.04, 0.3, 2.0, 0x2a1533, ''); m2.cyl(0.6, 0, 0.6, 1.1, 0.7, 0x8a5a3a, 6, 0.3); }
    }
    // the signal: a post each side with an arm over the road, a stop line and a zebra crossing
    { const d = C.sig.d / U, k = Math.round(d / STEP), nd = N[k], m = chunkOf(d).prop, rm = chunkOf(d).road;
      { const o = at(d + 5, (nd.lo + nd.hi) / 2), rc = [0xfffaf0, 0xff2e7a, 0xffc400, 0x00b8d4, 0x22c24a, 0x8a4dff, 0xff7a00]; rm.at(o.x, o.y, o.z, o.h); rm.shade();
        rm.disc(0, 0.026, 0, 2.7, 2.7, rc[0], 16); rm.disc(0, 0.028, 0, 2.45, 2.45, rc[1], 16); for (let q = 0; q < 8; q++) { const an = q * 0.7854; rm.disc(Math.cos(an) * 1.55, 0.03, Math.sin(an) * 1.55, 0.62, 0.62, rc[2 + q % 2 * 2], 8); rm.disc(Math.cos(an + 0.39) * 1.0, 0.031, Math.sin(an + 0.39) * 1.0, 0.34, 0.34, rc[3 + q % 2 * 2], 6); } rm.disc(0, 0.032, 0, 0.7, 0.7, rc[6], 10); rm.disc(0, 0.034, 0, 0.36, 0.36, rc[0], 8); }
      for (const sd of [-1, 1]) { const o = at(d + 1, sd < 0 ? nd.lo - 0.8 : nd.hi + 0.8); m.at(o.x, o.y, o.z, o.h); m.cyl(0, 0.25, 0, 0.12, 6.4, 0x3a3550, 6); m.box(-sd * 2.2, 6.5, 0, 4.4, 0.16, 0.16, 0x3a3550, ''); m.box(-sd * 3.6, 5.7, 0, 0.7, 1.9, 0.5, 0x2a1533, ''); }
      for (let xx = nd.lo + 0.3; xx < nd.hi - 0.8; xx += 1.2) rm.quad(pv(d - 5.5, xx, 0.025), pv(d - 5.5, xx + 0.6, 0.025), pv(d - 2.5, xx + 0.6, 0.025), pv(d - 2.5, xx, 0.025), PAL.white, true);
      rm.quad(pv(d - 0.5, nd.lo, 0.025), pv(d - 0.5, nd.hi, 0.025), pv(d, nd.hi, 0.025), pv(d, nd.lo, 0.025), PAL.white, true);
    }
    // rail bridges at each end of the two-way stretch
    for (const d of [C.za[Z.TWOWAY] / U + 3, C.zb[Z.TWOWAY] / U - 3]) {
      const k = Math.round(d / STEP), nd = N[k], o = at(d, 0), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h);
      m.box(0, 7.4, 0, 40, 1.5, 5, 0x5b3a3a, ''); m.box(0, 8.5, 0, 40, 0.5, 0.3, 0x3a2a2e, ''); for (const sx of [nd.lo - 2.4, nd.hi + 2.4]) m.box(sx, 3.4, 0, 1.6, 6.8, 4.4, 0x9a8a80);
      for (let i = -9; i <= 9; i++) m.box(i * 2.1, 6.9, 2.55, 0.9, 0.5, 0.1, i & 1 ? PAL.yellow : 0x2a1533, '');
    }
    // the fair at the finish: a big wheel's stand, tents and flags (the wheel itself turns, so it is its own mesh)
    { const d = C.L / U + 70, m = chunkOf(d).prop;
      for (let i = 0; i < 7; i++) { const o = at(C.L / U + 36 + i * 15, 17 + (i % 3) * 9); m.at(o.x, o.y, o.z, o.h); const cc = [0xe23d28, 0xf5b301, 0x12a5b5, 0xe85d9f][i % 4]; m.cyl(0, 0, 0, 4, 2.4, 0xfff3d6, 8); m.cyl(0, 2.4, 0, 4.6, 3.4, cc, 8, 0.2); m.cyl(0, 5.8, 0, 0.05, 1.6, 0x3a3550, 4); m.tri([0, 7.4, 0], [1.2, 7.1, 0], [0, 6.8, 0], 0xf5b301); m.tri([0, 6.8, 0], [1.2, 7.1, 0], [0, 7.4, 0], 0xf5b301); }
    }
    // arches
    const gate = (d, colr) => { const k = Math.round(d / STEP), nd = N[k], o = at(d, 0), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h); for (const sx of [nd.lo - 0.9, base[k] + 0.9]) { m.box(sx, 3.6, 0, 0.9, 7.2, 0.9, colr); m.box(sx, 0.5, 0, 1.3, 1.0, 1.3, 0xfff3d6); m.cyl(sx, 7.2, 0, 0.7, 0.9, PAL.yellow, 6, 0.1); for (let q = 0; q < 6; q++) m.box(sx, 1.4 + q * 0.95, 0.47, 0.5, 0.18, 0.04, q & 1 ? PAL.yellow : 0xfff3d6, ''); } };
    gate(52, PAL.teal); gate(C.L / U, PAL.red);
    /* ---- the landmarks of Mirchipur (all invented) ---- */
    const sign = (c, A, Bq, Cq, Dq, uv) => { c.shop.quad(A, Bq, Cq, Dq, 0xffffff, true, uv); };
    const frame = (d, x) => { const o = at(d, x), cs = Math.cos(o.h), sn = Math.sin(o.h), ox = o.x, oy = o.y, oz = o.z; return { y: oy, h: o.h, W: (lx, ly, lz) => [ox + lz * cs + lx * sn, oy + ly, oz + lz * sn - lx * cs] }; };   // lx along the road, lz to the right
    // Chandni Talkies: the cinema, with its hand-painted poster
    if (!CU) { const d = LM.cinema, k = Math.round(d / STEP), c = chunkOf(d), F = frame(d, base[k] + 10.5), m = c.prop; m.at(...F.W(0, 0, 0), F.h);
      m.shade(F.y, F.y + 13, 0.72, 1.03); m.box(0, 6, 0, 10, 12, 22, 0xf2c9a0); m.shade();
      m.box(-0.2, 12.4, 0, 10.6, 0.8, 22.6, 0x7a1436, ''); for (const z of [-9, 9]) { m.box(-5.4, 7.5, z, 1.4, 15, 2.2, 0xe85d9f); m.cyl(-5.4, 15, z, 1.2, 1.6, 0xffd23a, 6, 0.2); }
      m.box(-6.2, 3.4, 0, 2.6, 0.3, 13, 0x7a1436, ''); for (const z of [-6, 6]) m.cyl(-7.2, 0.25, z, 0.14, 3.1, 0xffd23a, 5);
      for (const z of [-3.2, 0, 3.2]) m.box(-5.03, 1.6, z, 0.1, 2.9, 2.2, 0x3a2a2e, '');
      sign(c, F.W(-6.5, 4.4, -5.2), F.W(6.5, 4.4, -5.2), F.W(6.5, 10.9, -5.2), F.W(-6.5, 10.9, -5.2), [0, 0, 0.5, 0, 0.5, 0.25, 0, 0.25]);
      sign(c, F.W(-4.5, 11.2, -5.5), F.W(4.5, 11.2, -5.5), F.W(4.5, 14.6, -5.5), F.W(-4.5, 14.6, -5.5), [0.5, 0, 0.75, 0, 0.75, 0.125, 0.5, 0.125]);
      for (let q = 0; q < 5; q++) { const o2 = at(d - 3 + q * 1.4, base[k] + 2.2 + (q & 1) * 0.7); m.at(o2.x, o2.y + 0.25, o2.z, o2.h + 1.57); person(m, 0, 0, 0, SHIRT[rn(SHIRT.length)], PANTS[rn(5)], SKIN[rn(4)], INKC, q === 2); }   // the queue
      if (lit) { const gm = c.glow; gm.at(...F.W(0, 0, 0), F.h); for (let q = -8; q <= 8; q++) { gm.box(-5.75, 11.1, q * 0.8, 0.14, 0.14, 0.14, q & 1 ? 0xffd23a : 0xff7ab0, ''); gm.box(-5.75, 4.3, q * 0.8, 0.14, 0.14, 0.14, q & 1 ? 0xff7ab0 : 0xffd23a, ''); } }
    }
    // Ghanta Ghar: the clock tower at the chowk
    if (!CU) { const d = LM.clock, k = Math.round(d / STEP), c = chunkOf(d), o = at(d, N[k].lo - 7.5), m = c.prop; m.at(o.x, o.y, o.z, o.h);
      m.shade(o.y, o.y + 20, 0.74, 1.04); m.box(0, 1.2, 0, 5.2, 2.4, 5.2, 0xd9c7a8); m.box(0, 8, 0, 3.6, 12, 3.6, 0xe9b08a); m.box(0, 14.6, 0, 4.4, 1.2, 4.4, 0xfff3d6); m.box(0, 17, 0, 3.4, 3.6, 3.4, 0xe9b08a); m.shade();
      m.cyl(0, 18.8, 0, 2.6, 2.6, 0x0a7e8c, 8, 0.3); m.cyl(0, 21.4, 0, 0.12, 2, 0xffd23a, 5); m.cyl(0, 23.2, 0, 0.3, 0.5, 0xffd23a, 6, 0.3);
      for (const [fx, fz, ry] of [[1.72, 0, 0], [-1.72, 0, 3.1416], [0, 1.72, -1.5708], [0, -1.72, 1.5708]]) { m.at(o.x + fx * Math.cos(o.h) - fz * Math.sin(o.h), o.y + 17, o.z + fx * Math.sin(o.h) + fz * Math.cos(o.h), o.h + ry);
        for (let q = 0; q < 10; q++) { const a0 = q / 10 * 6.2832, a1 = (q + 1) / 10 * 6.2832; m.tri([0, 0, 0], [0, Math.sin(a1) * 1.3, Math.cos(a1) * 1.3], [0, Math.sin(a0) * 1.3, Math.cos(a0) * 1.3], 0xfff8e6); }
        m.box(0.02, 0.4, 0, 0.04, 0.9, 0.12, INKC, ''); m.box(0.02, 0.1, 0.3, 0.04, 0.12, 0.7, INKC, ''); for (let q = 0; q < 4; q++) m.box(0.02, Math.sin(q * 1.5708) * 1.1, Math.cos(q * 1.5708) * 1.1, 0.04, 0.16, 0.16, 0xe23d28, ''); }
      for (const sx of [-1, 1]) for (let fl = 0; fl < 3; fl++) { m.at(o.x, o.y, o.z, o.h); m.box(1.82, 4 + fl * 3, sx * 0.9, 0.06, 1.6, 0.8, 0x6b4a2e, ''); }
      if (lit) { const gm = c.glow; gm.at(o.x, o.y, o.z, o.h); gm.box(0, 17, 0, 3.5, 2.4, 3.5, 0x3a2c12, ''); }
    }
    // Swagat Dwar: the old welcome gateway into the gully
    if (!CU) { const d = LM.gate, k = Math.round(d / STEP), nd = N[k], o = at(d, 0), c = chunkOf(d), m = c.prop; m.at(o.x, o.y, o.z, o.h); const lo = nd.lo - 1.3, hi = base[k] + 1.3, mid = (lo + hi) / 2, SA = 0xf2a23a;
      for (const sx of [lo, hi]) { m.shade(o.y, o.y + 9, 0.74, 1.04); m.box(sx, 4, 0, 1.8, 8, 1.8, 0xfff3d6); m.shade(); m.box(sx, 0.6, 0, 2.3, 1.2, 2.3, SA); for (let q = 0; q < 4; q++) m.cyl(sx, 8 + q * 0.9, 0, 1.25 - q * 0.26, 0.9, q & 1 ? 0xfff3d6 : SA, 8, 1.05 - q * 0.26); m.cyl(sx, 11.6, 0, 0.24, 0.5, 0xffd23a, 6, 0.05); m.box(sx, 12.6, 0, 0.05, 1.6, 0.05, INKC, ''); m.tri([sx, 13.4, 0], [sx, 12.8, 0], [sx + 0.9, 13.1, 0], 0xff7a1a); m.tri([sx, 12.8, 0], [sx, 13.4, 0], [sx + 0.9, 13.1, 0], 0xff7a1a); }
      m.box(mid, 8.2, 0, hi - lo + 2.4, 1.3, 1.5, SA, ''); m.box(mid, 9.2, 0, hi - lo + 3.2, 0.7, 2.0, 0xfff3d6, ''); m.cyl(mid, 9.55, 0, 1.5, 1.5, SA, 8, 0.3); m.cyl(mid, 11.05, 0, 0.2, 0.5, 0xffd23a, 6, 0.05);
      for (let xx = lo + 1.2, q = 0; xx < hi - 1; xx += 0.42, q++) { const sag = 7.4 - Math.sin((xx - lo) / (hi - lo) * 3.1416) * 0.5; m.box(xx, sag, 0.78, 0.3, 0.34, 0.1, q & 1 ? 0xff8a1a : 0xffd23a, ''); m.box(xx, sag, -0.78, 0.3, 0.34, 0.1, q & 1 ? 0xff8a1a : 0xffd23a, ''); }   // marigold strings
      const F = frame(d, mid); sign(c, F.W(-0.78, 7.72, -(hi - lo) / 2 + 0.6), F.W(-0.78, 7.72, (hi - lo) / 2 - 0.6), F.W(-0.78, 8.7, (hi - lo) / 2 - 0.6), F.W(-0.78, 8.7, -(hi - lo) / 2 + 0.6), [0.75, 0.125, 1, 0.125, 1, 0.1875, 0.75, 0.1875]);
    }
    // Mirchipur Junction: the station house, and a train standing on the first bridge
    if (!CU) { const d = LM.station, k = Math.round(d / STEP), c = chunkOf(d), F = frame(d, N[k].lo - 10.5), m = c.prop; m.at(...F.W(0, 0, 0), F.h);
      m.shade(F.y, F.y + 8, 0.74, 1.03); m.box(0, 3.5, 0, 9, 7, 26, 0xd8553a); m.shade(); m.box(0, 7.3, 0, 9.6, 0.6, 26.6, 0xfff3d6, '');
      for (let q = -4; q <= 4; q++) { m.box(4.55, 2.6, q * 2.8, 0.1, 3.6, 1.5, q === 0 ? 0x3a2a2e : 0xfff3d6, ''); m.cyl(4.55, 4.4, q * 2.8, 0.75, 0.2, 0xfff3d6, 6, 0.75); }
      m.box(0, 9.4, 0, 3.4, 3.6, 3.4, 0xd8553a); m.cyl(0, 11.2, 0, 2.6, 1.8, 0x5b3a3a, 4, 0.2); m.box(6.2, 3.9, 0, 3.2, 0.2, 26, 0x5b3a3a, ''); for (let q = -3; q <= 3; q++) m.cyl(7.6, 0.25, q * 4, 0.12, 3.6, 0x3a3550, 5);
      sign(c, F.W(-4, 7.8, 4.62), F.W(4, 7.8, 4.62), F.W(4, 11.6, 4.62), F.W(-4, 11.6, 4.62), [0.5, 0.125, 0.75, 0.125, 0.75, 0.25, 0.5, 0.25]);
      for (let q = 0; q < 4; q++) { const o2 = at(d - 5 + q * 3.1, N[k].lo - 2 - (q & 1)); m.at(o2.x, o2.y + 0.25, o2.z, o2.h + q); person(m, 0, 0, 0, q === 1 ? 0xe23d28 : SHIRT[rn(SHIRT.length)], PANTS[rn(5)], SKIN[rn(4)], INKC, false); if (q === 1) m.box(0, 2.0, 0, 0.5, 0.36, 0.7, 0x8a5a3a, ''); }   // a porter carries a trunk on his head
      const bd = C.za[Z.TWOWAY] / U + 3, o3 = at(bd, 0), tm = chunkOf(bd).prop; tm.at(o3.x, o3.y, o3.z, o3.h);
      tm.box(-12.5, 10.3, 0, 7, 3.2, 3.0, 0x2a4a6b); tm.box(-14.5, 12.2, 0, 2.6, 0.8, 2.6, 0x1d1b22); tm.box(-10.4, 10.9, 1.52, 2, 1, 0.04, GLASS, ''); tm.box(-12.5, 9.3, 1.53, 7, 0.4, 0.04, PAL.yellow, '');
      for (let q = 0; q < 3; q++) { const cx = -4 + q * 8.6; tm.box(cx, 10.3, 0, 8, 3.2, 3.0, q & 1 ? 0x2a6fdb : 0xc9482b); tm.box(cx, 12, 0, 8.1, 0.3, 2.6, 0xd9d0bc, ''); for (let w2 = -3; w2 <= 3; w2++) tm.box(cx + w2 * 1.05, 10.8, 1.52, 0.7, 0.9, 0.04, DGLASS, ''); tm.box(cx, 9.5, 1.53, 8, 0.3, 0.04, 0xfff3d6, ''); }
    }
    // the town's water tank, with its name painted on
    if (!CU) { const d = LM.tank, k = Math.round(d / STEP), c = chunkOf(d), o = at(d, base[k] + 17), m = c.prop; m.at(o.x, 0, o.z, o.h);
      for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) m.box(lx, 7, lz, 0.6, 14, 0.6, 0x9a8a80); m.box(0, 5, 0, 5.4, 0.4, 5.4, 0x9a8a80, ''); m.box(0, 10, 0, 5.4, 0.4, 5.4, 0x9a8a80, '');
      m.shade(14, 19.5, 0.74, 1.05); m.cyl(0, 14, 0, 4.6, 5.2, 0xbfe3e0, 10); m.shade(); m.cyl(0, 19.2, 0, 4.8, 1.3, 0x0a7e8c, 10, 0.6); m.cyl(0, 15.6, 0, 4.66, 0.9, 0xe23d28, 10, 4.66);
      const F = { W: (lx, ly, lz) => [o.x + lz * Math.cos(o.h) + lx * Math.sin(o.h), ly, o.z + lz * Math.sin(o.h) - lx * Math.cos(o.h)] }; sign(c, F.W(-3, 16.4, -4.7), F.W(3, 16.4, -4.7), F.W(3, 18.4, -4.7), F.W(-3, 18.4, -4.7), [0.75, 0.1875, 1, 0.1875, 1, 0.25, 0.75, 0.25]);
    }
    // a little shrine by the lake, under a peepal tree, with a flag
    if (!CU) { const d = LM.temple, k = Math.round(d / STEP), c = chunkOf(d), o = at(d, base[k] + 9), m = c.prop; m.at(o.x, o.y, o.z, o.h);
      m.box(0, 0.6, 0, 7, 0.9, 7, 0xe9dcc2); m.shade(o.y, o.y + 9, 0.76, 1.04); m.box(0, 2.6, 0, 4.2, 3.4, 4.2, 0xfff3d6); m.shade(); for (let q = 0; q < 5; q++) m.cyl(0, 4.3 + q * 1.0, 0, 2.5 - q * 0.46, 1.0, q & 1 ? 0xf2a23a : 0xff7a1a, 8, 2.1 - q * 0.46); m.cyl(0, 9.3, 0, 0.26, 0.7, 0xffd23a, 6, 0.05); m.box(0, 10.8, 0, 0.06, 2.4, 0.06, INKC, ''); m.tri([0, 11.9, 0], [0, 11.1, 0], [0, 11.5, 1.3], 0xff7a1a); m.tri([0, 11.1, 0], [0, 11.9, 0], [0, 11.5, 1.3], 0xff7a1a);
      m.box(-2.12, 2.2, 0, 0.06, 2.4, 1.5, 0x3a2a2e, ''); m.box(-2.6, 3.9, 0, 0.5, 0.5, 0.5, 0xffd23a, '');
      m.cyl(-1, 0.25, 6.5, 0.5, 5, 0x6b4a2e, 6, 0.36); m.cyl(-1, 5, 6.5, 3.6, 2.6, 0x3f8f4a, 8, 2.6, 0x4fa35a); m.cyl(-0.6, 7.4, 6.2, 2.6, 2, 0x4fa35a, 7, 0.8, 0x62b56a);
      if (lit) { const gm = c.glow; gm.at(o.x, o.y, o.z, o.h); for (let q = -3; q <= 3; q++) gm.box(-3.3, 1.2, q * 0.9, 0.14, 0.2, 0.14, 0xffb84a, ''); }
    }
    // boats on the lake
    if (!CU) for (let q = 0; q < 4; q++) { const d = C.za[Z.LAKE] / U + 40 + q * 62, k = Math.round(d / STEP), o = at(d, N[k].lo - 12 - (q % 3) * 9), m = chunkOf(d).prop; m.at(o.x, o.y - 0.45, o.z, o.h + q); m.loft([[[-0.1, 0.5, -2.2], [0.1, 0.5, -2.2], [0, 0.1, -2]], [[-0.8, 0.5, 0], [0.8, 0.5, 0], [0, -0.1, 0]], [[-0.1, 0.5, 2.2], [0.1, 0.5, 2.2], [0, 0.1, 2]]], [0xe23d28, 0x2a6fdb, 0xf5b301, 0x3fa34d][q], true, 0x8a5a3a); m.box(0, 0.9, 0.5, 0.3, 0.6, 0.24, 0xfff3d6, ''); m.box(0, 1.3, 0.5, 0.22, 0.22, 0.22, SKIN[q % 4], ''); }
    // a digger at the road works
    { const d = (C.za[Z.WORKS] + C.zb[Z.WORKS]) / 2 / U, k = Math.round(d / STEP), o = at(d, base[k] - 2.4), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h + 0.5);
      m.box(0, 0.45, 0, 2.2, 0.7, 3.6, 0x2c2a33); m.box(0, 1.5, 0.3, 2.0, 1.4, 2.4, PAL.yellow); m.box(0, 2.5, 0.8, 1.6, 1.3, 1.3, PAL.yellow); m.box(0, 2.6, 0.14, 1.3, 0.8, 0.04, GLASS, ''); m.box(0, 2.8, -1.6, 0.4, 0.4, 3.2, PAL.yellow); m.box(0, 1.8, -3.3, 0.36, 2.2, 0.4, PAL.yellow); m.box(0, 0.6, -3.5, 0.9, 0.7, 0.9, 0x3a3550);
      for (let q = 0; q < 3; q++) { const o2 = at(d + 6 + q * 5, base[k] - 1.6 - q); m.at(o2.x, o2.y - 0.06, o2.z, o2.h + q * 2); person(m, 0, 0, 0, 0xff7a1a, 0x3a3550, SKIN[q], PAL.yellow, false); }
    }
    // the mela: strings of bulbs, balloons, a crowd at the finish
    { const d0 = C.L / U;
      for (let q = 0; q < 9; q++) { const d = C.za[Z.MELA] / U + 60 + q * 22, k = Math.round(d / STEP); if (d > d0 + 100) break; const m = chunkOf(d).prop, gm = chunkOf(d).glow, lo = N[k].lo - 2, hi = base[k] + 2;
        for (let xx = lo, i = 0; xx < hi; xx += 0.75, i++) { const sag = 7.2 - Math.sin((xx - lo) / (hi - lo) * 3.1416) * 1.3, pq = pv(d, xx, sag), cc = [0xffd23a, 0xff7ab0, 0x7fe0ff, 0xfff3d6][i % 4]; m.at(pq[0], pq[1], pq[2], 0); m.box(0, 0, 0, 0.2, 0.2, 0.2, cc, ''); if (lit) { gm.at(pq[0], pq[1], pq[2], 0); gm.box(0, 0, 0, 0.34, 0.34, 0.34, dim(cc, 0.6), ''); } }
        for (const sx of [lo, hi]) { const o = at(d, sx); m.at(o.x, o.y, o.z, o.h); m.cyl(0, 0, 0, 0.1, 7.3, 0x8a5a3a, 5); } }
      for (let q = 0; q < 6; q++) { const d = d0 - 60 + q * 21, k = Math.round(d / STEP), sdd = q & 1 ? 1 : -1, o = at(d, sdd < 0 ? N[k].lo - 2.6 : base[k] + 2.6), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h); person(m, 0, 0.25, 0, 0xfff3d6, 0x5b4a3a, SKIN[q % 4], INKC, true); m.box(-0.29, 2.9, 0, 0.02, 1.6, 0.02, INKC, ''); for (let b2 = 0; b2 < 5; b2++) m.cyl(-0.29 + Math.cos(b2 * 1.26) * 0.42, 3.5 + (b2 % 2) * 0.4, Math.sin(b2 * 1.26) * 0.42, 0.26, 0.5, [0xe23d28, 0xf5b301, 0x12a5b5, 0xe85d9f, 0x3fa34d][b2], 6, 0.2); }
      for (let q = 0; q < 26; q++) { const d = d0 - 16 + (q >> 1) * 2.6 + rn(10) / 10, k = Math.round(d / STEP), sdd = q & 1 ? 1 : -1, o = at(d, sdd < 0 ? N[k].lo - 1.5 - rn(12) / 10 : base[k] + 1.5 + rn(12) / 10), m = chunkOf(d).prop; m.at(o.x, o.y + 0.25, o.z, o.h - sdd * 1.57); person(m, 0, 0, 0, SHIRT[rn(SHIRT.length)], PANTS[rn(5)], SKIN[rn(4)], INKC, rn(2) === 0); }
    }
    // finish and start lines painted on the road
    for (const [d, cc] of [[50, 0], [C.L / U, 1]]) { const k = Math.round(d / STEP), nd = N[k], rm = chunkOf(d).road; for (let r = 0; r < (cc ? 3 : 1); r++) for (let xx = nd.lo, i = 0; xx < base[k] - 0.1; xx += 0.8, i++) rm.quad(pv(d + r * 0.8, xx, 0.03), pv(d + r * 0.8, xx + 0.8, 0.03), pv(d + r * 0.8 + 0.8, xx + 0.8, 0.03), pv(d + r * 0.8 + 0.8, xx, 0.03), (i + r) & 1 ? 0x2a1533 : PAL.white, true); }
    // make the meshes
    const root = new THREE.Group();
    matBasicVC = matBasicVC || L.VC;
    ch.forEach((c, i) => {
      const g = new THREE.Group(); const add = (mb, mat) => { if (!mb.size) return; const me = new THREE.Mesh(mb.geo(), mat); me.frustumCulled = false; me.matrixAutoUpdate = false; g.add(me); };
      add(c.road, L.VC); add(c.prop, L.VC); add(c.shop, matShop); add(c.win, matWin); if (lit) add(c.glow, V.matGlow || (V.matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      root.add(g); chunks.push({ g, d0: i * CH * STEP, d1: (i + 1) * CH * STEP });
    });
    // banners on the arches
    const ban = (d, t) => { const k = Math.round(d / STEP), nd = N[k], w = base[k] - nd.lo + 1.8, o = at(d, (nd.lo + base[k]) / 2); const me = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.7), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); me.position.set(o.x, o.y + 6.6, o.z); me.rotation.y = -o.h; root.add(me); return me; };
    ban(52, bannerTex(CU ? C.sp.nm.toUpperCase() + '  ·  START' : 'MIRCHIPUR AUTO STAND', '#0a7e8c', '#fff3d6'));
    ban(C.L / U, bannerTex(CU ? C.sp.nm.toUpperCase() + '  ·  FINISH' : 'MELA GROUND  ·  FINISH', '#fff3d6', '#e23d28', true));
    if (CU) realSigns(C, N, base, root, at, pv);
    // the big wheel
    { const o = at(C.L / U + 85, 34), m = MB(); m.at(0, 0, 0, 0); const R = 13;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832, c0 = Math.cos(a) * R, s0 = Math.sin(a) * R, c1 = Math.cos(b) * R, s1 = Math.sin(b) * R;
        for (const zz of [-0.5, 0.5]) { m.quad([c0, s0, zz], [c1, s1, zz], [c1 * 0.96, s1 * 0.96, zz], [c0 * 0.96, s0 * 0.96, zz], 0xfff3d6); m.quad([c1, s1, zz], [c0, s0, zz], [c0 * 0.96, s0 * 0.96, zz], [c1 * 0.96, s1 * 0.96, zz], 0xfff3d6); }
        m.quad([0, 0, 0], [c0, s0, 0], [c0 + Math.cos(a + 1.57) * 0.25, s0 + Math.sin(a + 1.57) * 0.25, 0], [Math.cos(a + 1.57) * 0.25, Math.sin(a + 1.57) * 0.25, 0], 0xe23d28); m.quad([c0, s0, 0], [0, 0, 0], [Math.cos(a + 1.57) * 0.25, Math.sin(a + 1.57) * 0.25, 0], [c0 + Math.cos(a + 1.57) * 0.25, s0 + Math.sin(a + 1.57) * 0.25, 0], 0xe23d28);
        m.box(c0, s0, 0, 1.5, 1.5, 1.3, [0xe23d28, 0xf5b301, 0x12a5b5, 0xe85d9f][i % 4], '');
      }
      const wheel = new THREE.Mesh(m.geo(), L.VC); wheel.position.set(o.x, o.y + R + 2.5, o.z); wheel.rotation.y = -o.h + 0.5; root.add(wheel); T.wheel = wheel;
      const st = MB(); st.at(o.x, o.y, o.z, o.h - 0.5); st.box(-3, 7.5, 0, 0.6, 15.5, 0.6, 0x3a3550); st.box(3, 7.5, 0, 0.6, 15.5, 0.6, 0x3a3550);
      const sm = new THREE.Mesh(st.geo(), L.VC); root.add(sm);
    }
    // signal lamps
    { const d = C.sig.d / U, k = Math.round(d / STEP), nd = N[k];
      for (const sd of [-1, 1]) { const o = at(d + 0.6, sd < 0 ? nd.lo - 0.8 + 3.6 : nd.hi + 0.8 - 3.6); const set = []; for (let i = 0; i < 3; i++) { const me = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0x333333 })); me.position.set(o.x - Math.sin(o.h) * 0.4, o.y + 6.3 - i * 0.6, o.z + Math.cos(o.h) * 0.4); root.add(me); set.push(me); } T.lamps.push(set); }
    }
    T.root = root; V.scene.add(root); return T;
  }
  /* show the town for this course (built the first time it is wanted) and set its light */
  function useTown(C) {
    V.towns = V.towns || [];
    let T;
    if (C.sp) {   // one town from a real map is kept at a time (slot 3)
      T = V.towns[3];
      if (T && T.cc !== C.cc) { V.scene.remove(T.root); T.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.side === THREE.DoubleSide) { o.material.map.dispose(); o.material.dispose(); } }); T = V.towns[3] = null; }
      if (!T) T = V.towns[3] = buildTown(C);
    } else { T = V.towns[C.kind]; if (!T) T = V.towns[C.kind] = buildTown(C); }
    for (const t of V.towns) if (t) t.root.visible = t === T;
    V.nodes = T.nodes; V.chunks = T.chunks; V.lamps = T.lamps; V.wheel = T.wheel; V.kind = C.kind; V.tkey = C.sp ? 'c' + C.cc : 'k' + C.kind;
    const o = TOD[C.kind]; V.skyT = V.skyT || []; if (!V.skyT[C.kind]) V.skyT[C.kind] = L.sky({}, o.sky);
    V.scene.background = V.skyT[C.kind]; V.scene.fog.color.set(o.fog); V.fogNear = o.near; V.fogFar = o.far; V.scene.fog.near = o.near; V.scene.fog.far = o.far;
    V.li.hemi.color.set(o.hs); V.li.hemi.groundColor.set(o.hg); V.li.hemi.intensity = o.hemi; V.li.sun.color.set(o.sun); V.li.sun.intensity = o.power; V.li.rim.color.set(o.rim); V.li.rim.intensity = o.rimP;
    if (V.sky) { if (V.bow) V.bow.visible = C.kind === 2; V.clouds.material.color.set(o.cloud); V.far.material.color.set(o.haze); V.sun.visible = !!o.sunAt; if (o.sunAt) { V.sun.position.set(o.sunAt[0], o.sunAt[1], o.sunAt[2]); V.sun.scale.set(o.sunS, o.sunS, 1); V.sun.material.color.set(o.sun); } }
  }

  /* ---------- things that change with the seed: pickups, traffic ---------- */
  function buildCourse(C) {
    if (V.dyn) { V.scene.remove(V.dyn); V.dyn.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    const root = new THREE.Group(); V.dyn = root; V.C = C; if (V.tkey !== (C.sp ? 'c' + C.cc : 'k' + C.kind)) useTown(C);
    const dummy = new THREE.Object3D();
    // crates
    const crates = C.ob.filter(o => o.k === G.OB.CRATE); V.crates = crates;
    V.crateM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), V.matCrate, Math.max(1, crates.length)); V.crateM.frustumCulled = false; root.add(V.crateM);
    // chai glasses
    const chai = C.ob.filter(o => o.k === G.OB.CHAI); V.chai = chai; V.chaiSeen = null;
    V.chaiM = new THREE.InstancedMesh(V.geoChai, L.VC, Math.max(1, chai.length)); V.chaiM.frustumCulled = false; root.add(V.chaiM);
    chai.forEach((o, i) => { const q = at(o.d / U, o.x / U); dummy.position.set(q.x, q.y, q.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); V.chaiM.setMatrixAt(i, dummy.matrix); });
    // jinx pots
    const jx = C.ob.filter(o => o.k === G.OB.JINX);
    const jm = new THREE.InstancedMesh(V.geoJinx, L.VC, Math.max(1, jx.length)); jm.frustumCulled = false; root.add(jm);
    jx.forEach((o, i) => { const q = at(o.d / U, o.x / U); dummy.position.set(q.x, q.y, q.z); dummy.rotation.set(0, -q.h, 0); dummy.updateMatrix(); jm.setMatrixAt(i, dummy.matrix); });
    // traffic
    V.traffic = C.tr.map((T, j) => {
      let geo; const K = G.TK;
      if (T.k === K.SC || T.k === K.XS) geo = V.geoSc[j % V.geoSc.length]; else if (T.k === K.CAR) geo = V.geoCar[j % V.geoCar.length]; else if (T.k === K.BUS) geo = V.geoBus; else if (T.k === K.COW) geo = V.geoCow; else geo = V.geoCart;
      const me = new THREE.Mesh(geo, L.VC); me.visible = false; root.add(me); return me;
    });
    V.scene.add(root);
  }

  /* ---------- set-up ---------- */
  function init(canvas) {
    V.ren = L.renderer(canvas, { maxDpr: 2 }); V.ren.shadowMap.enabled = false;
    V.scene = new THREE.Scene();
    L.sky(V.scene, [['#1f8fb8', 0], ['#7fd0d8', 0.45], ['#ffe9c2', 0.62], ['#f6d7a8', 1]], { fog: 0xf3dcb4, near: 110, far: 330 });
    const li = V.li = L.lights(V.scene, { sky: 0xfff6e6, ground: 0xb08a5a, hemi: 1.55, sun: 0xfff1d0, power: 2.3, pos: [-40, 70, 30] }); li.sun.castShadow = false;
    li.rim = new THREE.DirectionalLight(0x9fd0ff, 0.5); li.rim.position.set(50, 30, -40); V.scene.add(li.rim);   // a cool light from the other side so shaded walls keep their colour
    V.ren.toneMapping = THREE.NoToneMapping;   // the palette is painted to be seen as it is
    V.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 420);
    V.C = G.course(G.seedFor(0, 1)); V.kind = -1;
    V.matCrate = new THREE.MeshBasicMaterial({ map: crateTex() });
    { const m = MB(); m.at(0, 0, 0, 0); m.cyl(0, 0.7, 0, 0.3, 0.75, 0xfff8e6, 7, 0.42); m.cyl(0, 0.78, 0, 0.26, 0.56, 0xc9742b, 7, 0.37, 0xd9853a); m.disc(0, 0.04, 0, 0.6, 0.6, 0xffd35a, 8); V.geoChai = m.geo(); }
    { const m = MB(); m.at(0, 0, 0, 0); m.disc(0, 0.03, 0, 0.9, 0.9, 0x7b2bd6, 10); m.cyl(0, 0.05, 0, 0.5, 0.5, 0x1d1b22, 8, 0.62); m.cyl(0, 0.55, 0, 0.62, 0.36, 0x1d1b22, 8, 0.3); m.cyl(0, 0.91, 0, 0.36, 0.1, 0x7b2bd6, 8);
      m.box(-0.2, 0.62, -0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0.2, 0.62, -0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0, 0.36, -0.58, 0.3, 0.1, 0.06, 0xe23d28, ''); m.box(-0.2, 0.62, 0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0.2, 0.62, 0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0, 0.36, 0.58, 0.3, 0.1, 0.06, 0xe23d28, '');
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; m.cyl(Math.cos(a) * 0.3, 1.0, Math.sin(a) * 0.3, 0.05, 0.5 + (i % 2) * 0.2, 0xb26bff, 4, 0.01); } V.geoJinx = m.geo(); }
    V.geoSc = [scooterGeo(0xe23d28, 0xff7a1a, 0xff7a1a, 0xff7a1a), scooterGeo(0x2a6fdb, 0xf5b301, 0, 0xf1ead8, 0x5b4a3a), scooterGeo(0xf1ead8, 0x3fa34d, 0x12a5b5, 0x12a5b5), scooterGeo(0x3a3550, 0xe85d9f, 0, 0xf5b301, 0x2a4a6b), scooterGeo(0xf5b301, 0x2a6fdb, 0xe23d28, 0xe23d28), scooterGeo(0x1f8a70, 0xfff3d6, 0, 0x2c2a33, 0x6b6b70), scooterGeo(0xb23a8a, 0xf1ead8, 0, 0xe23d28, 0x3a3550)];
    V.geoCar = [carGeo(0xf1ead8, 0xf1ead8), carGeo(0x2c2a33, 0xf5b301), carGeo(0x3657c9, 0x3657c9), carGeo(0xb23a3a, 0xb23a3a)]; V.geoBus = busGeo(); V.geoCow = cowGeo(); V.geoCart = cartGeo();
    // racers: the body leans and bounces inside an outer group that follows the road
    const glow = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (let i = 0; i < G.NR; i++) {
      const g = new THREE.Group(), inn = new THREE.Group(), body = new THREE.Mesh(autoGeo(RC[i][0], RC[i][1], RC[i][2]), L.VC); inn.add(body); g.add(inn);
      const flame = new THREE.Group(); { const a = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 7), glow(0xff8a1a, 0.85)), b = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.0, 6), glow(0xfff3a0, 0.95)); a.rotation.x = b.rotation.x = Math.PI / 2; a.position.z = 0.75; b.position.z = 0.5; flame.add(a, b); } flame.position.set(0, 0.5, 1.5); flame.visible = false; inn.add(flame);
      const ring = new THREE.Group(); for (let k = 0; k < 12; k++) { const b = new THREE.Mesh(V.geoBead || (V.geoBead = new THREE.IcosahedronGeometry(0.17, 0)), k & 1 ? (V.matB1 || (V.matB1 = new THREE.MeshBasicMaterial({ color: 0xffa21a }))) : (V.matB2 || (V.matB2 = new THREE.MeshBasicMaterial({ color: 0xffd23a })))); b.position.set(Math.cos(k * 0.5236) * 1.3, Math.sin(k * 1.57) * 0.08, Math.sin(k * 0.5236) * 1.6); ring.add(b); } ring.position.y = 1.05; ring.visible = false; g.add(ring);
      const stars = new THREE.Group(); for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(V.geoStar || (V.geoStar = new THREE.OctahedronGeometry(0.2)), V.matStar || (V.matStar = new THREE.MeshBasicMaterial({ color: 0xffe14a }))); st.position.set(Math.cos(k * 2.09) * 0.7, 0, Math.sin(k * 2.09) * 0.7); stars.add(st); } stars.position.y = 2.5; stars.visible = false; g.add(stars);
      const curse = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xb26bff })); curse.position.y = 2.6; curse.visible = false; g.add(curse);
      V.scene.add(g); V.racers.push({ g, inn, body, flame, ring, stars, curse, x: 0, spin: 0, tag: null, roll: 0, yaw: 0, sq: 0, bob: 0, wr: 0, ws: 0, pv: 0, brk: 0, ex: 0, lean: 0 });
    }
    { const m = MB(); m.at(0, 0, 0, 0); autoParts(m, 0xffffff, 0xffffff, 0xffffff, true); V.ghost = new THREE.Mesh(m.geo(), new THREE.MeshBasicMaterial({ color: 0xc8f4ff, transparent: true, opacity: 0.3, depthWrite: false })); V.ghost.visible = false; V.ghost.renderOrder = 3; V.scene.add(V.ghost); }
    // wheels, tail lamps and soft shadows for everything that moves: one draw each
    V.wheelM = new THREE.InstancedMesh(wheelGeo(), L.VC, G.NR * 3); V.wheelM.frustumCulled = false; V.scene.add(V.wheelM);
    V.lampM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.14, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff }), G.NR * 2); V.lampM.frustumCulled = false; V.scene.add(V.lampM);
    for (let i = 0; i < G.NR * 2; i++) V.lampM.setColorAt(i, col.set(0x8a2018));
    { const t = tex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(20,10,30,.62)'); gr.addColorStop(0.6, 'rgba(20,10,30,.4)'); gr.addColorStop(1, 'rgba(20,10,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
      const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
      V.shadowM = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), G.NR + 128); V.shadowM.frustumCulled = false; V.shadowM.renderOrder = 1; V.scene.add(V.shadowM); }
    // oil slicks
    { const m = MB(); m.at(0, 0, 0, 0); m.disc(0, 0.03, 0, 1.3, 1.1, 0x15131a, 10); m.disc(0.2, 0.04, -0.1, 0.7, 0.5, 0x4a3f7a, 7); m.disc(-0.3, 0.045, 0.25, 0.3, 0.2, 0x3fa3b5, 6); m.disc(0.5, 0.045, 0.3, 0.2, 0.14, 0xe85d9f, 5); const g = m.geo(); for (let i = 0; i < 6; i++) { const me = new THREE.Mesh(g, L.VC); me.visible = false; V.scene.add(me); V.oil.push(me); } }
    // particles: sparks, dust, exhaust, spray, smoke and confetti in one cloud of soft points
    { const n = 420, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 400 } },
        vertexShader: 'attribute vec4 aCol; attribute float aSize; varying vec4 vCol; uniform float uScale; void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(0.1, -mv.z); }',
        fragmentShader: 'varying vec4 vCol; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vCol.rgb, vCol.a * smoothstep(0.5, 0.18, d));\n#include <colorspace_fragment>\n}' });
      V.pts = new THREE.Points(geo, mat); V.pts.frustumCulled = false; V.pts.renderOrder = 4; V.scene.add(V.pts);
      V.pp = Array.from({ length: n }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, r: 1, gg: 1, b: 1, a: 1, s0: 0.3, s1: 0.3 })); V.ppi = 0; }
    buildSky(); if (V.bow) V.bow.visible = V.kind === 2;
    buildCourse(V.C);
    resize();
    return V;
  }
  function tagFor(i, text, colour) {
    const R = V.racers[i]; if (R.tag) { R.g.remove(R.tag); R.tag.material.map.dispose(); R.tag = null; }
    if (!text) return;
    const t = tex(256, 64, (g) => { g.font = '900 34px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.min(244, g.measureText(text).width + 30); g.fillStyle = '#2a1533'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 22); g.fill(); g.fillStyle = colour || '#fff3d6'; g.fillText(text, 128, 34, 220); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(4.2, 1.05, 1); s.position.y = 3.1; s.renderOrder = 5; R.g.add(s); R.tag = s;
  }
  function resize() {
    const c = V.ren.domElement, w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    V.ren.setSize(w, h, false); V.cam.aspect = w / h; V.asp = w / h; V.cam.updateProjectionMatrix();
  }
  /* ---------- particles ---------- */
  const pc = new THREE.Color();
  // k: how many; o: colour, spread (speed), up, g (gravity), life, s0/s1 (size at birth and death, metres), a (opacity), drag, jitter (m)
  function puff(x, y, z, k, o) {
    if (V.lowQ && k > 1) k = Math.ceil(k / 2);
    for (let i = 0; i < k; i++) {
      const p = V.pp[V.ppi++ % V.pp.length], sp = o.spread || 0, j = o.jitter || 0;
      pc.set(Array.isArray(o.c) ? o.c[(Math.random() * o.c.length) | 0] : o.c);
      p.life = p.max = (o.life || 0.5) * (0.7 + Math.random() * 0.6); p.x = x + (Math.random() - 0.5) * j; p.y = y + (Math.random() - 0.5) * j * 0.5; p.z = z + (Math.random() - 0.5) * j;
      p.vx = (Math.random() - 0.5) * sp + (o.vx || 0); p.vy = (o.up || 0) * (0.5 + Math.random()); p.vz = (Math.random() - 0.5) * sp + (o.vz || 0);
      p.g = o.g || 0; p.drag = o.drag || 0; p.r = pc.r; p.gg = pc.g; p.b = pc.b; p.a = o.a == null ? 1 : o.a; p.s0 = o.s0 || 0.3; p.s1 = o.s1 == null ? p.s0 : o.s1;
    }
  }
  const FX = {
    spark: { c: [0xffd35a, 0xfff3a0, 0xff9a1a], spread: 9, up: 5, g: 18, life: 0.45, s0: 0.2, s1: 0.05 },
    dust: { c: [0xf2c27a, 0xffd89a, 0xe8a85a], spread: 2.5, up: 1.6, g: -0.5, life: 0.8, s0: 0.5, s1: 1.6, a: 0.42, drag: 2, jitter: 0.5 },
    exhaust: { c: [0x8d8a90, 0xa5a2a8], spread: 0.6, up: 0.9, life: 0.55, s0: 0.22, s1: 0.8, a: 0.3, drag: 1.5 },
    splash: { c: [0xc7ecf5, 0x7fc4dc, 0xffffff], spread: 6, up: 5.5, g: 15, life: 0.6, s0: 0.3, s1: 0.1, a: 0.85, jitter: 0.8 },
    smoke: { c: [0x8d8a90, 0x77727f, 0xa5a2a8], spread: 2.4, up: 1.4, life: 1.5, s0: 1.2, s1: 3.2, a: 0.6, drag: 1.2, jitter: 1.2 },
    gold: { c: [0xffd23a, 0xfff3a0, 0xff9a1a], spread: 7, up: 4, g: 9, life: 0.6, s0: 0.26, s1: 0.06 },
    chai: { c: [0xffb21a, 0xfff3d6, 0xff7a00], spread: 3, up: 3.5, g: 6, life: 0.45, s0: 0.2, s1: 0.05 },
    jinx: { c: [0xb26bff, 0x7b2bd6, 0xe5ccff], spread: 5, up: 4, g: 3, life: 0.9, s0: 0.3, s1: 0.08 },
    garland: { c: [0xffa21a, 0xffd23a, 0xff6a1a], spread: 8, up: 5, g: 12, life: 0.8, s0: 0.3, s1: 0.2 },
    flame: { c: [0xff5a1a, 0xffd21a, 0xff2e7a, 0xfff3a0], spread: 0.8, up: 0.2, life: 0.3, s0: 0.5, s1: 0.1, a: 0.8 },
    turbo: { c: [0x2ee6ff, 0xc8f7ff, 0xb45cff, 0xff4fd8], spread: 0.8, up: 0.2, life: 0.34, s0: 0.55, s1: 0.1, a: 0.85 },
    spray: { c: [0xdfeef2, 0xb9d6de], spread: 1.6, up: 1.8, g: 4, life: 0.5, s0: 0.3, s1: 0.9, a: 0.3, drag: 1 },
    rain: { c: [0xcfe6f0], spread: 0.4, up: -16, g: 10, life: 0.6, s0: 0.1, s1: 0.1, a: 0.55 },
    confetti: { c: [0xff2e3e, 0xffc400, 0x00c8e6, 0xff4fa3, 0x22d24a, 0x8a4dff, 0xff7a00], spread: 9, up: 7, g: 5, life: 2.6, s0: 0.24, s1: 0.2, drag: 1.4, jitter: 6 },
    crate: { c: [0xffc400, 0xff2e3e, 0x2ee6ff, 0xff4fa3, 0x7dff4a], spread: 7, up: 5, g: 14, life: 0.6, s0: 0.3, s1: 0.12 }
  };
  // something happened to racer i: show it. side: metres to the left (-) or right (+) of the auto
  function fx(S, i, kind, n, side, up) {
    const r = S.r[i], R = V.racers[i], o = at(r.d / U, r.x / U + (side || 0));
    if (kind === 'squash') { R.sq = n || 1; return; }
    if (kind === 'hop') { R.bob = n || 1; return; }
    puff(o.x, o.y + (up == null ? 0.5 : up), o.z, n || 8, FX[kind]);
  }
  function sparkAt(S, i, n, colour, side) { fx(S, i, colour === 0xff9a1a ? 'garland' : 'spark', n, side); }
  function confettiAt(d) { for (const sx of [-4, 0, 4]) { const o = at(d, sx); puff(o.x, o.y + 4, o.z, 26, FX.confetti); } }

  /* ---------- the sky: clouds, a hazy sun, and far-off roofs, all of which follow the camera ---------- */
  function buildSky() {
    const g = new THREE.Group(); V.sky = g; V.scene.add(g);
    const ct = tex(512, 256, (c) => {
      c.clearRect(0, 0, 512, 256);
      const blob = (x, y, r, a) => { const gr = c.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, `rgba(255,252,244,${a})`); gr.addColorStop(1, 'rgba(255,252,244,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
      for (const [cx, cy, sc] of [[130, 70, 1], [380, 60, 0.8], [250, 180, 1.15]]) { for (let k = 0; k < 7; k++) blob(cx + (k - 3) * 30 * sc, cy + Math.sin(k * 1.7) * 9 * sc + (k % 2) * 8, (30 + (k % 3) * 9) * sc, 0.8); c.fillStyle = 'rgba(255,252,244,.5)'; c.fillRect(cx - 100 * sc, cy + 14 * sc, 200 * sc, 6 * sc); }
    });
    const mb = MB(true); mb.at(0, 0, 0, 0);
    const uvs = [[0, 0.5, 0.5, 0.5, 0.5, 1, 0, 1], [0.5, 0.55, 1, 0.55, 1, 1, 0.5, 1], [0.2, 0, 0.8, 0, 0.8, 0.5, 0.2, 0.5]];
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * 6.2832 + (k % 3) * 0.13, R = 360, y = 60 + ((k * 37) % 70), w = 90 + ((k * 53) % 60), h = w * 0.42, cx = Math.cos(a) * R, cz = Math.sin(a) * R, tx = -Math.sin(a), tz = Math.cos(a);
      mb.quad([cx - tx * w / 2, y, cz - tz * w / 2], [cx + tx * w / 2, y, cz + tz * w / 2], [cx + tx * w / 2, y + h, cz + tz * w / 2], [cx - tx * w / 2, y + h, cz - tz * w / 2], 0xffffff, true, uvs[k % 3]);
    }
    const clouds = new THREE.Mesh(mb.geo(), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0.92 })); clouds.frustumCulled = false; clouds.renderOrder = -5; g.add(clouds); V.clouds = clouds;
    // the sun and its haze
    const st = tex(128, 128, (c) => { const gr = c.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.16, 'rgba(255,240,190,.95)'); gr.addColorStop(0.3, 'rgba(255,225,160,.4)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); });
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, fog: false })); sun.scale.set(150, 150, 1); sun.position.set(-150, 150, 300); sun.renderOrder = -6; g.add(sun); V.sun = sun;
    // a ring of far roofs and trees in the haze
    const sk = MB(); sk.at(0, 0, 0, 0); const rn = rnd32(4711), hz = [0xe2c9a4, 0xd9c0a0, 0xe8d2b0, 0xcfc0a8];
    for (let k = 0; k < 64; k++) {
      const a = k / 64 * 6.2832, R = 300 + rn(50), w = 12 + rn(14), h = 8 + rn(22), cx = Math.cos(a) * R, cz = Math.sin(a) * R;
      sk.at(cx, -2, cz, a + 1.5708);
      if (rn(5) === 0) { sk.cyl(0, 0, 0, 1.2, 9 + rn(5), 0xb7a888, 5, 0.8); sk.cyl(0, 9, 0, 6, 7, 0xb5c08a, 6, 2); }
      else { sk.box(0, h / 2, 0, w, h, 10, hz[rn(4)]); if (rn(3) === 0) sk.cyl(rn(5) - 2, h, 0, 1.4, 2.2, 0xbfae92, 6); if (rn(4) === 0) sk.box(0, h + 4, 0, 0.5, 8, 0.5, 0xc9b79a); }
    }
    const far = new THREE.Mesh(sk.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); far.frustumCulled = false; far.renderOrder = -4; g.add(far); V.far = far;
    { const rb = MB(), bands = [0xff3b4e, 0xff9a1a, 0xffe14a, 0x4fe06a, 0x35b8ff, 0x6a5cff, 0xb45cff];
      for (let q = 0; q < 7; q++) { const r0 = 178 - q * 4.2, r1 = r0 - 4.2; for (let i = 0; i < 20; i++) { const a0 = 0.12 + i / 20 * 2.9, a1 = 0.12 + (i + 1) / 20 * 2.9, P2 = (r, an) => [Math.cos(an) * r - 60, Math.sin(an) * r - 28, -335]; rb.quad(P2(r0, a0), P2(r0, a1), P2(r1, a1), P2(r1, a0), bands[q], true); rb.quad(P2(r1, a0), P2(r1, a1), P2(r0, a1), P2(r0, a0), bands[q], true); } }
      const bow = new THREE.Mesh(rb.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); bow.frustumCulled = false; bow.renderOrder = -4.5; bow.visible = false; g.add(bow); V.bow = bow; }
  }
  function setQuality(q) {
    V.q = q; V.lowQ = q === 'low';
    if (V.ren) { V.ren.setPixelRatio(q === 'low' ? 1 : Math.min(2, window.devicePixelRatio || 1)); resize(); }
  }

  /* ---------- a frame ---------- */
  const tA = { d: 0, x: 0, on: 0 }, tB = { d: 0, x: 0, on: 0 }, camP = new THREE.Vector3(), camL = new THREE.Vector3(), dummy = new THREE.Object3D();
  const v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), YA = new THREE.Vector3(0, 1, 0);
  const LAMP = [[-0.52, 0.8, 1.455], [0.52, 0.8, 1.455]], SHB = [null, [1.5, 2.6], [2.6, 4.9], [3.4, 10], [2.6, 1.8], [2.6, 3.0], [1.5, 2.6]];
  function shadow(k, x, y, z, yaw, sx, sz) { dummy.position.set(x, y + 0.05, z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(sx, 1, sz); dummy.updateMatrix(); V.shadowM.setMatrixAt(k, dummy.matrix); }
  /* o: me (racer the camera follows), frac (0..1 past the last tick), dt, shake, orbit (menu camera), ghost {d, x} */
  function frame(S, o) {
    const C = G.courseOf(S); if (C !== V.C) buildCourse(C);
    const dt = o.dt || 0.016, fr = S.ph === 'race' && !o.frozen ? (o.frac || 0) : 0, live = !o.frozen; V.t += dt;
    const me = S.r[o.me], md = (me.d + me.v * fr) / U, far = V.lowQ ? 230 : 340;
    for (const c of V.chunks) c.g.visible = c.d1 > md - 60 && c.d0 < md + far;
    { const ff = V.lowQ ? Math.min(V.fogFar, 240) : V.fogFar; if (V.scene.fog.far !== ff) V.scene.fog.far = ff; }
    // racers
    const k5 = Math.min(1, dt * 9);
    for (let i = 0; i < G.NR; i++) {
      const r = S.r[i], R = V.racers[i], d = (r.d + r.v * fr) / U; let x = r.x / U;
      if (i !== o.me && Math.abs(x - R.x) < 2.5) x = R.x + (x - R.x) * 0.35; R.x = x;
      const q = at(d, x); R.g.position.set(q.x, q.y, q.z);
      const spin = r.st > 0 && r.sk === G.SK.SPIN; R.spin = spin ? R.spin + dt * 14 : 0;
      const wob = r.st > 0 && r.sk === G.SK.HORN ? Math.sin(V.t * 40) * 0.06 : 0;
      // the nose swings into a turn, the body leans out of it, and a bump squashes it for a moment
      R.yaw += (-(r.vx / 330) - R.yaw) * k5; R.lean += ((r.vx / 520) - R.lean) * k5;
      R.g.rotation.set(0, 0, 0); R.g.rotateY(-q.h + R.yaw + R.spin); R.g.rotateX(q.pitch);
      if (R.sq > 0) R.sq = Math.max(0, R.sq - dt * 4); if (R.bob > 0) R.bob = Math.max(0, R.bob - dt * 2.4);
      const sqz = R.sq > 0 ? Math.sin(R.sq * 3.14) * 0.16 : 0, hop = R.bob > 0 ? Math.sin(R.bob * 3.14) * 0.4 : 0, putt = r.v > 20 && live ? Math.sin(V.t * 34 + i) * 0.012 : 0;
      const braking = live && (r.v < R.pv - 3 || (r.v < 2 && S.ph === 'race')); R.pv = r.v; R.brk += ((braking ? 1 : 0) - R.brk) * Math.min(1, dt * 12);
      R.inn.rotation.set(-(R.brk * 0.05) + (r.bn ? 0.04 : 0), 0, -R.lean + wob); R.inn.position.y = hop + putt; R.inn.scale.set(1 + sqz * 0.6, 1 - sqz, 1 + sqz * 0.6);
      R.flame.visible = !!r.bn && !r.fin; if (R.flame.visible) { const sc = 0.8 + Math.random() * 0.5; R.flame.scale.set(1, 1, r.tb > 0 ? sc * 1.5 : sc); R.flame.children[0].material.color.set(r.tb > 0 ? 0x2aa5ff : 0xff8a1a); R.flame.children[1].material.color.set(r.tb > 0 ? 0xc8f7ff : 0xfff3a0); }
      R.ring.visible = r.sh > 0 && (r.sh > 90 || !!((r.sh >> 3) & 1)); if (R.ring.visible) R.ring.rotation.y = V.t * 2.4;
      R.stars.visible = r.st > 0 && r.sk !== G.SK.STALL; if (R.stars.visible) R.stars.rotation.y = V.t * 7;
      R.curse.visible = r.jx > 0; if (R.curse.visible) { R.curse.rotation.y = V.t * 5; R.curse.position.y = 2.6 + Math.sin(V.t * 6) * 0.15; }
      const vis = d > md - 40 && d < md + far - 10 && !(i !== o.me && !o.orbit && d < md - 2.5 && d > md - 12 && Math.abs(x - V.camX) < 1.7);
      R.g.visible = vis; if (R.tag) R.tag.visible = i !== o.me;
      // wheels (turning, the front one steering), tail lamps and the shadow
      R.g.updateMatrix();
      if (live) R.wr += r.v / U * 60 * dt / 0.29;
      R.ws += ((-(r.vx / 160)) - R.ws) * k5;
      q1.setFromRotationMatrix(R.g.matrix);
      for (let w = 0; w < 3; w++) {
        const W = WHEELS[w]; v3.set(W[0], W[1] + hop * 0.5, W[2]).applyMatrix4(R.g.matrix);
        dummy.quaternion.copy(q1); if (w === 0) dummy.quaternion.multiply(q2.setFromAxisAngle(YA, Math.max(-0.5, Math.min(0.5, R.ws))));
        dummy.quaternion.multiply(q2.setFromAxisAngle(XA, -R.wr)); dummy.position.copy(v3); dummy.scale.setScalar(vis ? 1 : 0.001); dummy.updateMatrix(); V.wheelM.setMatrixAt(i * 3 + w, dummy.matrix);
      }
      for (let w = 0; w < 2; w++) {
        const Lp = LAMP[w]; v3.set(Lp[0], Lp[1] + hop, Lp[2]).applyMatrix4(R.g.matrix); dummy.quaternion.copy(q1); dummy.position.copy(v3); dummy.scale.setScalar(vis ? 1 + R.brk * 0.35 : 0.001); dummy.updateMatrix(); V.lampM.setMatrixAt(i * 2 + w, dummy.matrix);
        V.lampM.setColorAt(i * 2 + w, col.setRGB(0.45 + R.brk * 0.55, 0.06 + R.brk * 0.16, 0.05 + R.brk * 0.1));
      }
      dummy.scale.set(1, 1, 1);
      shadow(i, q.x, q.y, q.z, -q.h + R.yaw + R.spin, vis ? 2.3 - hop : 0.001, vis ? 3.9 - hop : 0.001);
      // exhaust, boost trail, dust and spray
      if (live && vis && S.ph === 'race' && d < md + 120) {
        R.ex -= dt;
        if (R.ex <= 0) {
          R.ex = r.bn ? 0.03 : 0.11 + Math.random() * 0.05;
          const b = at(d - 1.7, x + 0.3);
          if (r.bn) puff(b.x, b.y + 0.5, b.z, 1, r.tb > 0 ? FX.turbo : FX.flame);
          else if (r.v > 30 && !r.fin) puff(b.x, b.y + 0.4, b.z, 1, FX.exhaust);
          if (r.sl > 0 && r.v > 80) puff(b.x, b.y + 0.2, b.z, 2, C.wet ? FX.splash : FX.splash);
          else if (C.wet && r.v > 200) puff(b.x, b.y + 0.15, b.z, 1, FX.spray);
          else if (G.zoneAt(C, r.d) >= Z.MELA && r.v > 200 && Math.random() < 0.6) puff(b.x, b.y + 0.15, b.z, 1, FX.dust);
          if (r.sm > 0) { const c2 = at(d + 1.2, x); puff(c2.x, c2.y + 1.5, c2.z, 1, FX.smoke); }
          if (spin) puff(b.x, b.y + 0.2, b.z, 2, FX.dust);
        }
      }
    }
    V.wheelM.instanceMatrix.needsUpdate = true; V.lampM.instanceMatrix.needsUpdate = true; if (V.lampM.instanceColor) V.lampM.instanceColor.needsUpdate = true;
    // the ghost of your best run
    if (V.ghost) { const gh = o.ghost; V.ghost.visible = !!gh; if (gh) { const q = at(gh.d / U, gh.x / U); V.ghost.position.set(q.x, q.y, q.z); V.ghost.rotation.set(0, -q.h, 0); } }
    // traffic
    for (let j = 0; j < C.tr.length; j++) {
      const T = C.tr[j], me2 = V.traffic[j]; G.trafficAt(C, j, S.t, tA);
      let d = tA.d / U, x = tA.x / U;
      if (d < md - 40 || d > md + far - 20 || (T.sp > 0 && tA.d >= C.L + 30 * U)) { me2.visible = false; if (j < 128) shadow(G.NR + j, 0, -99, 0, 0, 0.001, 0.001); continue; }
      if (fr) { G.trafficAt(C, j, S.t + 1, tB); if (Math.abs(tB.d - tA.d) < 4 * U) { d += (tB.d - tA.d) / U * fr; x += (tB.x - tA.x) / U * fr; } }
      const q = at(d, x); me2.visible = true; me2.position.set(q.x, q.y, q.z);
      let yaw = -q.h, sc = 1;
      if (T.k === G.TK.XS) yaw += (T.li & 1) ? Math.PI / 2 : -Math.PI / 2;
      else if (T.sp < 0) { yaw += Math.PI; const span = T.b - T.a, p = (T.d0 - T.sp * S.t) % span; sc = Math.min(1, p / (8 * U), (span - p) / (8 * U)); }
      else if (T.k === G.TK.COW) { G.trafficAt(C, j, S.t + 1, tB); if (tB.x < tA.x) yaw += Math.PI; }
      me2.rotation.set(0, yaw, 0); me2.scale.setScalar(Math.max(0.05, sc));
      if (T.k === G.TK.SC && T.amp) me2.rotation.z = Math.sin((S.t + T.ph) / T.per * 6.283) * 0.14;
      if (j < 128) { const sb = SHB[T.k]; shadow(G.NR + j, q.x, q.y, q.z, yaw, sb[0] * sc, sb[1] * sc); }
    }
    V.shadowM.count = G.NR + Math.min(128, C.tr.length); V.shadowM.instanceMatrix.needsUpdate = true;
    // crates turn and bob; taken chai glasses vanish
    for (let i = 0; i < V.crates.length; i++) {
      const c = V.crates[i], d = c.d / U; if (d < md - 30 || d > md + 320) continue;
      const q = at(d, c.x / U), gone = o.took && o.took.has(c); dummy.position.set(q.x, q.y + 1.0 + Math.sin(V.t * 3 + i) * 0.14, q.z); dummy.rotation.set(0.4, V.t * 1.6 + i, 0.2); dummy.scale.setScalar(gone ? 0.001 : 1); dummy.updateMatrix(); V.crateM.setMatrixAt(i, dummy.matrix);
    }
    V.crateM.instanceMatrix.needsUpdate = true;
    const key = S.ck.join(',');
    if (key !== V.chaiSeen) {
      V.chaiSeen = key;
      V.chai.forEach((c, i) => { const q = at(c.d / U, c.x / U), gone = (S.ck[c.i >> 5] >> (c.i & 31)) & 1; dummy.position.set(q.x, q.y, q.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(gone ? 0.001 : 1); dummy.updateMatrix(); V.chaiM.setMatrixAt(i, dummy.matrix); });
      V.chaiM.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < V.oil.length; i++) { const m = V.oil[i], ol = S.oil[i]; if (!ol) { m.visible = false; continue; } const q = at(ol.d / U, ol.x / U); m.visible = true; m.position.set(q.x, q.y, q.z); m.rotation.y = -q.h; }
    const sg = G.signal(C, S.t), cols = [[0x333333, 0x333333, 0x35e06a], [0x333333, 0xffc233, 0x333333], [0xff3b30, 0x333333, 0x333333]][sg];
    for (const set of V.lamps) set.forEach((m, i) => m.material.color.setHex(cols[i]));
    if (V.wheel) V.wheel.rotation.z = V.t * 0.25;
    // rain falls around the camera on a wet course
    if (C.wet && live && !V.lowQ) for (let k = 0; k < 3; k++) { const q = at(md + 4 + Math.random() * 40, (Math.random() - 0.5) * 22); puff(q.x, q.y + 7 + Math.random() * 4, q.z, 1, FX.rain); }
    // particles
    { const pa = V.pts.geometry.attributes.position, ca = V.pts.geometry.attributes.aCol, sa = V.pts.geometry.attributes.aSize;
      for (let i = 0; i < V.pp.length; i++) {
        const p = V.pp[i];
        if (p.life > 0) {
          if (live) { p.life -= dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
          const t = p.life > 0 ? 1 - p.life / p.max : 1;
          if (p.life <= 0) { p.y = -99; sa.array[i] = 0; } else { sa.array[i] = p.s0 + (p.s1 - p.s0) * t; ca.array[i * 4] = p.r; ca.array[i * 4 + 1] = p.gg; ca.array[i * 4 + 2] = p.b; ca.array[i * 4 + 3] = p.a * (t < 0.75 ? 1 : (1 - t) * 4); }
        }
        pa.array[i * 3] = p.x; pa.array[i * 3 + 1] = p.y; pa.array[i * 3 + 2] = p.z;
      }
      pa.needsUpdate = ca.needsUpdate = sa.needsUpdate = true;
    }
    // camera: sits behind and above, leans a little into turns, widens with speed
    const port = V.asp < 1, boost = me.bn ? 1 : 0, sp = me.v / G.TOP, calm = V.still;
    V.fov += ((port ? 78 : 60) + sp * 6 + boost * (calm ? 3 : 11) - V.fov) * Math.min(1, dt * 5);
    if (Math.abs(V.cam.fov - V.fov) > 0.05) { V.cam.fov = V.fov; V.cam.updateProjectionMatrix(); }
    const mx = me.x / U; V.camX += (mx - V.camX) * Math.min(1, dt * 7);
    if (o.orbit) {
      const a = V.t * 0.12, q = at(md + 6, 0); camP.set(q.x + Math.cos(a) * 15, q.y + 6.5, q.z + Math.sin(a) * 15); camL.set(q.x, q.y + 1, q.z);
    } else {
      const back = (port ? 8.6 : 7.4) - boost * 0.9 + sp * 0.5, q = at(md - back, V.camX * 0.9); camP.set(q.x, q.y + (port ? 3.8 : 3.2), q.z);
      const q2 = at(md + 15, V.camX * 0.55 + me.vx / 320); camL.set(q2.x, q2.y + 1.15, q2.z);
    }
    const sh = calm ? 0 : (o.shake || 0); if (sh > 0) { camP.x += (Math.random() - 0.5) * sh * 0.6; camP.y += (Math.random() - 0.5) * sh * 0.6; }
    V.cam.position.copy(camP); V.cam.lookAt(camL); if (!o.orbit && !calm) V.cam.rotateZ(-Math.max(-0.045, Math.min(0.045, me.vx / 9000)) + (sh > 0 ? (Math.random() - 0.5) * sh * 0.03 : 0));
    V.sky.position.set(camP.x, 0, camP.z);
    V.pts.material.uniforms.uScale.value = V.ren.domElement.height * 0.5 / Math.tan(V.cam.fov * 0.008727);
    V.ren.render(V.scene, V.cam);
  }
  window.GGPV = { V, init, frame, resize, tagFor, sparkAt, fx, confettiAt, at, RC, setQuality, lowQuality() { V.lowQ = true; V.ren.setPixelRatio(1); resize(); } };
})();
