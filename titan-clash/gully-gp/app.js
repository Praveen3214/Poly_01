/* Gully Grand Prix: controls, the HUD, menus, the solo race and the two-phone race
   (rollback via ../common/duel.js; the rules live in sim.js, the drawing in view.js). */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.GGP, VW = window.GGPV, { $, Snd } = D, U = SIM.U, IT = SIM.IT, NR = SIM.NR;
  const LVN = SIM.LVN, CPUN = ['Bablu', 'Chameli', 'Pappu', 'Rani', 'Guddu', 'Munni', 'Tinku', 'Lallan'];
  Snd.init('ggp-sound');
  const rec = D.records('ggp-rec');
  const best = D.ls.get('ggp-best', {}) || {};
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });
  const coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;

  /* ---------- little drawings for items and hazards ---------- */
  const IC = {
    horn: '<path d="M4 13h6l10-6v18l-10-6H4z" fill="#f5b301" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/><path d="M24 11q4 5 0 10M27.5 8q6 8 0 16" fill="none" stroke="#e23d28" stroke-width="2.6" stroke-linecap="round"/>',
    turbo: '<path d="M18 2 6 18h8l-2 12 14-18h-9z" fill="#35c2ff" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/>',
    shield: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<circle cx="${(16 + Math.cos(i * 0.628) * 10.5).toFixed(1)}" cy="${(16 + Math.sin(i * 0.628) * 10.5).toFixed(1)}" r="3.6" fill="${i & 1 ? '#f5b301' : '#ff8a1a'}" stroke="#2a1533" stroke-width="1.4"/>`).join(''),
    oil: '<path d="M16 3c5 8 9 12 9 18a9 9 0 0 1-18 0c0-6 4-10 9-18z" fill="#15131a" stroke="#fff3d6" stroke-width="1.6"/><path d="M11.5 20q0 4.500 4 6" fill="none" stroke="#8a7fd6" stroke-width="2" stroke-linecap="round"/>',
    smoke: '<path d="M9 25a6.500 6.500 0 0 1 0-13 8 8 0 0 1 15 2 5.500 5.500 0 0 1 0 11z" fill="#c9c4d1" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/>',
    magnet: '<path d="M6 5h7v12a3 3 0 0 0 6 0V5h7v12a10 10 0 0 1-20 0z" fill="#e23d28" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/><path d="M6 5h7v4.500H6zM19 5h7v4.500h-7z" fill="#fff3d6" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/>',
    jinx: '<path d="M9 11h14l-2 4q5 4 3 9-2 5-8 5t-8-5q-2-5 3-9z" fill="#1d1b22" stroke="#b26bff" stroke-width="2" stroke-linejoin="round"/><circle cx="12.500" cy="20" r="2" fill="#fff"/><circle cx="19.500" cy="20" r="2" fill="#fff"/><path d="M13 25h6" stroke="#e23d28" stroke-width="2.200" stroke-linecap="round"/><path d="M12 8q1-4 3-1t3-2 2 3" fill="none" stroke="#b26bff" stroke-width="1.800" stroke-linecap="round"/>',
    chai: '<path d="M10 5h12l-2 22h-8z" fill="#fff8e6" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/><path d="M11.200 12h9.600l-1.300 13.500h-7z" fill="#c9742b"/>',
    crate: '<rect x="5" y="5" width="22" height="22" rx="3" fill="#f5b301" stroke="#2a1533" stroke-width="2"/><circle cx="16" cy="16" r="7.500" fill="#e23d28" stroke="#2a1533" stroke-width="1.500"/><path d="M13.500 14a2.600 2.600 0 1 1 3.600 2.400q-1 .5-1 1.600" fill="none" stroke="#fff8e6" stroke-width="2" stroke-linecap="round"/><circle cx="16.100" cy="20.600" r="1.100" fill="#fff8e6"/>',
    pot: '<ellipse cx="16" cy="18" rx="12" ry="7" fill="#77706a" stroke="#2a1533" stroke-width="2"/><ellipse cx="16.500" cy="18.500" rx="8" ry="4.300" fill="#15131a"/>',
    puddle: '<ellipse cx="16" cy="19" rx="13" ry="7" fill="#58a9c4" stroke="#2a1533" stroke-width="2"/><path d="M9 18q3-2 6 0" fill="none" stroke="#c7ecf5" stroke-width="2" stroke-linecap="round"/>',
    brk: '<path d="M2 22q14-12 28 0z" fill="#f5b301" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/><path d="M9 21l3-4.500M15 21l2-6M21 21l1-4.500" stroke="#2a1533" stroke-width="2.500"/>',
    cow: '<path d="M6 12h17q4 0 4 4v3h-2v8h-3v-7h-9v7h-3v-7q-4 0-4-4z" fill="#f4efe2" stroke="#2a1533" stroke-width="2" stroke-linejoin="round"/><path d="M12 12h6v5h-5z" fill="#6b4a2e"/><path d="M24 11l2-4M27 12l3-2" stroke="#2a1533" stroke-width="2" stroke-linecap="round"/>',
    sig: '<rect x="10" y="2" width="12" height="28" rx="4" fill="#2a1533" stroke="#fff3d6" stroke-width="1.600"/><circle cx="16" cy="8" r="3.200" fill="#ff3b30"/><circle cx="16" cy="16" r="3.200" fill="#ffc233"/><circle cx="16" cy="24" r="3.200" fill="#35e06a"/>',
    wall: '<path d="M4 6h24v20H4z" fill="#c9482b" stroke="#2a1533" stroke-width="2"/><path d="M4 13h24M4 20h24M12 6v7M20 13v7M12 20v6" stroke="#2a1533" stroke-width="1.600"/>',
    wrong: '<path d="M16 3v26" stroke="#f5b301" stroke-width="3" stroke-dasharray="5 3"/><path d="M8 26V10M8 10l-3.500 4M8 10l3.500 4" fill="none" stroke="#35e06a" stroke-width="2.600" stroke-linecap="round"/><path d="M24 6v16M24 22l-3.500-4M24 22l3.500-4" fill="none" stroke="#ff3b30" stroke-width="2.600" stroke-linecap="round"/>',
    flag: '<path d="M7 30V3" stroke="#2a1533" stroke-width="3"/><path d="M8 4h18v13H8z" fill="#fff3d6" stroke="#2a1533" stroke-width="1.500"/><path d="M8 4h6v4.300H8zM20 4h6v4.300h-6zM14 8.300h6v4.300h-6zM8 12.600h6V17H8zM20 12.600h6V17h-6z" fill="#2a1533"/>',
    slip: '<path d="M3 10h14M3 16h18M3 22h14" stroke="#35c2ff" stroke-width="2.600" stroke-linecap="round"/><path d="M22 9l7 7-7 7z" fill="#f5b301" stroke="#2a1533" stroke-width="1.600" stroke-linejoin="round"/>'
  };
  const ico = k => `<svg viewBox="0 0 32 32" aria-hidden="true">${IC[k]}</svg>`;
  const ITN = ['', 'Horn Blast', 'Turbo', 'Garland Shield', 'Oil Slick', 'Smoke Puff', 'Magnet'], ITI = ['', 'horn', 'turbo', 'shield', 'oil', 'smoke', 'magnet'];
  const ITD = ['', 'stuns the auto ahead of you', 'a burst of top speed', 'blocks the next hit', 'drop it behind you', 'blinds the auto ahead', 'pulls in chai and crates'];
  $('#howG').innerHTML = [
    ['h', 'The race'],
    ['flag', `<b>One dash across town.</b> Your auto drives itself forward. ${coarse ? 'Use the arrows to steer, and Brake and Boost.' : 'Steer with the arrow keys or A and D. Down or S brakes, Space boosts, Shift or Enter uses your item.'}`],
    ['chai', '<b>Boost.</b> Chai glasses fill the meter. So do close shaves past traffic and tucking in behind another auto. Hold Boost to burn it.'],
    ['crate', '<b>Mystery crates</b> give one item. The further back you are, the better the item.'],
    ['h', 'Items'],
    ['horn', '<b>Horn Blast</b> stuns the auto ahead of you.'], ['turbo', '<b>Turbo</b> is a free burst of top speed.'], ['shield', '<b>Garland Shield</b> blocks the next hit or trick.'],
    ['oil', '<b>Oil Slick</b> drops behind you and spins whoever drives over it.'], ['smoke', '<b>Smoke Puff</b> clouds the view of the auto ahead.'], ['magnet', '<b>Magnet</b> pulls in chai and crates for a while.'],
    ['h', 'Trouble on the road'],
    ['jinx', '<b>Jinx pot.</b> Hit one and your steering is reversed for 4 seconds.'], ['pot', '<b>Pothole.</b> Slows you down.'], ['puddle', '<b>Puddle.</b> You slide for a second.'],
    ['brk', '<b>Speed breaker.</b> Brake before it, or it brakes you.'], ['cow', '<b>Cows, buses, cars and carts</b> spin you out and cost boost. Scooters only bump you.'], ['wrong', '<b>Station Road is two-way.</b> The right side fills your boost, but a head-on costs half of it.'],
    ['h', 'Penalties'],
    ['sig', '<b>Red light.</b> Cross on red and you get a challan: slow for 3.5 seconds and your boost is taken.'], ['flag', '<b>False start.</b> Boost before GO and your engine stalls. Boost right on GO for a flying start.'], ['wall', '<b>Walls.</b> Scraping one slows you; hitting one hard costs more.']
  ].map(([k, t]) => k === 'h' ? `<h3>${t}</h3>` : `<div>${ico(k)}<span>${t}</span></div>`).join('');

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(520, 0, 0.06, 'triangle', 0.12); },
    tick() { Snd.tone(440, 0, 0.14, 'square', 0.09); },
    go() { Snd.tone(880, 0, 0.5, 'square', 0.1); Snd.tone(1320, 0, 0.5, 'triangle', 0.08); },
    chai() { Snd.tone(1180, 0, 0.08, 'sine', 0.1); Snd.tone(1760, 0.05, 0.12, 'sine', 0.08); },
    pick() { [660, 880, 1100, 1320].forEach((f, i) => Snd.tone(f, i * 0.05, 0.1, 'square', 0.06)); },
    horn() { Snd.tone(392, 0, 0.16, 'sawtooth', 0.16); Snd.tone(494, 0, 0.16, 'sawtooth', 0.1); Snd.tone(392, 0.2, 0.3, 'sawtooth', 0.16); Snd.tone(494, 0.2, 0.3, 'sawtooth', 0.1); },
    turbo() { Snd.noise(0, 0.7, 0.2, 1800, 'bandpass'); Snd.tone(200, 0, 0.6, 'sawtooth', 0.1, 900); },
    shield() { [784, 988, 1175].forEach((f, i) => Snd.tone(f, i * 0.07, 0.25, 'triangle', 0.1)); },
    block() { Snd.tone(1175, 0, 0.12, 'triangle', 0.14); Snd.tone(784, 0.08, 0.2, 'triangle', 0.12); Snd.noise(0, 0.15, 0.1, 3000, 'highpass'); },
    oil() { Snd.tone(300, 0, 0.3, 'sine', 0.14, 90); },
    smoke() { Snd.noise(0, 0.6, 0.16, 500); },
    magnet() { Snd.tone(220, 0, 0.4, 'sine', 0.12, 660); },
    crash() { Snd.noise(0, 0.5, 0.4, 700); Snd.tone(120, 0, 0.4, 'sawtooth', 0.18, 50); },
    bump() { Snd.noise(0, 0.18, 0.28, 900); Snd.tone(180, 0, 0.14, 'square', 0.1, 90); },
    pot() { Snd.noise(0, 0.2, 0.3, 300); Snd.tone(90, 0, 0.2, 'sine', 0.2, 50); },
    splash() { Snd.noise(0, 0.45, 0.2, 2600, 'highpass'); },
    jinx() { [660, 622, 587, 554, 523].forEach((f, i) => Snd.tone(f, i * 0.07, 0.16, 'sawtooth', 0.07)); },
    challan() { Snd.tone(1900, 0, 0.5, 'square', 0.08, 1500); Snd.tone(2100, 0.12, 0.4, 'square', 0.05, 1700); },
    scrape() { Snd.noise(0, 0.12, 0.1, 2400, 'bandpass'); },
    near() { Snd.tone(900, 0, 0.1, 'sine', 0.08, 1500); },
    moo() { Snd.tone(150, 0, 0.6, 'sawtooth', 0.14, 110); Snd.tone(300, 0, 0.6, 'sine', 0.06, 220); },
    stall() { Snd.tone(110, 0, 0.5, 'sawtooth', 0.14, 40); },
    fin() { [523, 659, 784, 1047].forEach((f, i) => Snd.tone(f, i * 0.09, 0.26, 'triangle', 0.14)); },
    win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => Snd.tone(f, i * 0.1, 0.3, 'triangle', 0.14)); },
    lose() { [392, 349, 294, 262].forEach((f, i) => Snd.tone(f, i * 0.16, 0.3, 'sawtooth', 0.07)); }
  };
  // the engine: a putt-putt that rises with speed
  const ENG = { o: null, o2: null, g: null, f: null };
  function engine(v, boost, on) {
    const c = Snd.ctx; if (!c || !Snd.on) { if (ENG.g) ENG.g.gain.value = 0; return; }
    if (!ENG.o) { ENG.o = c.createOscillator(); ENG.o.type = 'sawtooth'; ENG.o2 = c.createOscillator(); ENG.o2.type = 'square'; ENG.f = c.createBiquadFilter(); ENG.f.type = 'lowpass'; ENG.g = c.createGain(); ENG.g.gain.value = 0; ENG.o.connect(ENG.f); ENG.o2.connect(ENG.f); ENG.f.connect(ENG.g); ENG.g.connect(Snd.bus); ENG.o.start(); ENG.o2.start(); }
    const t = c.currentTime, k = v / SIM.TOP, f = 48 + k * 78 + (boost ? 26 : 0);
    ENG.o.frequency.setTargetAtTime(f, t, 0.05); ENG.o2.frequency.setTargetAtTime(f / 2 + 1.5, t, 0.05); ENG.f.frequency.setTargetAtTime(300 + k * 900 + (boost ? 700 : 0), t, 0.05);
    ENG.g.gain.setTargetAtTime(on ? 0.035 + k * 0.03 : 0, t, 0.08);
  }
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  let bannerT = 0, toastT = 0;
  function banner(t, ms = 1500, color, sub) { const b = $('#banner'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); } b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  function toast(t, ms = 1100) { const b = $('#toast'); b.textContent = t; b.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, onLv: 1, paused: false, ended: false, shake: 0, took: new Set(), w: [0, 0], races: 0, demo: null, auto: false, amem: {}, names: [], raceId: 0, finShown: false, redFlash: 0 };
  const SCREENS = ['home', 'how', 'cpuSet', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); if (id !== null) resetInput(); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Your friend') : 'the computer';
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  const fmt = t => { const cs = Math.round(t * 100 / 60), s = Math.floor(cs / 100); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0'); };
  const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  const hexc = i => '#' + VW.RC[i][0].toString(16).padStart(6, '0');

  /* ---------- controls ---------- */
  const IN = { l: 0, r: 0, brake: 0, boost: 0, keys: new Set(), seq: 0, tilt: false, ts: 0, tiltBase: null, tiltSeen: 0 };
  function resetInput() { IN.l = IN.r = IN.brake = IN.boost = 0; IN.keys.clear(); document.querySelectorAll('.pad.on').forEach(b => b.classList.remove('on')); }
  function pressItem() { const S = G.S; if (!S || scr !== null) return; const r = S.r[G.me]; if (r.it && r.sq === IN.seq) IN.seq = IN.seq % 3 + 1; }
  function myInput() {
    const k = IN.keys; let s = IN.tilt ? IN.ts : 0;
    const L = IN.l || k.has('ArrowLeft') || k.has('KeyA'), R = IN.r || k.has('ArrowRight') || k.has('KeyD');
    if (L && !R) s = -2; else if (R && !L) s = 2; else if (L && R) s = 0;
    return SIM.enc(s, IN.brake || k.has('ArrowDown') || k.has('KeyS'), IN.boost || k.has('Space') || k.has('ArrowUp') || k.has('KeyW'), IN.seq);
  }
  function autoInput() {   // the test hook: the computer's own driving logic decides for my auto
    const S = G.S, m = SIM.think(S, G.me, G.autoLv == null ? 2 : G.autoLv, G.amem);
    if (m & 128) pressItem();
    return (m & 31) | (IN.seq << 5);
  }
  const hold = (id, key) => { const el = $(id); const dn = e => { e.preventDefault(); Snd.audio(); IN[key] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (x) {} }, up = () => { IN[key] = 0; el.classList.remove('on'); }; el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up); el.addEventListener('contextmenu', e => e.preventDefault()); };
  hold('#bL', 'l'); hold('#bR', 'r'); hold('#bBrake', 'brake'); hold('#bBoost', 'boost');
  $('#bItem').addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); pressItem(); });
  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (scr === null) openMenu(); else if (scr === 'pause') $('#resume').click(); return; }
    if (scr !== null) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return; Snd.audio();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Enter' || e.code === 'KeyE') pressItem(); else IN.keys.add(e.code);
  });
  addEventListener('keyup', e => IN.keys.delete(e.code));
  addEventListener('blur', resetInput);
  // tilt steering
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return; IN.tiltSeen = performance.now();
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let a = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
    if (IN.tiltBase == null) IN.tiltBase = 0;
    a -= IN.tiltBase; const m = Math.abs(a);
    IN.ts = m < 4 ? 0 : (a < 0 ? -1 : 1) * (m < 13 ? 1 : 2);
  }
  function tiltLabel(note) { for (const id of ['#tilt', '#tilt2']) $(id).textContent = 'Steering: ' + (IN.tilt ? 'tilt' : 'buttons'); $('#tiltNote').textContent = note || ''; if (note && scr === 'pause') $('#pauseNote').textContent = note; }
  async function toggleTilt() {
    SFX.ui();
    if (IN.tilt) { IN.tilt = false; IN.ts = 0; removeEventListener('deviceorientation', onTilt); D.ls.set('ggp-tilt', false); tiltLabel(''); return; }
    const DO = window.DeviceOrientationEvent;
    if (!DO || !window.isSecureContext) { tiltLabel('This phone or browser has no tilt sensor to use. Steering stays on the buttons.'); return; }
    try { if (typeof DO.requestPermission === 'function') { const p = await DO.requestPermission(); if (p !== 'granted') { tiltLabel('Tilt was not allowed. Steering stays on the buttons.'); return; } } } catch (e) { tiltLabel('Tilt was not allowed. Steering stays on the buttons.'); return; }
    IN.tilt = true; IN.tiltSeen = 0; IN.ts = 0; addEventListener('deviceorientation', onTilt); tiltLabel('Tilt the phone like a steering wheel. The arrows still work.');
    setTimeout(() => { if (IN.tilt && !IN.tiltSeen) { IN.tilt = false; removeEventListener('deviceorientation', onTilt); tiltLabel('No tilt sensor answered. Steering stays on the buttons.'); } else if (IN.tilt) D.ls.set('ggp-tilt', true); }, 2200);
  }
  $('#tilt').onclick = toggleTilt; $('#tilt2').onclick = toggleTilt;

  /* ---------- races ---------- */
  function startRace(mode, S) {
    G.mode = mode; G.S = S; G.paused = false; G.ended = false; G.shake = 0; G.took = new Set(); G.amem = {}; G.raceId++; G.finShown = false; IN.seq = 0; resetInput();
    G.names = [];
    for (let i = 0; i < NR; i++) G.names.push(i < S.hm ? (i === G.me ? (D.prof.name || 'You') : them()) : CPUN[i]);
    for (let i = 0; i < NR; i++) VW.tagFor(i, mode === 'online' && i < 2 && i !== G.me ? G.names[i] : '', '#7fe9f5');
    $('#strip').innerHTML = '<b></b>' + Array.from({ length: NR }, (_, i) => `<i style="background:${hexc(i)}"${i === G.me ? ' class="me"' : mode === 'online' && i < 2 ? ' class="fr"' : ''}></i>`).join('');
    const C = SIM.course(S.seed), u = document.createElement('u'); u.style.left = (C.sig.d / C.L * 96 + 1) + '%'; $('#strip').appendChild(u);
    hudKey = ''; $('#count').hidden = true; $('#lights').hidden = true; $('#banner').classList.remove('on'); $('#toast').classList.remove('on');
    show(null);
    banner('Get set!', 900, '#fff3d6', mode === 'online' ? `You against ${them()}. Race ${G.races + 1}.` : `${LVN[S.lv]} drivers. Do not boost before GO.`);
  }
  function startSolo(lv, seed) { G.me = 0; G.lv = lv; startRace('solo', SIM.newRace(seed || newSeed(), { humans: 1, lv })); }
  function newDemo() { G.demo = SIM.newRace(newSeed(), { humans: 0 }); for (let i = 0; i < NR; i++) VW.tagFor(i, ''); }
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; engine(0, 0, false); newDemo(); show('home'); }
  function openMenu() {
    SFX.ui(); if (G.mode === 'solo') G.paused = true;
    $('#pauseHead').textContent = G.mode === 'online' ? 'Menu' : 'Paused';
    $('#pauseNote').textContent = G.mode === 'online' ? 'The race keeps going while this menu is open.' : '';
    show('pause');
  }
  $('#menuBtn').onclick = openMenu;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };

  function onEvents(evs) {
    const S = G.S; if (!S || !G.mode) return;
    for (const e of evs) {
      const mine = e.i === G.me, t = e.t;
      if (t === 'cd3' || t === 'cd2' || t === 'cd1') { const n = +t[2]; SFX.tick(); $('#lights').hidden = false; $('#lights').classList.remove('go'); [...$('#lights').children].forEach((el, i) => el.classList.toggle('on', i < 4 - n)); const c = $('#count'); c.textContent = n; c.hidden = false; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      else if (t === 'go') { SFX.go(); $('#lights').classList.add('go'); const c = $('#count'); c.textContent = 'GO!'; c.hidden = false; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); const id = G.raceId; setTimeout(() => { if (G.raceId === id) { c.hidden = true; $('#lights').hidden = true; } }, 900); if (S.r[G.me].fs) { banner('Engine stalled!', 1500, '#ff8a7a', 'You boosted before GO.'); SFX.stall(); } }
      else if (t === 'false') { if (mine) toast('Too early! You will stall at GO.', 1600); }
      else if (t === 'perfect') { if (mine) { banner('Flying start!', 1000, '#7fe9f5'); SFX.turbo(); } }
      else if (t === 'chai') { if (mine) SFX.chai(); }
      else if (t === 'pick') { if (mine) { SFX.pick(); toast(ITN[e.a] + ': ' + ITD[e.a]); const r = S.r[G.me], C = SIM.course(S.seed); let bestC = null, bd = 1e9; for (const o of C.ob) { if (o.k !== SIM.OB.CRATE) continue; const q = Math.abs(o.d - r.d) + Math.abs(o.x - r.x); if (q < bd) { bd = q; bestC = o; } } if (bestC) G.took.add(bestC); } }
      else if (t === 'use') {
        const it = e.a & 7, tg = (e.a >> 3) - 1;
        if (mine) { SFX[ITI[it]](); if ((it === IT.HORN || it === IT.SMOKE) && tg < 0) toast('Nobody close enough ahead.'); else if (it === IT.HORN || it === IT.SMOKE) toast(ITN[it] + ' on ' + G.names[tg] + '!'); }
        else if (it === IT.HORN && tg === G.me) SFX.horn();
      }
      else if (t === 'horned') { if (mine) { banner('Honked!', 1300, '#ff8a7a', G.names[S.r[G.me].by] + ' blasted the horn at you.'); G.shake = 0.5; D.vib([40, 40, 40]); } }
      else if (t === 'smoked') { if (mine) { banner('Smoke!', 1300, '#d9d4e0', G.names[S.r[G.me].by] + ' puffed smoke at you.'); SFX.smoke(); } }
      else if (t === 'oil') { if (mine) { banner('Oil slick!', 1300, '#ff8a7a', 'Left by ' + G.names[S.r[G.me].by] + '.'); SFX.crash(); G.shake = 0.7; D.vib(120); } }
      else if (t === 'spin') {
        VW.sparkAt(S, e.i, 14, 0xffd35a);
        if (mine) { const k = e.a & 15, on = e.a & 16; if (k === SIM.TK.COW) SFX.moo(); SFX.crash(); G.shake = 0.9; G.redFlash = 0.5; D.vib([80, 40, 140]);
          banner(on ? 'Head-on!' : k === SIM.TK.COW ? 'Moo!' : 'Crash!', 1400, '#ff8a7a', on ? 'Half your boost is gone.' : k === SIM.TK.COW ? 'You hit a cow. It is fine. You are not.' : k === SIM.TK.BUS ? 'You hit a bus.' : k === SIM.TK.CART ? 'You hit a fruit cart.' : 'You hit a car.'); }
      }
      else if (t === 'bump') { VW.sparkAt(S, e.i, 6, 0xffd35a); if (mine) { SFX.bump(); G.shake = 0.4; toast('Bumped a scooter!'); D.vib(50); } }
      else if (t === 'jinx') { if (mine) { banner('Jinxed!', 1500, '#d9a8ff', 'Steering is reversed for 4 seconds.'); SFX.jinx(); D.vib([30, 30, 30, 30, 30]); } }
      else if (t === 'block') { VW.sparkAt(S, e.i, 12, 0xff9a1a); if (mine) { banner('Garland saved you!', 1100, '#ffb84a'); SFX.block(); } }
      else if (t === 'pot') { if (mine) { toast('Pothole!'); SFX.pot(); G.shake = 0.45; D.vib(60); } }
      else if (t === 'puddle') { if (mine) { toast('Puddle! Slippery.'); SFX.splash(); } }
      else if (t === 'breaker') { if (mine) { banner('Speed breaker!', 1100, '#ffd35a', 'Brake before the next one.'); SFX.pot(); G.shake = 0.6; D.vib(90); } }
      else if (t === 'challan') { if (mine) { banner('Challan!', 1700, '#ff8a7a', 'You jumped a red light. Slow for 3.5 seconds.'); SFX.challan(); } }
      else if (t === 'wall') { VW.sparkAt(S, e.i, 8, 0xffd35a, S.r[e.i].x < 0 ? -0.7 : 0.7); if (mine) { toast('Hit the wall!'); SFX.bump(); G.shake = 0.4; } }
      else if (t === 'scrape') { VW.sparkAt(S, e.i, 3, 0xffd35a, S.r[e.i].x < 0 ? -0.7 : 0.7); if (mine) SFX.scrape(); }
      else if (t === 'near') { if (mine) { SFX.near(); toast(e.a ? 'Daredevil! +1 boost' : 'Close shave! +boost', 700); } }
      else if (t === 'fin') { if (mine) { SFX.fin(); banner('Finished ' + ord(e.a) + '!', 2200, e.a <= 3 ? '' : '#fff3d6', G.mode === 'online' && !S.r[1 - G.me].fin ? `Waiting for ${them()} to finish…` : ''); } else if (G.mode === 'online' && e.i < 2) toast(them() + ' has finished!', 1600); }
    }
  }

  function raceOver() {
    const S = G.S; G.ended = true; engine(0, 0, false);
    const me = S.r[G.me], order = [...S.r.keys()].sort((a, b) => S.r[a].pl - S.r[b].pl), first = S.r[order[0]];
    const tb = $('#resT tbody'); tb.textContent = '';
    for (const i of order) {
      const r = S.r[i], tr = document.createElement('tr'); if (i === G.me) tr.className = 'me'; else if (G.mode === 'online' && i < 2) tr.className = 'fr';
      const a = document.createElement('td'), b = document.createElement('td'), c = document.createElement('td');
      if (r.pl <= 3) { const m = document.createElement('span'); m.className = 'medal m' + r.pl; m.textContent = r.pl; a.appendChild(m); } else a.textContent = r.pl;
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = hexc(i); b.appendChild(dot); b.appendChild(document.createTextNode(G.names[i] + (i === G.me ? ' (you)' : '')));
      c.textContent = r.fin && r.fin <= S.ot ? fmt(r.fin) : Math.max(1, Math.round((SIM.course(S.seed).L - r.d) / U)) + ' m to go';
      tr.append(a, b, c); tb.appendChild(tr);
    }
    let head, line = '', won;
    const done = me.fin && me.fin <= S.ot;
    if (G.mode === 'online') {
      won = S.win === G.me; G.w[S.win]++; G.races++;
      const mw = G.w[G.me], tw = G.w[1 - G.me], over = mw >= 2 || tw >= 2, tn = them();
      head = over ? (mw > tw ? 'You win the match!' : `${tn} wins the match`) : won ? 'You beat ' + tn + '!' : tn + ' beat you';
      $('#ovHead').textContent = head;
      const p = $('#ovLine'); p.textContent = `You came ${ord(me.pl)}, ${tn} came ${ord(S.r[1 - G.me].pl)}.  Match: you `;
      const sc = (n, col) => { const s = document.createElement('span'); s.className = 'score'; s.style.color = col; for (let i = 0; i < 2; i++) { const d = document.createElement('i'); if (i < n) d.className = 'on'; s.appendChild(d); } return s; };
      p.appendChild(sc(mw, hexc(G.me))); p.appendChild(document.createTextNode('  ' + tn + ' ')); p.appendChild(sc(tw, hexc(1 - G.me)));
      $('#ovBest').textContent = done ? 'Your time: ' + fmt(me.fin) : '';
      let rl = '';
      if (over) { if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, mw > tw); rl = `Your matches against ${tn}: ${r.w} won, ${r.l} lost.`; } G.matchOver = true; }
      $('#ovRec').textContent = rl;
      $('#ovAgain').textContent = over ? 'New match' : 'Next race';
      if (over ? mw > tw : won) SFX.win(); else SFX.lose();
    } else {
      won = me.pl === 1;
      $('#ovHead').textContent = me.pl === 1 ? 'You won the race!' : me.pl <= 3 ? 'On the podium: ' + ord(me.pl) : 'You came ' + ord(me.pl);
      $('#ovLine').textContent = done ? 'Your time: ' + fmt(me.fin) + (me.pl > 1 && first.fin ? '.  Winner: ' + fmt(first.fin) + '.' : '') : '';
      const k = 'lv' + S.lv, was = best[k]; let bl = '';
      if (done) { if (!was || me.fin < was) { best[k] = me.fin; D.ls.set('ggp-best', best); bl = was ? `New best time against ${LVN[S.lv]} drivers! (was ${fmt(was)})` : `Your first time against ${LVN[S.lv]} drivers.`; } else bl = `Your best against ${LVN[S.lv]} drivers: ${fmt(was)}.`; }
      $('#ovBest').textContent = bl;
      const r = rec.solo(k, won); $('#ovRec').textContent = `Against ${LVN[S.lv]} drivers: ${r.w} won of ${r.w + r.l} races.`;
      $('#ovAgain').textContent = 'Race again';
      if (me.pl <= 3) SFX.win(); else SFX.lose();
    }
    $('#ovAgain').disabled = false; $('#ovWait').hidden = true; $('#ovWait').textContent = 'Waiting for your friend…';
    show('over');
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(+b.dataset.lv); });
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for your friend…'; $('#ovWait').hidden = false; N.ready(); } else if (G.mode) startSolo(G.S.lv); };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'gully-gp-v1', proto: 1, game: 'Gully Grand Prix', invite: 'Race me across Mirchipur in Gully Grand Prix!',
    makeStart: () => { if (G.matchOver) { G.w = [0, 0]; G.races = 0; G.matchOver = false; } return { lv: G.onLv, w0: G.w[0], w1: G.w[1], n: G.races }; },
    onPeer(side) { G.w = [0, 0]; G.races = 0; G.matchOver = false; $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onLvs').style.display = side === 0 ? '' : 'none'; $('#lvNote').textContent = side === 0 ? 'The other six drivers' : 'Your friend picks the other drivers'; lobbyNote(); },
    onMsg(m) {
      if (m.t === 'them' || m.t === 'ready') lobbyNote();
      if (m.t === 'ready' && scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = them() + ' is ready for the next race.'; $('#ovWait').hidden = false; }
    },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; if (G.mode === 'online') { G.mode = ''; G.S = null; engine(0, 0, false); show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      const lv = [0, 1, 2].includes(m.lv) ? m.lv : 1; G.me = N.side;
      const ok = n => Number.isInteger(n) && n >= 0 && n < 2;
      if (ok(m.w0) && ok(m.w1)) { G.w = [m.w0, m.w1]; G.races = Number.isInteger(m.n) && m.n >= 0 && m.n < 9 ? m.n : m.w0 + m.w1; G.matchOver = false; }
      startRace('online', SIM.newRace(m.seed, { humans: 2, lv }));
      return { state: G.S, step: SIM.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your matches against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };
  function lvButtons() { const el = $('#onLvs'); el.innerHTML = LVN.map((n, i) => `<button class="b sm ${G.onLv === i ? '' : 'alt'}" data-d="${i}">${n}</button>`).join(''); el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { SFX.ui(); G.onLv = +b.dataset.d; lvButtons(); }); }
  lvButtons();

  /* ---------- menus ---------- */
  $('#goSolo').onclick = () => {
    SFX.ui(); const parts = [];
    for (let i = 0; i < 3; i++) { const r = rec.r.solo['lv' + i], b = best['lv' + i]; if (r && (r.w || r.l)) parts.push(`${LVN[i]}: ${r.w} won of ${r.w + r.l}${b ? ', best ' + fmt(b) : ''}`); }
    $('#soloRec').textContent = parts.join(' · '); show('cpuSet');
  };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); $('#onReady').hidden = !N.peer; lobbyNote(); };
  let howFrom = 'home';
  $('#goHow').onclick = () => { SFX.ui(); howFrom = 'home'; show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show(howFrom); };

  /* ---------- the loop ---------- */
  const cv = $('#cv'); VW.init(cv);
  addEventListener('resize', () => VW.resize()); if (window.visualViewport) window.visualViewport.addEventListener('resize', () => VW.resize());
  const orient = () => { $('#turn').hidden = !(coarse && innerHeight > innerWidth); }; addEventListener('resize', orient); orient();
  function tick() {
    if (!G.mode) { const d = G.demo; if (d) { SIM.step(d, [0, 0]); if (d.ph === 'over' && d.pt > 150) newDemo(); } return; }
    if (G.mode === 'online') { if (N.eng) { const S = N.tick(G.auto ? autoInput() : myInput()); if (S) G.S = S; } }
    else if (G.S && !G.paused) { SIM.step(G.S, [G.auto ? autoInput() : myInput(), 0]); onEvents(G.S.ev); }
    const S = G.S; if (!S) return;
    if (S.ph === 'over' && S.pt >= 110 && !G.ended) raceOver();   // well past any rollback, so the result is final
  }
  let last = performance.now(), hudKey = '', slow = 0, frames = 0, ftSum = 0;
  const meterEls = [...document.querySelectorAll('#meter i b')], stripEls = () => $('#strip').querySelectorAll('i');
  function render(now, frac) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frames++; ftSum += dt; if (frames === 240) { if (ftSum / frames > 1 / 28 && ++slow === 1) VW.lowQuality(); G.ft = ftSum / frames; frames = 0; ftSum = 0; }
    if (!G.mode || !G.S) { if (G.demo) VW.frame(G.demo, { me: 3, frac, dt }); return; }
    const S = G.S, me = S.r[G.me], C = SIM.course(S.seed);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 1.6);
    VW.frame(S, { me: G.me, frac: G.paused ? 0 : frac, dt, shake: G.shake, took: G.took, frozen: G.paused });
    engine(me.v, me.bn, scr === null && S.ph !== 'ready' && !G.ended && !G.paused);
    // HUD
    const pl = SIM.place(S, G.me), bo = me.bo, sg = SIM.signal(C, S.t), ds = C.sig.d - me.d, sigOn = ds > 0 && ds < 130 * U && S.ph === 'race';
    const key = [pl, Math.floor(S.t / 6), bo >> 2, me.it, me.jx > 0, me.ch > 0, me.sh > 0, me.mg > 0, me.sm > 0, me.ws, me.sp, me.tb > 0, sigOn ? sg : -1, me.v >> 3, me.st > 0 ? me.sk : 0, SIM.zoneAt(C, me.d)].join('|');
    if (key !== hudKey) {
      hudKey = key;
      $('#pos').innerHTML = ord(pl).replace(/(\d+)(\w+)/, '$1<small>$2 / ' + NR + '</small>');
      $('#time').textContent = fmt(me.fin && me.fin <= (S.ot || 1e9) ? me.fin : S.t);
      $('#kmh').firstChild.nodeValue = SIM.kmh(me.v);
      meterEls.forEach((el, i) => { el.style.width = Math.max(0, Math.min(100, (bo - i * SIM.BSEG) / SIM.BSEG * 100)) + '%'; });
      $('#speed').classList.toggle('full', bo >= SIM.BMAX);
      $('#bBoost').classList.toggle('empty', bo <= 0 && me.tb <= 0);
      const ib = $('#bItem'); if ((ib.dataset.it | 0) !== me.it) { ib.dataset.it = me.it; ib.classList.toggle('has', !!me.it); ib.innerHTML = me.it ? ico(ITI[me.it]) : '<span>Item</span>'; ib.setAttribute('aria-label', me.it ? 'Use ' + ITN[me.it] : 'No item'); }
      const chips = [];
      if (me.jx > 0) chips.push(['jx', 'jinx', 'Reversed ' + (me.jx / 60).toFixed(1) + 's']);
      if (me.ch > 0) chips.push(['bad', 'sig', 'Challan ' + (me.ch / 60).toFixed(1) + 's']);
      if (me.st > 0 && me.sk === SIM.SK.HORN) chips.push(['bad', 'horn', 'Stunned']);
      if (me.sm > 0) chips.push(['bad', 'smoke', 'Smoke']);
      if (me.sh > 0) chips.push(['', 'shield', 'Garland ' + Math.ceil(me.sh / 60) + 's']);
      if (me.mg > 0) chips.push(['', 'magnet', 'Magnet ' + Math.ceil(me.mg / 60) + 's']);
      if (me.tb > 0) chips.push(['', 'turbo', 'Turbo']);
      if (me.ws) chips.push(['', 'wrong', 'Wrong side: boost filling']);
      else if (me.sp) chips.push(['', 'slip', 'Slipstream']);
      $('#chips').innerHTML = chips.map(c => `<div class="chip ${c[0]}">${ico(c[1])}${c[2]}</div>`).join('');
      document.body.classList.toggle('flip', me.jx > 0);
      const sEl = $('#sig'); sEl.hidden = !sigOn; if (sigOn) { sEl.className = sg === 2 ? 'r' : sg === 1 ? 'a' : ''; sEl.lastChild.textContent = (sg === 2 ? 'Red light: stop at the line' : sg === 1 ? 'Amber' : 'Green') + ' · ' + Math.round(ds / U) + ' m'; }
      const zn = SIM.ZN[SIM.zoneAt(C, me.d)]; if ($('#zone').textContent !== zn) $('#zone').textContent = zn;
      const els = stripEls(); for (let i = 0; i < NR; i++) els[i].style.left = Math.min(97, 1 + S.r[i].d / C.L * 96) + '%';
    }
    $('#streaks').style.opacity = me.bn ? (me.tb > 0 ? 0.9 : 0.6) : 0;
    $('#smoke').style.opacity = me.sm > 0 ? Math.min(1, me.sm / 30) : 0;
    if (G.redFlash > 0) G.redFlash = Math.max(0, G.redFlash - dt);
    const tint = $('#tint'); tint.classList.toggle('red', G.redFlash > 0 || me.ch > 0); tint.style.opacity = G.redFlash > 0 ? G.redFlash * 1.6 : me.jx > 0 ? 0.8 : me.ch > 0 ? 0.5 : 0;
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    const nl = G.mode === 'online' ? N.netLine() : ''; if ($('#net').textContent !== nl) $('#net').textContent = nl;
  }
  window.__ggp = { G, SIM, VW, IN, get scr() { return scr; }, get N() { return N; }, myInput, pressItem, startSolo, setAuto(on, lv) { G.auto = !!on; G.autoLv = lv; G.amem = {}; } };
  setSound(Snd.on);
  newDemo();
  D.loop(tick, render);
  window.Look.icons();
  if (D.ls.get('ggp-tilt', false)) tiltLabel('');
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
