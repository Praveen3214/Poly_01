/* Gully Grand Prix: controls, the HUD, menus, the solo race and the two-phone race
   (rollback via ../common/duel.js; the rules live in sim.js, the drawing in view.js). */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.GGP, VW = window.GGPV, { $, Snd } = D, U = SIM.U, IT = SIM.IT, NR = SIM.NR;
  const LVN = SIM.LVN, CPUN = ['Bablu', 'Chameli', 'Pappu', 'Rani', 'Guddu', 'Munni', 'Tinku', 'Lallan'];
  Snd.init('ggp-sound');
  const rec = D.records('ggp-rec');
  const best = D.ls.get('ggp-best', {}) || {};
  const MU = window.GGPM, TT = window.GGPT, CN = SIM.CN, NK = SIM.NK, NEAR = window.GGPNear;
  /* a course made from a real map has its own number; its times, stars and ghost are kept under 'n' + that number */
  const ckey = C => C.cc ? 'n' + C.cc : 'k' + C.kind, cname = C => C.sp ? C.sp.nm : CN[C.kind];
  const obj = k => { const v = D.ls.get(k, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const stars = obj('ggp-stars'), board = obj('ggp-board'), ghosts = obj('ggp-ghost'), daily = obj('ggp-daily');
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const dailySeed = day => { let h = Math.imul(day, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return SIM.seedFor(day % NK, h); };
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
  const ITS = ['', 'Horn', 'Turbo', 'Garland', 'Oil', 'Smoke', 'Magnet'];
  const ITD = ['', 'stuns the auto ahead of you', 'a burst of top speed', 'blocks the next hit', 'drop it behind you', 'blinds the auto ahead', 'pulls in chai and crates'];
  $('#howG').innerHTML = [
    ['h', 'The race'],
    ['flag', `<b>One dash across town.</b> Your auto drives itself forward. ${coarse ? 'Steer with the arrows: a tap is a nudge, holding turns harder. You can switch to a slide pad or tilt in Controls and graphics.' : 'Steer with the arrow keys or A and D: a tap is a nudge, holding turns harder. Down or S brakes, Space boosts, Shift or Enter uses your item.'}`],
    ['brk', '<b>Brake</b> slows you and lets you turn in tighter.'],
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
    lose() { [392, 349, 294, 262].forEach((f, i) => Snd.tone(f, i * 0.16, 0.3, 'sawtooth', 0.07)); },
    crowd() { Snd.noise(0, 2.4, 0.16, 1100, 'bandpass'); Snd.noise(0.15, 2.0, 0.1, 2400, 'bandpass'); for (let i = 0; i < 6; i++) Snd.tone(600 + ((i * 137) % 400), i * 0.12, 0.3, 'triangle', 0.035, 1000 + i * 60); },
    bell() { Snd.tone(1568, 0, 0.3, 'sine', 0.1); Snd.tone(2093, 0.02, 0.4, 'sine', 0.06); },
    star() { [988, 1319, 1760].forEach((f, i) => Snd.tone(f, i * 0.12, 0.3, 'sine', 0.1)); },
    beep() { Snd.tone(700, 0, 0.1, 'square', 0.07); Snd.tone(700, 0.16, 0.1, 'square', 0.07); }
  };
  // the engine: a putt-putt that rises with speed
  /* the engine: two voices through a filter, a put-put that slows as you speed up, and a whine while boosting */
  const ENG = { o: null, o2: null, g: null, f: null, l: null, lg: null, w: null, wg: null };
  function engine(v, boost, on) {
    const c = Snd.ctx; if (!c || !Snd.on) { if (ENG.g) { ENG.g.gain.value = 0; ENG.lg.gain.value = 0; ENG.wg.gain.value = 0; } return; }
    if (!ENG.o) {
      const osc = t => { const o = c.createOscillator(); o.type = t; return o; };
      ENG.o = osc('sawtooth'); ENG.o2 = osc('square'); ENG.f = c.createBiquadFilter(); ENG.f.type = 'lowpass'; ENG.g = c.createGain(); ENG.g.gain.value = 0;
      ENG.o.connect(ENG.f); ENG.o2.connect(ENG.f); ENG.f.connect(ENG.g); ENG.g.connect(Snd.bus);
      ENG.l = osc('sawtooth'); ENG.lg = c.createGain(); ENG.lg.gain.value = 0; ENG.l.connect(ENG.lg); ENG.lg.connect(ENG.g.gain);
      ENG.w = osc('triangle'); ENG.wg = c.createGain(); ENG.wg.gain.value = 0; ENG.w.connect(ENG.wg); ENG.wg.connect(Snd.bus);
      for (const o of [ENG.o, ENG.o2, ENG.l, ENG.w]) o.start();
    }
    const t = c.currentTime, k = Math.min(1.3, v / SIM.TOP), f = 48 + k * 78 + (boost ? 26 : 0);
    ENG.o.frequency.setTargetAtTime(f, t, 0.05); ENG.o2.frequency.setTargetAtTime(f / 2 + 1.5, t, 0.05); ENG.f.frequency.setTargetAtTime(300 + k * 900 + (boost ? 700 : 0), t, 0.05);
    ENG.g.gain.setTargetAtTime(on ? 0.035 + k * 0.03 : 0, t, 0.08);
    ENG.l.frequency.setTargetAtTime(8 + k * 24, t, 0.06); ENG.lg.gain.setTargetAtTime(on ? 0.024 - Math.min(1, k) * 0.012 : 0, t, 0.08);
    ENG.w.frequency.setTargetAtTime(f * 6, t, 0.12); ENG.wg.gain.setTargetAtTime(on && boost ? 0.014 : 0, t, 0.1);
  }
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); if (!on) engine(0, 0, false); }
  function setMusic(on) { MU.set(on); $('#music').innerHTML = window.Look.icon(on ? 'sound' : 'mute') + 'Music: ' + (on ? 'on' : 'off'); }
  const tune = () => MU.play(G.mode && G.S && !G.ended ? 'race' : 'menu');
  addEventListener('pointerdown', () => { Snd.audio(); MU.kick(); }, { once: true });
  let coachT = 0;
  function coach(html, ms = 3600) { const b = $('#coach'); b.innerHTML = html; b.classList.add('on'); clearTimeout(coachT); coachT = setTimeout(() => b.classList.remove('on'), ms); G.coachUntil = performance.now() + ms + 500; }
  let bannerT = 0, toastT = 0;
  function banner(t, ms = 1500, color, sub) { const b = $('#banner'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); } b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  function toast(t, ms = 1100) { const b = $('#toast'); b.textContent = t; b.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, onLv: 1, paused: false, ended: false, shake: 0, took: new Set(), w: [0, 0], races: 0, demo: null, auto: false, amem: {}, names: [], raceId: 0, finShown: false, redFlash: 0 };
  const SCREENS = ['home', 'how', 'cpuSet', 'board', 'online', 'opts', 'steer', 'pause', 'over', 'near'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); if (id !== null) resetInput(); if (id === 'home') awake(false); TT.show(id === 'home'); tune(); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Your friend') : 'the computer';
  const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  const fmt = t => { const cs = Math.round(t * 100 / 60), s = Math.floor(cs / 100); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' + String(cs % 100).padStart(2, '0'); };
  const ord = n => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  const hexc = i => '#' + VW.RC[i][0].toString(16).padStart(6, '0');

  /* ---------- controls ---------- */
  /* settings: how to steer (buttons, slide pad, tilt), how sharp, which hand, graphics */
  const SET = Object.assign({ ctl: 'btn', sens: 1, left: false, gfx: 'auto' }, D.ls.get('ggp-set', null) || (D.ls.get('ggp-tilt', false) ? { ctl: 'tilt' } : {}));
  if (!['btn', 'pad', 'tilt'].includes(SET.ctl)) SET.ctl = 'btn'; if (![0, 1, 2].includes(SET.sens)) SET.sens = 1; if (!['auto', 'high', 'low'].includes(SET.gfx)) SET.gfx = 'auto'; SET.left = !!SET.left;
  const saveSet = () => D.ls.set('ggp-set', SET);
  const RAMP = [2.4, 4.2, 8], PADR = [86, 62, 44], TILTR = [24, 17, 12];   // lock per second on buttons, pixels and degrees to full lock
  const IN = { l: 0, r: 0, brake: 0, boost: 0, keys: new Set(), seq: 0, dig: 0, was: 0, pad: 0, padOn: false, padId: -1, padX: 0, tilt: 0, tiltRaw: 0, tiltOk: false, tiltBase: null, tiltSeen: 0, tiltLost: false, a: 0 };
  function resetInput() { IN.l = IN.r = IN.brake = IN.boost = 0; IN.dig = IN.was = IN.pad = IN.a = 0; IN.padOn = false; IN.padId = -1; IN.keys.clear(); document.querySelectorAll('.pad.on').forEach(b => b.classList.remove('on')); $('#slide').classList.remove('on'); knob(0); }
  function knob(a) { const w = $('#track').clientWidth || 214; $('#knob').style.transform = `translateX(${(a * (w / 2 - 34)).toFixed(1)}px)`; }
  function pressItem() { const S = G.S; if (!S || scr !== null) return; const r = S.r[G.me]; if (r.it && r.sq === IN.seq) { IN.seq = IN.seq % 3 + 1; if (coarse) D.vib(12); } }
  /* steering, once a tick: a number from -1 to 1, then one of seven levels.
     Buttons and keys ramp up while held (a tap is a nudge) and centre themselves; the slide pad and tilt are direct. */
  function steerNow() {
    const k = IN.keys, L = IN.l || k.has('ArrowLeft') || k.has('KeyA'), R = IN.r || k.has('ArrowRight') || k.has('KeyD'), want = L && !R ? -1 : R && !L ? 1 : 0;
    if (want) { if (IN.dig * want <= 0) IN.dig = want * 0.34; IN.dig = want * Math.min(1, Math.abs(IN.dig) + RAMP[SET.sens] / 60); }
    else IN.dig = Math.abs(IN.dig) < 0.2 ? 0 : IN.dig - Math.sign(IN.dig) * 0.2;
    let a = IN.dig;
    if (SET.ctl === 'tilt' && IN.tiltOk) {
      IN.tilt += (IN.tiltRaw - IN.tilt) * 0.38; if (Math.abs(IN.tilt) < 0.004) IN.tilt = 0;   // a little smoothing so a shaky hand does not shake the auto
      if (scr === null && G.S && G.S.ph !== 'over') { const quiet = performance.now() - IN.tiltSeen > 2000; if (quiet !== IN.tiltLost) tiltLost(quiet); }
    }
    if (!want) { if (IN.padOn) a = IN.pad; else if (SET.ctl === 'tilt' && IN.tiltOk && !IN.tiltLost) a = IN.tilt; }
    IN.a = a;
    if (SET.ctl !== 'btn' && scr === null) { knob(a); if (SET.ctl === 'tilt') $('#wheel').style.transform = `rotate(${(a * 75).toFixed(1)}deg)`; }
    const m = Math.abs(a); return (a < 0 ? -1 : 1) * (m < 0.12 ? 0 : m < 0.5 ? 1 : m < 0.84 ? 2 : 3);
  }
  function myInput() {
    const k = IN.keys;
    return SIM.enc(steerNow(), IN.brake || k.has('ArrowDown') || k.has('KeyS'), IN.boost || k.has('Space') || k.has('ArrowUp') || k.has('KeyW'), IN.seq);
  }
  function autoInput() {   // the test hook: the computer's own driving logic decides for my auto
    const S = G.S, m = SIM.think(S, G.me, G.autoLv == null ? 2 : G.autoLv, G.amem);
    if (m & 128) pressItem();
    return (m & 31) | (IN.seq << 5);
  }
  const hold = (id, key) => { const el = $(id); const dn = e => { e.preventDefault(); Snd.audio(); IN[key] = 1; el.classList.add('on'); if (coarse) D.vib(8); try { el.setPointerCapture(e.pointerId); } catch (x) {} }, up = () => { IN[key] = 0; el.classList.remove('on'); }; el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up); };
  hold('#bL', 'l'); hold('#bR', 'r'); hold('#bBrake', 'brake'); hold('#bBoost', 'boost');
  $('#bItem').addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); pressItem(); });
  // the slide pad: put a thumb down anywhere on the steering half and slide it left or right
  { const el = $('#slide');
    const mv = e => { if (e.pointerId !== IN.padId) return; const a = (e.clientX - IN.padX) / PADR[SET.sens]; IN.pad = a < -1 ? -1 : a > 1 ? 1 : a; if (a > 1) IN.padX = e.clientX - PADR[SET.sens]; else if (a < -1) IN.padX = e.clientX + PADR[SET.sens]; };
    const up = e => { if (e.pointerId !== IN.padId) return; IN.padOn = false; IN.padId = -1; IN.pad = 0; el.classList.remove('on'); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); if (IN.padOn) return; IN.padOn = true; IN.padId = e.pointerId; IN.padX = e.clientX; IN.pad = 0; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  // nothing on the race screen should scroll, zoom, select or open a menu
  for (const ev of ['contextmenu', 'gesturestart', 'gesturechange', 'dblclick', 'selectstart']) $('#hud').addEventListener(ev, e => e.preventDefault());
  $('#hud').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  $('#cv').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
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
  // tilt steering: the angle the phone is held at when the race starts is "straight"
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return; IN.tiltSeen = performance.now(); IN.tiltOk = true;
    const ang = ((screen.orientation && screen.orientation.angle != null ? screen.orientation.angle : window.orientation) || 0), R = Math.PI / 180;
    // how far the right-hand edge of the screen dips below level, in degrees: the same reading whether the phone lies flat or stands up
    const sx = Math.cos(e.beta * R) * Math.sin(e.gamma * R), sy = Math.sin(e.beta * R);
    const dip = ang === 90 ? sy : ang === 270 || ang === -90 ? -sy : ang === 180 ? -sx : sx;
    let a = Math.asin(Math.max(-1, Math.min(1, dip))) / R;
    if (IN.tiltBase == null || IN.tiltAng !== ang) { IN.tiltBase = Math.abs(a) < 35 ? a : 0; IN.tiltAng = ang; }
    a -= IN.tiltBase; const m = Math.abs(a), v = m < 2.5 ? 0 : Math.min(1, (m - 2.5) / (TILTR[SET.sens] - 2.5));
    IN.tiltRaw = a < 0 ? -v : v;
  }
  // the sensor went quiet in a race (or came back): fall back to the arrows so the player can still steer
  function tiltLost(lost) { IN.tiltLost = lost; document.body.classList.toggle('tilt-lost', lost); if (lost) { IN.tilt = IN.tiltRaw = 0; toast('The tilt sensor stopped answering. Use the arrows.', 2600); } else { IN.tiltBase = null; toast('Tilt is back.', 1200); } }
  const recentre = () => { IN.tiltBase = null; IN.tilt = IN.tiltRaw = 0; };
  /* keep the screen awake while racing, and try to hold the screen's turn; both are fine to be refused */
  let wake = null;
  async function awake(on) {
    try { if (on) { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } else if (wake) { const w = wake; wake = null; await w.release(); } } catch (e) { wake = null; }
    try { const so = screen.orientation; if (so && so.lock && document.fullscreenElement) { if (on) await so.lock(so.type); else so.unlock(); } } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && G.mode && !G.ended) awake(true); });
  function tiltOff() { IN.tiltOk = false; IN.tilt = IN.tiltRaw = 0; if (IN.tiltLost) { IN.tiltLost = false; document.body.classList.remove('tilt-lost'); } removeEventListener('deviceorientation', onTilt); }
  /* turn tilt on: resolves to '' when it works, or to the reason it cannot */
  async function tiltOn() {
    const DO = window.DeviceOrientationEvent;
    if (!DO || !window.isSecureContext) return 'This phone or browser has no tilt sensor to use.';
    // an iPhone asks the player first. Whatever the answer, listen: if the sensor speaks, tilt works.
    let refused = false;
    try { if (typeof DO.requestPermission === 'function') { const p = await DO.requestPermission(); if (p !== 'granted') refused = true; } } catch (e) { refused = true; }
    IN.tiltSeen = 0; IN.tiltBase = null; removeEventListener('deviceorientation', onTilt); addEventListener('deviceorientation', onTilt);
    await new Promise(r => setTimeout(r, refused ? 400 : 1500));
    if (!IN.tiltSeen) { tiltOff(); return refused ? 'Tilt was not allowed.' : 'No tilt sensor answered.'; }
    return '';
  }
  function applySet() {
    document.body.classList.toggle('lefty', SET.left);
    for (const c of ['btn', 'pad', 'tilt']) document.body.classList.toggle('ctl-' + c, SET.ctl === c);
    $('#trackNote').textContent = 'Slide to steer'; $('#recentre').hidden = SET.ctl !== 'tilt';
    VW.setQuality(SET.gfx);
  }
  const OPT = {
    oCtl: [['btn', 'Arrows'], ['pad', 'Slide pad'], ['tilt', 'Tilt']], oSens: [[0, 'Gentle'], [1, 'Normal'], [2, 'Sharp']],
    oHand: [[false, 'Right hand boosts'], [true, 'Left hand boosts']], oGfx: [['auto', 'Auto'], ['high', 'Best'], ['low', 'Fastest']]
  }, OKEY = { oCtl: 'ctl', oSens: 'sens', oHand: 'left', oGfx: 'gfx' };
  const ONOTE = { btn: 'Arrows: a tap nudges, holding turns harder.', pad: 'Slide pad: put a thumb down on the steering side and slide it left or right.', tilt: 'Tilt: hold the phone how you like, then lean it like a steering wheel. Where you hold it when the lights count down is straight ahead.' };
  function optButtons(note) {
    for (const id in OPT) {
      const el = $('#' + id); el.textContent = '';
      OPT[id].forEach(([v, label]) => { const b = document.createElement('button'); b.className = 'b sm ' + (SET[OKEY[id]] === v ? '' : 'alt'); b.textContent = label; b.setAttribute('aria-pressed', SET[OKEY[id]] === v); b.onclick = () => pick(id, v); el.appendChild(b); });
    }
    for (const [id, cur, fn] of [['oMus', MU.on, setMusic], ['oSnd', Snd.on, setSound]]) {
      const el = $('#' + id); el.textContent = '';
      for (const v of [true, false]) { const b = document.createElement('button'); b.className = 'b sm ' + (cur === v ? '' : 'alt'); b.textContent = v ? 'On' : 'Off'; b.setAttribute('aria-pressed', cur === v); b.onclick = () => { fn(v); SFX.ui(); optButtons(); }; el.appendChild(b); }
    }
    $('#optNote').textContent = note || ONOTE[SET.ctl] + (coarse ? '' : ' On a keyboard the arrow keys always steer.');
  }
  async function pick(id, v) {
    SFX.ui(); let note = '';
    if (id === 'oCtl' && v === 'tilt') { $('#optNote').textContent = 'Checking the tilt sensor…'; const why = await tiltOn(); if (why) { note = why + ' Steering stays as it was.'; v = SET.ctl === 'tilt' ? 'btn' : SET.ctl; } }
    else if (id === 'oCtl') tiltOff();
    SET[OKEY[id]] = v; saveSet(); applySet(); optButtons(note);
  }
  let optFrom = 'home';
  const openOpts = from => { SFX.ui(); optFrom = from; optButtons(); show('opts'); };
  $('#goOpts').onclick = () => openOpts('home'); $('#goOpts2').onclick = () => openOpts('pause');
  $('#optBack').onclick = () => { SFX.ui(); IN.tiltBase = null; show(optFrom); };
  $('#recentre').onclick = () => { SFX.ui(); recentre(); $('#pauseNote').textContent = 'Tilt re-centred: how you hold the phone now is straight ahead.'; };
  /* the first time on a phone: ask how to steer, before the first race */
  let steerNext = null;
  const steerAsked = () => !coarse || D.ls.get('ggp-steer-asked', false);
  function askSteer(next) {
    if (steerAsked()) return next();
    steerNext = next; $('#stNote').textContent = ''; $('#stTilt').hidden = !(window.DeviceOrientationEvent && window.isSecureContext); show('steer');
  }
  async function chose(v) {
    SFX.ui(); let why = '';
    if (v === 'tilt') { $('#stNote').textContent = 'Checking the tilt sensor…'; why = await tiltOn(); if (why) { $('#stNote').textContent = why + ' Pick the slide pad or the arrows.'; $('#stTilt').hidden = true; return; } } else tiltOff();
    SET.ctl = v; saveSet(); applySet(); D.ls.set('ggp-steer-asked', true);
    const n = steerNext; steerNext = null; if (n) n(); else show('home');
  }
  for (const [id, v] of [['stTilt', 'tilt'], ['stPad', 'pad'], ['stBtn', 'btn']]) $('#' + id).onclick = () => chose(v);

  /* ---------- races ---------- */
  function startRace(mode, S) {
    G.mode = mode; G.S = S; G.paused = false; G.ended = false; G.shake = 0; G.took = new Set(); G.amem = {}; G.raceId++; G.finShown = false; IN.seq = 0; recentre(); if (IN.tiltLost) tiltLost(false); IN.tiltSeen = performance.now(); awake(true); resetInput();
    G.names = [];
    { const C0 = SIM.courseOf(S), gh = mode === 'solo' ? ghosts[ckey(C0)] : null; G.rec = []; G.t0 = -1; G.ghost = gh && Array.isArray(gh.p) && gh.p.length > 20 ? gh : null; $('#ghostTag').hidden = !G.ghost;
      G.coach = mode === 'solo' && !G.auto && !D.ls.get('ggp-coached', false) ? {} : null; G.coachUntil = 0; $('#coach').classList.remove('on'); }
    for (let i = 0; i < NR; i++) G.names.push(i < S.hm ? (i === G.me ? (D.prof.name || 'You') : them()) : CPUN[i]);
    for (let i = 0; i < NR; i++) VW.tagFor(i, mode === 'online' && i < 2 && i !== G.me ? G.names[i] : '', '#7fe9f5');
    $('#strip').innerHTML = '<b></b>' + Array.from({ length: NR }, (_, i) => `<i style="background:${hexc(i)}"${i === G.me ? ' class="me"' : mode === 'online' && i < 2 ? ' class="fr"' : ''}></i>`).join('');
    const C = SIM.courseOf(S), u = document.createElement('u'); u.style.left = (C.sig.d / C.L * 96 + 1) + '%'; $('#strip').appendChild(u);
    hudKey = ''; $('#count').hidden = true; $('#lights').hidden = true; $('#banner').classList.remove('on'); $('#toast').classList.remove('on');
    show(null);
    banner(cname(C), 1100, '#fff3d6', mode === 'online' ? `You against ${them()}. Race ${G.races + 1}.` : G.daily ? `Daily dash. ${LVN[S.lv]} drivers.` : `${LVN[S.lv]} drivers. Do not boost before GO.`);
    tune();
  }
  function startSolo(lv, seed, isDaily) { G.me = 0; G.lv = lv; G.daily = !!isDaily; startRace('solo', SIM.newRace(seed || SIM.seedFor(G.ck, newSeed()), { humans: 1, lv })); }
  const startDaily = () => startSolo(1, dailySeed(today()), true);
  function newDemo() { G.demo = SIM.newRace(newSeed(), { humans: 0 }); for (let i = 0; i < NR; i++) VW.tagFor(i, ''); }
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; engine(0, 0, false); newDemo(); dailyNote(); show('home'); }
  function openMenu() {
    SFX.ui(); if (G.mode === 'solo') G.paused = true;
    $('#pauseHead').textContent = G.mode === 'online' ? 'Menu' : 'Paused';
    $('#pauseNote').textContent = G.mode === 'online' ? 'The race keeps going while this menu is open.' : '';
    show('pause');
  }
  $('#menuBtn').onclick = openMenu;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; recentre(); show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#music').onclick = () => { setMusic(!MU.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };

  function onEvents(evs) {
    const S = G.S; if (!S || !G.mode) return;
    for (const e of evs) {
      const mine = e.i === G.me, t = e.t;
      if (t === 'cd3' || t === 'cd2' || t === 'cd1') { const n = +t[2]; if (n === 1) recentre(); SFX.tick(); $('#lights').hidden = false; $('#lights').classList.remove('go'); [...$('#lights').children].forEach((el, i) => el.classList.toggle('on', i < 4 - n)); const c = $('#count'); c.textContent = n; c.hidden = false; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      else if (t === 'go') { SFX.go(); $('#lights').classList.add('go'); const c = $('#count'); c.textContent = 'GO!'; c.hidden = false; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); const id = G.raceId; setTimeout(() => { if (G.raceId === id) { c.hidden = true; $('#lights').hidden = true; } }, 900); if (S.r[G.me].fs) { banner('Engine stalled!', 1500, '#ff8a7a', 'You boosted before GO.'); SFX.stall(); } }
      else if (t === 'false') { if (mine) toast('Too early! You will stall at GO.', 1600); }
      else if (t === 'perfect') { if (mine) { banner('Flying start!', 1000, '#7fe9f5'); SFX.turbo(); } }
      else if (t === 'chai') { VW.fx(S, e.i, 'chai', 4, 0, 0.9); if (mine) SFX.chai(); }
      else if (t === 'pick') { VW.fx(S, e.i, 'crate', 14, 0, 1.1); if (mine) { SFX.pick(); toast(ITN[e.a] + ': ' + ITD[e.a]); const r = S.r[G.me], C = SIM.courseOf(S); let bestC = null, bd = 1e9; for (const o of C.ob) { if (o.k !== SIM.OB.CRATE) continue; const q = Math.abs(o.d - r.d) + Math.abs(o.x - r.x); if (q < bd) { bd = q; bestC = o; } } if (bestC) G.took.add(bestC); } }
      else if (t === 'use') {
        const it = e.a & 7, tg = (e.a >> 3) - 1;
        if (it === IT.SMOKE) VW.fx(S, e.i, 'smoke', 10, 0, 1); else if (it === IT.SHIELD) VW.fx(S, e.i, 'garland', 14, 0, 1.2); else if (it === IT.MAGNET) VW.fx(S, e.i, 'gold', 10, 0, 1.2);
        if (mine) { SFX[ITI[it]](); if ((it === IT.HORN || it === IT.SMOKE) && tg < 0) toast('Nobody close enough ahead.'); else if (it === IT.HORN || it === IT.SMOKE) toast(ITN[it] + ' on ' + G.names[tg] + '!'); }
        else if (it === IT.HORN && tg === G.me) SFX.horn();
      }
      else if (t === 'horned') { if (mine) { banner('Honked!', 1300, '#ff8a7a', G.names[S.r[G.me].by] + ' blasted the horn at you.'); G.shake = 0.5; D.vib([40, 40, 40]); } }
      else if (t === 'smoked') { if (mine) { banner('Smoke!', 1300, '#d9d4e0', G.names[S.r[G.me].by] + ' puffed smoke at you.'); SFX.smoke(); } }
      else if (t === 'oil') { if (mine) { banner('Oil slick!', 1300, '#ff8a7a', 'Left by ' + G.names[S.r[G.me].by] + '.'); SFX.crash(); G.shake = 0.7; D.vib(120); } }
      else if (t === 'spin') {
        VW.sparkAt(S, e.i, 14, 0xffd35a); VW.fx(S, e.i, 'squash', 1); VW.fx(S, e.i, 'dust', 8, 0, 0.3);
        if (mine) { const k = e.a & 15, on = e.a & 16; if (k === SIM.TK.COW) SFX.moo(); SFX.crash(); G.shake = 0.9; G.redFlash = 0.5; D.vib([80, 40, 140]);
          banner(on ? 'Head-on!' : k === SIM.TK.COW ? 'Moo!' : 'Crash!', 1400, '#ff8a7a', on ? 'Half your boost is gone.' : k === SIM.TK.COW ? 'You hit a cow. It is fine. You are not.' : k === SIM.TK.BUS ? 'You hit a bus.' : k === SIM.TK.CART ? 'You hit a fruit cart.' : 'You hit a car.'); }
      }
      else if (t === 'bump') { VW.sparkAt(S, e.i, 6, 0xffd35a); VW.fx(S, e.i, 'squash', 0.7); if (mine) { SFX.bump(); G.shake = 0.4; toast('Bumped a scooter!'); D.vib(50); } }
      else if (t === 'jinx') { VW.fx(S, e.i, 'jinx', 16, 0, 1.2); if (mine) { banner('Jinxed!', 1500, '#d9a8ff', 'Steering is reversed for 4 seconds.'); SFX.jinx(); D.vib([30, 30, 30, 30, 30]); } }
      else if (t === 'block') { VW.sparkAt(S, e.i, 12, 0xff9a1a); if (mine) { banner('Garland saved you!', 1100, '#ffb84a'); SFX.block(); } }
      else if (t === 'pot') { VW.fx(S, e.i, 'hop', 0.6); VW.fx(S, e.i, 'dust', 6, 0, 0.2); if (mine) { toast('Pothole!'); SFX.pot(); G.shake = 0.45; D.vib(60); } }
      else if (t === 'puddle') { VW.fx(S, e.i, 'splash', 16, 0, 0.2); if (mine) { toast('Puddle! Slippery.'); SFX.splash(); } }
      else if (t === 'breaker') { VW.fx(S, e.i, 'hop', 1); if (mine) { banner('Speed breaker!', 1100, '#ffd35a', 'Brake before the next one.'); SFX.pot(); G.shake = 0.6; D.vib(90); } }
      else if (t === 'challan') { if (mine) { banner('Challan!', 1700, '#ff8a7a', 'You jumped a red light. Slow for 3.5 seconds.'); SFX.challan(); } }
      else if (t === 'wall') { VW.sparkAt(S, e.i, 8, 0xffd35a, S.r[e.i].x < 0 ? -0.7 : 0.7); VW.fx(S, e.i, 'dust', 5, S.r[e.i].x < 0 ? -0.7 : 0.7, 0.3); VW.fx(S, e.i, 'squash', 0.5); if (mine) { toast('Hit the wall!'); SFX.bump(); G.shake = 0.4; } }
      else if (t === 'scrape') { VW.sparkAt(S, e.i, 3, 0xffd35a, S.r[e.i].x < 0 ? -0.7 : 0.7); VW.fx(S, e.i, 'dust', 2, S.r[e.i].x < 0 ? -0.7 : 0.7, 0.2); if (mine) SFX.scrape(); }
      else if (t === 'near') { if (mine) { SFX.near(); toast(e.a ? 'Daredevil! +1 boost' : 'Close shave! +boost', 700); } }
      else if (t === 'fin') { if (mine) { SFX.fin(); SFX.crowd(); VW.confettiAt(S.r[e.i].d / U + 8); banner('Finished ' + ord(e.a) + '!', 2200, e.a <= 3 ? '' : '#fff3d6', G.mode === 'online' && !S.r[1 - G.me].fin ? `Waiting for ${them()} to finish…` : ''); } else if (G.mode === 'online' && e.i < 2) toast(them() + ' has finished!', 1600); }
    }
  }

  function raceOver() {
    const S = G.S; G.ended = true; awake(false); engine(0, 0, false); $('#ovStars').hidden = true; $('#coach').classList.remove('on');
    const me = S.r[G.me], order = [...S.r.keys()].sort((a, b) => S.r[a].pl - S.r[b].pl), first = S.r[order[0]];
    const tb = $('#resT tbody'); tb.textContent = '';
    for (const i of order) {
      const r = S.r[i], tr = document.createElement('tr'); if (i === G.me) tr.className = 'me'; else if (G.mode === 'online' && i < 2) tr.className = 'fr';
      const a = document.createElement('td'), b = document.createElement('td'), c = document.createElement('td');
      if (r.pl <= 3) { const m = document.createElement('span'); m.className = 'medal m' + r.pl; m.textContent = r.pl; a.appendChild(m); } else a.textContent = r.pl;
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = hexc(i); b.appendChild(dot); b.appendChild(document.createTextNode(G.names[i] + (i === G.me ? ' (you)' : '')));
      c.textContent = r.fin && r.fin <= S.ot ? fmt(r.fin) : Math.max(1, Math.round((SIM.courseOf(S).L - r.d) / U)) + ' m to go';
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
      const C = SIM.courseOf(S), kk = ckey(C), k = 'lv' + S.lv, bk = kk + k, was = best[bk]; let bl = '';
      if (done) { if (!was || me.fin < was) { best[bk] = me.fin; D.ls.set('ggp-best', best); bl = was ? `New best on ${cname(C)} against ${LVN[S.lv]} drivers! (was ${fmt(was)})` : `Your first time on ${cname(C)} against ${LVN[S.lv]} drivers.`; } else bl = `Your best here against ${LVN[S.lv]} drivers: ${fmt(was)}.`; }
      // stars: 3 for a win, 2 for the podium, 1 for finishing
      const st = done ? (me.pl === 1 ? 3 : me.pl <= 3 ? 2 : 1) : 0, sk = kk + 'l' + S.lv; if (st > (stars[sk] || 0)) { stars[sk] = st; D.ls.set('ggp-stars', stars); }
      { const el = $('#ovStars'); el.hidden = false; el.textContent = '★'.repeat(st); const off = document.createElement('i'); off.textContent = '★'.repeat(3 - st); el.appendChild(off); el.setAttribute('aria-label', st + ' of 3 stars'); if (st) SFX.star(); }
      if (done) {
        // this phone's ten best times on the course
        const arr = Array.isArray(board[kk]) ? board[kk] : [], ent = { n: D.prof.name || 'You', t: me.fin, lv: S.lv, d: today() }; arr.push(ent); arr.sort((a, b) => a.t - b.t); board[kk] = arr.slice(0, 10); D.ls.set('ggp-board', board);
        const rank = board[kk].indexOf(ent); if (rank >= 0) bl += ` Number ${rank + 1} on this phone's best times.`;
        // the ghost is the fastest run so far on the course
        if (!G.auto && G.rec.length > 20 && (!ghosts[kk] || !(ghosts[kk].t <= me.fin))) { ghosts[kk] = { t: me.fin, p: G.rec }; pruneNear(); try { D.ls.set('ggp-ghost', ghosts); } catch (e) {} bl += ' This run is your new ghost.'; }
        if (G.daily) { const day = today(); if (daily.day !== day || !(daily.t <= me.fin)) { daily.day = day; daily.t = me.fin; daily.pl = me.pl; D.ls.set('ggp-daily', daily); } bl += ` Today's best: ${fmt(daily.t)}.`; }
      }
      if (G.coach) D.ls.set('ggp-coached', true);
      $('#ovBest').textContent = bl;
      const r = rec.solo(k, won); $('#ovRec').textContent = `Against ${LVN[S.lv]} drivers: ${r.w} won of ${r.w + r.l} races.`;
      $('#ovAgain').textContent = 'Race again';
      if (me.pl <= 3) SFX.win(); else SFX.lose();
    }
    $('#ovAgain').disabled = false; $('#ovWait').hidden = true; $('#ovWait').textContent = 'Waiting for your friend…';
    show('over');
  }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(+b.dataset.lv); });
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for your friend…'; $('#ovWait').hidden = false; N.ready(); } else if (G.mode && G.S.cc) startNear(G.S.lv); else if (G.mode) startSolo(G.S.lv, G.daily ? G.S.seed : 0, G.daily); };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'gully-gp-v1', proto: 3, game: 'Gully Grand Prix', invite: 'Race me across Mirchipur in Gully Grand Prix!',
    makeStart: () => { if (G.matchOver) { G.w = [0, 0]; G.races = 0; G.matchOver = false; } const m = { lv: G.onLv, ck: G.onCk, w0: G.w[0], w1: G.w[1], n: G.races }; if (G.onCk === 3 && NR_.spec) { m.spec = NR_.spec; m.cc = SIM.hashCourse(NR_.spec); } else if (G.onCk === 3) m.ck = 0; return m; },
    onPeer(side) { G.w = [0, 0]; G.races = 0; G.matchOver = false; $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onLvs').style.display = side === 0 ? '' : 'none'; $('#lvNote').textContent = side === 0 ? 'The other six drivers' : 'Your friend picks the other drivers'; $('#onCks').style.display = side === 0 ? '' : 'none'; $('#ckNote').textContent = side === 0 ? 'The course' : 'Your friend picks the course'; lobbyNote(); },
    onMsg(m) {
      if (m.t === 'them' || m.t === 'ready') lobbyNote();
      if (m.t === 'ready' && scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = them() + ' is ready for the next race.'; $('#ovWait').hidden = false; }
    },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; if (G.mode === 'online') { G.mode = ''; G.S = null; engine(0, 0, false); show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      const lv = [0, 1, 2].includes(m.lv) ? m.lv : 1; G.me = N.side;
      const ok = n => Number.isInteger(n) && n >= 0 && n < 2;
      if (ok(m.w0) && ok(m.w1)) { G.w = [m.w0, m.w1]; G.races = Number.isInteger(m.n) && m.n >= 0 && m.n < 9 ? m.n : m.w0 + m.w1; G.matchOver = false; }
      let ck = Number.isInteger(m.ck) && m.ck >= 0 && m.ck < NK ? m.ck : 0, cc = 0, bad = false; G.daily = false;
      // a track made from a real map comes with the start message; both phones check it the same way, and fall back to Mirchipur together if it is no good
      if (m.ck === 3) { cc = SIM.setCustom(m.spec); if (!cc || cc !== m.cc) { cc = 0; ck = 0; bad = true; } }
      startRace('online', SIM.newRace(cc ? (m.seed | 0) || 1 : SIM.seedFor(ck, m.seed | 0), { humans: 2, lv, course: cc }));
      if (bad) toast('That track could not be used. Racing in Mirchipur.', 2600);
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
  function ckButtons() { const el = $('#onCks'); el.textContent = ''; CN.concat(NEAR ? [NR_.spec ? 'Your area: ' + NR_.spec.nm : 'Your area…'] : []).forEach((n, i) => { const b = document.createElement('button'); b.className = 'b sm ' + (G.onCk === i ? '' : 'alt'); b.textContent = n; b.dataset.ck = i; b.onclick = () => { SFX.ui(); if (i === 3 && (!NR_.spec || G.onCk === 3)) { openNear('online'); return; } G.onCk = i; ckButtons(); }; el.appendChild(b); }); }

  /* ---------- Race near me: a track made from the roads around the player (near.js) ---------- */
  const NR_ = { spec: null, data: null, origin: null, seed: 1, route: null, from: 'solo', state: 'explain', ac: null, run: 0 };
  { const c = D.ls.get('ggp-near', null); if (c && typeof c === 'object' && SIM.validCourse(c.spec)) { NR_.spec = SIM.validCourse(c.spec); NR_.seed = c.seed | 0 || 1; if (c.origin && isFinite(c.origin.lat) && isFinite(c.origin.lon)) NR_.origin = { lat: +c.origin.lat, lon: +c.origin.lon }; if (NEAR && NEAR.validData(c.data)) NR_.data = c.data; } }
  ckButtons();
  function saveNear() { const o = { spec: NR_.spec, seed: NR_.seed, origin: NR_.origin, data: NR_.data }; try { const t = JSON.stringify(o); if (t.length > 1500000) o.data = null; localStorage.setItem('ggp-near', JSON.stringify(o)); } catch (e) { try { o.data = null; localStorage.setItem('ggp-near', JSON.stringify(o)); } catch (e2) {} } }
  /* old real-map tracks are forgotten so the phone's storage does not fill up: the newest four keep their records */
  function pruneNear() {
    const keepK = NR_.spec ? 'n' + SIM.hashCourse(NR_.spec) : '', seen = D.ls.get('ggp-near-seen', []), list = Array.isArray(seen) ? seen.filter(k => typeof k === 'string' && k !== keepK) : [];
    if (keepK) list.push(keepK); const keep = new Set(list.slice(-4)); D.ls.set('ggp-near-seen', list.slice(-4));
    for (const [o, name] of [[best, 'ggp-best'], [stars, 'ggp-stars'], [board, 'ggp-board'], [ghosts, 'ggp-ghost']]) { let ch = false; for (const k of Object.keys(o)) { const m = /^n\d+/.exec(k); if (m && !keep.has(m[0])) { delete o[k]; ch = true; } } if (ch) { try { D.ls.set(name, o); } catch (e) {} } }
  }
  const NEARMSG = { denied: 'Location is switched off for this page. Allow it in your browser settings, or race in Mirchipur.', unavailable: 'Your phone could not find its location just now.', timeout: 'Finding your location took too long.', insecure: 'Location only works on a secure (https) page.',
    'few-roads': 'There are not enough mapped roads near you to build a track.', 'no-roads': 'The map has no roads near you yet.', 'bad-data': 'The map server sent something we could not read.', network: 'Could not reach the map servers. Check your connection.', server: 'The map servers are not answering properly right now.', busy: 'The map servers are busy. Try again in a minute.', slow: 'The map servers took too long to answer.', 'too-big': 'There is too much map here to load on a phone.' };
  function nearState(st, msg) {
    NR_.state = st; for (const k of ['explain', 'busy', 'fail', 'preview']) $('#nr-' + k).hidden = k !== st;
    if (st === 'busy') $('#nrBusy').textContent = msg || 'Working…';
    if (st === 'fail') $('#nrFail').textContent = msg || 'Something went wrong.';
    if (st === 'explain') { $('#nrLast').hidden = !NR_.spec; if (NR_.spec) $('#nrLast').textContent = 'Use my last track: ' + NR_.spec.nm; }
    if (st === 'preview') drawNear();
  }
  function openNear(from) { if (!NEAR) return; NR_.from = from; $('#nrSolo').hidden = from !== 'solo'; $('#nrUse').hidden = from !== 'online'; show('near'); nearState(NR_.spec && from === 'online' ? 'preview' : 'explain'); }
  const nearLook = () => { const h = new Date().getHours(); return h >= 6 && h < 18 ? 0 : 1; };
  function nearGot(R, data, origin) {
    NR_.spec = SIM.validCourse(R.spec); if (!NR_.spec) { nearState('fail', NEARMSG['bad-data']); return; }
    NR_.route = R.route; if (data) NR_.data = data; if (origin) NR_.origin = origin; saveNear(); pruneNear(); ckButtons(); nearState('preview');
  }
  async function nearFind() {
    const run = ++NR_.run; NR_.ac = new AbortController(); nearState('busy', 'Asking your phone where you are…');
    let origin; try { origin = await NEAR.locate(); } catch (e) { if (run === NR_.run) nearState('fail', NEARMSG[e.kind] || NEARMSG.unavailable); return; }
    if (run !== NR_.run) return; nearState('busy', 'Looking up the roads near you…');
    let P; try { P = await NEAR.plan(origin, NR_.seed = newSeed(), { signal: NR_.ac.signal, look: nearLook(), onProgress: p => { if (run !== NR_.run) return; $('#nrBusy').textContent = p.step === 'build' ? 'Building your track…' : p.wide ? 'Looking a little further out…' : p.host ? 'Trying another map server…' : 'Looking up the roads near you…'; } }); } catch (e) { return; }
    if (run !== NR_.run) return;
    if (!P.ok) { nearState('fail', NEARMSG[P.why] || NEARMSG.network); return; }
    nearGot(P, P.data, origin);
  }
  function nearAgain() {   // another route from the map already on the phone
    if (!NR_.data || !NR_.origin) { nearFind(); return; }
    const R = NEAR.fromData(NR_.data, NR_.origin, NR_.seed = newSeed(), { look: nearLook() });
    if (R.ok) nearGot(R); else nearFind();
  }
  const KINDN = ['', 'Mall', 'Hospital', 'School', 'College', 'Station', 'Park', 'Society', 'Place of worship', 'Cinema', 'Market', 'Hotel', 'Fuel', '', 'Area', 'Sports'];
  function drawNear() {
    const sp = NR_.spec; if (!sp) return;
    $('#nrName').textContent = sp.nm;
    const roads = []; for (const n of sp.zn.slice(0, 9)) if (!roads.includes(n)) roads.push(n);
    $('#nrRoads').textContent = 'Roads: ' + roads.join(' · ');
    const ul = $('#nrPlaces'); ul.textContent = ''; for (const q of sp.pl) { const li = document.createElement('li'); li.textContent = q[3] + (KINDN[q[2]] ? ' (' + KINDN[q[2]] + ')' : ''); ul.appendChild(li); }
    $('#nrNoPl').hidden = sp.pl.length > 0;
    $('#nrThin').hidden = !(NR_.route && NR_.route.quality === 0);
    const cv = $('#nrMap'), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || 280, H = cv.clientHeight || 180; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#f4ead2'; g.fillRect(0, 0, W, H);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < sp.mp.length; i += 2) { x0 = Math.min(x0, sp.mp[i]); x1 = Math.max(x1, sp.mp[i]); y0 = Math.min(y0, sp.mp[i + 1]); y1 = Math.max(y1, sp.mp[i + 1]); }
    const sc = Math.min((W - 36) / Math.max(60, x1 - x0), (H - 36) / Math.max(60, y1 - y0)), X = x => W / 2 + (x - (x0 + x1) / 2) * sc, Y = y => H / 2 - (y - (y0 + y1) / 2) * sc;
    g.strokeStyle = '#d9cdb0'; g.lineWidth = 1; for (let q = 0; q < W; q += 24) { g.beginPath(); g.moveTo(q, 0); g.lineTo(q, H); g.stroke(); } for (let q = 0; q < H; q += 24) { g.beginPath(); g.moveTo(0, q); g.lineTo(W, q); g.stroke(); }
    const path = () => { g.beginPath(); for (let i = 0; i < sp.mp.length; i += 2) { if (i) g.lineTo(X(sp.mp[i]), Y(sp.mp[i + 1])); else g.moveTo(X(sp.mp[i]), Y(sp.mp[i + 1])); } };
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#2a1533'; g.lineWidth = 9; path(); g.stroke(); g.strokeStyle = '#f5b301'; g.lineWidth = 5; path(); g.stroke();
    const n = sp.mp.length, dot = (i, c, t) => { g.fillStyle = c; g.strokeStyle = '#2a1533'; g.lineWidth = 2; g.beginPath(); g.arc(X(sp.mp[i]), Y(sp.mp[i + 1]), 7, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#2a1533'; g.font = '800 12px Nunito, Arial, sans-serif'; g.textAlign = X(sp.mp[i]) > W - 50 ? 'right' : 'left'; g.fillText(t, X(sp.mp[i]) + (X(sp.mp[i]) > W - 50 ? -10 : 10), Y(sp.mp[i + 1]) + 4); };
    dot(0, '#3fa34d', 'Start'); dot(n - 2, '#e23d28', 'Finish');
    g.fillStyle = '#2a1533'; g.font = '800 11px Nunito, Arial, sans-serif'; g.textAlign = 'right'; g.fillText('N ↑', W - 8, 16);
  }
  function startNear(lv) { if (!NR_.spec) { openNear('solo'); return; } const cc = SIM.setCustom(NR_.spec); if (!cc) { openNear('solo'); return; } G.me = 0; G.lv = lv; G.daily = false; startRace('solo', SIM.newRace(newSeed(), { humans: 1, lv, course: cc })); }
  if (NEAR) {
    $('#goNear').onclick = () => { SFX.ui(); askSteer(() => openNear('solo')); };
    $('#nrFind').onclick = () => { SFX.ui(); nearFind(); };
    $('#nrLast').onclick = () => { SFX.ui(); nearState('preview'); };
    $('#nrCancel').onclick = () => { SFX.ui(); NR_.run++; if (NR_.ac) NR_.ac.abort(); nearState('explain'); };
    $('#nrRetry').onclick = () => { SFX.ui(); nearFind(); };
    $('#nrTown').onclick = () => { SFX.ui(); if (NR_.from === 'online') { show('online'); N.screen(); } else { courseCards(); show('cpuSet'); } };
    $('#nrOther').onclick = () => { SFX.ui(); nearAgain(); };
    $('#nrFresh').onclick = () => { SFX.ui(); nearFind(); };
    $('#nrUse').onclick = () => { SFX.ui(); G.onCk = 3; ckButtons(); show('online'); N.screen(); $('#onReady').hidden = !N.peer; lobbyNote(); };
    document.querySelectorAll('[data-nlv]').forEach(b => b.onclick = () => { SFX.ui(); startNear(+b.dataset.nlv); });
    for (const id of ['nrBack1', 'nrBack2', 'nrBack3']) $('#' + id).onclick = () => { SFX.ui(); NR_.run++; if (NR_.ac) NR_.ac.abort(); if (NR_.from === 'online') { show('online'); N.screen(); $('#onReady').hidden = !N.peer; } else show('home'); };
  } else { const b = $('#goNear'); if (b) b.hidden = true; }

  /* ---------- menus ---------- */
  const SW = ['linear-gradient(90deg,#1f8fb8,#ffe9c2)', 'linear-gradient(90deg,#27245f,#f0785a,#ffc27a)', 'linear-gradient(90deg,#56687a,#b4bec2)'];
  function courseCards() {
    const el = $('#cks'); el.textContent = '';
    CN.forEach((n, i) => {
      const b = document.createElement('button'); b.className = 'ck' + (G.ck === i ? ' on' : ''); b.dataset.ck = i; b.setAttribute('aria-pressed', G.ck === i);
      let sum = 0, bt = 0; for (let l = 0; l < 3; l++) { sum += stars['k' + i + 'l' + l] || 0; const t = best['k' + i + 'lv' + l]; if (t && (!bt || t < bt)) bt = t; }
      const sw = document.createElement('div'); sw.className = 'sw'; sw.style.background = SW[i]; const nm = document.createElement('b'); nm.textContent = n; const ds = document.createElement('small'); ds.textContent = SIM.CD[i]; const st = document.createElement('span'); st.className = 'st'; st.textContent = '★ ' + sum + '/9' + (bt ? ' · ' + fmt(bt) : '');
      b.append(sw, nm, ds, st); b.onclick = () => { SFX.ui(); G.ck = i; D.ls.set('ggp-ck', i); courseCards(); }; el.appendChild(b);
    });
    const parts = []; for (let l = 0; l < 3; l++) { const r = rec.r.solo['lv' + l], s2 = stars['k' + G.ck + 'l' + l] || 0; parts.push(`${LVN[l]} ${'★'.repeat(s2)}${'☆'.repeat(3 - s2)}${r && (r.w || r.l) ? ` (${r.w} won of ${r.w + r.l})` : ''}`); }
    $('#soloRec').textContent = parts.join(' · ');
  }
  $('#goSolo').onclick = () => { SFX.ui(); askSteer(() => { courseCards(); show('cpuSet'); }); };
  let brdK = 0;
  function showBoard() {
    const tabs = $('#brdCk'); tabs.textContent = ''; const nk = NR_.spec ? 'n' + SIM.hashCourse(NR_.spec) : ''; CN.concat(nk ? [NR_.spec.nm] : []).forEach((n, i) => { const b = document.createElement('button'); b.className = 'b sm ' + (brdK === i ? '' : 'alt'); b.textContent = n; b.onclick = () => { SFX.ui(); brdK = i; showBoard(); }; tabs.appendChild(b); });
    const tb = $('#brd tbody'); tb.textContent = ''; if (brdK === 3 && !nk) brdK = 0; const bkey = brdK === 3 ? nk : 'k' + brdK, arr = Array.isArray(board[bkey]) ? board[bkey] : [];
    arr.slice(0, 10).forEach((e, i) => { const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td'), c = document.createElement('td'); a.textContent = i + 1; b.textContent = String(e.n || 'You').slice(0, 14) + ' · ' + (LVN[e.lv] || ''); c.textContent = fmt(+e.t || 0); if (i === 0) tr.className = 'me'; tr.append(a, b, c); tb.appendChild(tr); });
    const fr = Object.values(rec.r.f || {}).filter(f => f && (f.w || f.l)).slice(0, 4).map(f => `${String(f.n || 'Friend').slice(0, 14)}: ${f.w} won, ${f.l} lost`);
    $('#brdNote').textContent = (arr.length ? 'Kept on this phone only. Share the phone to add more names.' : 'No finished races on this course yet.') + (fr.length ? ' Two-phone matches: ' + fr.join(' · ') + '.' : '');
  }
  $('#goBoard').onclick = () => { SFX.ui(); showBoard(); show('board'); };
  $('#brdBack').onclick = () => { SFX.ui(); show('home'); };
  function dailyNote() { const day = today(), k = day % NK; $('#dailyNote').textContent = daily.day === day ? `${CN[k]} · best ${fmt(daily.t)}` : `Today: ${CN[k]}`; }
  $('#goDaily').onclick = () => { SFX.ui(); askSteer(startDaily); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  $('#goOnline').onclick = () => { SFX.ui(); askSteer(() => { show('online'); N.screen(); $('#onReady').hidden = !N.peer; lobbyNote(); }); };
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
    if (S.ph === 'race') {
      if (G.t0 < 0) G.t0 = S.t;
      if (G.mode === 'solo' && !G.paused) { const me = S.r[G.me], n = S.t - G.t0; if (!me.fin && n % 6 === 0 && G.rec.length < 6000) G.rec.push(me.d >> 5, me.x >> 4); }
    }
    if (S.ph === 'over' && S.pt >= 110 && !G.ended) raceOver();   // well past any rollback, so the result is final
  }
  let last = performance.now(), hudKey = '', slow = 0, frames = 0, ftSum = 0;
  const meterEls = [...document.querySelectorAll('#meter i b')], stripEls = () => $('#strip').querySelectorAll('i');
  function render(now, frac) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    frames++; ftSum += dt; if (frames === 240) { if (ftSum / frames > 1 / 28 && ++slow === 1 && SET.gfx === 'auto') VW.lowQuality(); G.ft = ftSum / frames; frames = 0; ftSum = 0; }
    if (!G.mode || !G.S) { if (G.demo && scr !== 'home') VW.frame(G.demo, { me: 3, frac, dt, orbit: true }); return; }
    const S = G.S, me = S.r[G.me], C = SIM.courseOf(S);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 1.6);
    let gho = null;
    if (G.ghost && S.ph === 'race' && G.t0 >= 0) { const p = G.ghost.p, f = (S.t - G.t0 + (G.paused ? 0 : frac)) / 6, i = Math.floor(f), u = f - i; if (i >= 0 && i * 2 + 3 < p.length) gho = { d: (p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * u) * 32, x: (p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * u) * 16 }; }
    VW.frame(S, { me: G.me, frac: G.paused ? 0 : frac, dt, shake: G.shake, took: G.took, frozen: G.paused, ghost: gho });
    MU.setFinal(S.ph === 'race' && !me.fin && me.d > C.za[SIM.Z.MELA]);
    if (G.coach && S.ph === 'race' && scr === null && now > G.coachUntil) {   // first race: a few tips, each shown once
      const q = G.coach, n = S.t - G.t0, tip = (k, html, ms) => { q[k] = 1; coach(html, ms); };
      if (!q.go && n > 20) tip('go', coarse ? 'Hold <b>BOOST</b> to go faster. Chai glasses refill it.' : 'Hold <b>Space</b> to boost. Chai glasses refill it.');
      else if (!q.item && me.it) tip('item', coarse ? 'You picked up an item. Tap the <b>item button</b> to use it.' : 'You picked up an item. Press <b>Shift</b> to use it.');
      else if (!q.sig && C.sig.d - me.d > 0 && C.sig.d - me.d < 100 * U && SIM.signal(C, S.t) === 2) tip('sig', 'Red light! <b>Brake</b> and stop at the line, or pay a challan.');
      else if (!q.steer && n > 420) tip('steer', 'Steer round traffic. <b>Brake</b> tightens a turn.');
      else if (!q.full && me.bo >= SIM.BMAX && !me.bn && n > 600) tip('full', 'Boost is full. <b>Use it now!</b>');
      else if (!q.slip && me.sp && n > 900) tip('slip', 'Tuck in behind an auto: the <b>slipstream</b> pulls you along.');
    }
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
      { const bb = $('#bBoost'); bb.classList.toggle('empty', bo <= 0 && me.tb <= 0); bb.classList.toggle('charged', bo >= SIM.BSEG && bo < SIM.BMAX); bb.classList.toggle('full', bo >= SIM.BMAX); }
      const ib = $('#bItem'); if ((ib.dataset.it | 0) !== me.it) { ib.dataset.it = me.it; ib.classList.toggle('has', !!me.it); ib.innerHTML = me.it ? ico(ITI[me.it]) + '<span>' + ITS[me.it] + '</span>' : '<span>Item</span>'; ib.setAttribute('aria-label', me.it ? 'Use ' + ITN[me.it] : 'No item'); }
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
      const zn = SIM.zoneName(C, me.d); if ($('#zone').textContent !== zn) $('#zone').textContent = zn;
      const els = stripEls(); for (let i = 0; i < NR; i++) els[i].style.left = Math.min(97, 1 + S.r[i].d / C.L * 96) + '%';
    }
    $('#streaks').style.opacity = me.bn ? (me.tb > 0 ? 0.9 : 0.6) : 0;
    $('#smoke').style.opacity = me.sm > 0 ? Math.min(1, me.sm / 30) : 0;
    if (G.redFlash > 0) G.redFlash = Math.max(0, G.redFlash - dt);
    const tint = $('#tint'); tint.classList.toggle('red', G.redFlash > 0 || me.ch > 0); tint.style.opacity = G.redFlash > 0 ? G.redFlash * 1.6 : me.jx > 0 ? 0.8 : me.ch > 0 ? 0.5 : 0;
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    const nl = G.mode === 'online' ? N.netLine() : ''; if ($('#net').textContent !== nl) $('#net').textContent = nl;
  }
  window.__ggp = { NR_, openNear, startNear, nearFind, G, SIM, VW, IN, SET, MU, TT, stars, board, ghosts, daily, today, dailySeed, startDaily, tiltOn, steerNow, askSteer, recentre, get scr() { return scr; }, get N() { return N; }, myInput, pressItem, startSolo, setAuto(on, lv) { G.auto = !!on; G.autoLv = lv; G.amem = {}; } };
  G.ck = [0, 1, 2].includes(D.ls.get('ggp-ck', 0)) ? D.ls.get('ggp-ck', 0) : 0; G.onCk = 0;
  TT.init($('#title'));
  setSound(Snd.on); setMusic(MU.on); dailyNote();
  newDemo();
  D.loop(tick, render);
  window.Look.icons();
  applySet();
  if (SET.ctl === 'tilt') {   // an iPhone only lets a page ask for the tilt sensor from a tap, so wait for the first one there
    const begin = () => tiltOn().then(why => { if (why) { SET.ctl = 'btn'; applySet(); toast(why + ' Using the arrows.', 2600); } });
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function') addEventListener('pointerup', begin, { once: true }); else begin();
  }
  const code = N.fromLink(); if (code) { show('home'); askSteer(() => { show('online'); N.join(code, false); }); } else show('home');
})();
