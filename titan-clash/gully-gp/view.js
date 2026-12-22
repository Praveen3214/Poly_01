/* Gully Grand Prix: drawing the town of Mirchipur with three.js. Reads the race; never changes it.
   Everything is built here from boxes, cylinders and painted canvases: no model or picture files. */
(function () {
  'use strict';
  const { THREE } = window.T3, L = window.Look, G = window.GGP, U = G.U, Z = G.Z;
  const STEP = 4;                       // metres between road nodes (two per road piece)
  const PAL = { ink: 0x2a1533, road: 0x54525f, road2: 0x5b5966, stone: 0x77675f, stone2: 0x80706a, conc: 0x8d8a90, conc2: 0x96939a, dust: 0xb89a6e, dust2: 0xc0a377,
    path: 0xd2bd9c, ground: 0xc9a66f, grass: 0x8fae5a, water: 0x2f9fb5, white: 0xf4efe2, yellow: 0xf5b301, red: 0xe23d28, teal: 0x0a7e8c, kerbA: 0x2b2733, kerbB: 0xf1ead8, dirt: 0x8a5a3a };
  const RC = [[0xe23d28, 0xfff3d6], [0x12a5b5, 0xfff3d6], [0xf5b301, 0x2a1533], [0x3fa34d, 0xf5e9c8], [0x7b4fd6, 0xf5e9c8], [0xff7a1a, 0x2a1533], [0xe85d9f, 0xfff3d6], [0xf1ead8, 0x2a6fdb]];   // racer body and roof colours
  const V = { ren: null, scene: null, cam: null, nodes: [], C: null, chunks: [], racers: [], traffic: [], oil: [], t: 0, camX: 0, fov: 62, lowQ: false };
  const col = new THREE.Color();
  function tex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

  /* ---------- a small mesh builder: coloured flat-shaded pieces merged into one mesh ---------- */
  function MB(withUV) {
    const p = [], n = [], c = [], uv = []; let ox = 0, oy = 0, oz = 0, cs = 1, sn = 0;
    const B = {
      at(x, y, z, yaw) { ox = x; oy = y; oz = z; cs = Math.cos(yaw || 0); sn = Math.sin(yaw || 0); return B; },   // yaw is the road heading: local -z points along it
      pt(v) { return [ox + v[0] * cs - v[2] * sn, oy + v[1], oz + v[0] * sn + v[2] * cs]; },
      tri(a, b, d, hex, raw) {
        if (!raw) { a = B.pt(a); b = B.pt(b); d = B.pt(d); }
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        col.set(hex); for (const q of [a, b, d]) { p.push(q[0], q[1], q[2]); n.push(nx, ny, nz); c.push(col.r, col.g, col.b); }
      },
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
  function shopAtlas() {
    return tex(1024, 768, (g) => {
      const bg = ['#e23d28', '#0a7e8c', '#f5b301', '#7b4fd6', '#e85d9f', '#2a6fdb', '#3fa34d', '#ff7a1a', '#b23a8a', '#1f8a70', '#c9482b', '#3657c9'];
      for (let i = 0; i < 12; i++) {
        const x = (i % 4) * 256, y = (i >> 2) * 256; g.save(); g.translate(x, y);
        g.fillStyle = '#efe4cf'; g.fillRect(0, 0, 256, 256);
        // sign board
        g.fillStyle = bg[i]; g.fillRect(6, 8, 244, 70); g.strokeStyle = '#2a1533'; g.lineWidth = 5; g.strokeRect(6, 8, 244, 70);
        g.fillStyle = i === 2 ? '#2a1533' : '#fff8e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const words = SHOPS[i].split(' '); let l1 = SHOPS[i], l2 = ''; if (SHOPS[i].length > 12) { const m = Math.ceil(words.length / 2); l1 = words.slice(0, m).join(' '); l2 = words.slice(m).join(' '); }
        const fit = (t, y2, px) => { g.font = `900 ${px}px Nunito, Arial, sans-serif`; const w = g.measureText(t).width; if (w > 228) g.font = `900 ${Math.floor(px * 228 / w)}px Nunito, Arial, sans-serif`; g.fillText(t, 128, y2); };
        if (l2) { fit(l1, 30, 28); fit(l2, 58, 28); } else fit(l1, 44, 36);
        // shutter or open shop front
        if (i % 3 === 0) { g.fillStyle = '#8f9aa8'; g.fillRect(20, 92, 216, 164); g.strokeStyle = '#6d7785'; g.lineWidth = 3; for (let k = 100; k < 256; k += 12) { g.beginPath(); g.moveTo(20, k); g.lineTo(236, k); g.stroke(); } }
        else {
          g.fillStyle = '#3a2a2e'; g.fillRect(20, 92, 216, 164);
          const cs = ['#f5b301', '#e23d28', '#3fa34d', '#ff7a1a', '#f1ead8', '#12a5b5'];
          for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { g.fillStyle = cs[(k + r * 2 + i) % 6]; g.fillRect(28 + k * 29, 104 + r * 44, 23, 30); }
          g.fillStyle = '#6b4a2e'; g.fillRect(20, 226, 216, 30);
        }
        g.strokeStyle = '#2a1533'; g.lineWidth = 5; g.strokeRect(20, 92, 216, 170);
        g.restore();
      }
    });
  }
  function windowTex() {
    return tex(128, 128, (g) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#e9e2d6'; g.fillRect(0, 118, 128, 10);
      g.fillStyle = '#31506b'; g.fillRect(34, 26, 60, 66); g.fillStyle = '#6fa6c4'; g.fillRect(38, 30, 24, 58);
      g.strokeStyle = '#3a2a2e'; g.lineWidth = 5; g.strokeRect(34, 26, 60, 66); g.beginPath(); g.moveTo(64, 26); g.lineTo(64, 92); g.stroke();
      g.fillStyle = '#b9ad9a'; g.fillRect(26, 92, 76, 8);
    }, true);
  }
  function bannerTex(text, a, b, checks) {
    return tex(1024, 128, (g) => {
      g.fillStyle = a; g.fillRect(0, 0, 1024, 128);
      if (checks) for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff8e6' : '#2a1533'; g.fillRect(i * 16, j ? 112 : 0, 16, 16); }
      g.fillStyle = b; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 70px Nunito, Arial, sans-serif'; g.fillText(text, 512, 66);
    });
  }
  function crateTex() {
    return tex(128, 128, (g) => {
      g.fillStyle = '#f5b301'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#2a1533'; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116);
      g.fillStyle = '#e23d28'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill(); g.lineWidth = 6; g.stroke();
      g.fillStyle = '#fff8e6'; g.font = '900 64px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 64, 68);
    });
  }

  /* ---------- vehicles (front is local -z) ---------- */
  function autoGeo(body, roof) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0.1, 1.0, 1.6, 0x2c2a33);
    m.box(0, 0.62, 0.25, 1.34, 0.62, 2.0, body);                    // tub
    m.box(0, 0.6, -1.0, 0.9, 0.5, 0.7, body);                       // nose
    m.box(0, 0.95, -1.2, 0.5, 0.12, 0.34, 0x2c2a33);                // mudguard
    m.box(0, 1.25, -0.62, 1.2, 0.66, 0.06, 0x9fd8e8);               // windscreen
    m.box(0, 1.72, 0.2, 1.42, 0.16, 2.2, roof);                     // roof
    m.box(0, 1.25, 1.22, 1.3, 0.8, 0.08, roof);                     // back panel
    for (const sx of [-0.63, 0.63]) { m.box(sx, 1.25, -0.6, 0.07, 0.8, 0.07, 0x2c2a33); m.box(sx, 1.25, 0.5, 0.07, 0.8, 0.07, 0x2c2a33); }
    m.box(0, 1.0, 0.75, 1.1, 0.34, 0.5, 0x6b4a2e);                  // seat
    m.box(-0.22, 1.12, -0.2, 0.36, 0.5, 0.3, 0xc9a66f); m.box(-0.22, 1.5, -0.2, 0.26, 0.24, 0.26, 0x8a5a3a);   // driver
    m.box(0, 0.75, -1.37, 0.24, 0.2, 0.06, 0xfff3a0);               // headlamp
    m.box(0, 0.5, 1.27, 0.5, 0.2, 0.04, 0xfff8e6); m.box(-0.5, 0.62, 1.27, 0.16, 0.12, 0.04, 0xff4a3a); m.box(0.5, 0.62, 1.27, 0.16, 0.12, 0.04, 0xff4a3a);
    m.box(0, 0.36, 1.2, 1.3, 0.12, 0.2, 0x2c2a33);
    m.wheel(0, 0.27, -1.15, 0.27, 0.07, 0x1d1b22); m.wheel(-0.66, 0.27, 0.9, 0.27, 0.08, 0x1d1b22); m.wheel(0.66, 0.27, 0.9, 0.27, 0.08, 0x1d1b22);
    return m.geo();
  }
  function scooterGeo(body, shirt, box) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0, 0.55, 1.0, 0x2c2a33);
    m.box(0, 0.5, 0.15, 0.36, 0.34, 1.0, body); m.box(0, 0.75, -0.5, 0.3, 0.7, 0.14, body); m.box(0, 1.1, -0.52, 0.6, 0.06, 0.06, 0x2c2a33);
    m.wheel(0, 0.22, -0.62, 0.22, 0.05, 0x1d1b22); m.wheel(0, 0.22, 0.62, 0.22, 0.05, 0x1d1b22);
    m.box(0, 1.05, 0.12, 0.42, 0.56, 0.3, shirt); m.box(0, 1.47, 0.1, 0.28, 0.26, 0.28, 0x2c2a33); m.box(0, 0.72, 0.1, 0.4, 0.16, 0.44, 0x3a3550);
    if (box) m.box(0, 1.0, 0.62, 0.5, 0.5, 0.46, box);
    m.box(0, 0.6, 0.67, 0.14, 0.1, 0.04, 0xff4a3a);
    return m.geo();
  }
  function carGeo(body, top) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0, 1.25, 2.4, 0x2c2a33);
    m.box(0, 0.62, 0, 1.7, 0.6, 4.0, body); m.box(0, 1.16, 0.15, 1.5, 0.5, 2.1, top); m.box(0, 1.16, 0.15, 1.52, 0.34, 1.9, 0x31506b);
    m.box(0, 1.16, 0.15, 1.3, 0.36, 2.12, 0x31506b);
    for (const sx of [-0.8, 0.8]) for (const sz of [-1.3, 1.3]) m.wheel(sx, 0.3, sz, 0.3, 0.1, 0x1d1b22);
    m.box(-0.6, 0.7, 2.01, 0.3, 0.14, 0.04, 0xff4a3a); m.box(0.6, 0.7, 2.01, 0.3, 0.14, 0.04, 0xff4a3a); m.box(-0.6, 0.7, -2.01, 0.3, 0.16, 0.04, 0xfff3a0); m.box(0.6, 0.7, -2.01, 0.3, 0.16, 0.04, 0xfff3a0);
    return m.geo();
  }
  function busGeo() {
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0, 1.6, 4.9, 0x2c2a33);
    m.box(0, 1.0, 0, 2.5, 1.2, 9.0, 0xc9482b); m.box(0, 2.15, 0, 2.5, 1.1, 9.0, 0xf1ead8); m.box(0, 2.76, 0, 2.3, 0.14, 8.6, 0xd9d0bc);
    m.box(0, 2.1, 0, 2.54, 0.7, 8.0, 0x31506b); for (let k = -3; k <= 3; k++) m.box(0, 2.1, k * 1.15, 2.56, 0.74, 0.12, 0xf1ead8);
    m.box(0, 2.1, -4.48, 2.2, 0.8, 0.06, 0x9fd8e8); m.box(0, 2.1, 4.48, 2.0, 0.6, 0.06, 0x31506b);
    m.box(0, 1.25, 4.5, 1.6, 0.3, 0.05, 0xf5b301);
    for (const sx of [-1.15, 1.15]) for (const sz of [-3, 3]) m.wheel(sx, 0.45, sz, 0.45, 0.14, 0x1d1b22);
    m.box(-0.9, 0.8, 4.51, 0.3, 0.2, 0.04, 0xff4a3a); m.box(0.9, 0.8, 4.51, 0.3, 0.2, 0.04, 0xff4a3a);
    return m.geo();
  }
  function cowGeo() {   // stands across the road: its length runs along local x
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0, 1.1, 0.6, 0x2c2a33);
    m.box(0, 1.0, 0, 1.5, 0.7, 0.62, 0xf4efe2); m.box(0.3, 1.1, 0.1, 0.5, 0.4, 0.5, 0x6b4a2e); m.box(-0.45, 1.2, -0.15, 0.36, 0.3, 0.4, 0x6b4a2e);
    m.box(0.95, 1.3, 0, 0.5, 0.42, 0.4, 0xf4efe2); m.box(1.22, 1.18, 0, 0.16, 0.2, 0.3, 0xe8a9a0);
    m.box(0.92, 1.58, 0.2, 0.08, 0.2, 0.08, 0xc9c0ae); m.box(0.92, 1.58, -0.2, 0.08, 0.2, 0.08, 0xc9c0ae);
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.2, 0.2]) m.box(sx, 0.33, sz, 0.16, 0.66, 0.16, 0xf4efe2);
    m.box(-0.8, 0.9, 0, 0.06, 0.5, 0.06, 0xc9c0ae); m.box(0.2, 1.42, 0, 0.3, 0.16, 0.3, 0xf4efe2);
    return m.geo();
  }
  function cartGeo() {
    const m = MB(); m.at(0, 0, 0, 0);
    m.disc(0, 0.03, 0, 1.1, 1.3, 0x2c2a33);
    m.box(0, 0.75, 0, 1.5, 0.14, 1.9, 0x8a5a3a);
    for (const sx of [-0.7, 0.7]) for (const sz of [-0.6, 0.6]) m.wheel(sx, 0.34, sz, 0.34, 0.05, 0x3a2a2e);
    const cs = [0xf5b301, 0xe23d28, 0x3fa34d, 0xff7a1a]; for (let i = 0; i < 4; i++) m.cyl(-0.4 + (i % 2) * 0.8, 0.82, -0.45 + (i >> 1) * 0.9, 0.36, 0.34, cs[i], 6, 0.12);
    m.cyl(0, 0.8, 0, 0.04, 1.6, 0x3a2a2e, 5); m.cyl(0, 2.3, 0, 1.3, 0.3, 0xe85d9f, 8, 0.05);
    return m.geo();
  }

  /* ---------- the town ---------- */
  function rnd32(s) { let x = s | 0 || 1; return n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x |= 0; return (x >>> 0) % n; }; }
  function buildTown(C) {
    const N = V.nodes, rn = rnd32(90210), CH = 40;   // nodes per chunk
    const nch = Math.ceil((N.length - 1) / CH);
    const shopT = shopAtlas(), winT = windowTex();
    const matShop = L.Toon({ map: shopT }), matWin = L.Toon({ map: winT, vertexColors: true });
    const ch = []; for (let i = 0; i < nch; i++) ch.push({ road: MB(), prop: MB(), shop: MB(true), win: MB(true) });
    const chunkOf = d => ch[Math.max(0, Math.min(nch - 1, Math.floor(d / STEP / CH)))];
    // the road surface, paint, kerbs, footpaths and ground
    const base = N.map((nd, k) => { const d = k * STEP; return -G.wallLo(C, d * U) / U; });   // the left wall is never moved, so it gives the full half width
    for (let k = 0; k < N.length - 1; k++) {
      const m = ch[Math.floor(k / CH)].road, a = N[k], b = N[k + 1], d0 = k * STEP, d1 = d0 + STEP, z = a.zn, band = (k >> 1) & 1;
      const rc = z === Z.GULLY ? (band ? PAL.stone : PAL.stone2) : z === Z.FLY || z === Z.WORKS ? (band ? PAL.conc : PAL.conc2) : z >= Z.MELA ? (band ? PAL.dust : PAL.dust2) : (band ? PAL.road : PAL.road2);
      const q = (x0, x1, y, hex, x0b, x1b) => m.quad(pv(d0, x0, y), pv(d0, x1, y), pv(d1, x1b == null ? x1 : x1b, y), pv(d1, x0b == null ? x0 : x0b, y), hex, true);
      q(a.lo, a.hi, 0, rc, b.lo, b.hi);
      const fa = base[k], fb = base[k + 1], elev = z === Z.FLY || z === Z.WORKS;
      if (a.hi < fa - 0.3 || b.hi < fb - 0.3) q(a.hi, fa, -0.06, PAL.dirt, b.hi, fb);        // the dug-up half at the road works
      // paint
      if (!(k & 1) && z !== Z.OUT) {
        const mid = (a.lo + a.hi) / 2, midb = (b.lo + b.hi) / 2;
        if (z === Z.TWOWAY) { q(-0.22, -0.1, 0.02, PAL.yellow); q(0.1, 0.22, 0.02, PAL.yellow); }
        else if (a.hi > fa - 0.3) q(mid - 0.09, mid + 0.09, 0.02, PAL.white, midb - 0.09, midb + 0.09);
        if (z !== Z.GULLY && a.hi > fa - 0.3) for (const s of [-0.5, 0.5]) q(fa * s - 0.07, fa * s + 0.07, 0.02, 0xd8d2c4, fb * s - 0.07, fb * s + 0.07);
      } else if (z === Z.TWOWAY) { q(-0.22, -0.1, 0.02, PAL.yellow); q(0.1, 0.22, 0.02, PAL.yellow); }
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
          const lake = z === Z.LAKE && sd < 0, pc = z >= Z.MELA ? PAL.dust2 : PAL.path;
          const f = [pv(d0, X(e0, 0.4), 0.25), pv(d0, X(e0, lake ? 2.2 : 3.6), 0.25), pv(d1, X(e1, lake ? 2.2 : 3.6), 0.25), pv(d1, X(e1, 0.4), 0.25)];
          if (sd > 0) m.quad(f[0], f[1], f[2], f[3], pc, true); else m.quad(f[3], f[2], f[1], f[0], pc, true);
          if (lake) {   // a low wall, then water
            const w = [pv(d0, X(e0, 2.2), 0.25), pv(d0, X(e0, 2.2), 0.9), pv(d1, X(e1, 2.2), 0.9), pv(d1, X(e1, 2.2), 0.25)]; m.quad(w[3], w[2], w[1], w[0], (k & 1) ? 0xf1ead8 : 0xe2d8c0, true); m.quad(w[0], w[1], w[2], w[3], (k & 1) ? 0xf1ead8 : 0xe2d8c0, true);
            const t1 = [pv(d0, X(e0, 2.2), 0.9), pv(d0, X(e0, 2.6), 0.9), pv(d1, X(e1, 2.6), 0.9), pv(d1, X(e1, 2.2), 0.9)]; m.quad(t1[3], t1[2], t1[1], t1[0], 0xd9d0bc, true);
          }
        }
        // ground beyond
        const gy = elev ? -a.y : 0, gyb = elev ? -b.y : 0, far = 150, lake = z === Z.LAKE && sd < 0, gc = lake ? PAL.water : z >= Z.MELA ? PAL.grass : PAL.ground, start = elev ? 0.35 : lake ? 2.6 : 3.6;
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
    const tints = [0xf6e3c8, 0xf5cfa8, 0xbfe3e0, 0xf7d6dc, 0xd9e8b9, 0xffe9a8, 0xcfd8f2, 0xf2c1a0, 0xe7dcc7];
    for (const sd of [-1, 1]) {
      let d = -24;
      while (d < C.n * 8 + 10) {
        const w = 7 + rn(6), dc = d + w / 2, k = Math.max(0, Math.min(N.length - 1, Math.round(dc / STEP))), nd = N[k], z = nd.zn; d += w + (rn(5) === 0 ? 2 + rn(4) : 0.3);
        if (dc < 0) continue;
        if (z === Z.LAKE && sd < 0) continue;
        if (Math.abs(dc - C.sig.d / U) < 12) continue;                 // the cross street
        if (z === Z.OUT && dc > C.L / U + 30 && sd > 0) continue;       // the fair ground
        const elev = z === Z.FLY || z === Z.WORKS, edge = sd < 0 ? nd.lo : base[k];
        const off = (elev ? 9 + rn(8) : 3.9) + 4, depth = 8, floors = z === Z.GULLY ? 3 + rn(3) : elev ? 2 + rn(5) : 1 + rn(4), hgt = 3.6 + floors * 3.2;
        const o = at(dc, edge * 1 + sd * off), y0 = elev ? 0 : o.y, yaw = o.h;
        const c = chunkOf(dc), tint = tints[rn(tints.length)];
        // local frame at the building: x along the road, z across it (towards the road is -sd)
        const cs = Math.cos(yaw), sn = Math.sin(yaw), W = (lx, ly, lz) => [o.x + lz * cs + lx * sn, y0 + ly, o.z + lz * sn - lx * cs];   // lx along the road, lz to the right
        const f = -sd * depth / 2, bk = sd * depth / 2, a = -w / 2, b = w / 2;
        const front = (y1, y2, mb, hex, uvs) => { const q = sd < 0 ? [W(a, y1, f), W(b, y1, f), W(b, y2, f), W(a, y2, f)] : [W(b, y1, f), W(a, y1, f), W(a, y2, f), W(b, y2, f)]; mb.quad(q[0], q[1], q[2], q[3], hex, true, uvs); };
        const si = rn(12), u0 = (si % 4) / 4, v0 = 1 - ((si >> 2) + 1) / 3;
        front(0, 3.6, c.shop, 0xffffff, [u0, v0, u0 + 0.25, v0, u0 + 0.25, v0 + 1 / 3, u0, v0 + 1 / 3]);
        const cols = Math.max(2, Math.round(w / 3));
        front(3.6, hgt, c.win, tint, [0, 0, cols, 0, cols, floors, 0, floors]);
        // sides, back and roof in plain colour
        const side = (lx, flip) => { const q = [W(lx, 0, f), W(lx, 0, bk), W(lx, hgt, bk), W(lx, hgt, f)]; c.prop.quad(q[3], q[2], q[1], q[0], tint, true); c.prop.quad(q[0], q[1], q[2], q[3], tint, true); };
        side(a, sd > 0); side(b, sd < 0);
        const rf = [W(a, hgt, f), W(b, hgt, f), W(b, hgt, bk), W(a, hgt, bk)]; c.prop.quad(rf[0], rf[1], rf[2], rf[3], 0xb9ad9a, true); c.prop.quad(rf[3], rf[2], rf[1], rf[0], 0xb9ad9a, true);
        // parapet, water tank, awning
        c.prop.at(o.x, y0, o.z, yaw);
        if (rn(2)) c.prop.cyl((rn(5) - 2) * 0.8, hgt, (rn(3) - 1) * 1.5, 0.8, 1.3, 0x2c2a33, 7);
        if (!elev && rn(3)) { const ac = [0xe23d28, 0x0a7e8c, 0xf5b301, 0xe85d9f, 0x3fa34d][rn(5)]; c.prop.box(-sd * (depth / 2 + 0.7), 3.3, 0, 1.5, 0.12, w * 0.9, ac, ''); c.prop.box(-sd * (depth / 2 + 1.4), 3.14, 0, 0.1, 0.3, w * 0.9, 0xfff3d6, ''); }
      }
    }
    // street furniture
    const prop = (d, x) => { const o = at(d, x), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h); return m; };
    for (let k = 4; k < N.length - 4; k += 8) {
      const d = k * STEP, nd = N[k], z = nd.zn, sd = (k >> 3) & 1 ? 1 : -1, edge = sd < 0 ? nd.lo : base[k], elev = z === Z.FLY || z === Z.WORKS;
      // lamp post
      { const m = prop(d, edge + sd * (elev ? 0.2 : 1.2)); const y = elev ? 1 : 0.25; m.cyl(0, y, 0, 0.09, 6.2, 0x3a3550, 5); m.box(-sd * 0.9, y + 6.2, 0, 1.9, 0.1, 0.12, 0x3a3550, ''); m.box(-sd * 1.7, y + 6.08, 0, 0.5, 0.14, 0.3, 0xfff3a0, ''); }
      if (elev) continue;
      const od = d + 16, oe = -sd, e2 = oe < 0 ? N[k + 4].lo : base[k + 4];
      if (z === Z.LAKE && oe < 0) { const m = prop(od, e2 - 1.4); m.cyl(0, 0.25, 0, 0.16, 6.5, 0x8a6a4a, 5, 0.1); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; m.tri([0, 7, 0], [Math.cos(a) * 2.6, 6.1, Math.sin(a) * 2.6], [Math.cos(a + 0.5) * 2.4, 6.3, Math.sin(a + 0.5) * 2.4], 0x3f8f4a); m.tri([0, 7, 0], [Math.cos(a + 0.5) * 2.4, 6.3, Math.sin(a + 0.5) * 2.4], [Math.cos(a) * 2.6, 6.1, Math.sin(a) * 2.6], 0x2f7a3c); } }
      else if (z === Z.BAZAAR || z === Z.START || z === Z.TWOWAY || z === Z.LAKE) {   // a gulmohar tree: green with flame-red flowers
        const m = prop(od, e2 + oe * 2.6); m.cyl(0, 0.25, 0, 0.22, 4.6, 0x6b4a2e, 6, 0.14); m.cyl(0, 4.6, 0, 1.5, 1.0, 0x3f8f4a, 7, 2.3, 0x4fa35a); m.cyl(0.2, 5.6, 0.1, 2.1, 1.1, 0xff5a2a, 7, 1.0, 0xff7a3a); m.cyl(-0.3, 6.6, -0.1, 1.1, 0.8, 0x4fa35a, 6, 0.2);
      }
      if ((z === Z.BAZAAR || z === Z.MELA) && rn(3) < 2) {   // a stall on the footpath
        const m = prop(d + 8, edge + sd * 2.2), cc = [0xe23d28, 0x12a5b5, 0xf5b301, 0xe85d9f][rn(4)];
        m.box(0, 0.75, 0, 1.4, 1.0, 2.2, 0x8a5a3a); m.box(0, 2.5, 0, 2.0, 0.12, 2.8, cc, ''); m.box(0, 2.5, 0, 2.04, 0.14, 0.7, 0xfff3d6, '');
        for (const zz of [-1.2, 1.2]) m.cyl(-sd * 0.8, 0.25, zz, 0.05, 2.25, 0x3a3550, 4);
        for (let i = 0; i < 3; i++) m.cyl(0, 1.25, -0.7 + i * 0.7, 0.3, 0.3, [0xf5b301, 0x3fa34d, 0xff7a1a][(i + rn(3)) % 3], 6, 0.1);
      }
      // bunting across the road
      if ((z === Z.BAZAAR || z === Z.MELA || z === Z.GULLY || z === Z.OUT) && (k >> 3) % 2 === 0) {
        const m = chunkOf(d).prop, lo = nd.lo - 1.5, hi = base[k] + 1.5, cs2 = [0xe23d28, 0xf5b301, 0x12a5b5, 0xe85d9f, 0x3fa34d, 0xff7a1a];
        for (let xx = lo, i = 0; xx < hi - 0.8; xx += 0.9, i++) { const sag = 6.4 - Math.sin((xx - lo) / (hi - lo) * 3.1416) * 1.1, a = pv(d, xx, sag), b = pv(d, xx + 0.8, sag), c2 = pv(d, xx + 0.4, sag - 0.7); m.tri(a, b, c2, cs2[i % 6], true); m.tri(b, a, c2, cs2[i % 6], true); }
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
    const arch = (d, colr) => { const k = Math.round(d / STEP), nd = N[k], o = at(d, 0), m = chunkOf(d).prop; m.at(o.x, o.y, o.z, o.h); for (const sx of [nd.lo - 0.9, base[k] + 0.9]) { m.box(sx, 3.6, 0, 0.9, 7.2, 0.9, colr); m.cyl(sx, 7.2, 0, 0.7, 0.9, PAL.yellow, 6, 0.1); } };
    arch(52, PAL.teal); arch(C.L / U, PAL.red);
    // finish and start lines painted on the road
    for (const [d, cc] of [[50, 0], [C.L / U, 1]]) { const k = Math.round(d / STEP), nd = N[k], rm = chunkOf(d).road; for (let r = 0; r < (cc ? 3 : 1); r++) for (let xx = nd.lo, i = 0; xx < base[k] - 0.1; xx += 0.8, i++) rm.quad(pv(d + r * 0.8, xx, 0.03), pv(d + r * 0.8, xx + 0.8, 0.03), pv(d + r * 0.8 + 0.8, xx + 0.8, 0.03), pv(d + r * 0.8 + 0.8, xx, 0.03), (i + r) & 1 ? 0x2a1533 : PAL.white, true); }
    // make the meshes
    const root = new THREE.Group();
    matBasicVC = matBasicVC || L.VC;
    ch.forEach((c, i) => {
      const g = new THREE.Group(); const add = (mb, mat) => { if (!mb.size) return; const me = new THREE.Mesh(mb.geo(), mat); me.frustumCulled = false; me.matrixAutoUpdate = false; g.add(me); };
      add(c.road, L.VC); add(c.prop, L.VC); add(c.shop, matShop); add(c.win, matWin);
      root.add(g); V.chunks.push({ g, d0: i * CH * STEP, d1: (i + 1) * CH * STEP });
    });
    // banners on the arches
    const ban = (d, t) => { const k = Math.round(d / STEP), nd = N[k], w = base[k] - nd.lo + 1.8, o = at(d, (nd.lo + base[k]) / 2); const me = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.7), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); me.position.set(o.x, o.y + 6.6, o.z); me.rotation.y = -o.h; root.add(me); return me; };
    ban(52, bannerTex('MIRCHIPUR AUTO STAND', '#0a7e8c', '#fff3d6'));
    ban(C.L / U, bannerTex('MELA GROUND  ·  FINISH', '#fff3d6', '#e23d28', true));
    // the big wheel
    { const o = at(C.L / U + 85, 34), m = MB(); m.at(0, 0, 0, 0); const R = 13;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832, c0 = Math.cos(a) * R, s0 = Math.sin(a) * R, c1 = Math.cos(b) * R, s1 = Math.sin(b) * R;
        for (const zz of [-0.5, 0.5]) { m.quad([c0, s0, zz], [c1, s1, zz], [c1 * 0.96, s1 * 0.96, zz], [c0 * 0.96, s0 * 0.96, zz], 0xfff3d6); m.quad([c1, s1, zz], [c0, s0, zz], [c0 * 0.96, s0 * 0.96, zz], [c1 * 0.96, s1 * 0.96, zz], 0xfff3d6); }
        m.quad([0, 0, 0], [c0, s0, 0], [c0 + Math.cos(a + 1.57) * 0.25, s0 + Math.sin(a + 1.57) * 0.25, 0], [Math.cos(a + 1.57) * 0.25, Math.sin(a + 1.57) * 0.25, 0], 0xe23d28); m.quad([c0, s0, 0], [0, 0, 0], [Math.cos(a + 1.57) * 0.25, Math.sin(a + 1.57) * 0.25, 0], [c0 + Math.cos(a + 1.57) * 0.25, s0 + Math.sin(a + 1.57) * 0.25, 0], 0xe23d28);
        m.box(c0, s0, 0, 1.5, 1.5, 1.3, [0xe23d28, 0xf5b301, 0x12a5b5, 0xe85d9f][i % 4], '');
      }
      const wheel = new THREE.Mesh(m.geo(), L.VC); wheel.position.set(o.x, o.y + R + 2.5, o.z); wheel.rotation.y = -o.h + 0.5; root.add(wheel); V.wheel = wheel;
      const st = MB(); st.at(o.x, o.y, o.z, o.h - 0.5); st.box(-3, 7.5, 0, 0.6, 15.5, 0.6, 0x3a3550); st.box(3, 7.5, 0, 0.6, 15.5, 0.6, 0x3a3550);
      const sm = new THREE.Mesh(st.geo(), L.VC); root.add(sm);
    }
    // signal lamps
    V.lamps = [];
    { const d = C.sig.d / U, k = Math.round(d / STEP), nd = N[k];
      for (const sd of [-1, 1]) { const o = at(d + 0.6, sd < 0 ? nd.lo - 0.8 + 3.6 : nd.hi + 0.8 - 3.6); const set = []; for (let i = 0; i < 3; i++) { const me = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0x333333 })); me.position.set(o.x - Math.sin(o.h) * 0.4, o.y + 6.3 - i * 0.6, o.z + Math.cos(o.h) * 0.4); root.add(me); set.push(me); } V.lamps.push(set); }
    }
    V.scene.add(root); V.town = root;
  }

  /* ---------- things that change with the seed: pickups, traffic ---------- */
  function buildCourse(C) {
    if (V.dyn) { V.scene.remove(V.dyn); V.dyn.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    const root = new THREE.Group(); V.dyn = root; V.C = C;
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
      if (T.k === K.SC || T.k === K.XS) geo = V.geoSc[j % V.geoSc.length]; else if (T.k === K.CAR) geo = V.geoCar[j % 2]; else if (T.k === K.BUS) geo = V.geoBus; else if (T.k === K.COW) geo = V.geoCow; else geo = V.geoCart;
      const me = new THREE.Mesh(geo, L.VC); me.visible = false; root.add(me); return me;
    });
    V.scene.add(root);
  }

  /* ---------- set-up ---------- */
  function init(canvas) {
    V.ren = L.renderer(canvas, { maxDpr: 2 }); V.ren.shadowMap.enabled = false;
    V.scene = new THREE.Scene();
    L.sky(V.scene, [['#1f8fb8', 0], ['#7fd0d8', 0.45], ['#ffe9c2', 0.62], ['#f6d7a8', 1]], { fog: 0xf3dcb4, near: 110, far: 330 });
    const li = L.lights(V.scene, { sky: 0xfff6e6, ground: 0xb08a5a, hemi: 1.55, sun: 0xfff1d0, power: 2.3, pos: [-40, 70, 30] }); li.sun.castShadow = false;
    V.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 420);
    V.C = G.course(1); V.nodes = makeNodes(V.C);
    V.matCrate = new THREE.MeshBasicMaterial({ map: crateTex() });
    { const m = MB(); m.at(0, 0, 0, 0); m.cyl(0, 0.7, 0, 0.3, 0.75, 0xfff8e6, 7, 0.42); m.cyl(0, 0.78, 0, 0.26, 0.56, 0xc9742b, 7, 0.37, 0xd9853a); m.disc(0, 0.04, 0, 0.6, 0.6, 0xffd35a, 8); V.geoChai = m.geo(); }
    { const m = MB(); m.at(0, 0, 0, 0); m.disc(0, 0.03, 0, 0.9, 0.9, 0x7b2bd6, 10); m.cyl(0, 0.05, 0, 0.5, 0.5, 0x1d1b22, 8, 0.62); m.cyl(0, 0.55, 0, 0.62, 0.36, 0x1d1b22, 8, 0.3); m.cyl(0, 0.91, 0, 0.36, 0.1, 0x7b2bd6, 8);
      m.box(-0.2, 0.62, -0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0.2, 0.62, -0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0, 0.36, -0.58, 0.3, 0.1, 0.06, 0xe23d28, ''); m.box(-0.2, 0.62, 0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0.2, 0.62, 0.6, 0.18, 0.18, 0.06, 0xfff8e6, ''); m.box(0, 0.36, 0.58, 0.3, 0.1, 0.06, 0xe23d28, '');
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; m.cyl(Math.cos(a) * 0.3, 1.0, Math.sin(a) * 0.3, 0.05, 0.5 + (i % 2) * 0.2, 0xb26bff, 4, 0.01); } V.geoJinx = m.geo(); }
    V.geoSc = [scooterGeo(0xe23d28, 0xf1ead8, 0xff7a1a), scooterGeo(0x2a6fdb, 0xf5b301), scooterGeo(0xf1ead8, 0x3fa34d, 0x12a5b5), scooterGeo(0x3a3550, 0xe85d9f), scooterGeo(0xf5b301, 0x2a6fdb, 0xe23d28)];
    V.geoCar = [carGeo(0xf1ead8, 0xf1ead8), carGeo(0x2c2a33, 0xf5b301)]; V.geoBus = busGeo(); V.geoCow = cowGeo(); V.geoCart = cartGeo();
    buildTown(V.C);
    // racers
    for (let i = 0; i < G.NR; i++) {
      const g = new THREE.Group(), body = new THREE.Mesh(autoGeo(RC[i][0], RC[i][1]), L.VC); g.add(body);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.6, 7), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.9 })); flame.rotation.x = Math.PI / 2; flame.position.set(0, 0.55, 2.0); flame.visible = false; g.add(flame);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 6, 18), new THREE.MeshBasicMaterial({ color: 0xff9a1a })); ring.rotation.x = Math.PI / 2; ring.position.y = 1.0; ring.visible = false; g.add(ring);
      const stars = new THREE.Group(); for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xffe14a })); s.position.set(Math.cos(k * 2.09) * 0.7, 0, Math.sin(k * 2.09) * 0.7); stars.add(s); } stars.position.y = 2.4; stars.visible = false; g.add(stars);
      const curse = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xb26bff })); curse.position.y = 2.5; curse.visible = false; g.add(curse);
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), new THREE.MeshBasicMaterial({ color: 0x8d8a90, transparent: true, opacity: 0.8 })); puff.position.set(0, 1.4, -1.6); puff.visible = false; g.add(puff);
      V.scene.add(g); V.racers.push({ g, body, flame, ring, stars, curse, puff, x: 0, spin: 0, tag: null });
    }
    // oil slicks
    { const m = MB(); m.at(0, 0, 0, 0); m.disc(0, 0.03, 0, 1.3, 1.1, 0x15131a, 10); m.disc(0.2, 0.04, -0.1, 0.6, 0.4, 0x4a3f7a, 7); const g = m.geo(); for (let i = 0; i < 6; i++) { const me = new THREE.Mesh(g, L.VC); me.visible = false; V.scene.add(me); V.oil.push(me); } }
    // sparks
    { const n = 60, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); V.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd35a, size: 0.28, transparent: true, depthWrite: false })); V.sparks.frustumCulled = false; V.scene.add(V.sparks); V.sp = Array.from({ length: n }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 })); V.spi = 0; }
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
  function spark(x, y, z, n, colour) { for (let i = 0; i < n; i++) { const p = V.sp[V.spi++ % V.sp.length]; p.life = 0.35 + Math.random() * 0.3; p.x = x; p.y = y; p.z = z; p.vx = (Math.random() - 0.5) * 8; p.vy = 2 + Math.random() * 5; p.vz = (Math.random() - 0.5) * 8; } if (colour) V.sparks.material.color.set(colour); }
  function sparkAt(S, i, n, colour, side) { const r = S.r[i], o = at(r.d / U, r.x / U + (side || 0)); spark(o.x, o.y + 0.5, o.z, n, colour); }

  /* ---------- a frame ---------- */
  const tA = { d: 0, x: 0, on: 0 }, tB = { d: 0, x: 0, on: 0 }, camP = new THREE.Vector3(), camL = new THREE.Vector3(), dummy = new THREE.Object3D();
  /* o: me (racer the camera follows), frac (0..1 past the last tick), dt, shake, orbit (menu camera) */
  function frame(S, o) {
    const C = G.course(S.seed); if (C !== V.C) buildCourse(C);
    const dt = o.dt || 0.016, fr = S.ph === 'race' && !o.frozen ? (o.frac || 0) : 0; V.t += dt;
    const me = S.r[o.me], md = (me.d + me.v * fr) / U;
    // chunks near the camera
    for (const c of V.chunks) c.g.visible = c.d1 > md - 60 && c.d0 < md + 340;
    // racers
    for (let i = 0; i < G.NR; i++) {
      const r = S.r[i], R = V.racers[i], d = (r.d + r.v * fr) / U; let x = r.x / U;
      if (i !== o.me && Math.abs(x - R.x) < 2.5) x = R.x + (x - R.x) * 0.35; R.x = x;
      const q = at(d, x); R.g.position.set(q.x, q.y, q.z);
      const spin = r.st > 0 && r.sk === G.SK.SPIN; R.spin = spin ? R.spin + dt * 14 : 0;
      const wob = r.st > 0 && r.sk === G.SK.HORN ? Math.sin(V.t * 40) * 0.06 : 0;
      R.g.rotation.set(0, 0, 0); R.g.rotateY(-q.h - (r.vx / 420) + R.spin); R.g.rotateX(q.pitch); R.g.rotateZ(-(r.vx / 900) + wob);
      R.flame.visible = !!r.bn && !r.fin; if (R.flame.visible) { const s = 0.8 + Math.random() * 0.5; R.flame.scale.set(1, r.tb > 0 ? s * 1.5 : s, 1); R.flame.material.color.set(r.tb > 0 ? 0x5ad1ff : 0xffb020); }
      R.ring.visible = r.sh > 0 && (r.sh > 90 || (r.sh >> 3) & 1); if (R.ring.visible) R.ring.rotation.z = V.t * 3;
      R.stars.visible = r.st > 0 && r.sk !== G.SK.STALL; if (R.stars.visible) R.stars.rotation.y = V.t * 7;
      R.curse.visible = r.jx > 0; if (R.curse.visible) { R.curse.rotation.y = V.t * 5; R.curse.position.y = 2.5 + Math.sin(V.t * 6) * 0.15; }
      R.puff.visible = r.sm > 0; if (R.puff.visible) { R.puff.rotation.y = V.t * 2; R.puff.scale.setScalar(0.8 + Math.sin(V.t * 5) * 0.15); }
      R.g.visible = d > md - 40 && d < md + 330 && !(i !== o.me && !o.orbit && d < md - 2.5 && d > md - 12 && Math.abs(x - V.camX) < 1.7);
      if (R.tag) R.tag.visible = i !== o.me;
    }
    // traffic
    const tt = S.t + fr;
    for (let j = 0; j < C.tr.length; j++) {
      const T = C.tr[j], me2 = V.traffic[j]; G.trafficAt(C, j, S.t, tA);
      let d = tA.d / U, x = tA.x / U;
      if (d < md - 40 || d > md + 320 || (T.sp > 0 && tA.d >= C.L + 30 * U)) { me2.visible = false; continue; }
      if (fr) { G.trafficAt(C, j, S.t + 1, tB); if (Math.abs(tB.d - tA.d) < 4 * U) { d += (tB.d - tA.d) / U * fr; x += (tB.x - tA.x) / U * fr; } }
      const q = at(d, x); me2.visible = true; me2.position.set(q.x, q.y, q.z);
      let yaw = -q.h, sc = 1;
      if (T.k === G.TK.XS) yaw += (T.li & 1) ? Math.PI / 2 : -Math.PI / 2;
      else if (T.sp < 0) { yaw += Math.PI; const span = T.b - T.a, p = (T.d0 - T.sp * S.t) % span; sc = Math.min(1, p / (8 * U), (span - p) / (8 * U)); }
      else if (T.k === G.TK.COW) { G.trafficAt(C, j, S.t + 1, tB); if (tB.x < tA.x) yaw += Math.PI; }
      me2.rotation.set(0, yaw, 0); me2.scale.setScalar(Math.max(0.05, sc));
      if (T.k === G.TK.SC && T.amp) me2.rotation.z = Math.sin((S.t + T.ph) / T.per * 6.283) * 0.12;
    }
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
    // signal lamps
    const sg = G.signal(C, S.t), cols = [[0x333333, 0x333333, 0x35e06a], [0x333333, 0xffc233, 0x333333], [0xff3b30, 0x333333, 0x333333]][sg];
    for (const set of V.lamps) set.forEach((m, i) => m.material.color.setHex(cols[i]));
    if (V.wheel) V.wheel.rotation.z = V.t * 0.25;
    // sparks
    { const a = V.sparks.geometry.attributes.position; for (let i = 0; i < V.sp.length; i++) { const p = V.sp[i]; if (p.life > 0) { p.life -= dt; p.vy -= 16 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.life <= 0) p.y = -99; } a.setXYZ(i, p.x, p.y, p.z); } a.needsUpdate = true; }
    // camera
    const port = V.asp < 1, boost = me.bn ? 1 : 0, sp = me.v / G.TOP;
    V.fov += ((port ? 78 : 60) + sp * 6 + boost * 12 - V.fov) * Math.min(1, dt * 5);
    if (Math.abs(V.cam.fov - V.fov) > 0.05) { V.cam.fov = V.fov; V.cam.updateProjectionMatrix(); }
    const mx = me.x / U; V.camX += (mx - V.camX) * Math.min(1, dt * 7);
    if (o.orbit) {
      const a = V.t * 0.12, q = at(md + 6, 0); camP.set(q.x + Math.cos(a) * 15, q.y + 6.5, q.z + Math.sin(a) * 15); camL.set(q.x, q.y + 1, q.z);
    } else {
      const back = (port ? 8.6 : 7.2) - boost * 0.8, q = at(md - back, V.camX * 0.9); camP.set(q.x, q.y + (port ? 3.7 : 3.1), q.z);
      const q2 = at(md + 14, V.camX * 0.55 + me.vx / 300); camL.set(q2.x, q2.y + 1.1, q2.z);
    }
    const sh = o.shake || 0; if (sh > 0) { camP.x += (Math.random() - 0.5) * sh; camP.y += (Math.random() - 0.5) * sh; }
    V.cam.position.copy(camP); V.cam.lookAt(camL); if (!o.orbit) V.cam.rotateZ(-(me.vx / 2600) + (sh > 0 ? (Math.random() - 0.5) * sh * 0.05 : 0));
    V.ren.render(V.scene, V.cam);
  }
  window.GGPV = { V, init, frame, resize, tagFor, sparkAt, at, RC, lowQuality() { V.lowQ = true; V.ren.setPixelRatio(1); resize(); } };
})();
