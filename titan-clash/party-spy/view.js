/* Party Spy: the 3D party, drawn with three.js. Knows nothing about the rules; it draws what it is given. */
(function () {
  'use strict';
  const { THREE } = window.T3, PS = window.PS, LK = window.Look, PM = window.PSModels;
  const MICO = { gift: 'gift', mic: 'mic', cake: 'cake', list: 'book', dj: 'phones', host: 'key' };
  const V3 = THREE.Vector3;

  /* ---------- small helpers ---------- */
  const mats = new Map();
  function mat(hex, o) { const k = hex + (o ? JSON.stringify(o) : ''); let m = mats.get(k); if (!m) { m = LK.Toon({ color: hex, ...(o || {}) }); mats.set(k, m); } return m; }
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), sph: new THREE.SphereGeometry(0.5, 14, 10),
    limb: new THREE.CylinderGeometry(0.055, 0.045, 1, 8).translate(0, -0.5, 0), arm: new THREE.CylinderGeometry(0.05, 0.04, 1, 8).translate(0, -0.5, 0),
    torso: new THREE.CylinderGeometry(0.17, 0.15, 0.56, 10), skirt: new THREE.CylinderGeometry(0.17, 0.33, 0.8, 14, 1, true), head: new THREE.SphereGeometry(0.125, 14, 12),
    hand: new THREE.SphereGeometry(0.045, 8, 6), shoe: new THREE.BoxGeometry(0.1, 0.07, 0.2), cone: new THREE.ConeGeometry(0.5, 1, 14)
  };
  function mesh(geo, m, x, y, z, sx = 1, sy = 1, sz = 1, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (parent) parent.add(o); return o; }
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  const blobTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  const glowTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  function textSprite(txt, bg, fg = '#fff', size = 0.42) {
    const t = canvasTex(128, 128, (g) => { g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.fillStyle = fg; g.font = 'bold 72px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70); });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(size, size, 1); s.renderOrder = 10; return s;
  }

  /* ---------- guest looks (the same on both phones: made from the round's seed) ---------- */
  const SKINS = [0x8d5524, 0xa86b3c, 0xc68642, 0xd99e6a, 0xe0ac69, 0xf1c27d, 0x6b4226, 0xb87a4b];
  const HAIRS = [0x1b1210, 0x2b1d14, 0x3a2516, 0x0e0e10, 0x5a3a22, 0x8a8a8a, 0x241a12];
  const BRIGHT = [0xd7263d, 0xf46036, 0xffb400, 0x2e9df7, 0x1b998b, 0x8e44ad, 0xe84393, 0x00a878, 0xff7a5a, 0x3d5af1, 0xc0392b, 0xf9c80e, 0x6c5ce7, 0x16a085, 0xd35400];
  const DARK = [0x1f2a44, 0x2d3436, 0x3b2f2f, 0x223322, 0x4a3b5c, 0x111111, 0x5b4636, 0x30475e, 0xe8e2d4];
  function looks(seed, n) {
    const R = PS.rng(seed * 7 + 13), pick = a => a[(R() * a.length) | 0], out = [];
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let L, key, tries = 0;
      do {
        const dress = R() < 0.42;
        L = { skin: pick(SKINS), hair: pick(HAIRS), top: pick(BRIGHT), low: dress ? pick(BRIGHT) : pick(DARK), dress, hairStyle: dress ? pick(['long', 'bun', 'bun', 'long', 'short']) : pick(['short', 'short', 'cap', 'bald', 'turban', 'curly']),
          h: 0.92 + R() * 0.16, w: 0.9 + R() * 0.22, scarf: R() < 0.35 ? pick(BRIGHT) : 0, jacket: !dress && R() < 0.3 ? pick(DARK) : 0, glasses: R() < 0.18 };
        if (L.hairStyle === 'turban') L.turban = pick(BRIGHT);
        key = L.top + '-' + L.low + '-' + L.hairStyle;
      } while (used.has(key) && ++tries < 20);
      used.add(key); out.push(L);
    }
    // the host is easy to spot: gold and white, with a sash
    out[n - 1] = { skin: SKINS[3], hair: HAIRS[0], top: 0xf3e5c0, low: 0xf3e5c0, dress: false, hairStyle: 'turban', turban: 0xd4a017, h: 1.04, w: 1.05, scarf: 0xd4a017, jacket: 0, glasses: false, host: true };
    return out;
  }
  function makePerson(L) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const skin = mat(L.skin), top = mat(L.jacket || L.top), low = mat(L.low), shoeM = mat(0x161616);
    const P = { root, body, L };
    const hip = 0.86;
    // legs
    P.legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(0.085 * s, hip, 0); body.add(g); mesh(G.limb, low, 0, 0, 0, 1.25, 0.84, 1.25, g); mesh(G.shoe, shoeM, 0, -0.84, 0.04, 1, 1, 1, g); return g; });
    if (L.dress) { P.skirt = mesh(G.skirt, mat(L.low, { side: THREE.DoubleSide }), 0, hip - 0.36, 0, 1, 1, 1, body); }
    // torso and shoulders
    P.chest = new THREE.Group(); P.chest.position.set(0, hip, 0); body.add(P.chest);
    mesh(G.torso, top, 0, 0.3, 0, L.w, 1, 0.8, P.chest);
    if (L.jacket) mesh(G.torso, mat(L.top), 0, 0.31, 0.03, L.w * 0.55, 0.98, 0.78, P.chest);
    if (L.scarf) { const sc = mesh(G.box, mat(L.scarf), 0.02, 0.33, 0, 0.07, 0.62, 0.3, P.chest); sc.rotation.z = 0.55; if (L.host) { sc.scale.set(0.09, 0.66, 0.31); } }
    P.arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(0.2 * s * L.w, 0.53, 0); P.chest.add(g); mesh(G.arm, L.dress ? skin : top, 0, 0, 0, 1.2, 0.6, 1.2, g); mesh(G.hand, skin, 0, -0.62, 0, 1, 1, 1, g); return g; });
    // head and hair
    P.head = new THREE.Group(); P.head.position.set(0, 0.72, 0); P.chest.add(P.head);
    mesh(G.cyl, skin, 0, -0.08, 0, 0.09, 0.08, 0.09, P.head);
    mesh(G.head, skin, 0, 0.07, 0, 1, 1.08, 1, P.head);
    const hm = mat(L.hair);
    if (L.hairStyle === 'short' || L.hairStyle === 'curly') mesh(G.sph, hm, 0, 0.12, -0.015, 0.265 * (L.hairStyle === 'curly' ? 1.12 : 1), 0.2, 0.265, P.head);
    if (L.hairStyle === 'long') { mesh(G.sph, hm, 0, 0.12, -0.02, 0.27, 0.22, 0.27, P.head); mesh(G.box, hm, 0, -0.05, -0.08, 0.24, 0.34, 0.08, P.head); }
    if (L.hairStyle === 'bun') { mesh(G.sph, hm, 0, 0.12, -0.02, 0.265, 0.2, 0.265, P.head); mesh(G.sph, hm, 0, 0.12, -0.15, 0.13, 0.13, 0.13, P.head); }
    if (L.hairStyle === 'cap') { mesh(G.cyl, mat(L.top), 0, 0.17, 0, 0.26, 0.1, 0.26, P.head); mesh(G.box, mat(L.top), 0, 0.13, 0.12, 0.2, 0.02, 0.14, P.head); }
    if (L.hairStyle === 'turban') { mesh(G.sph, mat(L.turban), 0, 0.15, -0.01, 0.29, 0.22, 0.29, P.head); }
    if (L.glasses) mesh(G.box, mat(0x111111), 0, 0.09, 0.115, 0.2, 0.035, 0.02, P.head);
    // nose so you can see which way someone faces
    mesh(G.sph, skin, 0, 0.06, 0.12, 0.035, 0.04, 0.04, P.head);
    body.scale.setScalar(L.h);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.material.opacity = LK.gfx() === 'low' ? 1 : 0.55; root.add(blob);
    LK.finish(root, { w: 0.0026 });
    return P;
  }
  // procedural poses: everyone gets a phase so they don't move in step
  function pose(P, anim, t, ph, spd) {
    const s = Math.sin, c = Math.cos, w = t * 2 + ph;
    let lh = [0, 0], la = [0.05, 0.05], az = [0.08, 0.08], bob = 0, lean = 0, hy = 0, hx = 0, twist = 0;
    switch (anim) {
      case 'walk': { const f = t * 7.5 * spd + ph; lh = [s(f) * 0.55, -s(f) * 0.55]; la = [-s(f) * 0.5, s(f) * 0.5]; bob = Math.abs(c(f)) * 0.04; lean = 0.05; break; }
      case 'talk': la = [0.15 + s(w * 1.3) * 0.25, 0.1 + Math.max(0, s(w * 0.9 + 1)) * 0.6]; az = [0.1, 0.18]; hy = s(w * 0.7) * 0.25; hx = s(w * 1.7) * 0.06; break;
      case 'dance': { const b = t * 7.3 + ph * 0.3; bob = Math.abs(s(b)) * 0.07; la = [1.2 + s(b) * 0.9, 1.2 - s(b) * 0.9]; az = [0.6 + s(b * 0.5) * 0.3, 0.6 - s(b * 0.5) * 0.3]; lh = [s(b) * 0.25, -s(b) * 0.25]; twist = s(b * 0.5) * 0.5; hx = s(b) * 0.1; break; }
      case 'eat': la = [0.3, 0.9 + Math.max(0, s(w * 1.6)) * 1.3]; az = [0.1, 0.05]; hx = 0.12; break;
      case 'drink': la = [0.2, 1.2 + Math.max(0, s(w * 0.9)) * 0.9]; az = [0.1, 0.05]; hx = -0.05 - Math.max(0, s(w * 0.9)) * 0.2; break;
      case 'reach': la = [0.25, 1.1 + s(w * 2.2) * 0.25]; az = [0.1, 0.05]; lean = 0.18; hx = 0.25; break;
      case 'lean': la = [0.9, 0.9]; lean = 0.32; hx = 0.25; break;
      case 'write': la = [0.15, 0.85 + s(w * 6) * 0.08]; az = [0.1, -0.15 + s(w * 3) * 0.1]; lean = 0.25; hx = 0.4; break;
      case 'pose': la = [0.1, 2.6]; az = [0.1, 0.2 + s(w * 2) * 0.1]; hy = 0.1; break;
      case 'cheer': { const b = t * 9 + ph; la = [2.5 + s(b) * 0.3, 2.5 - s(b) * 0.3]; az = [0.4 + s(b * 2) * 0.15, 0.4 - s(b * 2) * 0.15]; bob = Math.max(0, s(b * 0.5)) * 0.05; break; }
      default: la = [0.06 + s(w * 0.5) * 0.03, 0.06 + s(w * 0.5 + 1) * 0.03]; hy = s(w * 0.23) * 0.35; hx = s(w * 0.31) * 0.05; bob = s(w) * 0.004;
    }
    P.legs[0].rotation.x = lh[0]; P.legs[1].rotation.x = lh[1];
    P.arms[0].rotation.x = -la[0]; P.arms[1].rotation.x = -la[1]; P.arms[0].rotation.z = -az[0]; P.arms[1].rotation.z = az[1];
    P.chest.rotation.x = lean; P.chest.rotation.y = twist; P.head.rotation.y = hy; P.head.rotation.x = hx;
    P.body.position.y = bob;
  }

  /* ---------- the venue ---------- */
  // PR: the KayKit venue pieces once they have loaded (tables, food, plants...), or nothing for the simple shapes
  function buildVenue(world, PR) {
    const scene = new THREE.Group(); world.add(scene);
    const HX = PS.HX, HZ = PS.HZ, V = { group: scene, lights: [], tiles: null, spin: [] };
    const deco = new THREE.Group(); scene.add(deco);
    const put = (k, x, y, z, s, ry = 0) => { const o = PR[k].clone(); o.position.set(x, y, z); if (Array.isArray(s)) o.scale.set(...s); else o.scale.setScalar(s); o.rotation.y = ry; deco.add(o); return o; };
    // floor: warm wood boards
    const floorTex = canvasTex(512, 512, (g, w) => { for (let i = 0; i < 16; i++) { const l = 52 + ((i * 37) % 9) * 2; g.fillStyle = `hsl(28,38%,${l - 14}%)`; g.fillRect(0, i * 32, w, 32); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, i * 32, w, 2); for (let k = 0; k < 3; k++) { g.fillRect(((i * 131 + k * 197) % 512), i * 32, 2, 32); } } });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2), LK.Toon({ map: floorTex })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), LK.Toon({ color: 0x2a1838 })); out.rotation.x = -Math.PI / 2; out.position.y = -0.03; out.receiveShadow = true; scene.add(out);
    // carpet runner from the entrance
    const run = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.5), mat(0x8e1b2c)); run.rotation.x = -Math.PI / 2; run.position.set(0, 0.006, 7.8); scene.add(run);
    // walls (back and sides), low so the camera can see in
    const wallM = mat(0xf2e6d8), trim = mat(0xb8860b);
    mesh(G.box, wallM, 0, 1.6, -HZ - 0.15, HX * 2 + 0.6, 3.2, 0.3, scene);
    mesh(G.box, wallM, -HX - 0.15, 0.6, 0, 0.3, 1.2, HZ * 2, scene); mesh(G.box, wallM, HX + 0.15, 0.6, 0, 0.3, 1.2, HZ * 2, scene);
    mesh(G.box, trim, 0, 3.2, -HZ, HX * 2 + 0.6, 0.12, 0.34, scene);
    // drapes on the back wall
    for (let x = -HX + 1; x < HX; x += 2.4) { const d = mesh(G.cyl, mat(x % 4.8 < 2.4 ? 0xa4133c : 0xffd166), x, 1.7, -HZ + 0.05, 0.9, 2.9, 0.18, scene); d.material = d.material; }
    // dance floor: tiles that light up with the music
    const tg = new THREE.PlaneGeometry(0.78, 0.78); tg.rotateX(-Math.PI / 2);
    const tiles = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = PS.DANCE.x + i * 0.8, z = PS.DANCE.z + j * 0.8; if (Math.hypot(x - PS.DANCE.x, z - PS.DANCE.z) < PS.DANCE.r + 0.2) tiles.push([x, z]); }
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff }), tiles.length); const m4 = new THREE.Matrix4();
    tiles.forEach((p, k) => { m4.makeTranslation(p[0], 0.01, p[1]); tm.setMatrixAt(k, m4); tm.setColorAt(k, new THREE.Color(0x222222)); });
    scene.add(tm); V.tiles = { mesh: tm, pos: tiles };
    // everything people walk around
    const OB = PS.OBST;
    const addTable = (x, z) => { mesh(G.cyl, mat(0xfdf6ec), x, 0.38, z, 1.8, 0.76, 1.8, scene); mesh(G.cyl, mat(0xc9184a), x, 0.77, z, 0.5, 0.02, 0.5, scene); const v = mesh(G.cyl, mat(0x2a9d8f), x, 0.9, z, 0.12, 0.25, 0.12, scene); mesh(G.sph, mat(0xff006e), x, 1.08, z, 0.22, 0.18, 0.22, scene); return v; };
    let ti = 0;
    for (const o of OB) {
      if (o.k === 'table') { if (PR) { put('table', o.c[0], 0, o.c[1], 0.62, ti * 1.3); if (ti < 2) put('rug', o.c[0], 0.004, o.c[1], [1.25, 1, 1.25], ti * 0.4); ti++; } else addTable(o.c[0], o.c[1]); }
      if (o.k === 'plant') {
        if (!PR) { mesh(G.cyl, mat(0x7f5539), o.c[0], 0.25, o.c[1], 0.6, 0.5, 0.6, scene); mesh(G.sph, mat(0x2d6a4f), o.c[0], 0.95, o.c[1], 1.1, 1.3, 1.1, scene); }
        else put((o.c[0] < 0) === (o.c[1] < 0) ? 'cactusA' : 'cactusB', o.c[0], 0, o.c[1], 1.4, o.c[0] + o.c[1]);
      }
    }
    // stage with a mic stand
    mesh(G.box, mat(0x3c1642), 0, 0.25, -8.9, 9.2, 0.5, 2.2, scene); mesh(G.box, trim, 0, 0.5, -7.8, 9.2, 0.04, 0.05, scene);
    mesh(G.cyl, mat(0x222222), 0, 1.05, -7.95, 0.03, 1.1, 0.03, scene); mesh(G.sph, mat(0x333333), 0, 1.62, -7.95, 0.09, 0.12, 0.09, scene);
    const banner = canvasTex(1024, 160, (g, w, h) => { g.fillStyle = '#7b2cbf'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd166'; g.font = 'bold 92px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✦ Happy Celebrations ✦', w / 2, h / 2 + 6); });
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.25), new THREE.MeshBasicMaterial({ map: banner })); bn.position.set(0, 2.6, -HZ + 0.12); scene.add(bn);
    // DJ booth
    mesh(G.box, mat(0x111827), 8, 0.55, -9.1, 2.8, 1.1, 1.8, scene); mesh(G.box, mat(0x0ea5e9, { emissive: 0x0ea5e9, emissiveIntensity: 0.6 }), 8, 0.6, -8.19, 2.7, 0.08, 0.02, scene);
    for (const x of [7.4, 8.6]) { const d = mesh(G.cyl, mat(0x444444), x, 1.12, -8.9, 0.5, 0.04, 0.5, scene); d.userData.keep = true; V.spin.push(d); }
    for (const x of [6.5, 9.5]) { mesh(G.box, mat(0x0b0b0b), x, 0.9, -9.6, 0.6, 1.8, 0.5, scene); mesh(G.cyl, mat(0x333333), x, 1.1, -9.34, 0.35, 0.02, 0.35, scene).rotation.x = Math.PI / 2; }
    // photo corner: a flower arch
    for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI, x = -10 + Math.cos(a) * 1.6, y = Math.sin(a) * 2.2; mesh(G.sph, mat([0xff70a6, 0xffd670, 0xffffff, 0xe9ff70][k % 4]), x, y + 0.1, -9.4, 0.45, 0.45, 0.45, scene); }
    mesh(G.box, mat(0xfde2e4), -10, 1.1, -9.6, 3.6, 2.2, 0.1, scene);
    // buffet
    if (PR) {
      for (const z of [-4.6, -2, 0.6]) put('counter', -14, 0, z, [0.86, 0.9, 0.86], Math.PI / 2);
      const food = ['dinner', 'burger', 'stew', 'plate', 'dinner', 'burger', 'pot', 'stew'];
      food.forEach((k, i) => put(k, -13.85, 0.9, -5.6 + i * 1.03, k === 'pot' ? 0.6 : 0.45, i * 0.9));
    } else {
      mesh(G.box, mat(0xffffff), -14, 0.45, -2, 1.9, 0.9, 8.4, scene); mesh(G.box, mat(0xb8860b), -13.04, 0.62, -2, 0.03, 0.18, 8.4, scene);
      for (let z = -5.5; z <= 1.5; z += 1) { mesh(G.cyl, mat(0xc0c0c0), -14, 0.98, z, 0.6, 0.16, 0.6, scene); mesh(G.sph, mat([0xe76f51, 0xf4a261, 0x9c6644, 0x2a9d8f][(z + 6) % 4 | 0]), -14, 1.05, z, 0.45, 0.16, 0.45, scene); }
    }
    // gift table with boxes
    const gh = PR ? 0.95 : 0.84;
    if (PR) for (const z of [-1.5, 1.5]) put('desk', 14, 0, z, 0.95, Math.PI / 2);
    else mesh(G.box, mat(0xfff1e6), 14, 0.42, 0, 1.9, 0.84, 6.2, scene);
    for (let k = 0; k < 11; k++) { const z = -2.6 + k * 0.52, s = 0.28 + ((k * 7) % 5) * 0.05; mesh(G.box, mat(BRIGHT[(k * 5) % BRIGHT.length]), 14 + ((k % 3) - 1) * 0.35, gh + s / 2, z, s, s, s, scene); mesh(G.box, mat(0xffd700), 14 + ((k % 3) - 1) * 0.35, gh + s / 2, z, s + 0.01, s + 0.01, 0.04, scene); }
    // bar
    mesh(G.box, mat(0x5e3023), 9.6, 0.55, 6.2, 4, 1.1, 1.2, scene); mesh(G.box, mat(0x2b2d42), 9.6, 1.12, 6.2, 4.1, 0.06, 1.3, scene);
    if (PR) {
      ['jarA', 'jarB', 'ketchup', 'jarC', 'jarD', 'mustard', 'jarA'].forEach((k, i) => put(k, 8 + i * 0.52, 1.15, 6.35 - (i % 2) * 0.25, 0.4));
      for (const x of [8.6, 10.6]) put('shelf', x, 0, 9.7, 0.9, Math.PI);
    } else {
      mesh(G.box, mat(0x3d2b1f), 9.6, 1.1, 9.6, 4, 2.2, 0.6, scene);
      for (let k = 0; k < 9; k++) mesh(G.cyl, mat([0x2a9d8f, 0xe9c46a, 0x6a040f][k % 3], { transparent: true, opacity: 0.85 }), 8 + k * 0.4, 1.45 + (k % 2) * 0.2, 9.4, 0.12, 0.4, 0.12, scene);
    }
    // cake on a round table
    mesh(G.cyl, mat(0xffffff), -8, 0.4, 6, 1.5, 0.8, 1.5, scene);
    [[0.95, 0.3], [0.7, 0.28], [0.45, 0.26]].reduce((y, [r, h]) => { mesh(G.cyl, mat(0xfff0f3), -8, y + h / 2, 6, r, h, r, scene); mesh(G.cyl, mat(0xff8fab), -8, y + h - 0.02, 6, r + 0.02, 0.04, r + 0.02, scene); return y + h; }, 0.8);
    V.topper = mesh(G.sph, mat(0xffd700, { emissive: 0x6b4f00 }), -8, 1.75, 6, 0.16, 0.16, 0.16, scene);
    // entrance desk with the guest book
    mesh(G.box, mat(0x6f4518), 0, 0.5, 8.2, 3.6, 1, 0.8, scene); mesh(G.box, mat(0xffffff), 0.2, 1.02, 8.1, 0.5, 0.04, 0.36, scene);
    if (PR) { put('books', -1.2, 1, 8.3, 0.5, 0.2); put('lampTable', 1.35, 1, 8.35, 0.55); put('frameStand', -0.55, 1, 8.4, 0.45, 0.15); }
    // entrance arch
    for (const x of [-1.9, 1.9]) mesh(G.cyl, mat(0xffd166), x, 1.4, 9.6, 0.18, 2.8, 0.18, scene);
    mesh(G.box, mat(0xffd166), 0, 2.85, 9.6, 4, 0.2, 0.2, scene);
    // fairy lights strung across the room
    const bulbs = []; for (let s = 0; s < 6; s++) { const z = -8 + s * 3.2; for (let k = 0; k <= 30; k++) { const x = -HX + k * HX * 2 / 30, y = 4.6 - Math.abs(Math.sin(k / 30 * Math.PI * 3)) * 0.5; bulbs.push([x, y, z]); } }
    V.bulbs = LK.points(bulbs, { map: glowTex, color: 0xffe2a0, size: 0.5 }); scene.add(V.bulbs);
    // coloured party lights over the dance floor
    for (let k = 0; k < 4; k++) { const L = new THREE.PointLight([0xff006e, 0x3a86ff, 0xffbe0b, 0x8338ec][k], 6, 7, 1.6); L.position.set(PS.DANCE.x + (k % 2 ? 2 : -2), 3.2, PS.DANCE.z + (k < 2 ? 2 : -2)); scene.add(L); V.lights.push(L); }
    if (PR) { LK.mergeDeep(deco); }
    LK.finish(scene, { w: 0.0018 });
    return V;
  }

  /* ---------- the view ---------- */
  function create(canvas) {
    const renderer = LK.renderer(canvas, { exposure: 1.05 });
    const scene = new THREE.Scene(); LK.sky(scene, [['#140a24'], ['#2b1240', 0.6], ['#5a2350']], { fog: 0x24112f, near: 40, far: 75 });
    LK.lights(scene, { sky: 0xffeedd, ground: 0x4a3050, hemi: 1.3, sun: 0xffe4c4, power: 2.0, pos: [-7, 16, 9], box: 17, shadow: 0.5 });
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 140);
    let venue = buildVenue(scene);
    const V = { renderer, scene, camera, venue, people: [], cam: { x: 0, z: 1, h: 17, tx: 0, tz: 1, th: 17 }, hMin: 7, hMax: 26, marks: new Map(), fx: [], attract: true, rig: LK.rig(camera), perf: LK.watch(renderer, scene) };
    const camGP = new V3(), camGL = new V3(), camOP = new V3(), camOL = new V3();

    // floor markers: missions, the spy's ring, the gaze, alerts, the tap target
    const ringGeo = new THREE.RingGeometry(0.34, 0.42, 32); ringGeo.rotateX(-Math.PI / 2);
    V.spyRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, depthWrite: false })); V.spyRing.visible = false; scene.add(V.spyRing);
    V.target = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })); V.target.visible = false; scene.add(V.target);
    const gazeTex = canvasTex(256, 256, (g, w) => { const r = g.createRadialGradient(128, 128, 60, 128, 128, 127); r.addColorStop(0, 'rgba(255,60,60,0)'); r.addColorStop(0.82, 'rgba(255,60,60,.10)'); r.addColorStop(0.95, 'rgba(255,60,60,.55)'); r.addColorStop(1, 'rgba(255,60,60,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
    V.gaze = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: gazeTex, transparent: true, depthWrite: false })); V.gaze.rotation.x = -Math.PI / 2; V.gaze.position.y = 0.02; V.gaze.visible = false; scene.add(V.gaze);
    V.missionIcons = PS.MISSIONS.map(m => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: LK.iconTex(MICO[m.k], { bg: '#2b1240', rim: '#ffd166' }), transparent: true, depthWrite: false })); s.scale.set(0.95, 0.95, 1); s.visible = false; scene.add(s);
      const p = m.k === 'host' ? null : PS.SPOTS[m.act].reduce((a, q) => ({ x: a.x + q.x / PS.SPOTS[m.act].length, z: a.z + q.z / PS.SPOTS[m.act].length }), { x: 0, z: 0 });
      if (p) { const o = PS.OBST.find(o => o.k === { gifts: 'gifts', stage: 'stage', cake: 'cake', sign: 'desk', dj: 'dj' }[m.act]); const c = o.r ? { x: (o.r[0] + o.r[1]) / 2, z: (o.r[2] + o.r[3]) / 2 } : { x: o.c[0], z: o.c[1] }; s.position.set(c.x, 2.9, c.z); }
      return { m, s };
    });
    V.progress = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(0.8, 0.8, 1); s.renderOrder = 11; s.visible = false; scene.add(s); return { c, t, s, v: -1 }; })();

    // the guests: KayKit costumes when this round's have loaded, simple people until then
    const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: LK.gfx() === 'low' ? 1 : 0.5 }), blobG = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
    function people(seed) {
      for (const p of V.people) { scene.remove(p.root); p.root.traverse(o => { if (o.userData.merged) o.geometry.dispose(); }); if (p.mixer) p.mixer.stopAllAction(); }
      const L = looks(seed, PS.GUESTS + 1), dressed = !!(PM && PM.has(seed)), cast = dressed ? PM.cast(seed) : null;
      V.people = L.map((l, i) => {
        let P; if (dressed) { P = PM.person(cast[i], i, l); const b = new THREE.Mesh(blobG, blobM); b.position.y = 0.012; P.root.add(b); } else P = makePerson(l);
        P.ph = (i * 2.399) % 6.28; scene.add(P.root); return P;
      });
      V.dressed = dressed;
      for (const [i, s] of V.marks) if (V.people[i]) V.people[i].root.add(s); // keep the watcher's marks on the new bodies
    }
    V.setup = (seed) => {
      for (const [, s] of V.marks) s.parent && s.parent.remove(s); V.marks.clear();
      V.seed = seed; people(seed);
      if (PM && !V.dressed) PM.want(seed).then(ok => { if (ok && V.seed === seed && !V.dressed) people(seed); });
    };
    // the venue gets its KayKit pieces once they arrive
    if (PM) PM.on(ok => { if (!ok) return; scene.remove(venue.group); venue.group.traverse(o => { if (o.isMesh && o.userData.merged) o.geometry.dispose(); }); venue = V.venue = buildVenue(scene, PM.props); });
    V.resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); V.hMax = camera.aspect < 1 ? 30 : 24; };
    V.place = () => { const c = V.cam; c.x += (c.tx - c.x) * 0.18; c.z += (c.tz - c.z) * 0.18; c.h += (c.th - c.h) * 0.18; camGP.set(c.x, c.h, c.z + c.h * 0.62); camGL.set(c.x, 0, c.z);
      const a = performance.now() / 1000 * 0.045, f = Math.max(1, Math.min(1.6, 1.1 / camera.aspect)); camOP.set(Math.sin(a) * 15 * f, 9.5 * f, Math.cos(a) * 12.5 * f); camOL.set(0, 0.6, -0.5);
      V.rig.on = V.attract; V.rig.apply(V.dt || 0.016, camGP, camGL, camOP, camOL); };
    V.clampCam = () => { const c = V.cam; c.th = Math.max(V.hMin, Math.min(V.hMax, c.th)); c.tx = Math.max(-PS.HX + 2, Math.min(PS.HX - 2, c.tx)); c.tz = Math.max(-PS.HZ + 1, Math.min(PS.HZ - 1, c.tz)); };
    V.pan = (dx, dy) => { const k = V.cam.th / Math.max(300, canvas.clientHeight) * 1.25; V.cam.tx -= dx * k; V.cam.tz -= dy * k * 1.2; V.clampCam(); };
    V.zoom = (f) => { V.cam.th /= f; V.clampCam(); };
    V.focus = (x, z, h) => { V.cam.tx = x; V.cam.tz = z; if (h) V.cam.th = h; V.clampCam(); };
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new V3(0, 1, 0), 0), ndc = new THREE.Vector2();
    V.ground = (sx, sy) => { const r = canvas.getBoundingClientRect(); ndc.set((sx - r.left) / r.width * 2 - 1, -((sy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); const p = new V3(); return ray.ray.intersectPlane(plane, p) ? { x: p.x, z: p.z } : null; };
    // which guest is under a finger: the closest projected body within reach
    V.pick = (sx, sy) => {
      const r = canvas.getBoundingClientRect(), v = new V3(); let best = -1, bd = Math.max(30, 1100 / V.cam.h);
      V.people.forEach((P, i) => { for (const y of [0.5, 1.1, 1.6]) { v.set(P.root.position.x, y, P.root.position.z).project(camera); const x = (v.x + 1) / 2 * r.width + r.left, yy = (1 - v.y) / 2 * r.height + r.top, d = Math.hypot(x - sx, yy - sy); if (d < bd) { bd = d; best = i; } } });
      return best;
    };
    // what the watcher can see: the centre and rough radius of the ground in view
    V.eye = () => { const c = canvas.getBoundingClientRect(), a = V.ground(c.left + c.width * 0.5, c.top + c.height * 0.5) || { x: V.cam.x, z: V.cam.z }; const b = V.ground(c.left, c.top + c.height * 0.5), d = V.ground(c.left + c.width * 0.5, c.top + c.height * 0.15);
      const rx = b ? Math.hypot(b.x - a.x, b.z - a.z) : 6, rz = d ? Math.hypot(d.x - a.x, d.z - a.z) : 6; return { x: a.x, z: a.z, r: Math.min(rx, rz, 12) }; };
    V.mark = (i, kind) => {
      const old = V.marks.get(i); if (old) { old.parent && old.parent.remove(old); V.marks.delete(i); }
      if (!kind) return; const s = kind === 'sus' ? textSprite('?', '#e63946') : kind === 'ok' ? textSprite('✓', '#2a9d8f') : textSprite('!', '#f77f00');
      s.position.set(0, 2.15, 0); V.people[i].root.add(s); V.marks.set(i, s);
    };
    V.alert = (x, z) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, depthWrite: false })); m.position.set(x, 0.03, z); scene.add(m); V.fx.push({ m, t: 0, k: 'alert' }); };
    V.tapAt = (x, z) => { V.target.position.set(x, 0.02, z); V.target.visible = true; V.target.userData.t = 0; };
    V.confetti = (x, z) => { for (let k = 0; k < 40; k++) { const m = new THREE.Mesh(G.box, mat(BRIGHT[k % BRIGHT.length])); m.scale.set(0.08, 0.02, 0.12); m.position.set(x, 2.5, z); scene.add(m); V.fx.push({ m, t: 0, k: 'conf', v: new V3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4), r: Math.random() * 10 }); } };

    /* opts: {mine: spy id on the spy's phone or -1, eye: gaze to show or null, done: {k: true}, prog: {k: secs}, role, alerts: [{k}], hideIcons, highlight} */
    V.draw = (agents, now, dt, opts = {}) => {
      const t = now / 1000; V.dt = dt; V.perf(dt);
      agents.forEach((a, i) => { const P = V.people[i]; if (!P) return; P.root.position.set(a.x, 0, a.z); P.root.rotation.y = a.yaw; if (P.model) PM.animate(P, a, t, dt); else pose(P, a.anim, t, P.ph, P.L.h > 1 ? 0.95 : 1.05); });
      const me = opts.mine >= 0 ? agents[opts.mine] : null;
      V.spyRing.visible = !!me; if (me) { V.spyRing.position.set(me.x, 0.02, me.z); V.spyRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06); }
      if (V.target.visible) { V.target.userData.t += dt; V.target.material.opacity = Math.max(0, 0.9 - V.target.userData.t * 0.6); if (V.target.userData.t > 1.5) V.target.visible = false; }
      V.gaze.visible = !!(opts.eye && opts.eye.r > 0); if (V.gaze.visible) { V.gaze.position.x += (opts.eye.x - V.gaze.position.x) * 0.15; V.gaze.position.z += (opts.eye.z - V.gaze.position.z) * 0.15; const s = V.gaze.scale.x + (opts.eye.r - V.gaze.scale.x) * 0.15; V.gaze.scale.set(s, s, 1); }
      // mission icons: the spy sees the jobs left; the watcher sees where things have gone wrong
      const host = agents[PS.GUESTS];
      for (const { m, s } of V.missionIcons) {
        const done = opts.done && opts.done[m.k], alerted = opts.alerted && opts.alerted[m.k];
        if (m.k === 'host' && host) s.position.set(host.x, 2.75, host.z);
        s.visible = opts.role === 'spy' ? !done : !!alerted;
        s.material.opacity = opts.role === 'spy' ? 0.92 : 0.95; s.position.y = (m.k === 'host' ? 2.75 : 2.9) + Math.sin(t * 2 + m.k.length) * 0.08;
        s.material.color.setHex(opts.role !== 'spy' && alerted ? 0xff8080 : 0xffffff);
      }
      // the spy's progress ring over their head
      const pk = opts.prog ? Object.keys(opts.prog).find(k => opts.prog[k] > 0) : null, pv = pk ? Math.min(1, opts.prog[pk] / PS.MTIME) : 0;
      V.progress.s.visible = !!(me && pv > 0);
      if (V.progress.s.visible) { V.progress.s.position.set(me.x, 2.35, me.z); const q = Math.round(pv * 40); if (q !== V.progress.v) { V.progress.v = q; const g = V.progress.c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); g.strokeStyle = '#22d3ee'; g.beginPath(); g.arc(64, 64, 50, -Math.PI / 2, -Math.PI / 2 + pv * Math.PI * 2); g.stroke(); LK.paint(g, MICO[pk], 36, 36, 56); V.progress.t.needsUpdate = true; } }
      // party lights and the dance floor, on the beat
      const beat = t * 2.0;
      venue.lights.forEach((L, k) => { L.intensity = 4 + Math.max(0, Math.sin(beat * Math.PI + k * 1.6)) * 8; });
      const tm = venue.tiles.mesh, col = new THREE.Color(), bi = Math.floor(beat);
      venue.tiles.pos.forEach((p, k) => { const on = ((Math.floor(p[0] / 0.8 + 10) * 3 + Math.floor(p[1] / 0.8 + 10) * 5 + bi) % 4) === 0; col.setHSL(((k * 0.07 + bi * 0.13) % 1), 0.9, on ? 0.55 : 0.12); tm.setColorAt(k, col); });
      tm.instanceColor.needsUpdate = true;
      venue.spin.forEach(d => d.rotation.y += dt * 4);
      // short effects
      for (let k = V.fx.length - 1; k >= 0; k--) { const f = V.fx[k]; f.t += dt;
        if (f.k === 'alert') { const s = 1 + f.t * 2.2; f.m.scale.set(s, 1, s); f.m.material.opacity = Math.max(0, 1 - f.t / 2.2); if (f.t > 2.2) { scene.remove(f.m); V.fx.splice(k, 1); } }
        else { f.v.y -= 6 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.r * dt; f.m.rotation.z += f.r * dt * 0.7; if (f.m.position.y < 0.02) { f.m.position.y = 0.02; f.v.set(0, 0, 0); } if (f.t > 4) { scene.remove(f.m); V.fx.splice(k, 1); } } }
      V.place(); renderer.render(scene, camera);
    };
    V.resize();
    return V;
  }
  window.PSView = { create, looks };
})();
