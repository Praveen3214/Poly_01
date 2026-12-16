/* Pipe Duel: screens, the hand of pieces, sound, the computer plumber and online play (rollback, via ../common/duel.js). */
(function () {
  'use strict';
  const PD = window.PD, D = window.Duel, { $, Snd } = D;
  const V = window.PDView.create($('#gl'));
  const rec = D.records('pduel-rec');
  Snd.init('pduel-sound');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const COL = ['#22d3ee', '#ff8a1f'], COL2 = ['#7ee7f7', '#ffbd7a'];

  /* ---------- the pieces as little pictures (as they look from your side of the board) ---------- */
  const MID = [[50, 0], [100, 50], [50, 100], [0, 50]];
  function pipePath(a, b) {
    const A = MID[a], B = MID[b];
    if ((a ^ 2) === b) return `M${A[0]} ${A[1]}L${B[0]} ${B[1]}`;
    const K = [A[0] + B[0] - 50, A[1] + B[1] - 50], cr = (A[0] - K[0]) * (B[1] - K[1]) - (A[1] - K[1]) * (B[0] - K[0]);
    return `M${A[0]} ${A[1]}A50 50 0 0 ${cr > 0 ? 1 : 0} ${B[0]} ${B[1]}`;
  }
  function pieceSVG(k, s) {
    let body = '';
    if (k === PD.VALVE) body = `<rect x="16" y="22" width="68" height="62" rx="8" fill="#8d8f94" stroke="#1b1530" stroke-width="4"/><circle cx="50" cy="48" r="20" fill="none" stroke="#1b1530" stroke-width="12"/><circle cx="50" cy="48" r="20" fill="none" stroke="#e03131" stroke-width="7"/><path d="M30 48H70M50 28V68" stroke="#e03131" stroke-width="6"/><circle cx="50" cy="48" r="6" fill="#55606e" stroke="#1b1530" stroke-width="3"/>`;
    else if (k === PD.PUMP) body = `<rect x="22" y="30" width="56" height="54" rx="10" fill="#d4a63a" stroke="#1b1530" stroke-width="4"/><path d="M56 22L38 58H50L44 80L64 46H52Z" fill="#fff36b" stroke="#1b1530" stroke-width="4" stroke-linejoin="round"/>`;
    else {
      const m = s === 1 ? PD.rot2(k) : k;
      const ch = window.PDView.channels(m);
      for (const [a, b] of ch) body += `<path d="${pipePath(a, b)}" fill="none" stroke="#1b1530" stroke-width="30"/>`;
      for (const [a, b] of ch) body += `<path d="${pipePath(a, b)}" fill="none" stroke="${COL[s]}" stroke-width="20"/><path d="${pipePath(a, b)}" fill="none" stroke="#ffffff66" stroke-width="5"/>`;
      if (m === 15) body += `<rect x="36" y="36" width="28" height="28" rx="5" fill="${COL[s]}" stroke="#1b1530" stroke-width="4"/>`;
    }
    return `<svg class="pz" viewBox="-6 -6 112 112" aria-hidden="true"><rect x="-4" y="-4" width="108" height="108" rx="14" fill="#ffffff10"/>${body}</svg>`;
  }
  const NAME = { 10: 'Straight', 5: 'Straight', 3: 'Bend', 6: 'Bend', 12: 'Bend', 9: 'Bend', 15: 'Crossing', [PD.VALVE]: 'Valve', [PD.PUMP]: 'Surge' };
  $('#specials').innerHTML = `<div>${pieceSVG(PD.VALVE, 0)}<span><b>Valve</b>: seals any empty tile with a stone, so nobody can build there.</span></div><div>${pieceSVG(PD.PUMP, 0)}<span><b>Surge pump</b>: your rival's flow runs twice as fast for 5 seconds.</span></div><div>${pieceSVG(15, 0)}<span><b>Crossing</b>: your flow can pass through it twice, once each way.</span></div>`;

  const SCREENS = ['title', 'how', 'level', 'online', 'pause', 'over'];
  let scr = 'title';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }

  const G = { mode: '', S: null, me: 0, lv: 1, mem: {}, paused: false, ended: false, sel: 0, cmd: 0, cnt: 0, pend: null, hover: -1, cur: -1, demo: null, dm: [{}, {}] };
  window.__pd = { G, PD, V, get scr() { return scr; }, get N() { return N; }, tryPlace, pick };

  /* ---------- sound ---------- */
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const SFX = {
    ui() { Snd.audio(); Snd.tone(620, 0, 0.07, 'triangle', 0.14); },
    place(mine) { Snd.tone(mine ? 210 : 160, 0, 0.12, 'square', 0.07, mine ? 120 : 90); Snd.noise(0, 0.07, 0.12, 1800); Snd.tone(mine ? 880 : 660, 0.02, 0.06, 'triangle', 0.05); },
    valve() { Snd.tone(1250, 0, 0.18, 'triangle', 0.09); Snd.tone(940, 0.03, 0.22, 'triangle', 0.07); Snd.noise(0, 0.25, 0.18, 2600, 'highpass'); },
    pump(mine) { Snd.noise(0, 0.8, 0.22, 1200, 'bandpass'); Snd.tone(mine ? 260 : 520, 0, 0.7, 'sawtooth', 0.06, mine ? 900 : 180); },
    blip(mine) { Snd.tone(mine ? 520 : 400, 0, 0.09, 'sine', mine ? 0.06 : 0.03, mine ? 760 : 560); },
    nope() { Snd.tone(150, 0, 0.18, 'sawtooth', 0.08); },
    stuck() { for (let i = 0; i < 4; i++) Snd.tone(140 + i * 30, i * 0.07, 0.12, 'sine', 0.12, 90); Snd.noise(0, 0.5, 0.12, 500); },
    spill() { Snd.noise(0, 1.3, 0.55, 900); Snd.tone(90, 0, 0.9, 'sine', 0.4, 40); },
    go() { [60, 64, 67, 72].forEach((m, i) => Snd.tone(mf(m), i * 0.07, 0.4, 'square', 0.06)); },
    round(won) { (won ? [67, 72, 76] : [64, 60, 57]).forEach((m, i) => Snd.tone(mf(m), i * 0.11, 0.35, 'triangle', 0.14)); },
    win() { [60, 64, 67, 72, 76, 79].forEach((m, i) => Snd.tone(mf(m), i * 0.09, 0.5, 'triangle', 0.18)); },
    lose() { [67, 63, 60, 55].forEach((m, i) => Snd.tone(mf(m), i * 0.16, 0.5, 'sawtooth', 0.06)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  let bannerT = 0;
  function banner(t, ms = 1800, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Computer';
  const BASETIP = 'Pick a piece, then tap a glowing tile';
  let tipT = 0; function tip(t, ms = 2000) { $('#tip').textContent = t; clearTimeout(tipT); tipT = setTimeout(() => { $('#tip').textContent = BASETIP; }, ms); }

  function onEvents(evs) {
    if (!G.mode) return;
    V.events(evs);
    for (const e of evs) {
      const mine = e.i === G.me;
      if (e.t === 'place') SFX.place(mine);
      else if (e.t === 'valve') SFX.valve();
      else if (e.t === 'nope') { if (mine) { SFX.nope(); G.pend = null; } }
      else if (e.t === 'pump') { SFX.pump(mine); if (mine) banner('Surge sent!', 1300, COL2[1 - G.me]); else { banner('Surge! Your flow is racing', 1800, '#fca5a5'); D.vib(80); } }
      else if (e.t === 'enter') SFX.blip(mine);
      else if (e.t === 'stuck') { if (mine) { SFX.stuck(); D.vib([60, 40, 60]); banner('Backing up!', 1300, '#fca5a5'); tip('Your flow is blocked. Give it somewhere to go!', 3000); } }
      else if (e.t === 'spill') { SFX.spill(); D.vib(150); }
      else if (e.t === 'go') { SFX.go(); banner('Flow!', 1100, COL2[G.me]); }
      else if (e.t === 'round') { banner('Round ' + (G.S.round + 1), 1300); G.pend = null; }
      else if (e.t === 'rend') { const w = e.i; setTimeout(() => { if (!G.mode) return; SFX.round(w === G.me); banner(w < 0 ? 'Even round' : w === G.me ? 'Round to you!' : `Round to ${them()}`, 2000, w < 0 ? '' : w === G.me ? COL2[G.me] : '#fca5a5'); }, 500); }
      else if (e.t === 'end') setTimeout(() => matchOver(e.i), 400);
    }
  }

  /* ---------- the hand ---------- */
  const hand = $('#hand');
  for (let i = 0; i < 3; i++) { const b = document.createElement('button'); b.className = 'pc'; b.dataset.i = i; b.innerHTML = `<em>${i + 1}</em><div class="pic"></div><div class="lab"></div><div class="cd"></div>`; hand.appendChild(b); }
  const nextEl = document.createElement('div'); nextEl.id = 'next'; hand.appendChild(nextEl);
  let handKey = '';
  function drawHand(S) {
    const key = S.h[G.me].join(',') + ':' + PD.deal(S.rs, S.dn[G.me], G.me) + ':' + G.sel + ':' + G.me;
    if (key === handKey) return; handKey = key;
    [...hand.querySelectorAll('.pc')].forEach((b, i) => { const k = S.h[G.me][i]; b.querySelector('.pic').innerHTML = pieceSVG(k, G.me); b.querySelector('.lab').textContent = NAME[k] || ''; b.classList.toggle('sel', i === G.sel); b.setAttribute('aria-label', `${NAME[k]}${i === G.sel ? ', selected' : ''}`); });
    nextEl.innerHTML = pieceSVG(PD.deal(S.rs, S.dn[G.me], G.me), G.me);
  }
  function pick(i) {
    const S = G.S; if (!S) return; G.sel = i; handKey = ''; SFX.ui();
    const k = S.h[G.me][i];
    if (k === PD.PUMP) { if (S.ph === 'flow') tryPlace(0); else tip('The surge works once the flows start'); return; }
    tip(k === PD.VALVE ? 'Tap any empty tile to seal it' : BASETIP);
  }
  hand.addEventListener('pointerdown', e => { const b = e.target.closest('.pc'); if (!b) return; e.preventDefault(); Snd.audio(); pick(+b.dataset.i); });

  function whyNot(S, k, c) {
    if (S.ph !== 'build' && S.ph !== 'flow') return 'Wait for the next round';
    if (k === PD.PUMP) return 'The surge works once the flows start';
    const t = S.k[c], own = S.o[c] === G.me;
    if (k === PD.VALVE) return t ? 'Valves go on empty tiles' : 'The two tiles in front of a flow are safe';
    if (t === PD.SRC) return 'That is a tank';
    if (t === PD.ROCK) return 'That tile is sealed';
    if (t && !own) return `That pipe belongs to ${them()}`;
    if (t && own) return 'That pipe already has liquid in it';
    if (PD.ahead(S, c, G.me)) return 'The two tiles in front of a flow are safe';
    return 'Lay pipe next to your own pipe';
  }
  function tryPlace(c) {
    const S = G.S; if (!S || !G.mode) return false;
    const slot = G.sel, k = S.h[G.me][slot];
    if (!PD.legal(S, G.me, k, c)) { SFX.nope(); tip(whyNot(S, k, c)); return false; }
    if (S.cd[G.me] > 0) { G.pend = { c, slot }; return true; }    // sent as soon as your hands are free
    send(c, slot); return true;
  }
  function send(c, slot) { G.cnt++; G.cmd = PD.encode(c, slot, G.cnt); G.pend = null; }

  // tapping the board
  const gl = $('#gl');
  gl.addEventListener('pointermove', e => { if (scr !== null || !G.mode) return; G.hover = V.cell(e.clientX, e.clientY); G.cur = -1; });
  gl.addEventListener('pointerleave', () => { G.hover = -1; });
  gl.addEventListener('pointerdown', e => { if (scr !== null || !G.mode) return; Snd.audio(); const c = V.cell(e.clientX, e.clientY); if (e.pointerType !== 'mouse') G.hover = c; if (c >= 0) tryPlace(c); });
  // keys: 1-3 pick a piece, arrows move a cursor, Enter or Space lays it
  window.addEventListener('keydown', e => {
    if (scr !== null || !G.mode) return;
    const n = parseInt(e.key, 10); if (n >= 1 && n <= 3) { pick(n - 1); return; }
    if (e.key === 'Escape') { pause(); return; }
    const A = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[e.key];
    if (A != null) {
      e.preventDefault(); if (G.cur < 0) { const q = PD.chain(G.S, G.me); G.cur = q.end >= 0 ? q.end : q.last; }
      const d = G.me === 1 ? A ^ 2 : A, nx = PD.nb(G.cur, d); if (nx >= 0) G.cur = nx; G.hover = G.cur; return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && G.cur >= 0) { e.preventDefault(); tryPlace(G.cur); }
  });

  /* ---------- practice ---------- */
  function startCpu(lv) {
    G.mode = 'cpu'; G.lv = lv; G.me = 0; G.mem = {}; G.paused = false; G.ended = false; G.cmd = 0; G.cnt = 0; G.sel = 0; G.pend = null; G.hover = -1; handKey = '';
    G.S = PD.newMatch((crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1);
    V.reset(); V.setSide(0); names(); show(null); banner('Build!', 1300); tip(BASETIP); Snd.audio();
  }
  function names() {
    $('#nMe').textContent = D.prof.name || 'You'; $('#nThem').textContent = them(); $('#tThem').textContent = them();
    for (const id of ['#nMe', '#dMe', '#lMe']) $(id).style.color = COL2[G.me]; for (const id of ['#nThem', '#dThem', '#lThem']) $(id).style.color = COL2[1 - G.me];
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startCpu(+b.dataset.lv); });
  function pause() { SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The round keeps going while this menu is open.' : ''; if (G.mode === 'cpu') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; V.reset(); show('title'); newDemo(); }

  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, won = w === G.me;
    $('#ovHead').textContent = won ? 'You win!' : `${them()} wins`;
    $('#ovHead').style.color = won ? 'var(--brass)' : '#fca5a5';
    const why = { edge: 'ran off the edge', open: 'ran out of pipe', valve: 'ran into a valve', block: 'was cut off', kink: 'hit a pipe facing the wrong way', both: 'burst at the same moment' }[S.why];
    $('#ovWhy').textContent = S.why === 'both' ? 'In the last round both flows burst together, and the longer line took it.' : why ? `In the last round, ${won ? them() + "'s" : 'your'} flow ${why}.` : '';
    $('#ovScore').innerHTML = `<span style="color:${COL2[G.me]}">${S.score[G.me]}</span> – <span style="color:${COL2[1 - G.me]}">${S.score[1 - G.me]}</span>`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv, won); line = `Against the ${['relaxed', 'normal', 'sharp'][G.lv]} computer: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your duels against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    (won ? SFX.win : SFX.lose)(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startCpu(G.lv); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'pipe-duel-v1', proto: 1, game: 'Pipe Duel', invite: 'Out-plumb me in Pipe Duel!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      G.mode = 'online'; G.me = N.side; G.ended = false; G.cmd = 0; G.cnt = 0; G.sel = 0; G.pend = null; G.hover = -1; handKey = ''; G.S = PD.newMatch(m.seed);
      V.reset(); V.setSide(G.me); names(); show(null); banner('Build!', 1300); tip(G.me === 1 ? 'Your flow is orange. ' + BASETIP : BASETIP, 3000);
      return { state: G.S, step: PD.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your duels against ${fn}: ${r.w} won, ${r.l} lost.` : '';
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
  function newDemo() { G.demo = PD.newMatch((Math.random() * 1e9 | 0) + 1); G.dm = [{}, {}]; V.reset(); V.setSide(0); }
  newDemo();
  function tick() {
    // a piece waiting for your hands to be free
    if (G.pend && G.S && G.S.cd[G.me] === 0) { const p = G.pend; if (PD.legal(G.S, G.me, G.S.h[G.me][p.slot], p.c)) send(p.c, p.slot); else G.pend = null; }
    if (G.mode === 'cpu' && G.S && !G.paused) { PD.step(G.S, [G.cmd, PD.cpu(G.S, 1, G.lv, G.mem)]); onEvents(G.S.ev); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(G.cmd); if (S) G.S = S; }
    else if (!G.mode && G.demo) { const S = G.demo; PD.step(S, [PD.cpu(S, 0, 1, G.dm[0]), PD.cpu(S, 1, 1, G.dm[1])]); V.events(S.ev); if (S.ph === 'over' || S.round > 1) newDemo(); }
  }
  let lastR = performance.now(), hudKey = '';
  const fmt = f => (f / 60).toFixed(1) + ' s';
  function render(now) {
    const dt = Math.min(0.1, (now - lastR) / 1000); lastR = now;
    const S = G.mode ? G.S : G.demo; if (!S) return;
    V.attract = !G.mode || scr === 'over';
    const piece = G.mode && scr === null ? S.h[G.me][G.sel] : -1;
    V.draw(S, now, dt, G.mode ? { me: G.me, piece, hover: scr === null ? G.hover : -1 } : null);
    if (!G.mode) return;
    drawHand(S);
    // cooldown shade over the hand
    const cd = S.cd[G.me] / PD.COOL; for (const el of hand.querySelectorAll('.cd')) el.style.transform = `scaleY(${Math.max(0, cd)})`;
    // round, score and phase
    const key = S.score.join() + S.round + G.me;
    if (key !== hudKey) { hudKey = key; const dots = n => '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(PD.WIN - n); $('#dMe').innerHTML = dots(S.score[G.me]); $('#dThem').innerHTML = dots(S.score[1 - G.me]); }
    $('#ph').textContent = S.ph === 'build' ? 'Flow in ' + Math.ceil((PD.START - S.rt) / 60) : S.ph === 'flow' ? 'Round ' + (S.round + 1) : S.ph === 'gap' ? 'Next round…' : 'Done';
    for (const [s, sl, g, box] of [[G.me, '#sMe', '#gMe', '#lMe'], [1 - G.me, '#sThem', '#gThem', '#lThem']]) {
      const left = PD.slack(S, s), f = S.fl[s];
      $(sl).textContent = !f.run ? 'burst' : S.stuck[s] ? 'backing up!' : S.ph === 'build' ? fmt(left - (PD.START - S.rt)) + ' ready' : fmt(left - S.bk[s] / (S.pump[s] > 0 ? 2 : 1)) + (S.pump[s] > 0 ? ' ⚡' : '');
      $(g).style.width = (S.bk[s] / PD.BACKUP * 100) + '%';
      $(box).classList.toggle('warn', S.ph === 'flow' && f.run && (S.stuck[s] || left - S.bk[s] < 180));
    }
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    $('#net').textContent = G.mode === 'online' ? N.netLine() : '';
  }
  D.loop(tick, render);
  window.addEventListener('resize', () => V.resize());
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('title');
})();
Look.icons();
