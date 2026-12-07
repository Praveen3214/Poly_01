/* Siege Rush: the KayKit models (CC0, Kay Lousberg). Loads them, gives each side its colour,
   and hands the view ready-made troops, buildings and scenery. Until they arrive (or if they
   fail to load) the view keeps drawing its own simple shapes. */
(function () {
  'use strict';
  const { THREE, GLTFLoader, SkeletonUtils } = window.T3, L = window.Look;
  const M = { ready: false, failed: false, listeners: [] };
  const TEAM_HUE = [0.6, 0.985];

  // which colours on each character's texture belong to their team, and so get recoloured
  const ACCENT = {
    knight: (h, s) => s > 0.42 && (h > 0.93 || h < 0.035),
    rogue: (h, s) => s > 0.25 && h > 0.27 && h < 0.52,
    barbarian: (h, s, l) => s > 0.12 && h > 0.5 && h < 0.7 && l > 0.2
  };
  // troop kind -> character, size, attack move
  const TROOPS = { 0: ['knight', 0.52, '1H_Melee_Attack_Chop'], 1: ['rogue', 0.52, '2H_Ranged_Shoot'], 2: ['barbarian', 0.9, '2H_Melee_Attack_Chop'] };

  const RING = new THREE.RingGeometry(0.3, 0.42, 24), RING_M = [0x60a5fa, 0xf87171].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false }));
  const load = url => new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
  function centre(o) { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); o.position.x -= c.x; o.position.z -= c.z; o.position.y -= b.min.y; const g = new THREE.Group(); g.add(o); return g; }

  M.load = async () => {
    try {
      const [w, ...chars] = await Promise.all(['world', 'knight', 'rogue', 'barbarian'].map(n => load('models/' + n + '.glb')));
      L.toonify(w.scene); M.parts = {}; for (const c of w.scene.children) M.parts[c.name] = c;
      M.chars = {};
      ['knight', 'rogue', 'barbarian'].forEach((name, i) => {
        const g = chars[i]; M.chars[name] = { clips: g.animations, team: [0, 1].map(s => {
          const t = SkeletonUtils.clone(g.scene); L.toonify(t);
          const src = t.getObjectByProperty('isSkinnedMesh', true).material, mat = src.clone();
          mat.map = L.recolor(src.map, (h, sat, l) => ACCENT[name](h, sat, l) ? [TEAM_HUE[s], Math.min(1, sat * 1.05), l] : null);
          t.traverse(o => { if (o.isMesh && o.material === src) o.material = mat; });
          L.mergeSkinned(t); L.shade(t); L.outline(t, 0.0021);
          return t;
        }) };
      });
      M.ready = true;
    } catch (e) { console.warn('Siege Rush models did not load; using simple shapes', e); M.failed = true; }
    M.listeners.forEach(f => f(M.ready));
  };

  // a troop or building, or null when this kind keeps its simple shape
  M.make = (k, s, SR) => {
    if (!M.ready) return null;
    const T = TROOPS[k];
    if (T) {
      const C = M.chars[T[0]], body = SkeletonUtils.clone(C.team[s]); body.scale.setScalar(T[1]);
      const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.add(body);
      const mixer = new THREE.AnimationMixer(body), act = {};
      for (const c of C.clips) act[c.name] = mixer.clipAction(c);
      act.atk = act[T[2]]; act.walk = act.Walking_A; act.idle = act.Idle; act.die = act.Death_A; act.cheer = act.Cheer;
      for (const a of [act.atk, act.die]) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      act.idle.play();
      const ring = new THREE.Mesh(RING, RING_M[s]); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.scale.setScalar(k === 2 ? 1.5 : 1); g.add(ring);
      return { g, b, mixer, act, cur: 'idle', barY: k === 2 ? 2.6 : 1.75 };
    }
    if (k === SR.KEEP || k === SR.TOWER) {
      const keep = k === SR.KEEP, o = centre(M.parts[(keep ? 'keep_' : 'tower_') + s].clone()); o.scale.setScalar(keep ? 1.5 : 1.55);
      // flags on top so the owner is plain from any angle
      if (keep) { const f = M.parts['flag_' + s].clone(); f.scale.setScalar(2.4); f.position.set(0, 3.95, 0); o.add(f); }
      o.rotation.y = s === 0 ? Math.PI / 2 : -Math.PI / 2;
      const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.add(o); L.shade(o); L.outline(o, 0.0022);
      return { g, b, barY: keep ? 6.9 : 4.4 };
    }
    if (k === 4) { // catapult: KayKit turret and arm on a wheeled frame
      const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.1), L.mat(0x6b4423)); frame.position.y = 0.28; b.add(frame);
      for (const [x, z] of [[-0.5, -0.38], [0.5, -0.38], [-0.5, 0.38], [0.5, 0.38]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12), L.mat(0x3b2f2f)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.2, z); b.add(w); }
      const top = M.parts['cata_' + s].clone(); const bb = new THREE.Box3().setFromObject(top); top.position.y = 0.36 - bb.min.y * 1.25; top.scale.setScalar(1.25); b.add(top);
      const arm = top.getObjectByProperty('name', 'catapult_arm_' + (s ? 'red' : 'blue')); if (arm) arm.name = 'arm';
      L.shade(b); L.outline(b, 0.003); return { g, b, arm, barY: 1.7 };
    }
    if (k === 12) { // barricade: two wooden fences
      const g = new THREE.Group(), b = new THREE.Group(); g.add(b);
      for (const r of [0.5, -0.5]) { const f = centre(M.parts.fence.clone()); f.scale.setScalar(1.5); f.rotation.y = r; b.add(f); }
      L.shade(b); L.outline(b, 0.003); return { g, b, barY: 1.3 };
    }
    return null;
  };
  M.rubble = () => { if (!M.ready) return null; const r = centre(M.parts.rubble.clone()); r.scale.setScalar(1.8); L.shade(r); L.outline(r, 0.0024); return r; };
  M.shot = () => { if (!M.ready) return null; const r = M.parts.shot.clone(); r.scale.setScalar(1.8); return r; };

  // trees, hills and camp props around the field, merged into a few draw calls
  M.scenery = (FW, FH) => {
    if (!M.ready) return null;
    const g = new THREE.Group(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const put = (name, x, z, s, r) => { const o = M.parts[name].clone(); o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = r != null ? r : rnd() * 6.28; g.add(o); return o; };
    for (let k = 0; k < 96; k++) { const side = k % 4, t = rnd(); let x, z; const d = 1.6 + rnd() * 3.2;
      if (side < 2) { x = -FW / 2 - 2 + t * (FW + 4); z = (side ? 1 : -1) * (FH / 2 + d); } else { z = -FH / 2 - 2 + t * (FH + 4); x = (side === 2 ? 1 : -1) * (FW / 2 + d); }
      const n = ['treeA', 'treeB', 'grove', 'treeA', 'treeB', 'treeA', 'grove2', 'treeB'][k % 8]; put(n, x, z, n.startsWith('grove') ? 1.8 + rnd() * 0.6 : 2.6 + rnd()); }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('hill', x * (FW / 2 + 6), z * (FH / 2 + 5), 3.4);
    for (const [x, z, s] of [[0, 0, 4], [-1.5, 1.5, 3], [1.6, -1.2, 3.2], [0.6, 2.4, 2.4], [-0.8, -2.2, 2.6]]) put(s > 3 ? 'rock2' : 'rock', x, z, s);
    // a small camp behind each keep
    for (const sgn of [-1, 1]) { const x = sgn * (FW / 2 - 0.9); put('tent', x, -3.2, 2.2, sgn > 0 ? Math.PI : 0); put('tent', x, 3.4, 2.2); put('barrel', x + sgn * -0.2, 1.8, 2.4); put('rack', x, -1.8, 2.4, sgn * Math.PI / 2); put('crate', x - sgn * 0.3, 5.2, 1.6); put('target', x, 6.4, 2.4, -sgn * Math.PI / 2); }
    L.toonify(g); L.mergeDeep(g); L.shade(g); L.outline(g, 0.0022); return g;
  };
  M.on = f => { if (M.ready || M.failed) f(M.ready); else M.listeners.push(f); };
  window.SRModels = M;
})();
