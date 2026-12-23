/* Rooftop Rush: drawing, controls, menus, solo runs and two-phone races
   (rollback via ../common/duel.js; the rules live in sim.js). */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.RRS, { $, Snd } = D, { K, P, PN, READY, TMAX, LIVES } = SIM;
  Snd.init('rrush-sound');
  const rec = D.records('rrush-rec');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  if (coarse) $('#howKeys').hidden = true;
  const PAL = ['#ff5fa2', '#19c3c8', '#ffb81c', '#9bdc3c', '#a66bff', '#ff7b54', '#3fa9ff'];
  const DARK = ['#c22a6e', '#0b8a8e', '#c98200', '#5f9a14', '#6a35c9', '#c9481f', '#1b6fc2'];
  const ME = { body: '#ff4f9a', trim: '#ffd23f', skin: '#c98a5a', hair: '#2a1245', scarf: '#ffd23f' };
  const FR = { body: '#12c4c0', trim: '#ffffff', skin: '#c98a5a', hair: '#2a1245', scarf: '#ffffff' };

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(560, 0, 0.06, 'triangle', 0.12); },
    tick() { Snd.tone(620, 0, 0.09, 'square', 0.07); },
    go() { Snd.tone(880, 0, 0.25, 'square', 0.09); Snd.tone(1320, 0.03, 0.3, 'sine', 0.1); },
    jump() { Snd.tone(380, 0, 0.12, 'sine', 0.13, 760); },
    dj() { Snd.tone(620, 0, 0.12, 'sine', 0.13, 1100); },
    land() { Snd.noise(0, 0.07, 0.07, 500); },
    slide() { Snd.noise(0, 0.22, 0.07, 1800, 'bandpass'); },
    coin(n) { Snd.tone(900 + (n % 8) * 70, 0, 0.07, 'triangle', 0.1); },
    kite() { [880, 1100, 1320, 1760].forEach((f, i) => Snd.tone(f, i * 0.06, 0.16, 'triangle', 0.13)); },
    crate() { [520, 780, 1040].forEach((f, i) => Snd.tone(f, i * 0.07, 0.14, 'square', 0.08)); },
    hit() { Snd.noise(0, 0.3, 0.35, 700); Snd.tone(170, 0, 0.3, 'sawtooth', 0.18, 70); },
    fall() { Snd.tone(700, 0, 0.5, 'sine', 0.16, 120); },
    save() { Snd.tone(500, 0, 0.2, 'triangle', 0.14, 1000); },
    monkey() { [700, 900, 700, 900].forEach((f, i) => Snd.tone(f, i * 0.07, 0.07, 'square', 0.08)); },
    slip() { Snd.tone(900, 0, 0.3, 'sine', 0.12, 300); },
    bounce() { Snd.tone(200, 0, 0.3, 'sine', 0.2, 900); },
    zip() { Snd.noise(0, 0.7, 0.1, 2400, 'bandpass'); Snd.tone(500, 0, 0.7, 'sawtooth', 0.04, 900); },
    trick() { Snd.tone(300, 0, 0.2, 'square', 0.1, 150); },
    win() { [660, 880, 1100, 1320].forEach((f, i) => Snd.tone(f, i * 0.11, 0.25, 'triangle', 0.16)); },
    lose() { [420, 330, 250].forEach((f, i) => Snd.tone(f, i * 0.16, 0.3, 'sawtooth', 0.09)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  let bannerT = 0;
  function banner(t, ms, color, sub) {
    const b = $('#banner'); b.textContent = t; b.style.color = color || '';
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms || 1400);
  }

  /* ---------- missions (solo) ---------- */
  const MISS = [
    ['m', 200, 'Run 200 m'], ['cn', 25, 'Collect 25 kites in one run'], ['ln', 2, 'Slide under 2 washing lines'],
    ['pu', 2, 'Open 2 gift boxes'], ['m', 400, 'Run 400 m'], ['bn', 2, 'Bounce on 2 charpais'],
    ['cn', 60, 'Collect 60 kites in one run'], ['zn', 2, 'Ride 2 zip-lines'], ['ln', 5, 'Slide under 5 washing lines'],
    ['kt', 1, 'Catch a golden kite'], ['m', 700, 'Run 700 m'], ['cn', 100, 'Collect 100 kites in one run'],
    ['pu', 5, 'Open 5 gift boxes'], ['zn', 4, 'Ride 4 zip-lines'], ['m', 1000, 'Run 1000 m'],
    ['bn', 5, 'Bounce on 5 charpais'], ['kt', 2, 'Catch 2 golden kites'], ['m', 1500, 'Run 1500 m'], ['cn', 160, 'Collect 160 kites in one run'], ['m', 2000, 'Run 2000 m']
  ];
  let ms = D.ls.get('rrush-miss', null); if (!ms || !Array.isArray(ms.cur)) ms = { cur: [0, 1, 2], next: 3, done: 0 };
  let best = D.ls.get('rrush-best', null) || {};
  const mval = (r, k) => k === 'm' ? (r.x / 1000) | 0 : r[k];
  function missList(el, r) {
    el.textContent = '';
    for (const id of ms.cur) {
      if (id >= MISS.length) continue; const m = MISS[id], li = document.createElement('li'), b = document.createElement('b');
      const v = r ? Math.min(m[1], mval(r, m[0])) : 0; li.textContent = m[2]; b.textContent = r ? (v >= m[1] ? 'Done!' : v + ' / ' + m[1]) : ''; if (r && v >= m[1]) li.className = 'done'; li.appendChild(b); el.appendChild(li);
    }
    if (!el.children.length) { const li = document.createElement('li'); li.textContent = 'All missions done. You own these roofs.'; el.appendChild(li); }
  }
  function missSettle(r) {
    let n = 0; ms.cur = ms.cur.map(id => { if (id < MISS.length && mval(r, MISS[id][0]) >= MISS[id][1]) { n++; ms.done++; return ms.next++; } return id; });
    D.ls.set('rrush-miss', ms); return n;
  }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, v0: 110, paused: false, ended: false, demo: null, auto: null, amem: {}, fx: [], shake: 0, flash: 0, cnt: 0, w: [0, 0], matchDone: false, hintT: 0, coinN: 0, zoom: 1 };
  let Wd = 0, Hd = 0, dpr = 1, u = 40, baseY = 300, fracX = 0.22;
  const cam = { x: 0, y: 800 };
  const SCREENS = ['home', 'how', 'soloSet', 'online', 'pause', 'over'];
  let scr = 'home', hudKey = '', chipKey = '';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Friend';
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;

  /* ---------- controls: held state and press counters, so a skipped network frame cannot lose a press ---------- */
  const IN = { jh: 0, sh: 0, js: 0, ss: 0, is: 0 };
  function resetInput() { IN.jh = 0; IN.sh = 0; $('#slideBtn').classList.remove('on'); }
  const playing = () => scr === null && G.S && G.mode;
  function jumpDown() { if (!playing()) return; IN.js = (IN.js + 1) & 3; IN.jh = 1; }
  function jumpUp() { IN.jh = 0; }
  function slideDown() { if (!playing()) return; IN.ss = (IN.ss + 1) & 3; IN.sh = 1; $('#slideBtn').classList.add('on'); }
  function slideUp() { IN.sh = 0; $('#slideBtn').classList.remove('on'); }
  function trick() { if (!playing()) return; IN.is = (IN.is + 1) & 3; }
  function myInput() {
    const S = G.S; if (!S) return 0;
    if (G.auto != null) return (SIM.auto(S, G.me, G.amem, G.auto) & 63) | (IN.is << 6);   // test hook: the bot runs, tricks still come from the button
    return (IN.jh ? 1 : 0) | (IN.sh ? 2 : 0) | (IN.js << 2) | (IN.ss << 4) | (IN.is << 6);
  }
  const cv = $('#cv'), g = cv.getContext('2d');
  const touches = new Map();   // pointer id -> {y, kind}
  cv.addEventListener('pointerdown', e => { Snd.audio(); if (!playing()) return; e.preventDefault(); touches.set(e.pointerId, { y: e.clientY, kind: 'j' }); jumpDown(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (!t || t.kind !== 'j') return; if (e.clientY - t.y > 28) { t.kind = 's'; jumpUp(); slideDown(); } });
  const endTouch = e => { const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId); if (t.kind === 'j') jumpUp(); else slideUp(); };
  cv.addEventListener('pointerup', endTouch); cv.addEventListener('pointercancel', endTouch);
  const sb = $('#slideBtn'), tb = $('#trickBtn');
  sb.addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); slideDown(); try { sb.setPointerCapture(e.pointerId); } catch (x) {} });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sb.addEventListener(ev, slideUp);
  tb.addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); trick(); });
  for (const el of [sb, tb, cv]) el.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape' && scr === null) { pause(); return; }
    if (scr !== null) return;
    const k = e.key;
    if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); if (!e.repeat) jumpDown(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); if (!e.repeat) slideDown(); }
    else if ((k === 'x' || k === 'X' || k === 'Shift' || k === 'Enter') && !e.repeat) trick();
  });
  window.addEventListener('keyup', e => { const k = e.key; if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') jumpUp(); else if (k === 'ArrowDown' || k === 's' || k === 'S') slideUp(); });
  window.addEventListener('blur', () => { touches.clear(); resetInput(); });

  /* ---------- runs ---------- */
  function startRun(mode, S) {
    G.mode = mode; G.S = S; G.amem = {}; G.ended = false; G.paused = false; G.fx = []; G.cnt = 0; G.shake = 0; G.flash = 0; G.hintT = 0; G.coinN = 0;
    cam.x = S.r[G.me].x; cam.y = S.r[G.me].y; touches.clear(); resetInput(); hudKey = ''; chipKey = '';
    $('#pTime').hidden = $('#pThem').hidden = mode !== 'online'; tb.hidden = true;
    $('#jumpHint').textContent = coarse ? 'Tap anywhere to jump' : 'Space jumps · Down slides'; $('#jumpHint').style.opacity = 1;
    show(null); layout();
  }
  function puff(x, y, n, col, sp, up) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = (0.3 + Math.random()) * sp; G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v * (up || 1), life: 0, max: 0.35 + Math.random() * 0.4, col, size: 0.1 + Math.random() * 0.12 }); } if (G.fx.length > 260) G.fx.splice(0, G.fx.length - 260); }
  function onEvents(evs) {
    const S = G.S; if (!S || !G.mode) return; const me = G.me;
    for (const e of evs) {
      const mine = e.i === me, r = S.r[e.i] || S.r[0];
      if (e.t === 'go') { SFX.go(); banner('Go!', 800, '#fff'); }
      else if (e.t === 'over') { /* handled when the state says so */ }
      else if (e.t === 'smoke') { if (mine) { SFX.trick(); banner('Smoke bomb away!', 1100, '#fff'); } else { SFX.trick(); banner('Smoke!', 1500, '#ff4f9a', them() + ' threw a smoke bomb.'); } }
      else if (e.t === 'peel') { if (mine) { SFX.trick(); banner('Peel dropped!', 1000, '#fff'); } else banner('Watch out!', 1200, '#ff4f9a', them() + ' dropped a banana peel.'); }
      else if (!mine) continue;
      else if (e.t === 'jump') SFX.jump();
      else if (e.t === 'dj') { SFX.dj(); puff(r.x, r.y, 6, '#ffffff', 2500); }
      else if (e.t === 'land') { SFX.land(); puff(r.x, r.y, 5, '#fff3d6', 1800, 0.5); }
      else if (e.t === 'slide') SFX.slide();
      else if (e.t === 'coin') { SFX.coin(G.coinN++); }
      else if (e.t === 'kite') { SFX.kite(); banner('Golden kite! +5', 1100); puff(r.x, r.y + 1500, 18, '#ffd23f', 4000); }
      else if (e.t === 'crate') { SFX.crate(); banner(PN[e.k] + '!', 1300, '#9bdc3c', ['', 'Kites fly to you.', 'It saves you once.', 'Faster, and no slipping.', 'Everything slows down.', 'Tap Trick to drop it for ' + them() + '.', 'Tap Trick to blind ' + them() + '.'][e.k]); puff(r.x, r.y + 800, 14, '#9bdc3c', 3500); }
      else if (e.t === 'hit') { SFX.hit(); G.shake = 0.35; G.flash = 0.2; D.vib([60, 40, 90]); banner(e.k === K.TANK ? 'Ouch! Water tank' : 'Tangled in the washing!', 1100, '#ff4f9a'); }
      else if (e.t === 'fall') { SFX.fall(); G.shake = 0.3; D.vib(120); banner('You fell!', 1100, '#ff4f9a'); }
      else if (e.t === 'shield') { SFX.save(); banner('Umbrella saved you!', 1100, '#9bdc3c'); }
      else if (e.t === 'monkey') { SFX.monkey(); banner(e.n ? 'Monkey took ' + e.n + (e.n === 1 ? ' kite!' : ' kites!') : 'Cheeky monkey!', 1100, '#ff7b54'); }
      else if (e.t === 'slip') { SFX.slip(); banner('Slipped!', 900, '#3fa9ff'); }
      else if (e.t === 'peeled') { SFX.slip(); D.vib(60); banner('Banana peel!', 1100, '#ffd23f'); }
      else if (e.t === 'bounce') { SFX.bounce(); puff(r.x, r.y, 8, '#ffffff', 2500); }
      else if (e.t === 'zip') SFX.zip();
    }
  }
  function runOver() {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, me = G.me, r = S.r[me], m = (r.x / 1000) | 0;
    $('#ovMiss').textContent = ''; $('#ovWait').hidden = true; $('#ovAgain').disabled = false;
    if (G.mode === 'solo') {
      const was = best[G.v0] || 0, nb = m > was; if (nb) { best[G.v0] = m; D.ls.set('rrush-best', best); }
      $('#ovHead').textContent = nb && was ? 'New best!' : 'Good run!'; $('#ovScore').textContent = m + ' m';
      $('#ovLine').textContent = r.cn + ' kites' + (nb ? (was ? ' · your old best was ' + was + ' m' : ' · your first run at this speed') : ' · your best is ' + was + ' m');
      missList($('#ovMiss'), r); const n = missSettle(r);
      $('#ovRec').textContent = n ? (n === 1 ? 'Mission done! A new one is waiting.' : n + ' missions done! New ones are waiting.') : '';
      $('#ovAgain').textContent = 'Run again'; if (nb || n) SFX.win(); else SFX.lose();
    } else {
      const w = S.win, won = w === me, o = S.r[1 - me], tn = them();
      if (w >= 0) G.w[won ? 0 : 1]++;
      const over = G.w[0] >= 2 || G.w[1] >= 2; G.matchDone = over;
      $('#ovHead').textContent = over ? (G.w[0] >= 2 ? 'You win the match!' : tn + ' wins the match') : w < 0 ? 'A dead heat!' : won ? 'You win the race!' : tn + ' wins the race';
      $('#ovScore').textContent = G.w[0] + ' – ' + G.w[1];
      const why = !o.al && r.al ? tn + ' ran out of hearts.' : !r.al && o.al ? 'You ran out of hearts.' : 'You ran ' + m + ' m, ' + tn + ' ran ' + ((o.x / 1000) | 0) + ' m.';
      $('#ovLine').textContent = why;
      let line = '';
      if (over && N.them && N.them.id) { const q = rec.friend(N.them.id, N.them.name, G.w[0] >= 2); line = 'Your matches against ' + N.them.name + ': ' + q.w + ' won, ' + q.l + ' lost.'; }
      $('#ovRec').textContent = line; $('#ovAgain').textContent = over ? 'New match' : 'Next race';
      if (won) SFX.win(); else SFX.lose();
    }
    touches.clear(); resetInput(); show('over');
  }
  document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(+b.dataset.v); });
  function startSolo(v0, seed) { G.v0 = v0; G.me = 0; startRun('solo', SIM.newRun(seed || newSeed(), { v0 })); }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'solo') startSolo(G.v0); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; $('#ovWait').textContent = 'Waiting for your friend…'; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  const N = D.Online({
    app: 'rooftop-rush-v1', proto: 1, game: 'Rooftop Rush', invite: 'Race me at Rooftop Rush!',
    onPeer() { G.w = [0, 0]; G.matchDone = false; $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); if (m.t === 'ready' && scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = them() + ' is ready for the next race.'; $('#ovWait').hidden = false; } },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) { G.me = N.side; if (G.matchDone) { G.w = [0, 0]; G.matchDone = false; } startRun('online', SIM.newRun(m.seed, { duel: 1 })); return { state: G.S, step: SIM.step, onEvents }; }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? 'Your matches against ' + fn + ': ' + r.w + ' won, ' + r.l + ' lost.' : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? 'Waiting for ' + fn + ' to be ready…' : N.readyThem ? fn + ' is ready. Tap “I\'m ready”.' : 'Connected to ' + fn + '. Tap “I\'m ready” to start.');
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };

  /* ---------- menus ---------- */
  function soloScreen() { for (const v of [90, 110, 130]) $('#best' + v).textContent = best[v] ? 'Best ' + best[v] + ' m' : 'Not run yet'; missList($('#missList'), null); $('#missDone').textContent = ms.done ? '(' + ms.done + ' done)' : ''; show('soloSet'); }
  $('#goSolo').onclick = () => { SFX.ui(); soloScreen(); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#soloBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { SFX.ui(); touches.clear(); resetInput(); $('#pauseNote').textContent = G.mode === 'online' ? 'The race keeps going while this menu is open.' : 'The run is stopped.'; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.paused = false; $('#onReady').hidden = true; show('home'); newDemo(); }
  setSound(Snd.on);

  /* ---------- the title scene: a computer runner ---------- */
  function newDemo() { const S = SIM.newRun(newSeed(), { v0: 105 }); S.pt = READY - 2; G.demo = { S, m: {} }; G.fx = []; cam.x = S.r[0].x; cam.y = S.r[0].y; }
  newDemo();
  function demoTick() { const d = G.demo; SIM.step(d.S, [SIM.auto(d.S, 0, d.m, 99)]); if (d.S.ph === 'over' || d.S.t > 60 * 45) newDemo(); }

  /* ---------- drawing ---------- */
  let sky = null;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); Wd = cv.clientWidth; Hd = cv.clientHeight; cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr);
    // the sky, sun and haze are painted once, at screen size
    sky = document.createElement('canvas'); sky.width = cv.width; sky.height = cv.height; const q = sky.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, cv.height);
    gr.addColorStop(0, '#0f9be6'); gr.addColorStop(0.45, '#4fd0f5'); gr.addColorStop(0.78, '#ffe9a6'); gr.addColorStop(1, '#ffb37a'); q.fillStyle = gr; q.fillRect(0, 0, cv.width, cv.height);
    q.scale(dpr, dpr); const sx = Wd * 0.78, sy = Hd * 0.3, sg = q.createRadialGradient(sx, sy, 4, sx, sy, Math.max(Wd, Hd) * 0.5); sg.addColorStop(0, '#fff7c4ee'); sg.addColorStop(0.08, '#fff2a8aa'); sg.addColorStop(0.4, '#ffe9a622'); sg.addColorStop(1, '#ffe9a600'); q.fillStyle = sg; q.fillRect(0, 0, Wd, Hd);
    q.fillStyle = '#fffbe0'; q.beginPath(); q.arc(sx, sy, Math.min(Wd, Hd) * 0.07, 0, 7); q.fill();
    layout();
  }
  function layout() { const land = Wd > Hd; u = land ? Math.max(26, Math.min(Wd / 17, Hd / 7.2)) : Wd / 12.5; baseY = Hd * (land ? 0.7 : 0.62); fracX = land ? 0.22 : 0.2; }
  window.addEventListener('resize', resize); resize();
  const X = x => (x - cam.x) * u / 1000, Y = y => baseY - (y - cam.y) * u / 1000;
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const hsh = (a, b) => SIM.mix(a | 0, b | 0);
  function kiteShape(x, y, s, col, col2, sway) {
    g.save(); g.translate(x, y); g.rotate(sway || 0);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, 0); g.lineTo(0, s * 1.05); g.lineTo(-s * 0.72, 0); g.closePath(); g.fillStyle = col; g.fill();
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, 0); g.lineTo(0, 0); g.closePath(); g.fillStyle = col2; g.fill();
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s * 1.05); g.lineTo(-s * 0.72, 0); g.closePath(); g.fill();
    g.lineWidth = Math.max(1, s * 0.09); g.strokeStyle = '#2a1245'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, 0); g.lineTo(0, s * 1.05); g.lineTo(-s * 0.72, 0); g.closePath(); g.stroke();
    g.restore();
  }
  function backdrop(t, seed) {
    g.drawImage(sky, 0, 0, Wd, Hd);
    // clouds
    g.fillStyle = '#ffffffcc';
    for (let i = 0; i < 5; i++) { const cx = ((i * 331 - cam.x * 0.004 - t * 3) % (Wd + 300) + Wd + 300) % (Wd + 300) - 150, cy = Hd * (0.08 + (i * 37 % 20) / 100), s = 18 + (i * 13 % 16); g.beginPath(); g.arc(cx, cy, s, 0, 7); g.arc(cx + s, cy + 4, s * 0.8, 0, 7); g.arc(cx - s, cy + 5, s * 0.7, 0, 7); g.fill(); }
    // kites in the sky
    for (let i = 0; i < 9; i++) {
      const kx = ((i * 211 - cam.x * 0.012 + Math.sin(t * 0.4 + i) * 20) % (Wd + 120) + Wd + 120) % (Wd + 120) - 60, ky = Hd * (0.06 + (i * 53 % 34) / 100) + Math.sin(t * 0.9 + i * 2) * 6, s = 7 + (i % 3) * 3;
      g.strokeStyle = '#ffffff99'; g.lineWidth = 1; g.beginPath(); g.moveTo(kx, ky + s); g.quadraticCurveTo(kx - 30, ky + 60, kx - 90, ky + 120); g.stroke();
      kiteShape(kx, ky, s, PAL[i % 7], DARK[i % 7], Math.sin(t + i) * 0.25);
    }
    // far town, two layers
    const hz = baseY + u * 1.2;
    for (let L = 0; L < 2; L++) {
      const f = L ? 0.32 : 0.14, bw = (L ? 2.4 : 1.7) * u, off = cam.x * u / 1000 * f, i0 = Math.floor(off / bw);
      for (let i = i0 - 1; i < i0 + Wd / bw + 2; i++) {
        const h = hsh(seed + L * 99, i), x = i * bw - off, hh = u * (L ? 1.2 + (h % 26) / 10 : 2.6 + (h % 34) / 10), top = hz - hh + (L ? u * 1.6 : 0);
        g.fillStyle = L ? ['#ff9ecb', '#8fe8e0', '#ffd27a', '#c9a8ff', '#ffb39c'][h % 5] : ['#b9a2f2', '#f2a8d4', '#9fd0f5'][h % 3];
        g.fillRect(x, top, bw + 1, Hd - top);
        if ((h >> 8) % 4 === 0) { g.beginPath(); g.arc(x + bw / 2, top, bw * 0.3, Math.PI, 0); g.fill(); g.fillRect(x + bw / 2 - 1.5, top - bw * 0.3 - 8, 3, 10); }
        else if ((h >> 8) % 4 === 1) g.fillRect(x + bw * 0.2, top - u * 0.3, bw * 0.25, u * 0.3);
        if (L) { g.fillStyle = '#ffffff55'; for (let wy = top + u * 0.3; wy < Hd; wy += u * 0.55) for (let wx = x + bw * 0.16; wx < x + bw - bw * 0.2; wx += bw * 0.3) g.fillRect(wx, wy, bw * 0.14, u * 0.24); }
      }
    }
  }
  function building(R, seed) {
    const x0 = X(R.x0), x1 = X(R.x1), top = Y(R.y), h = hsh(seed, R.n + 17), c = h % 7, w = x1 - x0;
    g.fillStyle = PAL[c]; g.fillRect(x0, top, w, Hd - top + 4);
    g.fillStyle = '#00000018'; g.fillRect(x0, top, Math.min(w, u * 0.25), Hd - top);   // a shaded edge
    g.fillStyle = '#ffffff22'; g.fillRect(x1 - u * 0.2, top, u * 0.2, Hd - top);
    // windows with shutters
    const sc = PAL[(c + 3) % 7], cols = Math.max(1, Math.floor(w / (u * 1.7))), gapx = w / cols;
    for (let ry = top + u * 0.9, row = 0; ry < Hd; ry += u * 1.55, row++) for (let i = 0; i < cols; i++) {
      const wx = x0 + gapx * (i + 0.5) - u * 0.32, k = hsh(h, row * 31 + i);
      if (wx + u < 0 || wx > Wd) continue;
      if (k % 9 === 0) continue;
      g.fillStyle = '#fff6e0'; rr(wx - 3, ry - 3, u * 0.64 + 6, u * 0.84 + 6, 5); g.fill();
      g.fillStyle = k % 3 ? '#2a1245' : '#ffd23f'; g.fillRect(wx, ry, u * 0.64, u * 0.84);
      g.fillStyle = sc; g.fillRect(wx, ry, u * 0.2, u * 0.84); g.fillRect(wx + u * 0.44, ry, u * 0.2, u * 0.84);
      if (k % 5 === 1) { g.fillStyle = PAL[(c + 5) % 7]; g.fillRect(wx - 4, ry + u * 0.84, u * 0.64 + 8, u * 0.14); }
    }
    // the roof ledge, with a painted band
    g.fillStyle = DARK[c]; g.fillRect(x0 - 3, top, w + 6, u * 0.2);
    g.fillStyle = '#fff6e0'; g.fillRect(x0 - 3, top - u * 0.07, w + 6, u * 0.1);
    g.fillStyle = PAL[(c + 2) % 7]; for (let bx = x0; bx < x1 - u * 0.2; bx += u * 0.5) g.fillRect(bx + u * 0.1, top + u * 0.24, u * 0.25, u * 0.1);
    // small things on the roof that are only for show
    if (w > u * 6) { const ax = x0 + (h >> 4) % Math.max(1, (w - u * 2) | 0) + u; g.strokeStyle = '#2a124588'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, top); g.lineTo(ax, top - u * 2.4); g.moveTo(ax - u * 0.3, top - u * 2.1); g.lineTo(ax + u * 0.3, top - u * 2.1); g.moveTo(ax - u * 0.2, top - u * 1.8); g.lineTo(ax + u * 0.2, top - u * 1.8); g.stroke(); }
  }
  function between(R, Nx, t, seed) {
    const xa = X(R.x1), ya = Y(R.y), xb = X(Nx.x0), yb = Y(Nx.y);
    if (R.zip) {
      g.strokeStyle = '#2a1245'; g.lineWidth = Math.max(2, u * 0.09); g.beginPath(); g.moveTo(xa - u * 0.15, ya); g.lineTo(xa - u * 0.15, ya - u * 1.7); g.stroke();
      const ex = X(Nx.x0 + 600); g.beginPath(); g.moveTo(ex + u * 0.3, yb); g.lineTo(ex + u * 0.3, yb - u * 1.9); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(xa - u * 0.15, ya - u * 1.6); g.lineTo(ex + u * 0.3, yb - u * 1.8); g.stroke();
      g.fillStyle = '#ffd23f'; g.strokeStyle = '#2a1245'; g.lineWidth = 2; g.beginPath(); g.moveTo(xa - u * 0.9, ya - u * 2.5); g.lineTo(xa - u * 0.15, ya - u * 2.2); g.lineTo(xa - u * 0.9, ya - u * 1.9); g.closePath(); g.fill(); g.stroke();
    } else {
      // bunting across the street
      const n = Math.max(3, Math.round((xb - xa) / (u * 0.5))), py = Math.min(ya, yb) - u * 2.9, h = hsh(seed, R.n);
      g.strokeStyle = '#2a124566'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xa, ya - u * 0.1); g.lineTo(xa, py); g.moveTo(xb, yb - u * 0.1); g.lineTo(xb, py); g.stroke();
      g.strokeStyle = '#ffffffcc'; g.beginPath(); g.moveTo(xa, py); g.quadraticCurveTo((xa + xb) / 2, py + u * 0.8, xb, py); g.stroke();
      for (let i = 1; i < n; i++) { const f = i / n, bx = xa + (xb - xa) * f, by = py + u * 0.8 * 2 * f * (1 - f) * 1.0, sw = Math.sin(t * 3 + i) * 2; g.fillStyle = PAL[(h + i) % 7]; g.beginPath(); g.moveTo(bx - u * 0.13, by); g.lineTo(bx + u * 0.13, by); g.lineTo(bx + sw, by + u * 0.3); g.closePath(); g.fill(); }
    }
  }
  function item(it, k, r, t, seed) {
    const kind = it[2], x = X(it[0]), y = Y(it[1]), got = r.gt.indexOf(k) >= 0;
    if (kind === K.COIN) { if (got || k < r.ip) return; let px = x, py = y + Math.sin(t * 4 + k) * u * 0.06; if (r.mg > 0) { const dx = X(r.x) - x, dy = Y(r.y + 700) - y, d = Math.hypot(dx, dy); if (d < u * 2.6) { const f = 1 - d / (u * 2.6); px += dx * f * 0.6; py += dy * f * 0.6; } } kiteShape(px, py, u * 0.2, PAL[k % 7], DARK[k % 7], Math.sin(t * 3 + k) * 0.3); }
    else if (kind === K.KITE) { if (got || k < r.ip) return; const py = y + Math.sin(t * 2.5) * u * 0.15; const gl = g.createRadialGradient(x, py, 2, x, py, u * 1.1); gl.addColorStop(0, '#fff7a8cc'); gl.addColorStop(1, '#fff7a800'); g.fillStyle = gl; g.fillRect(x - u * 1.2, py - u * 1.2, u * 2.4, u * 2.4); kiteShape(x, py, u * 0.5, '#ffd23f', '#ff9f1c', Math.sin(t * 2) * 0.2); g.strokeStyle = '#ff4f9a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, py + u * 0.52); g.quadraticCurveTo(x - u * 0.3, py + u * 0.8, x - u * 0.1, py + u * 1.1); g.stroke(); }
    else if (kind === K.CRATE) { if (got || k < r.ip) return; const py = y + Math.sin(t * 3 + k) * u * 0.1, s = u * 0.42; g.save(); g.translate(x, py); g.rotate(Math.sin(t * 2 + k) * 0.12); g.fillStyle = '#a66bff'; g.strokeStyle = '#2a1245'; g.lineWidth = 2.5; rr(-s, -s, s * 2, s * 2, 5); g.fill(); g.stroke(); g.fillStyle = '#ffd23f'; g.fillRect(-s * 0.2, -s, s * 0.4, s * 2); g.fillRect(-s, -s * 0.2, s * 2, s * 0.4); g.beginPath(); g.arc(-s * 0.3, -s * 1.1, s * 0.3, 0, 7); g.arc(s * 0.3, -s * 1.1, s * 0.3, 0, 7); g.fill(); g.restore(); }
    else if (kind === K.TANK) { const w = it[3] * u / 1000, h = it[4] * u / 1000; g.strokeStyle = '#2a1245'; g.lineWidth = 3; g.fillStyle = '#5a2ea6'; g.fillRect(x + w * 0.1, y - h * 0.22, w * 0.1, h * 0.22); g.fillRect(x + w * 0.8, y - h * 0.22, w * 0.1, h * 0.22); g.fillStyle = '#1b1530'; rr(x, y - h, w, h * 0.8, w * 0.22); g.fill(); g.stroke(); g.strokeStyle = '#ffffff30'; g.lineWidth = 2; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + 3, y - h + h * 0.2 * i); g.lineTo(x + w - 3, y - h + h * 0.2 * i); g.stroke(); } g.fillStyle = '#ffd23f'; rr(x + w * 0.3, y - h - h * 0.08, w * 0.4, h * 0.12, 3); g.fill(); g.strokeStyle = '#2a1245'; g.lineWidth = 2; g.stroke(); }
    else if (kind === K.LINE) { const w = it[3] * u / 1000, top = y - u * 1.62, lo = y - u * 0.8; g.strokeStyle = '#2a1245'; g.lineWidth = Math.max(3, u * 0.1); g.beginPath(); g.moveTo(x, y); g.lineTo(x, top - u * 0.1); g.moveTo(x + w, y); g.lineTo(x + w, top - u * 0.1); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, top); g.lineTo(x + w, top); g.stroke(); const n = 3, cw = (w - u * 0.2) / n; for (let i = 0; i < n; i++) { const cx = x + u * 0.1 + cw * i + 2, sw = Math.sin(t * 2.5 + i + k) * u * 0.04, c = (k + i * 2) % 7; g.fillStyle = PAL[c]; g.strokeStyle = '#2a1245'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx + cw - 4, top); g.lineTo(cx + cw - 4 + sw, lo); g.lineTo(cx + sw, lo); g.closePath(); g.fill(); g.stroke(); g.fillStyle = DARK[c]; g.fillRect(cx + 2, top + (lo - top) * 0.55, cw - 8, (lo - top) * 0.14); } }
    else if (kind === K.WET) { const w = it[3] * u / 1000; g.fillStyle = '#3fa9ff'; rr(x, y - u * 0.06, w, u * 0.16, u * 0.08); g.fill(); g.fillStyle = '#d6f2ff'; for (let i = 0; i < 4; i++) { const sx = x + w * (0.12 + i * 0.25) + Math.sin(t * 2 + i) * 3; g.fillRect(sx, y - u * 0.03, w * 0.1, u * 0.04); } const bx = x + w / 2, by = y - u * 0.75 - Math.abs(Math.sin(t * 3 + k)) * u * 0.15; g.fillStyle = '#3fa9ff'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by - u * 0.26); g.quadraticCurveTo(bx + u * 0.24, by + u * 0.08, bx, by + u * 0.2); g.quadraticCurveTo(bx - u * 0.24, by + u * 0.08, bx, by - u * 0.26); g.fill(); g.stroke(); }
    else if (kind === K.MONKEY) { if (got) return; const w = it[3] * u / 1000, cx = x + w / 2, s = u * 0.4, bob = Math.abs(Math.sin(t * 5 + k)) * u * 0.08; g.strokeStyle = '#2a1245'; g.lineWidth = 2.5; g.fillStyle = '#9a5a2c'; g.beginPath(); g.moveTo(cx + s * 0.7, y - s * 0.3); g.quadraticCurveTo(cx + s * 1.7, y - s * 0.4, cx + s * 1.3, y - s * 1.6); g.stroke(); g.beginPath(); g.ellipse(cx, y - s * 0.75 - bob, s * 0.75, s * 0.8, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(cx - s * 0.1, y - s * 1.75 - bob, s * 0.55, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#f2c9a0'; g.beginPath(); g.ellipse(cx - s * 0.2, y - s * 1.65 - bob, s * 0.34, s * 0.3, 0, 0, 7); g.fill(); g.fillStyle = '#2a1245'; g.beginPath(); g.arc(cx - s * 0.36, y - s * 1.75 - bob, s * 0.07, 0, 7); g.arc(cx - s * 0.06, y - s * 1.75 - bob, s * 0.07, 0, 7); g.fill(); g.fillStyle = '#9a5a2c'; g.beginPath(); g.arc(cx - s * 0.68, y - s * 1.8 - bob, s * 0.16, 0, 7); g.arc(cx + s * 0.46, y - s * 1.8 - bob, s * 0.16, 0, 7); g.fill(); }
    else if (kind === K.CHARPAI) { const w = it[3] * u / 1000, h = u * 0.34; g.strokeStyle = '#2a1245'; g.lineWidth = 2.5; g.fillStyle = '#b4631f'; g.fillRect(x + w * 0.04, y - h, w * 0.07, h); g.fillRect(x + w * 0.89, y - h, w * 0.07, h); g.fillStyle = '#ffe9a6'; rr(x, y - h - u * 0.1, w, u * 0.18, 4); g.fill(); g.stroke(); g.strokeStyle = '#ff4f9a'; g.lineWidth = 1.5; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x + w * i / 8 - 4, y - h - u * 0.1); g.lineTo(x + w * i / 8 + 4, y - h + u * 0.08); g.stroke(); } g.fillStyle = '#9bdc3c'; g.beginPath(); const ax = x + w / 2, ay = y - h - u * 0.5 - Math.abs(Math.sin(t * 4)) * u * 0.15; g.moveTo(ax, ay - u * 0.25); g.lineTo(ax + u * 0.2, ay); g.lineTo(ax - u * 0.2, ay); g.closePath(); g.fill(); }
    else if (kind === K.PIGEON) { const d = r.x - (it[0] - 2600); for (let j = 0; j < 4; j++) { let bx = it[0] + j * 420 - 600, by = it[1] + 60, fl = 0; if (d > 0) { const q = d * (0.8 + j * 0.12); bx += q * 0.75; by += q * 0.55; fl = 1; if (q > 12000) continue; } const px = X(bx), py = Y(by); g.fillStyle = '#7d86a8'; g.beginPath(); g.ellipse(px, py - u * 0.1, u * 0.17, u * 0.11, 0, 0, 7); g.fill(); g.beginPath(); g.arc(px + u * 0.14, py - u * 0.2, u * 0.07, 0, 7); g.fill(); if (fl) { const wv = Math.sin(t * 22 + j) * u * 0.2; g.strokeStyle = '#aab2cf'; g.lineWidth = 3; g.beginPath(); g.moveTo(px - u * 0.2, py - u * 0.12 - wv); g.lineTo(px, py - u * 0.12); g.lineTo(px + u * 0.2, py - u * 0.12 - wv); g.stroke(); } } }
  }
  function kid(r, col, alpha, t, name) {
    const x = X(r.x), y = Y(r.y), s = u; if (x < -s * 2 || x > Wd + s * 2) return;
    g.save(); g.translate(x, y); g.globalAlpha = alpha * (r.inv > 0 && ((r.inv >> 2) & 1) ? 0.4 : 1);
    const ph = r.x / 190, air = !r.g && !r.zp, lw = Math.max(3, s * 0.13); g.lineCap = 'round'; g.lineJoin = 'round';
    if (r.sn > 0) { g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-s * 0.5 - i * 6, -s * (0.3 + i * 0.35)); g.lineTo(-s * 1.3 - i * 6, -s * (0.3 + i * 0.35)); g.stroke(); } }
    if (r.mg > 0) { g.strokeStyle = '#ff4f9a88'; g.lineWidth = 2; g.beginPath(); g.arc(0, -s * 0.7, s * (1.1 + 0.2 * Math.sin(t * 8)), 0, 7); g.stroke(); }
    if (r.sl > 0) {
      g.strokeStyle = col.hair; g.lineWidth = lw; g.beginPath(); g.moveTo(-s * 0.1, -s * 0.2); g.lineTo(s * 0.5, -s * 0.08); g.moveTo(-s * 0.05, -s * 0.12); g.lineTo(s * 0.42, -s * 0.3); g.stroke();
      g.save(); g.rotate(-0.28); g.fillStyle = col.body; rr(-s * 0.62, -s * 0.5, s * 0.62, s * 0.36, s * 0.12); g.fill(); g.fillStyle = col.trim; g.fillRect(-s * 0.34, -s * 0.5, s * 0.08, s * 0.36); g.restore();
      g.fillStyle = col.skin; g.beginPath(); g.arc(-s * 0.55, -s * 0.52, s * 0.19, 0, 7); g.fill(); g.fillStyle = col.hair; g.beginPath(); g.arc(-s * 0.58, -s * 0.57, s * 0.19, Math.PI * 0.9, Math.PI * 2.05); g.fill();
    } else {
      const a = air ? 0.9 : Math.sin(ph), b = air ? -0.6 : -a, hip = -s * 0.62;
      g.strokeStyle = col.hair; g.lineWidth = lw;
      g.beginPath(); g.moveTo(0, hip); g.lineTo(a * s * 0.34, air ? hip + s * 0.34 : -Math.max(0, -a) * s * 0.1); g.moveTo(0, hip); g.lineTo(b * s * 0.34, air ? hip + s * 0.3 : -Math.max(0, -b) * s * 0.1); g.stroke();
      // scarf
      g.fillStyle = col.scarf; g.beginPath(); g.moveTo(-s * 0.05, -s * 1.12); g.lineTo(-s * 0.75, -s * (1.15 + 0.08 * Math.sin(t * 12))); g.lineTo(-s * 0.6, -s * (0.95 + 0.06 * Math.sin(t * 12 + 1))); g.closePath(); g.fill();
      g.fillStyle = col.body; rr(-s * 0.2, -s * 1.16, s * 0.42, s * 0.6, s * 0.12); g.fill(); g.fillStyle = col.trim; g.fillRect(-s * 0.2, -s * 0.7, s * 0.42, s * 0.08);
      g.strokeStyle = col.skin; g.lineWidth = lw * 0.85; g.beginPath();
      if (r.zp) { g.moveTo(0, -s * 1.05); g.lineTo(s * 0.05, -s * 1.5); } else { g.moveTo(0, -s * 1.02); g.lineTo(-b * s * 0.3 + s * 0.05, -s * (air ? 1.35 : 0.8)); }
      g.stroke();
      g.fillStyle = col.skin; g.beginPath(); g.arc(s * 0.04, -s * 1.32, s * 0.2, 0, 7); g.fill();
      g.fillStyle = col.hair; g.beginPath(); g.arc(s * 0.02, -s * 1.37, s * 0.2, Math.PI * 0.95, Math.PI * 2.1); g.fill();
      g.fillStyle = '#2a1245'; g.beginPath(); g.arc(s * 0.13, -s * 1.31, s * 0.03, 0, 7); g.fill();
    }
    if (r.sh > 0) { const uy = -s * (r.sl > 0 ? 0.95 : 1.75); g.strokeStyle = '#2a1245'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, uy + s * 0.4); g.lineTo(0, uy); g.stroke(); g.fillStyle = '#9bdc3c'; g.beginPath(); g.arc(0, uy, s * 0.55, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); }
    if (name) { g.globalAlpha = 1; g.font = '900 ' + Math.max(12, s * 0.3) + 'px Nunito,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 4; g.strokeStyle = '#2a1245'; g.strokeText(name, 0, -s * 1.85); g.fillStyle = '#fff'; g.fillText(name, 0, -s * 1.85); }
    g.restore();
  }
  function scene(S, me, t, dt, demo) {
    const r = S.r[me], C = SIM.course(S.seed, S.v0), land = Wd > Hd;
    // the camera
    const tx = r.x - (Wd * fracX) / u * 1000; cam.x = demo || Math.abs(tx - cam.x) > 6000 ? tx : cam.x + (tx - cam.x) * 0.35;
    let ty = cam.y; if (r.g || r.zp) ty = r.y; else if (r.y < cam.y - 1200) ty = r.y + 1200; else if (r.y > cam.y + 3000) ty = r.y - 3000;
    cam.y += (ty - cam.y) * Math.min(1, dt * 5);
    g.save();
    if (G.shake > 0 && !demo) g.translate((Math.random() - 0.5) * 14 * G.shake, (Math.random() - 0.5) * 14 * G.shake);
    backdrop(t, S.seed);
    const right = cam.x + Wd / u * 1000 + 1500; SIM.ensure(C, right + 20000);
    let i0 = SIM.roofAt(C, cam.x - 500); if (i0 > 0) i0--;
    for (let i = i0; i < C.roofs.length && C.roofs[i].x0 < right; i++) { const R = C.roofs[i]; building(R, S.seed); if (C.roofs[i + 1]) between(R, C.roofs[i + 1], t, S.seed); }
    for (let k = Math.max(0, r.ip - 24); k < C.items.length; k++) { const it = C.items[k]; if (it[0] > right) break; if (it[0] + 3000 < cam.x) continue; item(it, k, r, t, S.seed); }
    for (const p of S.pe) {   // a banana peel: it drops in from above, then sits there
      const px = X(p.x), py = Y(p.y) - (p.a > 0 ? p.a * u * 0.08 : 0), q = u * 1.5, mine = p.o === me;
      g.globalAlpha = mine ? 0.55 : 1; g.fillStyle = '#ffd23f'; g.strokeStyle = '#2a1245'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(px - q * 0.3, py); g.quadraticCurveTo(px - q * 0.12, py - q * 0.36, px, py - q * 0.12); g.quadraticCurveTo(px + q * 0.12, py - q * 0.36, px + q * 0.3, py); g.quadraticCurveTo(px, py - q * 0.14, px - q * 0.3, py); g.fill(); g.stroke();
      g.fillStyle = '#7a4a12'; g.fillRect(px - q * 0.03, py - q * 0.2, q * 0.06, q * 0.1);
      if (!mine && p.a === 0) { const by = py - u * 0.95 - Math.abs(Math.sin(t * 6)) * u * 0.12; g.fillStyle = '#ff4f9a'; g.beginPath(); g.moveTo(px, by + u * 0.22); g.lineTo(px - u * 0.16, by); g.lineTo(px + u * 0.16, by); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
    }
    if (S.duel && S.r[1 - me].al) kid(S.r[1 - me], FR, 0.62, t, demo || (S.ph === 'ready' && Math.abs(S.r[1 - me].x - r.x) < 900) ? '' : them());
    if (r.al || S.ph !== 'over') kid(r, ME, 1, t, '');
    // dust and sparkles
    for (let k = G.fx.length - 1; k >= 0; k--) { const f = G.fx[k]; f.life += dt; if (f.life >= f.max) { G.fx.splice(k, 1); continue; } f.vy -= 9000 * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.globalAlpha = 1 - f.life / f.max; g.fillStyle = f.col; g.beginPath(); g.arc(X(f.x), Y(f.y), f.size * u, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    // the runaway kite, always just ahead
    const kx = Wd * (land ? 0.9 : 0.84) + Math.sin(t * 1.3) * 10, ky = Hd * (land ? 0.2 : 0.16) + Math.sin(t * 2.1) * 8;
    g.strokeStyle = '#ffffffcc'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(kx, ky + u * 0.5); g.quadraticCurveTo(kx - u * 1.5, ky + u * 1.6, kx - u * 3.5, ky + u * 1.9); g.stroke();
    kiteShape(kx, ky, u * 0.48, '#ff4f9a', '#ffd23f', Math.sin(t * 1.7) * 0.25);
    // a smoke bomb in the face
    if (r.sk > 0 && !demo) { const a = Math.min(1, r.sk / 30); for (let i = 0; i < 16; i++) { const sx = Wd * (0.3 + (i * 0.618 % 1) * 0.75) + Math.sin(t * 0.8 + i) * 30, sy = Hd * (0.12 + (i * 0.37 % 1) * 0.8) + Math.cos(t * 0.6 + i * 2) * 20; g.fillStyle = 'rgba(' + (120 + i * 4) + ',' + (110 + i * 3) + ',' + (140 + i * 3) + ',' + (0.8 * a) + ')'; g.beginPath(); g.arc(sx, sy, Math.max(Wd, Hd) * 0.13, 0, 7); g.fill(); } }
    // before the start: show which one is you
    if (!demo && S.ph === 'ready') { const sx = X(r.x), sy = Y(r.y) - u * 2.1, pul = Math.sin(t * 6) * 4; g.font = '900 ' + Math.max(15, u * 0.42) + 'px Nunito,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = 5; g.strokeStyle = '#2a1245'; g.strokeText('You', sx, sy + pul); g.fillStyle = '#ffd23f'; g.fillText('You', sx, sy + pul); g.beginPath(); g.moveTo(sx, sy + pul + u * 0.3); g.lineTo(sx - u * 0.2, sy + pul + 3); g.lineTo(sx + u * 0.2, sy + pul + 3); g.closePath(); g.fill(); }
    g.restore();
    if (G.flash > 0 && !demo) { g.fillStyle = 'rgba(255,79,154,' + (G.flash * 0.9) + ')'; g.fillRect(0, 0, Wd, Hd); }
  }

  /* ---------- the loop ---------- */
  function tick() {
    if (!G.mode) { demoTick(); return; }
    if (G.mode === 'solo' && G.S && !G.paused) { SIM.step(G.S, [myInput()]); onEvents(G.S.ev); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(myInput()); if (S) G.S = S; }
    const S = G.S; if (S && S.ph === 'over' && S.pt >= 50 && !G.ended) runOver();
  }
  let last = performance.now();
  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
    if (!G.mode || !G.S) { if (G.mode) return; scene(G.demo.S, 0, t, dt, true); return; }
    const S = G.S, me = G.me, r = S.r[me];
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt); if (G.flash > 0) G.flash = Math.max(0, G.flash - dt);
    scene(S, me, t, dt, false);
    // HUD
    const m = (r.x / 1000) | 0, o = S.duel ? S.r[1 - me] : null, secs = S.duel ? Math.max(0, Math.ceil((TMAX - S.t) / 60)) : 0, gap = o ? ((r.x - o.x) / 1000) | 0 : 0;
    const key = [r.hp, m, r.cn, secs, gap, o ? o.hp : 0, them(), G.w[0], G.w[1]].join('|');
    if (key !== hudKey) {
      hudKey = key; $('#pHp').textContent = '♥'.repeat(Math.max(0, r.hp)) + '♡'.repeat(Math.max(0, LIVES - r.hp)); $('#pDist').textContent = m + ' m'; $('#pKite').textContent = '◆ ' + r.cn;
      if (o) { $('#pTime').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + ' · ' + G.w[0] + '–' + G.w[1]; $('#pThem').textContent = them() + ' ' + '♥'.repeat(Math.max(0, o.hp)) + (o.al ? (gap > 0 ? ' · ' + gap + ' m behind' : gap < 0 ? ' · ' + (-gap) + ' m ahead' : ' · level') : ' · out'); }
    }
    const chips = []; if (r.mg > 0) chips.push('Magnet ' + Math.ceil(r.mg / 60) + 's'); if (r.sh > 0) chips.push('Umbrella'); if (r.sn > 0) chips.push('Sneakers ' + Math.ceil(r.sn / 60) + 's'); if (r.sm > 0) chips.push('Slow motion ' + Math.ceil(r.sm / 60) + 's');
    const bad = []; if (r.sw > 0 && r.sm === 0) bad.push('Slowed'); if (r.sk > 0) bad.push('Smoke ' + Math.ceil(r.sk / 60) + 's');
    const ck = chips.join('|') + '#' + bad.join('|');
    if (ck !== chipKey) { chipKey = ck; const el = $('#chips'); el.textContent = ''; for (const c of chips) { const d = document.createElement('div'); d.className = 'chip'; d.textContent = c; el.appendChild(d); } for (const c of bad) { const d = document.createElement('div'); d.className = 'chip bad'; d.textContent = c; el.appendChild(d); } }
    const hasIt = !!(S.duel && r.it); if (tb.hidden === hasIt) { tb.hidden = !hasIt; } if (hasIt) { const nm = r.it === P.PEEL ? 'Peel' : 'Smoke'; if ($('#trickName').textContent !== nm) $('#trickName').textContent = nm; }
    if (S.ph === 'ready') { const s = Math.ceil((READY - S.pt) / 60); if (s !== G.cnt) { G.cnt = s; if (s > 0 && scr === null) { banner(String(s), 700, '#fff'); SFX.tick(); } } } else { G.cnt = 0; if (S.ph === 'run' && S.t > 420 && $('#jumpHint').style.opacity !== '0') $('#jumpHint').style.opacity = 0; }
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    const nl = G.mode === 'online' ? N.netLine() : ''; if ($('#net').textContent !== nl) $('#net').textContent = nl;
  }
  window.__rr = { G, SIM, IN, cam, get scr() { return scr; }, get N() { return N; }, get u() { return u; }, myInput, startSolo, setAuto(skill) { G.auto = skill; G.amem = {}; } };
  D.loop(tick, render);
  window.Look.icons();
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
