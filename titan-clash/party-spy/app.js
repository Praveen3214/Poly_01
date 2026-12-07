/* Party Spy: screens, input, sound, the computer opponents and online play.
   Online, the phone that made the room runs the party and streams it; the other phone draws it and sends taps. */
(function () {
  'use strict';
  const PS = window.PS, $ = s => document.querySelector(s), PROTO = 1, APP = 'party-spy-v1';
  const canvas = $('#gl'), V = window.PSView.create(canvas);
  V.setup(1);

  /* ---------- profile (shared with Titan Clash: name and id) ---------- */
  const cleanName = t => String(t || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const prof = ls.get('tclash-prof', {}) || {};
  if (typeof prof.id !== 'string' || !/^[0-9a-f]{16}$/.test(prof.id)) { const b = new Uint8Array(8); crypto.getRandomValues(b); prof.id = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }
  prof.name = cleanName(prof.name);
  const saveProf = () => { const cur = ls.get('tclash-prof', {}) || {}; cur.id = prof.id; cur.name = prof.name; ls.set('tclash-prof', cur); };
  saveProf();
  const rec = ls.get('pspy-rec', {}) || {}; rec.solo = rec.solo || {}; rec.f = rec.f || {};
  const saveRec = () => ls.set('pspy-rec', rec);
  $('#name').value = prof.name;
  $('#name').addEventListener('change', () => { prof.name = cleanName($('#name').value); $('#name').value = prof.name; saveProf(); sendMe(); });

  /* ---------- sound: a little party music, crowd chatter and cues ---------- */
  const A = { ctx: null, on: ls.get('pspy-sound', true), bus: null, music: null, next: 0, step: 0 };
  function audio() {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const c = A.ctx = new AC(); A.bus = c.createGain(); A.bus.gain.value = A.on ? 0.9 : 0; const comp = c.createDynamicsCompressor(); A.bus.connect(comp); comp.connect(c.destination);
    A.music = c.createGain(); A.music.gain.value = 0; A.music.connect(A.bus);
    // crowd chatter: soft filtered noise
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / 2400));
    const src = c.createBufferSource(); src.buffer = n; src.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.7; A.crowd = c.createGain(); A.crowd.gain.value = 0; src.connect(bp); bp.connect(A.crowd); A.crowd.connect(A.bus); src.start();
    return c;
  }
  function tone(f, t0, dur, type = 'sine', vol = 0.2, to = A.bus, f2) { const c = A.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(to); o.start(t0); o.stop(t0 + dur + 0.05); }
  function noise(t0, dur, vol, freq, to = A.bus) { const c = A.ctx; if (!c) return; const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq; const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(f); f.connect(g); g.connect(to); s.start(t0); }
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], mf = m => 440 * Math.pow(2, (m - 69) / 12);
  function musicTick() {
    const c = A.ctx; if (!c || !A.music) return;
    const beat = 0.5 / 2; // eighth notes at 120 bpm
    if (A.next < c.currentTime) A.next = c.currentTime + 0.05;
    while (A.next < c.currentTime + 0.3) {
      const s = A.step++, t = A.next, ch = CHORDS[(s >> 4) % 4];
      if (s % 2 === 0) tone(110, t, 0.18, 'sine', 0.5, A.music, 45);
      if (s % 2 === 1) noise(t, 0.05, 0.12, 7000, A.music);
      if (s % 4 === 2) noise(t, 0.12, 0.18, 1800, A.music);
      tone(mf(ch[0] - 12), t, 0.22, 'triangle', 0.16, A.music);
      if (s % 8 === 0) for (const m of ch) tone(mf(m + 12), t, 0.9, 'sine', 0.05, A.music);
      if ([0, 3, 6, 10, 12].includes(s % 16)) tone(mf(ch[(s >> 1) % 3] + 12 + (s % 16 === 12 ? 7 : 0)), t, 0.16, 'square', 0.025, A.music);
      A.next += beat;
    }
  }
  function partyAudio(on) { if (!A.ctx) return; const t = A.ctx.currentTime; A.music.gain.setTargetAtTime(on ? 0.35 : 0, t, 0.4); A.crowd.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.4); }
  const SFX = {
    ui() { const c = audio(); if (c) tone(660, c.currentTime, 0.07, 'triangle', 0.15); },
    tap() { const c = audio(); if (c) tone(880, c.currentTime, 0.05, 'sine', 0.12); },
    mark() { const c = audio(); if (c) { tone(520, c.currentTime, 0.06, 'triangle', 0.15); tone(780, c.currentTime + 0.05, 0.08, 'triangle', 0.12); } },
    alert() { const c = audio(); if (c) { const t = c.currentTime; tone(988, t, 0.25, 'sine', 0.3); tone(740, t + 0.18, 0.4, 'sine', 0.3); } vib([60, 40, 60]); },
    job() { const c = audio(); if (c) { const t = c.currentTime; [72, 76, 79, 84].forEach((m, i) => tone(mf(m), t + i * 0.06, 0.25, 'triangle', 0.18)); } vib(40); },
    event() { const c = audio(); if (c) { const t = c.currentTime; [67, 72, 76].forEach((m, i) => tone(mf(m), t + i * 0.12, 0.35, 'square', 0.06)); } },
    count(go) { const c = audio(); if (c) tone(go ? 1046 : 523, c.currentTime, go ? 0.4 : 0.15, 'triangle', 0.25); },
    accuse() { const c = audio(); if (c) { const t = c.currentTime; for (let i = 0; i < 14; i++) noise(t + i * 0.05, 0.06, 0.08 + i * 0.012, 300); tone(80, t + 0.75, 0.5, 'sine', 0.6, A.bus, 40); } vib(120); },
    win() { const c = audio(); if (c) { const t = c.currentTime; [60, 64, 67, 72, 76, 79].forEach((m, i) => tone(mf(m), t + i * 0.09, 0.5, 'triangle', 0.18)); } },
    lose() { const c = audio(); if (c) { const t = c.currentTime; [67, 63, 60, 55].forEach((m, i) => tone(mf(m), t + i * 0.16, 0.5, 'sawtooth', 0.06)); } }
  };
  const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  function setSound(on) { A.on = on; ls.set('pspy-sound', on); if (A.bus) A.bus.gain.value = on ? 0.9 : 0; $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(A.on);

  /* ---------- screens ---------- */
  const SCREENS = ['title', 'how', 'level', 'online', 'brief', 'pause', 'result'];
  let scr = 'title';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const MICO = { gift: 'gift', mic: 'mic', cake: 'cake', list: 'book', dj: 'phones', host: 'key' };
  function toast(t, cls, ico) { const el = document.createElement('div'); el.className = 'toast' + (cls ? ' ' + cls : ''); el.textContent = t; if (ico) el.insertAdjacentHTML('afterbegin', Look.icon(ico) + ' '); $('#toasts').prepend(el); while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove(); setTimeout(() => el.remove(), 4200); }
  const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------- game state ---------- */
  const G = { mode: '', role: '', lv: 1, host: true, W: null, C: null, mine: -1, marks: new Map(), alerted: {}, nAlerts: 0, done: {}, prog: {}, playing: false, paused: false, over: null,
    acc: 0, prev: null, frame: [], t: 0, eye: null, accusing: false, cand: -1, userCam: 0, ev: '', snaps: [], playT: 0, round: 0, score: [0, 0], first: 0, seed: 1, spySide: 0, lastSend: 0, lastEye: 0 };
  for (let i = 0; i <= PS.GUESTS; i++) G.frame.push({ x: 0, z: 0, yaw: 0, anim: 'idle' });
  window.__ps = { G, PS, V, SFX, get scr() { return scr; }, get NET() { return NET; } };

  function newSeed() { const b = new Uint32Array(1); crypto.getRandomValues(b); return (b[0] % 2000000000) + 1; }
  function resetRound(seed, role) {
    G.seed = seed; G.role = role; G.marks.clear(); G.alerted = {}; G.nAlerts = 0; G.done = {}; G.prog = {}; G.over = null; G.accusing = false; G.cand = -1; G.acc = 0; G.snaps = []; G.playT = 0; G.ev = ''; G.eye = null;
    V.setup(seed); $('#toasts').innerHTML = ''; accBar(false);
    $('#findBtn').hidden = role !== 'spy'; $('#accBtn').hidden = role !== 'watcher'; $('#accBtn').disabled = false;
    $('#hint').textContent = role === 'spy' ? 'Tap a place to walk there. Stay at a job\'s spot for 3 seconds. Drag to look around.' : 'Drag to look around, pinch to zoom. Tap a guest to mark them ? or ✓.';
    jobsHud();
  }
  function startWorld(opt) {
    G.W = PS.createWorld(G.seed, opt); G.prev = G.W.agents.map(a => ({ x: a.x, z: a.z, yaw: a.yaw }));
    copyFrame(1);
    if (G.role === 'spy' && G.host) { G.mine = G.W.spy; const a = G.W.agents[G.mine]; V.focus(a.x, a.z, 13); V.cam.x = a.x; V.cam.z = a.z; }
    else if (G.role === 'watcher') V.focus(0, 0.5, 17);
  }
  function copyFrame(alpha) {
    const W = G.W; W.agents.forEach((a, i) => { const p = G.prev[i], f = G.frame[i]; f.x = p.x + (a.x - p.x) * alpha; f.z = p.z + (a.z - p.z) * alpha; let d = a.yaw - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); f.yaw = p.yaw + d * alpha; f.anim = a.anim; });
  }

  /* ---------- practice against the computer ---------- */
  let soloRole = 'spy';
  function levelScreen(role) {
    soloRole = role; $('#lvTitle').textContent = role === 'spy' ? 'Practise as the spy' : 'Practise as the watcher';
    $('#lvSub').textContent = role === 'spy' ? 'The computer watches the crowd. Finish 4 jobs without getting caught.' : 'The computer is the spy. Find them before they finish 4 jobs.';
    const t = role === 'spy' ? ['The watcher looks around slowly', 'A fair watcher', 'A wide gaze and quick to accuse'] : ['The spy rushes the jobs', 'A fair spy', 'The spy hides in the crowd and avoids your gaze'];
    t.forEach((s, i) => $('#lv' + i).textContent = s); show('level');
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(soloRole, +b.dataset.lv); });
  function startSolo(role, lv) {
    G.mode = 'solo'; G.lv = lv; G.host = true; resetRound(newSeed(), role);
    if (role === 'spy') { startWorld({}); G.C = PS.cpuWatcher(G.W, lv); }
    else { startWorld({ cpuSpy: true }); G.W.spyCover = [1, 2, 3][lv]; G.W.spyAware = [0.2, 0.6, 0.85][lv]; G.C = null; G.mine = -1; }
    brief();
  }
  function brief() {
    const spy = G.role === 'spy';
    $('#brRound').textContent = G.mode === 'online' ? `Round ${G.round + 1}` : 'Practice';
    $('#brRole').textContent = spy ? 'You are the spy' : 'You are the watcher'; $('#brRole').className = 'role ' + (spy ? 'spy' : 'watcher');
    $('#brText').textContent = spy ? 'Your guest has a blue ring that only you can see. Do 4 jobs: walk to a spot with an icon and stay there 3 seconds. Act like a guest. The red circle shows where the watcher is looking.'
      : 'One guest is the spy. Watch who goes to the gift table, stage, cake, guest book, DJ deck and the host. You hear about each finished job a few seconds late. You get one accusation.';
    $('#brScore').textContent = G.mode === 'online' ? scoreLine() : '';
    $('#brGo').hidden = false; $('#brGo').disabled = false; $('#brWait').hidden = true; show('brief');
  }
  $('#brGo').onclick = () => {
    SFX.ui(); audio();
    if (G.mode === 'online') { NET.readyMe = true; $('#brGo').disabled = true; $('#brWait').hidden = false; NET.c && NET.c.send({ t: 'rdy' }); if (G.host) maybeGo(); return; }
    countdown();
  };
  function countdown(after) {
    show(null); partyAudio(true); let n = 3; const el = $('#count'); el.hidden = false; el.textContent = n; SFX.count();
    G.playing = false; G.paused = false;
    const iv = setInterval(() => { n--; if (n > 0) { el.textContent = n; SFX.count(); } else { clearInterval(iv); el.textContent = 'Party!'; SFX.count(true); setTimeout(() => { el.hidden = true; }, 600); G.playing = true; G.last = performance.now(); $('#hint').style.opacity = 1; clearTimeout(G.hintT); G.hintT = setTimeout(() => { $('#hint').style.opacity = 0; }, 12000); after && after(); } }, 800);
  }

  /* ---------- input: drag to pan, pinch or wheel to zoom, tap to act ---------- */
  const ptrs = new Map(); let gest = null;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() }); if (ptrs.size === 1) gest = { moved: false }; else if (gest) gest.moved = true; });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 9) gest.moved = true; if (gest.moved) { V.pan(dx, dy); G.userCam = performance.now(); } }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 10) V.zoom(d1 / d0); G.userCam = performance.now(); return; }
    p.x = e.clientX; p.y = e.clientY;
  });
  const endPtr = e => { const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId); if (ptrs.size === 0 && gest && !gest.moved && performance.now() - p.t0 < 600) tap(e.clientX, e.clientY); if (ptrs.size === 0) gest = null; };
  canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); gest = null; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); V.zoom(Math.exp(-e.deltaY * 0.0015)); G.userCam = performance.now(); }, { passive: false });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && scr === null && G.playing) pause(); });

  function tap(sx, sy) {
    if (!G.playing || G.over || scr !== null) return;
    if (G.role === 'spy') {
      const p = V.ground(sx, sy); if (!p) return; SFX.tap(); V.tapAt(p.x, p.z);
      if (G.host) PS.command(G.W, p.x, p.z); else NET.c && NET.c.send({ t: 'cmd', x: Math.round(p.x * 100), z: Math.round(p.z * 100) });
      return;
    }
    const i = V.pick(sx, sy); if (i < 0) return;
    if (G.accusing) { if (i === PS.GUESTS) { toast('The host is not the spy.'); return; } if (G.cand >= 0 && G.cand !== i) V.mark(G.cand, G.marks.get(G.cand) || null); G.cand = i; SFX.mark(); V.mark(i, 'acc'); $('#accTxt').textContent = 'Accuse this guest? You only get one try.'; $('#accYes').hidden = false; return; }
    if (i === PS.GUESTS) { toast('That is the host. The host is not the spy.'); return; }
    const cur = G.marks.get(i), nx = !cur ? 'sus' : cur === 'sus' ? 'ok' : null;
    if (nx) G.marks.set(i, nx); else G.marks.delete(i); V.mark(i, nx); SFX.mark();
  }
  function accBar(on) {
    G.accusing = on; $('#accBar').hidden = !on; $('#side').hidden = on; $('#hint').hidden = on; $('#accYes').hidden = true; $('#accTxt').textContent = 'Tap the guest you think is the spy';
    if (!on && G.cand >= 0) { V.mark(G.cand, G.marks.get(G.cand) || null); G.cand = -1; }
  }
  $('#accBtn').onclick = () => { SFX.ui(); accBar(true); };
  $('#accNo').onclick = () => { SFX.ui(); accBar(false); };
  $('#accYes').onclick = () => {
    if (G.cand < 0 || G.over) return; const id = G.cand; SFX.accuse(); $('#accYes').hidden = true; $('#accBtn').disabled = true;
    if (G.host) { PS.accuse(G.W, id); } else if (NET.c) NET.c.send({ t: 'acc', id });
    $('#accTxt').textContent = 'You point at the guest…';
  };
  $('#findBtn').onclick = () => { SFX.ui(); const f = G.frame[G.mine]; if (f) { V.focus(f.x, f.z, Math.min(V.cam.th, 13)); G.userCam = 0; } };
  function pause() { SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The party keeps going while this menu is open.' : ''; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; G.last = performance.now(); show(null); };
  $('#sound').onclick = () => { setSound(!A.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); quitToMenu(); };

  function jobsHud() {
    const el = $('#jobs'); el.innerHTML = '';
    if (G.role === 'spy') { for (const m of PS.MISSIONS) { const i = document.createElement('i'); i.innerHTML = Look.icon(MICO[m.k]); i.title = m.n; i.className = G.done[m.k] ? 'ok' : (G.prog[m.k] > 0 ? 'now' : ''); el.appendChild(i); } const s = document.createElement('span'); s.textContent = ` ${Object.keys(G.done).length}/${PS.NEED}`; el.appendChild(s); }
    else { const s = document.createElement('span'); s.textContent = `Jobs done: ${G.nAlerts}/${PS.NEED} `; el.appendChild(s); for (const m of PS.MISSIONS) if (G.alerted[m.k]) { const i = document.createElement('i'); i.className = 'ok'; i.innerHTML = Look.icon(MICO[m.k]); el.appendChild(i); } }
    jobsHud.key = JSON.stringify([G.done, Object.keys(G.prog).filter(k => G.prog[k] > 0), G.nAlerts]);
  }

  /* ---------- what happens in the party ---------- */
  function onAlert(o) { // the watcher hears about a finished job
    if (G.alerted[o.k]) return; G.alerted[o.k] = true; G.nAlerts = Math.max(G.nAlerts, o.n | 0);
    const m = PS.MISSIONS.find(m => m.k === o.k); toast(`Something happened at ${m.where}!`, 'red', MICO[m.k]); V.alert(o.x, o.z); SFX.alert(); jobsHud();
  }
  function onJob(k, n) { const m = PS.MISSIONS.find(m => m.k === k); G.done[k] = true; toast(`Done: ${m.n} (${n}/${PS.NEED})`, 'teal', MICO[m.k]); SFX.job(); jobsHud(); }
  function onEvent(n) { toast(n, '', 'party'); SFX.event(); }
  function hostOut() {
    const W = G.W;
    for (const o of W.out) {
      if (o.t === 'event') { onEvent(o.n); if (G.mode === 'online') NET.c && NET.c.send({ t: 'ev', n: o.n }); }
      else if (o.t === 'mission') { if (G.role === 'spy') onJob(o.k, o.n); else if (G.mode === 'online') NET.c && NET.c.send({ t: 'job', k: o.k, n: o.n }); }
      else if (o.t === 'alert') { if (G.C) G.C.onAlert(o); else if (G.role === 'watcher') onAlert(o); else if (G.mode === 'online') NET.c && NET.c.send({ t: 'alert', k: o.k, x: Math.round(o.x * 100), z: Math.round(o.z * 100), n: o.n }); }
      else if (o.t === 'over') { finish(o); }
    }
    W.out.length = 0;
  }

  /* ---------- the end of a round ---------- */
  function finish(o) {
    if (G.over) return; G.over = o; G.playing = false; accBar(false);
    const spyWon = o.win === 'spy', iWon = (G.role === 'spy') === spyWon;
    if (G.mode === 'online') {
      const winSide = spyWon ? G.spySide : 1 - G.spySide; G.score[winSide]++;
      if (G.host && NET.c) NET.c.send({ t: 'over', win: o.win, why: o.why, spy: o.spy, acc: o.acc == null ? -1 : o.acc, score: [G.score[0], G.score[1]] });
    }
    // reveal the spy
    const f = G.frame[o.spy]; V.mark(o.spy, null); V.focus(f.x, f.z + 1.5, 10); V.confetti(f.x, f.z);
    const spyMark = V.people[o.spy]; if (spyMark) { V.mark(o.spy, 'acc'); }
    if (o.acc != null && o.acc >= 0 && o.acc !== o.spy) V.mark(o.acc, 'sus');
    (iWon ? SFX.win : SFX.lose)(); partyAudio(false);
    setTimeout(() => resultScreen(o, iWon), o.why === 'time' ? 400 : 1400);
  }
  function resultScreen(o, iWon) {
    const fn = NET.them && NET.them.name || 'Your friend', spyMe = G.role === 'spy';
    $('#rsHead').textContent = iWon ? 'You win!' : 'You lose';
    $('#rsHead').style.color = iWon ? 'var(--gold)' : 'var(--rose)';
    const why = { caught: spyMe ? 'The watcher pointed straight at you.' : 'You caught the spy!', wrong: spyMe ? 'The watcher accused the wrong guest.' : 'That guest was innocent. The spy was the one with the blue ring.', missions: spyMe ? 'All 4 jobs done without being caught.' : 'The spy finished 4 jobs. The spy is the one with the blue ring.', time: spyMe ? 'Time ran out before you finished 4 jobs.' : 'Time ran out before the spy finished. The spy is the one with the blue ring.' }[o.why];
    $('#rsWhy').textContent = why;
    V.mark(o.spy, null); const P = V.people[o.spy]; // blue ring on the spy for everyone at the end
    G.mine = o.spy;
    let recLine = '';
    if (G.mode === 'online') {
      const me = NET.side, done = G.score[0] >= 2 || G.score[1] >= 2;
      $('#rsScore').textContent = scoreLine();
      if (done) {
        const iWonMatch = G.score[me] >= 2; $('#rsHead').textContent = iWonMatch ? 'You win the match!' : `${fn} wins the match`;
        if (!G.recorded && NET.them && NET.them.id) { G.recorded = true; const r = rec.f[NET.them.id] || { n: fn, w: 0, l: 0 }; r.n = fn; if (iWonMatch) r.w++; else r.l++; rec.f[NET.them.id] = r; saveRec(); }
        const r = NET.them && NET.them.id && rec.f[NET.them.id]; if (r) recLine = `Your matches against ${fn}: ${r.w} won, ${r.l} lost.`;
        $('#rsNext').textContent = 'Rematch';
      } else $('#rsNext').textContent = 'Next round';
    } else {
      $('#rsScore').textContent = '';
      const k = G.role + G.lv, r = rec.solo[k] || { w: 0, l: 0 }; if (iWon) r.w++; else r.l++; rec.solo[k] = r; saveRec();
      recLine = `Practice as the ${G.role} (${['relaxed', 'normal', 'sharp'][G.lv]}): ${r.w} won, ${r.l} lost.`;
      $('#rsNext').textContent = 'Play again';
    }
    $('#rsRec').textContent = recLine; $('#rsNext').disabled = false; $('#rsWait').hidden = true;
    show('result');
  }
  $('#rsNext').onclick = () => {
    SFX.ui();
    if (G.mode !== 'online') { startSolo(G.role, G.lv); return; }
    NET.nextMe = true; $('#rsNext').disabled = true; $('#rsWait').hidden = false; NET.c && NET.c.send({ t: 'next' }); if (G.host) maybeNext();
  };
  $('#rsMenu').onclick = () => { SFX.ui(); quitToMenu(); };
  function quitToMenu() { G.playing = false; G.over = G.over || { win: '', why: 'quit' }; partyAudio(false); if (G.mode === 'online') leaveOnline(); G.mode = ''; show('title'); demo(); }

  /* ---------- online ---------- */
  const NET = { c: null, tok: 0, code: '', side: 0, peer: false, them: null, readyMe: false, readyThem: false, nextMe: false, nextThem: false };
  const inClaude = /(^|\.)claude\.(ai|site)$|claudeusercontent|anthropic/.test(location.hostname);
  const onStatus = (t, err) => { const el = $('#onStatus'); el.textContent = t; el.style.color = err ? 'var(--rose)' : ''; };
  function scoreLine() { const fn = NET.them && NET.them.name || 'Friend', me = prof.name || 'You'; return `${me} ${G.score[NET.side]} – ${G.score[1 - NET.side]} ${fn}`; }
  function sendMe() { if (NET.c && NET.peer) NET.c.send({ t: 'me', id: prof.id, name: prof.name }); }
  function onlineScreen() { $('#onStart').hidden = !!NET.c; $('#onWait').hidden = !NET.c; onStatus(inClaude ? 'Online play works on the game\'s own website, not inside the Claude app.' : '', inClaude); show('online'); }
  $('#mkRoom').onclick = () => { SFX.ui(); joinOnline(window.TCNet.newCode(), true); };
  $('#joinRoom').onclick = () => { SFX.ui(); const c = window.TCNet.cleanCode($('#codeIn').value); if (c.length < 6) { onStatus('Type the 6-character code your friend sent you.', 1); return; } joinOnline(c, false); };
  $('#codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('#joinRoom').click(); });
  $('#onBack').onclick = () => { SFX.ui(); leaveOnline(); show('title'); };
  const inviteUrl = () => location.origin + location.pathname + '?room=' + NET.code;
  $('#shareCode').onclick = async () => {
    SFX.ui(); const text = `Come to my party! One of the guests is a spy. Join room ${NET.code} in Party Spy:`;
    if (navigator.share) { try { await navigator.share({ title: 'Party Spy', text, url: inviteUrl() }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + ' ' + inviteUrl()); onStatus('Invite copied. Paste it to your friend.'); } catch (e) { onStatus('Send your friend this code: ' + NET.code); }
  };
  function setRoomParam(c) { try { const u = new URL(location.href); if (c) u.searchParams.set('room', c); else u.searchParams.delete('room'); history.replaceState(null, '', u.pathname + u.search); } catch (e) {} }
  async function joinOnline(code, created) {
    if (!window.TCNet || !window.Trystero || !window.RTCPeerConnection) { onStatus('Online play is not supported in this browser. Try Chrome.', 1); return; }
    if (NET.c) leaveOnline();
    Object.assign(NET, { code, peer: false, them: null, readyMe: false, readyThem: false, nextMe: false, nextThem: false });
    G.mode = 'online'; $('#codeOut').textContent = code; $('#onStart').hidden = true; $('#onWait').hidden = false; onStatus('Connecting…'); setRoomParam(code);
    const tok = ++NET.tok, ok = f => (...a) => { if (tok === NET.tok) f(...a); };
    let c;
    try {
      c = await window.TCNet.connect(code, {
        onStatus: ok(t => { if (!NET.peer) onStatus(t); }),
        onError: ok(t => { if (!NET.peer) onStatus(t, 1); }),
        onPeer: ok(side => { NET.side = side; NET.peer = true; G.host = side === 0; sendMe(); onStatus('Connected!'); SFX.job(); if (G.host) setTimeout(() => { if (NET.peer && !G.playing) newMatch(); }, 600); }),
        onLeave: ok(() => friendGone('Your friend left the party.')),
        onMsg: ok(onMsg)
      }, { app: APP, turn: '../api/turn', proto: PROTO });
    } catch (e) { console.warn(e); onStatus('Could not start online play. Check your internet connection and try again.', 1); return; }
    if (tok !== NET.tok) { c.leave(); return; }
    NET.c = c; if (!NET.peer) onStatus(created ? 'Room ready. Share the code, then wait here for your friend.' : 'Looking for your friend\'s room… (they must have it open too)');
  }
  function leaveOnline() { NET.tok++; if (NET.c) NET.c.leave(); NET.c = null; NET.peer = false; setRoomParam(''); }
  function friendGone(t) {
    if (G.mode !== 'online') return; const wasPlaying = G.playing; G.playing = false; partyAudio(false); leaveOnline(); G.mode = '';
    show('title'); toast(t, 'red'); if (!wasPlaying) {} demo(); alertBox(t);
  }
  function alertBox(t) { const el = document.createElement('div'); el.className = 'toast red'; el.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:9'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 5000); }
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null;

  // host side
  function newMatch() { G.score = [0, 0]; G.round = 0; G.recorded = false; G.first = Math.random() < 0.5 ? 0 : 1; newRound(); }
  function newRound() {
    G.spySide = (G.round + G.first) % 2; const seed = newSeed(), myRole = G.spySide === 0 ? 'spy' : 'watcher';
    G.mode = 'online'; G.host = true; NET.readyMe = NET.readyThem = false; NET.nextMe = NET.nextThem = false; G.C = null;
    resetRound(seed, myRole); startWorld({});
    if (myRole === 'spy') G.mine = G.W.spy; else G.mine = -1;
    const msg = { t: 'round', r: G.round, seed, role: myRole === 'spy' ? 'watcher' : 'spy', score: [G.score[0], G.score[1]] };
    if (myRole === 'watcher') msg.spy = G.W.spy;  // only the spy's own phone learns who the spy is
    NET.c && NET.c.send(msg);
    brief();
  }
  function maybeGo() { if (NET.readyMe && NET.readyThem) { NET.c.send({ t: 'go' }); countdown(); } }
  function maybeNext() { if (NET.nextMe && NET.nextThem) { if (G.score[0] >= 2 || G.score[1] >= 2) newMatch(); else { G.round++; newRound(); } } }

  function onMsg(m) {
    if (m.t === 'hello') { if (m.v !== PROTO) friendGone('You and your friend have different versions of the game. Both of you reload the page.'); return; }
    if (m.t === 'me') { NET.them = { id: typeof m.id === 'string' && /^[0-9a-f]{16}$/.test(m.id) ? m.id : '', name: cleanName(m.name) || 'Friend' }; if (scr === 'brief') $('#brScore').textContent = scoreLine(); return; }
    if (m.t === 'bye') { friendGone('Your friend left the party.'); return; }
    if (G.host) {
      const W = G.W; if (!W) return;
      if (m.t === 'rdy') { NET.readyThem = true; maybeGo(); }
      else if (m.t === 'next') { NET.nextThem = true; maybeNext(); }
      else if (m.t === 'cmd' && G.role === 'watcher' && G.playing) { const x = num(m.x, -1600, 1600), z = num(m.z, -1100, 1100); if (x != null && z != null) PS.command(W, x / 100, z / 100); }
      else if (m.t === 'eye' && G.role === 'spy') { const x = num(m.x, -2000, 2000), z = num(m.z, -2000, 2000), r = num(m.r, 0, 2000); if (x != null && z != null && r != null) W.eye = { x: x / 100, z: z / 100, r: r / 100 }; }
      else if (m.t === 'acc' && G.role === 'spy' && G.playing) { const id = m.id; if (Number.isInteger(id) && id >= 0 && id < PS.GUESTS) PS.accuse(W, id); }
      return;
    }
    // guest side
    if (m.t === 'round') {
      if (!(m.role === 'spy' || m.role === 'watcher') || !Number.isInteger(m.seed)) return;
      G.mode = 'online'; G.host = false; G.round = m.r | 0; G.W = null; G.C = null; NET.readyMe = NET.readyThem = false; NET.nextMe = NET.nextThem = false;
      if (Array.isArray(m.score)) G.score = [m.score[0] | 0, m.score[1] | 0];
      if (G.round === 0 && G.score[0] + G.score[1] === 0) G.recorded = false;
      G.spySide = m.role === 'spy' ? 1 : 0; resetRound(m.seed, m.role);
      G.mine = m.role === 'spy' && Number.isInteger(m.spy) && m.spy >= 0 && m.spy < PS.GUESTS ? m.spy : -1;
      V.focus(0, 0.5, 17); brief();
    }
    else if (m.t === 'go') countdown();
    else if (m.t === 's') onSnap(m);
    else if (m.t === 'ev' && typeof m.n === 'string') onEvent(m.n.slice(0, 80));
    else if (m.t === 'job' && G.role === 'spy' && PS.MISSIONS.some(x => x.k === m.k)) onJob(m.k, m.n | 0);
    else if (m.t === 'alert' && G.role === 'watcher' && PS.MISSIONS.some(x => x.k === m.k)) onAlert({ k: m.k, x: (num(m.x, -2000, 2000) || 0) / 100, z: (num(m.z, -2000, 2000) || 0) / 100, n: m.n | 0 });
    else if (m.t === 'over' && (m.win === 'spy' || m.win === 'watcher')) {
      const spy = Number.isInteger(m.spy) && m.spy >= 0 && m.spy < PS.GUESTS ? m.spy : 0;
      if (Array.isArray(m.score)) { G.score = [m.score[0] | 0, m.score[1] | 0]; const winSide = m.win === 'spy' ? G.spySide : 1 - G.spySide; G.score[winSide]--; }
      finish({ win: m.win, why: ['caught', 'wrong', 'missions', 'time'].includes(m.why) ? m.why : 'time', spy, acc: Number.isInteger(m.acc) ? m.acc : -1 });
    }
  }
  function onSnap(m) {
    const n = PS.GUESTS + 1; if (!Array.isArray(m.a) || m.a.length !== n * 4 || typeof m.tm !== 'number') return;
    if (G.snaps.length && m.tm <= G.snaps[G.snaps.length - 1].tm) return; // late packet
    G.snaps.push({ tm: m.tm, a: m.a }); if (G.snaps.length > 30) G.snaps.shift();
    if (Array.isArray(m.e) && m.e.length === 3) G.eye = { x: m.e[0] / 100, z: m.e[1] / 100, r: m.e[2] / 100 };
    if (m.pg && typeof m.pg === 'object') { G.prog = {}; for (const x of PS.MISSIONS) if (typeof m.pg[x.k] === 'number') G.prog[x.k] = m.pg[x.k] / 100; }
    G.ev = typeof m.ev === 'string' ? m.ev : '';
  }
  // the host sends what both phones need, and only the spy's phone gets the spy's private details
  function sendSnap() {
    const W = G.W, s = PS.snapshot(W);
    if (G.role === 'watcher') { // the other phone is the spy
      s.pg = {}; for (const k in W.prog) if (W.prog[k] > 0) s.pg[k] = Math.round(W.prog[k] * 100);
      if (W.eye) s.e = [Math.round(W.eye.x * 100), Math.round(W.eye.z * 100), Math.round(W.eye.r * 100)];
    }
    NET.c.sendFast(s);
  }
  // the guest phone plays the party slightly behind the newest snapshot, so motion stays smooth
  function guestFrame(dt) {
    const S = G.snaps; if (!S.length) return;
    const latest = S[S.length - 1].tm, want = latest - 14;
    if (!G.playT || Math.abs(G.playT - want) > 60) G.playT = want; else G.playT += dt * 100 + (want - G.playT) * 0.04;
    let i = S.length - 1; while (i > 0 && S[i - 1].tm > G.playT) i--;
    const b = S[i], a = S[Math.max(0, i - 1)], span = b.tm - a.tm, k = span > 0 ? Math.max(0, Math.min(1, (G.playT - a.tm) / span)) : 1;
    for (let j = 0; j <= PS.GUESTS; j++) {
      const f = G.frame[j], o = j * 4; f.x = (a.a[o] + (b.a[o] - a.a[o]) * k) / 100; f.z = (a.a[o + 1] + (b.a[o + 1] - a.a[o + 1]) * k) / 100;
      let d = (b.a[o + 2] - a.a[o + 2]) / 100; d = Math.atan2(Math.sin(d), Math.cos(d)); f.yaw = a.a[o + 2] / 100 + d * k; f.anim = PS.ANIMS[b.a[o + 3]] || 'idle';
    }
    G.t = G.playT / 100;
  }

  /* ---------- the main loop ---------- */
  let last = performance.now(), demoW = null, demoPrev = null;
  function demo() { demoW = PS.createWorld(newSeed(), { cpuSpy: true }); V.setup(demoW.seed); G.W = null; G.mine = -1; G.marks.clear(); demoPrev = demoW.agents.map(a => ({ x: a.x, z: a.z, yaw: a.yaw })); for (let i = 0; i < 300; i++) PS.step(demoW); V.focus(0, 0, 15); }
  demo();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (A.ctx && A.music && A.music.gain.value > 0.001) musicTick();
    let opts = { mine: -1 };
    if (G.mode && (G.W || !G.host) && scr !== 'title' && scr !== 'level' && scr !== 'how' && scr !== 'online') {
      if (G.host) {
        const W = G.W;
        if (G.playing && !G.paused) {
          G.acc += dt; let n = 0;
          while (G.acc >= PS.DT && n++ < 8) {
            G.prev.forEach((p, i) => { const a = W.agents[i]; p.x = a.x; p.z = a.z; p.yaw = a.yaw; });
            if (G.C) { const acc = G.C.tick(); if (acc != null) PS.accuse(W, acc); }
            PS.step(W); G.acc -= PS.DT; hostOut(); if (G.over) break;
          }
          if (G.acc > PS.DT) G.acc = PS.DT * 0.99;
          if (G.mode === 'online' && NET.c && now - G.lastSend > 66) { G.lastSend = now; sendSnap(); }
        }
        copyFrame(Math.min(1, G.acc / PS.DT)); G.t = W.t;
        if (G.role === 'watcher' && G.playing && !G.C) W.eye = V.eye();
        if (G.role === 'spy') G.prog = W.prog;
        if (G.role === 'spy') opts.eye = W.eye;
      } else {
        guestFrame(dt);
        if (G.role === 'watcher' && G.playing && NET.c && now - G.lastEye > 200) { G.lastEye = now; const e = V.eye(); NET.c.sendFast({ t: 'eye', x: Math.round(e.x * 100), z: Math.round(e.z * 100), r: Math.round(e.r * 100) }); }
        if (G.role === 'spy') opts.eye = G.eye;
      }
      opts.mine = G.role === 'spy' || G.over ? G.mine : -1; opts.role = G.role; opts.done = G.done; opts.alerted = G.alerted; opts.prog = G.role === 'spy' && !G.over ? G.prog : null;
      if (G.over) opts.eye = null;
      // the spy's camera drifts after their guest unless they have just moved it themselves
      if (G.role === 'spy' && G.playing && G.mine >= 0 && now - G.userCam > 3500) { const f = G.frame[G.mine]; V.cam.tx += (f.x - V.cam.tx) * 0.02; V.cam.tz += (f.z - V.cam.tz) * 0.02; }
      const left = PS.TIME - G.t; $('#tm').textContent = fmt(left); $('#tm').classList.toggle('low', left < 30);
      const key = JSON.stringify([G.done, Object.keys(G.prog || {}).filter(k => G.prog[k] > 0), G.nAlerts]); if (key !== jobsHud.key) jobsHud();
      V.attract = false; V.draw(G.frame, now, dt, opts);
    } else {
      // the title screen shows a party in the background
      for (let k = 0; k < 2; k++) { demoPrev.forEach((p, i) => { const a = demoW.agents[i]; p.x = a.x; p.z = a.z; p.yaw = a.yaw; }); PS.step(demoW); demoW.out.length = 0; }
      if (demoW.over || demoW.t > PS.TIME - 5) demo();
      demoW.agents.forEach((a, i) => { const f = G.frame[i]; f.x = a.x; f.z = a.z; f.yaw = a.yaw; f.anim = a.anim; });
      V.cam.tx = Math.sin(now / 9000) * 6; V.cam.tz = 1 + Math.cos(now / 11000) * 2;
      V.attract = true; V.draw(G.frame, now, dt, { mine: -1 });
    }
  }
  requestAnimationFrame(frame);
  window.addEventListener('resize', () => V.resize());

  /* ---------- menu buttons ---------- */
  $('#goOnline').onclick = () => { SFX.ui(); audio(); onlineScreen(); };
  $('#goSpy').onclick = () => { SFX.ui(); audio(); levelScreen('spy'); };
  $('#goWatch').onclick = () => { SFX.ui(); audio(); levelScreen('watcher'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('title'); };
  $('#lvBack').onclick = () => { SFX.ui(); show('title'); };
  // an invite link opens straight into the friend's room
  try { const r = window.TCNet && window.TCNet.cleanCode(new URLSearchParams(location.search).get('room')); if (r && r.length === 6 && !inClaude) { $('#codeIn').value = r; onlineScreen(); joinOnline(r, false); } } catch (e) {}
  show('title');
})();
Look.icons();
if (window.PSModels) PSModels.load();
