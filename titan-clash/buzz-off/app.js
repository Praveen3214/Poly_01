/* Buzz Off: drawing, taps, menus, solo rounds and two-phone duels.
   Each phone runs its own room (sim.js); the duel state (scores, bites, done, sabotage count) goes through
   the rollback engine in ../common/duel.js. Results are read from that state, not from its events. */
(function () {
  'use strict';
  const D = window.Duel, B = window.BZ, { $, Snd } = D, T = B.T, TAU = Math.PI * 2;
  const INK = '#140a33', GOLD = '#ffb703', PINK = '#ff3d8b', TEAL = '#19d3c5', LIME = '#b6f23a';
  const BCOL = [LIME, TEAL, GOLD, PINK, '#ffd84a', '#e8f7ff', '#7be07b', '#7cc8ff', '#ffd0e4'];
  const LVN = B.LV.map(l => l.name);
  Snd.init('buzzoff-sound');
  const rec = D.records('buzzoff-rec');
  const best = D.ls.get('buzzoff-best', {}) || {};
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  const SFX = {
    ui() { Snd.audio(); Snd.tone(520, 0, 0.06, 'triangle', 0.12); },
    swat(c) { Snd.noise(0, 0.07, 0.32, 1500, 'highpass'); Snd.tone(330 * Math.pow(2, Math.min(c, 26) / 12), 0, 0.1, 'triangle', 0.17); },
    zap() { Snd.tone(1400, 0, 0.09, 'sawtooth', 0.1, 300); Snd.noise(0, 0.05, 0.2, 3000, 'highpass'); },
    thud() { Snd.tone(150, 0, 0.1, 'sine', 0.25, 90); },
    miss() { Snd.noise(0, 0.05, 0.1, 500); },
    bad() { Snd.tone(220, 0, 0.16, 'square', 0.12, 140); Snd.tone(165, 0.12, 0.2, 'square', 0.12, 110); },
    bite() { Snd.tone(600, 0, 0.25, 'sawtooth', 0.14, 180); },
    land() { Snd.tone(880, 0, 0.05, 'sine', 0.07); },
    pow() { [523, 659, 784, 1047].forEach((f, i) => Snd.tone(f, i * 0.06, 0.12, 'triangle', 0.15)); },
    gold() { [988, 1319, 1568].forEach((f, i) => Snd.tone(f, i * 0.05, 0.14, 'sine', 0.16)); },
    tele() { for (let i = 0; i < 5; i++) Snd.tone(150 + i * 12, i * 0.09, 0.09, 'sawtooth', 0.09); },
    tick() { Snd.tone(660, 0, 0.08, 'square', 0.1); },
    go() { Snd.tone(990, 0, 0.25, 'square', 0.12); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => Snd.tone(f, i * 0.09, 0.2, 'triangle', 0.16)); },
    lose() { [392, 330, 262].forEach((f, i) => Snd.tone(f, i * 0.14, 0.25, 'triangle', 0.14)); },
    streak() { [784, 988, 1175].forEach((f, i) => Snd.tone(f, i * 0.05, 0.1, 'square', 0.1)); }
  };
  function setSound(on) { Snd.set(on); for (const id of ['#sound', '#sound0']) $(id).textContent = 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  $('#sound').onclick = $('#sound0').onclick = () => { Snd.audio(); setSound(!Snd.on); SFX.ui(); };

  /* ---------- state ---------- */
  const G = { mode: '', R: null, S: null, me: 0, lv: 1, onLv: 1, paused: false, ended: false, roundLoaded: -1, cd: 0, taps: [], hold: null, ptr: new Map(), demo: null,
    parts: [], pops: [], splats: [], slaps: [], bumps: [], shake: 0, flash: 0, snort: 0, tele: null, tipT: 0, gapShown: -1, cnt: -1, doneNote: false };
  const SCREENS = ['home', 'how', 'solo', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const them = () => N.them && N.them.name || 'Friend';
  const rs = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;

  /* ---------- canvas and view ---------- */
  const cv = $('#cv'); let g = cv.getContext('2d');
  let dpr = 1, vw = 0, vh = 0, bg = null, bgKey = '';
  function resize() { dpr = Math.min(2, window.devicePixelRatio || 1); vw = window.innerWidth; vh = window.innerHeight; cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); bgKey = ''; if (!G.mode) newDemo(); }
  window.addEventListener('resize', resize);
  const V = { s: 1, ox: 0, oy: 0 };
  function view(R) { V.s = Math.min(vw / R.W, vh / R.H); V.ox = (vw - R.W * V.s) / 2; V.oy = (vh - R.H * V.s) / 2; }
  const toRoom = (px, py) => ({ x: Math.round((px - V.ox) / V.s), y: Math.round((py - V.oy) / V.s) });
  const toScreen = (x, y) => ({ x: V.ox + x * V.s, y: V.oy + y * V.s });
  const cur = () => G.mode ? G.R : G.demo && G.demo.R;

  window.__bo = { G, B, V, toRoom, toScreen, get scr() { return scr; }, get N() { return N; }, startSolo: lv => startSolo(lv), setAuto(sk) { G.auto = sk ? { sk: B.SKILL[sk] || sk, mem: {} } : null; } };

  /* ---------- rounds ---------- */
  function clearFx() { G.parts = []; G.pops = []; G.splats = []; G.slaps = []; G.bumps = []; G.shake = 0; G.flash = 0; G.tele = null; G.taps = []; G.hold = null; G.ptr.clear(); }
  function newRoom(seed, lv, duo) { const d = B.dims(vw, vh); G.R = B.newRound(seed, lv, d.W, d.H, { duo }); clearFx(); if (G.auto) G.auto.mem = {}; }
  function newDemo() { const d = B.dims(vw || 400, vh || 800); G.demo = { R: B.newRound(rs(), 0, d.W, d.H), mem: {} }; if (!G.mode) clearFx(); }
  function startSolo(lv) { G.mode = 'solo'; G.lv = lv; G.paused = false; G.ended = false; G.cd = B.READY; G.cnt = -1; $('#race').hidden = true; newRoom(rs(), lv, false); show(null); banner('Get ready!', 900, '', LVN[lv] + ' night'); }
  function stepRoom(R, sab) {
    let a = { taps: G.taps, hold: G.hold, sab };
    if (G.auto) { a = B.bot(R, G.auto.mem, G.auto.sk); a.sab = sab; for (const p of a.taps) G.slaps.push({ x: p.x, y: p.y, life: 1 }); }
    B.step(R, a); G.taps = []; fxFrom(R, R.ev, true);
  }
  function soloOver() {
    if (G.ended) return; G.ended = true; const R = G.R, lv = G.lv, st = R.over === 2 ? Math.min(1, B.stars(lv, R.score)) : B.stars(lv, R.score);
    const b = best[lv] || { s: 0, st: 0 }, nb = R.score > b.s; best[lv] = { s: Math.max(b.s, R.score), st: Math.max(b.st, st) }; D.ls.set('buzzoff-best', best);
    const r = rec.solo('lv' + lv, st > 0);
    setTimeout(() => {
      if (G.mode !== 'solo' || G.R !== R) return;
      $('#ovHead').textContent = R.over === 2 ? 'Dadu woke up!' : st >= 3 ? 'Not a single itch!' : st > 0 ? 'Dadu slept through it' : 'Time!';
      $('#ovHead').style.color = R.over === 2 ? '#ff8a8a' : '';
      $('#ovStars').hidden = false; $('#ovStars').innerHTML = [1, 2, 3].map(i => i <= st ? '<b>★</b>' : '★').join('');
      $('#ovScore').textContent = R.score;
      $('#ovLine').textContent = `Swatted ${R.kills} · best combo ${R.best} · bites ${R.bites}` + (R.over === 2 ? ' · three bites end the round, and a woken Dadu gives one star at most' : '');
      $('#ovRec').textContent = (nb && b.s ? `New best on ${LVN[lv]}! (was ${b.s})` : `Best on ${LVN[lv]}: ${best[lv].s}`) + ` · ${r.w} good night${r.w === 1 ? '' : 's'} out of ${r.w + r.l}`;
      $('#ovAgain').textContent = 'Play again'; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
      if (st > 0) SFX.win(); else SFX.lose(); show('over');
    }, 1300);
  }
  function soloStars() { document.querySelectorAll('#solo [data-lv]').forEach(b => { const s = (best[b.dataset.lv] || {}).st || 0; b.querySelector('.lvstar').innerHTML = [1, 2, 3].map(i => i <= s ? '<b>★</b>' : '★').join(''); }); const bs = [0, 1, 2].filter(l => best[l] && best[l].s).map(l => `${LVN[l]} ${best[l].s}`); $('#soloBest').textContent = bs.length ? 'Your best: ' + bs.join(' · ') : 'Three bites wake Dadu and end the round.'; }
  document.querySelectorAll('#solo [data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(+b.dataset.lv); });

  /* ---------- duel ---------- */
  function syncRound() {
    const S = G.S; if (!S) return;
    if (G.roundLoaded !== S.round && (S.ph === 'ready' || S.ph === 'play')) { G.roundLoaded = S.round; newRoom(B.roundSeed(S), S.lv, true); G.doneNote = false; G.cnt = -1; }
    const R = G.R;
    if (S.ph === 'play' && G.roundLoaded === S.round && R) { let n = 0; while (R.t < S.pt && !R.over && n < 4) { stepRoom(R, S.sab[1 - G.me]); n++; } }
  }
  function myInput() { const S = G.S, R = G.R; if (!S || !R || G.roundLoaded !== S.round || S.ph !== 'play') return 0; return B.enc(R.score, R.sabOut, R.bites, R.over ? 1 : 0, S.round); }
  function matchOver() {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, w = S.win, won = w === G.me, tn = them();
    $('#ovHead').textContent = w < 0 ? 'A draw!' : won ? 'You win the duel!' : `${tn} wins the duel`; $('#ovHead').style.color = won || w < 0 ? '' : '#ff8a8a';
    $('#ovStars').hidden = true; $('#ovScore').textContent = `${S.w[G.me]} – ${S.w[1 - G.me]}`;
    $('#ovLine').textContent = `Points over ${S.round + 1} rounds: you ${S.tot[G.me]}, ${tn} ${S.tot[1 - G.me]}.`;
    let line = ''; if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, w < 0 ? undefined : won); line = `Your duels against ${tn}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').textContent = 'Rematch'; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.win(); else SFX.lose(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'solo') startSolo(G.lv); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; $('#ovWait').textContent = 'Waiting for your friend…'; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };
  function lvButtons() { const el = $('#onLvs'); el.innerHTML = LVN.map((n, i) => `<button class="b sm ${G.onLv === i ? '' : 'alt'}" data-d="${i}">${n}</button>`).join(''); el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { SFX.ui(); G.onLv = +b.dataset.d; lvButtons(); }); }
  lvButtons();
  const N = D.Online({
    app: 'buzz-off-v1', proto: 1, game: 'Buzz Off', invite: 'Swat more bugs than me in Buzz Off!',
    makeStart: () => ({ lv: G.onLv }),
    onPeer(side) { $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onLvs').style.display = side === 0 ? '' : 'none'; $('#lvNote').textContent = side === 0 ? 'How bad is the night?' : 'Your friend picks how bad the night is'; lobbyNote(); },
    onMsg(m) { if (m.t === 'them') lobbyNote(); if (m.t === 'ready') { lobbyNote(); if (scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = them() + ' wants a rematch.'; $('#ovWait').hidden = false; } } },
    onGone(t) { const was = G.mode === 'online'; G.S = null; if (was) { G.mode = ''; G.R = null; newDemo(); } show('online'); N.screen(); $('#onReady').hidden = true; N.status(t, 1); },
    onStart(m) {
      G.me = N.side; G.mode = 'online'; G.S = B.newMatch(m.seed, [0, 1, 2].includes(m.lv) ? m.lv : 1); G.ended = false; G.paused = false; G.roundLoaded = -1; G.gapShown = -1; G.cnt = -1;
      $('#race').hidden = false; syncRound(); show(null);
      return { state: G.S, step: B.rstep, onEvents: evs => { for (const e of evs) if (e.t === 'go') SFX.go(); } };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your duels against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };

  /* ---------- menus ---------- */
  $('#goSolo').onclick = () => { SFX.ui(); soloStars(); show('solo'); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goHow').onclick = () => { SFX.ui(); drawHow(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#soloBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { if (scr !== null) return; SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The round keeps going while this menu is open.' : 'The clock is stopped.'; if (G.mode === 'solo') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.R = null; newDemo(); show('home'); }
  window.addEventListener('keydown', e => { if (e.key === 'Escape') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'solo' && scr === null) pause(); });

  /* ---------- taps ---------- */
  const playing = () => { const R = G.R; if (!R || R.over || scr !== null || G.auto) return false; return G.mode === 'solo' ? !G.paused && G.cd <= 0 : G.mode === 'online' && G.S && G.S.ph === 'play' && G.roundLoaded === G.S.round; };
  cv.addEventListener('pointerdown', e => {
    Snd.audio(); if (scr !== null) return; e.preventDefault();
    const p = toRoom(e.clientX, e.clientY); G.ptr.set(e.pointerId, p); G.hold = p;
    if (playing()) { G.taps.push(p); G.slaps.push({ x: p.x, y: p.y, life: 1 }); }
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
  });
  cv.addEventListener('pointermove', e => { if (!G.ptr.has(e.pointerId)) return; const p = toRoom(e.clientX, e.clientY); G.ptr.set(e.pointerId, p); G.hold = p; });
  const up = e => { G.ptr.delete(e.pointerId); G.hold = G.ptr.size ? [...G.ptr.values()].pop() : null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- effects from what happened in the room ---------- */
  let bannerT = 0;
  function banner(text, ms, col, sub) { const el = $('#banner'); el.textContent = text; if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); } el.style.color = col || ''; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => el.classList.remove('on'), ms); }
  const pop = (x, y, txt, col, big) => G.pops.push({ x, y, txt, col: col || '#fff', life: 1, big: big ? 1 : 0 });
  function burst(x, y, col, n, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (0.4 + Math.random()) * sp; G.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 1, col, r: 6 + Math.random() * 10 }); } if (G.parts.length > 260) G.parts.splice(0, G.parts.length - 260); }
  function fxFrom(R, evs, loud) {
    for (const e of evs) {
      switch (e.k) {
        case 'hit': {
          const col = BCOL[e.ty]; G.splats.push({ x: e.x, y: e.y, col, life: 1, r: B.RAD[e.ty], sd: Math.random() * 99 }); if (G.splats.length > 40) G.splats.shift();
          burst(e.x, e.y, col, e.ty === T.GOLD ? 22 : 9, e.ty === T.GOLD ? 13 : 8); const m = B.mult10(e.combo);
          pop(e.x, e.y - 40, '+' + e.pts + (m > 10 ? ' ×' + m / 10 : ''), e.ty === T.GOLD ? '#ffe680' : '#fff', e.ty === T.GOLD); G.shake = Math.max(G.shake, e.ty === T.FAT ? 12 : 6);
          if (loud) { if (e.ty === T.GOLD) SFX.gold(); else if (e.zap) SFX.zap(); else SFX.swat(e.combo); D.vib(10); } break;
        }
        case 'thud': burst(e.x, e.y, GOLD, 5, 6); pop(e.x, e.y - 40, 'One more!', GOLD); G.shake = Math.max(G.shake, 8); if (loud) { SFX.thud(); D.vib(15); } break;
        case 'miss': burst(e.x, e.y, '#ffffff', 3, 3); if (loud) SFX.miss(); break;
        case 'nose': pop(e.x, e.y - 60, 'Not the nose! −40', '#ff8a8a', 1); G.snort = 50; G.shake = 14; if (loud) { SFX.bad(); D.vib([30, 40, 30]); } break;
        case 'lamp': pop(e.x, e.y + 90, 'Mind the lamp! −20', '#ff8a8a', 1); G.shake = 10; if (loud) { SFX.bad(); D.vib(40); } break;
        case 'ffly': pop(e.x, e.y - 50, 'That was a firefly! −30', '#ff8a8a', 1); burst(e.x, e.y, '#eaff8a', 8, 6); if (loud) { SFX.bad(); D.vib(40); } break;
        case 'bite': G.bumps.push({ x: e.x, y: e.y + 6 }); pop(e.x, e.y - 60, 'Bitten! −25', '#ff6b6b', 1); G.flash = 24; G.shake = 12; if (loud) { SFX.bite(); D.vib([40, 30, 60]); } break;
        case 'land': if (loud) SFX.land(); break;
        case 'pow': burst(e.x, e.y, '#ffffff', 14, 9); if (loud) { SFX.pow(); banner(e.ty === T.COIL ? 'Coil smoke!' : e.ty === T.BAT ? 'Zapper!' : 'Fan!', 1300, e.ty === T.COIL ? '#9cf29c' : e.ty === T.BAT ? '#9fd8ff' : '#ffd0e4', e.ty === T.COIL ? 'The bugs slow right down' : e.ty === T.BAT ? 'Hold and drag to fry them' : 'Bugs are blown to the wall'); } break;
        case 'tele': G.tele = { e: e.e, t: 90 }; if (loud) { SFX.tele(); banner('Swarm!', 1200, '#ff8a8a', ['From the left', 'From the right', 'From above'][e.e]); } break;
        case 'sabswarm': G.tele = { e: e.e, t: 60 }; if (loud) { SFX.tele(); banner('Swarm!', 1300, '#ff8a8a', them() + ' sent you extra bugs'); } break;
        case 'sabdark': if (loud) { SFX.bad(); banner('Lights out!', 1300, '#c9b8ff', them() + ' cut your lights'); } break;
        case 'streak': pop(e.x, e.y - 110, e.combo + ' in a row! +40', GOLD, 1); burst(e.x, e.y, GOLD, 16, 11); if (loud) { SFX.streak(); if (R.duo && e.sab) banner('Combo ' + e.combo + '!', 1100, GOLD, 'Trouble sent to ' + them()); } break;
        case 'wake': G.shake = 22; if (loud) { SFX.lose(); banner('Dadu woke up!', 2200, '#ff8a8a', 'Three bites'); D.vib([60, 40, 120]); } break;
        case 'time': if (loud) { SFX.go(); banner('Time!', 1400, GOLD); } break;
      }
    }
  }

  /* ---------- drawing ---------- */
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const ell = (x, y, rx, ry, rot) => { g.beginPath(); g.ellipse(x, y, rx, Math.max(0.5, ry), rot || 0, 0, TAU); };
  const ink = (w) => { g.lineWidth = w || 5; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
  function wireY(x, W) { const seg = W / Math.max(2, Math.round(W / 520)), u = (x % seg) / seg; return 150 + Math.sin(u * Math.PI) * 46; }
  function background(R) {
    const key = [R.W, R.H, vw, vh, dpr].join(); if (bgKey === key) return; bgKey = key;
    bg = bg || document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const c = bg.getContext('2d'); const W = R.W, H = R.H;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#120a36'; c.fillRect(0, 0, bg.width, bg.height);
    c.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * V.ox, dpr * V.oy);
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3a1f9c'); gr.addColorStop(0.6, '#2a1680'); gr.addColorStop(1, '#1d0f5c'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.fillStyle = '#4a2fb8'; for (let y = 60, r = 0; y < H - 140; y += 130, r++) for (let x = (r % 2) * 65 + 30; x < W; x += 130) { c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x + 5, y - 3); c.lineTo(x + 12, y); c.lineTo(x + 5, y + 3); c.lineTo(x, y + 12); c.lineTo(x - 5, y + 3); c.lineTo(x - 12, y); c.lineTo(x - 5, y - 3); c.fill(); }
    // window with the moon
    const wx = Math.round(W * 0.1), wy = 330, ww = Math.min(300, W * 0.3), wh = Math.min(340, (H - 720) * 0.9 + 120);
    c.fillStyle = '#0a1a66'; c.beginPath(); c.roundRect(wx, wy, ww, wh, 26); c.fill();
    c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(wx + ww * 0.62, wy + wh * 0.34, ww * 0.17, 0, TAU); c.fill(); c.fillStyle = '#0a1a66'; c.beginPath(); c.arc(wx + ww * 0.7, wy + wh * 0.3, ww * 0.14, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(wx + 24 + (i * 73) % (ww - 48), wy + 26 + (i * 131) % (wh - 60), 3 + (i % 3), 0, TAU); c.fill(); }
    c.lineWidth = 14; c.strokeStyle = TEAL; c.beginPath(); c.roundRect(wx, wy, ww, wh, 26); c.stroke(); c.lineWidth = 8; c.beginPath(); c.moveTo(wx + ww / 2, wy); c.lineTo(wx + ww / 2, wy + wh); c.moveTo(wx, wy + wh / 2); c.lineTo(wx + ww, wy + wh / 2); c.stroke();
    c.fillStyle = PINK; for (const s of [-1, 1]) { c.beginPath(); const x0 = s < 0 ? wx - 26 : wx + ww + 26; c.moveTo(x0, wy - 24); c.quadraticCurveTo(x0 + s * -70, wy + wh * 0.5, x0 + s * -18, wy + wh + 30); c.lineTo(x0 + s * 22, wy + wh + 30); c.lineTo(x0 + s * 22, wy - 24); c.fill(); }
    c.fillStyle = GOLD; c.beginPath(); c.roundRect(wx - 60, wy - 42, ww + 120, 22, 11); c.fill();
    // floor and rug
    c.fillStyle = '#3d1a78'; c.fillRect(0, H - 120, W, 120); c.fillStyle = '#5a2aa6'; c.fillRect(0, H - 120, W, 10);
    const g0 = B.geom(W, H); const cols = [PINK, GOLD, TEAL, LIME, PINK]; cols.forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.roundRect(g0.bx0 - 30, H - 78 + i * 13, g0.bw + 60, 13, i === 0 ? [10, 10, 0, 0] : i === 4 ? [0, 0, 10, 10] : 0); c.fill(); });
    // the string the fairy lights hang from
    c.strokeStyle = '#120a36'; c.lineWidth = 5; c.beginPath(); for (let x = 0; x <= W; x += 20) { const y = wireY(x, W); if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
  }
  function lights(R, t) {
    const W = R.W, cols = [GOLD, PINK, TEAL, LIME]; let i = 0;
    for (let x = 45; x < W; x += 92, i++) { const y = wireY(x, W) + 16, on = R.dark ? (Math.sin(t * 30 + i * 2) > 0.2 ? 0.25 : 0.9) : 0.75 + 0.25 * Math.sin(t * 3 + i * 1.7); g.globalAlpha = 0.22 * on; g.fillStyle = cols[i % 4]; circ(x, y, 46); g.fill(); g.globalAlpha = 1; g.fillStyle = cols[i % 4]; ell(x, y, 13, 18); g.fill(); ink(4); g.fillStyle = '#ffffffb0'; circ(x - 4, y - 6, 4); g.fill(); }
  }
  function lamp(R, t) {
    const l = R.g.lamp, sw = Math.sin(t * 1.3) * 0.05, lit = R.dark ? (Math.sin(t * 43) > 0.7 ? 1 : 0.08) : 1;
    g.save(); g.translate(l.x, 0); g.rotate(sw); g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, l.y - 62); g.stroke();
    const gl = g.createRadialGradient(0, l.y, 20, 0, l.y, 260); gl.addColorStop(0, `rgba(255,200,80,${0.42 * lit})`); gl.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gl; circ(0, l.y, 260); g.fill();
    g.fillStyle = lit > 0.5 ? '#ffb703' : '#7a5a20'; ell(0, l.y, 58, 66); g.fill(); ink(6);
    g.strokeStyle = lit > 0.5 ? '#ff7b00' : '#4a3610'; g.lineWidth = 5; for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.ellipse(0, l.y, 58 * Math.abs(Math.cos(k * 1.4)) + 2, 66, 0, 0, TAU); if (k) g.stroke(); } g.beginPath(); g.moveTo(-56, l.y); g.lineTo(56, l.y); g.stroke();
    g.fillStyle = PINK; rr(-24, l.y - 78, 48, 16, 6); g.fill(); ink(5); rr(-20, l.y + 62, 40, 14, 6); g.fill(); ink(5);
    g.strokeStyle = PINK; g.lineWidth = 6; g.beginPath(); g.moveTo(0, l.y + 76); g.lineTo(0, l.y + 110); g.stroke(); g.fillStyle = GOLD; circ(0, l.y + 114, 9); g.fill();
    g.restore();
  }
  function dadu(R, t) {
    const q = R.g, H = R.H, x0 = q.bx0, bw = q.bw, hx = q.hx, hy = q.hy, awake = R.over === 2, br = awake ? 0 : Math.sin(t * 1.6) * 6, sn = G.snort > 0 ? Math.sin(G.snort * 0.9) * 5 : 0;
    // charpai
    g.fillStyle = '#9a5424'; for (const lx of [x0 + 40, x0 + bw - 70]) { rr(lx, H - 150, 30, 108, 8); g.fill(); ink(5); }
    rr(x0 + 6, H - 152, bw - 12, 36, 14); g.fill(); ink(6);
    g.strokeStyle = '#6e3814'; g.lineWidth = 4; for (let x = x0 + 40; x < x0 + bw - 30; x += 34) { g.beginPath(); g.moveTo(x, H - 148); g.lineTo(x + 18, H - 120); g.stroke(); }
    g.fillStyle = '#fff2d6'; rr(x0 + 18, H - 184, bw - 36, 38, 16); g.fill(); ink(6);
    g.fillStyle = TEAL; ell(hx - 14, H - 190, 132, 36); g.fill(); ink(6); g.strokeStyle = '#0c8f86'; g.lineWidth = 5; g.beginPath(); g.moveTo(hx - 110, H - 190); g.lineTo(hx + 80, H - 190); g.stroke();
    // foot
    const f = q.spots[2]; g.fillStyle = '#f2b58a'; ell(f.x, f.y + 24, 28, 44); g.fill(); ink(5); for (let i = 0; i < 4; i++) { circ(f.x - 20 + i * 14, f.y - 16 + Math.abs(i - 1.2) * 3, 9); g.fill(); ink(4); }
    // quilt
    const qx0 = hx + 78, qx1 = x0 + bw - 150, bx = x0 + bw * 0.52;
    g.beginPath(); g.moveTo(qx0, H - 180); g.bezierCurveTo(qx0 + 20, H - 262 - br, bx - 120, H - 262 - br, bx, H - 250 - br); g.bezierCurveTo(bx + 160, H - 236 - br, qx1 - 60, H - 244, qx1, H - 214); g.lineTo(qx1 + 10, H - 180); g.closePath();
    g.fillStyle = PINK; g.fill(); ink(6);
    g.save(); g.clip(); g.fillStyle = GOLD; for (let x = qx0 + 30, i = 0; x < qx1; x += 62, i++) { circ(x, H - 214 - (i % 2) * 22, 9); g.fill(); } g.fillStyle = TEAL; g.fillRect(qx0, H - 196, qx1 - qx0 + 20, 9); g.fillStyle = LIME; g.fillRect(qx0, H - 187, qx1 - qx0 + 20, 6); g.restore();
    // hand
    const h = q.spots[1]; g.fillStyle = '#f2b58a'; ell(h.x, h.y + 18 - br, 44, 20, -0.1); g.fill(); ink(5); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(h.x + 12 + i * 10, h.y + 6 - br); g.lineTo(h.x + 16 + i * 10, h.y + 22 - br); ink(3); }
    // head
    g.fillStyle = awake ? '#ff9d8a' : '#f2b58a'; circ(hx, hy, 80); g.fill(); ink(6);
    g.fillStyle = '#e09a6e'; ell(hx - 6, hy + 30, 18, 24); g.fill(); ink(4);
    g.beginPath(); g.moveTo(hx - 34, hy - 73); g.quadraticCurveTo(hx - 130, hy - 70, hx - 150, hy + 6); g.quadraticCurveTo(hx - 96, hy + 30, hx - 70, hy + 40); g.quadraticCurveTo(hx - 92, hy - 20, hx - 34, hy - 73); g.fillStyle = LIME; g.fill(); ink(6);
    g.fillStyle = GOLD; circ(hx - 156, hy + 12, 20); g.fill(); ink(5);
    // nose
    g.fillStyle = awake ? '#ff6b6b' : '#ee9c7c'; ell(q.nose.x, q.nose.y - sn, 34, 38); g.fill(); ink(6); g.fillStyle = '#ffffff55'; circ(q.nose.x - 10, q.nose.y - 14 - sn, 8); g.fill();
    // eye and brow
    g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
    if (awake) { g.fillStyle = '#fff'; circ(hx - 24, hy - 34, 17); g.fill(); ink(5); g.fillStyle = INK; circ(hx - 22, hy - 38, 7); g.fill(); }
    else if (R.bites >= 2) { g.fillStyle = '#fff'; g.beginPath(); g.arc(hx - 24, hy - 34, 14, Math.PI, 0); g.fill(); ink(5); g.fillStyle = INK; circ(hx - 22, hy - 38, 5); g.fill(); }
    else { g.beginPath(); g.arc(hx - 24, hy - 40, 14, 0.15, Math.PI - 0.15); g.stroke(); }
    g.beginPath(); const fr = R.bites >= 1 || awake ? 12 : 0; g.moveTo(hx - 48, hy - 62 + fr * 0.2); g.lineTo(hx - 8, hy - 66 + fr); g.stroke();
    // moustache and mouth
    g.fillStyle = '#fff'; g.beginPath(); const mx = hx + 48, my = hy - 44; g.moveTo(mx - 16, my - 18); g.quadraticCurveTo(mx + 30, my - 34 - (awake ? 10 : 0), mx + 44, my + 4); g.quadraticCurveTo(mx + 14, my - 2, mx + 2, my + 16); g.quadraticCurveTo(mx - 14, my + 2, mx - 16, my - 18); g.fill(); ink(5);
    g.fillStyle = '#7a1f3a'; ell(hx + 62, hy - 6, awake ? 14 : 7 + Math.max(0, br) * 0.5, awake ? 16 : 8 + Math.max(0, br)); g.fill(); ink(4);
    for (const b of G.bumps) { g.fillStyle = '#ff4d4d'; circ(b.x, b.y, 11); g.fill(); ink(3); g.fillStyle = '#ffd0d0'; circ(b.x - 3, b.y - 3, 3); g.fill(); }
    // Zzz or !!
    g.font = '400 64px Chewy, Impact, sans-serif'; g.textAlign = 'center';
    if (awake) { g.fillStyle = '#ff6b6b'; g.strokeStyle = INK; g.lineWidth = 8; g.strokeText('!!', hx + 40, hy - 150); g.fillText('!!', hx + 40, hy - 150); }
    else for (let i = 0; i < 3; i++) { const u = (t * 0.45 + i / 3) % 1; g.globalAlpha = (1 - u) * 0.9; g.fillStyle = '#d8ccff'; g.font = `400 ${34 + u * 40}px Chewy, Impact, sans-serif`; g.fillText('z', q.nose.x + 50 + u * 90 + Math.sin(u * 6 + i) * 14, q.nose.y - 40 - u * 170); }
    g.globalAlpha = 1;
  }
  function mozzie(r, col, t, b, o) {
    const landed = b && b.st === 1, flap = landed ? 0.3 : 0.35 + 0.65 * Math.abs(Math.sin(t * 38 + (b ? b.id : 0))), fat = o && o.fat ? 1.35 : 1;
    g.fillStyle = 'rgba(255,255,255,0.62)'; for (const k of [0, 1]) { ell(-r * 0.12 - k * r * 0.22, -r * 0.42, r * 0.62, r * 0.3 * flap, -0.55 - k * 0.3); g.fill(); ink(3); }
    g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(r * (0.2 - i * 0.2), r * 0.15); g.lineTo(r * (0.36 - i * 0.26), r * 0.5); g.lineTo(r * (0.28 - i * 0.3), r * 0.78); g.stroke(); }
    g.fillStyle = col; ell(-r * 0.38, r * 0.06, r * 0.62 * fat, r * 0.3 * fat, 0.2); g.fill(); ink(5);
    g.save(); ell(-r * 0.38, r * 0.06, r * 0.62 * fat, r * 0.3 * fat, 0.2); g.clip(); g.fillStyle = 'rgba(20,10,51,0.28)'; for (let i = 0; i < 4; i++) g.fillRect(-r * (1.05 - i * 0.3), -r, r * 0.12, r * 2); if (o && o.bolt) { g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(-r * 0.5, -r * 0.3); g.lineTo(-r * 0.2, r * 0.02); g.lineTo(-r * 0.38, r * 0.06); g.lineTo(-r * 0.1, r * 0.4); g.lineTo(-r * 0.3, r * 0.1); g.lineTo(-r * 0.56, r * 0.12); g.fill(); } g.restore();
    g.fillStyle = col; circ(r * 0.18, -r * 0.06, r * 0.3 * (fat > 1 ? 1.15 : 1)); g.fill(); ink(5); circ(r * 0.52, -r * 0.12, r * 0.25); g.fill(); ink(5);
    g.fillStyle = '#fff'; circ(r * 0.58, -r * 0.18, r * 0.13); g.fill(); ink(3); g.fillStyle = INK; circ(r * 0.62, -r * 0.17, r * 0.06); g.fill();
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(r * 0.72, -r * 0.04); g.lineTo(r * 1.12, landed ? r * 0.42 : r * 0.24); g.stroke();
  }
  function firefly(r, t, id) {
    const pu = 0.6 + 0.4 * Math.sin(t * 5 + id), gl = g.createRadialGradient(-r * 0.5, r * 0.15, 4, -r * 0.5, r * 0.15, r * 2.2); gl.addColorStop(0, `rgba(214,255,90,${0.75 * pu})`); gl.addColorStop(1, 'rgba(214,255,90,0)'); g.fillStyle = gl; circ(-r * 0.5, r * 0.15, r * 2.2); g.fill();
    const flap = 0.4 + 0.6 * Math.abs(Math.sin(t * 30 + id)); g.fillStyle = 'rgba(255,255,255,0.7)'; for (const k of [0, 1]) { ell(-r * 0.05 - k * r * 0.25, -r * 0.5, r * 0.5, r * 0.26 * flap, -0.6 - k * 0.3); g.fill(); ink(3); }
    g.fillStyle = '#eaff5a'; ell(-r * 0.5, r * 0.15, r * 0.5, r * 0.4, 0.2); g.fill(); ink(5);
    g.fillStyle = '#ff9bd0'; circ(r * 0.1, 0, r * 0.42); g.fill(); ink(5);
    g.fillStyle = '#fff'; circ(r * 0.26, -r * 0.1, r * 0.14); g.fill(); ink(3); g.fillStyle = INK; circ(r * 0.3, -r * 0.1, r * 0.06); g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(r * 0.22, r * 0.08, r * 0.14, 0.2, Math.PI - 0.5); g.stroke();
    g.beginPath(); g.moveTo(r * 0.2, -r * 0.4); g.quadraticCurveTo(r * 0.3, -r * 0.8, r * 0.52, -r * 0.74); g.stroke(); g.fillStyle = '#ff9bd0'; circ(r * 0.54, -r * 0.74, r * 0.08); g.fill();
  }
  function powIcon(ty, r, t) {
    g.fillStyle = 'rgba(255,255,255,0.16)'; circ(0, 0, r); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ffffff66'; ell(-r * 0.4, -r * 0.5, r * 0.22, r * 0.12, -0.6); g.fill();
    if (ty === T.COIL) { g.strokeStyle = '#3fd66a'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < 11.5; a += 0.25) { const q = 6 + a * 3.6, x = Math.cos(a) * q, y = Math.sin(a) * q + 6; if (a) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.fillStyle = '#ff7b00'; circ(6, 6, 7); g.fill(); g.strokeStyle = '#ffffffaa'; g.lineWidth = 5; g.beginPath(); g.moveTo(6, -4); g.quadraticCurveTo(-8 + Math.sin(t * 3) * 6, -24, 8, -44); g.stroke(); }
    else if (ty === T.BAT) { g.save(); g.rotate(-0.6); g.strokeStyle = INK; g.fillStyle = PINK; rr(-7, 8, 14, 48, 6); g.fill(); ink(4); g.fillStyle = '#7cc8ff'; ell(0, -18, 26, 32); g.fill(); ink(5); g.strokeStyle = '#ffffffcc'; g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 9, -46); g.lineTo(i * 9, 10); g.stroke(); } g.restore(); g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(14, -34); g.lineTo(-6, -6); g.lineTo(6, -6); g.lineTo(-8, 22); g.lineTo(22, -14); g.lineTo(8, -14); g.closePath(); g.fill(); ink(4); }
    else { g.save(); g.rotate(t * 9); g.fillStyle = '#ffd0e4'; for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); ell(0, -24, 15, 26); g.fill(); ink(4); } g.restore(); g.fillStyle = GOLD; circ(0, 0, 11); g.fill(); ink(4); }
  }
  function bug(R, b, t) {
    const r = B.RAD[b.ty], L = B.LV[R.lv];
    g.save(); g.translate(b.x, b.y);
    if (b.ty >= T.COIL) { g.scale(1 + Math.sin(t * 4 + b.id) * 0.04, 1); powIcon(b.ty, r, t); g.restore(); return; }
    const face = (b.ty === T.FLY || b.ty === T.GOLD ? b.dir : b.st === 1 ? (b.x > R.g.hx + 200 ? -1 : 1) : b.vx) < 0 ? -1 : 1;
    if (b.st === 1) { const u = Math.min(1, b.sit / L.sit); g.strokeStyle = '#ffffff40'; g.lineWidth = 9; circ(0, 0, r + 22); g.stroke(); g.strokeStyle = u > 0.6 ? '#ff4d4d' : '#ffb703'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r + 22, -Math.PI / 2, -Math.PI / 2 + TAU * u); g.stroke(); }
    if (b.ty === T.GOLD) { const gl = g.createRadialGradient(0, 0, 6, 0, 0, r * 2); gl.addColorStop(0, 'rgba(255,220,90,0.7)'); gl.addColorStop(1, 'rgba(255,220,90,0)'); g.fillStyle = gl; circ(0, 0, r * 2); g.fill(); }
    g.save(); g.scale(face, 1); if (b.hit) g.rotate(Math.sin(b.hit * 1.5) * 0.3); if (b.st === 0 && b.ty <= T.ZIG) g.rotate(Math.max(-0.5, Math.min(0.5, b.vy * 0.06 * face)));
    if (b.ty === T.FLY) firefly(r, t, b.id); else mozzie(r, b.hit ? '#fff' : b.ty === T.GOLD ? '#ffd23a' : BCOL[b.ty], t, b, { fat: b.ty === T.FAT, bolt: b.ty === T.ZIG });
    g.restore();
    if (b.ty === T.FAT && b.hp === 1) { g.fillStyle = '#fff'; g.font = '900 30px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText('✶', Math.cos(t * 6) * 30, -r * 0.7); g.fillText('✶', -Math.cos(t * 6) * 30, -r * 0.9); }
    g.restore();
  }
  function swatter(x, y, life) {
    const u = 1 - life, sc = u < 0.25 ? 1.5 - u * 2 : 1; g.save(); g.translate(x, y); g.rotate(-0.5 + Math.min(1, u * 4) * 0.5); g.scale(sc, sc); g.globalAlpha = Math.min(1, life * 2.2);
    g.fillStyle = GOLD; rr(-9, 40, 18, 150, 8); g.fill(); ink(5); g.fillStyle = 'rgba(25,211,197,0.85)'; rr(-62, -62, 124, 112, 22); g.fill(); ink(6);
    g.strokeStyle = 'rgba(20,10,51,0.45)'; g.lineWidth = 4; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 22, -56); g.lineTo(i * 22, 44); g.moveTo(-56, i * 20 - 6); g.lineTo(56, i * 20 - 6); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
  }
  function splat(s) {
    g.globalAlpha = Math.min(0.8, s.life * 1.4); g.fillStyle = s.col; for (let i = 0; i < 7; i++) { const a = s.sd + i * 0.9, d = i ? s.r * (0.5 + ((s.sd * (i + 3)) % 1) * 0.55) : 0; circ(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, i ? s.r * (0.16 + ((s.sd * (i + 7)) % 1) * 0.2) : s.r * 0.5); g.fill(); }
    g.globalAlpha = 1;
  }
  function chips(R) {
    const list = []; if (R.coil) list.push([T.COIL, R.coil / B.COIL_T]); if (R.bat) list.push([T.BAT, R.bat / B.BAT_T]); if (R.fan) list.push([T.FAN, R.fan / B.FAN_T]);
    list.forEach((c, i) => { const x = 80 + i * 130, y = R.g.air.y0 - 20 + (G.mode === 'online' ? 110 : 0); g.save(); g.translate(x, y); g.scale(0.62, 0.62); powIcon(c[0], 72, performance.now() / 1000); g.restore(); g.strokeStyle = GOLD; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, 54, -Math.PI / 2, -Math.PI / 2 + TAU * c[1]); g.stroke(); });
  }
  function scene(R, t, dt, live) {
    view(R); background(R);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0);
    const sh = G.shake > 0.5 ? G.shake : 0; G.shake *= 0.86;
    g.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * (V.ox + (Math.random() - 0.5) * sh * V.s), dpr * (V.oy + (Math.random() - 0.5) * sh * V.s));
    lights(R, t); lamp(R, t);
    for (const s of G.splats) { splat(s); s.life -= dt * 0.22; } G.splats = G.splats.filter(s => s.life > 0);
    dadu(R, t); if (G.snort > 0) G.snort--;
    if (R.coil) { g.fillStyle = 'rgba(190,255,200,0.08)'; g.fillRect(0, 0, R.W, R.H); for (let i = 0; i < 7; i++) { const u = (t * 0.12 + i / 7) % 1; g.globalAlpha = 0.16 * Math.sin(u * Math.PI); g.fillStyle = '#d8ffe0'; circ(R.W * ((i * 0.37) % 1), R.H - 260 - u * (R.H - 500), 120 + i * 14); g.fill(); } g.globalAlpha = 1; }
    if (R.fan) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6; g.lineCap = 'round'; for (let i = 0; i < 14; i++) { const u = (t * 1.6 + i * 0.173) % 1, y = R.g.air.y0 + ((i * 0.61) % 1) * (R.g.air.y1 - R.g.air.y0); g.beginPath(); g.moveTo(u * R.W - 120, y); g.lineTo(u * R.W, y + Math.sin(u * 9 + i) * 8); g.stroke(); } }
    const flies = []; for (const b of R.bugs) { if (b.ty === T.FLY) flies.push(b); else bug(R, b, t); }
    if (R.bat && G.hold && live) { g.strokeStyle = '#9fd8ff'; g.lineWidth = 7; g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 40); circ(G.hold.x, G.hold.y, 100); g.stroke(); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 4; for (let i = 0; i < 5; i++) { const a = Math.random() * TAU; g.beginPath(); g.moveTo(G.hold.x, G.hold.y); g.lineTo(G.hold.x + Math.cos(a) * 60 + (Math.random() - 0.5) * 30, G.hold.y + Math.sin(a) * 60 + (Math.random() - 0.5) * 30); g.lineTo(G.hold.x + Math.cos(a) * 100, G.hold.y + Math.sin(a) * 100); g.stroke(); } }
    for (const p of G.parts) { g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.col; circ(p.x, p.y, p.r * p.life); g.fill(); p.x += p.vx; p.y += p.vy; p.vy += 0.5; p.life -= dt * 2; } g.globalAlpha = 1; G.parts = G.parts.filter(p => p.life > 0);
    for (const s of G.slaps) { swatter(s.x, s.y, s.life); s.life -= dt * 4.5; } G.slaps = G.slaps.filter(s => s.life > 0);
    if (R.dark) { g.fillStyle = `rgba(8,4,30,${Math.min(0.82, R.dark / 20) * (0.82 + 0.1 * Math.sin(t * 37))})`; g.fillRect(-50, -50, R.W + 100, R.H + 100); }
    for (const b of flies) bug(R, b, t);
    if (G.tele && G.tele.t > 0) { const e = G.tele.e, a = R.g.air, u = 0.5 + 0.5 * Math.sin(t * 22); g.fillStyle = `rgba(255,77,77,${0.25 + 0.3 * u})`; if (e === 0) g.fillRect(0, a.y0 - 80, 46, a.y1 - a.y0 + 160); else if (e === 1) g.fillRect(R.W - 46, a.y0 - 80, 46, a.y1 - a.y0 + 160); else g.fillRect(0, 0, R.W, 46); G.tele.t -= dt * 60; }
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const p of G.pops) { const u = 1 - p.life; g.globalAlpha = Math.min(1, p.life * 2.5); g.font = `400 ${p.big ? 54 : 46}px Chewy, Impact, sans-serif`; const x = Math.max(150, Math.min(R.W - 150, p.x)), y = Math.max(230, p.y - u * 90); g.strokeStyle = INK; g.lineWidth = 9; g.strokeText(p.txt, x, y); g.fillStyle = p.col; g.fillText(p.txt, x, y); p.life -= dt * (p.big ? 0.9 : 1.3); } g.globalAlpha = 1; G.pops = G.pops.filter(p => p.life > 0);
    if (live) {
      chips(R);
      if (R.combo >= 2) { const m = B.mult10(R.combo), y = R.g.air.y0 + (G.mode === 'online' ? 150 : 40), k = 1 + Math.max(0, (R.comboT - (B.COMBO_T - 8)) / 8) * 0.25; g.save(); g.translate(R.W / 2, y); g.scale(k, k); g.font = '400 86px Chewy, Impact, sans-serif'; g.strokeStyle = INK; g.lineWidth = 12; g.strokeText(R.combo + ' combo', 0, 0); g.fillStyle = m >= 30 ? PINK : m >= 20 ? GOLD : '#fff'; g.fillText(R.combo + ' combo', 0, 0); if (m > 10) { g.font = '900 34px Nunito, sans-serif'; g.lineWidth = 8; g.strokeText('×' + m / 10 + ' points', 0, 44); g.fillStyle = '#fff'; g.fillText('×' + m / 10 + ' points', 0, 44); } g.restore(); g.fillStyle = '#ffffff30'; rr(R.W / 2 - 110, y + 60, 220, 10, 5); g.fill(); g.fillStyle = GOLD; rr(R.W / 2 - 110, y + 60, 220 * Math.max(0, R.comboT / B.COMBO_T), 10, 5); g.fill(); }
    }
    if (G.flash > 0) { const gr = g.createRadialGradient(R.W / 2, R.H / 2, R.H * 0.25, R.W / 2, R.H / 2, R.H * 0.75); gr.addColorStop(0, 'rgba(255,40,40,0)'); gr.addColorStop(1, `rgba(255,40,40,${G.flash / 40})`); g.fillStyle = gr; g.fillRect(-50, -50, R.W + 100, R.H + 100); G.flash--; }
  }

  /* ---------- how to play ---------- */
  const howJobs = [];
  {
    const rows = [[T.MOZ, 'Mosquito', 'Tap to swat. 10 points.'], [T.MID, 'Midge', 'Small and quick. 20 points.'], [T.FAT, 'Fatso', 'Needs two swats. 35 points.'], [T.ZIG, 'Zig-zagger', 'Never straight. 25 points.'], [T.GOLD, 'Golden bug', 'Rare and fast. 100 points.'], [T.FLY, 'Firefly', 'A friend. Do not swat: −30.'],
      ['ring', 'Landed bug', 'It bites when the ring fills. 3 bites wake Dadu.'], ['nose', 'Nose and lamp', 'Hands off: −40 and −20.'], [T.COIL, 'Coil', 'Tap it. Bugs slow down.'], [T.BAT, 'Zapper', 'Tap it, then drag to fry bugs.'], [T.FAN, 'Fan', 'Tap it. Blows bugs to the wall.']];
    const el = $('#howG');
    for (const [k, name, text] of rows) {
      const d = document.createElement('div'), c = document.createElement('canvas'); c.width = c.height = 92; d.appendChild(c);
      const p = document.createElement('span'), b = document.createElement('b'); b.textContent = name + '. '; p.appendChild(b); p.appendChild(document.createTextNode(text)); d.appendChild(p); el.appendChild(d);
      howJobs.push([k, c.getContext('2d')]);
    }
  }
  /* the drawing helpers use `g`; the how-to icons borrow them by pointing `g` at a small canvas for a moment */
  function drawHow() {
    const main = g;
    for (const [k, x] of howJobs) {
      g = x; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 92, 92); x.translate(46, 48);
      if (k === 'ring') { x.scale(0.5, 0.5); g.strokeStyle = '#ff4d4d'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 74, -1.57, 2.6); g.stroke(); mozzie(52, LIME, 0.01, { st: 1, id: 0 }); }
      else if (k === 'nose') { g.fillStyle = '#ee9c7c'; ell(-20, 4, 20, 24); g.fill(); ink(5); g.fillStyle = GOLD; ell(22, 0, 18, 22); g.fill(); ink(5); }
      else if (k >= T.COIL) { x.scale(0.58, 0.58); powIcon(k, 72, 0.3); }
      else if (k === T.FLY) { x.scale(0.42, 0.42); x.translate(18, 0); firefly(46, 0.3, 1); }
      else { const r = B.RAD[k]; x.scale(34 / r, 34 / r); if (k === T.GOLD) { g.fillStyle = 'rgba(255,220,90,0.35)'; circ(0, 0, r * 1.3); g.fill(); } mozzie(r, k === T.GOLD ? '#ffd23a' : BCOL[k], 0.012, { st: 0, id: 0 }, { fat: k === T.FAT, bolt: k === T.ZIG }); }
    }
    g = main;
  }

  /* ---------- the loop ---------- */
  function tick() {
    if (G.mode === 'solo') {
      const R = G.R; if (!R || G.paused || scr !== null) return;
      if (G.cd > 0) { G.cd--; const s = Math.ceil(G.cd / 60); if (G.cd <= 0) { SFX.go(); banner('Swat!', 800, LIME); } else if (s !== G.cnt && G.cd < B.READY - 30) { G.cnt = s; banner(String(s), 700); SFX.tick(); } return; }
      if (!R.over) { stepRoom(R, 0); if (R.over) soloOver(); }
    } else if (G.mode === 'online' && N.eng) { const S = N.tick(myInput()); if (S) { G.S = S; syncRound(); } }
    else if (!G.mode && G.demo) { const d = G.demo; const a = B.bot(d.R, d.mem, B.SKILL.average); for (const p of a.taps) G.slaps.push({ x: p.x, y: p.y, life: 1 }); B.step(d.R, a); fxFrom(d.R, d.R.ev, false); if (d.R.over) newDemo(); }
  }
  let last = performance.now();
  const fmt = n => { n = Math.max(0, Math.ceil(n)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
  function dots(el, n) { if (el.dataset.n === String(n)) return; el.dataset.n = n; el.textContent = ''; for (let i = 0; i < B.WIN; i++) { const u = document.createElement('u'); if (i < n) u.className = 'on'; el.appendChild(u); } }
  function hud(R) {
    $('#pScore').textContent = R.score; const left = (B.ROUND - R.t) / 60; $('#pTime').textContent = fmt(left); $('#pTime').classList.toggle('low', left <= 10 && !R.over);
    const bi = $('#bites').children; for (let i = 0; i < 3; i++) bi[i].classList.toggle('on', i < R.bites);
    const S = G.S;
    if (G.mode === 'online' && S) {
      const me = G.me, mine = G.roundLoaded === S.round ? R.score : 0, theirs = S.sc[1 - me], mx = Math.max(300, mine, theirs);
      $('#bMe>i').style.width = mine / mx * 100 + '%'; $('#bMe b').textContent = D.prof.name || 'You'; $('#bMe em').textContent = mine; dots($('#bMe span'), S.w[me]);
      $('#bThem>i').style.width = theirs / mx * 100 + '%'; $('#bThem b').textContent = them() + (S.dn[1 - me] ? (S.bt[1 - me] >= 3 ? ' (woke Dadu)' : ' (done)') : ''); $('#bThem em').textContent = theirs; dots($('#bThem span'), S.w[1 - me]);
      if (S.ph === 'ready') { const s = Math.ceil((B.READY - S.pt) / 60); if (s !== G.cnt) { G.cnt = s; if (s > 0 && scr === null) { banner(String(s), 700, '', s === 3 ? `Round ${S.round + 1} against ${them()}` : ''); SFX.tick(); } } }
      else if (S.ph === 'play') { if (R.over && !S.dn[1 - me] && !G.doneNote && R.t > 0) { G.doneNote = true; setTimeout(() => { if (G.S === S && S.ph === 'play') banner(R.over === 2 ? 'Dadu woke up!' : 'Time!', 4000, R.over === 2 ? '#ff8a8a' : GOLD, `Waiting for ${them()} to finish…`); }, R.over === 2 ? 2300 : 300); } }
      else if (S.ph === 'gap' && S.pt > 12 && G.gapShown !== S.round) { G.gapShown = S.round; const w = S.rw; banner(w < 0 ? 'Dead heat!' : w === me ? 'Round to you!' : `Round to ${them()}`, 3200, w === me ? LIME : w < 0 ? '' : '#ff8a8a', `${S.sc[me]} – ${S.sc[1 - me]}`); if (w === me) SFX.win(); else if (w >= 0) SFX.lose(); }
      else if (S.ph === 'over' && S.pt > 30) matchOver();
      $('#wait').hidden = !(N.stallT > 20 && S.ph === 'play'); $('#net').textContent = N.netLine();
    } else { $('#net').textContent = ''; $('#wait').hidden = true; }
  }
  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000, R = cur();
    if (!R) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1a1046'; g.fillRect(0, 0, cv.width, cv.height); return; }
    scene(R, t, dt, !!G.mode);
    if (G.mode) hud(R);
  }
  resize(); newDemo();
  D.loop(tick, render);
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
Look.icons();
