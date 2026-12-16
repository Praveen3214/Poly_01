/* Pipe Duel: the board in three.js. Reads the game state; never changes it. */
(function () {
  'use strict';
  const { THREE } = window.T3, L = window.Look, PD = window.PD, W = PD.W, H = PD.H;
  const LIQ = [0x22d3ee, 0xff8a1f], PIPE = [0x3f6e8c, 0x9a5230], RIM = 0xd4a63a;
  const wx = c => c % W - W / 2 + 0.5, wz = c => ((c / W) | 0) - H / 2 + 0.5;
  const Y = 0.24, PR = 0.15, FR = 0.165;          // pipe height, pipe and liquid radius
  const mat = (c, o) => L.mat(c, o);
  const liquid = s => mat(LIQ[s], { emissive: LIQ[s], emissiveIntensity: 0.45 });

  /* ---------- the path a channel takes across a tile: straight, or a quarter circle around a corner ---------- */
  const mid = d => new THREE.Vector3(PD.DX[d] * 0.5, Y, PD.DY[d] * 0.5);
  class Path extends THREE.Curve {
    constructor(a, b, t0 = 0, t1 = 1) {
      super(); this.A = mid(a); this.B = mid(b); this.t0 = t0; this.t1 = t1; this.bend = (a ^ 2) !== b;
      if (this.bend) { this.K = this.A.clone().add(this.B).setY(Y); this.a0 = Math.atan2(this.A.z - this.K.z, this.A.x - this.K.x); let d = Math.atan2(this.B.z - this.K.z, this.B.x - this.K.x) - this.a0; d = Math.atan2(Math.sin(d), Math.cos(d)); this.da = d; }
    }
    getPoint(t, out = new THREE.Vector3()) {
      const u = this.t0 + (this.t1 - this.t0) * t;
      if (!this.bend) return out.lerpVectors(this.A, this.B, u);
      const a = this.a0 + this.da * u; return out.set(this.K.x + Math.cos(a) * 0.5, Y, this.K.z + Math.sin(a) * 0.5);
    }
  }
  // the channels of a tile as pairs of sides
  const channels = k => k === 15 ? [[0, 2], [1, 3]] : [[0, 1, 2, 3].filter(d => k >> d & 1)];
  const geoCache = new Map();
  function tube(a, b, r, t0 = 0, t1 = 1, seg = 14) {
    const key = a + ':' + b + ':' + r + ':' + t0 + ':' + t1; let g = geoCache.get(key);
    if (!g) { g = new THREE.TubeGeometry(new Path(a, b, t0, t1), seg, r, 10, false); geoCache.set(key, g); }
    return g;
  }

  /* ---------- models, built once per kind and side, then cloned ---------- */
  const G = { cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16), box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(0.5, 16, 12) };
  function m(geo, mt, x, y, z, sx = 1, sy = 1, sz = 1, parent) { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (parent) parent.add(o); return o; }
  function flange(g, d, s) { const o = m(G.cyl, mat(RIM), PD.DX[d] * 0.44, Y, PD.DY[d] * 0.44, PR * 2.5, 0.07, PR * 2.5, g); o.rotation[d & 1 ? 'z' : 'x'] = Math.PI / 2; return o; }
  function build(k, s) {
    const g = new THREE.Group();
    if (PD.isPipe(k)) {
      for (const [a, b] of channels(k)) g.add(new THREE.Mesh(tube(a, b, PR), mat(PIPE[s])));
      for (let d = 0; d < 4; d++) if (k >> d & 1) flange(g, d, s);
      if (k === 15) m(G.box, mat(PIPE[s]), 0, Y, 0, 0.36, 0.34, 0.36, g);
      // little feet holding the pipe off the board
      m(G.box, mat(0x55606e), 0, 0.06, 0, 0.16, 0.12, 0.16, g);
    } else if (k === PD.SRC) {
      const q = PD.SRCS[s];
      m(G.cyl, mat(PIPE[s]), 0, 0.3, 0, 0.74, 0.6, 0.74, g);
      m(G.cyl, mat(RIM), 0, 0.62, 0, 0.8, 0.07, 0.8, g);
      m(G.cyl, mat(RIM), 0, 0.06, 0, 0.82, 0.12, 0.82, g);
      const dome = m(G.sph, liquid(s), 0, 0.64, 0, 0.62, 0.36, 0.62, g); dome.name = 'dome';
      g.add(new THREE.Mesh(tube(q.out ^ 2, q.out, PR, 0.5, 1, 6), mat(PIPE[s]))); flange(g, q.out, s);
    } else if (k === PD.ROCK) {
      m(G.box, mat(0x8d8f94), 0, 0.16, 0, 0.84, 0.32, 0.84, g);
      m(G.box, mat(0x6f7176), 0, 0.33, 0, 0.6, 0.04, 0.6, g);
      m(G.cyl, mat(0x55606e), 0, 0.42, 0, 0.08, 0.2, 0.08, g);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 22), mat(0xe03131)); wheel.rotation.x = Math.PI / 2; wheel.position.y = 0.53; g.add(wheel);
      for (const r of [0, Math.PI / 2]) { const sp = m(G.box, mat(0xe03131), 0, 0.53, 0, 0.4, 0.04, 0.05, g); sp.rotation.y = r; }
      m(G.box, mat(LIQ[s]), 0, 0.33, 0.43, 0.5, 0.06, 0.02, g);
    }
    L.finish(g, { w: 0.0032 });
    return g;
  }
  const TPL = new Map();
  function model(k, s) { const key = k + ':' + s; let t = TPL.get(key); if (!t) { t = build(k, s); TPL.set(key, t); } return t.clone(); }
  // see-through copies for showing where a piece would go
  const GH = new Map(), ghostOk = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), ghostBad = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.5, depthWrite: false });
  function ghost(k, s) {
    const key = k + ':' + s; let g = GH.get(key); if (g) return g;
    g = build(k === PD.VALVE ? PD.ROCK : k, s); g.traverse(o => { if (o.isMesh) { if (o.userData.ol) o.visible = false; o.castShadow = o.receiveShadow = false; o.userData.ghost = 1; } });
    GH.set(key, g); return g;
  }

  function create(canvas) {
    const renderer = L.renderer(canvas, { exposure: 1.05 });
    const scene = new THREE.Scene(); L.sky(scene, [['#4aa3df'], ['#9fd3f0', 0.55], ['#e3f3f7', 0.9], ['#f6ecd2']], { fog: 0xcfe8f2, near: 30, far: 70 });
    L.lights(scene, { sky: 0xdcefff, ground: 0x6a7f4a, hemi: 1.15, sun: 0xfff1da, power: 2.4, pos: [-7, 14, 6], box: 9, shadow: 0.5 });
    const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 150);
    const V = { renderer, scene, camera, side: 0, tiles: new Map(), fx: [], shake: 0, attract: true, rig: L.rig(camera), perf: L.watch(renderer, scene) };

    // the courtyard: grass, a stone board with a brass rim, and a few things around it
    const groundTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#79ad5c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${50 + Math.random() * 50},${110 + Math.random() * 60},50,.35)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 3); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); return t; })();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), L.Toon({ map: groundTex })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.5; ground.receiveShadow = true; scene.add(ground);
    const board = new THREE.Group(); scene.add(board);
    m(G.box, mat(0x4a5160), 0, -0.25, 0, W + 0.9, 0.5, H + 0.9, board);
    m(G.box, mat(RIM), 0, -0.02, -(H + 0.9) / 2, W + 1.0, 0.1, 0.12, board); m(G.box, mat(RIM), 0, -0.02, (H + 0.9) / 2, W + 1.0, 0.1, 0.12, board);
    m(G.box, mat(RIM), -(W + 0.9) / 2, -0.02, 0, 0.12, 0.1, H + 1.0, board); m(G.box, mat(RIM), (W + 0.9) / 2, -0.02, 0, 0.12, 0.1, H + 1.0, board);
    for (let c = 0; c < W * H; c++) { const x = c % W, y = (c / W) | 0; m(G.box, mat((x + y) % 2 ? 0xc8ced6 : 0xd8dde3), wx(c), 0.02, wz(c), 0.94, 0.06, 0.94, board); }
    L.finish(board, { w: 0.002 });
    const deco = new THREE.Group(); scene.add(deco);
    const bush = [mat(0x2d6a4f), mat(0x40916c), mat(0x52b788)];
    for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, r = 9.5 + (k * 7 % 5) * 0.6; m(G.sph, bush[k % 3], Math.cos(a) * r, -0.1, Math.sin(a) * r, 1.6 + (k % 3) * 0.4, 1.3, 1.6, deco); }
    for (const [x, z, s] of [[-7, -3, 0], [7.2, 2.5, 1], [-6.5, 4.5, 1], [6.6, -5, 0]]) { m(G.cyl, mat(PIPE[s]), x, 0.1, z, 1.1, 1.2, 1.1, deco); m(G.cyl, mat(RIM), x, 0.72, z, 1.2, 0.08, 1.2, deco); m(G.cyl, liquid(s), x, 0.74, z, 0.95, 0.04, 0.95, deco); }
    L.finish(deco, { w: 0.002 });

    // where I may put the selected piece: a soft glow over those tiles
    const zc = document.createElement('canvas'); zc.width = W; zc.height = H; const zt = new THREE.CanvasTexture(zc); zt.magFilter = THREE.NearestFilter; zt.minFilter = THREE.NearestFilter;
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: zt, transparent: true, depthWrite: false })); zone.rotation.x = -Math.PI / 2; zone.position.y = 0.06; zone.visible = false; scene.add(zone);
    let zoneKey = '';
    // the end of each line, where the next piece is needed
    const ring = s => { const r = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: LIQ[s], transparent: true, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.08; r.visible = false; scene.add(r); return r; };
    const ends = [ring(0), ring(1)];
    const cursor = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.5, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); cursor.rotation.x = -Math.PI / 2; cursor.position.y = 0.07; cursor.visible = false; scene.add(cursor);
    let gh = null;
    // liquid in the tile each flow is filling right now, and the glowing front
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const front = [0, 1].map(s => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: LIQ[s], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(0.7); sp.visible = false; scene.add(sp); return sp; });
    const part = [0, 1].map(s => { const o = new THREE.Mesh(undefined, liquid(s)); o.visible = false; scene.add(o); return o; });

    V.resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      V.portrait = h > w * 1.05;
      const fov = camera.fov * Math.PI / 180, B = W + 1.4;
      // fit the board across and (with room for the bars above and below) top to bottom
      V.dist = Math.max(B / 2 / Math.tan(fov / 2) / camera.aspect, (B + (V.portrait ? 3.2 : 3.4)) / 2 / Math.tan(fov / 2) * 0.86);
    };
    V.setSide = s => { V.side = s; };
    const camGP = new THREE.Vector3(), camGL = new THREE.Vector3(), camOP = new THREE.Vector3(), camOL = new THREE.Vector3();
    function placeCamera(dt) {
      const d = V.dist, k = V.side === 0 ? 1 : -1, el = V.portrait ? 1.2 : 1.05, sx = (Math.random() - 0.5) * V.shake, sz = (Math.random() - 0.5) * V.shake;
      V.shake = Math.max(0, V.shake - dt * 1.5);
      camGP.set(sx, d * Math.sin(el), k * d * Math.cos(el) + sz); camGL.set(0, 0, k * (V.portrait ? 0.55 : 0.95));
      const a = performance.now() / 1000 * 0.06, R = 13 * Math.max(1, Math.min(1.7, 1.1 / camera.aspect)); camOP.set(Math.sin(a) * R, 8.5, Math.cos(a) * R); camOL.set(0, -0.6, 0);
      V.rig.on = V.attract; V.rig.apply(dt, camGP, camGL, camOP, camOL); V.perf(dt);
    }
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
    V.cell = (px, py) => {
      const r = canvas.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return -1; const x = Math.floor(hit.x + W / 2), y = Math.floor(hit.z + H / 2);
      return x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1;
    };

    /* ---------- effects ---------- */
    const pgeo = new THREE.SphereGeometry(0.5, 8, 6);
    function burst(x, y, z, color, n, spd, life, size, up = 2.5) { for (let k = 0; k < n; k++) { const o = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ color, transparent: true })); o.scale.setScalar(size * (0.6 + Math.random() * 0.8)); o.position.set(x, y, z); scene.add(o); const a = Math.random() * 6.28, s = spd * (0.3 + Math.random()); V.fx.push({ m: o, v: new THREE.Vector3(Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s), t: 0, life }); } }
    function jet(x, z, d, color, n) { for (let k = 0; k < n; k++) { const o = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ color, transparent: true })); o.scale.setScalar(0.08 + Math.random() * 0.08); o.position.set(x, Y, z); scene.add(o); const s = 2 + Math.random() * 2.5; V.fx.push({ m: o, v: new THREE.Vector3(PD.DX[d] * s + (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 2.5, PD.DY[d] * s + (Math.random() - 0.5) * 1.5), t: 0, life: 0.9 }); } }
    function puddle(x, z, color) { const o = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.set(x, 0.065, z); o.scale.setScalar(0.2); scene.add(o); V.fx.push({ m: o, t: 0, life: 9e9, grow: 1 }); V.puddles = V.puddles || []; V.puddles.push(o); }
    V.events = evs => { for (const e of evs) {
      if (e.t === 'place' || e.t === 'valve') { const R = V.tiles.get(e.c); if (R) R.born = performance.now(); burst(wx(e.c), 0.15, wz(e.c), e.t === 'valve' ? 0x9a9a9a : 0xe9e4da, 6, 1.2, 0.5, 0.09, 1.2); }
      if (e.t === 'stuck') { const x = wx(e.c) + PD.DX[e.d] * 0.45, z = wz(e.c) + PD.DY[e.d] * 0.45; jet(x, z, e.d, LIQ[e.i], 10); }
      if (e.t === 'spill') { const x = wx(e.c) + PD.DX[e.d] * 0.5, z = wz(e.c) + PD.DY[e.d] * 0.5; jet(x, z, e.d, LIQ[e.i], 40); burst(x, Y, z, LIQ[e.i], 20, 2.5, 1.2, 0.12, 4); puddle(x + PD.DX[e.d] * 0.3, z + PD.DY[e.d] * 0.3, LIQ[e.i]); V.shake = 0.35; }
      if (e.t === 'pump') V.surge = performance.now();
      if (e.t === 'round') V.clear();
    } };

    V.clear = () => { for (const [, R] of V.tiles) scene.remove(R.g); V.tiles.clear(); for (const p of V.puddles || []) { scene.remove(p); const i = V.fx.findIndex(f => f.m === p); if (i >= 0) V.fx.splice(i, 1); } V.puddles = []; zoneKey = ''; };
    V.reset = () => { V.clear(); for (const f of V.fx) scene.remove(f.m); V.fx.length = 0; };

    // ui: {me, piece (selected, or -1), hover (cell or -1)}
    V.draw = (S, now, dt, ui) => {
      const t = now / 1000;
      // tiles: rebuilt only where something changed
      for (let c = 0; c < W * H; c++) {
        const k = S.k[c], key = k ? k + ':' + S.o[c] : '', fkey = S.f[c];
        let R = V.tiles.get(c);
        if (R && R.key !== key) { scene.remove(R.g); V.tiles.delete(c); R = null; }
        if (!R && k) { R = { key, g: model(k, S.o[c]), born: now, fills: 0, fill: null }; R.g.position.set(wx(c), 0, wz(c)); scene.add(R.g); V.tiles.set(c, R); }
        if (!R) continue;
        const age = (now - R.born) / 1000; R.g.scale.setScalar(age < 0.25 ? 1 + 0.35 * Math.sin(age / 0.25 * Math.PI) * (1 - age / 0.25) : 1);
        // full liquid in each channel the flow has passed through (not the one it's in now)
        const live = S.fl.some(f => f.c === c);
        const done = live ? fkey & ~(1 << channelOf(S, c)) : fkey;
        if (R.fills !== done && PD.isPipe(k)) {
          if (R.fill) R.g.remove(R.fill); R.fill = new THREE.Group(); R.g.add(R.fill); R.fills = done;
          const ch = channels(k); ch.forEach((p, i) => { if (done >> (k === 15 ? (p[0] & 1) : 0) & 1) R.fill.add(new THREE.Mesh(tube(p[0], p[1], FR), liquid(S.o[c]))); });
        }
        if (k === PD.SRC) { const dome = R.g.getObjectByName('dome'); if (dome) dome.scale.y = 0.36 * (0.7 + 0.3 * Math.sin(t * 3 + c)); }
      }
      // the liquid moving through its current tile
      for (const s of [0, 1]) {
        const f = S.fl[s], o = part[s], fr = front[s];
        const going = S.ph === 'flow' || S.ph === 'gap' || S.ph === 'over';
        if (!going || S.k[f.c] === PD.SRC && f.p === 0 && S.ph !== 'flow') { o.visible = false; fr.visible = false; continue; }
        const u = Math.max(0.02, Math.min(1, f.p / f.T)), q = Math.round(u * 24) / 24;
        let a, b;
        if (S.k[f.c] === PD.SRC) { a = f.x ^ 2; b = f.x; } else { a = f.e; b = PD.exitOf(S.k[f.c], f.e); }
        const t0 = S.k[f.c] === PD.SRC ? 0.5 : 0, t1 = t0 + (1 - t0) * q;
        o.geometry = tube(a, b, FR, t0, Math.max(t0 + 0.02, t1), 10); o.position.set(wx(f.c), 0, wz(f.c)); o.visible = true;
        const p = new Path(a, b, t0, Math.max(t0 + 0.02, t1)).getPoint(1); fr.position.set(wx(f.c) + p.x, Y + 0.05, wz(f.c) + p.z);
        const stuck = S.stuck[s] && f.run, pumped = S.pump[s] > 0;
        fr.visible = f.run === 1; fr.scale.setScalar((stuck ? 0.9 + 0.3 * Math.sin(t * 18) : pumped ? 0.85 + 0.2 * Math.sin(t * 30) : 0.6 + 0.08 * Math.sin(t * 8)));
        fr.material.color.setHex(stuck ? 0xff4d4d : LIQ[s]);
        if (stuck && Math.random() < dt * 14) jet(wx(f.c) + PD.DX[f.x] * 0.45, wz(f.c) + PD.DY[f.x] * 0.45, f.x, LIQ[s], 1);
        if (pumped && Math.random() < dt * 20) burst(fr.position.x, Y + 0.1, fr.position.z, 0xffffff, 1, 0.4, 0.4, 0.05, 1);
      }
      // line ends
      for (const s of [0, 1]) {
        const r = ends[s], show = ui && (S.ph === 'build' || S.ph === 'flow') && S.fl[s].run;
        r.visible = !!show; if (!show) continue;
        const q = PD.chain(S, s), last = q.last, x = wx(last) + PD.DX[q.dir], z = wz(last) + PD.DY[q.dir];
        const bad = q.end < 0 || S.k[q.end] !== 0;
        r.position.x = x; r.position.z = z; r.material.color.setHex(bad ? 0xff3b3b : LIQ[s]);
        r.material.opacity = (s === ui.me ? 0.95 : 0.5) * (0.6 + 0.4 * Math.sin(t * 6)); r.scale.setScalar(s === ui.me ? 1 : 0.8);
      }
      // where the selected piece may go, and a preview under the pointer
      const sel = ui ? ui.piece : -1;
      if (sel >= 0 && sel !== PD.PUMP && (S.ph === 'build' || S.ph === 'flow')) {
        const key = sel + ':' + S.k.join('') + S.o.join('') + S.fl.map(f => f.c + ',' + f.x).join(';');
        zone.visible = true;
        if (key !== zoneKey) { zoneKey = key; const g = zc.getContext('2d'); g.clearRect(0, 0, W, H); g.fillStyle = sel === PD.VALVE ? 'rgba(255,90,90,.28)' : ui.me === 0 ? 'rgba(34,211,238,.28)' : 'rgba(255,138,31,.3)'; for (let c = 0; c < W * H; c++) if (PD.legal(S, ui.me, sel, c)) g.fillRect(c % W, (c / W) | 0, 1, 1); zt.needsUpdate = true; }
      } else { zone.visible = false; zoneKey = ''; }
      const hv = ui && ui.hover >= 0 && sel >= 0 && sel !== PD.PUMP && (S.ph === 'build' || S.ph === 'flow') ? ui.hover : -1;
      cursor.visible = ui && ui.hover >= 0 && !V.attract; if (cursor.visible) { cursor.position.x = wx(ui.hover); cursor.position.z = wz(ui.hover); }
      const want = hv >= 0 ? ghost(sel, ui.me) : null;
      if (gh !== want) { if (gh) scene.remove(gh); gh = want; if (gh) scene.add(gh); }
      if (gh) { gh.position.set(wx(hv), 0.02, wz(hv)); const ok = PD.legal(S, ui.me, sel, hv); gh.traverse(o => { if (o.isMesh && o.userData.ghost && !o.userData.ol) o.material = ok ? ghostOk : ghostBad; }); }
      // a surge: the rival's pipes flash
      // effects
      for (let k = V.fx.length - 1; k >= 0; k--) {
        const f = V.fx[k]; f.t += dt;
        if (f.grow) { f.m.scale.setScalar(Math.min(1.4, 0.2 + f.t * 1.6)); continue; }
        f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt); if (f.m.position.y < 0.07) { f.m.position.y = 0.07; f.v.multiplyScalar(0.3); }
        f.m.material.opacity = 1 - f.t / f.life; if (f.t > f.life) { scene.remove(f.m); f.m.material.dispose(); V.fx.splice(k, 1); }
      }
      placeCamera(dt); renderer.render(scene, camera);
    };
    // which channel of tile c a flow is in right now
    function channelOf(S, c) { for (const f of S.fl) if (f.c === c) return S.k[c] === 15 ? f.e & 1 : 0; return 0; }
    V.resize();
    return V;
  }
  window.PDView = { create, LIQ, channels };
})();
