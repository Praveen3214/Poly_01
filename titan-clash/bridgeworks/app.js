/* Bridgeworks: the board, taps, menus, games against the computer and online games
   (rollback via ../common/duel.js; the rules are in sim.js, the computer players in cpu.js). */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.BWS, CPU = window.BWC, { $, Snd } = D;
  const COL = [{ top: '#f09a3e', hi: '#ffc98a', rim: '#8a4a0c', mark: '#5a2c04', bank: '#c8701f', bankd: '#7a3f0a', name: 'copper' },
               { top: '#5fe3d3', hi: '#c9fff7', rim: '#177a72', mark: '#0b4f49', bank: '#2bb3a5', bankd: '#0e5d56', name: 'teal' }];
  const LEVELS = ['Apprentice', 'Builder', 'Master'];
  Snd.init('bworks-sound');
  const rec = D.records('bworks-rec');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(520, 0, 0.05, 'triangle', 0.08); },
    put(side) { Snd.noise(0, 0.05, 0.22, side ? 2600 : 1700, 'bandpass'); Snd.tone(side ? 330 : 220, 0, 0.1, 'triangle', 0.22, side ? 230 : 150); },
    swap() { Snd.tone(300, 0, 0.16, 'triangle', 0.18, 620); Snd.tone(620, 0.16, 0.18, 'triangle', 0.18, 300); },
    tick() { Snd.tone(880, 0, 0.04, 'square', 0.05); },
    go() { Snd.tone(660, 0, 0.12, 'triangle', 0.14); },
    win() { [523, 659, 784, 1047].forEach((f, i) => Snd.tone(f, i * 0.11, 0.22, 'triangle', 0.2)); },
    lose() { [392, 330, 262].forEach((f, i) => Snd.tone(f, i * 0.16, 0.3, 'sine', 0.2)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  let bannerT = 0;
  function banner(t, ms = 1600, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, paused: false, ended: false, peek: false, size: 7, onSize: 7, cpuFirst: -1, onFirst: -1,
    pend: 0, pendT: 0, hover: -1, press: false, touch: false, job: null, jobT: 0, jobMove: 0, jobDelay: 0, view: null, demo: null, lay: null, sec: -1 };
  const SCREENS = ['home', 'how', 'cpuSet', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Your friend') : 'The computer';
  const esc = t => String(t).replace(/[&<>"']/g, '');   // names go into HTML in the tip line
  const rnd2 = () => crypto.getRandomValues(new Uint32Array(1))[0];
  function sizeButtons(el, get, set) {
    const draw = () => { el.innerHTML = [[7, 'Quick', '7×7'], [9, 'Long', '9×9']].map(a => `<button class="b sm ${get() === a[0] ? '' : 'alt'}" data-n="${a[0]}">${a[1]} · ${a[2]}</button>`).join(''); el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { SFX.ui(); set(+b.dataset.n); draw(); }); };
    draw();
  }
  sizeButtons($('#cpuSizes'), () => G.size, v => { G.size = v; });
  sizeButtons($('#onSizes'), () => G.onSize, v => { G.onSize = v; });
  const newView = S => ({ n: S.n, cells: S.cells.slice(), born: {} });

  function start(mode, S) {
    G.mode = mode; G.S = S; G.ended = false; G.paused = false; G.peek = false; G.pend = 0; G.hover = -1; G.press = false; G.job = null; G.sec = -1;
    G.view = newView(S); G.lay = null;
    for (const [el, side, nm] of [[$('#ckMe'), G.me, D.prof.name || 'You'], [$('#ckThem'), 1 - G.me, mode === 'cpu' ? LEVELS[G.lv] : (N.them && N.them.name || 'Friend')]]) { el.querySelector('.sw').className = 'sw s' + side; el.querySelector('span').textContent = nm; }
    $('#peekBtn').hidden = true; show(null);
    banner(S.first === G.me ? 'You start' : `${them()} starts`, 1900, COL[S.first].top);
  }
  function startCpu() {
    G.me = 0; G.cpuFirst = G.cpuFirst < 0 ? rnd2() & 1 : 1 - G.cpuFirst;
    start('cpu', SIM.newGame((rnd2() % 2000000000) + 1, G.size, G.cpuFirst));
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); G.lv = +b.dataset.lv; G.cpuFirst = -1; startCpu(); });

  const canAct = () => { const S = G.S; return !!S && (G.mode === 'cpu' || G.mode === 'online') && S.ph === 'play' && S.turn === G.me && !G.pend && !G.paused && scr === null; };
  function place(c) { const S = G.S; if (!canAct() || c < 0 || c >= S.n * S.n || S.cells[c]) return false; G.pend = c + 1; G.pendT = 0; return true; }
  function takeOver() { const S = G.S; if (!canAct() || !S.canSwap) return false; G.pend = S.n * S.n + 1; G.pendT = 0; return true; }
  $('#swapBtn').onclick = () => { Snd.audio(); takeOver(); };
  // my input is held until the board shows it happened (a single frame can be skipped online)
  function myInput() {
    const S = G.S; if (!S || !G.pend) return 0;
    const N2 = S.n * S.n;
    if (S.ph !== 'play' || (G.pend <= N2 ? S.cells[G.pend - 1] !== 0 : !S.canSwap) || ++G.pendT > 120) { G.pend = 0; return 0; }
    return G.pend;
  }

  function matchOver() {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, won = S.win === G.me, t = them();
    $('#ovHead').textContent = won ? 'You win!' : `${t} wins`; $('#ovHead').style.color = COL[S.win].top;
    $('#ovWhy').textContent = S.why === 'time' ? (won ? `${t} ran out of time.` : 'You ran out of time.') : (won ? `You joined the two ${COL[G.me].name} banks.` : `${t} joined the two ${COL[1 - G.me].name} banks.`);
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv + ':' + S.n, won); line = `Against the ${LEVELS[G.lv]} on ${S.n}×${S.n}: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your games against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.win(); else SFX.lose(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startCpu(); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };
  $('#ovSee').onclick = () => { SFX.ui(); G.peek = true; $('#peekBtn').hidden = false; show(null); };
  $('#peekBtn').onclick = () => { SFX.ui(); G.peek = false; $('#peekBtn').hidden = true; show('over'); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'bridgeworks-v1', proto: 1, game: 'Bridgeworks', invite: 'Play me at Bridgeworks!',
    makeStart: () => { G.onFirst = G.onFirst < 0 ? rnd2() & 1 : 1 - G.onFirst; return { n: G.onSize, first: G.onFirst }; },
    onPeer(side) { G.onFirst = -1; $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onSizes').style.display = side === 0 ? '' : 'none'; $('#sizeNote').textContent = side === 0 ? 'River size' : 'Your friend picks the river size'; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; newDemo(); } N.status(t, 1); },
    onStart(m) {
      const n = SIM.SIZES.includes(m.n) ? m.n : 7; G.me = N.side;
      start('online', SIM.newGame(m.seed, n, m.first === 1 ? 1 : 0));
      return { state: G.S, step: SIM.step, onEvents() {} };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your games against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };

  /* ---------- menus ---------- */
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goCpu').onclick = () => { SFX.ui(); show('cpuSet'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { if (G.peek) return; SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The game and the clocks keep going while this menu is open.' : 'The clocks are stopped.'; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.peek = false; $('#onReady').hidden = true; show('home'); newDemo(); }
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && scr === null && G.mode) pause(); });

  /* ---------- the title board: two computers play slowly ---------- */
  function newDemo() { const S = SIM.newGame(1, 7, rnd2() & 1); S.ph = 'play'; G.demo = { S, V: newView(S), next: performance.now() + 900 }; G.lay = null; }
  newDemo();
  function demoStep(now) {
    const d = G.demo, S = d.S; if (now < d.next) return;
    if (S.ph === 'over') { newDemo(); return; }
    const inp = [0, 0]; inp[S.turn] = CPU.pick(S, S.turn, 1); SIM.step(S, inp);
    d.next = now + (S.ph === 'over' ? 4200 : 850);
  }

  /* ---------- drawing ---------- */
  const cv = $('#cv'), g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function resize() { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); G.lay = null; }
  window.addEventListener('resize', resize); resize();
  const R3 = Math.sqrt(3), BAND = 1.25;
  function layout(n) {
    if (G.lay && G.lay.n === n) return G.lay;
    const port = H >= W, padT = parseFloat(getComputedStyle($('#top')).paddingTop) || 8;
    const top = port ? padT + 54 : 8, bot = port ? 96 : 8, aw = W - 12, ah = H - top - bot;
    const wU = R3 * (n - 1) + 2.31 * BAND, hU = 3 * (n - 1) + 4 * BAND + 0.3;
    const s = Math.max(6, Math.min(46, port ? Math.min(aw / wU, ah / hU) : Math.min(aw / hU, ah / wU)));
    const a = R3 * s / 2, b = 1.5 * s, cx = W / 2, cy = top + ah / 2 - 0.1 * s, pos = [], order = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { pos.push(port ? [cx + (c - r) * a, cy + (c + r - (n - 1)) * b] : [cx + (c + r - (n - 1)) * b, cy + (c - r) * a]); order.push(r * n + c); }
    order.sort((x, y) => pos[x][1] - pos[y][1]);
    const ang = []; for (let k = 0; k < 6; k++) { const t = (port ? Math.PI / 6 : 0) + k * Math.PI / 3; ang.push([Math.cos(t), Math.sin(t)]); }
    // the four banks: strips outside each edge of the rhombus
    const h0 = 0.75 * (n - 1) * s, f = (h0 + BAND * s) / h0, fi = (h0 - 0.2 * s) / h0, V = [0, (n - 1) * n, n * n - 1, n - 1].map(i => pos[i]);
    const sc = (p, k) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k];
    const banks = [[0, 1, 0], [2, 3, 0], [3, 0, 1], [1, 2, 1]].map(([i, j, side]) => ({ side, q: [sc(V[i], fi), sc(V[j], fi), sc(V[j], f), sc(V[i], f)] }));
    return G.lay = { n, s, a, b, cx, cy, pos, order, ang, banks, port };
  }
  function hexPath(L, x, y, r) { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + L.ang[k][0] * r, y + L.ang[k][1] * r); g.closePath(); }
  function water(t) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c3445'); gr.addColorStop(0.55, '#082634'); gr.addColorStop(1, '#051a24'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.lineWidth = 2; g.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      const y = ((k * 73 + t * 9) % (H + 40)) - 20, x0 = (k * 137) % W, len = 40 + (k * 29) % 70, wob = Math.sin(t * 1.3 + k) * 6;
      g.strokeStyle = `rgba(160,225,240,${0.05 + 0.03 * Math.sin(t + k * 2)})`; g.beginPath(); g.moveTo(x0 + wob, y); g.quadraticCurveTo(x0 + len / 2 + wob, y - 5, x0 + len + wob, y); g.stroke();
    }
  }
  // spot new and removed pilings (works the same for rollback, the computer and the demo)
  function watch(S, V, quiet, now) {
    const added = []; let removed = 0;
    for (let i = 0; i < S.cells.length; i++) { const v = S.cells[i]; if (v === V.cells[i]) continue; if (v) { V.born[i] = now; added.push(i); } else { delete V.born[i]; removed++; } V.cells[i] = v; }
    if (quiet || !added.length) return;
    for (const i of added) {
      const side = S.cells[i] - 1;
      if (removed) { SFX.swap(); banner(side === G.me ? 'You took over their piling' : `${them()} took over your piling`, 1900, COL[side].top); }
      else SFX.put(side);
      if (side !== G.me) D.vib(25);
    }
  }
  function board(S, V, now, o) {
    const L = layout(S.n), s = L.s, t = now / 1000, r = s * 0.93, dep = s * 0.2;
    // banks
    for (const B of L.banks) {
      const c = COL[B.side], q = B.q, mine = o.me === B.side && !o.demo;
      g.beginPath(); g.moveTo(q[0][0], q[0][1] + dep); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1] + dep); g.closePath(); g.fillStyle = c.bankd; g.fill();
      g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); g.fillStyle = c.bank; g.fill();
      g.lineWidth = mine ? 3 : 1.5; g.strokeStyle = mine ? `rgba(255,255,255,${0.55 + 0.3 * Math.sin(t * 3)})` : '#00000055'; g.lineJoin = 'round'; g.stroke();
    }
    const inLine = o.line || null, lineAt = {}; if (inLine) inLine.forEach((c, k) => { lineAt[c] = k; });
    for (const i of L.order) {
      const p = L.pos[i], x = p[0], v = S.cells[i]; let y = p[1];
      if (!v) {
        hexPath(L, x, y + dep, r); g.fillStyle = '#15293a'; g.fill();
        hexPath(L, x, y, r); g.fillStyle = '#3d566b'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#6f8ca3'; g.stroke();
        hexPath(L, x, y, r * 0.62); g.fillStyle = '#34495c'; g.fill();
        if (o.hover === i) {
          const c = COL[o.me]; g.globalAlpha = 0.62; hexPath(L, x, y - s * 0.1, r); g.fillStyle = c.top; g.fill(); g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
        }
        continue;
      }
      const c = COL[v - 1], age = V.born[i] ? now - V.born[i] : 9999, k = Math.min(1, age / 240), lift = s * 0.14;
      if (k < 1) { hexPath(L, x, y + dep, r); g.fillStyle = '#15293a'; g.fill(); hexPath(L, x, y, r); g.fillStyle = '#3d566b'; g.fill(); y -= (1 - k) * (1 - k) * s * 1.7; g.globalAlpha = 0.35 + 0.65 * k; }
      else if (age < 700) { const q = (age - 240) / 460; g.strokeStyle = `rgba(220,245,255,${0.5 * (1 - q)})`; g.lineWidth = 2; hexPath(L, x, p[1] + dep, r * (1 + q * 0.5)); g.stroke(); }
      hexPath(L, x, y + dep + s * 0.06, r); g.fillStyle = '#0a1c28'; g.fill();
      hexPath(L, x, y + dep - lift * 0.3, r); g.fillStyle = c.rim; g.fill();
      hexPath(L, x, y - lift, r); g.fillStyle = c.top; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#00000066'; g.stroke();
      hexPath(L, x, y - lift - s * 0.03, r * 0.7); g.fillStyle = c.hi; g.globalAlpha *= 0.45; g.fill(); g.globalAlpha = k < 1 ? 0.35 + 0.65 * k : 1;
      g.fillStyle = c.mark;
      if (v === 1) { g.beginPath(); g.arc(x, y - lift, s * 0.21, 0, 7); g.fill(); g.fillStyle = '#ffffff66'; g.beginPath(); g.arc(x - s * 0.06, y - lift - s * 0.07, s * 0.06, 0, 7); g.fill(); }
      else { const bw = s * 0.62, bh = s * 0.2; g.beginPath(); if (g.roundRect) g.roundRect(x - bw / 2, y - lift - bh / 2, bw, bh, bh / 2); else g.rect(x - bw / 2, y - lift - bh / 2, bw, bh); g.fill(); }
      if (lineAt[i] !== undefined) {
        const glow = 0.5 + 0.5 * Math.sin(t * 7 - lineAt[i] * 0.9);
        g.save(); g.shadowColor = '#fff'; g.shadowBlur = s * 0.9 * glow; hexPath(L, x, y - lift, r); g.fillStyle = `rgba(255,255,255,${0.12 + 0.5 * glow})`; g.fill(); g.restore();
      } else if (S.last === i && !inLine) { g.lineWidth = 2.5; g.strokeStyle = `rgba(255,255,255,${0.75 + 0.25 * Math.sin(t * 5)})`; hexPath(L, x, y - lift, r * 0.82); g.stroke(); }
      g.globalAlpha = 1;
    }
    // on a touch screen the finger hides the hex, so show the choice above it
    if (o.hover >= 0 && o.touch && !S.cells[o.hover]) {
      const p = L.pos[o.hover], c = COL[o.me], yy = Math.max(s * 1.2, p[1] - s * 2.6);
      g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; g.beginPath(); g.moveTo(p[0], p[1] - s); g.lineTo(p[0], yy + s * 0.9); g.stroke();
      hexPath(L, p[0], yy, s * 0.9); g.fillStyle = c.top; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    }
  }

  /* ---------- pointer ---------- */
  function cellAt(x, y) { const S = G.S; if (!S) return -1; const L = layout(S.n); let best = -1, bd = L.s * L.s * 0.95; for (let i = 0; i < L.pos.length; i++) { const dx = L.pos[i][0] - x, dy = L.pos[i][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } } return best; }
  const xyOf = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { Snd.audio(); if (!canAct()) return; const [x, y] = xyOf(e); G.touch = e.pointerType !== 'mouse'; G.press = true; G.pid = e.pointerId; G.hover = cellAt(x, y); try { cv.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (G.press && e.pointerId !== G.pid) return; if (!G.press && e.pointerType !== 'mouse') return; if (!canAct()) { G.hover = -1; return; } const [x, y] = xyOf(e); if (!G.press) G.touch = false; G.hover = cellAt(x, y); });
  cv.addEventListener('pointerup', e => { if (!G.press || e.pointerId !== G.pid) return; G.press = false; const [x, y] = xyOf(e), c = cellAt(x, y); if (c >= 0) place(c); if (G.touch || G.pend) G.hover = -1; });
  cv.addEventListener('pointercancel', () => { G.press = false; G.hover = -1; });
  cv.addEventListener('pointerleave', () => { if (!G.press) G.hover = -1; });

  /* ---------- the loop ---------- */
  function tick() {
    const S = G.S;
    if (G.mode === 'cpu' && S && !G.paused) {
      let ci = 0; const cs = 1 - G.me;
      if (S.ph === 'play' && S.turn === cs) {
        if (!G.job) { G.job = CPU.think(S, cs, G.lv); G.jobT = 0; G.jobMove = 0; G.jobDelay = 26 + ((Math.random() * 30) | 0); }
        G.jobT++; if (!G.jobMove) G.jobMove = G.job.step(5);
        if (G.jobMove && G.jobT >= G.jobDelay) { ci = G.jobMove; G.job = null; }
      } else G.job = null;
      SIM.step(S, G.me === 0 ? [myInput(), ci] : [ci, myInput()]);
    } else if (G.mode === 'online' && N.eng) { const S2 = N.tick(myInput()); if (S2) G.S = S2; }
    const T = G.S;
    if (T && G.mode && !G.ended && T.ph === 'over' && T.pt >= (T.why === 'time' ? 45 : 110)) matchOver();
  }
  const fmt = k => { const s = Math.max(0, Math.ceil(k / 60)); return ((s / 60) | 0) + ':' + String(s % 60).padStart(2, '0'); };
  function render(now) {
    const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); water(t);
    const S = G.S;
    if (!G.mode || !S) { const d = G.demo; demoStep(now); watch(d.S, d.V, true, now); g.globalAlpha = 0.9; board(d.S, d.V, now, { demo: true, me: 0, hover: -1, line: d.S.ph === 'over' ? d.S.line : null }); g.globalAlpha = 1; return; }
    if (G.view.n !== S.n) G.view = newView(S);
    watch(S, G.view, false, now);
    const act = canAct();
    board(S, G.view, now, { me: G.me, hover: act ? G.hover : -1, touch: G.touch && G.press, line: S.ph === 'over' && S.why === 'chain' ? S.line : null });
    // HUD
    const me = G.me, play = S.ph === 'play';
    for (const [el, side] of [[$('#ckMe'), me], [$('#ckThem'), 1 - me]]) {
      el.querySelector('b').textContent = fmt(S.clock[side]);
      el.classList.toggle('on', play && S.turn === side); el.classList.toggle('low', play && S.turn === side && S.clock[side] <= 600);
    }
    if (play && S.turn === me && S.clock[me] <= 600) { const sec = Math.ceil(S.clock[me] / 60); if (sec !== G.sec) { G.sec = sec; if (scr === null) SFX.tick(); } } else G.sec = -1;
    $('#swapBtn').hidden = !(act && S.canSwap) || G.peek;
    const mine = `<b class="c${me}">${COL[me].name}</b>`;
    let tip;
    if (S.ph === 'ready') tip = `You are ${mine}. Join the two ${mine} banks.`;
    else if (S.ph === 'over') tip = S.win === me ? 'You win!' : `${esc(them())} wins.`;
    else if (S.turn === me) tip = S.canSwap ? `Your turn. Place a piling, or take over theirs.` : `Your turn. Join the two ${mine} banks.`;
    else tip = G.mode === 'cpu' ? 'The computer is thinking…' : `${esc(them())}'s turn…`;
    if (G.tipWas !== tip) { G.tipWas = tip; $('#tip').innerHTML = tip; }
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    $('#net').textContent = G.mode === 'online' ? N.netLine() : '';
  }
  window.__bw = { G, SIM, CPU, get scr() { return scr; }, get N() { return N; }, canAct, place, takeOver,
    xy(c) { const S = G.S || G.demo.S, L = layout(S.n), r = cv.getBoundingClientRect(); return { x: r.left + L.pos[c][0], y: r.top + L.pos[c][1] }; }, layout: () => layout((G.S || G.demo.S).n) };
  D.loop(tick, render);
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
window.Look.icons();
