/* Siege Rush: the battlefield in three.js. Reads the game state; never changes it. */
(function () {
  'use strict';
  const { THREE } = window.T3, L = window.Look, SR = window.SR, FW = SR.FW, FH = SR.FH;
  const TEAM = [0x3b82f6, 0xef4444], TEAM2 = [0x1e3a8a, 0x7f1d1d];
  const wx = x => x / 1000 - FW / 2, wz = y => y / 1000 - FH / 2;
  const mats = new Map(); const mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); let m = mats.get(k); if (!m) { m = L.Toon({ color: c, ...(o || {}) }); mats.set(k, m); } return m; };
  const G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), sph: new THREE.SphereGeometry(0.5, 12, 10), cone: new THREE.ConeGeometry(0.5, 1, 12) };
  function mesh(geo, m, x, y, z, sx = 1, sy = 1, sz = 1, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (parent) parent.add(o); return o; }
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  const glow = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(0.35, 'rgba(255,140,40,.7)'); r.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });

  /* ---------- troop and building models ---------- */
  function person(s, scale, extra) {
    const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
    mesh(G.cyl, mat(TEAM[s]), 0, 0.32, 0, 0.34, 0.42, 0.28, b);
    mesh(G.sph, mat(0xe0b58a), 0, 0.66, 0, 0.24, 0.24, 0.24, b);
    mesh(G.sph, mat(TEAM2[s]), 0, 0.72, 0, 0.26, 0.16, 0.26, b);
    for (const x of [-0.08, 0.08]) mesh(G.box, mat(0x3b3024), x, 0.06, 0, 0.09, 0.14, 0.12, b);
    if (extra) extra(b);
    g.scale.setScalar(scale); return { g, b };
  }
  const MAKE = {
    0: s => person(s, 1.15, b => { mesh(G.box, mat(0xb8bcc8), 0.2, 0.36, 0.05, 0.06, 0.34, 0.26, b); mesh(G.box, mat(0xd9d9d9), -0.2, 0.42, 0.12, 0.03, 0.03, 0.3, b); }),
    1: s => person(s, 1.1, b => { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 16, Math.PI), mat(0x8b5a2b)); bow.position.set(0.18, 0.42, 0.06); bow.rotation.z = -Math.PI / 2; b.add(bow); mesh(G.cone, mat(0x2d6a4f), 0, 0.9, 0, 0.18, 0.2, 0.18, b); }),
    2: s => { const g = new THREE.Group(), b = new THREE.Group(); g.add(b); mesh(G.sph, mat(0x7a5c46), 0, 0.75, 0, 1, 1, 0.8, b); mesh(G.sph, mat(TEAM[s]), 0, 0.62, 0.05, 1.02, 0.5, 0.82, b); mesh(G.sph, mat(0x7a5c46), 0, 1.3, 0.2, 0.42, 0.42, 0.42, b); for (const x of [-0.55, 0.55]) mesh(G.sph, mat(0x6b4f3a), x, 0.6, 0.15, 0.3, 0.55, 0.3, b); for (const x of [-0.22, 0.22]) mesh(G.cyl, mat(0x4b3a2c), x, 0.15, 0, 0.26, 0.32, 0.26, b); return { g, b }; },
    3: s => { const g = new THREE.Group(), b = new THREE.Group(); g.add(b); mesh(G.box, mat(0x6b4423), 0, 0.35, 0, 0.7, 0.14, 1.3, b); const log = mesh(G.cyl, mat(0x8b5a2b), 0, 0.62, 0.15, 0.32, 1.6, 0.32, b); log.rotation.x = Math.PI / 2; mesh(G.cone, mat(0x9ca3af), 0, 0.62, 1.0, 0.36, 0.3, 0.36, b).rotation.x = Math.PI / 2; const roof = mesh(G.box, mat(TEAM[s]), 0, 0.95, -0.1, 0.86, 0.08, 1.1, b); roof.rotation.z = 0; for (const [x, z] of [[-0.4, -0.45], [0.4, -0.45], [-0.4, 0.45], [0.4, 0.45]]) { const w = mesh(G.cyl, mat(0x3b2f2f), x, 0.2, z, 0.36, 0.08, 0.36, b); w.rotation.z = Math.PI / 2; } return { g, b }; },
    4: s => { const g = new THREE.Group(), b = new THREE.Group(); g.add(b); mesh(G.box, mat(0x6b4423), 0, 0.3, 0, 0.9, 0.2, 1.1, b); for (const x of [-0.4, 0.4]) mesh(G.box, mat(0x6b4423), x, 0.65, -0.1, 0.1, 0.7, 0.1, b); const arm = new THREE.Group(); arm.name = 'arm'; arm.position.set(0, 0.85, -0.1); b.add(arm); mesh(G.box, mat(0x8b5a2b), 0, 0, 0.45, 0.1, 0.1, 1.0, arm); mesh(G.sph, mat(0x777777), 0, 0.12, 0.9, 0.26, 0.26, 0.26, arm); mesh(G.box, mat(TEAM[s]), 0, 0.42, 0.5, 0.9, 0.05, 0.12, b); for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) { const w = mesh(G.cyl, mat(0x3b2f2f), x, 0.2, z, 0.34, 0.08, 0.34, b); w.rotation.z = Math.PI / 2; } return { g, b }; },
    5: s => { const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.position.y = 2.1; mesh(G.sph, mat(0x8a6a4a), 0, 0, 0, 0.3, 0.26, 0.55, b); mesh(G.sph, mat(0xf1f1f1), 0, 0.08, 0.3, 0.2, 0.2, 0.2, b); mesh(G.cone, mat(0xf4a261), 0, 0.06, 0.45, 0.08, 0.14, 0.08, b).rotation.x = Math.PI / 2; [-1, 1].forEach(k => { const w = new THREE.Group(); w.name = 'wing'; w.position.set(0.12 * k, 0.05, 0); b.add(w); mesh(G.box, mat(TEAM[s]), 0.32 * k, 0, 0, 0.62, 0.04, 0.3, w); }); return { g, b }; },
    12: s => { const g = new THREE.Group(), b = new THREE.Group(); g.add(b); for (let k = -3; k <= 3; k++) { const p = mesh(G.cyl, mat(0x8b5a2b), k * 0.2, 0.4, (k % 2) * 0.08, 0.14, 0.8 + (k % 2) * 0.12, 0.14, b); mesh(G.cone, mat(0x8b5a2b), k * 0.2, 0.85 + (k % 2) * 0.06, (k % 2) * 0.08, 0.14, 0.16, 0.14, b); } mesh(G.box, mat(TEAM[s]), 0, 0.5, 0.05, 1.45, 0.08, 0.06, b); return { g, b }; },
    [SR.KEEP]: s => castle(s, 1.5, 3.0, true), [SR.TOWER]: s => castle(s, 1.0, 2.4, false)
  };
  function castle(s, r, h, keep) {
    const g = new THREE.Group(), b = new THREE.Group(); g.add(b); const st = mat(0xb7b2a8), dk = mat(0x8f8a80);
    mesh(G.cyl, st, 0, h / 2, 0, r * 1.7, h, r * 1.7, b);
    mesh(G.cyl, dk, 0, h + 0.08, 0, r * 1.9, 0.16, r * 1.9, b);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; mesh(G.box, st, Math.cos(a) * r * 0.88, h + 0.3, Math.sin(a) * r * 0.88, 0.32, 0.36, 0.32, b); }
    mesh(G.cone, mat(TEAM[s]), 0, h + 0.95, 0, r * 1.5, 1.2 * r, r * 1.5, b);
    mesh(G.cyl, mat(0x333333), 0, h + 1.9 * (keep ? 1.05 : 1), 0, 0.05, 0.8, 0.05, b);
    mesh(G.box, mat(TEAM[s]), 0.25, h + 2.1, 0, 0.45, 0.28, 0.03, b);
    mesh(G.box, mat(0x3b2f2f), 0, 0.5, r * 0.84, 0.5, 0.9, 0.08, b);
    return { g, b };
  }
  // each kind of model is built once per side, finished (merged, shadowed, outlined) and then cloned
  const TPL = new Map();
  function model(k, s) {
    const real = window.SRModels && window.SRModels.make(k, s, SR); if (real) return real;
    const key = k + ':' + s; let t = TPL.get(key); if (!t) { t = MAKE[k](s); L.finish(t.g, { w: SR.isB({ k }) ? 0.0024 : 0.0034 }); TPL.set(key, t); }
    const g = t.g.clone(), b = g.children[0]; return { g, b, arm: b.getObjectByName('arm'), wings: b.children.filter(c => c.name === 'wing') };
  }
  // health bar that always faces the camera
  function bar(w, s) {
    const g = new THREE.Group(); const bg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.13), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthWrite: false }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.09), new THREE.MeshBasicMaterial({ color: TEAM[s], depthWrite: false })); fg.position.z = 0.001; g.add(bg, fg); g.userData = { fg, w }; g.renderOrder = 5; return g;
  }

  function create(canvas) {
    const renderer = L.renderer(canvas, { exposure: 1.05 });
    const scene = new THREE.Scene(); L.sky(scene, [['#3d8fd6'], ['#8cc4ec', 0.6], ['#d8eef7', 0.9], ['#f4e9c9']], { fog: 0xbfe0f2, near: 45, far: 90 });
    L.lights(scene, { sky: 0xd6ecff, ground: 0x5e7d3a, hemi: 1.15, sun: 0xfff0d6, power: 2.5, pos: [-14, 16, 9], box: 24, shadow: 0.55 });
    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 220);
    const V = { renderer, scene, camera, side: 0, ents: new Map(), fx: [], shake: 0, zoneKey: '', attract: true, rig: L.rig(camera), perf: L.watch(renderer, scene) };

    // ground with two dirt roads, keep to keep
    const groundTex = canvasTex(FW * 32, FH * 32, (g, w, h) => {
      g.fillStyle = '#6aa84f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + Math.random() * 40},${100 + Math.random() * 60},40,.35)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      g.strokeStyle = '#c9a66b'; g.lineCap = 'round'; g.lineWidth = 56;
      for (const ly of SR.LANE_Y) { g.beginPath(); g.moveTo(3 * 32, 10 * 32); g.bezierCurveTo(6 * 32, ly / 1000 * 32, 8 * 32, ly / 1000 * 32, 9 * 32, ly / 1000 * 32); g.lineTo(27 * 32, ly / 1000 * 32); g.bezierCurveTo(28 * 32, ly / 1000 * 32, 30 * 32, ly / 1000 * 32, 33 * 32, 10 * 32); g.stroke(); }
      g.setLineDash([16, 16]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      for (let i = 0; i < 70; i++) { const x = 13 + Math.random() * 10, y = 7 + Math.random() * 6; g.fillStyle = ['#ffd6e0', '#fff3b0', '#ffffff', '#cdb4db'][i % 4]; g.beginPath(); g.arc(x * 32, y * 32, 3, 0, 7); g.fill(); }
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), L.Toon({ map: groundTex })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(FW + 40, FH + 40), mat(0x4f7d3a)); skirt.rotation.x = -Math.PI / 2; skirt.position.y = -0.02; skirt.receiveShadow = true; scene.add(skirt);
    const deco = new THREE.Group(); scene.add(deco);
    // trees around the edge and a few rocks in the middle
    const trunk = mat(0x6b4423), leaf = [mat(0x2d6a4f), mat(0x40916c), mat(0x1b4332)];
    for (let k = 0; k < 90; k++) { const side = k % 4, t = (k * 37 % 100) / 100; let x, z; if (side < 2) { x = -FW / 2 + t * FW; z = (side ? 1 : -1) * (FH / 2 + 1 + (k % 3) * 1.2); } else { z = -FH / 2 + t * FH; x = (side === 2 ? 1 : -1) * (FW / 2 + 1 + (k % 3) * 1.2); } mesh(G.cyl, trunk, x, 0.5, z, 0.3, 1, 0.3, deco); mesh(G.cone, leaf[k % 3], x, 1.7, z, 1.6, 2.2, 1.6, deco); }
    for (const [x, z, s] of [[0, 0, 1], [-1.5, 1.5, 0.6], [1.6, -1.2, 0.7]]) mesh(G.sph, mat(0x9a9a9a), x, 0.2 * s, z, 1.2 * s, 0.7 * s, 1 * s, deco);
    L.finish(deco, { w: 0.0022 });
    if (window.SRModels) { SRModels.on(ok => { if (!ok) return; const sc = SRModels.scenery(FW, FH); if (sc) { scene.remove(deco); scene.add(sc); } for (const [, R] of V.ents) scene.remove(R.g); V.ents.clear(); }); }
    V.dying = [];
    // where I may deploy: a glowing overlay redrawn when it changes
    const zc = document.createElement('canvas'); zc.width = FW; zc.height = FH; const zt = new THREE.CanvasTexture(zc); zt.magFilter = THREE.NearestFilter;
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), new THREE.MeshBasicMaterial({ map: zt, transparent: true, depthWrite: false })); zone.rotation.x = -Math.PI / 2; zone.position.y = 0.02; zone.visible = false; scene.add(zone);
    const aim = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); aim.rotation.x = -Math.PI / 2; aim.position.y = 0.04; aim.visible = false; scene.add(aim);
    const pending = new Map();

    V.resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      V.portrait = h > w * 1.05;
      const fov = camera.fov * Math.PI / 180, long = FW + 3, short = FH + 3;
      const [across, deep] = V.portrait ? [short, long + 4] : [long, short + 5];
      V.dist = Math.max(across / 2 / Math.tan(fov / 2) / camera.aspect, deep / 2 / Math.tan(fov / 2) * 0.82);
      scene.fog.near = V.dist * 1.4; scene.fog.far = V.dist * 3;
    };
    V.setSide = s => { V.side = s; };
    // where the camera sits: behind my own keep in portrait, beside the field in landscape (my keep on the left)
    const camGP = new THREE.Vector3(), camGL = new THREE.Vector3(), camOP = new THREE.Vector3(), camOL = new THREE.Vector3();
    function placeCamera(dt) {
      const d = V.dist, s = V.side, sx = (Math.random() - 0.5) * V.shake, sz = (Math.random() - 0.5) * V.shake; V.shake = Math.max(0, V.shake - dt * 1.5);
      if (V.portrait) { const k = s === 0 ? -1 : 1; camGP.set(k * d * 0.45 + sx, d * 0.9, sz); camGL.set(k * 2.6, 0, 0); }
      else { const k = s === 0 ? 1 : -1; camGP.set(sx, d * 0.9, k * d * 0.45 + sz); camGL.set(0, 0, k * 2.4); }
      if (V.peek) { camGP.copy(V.peek.p); camGL.copy(V.peek.l); }
      const a = performance.now() / 1000 * 0.05, R = FW * 0.62 * Math.max(1, Math.min(1.6, 1.1 / camera.aspect)); camOP.set(Math.sin(a) * R, FW * 0.34, Math.cos(a) * R * 0.85); camOL.set(0, 0, 0);
      V.rig.on = V.attract; V.rig.apply(dt, camGP, camGL, camOP, camOL); V.perf(dt);
    }
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2();
    V.ground = (px, py) => { const r = canvas.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(plane, p)) return null; const x = Math.floor(p.x + FW / 2), y = Math.floor(p.z + FH / 2); return x >= 0 && y >= 0 && x < FW && y < FH ? { cx: x, cy: y } : null; };
    V.showZone = (S, s, k) => {
      if (k == null || k < 0 || SR.U[k].spell) { zone.visible = false; V.zoneKey = ''; return; }
      const key = s + ':' + S.e.filter(e => e.k === SR.TOWER).map(e => e.id).join(',') + ':' + S.e.filter(e => SR.isB(e)).length;
      zone.visible = true; if (key === V.zoneKey) return; V.zoneKey = key;
      const g = zc.getContext('2d'); g.clearRect(0, 0, FW, FH);
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (SR.zoneOk(S, s, x * 1000 + 500, y * 1000 + 500)) { g.fillStyle = s === 0 ? 'rgba(96,165,250,.30)' : 'rgba(248,113,113,.30)'; g.fillRect(x, y, 1, 1); }
      zt.needsUpdate = true;
    };
    V.aimAt = (c, ok) => { aim.visible = !!c; if (c) { aim.position.x = c.cx + 0.5 - FW / 2; aim.position.z = c.cy + 0.5 - FH / 2; aim.material.color.setHex(ok ? 0xffffff : 0xff4444); } };
    function burst(x, z, color, n, spd, life, size, up = 3) { for (let k = 0; k < n; k++) { const m = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color, transparent: true })); m.scale.setScalar(size); m.position.set(x, 0.6, z); scene.add(m); const a = Math.random() * 6.28, s = spd * (0.3 + Math.random()); V.fx.push({ m, v: new THREE.Vector3(Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s), t: 0, life }); } }
    function scorch(x, z) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ color: 0x1b1006, transparent: true, opacity: 0.5, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); scene.add(m); V.fx.push({ m, t: 0, life: 4, decal: 1 }); }
    V.events = evs => { for (const e of evs) {
      if (e.t === 'burn') { const x = wx(e.x), z = wz(e.y); burst(x, z, 0xff7b00, 26, 5, 0.8, 0.18, 4); burst(x, z, 0xffd166, 14, 3, 0.6, 0.12, 5); scorch(x, z); V.shake = Math.min(0.5, V.shake + 0.3); }
      if (e.t === 'fall') { const x = wx(e.x), z = wz(e.y); burst(x, z, 0xb7b2a8, 40, 4, 1.4, 0.35, 6); burst(x, z, TEAM[e.i], 10, 3, 1.2, 0.2, 7); V.shake = 0.8; }
      if (e.t === 'die') { const x = wx(e.x), z = wz(e.y); burst(x, z, e.big ? 0x8b5a2b : TEAM[e.i], e.big ? 14 : 6, 2, 0.6, e.big ? 0.2 : 0.12); }
      if (e.t === 'thud') V.shake = Math.min(0.3, V.shake + 0.06);
    } };

    const proj = []; const arrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.55), rockGeo = new THREE.SphereGeometry(0.22, 10, 8);
    V.draw = (S, now, dt, me) => {
      const t = now / 1000, live = new Set();
      for (const e of S.e) {
        live.add(e.id); let R = V.ents.get(e.id);
        if (!R) { R = model(e.k, e.s); R.k = e.k; R.px = e.x; R.py = e.y; R.yaw = e.s === 0 ? Math.PI / 2 : -Math.PI / 2; R.hp = bar(SR.isB(e) ? (e.k === SR.KEEP ? 2.6 : 1.8) : e.k === 2 || e.k === 3 ? 1.0 : 0.6, e.s); R.g.add(R.hp); R.hp.position.y = R.barY != null ? R.barY : SR.isB(e) ? (e.k === SR.KEEP ? 6.2 : 4.9) : e.fly ? 2.7 : e.k === 2 ? 1.9 : 1.2; R.born = now; scene.add(R.g); V.ents.set(e.id, R); }
        const x = wx(e.x), z = wz(e.y); R.g.position.set(x, 0, z);
        const mx = e.x - R.px, my = e.y - R.py; if (mx * mx + my * my > 4) R.want = Math.atan2(mx, my); R.px = e.x; R.py = e.y;
        if (e.tg && e.at && S.t - e.at < 30) { const tg = S.e.find(o => o.id === e.tg); if (tg) R.want = Math.atan2(tg.x - e.x, tg.y - e.y); }
        if (!SR.isB(e) && R.want != null) { let d = R.want - R.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); R.yaw += d * Math.min(1, dt * 10); R.g.rotation.y = R.yaw; }
        // a pop on arrival, a bob when walking, a lunge when striking, a flash when hit
        const age = (now - R.born) / 1000; const US = 1.35; if (age < 0.35 && !SR.isB(e)) R.g.scale.setScalar(US * Math.min(1, age / 0.25)); else if (!SR.isB(e)) R.g.scale.setScalar(US);
        const walking = e.mv && S.t - e.mv < 3, b = R.b;
        if (e.k === 5) { b.position.y = 2.1 + Math.sin(t * 3 + e.id) * 0.15; for (const [k, w] of R.wings.entries()) w.rotation.z = (k ? -1 : 1) * Math.sin(t * 14 + e.id) * 0.6; if (R.fly) R.fly.update(dt); }
        else if (R.mixer) {
          // the model's own moves: walk, stand, strike when the game says it struck
          if (e.at && e.at !== R.lastAt && S.t - e.at < 6) { R.lastAt = e.at; const a = R.act.atk; a.reset(); a.timeScale = Math.max(1, a.getClip().duration / Math.max(0.3, (SR.U[e.k].rate || 60) / 60)); a.fadeIn(0.08).play(); R.atkT = a.getClip().duration / a.timeScale; R.cur = 'atk'; }
          R.atkT = (R.atkT || 0) - dt; const want = R.atkT > 0 ? 'atk' : walking ? 'walk' : 'idle';
          if (want !== R.cur) { const from = R.act[R.cur], to = R.act[want]; to.reset().play(); if (want === 'walk') to.timeScale = (SR.U[e.k].spd || 18) / 18 * 1.1; if (from && from !== to) to.crossFadeFrom(from, 0.18, false); R.cur = want; }
          R.mixer.update(dt);
        }
        else if (!SR.isB(e)) { b.position.y = walking ? Math.abs(Math.sin(t * 12 + e.id)) * 0.06 : 0; b.position.z = e.sw && S.t - e.sw < 10 ? 0.18 * (1 - (S.t - e.sw) / 10) : 0; }
        if (e.k === 4 && R.arm) R.arm.rotation.x = e.at && S.t - e.at < 20 ? -1.2 * (1 - (S.t - e.at) / 20) : 0.5;
        const hitNow = e.hit && S.t - e.hit < 6; if (hitNow !== R.flash) { R.flash = hitNow; R.g.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.ol && !o.parent.userData.fg) { if (hitNow) { o.userData.m = o.userData.m || o.material; o.material = mat(0xffffff, { emissive: 0x777777 }); } else if (o.userData.m) o.material = o.userData.m; } }); }
        // health bar
        const f = Math.max(0, e.hp / e.mhp); R.hp.visible = f < 0.999 || SR.isB(e); R.hp.userData.fg.scale.x = Math.max(0.001, f); R.hp.userData.fg.position.x = -(1 - f) * R.hp.userData.w / 2; R.hp.quaternion.copy(camera.quaternion); if (R.g.rotation.y) { const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -R.g.rotation.y); R.hp.quaternion.premultiply(q); }
        R.hp.userData.fg.material.color.setHex(f < 0.3 ? 0xfacc15 : TEAM[e.s]);
        if (SR.isB(e) && f < 0.45 && Math.random() < dt * 6) burst(x + (Math.random() - 0.5), z + (Math.random() - 0.5), 0x555555, 1, 0.3, 1.2, 0.3, 1.5);
      }
      for (const [id, R] of V.ents) if (!live.has(id)) {
        V.ents.delete(id);
        // characters fall over before they go
        if (R.mixer) { R.hp.visible = false; const d = R.act.die, from = R.act[R.cur]; d.reset().play(); if (from && from !== d) d.crossFadeFrom(from, 0.1, false); V.dying.push({ R, t: 0 }); } else scene.remove(R.g);
        const rub = (R.k === SR.KEEP || R.k === SR.TOWER) && window.SRModels && SRModels.rubble(); if (rub) { rub.position.copy(R.g.position); rub.rotation.y = Math.random() * 6; scene.add(rub); V.rubble = V.rubble || []; V.rubble.push(rub); }
        else if (R.k === SR.KEEP || R.k === SR.TOWER) { const g = new THREE.Group(); for (let k = 0; k < 9; k++) mesh(G.box, mat(0x9a958c), (Math.random() - 0.5) * 2, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 2, 0.6, 0.5, 0.6, g).rotation.y = Math.random() * 3; g.position.copy(R.g.position); L.shade(g); L.outline(g, 0.0024); scene.add(g); V.rubble = V.rubble || []; V.rubble.push(g); }
      }
      // shots
      while (proj.length < S.p.length) { const m = new THREE.Mesh(arrowGeo, mat(0x3b2f2f)); scene.add(m); proj.push(m); }
      proj.forEach((m, i) => { const p = S.p[i]; m.visible = !!p; if (!p) return; const rock = p.k === 'rock'; m.geometry = rock ? rockGeo : arrowGeo; m.material = rock ? mat(0x777777) : mat(0x3b2f2f);
        const dx = p.tx - p.x, dy = p.ty - p.y, rem = Math.hypot(dx, dy) / 1000; m.position.set(wx(p.x), rock ? 0.8 + Math.min(3, rem * 0.5) * Math.min(1, rem / 2) : 1.1, wz(p.y)); m.rotation.set(0, Math.atan2(dx, dy), 0); });
      // fire rain on its way: a marked circle
      const seen = new Set();
      for (const f of S.sp) { seen.add(f.id); let m = pending.get(f.id); if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.6, 40), new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(wx(f.x), 0.05, wz(f.y)); scene.add(m); pending.set(f.id, m); const s = new THREE.Group(), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(1.6); s.add(sp);
          // with the models: a burning stone inside the glow
          const rock = window.SRModels && SRModels.shot(); if (rock) { rock.scale.multiplyScalar(1.3); s.add(rock); s.userData.rock = rock; }
          m.userData.ball = s; scene.add(s); }
        const k = f.t / SR.U[6].delay; m.material.opacity = 0.5 + 0.5 * Math.sin(t * 20); m.userData.ball.position.set(wx(f.x), 0.3 + k * 9, wz(f.y)); if (m.userData.ball.userData.rock) m.userData.ball.userData.rock.rotation.set(t * 5, t * 3, 0); }
      for (const [id, m] of pending) if (!seen.has(id)) { scene.remove(m); scene.remove(m.userData.ball); pending.delete(id); }
      for (let k = V.fx.length - 1; k >= 0; k--) { const f = V.fx[k]; f.t += dt; if (f.decal) { f.m.material.opacity = 0.5 * (1 - f.t / f.life); } else { f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt); if (f.m.position.y < 0.05) { f.m.position.y = 0.05; f.v.multiplyScalar(0.4); } f.m.material.opacity = 1 - f.t / f.life; } if (f.t > f.life) { scene.remove(f.m); V.fx.splice(k, 1); } }
      for (let k = V.dying.length - 1; k >= 0; k--) { const D = V.dying[k]; D.t += dt; D.R.mixer.update(dt); if (D.t > 1.3) D.R.g.position.y = -(D.t - 1.3) * 0.9; if (D.t > 2.2) { scene.remove(D.R.g); V.dying.splice(k, 1); } }
      placeCamera(dt); renderer.render(scene, camera);
    };
    V.reset = () => { for (const [, R] of V.ents) scene.remove(R.g); V.ents.clear(); for (const D of V.dying) scene.remove(D.R.g); V.dying.length = 0; for (const g of V.rubble || []) scene.remove(g); V.rubble = []; for (const [, m] of pending) { scene.remove(m); scene.remove(m.userData.ball); } pending.clear(); V.zoneKey = ''; };
    V.resize();
    return V;
  }
  window.SRView = { create, TEAM };
})();
