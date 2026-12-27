/* Kanpur Kalesh: drawing the city. Real roads (from the always-loaded graph), real building outlines, river and parks (from
   map tiles fetched as you move), with the game's painted fronts on the walls. People and vehicles are in actors.js. */
(function () {
  'use strict';
  const { THREE } = window.T3, W = window.KKW, Art = window.MMArt, Det = window.KKDetail, PU = 256, TILE = 500, CN = 5, CS = TILE / CN;
  const V = { ready: false, q: 1, tod: 0, stats: {} };
  let R, scene, cam, sun, hemi, skyM, ground, F, mats = {}, tiles = new Map(), jobs = [], edgeTile = null, lampGlow, routeM = null, beacons = [], sam = [], setp = null, labels = [];
  const X = x => x / PU, Z = y => -y / PU;
  const PAL = [0xf3e3c3, 0xf7d9c4, 0xdcecf2, 0xe4f0d8, 0xf9e7a8, 0xf2cfd6, 0xe8dcc8, 0xd9e2f5, 0xfff1d6, 0xe9d5b5, 0xcfe6df, 0xf6c9a8];
  const ROOF = [0x8f8b88, 0x7d8085, 0xa9a39c, 0x74777c, 0x9a7868, 0xb5b0a8, 0x86807a];
  const TOD = [{ sun: 0xfff2d8, si: 1.9, hs: 0xcfe6ff, hg: 0xb8a888, hi: 1.55, fog: 0xd8e6ee, dir: [0.5, 0.82, 0.3], glow: 0 }, { sun: 0xffc99a, si: 1.75, hs: 0xdfd2d8, hg: 0x8f7c70, hi: 1.25, fog: 0xe6cdbe, dir: [0.85, 0.36, 0.4], glow: 0.4 }, { sun: 0xa9bcff, si: 1.05, hs: 0x6f82c4, hg: 0x3a3c58, hi: 1.75, fog: 0x232c52, dir: [-0.4, 0.8, 0.45], glow: 1 }];
  /* ---------- the look: tone mapping, a film-style grade, light from the sky, relief on flat paint ---------- */
  const EXPO = 0.92; let pmrem = null, envRT = null, post = null, blurAmt = 0;
  // the one extra pass (Medium and Best): speed blur towards the edges, exposure, filmic curve, a warm tint, contrast, vignette
  function mkPost() {
    if (!(R.capabilities.isWebGL2 && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float')))) return null;
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tD: { value: rt.texture }, uBlur: { value: 0 }, uExp: { value: EXPO }, uTint: { value: new THREE.Vector3(1.04, 1.0, 0.94) }, uVig: { value: 0.26 }, uCon: { value: 1.0 }, uSat: { value: 1.1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tD; uniform float uBlur, uExp, uVig, uCon, uSat; uniform vec3 uTint; varying vec2 vUv;\nvec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }\nvoid main() { vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 c = texture2D(tD, vUv).rgb;\n if (uBlur > 0.001) { vec2 st = d * uBlur * r2 * 4.0; c = (c + texture2D(tD, vUv - st).rgb + texture2D(tD, vUv - st * 2.0).rgb + texture2D(tD, vUv - st * 3.0).rgb) * 0.25; }\n c = film(c * uExp * uTint); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); c = (c - 0.5) * uCon + 0.5; c *= 1.0 - uVig * smoothstep(0.12, 0.5, r2);\n gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }' });
    const sc = new THREE.Scene(), me = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); me.frustumCulled = false; sc.add(me); return { rt, mat, sc, cam: new THREE.Camera() };
  }
  // light from the sky: the painted sky of this time of day, blurred into an environment map (shines on vehicles and water)
  function mkEnv(k) { if (!pmrem) return; const sc = new THREE.Scene(), t = TOD[k]; sc.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ map: skyM.material.map, side: THREE.BackSide }))); const gr = new THREE.Mesh(new THREE.CircleGeometry(60, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.hg).multiplyScalar(0.8) })); gr.position.y = -1.5; sc.add(gr); const rt = pmrem.fromScene(sc, 0.04); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = [0.9, 0.8, 0.5][k]; sc.children[0].geometry.dispose(); gr.geometry.dispose(); }
  // relief from paint: brightness read as height, turned into a normal map (so painted shutters, frames and cracks catch the sun)
  function reliefOf(src, size, str, rx, ry) { const w = size, h = Math.round(size * src.height / src.width), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(src, 0, 0, w, h); const im = g.getImageData(0, 0, w, h), d = im.data, L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    for (let y = 0; y < h; y++) { const y0 = (y + h - 1) % h * w, y1 = (y + 1) % h * w, yy = y * w; for (let x = 0; x < w; x++) { const x0 = (x + w - 1) % w, x1 = (x + 1) % w, dx = (L[yy + x1] - L[yy + x0]) * str, dy = (L[y1 + x] - L[y0 + x]) * str, il = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (yy + x) * 4; d[o] = (-dx * il * 0.5 + 0.5) * 255; d[o + 1] = (dy * il * 0.5 + 0.5) * 255; d[o + 2] = (il * 0.5 + 0.5) * 255; d[o + 3] = 255; } }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rx) t.repeat.set(rx, ry); t.anisotropy = 2; return t; }
  let relief = null;
  function setRelief(on) { if (on && !relief) relief = { wall: reliefOf(F.map.image, 1024, 3.2), main: reliefOf(mats.main.map.image, 128, 5), lane: reliefOf(mats.lane.map.image, 128, 5), kerb: reliefOf(mats.kerb.map.image, 128, 4), ground: reliefOf(ground.material.map.image, 256, 4, 220, 220) }; if (relief) { relief.wall.wrapS = relief.wall.wrapT = THREE.ClampToEdgeWrapping; }
    const set = (m, t, k) => { m.normalMap = on ? t : null; if (on) m.normalScale.set(k, k); m.needsUpdate = true; }; set(mats.wall, relief && relief.wall, 1); set(mats.main, relief && relief.main, 0.9); set(mats.lane, relief && relief.lane, 0.9); set(mats.kerb, relief && relief.kerb, 0.7); set(ground.material, relief && relief.ground, 0.8); }
  V.init = function (canvas) {
    R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.outputColorSpace = THREE.SRGBColorSpace; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = EXPO; pmrem = new THREE.PMREMGenerator(R); post = mkPost();
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(58, 1, 0.3, 1400); scene.fog = new THREE.Fog(0xd8e6ee, 120, 620);
    hemi = new THREE.HemisphereLight(0xcfe6ff, 0xb8a888, 1.2); scene.add(hemi); sun = new THREE.DirectionalLight(0xfff2d8, 2.4); sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 260; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.35; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
    skyM = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false })); skyM.renderOrder = -10; scene.add(skyM);
    F = Art.facade(); F.map.anisotropy = 4;
    mats.wall = new THREE.MeshLambertMaterial({ map: F.map, vertexColors: true, emissiveMap: F.glow, emissive: 0xffffff, emissiveIntensity: 0 });
    mats.mass = new THREE.MeshLambertMaterial({ vertexColors: true }); mats.lit = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffc878, emissiveIntensity: 0 });
    const tex = (w, h, fn, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 4; return t; };
    const noise = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } };
    // u runs across the road, v along it (one repeat = 12 m)
    const road = main => tex(128, 256, (g, w, h) => { g.fillStyle = '#4a4a50'; g.fillRect(0, 0, w, h); noise(g, w, h, 900, 0.07); g.fillStyle = 'rgba(40,40,44,.5)'; for (let i = 0; i < 5; i++) g.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 24, 8 + Math.random() * 20); if (main) { g.fillStyle = '#e8e2d0'; g.fillRect(w / 2 - 2, 20, 4, 90); g.fillRect(w / 2 - 2, 148, 4, 90); g.fillStyle = '#d8d2c0'; g.fillRect(5, 0, 3, h); g.fillRect(w - 8, 0, 3, h); } });
    mats.main = new THREE.MeshLambertMaterial({ map: road(1) }); mats.lane = new THREE.MeshLambertMaterial({ map: road(0) });
    mats.kerb = new THREE.MeshLambertMaterial({ map: tex(128, 128, (g, w, h) => { g.fillStyle = '#b9b0a2'; g.fillRect(0, 0, w, h); noise(g, w, h, 500, 0.08); g.strokeStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } for (let i = 0; i < 4; i++) { g.fillStyle = i & 1 ? '#f4c21f' : '#1c1c20'; g.fillRect(0, i * 32, 6, 32); g.fillRect(w - 6, i * 32, 6, 32); } }) });
    mats.green = new THREE.MeshLambertMaterial({ map: tex(128, 128, (g, w, h) => { g.fillStyle = '#6fae4c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = ['#5c9a3e', '#82c05a', '#679f48'][i % 3]; g.fillRect(Math.random() * w, Math.random() * h, 2, 3); } }, 1, 1) });
    mats.water = new THREE.MeshStandardMaterial({ color: 0x3f86ad, roughness: 0.12, metalness: 0.55, emissive: 0x0c2a3e, emissiveIntensity: 0.3 });
    const gt = tex(256, 256, (g, w, h) => { g.fillStyle = '#c9b48f'; g.fillRect(0, 0, w, h); noise(g, w, h, 2600, 0.06); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(150,170,110,.25)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 12, 0, 7); g.fill(); } }, 220, 220);
    ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gt })); ground.receiveShadow = true; scene.add(ground);
    mats.tree = new THREE.MeshLambertMaterial({ vertexColors: true }); mats.board = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mats.kerb.polygonOffset = mats.lane.polygonOffset = mats.main.polygonOffset = true; mats.kerb.polygonOffsetFactor = -1; mats.lane.polygonOffsetFactor = -2; mats.main.polygonOffsetFactor = -3; mats.kerb.polygonOffsetUnits = mats.lane.polygonOffsetUnits = mats.main.polygonOffsetUnits = -2;
    mats.glow = new THREE.MeshBasicMaterial({ map: Art.glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffd9a0, fog: false });
    V.scene = scene; V.cam = cam; V.R = R; V.mats = mats; V.tex = tex; V.setTod(0); V.ready = true; window.KKActors.init(V);
  };
  V.setQuality = q => { V.q = q; R.shadowMap.enabled = q > 1; sun.castShadow = q > 1; { const m = q > 1 ? 2048 : 1024, e = q > 1 ? 46 : 30, sc = sun.shadow.camera; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } sc.left = sc.bottom = -e; sc.right = sc.top = e; sc.updateProjectionMatrix(); } setRelief(q > 0); for (const T of tiles.values()) if (T.det) for (const m of T.det) if (m) m.castShadow = q > 1; scene.fog.far = [230, 330, 560][q]; scene.fog.near = [70, 110, 160][q]; cam.far = scene.fog.far + 500; skyM.scale.setScalar(cam.far * 0.92 / 1200); cam.updateProjectionMatrix(); for (const m of Object.values(mats)) m.needsUpdate = true; V.resize(); for (const T of tiles.values()) for (const c of T.cells) dropCell(T, c); };
  V.resize = () => { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, [1, 1.5, 1.5][V.q]) * [0.62, 0.8, 1][V.q] * (V.scale || 1); R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (post) { const v = R.getDrawingBufferSize(new THREE.Vector2()); post.rt.setSize(v.x, v.y); } };
  V.setTod = k => { V.tod = k; const t = TOD[k]; sun.color.set(t.sun); sun.intensity = t.si; hemi.color.set(t.hs); hemi.groundColor.set(t.hg); hemi.intensity = t.hi; scene.fog.color.set(t.fog); skyM.material.map = Art.sky(k); skyM.material.needsUpdate = true; skyM.material.color.setScalar([1.25, 1.2, 1.0][k]); mkEnv(k); mats.wall.emissiveIntensity = t.glow * 1.5; mats.lit.emissiveIntensity = t.glow * 1.3; mats.glow.opacity = k === 2 ? 0.75 : 0.45; window.KKFx && window.KKFx.tod && window.KKFx.tod(k); V.sunDir = new THREE.Vector3(...t.dir).normalize(); if (lampGlow) lampGlow.visible = k > 0; window.KKActors && window.KKActors.tod && window.KKActors.tod(k); };
  // ---------- geometry helpers ----------
  // vertices go straight into typed arrays that grow by doubling (no per-vertex garbage, no copy from a JS array at the end)
  function Geo(cap) { cap = cap || 384; return { k: 0, cap, p: new Float32Array(cap * 3), n: new Float32Array(cap * 3), u: new Float32Array(cap * 2), c: new Float32Array(cap * 3),
    add(ax, ay, az, nx, ny, nz, u, v, col) { let k = this.k; if (k === this.cap) { const g = a => { const b = new Float32Array(a.length * 2); b.set(a); return b; }; this.p = g(this.p); this.n = g(this.n); this.u = g(this.u); this.c = g(this.c); this.cap *= 2; }
      const p = this.p, n = this.n, c = this.c, cc = col || WHITE, i = k * 3; p[i] = ax; p[i + 1] = ay; p[i + 2] = az; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz; this.u[k * 2] = u; this.u[k * 2 + 1] = v; c[i] = cc.r; c[i + 1] = cc.g; c[i + 2] = cc.b; this.k = k + 1; },
    build(sph) { const g = new THREE.BufferGeometry(), k = this.k; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, k * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, k * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, k * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, k * 3), 3)); if (sph) g.boundingSphere = sph; else g.computeBoundingSphere(); this.p = this.n = this.u = this.c = null; return g; } }; }
  const WHITE = new THREE.Color(1, 1, 1), tc = new THREE.Color(), PALC = PAL.map(c => new THREE.Color(c)), ROOFC = ROOF.map(c => new THREE.Color(c));
  function ribbon(G, pts, hw, y, vs, col) { // pts in metres [x,z,...]; a strip with mitred joints
    const n = pts.length >> 1; let acc = 0, plx = 0, plz = 0, prx = 0, prz = 0, pv = 0;
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2], z = pts[i * 2 + 1], a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const lx = x + dz * hw, lz = z - dx * hw, rx = x - dz * hw, rz = z + dx * hw; if (i) acc += Math.hypot(x - pts[i * 2 - 2], z - pts[i * 2 - 1]); const v = acc / vs;
      if (i) { G.add(plx, y, plz, 0, 1, 0, 0, pv, col); G.add(prx, y, prz, 0, 1, 0, 1, pv, col); G.add(rx, y, rz, 0, 1, 0, 1, v, col); G.add(plx, y, plz, 0, 1, 0, 0, pv, col); G.add(rx, y, rz, 0, 1, 0, 1, v, col); G.add(lx, y, lz, 0, 1, 0, 0, v, col); }
      plx = lx; plz = lz; prx = rx; prz = rz; pv = v;
    }
  }
  function disc(G, x, z, r, y) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4; G.add(x, y, z, 0, 1, 0, 0.5, 0.5); G.add(x + Math.cos(b) * r, y, z - Math.sin(b) * r, 0, 1, 0, 0.5 + Math.cos(b) * 0.3, 0.5 + Math.sin(b) * 0.1); G.add(x + Math.cos(a) * r, y, z - Math.sin(a) * r, 0, 1, 0, 0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.1); } }
  function wallQuad(G, ax, az, bx, bz, y0, y1, uv, col, nx, nz) { G.add(ax, y0, az, nx, 0, nz, uv[0], uv[1], col); G.add(bx, y0, bz, nx, 0, nz, uv[2], uv[3], col); G.add(bx, y1, bz, nx, 0, nz, uv[4], uv[5], col); G.add(ax, y0, az, nx, 0, nz, uv[0], uv[1], col); G.add(bx, y1, bz, nx, 0, nz, uv[4], uv[5], col); G.add(ax, y1, az, nx, 0, nz, uv[6], uv[7], col); }
  const UVC = {}; function fuv(cell, c0, wide) { const k = cell + '_' + c0 + '_' + wide; if (UVC[k]) return UVC[k]; const a = Art.facadeUV(cell - cell % 4), w = (a[2] - a[0] + 6 / 2048) / 1; const u0 = c0 / 4 + 3 / 2048, u1 = (c0 + wide) / 4 - 3 / 2048; return UVC[k] = [u0, a[1], u1, a[3], u1, a[5], u0, a[7]]; }
  // one building: walls with painted fronts, a flat roof; `det` 0 gives plain massing
  function building(G, M, pts, h, seed, det, main) {
    const n = pts.length >> 1, col = PALC[seed % PAL.length], rc = ROOFC[seed % ROOF.length], floors = Math.max(1, Math.round(h / 3.1)), fh = h / floors, shop = main && (seed & 3) !== 0, flat = floors >= 4;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[j * 2], bz = pts[j * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.6) continue; const nx = -(bz - az) / L, nz = (bx - ax) / L;
      if (!det) { const c2 = tc.copy(col).multiplyScalar(0.82 + 0.18 * Math.abs(nx)); M.add(ax, 0, az, nx, 0, nz, 0, 0, c2); M.add(bx, 0, bz, nx, 0, nz, 0, 0, c2); M.add(bx, h, bz, nx, 0, nz, 0, 0, c2); M.add(ax, 0, az, nx, 0, nz, 0, 0, c2); M.add(bx, h, bz, nx, 0, nz, 0, 0, c2); M.add(ax, h, az, nx, 0, nz, 0, 0, c2); continue; }
      const parts = Math.max(1, Math.ceil(L / 40));
      for (let k = 0; k < parts; k++) {
        const t0 = k / parts, t1 = (k + 1) / parts, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1, wide = Math.min(4, Math.max(0.3, L / parts / 10)), c0 = wide > 3 ? 0 : ((seed + i * 3 + k) % 4) * (4 - wide) / 3;
        for (let f = 0; f < floors; f++) { const row = L < 3 ? 7 : f === 0 ? (shop ? 4 + ((seed >> 2) + i & 1) : (seed >> 3 & 1)) : flat ? 6 : 2 + ((seed + f) & 1); wallQuad(G, x0, z0, x1, z1, f * fh, (f + 1) * fh + (f === floors - 1 ? 0.5 : 0), fuv(row * 4, c0, wide), col, nx, nz); }
      }
    }
    // roof: a fan (footprints are simple), drawn in the massing material's colours for both levels of detail
    const T = det ? G : M, ru = fuv(28, 0.2, 0.2); let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += pts[i * 2]; cz += pts[i * 2 + 1]; } cx /= n; cz /= n;
    if (n <= 5) for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.add(cx, h, cz, 0, 1, 0, ru[0], ru[1], rc); T.add(pts[j * 2], h, pts[j * 2 + 1], 0, 1, 0, ru[0], ru[1], rc); T.add(pts[i * 2], h, pts[i * 2 + 1], 0, 1, 0, ru[0], ru[1], rc); }
    else { const sh = []; for (let i = 0; i < n; i++) sh.push(new THREE.Vector2(pts[i * 2], pts[i * 2 + 1])); for (const t of THREE.ShapeUtils.triangulateShape(sh, [])) for (const i of [t[0], t[2], t[1]]) T.add(pts[i * 2], h, pts[i * 2 + 1], 0, 1, 0, ru[0], ru[1], rc); }
    if (det && (seed & 7) < 3 && n === 4) { const s = 0.7, tk = new THREE.Color(seed & 1 ? 0x2b2b30 : 0xe8e4da), y0 = h + 0.5, y1 = h + 1.9, tx = cx + (pts[0] - cx) * 0.4, tz = cz + (pts[1] - cz) * 0.4; [[-s, -s, s, -s], [s, -s, s, s], [s, s, -s, s], [-s, s, -s, -s]].forEach(q => wallQuad(G, tx + q[0], tz + q[1], tx + q[2], tz + q[3], y0, y1, ru, tk, q[1] - q[3], q[2] - q[0])); for (const q of [[-s, -s], [s, -s], [s, s], [-s, -s], [s, s], [-s, s]]) G.add(tx + q[0], y1, tz + q[1], 0, 1, 0, ru[0], ru[1], tk); }
  }
  // ---------- tiles ----------
  function bucket() { edgeTile = new Map(); for (let e = 0; e < W.nE; e++) { const k = Math.floor(W.NX[W.EA[e]] / PU / TILE) + Math.floor(W.NY[W.EA[e]] / PU / TILE) * 64; let l = edgeTile.get(k); if (!l) edgeTile.set(k, l = []); l.push(e); } }
  /* Building a tile is cut into small steps (a few road edges, a few buildings, one mesh) so that no single frame has to
     do a whole tile. Each step function works until the deadline and returns true when its part is finished. */
  function roadJob(T) {
    const Gm = Geo(), Gl = Geo(), Gk = Geo(), lamps = [], trees = [], list = edgeTile.get(T.tx + T.ty * 64) || []; let rs = T.tx * 7919 + T.ty * 104729, ei = 0, ph = 0, eDone = false; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const add = (G, mat, ro) => { if (!G.k) return; const me = new THREE.Mesh(G.build(new THREE.Sphere(new THREE.Vector3((T.tx + 0.5) * TILE, 0, -(T.ty + 0.5) * TILE), 1200)), mat); me.receiveShadow = true; me.renderOrder = ro; T.g.add(me); };
    return function (dead) {
      while (ei < list.length) {
        const e = list[ei++], p = W.pts(e), m = new Array(p.length), c = W.EC[e], hw = W.wid[c] / 2; for (let i = 0; i < p.length; i += 2) { m[i] = X(p[i]); m[i + 1] = Z(p[i + 1]); }
        ribbon(c <= 3 ? Gm : Gl, m, hw, c <= 3 ? 0.07 : 0.05, 12); if (c <= 4) ribbon(Gk, m, hw + 1.4, 0.03, 4);
        if (W.deg(W.EA[e]) !== 2) disc(c <= 3 ? Gm : Gl, m[0], m[1], hw, c <= 3 ? 0.075 : 0.055); if (W.deg(W.EB[e]) !== 2) disc(c <= 3 ? Gm : Gl, m[m.length - 2], m[m.length - 1], hw, c <= 3 ? 0.075 : 0.055);
        let acc = rnd() * 30; for (let i = 0; i + 2 < m.length; i += 2) { const dx = m[i + 2] - m[i], dz = m[i + 3] - m[i + 1], l = Math.hypot(dx, dz) || 1; for (acc += l; acc > 46; acc -= 46) { const t = 1 - (acc - 46) / l, sd = rnd() < 0.5 ? 1 : -1, px = m[i] + dx * t + dz / l * (hw + 1) * sd, pz = m[i + 1] + dz * t - dx / l * (hw + 1) * sd; if (W.blk(px * PU, -pz * PU)) continue; if (c <= 3) lamps.push(px, pz, Math.atan2(-dz * sd, dx * sd)); else if (rnd() < 0.45) trees.push(px, pz, 0.8 + rnd() * 0.6); } }
        if (c >= 4 && c <= 6) { const sd = e & 1 ? 1 : -1; let ac = 12 + rnd() * 20, hx = 0, hz = 0, has = 0; for (let i = 0; i + 2 < m.length; i += 2) { const dx = m[i + 2] - m[i], dz = m[i + 3] - m[i + 1], l = Math.hypot(dx, dz) || 1; for (ac += l; ac > 44; ac -= 44) { const t = 1 - (ac - 44) / l, qx = m[i] + dx * t + dz / l * (hw + 0.8) * sd, qz = m[i + 1] + dz * t - dx / l * (hw + 0.8) * sd; if (W.blk(qx * PU, -qz * PU)) { has = 0; continue; } const cc = cellAt(T, qx, qz); if (cc) cc.poles.push(qx, qz, dx / l, dz / l, hx, hz, has && Math.hypot(qx - hx, qz - hz) < 70 ? 1 : 0); hx = qx; hz = qz; has = 1; } } }
        T.dbg = 'edge'; if ((ei & 1) === 0 && performance.now() > dead) return false;
      }
      if (!eDone) { eDone = true; return false; }
      T.dbg = 'rph' + ph; if (ph === 0) { add(Gk, mats.kerb, 1); ph = 1; return false; } if (ph === 1) { add(Gl, mats.lane, 2); ph = 2; return false; }
      T.dbg = 'rph'; add(Gm, mats.main, 3); T.lamps = lamps; T.trees = trees; T.roads = true; return true;
    };
  }
  const SQ = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  function tileJob(T, buf) {
    const ox = T.tx * TILE, oy = T.ty * TILE; let nB = 0, nP = 0, dv = null, o = 4, bi = 0, pi = 0, ph = 0, bDone = false, pDone = false;
    if (buf && buf.byteLength >= 4) { dv = new DataView(buf); nB = dv.getUint16(0, true); nP = dv.getUint16(2, true); }
    // sized from the building count so the arrays rarely have to grow (growing copies everything so far)
    const Gd = [], Gm = [], Mm = []; for (let k = 0; k < 4; k++) { Gd.push(Geo(Math.max(256, nB * 30))); Gm.push(Geo(Math.max(128, nB * 4))); Mm.push(Geo(Math.max(128, nB * 11))); } const Gg = Geo(), Gw = Geo(), qOf = (x, z) => (x - ox >= TILE / 2 ? 1 : 0) + (-z - oy >= TILE / 2 ? 2 : 0);
    // buildings are kept in four 250 m quarters of the tile, so only the quarters near you are drawn
    const addQ = (Gs, mat, sh) => Gs.map((G, k) => { if (!G.k) return null; const me = new THREE.Mesh(G.build(new THREE.Sphere(new THREE.Vector3(ox + ((k & 1) + 0.5) * TILE / 2, 20, -(oy + ((k >> 1) + 0.5) * TILE / 2)), 300)), mat); me.castShadow = sh; me.receiveShadow = true; me.visible = false; T.g.add(me); return me; });
    const add = (G, mat, sh) => { if (!G.k) return null; const me = new THREE.Mesh(G.build(new THREE.Sphere(new THREE.Vector3((T.tx + 0.5) * TILE, 20, -(T.ty + 0.5) * TILE), 520)), mat); me.castShadow = sh; me.receiveShadow = true; me.visible = false; T.g.add(me); return me; };
    return function (dead) {
      if (!T.roads) return false; // the road step of this tile makes the tree and lamp lists first
      while (bi < nB) {
        T.dbg = 'bld'; const i = bi++, nv = dv.getUint8(o), h0 = dv.getUint8(o + 1) / 2, seed = dv.getUint8(o + 2) + i * 7, h = h0; o += 3; let pts; // height comes straight from the map data
        if (!nv) { const cx = dv.getInt16(o, true) / 8 + ox, cy = dv.getInt16(o + 2, true) / 8 + oy, w = dv.getUint16(o + 4, true) / 16, d = dv.getUint16(o + 6, true) / 16, a = dv.getInt16(o + 8, true) / 10000; o += 10; const ca = Math.cos(a), sa = Math.sin(a); pts = []; for (let q = 0; q < 4; q++) { const sx = SQ[q][0], sy = SQ[q][1]; pts.push(cx + sx * w * ca - sy * d * sa, -(cy + sx * w * sa + sy * d * ca)); } }
        else { pts = []; for (let k = 0; k < nv; k++) { pts.push(dv.getInt16(o, true) / 8 + ox, -(dv.getInt16(o + 2, true) / 8 + oy)); o += 4; } }
        // walls must face outwards: order the corners clockwise as seen from above in three's x,z
        let ar = 0; for (let k = 0, n = pts.length >> 1; k < n; k++) { const j = (k + 1) % n; ar += pts[k * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[k * 2 + 1]; } if (ar < 0) { const q = []; for (let k = (pts.length >> 1) - 1; k >= 0; k--) q.push(pts[k * 2], pts[k * 2 + 1]); pts = q; }
        if (!inPiece(pts)) { const cx = pts[0], cz = pts[1], nr = W.near(cx * PU, -cz * PU, 0), main = nr && W.EC[nr.e] <= 4 && nr.d2 < (26 * PU) * (26 * PU); let mx = 0, mz = 0; const nn = pts.length >> 1; for (let k = 0; k < nn; k++) { mx += pts[k * 2]; mz += pts[k * 2 + 1]; } const qi = qOf(mx / nn, mz / nn); building(Gd[qi], Gm[qi], pts, h, seed, 1, main); building(null, Mm[qi], pts, h, seed, 0, main); const cc = cellAt(T, mx / nn, mz / nn); if (cc) cc.b.push({ pts, h, seed, main, cx: mx / nn, cz: mz / nn, rx: 0, rz: 0, rd: -1 }); }
        if ((bi & 1) === 0 && performance.now() > dead) return false;
      }
      if (bi === nB && !bDone) { bDone = true; return false; }
      while (pi < nP) {
        T.dbg = 'park'; pi++; const kind = dv.getUint8(o), n = dv.getUint16(o + 1, true); o += 3; const sh = [], G = kind === 1 ? Gw : Gg, y = kind === 1 ? 0.02 : 0.012; for (let k = 0; k < n; k++) { sh.push(new THREE.Vector2(dv.getInt16(o, true) / 8 + ox, -(dv.getInt16(o + 2, true) / 8 + oy))); o += 4; }
        let tr; try { tr = THREE.ShapeUtils.triangulateShape(sh, []); } catch (e) { tr = []; } for (const t of tr) { G.add(sh[t[0]].x, y, sh[t[0]].y, 0, 1, 0, sh[t[0]].x / 6, sh[t[0]].y / 6); G.add(sh[t[2]].x, y, sh[t[2]].y, 0, 1, 0, sh[t[2]].x / 6, sh[t[2]].y / 6); G.add(sh[t[1]].x, y, sh[t[1]].y, 0, 1, 0, sh[t[1]].x / 6, sh[t[1]].y / 6); }
        if (kind === 2 && T.trees) for (let k = 0; k < Math.min(14, n * 2); k++) { const a = sh[k % n], b = sh[(k * 5 + 3) % n], c = sh[(k * 11 + 7) % n], px = (a.x + b.x + c.x) / 3, pz = (a.y + b.y + c.y) / 3; if (!W.blk(px * PU, -pz * PU)) T.trees.push(px, pz, 1 + (k % 5) * 0.15); }
        if (performance.now() > dead) return false;
      }
      // one mesh a step, so the uploads to the graphics chip are spread over several frames as well
      if (!pDone) { pDone = true; return false; }
      T.dbg = 'ph' + ph;
      switch (ph++) {
        case 0: T.det = addQ(Gd, mats.wall, V.q > 1); return false;
        case 1: T.roof = addQ(Gm, mats.mass, false); return false;
        case 2: T.mass = addQ(Mm, mats.mass, false); return false;
        case 3: { const a = add(Gg, mats.green, false), b = add(Gw, mats.water, false); if (a) a.visible = true; if (b) b.visible = true; T.nB = nB; return false; }
        case 4: if (T.trees && T.trees.length) { T.treePos = T.trees; const n = T.trees.length / 3, im = new THREE.InstancedMesh(V.treeGeo(), mats.tree, n), m4 = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const s = T.trees[i * 3 + 2]; m4.makeScale(s, s, s).setPosition(T.trees[i * 3], 0, T.trees[i * 3 + 1]); im.setMatrixAt(i, m4); } im.castShadow = true; T.g.add(im); T.treeM = im; } return false;
        default: if (T.lamps && T.lamps.length && window.KKActors.lampGeo) { const lg = V.q > 1 ? window.KKActors.lampGeo() : lowLamp(), n = T.lamps.length / 3; if (lg) { const im = new THREE.InstancedMesh(lg.geo, lg.mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(6.5, 6.5, 6.5), ps = new THREE.Vector3(), gl = new THREE.InstancedMesh(glowGeo || (glowGeo = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2)), mats.glow, n); for (let i = 0; i < n; i++) { q.setFromAxisAngle(up, T.lamps[i * 3 + 2]); m4.compose(ps.set(T.lamps[i * 3], 0, T.lamps[i * 3 + 1]), q, sc); im.setMatrixAt(i, m4); m4.makeTranslation(T.lamps[i * 3], 0.12, T.lamps[i * 3 + 1]); gl.setMatrixAt(i, m4); } T.g.add(im); T.lampM = im; gl.userData.night = 1; gl.userData.keepGeo = 1; gl.visible = V.tod > 0; T.g.add(gl); T.glow = gl; if (V.q > 0 && window.KKFx && window.KKFx.lampCone) { const lc = window.KKFx.lampCone(), cm = new THREE.InstancedMesh(lc.geo, lc.mat, n), one = new THREE.Vector3(1, 1, 1); for (let i = 0; i < n; i++) { q.setFromAxisAngle(up, T.lamps[i * 3 + 2]); m4.compose(ps.set(T.lamps[i * 3], 0, T.lamps[i * 3 + 1]), q, one); cm.setMatrixAt(i, m4); } cm.userData.keepGeo = 1; cm.visible = false; cm.renderOrder = 5; T.g.add(cm); T.cone = cm; } } }
          T.ready = true; return true;
      }
    };
  }
  let glowGeo = null;
  // a 30-triangle lamp post for Fastest and Medium (the modelled one is 176); same size and arm side as the model
  let lowL = null; function lowLamp() { if (lowL) return lowL; const G = Geo(96), dk = new THREE.Color(0x4a4e55), lt = new THREE.Color(0xf4ecc8), bx = (x0, x1, y0, y1, z0, z1, c, cap) => { const q = (a, b, cc, d, nx, ny, nz) => { for (const v of [a, b, cc, a, cc, d]) G.add(v[0], v[1], v[2], nx, ny, nz, 0, 0, c); }; q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0); if (cap) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0); };
    bx(-0.012, 0.012, 0, 0.96, -0.012, 0.012, dk); bx(-0.24, 0.012, 0.925, 0.95, -0.01, 0.01, dk, 1); bx(-0.25, -0.15, 0.895, 0.925, -0.024, 0.024, lt, 1); return lowL = { geo: G.build(), mat: mats.mass }; }
  let treeG = null, beamGeo = null, ringGeo = null; V.treeGeo = () => { if (treeG) return treeG; const G = Geo(), tr = new THREE.Color(0x7a5a3c), put = (g, col) => { const p = g.toNonIndexed(), a = p.attributes.position, nn = p.attributes.normal; for (let i = 0; i < a.count; i++) G.add(a.getX(i), a.getY(i), a.getZ(i), nn.getX(i), nn.getY(i), nn.getZ(i), 0, 0, col); }; put(new THREE.CylinderGeometry(0.18, 0.28, 3, 5, 1, true).translate(0, 1.5, 0), tr); put(new THREE.IcosahedronGeometry(2.1, 0).translate(0, 4.4, 0), new THREE.Color(0x4f9a3c)); put(new THREE.IcosahedronGeometry(1.5, 0).translate(1.1, 3.6, 0.6), new THREE.Color(0x66b04a)); put(new THREE.IcosahedronGeometry(1.4, 0).translate(-1, 3.8, -0.7), new THREE.Color(0x3f8a34)); return treeG = G.build(); };
  // real buildings standing where a shop front of ours goes are left out
  function inPiece(pts) { const P = window.KKSim.places().pieces, n = pts.length >> 1; let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += pts[i * 2]; mz += pts[i * 2 + 1]; } mx /= n; mz /= n; for (const [q, hw] of P) { const a = q[2] * Math.PI / 2048, dx = mx - q[0] / PU, dy = -mz - q[1] / PU, d = -(dx * Math.cos(a) + dy * Math.sin(a)), u = -dx * Math.sin(a) + dy * Math.cos(a); if (d > -3 && d < 11 && Math.abs(u) < hw + 2) return true; } return false; }
  // ---------- close-up detail, built for 100 m squares of a tile as you come near and thrown away as you leave ----------
  function cellAt(T, x, z) { const i = Math.floor((x - T.tx * TILE) / CS), j = Math.floor((-z - T.ty * TILE) / CS); return i < 0 || j < 0 || i >= CN || j >= CN ? null : T.cells[i + j * CN]; }
  function dropCell(T, c) { for (const k of ['m', 'l']) if (c[k]) { T.g.remove(c[k]); c[k].geometry.dispose(); c[k] = null; } if (c.job) c.cancel = true; }
  function cellJob(T, c) {
    const list = c.b, q = V.q, Gm = Geo(Math.max(512, list.length * 400 + c.poles.length * 12)), Gl = Geo(Math.max(64, list.length * 24)); let i = 0, ph = 0;
    const mk = (G, mat) => { if (!G.k) return null; const me = new THREE.Mesh(G.build(new THREE.Sphere(new THREE.Vector3(c.x, 12, c.z), CS * 0.95)), mat); me.castShadow = true; me.receiveShadow = true; T.g.add(me); return me; };
    return function (dead) {
      if (c.cancel || q !== V.q) { c.job = false; c.cancel = false; return true; }
      while (i < list.length) { const b = list[i++]; if (b.rd < 0) { const nr = W.near(b.cx * PU, -b.cz * PU, 1); if (nr) { b.rx = nr.x / PU; b.rz = -nr.y / PU; b.rd = 1; } else { b.rx = b.cx + 999; b.rz = b.cz; b.rd = 0; } } Det.building(Gm, Gl, b, q); if (performance.now() > dead) return false; }
      if (ph === 0) { const p = c.poles; if (q > 0) for (let k = 0; k < p.length; k += 7) Det.pole(Gm, p[k], p[k + 1], p[k + 2], p[k + 3], p[k + 4], p[k + 5], p[k + 6], k); ph = 1; return false; }
      if (ph === 1) { c.m = mk(Gm, mats.wall); ph = 2; return false; }
      c.l = mk(Gl, mats.lit); c.job = false; V.stats.cells = (V.stats.cells || 0) + 1; return true;
    };
  }
  const DETR = [55, 64, 170];
  const BACK = [1000, 3000, 8000, 15000];
  function getTile(T) {
    T.fetching = true; T.retryAt = 0; const t0 = performance.now();
    fetch('map/t/' + T.tx + '_' + T.ty + '.bin').then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).then(b => {
      T.fetching = false; T.fails = 0; if (tiles.get(T.k) !== T) return; V.stats.bytes = (V.stats.bytes || 0) + b.byteLength; V.stats.tiles = (V.stats.tiles || 0) + 1; V.stats.load = Math.max(V.stats.load || 0, performance.now() - t0); jobs.push({ T, bld: 1, step: tileJob(T, b) });
    }).catch(() => { T.fetching = false; T.fails = (T.fails || 0) + 1; T.retryAt = performance.now() + BACK[Math.min(BACK.length - 1, T.fails - 1)]; });
  }
  function wantTile(tx, ty) {
    const k = tx + ty * 64; if (tiles.has(k) || tx < 0 || ty < 0 || tx >= W.meta.tx || ty >= W.meta.ty) return; const T = { tx, ty, g: new THREE.Group(), ready: false, roads: false, k, fails: 0, retryAt: 0, fetching: false, cells: [] }; for (let i = 0; i < CN * CN; i++) T.cells.push({ b: [], poles: [], m: null, l: null, job: false, cancel: false, x: (tx + (i % CN + 0.5) / CN) * TILE, z: -(ty + (((i / CN) | 0) + 0.5) / CN) * TILE }); T.g.updateMatrixWorld = function () {}; T.g.matrixAutoUpdate = false; tiles.set(k, T); scene.add(T.g); jobs.push({ T, step: roadJob(T) });
    if (!V.tileSet) V.tileSet = new Set(W.meta.tiles); if (!V.tileSet.has(tx + ty * W.meta.tx)) { jobs.push({ T, bld: 1, step: tileJob(T, null) }); return; }
    getTile(T);
  }
  function dropTile(T) { scene.remove(T.g); T.g.traverse(o => { if (o.geometry && o.geometry !== treeG && !(lowL && o.geometry === lowL.geo) && !o.userData.keepGeo && !(o.isInstancedMesh && o.material !== mats.glow && o.material !== mats.tree)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); tiles.delete(T.k); }
  V.pending = () => { let n = 0; for (const t of tiles.values()) if (!t.ready && !t.fails) n++; return n; };
  // 'ok', 'load' (tiles near you are still on their way) or 'retry' (a download near you failed and is being tried again)
  V.mapState = () => V.mapSt || 'ok';
  // run queued build steps, nearest tile first, for at most `ms` of this frame
  let lastWhat = '';
  function runJobs(px, pz, ms) {
    const t0 = performance.now(), dead = t0 + ms; let guard = 0;
    while (jobs.length && guard++ < 400) {
      let bi = -1, bd = 1e18; for (let i = 0; i < jobs.length; i++) { const j = jobs[i], T = j.T; if (tiles.get(T.k) !== T) { jobs.splice(i--, 1); continue; } if (j.bld && !T.roads) continue; const d = j.cell ? 500 + Math.hypot(j.cell.x - px, j.cell.z - pz) : Math.hypot((T.tx + 0.5) * TILE - px, -(T.ty + 0.5) * TILE - pz) + (T.roads ? 150 : 0); if (d < bd) { bd = d; bi = i; } }
      if (bi < 0) break; const j = jobs[bi], s0 = performance.now(), dn = j.step(dead), sd = performance.now() - s0; lastWhat = (j.cell ? 'cell' : j.bld ? 'b' : 'r') + (j.T.dbg || '') + ':' + sd.toFixed(0); if (sd > (V.stats.step || 0)) { V.stats.step = sd; V.stats.stepWhat = (j.bld ? 'b' : 'r') + (j.T.dbg || ''); } if (dn) jobs.splice(jobs.indexOf(j), 1); if (performance.now() >= dead) break;
    }
    const el = performance.now() - t0; V.stats.build = Math.max(V.stats.build || 0, el); V.stats.jobMs = el; V.stats.jobWhat = lastWhat;
  }
  V.jobs = () => jobs.length; V.tiles = tiles;
  // ---------- frame ----------
  const drops = []; let revealN = 0;
  function reveal(m, want) { if (!m) return; if (want && !m.userData.up) { if (revealN > 0) { revealN--; m.userData.up = 1; m.visible = true; } else m.visible = false; } else m.visible = want; }
  const camS = { x: 0, y: 4, z: 0, yaw: 0, pitch: 0.3, d: 6 };
  V.camYaw = 0; V.camPitch = 0.22;
  V.frame = function (S, me, dt, alpha) {
    if (!V.ready) return; if (!edgeTile) bucket();
    const AC = window.KKActors; AC.setAlpha(alpha); const P = S.P[me], inV = P.v >= 0, o = inV ? S.V[P.v] : P, ip = AC.at(inV ? 'V' : 'P', inV ? P.v : me, o), ipa = ip.a, ipz = ip.z, px = X(ip.x), pz = Z(ip.y), tcx = Math.floor(px / TILE), tcy = Math.floor(-pz / TILE);
    // tiles near the player: load, then pick the level of detail
    const far = scene.fog.far, rT = Math.ceil(far / TILE);
    for (let dy = -rT; dy <= rT; dy++) for (let dx = -rT; dx <= rT; dx++) { const cx = (tcx + dx + 0.5) * TILE, cz = -(tcy + dy + 0.5) * TILE; if (Math.hypot(cx - px, cz - pz) < far + 360) wantTile(tcx + dx, tcy + dy); }
    // a tile right around you that is not built yet gets a bigger share of the frame; far ones only a sliver
    let st = 0, nearGap = false; const nowMs = performance.now(); revealN = 1;
    for (const T of tiles.values()) { const cx = (T.tx + 0.5) * TILE, cz = -(T.ty + 0.5) * TILE, d = Math.hypot(cx - px, cz - pz); if (d > far + 900) { drops.push(T); continue; }
      if (!T.ready) { if (d < far + 360) { if (T.fails) st = 2; else if (!st && d < TILE * 1.2) st = 1; if (d < TILE * 0.9) nearGap = true; if (T.retryAt && !T.fetching && nowMs > T.retryAt) getTile(T); } continue; } if (T.det) for (let k = 0; k < 4; k++) { const qx = (T.tx + ((k & 1) + 0.5) / 2) * TILE, qz = -(T.ty + ((k >> 1) + 0.5) / 2) * TILE, dq = Math.hypot(qx - px, qz - pz), near = dq < [190, 190, 380][V.q], seen = dq < far + 190, de = T.det[k], ro = T.roof[k]; reveal(ro, near); reveal(de, near); const up = (!de || de.userData.up) && (!ro || ro.userData.up); reveal(T.mass[k], seen && (!near || !up)); } T.g.visible = d < far + 360; if (T.treeM) T.treeM.visible = d < [300, 380, 600][V.q]; if (T.lampM) T.lampM.visible = d < [300, 420, 700][V.q]; if (T.glow) T.glow.visible = V.tod > 0 && d < [300, 420, 700][V.q]; if (T.cone) T.cone.visible = V.tod > 0 && d < [0, 330, 520][V.q];
      if (d < 560) { const rin = V.noDet ? -99 : DETR[V.q]; for (let ci = 0; ci < T.cells.length; ci++) { const c = T.cells[ci]; if (!c.b.length && !c.poles.length) continue; const dc = Math.hypot(c.x - px, c.z - pz); if (dc < rin) { if (!c.m && !c.l && !c.job) { c.job = true; c.cancel = false; jobs.push({ T, cell: c, step: cellJob(T, c) }); } else if (c.job) c.cancel = false; } else if (dc > rin + 45 && (c.m || c.l || c.job)) dropCell(T, c); } } }
    while (drops.length) dropTile(drops.pop()); V.mapSt = st === 2 ? 'retry' : st === 1 ? 'load' : 'ok'; if (jobs.length) runJobs(px, pz, V.boot ? 40 : nearGap ? 9 : 4);
    // camera: behind and above; pulled in if a wall is in the way
    const heading = ipa * Math.PI / 2048, spd = inV ? Math.abs(o.sp) / 68.27 : 0, port = cam.aspect < 1;
    // auto camera: swings behind the way you are going by itself; a look-drag takes over and it drifts back 1.5 s after you let go
    { const mv = Math.hypot(px - (camS.px || px), pz - (camS.pz || pz)) / Math.max(dt, 0.001); camS.px = px; camS.pz = pz; camS.mv = (camS.mv || 0) + (Math.min(mv, 40) - (camS.mv || 0)) * Math.min(1, dt * 6);
      let d = heading - Math.PI - V.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const free = V.camAuto !== false && !V.dragging && performance.now() - (V.dragT || 0) > 1500, ad = Math.abs(d);
      let lk = 0; if (inV) { const tr = Math.atan2(Math.sin(heading - (camS.ph === undefined ? heading : camS.ph)), Math.cos(heading - (camS.ph === undefined ? heading : camS.ph))) / Math.max(dt, 0.001); lk = Math.max(-0.22, Math.min(0.22, tr * 0.16)) * Math.min(1, spd / 6); } camS.ph = heading; camS.lk = (camS.lk || 0) + (lk - (camS.lk || 0)) * Math.min(1, dt * 4);
      if (free) { if (inV) { if (camS.mv > 0.6 || ad > 0.5) V.camYaw += d * Math.min(1, dt * (2.4 + spd * 0.3)); }
        else if (camS.mv > 0.8 && ad < 2.6) V.camYaw += d * Math.min(1, dt * 2.6) * (ad > 2.1 ? (2.6 - ad) * 2 : 1); } // running straight at the camera does not spin it
    }
    const big = inV ? ({ 9: 7, 8: 3.5, 11: 2.5, 4: 1.2, 5: 1.5, 6: 1.5, 7: 1.5, 12: 1.6 })[o.k] || 0 : 0; const yaw = V.camYaw + (inV ? camS.lk || 0 : 0), want = (inV ? 5.4 + big * 0.85 + spd * 0.13 : 4.6) * (V.zoom || 1) * (port ? 1.45 : 1), pitch = V.camPitch + (inV ? -0.02 + big * 0.012 : 0) + (port ? 0.06 : 0), hy = inV ? 1.45 + big * 0.16 : 1.6 + ipz / PU;
    let dist = want; const cx = Math.cos(yaw), cz = -Math.sin(yaw);
    for (let s = 1; s <= 8; s++) { const dd = want * s / 8, qx = px + cx * dd * Math.cos(pitch), qz = pz + cz * dd * Math.cos(pitch); const d2 = dd + 1.6; if (W.blk(qx * PU, -qz * PU) || (s < 8 && W.blk((px + cx * d2 * Math.cos(pitch)) * PU, -(pz + cz * d2 * Math.cos(pitch)) * PU))) { dist = Math.max(1.2, want * (s - 1) / 8 - 0.3); break; } }
    camS.d += (dist - camS.d) * Math.min(1, dt * (dist < camS.d ? 14 : 3));
    const ty = hy + Math.sin(pitch) * camS.d + (want - camS.d) * 0.25, tx = px + cx * camS.d * Math.cos(pitch), tz = pz + cz * camS.d * Math.cos(pitch), k = Math.min(1, dt * 12);
    camS.x += (tx - camS.x) * k; camS.y += (ty - camS.y) * k; camS.z += (tz - camS.z) * k; if (Math.hypot(tx - camS.x, tz - camS.z) > 30) { camS.x = tx; camS.y = ty; camS.z = tz; }
    // a bump of shake when the vehicle hits something, a faint tremble at speed
    if (inV && camS.ls - spd > 5) camS.sh = Math.min(0.5, (camS.ls - spd) * 0.03); camS.ls = spd; camS.sh = Math.max(0, (camS.sh || 0) - dt * 1.4); const shk = (camS.sh || 0) + (inV ? Math.max(0, spd - 17) * 0.0016 : 0), tn = performance.now() * 0.001;
    cam.position.set(camS.x + Math.sin(tn * 47) * shk * 0.5, camS.y + Math.sin(tn * 61 + 1) * shk * 0.6, camS.z + Math.sin(tn * 53 + 2) * shk * 0.5); cam.lookAt(px, hy + 0.2, pz); const fov = 58 + Math.min(16, spd * 0.6); if (Math.abs(cam.fov - fov) > 0.3) { cam.fov += (fov - cam.fov) * 0.1; cam.updateProjectionMatrix(); }
    sun.position.set(px + V.sunDir.x * 120, V.sunDir.y * 120, pz + V.sunDir.z * 120); sun.target.position.set(px, 0, pz); skyM.position.set(px, 0, pz); ground.position.set(Math.round(px / 11.8) * 11.8, 0, Math.round(pz / 11.8) * 11.8);
    window.KKActors.frame(S, me, dt, px, pz); { const FX = V.noFx ? null : window.KKFx; if (FX) { if (!FX.ready && window.KKActors.Parts && V.mats) { try { FX.init(V); FX.tod(V.tod); } catch (e) { console.warn('effects did not start', e); window.KKFx = null; } } if (FX.ready) { try { FX.frame(S, dt); } catch (e) { console.warn('effects stopped', e); window.KKFx = null; } } } }
    const now = performance.now() / 1000; for (const b of beacons) { const on = b.userData.on, r = b.userData.ring; r.visible = on; if (on) { const d = Math.hypot(b.position.x - px, b.position.z - pz), f = Math.max(0, Math.min(1, (d - 8) / 17)); b.visible = f > 0.02; b.material.opacity = (0.5 + 0.14 * Math.sin(now * 4)) * f; r.material.opacity = 0.6 + 0.25 * Math.sin(now * 4); } else b.visible = false; } for (const s of sam) if (s.visible) s.rotation.y = now * 2;
    // speed blur only when really moving; the grade runs through the same pass (Fastest: the renderer's own tone mapping, no pass)
    blurAmt += ((inV && V.q > 1 ? Math.max(0, Math.min(1, (spd - 13) / 16)) * 0.5 : 0) - blurAmt) * Math.min(1, dt * 3);
    if (post && V.q > 1 && !V.noPost) { post.mat.uniforms.uBlur.value = blurAmt; R.setRenderTarget(post.rt); R.render(scene, cam); V.stats.calls = R.info.render.calls; V.stats.tris = R.info.render.triangles; R.setRenderTarget(null); R.render(post.sc, post.cam); } else {
    R.render(scene, cam); V.stats.calls = R.info.render.calls; V.stats.tris = R.info.render.triangles; } const inf = R.info.render; V.stats.tex = R.info.memory.textures; V.stats.geo = R.info.memory.geometries; V.px = px; V.pz = pz;
  };
  V.project = function (x, y, h) { const v = new THREE.Vector3(X(x), h, Z(y)).project(cam); return v.z > 1 || v.z < -1 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z]; };
  // ---------- markers ----------
  V.setBeacons = function (list) { // [[x, y, colour, radius m]...] in PU
    while (beacons.length < list.length) { const m = new THREE.Mesh(beamGeo || (beamGeo = new THREE.CylinderGeometry(1, 1, 22, 12, 1, true)), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, fog: false })), r = new THREE.Mesh(ringGeo || (ringGeo = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 })); r.renderOrder = 5; scene.add(m, r); m.userData.ring = r; beacons.push(m); }
    beacons.forEach((b, i) => { const l = list[i], r = b.userData.ring; b.userData.on = !!l; if (l) { const rad = l[3] || 3, br = Math.max(0.9, Math.min(2.2, rad * 0.4)); b.position.set(X(l[0]), 11, Z(l[1])); b.material.color.set(l[2]); b.scale.set(br, 1, br); r.position.set(X(l[0]), 0.2, Z(l[1])); r.material.color.set(l[2]); r.scale.set(rad, 1, rad); } else { b.visible = false; r.visible = false; } });
  };
  V.setRoute = function (pts) { if (routeM) { scene.remove(routeM); routeM.geometry.dispose(); routeM = null; } if (!pts || pts.length < 4) return; const G = Geo(), m = []; for (let i = 0; i < pts.length && i < 1600; i += 2) m.push(X(pts[i]), Z(pts[i + 1])); ribbon(G, m, 0.9, 0.16, 3); routeM = new THREE.Mesh(G.build(), new THREE.MeshBasicMaterial({ color: 0x35c8ff, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); routeM.renderOrder = 5; scene.add(routeM); };
  V.setSamosas = function (S, POI) { if (!sam.length) { const g = new THREE.ConeGeometry(0.5, 0.7, 3), m = new THREE.MeshLambertMaterial({ color: 0xffc21f, emissive: 0xa86a00 }); for (const n of POI.sam) { const s = new THREE.Mesh(g, m); s.position.set(X(W.NX[n]), 1.2, Z(W.NY[n])); scene.add(s); sam.push(s); } } sam.forEach((s, i) => { s.visible = !S.got[i] && Math.hypot(s.position.x - (V.px || 0), s.position.z - (V.pz || 0)) < 400; }); };
  // a painted board with Hindi over English
  V.board = function (hi, en, bg, fg, w, h) { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(6, 6, c.width - 12, c.height - 12); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const big = c.height * (en ? 0.46 : 0.6); g.font = '800 ' + big + 'px ' + Art.FONT; let s = 1; const mw = g.measureText(hi).width; if (mw > c.width - 40) s = (c.width - 40) / mw; g.font = '800 ' + big * s + 'px ' + Art.FONT; g.fillText(hi, c.width / 2, c.height * (en ? 0.36 : 0.52)); if (en) { g.font = '800 ' + c.height * 0.2 + 'px Nunito, sans-serif'; g.fillText(en, c.width / 2, c.height * 0.78); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: V.tod ? 0.6 : 0.08 })); };
  // the fixed set pieces around Bimal Pan Palace and the name arches at each locality
  // the railway: real track lines as a gravel bed with two rails (view only)
  V.setRail = function (lines) {
    const G = Geo(), bed = new THREE.Color(0x6e6258), steel = new THREE.Color(0xc4c8cc);
    for (const l of lines) { const p = []; for (let i = 0; i < l.length; i += 2) p.push(l[i], -l[i + 1]); if (p.length < 4) continue; ribbon(G, p, 1.7, 0.035, 4, bed); const a = [], b = []; for (let i = 0; i < p.length; i += 2) { const j = Math.min(p.length - 4, i), dx = p[j + 2] - p[j], dz = p[j + 3] - p[j + 1], d = Math.hypot(dx, dz) || 1; a.push(p[i] + dz / d * 0.72, p[i + 1] - dx / d * 0.72); b.push(p[i] - dz / d * 0.72, p[i + 1] + dx / d * 0.72); } ribbon(G, a, 0.09, 0.11, 4, steel); ribbon(G, b, 0.09, 0.11, 4, steel); }
    const m = new THREE.Mesh(G.build(), new THREE.MeshLambertMaterial({ vertexColors: true })); m.frustumCulled = false; scene.add(m); V.stats.railTris = G.k / 3;
  };
  V.setPieces = function (POI) {
    if (setp) return; setp = new THREE.Group(); scene.add(setp);
    const front = (p, cell, wide, hi, en, bg, fg, up) => { const g = new THREE.Group(), a = (p[2] || 0) * Math.PI / 2048, G = Geo(), w = wide * 5, col = new THREE.Color(0xfff4e0); wallQuad(G, -w, 0, w, 0, 0, 3.1, Art.facadeUV(cell, wide), col, 0, 1); if (up != null) wallQuad(G, -w, 0, w, 0, 3.1, 6.2, Art.facadeUV(up, wide), col, 0, 1);
      for (const [x0, z0, x1, z1, nx, nz] of [[w, 0, w, -6, 1, 0], [w, -6, -w, -6, 0, -1], [-w, -6, -w, 0, -1, 0]]) wallQuad(G, x0, z0, x1, z1, 0, up != null ? 6.2 : 3.1, fuv(28, 0, 0.6), col, nx, nz); const rc = new THREE.Color(0xb8aa98), hh = up != null ? 6.2 : 3.1, ru = fuv(28, 0.2, 0.2); for (const [x, z] of [[-w, 0], [w, 0], [w, -6], [-w, 0], [w, -6], [-w, -6]]) G.add(x, hh, z, 0, 1, 0, ru[0], ru[1], rc);
      const m = new THREE.Mesh(G.build(), mats.wall); m.castShadow = true; g.add(m); const b = V.board(hi, en, bg, fg, Math.min(w * 1.7, 9), 1.5); b.position.set(0, (up != null ? 6.2 : 3.1) + 0.9, 0.1); g.add(b);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.12, 2.2), new THREE.MeshLambertMaterial({ map: V.tex(64, 8, (c, cw, ch) => { for (let i = 0; i < 8; i++) { c.fillStyle = i & 1 ? '#fff6e6' : bg; c.fillRect(i * 8, 0, 8, ch); } }, wide * 2, 1) })); aw.position.set(0, 2.95, 1.1); aw.rotation.x = 0.22; aw.castShadow = true; g.add(aw);
      g.position.set(X(p[0]), 0, Z(p[1])); g.rotation.y = a + Math.PI / 2; g.translateZ(-1.2); setp.add(g); return g; };
    const bim = front(POI.bimal, 44, 2, 'बिमल पान पैलेस', 'BIMAL PAN PALACE', '#6a2ad0', '#ffe14a', 40);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.5), new THREE.MeshLambertMaterial({ color: 0x8a5a34 })); bench.position.set(-7.6, 0.5, 1.75); bim.add(bench); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.45), bench.material); l.position.set(-7.6 + s * 0.95, 0.25, 1.75); bim.add(l); }
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(9, 5).rotateX(-Math.PI / 2), mats.glow); lamp.position.set(0, 0.14, 2.6); lamp.userData.night = 1; bim.add(lamp);
    const PC = POI.pieces; front(PC[1][0], 32, 1, 'पुलिस चौकी', 'POLICE CHOWKI', '#17307a', '#ffe14a', 43); front(PC[2][0], 35, 1, 'बबलू मोटर्स', 'BABLOO MOTORS', '#d83a2a', '#fff6d6'); front(PC[3][0], 36, 1, 'नया फैशन', 'NAYA FASHION', '#d02a7a', '#fff6d6'); front(PC[4][0], 37, 1, 'ऑटो स्टैंड', 'AUTO STAND', '#f4b000', '#2a1a00');
    // locality arches: two posts and a name board over the road nearest each locality's centre
    for (const l of W.meta.loc || []) { const n = W.near(l[1] * PU, l[2] * PU, 2); if (!n) continue; labels.push({ name: l[0], hw: W.wid[W.EC[n.e]] / 2 + 0.6, a: Math.atan2(-n.dy, n.dx), x: X(n.x), z: Z(n.y), g: null }); }
    V.setTod(V.tod);
  };
  let postM = null, postG = null;
  function arch(L) { const g = new THREE.Group(); postM = postM || new THREE.MeshLambertMaterial({ color: 0xd8482a }); postG = postG || new THREE.CylinderGeometry(0.16, 0.16, 6.4, 8); for (const s of [-1, 1]) { const p = new THREE.Mesh(postG, postM); p.position.set(0, 3.2, s * L.hw); g.add(p); } const b = V.board(L.name, '', '#1c7a4a', '#fff6d6', L.hw * 2, 1.2); b.position.set(0.06, 5.8, 0); b.rotation.y = Math.PI / 2; g.add(b); const b2 = new THREE.Mesh(b.geometry, b.material); b2.position.set(-0.06, 5.8, 0); b2.rotation.y = -Math.PI / 2; g.add(b2); g.position.set(L.x, 0, L.z); g.rotation.y = L.a; g.userData.board = b; setp.add(g); return g; }
  let cullN = 0;
  V.cull = () => { if (cullN++ % 6) return; let made = 0; for (const L of labels) { const d = Math.hypot(L.x - V.px, L.z - V.pz); if (d < 420) { if (!L.g && !made) { L.g = arch(L); made = 1; } if (L.g) L.g.visible = true; } else if (L.g) { if (d > 800) { const b = L.g.userData.board; setp.remove(L.g); b.geometry.dispose(); b.material.map.dispose(); b.material.dispose(); L.g = null; } else L.g.visible = false; } } if (setp) setp.traverse(o => { if (o.userData.night) o.visible = V.tod > 0; }); };
  window.KKView = V;
})();
