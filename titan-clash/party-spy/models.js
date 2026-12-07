/* Party Spy: the KayKit models (CC0, Kay Lousberg). A costume party: each round picks 24 guests from a bigger
   cast (the same picks on both phones, from the round's seed), and the host wears a gold jacket. Guests share one
   set of moves. Until a round's guests arrive (or if they fail to load) the view keeps its simple people. */
(function () {
  'use strict';
  const { THREE, GLTFLoader, SkeletonUtils } = window.T3, LK = window.Look, PS = window.PS;
  const HOST = 'Driver';
  const CAST = ['Clown', 'Ninja', 'Paladin', 'MonsterCostume', 'Werewolf', 'ActionFigure', 'SpaceRanger', 'Survivalist', 'Superhero', 'Vampire', 'Witch',
    'HelperA', 'HelperB', 'Caveman', 'ProtagonistA', 'ProtagonistB', 'Hiker', 'Tiefling', 'Lorekeeper', 'Cleric', 'PlantWarrior', 'ToySoldier',
    'AvianSwordsman', 'MagicalGirl', 'FarmerA', 'FarmerB', 'Knight', 'Mage', 'Barbarian', 'Ranger', 'Engineer'];
  const SIZE = 0.72; // KayKit people are about 2.4 tall; the party's are about 1.75
  const M = { ready: false, failed: false, chars: {}, waiting: new Map(), listeners: [] };

  const loader = new GLTFLoader(); if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);
  const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const base = (document.currentScript && document.currentScript.src.replace(/[^/]*$/, '')) || '';

  // the guests for a round: the same 24 on both phones, then the host
  M.cast = seed => { const R = PS.rng(seed * 31 + 7), a = CAST.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, PS.GUESTS).concat(HOST); };

  function prep(name, g) {
    const t = g.scene; LK.toonify(t);
    if (name === HOST) { // the host's orange jacket turns gold
      const sm = t.getObjectByProperty('isSkinnedMesh', true), src = sm.material, mat = src.clone();
      mat.map = LK.recolor(src.map, (h, s, l) => s > 0.72 && l > 0.18 && l < 0.6 && (h < 0.1 || h > 0.98) ? [0.125, 0.92, Math.min(0.6, l * 1.25)] : null, 512);
      t.traverse(o => { if (o.isMesh && o.material === src) o.material = mat; });
    }
    LK.mergeSkinned(t); LK.shade(t); LK.outline(t, 0.0024);
    t.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    return t;
  }
  const fetchChar = name => {
    if (!M.chars[name]) M.chars[name] = load(base + 'models/guests/' + name + '.glb').then(g => (M.chars[name] = { tpl: prep(name, g) })).catch(e => { delete M.chars[name]; throw e; });
    return M.chars[name];
  };
  const have = names => names.every(n => M.chars[n] && M.chars[n].tpl);

  M.load = async () => {
    try {
      const [mv, pr] = await Promise.all([load(base + 'models/moves.glb'), load(base + 'models/props.glb'), fetchChar(HOST)]);
      M.clips = {}; for (const c of mv.animations) M.clips[c.name] = c;
      LK.toonify(pr.scene); M.props = {}; for (const c of pr.scene.children) M.props[c.name] = c;
      M.ready = true;
    } catch (e) { console.warn('Party Spy models did not load; using simple people', e); M.failed = true; }
    M.listeners.forEach(f => f(M.ready));
    for (const [seed, fs] of M.waiting) M.want(seed).then(ok => fs.forEach(f => f(ok)));
    M.waiting.clear();
    if (M.ready) { // fetch the rest of the cast quietly, so later rounds start with everyone dressed
      let k = 0; const next = () => { while (k < CAST.length && M.chars[CAST[k]]) k++; if (k < CAST.length) fetchChar(CAST[k++]).catch(() => {}).then(() => setTimeout(next, 30)); };
      setTimeout(next, 1500);
    }
  };
  // resolves true once this round's guests are ready (false if the models failed)
  M.want = seed => {
    if (M.failed) return Promise.resolve(false);
    if (!M.ready) return new Promise(res => { if (!M.waiting.has(seed)) M.waiting.set(seed, []); M.waiting.get(seed).push(res); });
    const names = M.cast(seed); if (have(names)) return Promise.resolve(true);
    return Promise.all(names.map(fetchChar)).then(() => true, e => { console.warn('Party Spy guest did not load', e); return false; });
  };
  M.has = seed => M.ready && have(M.cast(seed));

  // which move plays for each thing the party does, and how fast
  const PLAY = { idle: ['idle', 1], walk: ['walk', 1], talk: ['idle2', 1], dance: ['cheer', 0.85], eat: ['use', 0.8], drink: ['hold', 1], reach: ['reach', 0.9],
    lean: ['bend', 0.55], write: ['write', 1], pose: ['wave', 0.8], cheer: ['cheer', 1] };
  const WALK = ['walk', 'walk2', 'walk3'];

  // a guest: same fields the view uses for its simple people (root, L, ph), plus the mixer
  M.person = (name, i, L) => {
    const C = M.chars[name], body = SkeletonUtils.clone(C.tpl), s = SIZE * (name === HOST ? 1.04 : 0.97 + ((i * 37) % 7) / 100);
    body.scale.setScalar(s);
    const root = new THREE.Group(); root.add(body);
    const mixer = new THREE.AnimationMixer(body), act = {};
    for (const k in M.clips) { const a = mixer.clipAction(M.clips[k]); a.setLoop(THREE.LoopRepeat, Infinity); act[k] = a; }
    const bones = {}; body.traverse(o => { if (o.isBone && /^(hips|spine|head)$/.test(o.name)) bones[o.name] = o; });
    const rest = Object.values(bones).map(b => [b, b.quaternion.clone()]);
    return { root, L, model: true, mixer, act, bones, rest, cur: null, walk: WALK[i % 3], idle: i % 4 === 3 ? 'idle2' : 'idle', last: null, v: 0 };
  };

  // plays the right move; called every frame before the mixer updates
  M.animate = (P, a, t, dt) => {
    let [k, ts] = PLAY[a.anim] || PLAY.idle;
    if (a.anim === 'walk') k = P.walk; else if (a.anim === 'idle') k = P.idle;
    // walk speed follows how far the guest really moved
    if (P.last) { const d = Math.hypot(a.x - P.last.x, a.z - P.last.z) / Math.max(dt, 1e-3); P.v += (Math.min(d, 3) - P.v) * Math.min(1, dt * 8); }
    P.last = { x: a.x, z: a.z };
    if (a.anim === 'walk') ts = Math.max(0.6, Math.min(1.6, P.v / 1.25));
    if (a.anim === 'dance') ts *= 0.85 + (P.ph % 1) * 0.3;
    const next = P.act[k];
    if (P.cur !== next) {
      next.reset(); next.time = (P.ph * 0.37) % next.getClip().duration; next.play();
      if (P.cur) next.crossFadeFrom(P.cur, 0.25, false);
      P.cur = next;
    }
    next.timeScale = ts;
    for (const [b, q] of P.rest) b.quaternion.copy(q); // so the extras below never add up
    P.mixer.update(dt);
    // small extras on top of the moves: talkers nod and look about, dancers sway
    const B = P.bones, w = t * 2 + P.ph;
    if (a.anim === 'talk' && B.head) { B.head.rotation.y += Math.sin(w * 0.7) * 0.35; B.head.rotation.x += Math.sin(w * 1.9) * 0.08; }
    if (a.anim === 'dance' && B.hips) { B.hips.rotation.y += Math.sin(t * 3.6 + P.ph) * 0.35; if (B.spine) B.spine.rotation.z += Math.sin(t * 3.6 + P.ph) * 0.12; }
  };

  M.on = f => { if (M.ready || M.failed) f(M.ready); else M.listeners.push(f); };
  window.PSModels = M;
})();
