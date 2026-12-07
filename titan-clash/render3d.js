/* Titan Clash 3D renderer. Draws the deterministic fight state with three.js.
   Body and animations: Quaternius Universal Animation Library (CC0) plus KayKit Character Animations (CC0),
   retargeted and baked into assets/fighter-glb.js. Everything else here is built in code. */
window.makeR3 = function (api) {
  'use strict';
  const T = window.T3; if (!T) return null;
  const { THREE } = T;
  const { CH, CM, FP, raging, poseOf } = api;
  const RAD = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion();
  const canvas = document.getElementById('gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environment = envTex; scene.environmentIntensity = 0.28;
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x221111, 0.8); scene.add(hemi);
  const mobile = matchMedia('(pointer:coarse)').matches;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.castShadow = true; key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -1.5, near: 0.5, far: 40 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xff8844, 2.0); scene.add(rim, rim.target);
  const fill = new THREE.DirectionalLight(0x8899ff, 0.35); scene.add(fill, fill.target);
  let W = 2, H = 2, quality = api.quality(), composer = null, bloom = null;
  function mkComposer() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new T.EffectComposer(renderer, rt); composer.addPass(new T.RenderPass(scene, cam));
    bloom = new T.UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.4, 0.95); composer.addPass(bloom); composer.addPass(new T.OutputPass());
  }
  function applyQuality() {
    const hi = quality !== 'low';
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? (mobile ? 1.5 : 1.75) : 1));
    renderer.shadowMap.enabled = hi; key.castShadow = hi;
    if (hi && !composer) mkComposer();
    resize(W, H);
    scene.traverse(o => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach(x => x.needsUpdate = true); } });
  }
  function resize(w, h) {
    W = w; H = h; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  }

  /* ---------- helpers ---------- */
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  function canvasTex(w, h, draw, o = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
    t.anisotropy = 8; return t;
  }
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.6, metalness: o.m ?? 0, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.flat ? { flatShading: true } : {}), ...(o.side ? { side: o.side } : {}) });
  const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  function taper(pts, r, seg = 18) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
    const g = new THREE.TubeGeometry(curve, seg, r, 10, false);
    const pos = g.attributes.position, uv = g.attributes.uv, v = V();
    for (let i = 0; i < pos.count; i++) { const u = uv.getX(i), P = curve.getPointAt(u); v.fromBufferAttribute(pos, i).sub(P).multiplyScalar(Math.max(0.06, 1 - u * 0.94)).add(P); pos.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  }
  const glowTex = canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const streakTex = canvasTex(128, 16, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2, h / 2.4, 0, 0, 7); x.fill(); });
  const ringTex = canvasTex(128, 128, (x, w) => { x.strokeStyle = '#fff'; x.lineWidth = 10; x.shadowColor = '#fff'; x.shadowBlur = 12; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke(); });

  /* ---------- particles ---------- */
  function mkPS(max, size, additive) {
    const geo = new THREE.BufferGeometry(); const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive, opacity: additive ? 1 : 0.55 });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    const P = []; for (let i = 0; i < max; i++) P.push({ life: 0 });
    let next = 0;
    return {
      add(x, y, z, vx, vy, vz, life, c, grav = 0, drag = 0.98) { const p = P[next]; next = (next + 1) % max; Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, r: c.r, g: c.g, b: c.b, grav, drag }); },
      update(dt) {
        for (let i = 0; i < max; i++) {
          const p = P[i];
          if (p.life <= 0) { pos[i * 3 + 1] = -999; continue; }
          p.life -= dt; p.vy -= p.grav * dt; p.vx *= p.drag; p.vy *= p.drag; p.vz *= p.drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          const k = Math.max(0, p.life / p.max);
          pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; col[i * 3] = p.r * k; col[i * 3 + 1] = p.g * k; col[i * 3 + 2] = p.b * k;
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      },
      clear() { P.forEach(p => p.life = 0); }
    };
  }
  const sparks = mkPS(900, 0.07, true), glows = mkPS(400, 0.45, true), dust = mkPS(300, 0.9, false);
  const sprites = [];
  for (let i = 0; i < 48; i++) { const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); const s = new THREE.Sprite(m); s.visible = false; s.userData = { life: 0 }; scene.add(s); sprites.push(s); }
  let spI = 0;
  function sprite(tex, x, y, z, sx, sy, grow, life, color, rot = 0) {
    const s = sprites[spI]; spI = (spI + 1) % sprites.length; s.material.map = tex; s.material.color.set(color); s.material.rotation = rot; s.material.opacity = 1;
    s.position.set(x, y, z); s.scale.set(sx, sy, 1); s.visible = true; s.userData = { life, max: life, grow, sx, sy }; s.material.needsUpdate = true;
  }
  function updSprites(dt) { for (const s of sprites) { const u = s.userData; if (!s.visible) continue; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; } const k = 1 - u.life / u.max; s.scale.set(u.sx * (1 + k * u.grow), u.sy * (1 + k * u.grow * 0.4), 1); s.material.opacity = Math.min(1, (u.life / u.max) * 1.6); } }
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  shock.rotation.x = -Math.PI / 2; shock.visible = false; scene.add(shock); let shockT = 0;

  /* ---------- stages ---------- */
  const stages = {};
  function lanternString(g, x0, x1, y, z) {
    const lm = std(0xff8a3d, { e: 0xff5a10, ei: 3 });
    for (let x = x0; x <= x1; x += 2.1) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), lm); l.scale.y = 1.35; l.position.set(x, y, z); g.add(l); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), std(0x2a1a10)); cap.position.set(x, y + 0.36, z); g.add(cap); }
  }
  function stageTemple() {
    seed = 11; const g = new THREE.Group();
    const bg = canvasTex(8, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#160828'); gr.addColorStop(0.42, '#4e1a46'); gr.addColorStop(0.7, '#c4503a'); gr.addColorStop(0.86, '#ffa552'); gr.addColorStop(1, '#ffd08a'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
    const sun = new THREE.Mesh(new THREE.CircleGeometry(10, 48), glowMat(0xffc36a)); sun.position.set(26, 6, -150); g.add(sun);
    const mm = std(0x3b1636, { r: 1, flat: true }), mm2 = std(0x5a2240, { r: 1, flat: true });
    for (let i = 0; i < 18; i++) { const h = 14 + rnd() * 30; const m = new THREE.Mesh(new THREE.ConeGeometry(10 + rnd() * 16, h, 5 + ((rnd() * 3) | 0)), i % 2 ? mm : mm2); m.position.set(-130 + i * 15 + rnd() * 8, h / 2 - 4, -95 - rnd() * 35); m.rotation.y = rnd() * 3; g.add(m); }
    const tile = canvasTex(512, 512, (x, w) => { x.fillStyle = '#2a1d16'; x.fillRect(0, 0, w, w); const s = w / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = `hsl(${22 + rnd() * 8},${14 + rnd() * 10}%,${34 + rnd() * 10}%)`; x.fillRect(i * s + 4, j * s + 4, s - 8, s - 8); for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,230,200'},${rnd() * 0.07})`; x.beginPath(); x.arc(i * s + rnd() * s, j * s + rnd() * s, 1 + rnd() * 9, 0, 7); x.fill(); } } }, { repeat: [10, 5] });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 22), new THREE.MeshStandardMaterial({ map: tile, roughness: 0.82 })); floor.rotation.x = -Math.PI / 2; floor.position.z = -3; floor.receiveShadow = true; g.add(floor);
    const step = std(0x5c4a3e, { r: 0.9 });
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(44, 0.3, 1.2), step); s.position.set(0, -0.15 - i * 0.3, 8.6 + i * 1.2); s.receiveShadow = true; g.add(s); }
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), std(0x1e1424, { r: 1 })); grass.rotation.x = -Math.PI / 2; grass.position.set(0, -1.4, -80); g.add(grass);
    const pm = std(0x9a1c14, { r: 0.45 }), gm = std(0xc9a227, { r: 0.3, m: 0.85 }), base = std(0x3c2e26, { r: 0.9 }), dark = std(0x24161e, { r: 0.7 });
    for (let i = -5; i <= 5; i++) {
      const x = i * 4.2; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 6.4, 24), pm); p.position.set(x, 3.2, -7); p.castShadow = true; g.add(p);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.35, 24), base); b.position.set(x, 0.17, -7); g.add(b);
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.85), gm); c.position.set(x, 6.45, -7); g.add(c);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(48, 0.5, 0.9), pm); beam.position.set(0, 6.8, -7); g.add(beam);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(48, 0.14, 0.95), gm); beam2.position.set(0, 6.5, -7); g.add(beam2);
    const roofShape = new THREE.Shape(); roofShape.moveTo(-1, 0); roofShape.quadraticCurveTo(2.5, 0.2, 4.2, -1.1); roofShape.lineTo(4.2, -0.8); roofShape.quadraticCurveTo(2.4, 0.6, -1, 0.7); roofShape.lineTo(-1, 0);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 48, bevelEnabled: false }), dark); roof.rotation.y = Math.PI / 2; roof.position.set(-24, 7.0, -7.8); g.add(roof);
    lanternString(g, -18.9, 18.9, 5.3, -6.4);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(48, 7), std(0x3a1d1d, { r: 0.95 })); wall.position.set(0, 3.5, -8.2); g.add(wall);
    for (let i = -5; i < 5; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), std(0x1a0e0e, { r: 1 })); d.position.set(i * 4.2 + 2.1, 2.1, -8.15); g.add(d); const lat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.6), std(0x6a3018, { e: 0xff7a20, ei: 0.22, r: 1 })); lat.position.set(i * 4.2 + 2.1, 2.2, -8.12); g.add(lat); }
    const pl = [-8.4, 0, 8.4].map(x => { const l = new THREE.PointLight(0xffa050, 6, 12, 2); l.position.set(x, 4.6, -5.6); g.add(l); return l; });
    return {
      g, bg, fog: new THREE.Fog(0x5a2240, 30, 170), key: [0xffd3a8, 2.1], rim: [0xff6a2a, 1.5], hemi: [0xffd0c0, 0x2a1020, 0.32], exp: 0.85, bloom: 0.35,
      update(t) { pl.forEach((l, i) => l.intensity = 5.5 + Math.sin(t * 7 + i * 2) * 0.8 + Math.sin(t * 13 + i) * 0.5); if (rnd() < 0.25) glows.add(-12 + rnd() * 24, 7, -2 + rnd() * 6, 0.3, -0.5, 0.05, 7, { r: 0.9, g: 0.35, b: 0.45 }, 0, 0.999); }
    };
  }
  function stageHarbor() {
    seed = 23; const g = new THREE.Group();
    const bg = canvasTex(8, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#04060f'); gr.addColorStop(0.55, '#121433'); gr.addColorStop(0.82, '#3a1d4a'); gr.addColorStop(1, '#6a2a52'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(5, 48), glowMat(0xf2eedc)); moon.position.set(-40, 34, -150); g.add(moon);
    const win = canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let yy = 4; yy < h; yy += 8) for (let xx = 3; xx < w; xx += 7) if (rnd() < 0.42) { x.fillStyle = rnd() < 0.75 ? '#ffcf7a' : '#5ae8ff'; x.fillRect(xx, yy, 4, 5); } }, { repeat: [1, 1] });
    const bm = new THREE.MeshStandardMaterial({ color: 0x10142a, roughness: 0.6, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.5 });
    for (let i = 0; i < 70; i++) { const w = 4 + rnd() * 8, h = 10 + rnd() * 45, d = 4 + rnd() * 6; const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bm); b.position.set(-140 + i * 4.2 + rnd() * 3, h / 2 - 2, -60 - rnd() * 60); g.add(b); }
    const ref = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = rnd() < 0.7 ? 'rgba(255,200,110,.5)' : 'rgba(80,230,255,.5)'; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 6 + rnd() * 30); } }, { repeat: [24, 3] });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.MeshStandardMaterial({ color: 0x050a18, roughness: 0.12, metalness: 0.9, emissive: 0xffffff, emissiveMap: ref, emissiveIntensity: 0.55 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, -0.9, -86); g.add(water);
    const plank = canvasTex(512, 512, (x, w) => { for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(${24 + rnd() * 10},${28 + rnd() * 12}%,${20 + rnd() * 9}%)`; x.fillRect(0, i * 64, w, 62); for (let k = 0; k < 30; k++) { x.strokeStyle = `rgba(0,0,0,${0.08 + rnd() * 0.12})`; x.lineWidth = 1 + rnd() * 2; x.beginPath(); const yy = i * 64 + rnd() * 62; x.moveTo(0, yy); x.bezierCurveTo(w * 0.3, yy + rnd() * 6 - 3, w * 0.6, yy + rnd() * 6 - 3, w, yy); x.stroke(); } x.fillStyle = '#0c0705'; x.fillRect(0, i * 64 + 62, w, 2); } }, { repeat: [3, 10] });
    plank.rotation = Math.PI / 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 14), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.55, metalness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 1; floor.receiveShadow = true; g.add(floor);
    const pm = std(0x2a1a12, { r: 0.8 });
    for (let i = -10; i <= 10; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 12), pm); p.position.set(i * 2.2, -0.2, -6.05); g.add(p); }
    const cols = [0xb0322a, 0x1f5fa8, 0x2f7a4a, 0xc98a2a];
    [[-11, -4, 0], [-11, -4, 2.62], [-14, -2.5, 0], [11.5, -4.5, 0], [14, -3, 0], [12.5, -4.2, 2.62]].forEach(([x, z, y], i) => { const c = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.5), std(cols[i % 4], { r: 0.55, m: 0.4 })); c.position.set(x, 1.3 + y, z); c.rotation.y = (rnd() - 0.5) * 0.3; c.castShadow = c.receiveShadow = true; g.add(c); });
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), std(0x6a4a2a, { r: 0.9 })); c.position.set((i < 3 ? -7.5 : 7.5) + (rnd() - 0.5) * 2, 0.5 + (i % 3 === 2 ? 1 : 0), -3.8 + rnd()); c.rotation.y = rnd(); c.castShadow = true; g.add(c); }
    const sign = (txt, col, x, y, z, s) => { const t = canvasTex(512, 128, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.font = '900 96px Bungee, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = col; c.shadowBlur = 24; c.fillStyle = col; c.fillText(txt, w / 2, h / 2 + 6); c.fillStyle = '#fff'; c.shadowBlur = 0; c.globalAlpha = 0.6; c.fillText(txt, w / 2, h / 2 + 6); });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4 * s, s), new THREE.MeshBasicMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, toneMapped: false, depthWrite: false })); m.position.set(x, y, z); g.add(m); return m; };
    const s1 = sign('TITAN', '#ff3fa4', -7, 5.3, -15.4, 1.6), s2 = sign('CLASH', '#22e0ff', 7, 5.0, -15.9, 1.6);
    const wh = std(0x1a1e34, { r: 0.7 }); [[-7, -16.2], [7, -16.7]].forEach(([x, z]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(11, 4.2, 3), wh); b.position.set(x, 2.1 - 0.9, z - 1.5); g.add(b); });
    const lamp = (x, c) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 10), std(0x222833, { m: 0.8, r: 0.4 })); p.position.set(x, 2.2, -5.2); g.add(p); const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), glowMat(c)); h.position.set(x, 4.45, -5.2); g.add(h); const l = new THREE.PointLight(c, 2.6, 8, 2); l.position.set(x, 4.2, -4.9); g.add(l); return l; };
    const lamps = [lamp(-9, 0xff5ab4), lamp(0, 0xffd08a), lamp(9, 0x3ae0ff)];
    return {
      g, bg, fog: new THREE.Fog(0x15142e, 30, 190), key: [0xa8b8ff, 1.5], rim: [0xff3fa4, 2.0], hemi: [0x8090ff, 0x201020, 0.3], exp: 0.95, bloom: 0.5,
      update(t) { ref.offset.y = (t * 0.02) % 1; const f = Math.sin(t * 23) > 0.96 ? 0.3 : 1; s1.material.opacity = f; lamps[0].intensity = 2.4 * f + 0.2; if (rnd() < 0.6) sparks.add(-10 + rnd() * 20, 9, -3 + rnd() * 9, -0.8, -11, 0, 0.9, { r: 0.35, g: 0.45, b: 0.6 }, 0, 1); }
    };
  }
  function stageMagma() {
    seed = 37; const g = new THREE.Group();
    const bg = canvasTex(8, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0202'); gr.addColorStop(0.5, '#2a0705'); gr.addColorStop(0.82, '#6a1608'); gr.addColorStop(1, '#c2400c'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
    const lavaT = canvasTex(256, 256, (x, w) => { x.fillStyle = '#ff6a00'; x.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(255,220,80,.35)' : 'rgba(120,10,0,.5)'; x.beginPath(); x.arc(rnd() * w, rnd() * w, 3 + rnd() * 22, 0, 7); x.fill(); } }, { repeat: [30, 12] });
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.MeshBasicMaterial({ map: lavaT, color: 0xffffff, toneMapped: false })); lava.rotation.x = -Math.PI / 2; lava.position.set(0, -1.6, -86); g.add(lava);
    const rockT = canvasTex(512, 512, (x, w) => { x.fillStyle = '#231816'; x.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '90,60,50'},${0.1 + rnd() * 0.2})`; x.beginPath(); x.arc(rnd() * w, rnd() * w, 1 + rnd() * 14, 0, 7); x.fill(); } }, { repeat: [8, 4] });
    const crackT = canvasTex(512, 512, (x, w) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, w); x.strokeStyle = '#ff7a10'; x.shadowColor = '#ffb000'; x.shadowBlur = 8; for (let i = 0; i < 14; i++) { x.lineWidth = 1.5 + rnd() * 3; x.beginPath(); let px = rnd() * w, py = rnd() * w; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (rnd() - 0.5) * 120; py += (rnd() - 0.5) * 120; x.lineTo(px, py); } x.stroke(); } }, { repeat: [8, 4] });
    const fm = new THREE.MeshStandardMaterial({ map: rockT, roughness: 0.9, emissive: 0xffffff, emissiveMap: crackT, emissiveIntensity: 1.4 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 18), fm); floor.rotation.x = -Math.PI / 2; floor.position.z = -1; floor.receiveShadow = true; g.add(floor);
    const rm = std(0x1a0f0d, { r: 0.95, flat: true });
    for (let i = 0; i < 40; i++) { const h = 3 + rnd() * 16, r = 1 + rnd() * 3; const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), rm); const far = i < 26; m.position.set(-60 + rnd() * 120, h / 2 - 1.6, far ? -25 - rnd() * 60 : -10.5 - rnd() * 6); m.rotation.set((rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.3); m.castShadow = !far; g.add(m); }
    for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 + rnd() * 0.7, 0), rm); b.position.set((rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 8), 0.2, -4 - rnd() * 4); b.castShadow = true; g.add(b); }
    const pls = [-7, 7].map(x => { const l = new THREE.PointLight(0xff5a10, 22, 16, 2); l.position.set(x, 1.4, -4.5); g.add(l); return l; });
    return {
      g, bg, fog: new THREE.Fog(0x3a0a04, 25, 150), key: [0xffb080, 1.6], rim: [0xff4a10, 2.2], hemi: [0xff8a60, 0x200808, 0.28], exp: 0.92, bloom: 0.55,
      update(t) { lavaT.offset.x = (t * 0.01) % 1; lavaT.offset.y = (t * 0.006) % 1; fm.emissiveIntensity = 1.1 + Math.sin(t * 2) * 0.4; pls.forEach((l, i) => l.intensity = 20 + Math.sin(t * 5 + i * 3) * 4);
        if (rnd() < 0.9) glows.add(-12 + rnd() * 24, -0.2, -6 + rnd() * 9, (rnd() - 0.5) * 0.3, 0.8 + rnd() * 1.2, 0, 3.5, rnd() < 0.5 ? { r: 1, g: 0.45, b: 0.05 } : { r: 1, g: 0.75, b: 0.2 }, -0.05, 0.995); }
    };
  }
  const SB = { temple: stageTemple, harbor: stageHarbor, magma: stageMagma };
  /* Turn a one-sided stage into a walled square arena that works from any camera angle:
     floors are enlarged, nearby scenery is copied to all four sides, the far backdrop turns with the camera. */
  const AW = 6.0; // wall line (m) from the centre
  const WALLS = { temple: { col: 0x6b5646, cap: 0xc9a227, h: 1.05, post: 0x9a1c14 }, harbor: { col: 0x2a3140, cap: 0xffc83d, h: 1.0, post: 0x1f5fa8, rail: 1 }, magma: { col: 0x2a1a16, cap: 0xff6a10, h: 1.15, post: 0x1a0f0d, rock: 1 } };
  function arenaize(k, st) {
    const g = st.g, far = new THREE.Group(), near = [], Y = V(0, 1, 0);
    for (const o of [...g.children]) {
      if (o.isLight) continue;
      const isFloor = o.isMesh && o.geometry.type === 'PlaneGeometry' && Math.abs(o.rotation.x + Math.PI / 2) < 0.01;
      if (isFloor) {
        const pr = o.geometry.parameters, big = pr.width >= 100, size = big ? 520 : 32;
        o.geometry = new THREE.PlaneGeometry(size, size); o.position.x = 0; o.position.z = 0;
        const mp = o.material.map, em = o.material.emissiveMap;
        for (const t of [mp, em]) if (t) { const rx = t.repeat.x, ry = t.repeat.y; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx * size / pr.width, ry * size / pr.height); t.needsUpdate = true; }
        continue;
      }
      const box = new THREE.Box3().setFromObject(o);
      if (box.max.y <= 0.02) { g.remove(o); continue; }
      const c = box.getCenter(V()), r = Math.hypot(c.x, c.z);
      if (r > 25 || o.geometry && o.geometry.type === 'CircleGeometry') { g.remove(o); far.add(o); }
      else near.push(o);
    }
    for (let q = 1; q < 4; q++) { const pv = new THREE.Group(); pv.rotation.y = q * Math.PI / 2; for (const o of near) { const cl = o.clone(); cl.traverse(x => { if (x.isLight) x.visible = false; }); pv.add(cl); } g.add(pv); }
    g.add(far); st.far = far;
    // walls
    const W = WALLS[k], sides = [];
    for (let q = 0; q < 4; q++) {
      const sd = new THREE.Group(); sd.rotation.y = q * Math.PI / 2;
      const m = std(W.col, { r: 0.85, flat: !!W.rock }), cm = std(W.cap, { r: 0.4, m: 0.6, e: W.rock ? W.cap : undefined, ei: W.rock ? 0.8 : 1 }), pm = std(W.post, { r: 0.6 });
      for (const mm of [m, cm, pm]) { mm.transparent = true; }
      if (W.rail) {
        for (let x = -AW; x <= AW + 0.01; x += 1.5) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, W.h, 0.12), pm); p.position.set(x, W.h / 2, -AW - 0.1); sd.add(p); }
        for (const y of [0.35, 0.7, W.h]) { const r = new THREE.Mesh(new THREE.BoxGeometry(AW * 2 + 0.2, 0.07, 0.07), y === W.h ? cm : m); r.position.set(0, y, -AW - 0.1); sd.add(r); }
        const kick = new THREE.Mesh(new THREE.BoxGeometry(AW * 2 + 0.2, 0.18, 0.1), cm); kick.position.set(0, 0.09, -AW - 0.1); sd.add(kick);
      } else if (W.rock) {
        seed = 91 + q; for (let x = -AW; x <= AW + 0.01; x += 0.9) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + rnd() * 0.25, 0), m); b.position.set(x, 0.35 + rnd() * 0.3, -AW - 0.35 - rnd() * 0.15); b.scale.y = 1.2 + rnd() * 0.6; b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); b.castShadow = b.receiveShadow = true; sd.add(b); }
        const glow = new THREE.Mesh(new THREE.BoxGeometry(AW * 2, 0.05, 0.05), cm); glow.position.set(0, 0.03, -AW + 0.05); sd.add(glow);
      } else {
        const w = new THREE.Mesh(new THREE.BoxGeometry(AW * 2 + 0.5, W.h, 0.4), m); w.position.set(0, W.h / 2, -AW - 0.2); w.castShadow = w.receiveShadow = true; sd.add(w);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(AW * 2 + 0.6, 0.1, 0.5), cm); cap.position.set(0, W.h + 0.05, -AW - 0.2); sd.add(cap);
        for (let x = -AW; x <= AW + 0.01; x += 3) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, W.h + 0.25, 0.5), pm); p.position.set(x, (W.h + 0.25) / 2, -AW - 0.2); p.castShadow = true; sd.add(p); }
      }
      sd.userData.n = V(0, 0, -1).applyAxisAngle(Y, q * Math.PI / 2); sd.userData.mats = [m, cm, pm]; sides.push(sd); g.add(sd);
    }
    st.sides = sides;
    // things that can come between the camera and the fighters
    g.updateMatrixWorld(true); st.occ = [];
    g.traverse(o => { if (!o.isMesh || o.parent === far || far.children.includes(o)) return; let p = o; while (p && p !== g) { if (p === far || sides.includes(p)) return; p = p.parent; }
      const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return; const c = b.getCenter(V()), sz = b.getSize(V()); const r = Math.hypot(c.x, c.z);
      if (r < 30 && sz.x < 20 && sz.z < 20 && b.max.y > 0.3) st.occ.push({ o, c, r: Math.max(sz.x, sz.z) / 2 + 0.3, y0: b.min.y }); });
  }
  const _c = V(), _s = V();
  function occlude() {
    const st = stages[curStage]; if (!st || !st.occ) return; const cp = cam.position;
    for (const sd of st.sides) { const outside = cp.x * sd.userData.n.x + cp.z * sd.userData.n.z > AW - 0.4; const op = outside ? 0.14 : 1; for (const m of sd.userData.mats) { m.opacity = op; m.depthWrite = !outside; } }
    _s.set(camS.x, 0, camS.z);
    for (const q of st.occ) { // hide anything near the line from the camera to the fighters
      const ax = cp.x - _s.x, az = cp.z - _s.z, l2 = ax * ax + az * az || 1; let u = ((q.c.x - _s.x) * ax + (q.c.z - _s.z) * az) / l2; u = Math.max(0, Math.min(1.25, u));
      const dx = q.c.x - (_s.x + ax * u), dz = q.c.z - (_s.z + az * u); q.o.visible = !(u > 0.15 && dx * dx + dz * dz < (q.r + 0.6) * (q.r + 0.6) && q.y0 < cp.y + 1.5);
    }
  }
  let curStage = null;
  function useStage(k) {
    if (curStage === k) return; curStage = k;
    for (const n in stages) stages[n].g.visible = false;
    if (!stages[k]) { stages[k] = SB[k](); arenaize(k, stages[k]); scene.add(stages[k].g); }
    const s = stages[k]; s.g.visible = true; scene.background = s.bg; scene.fog = s.fog;
    key.color.set(s.key[0]); key.intensity = s.key[1]; rim.color.set(s.rim[0]); rim.intensity = s.rim[1];
    hemi.color.set(s.hemi[0]); hemi.groundColor.set(s.hemi[1]); hemi.intensity = s.hemi[2]; renderer.toneMappingExposure = s.exp; if (bloom) bloom.strength = s.bloom;
    sparks.clear(); glows.clear(); dust.clear();
  }

  /* ---------- fighters ---------- */
  let base = null; const clips = {}; const meta = {}; let ready = false, failed = false;
  const REG = n => /neck/.test(n) ? 'neck' : /head/.test(n) ? 'head' : /spine|shoulder/.test(n) ? 'torso' : /hips/.test(n) ? 'pelvis' : /upper_arm/.test(n) ? 'uarm' : /forearm/.test(n) ? 'farm' : /hand|f_|thumb/.test(n) ? 'hand' : /thigh/.test(n) ? 'thigh' : /shin/.test(n) ? 'shin' : /foot|toe/.test(n) ? 'foot' : 'torso';
  let regInfo = null; // per mesh: region per vertex + bind positions
  const boxes = {};
  function analyse() {
    base.updateMatrixWorld(true); regInfo = new Map();
    base.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, n = pos.count;
      const reg = new Array(n), wp = new Float32Array(n * 3), v = V();
      for (let i = 0; i < n; i++) {
        let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
        reg[i] = REG(o.skeleton.bones[bi].name); v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
        const b = boxes[reg[i]] || (boxes[reg[i]] = new THREE.Box3()); b.expandByPoint(v);
      }
      regInfo.set(o.material.name, { reg, wp });
    });
  }
  const C = h => new THREE.Color(h);
  const OUTFIT = {
    gorr: { main: { r: 0.82 }, joint: { c: 0x3a3f33, r: 0.9 }, inflate: { torso: 0.024, uarm: 0.022, farm: 0.017, thigh: 0.02, shin: 0.012, neck: 0.022, pelvis: 0.016, hand: 0.008, head: 0.004 },
      col(r, p) { if (r === 'pelvis' || (r === 'thigh' && p.y > 0.7)) return 0x4a2f1e; if (r === 'hand') return 0x6a6858; if (r === 'foot') return 0x575f4b; return 0x7f8a6e; } },
    ruin: { main: { r: 0.6 }, joint: { c: 0xff5a00, e: 0xff4a00, ei: 2.2 }, inflate: { torso: 0.028, uarm: 0.024, farm: 0.019, thigh: 0.022, shin: 0.014, neck: 0.024, pelvis: 0.018, hand: 0.01, head: 0.004 },
      col(r, p) { if (r === 'pelvis' || (r === 'thigh' && p.y > 0.72)) return 0x241010; if (r === 'hand') return 0x2a1210; if (r === 'foot') return 0x3a1410; return 0x8e2a1c; } },
    toro: { main: { r: 0.5 }, joint: { c: 0x9a6644, r: 0.6 }, inflate: { torso: 0.02, uarm: 0.017, farm: 0.013, thigh: 0.017, shin: 0.01, neck: 0.02, pelvis: 0.014, hand: 0.012 },
      col(r, p) { if (r === 'head') return (p.z > 0.03 && p.y < boxes.head.min.y + 0.07) ? 0xc98b5e : 0xd42a24; if (r === 'pelvis' || (r === 'thigh' && p.y > 0.7)) return 0x1f4fb5; if (r === 'foot' || (r === 'shin' && p.y < 0.4)) return 0xece6d8; if (r === 'hand') return 0xd42a24; return 0xc98b5e; } },
    kira: { main: { r: 0.42, m: 0.25 }, joint: { c: 0x22e0ff, e: 0x22e0ff, ei: 2.4 }, inflate: { torso: -0.002, uarm: -0.002, thigh: -0.001 },
      col(r, p) { if (r === 'head' || r === 'neck') return 0x101016; if (r === 'hand') return 0x262a34; if (r === 'foot') return 0x0c0c10; if (r === 'pelvis') return 0x14141c; return 0x1c1c26; } },
    tao: { main: { r: 0.62 }, joint: { c: 0xb0773f, r: 0.7 }, inflate: { torso: 0.012, uarm: 0.014, thigh: 0.012, shin: 0.006, pelvis: 0.01 },
      col(r, p) { if (r === 'torso' || r === 'uarm') { if (r === 'torso' && p.z > 0.02 && p.y > 1.3 && Math.abs(p.x) < (p.y - 1.3) * 0.55 + 0.015) return 0xd9a273; return 0xe8862a; } if (r === 'pelvis' || r === 'thigh' || (r === 'shin' && p.y > 0.24)) return 0xc4661a; if (r === 'foot' || r === 'shin') return 0xe9dcc3; return 0xd9a273; } },
    bolt: { main: { r: 0.32, m: 0.85 }, joint: { c: 0x1a1c22, e: 0xff2a1a, ei: 0.6, r: 0.5 }, inflate: { torso: 0.022, uarm: 0.015, farm: 0.012, thigh: 0.015, shin: 0.012, pelvis: 0.014, head: 0.004 },
      col(r, p) { if (r === 'torso' || r === 'pelvis') return 0x4a525c; if (r === 'hand' || r === 'foot') return 0x5b636d; if (r === 'head') return 0x9aa3ad; return 0xa7b0ba; } }
  };
  const kits = {};
  // colour schemes: api.palHex(hex, pal, glow) recolours one colour (0 = original). Natural skin is kept.
  const SKIN = { toro: [0xc98b5e], tao: [0xd9a273] };
  const pc = (h, pal, glow) => pal ? api.palHex(h, pal, glow) : h;
  function getKit(cid, pal) {
    const kk = cid + '_' + pal; if (kits[kk]) return kits[kk];
    const O = OUTFIT[cid], out = {};
    base.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const info = regInfo.get(o.material.name), isMain = o.material.name === 'M_Main';
      const g = o.geometry.clone(), n = g.attributes.position.count, pos = g.attributes.position, nor = g.attributes.normal;
      if (isMain) {
        const col = new Float32Array(n * 3), c = new THREE.Color(), p = V();
        for (let i = 0; i < n; i++) {
          const r = info.reg[i]; p.set(info.wp[i * 3], info.wp[i * 3 + 1], info.wp[i * 3 + 2]); const h0 = O.col(r, p);
          c.set(pal && !(SKIN[cid] || []).includes(h0) ? pc(h0, pal) : h0);
          col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      for (let i = 0; i < n; i++) { const d = (O.inflate[info.reg[i]] || 0) * (isMain ? 1 : 1.05); if (d) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * d, pos.getY(i) + nor.getY(i) * d, pos.getZ(i) + nor.getZ(i) * d); }
      g.computeBoundingSphere();
      const m = isMain ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: O.main.r, metalness: O.main.m || 0 })
        : new THREE.MeshStandardMaterial({ color: pc(O.joint.c, pal), roughness: O.joint.r ?? 0.5, metalness: 0.2, ...(O.joint.e ? { emissive: pc(O.joint.e, pal, 1), emissiveIntensity: O.joint.ei } : {}) });
      m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = m.emissiveIntensity;
      out[isMain ? 'main' : 'joint'] = { g, m };
    });
    return (kits[kk] = out);
  }
  function headInfo() { const b = boxes.head, c = b.getCenter(V()), s = b.getSize(V()); return { c, s, front: b.max.z, top: b.max.y, bot: b.min.y }; }
  function accessories(cid, pal, add) {
    const h = headInfo(), hc = h.c, fz = h.front, tb = boxes.torso, chestZ = tb.max.z, chestY = tb.max.y - 0.2;
    const tint = c => pc(c, pal, 1);
    const eyesGlow = (col, r = 0.013) => { for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), glowMat(col)); e.position.set(s * 0.036, hc.y + 0.012, fz - 0.014); add('DEF-head', e); } };
    const horns = (pts, r, mat) => { for (const s of [-1, 1]) { const m = new THREE.Mesh(taper(pts.map(p => [p[0] * s, hc.y + p[1], hc.z + p[2]]), r), mat); m.castShadow = true; add('DEF-head', m); } };
    const belt = (col, y, met) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.028, 10, 40), std(col, { r: 0.35, m: met ? 0.9 : 0 })); t.rotation.x = Math.PI / 2; t.scale.set(1.05, 0.78, 1); t.position.set(0, y, 0.01); add('DEF-hips', t); return t; };
    const bracer = (bone, col, met) => { const b = boxes.farm; const cx = (b.max.x + b.min.x) / 2; for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.12, 16), std(col, { r: 0.35, m: met ? 0.9 : 0 })); m.rotation.z = Math.PI / 2; m.position.set(s * (Math.abs(b.max.x) - 0.07), b.getCenter(V()).y, 0); add(s > 0 ? 'DEF-forearmL' : 'DEF-forearmR', m); } };
    if (cid === 'gorr' || cid === 'ruin') {
      const big = cid === 'ruin';
      horns(big ? [[0.07, 0.05, 0], [0.17, 0.12, -0.03], [0.25, 0.22, -0.12], [0.27, 0.26, -0.3]] : [[0.07, 0.04, 0], [0.16, 0.09, 0.02], [0.2, 0.2, 0.05], [0.17, 0.32, 0.1]], big ? 0.046 : 0.038, big ? std(0x1a0c0a, { r: 0.3, m: 0.3 }) : std(0xe6dcc0, { r: 0.45 }));
      eyesGlow(big ? 0xffe14d : 0xffa000);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.026, 0.05), std(big ? 0x5a1a10 : 0x4f5642, { r: 0.9 })); brow.position.set(0, hc.y + 0.04, fz - 0.02); brow.rotation.x = 0.2; add('DEF-head', brow);
      for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.05, 8), std(0xf0e8d0, { r: 0.4 })); t.position.set(s * 0.03, hc.y - 0.055, fz - 0.012); add('DEF-head', t); }
      bracer('farm', big ? 0x2a1a14 : 0xc9a227, true);
      belt(big ? 0x2a1a14 : 0x6a4a2a, 0.99, big);
      const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), std(big ? 0x1a0c0a : 0x5c6250, { r: 0.9, flat: true })); pad.scale.set(1.3, 0.75, 1.1);
      const sh = boxes.uarm; pad.position.set(sh.max.x - 0.22, tb.max.y - 0.07, 0); add('DEF-shoulderL', pad);
      if (big) {
        const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(-0.28, 0.5); shape.quadraticCurveTo(-0.7, 0.86, -1.25, 0.95); shape.quadraticCurveTo(-1.02, 0.62, -1.12, 0.36); shape.quadraticCurveTo(-0.84, 0.34, -0.95, 0.06); shape.quadraticCurveTo(-0.6, 0.1, -0.66, -0.22); shape.quadraticCurveTo(-0.3, -0.12, 0, 0);
        const wg = new THREE.ShapeGeometry(shape, 14), wm = new THREE.MeshStandardMaterial({ color: 0x4a0f0a, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x3a0800, emissiveIntensity: 0.6 });
        for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * 0.1, chestY + 0.06, tb.min.z + 0.04); const w = new THREE.Mesh(wg, wm); w.scale.set(-s * 0.72, 0.72, 0.72); w.rotation.y = s * 0.5; w.castShadow = true; piv.add(w); piv.userData.wing = s; add('DEF-spine003', piv); }
      }
    }
    if (cid === 'toro') {
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 12), std(0xffffff, { r: 0.4 })); p.scale.set(1.25, 0.75, 0.45); p.position.set(s * 0.038, hc.y + 0.012, fz - 0.012); p.rotation.z = -s * 0.35; add('DEF-head', p);
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), std(0x101010, { r: 0.2 })); e.position.set(s * 0.036, hc.y + 0.01, fz - 0.003); add('DEF-head', e);
      }
      horns([[0.06, 0.07, 0.01], [0.1, 0.12, 0.04], [0.12, 0.17, 0.09]], 0.018, std(0xffffff, { r: 0.4 }));
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(h.s.x * 0.5 + 0.004, 0.009, 8, 40, Math.PI), std(0xffc83d, { r: 0.3, m: 0.8 })); stripe.rotation.y = Math.PI / 2; stripe.position.set(0, hc.y, hc.z); add('DEF-head', stripe);
      const b = belt(tint(0xffc83d), 1.0, true); const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 28), std(0xffe28a, { r: 0.25, m: 1 })); pl.rotation.x = Math.PI / 2; pl.position.set(0, 1.0, 0.13); add('DEF-hips', pl);
    }
    if (cid === 'kira') {
      const r = h.s.x * 0.5 + 0.006; const v = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 32, 1, true, -1.05, 2.1), glowMat(tint(0x22e0ff))); v.position.set(0, hc.y + 0.012, hc.z); v.scale.z = h.s.z / h.s.x; add('DEF-head', v);
      const sc = new THREE.Group(); sc.position.set(0, tb.max.y - 0.02, tb.min.z + 0.03); const sm = new THREE.Mesh(taper([[0, 0, 0], [0.02, -0.06, -0.25], [-0.03, -0.12, -0.5], [0.02, -0.22, -0.72]], 0.045), std(tint(0x22e0ff), { r: 0.5, e: tint(0x0a5a70), ei: 1 })); sc.add(sm); sc.userData.scarf = 1; add('DEF-spine003', sc);
      const kat = new THREE.Group(); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.95, 0.02), std(0x2a2a30, { r: 0.3, m: 0.7 })); kat.add(blade); const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 10), std(0x22e0ff, { r: 0.4, e: 0x0a5a70 })); hilt.position.y = 0.6; kat.add(hilt); const guard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.06), std(0x888890, { m: 0.9, r: 0.3 })); guard.position.y = 0.47; kat.add(guard);
      kat.position.set(0, tb.getCenter(V()).y + 0.05, tb.min.z - 0.02); kat.rotation.z = 0.75; add('DEF-spine003', kat);
    }
    if (cid === 'tao') {
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), std(0x1a0e08, { r: 0.2 })); e.position.set(s * 0.034, hc.y + 0.012, fz - 0.006); add('DEF-head', e); const br = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.012), std(0xe8e4dc)); br.position.set(s * 0.036, hc.y + 0.034, fz - 0.006); br.rotation.z = s * 0.25; add('DEF-head', br);
        const mu = new THREE.Mesh(taper([[s * 0.008, -0.025, -0.002], [s * 0.035, -0.04, -0.004], [s * 0.045, -0.1, -0.012]].map(p => [p[0], hc.y + p[1], fz + p[2]]), 0.007), std(0xe8e4dc)); add('DEF-head', mu); }
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 14), std(0xe8e4dc, { r: 0.9 })); beard.rotation.x = Math.PI - 0.35; beard.position.set(0, hc.y - 0.12, fz - 0.03); add('DEF-head', beard);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), std(0x1a1410, { r: 0.6 })); knot.position.set(0, h.top - 0.005, hc.z - 0.04); add('DEF-head', knot);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 8, 16), std(0xc9a227, { m: 0.9, r: 0.3 })); ring.position.set(0, h.top + 0.02, hc.z - 0.045); add('DEF-head', ring);
      const bm = std(0x5a2a14, { r: 0.4 }); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), bm); b.position.set(Math.sin(a) * 0.1, tb.max.y - 0.07 - Math.max(0, Math.cos(a)) * 0.07, Math.cos(a) * 0.085 + 0.005); add('DEF-spine003', b); }
      belt(0x5a1010, 0.99, false);
    }
    if (cid === 'bolt') {
      const r = h.s.x * 0.5 + 0.006; const v = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.034, 32, 1, true, -1.1, 2.2), glowMat(tint(0xff3b30))); v.position.set(0, hc.y + 0.012, hc.z); v.scale.z = h.s.z / h.s.x; add('DEF-head', v);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), std(0x30343a, { m: 0.9 })); ant.position.set(0.07, h.top + 0.02, hc.z - 0.02); ant.rotation.z = -0.25; add('DEF-head', ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), glowMat(tint(0xff3b30))); tip.position.set(0.088, h.top + 0.09, hc.z - 0.02); add('DEF-head', tip);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), glowMat(tint(0xff4a30))); core.position.set(0, chestY + 0.02, chestZ + 0.012); add('DEF-spine003', core);
      const ringC = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.01, 8, 24), std(0x30343a, { m: 0.9, r: 0.3 })); ringC.position.set(0, chestY + 0.02, chestZ + 0.01); add('DEF-spine003', ringC);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.18), std(0x3d4550, { m: 0.85, r: 0.35 })); p.position.set(s * (tb.max.x - 0.04), tb.max.y - 0.03, 0); p.rotation.z = -s * 0.35; add(s > 0 ? 'DEF-shoulderL' : 'DEF-shoulderR', p); }
      bracer('farm', 0x3d4550, true);
    }
  }
  function makeFighter(cid, pal) {
    const kit = getKit(cid, pal);
    const model = T.SkeletonUtils.clone(base);
    const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) { const k = o.material.name === 'M_Main' ? kit.main : kit.joint; o.geometry = k.g; o.material = k.m; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    model.updateMatrixWorld(true);
    const extras = [];
    accessories(cid, pal, (bn, obj) => { model.add(obj); obj.updateMatrixWorld(true); bones[bn].attach(obj); obj.traverse(o => { if (o.isMesh) o.castShadow = true; }); extras.push(obj); });
    const root = new THREE.Group(), yaw = new THREE.Group(), tilt = new THREE.Group();
    root.add(yaw); yaw.add(tilt); tilt.add(model); tilt.position.y = 1.0; model.position.y = -1.0;
    scene.add(root);
    const mixer = new THREE.AnimationMixer(model), acts = {};
    const act = n => { if (acts[n]) return acts[n]; const a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(0); return (acts[n] = a); };
    const wings = [], scarves = []; extras.forEach(e => e.traverse(o => { if (o.userData.wing) wings.push(o); if (o.userData.scarf) scarves.push(o); }));
    return { cid, pal, root, yaw, tilt, model, bones, mixer, act, acts, layers: [], serial: 0, last: {}, face: 1, lift: 0, mats: [kit.main.m, kit.joint.m], wings, scarves, spinA: 0 };
  }
  function dispose(f) { if (!f) return; scene.remove(f.root); f.mixer.stopAllAction(); }

  /* ---------- animation choice ---------- */
  const PUNCH = ['Punch_Jab', 'Punch_Cross', 'K_PunchA', 'Spell_Simple_Shoot', 'K_Cast', 'Push_Loop', 'K_ThrowK', 'Sword_Attack'], KICK = ['K_Kick'];
  function analyseClips() {
    const m = T.SkeletonUtils.clone(base), mx = new THREE.AnimationMixer(m), b = {}; m.traverse(o => { if (o.isBone) b[o.name] = o; });
    const v = V();
    for (const n of [...PUNCH, ...KICK]) {
      const c = clips[n]; if (!c) continue; const a = mx.clipAction(c); a.play(); let best = -9, bt = 0, side = 'R';
      for (let t = 0; t <= c.duration; t += 1 / 60) {
        mx.setTime(t); m.updateMatrixWorld(true);
        for (const s of ['L', 'R']) { b[(KICK.includes(n) ? 'DEF-foot' : 'DEF-hand') + s].getWorldPosition(v); const z = v.z + (KICK.includes(n) ? v.y * 0.6 : 0); if (z > best) { best = z; bt = t; side = s; } }
      }
      a.stop(); meta[n] = { ti: bt, side };
    }
    // split clips into upper and lower halves for crouch attacks
    const low = /hips|thigh|shin|foot|toe/;
    for (const n of ['Crouch_Idle_Loop']) clips[n + '_L'] = new THREE.AnimationClip(n + '_L', clips[n].duration, clips[n].tracks.filter(t => low.test(t.name)));
    for (const n of ['Punch_Jab', 'Punch_Cross', 'K_PunchA']) { clips[n + '_U'] = new THREE.AnimationClip(n + '_U', clips[n].duration, clips[n].tracks.filter(t => !low.test(t.name))); meta[n + '_U'] = meta[n]; }
  }
  const dur = n => clips[n].duration;
  const loopT = (n, t) => ((t % dur(n)) + dur(n)) % dur(n);
  function atkT(n, t, m) { const md = meta[n] || { ti: dur(n) * 0.4 }, ti = md.ti, s = m.s, a = m.a || 1, r = m.r || 1; if (t <= s) return ti * Math.max(0, t) / s; if (t <= s + a) return ti; return Math.min(dur(n) - 0.001, ti + (dur(n) - ti) * Math.min(1, (t - s - a) / r)); }
  const bell = (t, c, w) => Math.max(0, 1 - Math.abs(t - c) / w);
  function choose(F, S) {
    const st = F.st, fr = S.fr, c = CH[F.c], out = { parts: null, tilt: 0, spin: 0, aims: [], lean: 0 };
    if (F.mv) {
      const m = CM[F.c][F.mv], t = F.mf; let n = null;
      const act = t <= m.s ? t / m.s : t <= m.s + m.a ? 1 : Math.max(0, 1 - (t - m.s - m.a) / Math.max(4, m.r * 0.6));
      const kside = meta.K_Kick.side, leg = (dir, w) => out.aims.push(['DEF-thigh' + kside, 'DEF-shin' + kside, dir, w], ['DEF-shin' + kside, 'DEF-foot' + kside, dir, w]);
      const knee = (th, sh, w) => out.aims.push(['DEF-thigh' + kside, 'DEF-shin' + kside, th, w], ['DEF-shin' + kside, 'DEF-foot' + kside, sh, w]);
      const arm = (nm, ua, fa, w) => { const sd = meta[nm] ? meta[nm].side : 'R'; out.aims.push(['DEF-upper_arm' + sd, 'DEF-forearm' + sd, ua, w], ['DEF-forearm' + sd, 'DEF-hand' + sd, fa, w]); };
      const crouchUpper = (nm) => { const tt = atkT(nm, t, m), k = t <= m.s ? t / m.s : 1; out.parts = [[nm + '_U', tt, 1], ['Crouch_Idle_Loop_L', 0.6, Math.max(0, 1 - k * 1.3)], [nm, tt, Math.min(1, k * 1.3)]]; const w = bell(t, m.s + 1, m.s * 0.7 + 6); arm(nm, [0, 0.82, 0.57], [0, 1, 0.1], w); out.lean = -w * 10; };
      let an = m.an || 'jab';
      if (F.mv === 'sp') { const ty = c.sp.type; an = ty === 'proj' ? (F.c === 'bolt' ? 'cross' : 'cast') : ty === 'tele' ? 'midk' : ty === 'rush' ? 'rush' : 'grab'; if (ty === 'tele' && t < m.s - 2) { out.parts = [['K_DodgeBack', Math.min(dur('K_DodgeBack') - 0.01, t / 10 * dur('K_DodgeBack')), 1]]; return out; } }
      if (F.mv === 'j') an = 'jkick';
      switch (an) {
        case 'jab': n = 'Punch_Jab'; break;
        case 'cross': n = 'Punch_Cross'; break;
        case 'hook': n = 'K_PunchA'; break;
        case 'lariat': n = 'K_PunchA'; arm('K_PunchA', [0.15, 0.25, 0.95], [0.1, 0.25, 0.96], act * 0.9); out.spin = -act * 0.6; break;
        case 'backfist': n = 'Punch_Jab'; out.spin = t <= m.s ? (t / m.s) * Math.PI * 2 : 0; break;
        case 'body': n = 'Punch_Cross'; out.lean = act * 14; arm('Punch_Cross', [0, -0.3, 0.95], [0, -0.35, 0.94], act * 0.8); break;
        case 'elbow': n = 'Punch_Cross'; arm('Punch_Cross', [0, 0.1, 1], [-0.85, 0.25, 0.4], act); out.spin = -act * 0.45; break;
        case 'upper': crouchUpper(F.mv === 'rage' ? 'K_PunchA' : 'Punch_Cross'); break;
        case 'dup': crouchUpper('Punch_Cross'); break;
        case 'hammer': n = 'Sword_Attack'; out.lean = act * 10; break;
        case 'palm': case 'grab': n = 'Push_Loop'; out.lean = act * 8; break;
        case 'cast': n = 'Spell_Simple_Shoot'; break;
        case 'head': out.parts = [['K_Stance', 0.2, 1]]; out.lean = act * 34; break;
        case 'rush': out.parts = [['K_Run', loopT('K_Run', t / 60), 1]]; out.lean = 26; arm('Punch_Cross', [0.3, -0.2, 0.93], [0.2, 0.3, 0.93], 0.8); break;
        case 'lowk': n = 'K_Kick'; break;
        case 'midk': n = 'K_Kick'; break;
        case 'highk': case 'spin': n = 'K_Kick'; break;
        case 'knee': n = 'K_Kick'; break;
        case 'axe': n = 'K_Kick'; break;
        case 'stomp': n = 'K_Kick'; break;
        case 'fly': case 'jkick': n = 'K_Kick'; out.tilt = an === 'fly' ? -act * 18 : 0; break;
        case 'sweep': out.parts = [['Crouch_Idle_Loop', 0.6, 1]]; { const w = act; out.aims.push(['DEF-thighR', 'DEF-shinR', [0.25, -0.18, 0.95], w], ['DEF-shinR', 'DEF-footR', [0.2, -0.12, 0.97], w]); out.spin = -w * 0.5; } break;
        case 'dkick': out.parts = [['Crouch_Idle_Loop', 0.6, 1]]; out.aims.push(['DEF-thighR', 'DEF-shinR', [0.05, -0.2, 0.98], act], ['DEF-shinR', 'DEF-footR', [0.05, -0.15, 0.99], act]); break;
        case 'djab': out.parts = [['Punch_Jab_U', atkT('Punch_Jab', t, m), 1], ['Crouch_Idle_Loop_L', 0.6, 1]]; break;
        default: n = 'Punch_Jab';
      }
      if (n) {
        const air = F.mv === 'j', tt = air ? (t <= m.s ? atkT(n, t, m) : meta[n].ti) : atkT(n, t, m); out.parts = out.parts || [[n, tt, 1]];
        if (n === 'K_Kick') {
          const w = air ? (t > m.s ? 1 : t / m.s) : bell(tt, meta.K_Kick.ti, 0.3);
          if (an === 'lowk') leg([0, -0.62, 0.78], w);
          else if (an === 'highk' || an === 'spin') leg([0, 0.66, 0.75], w);
          else if (an === 'jkick' || an === 'fly') leg([0, -0.4, 0.92], Math.max(w, act));
          else if (an === 'knee') knee([0, 0.6, 0.8], [0, -0.95, 0.3], Math.max(w, act));
          else if (an === 'stomp') knee([0, 0.25, 0.97], [0, -1, 0.12], Math.max(w, act));
          else if (an === 'axe') { const up = t <= m.s ? Math.min(1, t / m.s * 1.4) : 0; leg(up > 0 ? [0, 0.97, 0.25] : [0, 0.1, 0.99], up > 0 ? up : act); }
          if (an === 'spin') out.spin = t <= m.s ? (t / m.s) * Math.PI * 2 : 0;
        }
      }
      return out;
    }
    const sf = F.sf;
    switch (st) {
      case 'idle': out.parts = F.d === 4 ? [['K_Blocking', loopT('K_Blocking', fr / 60), 1]] : [['K_Stance', loopT('K_Stance', fr / 60), 1]]; break;
      case 'walkF': out.parts = [['Walk_Loop', loopT('Walk_Loop', sf / 60 * 0.9), 0.55], ['K_Stance', loopT('K_Stance', fr / 60), 0.45]]; break;
      case 'walkB': out.parts = [['K_WalkBack', loopT('K_WalkBack', sf / 60), 0.6], ['K_Stance', loopT('K_Stance', fr / 60), 0.4]]; break;
      case 'crouch': out.parts = [['Crouch_Idle_Loop', loopT('Crouch_Idle_Loop', fr / 60), 1]]; break;
      case 'land': out.parts = [['Jump_Land', Math.min(dur('Jump_Land') - 0.01, 0.12 + sf / 60), 1]]; break;
      case 'jump': out.parts = [['Jump_Loop', loopT('Jump_Loop', sf / 60), 1]]; break;
      case 'dash': out.parts = [['K_DodgeFwd', Math.min(dur('K_DodgeFwd') - 0.01, sf / 16 * dur('K_DodgeFwd')), 1]]; break;
      case 'backdash': out.parts = [['K_DodgeBack', Math.min(dur('K_DodgeBack') - 0.01, sf / 18 * dur('K_DodgeBack')), 1]]; break;
      case 'hit': { const n = F.combo % 2 ? 'Hit_Head' : 'K_HitA'; out.parts = [[n, Math.min(dur(n) * 0.95, (sf / (sf + F.stun + 1)) * dur(n)), 1]]; break; }
      case 'block': out.parts = F.cb ? [['Crouch_Idle_Loop', 0.5, 1]] : [['K_BlockHit', Math.min(dur('K_BlockHit') * 0.9, (sf / (sf + F.stun + 1)) * dur('K_BlockHit')), 1]]; break;
      case 'air': case 'thrown': { const pr = poseOf(F, fr); out.parts = [['K_FallA', 0.28, 1]]; out.tilt = pr.rot; break; }
      case 'down': out.parts = [['K_FallA', 0.28, 1]]; out.tilt = 88; out.downLift = 1; break;
      case 'ss': out.parts = [['Walk_Loop', loopT('Walk_Loop', sf / 40), 0.5], ['K_Stance', loopT('K_Stance', fr / 60), 0.5]]; out.roll = F.ssd * Math.min(1, sf / 5) * Math.max(0, 1 - Math.max(0, sf - 12) / 6) * 9; break;
      case 'run': out.parts = [['K_Run', loopT('K_Run', sf / 60), 1]]; out.lean = 8; break;
      case 'wall': out.parts = [['Hit_Chest', Math.min(dur('Hit_Chest') * 0.5, 0.15 + sf / 120), 1]]; out.tilt = -10; break;
      case 'getup': { const k = Math.min(1, sf / 16); out.parts = [['K_FallA', 0.28, 1 - k], ['Crouch_Idle_Loop', 0.3, k]]; out.tilt = 88 * (1 - k) * (1 - k); out.downLift = 1 - k; break; }
      case 'throwing': out.parts = [['K_ThrowK', Math.min(dur('K_ThrowK') - 0.01, 0.25 + sf / 40 * (dur('K_ThrowK') - 0.25)), 1]]; break;
      case 'win': out.parts = [['K_Summon', Math.min(dur('K_Summon') * 0.97, sf / 60), 1]]; break;
      default: out.parts = [['K_Stance', loopT('K_Stance', fr / 60), 1]];
    }
    return out;
  }
  const _a = V(), _b = V(), _d = V(), _t = V(), _q = Qn(), _q2 = Qn(), _q3 = Qn(), _mq = Qn();
  function aim(f, bn, cn, dir, w) {
    if (w <= 0.001) return; const b = f.bones[bn], c = f.bones[cn]; if (!b || !c) return;
    b.getWorldPosition(_a); c.getWorldPosition(_b); _d.subVectors(_b, _a).normalize();
    f.model.getWorldQuaternion(_mq); _t.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(_mq);
    _q.setFromUnitVectors(_d, _t); _q2.identity().slerp(_q, Math.min(1, w));
    b.getWorldQuaternion(_q3); _q2.multiply(_q3);
    b.parent.getWorldQuaternion(_q); b.quaternion.copy(_q.invert().multiply(_q2)); b.updateMatrixWorld(true);
  }
  const GROUND = ['DEF-toeL', 'DEF-toeR', 'DEF-footL', 'DEF-footR', 'DEF-handL', 'DEF-handR', 'DEF-head', 'DEF-hips', 'DEF-shinL', 'DEF-shinR', 'DEF-spine003'];
  function sync(f, F, S, dt) {
    const sc = 1.12 * CH[F.c].sc / 100;
    f.root.position.set((F.x / FP - 1000) / 100, F.y / FP / 100, F.z / FP / 100); f.root.scale.setScalar(sc);
    // hit-stop: the fighter who was hit shakes side to side and flashes white for the first frames
    const hv = S.hs > 0 && S.hsv === S.p.indexOf(F), hk = hv ? S.hs / (S.hsN || 1) : 0;
    if (hv && S.hs > (f.phs || 0)) f.fl = 1; // a new freeze just started: flash for ~80 ms of real time, even on slow phones
    f.phs = S.hs; const flash = f.fl || 0; f.fl = Math.max(0, flash - dt * 12);
    if (hv) { const a = (S.hs % 2 ? 1 : -1) * 0.045 * hk * (S.hsN >= 13 ? 1.6 : 1); f.root.position.x += camR.x * a; f.root.position.z += camR.z * a; }
    const ch = choose(F, S);
    // new animation segment?
    const L = f.last, newSeg = F.st !== L.st || F.mv !== L.mv || (F.mv && F.mf < L.mf) || (!F.mv && F.sf < L.sf);
    L.st = F.st; L.mv = F.mv; L.mf = F.mf; L.sf = F.sf;
    if (newSeg || !f.layers.length) { f.layers.forEach(l => l.frozen = true); f.layers.push({ w: f.layers.length ? 0 : 1, parts: ch.parts }); }
    const top = f.layers[f.layers.length - 1]; top.parts = ch.parts;
    const fade = Math.min(1, dt * 14); if (top.w < 1) { top.w = Math.min(1, top.w + fade); }
    const rest = 1 - top.w, others = f.layers.slice(0, -1), sum = others.reduce((s, l) => s + l.w, 0) || 1;
    others.forEach(l => l.w = l.w / sum * rest); f.layers = f.layers.filter(l => l === top || l.w > 0.01);
    for (const n in f.acts) f.acts[n].setEffectiveWeight(0);
    const used = {};
    for (const l of f.layers) for (const [n, t, w] of l.parts) { const a = f.act(n); const ww = (used[n] || 0) + l.w * w; if (!used[n] || l === top) a.time = Math.max(0, Math.min(t, dur(n) - 0.0005)); used[n] = ww; a.setEffectiveWeight(ww); }
    f.mixer.update(0);
    // facing, spin, tilt, lean
    const want = Math.atan2(F.fx, F.fz) - 0.32 * F.f;
    if (f.ya === undefined) f.ya = want; let dA = want - f.ya; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); f.ya += dA * Math.min(1, dt * 16);
    f.yaw.rotation.y = f.ya + ch.spin * F.f;
    f.tilt.rotation.x = -(ch.tilt || 0) * RAD + (ch.lean || 0) * RAD; f.tilt.rotation.z = (ch.roll || 0) * RAD;
    f.model.updateMatrixWorld(true);
    for (const a of ch.aims) aim(f, ...a);
    // keep the body on the floor
    let lift = 0;
    if (F.y === 0) { let mn = 9; for (const n of GROUND) { f.bones[n].getWorldPosition(_a); mn = Math.min(mn, _a.y); } lift = (0.02 + (ch.downLift ? 0.03 : 0)) - mn; lift = Math.max(-0.6, Math.min(1.2, lift)) / sc; if (!ch.downLift && F.st !== 'air' && lift < 0 && F.st !== 'getup') lift = Math.max(lift, -0.08 / sc); }
    f.lift += (lift - f.lift) * Math.min(1, dt * 20); f.yaw.position.y = f.lift;
    // glow while raging, rage art flash
    const rg = raging(F) && S.ph === 'fight', pulse = rg ? 0.35 + 0.25 * Math.sin(S.fr * 0.2) : 0;
    const m0 = f.mats[0]; if (flash > 0) { const v = Math.max(pulse, flash); m0.emissive.setRGB(v, v, v); m0.emissiveIntensity = 0.9; } else { m0.emissive.setRGB(pulse, pulse * 0.12, pulse * 0.05); m0.emissiveIntensity = 1; }
    if (rg && Math.random() < 0.5) { f.bones['DEF-spine003'].getWorldPosition(_a); glows.add(_a.x + (Math.random() - 0.5) * 0.5, _a.y - 0.6 + Math.random() * 1.2, _a.z + 0.2, 0, 1.2, 0, 0.6, { r: 1, g: 0.15, b: 0.05 }, -1, 0.98); }
    const tt = performance.now() / 1000;
    f.wings.forEach(w => { w.rotation.y = w.userData.wing * (0.35 + Math.sin(tt * 3.2) * 0.25); w.rotation.z = Math.sin(tt * 3.2) * 0.08 * w.userData.wing; });
    f.scarves.forEach(s => { s.rotation.x = 0.25 + Math.sin(tt * 4) * 0.12 + (F.st === 'walkF' || F.st === 'dash' ? 0.35 : 0); s.rotation.y = Math.sin(tt * 2.7) * 0.2; });
  }

  /* ---------- projectiles ---------- */
  const projs = new Map();
  function projObj(p) {
    const g = new THREE.Group();
    if (p.k === 'fire') { const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), glowMat(0xffd36a)); g.add(core); const l = new THREE.PointLight(0xff6a10, 10, 6, 2); g.add(l); }
    else if (p.k === 'wave') { for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.32 - i * 0.05, 0.03, 8, 32, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 1 - i * 0.3, toneMapped: false })); t.rotation.z = -Math.PI / 2; t.position.x = -i * 0.16; g.add(t); } const l = new THREE.PointLight(0x22e0ff, 8, 5, 2); g.add(l); }
    else { const fist = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), std(0xa7b0ba, { m: 0.9, r: 0.3 })); fist.scale.set(1.25, 1, 1); g.add(fist); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.35, 12), std(0x5b636d, { m: 0.9, r: 0.3 })); arm.rotation.z = Math.PI / 2; arm.position.x = -0.25; g.add(arm); const l = new THREE.PointLight(0xff6a10, 6, 4, 2); l.position.x = -0.5; g.add(l); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g); return g;
  }
  function updProjs(S, dt) {
    const seen = new Set();
    for (const p of S.pr) {
      seen.add(p.id); let o = projs.get(p.id); if (!o) { o = projObj(p); projs.set(p.id, o); }
      const x = (p.x / FP - 1000) / 100, y = p.y / FP / 100, pz = p.z / FP / 100, vl = Math.hypot(p.vx, p.vz) || 1, ux = p.vx / vl, uz = p.vz / vl, d = 1; o.position.set(x, y, pz); o.rotation.y = Math.atan2(-uz, ux);
      if (p.k === 'fire') { for (let i = 0; i < 3; i++) glows.add(x - ux * 0.1, y + (Math.random() - 0.5) * 0.2, pz - uz * 0.1 + (Math.random() - 0.5) * 0.2, -ux * 1.5 + (Math.random() - 0.5), (Math.random() - 0.2) * 0.8, -uz * 1.5, 0.35, Math.random() < 0.5 ? { r: 1, g: 0.5, b: 0.05 } : { r: 1, g: 0.2, b: 0.02 }, -1, 0.95); }
      else if (p.k === 'wave') { o.children.forEach((c, i) => { if (c.isMesh) c.scale.setScalar(1 + Math.sin(performance.now() / 60 + i) * 0.08); }); sparks.add(x, y + (Math.random() - 0.5) * 0.5, pz, -ux * 2, 0, -uz * 2, 0.3, { r: 0.4, g: 0.9, b: 1 }); }
      else { glows.add(x - ux * 0.45, y, pz - uz * 0.45, -ux * 3, (Math.random() - 0.5) * 0.6, -uz * 3, 0.25, { r: 1, g: 0.55, b: 0.1 }, 0, 0.9); }
    }
    for (const [id, o] of projs) if (!seen.has(id)) { scene.remove(o); projs.delete(id); }
  }

  /* ---------- effects from game events ---------- */
  const wx = x => (x - 1000) / 100;
  function effect(e) {
    const x = wx(e.x) + camN.x * 0.35, y = e.y / 100, z = (e.z || 0) / 100 + camN.z * 0.35, gz = (e.z || 0) / 100;
    if (e.k === 'spark') {
      const col = new THREE.Color(e.col || '#fff2a8'); const big = e.big;
      sprite(glowTex, x, y, z, big ? 1.4 : 0.8, big ? 1.4 : 0.8, 1.2, 0.18, col);
      for (let i = 0; i < (big ? 7 : 4); i++) sprite(streakTex, x, y, z, big ? 1.5 : 0.9, 0.12, 0.6, 0.16, col, Math.random() * Math.PI);
      for (let i = 0; i < (big ? 40 : 18); i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * (big ? 6 : 3.5); sparks.add(x, y, z, Math.cos(a) * s, Math.sin(a) * s + 1, (Math.random() - 0.5) * 2, 0.25 + Math.random() * 0.35, { r: col.r * 1.4, g: col.g * 1.2, b: col.b }, 9, 0.93); }
      if (big) { shock.position.set(x, 0.02, gz); shock.visible = true; shockT = 0; }
    } else if (e.k === 'guard') {
      sprite(ringTex, x, y, z, 0.6, 0.9, 1.0, 0.2, 0x7fd4ff);
      for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2; sparks.add(x, y, z, Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0, 0.2, { r: 0.4, g: 0.8, b: 1 }, 0, 0.9); }
    } else if (e.k === 'dust') {
      for (let i = 0; i < (e.big ? 26 : 12); i++) { const s = (Math.random() - 0.5) * 4; dust.add(x + s * 0.2 * camR.x, 0.08, gz + s * 0.2 * camR.z + (Math.random() - 0.5) * 0.5, s * camR.x, 0.4 + Math.random() * 0.8, s * camR.z + (Math.random() - 0.5), 0.6 + Math.random() * 0.5, { r: 0.7, g: 0.62, b: 0.52 }, 0.4, 0.94); }
      if (e.big) { shock.position.set(x, 0.02, gz); shock.visible = true; shockT = 0; }
    } else if (e.k === 'wall') {
      sprite(ringTex, x, y, z, 1.4, 1.4, 1.6, 0.3, 0xffc83d);
      for (let i = 0; i < 36; i++) { const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5; dust.add(x, y, z, Math.cos(a) * sp * camR.x, Math.sin(a) * sp, Math.cos(a) * sp * camR.z, 0.5 + Math.random() * 0.5, { r: 0.75, g: 0.68, b: 0.58 }, 6, 0.92); }
      wallHit = 0.35;
    } else if (e.k === 'puff') {
      for (let i = 0; i < 40; i++) glows.add(x + (Math.random() - 0.5) * 0.6, 0.2 + Math.random() * 2, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 2, Math.random() * 1.5, 0, 0.5, { r: 0.45, g: 0.2, b: 1 }, 0, 0.92);
    }
  }

  /* ---------- camera ---------- */
  const camS = { x: 0, z: 0, y: 1.4, d: 7, ly: 1.1, ang: 0, init: false }, camN = V(0, 0, 1), camR = V(1, 0, 0); let wallHit = 0;
  function camera(S, dt, shake) {
    const [a, b] = S.p, ax = wx(a.x / FP), az = a.z / FP / 100, bx = wx(b.x / FP), bz = b.z / FP / 100;
    let dx = bx - ax, dz = bz - az; const sep = Math.hypot(dx, dz) || 0.001; dx /= sep; dz /= sep;
    let mx = (ax + bx) / 2, mz = (az + bz) / 2; const top = Math.max(a.y, b.y) / FP / 100;
    const asp = W / H, th = Math.tan(15 * RAD);
    let d = Math.max((sep / 2 + 2.3) / (th * asp), (3.0 + top * 1.1) / (2 * th), 5.6);
    let ty = 1.2 + top * 0.6, ly = 1.15 + top * 0.6;
    if (S.ph === 'ko' && S.pf < 110 && S.win >= 0) { const L = S.p[1 - S.win]; mx = (mx + wx(L.x / FP)) / 2; mz = (mz + L.z / FP / 100) / 2; d *= 0.72; ty = 0.9; ly = 0.75; }
    if (S.ph === 'intro' && S.pf < 70) { d *= 0.85 + S.pf / 70 * 0.15; }
    const wantA = Math.atan2(-dz, dx); // camera normal (-dz, dx): player 1 stays on the left
    const k = camS.init ? Math.min(1, dt * 5) : 1, ka = camS.init ? Math.min(1, dt * 4) : 1;
    if (!camS.init) camS.ang = wantA; let dA = wantA - camS.ang; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); camS.ang += dA * ka; camS.init = true;
    camS.x += (mx - camS.x) * k; camS.z += (mz - camS.z) * k; camS.d += (d - camS.d) * k; camS.y += (ty - camS.y) * k; camS.ly += (ly - camS.ly) * k;
    camN.set(Math.sin(camS.ang), 0, Math.cos(camS.ang)); camR.set(camN.z, 0, -camN.x);
    const sway = Math.sin(performance.now() / 4000) * 0.25;
    cam.position.set(camS.x + camN.x * camS.d + camR.x * sway, camS.y, camS.z + camN.z * camS.d + camR.z * sway); cam.lookAt(camS.x, camS.ly, camS.z);
    if (shake > 0.3) { cam.position.x += (Math.random() - 0.5) * shake * 0.012; cam.position.y += (Math.random() - 0.5) * shake * 0.012; }
    const lx = (u, n2, h) => [camS.x + camR.x * u + camN.x * n2, h, camS.z + camR.z * u + camN.z * n2];
    key.position.set(...lx(-4, 6, 9)); key.target.position.set(camS.x, 0.8, camS.z);
    rim.position.set(...lx(3, -8, 4)); rim.target.position.set(camS.x, 1, camS.z); fill.position.set(...lx(6, 6, 2)); fill.target.position.set(camS.x, 1, camS.z);
    occlude();
  }

  /* ---------- per frame ---------- */
  let F2 = [null, null], lastT = performance.now(), slow = 0, slowN = 0;
  function frame(S, fx, shake) {
    const now = performance.now(), raw = (now - lastT) / 1000, dt = Math.min(0.05, raw); lastT = now;
    if (quality !== 'low' && raw < 0.5) { slowN++; slow += raw; if (slowN >= 180) { if (slow / slowN > 0.04) { quality = 'low'; applyQuality(); api.onAutoLow && api.onAutoLow(); } slow = 0; slowN = 0; } }
    useStage(S.stage);
    for (let i = 0; i < 2; i++) {
      const F = S.p[i], pal = api.sidePal(S, i);
      if (!F2[i] || F2[i].cid !== F.c || F2[i].pal !== pal) { dispose(F2[i]); F2[i] = makeFighter(F.c, pal); }
      sync(F2[i], F, S, dt);
    }
    for (const e of fx) if (!e.r3) { e.r3 = 1; if (e.k !== 'text') { effect(e); e.dead = true; } }
    updProjs(S, dt);
    stages[S.stage].update(now / 1000);
    sparks.update(dt); glows.update(dt); dust.update(dt); updSprites(dt);
    if (shock.visible) { shockT += dt; const k = shockT / 0.4; shock.scale.setScalar(0.5 + k * 3); shock.material.opacity = Math.max(0, 1 - k); if (k >= 1) shock.visible = false; }
    camera(S, dt, shake); if (stages[S.stage] && stages[S.stage].far) stages[S.stage].far.rotation.y = camS.ang;
    if (quality !== 'low' && composer) composer.render(); else renderer.render(scene, cam);
  }
  const _p = V();
  function project(xpx, ypx, zpx) { _p.set(wx(xpx), ypx / 100, (zpx || 0) / 100).project(cam); return [(_p.x + 1) / 2 * W, (1 - _p.y) / 2 * H]; }

  /* ---------- portraits for the select screen ---------- */
  function portraits(ids, pal = 0) {
    const out = {}, ps = new THREE.Scene(), pc = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    ps.environment = envTex; ps.environmentIntensity = 0.5;
    ps.add(new THREE.HemisphereLight(0xffffff, 0x332222, 0.9)); const kl = new THREE.DirectionalLight(0xffffff, 2.6); kl.position.set(2, 3, 3); ps.add(kl); const rl = new THREE.DirectionalLight(0xffc83d, 3); rl.position.set(-3, 2, -3); ps.add(rl);
    const rt = new THREE.WebGLRenderTarget(256, 256, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const buf = new Uint8Array(256 * 256 * 4);
    for (const id of ids) {
      const f = makeFighter(id, pal); scene.remove(f.root); ps.add(f.root);
      const a = f.act('K_Stance'); a.setEffectiveWeight(1); a.time = 0.3; f.mixer.update(0); f.yaw.rotation.y = 0.45; f.root.scale.setScalar(1);
      const hy = boxes.head.getCenter(V()).y; pc.position.set(0.55, hy - 0.05, 2.0); pc.lookAt(0.05, hy - 0.28, 0);
      ps.background = new THREE.Color(CH[id].col.trim).multiplyScalar(0.25);
      renderer.setRenderTarget(rt); renderer.render(ps, pc); renderer.readRenderTargetPixels(rt, 0, 0, 256, 256, buf); renderer.setRenderTarget(null);
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), img = x.createImageData(256, 256);
      for (let y = 0; y < 256; y++) img.data.set(buf.subarray((255 - y) * 1024, (256 - y) * 1024), y * 1024);
      x.putImageData(img, 0, 0); const g = x.createRadialGradient(128, 110, 60, 128, 128, 190); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
      out[id] = c; ps.remove(f.root); f.mixer.stopAllAction();
    }
    rt.dispose(); return out;
  }

  /* ---------- load ---------- */
  const readyP = Promise.resolve().then(() => api.loadAsset()).then(buf => new T.GLTFLoader().parseAsync(buf, '')).then(g => {
    base = g.scene; for (const c of g.animations) {
      // keep the body over its position: drop sideways hip drift, keep height
      for (const t of c.tracks) if (t.name === 'DEF-hips.position') { const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 1] = 0.05; } }
      clips[c.name] = c;
    }
    analyse(); analyseClips(); ready = true; applyQuality();
  }).catch(e => { failed = true; console.warn('3D load failed', e); throw e; });
  return {
    ready: readyP, get ok() { return ready; }, get failed() { return failed; },
    frame, project, resize, portraits,
    setQuality(q) { quality = q; applyQuality(); },
    reset() { camS.init = false; for (const [id, o] of projs) { scene.remove(o); } projs.clear(); sparks.clear(); glows.clear(); dust.clear(); }
  };
};
