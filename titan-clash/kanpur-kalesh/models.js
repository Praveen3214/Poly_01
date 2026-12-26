/* Kanpur Kalesh: things built from boxes, cylinders and skins of points. No model or picture files.
   The mesh builder and the auto-rickshaw, car, cow and hand-cart are adapted from Gully Grand Prix (same site). */
(function () {
  'use strict';
  const { THREE } = window.T3;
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
  const plate = (m, x, y, z, w) => { m.box(x, y, z, w, w * 0.34, 0.025, 0xfff8e6, ''); m.box(x, y, z + (z > 0 ? 0.014 : -0.014), w * 0.7, w * 0.07, 0.01, 0x2c2a33, ''); };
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
    m.box(0, 0.42, 2.08, 1.5, 0.12, 0.06, INKC, ''); m.box(0, 0.42, -2.08, 1.5, 0.12, 0.06, INKC, ''); plate(m, 0, 0.64, 2.09, 0.46); plate(m, 0, 0.5, -2.1, 0.46);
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


  /* ---------- more vehicles (all face along local -z, like the auto) ---------- */
  function scooterGeo(body, seat) {
    const m = MB(); m.at(0, 0, 0, 0);
    const sec = (z, w, yb, yt) => [[-w, yb, z], [-w, yt, z], [w, yt, z], [w, yb, z]];
    const fl = [sec(-0.3, 0.17, 0.3, 0.44), sec(0.18, 0.2, 0.3, 0.64), sec(0.86, 0.2, 0.44, 0.76), sec(1.0, 0.12, 0.52, 0.7)];
    m.loft(fl, body, true); m.cap(fl[3], body, true);
    m.loft([sec(-0.52, 0.2, 0.36, 0.62), sec(-0.44, 0.2, 0.34, 1.0), sec(-0.32, 0.18, 0.3, 1.02)], body, true);
    m.box(0, 0.44, -0.7, 0.15, 0.12, 0.4, body); m.box(0, 0.98, -0.53, 0.2, 0.15, 0.05, 0xfff3a0, '');
    m.box(0, 1.1, -0.4, 0.64, 0.05, 0.06, INKC, ''); for (const sx of [-0.34, 0.34]) m.box(sx, 1.22, -0.42, 0.1, 0.1, 0.03, 0x8f8a99, '');
    m.box(0, 0.81, 0.46, 0.32, 0.1, 0.64, seat || 0x3a3550);
    m.wheel(0, 0.22, -0.68, 0.22, 0.05, TYRE); m.wheel(0, 0.22, 0.7, 0.22, 0.05, TYRE);
    m.box(0, 0.66, 1.01, 0.14, 0.07, 0.03, 0xff4a3a, ''); plate(m, 0, 0.55, 1.02, 0.24); m.cyl(0, 0.9, -0.56, 0.11, 0.06, 0xfff3a0, 8); for (const sx of [-0.3, 0.3]) m.box(sx, 1.12, -0.36, 0.14, 0.07, 0.07, 0x2c2a33); m.box(0, 0.7, -0.5, 0.36, 0.5, 0.04, body);
    return m.geo();
  }
  function cycleGeo(frame) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.wheel(0, 0.34, -0.56, 0.34, 0.025, TYRE); m.wheel(0, 0.34, 0.56, 0.34, 0.025, TYRE);
    m.box(0, 0.62, 0, 0.05, 0.05, 0.9, frame); m.box(0, 0.5, 0.24, 0.05, 0.4, 0.05, frame); m.box(0, 0.72, -0.46, 0.05, 0.56, 0.05, frame);
    m.box(0, 1.0, -0.44, 0.5, 0.04, 0.04, INKC); m.box(0, 0.86, 0.26, 0.16, 0.06, 0.26, 0x5b3a22); m.box(0, 0.7, 0.62, 0.3, 0.04, 0.34, 0x8f8a99);
    m.box(0, 0.86, -0.66, 0.26, 0.2, 0.2, 0xc98d3a);
    return m.geo();
  }
  function tempoGeo(body, bed) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.box(0, 1.05, -1.25, 1.5, 1.3, 1.1, body); m.box(0, 1.3, -1.81, 1.3, 0.55, 0.02, DGLASS, ''); m.box(0, 0.62, -1.82, 1.2, 0.16, 0.03, 0xfff3d6, '');
    for (const sx of [-0.5, 0.5]) m.box(sx, 0.62, -1.83, 0.2, 0.14, 0.03, 0xfff3a0, '');
    for (const sx of [-0.76, 0.76]) m.box(sx, 1.3, -1.25, 0.02, 0.5, 0.7, DGLASS, '');
    m.box(0, 0.62, 0.55, 1.56, 0.22, 2.5, dim(body, 0.7)); for (const sx of [-0.76, 0.76]) m.box(sx, 0.98, 0.55, 0.06, 0.5, 2.5, bed); m.box(0, 0.98, 1.78, 1.56, 0.5, 0.06, bed);
    m.box(-0.3, 1.0, 0.2, 0.7, 0.5, 0.8, 0xc9a26a); m.box(0.34, 0.95, 0.9, 0.6, 0.42, 0.9, 0xb98a4f); m.box(-0.3, 1.36, 0.9, 0.6, 0.3, 0.6, 0xd9b47a);
    for (const [x, z] of [[-0.7, -1.2], [0.7, -1.2], [-0.7, 1.1], [0.7, 1.1]]) m.wheel(x, 0.32, z, 0.32, 0.1, TYRE);
    for (const sx of [-0.55, 0.55]) m.box(sx, 0.7, 1.82, 0.22, 0.12, 0.02, 0xff4a3a, ''); plate(m, 0, 0.7, 1.83, 0.5); plate(m, 0, 0.44, -1.84, 0.5);
    return m.geo();
  }
  function jeepGeo(body, trim, lamps) {
    const m = MB(); m.at(0, 0, 0, 0);
    m.box(0, 0.78, 0, 1.6, 0.6, 3.3, body); m.box(0, 1.1, -1.2, 1.5, 0.12, 0.9, body); m.box(0, 0.7, -1.67, 1.3, 0.3, 0.04, INKC, '');
    for (const sx of [-0.55, 0.55]) m.box(sx, 0.82, -1.68, 0.24, 0.24, 0.04, 0xfff3a0, '');
    m.box(0, 1.5, -0.62, 1.5, 0.7, 0.05, GLASS); for (const sx of [-0.76, 0.76]) { m.box(sx, 1.55, 0.3, 0.06, 0.9, 0.06, INKC); m.box(sx, 1.55, 1.5, 0.06, 0.9, 0.06, INKC); }
    m.box(0, 2.02, 0.45, 1.62, 0.07, 2.3, trim); m.box(0, 1.1, 0.2, 1.3, 0.12, 0.5, 0x3a3550); m.box(0, 1.1, 1.1, 1.3, 0.12, 0.6, 0x3a3550);
    m.box(0, 0.82, 1.66, 1.6, 0.08, 0.03, trim, ''); m.box(0, 1.0, 1.75, 0.5, 0.5, 0.18, TYRE); for (const sx of [-0.66, 0.66]) m.box(sx, 0.94, 1.67, 0.18, 0.14, 0.03, 0xff4a3a, ''); plate(m, 0.5, 0.62, 1.67, 0.44); plate(m, 0, 0.56, -1.7, 0.44);
    if (lamps) { m.box(-0.3, 2.14, 0.1, 0.5, 0.16, 0.24, 0xff2a2a); m.box(0.3, 2.14, 0.1, 0.5, 0.16, 0.24, 0x2a6fff); }
    for (const [x, z] of [[-0.78, -1.1], [0.78, -1.1], [-0.78, 1.1], [0.78, 1.1]]) m.wheel(x, 0.36, z, 0.36, 0.12, TYRE);
    return m.geo();
  }
  /* head at +x, like the cow */
  function dogGeo(c, c2) { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.42, 0, 0.7, 0.26, 0.24, c); m.box(0.42, 0.56, 0, 0.26, 0.24, 0.22, c); m.box(0.58, 0.5, 0, 0.14, 0.1, 0.12, c2); for (const sz of [-0.07, 0.07]) m.box(0.42, 0.72, sz, 0.06, 0.1, 0.05, c2); m.box(-0.42, 0.56, 0, 0.2, 0.06, 0.06, c2); for (const [x, z] of [[-0.26, -0.08], [-0.26, 0.08], [0.26, -0.08], [0.26, 0.08]]) m.box(x, 0.15, z, 0.07, 0.3, 0.07, c2); return m.geo(); }
  function goatGeo() { const m = MB(); m.at(0, 0, 0, 0); const W = 0xf7f2e6, G2 = 0x8a8176; m.box(0, 0.56, 0, 0.8, 0.36, 0.3, W); m.box(0.46, 0.8, 0, 0.26, 0.26, 0.22, W); m.box(0.62, 0.72, 0, 0.14, 0.1, 0.12, 0xe8b8a8); m.box(0.5, 0.62, 0, 0.05, 0.16, 0.05, W); for (const sz of [-0.08, 0.08]) m.box(0.42, 1.0, sz, 0.05, 0.18, 0.04, G2); m.box(-0.44, 0.74, 0, 0.1, 0.1, 0.06, W); for (const [x, z] of [[-0.3, -0.1], [-0.3, 0.1], [0.3, -0.1], [0.3, 0.1]]) m.box(x, 0.2, z, 0.07, 0.4, 0.07, G2); m.box(0, 0.76, 0, 0.3, 0.05, 0.32, 0xe23d28); return m.geo(); }

  /* ---------- things that stand in the street. The front faces local -z ---------- */
  const FRUIT = [0xff9a1a, 0xe23d28, 0xffd23a, 0x6fd04a, 0xb23a8a, 0xff7a9a];
  const PROP = {
    stall(k) { const m = MB(); m.at(0, 0, 0, 0); const A = [0xe23d28, 0x12a5b5, 0xf5b301, 0x7b4fd6][k & 3], B = 0xfff3d6;
      m.box(0, 0.5, 0, 1.7, 0.9, 1.0, 0x9a6a3a); m.box(0, 0.97, 0, 1.8, 0.06, 1.1, 0xc9a26a);
      for (let i = 0; i < 6; i++) { const x = -0.6 + (i % 3) * 0.6, z = -0.25 + ((i / 3) | 0) * 0.5; m.cyl(x, 1.0, z, 0.24, 0.2, FRUIT[(i + k) % 6], 6, 0.12); }
      for (const sx of [-0.85, 0.85]) for (const sz of [-0.5, 0.5]) m.box(sx, 1.1, sz, 0.05, 2.2, 0.05, 0x5b3a22);
      for (let i = 0; i < 4; i++) { const x0 = -0.95 + i * 0.475, c = i & 1 ? B : A; m.quad([x0, 1.95, -0.85], [x0 + 0.475, 1.95, -0.85], [x0 + 0.475, 2.3, 0.6], [x0, 2.3, 0.6], c); m.quad([x0, 2.3, 0.6], [x0 + 0.475, 2.3, 0.6], [x0 + 0.475, 1.95, -0.85], [x0, 1.95, -0.85], dim(c, 0.7)); }
      return m.geo(); },
    crate() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.3, 0, 0.7, 0.6, 0.7, 0xc9a26a); m.box(0, 0.3, 0, 0.74, 0.1, 0.74, 0x9a6a3a); m.box(0.1, 0.85, 0.05, 0.6, 0.5, 0.6, 0xd9b47a); m.box(0.1, 0.85, 0.05, 0.64, 0.08, 0.64, 0x9a6a3a); return m.geo(); },
    matka() { const m = MB(); m.at(0, 0, 0, 0); for (const [x, z, s] of [[0, 0, 1], [0.42, 0.2, 0.8], [-0.3, 0.34, 0.7]]) { m.cyl(x, 0, z, 0.16 * s, 0.26 * s, 0xb5522d, 7, 0.3 * s); m.cyl(x, 0.26 * s, z, 0.3 * s, 0.22 * s, 0xc9642f, 7, 0.14 * s, 0x2c2a33); } return m.geo(); },
    cone() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.03, 0, 0.42, 0.06, 0.42, 0x2c2a33); m.cyl(0, 0.06, 0, 0.17, 0.62, 0xff6a1a, 7, 0.04); m.cyl(0, 0.3, 0, 0.125, 0.12, 0xfff8e6, 7, 0.1); return m.geo(); },
    cutout() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.06, 0.2, 0.9, 0.12, 0.6, 0x5b3a22); m.box(0, 1.05, 0, 0.8, 1.5, 0.05, 0x7b4fd6, ''); m.box(0, 1.98, 0, 0.5, 0.5, 0.05, 0xe0a877, ''); m.box(0, 2.28, 0, 0.56, 0.14, 0.06, 0xf5b301, ''); m.box(0, 1.9, -0.04, 0.34, 0.07, 0.02, 0x2c2a33, ''); m.box(0, 1.3, -0.04, 0.6, 0.3, 0.02, 0xf5b301, ''); m.box(0.5, 1.5, 0, 0.3, 0.12, 0.05, 0x7b4fd6, ''); m.box(0.66, 1.72, 0, 0.12, 0.4, 0.05, 0xe0a877, ''); return m.geo(); },
    bench() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.45, 0, 1.6, 0.08, 0.5, 0x2f9a6a); m.box(0, 0.8, 0.24, 1.6, 0.4, 0.06, 0x2f9a6a); for (const sx of [-0.7, 0.7]) m.box(sx, 0.22, 0, 0.08, 0.44, 0.5, 0x3a3550); return m.geo(); },
    bin() { const m = MB(); m.at(0, 0, 0, 0); m.cyl(0, 0, 0, 0.3, 0.8, 0x2a8a5a, 8, 0.36, 0x1d1b22); m.cyl(0, 0.34, 0, 0.345, 0.12, 0xf5b301, 8, 0.35); return m.geo(); },
    charpai() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.45, 0, 1.0, 0.08, 1.9, 0xd9c08a); for (const sx of [-0.45, 0.45]) for (const sz of [-0.9, 0.9]) m.box(sx, 0.24, sz, 0.08, 0.5, 0.08, 0x7a4a2a); m.box(0, 0.54, -0.7, 0.6, 0.12, 0.34, 0xe23d28); return m.geo(); },
    sign() { const m = MB(); m.at(0, 0, 0, 0); m.box(-0.35, 0.5, 0, 0.05, 1.0, 0.05, 0x5b3a22); m.box(0.35, 0.5, 0, 0.05, 1.0, 0.05, 0x5b3a22); m.box(0, 0.8, 0, 0.9, 0.6, 0.05, 0xf5b301, ''); m.box(0, 0.8, -0.03, 0.74, 0.44, 0.02, 0xe23d28, ''); m.box(0, 0.8, -0.045, 0.5, 0.1, 0.02, 0xfff8e6, ''); return m.geo(); },
    ramp() { const m = MB(); m.at(0, 0, 0, 0); const A = 0xf5b301, B = 0x2c2a33;            // climbs along local +x (the way a jump goes)
      for (let i = 0; i < 4; i++) { const z0 = -1.6 + i * 0.8, c = i & 1 ? B : A; m.quad([-2.2, 0.02, z0 + 0.8], [1.6, 1.25, z0 + 0.8], [1.6, 1.25, z0], [-2.2, 0.02, z0], c); }
      m.quad([-2.2, 0, 1.6], [1.6, 0, 1.6], [1.6, 1.25, 1.6], [-2.2, 0.02, 1.6], 0x9a6a3a); m.quad([1.6, 0, -1.6], [-2.2, 0, -1.6], [-2.2, 0.02, -1.6], [1.6, 1.25, -1.6], 0x9a6a3a); m.quad([1.6, 0, 1.6], [1.6, 0, -1.6], [1.6, 1.25, -1.6], [1.6, 1.25, 1.6], 0x7a4a2a);
      return m.geo(); },
    samosa() { const m = MB(); m.at(0, 0, 0, 0); const a = [0, 0.62, 0], b = [-0.4, 0, 0.22], c = [0.4, 0, 0.22], d = [0, 0, -0.34], G1 = 0xffc21a, G2 = 0xe89a10; m.tri(a, b, c, G1); m.tri(a, c, d, G2); m.tri(a, d, b, 0xffd95a); m.tri(b, d, c, G2); return m.geo(); },
    vendor() { const m = MB(); m.at(0, 0, 0, 0); m.box(0, 0.55, 0, 1.5, 0.8, 0.9, 0x12a5b5); m.box(0, 0.98, 0, 1.6, 0.06, 1.0, 0xfff3d6); for (const sx of [-0.6, 0.6]) m.wheel(sx, 0.3, 0.3, 0.3, 0.05, TYRE);
      for (let i = 0; i < 5; i++) { const x = -0.5 + i * 0.25; m.tri([x, 1.24, -0.1], [x - 0.12, 1.02, 0], [x + 0.12, 1.02, 0], 0xffb21a); m.tri([x, 1.24, -0.1], [x + 0.12, 1.02, 0], [x, 1.02, -0.2], 0xe89a10); m.tri([x, 1.24, -0.1], [x, 1.02, -0.2], [x - 0.12, 1.02, 0], 0xffd95a); }
      m.cyl(0.5, 1.01, 0.2, 0.2, 0.16, 0x2c2a33, 8, 0.26); for (const sx of [-0.75, 0.75]) m.box(sx, 1.5, 0.42, 0.05, 1.1, 0.05, 0x5b3a22); m.box(0, 2.1, 0.1, 1.8, 0.06, 1.2, 0xe23d28); m.box(0, 2.0, -0.5, 1.8, 0.24, 0.03, 0xf5b301, '');
      return m.geo(); }
  };
  /* into a town piece: a tree, a street lamp, the clock tower */
  /* a tree: a leaning trunk and three or four lumpy crowns; k picks the kind (neem, gulmohar in flower, a young peepal, a palm) */
  function blob(m, x, y, z, r, g) { m.cyl(x, y - r * 0.8, z, r * 0.55, r * 0.55, dim(g, 0.82), 7, r); m.cyl(x, y - r * 0.25, z, r, r * 0.6, g, 7, r * 0.92); m.cyl(x, y + r * 0.35, z, r * 0.92, r * 0.5, dim(g, 1.12), 7, r * 0.3, dim(g, 1.2)); }
  function tree(m, k) {
    const kind = k % 5, g = [0x3fae4a, 0x4fb84a, 0x2f9a52, 0x6ab83a, 0x3aa860][k % 5], h = 2.6 + (k % 3) * 0.6;
    if (kind === 3) { m.cyl(0, 0, 0, 0.2, h + 2.4, 0x8a6a4a, 6, 0.13); for (let i = 0; i < 7; i++) { const a = i * 0.9, c = Math.cos(a), s = Math.sin(a); m.tri([0, h + 2.5, 0], [c * 2.3 - s * 0.35, h + 1.5, s * 2.3 + c * 0.35], [c * 2.3 + s * 0.35, h + 1.5, s * 2.3 - c * 0.35], i & 1 ? 0x3fae4a : 0x58c24a); m.tri([0, h + 2.5, 0], [c * 2.3 + s * 0.35, h + 1.5, s * 2.3 - c * 0.35], [c * 2.3 - s * 0.35, h + 1.5, s * 2.3 + c * 0.35], 0x2f8a3a); } return; }
    m.cyl(0, 0, 0, 0.3, h * 0.6, 0x7a5236, 6, 0.2); m.cyl(0.05, h * 0.6, 0, 0.2, h * 0.45, 0x7a5236, 6, 0.12);
    m.cyl(0, 0, 0, 0.62, 0.22, 0xc9b9a4, 8, 0.56, 0x8a6a4a);
    blob(m, 0, h + 0.6, 0, 1.7, g); blob(m, 1.1, h + 0.1, 0.4, 1.15, dim(g, 0.94)); blob(m, -0.9, h + 0.2, -0.6, 1.25, dim(g, 1.06)); if (kind !== 2) blob(m, -0.1, h + 0.1, 1.0, 1.0, dim(g, 0.9));
    if (kind === 1) for (let i = 0; i < 7; i++) { const a = i * 1.9; m.cyl(Math.cos(a) * 1.3, h + 0.8 + (i % 3) * 0.4, Math.sin(a) * 1.3, 0.34, 0.26, 0xff5a2a, 5, 0.1); }
  }
  /* a street lamp: a tapered post with a bracket, a box of light and a painted foot */
  function lamp(m) { m.cyl(0, 0, 0, 0.16, 0.5, 0x26242c, 6, 0.12); m.cyl(0, 0.5, 0, 0.1, 4.3, 0x5a5868, 6, 0.06); m.box(0, 4.82, -0.46, 0.09, 0.08, 1.0, 0x5a5868); m.box(0, 4.72, -0.95, 0.34, 0.12, 0.5, 0x3a3848, '', 0x3a3848); m.box(0, 4.65, -0.95, 0.28, 0.05, 0.42, 0xfff3a0, ''); }
  function tower(m) { m.box(0, 0.4, 0, 3.6, 0.8, 3.6, 0xd9c7b0); m.box(0, 5.2, 0, 2.2, 9.2, 2.2, 0xe2553a); for (let i = 0; i < 4; i++) { m.box(0, 2 + i * 2.2, 0, 2.3, 0.2, 2.3, 0xfff3d6); }
    m.box(0, 10.6, 0, 2.6, 2.0, 2.6, 0xfff3d6); for (const [x, z, sx, sz] of [[0, -1.31, 1.5, 0.04], [0, 1.31, 1.5, 0.04], [-1.31, 0, 0.04, 1.5], [1.31, 0, 0.04, 1.5]]) { m.box(x, 10.6, z, sx, 1.5, sz, 0x2c2a33, ''); m.box(x * 1.02, 10.6, z * 1.02, sx * 0.8 + 0.02, 1.2, sz * 0.8 + 0.02, 0xfff8e6, ''); }
    m.cyl(0, 11.6, 0, 1.9, 1.6, 0x12a5b5, 4, 0.1); m.cyl(0, 13.2, 0, 0.08, 1.2, 0xf5b301, 4); }

  window.MMModels = { MB, vivid, tex, dim, col, person, autoParts, autoGeo, carGeo, cowGeo, cartGeo, scooterGeo, cycleGeo, tempoGeo, jeepGeo, dogGeo, goatGeo, PROP, tree, lamp, tower, SKIN, SHIRT, PANTS, INKC, TYRE, GLASS, DGLASS, FRUIT };
})();
