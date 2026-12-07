/* Blast Maze: drawing the garden maze with three.js. Reads the game state; never changes it. */
(function () {
  'use strict';
  const { THREE } = window.T3, BM = window.BM, L = window.Look, GW = BM.GW, GH = BM.GH;
  const wx = c => c - (GW - 1) / 2, wz = r => r - (GH - 1) / 2;   // cell -> world
  const COL = [0xffb703, 0x22d3ee], COL2 = [0xfb8500, 0x0e7490];

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  const glow = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,220,150,.6)'); r.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const ICONS = { 1: L.iconTex('bomb', { bg: '#7b2cbf' }), 2: L.iconTex('fire', { bg: '#c1121f' }), 3: L.iconTex('bolt', { bg: '#2b9348' }), 4: L.iconTex('boot', { bg: '#1d4ed8', rim: '#ffd166' }) };

  function makeBot(i) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const m = L.Toon({ color: COL[i] }), m2 = L.Toon({ color: COL2[i] }), dark = L.Toon({ color: 0x1b1b2f });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 14), m); torso.scale.set(1, 0.95, 1); torso.position.y = 0.42; body.add(torso);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), L.Toon({ color: 0xfff6e0 })); belly.scale.set(0.8, 0.7, 0.5); belly.position.set(0, 0.36, 0.17); body.add(belly);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 20, 1, true, -1.1, 2.2), dark); visor.position.y = 0.56; visor.material.side = THREE.DoubleSide; body.add(visor);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM); e.position.set(0.1 * s, 0.57, 0.3); body.add(e); }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), dark); ant.position.y = 0.84; body.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: COL[i] })); tip.position.y = 0.97; body.add(tip);
    const feet = [-1, 1].map(s => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), m2); f.scale.set(1, 0.6, 1.3); f.position.set(0.15 * s, 0.07, 0.02); f.userData.keep = true; g.add(f); return f; });
    const hands = [-1, 1].map(s => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), m2); h.position.set(0.36 * s, 0.38, 0.02); body.add(h); return h; });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: L.gfx() === 'low' ? 0.25 : 0.14, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);
    L.finish(g, { w: 0.0032 });
    return { g, body, feet, hands, tip, yaw: 0, dead: 0 };
  }

  function create(canvas) {
    const renderer = L.renderer(canvas, { exposure: 1.05 });
    const scene = new THREE.Scene(); L.sky(scene, [['#0a0f2c'], ['#27215a', 0.55], ['#6a3d7a', 0.85], ['#e07a5f']], { fog: 0x2a2150, near: 30, far: 70 });
    L.lights(scene, { sky: 0xbcd0ff, ground: 0x3a2f55, hemi: 1.25, sun: 0xffe2b8, power: 2.3, pos: [-9, 10, 5], box: 11, shadow: 0.6 });
    const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 140);
    const V = { renderer, scene, camera, shake: 0, fx: [], bombs: new Map(), wallT: new Map(), flip: false, attract: true, rig: L.rig(camera), perf: L.watch(renderer, scene) };

    // ground: a checked garden lawn with a stone rim
    const lawn = canvasTex(GW * 32, GH * 32, (g) => { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { g.fillStyle = (x + y) % 2 ? '#3f8f3a' : '#4a9c43'; g.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x * 32 + 3, y * 32 + 3, 4, 4); } });
    lawn.magFilter = THREE.NearestFilter;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), L.Toon({ map: lawn })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const under = new THREE.Mesh(new THREE.BoxGeometry(GW + 1.2, 0.6, GH + 1.2), L.Toon({ color: 0x2b2440 })); under.position.y = -0.31; scene.add(under);
    // the garden around the maze, and the maze's fixed stones and moving pieces: simple shapes first, KayKit models
    // once they load (see models.js)
    const MD = window.BMModels, M = new THREE.Matrix4();
    const outer = new THREE.Mesh(new THREE.CircleGeometry(60, 48), L.Toon({ color: 0x24503a })); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.62; outer.receiveShadow = true; scene.add(outer);
    const solid = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (x === 0 || y === 0 || x === GW - 1 || y === GH - 1 || (x % 2 === 0 && y % 2 === 0)) solid.push([x, y]);
    const rim = solid.filter(([x, y]) => x === 0 || y === 0 || x === GW - 1 || y === GH - 1), inner = solid.filter(([x, y]) => !(x === 0 || y === 0 || x === GW - 1 || y === GH - 1));
    const N = GW * GH;
    // one instanced mesh per part; `count` is set each frame for the moving ones
    function inst(parts, n, w = 0.0024) { return parts.map(({ geo, mat }) => { const m = new THREE.InstancedMesh(geo, mat, n); L.shade(m); L.outline(m, w); return m; }); }
    function place(list, cells, f) { cells.forEach((c, k) => { f(c, k); for (const m of list) m.setMatrixAt(k, M); }); for (const m of list) { m.count = cells.length; m.instanceMatrix.needsUpdate = true; } }

    function simpleGarden() {
      const garden = new THREE.Group(), hedge = L.mat(0x2f6b3f), hedge2 = L.mat(0x3d8a4f), trunkM = L.mat(0x6b4423), postM = L.mat(0x3b3552), sph = new THREE.SphereGeometry(0.5, 14, 10), bx = new THREE.BoxGeometry(1, 1, 1), cy = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
      const put = (geo, m, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); garden.add(o); return o; };
      for (const sgn of [-1, 1]) { put(bx, hedge, 0, -0.1, sgn * (GH / 2 + 1.5), GW + 4, 1.0, 0.9); put(bx, hedge, sgn * (GW / 2 + 1.5), -0.1, 0, 0.9, 1.0, GH + 4); }
      const lampPts = [];
      for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2 + 0.11, rx = GW / 2 + 4.5 + (k % 3) * 1.6, rz = GH / 2 + 4.5 + ((k + 1) % 3) * 1.6, x = Math.cos(a) * rx, z = Math.sin(a) * rz, s = 0.9 + (k * 7 % 5) * 0.18;
        put(cy, trunkM, x, -0.1, z, 0.28 * s, 1.1 * s, 0.28 * s); put(sph, k % 2 ? hedge : hedge2, x, 0.8 * s, z, 1.9 * s, 1.7 * s, 1.9 * s); }
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * (GW / 2 + 1.6), b * (GH / 2 + 1.6)])) { put(cy, postM, x, 0.4, z, 0.18, 2.0, 0.18); put(bx, postM, x, 1.45, z, 0.42, 0.1, 0.42); lampPts.push([x, 1.62, z]); }
      L.finish(garden, { w: 0.0022 });
      garden.add(L.points(lampPts, { map: glow, color: 0xffc46b, size: 1.1, opacity: 0.75 }));
      return garden;
    }
    // the model garden: an iron fence with a stone arch, autumn pines, lantern posts, benches and pumpkins
    function modelGarden() {
      const garden = new THREE.Group(), lampPts = [], Y = -0.62;
      const put = (name, x, z, s, yaw = 0, y = Y) => { const o = MD.prop(name, s); o.position.set(x, y, z); o.rotation.y = yaw; garden.add(o); return o; };
      const FX = GW / 2 + 1.3, FZ = GH / 2 + 1.3, FS = 0.6;
      // fence sides: segments stretched to fit; the far side has the arch in its middle
      for (const [ax, len, fixed, sgn] of [['x', 2 * FX, FZ, -1], ['x', 2 * FX, FZ, 1], ['z', 2 * FZ, FX, -1], ['z', 2 * FZ, FX, 1]]) {
        const n = Math.max(3, Math.round(len / (4 * FS))) | 1, seg = len / n;
        for (let k = 0; k < n; k++) {
          const t = -len / 2 + seg * (k + 0.5), x = ax === 'x' ? t : sgn * fixed, z = ax === 'x' ? sgn * fixed : t, yaw = ax === 'x' ? 0 : Math.PI / 2;
          if (ax === 'x' && sgn === -1 && k === (n - 1) / 2) { put('arch', x, z, 0.55, yaw); continue; }
          const f = put('fence', x, z, 1, yaw); f.children[0].scale.set(seg / 4, FS, FS);
          if (k) put('fencePost', ax === 'x' ? t - seg / 2 : x, ax === 'x' ? z : t - seg / 2, FS, yaw);
        }
      }
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('fencePost', a * FX, b * FZ, FS * 1.15);
      // a stone path out through the arch
      for (let k = 0; k < 4; k++) put('path', (k % 2 ? 0.25 : -0.25), -(FZ + 1.1 + k * 1.3), 0.62, k * 1.3, Y + 0.01);
      // lantern posts just inside the corners, lanterns hanging toward the maze
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = a * (FX + 1.1), z = b * (FZ + 1.1), yaw = Math.atan2(-x, -z), s = 0.7; put('postLantern', x, z, s, yaw);
        // the lantern hangs at the far end of the arm, a little under the top
        const local = new THREE.Box3().setFromObject(MD.prop('postLantern', s), true), lp = new THREE.Vector3((local.min.x + local.max.x) / 2, local.max.y * 0.62, local.max.z - 0.22 * s).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        lampPts.push([x + lp.x, Y + lp.y, z + lp.z]);
      }
      // trees in a loose ring, pines and leafy ones
      const kinds = [['pineO', 0.36], ['pineY', 0.44], ['trees', 1.5], ['pineO2', 0.46], ['pineY2', 0.34], ['tree', 2.1]];
      for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2 + 0.11, rx = GW / 2 + 4.6 + (k % 3) * 1.7, rz = GH / 2 + 4.6 + ((k + 1) % 3) * 1.7, x = Math.cos(a) * rx, z = Math.sin(a) * rz;
        if (Math.abs(x) < 2.2 && z < 0) continue; // keep the path clear
        const [n, s] = kinds[k % kinds.length]; put(n, x, z, s * (0.9 + (k * 7 % 5) * 0.06), k * 2.3); }
      // benches facing the maze, with standing lanterns, and pumpkins about
      for (const [x, z] of [[-FX + 2.5, FZ + 1.6], [FX - 2.5, FZ + 1.6], [-FX - 1.6, 0], [FX + 1.6, 0]]) {
        put('bench', x, z, 0.55, Math.atan2(-x, -z));
        const lx = x + (Math.abs(x) > FX ? 0 : 1.0), lz = z + (Math.abs(x) > FX ? 1.0 : 0); put('lantern', lx, lz, 0.55); lampPts.push([lx, Y + 0.38, lz]);
      }
      for (let k = 0; k < 12; k++) { const a = k * 2.399 + 0.5, x = Math.cos(a) * (FX + 2.4 + (k % 4) * 0.7), z = Math.sin(a) * (FZ + 2.4 + ((k + 2) % 4) * 0.7); if (Math.abs(x) < 1.5 && z < 0) continue; put(k % 3 ? 'pumpkin' : 'pumpkinY', x, z, k % 3 ? 0.42 : 0.7, k); }
      L.mergeDeep(garden); L.finish(garden, { w: 0.0022 });
      garden.add(L.points(lampPts, { map: glow, color: 0xffc46b, size: 1.1, opacity: 0.8 }));
      return garden;
    }

    // the maze: stones that stay put, plus crates and closing walls (set every frame)
    function simpleMaze() {
      const g = new THREE.Group(), stone = L.Toon({ color: 0x8d8aa6 }), capM = L.Toon({ color: 0x6d6a88 });
      const pillarGeo = new THREE.BoxGeometry(0.92, 0.8, 0.92); pillarGeo.translate(0, 0.4, 0);
      const capGeo = new THREE.BoxGeometry(1, 0.14, 1); capGeo.translate(0, 0.87, 0);
      const lampGeo = new THREE.BoxGeometry(0.26, 0.2, 0.26); lampGeo.translate(0, 1.04, 0);
      const fixed = inst([{ geo: pillarGeo, mat: stone }, { geo: capGeo, mat: capM }], solid.length, 0.0022);
      const lamp = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a }), inner.length);
      place(fixed, solid, ([x, y]) => M.makeTranslation(wx(x), 0, wz(y))); place([lamp], inner, ([x, y]) => M.makeTranslation(wx(x), 0, wz(y)));
      g.add(...fixed, lamp, L.points(inner.map(([x, y]) => [wx(x), 1.08, wz(y)]), { map: glow, color: 0xffc46b, size: 1.1, opacity: 0.75 }));
      const crateTex = canvasTex(64, 64, (c) => { c.fillStyle = '#b5763a'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#8a5526'; c.fillRect(0, 0, 64, 6); c.fillRect(0, 58, 64, 6); c.fillRect(0, 0, 6, 64); c.fillRect(58, 0, 6, 64); c.save(); c.translate(32, 32); c.rotate(Math.PI / 4); c.fillRect(-40, -4, 80, 8); c.restore(); c.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 10; i < 58; i += 9) c.fillRect(6, i, 52, 2); });
      const crateGeo = new THREE.BoxGeometry(0.84, 0.74, 0.84); crateGeo.translate(0, 0.37, 0);
      const wallGeo = new THREE.BoxGeometry(0.98, 0.95, 0.98); wallGeo.translate(0, 0.475, 0);
      const crates = inst([{ geo: crateGeo, mat: L.Toon({ map: crateTex }) }], N), walls = inst([{ geo: wallGeo, mat: L.Toon({ color: 0x4b3f72 }) }], N);
      g.add(...crates, ...walls);
      return { g, crates: [crates], walls };
    }
    function modelMaze() {
      const g = new THREE.Group();
      // the rim is a wall of stone blocks; the inner pillars are stone lanterns
      const block = MD.parts('block', [1, 1.02, 1]), shrine = MD.parts('shrine', [0.84, 1.25, 0.84]);
      const rimM = inst(block, rim.length, 0.0022), inM = inst(shrine, inner.length, 0.0022);
      place(rimM, rim, ([x, y]) => { M.makeRotationY((x === 0 || x === GW - 1) ? Math.PI / 2 : 0); M.setPosition(wx(x), 0, wz(y)); });
      place(inM, inner, ([x, y], k) => { M.makeRotationY((k % 4) * Math.PI / 2); M.setPosition(wx(x), 0, wz(y)); });
      g.add(...rimM, ...inM, L.points(inner.map(([x, y]) => [wx(x), 0.86, wz(y)]), { map: glow, color: 0xffc46b, size: 1.0, opacity: 0.7 }));
      // crates are wooden crates, barrels and the odd crate of carrots; closing walls are the rim's blocks in a darker, purple stone
      const crates = [inst(MD.parts('crate+lid', [0.86, 0.78, 0.86]), N), inst(MD.parts('barrel', [0.78, 0.86, 0.78]), N), inst(MD.parts('carrots', [0.86, 0.7, 0.86]), N)];
      const wallParts = MD.parts('block', [0.98, 1.0, 0.98]).map(({ geo, mat }) => { const m = mat.clone(); m.color = new THREE.Color(0x9d8cd6); return { geo, mat: m }; });
      const walls = inst(wallParts, N);
      for (const c of crates) g.add(...c); g.add(...walls);
      return { g, crates, walls };
    }
    let garden = simpleGarden(), maze = simpleMaze(); scene.add(garden, maze.g);

    const flameGeo = new THREE.BoxGeometry(0.96, 0.5, 0.96); flameGeo.translate(0, 0.25, 0);
    const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), N); flames.count = 0; scene.add(flames);
    const items = {}; for (const k of [1, 2, 3, 4]) { const ms = []; items[k] = ms; }
    const itemPool = []; function itemSprite(k) { let s = itemPool.find(s => !s.visible && s.userData.k === k); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICONS[k], transparent: true })); s.userData.k = k; s.scale.setScalar(0.62); scene.add(s); itemPool.push(s); } s.visible = true; return s; }

    let bots = [makeBot(0), makeBot(1)]; bots.forEach(b => scene.add(b.g));
    // when the models arrive: swap in the model garden, maze and bots
    if (MD) MD.on(ok => {
      if (!ok) return;
      try {
        const g2 = modelGarden(), m2 = modelMaze(), b2 = [0, 1].map(i => {
          const b = MD.bot(i), sh = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: L.gfx() === 'low' ? 0.25 : 0.14, depthWrite: false }));
          sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; b.g.add(sh); return b;
        });
        scene.remove(garden, maze.g); garden = g2; maze = m2; scene.add(garden, maze.g);
        bots.forEach(b => scene.remove(b.g)); bots = b2; bots.forEach(b => scene.add(b.g));
      } catch (e) { console.warn('Blast Maze models could not be placed; keeping simple shapes', e); }
    });
    const bombGeo = new THREE.SphereGeometry(0.3, 18, 14), bandGeo = new THREE.TorusGeometry(0.27, 0.05, 8, 24);
    function bombMesh(o) {
      const g = new THREE.Group(); const b = new THREE.Mesh(bombGeo, L.Toon({ color: 0x2a2140, emissive: 0x000000 })); b.position.y = 0.32; g.add(b);
      const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color: COL[o] })); band.rotation.x = Math.PI / 2; band.position.y = 0.32; g.add(band);
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffe08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); spark.position.y = 0.72; spark.scale.setScalar(0.45); g.add(spark);
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6), L.Toon({ color: 0xdddddd })); fuse.position.y = 0.66; g.add(fuse);
      L.shade(g); L.outline(g, 0.003); g.userData = { b, spark }; scene.add(g); return g;
    }
    const col = new THREE.Color(), camGP = new THREE.Vector3(), camGL = new THREE.Vector3(), camOP = new THREE.Vector3(), camOL = new THREE.Vector3();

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
      camGP.set(sx, d * 0.93, s * d * 0.38 + sz); camGL.set(sx * 0.5, 0, s * 0.35 + sz * 0.5);
      const a = t * 0.07, R = Math.max(GW, GH) * 1.05 * Math.max(1, Math.min(1.7, 1.15 / camera.aspect)); camOP.set(Math.sin(a) * R, R * 0.62, Math.cos(a) * R); camOL.set(0, -0.5, 0);
      V.rig.on = V.attract; V.rig.apply(dt, camGP, camGL, camOP, camOL); V.perf(dt);
      // crates and walls
      const nc = [0, 0, 0], kinds = maze.crates.length; let nw = 0, nf = 0;
      for (let i = 0; i < GW * GH; i++) {
        const x = wx(i % GW), z = wz((i / GW) | 0), g = S.g[i];
        if (g === BM.CRATE) { const h = (Math.imul(i + 7, 2654435761) >>> 0) % 10, k = kinds < 2 ? 0 : h < 3 ? 1 : h < 4 ? 2 : 0; M.makeRotationY(((i * 5) % 4) * Math.PI / 2); M.setPosition(x, 0, z); for (const m of maze.crates[k]) m.setMatrixAt(nc[k], M); nc[k]++; }
        else if (g === BM.WALL) { let a = V.wallT.get(i); if (a === undefined) { a = now; V.wallT.set(i, a); } const k = Math.min(1, (now - a) / 260); M.makeTranslation(x, (1 - k * k) * 4, z); for (const m of maze.walls) m.setMatrixAt(nw, M); nw++; if (k < 1 && k > 0.85 && !V.wallT.has('d' + i)) { V.wallT.set('d' + i, 1); V.burst(x, z, 0x8d8aa6, 5, 1.5, 0.5, 0.1); V.shake = Math.min(0.3, V.shake + 0.05); } }
        if (S.fl[i] > 0) { const k = S.fl[i] / BM.FLAME, h = 0.6 + Math.sin(t * 30 + i) * 0.15; M.makeScale(0.55 + k * 0.45, h * (0.5 + k), 0.55 + k * 0.45); M.setPosition(x, 0.02, z); flames.setMatrixAt(nf, M); col.setHSL(0.07 + (1 - k) * 0.05, 1, 0.45 + k * 0.2); flames.setColorAt(nf, col); nf++; }
      }
      if (nw === 0 && V.wallT.size) V.wallT.clear();
      maze.crates.forEach((list, k) => { for (const m of list) { m.count = nc[k]; m.instanceMatrix.needsUpdate = true; } });
      for (const m of maze.walls) { m.count = nw; m.instanceMatrix.needsUpdate = true; }
      flames.count = nf; flames.instanceMatrix.needsUpdate = true; if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      // power-ups
      for (const s of itemPool) s.visible = false;
      for (let i = 0; i < GW * GH; i++) if (S.it[i]) { const s = itemSprite(S.it[i]); s.position.set(wx(i % GW), 0.45 + Math.sin(t * 3 + i) * 0.07, wz((i / GW) | 0)); }
      // charges
      const live = new Set(), placed = [false, false];
      for (const b of S.b) {
        live.add(b.id); let g = V.bombs.get(b.id); if (!g) { g = bombMesh(b.o); V.bombs.set(b.id, g); placed[b.o] = true; }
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
        if (B.model) {
          const won = (S.ph === 'end' && S.rwin === i) || (S.ph === 'over' && S.win === i);
          MD.animate(B, p, won, placed[i], dt);
        } else if (p.al) {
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
