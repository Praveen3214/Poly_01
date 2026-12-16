/* The shared look for the party games: renderer set-up, a painted sky, a sun with soft shadows,
   toon materials, ink outlines, mesh merging (fewer draw calls), a camera that flies in from the
   title screen, and one icon set used both in the page and on 3D sprites. */
(function () {
  'use strict';
  // the icons also work on pages without three.js (the games hub)
  const THREE = window.T3 ? window.T3.THREE : null;
  const V3 = THREE ? THREE.Vector3 : null;

  /* ---------- quality: shadows on unless this is a weak device or the player chose low ---------- */
  const qs = new URLSearchParams(location.search);
  let gfx = 'high'; try { gfx = localStorage.getItem('look-gfx') || 'high'; } catch (e) {}
  if (qs.has('lq')) gfx = 'low';
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) gfx = 'low';

  /* ---------- toon shading: four soft steps of light ---------- */
  const GRAD = THREE && (() => { const d = new Uint8Array([88, 112, 205, 255]); const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
  const Toon = (p = {}) => new THREE.MeshToonMaterial({ gradientMap: GRAD, ...p });
  const tmats = new Map();
  function mat(hex, o) { const k = hex + (o ? JSON.stringify(o) : ''); let m = tmats.get(k); if (!m) { m = Toon({ color: hex, ...(o || {}) }); tmats.set(k, m); } return m; }
  const VC = THREE ? Toon({ vertexColors: true }) : null;

  function renderer(canvas, o = {}) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(o.maxDpr || 2, window.devicePixelRatio || 1));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping != null ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = o.exposure || 1;
    r.shadowMap.enabled = gfx !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
    return r;
  }

  // a vertical gradient painted behind everything, with optional stars or a soft glow at the horizon
  function sky(scene, stops, o = {}) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); stops.forEach((s, i) => gr.addColorStop(s[1] != null ? s[1] : i / (stops.length - 1), s[0])); g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
    if (o.fog) scene.fog = new THREE.Fog(o.fog, o.near || 40, o.far || 90);
    return t;
  }

  // sky light plus one sun that throws shadows over a box of the given half-size
  function lights(scene, o = {}) {
    const hemi = new THREE.HemisphereLight(o.sky || 0xffffff, o.ground || 0x444444, o.hemi != null ? o.hemi : 1.2); scene.add(hemi);
    const sun = new THREE.DirectionalLight(o.sun || 0xffffff, o.power != null ? o.power : 2.2);
    const p = o.pos || [-6, 14, 8]; sun.position.set(p[0], p[1], p[2]); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
    if (gfx !== 'low') {
      sun.castShadow = true; const s = o.box || 12, size = o.map || 2048;
      sun.shadow.mapSize.set(size, size); Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: Math.hypot(p[0], p[1], p[2]) + s * 2 });
      sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
      if ('intensity' in sun.shadow) sun.shadow.intensity = o.shadow != null ? o.shadow : 0.7;
    }
    return { hemi, sun };
  }

  // cast and receive shadows on everything solid under root
  function shade(root, cast = true, receive = true) {
    root.traverse(o => { if (!o.isMesh || o.userData.ol || !o.material || o.material.isMeshBasicMaterial || o.material.transparent) return; o.castShadow = cast; o.receiveShadow = receive; });
    return root;
  }

  /* ---------- merging: the plain parts of a group become one mesh with vertex colours ---------- */
  const _v = THREE && new V3(), _n = THREE && new V3(), _m3 = THREE && new THREE.Matrix3();
  function mergeable(o) {
    const m = o.material;
    return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.userData.keep && !o.children.length && m && m.isMeshToonMaterial && !m.map && !m.transparent && !m.vertexColors && m.side === THREE.FrontSide && !(m.emissive && m.emissive.getHex());
  }
  function merge(group) {
    const take = group.children.filter(mergeable); if (take.length < 2) return null;
    let n = 0; for (const o of take) { const g = o.geometry; n += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let k = 0;
    for (const o of take) {
      o.updateMatrix(); const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, c = o.material.color; _m3.getNormalMatrix(o.matrix);
      const cnt = I ? I.count : P.count;
      for (let i = 0; i < cnt; i++) { const j = I ? I.getX(i) : i; _v.fromBufferAttribute(P, j).applyMatrix4(o.matrix); _n.fromBufferAttribute(N, j).applyMatrix3(_m3).normalize(); pos[k] = _v.x; pos[k + 1] = _v.y; pos[k + 2] = _v.z; nor[k] = _n.x; nor[k + 1] = _n.y; nor[k + 2] = _n.z; col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; k += 3; }
      group.remove(o);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, VC); m.userData.merged = true; group.add(m); return m;
  }

  /* ---------- models from files: toon materials, and fewer draw calls ---------- */
  const toonCache = new Map();
  function toonify(root) {
    root.traverse(o => {
      if (!o.isMesh || !o.material || o.material.isMeshToonMaterial || o.material.isMeshBasicMaterial) return;
      const m = o.material; let t = toonCache.get(m.uuid);
      if (!t) { t = Toon({ color: m.color, map: m.map || null, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest }); if (t.map) t.map.anisotropy = 4; toonCache.set(m.uuid, t); }
      o.material = t;
    });
    return root;
  }
  // every still mesh under root that shares a material becomes one mesh (textured ones keep their UVs)
  const _rel = THREE && new THREE.Matrix4(), _inv = THREE && new THREE.Matrix4();
  function mergeDeep(root) {
    root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
    const groups = new Map();
    root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.userData.keep && !o.userData.ol && o.material && !o.material.transparent && o.geometry.attributes.normal) { const k = o.material.uuid; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); } });
    for (const list of groups.values()) {
      if (list.length < 2) continue; const mat = list[0].material, uv = !!mat.map;
      let n = 0; for (const o of list) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tex = uv ? new Float32Array(n * 2) : null; let k = 0, q = 0;
      for (const o of list) {
        _rel.multiplyMatrices(_inv, o.matrixWorld); _m3.getNormalMatrix(_rel); const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, cnt = I ? I.count : P.count;
        for (let i = 0; i < cnt; i++) { const j = I ? I.getX(i) : i; _v.fromBufferAttribute(P, j).applyMatrix4(_rel); _n.fromBufferAttribute(N, j).applyMatrix3(_m3).normalize(); pos[k] = _v.x; pos[k + 1] = _v.y; pos[k + 2] = _v.z; nor[k] = _n.x; nor[k + 1] = _n.y; nor[k + 2] = _n.z; k += 3; if (uv) { tex[q] = U ? U.getX(j) : 0; tex[q + 1] = U ? U.getY(j) : 0; q += 2; } }
        o.parent.remove(o);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(tex, 2)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.userData.merged = true; root.add(m);
    }
    return root;
  }
  // the skinned parts of a character (arms, legs, body, head) drawn as one mesh
  function mergeSkinned(root) {
    const by = new Map();
    root.traverse(o => { if (o.isSkinnedMesh && o.geometry.index) { const k = o.skeleton.uuid + o.material.uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(o); } });
    for (const list of by.values()) {
      if (list.length < 2 || !list.every(o => o.bindMatrix.equals(list[0].bindMatrix) && o.geometry.attributes.uv)) continue;
      let nv = 0, ni = 0; for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint32Array(ni); let v = 0, ii = 0;
      for (const o of list) {
        const g = o.geometry, A = g.attributes;
        for (let i = 0; i < A.position.count; i++) { const t = v + i; pos[t * 3] = A.position.getX(i); pos[t * 3 + 1] = A.position.getY(i); pos[t * 3 + 2] = A.position.getZ(i); nor[t * 3] = A.normal.getX(i); nor[t * 3 + 1] = A.normal.getY(i); nor[t * 3 + 2] = A.normal.getZ(i); uv[t * 2] = A.uv.getX(i); uv[t * 2 + 1] = A.uv.getY(i); for (let c = 0; c < 4; c++) { si[t * 4 + c] = A.skinIndex.getComponent(i, c); sw[t * 4 + c] = A.skinWeight.getComponent(i, c); } }
        for (let i = 0; i < g.index.count; i++) idx[ii++] = g.index.getX(i) + v;
        v += A.position.count;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
      const first = list[0], m = new THREE.SkinnedMesh(geo, first.material); m.name = 'body'; first.parent.add(m); m.bind(first.skeleton, first.bindMatrix);
      for (const o of list) o.parent.remove(o);
    }
    return root;
  }
  // recolour a texture: fn(h, s, l) returns a new [h, s, l] or nothing to keep the pixel
  function recolor(tex, fn, size = 256) {
    const img = tex.image, c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.drawImage(img, 0, 0, size, size);
    const d = g.getImageData(0, 0, size, size), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dd = mx - mn;
      if (dd < 0.02) continue; const s = dd / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((gg - b) / dd) % 6 : mx === gg ? (b - r) / dd + 2 : (r - gg) / dd + 4; h = (h / 6 + 1) % 1;
      const o = fn(h, s, l); if (!o) continue; const C = (1 - Math.abs(2 * o[2] - 1)) * o[1], X = C * (1 - Math.abs((o[0] * 6) % 2 - 1)), m = o[2] - C / 2, H = (o[0] * 6) | 0;
      const rgb = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][H % 6]; a[i] = (rgb[0] + m) * 255; a[i + 1] = (rgb[1] + m) * 255; a[i + 2] = (rgb[2] + m) * 255;
    }
    g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
  }

  /* ---------- ink outlines: a back-facing shell pushed out along smoothed normals, a steady width on screen ---------- */
  function smoothNormals(geo) {
    if (geo.attributes.onrm) return; const P = geo.attributes.position, N = geo.attributes.normal, acc = new Map(), keys = new Array(P.count);
    for (let i = 0; i < P.count; i++) { const key = Math.round(P.getX(i) * 1000) + ',' + Math.round(P.getY(i) * 1000) + ',' + Math.round(P.getZ(i) * 1000); keys[i] = key; let a = acc.get(key); if (!a) { a = [0, 0, 0]; acc.set(key, a); } a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); }
    const out = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const a = acc.get(keys[i]), l = Math.hypot(a[0], a[1], a[2]) || 1; out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l; }
    geo.setAttribute('onrm', new THREE.BufferAttribute(out, 3));
  }
  const olMats = new Map();
  function olMat(w, color) {
    const key = w + ':' + color; let m = olMats.get(key); if (m) return m;
    m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    m.onBeforeCompile = s => {
      s.uniforms.olw = { value: w };
      s.vertexShader = 'uniform float olw;\nattribute vec3 onrm;\n' + s.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0); vec3 on = onrm;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition; on = mat3(instanceMatrix) * on;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        vec3 vn = normalize(normalMatrix * on);
        mvPosition.xyz += vn * olw * max(1.0, -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;`);
    };
    m.customProgramCacheKey = () => 'look-ol';
    olMats.set(key, m); return m;
  }
  // w is roughly the line width as a fraction of the distance to the camera (0.0025 is about 2 px on a phone)
  function outline(root, w = 0.0028, color = 0x1a1428) {
    const list = []; root.traverse(o => { if (o.isMesh && !o.userData.ol && !o.userData.noOl && o.material && !o.material.isMeshBasicMaterial && !o.material.transparent) list.push(o); });
    for (const o of list) {
      if (o.userData.hasOl) continue; o.userData.hasOl = true; smoothNormals(o.geometry);
      let s;
      if (o.isInstancedMesh) { s = new THREE.InstancedMesh(o.geometry, olMat(w, color), o.instanceMatrix.count); s.instanceMatrix = o.instanceMatrix; s.frustumCulled = false; o.frustumCulled = false; s.onBeforeRender = () => { s.count = o.count; }; s.count = o.count; }
      else if (o.isSkinnedMesh) { s = new THREE.SkinnedMesh(o.geometry, olMat(w, color)); s.bind(o.skeleton, o.bindMatrix); s.frustumCulled = false; }
      else s = new THREE.Mesh(o.geometry, olMat(w, color));
      s.userData.ol = true; s.castShadow = false; s.receiveShadow = false; s.raycast = () => {}; o.add(s);
    }
    return root;
  }
  // the usual recipe for a model: fewer draw calls, shadows, ink lines
  function finish(root, o = {}) {
    const groups = []; root.traverse(g => { if (g.isGroup || g === root) groups.push(g); });
    if (o.merge !== false) for (const g of groups) merge(g);
    shade(root, o.cast !== false, o.receive !== false);
    if (o.outline !== false) outline(root, o.w, o.color);
    return root;
  }

  // many glowing dots in one draw call
  function points(list, o = {}) {
    const a = new Float32Array(list.length * 3); list.forEach((p, i) => { a[i * 3] = p[0]; a[i * 3 + 1] = p[1]; a[i * 3 + 2] = p[2]; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ map: o.map, color: o.color || 0xffffff, size: o.size || 0.4, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: o.opacity != null ? o.opacity : 1 }));
  }

  /* ---------- the camera: a slow orbit behind the menus that flies down into the game ---------- */
  function rig(camera) {
    const R = { on: true, k: 1, p: new V3(), l: new V3() };
    const ease = x => x * x * (3 - 2 * x);
    // gp/gl: where the game wants the camera and what it looks at; op/ol: the orbit's
    R.apply = (dt, gp, gl, op, ol) => {
      const want = R.on ? 1 : 0; if (R.k !== want) R.k = want > R.k ? Math.min(1, R.k + dt / 1.6) : Math.max(0, R.k - dt / 1.1);
      const e = ease(R.k);
      if (e <= 0) { camera.position.copy(gp); camera.lookAt(gl); return; }
      R.p.copy(gp).lerp(op, e); R.l.copy(gl).lerp(ol, e);
      // arc upwards in the middle of the flight so it swoops rather than slides
      R.p.y += Math.sin(e * Math.PI) * gp.distanceTo(op) * 0.12;
      camera.position.copy(R.p); camera.lookAt(R.l);
    };
    return R;
  }

  /* ---------- frame watch: if the game crawls, turn shadows off and lower the resolution ---------- */
  function watch(r, scene) {
    let acc = 0, n = 0, low = gfx === 'low' || qs.has('hq');
    return dt => {
      if (low || dt <= 0) return; acc += dt; n++;
      if (acc < 4) return; const avg = acc / n; acc = 0; n = 0;
      if (avg > 1 / 26) { low = true; r.shadowMap.enabled = false; r.setPixelRatio(1); const c = r.domElement; r.setSize(c.clientWidth, c.clientHeight, false); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
    };
  }

  /* ---------- icons: drawn shapes on a 32 grid, the same in HTML (SVG) and on 3D sprites (canvas) ---------- */
  const C = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const R = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
  const P = (...p) => 'M' + p.join('L') + 'Z';
  const INK = '#1b1530';
  // each layer: [fill, path] or {s: colour, w: width, d: path} for a line drawn on top, or {f, d, hi: 1} for a highlight without an outline
  const ICONS = {
    bomb: [['#2d2547', C(15, 19, 10)], ['#6b6890', R(11, 6.5, 8, 5, 1.5)], { s: '#e6c88a', w: 2.2, d: 'M15 6.5Q16 2 22 3.5' }, ['#ffd166', P('25 0.5', '26.3 3', '29 3.5', '27 5.4', '27.6 8', '25 6.8', '22.4 8', '23 5.4', '21 3.5', '23.7 3')], { f: '#ffffff55', d: C(11, 15, 3), hi: 1 }],
    fire: [['#ff5d2a', 'M16 2C20 8 27 12 26 20C25 27 20 30 16 30C11 30 6 26 6.5 19.5C7 14 11 13 11.5 7.5C13.5 9.5 15 11.5 15 14C17 11 17.5 6 16 2Z'], ['#ffd166', 'M16 14C19.5 18 21.5 21 20.5 24.5C19.5 27.5 12.5 27.5 11.5 24.5C10.8 21.5 13.5 19 16 14Z']],
    bolt: [['#ffd60a', P('19 1.5', '6 18', '14 18', '11.5 30.5', '26 12.5', '17.5 12.5', '21 1.5')]],
    boot: [['#3b82f6', 'M8 3H18V15L26 18.5C28.5 19.6 29.5 21.5 29.5 24V26H5V3.5Z'], ['#1e293b', R(4, 25, 26, 5, 2)], { s: '#ffffffaa', w: 1.6, d: 'M18 15L15 17M21 16.5L18 19' }],
    gift: [['#e63946', R(5, 14, 22, 15, 2)], ['#ff6b7a', R(3, 9, 26, 6, 2)], ['#ffd166', R(14, 9, 4, 20)], ['#ffd166', 'M16 9C11 1 4.5 4 8.5 9Z'], ['#ffd166', 'M16 9C21 1 27.5 4 23.5 9Z']],
    mic: [['#2d2547', R(13, 16, 6, 13, 3)], ['#ffd166', R(11.5, 15, 9, 3.5, 1.5)], ['#aab3c5', C(16, 10, 7.5)], { s: '#6b7489', w: 1.3, d: 'M11 8.5H21M10 11.5H22M13 5.5V15M16 3V17M19 5.5V15' }, { f: '#ffffff66', d: C(13, 7, 2), hi: 1 }],
    cake: [['#fff0f3', R(9, 12, 14, 8, 2)], ['#ffc2d1', R(5, 19, 22, 10, 2)], ['#ff70a6', 'M5 19H27V22.5C25.5 25 24 22.5 22.5 24C21 25.5 19.5 22.5 18 24C16.5 25.5 15 22.5 13.5 24C12 25.5 10.5 22.5 9 24C7.5 25.5 6 24 5 22.5Z'], ['#8ecae6', R(15, 5.5, 2.5, 7)], ['#ffb703', 'M16.2 0.5C18.6 2.5 18.6 4.6 16.2 5.6C13.8 4.6 13.8 2.5 16.2 0.5Z']],
    book: [['#7b2cbf', 'M2 8C7 6 12 6 16 9C20 6 25 6 30 8V28C25 26 20 26 16 29C12 26 7 26 2 28Z'], ['#ffffff', 'M4 8.5C8 7 12 7 15 9.6V26.5C12 24.6 8 24.4 4 25.6Z'], ['#f1ecff', 'M28 8.5C24 7 20 7 17 9.6V26.5C20 24.6 24 24.4 28 25.6Z'], { s: '#b7a8d6', w: 1.2, d: 'M6.5 12.5C9 11.8 11 12 13 13M6.5 16.5C9 15.8 11 16 13 17M6.5 20.5C9 19.8 11 20 13 21M19 13C21 12 23 11.8 25.5 12.5M19 17C21 16 23 15.8 25.5 16.5' }],
    phones: [['#2d2547', 'M4.5 19V15A11.5 11.5 0 0 1 27.5 15V19H24.5V15A8.5 8.5 0 0 0 7.5 15V19Z'], ['#22d3ee', R(3, 16, 8, 12, 3)], ['#22d3ee', R(21, 16, 8, 12, 3)], { f: '#ffffff66', d: R(5, 18, 2, 6, 1), hi: 1 }],
    key: [['#ffd166', C(10, 12, 7.5) + C(10, 12, 2.6)], ['#ffd166', P('16 10', '30 10', '30 14.5', '28 14.5', '28 18.5', '24.5 18.5', '24.5 14.5', '22.5 14.5', '22.5 17', '19.5 17', '19.5 14.5', '16 14.5')]],
    pin: [['#e63946', 'M16 30.5C10 22.5 6 17.5 6 12A10 10 0 0 1 26 12C26 17.5 22 22.5 16 30.5Z'], ['#ffffff', C(16, 12, 4)]],
    target: [['#e63946', C(16, 16, 12) + C(16, 16, 8)], ['#e63946', C(16, 16, 4)], { s: INK, w: 2.4, d: 'M16 1V7M16 25V31M1 16H7M25 16H31' }],
    party: [['#ffd166', P('4 29', '11 11.5', '21.5 22')], { s: '#f77f00', w: 1.6, d: 'M7.5 21L13.5 24.5M9.5 16L18 21' }, ['#ff006e', R(18, 4, 4, 4, 1)], ['#3a86ff', C(26, 12, 2.4)], ['#8338ec', R(13, 3, 3, 5, 1)], ['#06d6a0', C(25.5, 22.5, 2.2)], ['#ffbe0b', R(21.5, 15.5, 4.5, 3, 1)]],
    castle: [['#c9c2b4', 'M3 29V10H6.5V13H9V10H12.5V16H19.5V10H23V13H25.5V10H29V29Z'], ['#4a3a2e', 'M12.5 29V23A3.5 3.5 0 0 1 19.5 23V29Z'], ['#e63946', P('16 2', '22 4.5', '16 7')], { s: INK, w: 1.6, d: 'M16 2V16' }],
    shield: [['#3b82f6', 'M16 2.5L27.5 6.5V15C27.5 22 22.5 27 16 30C9.5 27 4.5 22 4.5 15V6.5Z'], ['#ffd166', 'M14 6H18V14H25V18H18V27.5C16.6 28.3 15.4 28.3 14 27.5V18H7V14H14Z'], { f: '#ffffff40', d: 'M7 8L16 5V12C12 12 9 13.5 7 15Z', hi: 1 }],
    bow: [['#9a6232', 'M9 2.5C23 8 23 24 9 29.5L11 26.5C19.5 22 19.5 10 11 5.5Z'], { s: '#f2f2f2', w: 1.2, d: 'M9.5 3V29' }, { s: '#3b2f2f', w: 2.2, d: 'M3 16H25' }, ['#9ca3af', P('30.5 16', '24.5 12.5', '24.5 19.5')], ['#e63946', P('2 12.5', '6 16', '2 19.5', '4 16')]],
    fist: [['#d99e6a', R(6, 11, 21, 15, 5)], ['#e0ac69', C(10, 12, 3.6)], ['#e0ac69', C(15.5, 11, 3.6)], ['#e0ac69', C(21, 11, 3.6)], ['#e0ac69', C(25, 13.5, 3)], ['#c68642', R(5, 17.5, 12, 5.5, 2.75)], ['#3b82f6', R(9.5, 25, 14, 5.5, 1.5)]],
    ram: [['#9a6232', R(3, 11, 21, 10, 4)], ['#9ca3af', P('21 8.5', '31 16', '21 23.5')], ['#d6a66b', C(6, 16, 5)], { s: '#9a6232', w: 1.3, d: C(6, 16, 2.4) }, { s: '#6b4423', w: 1.3, d: 'M10 13.5H18M11 18.5H19' }],
    catapult: [['#6b4423', R(2, 22, 28, 4.5, 1.5)], ['#9a6232', P('6 22.5', '9 23.8', '26.5 8.5', '23.5 6.5')], ['#3b2f2f', C(8, 27, 3.4)], ['#3b2f2f', C(24, 27, 3.4)], ['#8d8d8d', C(25.5, 6.5, 5)], { f: '#ffffff55', d: C(24, 5, 1.6), hi: 1 }],
    hawk: [['#8a6a4a', 'M1.5 11C8 9 12.5 12.5 16 17C19.5 12.5 24 9 30.5 11C26.5 13.5 22.5 17.5 18.5 22L16 27L13.5 22C9.5 17.5 5.5 13.5 1.5 11Z'], ['#f1f1f1', C(16, 14.5, 3.4)], ['#f4a261', P('14.6 16.5', '17.4 16.5', '16 19.5')]],
    meteor: [['#ffb703', 'M2 2L25 14.5L14.5 25Z'], ['#ff5d2a', C(20, 20, 8.5)], ['#ffd166', C(18.5, 18.5, 4)]],
    fence: [['#9a6232', P('4 29', '4 9', '6.5 4.5', '9 9', '9 29')], ['#9a6232', P('11.5 29', '11.5 7', '14 2.5', '16.5 7', '16.5 29')], ['#9a6232', P('19 29', '19 9', '21.5 4.5', '24 9', '24 29')], ['#6b4423', R(2, 15, 28, 4.5, 1.5)], ['#6b4423', R(2, 22, 28, 4.5, 1.5)]],
    drop: [['#a855f7', 'M16 2C20.5 9.5 26 13.5 26 20A10 10 0 0 1 6 20C6 13.5 11.5 9.5 16 2Z'], { f: '#ffffff66', d: 'M11 19C11 15.5 13 13 15 11C14 14 13.5 17 13.5 20Z', hi: 1 }],
    cup: [['#ffd166', 'M8 3H24V12A8 8 0 0 1 8 12Z'], { s: '#ffd166', w: 2.6, d: 'M8 6H4.5V9A5 5 0 0 0 9 14M24 6H27.5V9A5 5 0 0 1 23 14' }, ['#f4a261', R(14, 19, 4, 5)], ['#c77d2a', R(9, 24, 14, 5, 1.5)]],
    duo: [['#22d3ee', C(10, 10, 5)], ['#22d3ee', 'M1.5 28C1.5 21 5 17 10 17C15 17 18.5 21 18.5 28Z'], ['#ffb703', C(22, 10, 5)], ['#ffb703', 'M13.5 28C13.5 21 17 17 22 17C27 17 30.5 21 30.5 28Z']],
    bot: [['#aab3c5', R(5, 9, 22, 18, 5)], ['#2d2547', R(8, 13, 16, 8, 3)], ['#22d3ee', C(12.5, 17, 2)], ['#22d3ee', C(19.5, 17, 2)], { s: INK, w: 1.8, d: 'M16 9V4' }, ['#e63946', C(16, 3.5, 2.2)]],
    help: [['#8338ec', C(16, 16, 13.5)], { s: '#ffffff', w: 3, d: 'M11.5 12A4.5 4.5 0 1 1 18 16C16.5 17 16 18 16 20' }, ['#ffffff', C(16, 24.5, 1.9)]],
    sound: [['#ffffff', P('3 12', '9 12', '16.5 5', '16.5 27', '9 20', '3 20')], { s: '#ffffff', w: 2.4, d: 'M20.5 11.5A6 6 0 0 1 20.5 20.5M24.5 7.5A11 11 0 0 1 24.5 24.5' }],
    mute: [['#ffffff', P('3 12', '9 12', '16.5 5', '16.5 27', '9 20', '3 20')], { s: '#ff6b6b', w: 2.6, d: 'M21 12L29 20M29 12L21 20' }],
    pause: [['#ffffff', R(8, 6, 6, 20, 2)], ['#ffffff', R(18, 6, 6, 20, 2)]],
    menu: [['#ffffff', R(5, 7, 22, 4, 2)], ['#ffffff', R(5, 14, 22, 4, 2)], ['#ffffff', R(5, 21, 22, 4, 2)]],
    eye: [['#ffffff', 'M2 16C6 9 11 6.5 16 6.5C21 6.5 26 9 30 16C26 23 21 25.5 16 25.5C11 25.5 6 23 2 16Z'], ['#2d9cdb', C(16, 16, 6)], ['#1b1530', C(16, 16, 2.8)], { f: '#ffffffaa', d: C(18, 13.5, 1.5), hi: 1 }],
    mask: [['#2d2547', 'M2 11C9 8 23 8 30 11C30 18 26 22 21 22C18.5 22 17.5 19 16 19C14.5 19 13.5 22 11 22C6 22 2 18 2 11Z'], ['#22d3ee', 'M6 13C8.5 12 11 12.5 13 14C11.5 16.5 8 17 6 13Z'], ['#22d3ee', 'M26 13C23.5 12 21 12.5 19 14C20.5 16.5 24 17 26 13Z']],
    check: [['#2a9d8f', C(16, 16, 13.5)], { s: '#ffffff', w: 3.4, d: 'M9.5 16.5L14 21L22.5 11.5' }],
    pipe: [{ s: '#22d3ee', w: 8, d: 'M3 23H11A9 9 0 0 0 20 14V3' }, ['#d4a63a', R(8.5, 16.5, 4.5, 13, 1.5)], ['#d4a63a', R(13.5, 7, 13, 4.5, 1.5)]],
    flag: [{ s: INK, w: 2.4, d: 'M7 30V3' }, ['#ffb703', 'M7.5 4C13 1.5 17 7 24 4V16C17 19 13 13.5 7.5 16Z']]
  };
  const p2d = new Map(); const path = d => { let p = p2d.get(d); if (!p) { p = new Path2D(d); p2d.set(d, p); } return p; };
  // paint an icon onto a 2D canvas context at (x, y) with a given size
  function paint(g, name, x, y, size, o = {}) {
    const L = ICONS[name]; if (!L) return; g.save(); g.translate(x, y); g.scale(size / 32, size / 32); g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = o.ink || INK; g.fillStyle = o.ink || INK; g.lineWidth = o.inkW || 4;
    for (const l of L) { if (Array.isArray(l)) { g.stroke(path(l[1])); } else if (l.s) { g.lineWidth = l.w + 3; g.stroke(path(l.d)); g.lineWidth = o.inkW || 4; } }
    for (const l of L) {
      if (Array.isArray(l)) { g.fillStyle = l[0]; g.fill(path(l[1]), 'evenodd'); }
      else if (l.s) { g.strokeStyle = l.s; g.lineWidth = l.w; g.stroke(path(l.d)); g.strokeStyle = o.ink || INK; }
      else if (l.f) { g.fillStyle = l.f; g.fill(path(l.d), 'evenodd'); }
    }
    g.restore();
  }
  // a round badge with the icon on it, ready to use as a sprite texture
  const texCache = new Map();
  function iconTex(name, o = {}) {
    const key = name + JSON.stringify(o); let t = texCache.get(key); if (t) return t;
    const S = o.px || 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    if (o.bg) { g.beginPath(); g.arc(S / 2, S / 2, S * 0.46, 0, 7); g.fillStyle = o.bg; g.fill(); g.lineWidth = S * 0.055; g.strokeStyle = o.rim || '#ffffff'; g.stroke(); g.lineWidth = S * 0.03; g.strokeStyle = INK; g.beginPath(); g.arc(S / 2, S / 2, S * 0.49, 0, 7); g.stroke(); }
    const s = o.bg ? S * 0.58 : S * 0.86; paint(g, name, (S - s) / 2, (S - s) / 2, s);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); return t;
  }
  function icon(name, cls = '') {
    const L = ICONS[name]; if (!L) return '';
    let ink = '', body = '';
    for (const l of L) {
      if (Array.isArray(l)) { ink += `<path d="${l[1]}"/>`; body += `<path fill="${l[0]}" fill-rule="evenodd" d="${l[1]}"/>`; }
      else if (l.s) { ink += `<path fill="none" stroke-width="${l.w + 3}" d="${l.d}"/>`; body += `<path fill="none" stroke="${l.s}" stroke-width="${l.w}" stroke-linecap="round" stroke-linejoin="round" d="${l.d}"/>`; }
      else if (l.f) body += `<path fill="${l.f}" fill-rule="evenodd" d="${l.d}"/>`;
    }
    return `<svg class="ico ${cls}" viewBox="-2 -2 36 36" aria-hidden="true"><g fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${ink}</g>${body}</svg>`;
  }
  // swap every <i data-ico="name"></i> in the page for its drawing
  function icons(root = document) { root.querySelectorAll('[data-ico]').forEach(el => { if (!el.firstElementChild) el.innerHTML = icon(el.dataset.ico); }); }

  window.Look = { THREE, gfx: () => gfx, setGfx: v => { gfx = v; try { localStorage.setItem('look-gfx', v); } catch (e) {} }, Toon, mat, VC, toonify, mergeDeep, mergeSkinned, recolor, renderer, sky, lights, shade, merge, outline, finish, points, rig, watch, ICONS, paint, iconTex, icon, icons };
})();
