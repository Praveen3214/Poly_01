/* Titan Clash 3D renderer. Draws the deterministic fight state with three.js.
   Bodies: Quaternius Universal Base Characters (CC0). Animations: Quaternius Universal Animation Library (CC0) plus
   KayKit Character Animations (CC0), retargeted. All baked into assets/fighters.glb (see tools/fighter-bodies.mjs).
   Costumes, extras and everything else here are built in code. */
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
    bloom = new T.UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.4, 0.95); composer.addPass(bloom); composer.addPass(grade = mkGrade()); composer.addPass(new T.OutputPass());
  }
  /* the slow-motion look: colour drains toward a cold steel grey, contrast rises, the edges darken. A plain pass (the
     composer only needs render and setSize), switched on only while the scene is slowed */
  let grade = null;
  function mkGrade() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, k: { value: 0 }, asp: { value: 1 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float k, asp; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(.2126, .7152, .0722));
          vec3 g = mix(c.rgb, vec3(l) * vec3(.86, .95, 1.12), .6 * k);
          g = mix(g, g * g * 1.9, .22 * k);
          vec2 q = (vUv - .5) * vec2(asp, 1.); float v = smoothstep(.35, 1.05, length(q));
          gl_FragColor = vec4(g * (1. - v * .75 * k), c.a); }`
    });
    const sc = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
    return { enabled: false, needsSwap: true, clear: false, renderToScreen: false, mat,
      setSize(w, h) { mat.uniforms.asp.value = w / Math.max(1, h); },
      render(r, write, read) { mat.uniforms.tDiffuse.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); r.render(sc, oc); },
      dispose() { mat.dispose(); q.geometry.dispose(); } };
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
  // model props (KayKit, CC0) from assets/arena.glb; without them each stage keeps its simple shapes
  const PR = {}, tinted = new Map();
  // prop(name, x, z, h): a copy standing on the floor (or at y), h tall (and w wide, if given), turned ry, its colour
  // multiplied by tint
  function prop(name, x, z, h, o = {}) {
    const P = PR[name], s = h / P.h, g = P.o.clone();
    if (o.tint) g.traverse(m => { if (!m.isMesh) return; const k = m.material.uuid + o.tint; if (!tinted.has(k)) { const t = m.material.clone(); t.color.multiply(C(o.tint)); tinted.set(k, t); } m.material = tinted.get(k); });
    g.scale.setScalar(s); if (o.w) { g.scale.x = g.scale.z = o.w / P.w; } g.position.set(x, (o.y || 0) - P.y0 * s, z); g.rotation.y = o.ry || 0;
    g.traverse(m => { if (m.isMesh) { m.castShadow = o.shadow !== false; m.receiveShadow = true; } });
    return g;
  }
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
    if (PR.banner) {
      // banners on the pillars between the lamps (right in front of a lamp they would glare)
      for (let i = -5; i <= 5; i += 2) { const b = prop(i % 4 === 1 || i % 4 === -3 ? 'bannerThin' : 'banner', i * 4.2, -7.06, 2.6, { y: 2.9, shadow: false }); b.userData.hang = 1; g.add(b); }
      for (const x of [-10.5, -2.1, 2.1, 10.5]) { g.add(prop('lantern', x, -7.0, 1.7)); g.add(prop('candles', x + 0.85, -6.9, 0.55, { ry: rnd() * 6 })); }
    }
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
    for (let i = 0; i < 6; i++) {
      const x = (i < 3 ? -7.5 : 7.5) + (rnd() - 0.5) * 2, top = i % 3 === 2, z = -3.8 + rnd(), ry = rnd();
      if (!PR.crateA) { const c = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), std(0x6a4a2a, { r: 0.9 })); c.position.set(x, 0.5 + (top ? 1 : 0), z); c.rotation.y = ry; c.castShadow = true; g.add(c); continue; }
      // a crate on a pallet, or a smaller one stacked on top
      if (!top) g.add(prop('pallet', x, z, 0.14, { ry }));
      g.add(prop(top ? 'crateB' : 'crateA', x, z, top ? 0.85 : 1.0, { y: top ? 1.14 : 0.14, ry: ry + (top ? 0.4 : 0) }));
    }
    if (PR.barrel) {
      [[-9.4, -3.2], [-9.9, -2.4], [9.3, -2.6], [8.6, -1.9]].forEach(([x, z], i) => g.add(prop(i % 2 ? 'keg' : 'barrel', x, z, i % 2 ? 0.9 : 1.05, { ry: rnd() * 6 })));
      [[-6.6, -2.9], [-6.9, -2.5], [6.9, -4.6]].forEach(([x, z]) => g.add(prop('sack', x, z, 0.32, { ry: rnd() * 6 })));
      g.add(prop('crateLong', 0, -4.6, 0.5, { ry: 0.08 })); g.add(prop('crateS', -0.6, -4.5, 0.42, { y: 0.5, ry: 0.5 }));
    }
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
    const ROCKS = ['rockC', 'rockD', 'rockE', 'rockB'];
    for (let i = 0; i < 10; i++) {
      const r = 0.4 + rnd() * 0.7, x = (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 8), z = -4 - rnd() * 4;
      if (PR.rockC) g.add(prop(ROCKS[i % 4], x, z, r * 1.5, { w: r * 2.2, ry: i * 1.7, tint: 0x4a3530, y: -0.1 }));
      else { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rm); b.position.set(x, 0.2, z); b.castShadow = true; g.add(b); }
    }
    if (PR.skull) {
      g.add(prop('postSkull', -9.2, -7.4, 2.7, { ry: 0.3, tint: 0xb09080 })); g.add(prop('postSkull', 9.6, -7.0, 2.4, { ry: -0.4, tint: 0xb09080 }));
      g.add(prop('skullCandle', -3.4, -7.2, 0.9, { ry: 0.25, tint: 0xd0b0a0 })); g.add(prop('skull', 4.2, -7.6, 0.75, { ry: -0.5, tint: 0xd0b0a0 }));
      g.add(prop('ribcage', 6.8, -6.9, 0.55, { ry: 1.2, tint: 0xc0a090, y: -0.05 }));
      for (const [x, z, n] of [[-6.4, -6.8, 'bones'], [2.2, -6.7, 'bones2'], [-1.2, -7.3, 'bones']]) g.add(prop(n, x, z, 0.12, { ry: rnd() * 6, tint: 0xc0a090 }));
      for (const [x, z] of [[-2.6, -7.0], [5.1, -7.0]]) g.add(prop('candleMelted', x, z, 0.45));
    }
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
        seed = 91 + q; for (let x = -AW; x <= AW + 0.01; x += 0.9) {
          const r = 0.55 + rnd() * 0.25, y = 0.35 + rnd() * 0.3, z = -AW - 0.35 - rnd() * 0.15, sy = 1.2 + rnd() * 0.6, rx = rnd() * 3, ry = rnd() * 3, rz = rnd() * 3;
          if (PR.rockE) { const b = prop(Math.round(x / 0.9) % 2 ? 'rockE' : 'rockC', x, z, r * sy * 1.3, { w: r * 2.3, ry, y: -0.05 }); b.traverse(o => { if (o.isMesh) o.material = m; }); sd.add(b); continue; }
          const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), m); b.position.set(x, y, z); b.scale.y = sy; b.rotation.set(rx, ry, rz); b.castShadow = b.receiveShadow = true; sd.add(b);
        }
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
      let hang = 0; for (let p = o; p && p !== g; p = p.parent) if (p.userData.hang) hang = 1;
      if (r < 30 && sz.x < 20 && sz.z < 20 && b.max.y > 0.3) st.occ.push({ o, c, r: Math.max(sz.x, sz.z) / 2 + 0.3, y0: hang ? 0 : b.min.y }); });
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
  // Two bodies on one skeleton: the male one for most fighters, the female one for Kira and Sera. Each fighter's costume is
  // painted over the body's skin texture per vertex (keeping the muscles' shading), and their extras are built in code.
  let base = null; const clips = {}; const meta = {}; let ready = false, failed = false;
  const BODY = cid => cid === 'kira' || cid === 'sera' ? 'F' : 'M';
  const REG = n => /neck/.test(n) ? 'neck' : /head/.test(n) ? 'head' : /spine|shoulder/.test(n) ? 'torso' : /hips/.test(n) ? 'pelvis' : /upper_arm/.test(n) ? 'uarm' : /forearm/.test(n) ? 'farm' : /hand|f_|thumb/.test(n) ? 'hand' : /thigh/.test(n) ? 'thigh' : /shin/.test(n) ? 'shin' : /foot|toe/.test(n) ? 'foot' : 'torso';
  const bodies = {}; let boxes = null; // boxes: the regions of the body being dressed
  // per body part: region and rest position per vertex; per region: a box; the eyes' centres; joint positions
  function analyse(tag, root) {
    root.updateMatrixWorld(true); const B = { root, parts: {}, boxes: {}, eyes: [V(), V()], j: {} };
    root.traverse(o => { if (o.isBone) B.j[o.name] = o.getWorldPosition(V()); });
    root.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const part = o.name.split('_')[1], g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count;
      const reg = new Array(n), wp = new Float32Array(n * 3), v = V(), ne = [0, 0];
      for (let i = 0; i < n; i++) {
        let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
        reg[i] = REG(o.skeleton.bones[bi].name); o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
        if (part === 'Body') { const b = B.boxes[reg[i]] || (B.boxes[reg[i]] = new THREE.Box3()); b.expandByPoint(v); }
        if (part === 'Eyes') { const s = v.x > 0 ? 0 : 1; B.eyes[s].add(v); ne[s]++; }
      }
      if (part === 'Eyes') B.eyes.forEach((e, s) => e.divideScalar(Math.max(1, ne[s])));
      // the file keeps positions as small integers that the skin scales; this is how long one unit of them is
      const P = g.attributes.position, k = n >> 1, a = V().fromBufferAttribute(P, 0), b = V().fromBufferAttribute(P, k);
      const unit = V(wp[0], wp[1], wp[2]).distanceTo(V(wp[k * 3], wp[k * 3 + 1], wp[k * 3 + 2])) / Math.max(1e-6, a.distanceTo(b));
      B.parts[part] = { mesh: o, reg, wp, unit };
    });
    // how bright the skin texture is on skin and on the grey shorts, so a costume colour keeps the same shading
    const im = B.parts.Body.mesh.material.map && B.parts.Body.mesh.material.map.image; B.skinL = 0.3; B.greyL = 0.5;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data;
      const lin = u => { u /= 255; return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); }; let s0 = 0, n0 = 0, s1 = 0, n1 = 0;
      for (let i = 0; i < d.length; i += 4) { const r = lin(d[i]), g = lin(d[i + 1]), bb = lin(d[i + 2]), mx = Math.max(r, g, bb), sat = mx > 0 ? (mx - Math.min(r, g, bb)) / mx : 0, l = 0.2126 * r + 0.7152 * g + 0.0722 * bb; if (sat > 0.3) { s0 += l; n0++; } else if (sat < 0.1 && l > 0.1) { s1 += l; n1++; } }
      if (n0) B.skinL = s0 / n0; if (n1) B.greyL = s1 / n1;
    } catch (e) { /* keep the guesses */ }
    bodies[tag] = B; return B;
  }
  // the width of the body around a height: [half width, front, back] of the trunk there
  function girth(B, y, dy = 0.025) {
    const P = B.parts.Body; let w = 0, f = -9, bk = 9;
    for (let i = 0; i < P.reg.length; i++) { const r = P.reg[i]; if (r !== 'torso' && r !== 'pelvis') continue; const py = P.wp[i * 3 + 1]; if (Math.abs(py - y) > dy) continue; const px = Math.abs(P.wp[i * 3]), pz = P.wp[i * 3 + 2]; if (px > 0.3) continue; w = Math.max(w, px); f = Math.max(f, pz); bk = Math.min(bk, pz); }
    return [w, f, bk];
  }
  const C = h => new THREE.Color(h);
  // near(p, a, d): within d of a joint's height (axis 'y') or of its distance from the middle (axis 'x', arms)
  const nearY = (p, j, d) => Math.abs(p.y - j.y) < d, nearX = (p, j, d) => Math.abs(Math.abs(p.x) - Math.abs(j.x)) < d;
  const OUTFIT = {
    gorr: { main: { r: 0.82 }, joint: {}, eyes: 0xffa000, inflate: { torso: 0.02, uarm: 0.018, farm: 0.014, thigh: 0.016, shin: 0.01, neck: 0.018, pelvis: 0.014, hand: 0.006, head: 0.003 },
      col(r, p) { if (r === 'pelvis' || (r === 'thigh' && p.y > 0.7)) return 0x4a2f1e; if (r === 'hand') return 0x6a6858; if (r === 'foot') return 0x575f4b; return 0x7f8a6e; } },
    ruin: { main: { r: 0.6 }, joint: { e: 0xff4a00, ei: 2.2 }, crack: true, eyes: 0xffe14d, inflate: { torso: 0.024, uarm: 0.02, farm: 0.016, thigh: 0.018, shin: 0.012, neck: 0.02, pelvis: 0.016, hand: 0.008, head: 0.003 },
      col(r, p) { if (r === 'pelvis' || (r === 'thigh' && p.y > 0.72)) return 0x241010; if (r === 'hand') return 0x2a1210; if (r === 'foot') return 0x3a1410; return 0x8e2a1c; } },
    toro: { main: { r: 0.5 }, joint: {}, skin: 0xc49a80, eyes: 'real', inflate: { torso: 0.012, uarm: 0.01, farm: 0.008, thigh: 0.01, shin: 0.006, neck: 0.012, pelvis: 0.01, hand: 0.004 },
      col(r, p, B) { if (r === 'head') return (p.z > 0.03 && p.y < boxes.head.min.y + 0.07) || B.eyes.some(e => e.distanceTo(p) < 0.024) ? 0xc98b5e : 0xd42a24; if (r === 'pelvis' || (r === 'thigh' && p.y > 0.7)) return 0x1f4fb5; if (r === 'foot' || (r === 'shin' && p.y < 0.4)) return 0xece6d8; if (r === 'hand') return 0xd42a24; return 0xc98b5e; } },
    kira: { main: { r: 0.42, m: 0.25 }, joint: { e: 0x22e0ff, ei: 2.4 }, eyes: null, inflate: { torso: 0.002, uarm: 0.002, thigh: 0.002, farm: 0.002, shin: 0.002, pelvis: 0.002 },
      col(r, p) { if (r === 'head' || r === 'neck') return 0x101016; if (r === 'hand') return 0x262a34; if (r === 'foot') return 0x0c0c10; if (r === 'pelvis') return 0x14141c; return 0x1c1c26; },
      glow(r, p, B) { const J = B.j; return (r === 'farm' && nearX(p, J['DEF-handL'], 0.008) && Math.abs(p.x) < Math.abs(J['DEF-handL'].x)) || (r === 'shin' && nearY(p, J['DEF-footL'].clone().setY(J['DEF-footL'].y + 0.08), 0.007)) || ((r === 'pelvis' || r === 'torso') && nearY(p, J['DEF-spine001'], 0.006)) || ((r === 'uarm' || r === 'torso') && nearX(p, J['DEF-upper_armL'], 0.004) && p.y > J['DEF-upper_armL'].y) ? 1 : 0; } },
    tao: { main: { r: 0.62 }, joint: {}, skin: 0xfff0e4, eyes: 'real', brows: 0xe8e4dc, inflate: { torso: 0.012, uarm: 0.014, thigh: 0.012, shin: 0.006, pelvis: 0.01 },
      // the gi opens in a V down the chest; cover() fades its edge over a few centimetres so it does not zigzag
      cover(r, p) { return r === 'torso' && p.z > 0.02 ? Math.min(1, Math.max(0, 0.5 + (Math.abs(p.x) - (p.y - 1.3) * 0.55 - 0.015) / 0.03 + (1.3 - p.y) / 0.03)) : 1; },
      col(r, p) { if (r === 'torso' || r === 'uarm') return 0xd9621c; if (r === 'pelvis' || r === 'thigh' || (r === 'shin' && p.y > 0.24)) return 0xc4661a; if (r === 'foot' || r === 'shin') return 0xe9dcc3; return 0xd9a273; } },
    bolt: { main: { r: 0.32, m: 0.85 }, joint: { e: 0xff2a1a, ei: 1.6 }, eyes: null, inflate: { torso: 0.018, uarm: 0.012, farm: 0.01, thigh: 0.012, shin: 0.01, pelvis: 0.012, head: 0.003 },
      col(r, p) { if (r === 'torso' || r === 'pelvis') return 0x4a525c; if (r === 'hand' || r === 'foot') return 0x5b636d; if (r === 'head') return 0x9aa3ad; return 0xa7b0ba; },
      glow(r, p, B) { const J = B.j; return ((r === 'uarm' || r === 'farm') && nearX(p, J['DEF-forearmL'], 0.007)) || ((r === 'thigh' || r === 'shin') && nearY(p, J['DEF-shinL'], 0.007)) || (r === 'torso' && nearY(p, J['DEF-spine002'], 0.005) && p.z > 0) ? 1 : 0; } }
  };
  // Sera: a crimson sleeveless bodysuit, long black gloves and thigh boots
  OUTFIT.sera = { main: { r: 0.45, m: 0.05 }, joint: {}, skin: 0xfff0e8, eyes: 'real', brows: 0x241418, inflate: { torso: 0.002, uarm: 0.002, thigh: 0.003, farm: 0.002, shin: 0.002, pelvis: 0.003 },
    col(r, p, B) { const J = B.j;
      if (r === 'head' || r === 'neck' || (r === 'torso' && p.y > J['DEF-neck'].y - 0.035 && p.z > -0.02 && Math.abs(p.x) < 0.07)) return 0xe6b996;
      if (r === 'uarm') return Math.abs(p.x) > Math.abs(J['DEF-upper_armL'].x) + 0.14 ? 0x141014 : 0xe6b996;
      if (r === 'farm' || r === 'hand' || r === 'foot' || r === 'shin' || (r === 'thigh' && p.y < J['DEF-shinL'].y + 0.2)) return 0x141014;
      if ((r === 'torso' || r === 'pelvis') && nearY(p, J['DEF-spine001'].clone().setY(J['DEF-spine001'].y - 0.05), 0.022)) return 0x141014;
      return 0xa3122a; } };
  // Bram: an old boxer in a cream vest, brown trousers, boots, and his hands wrapped
  OUTFIT.bram = { main: { r: 0.7 }, joint: {}, skin: 0xe8c4a8, eyes: 'real', brows: 0xb4b0a8, inflate: { torso: 0.008, uarm: 0.006, farm: 0.006, thigh: 0.006, shin: 0.004, neck: 0.008, pelvis: 0.008, hand: 0.004 },
    // the vest's neckline and arm holes fade over a few centimetres, like Tao's gi
    cover(r, p, B) {
      if (r !== 'torso' && r !== 'neck' && r !== 'uarm') return 1; const top = B.j['DEF-neck'].y, ax = Math.abs(p.x), cl = v => Math.min(1, Math.max(0, v));
      // (the chest has few vertices, so the edges sit on rows of them: a high scoop and arm holes at the shoulder)
      const neck = top - 0.02 - 0.03 * Math.max(0, 1 - (ax / 0.06) ** 2);
      return Math.min(cl(0.5 + (neck - p.y) / 0.02), cl(0.5 + (0.17 + Math.max(0, top - 0.19 - p.y) * 1.5 - ax) / 0.02)); },
    col(r, p, B) { const J = B.j, ax = Math.abs(p.x);
      if (r === 'hand' || (r === 'farm' && ax > Math.abs(J['DEF-handL'].x) - 0.07)) return 0xf0ece0;
      if (r === 'foot' || (r === 'shin' && p.y < 0.3)) return 0x22160e;
      if (r === 'pelvis' || r === 'thigh' || r === 'shin' || (r === 'torso' && p.y < J['DEF-hips'].y + 0.12)) return 0x54402f;
      if (r === 'torso' || (r === 'neck' && p.y < J['DEF-neck'].y) || (r === 'uarm' && ax < Math.abs(J['DEF-upper_armL'].x) - 0.02)) return 0xb8ad94;
      return 0xc79878; } };
  const kits = {};
  // colour schemes: api.palHex(hex, pal, glow) recolours one colour (0 = original). Natural skin is kept.
  const SKIN = { toro: [0xc98b5e], tao: [0xd9a273], sera: [0xe6b996], bram: [0xc79878] };
  const pc = (h, pal, glow) => pal ? api.palHex(h, pal, glow) : h;
  // compressed positions become plain numbers before they are moved
  const floats = A => { const f = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) { f[i * 3] = A.getX(i); f[i * 3 + 1] = A.getY(i); f[i * 3 + 2] = A.getZ(i); } return new THREE.BufferAttribute(f, 3); };
  function bodyMat(B, src, O, pal) {
    const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, vertexColors: true, roughness: O.main.r, metalness: O.main.m || 0 });
    const glow = O.joint.e != null ? C(pc(O.joint.e, pal, 1)).multiplyScalar(O.joint.ei || 1) : C(0);
    const u = { uSkin: { value: C(O.skin ?? 0xffffff) }, uGlow: { value: O.crack ? C(0) : glow }, uCrack: { value: O.crack ? glow : C(0) }, uSkinL: { value: B.skinL }, uGreyL: { value: B.greyL } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <color_vertex>', '#include <color_vertex>\nvGlow = glow;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkin, uGlow, uCrack; uniform float uSkinL, uGreyL; varying float vGlow;')
        .replace('#include <color_fragment>', [
          'vec3 tcT = diffuseColor.rgb; float tcMx = max(tcT.r, max(tcT.g, tcT.b)), tcSat = tcMx > 0.0 ? (tcMx - min(tcT.r, min(tcT.g, tcT.b))) / tcMx : 0.0;',
          'float tcShade = clamp(dot(tcT, vec3(0.2126, 0.7152, 0.0722)) / mix(uGreyL, uSkinL, smoothstep(0.1, 0.3, tcSat)), 0.45, 1.5);',
          'diffuseColor.rgb = mix(tcT * uSkin, vColor.rgb * tcShade, vColor.a);'].join('\n'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * vGlow + uCrack * vColor.a * smoothstep(0.85, 0.55, tcShade);');
    };
    return m;
  }
  function getKit(cid, pal) {
    const kk = cid + '_' + pal; if (kits[kk]) return kits[kk];
    const O = OUTFIT[cid], B = bodies[BODY(cid)], P = B.parts.Body; boxes = B.boxes;
    const g = P.mesh.geometry.clone(), n = g.attributes.position.count, nor = g.attributes.normal, pos = floats(g.attributes.position); g.setAttribute('position', pos);
    const col = new Float32Array(n * 4), glow = new Float32Array(n), c = new THREE.Color(), p = V();
    for (let i = 0; i < n; i++) {
      const r = P.reg[i]; p.set(P.wp[i * 3], P.wp[i * 3 + 1], P.wp[i * 3 + 2]); const h0 = O.col(r, p, B);
      if ((SKIN[cid] || []).includes(h0)) { c.set(h0); col.set([c.r, c.g, c.b, 0], i * 4); } else { c.set(pc(h0, pal)); col.set([c.r, c.g, c.b, O.cover ? O.cover(r, p, B) : 1], i * 4); }
      glow[i] = O.glow ? O.glow(r, p, B) : 0;
      const d = (O.inflate[r] || 0) / P.unit; if (d) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * d, pos.getY(i) + nor.getY(i) * d, pos.getZ(i) + nor.getZ(i) * d);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 1)); g.computeBoundingSphere();
    const m = bodyMat(B, P.mesh.material, O, pal); m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = m.emissiveIntensity;
    // eyes: the model's own, glowing, or hidden under a visor; brows only where a face shows
    const eyes = O.eyes === 'real' ? B.parts.Eyes.mesh.material : O.eyes ? glowMat(pc(O.eyes, pal, 1)) : null;
    const brows = O.brows != null ? std(O.brows, { r: 0.9 }) : null;
    return (kits[kk] = { body: { g, m }, eyes, brows });
  }
  function headInfo() { const b = boxes.head, c = b.getCenter(V()), s = b.getSize(V()); return { c, s, front: b.max.z, top: b.max.y, bot: b.min.y }; }
  function accessories(cid, pal, add) {
    const B = bodies[BODY(cid)]; boxes = B.boxes;
    const h = headInfo(), hc = h.c, fz = h.front, tb = boxes.torso, chestZ = tb.max.z, chestY = tb.max.y - 0.2;
    const tint = c => pc(c, pal, 1);
    const horns = (pts, r, mat) => { for (const s of [-1, 1]) { const m = new THREE.Mesh(taper(pts.map(p => [p[0] * s, hc.y + p[1], hc.z + p[2]]), r), mat); m.castShadow = true; add('DEF-head', m); } };
    // a belt fitted around the waist, just under the navel
    const belt = (col, met) => { const y = B.j['DEF-spine001'].y - 0.06, [w, f, bk] = girth(B, y), R = w + 0.012; const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.028, 10, 40), std(col, { r: 0.35, m: met ? 0.9 : 0 })); t.rotation.x = Math.PI / 2; t.scale.set(1, ((f - bk) / 2 + 0.012) / R, 1); t.position.set(0, y, (f + bk) / 2); add('DEF-hips', t); return { t, y, front: f + 0.03 }; };
    const bracer = (bone, col, met) => { const b = boxes.farm; const cx = (b.max.x + b.min.x) / 2; for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.12, 16), std(col, { r: 0.35, m: met ? 0.9 : 0 })); m.rotation.z = Math.PI / 2; m.position.set(s * (Math.abs(b.max.x) - 0.07), b.getCenter(V()).y, 0); add(s > 0 ? 'DEF-forearmL' : 'DEF-forearmR', m); } };
    if (cid === 'gorr' || cid === 'ruin') {
      const big = cid === 'ruin';
      horns(big ? [[0.07, 0.05, 0], [0.17, 0.12, -0.03], [0.25, 0.22, -0.12], [0.27, 0.26, -0.3]] : [[0.07, 0.04, 0], [0.16, 0.09, 0.02], [0.2, 0.2, 0.05], [0.17, 0.32, 0.1]], big ? 0.046 : 0.038, big ? std(0x1a0c0a, { r: 0.3, m: 0.3 }) : std(0xe6dcc0, { r: 0.45 }));
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.026, 0.05), std(big ? 0x5a1a10 : 0x4f5642, { r: 0.9 })); brow.position.set(0, hc.y + 0.04, fz - 0.02); brow.rotation.x = 0.2; add('DEF-head', brow);
      for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.05, 8), std(0xf0e8d0, { r: 0.4 })); t.position.set(s * 0.03, hc.y - 0.055, fz - 0.012); add('DEF-head', t); }
      bracer('farm', big ? 0x2a1a14 : 0xc9a227, true);
      belt(big ? 0x2a1a14 : 0x6a4a2a, big);
      const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), std(big ? 0x1a0c0a : 0x5c6250, { r: 0.9, flat: true })); pad.scale.set(1.3, 0.75, 1.1);
      const sh = boxes.uarm; pad.position.set(sh.max.x - 0.22, tb.max.y - 0.07, 0); add('DEF-shoulderL', pad);
      if (big) {
        const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(-0.28, 0.5); shape.quadraticCurveTo(-0.7, 0.86, -1.25, 0.95); shape.quadraticCurveTo(-1.02, 0.62, -1.12, 0.36); shape.quadraticCurveTo(-0.84, 0.34, -0.95, 0.06); shape.quadraticCurveTo(-0.6, 0.1, -0.66, -0.22); shape.quadraticCurveTo(-0.3, -0.12, 0, 0);
        const wg = new THREE.ShapeGeometry(shape, 14), wm = new THREE.MeshStandardMaterial({ color: 0x4a0f0a, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x3a0800, emissiveIntensity: 0.6 });
        for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(s * 0.1, chestY + 0.06, tb.min.z + 0.04); const w = new THREE.Mesh(wg, wm); w.scale.set(-s * 0.72, 0.72, 0.72); w.rotation.y = s * 0.5; w.castShadow = true; piv.add(w); piv.userData.wing = s; add('DEF-spine003', piv); }
      }
    }
    if (cid === 'toro') {
      // white trim around the mask's eye holes
      for (const e of B.eyes) { const p = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 24), std(0xffffff, { r: 0.4 })); p.scale.set(1.25, 0.8, 1); p.position.set(e.x, e.y, e.z - 0.004); p.rotation.z = -Math.sign(e.x) * 0.35; add('DEF-head', p); }
      horns([[0.06, 0.07, 0.01], [0.1, 0.12, 0.04], [0.12, 0.17, 0.09]], 0.018, std(0xffffff, { r: 0.4 }));
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(h.s.x * 0.5 + 0.004, 0.009, 8, 40, Math.PI), std(0xffc83d, { r: 0.3, m: 0.8 })); stripe.rotation.y = Math.PI / 2; stripe.position.set(0, hc.y, hc.z); add('DEF-head', stripe);
      const b = belt(tint(0xffc83d), true); const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 28), std(0xffe28a, { r: 0.25, m: 1 })); pl.rotation.x = Math.PI / 2; pl.position.set(0, b.y, b.front); add('DEF-hips', pl);
    }
    if (cid === 'kira') {
      const r = h.s.x * 0.5 + 0.006; const v = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 32, 1, true, -1.05, 2.1), glowMat(tint(0x22e0ff))); v.position.set(0, hc.y + 0.012, hc.z); v.scale.z = h.s.z / h.s.x; add('DEF-head', v);
      const sc = new THREE.Group(); sc.position.set(0, tb.max.y - 0.02, tb.min.z + 0.03); const sm = new THREE.Mesh(taper([[0, 0, 0], [0.02, -0.06, -0.25], [-0.03, -0.12, -0.5], [0.02, -0.22, -0.72]], 0.045), std(tint(0x22e0ff), { r: 0.5, e: tint(0x0a5a70), ei: 1 })); sc.add(sm); sc.userData.scarf = 1; add('DEF-spine003', sc);
      const kat = new THREE.Group(); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.95, 0.02), std(0x2a2a30, { r: 0.3, m: 0.7 })); kat.add(blade); const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 10), std(0x22e0ff, { r: 0.4, e: 0x0a5a70 })); hilt.position.y = 0.6; kat.add(hilt); const guard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.06), std(0x888890, { m: 0.9, r: 0.3 })); guard.position.y = 0.47; kat.add(guard);
      kat.position.set(0, tb.getCenter(V()).y + 0.05, tb.min.z - 0.02); kat.rotation.z = 0.75; add('DEF-spine003', kat);
    }
    if (cid === 'tao') {
      for (const s of [-1, 1]) {
        const mu = new THREE.Mesh(taper([[s * 0.008, -0.025, -0.002], [s * 0.035, -0.04, -0.004], [s * 0.045, -0.1, -0.012]].map(p => [p[0], hc.y + p[1], fz + p[2]]), 0.007), std(0xe8e4dc)); add('DEF-head', mu); }
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 14), std(0xe8e4dc, { r: 0.9 })); beard.rotation.x = Math.PI - 0.35; beard.position.set(0, hc.y - 0.12, fz - 0.03); add('DEF-head', beard);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), std(0x1a1410, { r: 0.6 })); knot.position.set(0, h.top - 0.005, hc.z - 0.04); add('DEF-head', knot);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 8, 16), std(0xc9a227, { m: 0.9, r: 0.3 })); ring.position.set(0, h.top + 0.02, hc.z - 0.045); add('DEF-head', ring);
      const bm = std(0x5a2a14, { r: 0.4 }); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), bm); b.position.set(Math.sin(a) * 0.1, tb.max.y - 0.07 - Math.max(0, Math.cos(a)) * 0.07, Math.cos(a) * 0.085 + 0.005); add('DEF-spine003', b); }
      belt(0x5a1010, false);
    }
    for (const [n, c] of HAIRDO[cid] || []) hair(B, n, c, add);
    if (cid === 'sera') {
      const y = B.j['DEF-spine001'].y - 0.05, [, f] = girth(B, y); const bk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.012), std(tint(0xd4af37), { r: 0.25, m: 1 })); bk.position.set(0, y, f + 0.006); add('DEF-hips', bk);
      for (const e of B.eyes) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0025, 6, 16), std(0xd4af37, { r: 0.25, m: 1 })); ring.position.set(Math.sign(e.x) * (h.s.x * 0.5 + 0.002), e.y - 0.065, hc.z - 0.01); ring.rotation.y = Math.PI / 2; add('DEF-head', ring); }
    }
    if (cid === 'bram') {
      const b = belt(tint(0x5a2418), false); const bk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.012), std(0xb08d57, { r: 0.3, m: 0.9 })); bk.position.set(0, b.y, b.front - 0.012); add('DEF-hips', bk);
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
  // a hairstyle from assets/hair.glb, moved from the eyes of the body it was made for onto this body's eyes
  const HAIR = {};
  function hair(B, name, col, add) {
    const H = HAIR[name]; if (!H) return; H.fit = H.fit || new Map(); H.mats = H.mats || {}; // one fitted copy per body, one material per colour
    let g = H.fit.get(B);
    if (!g) { const m0 = H.eyes[0].clone().add(H.eyes[1]).multiplyScalar(0.5), m1 = B.eyes[0].clone().add(B.eyes[1]).multiplyScalar(0.5), k = B.eyes[0].distanceTo(B.eyes[1]) / H.eyes[0].distanceTo(H.eyes[1]);
      g = H.g.clone(); g.translate(-m0.x, -m0.y, -m0.z); g.scale(k, k, k); g.translate(m1.x, m1.y, m1.z); H.fit.set(B, g); }
    const m = new THREE.Mesh(g, H.mats[col] || (H.mats[col] = H.mat(col))); m.castShadow = true; add('DEF-head', m);
  }
  const HAIRDO = { sera: [['long', 0x2a1214]], bram: [['buzzed', 0x8e8c88], ['beard', 0xcfccc4]] };
  function makeFighter(cid, pal) {
    const kit = getKit(cid, pal);
    const model = T.SkeletonUtils.clone(bodies[BODY(cid)].root);
    const bones = {}; model.traverse(o => {
      if (o.isBone) bones[o.name] = o; if (!o.isSkinnedMesh) return;
      const part = o.name.split('_')[1]; o.frustumCulled = false;
      if (part === 'Body') { o.geometry = kit.body.g; o.material = kit.body.m; o.castShadow = true; o.receiveShadow = true; }
      else { const m = part === 'Eyes' ? kit.eyes : kit.brows; if (m) o.material = m; else o.visible = false; }
    });
    model.updateMatrixWorld(true);
    const extras = [];
    accessories(cid, pal, (bn, obj) => { model.add(obj); obj.updateMatrixWorld(true); bones[bn].attach(obj); obj.traverse(o => { if (o.isMesh) o.castShadow = true; }); extras.push(obj); });
    const root = new THREE.Group(), yaw = new THREE.Group(), tilt = new THREE.Group();
    root.add(yaw); yaw.add(tilt); tilt.add(model); tilt.position.y = 1.0; model.position.y = -1.0;
    scene.add(root);
    const mixer = new THREE.AnimationMixer(model), acts = {};
    const act = n => { if (acts[n]) return acts[n]; const a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(0); return (acts[n] = a); };
    const wings = [], scarves = []; extras.forEach(e => e.traverse(o => { if (o.userData.wing) wings.push(o); if (o.userData.scarf) scarves.push(o); }));
    return { cid, pal, root, yaw, tilt, model, bones, mixer, act, acts, layers: [], serial: 0, last: {}, face: 1, lift: 0, mats: [kit.body.m], wings, scarves, spinA: 0 };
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
    for (const n of ['Crouch_Idle_Loop', 'K_PunchA']) clips[n + '_L'] = new THREE.AnimationClip(n + '_L', clips[n].duration, clips[n].tracks.filter(t => low.test(t.name)));
    for (const n of ['Punch_Jab', 'Punch_Cross', 'K_PunchA']) { clips[n + '_U'] = new THREE.AnimationClip(n + '_U', clips[n].duration, clips[n].tracks.filter(t => !low.test(t.name))); meta[n + '_U'] = meta[n]; }
  }
  const dur = n => clips[n].duration;
  const loopT = (n, t) => ((t % dur(n)) + dur(n)) % dur(n);
  // where in its clip a strike is: a slow wind-up that snaps into the hit, a hold while it can hit, then a recovery that
  // eases out (not the same speed all the way, which looks mechanical)
  function atkT(n, t, m) {
    const md = meta[n] || { ti: dur(n) * 0.4 }, ti = md.ti, s = m.s, a = m.a || 1, r = m.r || 1;
    if (t <= s) return ti * Math.pow(Math.max(0, t) / s, 1.8);
    if (t <= s + a) return ti;
    const q = Math.min(1, (t - s - a) / r); return Math.min(dur(n) - 0.001, ti + (dur(n) - ti) * (1 - (1 - q) * (1 - q)));
  }
  const bell = (t, c, w) => Math.max(0, 1 - Math.abs(t - c) / w);
  const GRAV = 95; // the fight's gravity per frame (G in index.html)
  const _hh = V(), _hs = V(), _w1 = V(), _w2 = V(), _wq = new THREE.Quaternion();
  /* a limb aimed at a part of the other fighter: the direction (in the body's own frame) from one of a's bones to one
     of o's, or null when either is missing or the target is not in front */
  function toward(a, bone, o, tb, dy, minZ = 0.35) {
    if (!a || !o || !a.bones[bone] || !o.bones[tb]) return null;
    const p = a.bones[bone].getWorldPosition(_w1), q = o.bones[tb].getWorldPosition(_w2); q.y += dy || 0; q.sub(p).normalize();
    a.model.getWorldQuaternion(_wq).invert(); q.applyQuaternion(_wq); return q.z > minZ ? [q.x, q.y, q.z] : null;
  }
  function choose(F, S, lt, fo, fa) {
    const st = F.st, fr = lt, c = CH[F.c], out = { parts: null, tilt: 0, spin: 0, aims: [], lean: 0 };
    if (F.mv) {
      const m = CM[F.c][F.mv], t = F.mf; let n = null;
      const act = t <= m.s ? t / m.s : t <= m.s + m.a ? 1 : Math.max(0, 1 - (t - m.s - m.a) / Math.max(4, m.r * 0.6));
      const kside = meta.K_Kick.side, leg = (dir, w) => out.aims.push(['DEF-thigh' + kside, 'DEF-shin' + kside, dir, w], ['DEF-shin' + kside, 'DEF-foot' + kside, dir, w]);
      const knee = (th, sh, w) => out.aims.push(['DEF-thigh' + kside, 'DEF-shin' + kside, th, w], ['DEF-shin' + kside, 'DEF-foot' + kside, sh, w]);
      const arm = (nm, ua, fa, w) => { const sd = meta[nm] ? meta[nm].side : 'R'; out.aims.push(['DEF-upper_arm' + sd, 'DEF-forearm' + sd, ua, w], ['DEF-forearm' + sd, 'DEF-hand' + sd, fa, w]); };
      const crouchUpper = (nm) => { const tt = atkT(nm, t, m), k = t <= m.s ? t / m.s : 1; out.parts = [[nm + '_U', tt, 1], ['Crouch_Idle_Loop_L', 0.6, Math.max(0, 1 - k * 1.3)], [nm, tt, Math.min(1, k * 1.3)]]; const w = bell(t, m.s + 1, m.s * 0.7 + 6);
        // the upper arm drives at the other fighter's chin and the forearm rises into it, so the fist meets the jaw
        const sd = meta[nm] ? meta[nm].side : 'R', d = at('DEF-upper_arm' + sd, 'chin');
        if (d) { const l = Math.hypot(d[0], d[1] + 0.9, d[2]); arm(nm, d, [d[0] / l, (d[1] + 0.9) / l, d[2] / l], w); } else arm(nm, [0, 0.82, 0.57], [0, 1, 0.1], w);
        out.lean = -w * 3; };
      let an = m.an || 'jab';
      if (F.mv === 'sp') { const ty = c.sp.type; an = ty === 'proj' ? (F.c === 'bolt' ? 'cross' : 'cast') : ty === 'tele' ? 'midk' : ty === 'rush' ? (c.sp.an === 'hook' ? 'haymaker' : 'rush') : 'grab'; if (ty === 'tele' && t < m.s - 2) { out.parts = [['K_DodgeBack', Math.min(dur('K_DodgeBack') - 0.01, t / 10 * dur('K_DodgeBack')), 1]]; return out; } }
      if (F.mv === 'j') an = 'jkick';
      /* what a strike aims at: the head for highs, the chest or stomach for mids, the knee for lows; a fighter in the
         air (a juggle) is hit where the body is. Straights reach full length at it; other strikes only aim at a juggle */
      // (once the strike has landed it keeps the aim it landed with: a knockdown or launcher throws the other fighter
      // into the air at the hit, which must not swing the limb over to a juggle aim)
      const Ot = S.p.find(p => p.x !== F.x || p.z !== F.z), up0 = !!Ot && (Ot.y > 0 || Ot.st === 'air'), up = fa ? (F.hit ? !!fa.upHeld : (fa.upHeld = up0)) : up0, ko = Ot ? 1.12 * CH[Ot.c].sc / 100 : 1;
      const at = (bone, kind) => up ? toward(fa, bone, fo, 'DEF-spine002') : kind === 'head' ? toward(fa, bone, fo, 'DEF-head', 0.05 * ko) : kind === 'chin' ? toward(fa, bone, fo, 'DEF-head', -0.02 * ko) : kind === 'knee' ? toward(fa, bone, fo, 'DEF-shinL') : kind === 'foot' ? toward(fa, bone, fo, 'DEF-footL', 0.06 * ko, 0.05) : toward(fa, bone, fo, kind === 'belly' ? 'DEF-spine001' : 'DEF-spine003');
      const armAt = (nm, kind, w) => { const sd = meta[nm] ? meta[nm].side : 'R', d = at('DEF-upper_arm' + sd, kind); if (d) arm(nm, d, d, w); return !!d; };
      switch (an) {
        case 'jab': n = 'Punch_Jab'; if (up) armAt('Punch_Jab', 'chest', act * 0.9); break;
        case 'cross': n = 'Punch_Cross'; armAt('Punch_Cross', m.lv === 'h' ? 'head' : 'chest', act * 0.9); break;
        case 'hook': n = 'K_PunchA'; if (up) armAt('K_PunchA', 'chest', act * 0.8); break;
        case 'lariat': { n = 'K_PunchA'; // the arm swings at the other fighter's head (often lowered in a guard), from the shoulder
          const sd = meta.K_PunchA ? meta.K_PunchA.side : 'R', sh = fa && fa.bones['DEF-upper_arm' + sd], k = 1.12 * c.sc / 100;
          const y = sh && fo && fo.bones['DEF-head'] ? Math.max(-0.45, Math.min(0.35, (fo.bones['DEF-head'].getWorldPosition(_hh).y + 0.05 * k - sh.getWorldPosition(_hs).y) / (0.62 * k))) : 0.25;
          arm('K_PunchA', [0.15, y, Math.sqrt(1 - y * y - 0.0225)], [0.1, y, Math.sqrt(1 - y * y - 0.01)], act * 0.9); out.spin = -act * 0.6; break; }
        case 'backfist': n = 'Punch_Jab'; out.spin = t <= m.s ? (t / m.s) * Math.PI * 2 : 0; break;
        case 'body': n = 'Punch_Cross'; out.lean = act * 14; if (!armAt('Punch_Cross', 'belly', act * 0.85)) arm('Punch_Cross', [0, -0.3, 0.95], [0, -0.35, 0.94], act * 0.8); break;
        case 'elbow': n = 'Punch_Cross'; arm('Punch_Cross', at('DEF-upper_arm' + (meta.Punch_Cross ? meta.Punch_Cross.side : 'R'), m.lv === 'h' ? 'head' : 'chest') || [0, 0.1, 1], [-0.85, 0.25, 0.4], act); out.spin = -act * 0.45; break;
        case 'upper': crouchUpper(F.mv === 'rage' ? 'K_PunchA' : 'Punch_Cross'); out.side = meta[F.mv === 'rage' ? 'K_PunchA' : 'Punch_Cross'].side; out.limb = 'hand'; break;
        case 'dup': crouchUpper('Punch_Cross'); out.side = meta.Punch_Cross.side; out.limb = 'hand'; break;
        case 'hammer': n = 'Sword_Attack'; out.lean = act * 10; break;
        case 'palm': case 'grab': n = 'Push_Loop'; out.lean = act * 8; break;
        case 'cast': n = 'Spell_Simple_Shoot'; break;
        case 'head': { // a headbutt: the body pitches forward from the hips just far enough to bring the head down onto
          // the other fighter's head (the head sits about 0.55 above the hips' pivot, in the body's own size)
          const k = 1.12 * c.sc / 100, ty = fo && fo.bones['DEF-head'] ? fo.bones['DEF-head'].getWorldPosition(_hh).y : 1.6 * ko;
          const deg = Math.max(25, Math.min(50, Math.acos(Math.max(-1, Math.min(1, (ty - (F.y / FP / 100) - k) / (0.55 * k)))) / RAD));
          out.parts = [['K_Stance', 0.2, 1]]; out.lean = act * deg; out.limb = 'head'; break; }
        case 'haymaker': { /* a wide looping hook thrown with a lunging step: the arm is cocked far out to the side with the
          elbow bent, swings round at the other fighter's head and lands with the fist coming in across, the body turning
          into it. The swing is the aim at the head turned outward about the vertical: 110 degrees out (the upper arm) at
          the start, 35 out at the hit, while the forearm comes from 60 out to 35 in (so the elbow is bent) */
          const nm = 'Punch_Cross', sd = meta[nm] ? meta[nm].side : 'R', a = m.a || 1;
          out.parts = [[nm + '_U', atkT(nm, t, m), 1], ['K_PunchA_L', atkT('K_PunchA', t, m), 1]]; out.side = sd; out.limb = 'hand';
          const d = at('DEF-upper_arm' + sd, 'head') || [0, 0.1, 0.99], sh = fa && fa.bones['DEF-upper_arm' + sd];
          const sx = sh ? Math.sign(fa.model.worldToLocal(sh.getWorldPosition(_hs)).x) || -1 : -1;
          const turn = deg => { const cs = Math.cos(deg * RAD), sn = Math.sin(deg * RAD); return [d[0] * cs + sx * d[2] * sn, d[1], d[2] * cs - sx * d[0] * sn]; };
          const k = t <= m.s ? Math.pow(Math.max(0, t) / m.s, 1.6) : 1, ft = t > m.s + a ? Math.min(1, (t - m.s - a) / 8) : 0; // swing, follow-through
          // (the arm draws back and the body turns away over the first few frames, not in one)
          arm(nm, turn(110 - 75 * k - 30 * ft), turn(60 - 95 * k - 25 * ft), t <= m.s ? Math.min(1, t / 6) : act);
          out.spin = t <= m.s ? (0.3 - 0.65 * k) * Math.min(1, t / 6) : -0.35 * act; out.lean = act * 12; break; }
        case 'rush': out.parts = [['K_Run', loopT('K_Run', t / 60), 1]]; out.lean = 26; arm('Punch_Cross', [0.3, -0.2, 0.93], [0.2, 0.3, 0.93], 0.8); out.side = meta.Punch_Cross.side; out.limb = 'hand'; break;
        case 'lowk': n = 'K_Kick'; break;
        case 'midk': n = 'K_Kick'; break;
        case 'highk': case 'spin': n = 'K_Kick'; break;
        case 'knee': n = 'K_Kick'; break;
        case 'axe': n = 'K_Kick'; break;
        case 'stomp': n = 'K_Kick'; break;
        case 'fly': case 'jkick': n = 'K_Kick'; out.tilt = an === 'fly' ? -act * 18 : 0; break;
        case 'sweep': out.parts = [['Crouch_Idle_Loop', 0.6, 1]]; { const w = act; out.aims.push(['DEF-thighR', 'DEF-shinR', [0.3, -0.42, 0.86], w], ['DEF-shinR', 'DEF-footR', [0.25, -0.5, 0.83], w]); out.spin = -w * 0.5; } out.side = 'R'; out.limb = 'toe'; break;
        case 'dkick': out.parts = [['Crouch_Idle_Loop', 0.6, 1]]; out.aims.push(['DEF-thighR', 'DEF-shinR', [0.05, -0.3, 0.95], act], ['DEF-shinR', 'DEF-footR', [0.05, -0.42, 0.9], act]); out.side = 'R'; out.limb = 'toe'; break;
        case 'djab': out.parts = [['Punch_Jab_U', atkT('Punch_Jab', t, m), 1], ['Crouch_Idle_Loop_L', 0.6, 1]]; out.side = meta.Punch_Jab.side; out.limb = 'hand'; break;
        default: n = 'Punch_Jab';
      }
      if (n) {
        const air = F.mv === 'j', tt = air ? (t <= m.s ? atkT(n, t, m) : meta[n].ti) : atkT(n, t, m); out.parts = out.parts || [[n, tt, 1]];
        out.side = meta[n] ? meta[n].side : 'R'; out.kick = n === 'K_Kick';
        out.limb = an === 'knee' ? 'shin' : an === 'elbow' ? 'forearm' : out.kick ? 'toe' : 'hand';
        if (n === 'K_Kick') {
          const w = air ? (t > m.s ? 1 : t / m.s) : bell(tt, meta.K_Kick.ti, 0.3);
          const legAt = kind => at('DEF-thigh' + kside, kind);
          if (an === 'lowk') leg(legAt('knee') || [0, -0.62, 0.78], w);
          else if (an === 'midk') leg(legAt('belly') || [0, 0.05, 1], w);
          else if (an === 'highk' || an === 'spin') {
            /* the foot at the other fighter's head height, not above it. With the leg aimed at slope y, the foot is
               about (1.24 + 1.17 y) m up for a fighter of size 1 (measured); the head is a little above its bone */
            const O = S.p.find(p => p.x !== F.x || p.z !== F.z) || F, k = c.sc / 100;
            // (never below a standing guard's head: a high kick goes over a crouch, as the fight says it does)
            const ko = 1.12 * CH[O.c].sc / 100, hy = Math.max(1.4 * ko, fo && fo.bones['DEF-head'] ? fo.bones['DEF-head'].getWorldPosition(_hh).y + 0.07 * CH[O.c].sc / 100 : 1.6 * ko);
            const y = Math.max(0.05, Math.min(0.55, (hy / k - 1.24) / 1.17)); leg([0, y, Math.sqrt(1 - y * y)], w); }
          else if (an === 'jkick' || an === 'fly') leg([0, -0.4, 0.92], Math.max(w, act));
          else if (an === 'knee') { // the thigh drives at the stomach, but always rises like a knee (not flat like a kick)
            const d = legAt('belly'), y = d ? Math.max(0.35, d[1]) : 0.6, hz = d ? Math.sqrt(1 - y * y) / (Math.hypot(d[0], d[2]) || 1) : 0;
            knee(d ? [d[0] * hz, y, d[2] * hz] : [0, 0.6, 0.8], [0, -0.95, 0.3], Math.max(w, act)); }
          else if (an === 'stomp') { // a stamp: the straight leg drives the heel down onto the other fighter's front foot and shin
            // (from a jump the foot is far below: keep the leg reaching forward, not straight down)
            let d = legAt('foot'); if (d && d[2] < 0.45) { const l = Math.hypot(d[0], d[1], 0.45); d = [d[0] / l, d[1] / l, 0.45 / l]; }
            if (d) leg(d, Math.max(w, act)); else knee([0, 0.25, 0.97], [0, -1, 0.12], Math.max(w, act)); }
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
      case 'air': {
        /* knocked off the feet: the body whips back from the blow, then falls backward through Death01 so that it is
           flat by the time it lands. The fall is timed from the fight's own arc (frames left until it lands), and the
           body is placed so its lowest point is at the fight's height: it lands when the fight says it lands. */
        const rem = (F.vy + Math.sqrt(Math.max(0, F.vy * F.vy + 2 * GRAV * F.y))) / GRAV, p = Math.min(1, sf / Math.max(1, sf + rem)), k = Math.min(1, sf / 6);
        const flat = Math.max(0, Math.min(1, (p - 0.7) / 0.3)), fl = flat * flat * (3 - 2 * flat); // settling into the lying pose just before it lands
        out.parts = [['Hit_Chest', Math.min(dur('Hit_Chest') * 0.6, 0.05 + sf / 40), 1 - k], ['Death01', 0.3 + 0.75 * p, k * (1 - fl)], ['K_GetUp', 0, k * fl]]; out.fit = 1; break; }
      case 'thrown': { const pr = poseOf(F, S.fr); out.parts = [['K_FallA', 0.28, 1]]; out.tilt = pr.rot; break; }
      case 'down': {
        // flat on the floor (the start of the kip-up, K_GetUp); a fighter who will get up starts its leg swing near the end
        const up = F.hp > 0 ? Math.max(0, (sf - 26) / 14) : 0;
        out.parts = [['K_GetUp', 0.75 * up, 1]]; out.fit = 1; break; }
      case 'ss': out.parts = [['Walk_Loop', loopT('Walk_Loop', sf / 40), 0.5], ['K_Stance', loopT('K_Stance', fr / 60), 0.5]]; out.roll = F.ssd * Math.min(1, sf / 5) * Math.max(0, 1 - Math.max(0, sf - 12) / 6) * 9; break;
      case 'run': out.parts = [['K_Run', loopT('K_Run', sf / 60), 1]]; out.lean = 8; break;
      case 'wall': out.parts = [['Hit_Chest', Math.min(dur('Hit_Chest') * 0.5, 0.15 + sf / 120), 1]]; out.tilt = -10; break;
      case 'getup': out.parts = [['K_GetUp', 0.75 + Math.min(1, sf / 18) * 0.9, 1]]; out.fit = 1; break;
      case 'throwing': out.parts = [['K_ThrowK', Math.min(dur('K_ThrowK') - 0.01, 0.25 + sf / 40 * (dur('K_ThrowK') - 0.25)), 1]]; break;
      case 'win': out.parts = [['K_Summon', Math.min(dur('K_Summon') * 0.97, sf / 60), 1]]; break;
      default: out.parts = [['K_Stance', loopT('K_Stance', fr / 60), 1]];
    }
    return out;
  }
  const _a = V(), _b = V(), _d = V(), _t = V(), _q = Qn(), _q2 = Qn(), _q3 = Qn(), _mq = Qn();
  function aim(f, bn, cn, dir, w) {
    if (w <= 0.001) return; const b = f.bones[bn], c = f.bones[cn]; if (!b || !c) return;
    if (w < 1) w = w * w * (3 - 2 * w); // ease in and out of a held limb pose
    b.getWorldPosition(_a); c.getWorldPosition(_b); _d.subVectors(_b, _a).normalize();
    f.model.getWorldQuaternion(_mq); _t.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(_mq);
    _q.setFromUnitVectors(_d, _t); _q2.identity().slerp(_q, Math.min(1, w));
    b.getWorldQuaternion(_q3); _q2.multiply(_q3);
    b.parent.getWorldQuaternion(_q); b.quaternion.copy(_q.invert().multiply(_q2)); b.updateMatrixWorld(true);
  }
  /* Body mechanics: springs on the hips, chest, neck and head, added on top of the clips. Strikes wind up away from the
     target and then turn the hips and chest through it; hits knock the body back by where they land (the head snaps back
     from high hits, the body folds over mid hits, low hits buckle it); blocks jolt it; the chest breathes in a stance.
     The springs overshoot a little and settle, which gives the follow-through that makes it look alive. */
  const SPR = ['tw', 'hy', 'cp', 'hp', 'ny', 'by', 'pb'], AXY = V(0, 1, 0), AXX = V(1, 0, 0), _sq = Qn();
  function mech(f, F, O, ch, dt, lt, newSeg, hold, frozen) {
    const M = f.mech || (f.mech = Object.fromEntries(SPR.map(k => [k, { x: 0, v: 0, t: 0 }])));
    for (const k of SPR) M[k].t = 0;
    if (F.mv) {
      const m = CM[F.c][F.mv], t = F.mf, a = m.a || 1, sg = (ch.side || 'R') === 'R' ? 1 : -1, heavy = m.d >= 40 ? 1.35 : 1, kick = ch.kick ? 0.6 : 1;
      let c;
      if (t <= m.s) { const p = t / m.s; c = p < 0.5 ? -0.4 * Math.sin(p / 0.5 * Math.PI) : Math.pow((p - 0.5) / 0.5, 2); }
      else if (t <= m.s + a) c = 1; else c = Math.max(0, 1 - (t - m.s - a) / Math.max(6, m.r || 1));
      M.tw.t = sg * c * 0.42 * heavy * kick; M.hy.t = sg * c * 0.2 * heavy * kick; M.cp.t = c * 0.09 * heavy;
    } else if (F.st === 'idle' || F.st === 'walkF' || F.st === 'walkB' || F.st === 'crouch') {
      const b = Math.sin(lt / 60 * Math.PI * 2 * 0.38); M.cp.t = 0.035 * b; M.hp.t = -0.02 * b;
    }
    // a body that hits the floor bounces a little and its head and chest knock against it
    if (newSeg && F.st === 'down') { M.by.v += 1.5; M.cp.v -= 5; M.hp.v -= 9; }
    // the knock from a hit waits until the hit freeze ends: during the freeze fist and body stay touching
    if (newSeg && (F.st === 'hit' || F.st === 'block' || F.st === 'air')) f.pend = 1;
    if (f.pend && !hold) {
      f.pend = 0; const am = O.mv && CM[O.c][O.mv], lv = am ? am.lv : 'm', k = 0.6 + Math.min(1, (am ? am.d : 20) / 60), alt = F.combo % 2 ? 1 : -1;
      if (F.st === 'block') { M.cp.v -= 3.5 * k; M.tw.v += 3 * alt * k; }
      else if (lv === 'h') { M.hp.v -= 15 * k; M.cp.v -= 6 * k; M.ny.v += 7 * alt * k; }
      else if (lv === 'l') { M.cp.v += 6 * k; M.hy.v += 5 * alt * k; M.tw.v -= 4 * alt * k; }
      else { M.cp.v += 11 * k; M.hp.v += 7 * k; M.tw.v += 4 * alt * k; }
      M.pb.v += (F.st === 'block' ? 1.2 : 2.4) * k;
    }
    // stiff enough to snap, loose enough to overshoot; two small steps keep it steady on slow frames
    if (!frozen) for (let i = 0; i < 2; i++) { const h = dt / 2; for (const kk of SPR) { const S2 = M[kk]; S2.v += (170 * (S2.t - S2.x) - 11 * S2.v) * h; S2.x += S2.v * h; S2.x = Math.max(-0.9, Math.min(0.9, S2.x)); } }
    const rot = (bn, ax, ang) => { const b = f.bones[bn]; if (b && ang) b.quaternion.multiply(_sq.setFromAxisAngle(ax, ang)); };
    rot('DEF-spine001', AXY, M.hy.x); rot('DEF-spine001', AXX, M.cp.x * 0.35);
    rot('DEF-spine003', AXY, M.tw.x); rot('DEF-spine003', AXX, M.cp.x * 0.65);
    rot('DEF-neck', AXX, M.hp.x * 0.4); rot('DEF-head', AXX, M.hp.x * 0.6); rot('DEF-head', AXY, M.ny.x);
  }
  const GROUND = ['DEF-toeL', 'DEF-toeR', 'DEF-footL', 'DEF-footR', 'DEF-handL', 'DEF-handR', 'DEF-head', 'DEF-hips', 'DEF-shinL', 'DEF-shinR', 'DEF-spine003'];
  // how far each part of the body reaches out from its bones (at scale 1), to find the body's surface
  const BR = { 'DEF-hips': 0.14, 'DEF-spine001': 0.15, 'DEF-spine002': 0.16, 'DEF-spine003': 0.16, 'DEF-neck': 0.07, 'DEF-head': 0.11,
    'DEF-upper_armL': 0.065, 'DEF-upper_armR': 0.065, 'DEF-forearmL': 0.055, 'DEF-forearmR': 0.055, 'DEF-handL': 0.045, 'DEF-handR': 0.045,
    'DEF-thighL': 0.09, 'DEF-thighR': 0.09, 'DEF-shinL': 0.065, 'DEF-shinR': 0.065, 'DEF-footL': 0.05, 'DEF-footR': 0.05, 'DEF-toeL': 0.03, 'DEF-toeR': 0.03 };
  const _sc = V(), _sd = V(), _se = V(), _hp = V();
  // nearest point of a body's surface to p: [gap, point on the surface]
  function surface(f, p) {
    let best = 9; const k = f.root.scale.x / 1.12;
    for (const n in BR) { const b = f.bones[n]; if (!b || !b.parent || !b.parent.isBone) continue;
      b.parent.getWorldPosition(_sc); b.getWorldPosition(_sd); _sd.sub(_sc); const t = Math.max(0, Math.min(1, _se.copy(p).sub(_sc).dot(_sd) / (_sd.lengthSq() || 1)));
      _sc.addScaledVector(_sd, t); const g = _sc.distanceTo(p) - BR[n] * k; if (g < best) { best = g; _hp.copy(_sc).addScaledVector(_se.copy(p).sub(_sc).normalize(), BR[n] * k); } }
    return best;
  }
  // the point a strike lands with: the knuckles (a little past the wrist) or the ball of the foot
  function strikePt(f, out) {
    const s = f.strike; if (!s) return null;
    if (s.limb !== 'hand') return f.bones[s.limb === 'head' ? 'DEF-head' : 'DEF-' + s.limb + s.side].getWorldPosition(out);
    const h = f.bones['DEF-hand' + s.side].getWorldPosition(out), fa = f.bones['DEF-forearm' + s.side].getWorldPosition(_se);
    return h.addScaledVector(fa.sub(h).normalize(), -0.08 * f.root.scale.x / 1.12);
  }
  /* BOLT-9's piston limbs: in his long-reach strikes the striking arm or leg telescopes out (both segments lengthen),
     so the fist or foot reaches what the fight's longer hit box does. PISTON is how far each strike's fist or foot
     reaches without it (cm before the size scale); the rest of the box, less the usual 35 cm step-in, is the extension. */
  const PISTON = { jab: 76, cross: 63, body: 62, backfist: 76, midk: 95, dkick: 90 }, _ps = V();
  function piston(f, F, ch, p) {
    const r = f.pRest || (f.pRest = {}); for (const n in r) f.bones[n].position.copy(r[n]);
    if (F.c !== 'bolt' || !F.mv || !ch.limb || !(p > 0)) return;
    const m = CM[F.c][F.mv], v = PISTON[m.an]; if (!v || !m.box) return;
    const ext = Math.max(0, m.box[1] - v - 35) * CH[F.c].sc / 1e4 * Math.min(1, p); if (!ext) return;
    const sd = ch.side === 'L' ? 'L' : 'R';
    for (const n of ch.limb !== 'hand' ? ['DEF-shin' + sd, 'DEF-foot' + sd] : ['DEF-forearm' + sd, 'DEF-hand' + sd]) {
      const b = f.bones[n]; if (!r[n]) r[n] = b.position.clone();
      b.position.copy(r[n]).multiplyScalar(1 + ext / 2 / (r[n].length() * b.parent.getWorldScale(_ps).x));
    }
    f.model.updateMatrixWorld(true);
  }
  /* three.js writes a bone's animated value only when it changed since it last wrote it, so while a pose holds still (a
     hit freeze, slow motion, a stance whose spine doesn't move) the aims and springs put on top of it last frame would
     stay and pile up, bending the body further each frame. Put back the clean animated pose before each update, and
     keep it after. */
  function mix(f) {
    const B = f.mixB || (f.mixB = Object.values(f.bones)), Q = f.mixQ || (f.mixQ = B.map(b => b.quaternion.clone()));
    if (f.mixed) for (let i = 0; i < B.length; i++) B[i].quaternion.copy(Q[i]);
    f.mixer.update(0); f.mixed = 1;
    for (let i = 0; i < B.length; i++) Q[i].copy(B[i].quaternion);
  }
  const _sp = V(), _rp = V();
  function sync(f, F, S, dt, ph, lt, O, fo) {
    const sc = 1.12 * CH[F.c].sc / 100;
    // where the fighter stands; in slow motion the fight moves only every few frames, so carry on between those steps
    const px = (F.x / FP - 1000) / 100, py = F.y / FP / 100, pz = F.z / FP / 100;
    if (f.lf !== S.lf) { f.pp = f.cp || [px, py, pz]; f.cp = [px, py, pz]; f.lf = S.lf; }
    if (ph && f.pp) f.root.position.set(px + (px - f.pp[0]) * ph, Math.max(0, py + (py - f.pp[1]) * ph), pz + (pz - f.pp[2]) * ph); else f.root.position.set(px, py, pz);
    f.root.scale.setScalar(sc); f.yaw.position.y = 0;
    const idx = S.p.indexOf(F), U = Math.hypot(F.fx, F.fz) || 1, ux = F.fx / U, uz = F.fz / U;
    // stepping into the strike (worked out below, applied from the last frame so it is smooth)
    f.cOff = f.cOff || 0; f.pb = f.pb || 0; f.root.position.x += ux * (f.cOff - f.pb); f.root.position.z += uz * (f.cOff - f.pb);
    // hit-stop: the fighter who was hit shakes side to side and flashes white for the first frames
    const hv = S.hs > 0 && S.hsv === S.p.indexOf(F), hk = hv ? S.hs / (S.hsN || 1) : 0;
    if (hv && S.hs > (f.phs || 0)) f.fl = 1; // a new freeze just started: flash for ~80 ms of real time, even on slow phones
    f.phs = S.hs; const flash = f.fl || 0; f.fl = Math.max(0, flash - dt * 12);
    if (hv) { const a = (S.hs % 2 ? 1 : -1) * 0.045 * hk * (S.hsN >= 13 ? 1.6 : 1); f.root.position.x += camR.x * a; f.root.position.z += camR.z * a; }
    const Fv = ph ? Object.assign({}, F, { mf: F.mv ? F.mf + ph : F.mf, sf: F.sf + ph }) : F, ch = choose(Fv, S, lt, fo, f);
    // the fighter who was hit holds the pose they were hit in for the whole hit freeze (limb aims, lean and turn
    // included), then the reaction snaps in
    const react = F.st === 'hit' || F.st === 'block' || F.st === 'air' || F.st === 'wall', hold = S.hs > 0 && S.hsv === idx && react;
    if (hold && f.lastCh) { const L0 = f.lastCh; Object.assign(ch, { aims: L0.aims, lean: L0.lean, spin: L0.spin, tilt: L0.tilt, roll: L0.roll, fit: L0.fit }); } else f.lastCh = ch;
    // new animation segment?
    const L = f.last, newSeg = F.st !== L.st || F.mv !== L.mv || (F.mv && F.mf < L.mf) || (!F.mv && F.sf < L.sf);
    L.st = F.st; L.mv = F.mv; L.mf = F.mf; L.sf = F.sf;
    /* when a strike starts, find where its fist or foot will be at the moment it can hit: pose the body as it will be
       then (clips and limb aims), note that point relative to the fighter, then carry on as normal */
    if (newSeg) f.reachL = null;
    if (newSeg && F.mv && fo) {
      const m = CM[F.c][F.mv], ci = choose(Object.assign({}, F, { mf: m.s + 1 }), S, lt, fo, f);
      if (ci.limb) {
        f.tilt.rotation.x = -(ci.tilt || 0) * RAD + (ci.lean || 0) * RAD;
        for (const n in f.acts) f.acts[n].setEffectiveWeight(0);
        for (const [n, t, w] of ci.parts) { const a = f.act(n); a.time = Math.max(0, Math.min(t, dur(n) - 0.0005)); a.setEffectiveWeight(w); }
        mix(f); f.model.updateMatrixWorld(true); for (const a of ci.aims) aim(f, ...a); piston(f, F, ci, 1);
        f.strike = { side: ci.side === 'L' ? 'L' : 'R', kick: ci.kick, limb: ci.limb };
        if (strikePt(f, _sp)) { f.yaw.updateWorldMatrix(true, false); f.reachL = f.yaw.worldToLocal(_sp.clone()); f.reachSpin = ci.spin || 0; }
      }
    }
    if (newSeg || !f.layers.length) { f.layers.forEach(l => l.frozen = true); f.layers.push({ w: f.layers.length ? 0 : 1, parts: ch.parts }); }
    const top = f.layers[f.layers.length - 1]; top.parts = ch.parts;
    // reactions cut in fast; strikes blend quickly; going back to a stance or a walk blends gently
    const fade = Math.min(1, dt * (react ? 45 : F.mv ? 20 : F.st === 'down' || F.st === 'getup' ? 16 : 10)); if (top.w < 1 && !(S.hs > 0)) { top.w = Math.min(1, top.w + fade); }
    const rest = 1 - top.w, others = f.layers.slice(0, -1), sum = others.reduce((s, l) => s + l.w, 0) || 1;
    others.forEach(l => l.w = l.w / sum * rest); f.layers = f.layers.filter(l => l === top || l.w > 0.01);
    for (const n in f.acts) f.acts[n].setEffectiveWeight(0);
    const used = {};
    for (const l of f.layers) for (const [n, t, w] of l.parts) { const a = f.act(n); const ww = (used[n] || 0) + l.w * w; if (!used[n] || l === top) a.time = Math.max(0, Math.min(t, dur(n) - 0.0005)); used[n] = ww; a.setEffectiveWeight(ww); }
    mix(f);
    f.strike = ch.limb ? { side: ch.side === 'L' ? 'L' : 'R', kick: ch.kick, limb: ch.limb } : null;
    mech(f, Fv, O, ch, dt, lt, newSeg, hold, S.hs > 0);
    // facing, spin, tilt, lean
    const want = Math.atan2(F.fx, F.fz) - 0.32 * F.f;
    if (f.ya === undefined) f.ya = want; let dA = want - f.ya; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); f.ya += dA * Math.min(1, dt * 16);
    f.yaw.rotation.y = f.ya + ch.spin * F.f;
    f.tilt.rotation.x = -(ch.tilt || 0) * RAD + (ch.lean || 0) * RAD; f.tilt.rotation.z = (ch.roll || 0) * RAD;
    f.model.updateMatrixWorld(true);
    for (const a of ch.aims) aim(f, ...a);
    { // piston limbs: out over the second half of the wind-up, held through the hit and its freeze, back in the recovery
      let pw = 0; if (F.mv && F.c === 'bolt') { const m = CM[F.c][F.mv], t = Fv.mf, a = m.a || 1, r = m.r || 1, sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
        pw = S.hs > 0 && S.hsv === 1 - idx ? 1 : t < m.s ? sm((t - 0.5 * m.s) / (0.5 * m.s)) : t <= m.s + a ? 1 : 1 - sm((t - m.s - a) / Math.max(6, r * 0.5)); }
      piston(f, F, ch, pw); }
    /* contact: a strike carries the whole body forward until the fist or foot meets the other fighter's body (the fight
       checks hits with boxes that reach further than the arms do). It eases in over the wind-up, holds through the hit
       and its freeze, and eases back over the recovery. A strike that is nowhere near (a whiff) doesn't lunge. */
    let cT = 0; f.hitPt = null;
    if (F.mv && fo && f.strike && strikePt(f, _sp)) {
      const m = CM[F.c][F.mv], t = Fv.mf, a = m.a || 1, r = m.r || 1, sm3 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
      const w = S.hs > 0 && S.hsv === 1 - idx ? 1 : t < m.s ? sm3((t - 0.35 * m.s) / (0.65 * m.s)) : t <= m.s + a ? 1 : 1 - sm3((t - m.s - a) / Math.max(8, r * 0.7));
      const hitter = S.hs > 0 && S.hsv === 1 - idx;
      if (newSeg) f.cRaw = 0;
      // how far the body still has to go forward for the strike to touch: measured up to the hit, then held, so the
      // fighters stay locked together through the hit freeze and part smoothly in the recovery
      // a high strike passes over a crouching fighter: it whiffs, so no lunge
      const ducked = m.lv === 'h' && O && (O.st === 'crouch' || (O.mv && CM[O.c][O.mv] && CM[O.c][O.mv].cr));
      if (ducked && !F.hit) f.cRaw = 0;
      else if (w > 0 && !hitter && !F.hit && t <= m.s + a && f.reachL) {
        // (turned the way the body will be when it lands: a spinning kick or backfist is mid-turn during its wind-up,
        // a lariat or sweep stays part-turned)
        const yr = f.yaw.rotation.y; f.yaw.rotation.y = f.ya + (f.reachSpin || 0) * F.f; f.yaw.updateWorldMatrix(true, false); const P = _rp.copy(f.reachL); f.yaw.localToWorld(P);
        f.yaw.rotation.y = yr; f.yaw.updateWorldMatrix(true, false);
        const g = surface(fo, P), fw = (_hp.x - P.x) * ux + (_hp.z - P.z) * uz;
        // (the Rage Art dashes in: it may cover more ground)
        const rage = F.mv === 'rage', cap = rage ? 1.7 : 1.1;
        f.cRaw = g + f.cOff < (rage ? 2 : 1.4) ? Math.max(0, Math.min(cap, (g > 0 ? Math.max(0, fw) : 0) + f.cOff)) : 0; }
      cT = w * (f.cRaw || 0);
      if (hitter && !f.hitPt0) { const g = surface(fo, _sp); if (g < 0.3) f.hitPt = _sp.clone().lerp(_hp, 0.5); }
      f.hitPt0 = hitter;
    }
    const dc = (cT - f.cOff) * Math.min(1, dt * 45); f.cOff += dc; f.root.position.x += ux * dc; f.root.position.z += uz * dc;
    f.pb = Math.max(0, f.mech.pb.x) * 0.25;
    // keep the body on the floor. Standing: the feet (and anything lower) at the floor. Falling, lying and getting up:
    // the lowest point of the body's surface at the fight's height, so a falling body lands flat and lies on the floor.
    let lift = 0;
    if (ch.fit) { let mn = 9; const k = sc / 1.12; for (const n in BR) { const b = f.bones[n]; if (b) { b.getWorldPosition(_a); mn = Math.min(mn, _a.y - BR[n] * k); } } lift = Math.max(-2, Math.min(2, py + 0.005 - mn)) / sc; }
    else if (F.y === 0) { let mn = 9; for (const n of GROUND) { f.bones[n].getWorldPosition(_a); mn = Math.min(mn, _a.y); } lift = Math.max(-0.6, Math.min(1.2, 0.02 - mn)) / sc; if (F.st !== 'air' && lift < 0) lift = Math.max(lift, -0.08 / sc); }
    f.lift += (lift - f.lift) * Math.min(1, dt * (ch.fit ? 40 : 20)); f.yaw.position.y = f.lift + Math.max(0, f.mech.by.x) / sc;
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
  function effect(e, at) {
    const x = (at ? at.x : wx(e.x)) + camN.x * (at ? 0.12 : 0.35), y = at ? at.y : e.y / 100, z = (at ? at.z : (e.z || 0) / 100) + camN.z * (at ? 0.12 : 0.35), gz = (e.z || 0) / 100;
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
  const camS = { x: 0, z: 0, y: 1.4, d: 7, ly: 1.1, ang: 0, init: false, cine: 0, side: 1 }, camN = V(0, 0, 1), camR = V(1, 0, 0); let wallHit = 0;
  function camera(S, dt, shake) {
    const [a, b] = S.p, ax = wx(a.x / FP), az = a.z / FP / 100, bx = wx(b.x / FP), bz = b.z / FP / 100;
    let dx = bx - ax, dz = bz - az; const sep = Math.hypot(dx, dz) || 0.001; dx /= sep; dz /= sep;
    let mx = (ax + bx) / 2, mz = (az + bz) / 2; const top = Math.max(a.y, b.y) / FP / 100;
    const asp = W / H, th = Math.tan(15 * RAD);
    let d = Math.max((sep / 2 + 2.3) / (th * asp), (3.0 + top * 1.1) / (2 * th), 5.6);
    let ty = 1.2 + top * 0.6, ly = 1.15 + top * 0.6;
    const koCam = S.ph === 'ko' && S.pf < 110 && S.win >= 0;
    if (koCam) { const L = S.p[1 - S.win]; mx = (mx + wx(L.x / FP)) / 2; mz = (mz + L.z / FP / 100) / 2; d *= 0.8; ty = 0.9; ly = 0.75; }
    if (S.ph === 'intro' && S.pf < 70) { d *= 0.85 + S.pf / 70 * 0.15; }
    // slow motion: the camera pushes in low and swings round to the side of the fighters, like a replay
    const C = camS.cine; if (C > 0.001 && !koCam) { d *= 1 - 0.2 * C; ty -= 0.3 * C; ly -= 0.08 * C; }
    const wantA = Math.atan2(-dz, dx) + camS.side * 0.34 * C; // camera normal (-dz, dx): player 1 stays on the left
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
  let F2 = [null, null], lastT = performance.now(), slow = 0, slowN = 0, tsc = 1, wasSlow = false;
  // the bright arc a strike leaves behind it in slow motion
  const _tp = V(), _tq = V();
  function trail(f, F, dt) {
    if (!F.mv || !f.strike) return; const m = CM[F.c][F.mv]; if (F.mf < m.s * 0.6 || F.mf > m.s + (m.a || 1) + 4) return;
    const b = f.bones[f.strike.kick ? 'DEF-foot' + f.strike.side : 'DEF-hand' + f.strike.side]; if (!b) return;
    b.getWorldPosition(_tp); const c = new THREE.Color(CH[F.c].col.trim || '#ffd27a'), lp = f.tp || _tp.clone();
    for (let i = 0; i < 4; i++) { _tq.lerpVectors(lp, _tp, i / 4); glows.add(_tq.x, _tq.y, _tq.z, 0, 0, 0, 0.5, { r: c.r * 0.9 + 0.1, g: c.g * 0.9 + 0.1, b: c.b * 0.9 + 0.1 }, 0, 1); }
    f.tp = (f.tp || V()).copy(_tp);
  }
  function frame(S, fx, shake) {
    const now = performance.now(), raw = (now - lastT) / 1000, dt0 = Math.min(0.05, raw); lastT = now;
    // slow motion: the fight runs a step every few frames (S.smr), so effects slow down to match and fighters are drawn
    // part way between steps (ph)
    const sm = S.sm > 0, r = sm ? S.smr || 1 : 1, ph = sm && r > 1 ? (S.smc % r) / r : 0, lt = (S.lf ?? S.fr) + ph;
    tsc += (1 / r - tsc) * Math.min(1, dt0 * (sm ? 12 : 4)); const dt = dt0 * tsc;
    camS.cine += ((sm ? 1 : 0) - camS.cine) * Math.min(1, dt0 * (sm ? 5 : 2.5));
    if (sm && !wasSlow) camS.side = Math.random() < 0.5 ? -1 : 1; wasSlow = sm;
    if (grade) { grade.enabled = camS.cine > 0.01; grade.mat.uniforms.k.value = camS.cine; }
    if (quality !== 'low' && raw < 0.5) { slowN++; slow += raw; if (slowN >= 180) { if (slow / slowN > 0.04) { quality = 'low'; applyQuality(); api.onAutoLow && api.onAutoLow(); } slow = 0; slowN = 0; } }
    useStage(S.stage);
    for (let i = 0; i < 2; i++) {
      const F = S.p[i], pal = api.sidePal(S, i);
      if (!F2[i] || F2[i].cid !== F.c || F2[i].pal !== pal) { dispose(F2[i]); F2[i] = makeFighter(F.c, pal); }
      sync(F2[i], F, S, dt, ph, lt, S.p[1 - i], F2[1 - i]);
      if (camS.cine > 0.3 && quality !== 'low') trail(F2[i], F, dt); else F2[i].tp = null;
    }
    // a spark goes where the fist or foot actually met the body, not where the fight's hit boxes overlapped
    const hp = F2[0].hitPt || F2[1].hitPt;
    for (const e of fx) if (!e.r3) { e.r3 = 1; if (e.k !== 'text') { effect(e, (e.k === 'spark' || e.k === 'guard') && hp); e.dead = true; } }
    updProjs(S, dt);
    stages[S.stage].update(now / 1000);
    sparks.update(dt); glows.update(dt); dust.update(dt); updSprites(dt);
    if (shock.visible) { shockT += dt; const k = shockT / 0.4; shock.scale.setScalar(0.5 + k * 3); shock.material.opacity = Math.max(0, 1 - k); if (k >= 1) shock.visible = false; }
    camera(S, dt0, shake); if (stages[S.stage] && stages[S.stage].far) stages[S.stage].far.rotation.y = camS.ang;
    if (quality !== 'low' && composer) composer.render(); else renderer.render(scene, cam);
  }
  const _p = V();
  function project(xpx, ypx, zpx) { _p.set(wx(xpx), ypx / 100, (zpx || 0) / 100).project(cam); return [(_p.x + 1) / 2 * W, (1 - _p.y) / 2 * H]; }

  /* ---------- portraits for the select screen ---------- */
  function portraits(ids, pal = 0, size = 256) {
    const out = {}, ps = new THREE.Scene(), pc = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    ps.environment = envTex; ps.environmentIntensity = 0.5;
    ps.add(new THREE.HemisphereLight(0xffffff, 0x332222, 0.9)); const kl = new THREE.DirectionalLight(0xffffff, 2.6); kl.position.set(2, 3, 3); ps.add(kl); const rl = new THREE.DirectionalLight(0xffc83d, 3); rl.position.set(-3, 2, -3); ps.add(rl);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const buf = new Uint8Array(size * size * 4);
    for (const id of ids) {
      const f = makeFighter(id, pal); scene.remove(f.root); ps.add(f.root);
      const a = f.act('K_Stance'); a.setEffectiveWeight(1); a.time = 0.3; f.mixer.update(0); f.yaw.rotation.y = 0.45; f.root.scale.setScalar(1);
      const hy = bodies[BODY(id)].boxes.head.getCenter(V()).y; pc.position.set(0.55, hy - 0.05, 2.0); pc.lookAt(0.05, hy - 0.28, 0);
      ps.background = new THREE.Color(CH[id].col.trim).multiplyScalar(0.25);
      renderer.setRenderTarget(rt); renderer.render(ps, pc); renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf); renderer.setRenderTarget(null);
      const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), img = x.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      x.putImageData(img, 0, 0); const g = x.createRadialGradient(size / 2, size * 0.43, size * 0.23, size / 2, size / 2, size * 0.74); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, size, size);
      out[id] = c; ps.remove(f.root); f.mixer.stopAllAction();
    }
    rt.dispose(); return out;
  }

  /* ---------- load ---------- */
  const mkLoader = () => { const l = new T.GLTFLoader(); if (window.MeshoptDecoder) l.setMeshoptDecoder(window.MeshoptDecoder); return l; };
  // the arena props are extras: if they do not load, the stages keep their simple shapes
  const propsP = Promise.resolve().then(() => mkLoader().loadAsync('assets/arena.glb')).then(a => {
    a.scene.updateMatrixWorld(true);
    for (const o of a.scene.children) { const b = new THREE.Box3().setFromObject(o, true); o.position.set(0, 0, 0); PR[o.name] = { o, h: Math.max(1e-3, b.max.y - b.min.y), w: Math.max(1e-3, b.max.x - b.min.x), y0: b.min.y }; }
  }).catch(e => console.warn('arena props did not load; using simple shapes', e));
  // so are the hairstyles: without them, Sera and Bram are bald
  const _hn = V(); const hairP = Promise.resolve().then(() => mkLoader().loadAsync('assets/hair.glb')).then(a => {
    for (const o of a.scene.children) {
      if (!o.isMesh) continue; const src = o.material, e = o.userData.eyes;
      // the compressed positions are scaled and placed by their node: bake that in
      o.updateMatrixWorld(true); const g = new THREE.BufferGeometry(); g.setIndex(o.geometry.index); g.setAttribute('position', floats(o.geometry.attributes.position).applyMatrix4(o.matrixWorld));
      const nm = floats(o.geometry.attributes.normal); for (let i = 0; i < nm.count; i++) _hn.fromBufferAttribute(nm, i).normalize().toArray(nm.array, i * 3); g.setAttribute('normal', nm);
      g.setAttribute('uv', o.geometry.attributes.uv); g.computeBoundingSphere();
      HAIR[o.name] = { g, eyes: e.map(p => V(...p)), mat: col => new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, color: col, roughness: 0.62, side: THREE.DoubleSide }) };
    }
  }).catch(e => console.warn('hairstyles did not load', e));
  const readyP = Promise.resolve().then(() => api.loadAsset()).then(buf => mkLoader().parseAsync(buf, '')).then(async g => {
    await propsP; await hairP;
    // the female body's skeleton is saved as F-<bone>; both answer to the same names
    g.scene.traverse(o => { if (o.name.startsWith('F-')) o.name = o.name.slice(2); });
    analyse('M', g.scene.getObjectByName('Male')); analyse('F', g.scene.getObjectByName('Female')); base = bodies.M.root;
    for (const c of g.animations) {
      // keep the body over its position: drop sideways hip drift, keep height
      for (const t of c.tracks) if (t.name === 'DEF-hips.position') { const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 1] = 0.05; } }
      clips[c.name] = c;
    }
    analyseClips(); ready = true; applyQuality();
  }).catch(e => { failed = true; console.warn('3D load failed', e); throw e; });
  return {
    ready: readyP, get ok() { return ready; }, get failed() { return failed; },
    frame, project, resize, portraits, fighter: i => F2[i], info: () => { const a = renderer.info.autoReset; renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, cam); const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; renderer.info.autoReset = a; return r; },
    setQuality(q) { quality = q; applyQuality(); },
    reset() { camS.init = false; for (const [id, o] of projs) { scene.remove(o); } projs.clear(); sparks.clear(); glows.clear(); dust.clear(); }
  };
};
