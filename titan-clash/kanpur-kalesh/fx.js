/* Kanpur Kalesh — the small things that make the street feel alive: dust, smoke, sparks and steam (one pooled sheet of
   particles), headlight beams, tyre marks, patakha fuses, wet patches, carts, parked two-wheelers and hoardings by the
   kerb, and the big public landmarks. Everything here is pooled or instanced and thinned on the faster settings. */
(function () {
  'use strict';
  const THREE = window.T3.THREE, F = { ready: false, stats: {} }, PU = 256;
  let V, scene, SIM, W, AC, tod = 0, time = 0;
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), s0 = new THREE.Vector3(), tc = new THREE.Color(), yUp = new THREE.Vector3(0, 1, 0);
  const hash = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + (k | 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ---------- particles ---------- */
  // [r,g,b, life, size0, size1, rise, spread, alpha, additive, gravity]
  const KIND = {
    dust: [0.78, 0.69, 0.54, 0.9, 0.5, 2.0, 0.9, 0.5, 0.42, 0, 0], smoke: [0.73, 0.73, 0.73, 1.0, 0.5, 2.1, 1.4, 0.3, 0.42, 0, 0], dark: [0.2, 0.2, 0.2, 1.1, 0.5, 2.2, 1.5, 0.3, 0.5, 0, 0],
    exh: [0.6, 0.6, 0.62, 0.6, 0.2, 0.8, 0.5, 0.25, 0.3, 0, 0], steam: [1, 1, 1, 1.7, 0.15, 0.7, 0.7, 0.08, 0.26, 0, 0], leaf: [0.62, 0.66, 0.2, 4, 0.13, 0.13, -0.7, 0.5, 0.95, 0, 0],
    boom: [0.55, 0.52, 0.5, 1.6, 1.0, 4.2, 1.1, 1.3, 0.5, 0, 0], dal: [0.88, 0.7, 0.25, 0.7, 0.2, 0.5, 2.2, 1.6, 0.9, 0, 6],
    spark: [1, 0.8, 0.4, 0.4, 0.16, 0.03, 2.5, 4.5, 1, 1, 9], fuse: [1, 0.85, 0.5, 0.25, 0.1, 0.02, 1.4, 1.2, 1, 1, 5], flash: [1, 0.92, 0.7, 0.16, 2.2, 7, 0, 0, 0.9, 1, 0], hit: [1, 1, 0.9, 0.14, 0.3, 1.1, 0, 0, 0.8, 1, 0],
    copR: [1, 0.15, 0.1, 0.13, 2.4, 2.8, 0, 0, 0.5, 1, 0], copB: [0.15, 0.35, 1, 0.13, 2.4, 2.8, 0, 0, 0.5, 1, 0],
    perk1: [1, 0.75, 0.2, 0.7, 0.12, 0.02, 1.2, 0.5, 0.9, 1, 0], perk2: [0.3, 1, 0.5, 0.7, 0.12, 0.02, 1.2, 0.5, 0.9, 1, 0], perk3: [0.5, 0.7, 1, 0.7, 0.12, 0.02, 1.2, 0.5, 0.9, 1, 0], gold: [1, 0.82, 0.25, 1.1, 0.2, 0.03, 2.6, 2.4, 1, 1, 2]
  };
  const PCAP = [36, 80, 180], P = []; let pSoft = null, pAdd = null, aA = null, pNext = 0, pLive = 0;
  function mkParticles() {
    const g = new THREE.PlaneGeometry(1, 1), tex = V.mats.glow.map, N = PCAP[2];
    const ms = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: true });
    ms.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA;\nvarying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vA;'); };
    const gs = g.clone(); aA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); aA.setUsage(THREE.DynamicDrawUsage); gs.setAttribute('aA', aA);
    pSoft = new THREE.InstancedMesh(gs, ms, N); pAdd = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), N);
    for (const m of [pSoft, pAdd]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 7; m.setColorAt(0, tc.set(1, 1, 1)); scene.add(m); }
    for (let i = 0; i < N; i++) P.push({ t: 0, k: null, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  }
  F.spawn = function (kind, x, y, z, n) {
    const K = KIND[kind]; if (!K || !pSoft) return; const cap = PCAP[V.q]; if (Math.hypot(x - V.px, z - V.pz) > 130) return;
    for (let i = 0; i < (n || 1); i++) { let p = null; for (let k = 0; k < cap; k++) { const c = P[(pNext + k) % cap]; if (c.t <= 0) { p = c; pNext = (pNext + k + 1) % cap; break; } } if (!p) { if (!K[9] && Math.random() < 0.7) return; p = P[pNext]; pNext = (pNext + 1) % cap; }
      pLive++; const a = Math.random() * 6.283, r = Math.random() * K[7]; p.k = K; p.t = 1; p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * r; p.vz = Math.sin(a) * r; p.vy = K[6] * (0.6 + Math.random() * 0.8) + (K[10] ? Math.random() * K[7] * 0.6 : 0); p.ph = Math.random() * 6; }
  };
  function stepParticles(dt) {
    const cap = PCAP[V.q], cq = V.cam.quaternion; let ns = 0, na = 0; if (!pLive) { if (pSoft.visible) pSoft.visible = pAdd.visible = false; return; } pLive = 0;
    for (let i = 0; i < cap; i++) { const p = P[i]; if (p.t <= 0) continue; const K = p.k; p.t -= dt / K[3]; if (p.t <= 0) continue; pLive++; p.vy -= K[10] * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      if (K === KIND.leaf) { p.x += Math.sin(time * 2.2 + p.ph) * dt * 0.9; p.z += Math.cos(time * 1.7 + p.ph) * dt * 0.7; if (p.y <= 0.04) p.vy = 0; }
      const f = 1 - p.t, s = K[4] + (K[5] - K[4]) * f; m4.compose(v0.set(p.x, p.y, p.z), cq, s0.set(s, s, s));
      if (K[9]) { const b = K[8] * Math.min(1, p.t * 2.5); pAdd.setMatrixAt(na, m4); pAdd.setColorAt(na, tc.setRGB(K[0] * b, K[1] * b, K[2] * b)); na++; }
      else { const dim = tod === 2 ? 0.45 : tod === 1 ? 0.85 : 1; pSoft.setMatrixAt(ns, m4); pSoft.setColorAt(ns, tc.setRGB(K[0] * dim, K[1] * dim, K[2] * dim)); aA.array[ns] = K[8] * Math.min(1, p.t * 1.6) * Math.min(1, f * 8); ns++; } }
    pSoft.count = ns; pAdd.count = na; pSoft.visible = ns > 0; pAdd.visible = na > 0; if (ns) { pSoft.instanceMatrix.needsUpdate = true; pSoft.instanceColor.needsUpdate = true; aA.needsUpdate = true; } if (na) { pAdd.instanceMatrix.needsUpdate = true; pAdd.instanceColor.needsUpdate = true; }
    F.stats.particles = ns + na;
  }

  /* ---------- headlight beams ---------- */
  let beamM = null, nBeam = 0; const BCAP = [0, 8, 14];
  function coneGeo(len, r0, r1, bright) { // along +x from the lamp, fading to nothing: drawn additively, so black is clear
    const P = [], C = [], seg = 8; for (let i = 0; i < seg; i++) { const a = i / seg * 6.283, b = (i + 1) / seg * 6.283, pt = (x, r, an) => [x, Math.cos(an) * r, Math.sin(an) * r]; const A0 = pt(0, r0, a), B0 = pt(0, r0, b), A1 = pt(len, r1, a), B1 = pt(len, r1, b); for (const [v, c] of [[A0, bright], [A1, 0], [B1, 0], [A0, bright], [B1, 0], [B0, bright]]) { P.push(v[0], v[1], v[2]); C.push(c, c * 0.93, c * 0.75); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; }
  const beamMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  F.beam = function (x, y, z, ang, sc) { if (!beamM || nBeam >= BCAP[V.q]) return; q0.setFromAxisAngle(yUp, ang); m4.compose(v0.set(x, y, z), q0, s0.set(sc, sc, sc)); m4.multiply(tilt); beamM.setMatrixAt(nBeam++, m4); };
  const tilt = new THREE.Matrix4().makeRotationZ(-0.07);
  // the cone of light under a street lamp, for the view to instance once per lamp (lamp-local coordinates)
  let lampC = null; F.lampCone = () => { if (lampC) return lampC; const g = coneGeo(5.6, 0.3, 4.2, 0.05); g.rotateZ(-Math.PI / 2); g.translate(-1.3, 5.8, 0); g.computeBoundingSphere(); return lampC = { geo: g, mat: beamMat() }; };

  /* ---------- tyre marks ---------- */
  const SKN = 140; let skM = null, skI = 0;
  function mkSkid() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SKN * 18), 3)); skM = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x121216, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); skM.frustumCulled = false; skM.visible = false; skM.renderOrder = 3; scene.add(skM); }
  F.skid = function (x0, z0, x1, z1, hw) { if (!skM) return; const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz); if (l < 0.02 || l > 4) return; const nx = -dz / l * hw, nz = dx / l * hw, a = skM.geometry.attributes.position.array, o = (skI++ % SKN) * 18, y = 0.05;
    const put = (i, x, z) => { a[o + i * 3] = x; a[o + i * 3 + 1] = y; a[o + i * 3 + 2] = z; }; put(0, x0 + nx, z0 + nz); put(1, x0 - nx, z0 - nz); put(2, x1 - nx, z1 - nz); put(3, x0 + nx, z0 + nz); put(4, x1 - nx, z1 - nz); put(5, x1 + nx, z1 + nz); skM.geometry.attributes.position.needsUpdate = true; skM.visible = true; };

  /* ---------- patakhas waiting to go off ---------- */
  let fuseM = null;
  function stepFuses(S, dt) { const fx = S.fx || []; let n = 0; for (let i = 0; i < fx.length && n < 6; i++) { const f = fx[i]; if (!f || f.length < 3) continue; const x = f[1] / PU, z = -f[2] / PU, kd = f[4] | 0; m4.makeScale(kd === 1 ? 1.7 : 1, kd === 1 ? 1.5 : 1, kd === 1 ? 1.7 : 1).setPosition(x, 0.07, z); fuseM.setMatrixAt(n++, m4); if (Math.random() < dt * 30) F.spawn('fuse', x, 0.2, z, 1); } fuseM.count = n; fuseM.visible = n > 0; if (n) fuseM.instanceMatrix.needsUpdate = true; }

  /* ---------- what the game reports ---------- */
  F.onEv = function (k, x, y, a, b) {
    if (!F.ready) return; const X = x / PU, Z = -y / PU;
    switch (k) {
      case 'lit': F.spawn('fuse', X, 0.2, Z, 5); break;
      case 'boom': { const big = b === 1, ladi = b === 2; F.spawn('flash', X, 0.8, Z, 1); F.spawn('spark', X, 0.4, Z, ladi ? 10 : big ? 22 : 14); F.spawn('boom', X, 0.6, Z, big ? 7 : ladi ? 2 : 4); if (big) F.spawn('flash', X, 1.6, Z, 1); break; }
      case 'crash': case 'ram': F.spawn('spark', X, 0.6, Z, 6); F.spawn('dust', X, 0.4, Z, 3); break;
      case 'scrape': F.spawn('spark', X, 0.5, Z, 3); break;
      case 'spill': F.spawn('dal', X, 1.0, Z, 7); break;
      case 'punch': if (b & 1) { const p = F.S && F.S.P[a], an = p ? p.a * Math.PI / 2048 : 0; F.spawn('hit', X + Math.cos(an) * 0.8, 1.3, Z - Math.sin(an) * 0.8, 1); } break;
      case 'bump': case 'stall': case 'cow': F.spawn('dust', X, 0.3, Z, 2); break;
      case 'disguise': case 'swap': F.spawn('gold', X, 1.0, Z, 8); F.spawn('smoke', X, 0.6, Z, 3); break;
      case 'disc': case 'samosa': F.spawn('gold', X, 1.2, Z, k === 'disc' ? 16 : 6); break;
      case 'called': F.spawn('dust', X, 0.3, Z, 4); break;
      case 'drift': F.spawn('smoke', X, 0.3, Z, 2); break;
      case 'bust': F.spawn('copR', X, 1.6, Z, 1); F.spawn('copB', X, 1.6, Z, 1); break;
    }
  };

  /* ---------- by the kerb: carts, parked two-wheelers, hoardings, wet patches ---------- */
  // one spot per 48 m square of town, decided by a hash of the square, placed beside the nearest road and never on it
  const CELL = 48, spots = new Map(); let props = null, lastCx = 1e9, lastCz = 1e9;
  const SIGNS = [['शर्मा मिष्ठान', 'SHARMA SWEETS', '#d83a2a', '#fff6d6'], ['गुप्ता साड़ी', 'GUPTA SAREE HOUSE', '#7a2ab0', '#ffe14a'], ['चमन चाय', 'CHAMAN CHAI', '#1c7a4a', '#fff6d6'], ['लक्की मोबाइल', 'LUCKY MOBILE', '#17307a', '#ffe14a'], ['न्यू स्टार टेलर', 'NEW STAR TAILORS', '#d02a7a', '#fff6d6'], ['तिवारी कोचिंग', 'TIWARI COACHING', '#f4b000', '#2a1a00'], ['राजा बैंड', 'RAJA BAND', '#b3201c', '#ffe14a'], ['पप्पू पंक्चर', 'PAPPU PUNCTURE', '#2a2c32', '#ffe14a']];
  function cartGeo(k) { const P = AC.Parts(), bed = [0x3a6fd0, 0x2f8a5a, 0xd8342c][k % 3]; P.box(1.8, 0.1, 1.1, 0, 0.78, 0, 0x9a6a3a); for (const z of [-0.55, 0.55]) P.box(1.8, 0.14, 0.04, 0, 0.86, z, bed); for (const x of [-0.9, 0.9]) P.box(0.04, 0.14, 1.1, x, 0.86, 0, bed);
    for (const [x, z] of [[-0.6, 0.6], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]]) { P.add(new THREE.TorusGeometry(0.33, 0.03, 4, 10), 0x1a1a1e, x, 0.36, z); P.box(0.03, 0.44, 0.03, x, 0.57, z * 0.92, 0x6a4a2c); }
    const fr = k % 3 === 0 ? [0xf0a020, 0xf2d820, 0x8ac040] : k % 3 === 1 ? [0xd8342c, 0x8ac040, 0xf0a020] : [0xf2f0ea, 0xc8ccd2, 0xf2d820]; for (let i = 0; i < 15; i++) P.add(new THREE.SphereGeometry(0.11, 5, 4), fr[i % 3], -0.7 + (i % 5) * 0.34, 0.92 + ((i * 7) % 3) * 0.03, -0.34 + ((i / 5) | 0) * 0.34);
    if (k % 3 === 2) { for (const [x, z] of [[-0.85, -0.5], [0.85, -0.5], [-0.85, 0.5], [0.85, 0.5]]) P.cyl(0.02, 0.02, 1.2, x, 1.45, z, 0x6a4a2c, 0, 0, 0, 5); P.box(1.9, 0.04, 1.2, 0, 2.06, 0, 0xf0a020); }
    return P.geo(); }
  function puddleGeo() { const P = [], N = [], n = 12; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, ra = 0.75 + 0.25 * Math.sin(a * 3 + 1) * Math.cos(a * 2), rb = 0.75 + 0.25 * Math.sin(b * 3 + 1) * Math.cos(b * 2); P.push(0, 0, 0, Math.cos(b) * rb, 0, -Math.sin(b) * rb, Math.cos(a) * ra, 0, -Math.sin(a) * ra); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g; }
  function mkProps() {
    props = { carts: [], bikes: [], signs: [], pud: null, vmat: new THREE.MeshLambertMaterial({ vertexColors: true }) };
    for (let k = 0; k < 3; k++) { const m = new THREE.InstancedMesh(cartGeo(k), props.vmat, 5); m.count = 0; m.frustumCulled = false; scene.add(m); props.carts.push(m); }
    props.pmat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, envMapIntensity: 1.6 });
    props.pud = new THREE.InstancedMesh(puddleGeo(), props.pmat, 10); props.pud.count = 0; props.pud.frustumCulled = false; props.pud.renderOrder = 2; scene.add(props.pud);
    props.post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 5.2, 0.16).translate(0, 2.6, 0), new THREE.MeshLambertMaterial({ color: 0x4a4e55 }), 12); props.post.count = 0; props.post.frustumCulled = false; scene.add(props.post);
  }
  function side(cx, cz, k) { // -> a place beside the nearest road to the middle of that square, or null
    const key = cx + '_' + cz + '_' + k; let s = spots.get(key); if (s !== undefined) return s; if (spots.size > 600) spots.clear();
    const wx = (cx + 0.2 + hash(cx, cz, 1 + k) * 0.6) * CELL, wz = (cz + 0.2 + hash(cx, cz, 2 + k) * 0.6) * CELL, n = W.near(wx * PU, -wz * PU, 1); s = null;
    if (n && n.d2 < (40 * PU) * (40 * PU)) { const l = Math.hypot(n.dx, n.dy) || 1, ux = n.dx / l, uy = n.dy / l, hw = W.wid[W.EC[n.e]] / 2, sgn = hash(cx, cz, 3 + k) < 0.5 ? -1 : 1, off = hw + 1.3 + k * 0.5, px = n.x / PU - uy * off * sgn, py = n.y / PU + ux * off * sgn;
      if (!W.blk(px * PU, py * PU) && !W.blk((px - uy * sgn) * PU, (py + ux * sgn) * PU)) { const n2 = W.near(px * PU, py * PU, 1); if (!n2 || n2.d2 > ((W.wid[W.EC[n2.e]] / 2 + 0.7) * PU) ** 2) s = { x: px, z: -py, a: Math.atan2(uy, ux), sgn, hw, rx: n.x / PU, rz: -n.y / PU, main: W.EC[n.e] <= 3 }; } }
    spots.set(key, s); return s; }
  function layProps() {
    const pcx = Math.floor(V.px / CELL), pcz = Math.floor(V.pz / CELL); if (pcx === lastCx && pcz === lastCz) return; lastCx = pcx; lastCz = pcz; if (!W.ready) { lastCx = 1e9; return; }
    const R = V.q ? 2 : 1, nc = [0, 0, 0]; let npd = 0, nb = 0, ns = 0, npost = 0; const wantB = [], wantS = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const cx = pcx + dx, cz = pcz + dz, h = hash(cx, cz, 9), s = side(cx, cz, 0); if (!s) continue;
      if (h < 0.3) { const k = Math.floor(hash(cx, cz, 4) * 3); if (nc[k] < 5) { q0.setFromAxisAngle(yUp, s.a + (hash(cx, cz, 5) - 0.5) * 0.3); m4.compose(v0.set(s.x, 0, s.z), q0, s0.set(1, 1, 1)); props.carts[k].setMatrixAt(nc[k]++, m4); s.blob = 2.6; } }
      else if (h < 0.62) { if (nb < [3, 5, 8][V.q]) wantB.push([s, cx, cz]), nb++; }
      else if (h < 0.78 && s.main) { if (ns < [1, 2, 4][V.q]) wantS.push([s, cx, cz]), ns++; }
      if (V.q > 0 && hash(cx, cz, 7) < 0.4 && npd < 10) { const r = 1.1 + hash(cx, cz, 8) * 1.6, t = (hash(cx, cz, 6) - 0.5) * s.hw * 1.2; q0.setFromAxisAngle(yUp, hash(cx, cz, 11) * 6.283); m4.compose(v0.set(s.rx + Math.sin(s.a) * t, 0.045, s.rz + Math.cos(s.a) * t), q0, s0.set(r, 1, r * 0.7)); props.pud.setMatrixAt(npd++, m4); } }
    for (let k = 0; k < 3; k++) { props.carts[k].count = nc[k]; props.carts[k].visible = nc[k] > 0; props.carts[k].instanceMatrix.needsUpdate = true; } props.pud.count = npd; props.pud.visible = npd > 0; props.pud.instanceMatrix.needsUpdate = true;
    // parked two-wheelers: the same models people ride, leant on their stands
    for (let i = 0; i < Math.max(wantB.length, props.bikes.length); i++) { let m = props.bikes[i]; const w = wantB[i]; if (!w) { if (m) m.visible = false; continue; } const [s, cx, cz] = w, kind = hash(cx, cz, 12) < 0.55 ? 0 : hash(cx, cz, 12) < 0.85 ? 1 : 10, col = Math.floor(hash(cx, cz, 13) * 8), pr = AC.proto(kind, col), g = AC.farGeo(pr);
      if (!m) { m = props.bikes[i] = new THREE.Mesh(g, pr.mat); m.userData.keepGeo = 1; scene.add(m); } m.geometry = g; m.material = pr.mat; m.visible = true; m.position.set(s.x, 0, s.z); m.rotation.set(0.14, s.a + (s.sgn > 0 ? 0.5 : -0.5) + Math.PI * (hash(cx, cz, 14) < 0.5 ? 1 : 0), 0, 'YXZ'); s.blob = 1.6; }
    for (let i = 0; i < Math.max(wantS.length, props.signs.length); i++) { let m = props.signs[i]; const w = wantS[i]; if (!w) { if (m) m.visible = false; continue; } const [s, cx, cz] = w, id = Math.floor(hash(cx, cz, 15) * SIGNS.length);
      if (!m) { m = props.signs[i] = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.4), new THREE.MeshBasicMaterial()); m.userData.keepGeo = 1; scene.add(m); m.userData.back = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.5, 0.08), props.post.material); m.userData.back.position.z = -0.06; m.add(m.userData.back); }
      m.material = signMat(id); m.visible = true; m.position.set(s.x - Math.sin(s.a) * s.sgn * 1.5, 5.1, s.z - Math.cos(s.a) * s.sgn * 1.5); m.rotation.y = s.a + Math.PI / 2 + (hash(cx, cz, 16) < 0.5 ? 0.35 : -0.35) + (s.sgn > 0 ? Math.PI : 0);
      for (const o of [-2.2, 2.2]) if (npost < 12) { m4.makeTranslation(m.position.x + Math.cos(m.rotation.y) * o, 0, m.position.z - Math.sin(m.rotation.y) * o); props.post.setMatrixAt(npost++, m4); } }
    props.post.count = npost; props.post.visible = npost > 0; props.post.instanceMatrix.needsUpdate = true; props.near = []; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const s = spots.get((pcx + dx) + '_' + (pcz + dz) + '_0'); if (s && s.blob) props.near.push(s); }
  }
  const signC = {}; function signMat(id) { if (signC[id]) return signC[id]; const S = SIGNS[id], b = V.board(S[0], S[1], S[2], S[3], 5.4, 2.4), m = b.material; b.geometry.dispose(); return signC[id] = m; }

  /* ---------- landmarks ---------- */
  const LM = []; let lmMat = null;
  function lmGeo(l) {
    const P = AC.Parts(), w = l.w, d = l.d, CR = 0xf0e2c4, RD = 0xb6452c, DK = 0x4a3a34, ST = 0xcfc6b4, GR = 0x3f8a4a, WH = 0xf4efe4, dome = (x, y, z, r, c) => P.add(new THREE.SphereGeometry(r, 8, 5, 0, 6.283, 0, 1.571), c, x, y, z);
    if (l.type === 'station') { const L = Math.min(w, 84), D = 12, H = 8.5; P.box(D, H, L, -D / 2 - 2, H / 2, 0, CR); P.box(D + 0.6, 0.7, L + 0.6, -D / 2 - 2, H + 0.35, 0, RD); P.box(4.5, 0.3, L, 0.2, 4.6, 0, RD);
      const n = Math.max(5, Math.round(L / 7)); for (let i = 0; i < n; i++) { const z = -L / 2 + (i + 0.5) * L / n; P.box(0.5, 4.5, 0.5, 2.2, 2.25, z + L / n / 2 - 0.25, ST); P.box(0.2, 3.4, L / n * 0.55, -1.95, 1.9, z, DK); P.box(0.2, 1.6, L / n * 0.4, -1.95, 6.3, z, 0x5a7a8c); }
      for (const z of [-L / 2 + 3, L / 2 - 3]) { P.box(7, 13, 7, -D / 2 - 2, 6.5, z, CR); dome(-D / 2 - 2, 13, z, 3.6, RD); P.cyl(0.1, 0.1, 2.4, -D / 2 - 2, 17.6, z, DK, 0, 0, 0, 5); }
      P.box(8, 17, 8, -D / 2 - 2, 8.5, 0, CR); P.cyl(1.7, 1.7, 0.3, -1.85, 13.6, 0, WH, 0, 0, Math.PI / 2, 14); P.box(0.1, 1.3, 0.14, -1.6, 14.0, 0, DK); P.box(0.1, 0.14, 0.9, -1.6, 13.6, 0.35, DK); dome(-D / 2 - 2, 17, 0, 4.2, RD); P.cyl(0.12, 0.12, 3, -D / 2 - 2, 22.4, 0, DK, 0, 0, 0, 5); }
    else if (l.type === 'stadium') { const R = Math.min(w, d) / 2 - 6, n = 22; for (let i = 0; i < n; i++) { if (i === 0) continue; const a = i / n * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, sl = 6.283 * R / n * 1.03; P.box(9, 9, sl, x, 4.5, z, ST, 0, -a, 0); P.box(9.6, 1, sl, x - Math.cos(a) * 3.2, 5.6, z - Math.sin(a) * 3.2, [0x2f6fd0, 0xd8342c, 0xf0a020][i % 3], 0, -a, 0.5); P.box(4.6, 0.3, sl, x, 11.5, z, WH, 0, -a, -0.12); }
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785, x = Math.cos(a) * (R + 7), z = Math.sin(a) * (R + 7); P.cyl(0.35, 0.5, 30, x, 15, z, DK, 0, 0, 0, 6); P.box(0.5, 3.4, 5, x, 31, z, WH, 0, -a, 0); } P.cyl(R - 9, R - 9, 0.06, 0, 0.05, 0, GR, 0, 0, 0, 24); P.box(20, 0.08, 3, 0, 0.1, 0, 0xd8c8a0); }
    else if (l.type === 'barrage') { const L = Math.min(w, 420), n = Math.round(L / 18); for (let i = 0; i <= n; i++) { const z = -L / 2 + i * L / n; for (const s of [-1, 1]) { P.box(2.6, 9, 3, s * 9.5, 4.5, z, ST); P.box(3.4, 1.2, 3.8, s * 9.5, 9.6, z, 0x5a7a8c); } P.box(22, 0.5, 0.5, 0, 9.4, z, DK); } for (const s of [-1, 1]) P.box(0.3, 1.1, L, s * 8, 0.55, 0, 0xd8c8a0); }
    else if (l.type === 'church') { const L = 26, Wd = 11, H = 9; P.box(L, H, Wd, -L / 2 - 3, H / 2, 0, RD); P.add(new THREE.CylinderGeometry(0.05, Wd * 0.72, 5, 4, 1).rotateY(Math.PI / 4).scale(L / (Wd * 1.02), 1, 1), 0x6a4a40, -L / 2 - 3, H + 2.5, 0);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -5.5 - i * 5; P.box(1.2, 4.6, 0.2, x, 4.2, s * (Wd / 2 + 0.02), 0x5a7a8c); P.add(new THREE.CylinderGeometry(0.6, 0.6, 0.2, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), 0x5a7a8c, x, 6.5, s * (Wd / 2 + 0.02)); P.box(0.8, H, 0.6, x + 2.5, H / 2, s * (Wd / 2 + 0.3), 0xa23c26); }
      P.box(5.5, 20, 5.5, -3, 10, 0, RD); P.box(0.3, 3.4, 1.8, -0.2, 2, 0, DK); P.box(0.2, 3, 1.4, -0.2, 14, 0, 0x5a7a8c); P.add(new THREE.ConeGeometry(3.9, 9, 4).rotateY(Math.PI / 4), 0x6a4a40, -3, 24.5, 0); P.box(6.2, 0.6, 6.2, -3, 20.2, 0, ST); }
    else if (l.type === 'ghat') { const L = Math.min(w, 70); for (let i = 0; i < 6; i++) P.box(2.2, 0.3 * (6 - i), L, 3 + i * 2.2, 0.15 * (6 - i), 0, i & 1 ? ST : 0xbfb4a0); for (const z of [-L / 2 + 4, 0, L / 2 - 4]) { for (const [x, zz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) P.cyl(0.18, 0.2, 3.4, x - 1, 1.7 + 1.8, z + zz, WH, 0, 0, 0, 6); P.box(4, 1.8, 4, -1, 0.9, z, ST); P.box(3.8, 0.3, 3.8, -1, 5.35, z, WH); dome(-1, 5.5, z, 1.7, 0xe8862a); P.cyl(0.06, 0.06, 1.4, -1, 7.8, z, 0xf2c21a, 0, 0, 0, 5); } }
    else { const lake = l.type === 'lake'; for (const s of [-1, 1]) { P.box(1.2, 6, 1.2, 0, 3, s * 4.2, lake ? WH : RD); dome(0, 6, s * 4.2, 0.9, lake ? 0x3f86ad : GR); } P.box(1, 1.3, 9.6, 0, 6.2, 0, lake ? 0x3f86ad : GR); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { P.box(0.25, 1.2, 0.25, 0, 0.6, s * (5.4 + i * 3), ST); if (i < 5) P.box(0.12, 0.12, 3, 0, 1.0, s * (6.9 + i * 3), DK); }
      // a pavilion in the middle, with a fountain bowl for the parks and a boat jetty for the lake
      const cx = -Math.min(34, d * 0.22); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P.cyl(0.2, 0.24, 3.6, cx + Math.cos(a) * 3.4, 2.4, Math.sin(a) * 3.4, WH, 0, 0, 0, 6); } P.cyl(4.4, 4.6, 0.6, cx, 0.3, 0, ST, 0, 0, 0, 12); P.cyl(4.2, 4.2, 0.3, cx, 4.35, 0, WH, 0, 0, 0, 12); dome(cx, 4.5, 0, 3.6, lake ? 0x3f86ad : 0xe8862a);
      if (lake) { P.box(12, 0.3, 2.4, cx - 12, 0.35, 0, 0x8a5a34); for (const z of [-3, 3]) { P.box(3.2, 0.5, 1.2, cx - 16, 0.3, z, [0xd8342c, 0x2f6fd0][z > 0 ? 1 : 0]); } } else { P.cyl(1.6, 1.2, 0.7, cx, 0.95, 0, 0x5a7a8c, 0, 0, 0, 10); for (const [x, z] of [[-8, -6], [-8, 6], [-14, 0]]) { P.box(0.5, 0.1, 2, cx + x + 4, 0.5, z, 0x8a5a34); P.box(0.1, 0.5, 0.1, cx + x + 4, 0.25, z - 0.8, DK); P.box(0.1, 0.5, 0.1, cx + x + 4, 0.25, z + 0.8, DK); } } }
    return P.geo(); }
  function stepLandmarks() {
    if (!LM.length) for (const l of (SIM.landmarks ? SIM.landmarks() : [])) LM.push({ l, g: null, x: l.x / PU, z: -l.y / PU });
    let made = 0; for (const L of LM) { const d = Math.hypot(L.x - V.px, L.z - V.pz), far = [420, 520, 800][V.q] + Math.max(L.l.w, L.l.d) / 2;
      if (d < far) { if (!L.g && !made) { made = 1; const l = L.l, g = new THREE.Group(), m = new THREE.Mesh(lmGeo(l), lmMat || (lmMat = new THREE.MeshLambertMaterial({ vertexColors: true }))); m.castShadow = V.q > 1; m.receiveShadow = true; g.add(m);
          const hi = { station: 14.5, stadium: 13.5, barrage: 11.5, church: 6.2, ghat: 7.2 }[l.type] || 8.2, bw = Math.min(16, 4 + l.n.length * 0.55), b = V.board(l.n.toUpperCase(), '', l.type === 'station' ? '#f4d21a' : '#17307a', l.type === 'station' ? '#1b1440' : '#fff6d6', bw, 1.5); b.position.set(l.type === 'stadium' ? Math.min(l.w, l.d) / 2 - 1 : l.type === 'ghat' ? -3.2 : 0.75, hi, 0); b.rotation.y = Math.PI / 2; g.add(b);
          // stand it back from its road: where the map gives only the road point, face across the road and step back from it
          let fa = l.a * Math.PI / 2048, gx = L.x, gz = L.z; const onRoad = Math.hypot(l.rx - l.x, l.ry - l.y) < 4 * PU; if (onRoad) fa = (l.ra - 1024) * Math.PI / 2048; if (l.type !== 'barrage') { const fr = ((l.rx - l.x) * Math.cos(fa) + (l.ry - l.y) * Math.sin(fa)) / PU, need = (l.type === 'stadium' ? Math.min(l.w, l.d) / 2 + 8 : l.type === 'ghat' ? 4 : 13) - fr; if (need > 0) { gx -= Math.cos(fa) * need; gz += Math.sin(fa) * need; } }
          g.position.set(gx, 0, gz); g.rotation.y = fa; g.updateMatrixWorld(true); g.matrixAutoUpdate = false; scene.add(g); L.g = g; }
        if (L.g) L.g.visible = true; }
      else if (L.g) L.g.visible = false; }
  }

  /* ---------- the river and the wet patches catch the light ---------- */
  let ripT = null; function ripple() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), im = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const a = Math.sin(x * 0.39 + Math.sin(y * 0.2) * 2) + Math.sin(y * 0.59 + x * 0.1), b = Math.cos(y * 0.49 + Math.sin(x * 0.29) * 2), o = (y * 64 + x) * 4; im.data[o] = 128 + a * 34; im.data[o + 1] = 128 + b * 34; im.data[o + 2] = 255; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); return t; }

  F.init = function (view) {
    V = view; scene = V.scene; SIM = window.KKSim; W = window.KKW; AC = window.KKActors; mkParticles(); mkSkid();
    beamM = new THREE.InstancedMesh(coneGeo(9, 0.12, 2.3, 0.15), beamMat(), 14); beamM.frustumCulled = false; beamM.count = 0; beamM.renderOrder = 6; scene.add(beamM);
    fuseM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6), new THREE.MeshLambertMaterial({ color: 0xd8342c }), 6); fuseM.count = 0; fuseM.frustumCulled = false; scene.add(fuseM);
    mkProps(); F.ready = true;
    try { const wm = V.mats.water; if (wm && !wm.normalMap) { ripT = ripple(); wm.normalMap = ripT; wm.normalScale = new THREE.Vector2(0.5, 0.5); wm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_NORMALMAP\nvNormalMapUv = (modelMatrix * vec4(position, 1.0)).xz * 0.07 + normalMapTransform[2].xy;\n#endif'); }; wm.needsUpdate = true; } } catch (e) { /* the river stays flat */ }
  };
  F.tod = k => { tod = k; if (props) { props.pmat.color.set(k === 2 ? 0x1a2030 : 0x2c3138); } };
  F.frame = function (S, dt) {
    if (!F.ready) return; time += dt; F.S = S;
    beamM.count = tod > 0 ? nBeam : 0; beamM.visible = beamM.count > 0; if (nBeam) beamM.instanceMatrix.needsUpdate = true; nBeam = 0;
    stepFuses(S, dt); stepParticles(dt); layProps(); if (((time * 4) | 0) !== (((time - dt) * 4) | 0)) stepLandmarks();
    if (props.near) for (const s of props.near) AC.blob(s.x, s.z, s.blob);
    if (ripT) { ripT.offset.x = time * 0.02; ripT.offset.y = time * 0.013; }
    // leaves drift down from a tree near by, and steam rises off the tea at the stalls
    if (V.q > 0 && ((time * 2) | 0) !== (((time - dt) * 2) | 0)) { const T = V.tiles && V.tiles.get(Math.floor(V.px / 500) + Math.floor(-V.pz / 500) * 64), tr = T && T.treePos; if (tr && tr.length) { const i = Math.floor(Math.random() * (tr.length / 3)) * 3; if (Math.hypot(tr[i] - V.px, tr[i + 1] - V.pz) < 60) F.spawn('leaf', tr[i] + (Math.random() - 0.5) * 3, 4 + Math.random() * 2, tr[i + 1] + (Math.random() - 0.5) * 3, 1); } }
    if (((time * 3) | 0) !== (((time - dt) * 3) | 0)) for (let i = 0; i < S.N.length; i++) { const n = S.N[i]; if (n.on && n.k === 1 && n.st !== 5 && n.id % 3 !== 0) { const a = n.a * Math.PI / 2048, x = n.x / PU + Math.cos(a) * 1.1, z = -n.y / PU - Math.sin(a) * 1.1; if (Math.hypot(x - V.px, z - V.pz) < 30) F.spawn('steam', x - Math.sin(a) * 0.3, 1.15, z - Math.cos(a) * 0.3, 1); } }
  };
  window.KKFx = F;
})();
