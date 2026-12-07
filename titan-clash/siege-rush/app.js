/* Siege Rush: screens, cards, sound, the computer general and online play (rollback, via ../common/duel.js). */
(function () {
  'use strict';
  const SR = window.SR, D = window.Duel, { $, Snd } = D, U = SR.U;
  const V = window.SRView.create($('#gl'));
  const rec = D.records('srush-rec');
  Snd.init('srush-sound');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const UICO = ['shield', 'bow', 'fist', 'ram', 'catapult', 'hawk', 'meteor', 'fence'];
  $('#unitList').innerHTML = U.map((u, k) => `<div>${Look.icon(UICO[k])} <b>${u.n}</b> (${u.cost}): ${u.desc}</div>`).join('');

  const SCREENS = ['title', 'how', 'level', 'online', 'pause', 'over'];
  let scr = 'title';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }

  const G = { mode: '', S: null, me: 0, lv: 1, mem: {}, paused: false, ended: false, sel: -1, cmd: 0, cnt: 0, demo: null, dm: [{}, {}] };
  window.__sr = { G, SR, V, get scr() { return scr; }, get N() { return N; }, order };

  /* ---------- sound ---------- */
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const SFX = {
    ui() { Snd.audio(); Snd.tone(620, 0, 0.07, 'triangle', 0.14); },
    dep(mine) { Snd.tone(mine ? 392 : 262, 0, 0.12, 'square', 0.06); Snd.tone(mine ? 523 : 330, 0.08, 0.16, 'square', 0.06); Snd.noise(0, 0.12, 0.08, 600); },
    nope() { Snd.tone(150, 0, 0.18, 'sawtooth', 0.08); },
    cast() { Snd.noise(0, 0.6, 0.12, 1500, 'bandpass'); Snd.tone(900, 0, 0.6, 'sine', 0.08, 200); },
    burn() { Snd.noise(0, 0.9, 0.5, 700); Snd.tone(80, 0, 0.6, 'sine', 0.45, 35); },
    die() { Snd.noise(0, 0.08, 0.06, 1200); },
    thud() { Snd.tone(110, 0, 0.2, 'sine', 0.25, 50); Snd.noise(0, 0.15, 0.15, 500); },
    fall() { Snd.noise(0, 1.6, 0.6, 500); Snd.tone(70, 0, 1.2, 'sine', 0.5, 30); [60, 64, 67].forEach((m, i) => Snd.tone(mf(m), 0.3 + i * 0.12, 0.5, 'sawtooth', 0.07)); },
    horn() { [55, 62, 67, 74].forEach((m, i) => Snd.tone(mf(m), i * 0.1, 0.45, 'sawtooth', 0.07)); },
    win() { [60, 64, 67, 72, 76, 79].forEach((m, i) => Snd.tone(mf(m), i * 0.09, 0.5, 'triangle', 0.18)); },
    lose() { [67, 63, 60, 55].forEach((m, i) => Snd.tone(mf(m), i * 0.16, 0.5, 'sawtooth', 0.06)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  let bannerT = 0;
  function banner(t, ms = 1800, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Computer';

  let dieT = 0;
  function onEvents(evs) {
    if (!G.mode) return;
    V.events(evs);
    for (const e of evs) {
      if (e.t === 'dep') SFX.dep(e.i === G.me);
      else if (e.t === 'nope') { if (e.i === G.me) { SFX.nope(); tip('Not possible there, or not enough energy'); } }
      else if (e.t === 'cast') SFX.cast();
      else if (e.t === 'burn') SFX.burn();
      else if (e.t === 'die') { const n = performance.now(); if (n - dieT > 80) { dieT = n; SFX.die(); } }
      else if (e.t === 'thud') SFX.thud();
      else if (e.t === 'fall') { SFX.fall(); D.vib(120); banner(e.i === G.me ? (e.k === SR.KEEP ? 'Your keep has fallen!' : 'You lost a tower!') : (e.k === SR.KEEP ? 'Their keep is down!' : 'Tower down!'), 1800, e.i === G.me ? '#fca5a5' : '#93c5fd'); }
      else if (e.t === 'x2') { SFX.horn(); banner('Double energy!', 2000); }
      else if (e.t === 'ot') { SFX.horn(); banner('Overtime! Next tower wins', 2400); }
      else if (e.t === 'end') setTimeout(() => matchOver(e.i), 1600);
    }
  }

  /* ---------- cards and orders ---------- */
  const cards = $('#cards');
  U.forEach((u, k) => { const b = document.createElement('button'); b.className = 'card-u'; b.dataset.k = k; b.innerHTML = `<em>${u.cost}</em><b>${Look.icon(UICO[k])}</b>${u.n}`; b.setAttribute('aria-label', `${u.n}, costs ${u.cost}`); cards.appendChild(b); });
  $('#ticks').innerHTML = '<i></i>'.repeat(10);
  let tipT = 0; function tip(t) { $('#tip').textContent = t; clearTimeout(tipT); tipT = setTimeout(() => { $('#tip').textContent = G.sel >= 0 ? (U[G.sel].spell ? 'Tap anywhere to drop the fire rain' : 'Tap the glowing part of the field') : 'Pick a card, then tap the field on your side'; }, 1800); }
  function select(k) { G.sel = G.sel === k ? -1 : k; for (const b of cards.children) b.classList.toggle('sel', +b.dataset.k === G.sel); tip(G.sel < 0 ? 'Pick a card, then tap the field on your side' : U[G.sel].spell ? 'Tap anywhere to drop the fire rain' : 'Tap the glowing part of the field'); }
  function order(k, cx, cy) {
    const S = G.S; if (!S || S.ph !== 'play') return false;
    if (S.en[G.me] < U[k].cost * 1000) { SFX.nope(); tip(`${U[k].n} needs ${U[k].cost} energy`); return false; }
    if (!U[k].spell && !SR.zoneOk(S, G.me, cx * 1000 + 500, cy * 1000 + 500)) { SFX.nope(); tip('Only on the glowing part of the field'); return false; }
    G.cnt++; G.cmd = SR.encode(k, cx, cy, G.cnt); select(-1); return true;
  }
  // tap a card, then the field; or drag a card onto the field
  let drag = null;
  cards.addEventListener('pointerdown', e => { const b = e.target.closest('.card-u'); if (!b) return; e.preventDefault(); Snd.audio(); const k = +b.dataset.k; drag = { k, x: e.clientX, y: e.clientY, moved: false, wasSel: G.sel === k }; if (G.sel !== k) select(k); SFX.ui(); });
  window.addEventListener('pointermove', e => {
    if (drag) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 18) drag.moved = true; }
    if (G.sel >= 0 && scr === null) { const c = V.ground(e.clientX, e.clientY); const over = !document.elementFromPoint(e.clientX, e.clientY)?.closest('#bottom'); V.aimAt(over ? c : null, c && G.S && (U[G.sel].spell || SR.zoneOk(G.S, G.me, c.cx * 1000 + 500, c.cy * 1000 + 500))); }
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved) { const el = document.elementFromPoint(e.clientX, e.clientY); if (el && el.id === 'gl') { const c = V.ground(e.clientX, e.clientY); if (c) order(d.k, c.cx, c.cy); } else select(-1); V.aimAt(null); }
    else if (d.wasSel) select(-1);
  });
  $('#gl').addEventListener('pointerup', e => { if (drag || scr !== null || G.sel < 0) return; const c = V.ground(e.clientX, e.clientY); if (c) order(G.sel, c.cx, c.cy); V.aimAt(null); });
  window.addEventListener('keydown', e => { if (scr !== null) return; const n = parseInt(e.key, 10); if (n >= 1 && n <= 8) select(n - 1); if (e.key === 'Escape') { if (G.sel >= 0) select(-1); else pause(); } });

  /* ---------- practice ---------- */
  function startCpu(lv) {
    G.mode = 'cpu'; G.lv = lv; G.me = 0; G.mem = {}; G.paused = false; G.ended = false; G.cmd = 0; G.cnt = 0; select(-1);
    G.S = SR.newMatch((crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1); G.S.bonus = [0, [-1, 0, 1][lv]];
    V.reset(); V.setSide(0); names(); show(null); banner('Charge!', 1400); Snd.audio();
  }
  function names() {
    $('#nMe').textContent = D.prof.name || 'You'; $('#nThem').textContent = them();
    const c = ['#93c5fd', '#fca5a5']; for (const id of ['#nMe', '#tMe']) $(id).style.color = c[G.me]; for (const id of ['#nThem', '#tThem']) $(id).style.color = c[1 - G.me];
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startCpu(+b.dataset.lv); });
  function pause() { SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The battle keeps going while this menu is open.' : ''; if (G.mode === 'cpu') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; select(-1); V.reset(); show('title'); newDemo(); }

  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, won = w === G.me, draw = w < 0;
    $('#ovHead').textContent = draw ? 'A draw!' : won ? 'Victory!' : `${them()} wins`;
    $('#ovHead').style.color = draw ? 'var(--dim)' : won ? 'var(--gold)' : '#fca5a5';
    const who = won ? 'You' : them();
    $('#ovWhy').textContent = draw ? 'Both sides held on to the end.' : { keep: `${who} stormed the keep.`, towers: `${who} knocked down more towers.`, sudden: `${who} took the first tower in overtime.`, health: `${who} kept their towers in better shape.` }[S.why] || '';
    const c = ['#93c5fd', '#fca5a5']; $('#ovScore').innerHTML = `<span style="color:${c[G.me]}">${S.taken[G.me]}</span> ${Look.icon('castle')} <span style="color:${c[1 - G.me]}">${S.taken[1 - G.me]}</span>`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv, draw ? null : won); line = `Against the ${['relaxed', 'normal', 'sharp'][G.lv]} computer: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, draw ? null : won); line = `Your battles against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    (won ? SFX.win : SFX.lose)(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startCpu(G.lv); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'siege-rush-v1', proto: 1, game: 'Siege Rush', invite: 'Storm my keep in Siege Rush!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      G.mode = 'online'; G.me = N.side; G.ended = false; G.cmd = 0; G.cnt = 0; select(-1); G.S = SR.newMatch(m.seed);
      V.reset(); V.setSide(G.me); names(); show(null); banner('Charge!', 1400);
      return { state: G.S, step: SR.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your battles against ${fn}: ${r.w} won, ${r.l} lost.` : '';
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
  function newDemo() { G.demo = SR.newMatch((Math.random() * 1e9 | 0) + 1); G.dm = [{}, {}]; V.reset(); V.setSide(0); }
  newDemo();
  function tick() {
    if (G.mode === 'cpu' && G.S && !G.paused) { SR.step(G.S, [G.cmd, SR.cpu(G.S, 1, G.lv, G.mem)]); onEvents(G.S.ev); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(G.cmd); if (S) G.S = S; }
    else if (!G.mode && G.demo) { const S = G.demo; SR.step(S, [SR.cpu(S, 0, 1, G.dm[0]), SR.cpu(S, 1, 1, G.dm[1])]); V.events(S.ev); if (S.ph === 'over') newDemo(); }
  }
  let lastR = performance.now(), cardKey = '';
  function render(now) {
    const dt = Math.min(0.1, (now - lastR) / 1000); lastR = now;
    const S = G.mode ? G.S : G.demo; if (!S) return;
    if (G.mode) V.showZone(S, G.me, G.sel); else V.showZone(S, 0, -1);
    V.attract = !G.mode || scr === 'over'; V.draw(S, now, dt, G.me);
    if (!G.mode) return;
    const en = S.en[G.me]; $('#efill').style.width = (en / SR.EMAX * 100) + '%'; $('#etxt').textContent = Math.floor(en / 1000) + (S.t > SR.DOUBLE_AT ? '  ×2' : '');
    const key = Math.floor(en / 1000) + ':' + G.sel; if (key !== cardKey) { cardKey = key; for (const b of cards.children) b.classList.toggle('poor', en < U[+b.dataset.k].cost * 1000); }
    const left = S.ot ? SR.TIME + SR.OT - S.t : SR.TIME - S.t, s = Math.max(0, Math.ceil(left / 60));
    $('#tm').textContent = (S.ot ? 'OT ' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); $('#tm').classList.toggle('hot', S.t > SR.DOUBLE_AT);
    $('#tMe').textContent = S.taken[G.me]; $('#tThem').textContent = S.taken[1 - G.me];
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    $('#net').textContent = G.mode === 'online' ? N.netLine() : '';
  }
  D.loop(tick, render);
  window.addEventListener('resize', () => V.resize());
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('title');
})();
Look.icons();
if (window.SRModels) SRModels.load();
