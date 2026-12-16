/* Light Trails: drawing, controls, menus, matches against the computer and online matches
   (rollback via ../common/duel.js; the rules live in sim.js). */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.LTS, { $, Snd } = D;
  const { W, H, DX, DY, SPD, WALK, RUN, BOOST, HOPF, READY, WIN } = SIM;
  const COL = ['#ffc233', '#ff4fa3'], SOFT = ['255,194,51', '255,79,163'], CORE = ['#fff6cf', '#ffffff'];   // you, your rival
  Snd.init('ltrails-sound');
  const rec = D.records('ltrails-rec');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  if (coarse) $('#howKeys').hidden = true;

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(520, 0, 0.06, 'triangle', 0.12); },
    tick() { Snd.tone(620, 0, 0.09, 'square', 0.07); },
    go() { Snd.tone(930, 0, 0.28, 'square', 0.09); Snd.tone(1240, 0.02, 0.3, 'sine', 0.1); },
    turn() { Snd.tone(1250, 0, 0.035, 'sine', 0.05); },
    boost() { Snd.noise(0, 0.35, 0.1, 1800, 'bandpass'); Snd.tone(300, 0, 0.3, 'sawtooth', 0.04, 900); },
    hop() { Snd.tone(480, 0, 0.2, 'sine', 0.16, 1150); },
    crash() { Snd.noise(0, 0.55, 0.4, 900); Snd.tone(180, 0, 0.45, 'sawtooth', 0.2, 50); },
    pop() { Snd.noise(0, 0.35, 0.22, 2600, 'highpass'); Snd.tone(900, 0.04, 0.22, 'sine', 0.1, 1800); },
    win() { [660, 880, 1100, 1320].forEach((f, i) => Snd.tone(f, i * 0.11, 0.25, 'triangle', 0.16)); },
    lose() { [420, 330, 250].forEach((f, i) => Snd.tone(f, i * 0.16, 0.3, 'sawtooth', 0.09)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  let bannerT = 0;
  function banner(t, ms = 1600, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, mem: {}, paused: false, ended: false, demo: null, auto: null, amem: {}, fx: [], shake: 0, flash: 0, bRound: -1, cnt: 0, boostWas: 0, tipT: 0 };
  let Wd = 0, Hd = 0, dpr = 1, bg = null, layer = null, layerKey = '', A = { x: 0, y: 0, s: 100 };
  const safe = { t: 0, r: 0, b: 0, l: 0 };
  let hudKey = '';
  const SCREENS = ['home', 'how', 'cpuSet', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); if (id === null) layout(); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Computer';
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;

  /* ---------- controls ---------- */
  const IN = { q: [], cur: -1, curT: 0, boost: false, hopT: 0 };
  function resetInput() { IN.q.length = 0; IN.cur = -1; IN.curT = 0; IN.boost = false; IN.hopT = 0; $('#boostBtn').classList.remove('on'); }
  // a direction as seen on screen; side 1 looks at the arena turned half way round
  function pushDir(d) {
    if (scr !== null || !G.S) return;
    const w = G.me === 1 ? (d + 2) & 3 : d, last = IN.q.length ? IN.q[IN.q.length - 1] : IN.cur;
    if (w === last) return;
    if (IN.q.length < 2) IN.q.push(w); else IN.q[1] = w;
  }
  // each wanted direction is sent for a few ticks, so a skipped network frame cannot lose it
  function myInput() {
    const S = G.S; if (!S) return 0;
    if (G.auto != null) return SIM.cpu(S, G.me, G.auto, G.amem);
    if (IN.cur >= 0) { IN.curT++; if (IN.curT >= 2 && IN.q.length) { IN.cur = IN.q.shift(); IN.curT = 0; } else if (IN.curT >= 8) IN.cur = -1; }
    else if (IN.q.length) { IN.cur = IN.q.shift(); IN.curT = 0; }
    let v = IN.cur >= 0 ? IN.cur + 1 : 0;
    if (IN.boost) v |= 8;
    if (IN.hopT > 0) { IN.hopT--; v |= 16; }
    return v;
  }
  const cv = $('#cv'), g = cv.getContext('2d');
  let anchor = null;
  cv.addEventListener('pointerdown', e => { Snd.audio(); anchor = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointermove', e => {
    if (!anchor || anchor.id !== e.pointerId) return;
    const dx = e.clientX - anchor.x, dy = e.clientY - anchor.y;
    if (dx * dx + dy * dy < 16 * 16) return;
    pushDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
    anchor.x = e.clientX; anchor.y = e.clientY;
  });
  const endSwipe = e => { if (anchor && anchor.id === e.pointerId) anchor = null; };
  cv.addEventListener('pointerup', endSwipe); cv.addEventListener('pointercancel', endSwipe);
  const bb = $('#boostBtn'), hb = $('#hopBtn');
  const boostOn = e => { e.preventDefault(); Snd.audio(); IN.boost = true; try { bb.setPointerCapture(e.pointerId); } catch (x) {} };
  const boostOff = () => { IN.boost = false; };
  bb.addEventListener('pointerdown', boostOn); bb.addEventListener('pointerup', boostOff); bb.addEventListener('pointercancel', boostOff); bb.addEventListener('lostpointercapture', boostOff);
  hb.addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); IN.hopT = 8; });
  bb.addEventListener('contextmenu', e => e.preventDefault()); hb.addEventListener('contextmenu', e => e.preventDefault());
  const KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3 };
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape' && scr === null) { pause(); return; }
    if (scr !== null) return;
    if (e.key in KEYS) { e.preventDefault(); if (!e.repeat) pushDir(KEYS[e.key]); }
    else if (e.key === ' ') { e.preventDefault(); IN.boost = true; }
    else if ((e.key === 'x' || e.key === 'X' || e.key === 'Shift') && !e.repeat) IN.hopT = 8;
  });
  window.addEventListener('keyup', e => { if (e.key === ' ') IN.boost = false; });
  window.addEventListener('blur', () => { IN.boost = false; });

  /* ---------- matches ---------- */
  function startMatch(mode, S) {
    G.mode = mode; G.S = S; G.mem = {}; G.amem = {}; G.ended = false; G.paused = false; G.fx = []; G.bRound = -1; G.cnt = 0; G.shake = 0; G.flash = 0; G.tipT = 0; layerKey = '';
    resetInput(); hudKey = ''; show(null);
  }
  function burst(S, i, big) {
    const p = S.p[i], c = G.mode ? (i === G.me ? 0 : 1) : i, n = big ? 54 : 14;
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = (big ? 3 + Math.random() * 13 : 2 + Math.random() * 5); G.fx.push({ x: p.x + 0.5, y: p.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.5 + Math.random() * 0.7, col: Math.random() < 0.3 ? '#ffffff' : COL[c], size: big ? 0.2 + Math.random() * 0.22 : 0.14, drag: 2.4 }); }
    if (big) G.fx.push({ ring: 1, x: p.x + 0.5, y: p.y + 0.5, life: 0, max: 0.55, col: COL[c] });
  }
  function onEvents(evs) {
    const S = G.S; if (!S || !G.mode) return;
    for (const e of evs) {
      if (e.t === 'go') { SFX.go(); banner('Go!', 800, '#fff6cf'); }
      else if (e.t === 'turn') { if (e.i === G.me) SFX.turn(); }
      else if (e.t === 'hop') { SFX.hop(); burst(S, e.i, false); }
      else if (e.t === 'crash') { burst(S, e.i, true); if (e.i === G.me) { SFX.crash(); G.shake = 0.4; D.vib([70, 40, 130]); } else SFX.pop(); G.flash = 0.25; }
    }
  }
  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, won = w === G.me;
    $('#ovHead').textContent = won ? 'You win!' : `${them()} wins`; $('#ovHead').style.color = won ? 'var(--gold)' : 'var(--rose)';
    $('#ovScore').innerHTML = `<span style="color:var(--gold)">${S.score[G.me]}</span> – <span style="color:var(--rose)">${S.score[1 - G.me]}</span>`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv, won); line = `Against the ${['easy', 'normal', 'sharp'][G.lv]} computer: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your matches against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.win(); else SFX.lose(); resetInput(); show('over');
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); G.lv = +b.dataset.lv; G.me = 0; startMatch('cpu', SIM.newMatch(newSeed())); });
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startMatch('cpu', SIM.newMatch(newSeed())); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  const N = D.Online({
    app: 'light-trails-v1', proto: 1, game: 'Light Trails', invite: 'Play me at Light Trails!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) { G.me = N.side; startMatch('online', SIM.newMatch(m.seed)); return { state: G.S, step: SIM.step, onEvents }; }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your matches against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };

  /* ---------- menus ---------- */
  function cpuRecLine() { const names = ['Easy', 'Normal', 'Sharp'], parts = []; for (let i = 0; i < 3; i++) { const r = rec.r.solo['lv' + i]; if (r && (r.w || r.l)) parts.push(`${names[i]}: ${r.w} won, ${r.l} lost`); } $('#cpuRec').textContent = parts.join(' · '); }
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goCpu').onclick = () => { SFX.ui(); cpuRecLine(); show('cpuSet'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { SFX.ui(); resetInput(); $('#pauseNote').textContent = G.mode === 'online' ? 'The game keeps going while this menu is open.' : 'The game is stopped.'; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.paused = false; $('#onReady').hidden = true; show('home'); newDemo(); }
  setSound(Snd.on);

  /* ---------- the title scene: two computers playing ---------- */
  function newDemo() { const S = SIM.newMatch(newSeed()); S.round = 1 + ((Math.random() * 3) | 0); S.pt = READY - 30; G.demo = { S, m: [{}, {}], lv: [1 + ((Math.random() * 2) | 0), 2] }; G.fx = []; layerKey = ''; }
  newDemo();
  function demoTick() {
    const d = G.demo, S = d.S;
    SIM.step(S, [SIM.cpu(S, 0, d.lv[0], d.m[0]), SIM.cpu(S, 1, d.lv[1], d.m[1])]);
    for (const e of S.ev) if (e.t === 'crash') burst(S, e.i, true);
    if (S.ph === 'ready' && S.pt < READY - 30) S.pt = READY - 30;
    if (S.ph === 'over' || S.round > 6) newDemo();
  }

  /* ---------- drawing ---------- */
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); Wd = cv.clientWidth; Hd = cv.clientHeight; cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr);
    const cs = getComputedStyle($('#safe')); safe.t = parseFloat(cs.paddingTop) || 0; safe.r = parseFloat(cs.paddingRight) || 0; safe.b = parseFloat(cs.paddingBottom) || 0; safe.l = parseFloat(cs.paddingLeft) || 0;
    // the night sky with soft out-of-focus lights, painted once
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const b = bg.getContext('2d'); b.scale(dpr, dpr);
    const gr = b.createRadialGradient(Wd / 2, Hd * 0.45, 10, Wd / 2, Hd * 0.5, Math.max(Wd, Hd) * 0.75); gr.addColorStop(0, '#1a1446'); gr.addColorStop(0.6, '#0f0b2c'); gr.addColorStop(1, '#070515'); b.fillStyle = gr; b.fillRect(0, 0, Wd, Hd);
    let r = 12345; const rn = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
    const tints = ['255,194,51', '255,79,163', '94,234,212', '160,140,255'];
    for (let i = 0; i < 46; i++) { const x = rn() * Wd, y = rn() * Hd, rad = 8 + rn() * 34, a = 0.03 + rn() * 0.06, t = tints[(rn() * tints.length) | 0]; const q = b.createRadialGradient(x, y, rad * 0.55, x, y, rad); q.addColorStop(0, `rgba(${t},${a})`); q.addColorStop(0.85, `rgba(${t},${a * 1.5})`); q.addColorStop(1, `rgba(${t},0)`); b.fillStyle = q; b.beginPath(); b.arc(x, y, rad, 0, 7); b.fill(); }
    layerKey = ''; layout();
  }
  function layout() {
    if (G.fix) { A = G.fix; return; }   // a fixed frame, for taking pictures
    if (!G.mode) { const s = Math.min(Wd, Hd) * 0.94; A = { x: (Wd - s) / 2, y: (Hd - s) / 2, s }; return; }
    if (Hd >= Wd) {   // portrait: scores on top, the arena, then the two big buttons
      const top = safe.t + 58, bot = safe.b + (bb.offsetHeight || 104) + 26, s = Math.max(120, Math.min(Wd - 16 - safe.l - safe.r, Hd - top - bot));
      A = { x: (Wd - s) / 2, y: top + Math.max(0, (Hd - top - bot - s) / 2), s };
      const tip = $('#tip'); tip.style.left = '10px'; tip.style.right = '10px'; tip.style.top = (A.y + s + 8) + 'px'; tip.style.bottom = 'auto'; tip.style.width = '';
    } else {          // landscape: the arena in the middle, everything else at the sides
      const s = Math.max(120, Math.min(Hd - 16 - safe.t - safe.b, Wd - 300 - safe.l - safe.r));
      A = { x: (Wd - s) / 2, y: (Hd - s) / 2, s };
      const tip = $('#tip'); tip.style.left = tip.style.right = tip.style.top = tip.style.bottom = tip.style.width = '';
      $('#top').style.maxWidth = Math.max(120, A.x - 8) + 'px';
      return;
    }
    $('#top').style.maxWidth = '';
  }
  window.addEventListener('resize', resize); resize();

  const cx = c => (c % W) + 0.5, cy = c => ((c / W) | 0) + 0.5;
  function trailPath(tr, n) { const p = new Path2D(); for (let i = 0; i < n; i++) { const v = tr[i], c = v >= HOPF ? v - HOPF : v; if (i === 0 || v >= HOPF) p.moveTo(cx(c), cy(c)); else p.lineTo(cx(c), cy(c)); if (i === n - 1 || tr[i + 1] >= HOPF) p.lineTo(cx(c) + 0.001, cy(c)); } return p; }
  function ribbon(q, path, c) {
    q.lineCap = q.lineJoin = 'round';
    q.strokeStyle = `rgba(${SOFT[c]},0.17)`; q.lineWidth = 1.9; q.stroke(path);
    q.strokeStyle = `rgba(${SOFT[c]},0.3)`; q.lineWidth = 1.15; q.stroke(path);
    q.strokeStyle = COL[c]; q.lineWidth = 0.62; q.stroke(path);
    if (c === 0) { q.strokeStyle = CORE[0]; q.lineWidth = 0.2; q.stroke(path); }
    else { q.setLineDash([0.001, 0.62]); q.strokeStyle = CORE[1]; q.lineWidth = 0.24; q.stroke(path); q.setLineDash([]); }
  }
  // the painted trails so far live on their own canvas and are only repainted when they grow
  function paintLayer(S, me) {
    const px = Math.max(40, Math.round(A.s * dpr));
    const key = [S.seed, S.round, px, me, S.p[0].tr.length, S.p[1].tr.length, S.p[0].al, S.p[1].al, S.p[0].tr.slice(-5).join('.'), S.p[1].tr.slice(-5).join('.')].join('|');
    if (key === layerKey) return; layerKey = key;
    if (!layer) layer = document.createElement('canvas');
    if (layer.width !== px) { layer.width = layer.height = px; }
    const q = layer.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, px, px); q.scale(px / W, px / W);
    for (let i = 0; i < 2; i++) {
      const p = S.p[i], c = i === me ? 0 : 1, n = p.al && p.tr.length > 1 ? p.tr.length - 1 : p.tr.length;
      ribbon(q, trailPath(p.tr, n), c);
      for (let k = 1; k < n; k++) if (p.tr[k] >= HOPF) hopArc(q, p.tr[k - 1] % HOPF, p.tr[k] - HOPF, c, 1);
    }
  }
  function hopArc(q, a, b, c, f) {
    const ax = cx(a), ay = cy(a), bx = cx(b), by = cy(b); q.fillStyle = COL[c];
    for (let k = 1; k <= 5; k++) { const t = k / 6; if (t > f) break; const lift = Math.sin(t * Math.PI) * 0.5; q.beginPath(); q.arc(ax + (bx - ax) * t - (by - ay) * lift * 0.25, ay + (by - ay) * t - (bx - ax) * lift * 0.25, 0.13, 0, 7); q.fill(); }
  }
  // where a sparkler is drawn: gliding from its last square to its current one
  function headPos(S, p, frac) {
    const n = p.tr.length, v = p.tr[n - 1], c = v >= HOPF ? v - HOPF : v;
    if (n < 2 || !p.al) return { x: cx(c), y: cy(c), f: 1, hop: false, from: c };
    const a = p.tr[n - 2] % HOPF, moving = S.ph === 'play' && !G.paused;
    const f = Math.max(0, Math.min(1, (p.ct + (moving ? (p.bo ? RUN : WALK) * frac : 0)) / SPD));
    return { x: cx(a) + (cx(c) - cx(a)) * f, y: cy(a) + (cy(c) - cy(a)) * f, f, hop: v >= HOPF, from: a };
  }
  function drawArena(S, me, t, dt, frac, o) {
    const s = A.s, u = s / W;
    paintLayer(S, me);
    g.save();
    let ox = A.x, oy = A.y; if (G.shake > 0 && !o.demo) { ox += (Math.random() - 0.5) * 14 * G.shake; oy += (Math.random() - 0.5) * 14 * G.shake; }
    g.translate(ox, oy);
    // the photo frame
    g.fillStyle = '#050413c4'; g.fillRect(0, 0, s, s);
    const fg = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.75); fg.addColorStop(0, '#2a226422'); fg.addColorStop(1, '#00000000'); g.fillStyle = fg; g.fillRect(0, 0, s, s);
    g.lineWidth = Math.max(2, u * 0.45); g.strokeStyle = '#f3ead7'; g.shadowColor = '#f3ead799'; g.shadowBlur = 10; g.strokeRect(-g.lineWidth / 2, -g.lineWidth / 2, s + g.lineWidth, s + g.lineWidth); g.shadowBlur = 0;
    if (me === 1) { g.translate(s, s); g.rotate(Math.PI); }
    g.scale(u, u);
    // lanterns
    for (const ob of S.ob) {
      const x = ob % W, y = (ob / W) | 0, pul = 0.85 + 0.15 * Math.sin(t * 2.2 + ob);
      const gl = g.createRadialGradient(x + 1, y + 1, 0.3, x + 1, y + 1, 2.6); gl.addColorStop(0, `rgba(94,234,212,${0.3 * pul})`); gl.addColorStop(1, 'rgba(94,234,212,0)'); g.fillStyle = gl; g.fillRect(x - 2, y - 2, 6, 6);
      g.fillStyle = '#0b3b40'; rr(x + 0.08, y + 0.08, 1.84, 1.84, 0.45); g.fill();
      const lg = g.createLinearGradient(x, y, x, y + 2); lg.addColorStop(0, '#b6fff3'); lg.addColorStop(1, '#2fa39a'); g.fillStyle = lg; rr(x + 0.22, y + 0.22, 1.56, 1.56, 0.36); g.fill();
      g.strokeStyle = '#0b3b4066'; g.lineWidth = 0.08; g.beginPath(); g.moveTo(x + 0.75, y + 0.25); g.lineTo(x + 0.75, y + 1.75); g.moveTo(x + 1.25, y + 0.25); g.lineTo(x + 1.25, y + 1.75); g.stroke();
      g.fillStyle = `rgba(255,255,255,${0.55 * pul})`; g.beginPath(); g.arc(x + 1, y + 1, 0.3, 0, 7); g.fill();
    }
    g.imageSmoothingEnabled = true; g.drawImage(layer, 0, 0, W, H);
    // the newest stretch of each trail, and the sparklers
    const heads = [];
    for (let i = 0; i < 2; i++) {
      const p = S.p[i], c = i === me ? 0 : 1, hp = headPos(S, p, frac); heads.push(hp);
      if (!p.al) continue;
      if (p.tr.length > 1) {
        if (hp.hop) hopArc(g, hp.from, p.tr[p.tr.length - 1] - HOPF, c, hp.f);
        else { const path = new Path2D(); path.moveTo(cx(hp.from), cy(hp.from)); path.lineTo(hp.x, hp.y); ribbon(g, path, c); }
      }
      const lift = hp.hop ? 1 + Math.sin(hp.f * Math.PI) * 0.8 : 1, R = (p.bo ? 2.9 : 2.3) * lift;
      const hg = g.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, R); hg.addColorStop(0, 'rgba(255,255,255,0.95)'); hg.addColorStop(0.18, `rgba(${SOFT[c]},0.85)`); hg.addColorStop(0.5, `rgba(${SOFT[c]},0.22)`); hg.addColorStop(1, `rgba(${SOFT[c]},0)`);
      g.fillStyle = hg; g.beginPath(); g.arc(hp.x, hp.y, R, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 0.09; g.lineCap = 'round'; g.beginPath();
      for (let k = 0; k < 7; k++) { const a = Math.random() * 6.283, r1 = 0.3 * lift, r2 = (0.7 + Math.random() * 0.9) * lift; g.moveTo(hp.x + Math.cos(a) * r1, hp.y + Math.sin(a) * r1); g.lineTo(hp.x + Math.cos(a) * r2, hp.y + Math.sin(a) * r2); }
      g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(hp.x, hp.y, 0.36 * lift, 0, 7); g.fill();
      if (S.ph === 'play' && !G.paused) { const n = p.bo ? 3 : 1; for (let k = 0; k < n; k++) if (Math.random() < 0.8) { const a = Math.random() * 6.283, v = 1.5 + Math.random() * 4; G.fx.push({ x: hp.x, y: hp.y, vx: Math.cos(a) * v - DX[p.d] * 3, vy: Math.sin(a) * v - DY[p.d] * 3, life: 0, max: 0.25 + Math.random() * 0.35, col: Math.random() < 0.4 ? '#ffffff' : COL[c], size: 0.1, drag: 3 }); } }
    }
    // sparks and fireworks
    for (let k = G.fx.length - 1; k >= 0; k--) {
      const f = G.fx[k]; f.life += dt; if (f.life >= f.max) { G.fx.splice(k, 1); continue; }
      const a = 1 - f.life / f.max;
      if (f.ring) { g.strokeStyle = f.col; g.globalAlpha = a * (o.alpha || 1); g.lineWidth = 0.35 * a + 0.05; g.beginPath(); g.arc(f.x, f.y, 0.5 + f.life / f.max * 6, 0, 7); g.stroke(); g.globalAlpha = o.alpha || 1; continue; }
      const k2 = Math.exp(-f.drag * dt); f.vx *= k2; f.vy *= k2; f.x += f.vx * dt; f.y += f.vy * dt;
      g.globalAlpha = a * (o.alpha || 1); g.strokeStyle = f.col; g.lineWidth = f.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - f.vx * 0.04, f.y - f.vy * 0.04); g.stroke();
    }
    g.globalAlpha = o.alpha || 1;
    if (G.fx.length > 400) G.fx.splice(0, G.fx.length - 400);
    g.restore();
    // before the start: show which one is you
    if (!o.demo && S.ph === 'ready') {
      const hp = heads[me], sx = A.x + (me === 1 ? W - hp.x : hp.x) * u, sy = A.y + (me === 1 ? H - hp.y : hp.y) * u, pul = 0.5 + 0.5 * Math.sin(t * 6);
      g.strokeStyle = COL[0]; g.lineWidth = 2.5; g.globalAlpha = 0.5 + 0.5 * pul; g.beginPath(); g.arc(sx, sy, u * (1.8 + pul * 0.8), 0, 7); g.stroke(); g.globalAlpha = 1;
      g.font = `900 ${Math.max(13, u * 1.5)}px Nunito,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 4; g.strokeStyle = '#000b'; g.strokeText('You', sx, sy - u * 3.2); g.fillStyle = COL[0]; g.fillText('You', sx, sy - u * 3.2);
      g.fillStyle = COL[0]; g.beginPath(); g.moveTo(sx, sy - u * 5.6 - 12); g.lineTo(sx - u * 0.9, sy - u * 4.6 - 12); g.lineTo(sx + u * 0.9, sy - u * 4.6 - 12); g.closePath(); g.fill();
    }
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- the loop ---------- */
  function tick() {
    if (!G.mode) { demoTick(); return; }
    if (G.mode === 'cpu' && G.S && !G.paused) { SIM.step(G.S, [myInput(), SIM.cpu(G.S, 1, G.lv, G.mem)]); onEvents(G.S.ev); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(myInput()); if (S) G.S = S; }
    const S = G.S; if (S && S.ph === 'over' && S.pt >= 40 && !G.ended) matchOver(S.win);
  }
  let last = performance.now();
  const dots = n => '<span class="dots">' + '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(WIN - n) + '</span>';
  function render(now, frac) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.drawImage(bg, 0, 0, Wd, Hd);
    if (!G.mode || !G.S) {
      if (G.mode) return;
      const s = Math.min(Wd, Hd) * 0.94; A = { x: (Wd - s) / 2, y: (Hd - s) / 2, s };
      g.globalAlpha = 0.8; drawArena(G.demo.S, 0, t, dt, frac, { demo: true, alpha: 0.8 }); g.globalAlpha = 1; return;
    }
    const S = G.S, me = G.me, p = S.p[me];
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
    drawArena(S, me, t, dt, frac, {});
    if (G.flash > 0) { g.fillStyle = `rgba(255,255,255,${G.flash * 0.5})`; g.fillRect(0, 0, Wd, Hd); G.flash = Math.max(0, G.flash - dt); }
    // HUD
    const key = S.score[0] + '|' + S.score[1] + '|' + them() + '|' + me;
    if (key !== hudKey) { hudKey = key; $('#sMe').innerHTML = 'You' + dots(S.score[me]); $('#sThem').innerHTML = dots(S.score[1 - me]) + ' <span class="who">' + them().replace(/[&<>]/g, '') + '</span>'; }
    const pct = Math.round(p.bm / BOOST * 100); bb.querySelector('.fill').style.height = pct + '%'; bb.classList.toggle('on', !!p.bo); bb.classList.toggle('low', pct < 20);
    if (p.bo && !G.boostWas) SFX.boost(); G.boostWas = p.bo;
    hb.classList.toggle('used', !p.hop); $('#hopNote').textContent = p.hop ? (p.hq ? 'ready…' : '1 left') : 'used';
    if (S.ph === 'ready') { const s = Math.ceil((READY - S.pt) / 60); if (s !== G.cnt) { G.cnt = s; if (s > 0 && scr === null) { banner(String(s), 700); SFX.tick(); } } } else G.cnt = 0;
    if (S.ph === 'gap' && G.bRound !== S.round && S.pt >= (G.mode === 'online' ? 12 : 1)) {
      G.bRound = S.round; const w = S.rw, fin = w >= 0 && S.score[w] >= WIN;
      if (!fin) setTimeout(() => { if (G.mode && scr === null) banner(w < 0 ? 'Both fizzled out!' : w === me ? 'Round to you!' : `${them()} takes the round`, 1500, w === me ? COL[0] : w < 0 ? '#fff' : COL[1]); }, 350);
    }
    const tip = S.round === 0 && (S.ph === 'ready' || (S.ph === 'play' && S.pt < 240)) ? (coarse ? 'Swipe anywhere to steer. Don\'t touch any light.' : 'Arrow keys steer. Space boosts. X hops. Don\'t touch any light.') : '';
    if ($('#tip').textContent !== tip) $('#tip').textContent = tip;
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    const nl = G.mode === 'online' ? N.netLine() : ''; if ($('#net').textContent !== nl) $('#net').textContent = nl;
  }
  window.__lt = { G, SIM, IN, get scr() { return scr; }, get N() { return N; }, get A() { return A; }, pushDir, myInput, setAuto(lv) { G.auto = lv; G.amem = {}; } };
  D.loop(tick, render);
  Look.icons();
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
