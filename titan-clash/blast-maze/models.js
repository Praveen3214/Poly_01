/* Blast Maze: the KayKit models (CC0, Kay Lousberg). Two robots are the firework bots (Robot Two is repainted teal),
   with shared moves; crates, barrels, wall blocks and stone lanterns build the maze, and autumn pines, fences and
   lantern posts make the garden. Until they arrive (or if they fail to load) the view keeps its simple shapes. */
(function () {
  'use strict';
  const { THREE, GLTFLoader, SkeletonUtils } = window.T3, LK = window.Look;
  const M = { ready: false, failed: false, listeners: [] };
  const HEIGHT = 1.5; // a bot stands about this tall on a one-unit cell

  const loader = new GLTFLoader(); if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);
  const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const base = (document.currentScript && document.currentScript.src.replace(/[^/]*$/, '')) || '';

  // the robots' yellow trim and red eyes take each player's colour: amber for one, teal for two
  // and their grey plating takes a light wash of it, so each bot reads from above
  const paint = (hue, sat) => (h, s, l) => s > 0.55 && h > 0.09 && h < 0.18 ? [hue, Math.min(1, s * sat), l]
    : s > 0.6 && (h < 0.04 || h > 0.95) ? [hue, 1, Math.min(0.72, l + 0.13)]
    : s < 0.2 && l > 0.28 ? [hue, 0.32, l * 1.04] : null;
  const PAINT = [paint(0.115, 1.05), paint(0.52, 0.95)];
  function prep(i, g) {
    const t = g.scene; LK.toonify(t);
    const done = new Map();
    t.traverse(o => { if (o.isMesh && o.material.map) { let m = done.get(o.material); if (!m) { m = o.material.clone(); m.map = LK.recolor(o.material.map, PAINT[i], 512); done.set(o.material, m); } o.material = m; } });
    LK.mergeSkinned(t); LK.shade(t); LK.outline(t, 0.0026);
    t.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    t.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(t, true);
    return { tpl: t, s: HEIGHT / Math.max(0.1, b.max.y - b.min.y) };
  }

  M.load = async () => {
    try {
      const [b1, b2, mv, pr] = await Promise.all(['bot1', 'bot2', 'moves', 'props'].map(n => load(base + 'models/' + n + '.glb')));
      M.bots = [prep(0, b1), prep(1, b2)];
      M.clips = {}; for (const c of mv.animations) M.clips[c.name] = c;
      LK.toonify(pr.scene); pr.scene.updateMatrixWorld(true); M.props = {}; for (const c of pr.scene.children) M.props[c.name] = c;
      M.ready = true;
    } catch (e) { console.warn('Blast Maze models did not load; using simple shapes', e); M.failed = true; }
    M.listeners.forEach(f => f(M.ready)); M.listeners.length = 0;
  };
  M.on = f => { if (M.ready || M.failed) f(M.ready); else M.listeners.push(f); };

  // a garden piece to place by hand
  M.prop = (name, s = 1) => { const o = M.props[name].clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(s); const g = new THREE.Group(); g.add(o); return g; };

  // a maze piece as plain geometry, one part per material, for instanced drawing: centred on its cell, standing on the
  // ground, and stretched to size [x, y, z] (in cells)
  // compressed models keep positions as small integers; turn them into floats before stretching them
  const floats = src => {
    const geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) { const A = src.attributes[k]; if (!A) continue; const n = A.itemSize, f = new Float32Array(A.count * n);
      for (let i = 0; i < A.count; i++) { f[i * n] = A.getX(i); f[i * n + 1] = A.getY(i); if (n > 2) f[i * n + 2] = A.getZ(i); } geo.setAttribute(k, new THREE.BufferAttribute(f, n)); }
    if (src.index) geo.setIndex(src.index.clone());
    return geo;
  };
  M.parts = (name, size) => {
    // 'a+b' stacks b on top of a (a crate and its lid)
    const g = new THREE.Group(); let top = 0;
    for (const n of name.split('+')) { const o = M.props[n].clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrixWorld(true); const b0 = new THREE.Box3().setFromObject(o, true); o.position.y = top - b0.min.y; g.add(o); top += b0.max.y - b0.min.y; }
    g.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g, true), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const fit = new THREE.Matrix4().makeScale(size[0] / sz.x, size[1] / sz.y, size[2] / sz.z).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    const by = new Map();
    g.traverse(m => { if (!m.isMesh) return; const geo = floats(m.geometry); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(fit, m.matrixWorld)); if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(geo); });
    const out = [];
    for (const [mat, list] of by) {
      // join the pieces that share a material (they are indexed; keep only what the toon material reads)
      let nv = 0, ni = 0; for (const q of list) { nv += q.attributes.position.count; ni += q.index ? q.index.count : q.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni); let v = 0, k = 0;
      for (const q of list) {
        const P = q.attributes.position, N = q.attributes.normal, U = q.attributes.uv;
        for (let i = 0; i < P.count; i++) { pos.set([P.getX(i), P.getY(i), P.getZ(i)], (v + i) * 3); if (N) nor.set([N.getX(i), N.getY(i), N.getZ(i)], (v + i) * 3); if (U) uv.set([U.getX(i), U.getY(i)], (v + i) * 2); }
        if (q.index) for (let i = 0; i < q.index.count; i++) idx[k++] = q.index.getX(i) + v; else for (let i = 0; i < P.count; i++) idx[k++] = i + v;
        v += P.count;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere(); out.push({ geo, mat });
    }
    return out;
  };

  // a bot: the same fields the view uses for its simple bots (g, yaw, dead), plus the mixer
  M.bot = i => {
    const C = M.bots[i], body = SkeletonUtils.clone(C.tpl); body.scale.setScalar(C.s);
    const g = new THREE.Group(); g.add(body);
    const mixer = new THREE.AnimationMixer(body), act = {};
    for (const k in M.clips) { const a = mixer.clipAction(M.clips[k]); const once = k === 'die' || k === 'place' || k === 'hit' || k === 'spawn'; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; act[k] = a; }
    return { g, body, model: true, mixer, act, cur: null, yaw: 0, dead: 0, busy: 0 };
  };

  // which move plays: running, standing, putting a charge down, falling over, cheering a win
  const SPEED = { idle: 1, run: 1.25, walk: 1, place: 2.4, die: 1.1, hit: 1.4, cheer: 1, spawn: 1.3 };
  M.play = (B, k, fade = 0.15) => {
    const next = B.act[k]; if (B.cur === next) return;
    next.reset(); next.timeScale = SPEED[k] || 1; next.play();
    if (B.cur) next.crossFadeFrom(B.cur, fade, false);
    B.cur = next; B.k = k;
  };
  M.animate = (B, p, won, placed, dt) => {
    if (placed && p.al) { B.busy = 0.36; M.play(B, 'place', 0.08); }
    B.busy = Math.max(0, B.busy - dt);
    if (!p.al) M.play(B, 'die', 0.1);
    else if (B.busy > 0) { /* still putting the charge down */ }
    else if (won) M.play(B, 'cheer', 0.25);
    else M.play(B, p.mv ? 'run' : 'idle', 0.15);
    B.mixer.update(dt);
  };

  window.BMModels = M;
})();
