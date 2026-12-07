/* Blast Maze: drawing the garden maze with three.js. Reads the game state; never changes it. */
(function () {
  'use strict';
  const { THREE } = window.T3, BM = window.BM, GW = BM.GW, GH = BM.GH;
  const wx = c => c - (GW - 1) / 2, wz = r => r - (GH - 1) / 2;   // cell -> world
  const COL = [0xffb703, 0x22d3ee], COL2 = [0xfb8500, 0x0e7490];

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  const glow = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,220,150,.6)'); r.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  function iconTex(txt, bg) { return canvasTex(128, 128, g => { g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke(); g.font = '66px system-ui,"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70); }); }
  const ICONS = { 1: iconTex('💣', '#7b2cbf'), 2: iconTex('🔥', '#d00000'), 3: iconTex('⚡', '#2b9348'), 4: iconTex('👟', '#1d4ed8') };

  function makeBot(i) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const m = new THREE.MeshLambertMaterial({ color: COL[i] }), m2 = new THREE.MeshLambertMaterial({ color: COL2[i] }), dark = new THREE.MeshLambertMaterial({ color: 0x1b1b2f });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 14), m); torso.scale.set(1, 0.95, 1); torso.position.y = 0.42; body.add(torso);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), new THREE.MeshLambertMaterial({ color: 0xfff6e0 })); belly.scale.set(0.8, 0.7, 0.5); belly.position.set(0, 0.36, 0.17); body.add(belly);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 20, 1, true, -1.1, 2.2), dark); visor.position.y = 0.56; visor.material.side = THREE.DoubleSide; body.add(visor);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM); e.position.set(0.1 * s, 0.57, 0.3); body.add(e); }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), dark); ant.position.y = 0.84; body.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: COL[i] })); tip.position.y = 0.97; body.add(tip);
    const feet = [-1, 1].map(s => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), m2); f.scale.set(1, 0.6, 1.3); f.position.set(0.15 * s, 0.07, 0.02); g.add(f); return f; });
    const hands = [-1, 1].map(s => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), m2); h.position.set(0.36 * s, 0.38, 0.02); body.add(h); return h; });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);
    return { g, body, feet, hands, tip, yaw: 0, dead: 0 };
  }

  function create(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x10162b);
    scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x30304a, 1.6)); const sun = new THREE.DirectionalLight(0xfff1d6, 1.6); sun.position.set(-4, 12, 6); scene.add(sun);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 100);
    const V = { renderer, scene, camera, shake: 0, fx: [], bombs: new Map(), wallT: new Map(), flip: false };

    // ground: a checked garden lawn with a stone rim
    const lawn = canvasTex(GW * 32, GH * 32, (g) => { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { g.fillStyle = (x + y) % 2 ? '#3f8f3a' : '#4a9c43'; g.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x * 32 + 3, y * 32 + 3, 4, 4); } });
    lawn.magFilter = THREE.NearestFilter;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshLambertMaterial({ map: lawn })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const under = new THREE.Mesh(new THREE.BoxGeometry(GW + 1.2, 0.6, GH + 1.2), new THREE.MeshLambertMaterial({ color: 0x2b2440 })); under.position.y = -0.31; scene.add(under);

    // pillars and the rim: stone lanterns
    const stone = new THREE.MeshLambertMaterial({ color: 0x8d8aa6 }), cap = new THREE.MeshLambertMaterial({ color: 0x6d6a88 });
    const pillarGeo = new THREE.BoxGeometry(0.92, 0.8, 0.92); pillarGeo.translate(0, 0.4, 0);
    const capGeo = new THREE.BoxGeometry(1, 0.14, 1); capGeo.translate(0, 0.87, 0);
    const lampGeo = new THREE.BoxGeometry(0.26, 0.2, 0.26); lampGeo.translate(0, 1.04, 0);
    const solid = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1 || (x % 2 === 0 && y % 2 === 0)) solid.push([x, y]);
    const pil = new THREE.InstancedMesh(pillarGeo, stone, solid.length), pc = new THREE.InstancedMesh(capGeo, cap, solid.length);
    const inner = solid.filter(([x, y]) => !(x === 0 || y === 0 || x === GW - 1 || y === GH - 1));
    const lamp = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a }), inner.length);
    const M = new THREE.Matrix4();
    solid.forEach(([x, y], k) => { M.makeTranslation(wx(x), 0, wz(y)); pil.setMatrixAt(k, M); pc.setMatrixAt(k, M); });
    inner.forEach(([x, y], k) => { M.makeTranslation(wx(x), 0, wz(y)); lamp.setMatrixAt(k, M); });
    scene.add(pil, pc, lamp);
    const glowM = new THREE.SpriteMaterial({ map: glow, color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
    for (const [x, y] of inner) { const s = new THREE.Sprite(glowM); s.position.set(wx(x), 1.08, wz(y)); s.scale.setScalar(0.9); scene.add(s); }

    // crates, closing walls, flames, items: one instanced mesh each
    const N = GW * GH, crateTex = canvasTex(64, 64, (g) => { g.fillStyle = '#b5763a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#8a5526'; g.fillRect(0, 0, 64, 6); g.fillRect(0, 58, 64, 6); g.fillRect(0, 0, 6, 64); g.fillRect(58, 0, 6, 64); g.save(); g.translate(32, 32); g.rotate(Math.PI / 4); g.fillRect(-40, -4, 80, 8); g.restore(); g.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 10; i < 58; i += 9) g.fillRect(6, i, 52, 2); });
    const crateGeo = new THREE.BoxGeometry(0.84, 0.74, 0.84); crateGeo.translate(0, 0.37, 0);
    const crates = new THREE.InstancedMesh(crateGeo, new THREE.MeshLambertMaterial({ map: crateTex }), N); crates.count = 0; scene.add(crates);
    const wallGeo = new THREE.BoxGeometry(0.98, 0.95, 0.98); wallGeo.translate(0, 0.475, 0);
    const walls = new THREE.InstancedMesh(wallGeo, new THREE.MeshLambertMaterial({ color: 0x4b3f72 }), N); walls.count = 0; scene.add(walls);
    const flameGeo = new THREE.BoxGeometry(0.96, 0.5, 0.96); flameGeo.translate(0, 0.25, 0);
    const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), N); flames.count = 0; scene.add(flames);
    const items = {}; for (const k of [1, 2, 3, 4]) { const ms = []; items[k] = ms; }
    const itemPool = []; function itemSprite(k) { let s = itemPool.find(s => !s.visible && s.userData.k === k); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICONS[k], transparent: true })); s.userData.k = k; s.scale.setScalar(0.62); scene.add(s); itemPool.push(s); } s.visible = true; return s; }

    const bots = [makeBot(0), makeBot(1)]; bots.forEach(b => scene.add(b.g));
    const bombGeo = new THREE.SphereGeometry(0.3, 18, 14), bandGeo = new THREE.TorusGeometry(0.27, 0.05, 8, 24);
    function bombMesh(o) {
      const g = new THREE.Group(); const b = new THREE.Mesh(bombGeo, new THREE.MeshLambertMaterial({ color: 0x2a2140, emissive: 0x000000 })); b.position.y = 0.32; g.add(b);
      const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color: COL[o] })); band.rotation.x = Math.PI / 2; band.position.y = 0.32; g.add(band);
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); spark.position.y = 0.72; spark.scale.setScalar(0.45); g.add(spark);
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd })); fuse.position.y = 0.66; g.add(fuse);
      g.userData = { b, spark }; scene.add(g); return g;
    }
    const col = new THREE.Color();

    V.resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      // fit the board: distance chosen so both width and depth are in view
      const fov = camera.fov * Math.PI / 180, needH = (GH + 1.6) / 2 / Math.tan(fov / 2) * 0.92, needW = (GW + 1.2) / 2 / Math.tan(fov / 2) / camera.aspect;
      V.dist = Math.max(needH, needW) + 1;
    };
    V.flipView = f => { V.flip = f; };
    V.burst = (x, z, color, n, spd, life, size) => { for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ color, transparent: true })); m.position.set(x, 0.4, z); scene.add(m); const a = Math.random() * 6.28, s = spd * (0.4 + Math.random()); V.fx.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s), t: 0, life }); } };
    V.events = evs => {
      for (const e of evs) {
        if (e.t === 'boom') { V.shake = Math.min(0.35, V.shake + (e.big ? 0.22 : 0.14)); const c = e.c; V.burst(wx(c % GW), wz((c / GW) | 0), 0xffc46b, 10, 2.5, 0.5, 0.09); }
        if (e.t === 'crate') { const c = e.c; V.burst(wx(c % GW), wz((c / GW) | 0), 0xb5763a, 8, 2, 0.7, 0.12); }
        if (e.t === 'die') { V.shake = 0.4; }
      }
    };

    V.draw = (S, now, dt, me) => {
      const t = now / 1000;
      // camera: a gentle tilt, from my side of the board
      const sx = (Math.random() - 0.5) * V.shake, sz = (Math.random() - 0.5) * V.shake; V.shake = Math.max(0, V.shake - dt * 1.2);
      const d = V.dist || 18, s = V.flip ? -1 : 1;
      camera.position.set(sx, d * 0.93, s * d * 0.38 + sz); camera.up.set(0, 1, 0); camera.lookAt(sx * 0.5, 0, s * 0.35 + sz * 0.5);
      // crates and walls
      let nc = 0, nw = 0, nf = 0;
      for (let i = 0; i < GW * GH; i++) {
        const x = wx(i % GW), z = wz((i / GW) | 0), g = S.g[i];
        if (g === BM.CRATE) { M.makeTranslation(x, 0, z); crates.setMatrixAt(nc++, M); }
        else if (g === BM.WALL) { let a = V.wallT.get(i); if (a === undefined) { a = now; V.wallT.set(i, a); } const k = Math.min(1, (now - a) / 260); M.makeTranslation(x, (1 - k * k) * 4, z); walls.setMatrixAt(nw++, M); if (k < 1 && k > 0.85 && !V.wallT.has('d' + i)) { V.wallT.set('d' + i, 1); V.burst(x, z, 0x8d8aa6, 5, 1.5, 0.5, 0.1); V.shake = Math.min(0.3, V.shake + 0.05); } }
        if (S.fl[i] > 0) { const k = S.fl[i] / BM.FLAME, h = 0.6 + Math.sin(t * 30 + i) * 0.15; M.makeScale(0.55 + k * 0.45, h * (0.5 + k), 0.55 + k * 0.45); M.setPosition(x, 0.02, z); flames.setMatrixAt(nf, M); col.setHSL(0.07 + (1 - k) * 0.05, 1, 0.45 + k * 0.2); flames.setColorAt(nf, col); nf++; }
      }
      if (nw === 0 && V.wallT.size) V.wallT.clear();
      crates.count = nc; crates.instanceMatrix.needsUpdate = true; walls.count = nw; walls.instanceMatrix.needsUpdate = true;
      flames.count = nf; flames.instanceMatrix.needsUpdate = true; if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      // power-ups
      for (const s of itemPool) s.visible = false;
      for (let i = 0; i < GW * GH; i++) if (S.it[i]) { const s = itemSprite(S.it[i]); s.position.set(wx(i % GW), 0.45 + Math.sin(t * 3 + i) * 0.07, wz((i / GW) | 0)); }
      // charges
      const live = new Set();
      for (const b of S.b) {
        live.add(b.id); let g = V.bombs.get(b.id); if (!g) { g = bombMesh(b.o); V.bombs.set(b.id, g); }
        g.position.set(wx(b.c % GW) + b.ox / 1000, 0, wz((b.c / GW) | 0) + b.oy / 1000);
        const k = 1 - b.t / BM.FUSE, pulse = 1 + Math.sin(t * (8 + k * 22)) * (0.05 + k * 0.08);
        g.userData.b.scale.setScalar(pulse); g.userData.b.material.emissive.setRGB(k * 0.6 * (0.5 + 0.5 * Math.sin(t * 20)), k * 0.15, 0);
        g.userData.spark.scale.setScalar(0.35 + Math.random() * 0.2);
      }
      for (const [id, g] of V.bombs) if (!live.has(id)) { scene.remove(g); V.bombs.delete(id); }
      // the two bots
      S.p.forEach((p, i) => {
        const B = bots[i]; B.g.visible = true;
        B.g.position.set(wx(p.x / 1000 - 0.5), 0, wz(p.y / 1000 - 0.5));
        const want = [0, Math.PI, 0, -Math.PI / 2, Math.PI / 2][p.d] ?? 0; let dy = want - B.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); B.yaw += dy * Math.min(1, dt * 14); B.g.rotation.y = B.yaw;
        if (p.al) {
          B.dead = 0; const w = p.mv ? Math.sin(t * 16) : 0; B.body.position.y = Math.abs(w) * 0.05; B.body.rotation.z = w * 0.06;
          B.feet[0].position.z = 0.02 + w * 0.12; B.feet[1].position.z = 0.02 - w * 0.12; B.g.scale.setScalar(1.2); B.body.rotation.x = p.mv ? 0.12 : 0;
          B.tip.scale.setScalar(1 + Math.sin(t * 5 + i) * 0.2);
        } else {
          B.dead = Math.min(1, B.dead + dt * 2.5); B.body.rotation.x = -B.dead * 1.4; B.g.scale.setScalar(1.2 - B.dead * 0.3); B.body.position.y = B.dead * 0.1;
        }
        B.ring = B.ring || (() => { const r = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.43, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.02; B.g.add(r); return r; })();
        B.ring.visible = i === me && p.al;
      });
      // short effects
      for (let k = V.fx.length - 1; k >= 0; k--) { const f = V.fx[k]; f.t += dt; f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt); if (f.m.position.y < 0.05) { f.m.position.y = 0.05; f.v.multiplyScalar(0.5); } f.m.material.opacity = 1 - f.t / f.life; if (f.t > f.life) { scene.remove(f.m); f.m.geometry.dispose(); V.fx.splice(k, 1); } }
      renderer.render(scene, camera);
    };
    V.reset = () => { for (const [, g] of V.bombs) scene.remove(g); V.bombs.clear(); V.wallT.clear(); };
    V.resize();
    return V;
  }
  window.BMView = { create, COL };
})();
