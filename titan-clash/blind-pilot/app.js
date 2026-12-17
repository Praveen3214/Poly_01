/* Blind Pilot: drawing, controls, menus, the two solo modes and online play
   (rollback via ../common/duel.js; the rules live in sim.js, the computer partners in cpu.js).
   The pilot's phone draws the cave dark with a lit circle; the navigator's phone draws it as a survey chart. */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.BPS, CPU = window.BPC, { $, Snd } = D;
  const { W, H, U, HULL, GMAX, LAMP, BEAM, READY } = SIM;
  const DN = ['Calm', 'Tricky', 'Wild'];
  Snd.init('bpilot-sound');
  const rec = D.records('bpilot-rec');
  const best = D.ls.get('bpilot-best', {}) || {};
  const esc = t => String(t).replace(/[&<>"']/g, '');   // names go into HTML in places
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
  if (!coarse) $('#howKeys').textContent = 'Drag anywhere, or use the arrow keys.';

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(480, 0, 0.06, 'triangle', 0.12); },
    tick() { Snd.tone(540, 0, 0.08, 'sine', 0.08); },
    go() { Snd.tone(660, 0, 0.2, 'triangle', 0.12); Snd.tone(990, 0.1, 0.3, 'sine', 0.1); },
    hum() { Snd.noise(0, 0.18, 0.016, 170); },
    bump() { Snd.noise(0, 0.28, 0.3, 500); Snd.tone(110, 0, 0.25, 'sawtooth', 0.16, 55); },
    mine() { Snd.noise(0, 0.5, 0.36, 1200); Snd.tone(220, 0, 0.4, 'square', 0.12, 60); },
    pop() { Snd.noise(0, 0.2, 0.12, 2400, 'highpass'); },
    zap() { Snd.tone(900, 0, 0.22, 'sawtooth', 0.1, 180); Snd.noise(0, 0.15, 0.1, 3000, 'highpass'); },
    cry() { [1320, 1760, 2640].forEach((f, i) => Snd.tone(f, i * 0.06, 0.25, 'sine', 0.1)); },
    gate() { Snd.noise(0, 0.5, 0.16, 160); Snd.tone(70, 0, 0.45, 'sawtooth', 0.08, 95); },
    shut() { Snd.noise(0, 0.3, 0.1, 140); },
    tink() { Snd.tone(1900, 0, 0.12, 'sine', 0.09); Snd.tone(2850, 0.03, 0.14, 'sine', 0.05); },
    untink() { Snd.tone(1400, 0, 0.1, 'sine', 0.06, 900); },
    low() { Snd.tone(880, 0, 0.09, 'square', 0.06); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => Snd.tone(f, i * 0.1, 0.3, 'triangle', 0.15)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => Snd.tone(f, i * 0.17, 0.34, 'sawtooth', 0.08)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  let bannerT = 0;
  function banner(t, ms = 1600, color, sub) { const b = $('#banner'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); } b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, C: null, me: 0, diff: 1, onDiff: 1, mem: {}, paused: false, ended: false, seen: null, demo: null, auto: false, amem: {}, fx: [], shake: 0, flash: 0, nextPilot: -1, runId: 0, bannerRun: -1, testBat: 0, lowSec: -1, humT: 0, hd: -Math.PI / 2 };
  const SCREENS = ['home', 'how', 'cpuSet', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'your friend') : 'the computer';
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  const amPilot = () => !!G.S && G.S.pilot === G.me;
  const fmt = ticks => { const s = Math.max(0, Math.round(ticks / 60)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------- what the pilot has seen ---------- */
  function Seen() { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return { a: new Uint8Array(W * H), n: 0, drawn: -1, cv, x: cv.getContext('2d') }; }
  function look(M, S) {
    const mark = (x, y, rad) => { const x0 = Math.max(0, Math.floor((x - rad) / U)), x1 = Math.min(W - 1, Math.floor((x + rad) / U)), y0 = Math.max(0, Math.floor((y - rad) / U)), y1 = Math.min(H - 1, Math.floor((y + rad) / U)); for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const c = cy * W + cx; if (!M.a[c] && SIM.near(cx * U + U / 2, cy * U + U / 2, x, y, rad)) { M.a[c] = 1; M.n++; } } };
    mark(S.x, S.y, LAMP); for (const b of S.b) mark((b.c % W) * U + U / 2, ((b.c / W) | 0) * U + U / 2, BEAM);
    if (M.drawn !== M.n) { M.drawn = M.n; const im = M.x.createImageData(W, H); for (let i = 0; i < W * H; i++) im.data[i * 4 + 3] = M.a[i] ? 255 : 0; M.x.putImageData(im, 0, 0); }
  }

  /* ---------- controls ---------- */
  const IN = { dir: 0, stick: null, keys: new Set(), hold: 0, holdPtr: -1, taps: new Map(), q: [], cur: null, seq: 0, curT: 0 };
  function resetInput() { IN.dir = 0; IN.stick = null; IN.keys.clear(); IN.hold = 0; IN.holdPtr = -1; IN.taps.clear(); IN.q.length = 0; IN.cur = null; IN.seq = 0; IN.curT = 0; }
  const dir16 = (dx, dy) => ((Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) + 16) & 15) + 1;
  function keyDir() { const k = IN.keys; const dx = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), dy = (k.has('d') ? 1 : 0) - (k.has('u') ? 1 : 0); return dx || dy ? dir16(dx, dy) : 0; }
  const KEY = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', a: 'l', d: 'r', w: 'u', s: 'd', A: 'l', D: 'r', W: 'u', S: 'd' };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && scr === null) { pause(); return; } const k = KEY[e.key]; if (k && scr === null) { IN.keys.add(k); e.preventDefault(); } });
  window.addEventListener('keyup', e => { const k = KEY[e.key]; if (k) IN.keys.delete(k); });
  window.addEventListener('blur', () => { IN.keys.clear(); IN.stick = null; IN.hold = 0; IN.holdPtr = -1; });
  const cv = $('#cv'), g = cv.getContext('2d');
  let Wd = 0, Hd = 0, dpr = 1; const V = { s: 20, ox: 0, oy: 0, y0: 0, y1: 1e9 }, safe = { t: 0, b: 0, l: 10, r: 10 };
  // the navigator's map: which square is under a point, and where a square is on screen
  const cellAt = (px, py) => { const cx = Math.floor((px - V.ox) / V.s), cy = Math.floor((py - V.oy) / V.s); return cx < 0 || cy < 0 || cx >= W || cy >= H ? -1 : cy * W + cx; };
  const cellXY = c => ({ x: V.ox + (c % W + 0.5) * V.s, y: V.oy + (((c / W) | 0) + 0.5) * V.s });
  // a gate's switch sits in the rock beside its doorway, so lights can be dropped right up to the gate and a finger on the switch does not hide the craft
  const gateXY = k => { const q = G.C.gates[k], mid = (q.x0 + q.x1 + 1) / 2, off = (q.x1 - q.x0 + 1) / 2 + 1.7; return { x: V.ox + (mid < W / 2 ? mid + off : mid - off) * V.s, y: V.oy + (q.y + 0.5) * V.s }; };
  const switchVis = () => Math.max(11, 0.95 * V.s), switchR = () => Math.max(1.25 * V.s, 24);
  function switchAt(px, py) {   // the drawn button always counts; the wider ring around it counts only over rock
    const c = cellAt(px, py), openSq = c >= 0 && !G.C.g[c] && G.C.gateAt[c] < 0;
    for (let k = 0; k < G.C.gates.length; k++) { const p = gateXY(k), d = Math.hypot(px - p.x, py - p.y); if (d < switchVis() || (d < switchR() && !openSq)) return k; }
    return -1;
  }
  function pickCell(px, py) {
    const S = G.S, C = G.C;
    for (const b of S.b) { const p = cellXY(b.c); if (Math.hypot(px - p.x, py - p.y) < Math.max(0.75 * V.s, coarse ? 11 : 0)) return b.c; }   // on a light: take it away
    let bestC = -1, bd = 1.35 * V.s;
    const c0 = cellAt(px, py); if (c0 >= 0 && !C.g[c0] && C.gateAt[c0] < 0) return c0;
    for (let c = 0; c < W * H; c++) { if (C.g[c] || C.gateAt[c] >= 0 || !C.reach[c]) continue; const p = cellXY(c), d = Math.hypot(px - p.x, py - p.y); if (d < bd) { bd = d; bestC = c; } }
    return bestC;
  }
  cv.addEventListener('pointerdown', e => {
    Snd.audio(); if (scr !== null || !G.S || G.auto) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (amPilot()) { IN.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; return; }
    if (G.S.ph === 'over' || e.clientY < V.y0 || e.clientY > V.y1) return;
    const sw = switchAt(e.clientX, e.clientY); if (sw >= 0) { IN.hold = sw + 1; IN.holdPtr = e.pointerId; return; }
    IN.taps.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  cv.addEventListener('pointermove', e => {
    if (IN.stick && IN.stick.id === e.pointerId) { IN.stick.x = e.clientX; IN.stick.y = e.clientY; return; }
    const t = IN.taps.get(e.pointerId); if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > 14) IN.taps.delete(e.pointerId);
  });
  const lift = e => {
    if (IN.stick && IN.stick.id === e.pointerId) { IN.stick = null; return; }
    if (IN.holdPtr === e.pointerId) { IN.hold = 0; IN.holdPtr = -1; return; }
    const t = IN.taps.get(e.pointerId); if (!t) return; IN.taps.delete(e.pointerId);
    if (e.type !== 'pointerup' || scr !== null || !G.S || amPilot() || G.S.ph === 'over') return;
    const c = pickCell(t.x, t.y); if (c >= 0 && IN.q.length < 3) IN.q.push(c);
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // this tick's input. A beacon tap is sent until the game shows it was taken, so a skipped network frame cannot lose it.
  function myInput() {
    const S = G.S; if (!S) return 0;
    if (G.auto) return amPilot() ? CPU.pilot(S, G.amem) : CPU.nav(S, G.amem);
    if (amPilot()) {
      let d = keyDir();
      if (IN.stick) { const dx = IN.stick.x - IN.stick.ox, dy = IN.stick.y - IN.stick.oy; if (Math.hypot(dx, dy) > 12) d = dir16(dx, dy); }
      IN.dir = scr === null && S.ph === 'play' ? d : 0; return IN.dir;
    }
    if (IN.cur && (S.nseq === IN.cur.seq || ++IN.curT > 120)) IN.cur = null;
    if (!IN.cur && IN.q.length) { IN.seq = (IN.seq % 7) + 1; if (IN.seq === S.nseq) IN.seq = (IN.seq % 7) + 1; IN.cur = { cell: IN.q.shift(), seq: IN.seq }; IN.curT = 0; }
    return SIM.encNav(scr === null ? IN.hold : 0, IN.cur ? IN.cur.seq : S.nseq, IN.cur ? IN.cur.cell : -1);
  }

  /* ---------- starting and ending a cave ---------- */
  function startRun(mode, S) {
    G.mode = mode; G.S = S; G.C = SIM.cave(S.seed, S.diff); G.mem = {}; G.amem = {}; G.ended = false; G.paused = false; G.fx = []; G.shake = 0; G.flash = 0; G.seen = Seen(); G.runId++; G.lowSec = -1; G.hd = -Math.PI / 2; G.navOy = null; G.zoom = false;
    if (G.testBat) S.bat = G.testBat;
    resetInput(); hudKey = ''; show(null); layout();
  }
  function spark(x, y, col, n, sp) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = (0.4 + Math.random()) * sp; G.fx.push({ x: x / U, y: y / U, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.35 + Math.random() * 0.5, col }); } }
  function onEvents(evs) {
    const S = G.S; if (!S || !G.mode) return; const pil = amPilot(), C = G.C;
    for (const e of evs) {
      if (e.t === 'go') { SFX.go(); banner('Go!', 800); }
      else if (e.t === 'bump') { SFX.bump(); spark(S.x, S.y, '#ffd9a0', 12, 3); G.shake = 0.3; G.flash = 0.2; if (pil) D.vib(60); }
      else if (e.t === 'mine') { SFX.mine(); spark(C.mines[e.i].x, C.mines[e.i].y, '#ff7a5c', 26, 5); G.shake = 0.45; G.flash = 0.35; if (pil) D.vib([80, 40, 120]); }
      else if (e.t === 'pop') { SFX.pop(); spark(C.mines[e.i].x, C.mines[e.i].y, '#ff7a5c', 10, 3); }
      else if (e.t === 'drift') { SFX.zap(); spark(S.x, S.y, '#c9a2ff', 16, 4); G.shake = 0.3; G.flash = 0.25; if (pil) D.vib(90); }
      else if (e.t === 'cry') { SFX.cry(); spark(C.crys[e.i].x, C.crys[e.i].y, '#5ee7ff', 16, 3); }
      else if (e.t === 'gate') SFX.gate();
      else if (e.t === 'shut') SFX.shut();
      else if (e.t === 'bcn') SFX.tink();
      else if (e.t === 'bcx') SFX.untink();
    }
  }
  const bestKey = () => (G.mode === 'online' ? 'on' : G.mode) + ':' + G.S.diff;
  function runOver() {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, C = G.C, won = S.res === 'win', need = SIM.need(C);
    $('#ovHead').textContent = won ? 'You made it!' : S.res === 'bat' ? 'The battery ran out' : 'The craft broke up';
    $('#ovHead').style.color = won ? 'var(--amber)' : 'var(--bad)';
    $('#ovStars').hidden = !won; $('#ovStars').innerHTML = [1, 2, 3].map(i => i <= S.stars ? '<b>★</b>' : '★').join('');
    $('#ovStats').textContent = (won ? `Time ${fmt(S.time)} · ` : '') + `Hull ${Math.max(0, S.hull)}/${HULL} · Crystals ${S.cn}/${C.crys.length}`;
    $('#ovHint').textContent = !won ? (S.res === 'bat' ? 'Crystals add battery time. A straighter way saves it.' : 'Creep near rock, and light up mines before the pilot reaches them.')
      : S.stars === 3 ? 'Three stars. A perfect run!' : S.stars === 2 ? `Third star: lose no hull and pick up ${need} crystal${need === 1 ? '' : 's'}.` : 'Second star: finish with 2 hull or more.';
    const k = bestKey(); let bl = '';
    if (won && (!best[k] || S.time < best[k])) { bl = best[k] ? `New best time on ${DN[S.diff]}! (was ${fmt(best[k])})` : `First clear on ${DN[S.diff]}.`; best[k] = S.time; D.ls.set('bpilot-best', best); }
    else if (best[k]) bl = `Team best on ${DN[S.diff]}: ${fmt(best[k])}`;
    $('#ovBest').textContent = bl;
    let line = '';
    if (G.mode === 'online') { if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `You and ${N.them.name}: ${r.w} cave${r.w === 1 ? '' : 's'} cleared, ${r.l} lost.`; } }
    else { const r = rec.solo(G.mode + S.diff, won); line = `${DN[S.diff]} with the computer ${G.mode === 'fly' ? 'navigating' : 'flying'}: ${r.w} cleared, ${r.l} lost.`; }
    $('#ovRec').textContent = line;
    $('#ovAgain').textContent = G.mode === 'online' ? 'Next cave (swap roles)' : 'Next cave'; $('#ovAgain').disabled = false; $('#ovWait').hidden = true; $('#ovWait').textContent = 'Waiting for your friend…';
    if (won) SFX.win(); else SFX.lose(); resetInput(); show('over');
  }
  function startSolo(mode, diff, seed) { G.me = 0; G.diff = diff; startRun(mode, SIM.newRun(seed || newSeed(), diff, mode === 'fly' ? 0 : 1)); }
  document.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(G.solo, +b.dataset.diff); });
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for your friend…'; $('#ovWait').hidden = false; N.ready(); } else if (G.mode) startSolo(G.mode, G.S.diff); };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  const N = D.Online({
    app: 'blind-pilot-v1', proto: 1, game: 'Blind Pilot', invite: 'Be my co-pilot in Blind Pilot!',
    makeStart: () => { const p = G.nextPilot < 0 ? crypto.getRandomValues(new Uint8Array(1))[0] & 1 : G.nextPilot; G.nextPilot = 1 - p; return { diff: G.onDiff, pilot: p }; },
    onPeer(side) { G.nextPilot = -1; $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onDiffs').style.display = side === 0 ? '' : 'none'; $('#diffNote').textContent = side === 0 ? 'Cave' : 'Your friend picks the cave'; lobbyNote(); },
    onMsg(m) {
      if (m.t === 'them' || m.t === 'ready') lobbyNote();
      if (m.t === 'ready' && scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = (N.them && N.them.name || 'Your friend') + ' is ready for the next cave.'; $('#ovWait').hidden = false; }
    },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      const diff = [0, 1, 2].includes(m.diff) ? m.diff : 1, pilot = m.pilot === 1 ? 1 : 0; G.me = N.side;
      startRun('online', SIM.newRun(m.seed, diff, pilot));
      return { state: G.S, step: SIM.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `You and ${fn}: ${r.w} cave${r.w === 1 ? '' : 's'} cleared, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };
  function diffButtons() { const el = $('#onDiffs'); el.innerHTML = DN.map((n, i) => `<button class="b sm ${G.onDiff === i ? '' : 'alt'}" data-d="${i}">${n}</button>`).join(''); el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { SFX.ui(); G.onDiff = +b.dataset.d; diffButtons(); }); }
  diffButtons();

  /* ---------- menus ---------- */
  function solo(mode) {
    SFX.ui(); G.solo = mode; $('#soloHead').textContent = mode === 'fly' ? 'Fly' : 'Guide';
    $('#soloNote').textContent = mode === 'fly' ? 'You steer in the dark. The computer lights the way and opens the gates.' : 'You hold the map. Drop lights for the computer pilot and open the gates.';
    const parts = []; for (let i = 0; i < 3; i++) { const r = rec.r.solo[mode + i]; if (r && (r.w || r.l)) parts.push(`${DN[i]}: ${r.w} cleared, ${r.l} lost`); } $('#soloRec').textContent = parts.join(' · ');
    show('cpuSet');
  }
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goFly').onclick = () => solo('fly');
  $('#goGuide').onclick = () => solo('guide');
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { SFX.ui(); IN.stick = null; IN.hold = 0; IN.holdPtr = -1; IN.keys.clear(); $('#pauseNote').textContent = G.mode === 'online' ? 'The cave keeps going while this menu is open.' : 'The battery is not running.'; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; $('#onReady').hidden = true; show('home'); newDemo(); }
  setSound(Snd.on);

  /* ---------- the title scene: a computer pair flying a cave ---------- */
  function newDemo() { const S = SIM.newRun(newSeed(), 1, 0); S.pt = READY - 20; G.demo = { S, C: SIM.cave(S.seed, 1), mn: {}, mp: {}, seen: Seen(), hd: -Math.PI / 2 }; }
  newDemo();
  function demoTick() { const d = G.demo, S = d.S; SIM.step(S, [CPU.pilot(S, d.mp), CPU.nav(S, d.mn)]); look(d.seen, S); if (S.ph === 'over' && S.pt > 100) newDemo(); }

  /* ---------- drawing: the cave pictures ---------- */
  const PX = 24, ART = new Map();
  function art(C) {
    let a = ART.get(C.key); if (a) return a;
    const mk = () => { const c = document.createElement('canvas'); c.width = W * PX; c.height = H * PX; return c; };
    let rs = (C.seed ^ 0x2f6b) | 0 || 3; const rn = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
    const P = new Path2D(); for (let c = 0; c < W * H; c++) if (!C.g[c]) P.rect((c % W) * PX, ((c / W) | 0) * PX, PX, PX);
    // the pilot's cave: violet rock with a pale rim, dark floor, glow-worms on the walls
    const dark = mk(), x = dark.getContext('2d');
    x.fillStyle = '#2a1c5a'; x.fillRect(0, 0, dark.width, dark.height);
    for (let i = 0; i < 420; i++) { x.fillStyle = rn() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(170,140,255,0.06)'; x.beginPath(); x.arc(rn() * dark.width, rn() * dark.height, 5 + rn() * 20, 0, 7); x.fill(); }
    x.lineJoin = 'round'; x.strokeStyle = '#7a5fd0'; x.lineWidth = 9; x.stroke(P); x.strokeStyle = '#b9a4ff'; x.lineWidth = 4; x.stroke(P);
    x.fillStyle = '#1c1745'; x.fill(P);
    x.save(); x.clip(P); for (let i = 0; i < 700; i++) { x.fillStyle = rn() < 0.5 ? 'rgba(150,130,230,0.13)' : 'rgba(0,0,0,0.28)'; x.beginPath(); x.arc(rn() * dark.width, rn() * dark.height, 1 + rn() * 3, 0, 7); x.fill(); } x.restore();
    for (let c = 0; c < W * H; c++) {
      if (!C.g[c] || rn() > 0.3) continue; const cx = c % W, cy = (c / W) | 0;
      if (!(C.g[c - 1] === 0 || C.g[c + 1] === 0 || C.g[c - W] === 0 || C.g[c + W] === 0)) continue;
      for (let k = 0; k < 2; k++) { const px = (cx + 0.15 + rn() * 0.7) * PX, py = (cy + 0.15 + rn() * 0.7) * PX; x.fillStyle = 'rgba(155,255,138,0.25)'; x.beginPath(); x.arc(px, py, 3.2, 0, 7); x.fill(); x.fillStyle = '#c9ffbf'; x.beginPath(); x.arc(px, py, 1.2, 0, 7); x.fill(); }
    }
    // the navigator's chart: paper, hatched rock, inked edges, a faint grid
    const chart = mk(), y = chart.getContext('2d');
    y.fillStyle = '#d9ccac'; y.fillRect(0, 0, chart.width, chart.height);
    y.strokeStyle = 'rgba(70,52,120,0.34)'; y.lineWidth = 1.3; y.beginPath(); for (let i = -chart.height; i < chart.width; i += 8) { y.moveTo(i, 0); y.lineTo(i + chart.height, chart.height); } y.stroke();
    y.lineJoin = 'round'; y.strokeStyle = '#33265f'; y.lineWidth = 6; y.stroke(P); y.fillStyle = '#f7f0d8'; y.fill(P);
    y.save(); y.clip(P); y.strokeStyle = 'rgba(110,90,50,0.20)'; y.lineWidth = 1; y.beginPath(); for (let i = 1; i < W; i++) { y.moveTo(i * PX + 0.5, 0); y.lineTo(i * PX + 0.5, chart.height); } for (let j = 1; j < H; j++) { y.moveTo(0, j * PX + 0.5); y.lineTo(chart.width, j * PX + 0.5); } y.stroke(); y.restore();
    a = { dark, chart }; ART.set(C.key, a); if (ART.size > 4) ART.delete(ART.keys().next().value);
    return a;
  }
  let dk = null, dkx = null;
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); Wd = window.innerWidth; Hd = window.innerHeight;
    cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr);
    const cs = getComputedStyle($('#top')); safe.t = parseFloat(cs.paddingTop) || 8; safe.l = parseFloat(cs.paddingLeft) || 10; safe.r = parseFloat(cs.paddingRight) || 10; safe.b = Math.max(10, parseFloat(getComputedStyle($('#tip')).bottom) || 10);
    dk = document.createElement('canvas'); dk.width = Math.ceil(Wd / 2); dk.height = Math.ceil(Hd / 2); dkx = dk.getContext('2d');
  }
  window.addEventListener('resize', layout); layout();

  const sx = u => V.ox + u / U * V.s, sy = u => V.oy + u / U * V.s;
  function craftShape(x, y, ang, s, glow) {
    g.save(); g.translate(x, y); g.rotate(ang);
    if (glow) { g.shadowColor = '#ffb347'; g.shadowBlur = s * 0.5; }
    g.fillStyle = '#e9eef7'; g.beginPath(); g.moveTo(s * 0.34, 0); g.quadraticCurveTo(s * 0.1, -s * 0.3, -s * 0.26, -s * 0.22); g.lineTo(-s * 0.18, 0); g.lineTo(-s * 0.26, s * 0.22); g.quadraticCurveTo(s * 0.1, s * 0.3, s * 0.34, 0); g.fill();
    g.shadowBlur = 0; g.lineWidth = Math.max(1.2, s * 0.05); g.strokeStyle = '#1a1433'; g.stroke();
    g.fillStyle = '#ffb347'; g.beginPath(); g.arc(s * 0.1, 0, s * 0.1, 0, 7); g.fill(); g.strokeStyle = '#1a1433'; g.stroke();
    g.restore();
  }
  function gateSlab(C, S, k, chart) {
    const q = C.gates[k], open = S.go[k] / GMAX, x0 = sx(q.x0 * U), x1 = sx((q.x1 + 1) * U), y0 = sy(q.y * U), h = V.s, w = (x1 - x0) / 2 * (1 - open);
    g.fillStyle = chart ? '#4a3a85' : '#8f86b8'; g.strokeStyle = chart ? '#231a47' : '#2a2150'; g.lineWidth = Math.max(1.5, V.s * 0.07);
    if (w > 0.5) { for (const xx of [x0, x1 - w]) { g.beginPath(); g.rect(xx, y0 + h * 0.12, w, h * 0.76); g.fill(); g.stroke(); } }
  }
  // the pilot's view: dark, with a lamp. M = the squares seen so far.
  function drawPilot(S, C, M, t, dt, o) {
    const A = art(C), s = Math.max(30, Math.min(72, Math.min(Wd, Hd) / (o.demo ? 9.5 : 8.6)));
    let shx = 0, shy = 0; if (G.shake > 0 && !o.demo) { shx = (Math.random() - 0.5) * G.shake * 22; shy = (Math.random() - 0.5) * G.shake * 22; }
    V.s = s; V.ox = Wd / 2 - S.x / U * s + shx; V.oy = Hd / 2 + (o.demo ? 0 : 14) - S.y / U * s + shy;
    g.fillStyle = '#05040d'; g.fillRect(0, 0, Wd, Hd);
    g.drawImage(A.dark, V.ox, V.oy, W * s, H * s);
    const vis = (x, y) => SIM.lit(S, x, y);
    // exit
    if (vis(C.exit.x, C.exit.y)) { const ex = sx(C.exit.x), ey = sy(C.exit.y), r = s * (0.8 + 0.06 * Math.sin(t * 3)); const gr = g.createRadialGradient(ex, ey, 0, ex, ey, r * 1.6); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(155,255,138,0.6)'); gr.addColorStop(1, 'rgba(155,255,138,0)'); g.fillStyle = gr; g.beginPath(); g.arc(ex, ey, r * 1.6, 0, 7); g.fill(); g.fillStyle = '#0b0920'; g.font = `900 ${Math.round(s * 0.3)}px Nunito,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', ex, ey); }
    for (let k = 0; k < C.gates.length; k++) if (vis(C.gates[k].cx, C.gates[k].cy)) gateSlab(C, S, k, false);
    C.crys.forEach((c, i) => { if (!S.c[i] || !vis(c.x, c.y)) return; const x = sx(c.x), y = sy(c.y) + Math.sin(t * 2.4 + i) * s * 0.05, r = s * 0.24; g.save(); g.shadowColor = '#5ee7ff'; g.shadowBlur = s * 0.4; g.fillStyle = '#5ee7ff'; g.beginPath(); g.moveTo(x, y - r * 1.3); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r, y); g.closePath(); g.fill(); g.shadowBlur = 0; g.fillStyle = '#e6fbff'; g.beginPath(); g.moveTo(x, y - r * 1.3); g.lineTo(x + r * 0.4, y); g.lineTo(x, y + r * 0.3); g.lineTo(x - r * 0.35, y); g.closePath(); g.fill(); g.restore(); });
    C.mines.forEach((m, i) => { if (!S.m[i] || !vis(m.x, m.y)) return; const x = sx(m.x), y = sy(m.y), r = s * 0.2; g.strokeStyle = '#6b5a8f'; g.lineWidth = s * 0.07; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.39; g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5); } g.stroke(); g.fillStyle = '#3a2f55'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#9a8cc0'; g.lineWidth = s * 0.04; g.stroke(); g.fillStyle = Math.sin(t * 7) > 0 ? '#ff5c5c' : '#7a2a2a'; g.beginPath(); g.arc(x, y, r * 0.36, 0, 7); g.fill(); });
    C.drift.forEach((d, i) => { const p = SIM.drifterAt(d, S.t); if (!vis(p.x, p.y)) return; const x = sx(p.x), y = sy(p.y), r = s * 0.27 * (1 + 0.08 * Math.sin(t * 6 + i)); const gr = g.createRadialGradient(x, y, 0, x, y, r * 2); gr.addColorStop(0, 'rgba(201,162,255,0.9)'); gr.addColorStop(0.5, 'rgba(201,162,255,0.35)'); gr.addColorStop(1, 'rgba(201,162,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2, 0, 7); g.fill(); g.fillStyle = '#efe3ff'; g.beginPath(); g.arc(x, y, r * 0.6, 0, 7); g.fill(); g.fillStyle = '#3a1d66'; g.beginPath(); g.arc(x - r * 0.2, y - r * 0.05, r * 0.1, 0, 7); g.arc(x + r * 0.2, y - r * 0.05, r * 0.1, 0, 7); g.fill(); });
    for (const b of S.b) { const x = sx((b.c % W) * U + U / 2), y = sy(((b.c / W) | 0) * U + U / 2); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, s * 0.11, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,220,130,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, s * (0.2 + 0.04 * Math.sin(t * 5)), 0, 7); g.stroke(); }
    // the craft, turning smoothly to where it was last pushed
    const want = Math.atan2(SIM.DSIN[S.hd], SIM.DCOS[S.hd]); let hd = o.demo ? G.demo.hd : G.hd, df = want - hd; while (df > Math.PI) df -= 6.2832; while (df < -Math.PI) df += 6.2832; hd += df * Math.min(1, dt * 10); if (o.demo) G.demo.hd = hd; else G.hd = hd;
    if (!(S.inv > 0 && Math.floor(t * 12) % 2)) craftShape(sx(S.x), sy(S.y), hd, s, true);
    // the dark: black everywhere, thinner where the pilot has been, open in the lamp and the beacons
    const f = 1 + 0.015 * Math.sin(t * 13) + 0.012 * Math.sin(t * 7.3);
    dkx.setTransform(0.5, 0, 0, 0.5, 0, 0); dkx.globalCompositeOperation = 'source-over'; dkx.globalAlpha = 1; dkx.fillStyle = '#05040d'; dkx.fillRect(0, 0, Wd, Hd);
    dkx.globalCompositeOperation = 'destination-out'; dkx.imageSmoothingEnabled = true; dkx.globalAlpha = 0.26; dkx.drawImage(M.cv, V.ox, V.oy, W * s, H * s); dkx.globalAlpha = 1;
    const hole = (x, y, r, a) => { const gr = dkx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.62, `rgba(0,0,0,${a * 0.96})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); dkx.fillStyle = gr; dkx.beginPath(); dkx.arc(x, y, r, 0, 7); dkx.fill(); };
    hole(sx(S.x), sy(S.y), LAMP / U * s * 1.06 * f, 1);
    for (const b of S.b) hole(sx((b.c % W) * U + U / 2), sy(((b.c / W) | 0) * U + U / 2), BEAM / U * s * 1.06, 0.92);
    g.drawImage(dk, 0, 0, Wd, Hd);
    g.globalCompositeOperation = 'lighter'; const lg = g.createRadialGradient(sx(S.x), sy(S.y), 0, sx(S.x), sy(S.y), LAMP / U * s); lg.addColorStop(0, 'rgba(255,170,70,0.22)'); lg.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = lg; g.beginPath(); g.arc(sx(S.x), sy(S.y), LAMP / U * s, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    drawFx(dt);
    if (o.demo) return;
    // an arrow at the edge of the screen towards the newest light
    if (S.b.length) {
      const nb = S.b.reduce((a, b) => b.n > a.n ? b : a), bx = sx((nb.c % W) * U + U / 2), by = sy(((nb.c / W) | 0) * U + U / 2), m = 34, top = safe.t + 58;
      if (bx < m || bx > Wd - m || by < top || by > Hd - m - 30) {
        const cx = Wd / 2, cy = Hd / 2 + 14, a = Math.atan2(by - cy, bx - cx), ex = Math.max(m, Math.min(Wd - m, bx)), ey = Math.max(top, Math.min(Hd - m - 30, by));
        g.save(); g.translate(ex, ey); g.rotate(a); g.fillStyle = '#ffe08a'; g.strokeStyle = '#1a1433'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-3, 0); g.lineTo(-8, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    }
    if (IN.stick) { const st = IN.stick, dx = st.x - st.ox, dy = st.y - st.oy, l = Math.hypot(dx, dy), k = l > 44 ? 44 / l : 1; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(st.ox, st.oy, 44, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,179,71,0.75)'; g.beginPath(); g.arc(st.ox + dx * k, st.oy + dy * k, 17, 0, 7); g.fill(); }
  }
  // the navigator's view: the whole chart
  function drawNav(S, C, t, dt) {
    const top = safe.t + 50, bot = safe.b + 30, avail = Hd - top - bot, fit = Math.min((Wd - 10) / W, avail / H);
    g.fillStyle = '#120e2b'; g.fillRect(0, 0, Wd, Hd);
    const want = Math.atan2(SIM.DSIN[S.hd], SIM.DCOS[S.hd]); let df = want - G.hd; while (df > Math.PI) df -= 6.2832; while (df < -Math.PI) df += 6.2832; G.hd += df * Math.min(1, dt * 10);
    if (fit < 12 && Wd > Hd * 1.2) {
      // a short, wide screen: the whole cave small on the left, and a close view that follows the craft
      const os = fit, ow = W * os, left = safe.l + 12, room = Wd - left - ow - 14 - safe.r - 10, s = Math.max(os, Math.min(16, room / W));
      V.s = os; V.ox = left; V.oy = top + (avail - H * os) / 2; const ovY = V.oy; navLayer(S, C, t, true);
      const mx = left + ow + 14 + (room - W * s) / 2, wantY = Math.max(top + avail - H * s, Math.min(top, top + avail * 0.6 - S.y / U * s));
      G.navOy = G.navOy == null ? wantY : G.navOy + (wantY - G.navOy) * Math.min(1, dt * 5);
      g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.strokeRect(left - 1, ovY + (top - G.navOy) / s * os, ow + 2, avail / s * os);   // the part shown in the close view
      V.s = s; V.ox = mx; V.oy = G.navOy; V.y0 = top; V.y1 = top + avail; G.zoom = true;
      g.save(); g.beginPath(); g.rect(mx - 2, top, W * s + 6, avail); g.clip(); navLayer(S, C, t, false); drawFx(dt); g.restore();
      g.strokeStyle = '#33265f'; g.lineWidth = 2; g.strokeRect(mx, top, W * s, avail);
    } else {
      V.s = fit; V.ox = (Wd - W * fit) / 2; V.oy = top + (avail - H * fit) / 2; V.y0 = 0; V.y1 = Hd; G.zoom = false; navLayer(S, C, t, false); drawFx(dt);
    }
  }
  function navLayer(S, C, t, small) {
    const A = art(C), s = V.s;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(V.ox + 4, V.oy + 5, W * s, H * s);
    g.drawImage(A.chart, V.ox, V.oy, W * s, H * s);
    g.strokeStyle = '#33265f'; g.lineWidth = 2; g.strokeRect(V.ox, V.oy, W * s, H * s);
    const ink = '#2a1f55';
    // the pilot's lamp and the lights
    g.fillStyle = 'rgba(255,179,71,0.22)'; g.beginPath(); g.arc(sx(S.x), sy(S.y), LAMP / U * s, 0, 7); g.fill();
    const newest = S.b.length ? S.b.reduce((a, b) => b.n > a.n ? b : a) : null;
    for (const b of S.b) { const x = sx((b.c % W) * U + U / 2), y = sy(((b.c / W) | 0) * U + U / 2); g.fillStyle = 'rgba(255,214,90,0.30)'; g.beginPath(); g.arc(x, y, BEAM / U * s, 0, 7); g.fill(); g.strokeStyle = b === newest ? '#c47a00' : 'rgba(196,122,0,0.45)'; g.lineWidth = b === newest ? 2 : 1.2; g.setLineDash([4, 3]); g.beginPath(); g.arc(x, y, BEAM / U * s, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffcf3d'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(4, s * 0.3), 0, 7); g.fill(); g.stroke(); }
    // exit
    { const x = sx(C.exit.x), y = sy(C.exit.y), r = Math.max(7, s * 0.75); g.fillStyle = '#2e9e4f'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = ink; g.font = `900 ${Math.max(10, Math.round(s * 0.7))}px Nunito,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; if (!small && y - r - 2 > V.oy + 10) g.fillText('EXIT', x, y - r - 1); }
    C.crys.forEach((c, i) => { if (!S.c[i]) return; const x = sx(c.x), y = sy(c.y), r = Math.max(4, s * 0.34); g.fillStyle = '#19b6d6'; g.strokeStyle = ink; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y - r * 1.25); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r, y); g.closePath(); g.fill(); g.stroke(); });
    C.mines.forEach((m, i) => { if (!S.m[i]) return; const x = sx(m.x), y = sy(m.y), r = Math.max(4, s * 0.32); g.fillStyle = '#e5484d'; g.strokeStyle = ink; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, s * 0.1); g.beginPath(); g.moveTo(x - r * 0.45, y - r * 0.45); g.lineTo(x + r * 0.45, y + r * 0.45); g.moveTo(x + r * 0.45, y - r * 0.45); g.lineTo(x - r * 0.45, y + r * 0.45); g.stroke(); });
    C.drift.forEach(d => { const p = SIM.drifterAt(d, S.t); g.strokeStyle = 'rgba(125,60,200,0.6)'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(sx(d.ax), sy(d.ay)); g.lineTo(sx(d.ax + d.dx * d.L), sy(d.ay + d.dy * d.L)); g.stroke(); g.setLineDash([]); const r = Math.max(4, s * 0.36); g.fillStyle = '#8b46e0'; g.strokeStyle = ink; g.lineWidth = 1.3; g.beginPath(); g.arc(sx(p.x), sy(p.y), r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(sx(p.x), sy(p.y), r * 0.35, 0, 7); g.fill(); });
    // gates and their switches
    for (let k = 0; k < C.gates.length; k++) {
      gateSlab(C, S, k, true); if (small) continue;
      const p = gateXY(k), held = S.gh[k] > 0, open = S.go[k] >= GMAX, r = switchVis(), q = C.gates[k], door = p.x > sx(q.cx) ? sx((q.x1 + 1) * U) : sx(q.x0 * U);
      g.strokeStyle = ink; g.lineWidth = Math.max(2, s * 0.16); g.beginPath(); g.moveTo(door, p.y); g.lineTo(p.x, p.y); g.stroke();
      if (!open) { g.strokeStyle = held ? '#2e9e4f' : `rgba(214,96,0,${0.5 + 0.3 * Math.sin(t * 4)})`; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r + 4 + (held ? 0 : 2 * Math.sin(t * 4)), 0, 7); g.stroke(); }
      g.fillStyle = open ? '#2e9e4f' : held ? '#7fd08f' : '#ff9a2e'; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); g.stroke();
      g.fillStyle = ink; g.font = `900 ${Math.max(8, Math.round(r * 0.62))}px Nunito,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(open ? 'OPEN' : 'HOLD', p.x, p.y + 0.5);
    }
    // the craft
    g.strokeStyle = '#c45a00'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.arc(sx(S.x), sy(S.y), LAMP / U * s, 0, 7); g.stroke(); g.setLineDash([]);
    if (!(S.inv > 0 && Math.floor(t * 12) % 2)) { g.save(); g.translate(sx(S.x), sy(S.y)); g.rotate(G.hd); const r = Math.max(7, s * 0.6); g.fillStyle = '#ff7a1a'; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, -r * 0.7); g.lineTo(-r * 0.3, 0); g.lineTo(-r * 0.7, r * 0.7); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  }
  function drawFx(dt) {
    for (let i = G.fx.length - 1; i >= 0; i--) { const p = G.fx[i]; p.life += dt; if (p.life >= p.max) { G.fx.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; g.globalAlpha = 1 - p.life / p.max; g.fillStyle = p.col; g.beginPath(); g.arc(V.ox + p.x * V.s, V.oy + p.y * V.s, Math.max(1.5, V.s * 0.07), 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }

  /* ---------- the loop ---------- */
  function tick() {
    if (!G.mode) { demoTick(); return; }
    if (G.mode === 'online') { if (N.eng) { const S = N.tick(myInput()); if (S) G.S = S; } }
    else if (G.S && !G.paused) { const S = G.S, inp = [0, 0]; inp[0] = myInput(); inp[1] = S.pilot === 1 ? CPU.pilot(S, G.mem) : CPU.nav(S, G.mem); SIM.step(S, inp); onEvents(S.ev); }
    const S = G.S; if (!S) return;
    look(G.seen, S);
    if (S.ph === 'play' && !G.paused) {
      if (amPilot() && IN.dir && ++G.humT % 9 === 0) SFX.hum();
      const sec = Math.ceil(S.bat / 60); if (sec <= 15 && sec !== G.lowSec) { G.lowSec = sec; if (scr === null) SFX.low(); }
    }
    if (S.ph === 'over' && S.pt >= 50 && !G.ended) runOver();   // well past any rollback, so the result is final
  }
  let last = performance.now(), hudKey = '';
  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
    if (!G.mode || !G.S) { if (G.mode) return; const d = G.demo; drawPilot(d.S, d.C, d.seen, t, dt, { demo: true }); return; }
    const S = G.S, C = G.C, pil = amPilot();
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
    if (pil) drawPilot(S, C, G.seen, t, dt, {}); else drawNav(S, C, t, dt);
    if (G.flash > 0) { g.fillStyle = `rgba(255,90,90,${G.flash * 0.6})`; g.fillRect(0, 0, Wd, Hd); G.flash = Math.max(0, G.flash - dt); }
    // HUD
    const sec = Math.max(0, Math.ceil(S.bat / 60)), key = [pil, S.hull, sec, S.cn, C.crys.length].join('|');
    if (key !== hudKey) {
      hudKey = key; const r = $('#role'); r.textContent = pil ? 'Pilot' : 'Navigator'; r.classList.toggle('nav', !pil);
      [...$('#hull').children].forEach((el, i) => el.classList.toggle('off', i >= S.hull));
      $('#bat>i').style.width = Math.min(100, S.bat / C.bat * 100) + '%'; $('#bat').classList.toggle('low', sec <= 15); $('#bat span').textContent = fmt(S.bat);
      $('#cry').textContent = '◆ ' + S.cn + '/' + C.crys.length;
    }
    if (S.ph === 'ready' && G.bannerRun !== G.runId && scr === null) {
      G.bannerRun = G.runId;
      banner(pil ? 'You are the PILOT' : 'You are the NAVIGATOR', 2700, pil ? '' : '#5ee7ff', pil ? `You steer. Follow the lights ${esc(them())} drops for you.` : `You have the map. Tap to drop lights. Hold a gate to open it.`);
    }
    const first = S.ph === 'ready' || (S.ph === 'play' && S.pt < 420);
    const tip = first ? (pil ? (coarse ? 'Drag anywhere to steer. Slow down near rock.' : 'Drag or use the arrow keys. Slow down near rock.') : 'Tap to drop a light. Hold a gate to open it.') : !pil && coarse && G.zoom ? 'Turn your phone upright to see the whole cave bigger.' : '';
    if ($('#tip').textContent !== tip) $('#tip').textContent = tip;
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    const nl = G.mode === 'online' ? N.netLine() : ''; if ($('#net').textContent !== nl) $('#net').textContent = nl;
  }
  window.__bp = { G, SIM, CPU, IN, V, get scr() { return scr; }, get N() { return N; }, cellXY, gateXY, cellAt, switchAt, pickCell, myInput, startSolo, amPilot, setAuto(on) { G.auto = !!on; G.amem = {}; } };
  D.loop(tick, render);
  window.Look.icons();
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
