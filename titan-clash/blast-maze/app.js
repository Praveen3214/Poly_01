/* Blast Maze: screens, controls, sound, the computer opponent and online play (rollback, via ../common/duel.js). */
(function () {
  'use strict';
  const BM = window.BM, D = window.Duel, { $, Snd } = D;
  const V = window.BMView.create($('#gl'));
  const rec = D.records('bmaze-rec');
  Snd.init('bmaze-sound');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  const SCREENS = ['title', 'how', 'level', 'online', 'pause', 'over'];
  let scr = 'title';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }

  /* ---------- game state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, mem: {}, paused: false, ended: false, demo: null, demoMem: [{}, {}] };
  window.__bm = { G, BM, V, get scr() { return scr; }, get N() { return N; } };

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(660, 0, 0.07, 'triangle', 0.14); },
    drop() { Snd.tone(220, 0, 0.12, 'sine', 0.25, 110); Snd.noise(0, 0.05, 0.08, 2000); },
    boom(big) { Snd.noise(0, big ? 0.9 : 0.6, 0.55, 900); Snd.tone(90, 0, 0.5, 'sine', 0.5, 35); Snd.noise(0.02, 0.25, 0.25, 3000, 'highpass'); },
    crate() { Snd.noise(0, 0.12, 0.2, 2500, 'highpass'); Snd.tone(300, 0, 0.08, 'square', 0.04, 150); },
    pick() { [72, 76, 79, 84].forEach((m, i) => Snd.tone(440 * Math.pow(2, (m - 69) / 12), i * 0.05, 0.18, 'triangle', 0.16)); },
    kick() { Snd.noise(0, 0.15, 0.15, 1200, 'bandpass'); },
    die() { Snd.tone(600, 0, 0.6, 'sawtooth', 0.12, 80); },
    wall() { Snd.tone(70, 0, 0.18, 'sine', 0.25, 40); },
    alarm() { for (let k = 0; k < 3; k++) { Snd.tone(880, k * 0.3, 0.14, 'square', 0.06); Snd.tone(660, k * 0.3 + 0.15, 0.14, 'square', 0.06); } },
    go() { Snd.tone(523, 0, 0.12, 'triangle', 0.2); Snd.tone(1046, 0.12, 0.3, 'triangle', 0.22); },
    win() { [60, 64, 67, 72, 76].forEach((m, i) => Snd.tone(440 * Math.pow(2, (m - 69) / 12), i * 0.08, 0.4, 'triangle', 0.18)); },
    lose() { [67, 63, 60].forEach((m, i) => Snd.tone(440 * Math.pow(2, (m - 69) / 12), i * 0.15, 0.4, 'sawtooth', 0.06)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);

  let bannerT = 0;
  function banner(t, ms = 1400, color = '#fff') { const b = $('#banner'); b.textContent = t; b.style.color = color; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  const nameOf = i => i === G.me ? (D.prof.name || 'You') : G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Computer';

  // events from the game (each plays once, even after a rollback)
  function onEvents(evs) {
    if (G.mode === '') { return; }
    V.events(evs);
    let walls = 0;
    for (const e of evs) {
      if (e.t === 'drop') SFX.drop();
      else if (e.t === 'boom') SFX.boom(e.big);
      else if (e.t === 'crate') SFX.crate();
      else if (e.t === 'pick') { if (e.i === G.me) SFX.pick(); }
      else if (e.t === 'kick') SFX.kick();
      else if (e.t === 'die') { SFX.die(); if (e.i === G.me) D.vib(150); }
      else if (e.t === 'wall') walls++;
      else if (e.t === 'close') { SFX.alarm(); banner('Walls closing in!', 1800, '#ff5d2a'); }
      else if (e.t === 'go') { SFX.go(); banner('Go!', 700, '#ffb703'); }
      else if (e.t === 'round') { V.reset(); banner('Round ' + (G.S ? G.S.rd + 1 : ''), 1500); }
      else if (e.t === 'rend') {
        if (e.i < 0) banner('Draw!', 2200, '#b9c3e8');
        else if (e.i === G.me) { banner('You win the round!', 2200, '#ffb703'); SFX.win(); }
        else { banner(nameOf(e.i) + ' wins the round', 2200, '#22d3ee'); SFX.lose(); }
      }
      else if (e.t === 'match') setTimeout(() => matchOver(e.i), 1500);
    }
    if (walls) SFX.wall();
  }

  /* ---------- controls ---------- */
  const keys = []; let dropKey = false, dropBtn = false, stickDir = 0;
  const KEYD = { ArrowUp: 1, KeyW: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3, ArrowRight: 4, KeyD: 4 };
  window.addEventListener('keydown', e => {
    if (KEYD[e.code]) { if (!keys.includes(KEYD[e.code])) keys.push(KEYD[e.code]); e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') { if (scr === null) { dropKey = true; e.preventDefault(); } }
    if (e.code === 'Escape' && scr === null) pause();
  });
  window.addEventListener('keyup', e => { const d = KEYD[e.code]; if (d) { const k = keys.lastIndexOf(d); if (k >= 0) keys.splice(k, 1); } if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyJ') dropKey = false; });
  window.addEventListener('blur', () => { keys.length = 0; dropKey = dropBtn = false; stickDir = 0; });
  // a floating stick: put a thumb down anywhere on the left side
  const stick = $('#stick'), canvas = $('#gl'); let sp = null;
  canvas.addEventListener('pointerdown', e => { if (scr !== null || e.clientX > innerWidth * 0.62) return; sp = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} stick.style.display = 'block'; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.firstChild.style.transform = ''; $('#padHint').hidden = true; });
  canvas.addEventListener('pointermove', e => {
    if (!sp || e.pointerId !== sp.id) return; let dx = e.clientX - sp.x, dy = e.clientY - sp.y; const L = Math.hypot(dx, dy);
    if (L > 50) { sp.x += dx * (1 - 50 / L); sp.y += dy * (1 - 50 / L); stick.style.left = sp.x + 'px'; stick.style.top = sp.y + 'px'; dx = e.clientX - sp.x; dy = e.clientY - sp.y; }
    stick.firstChild.style.transform = `translate(${dx}px,${dy}px)`;
    stickDir = Math.hypot(dx, dy) < 12 ? 0 : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 3 : 4) : (dy < 0 ? 1 : 2);
  });
  const endStick = e => { if (sp && e.pointerId === sp.id) { sp = null; stickDir = 0; stick.style.display = 'none'; } };
  canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
  const drop = $('#drop');
  drop.addEventListener('pointerdown', e => { e.preventDefault(); dropBtn = true; drop.classList.add('on'); Snd.audio(); });
  const dropUp = () => { dropBtn = false; drop.classList.remove('on'); };
  drop.addEventListener('pointerup', dropUp); drop.addEventListener('pointercancel', dropUp); drop.addEventListener('pointerleave', dropUp);
  const FLIP = [0, 2, 1, 4, 3];
  function myInput() {
    if (scr !== null) return 0;
    let d = stickDir || keys[keys.length - 1] || 0;
    if (V.flip && d) d = FLIP[d];   // the board is drawn from my side
    return d | (dropKey || dropBtn ? 8 : 0);
  }

  /* ---------- practice ---------- */
  function startCpu(lv) {
    G.mode = 'cpu'; G.lv = lv; G.me = 0; G.mem = {}; G.paused = false; G.ended = false;
    G.S = BM.newMatch((crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1);
    V.reset(); V.flipView(false); hudNames(); show(null); banner('Round 1', 1500); Snd.audio();
  }
  function hudNames() { $('#n0').textContent = nameOf(0); $('#n1').textContent = nameOf(1); $('#padHint').hidden = false; }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startCpu(+b.dataset.lv); });

  function pause() { SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The game keeps going while this menu is open.' : ''; if (G.mode === 'cpu') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; V.reset(); show('title'); newDemo(); }

  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true;
    const won = w === G.me, S = G.S;
    $('#ovHead').textContent = won ? 'You win the match!' : `${nameOf(w)} wins the match`;
    $('#ovHead').style.color = won ? 'var(--amb)' : 'var(--teal)';
    $('#ovScore').innerHTML = `<span class="p0">${S.sc[0]}</span> – <span class="p1">${S.sc[1]}</span>`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv, won); line = `Against the ${['relaxed', 'normal', 'sharp'][G.lv]} computer: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your matches against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    (won ? SFX.win : SFX.lose)(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startCpu(G.lv); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'blast-maze-v1', proto: 1, game: 'Blast Maze', invite: 'Fight me in Blast Maze!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      G.mode = 'online'; G.me = N.side; G.ended = false; G.S = BM.newMatch(m.seed);
      V.reset(); V.flipView(G.me === 0); hudNames(); show(null); banner('Round 1', 1500);
      return { state: G.S, step: BM.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your matches against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('title'); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goCpu').onclick = () => { SFX.ui(); show('level'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('title'); };
  $('#lvBack').onclick = () => { SFX.ui(); show('title'); };

  /* ---------- the loop ---------- */
  function newDemo() { G.demo = BM.newMatch((Math.random() * 1e9 | 0) + 1); G.demoMem = [{}, {}]; V.reset(); V.flipView(false); }
  newDemo();
  function tick() {
    if (G.mode === 'cpu' && G.S && !G.paused) {
      BM.step(G.S, [myInput(), BM.cpu(G.S, 1, G.lv, G.mem)]); onEvents(G.S.ev);
    } else if (G.mode === 'online' && N.eng) {
      const S = N.tick(myInput()); if (S) G.S = S;
    } else if (!G.mode && G.demo) {
      const S = G.demo; BM.step(S, [BM.cpu(S, 0, 1, G.demoMem[0]), BM.cpu(S, 1, 1, G.demoMem[1])]); V.events(S.ev);
      if (S.ph === 'over' || S.rd > 3) newDemo();
    }
  }
  let lastR = performance.now();
  function render(now) {
    const dt = Math.min(0.1, (now - lastR) / 1000); lastR = now;
    const S = G.mode ? G.S : G.demo; if (!S) return;
    V.attract = !G.mode || scr === 'over'; V.draw(S, now, dt, G.mode ? G.me : -1);
    if (!G.mode) return;
    for (const i of [0, 1]) $('#d' + i).textContent = '●'.repeat(S.sc[i]) + '○'.repeat(Math.max(0, BM.ROUND_WIN - S.sc[i]));
    const left = Math.ceil((BM.CLOSE_AT - S.rt) / 60), w = $('#walls');
    w.textContent = S.ph === 'ready' ? 'Get ready' : left > 0 ? `Walls in ${left}s` : 'Walls closing!'; w.classList.toggle('hot', left <= 10);
    const p = S.p[G.me], mk = p.max + ':' + p.rng + ':' + p.spd + ':' + p.kick; if (mk !== G.mineKey) { G.mineKey = mk; const I = Look.icon; $('#mine').innerHTML = `${I('bomb')}${p.max} ${I('fire')}${p.rng} ${I('bolt')}${p.spd}${p.kick ? ' ' + I('boot') : ''}`; }
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    $('#net').textContent = G.mode === 'online' ? N.netLine() : '';
  }
  D.loop(tick, render);
  window.addEventListener('resize', () => V.resize());
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('title');
})();
Look.icons();
if (window.BMModels) BMModels.load();
