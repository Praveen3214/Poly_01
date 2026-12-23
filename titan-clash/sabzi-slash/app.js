/* Sabzi Slash: drawing, swipes, menus and online play. The rules live in sim.js. */
(function () {
  'use strict';
  const D = window.Duel, $ = D.$, Snd = D.Snd, S = window.SSS, K = S.K, Look = window.Look;
  Snd.init('sabzi-sound');
  const rec = D.records('sabzi-rec');
  const best = D.ls.get('sabzi-best', {}) || {};
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  const cv = $('#cv'), cx = cv.getContext('2d');
  let cw = 0, ch = 0, dpr = 1, bg = null;
  const G = { mode: '', g: null, M: null, me: 0, lv: 1, pre: 0, paused: false, lgRound: -1, seenHz: 0, seenRu: 0, ended: false, mem: {}, cnt: 0, tick: 0 };
  let cuts = [], strokes = new Map(), sid = 0, trail = [], parts = [], pops = [], shake = 0;

  /* ---------- sound ---------- */
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const SFX = {
    ui() { Snd.audio(); Snd.tone(620, 0, 0.07, 'triangle', 0.14); },
    swish() { Snd.noise(0, 0.09, 0.05, 3200, 'highpass'); },
    cut(k) { Snd.noise(0, 0.08, 0.12, 1800 + k * 220, 'bandpass'); Snd.tone(300 + k * 40, 0, 0.06, 'triangle', 0.07, 160); },
    fill(n) { Snd.tone(mf(72 + Math.min(n, 6) * 2), 0, 0.12, 'triangle', 0.13); },
    spoil() { Snd.tone(170, 0, 0.22, 'sawtooth', 0.09, 110); },
    hurt() { Snd.tone(110, 0, 0.3, 'square', 0.12, 60); Snd.noise(0, 0.25, 0.14, 500); D.vib(80); },
    order() { [79, 84, 88, 91].forEach((m, i) => Snd.tone(mf(m), i * 0.05, 0.16, 'triangle', 0.12)); Snd.noise(0.05, 0.12, 0.04, 6000, 'highpass'); },
    left() { Snd.tone(330, 0, 0.14, 'sine', 0.08); Snd.tone(262, 0.12, 0.2, 'sine', 0.08); },
    gold() { [72, 76, 79, 84, 88].forEach((m, i) => Snd.tone(mf(m), i * 0.04, 0.3, 'sine', 0.1)); },
    ice() { [96, 91, 88, 84].forEach((m, i) => Snd.tone(mf(m), i * 0.06, 0.35, 'sine', 0.07)); },
    hot() { Snd.noise(0, 0.5, 0.1, 900, 'bandpass'); Snd.tone(200, 0, 0.4, 'sawtooth', 0.06, 420); },
    alarm() { [0, 0.16, 0.32].forEach(t => Snd.tone(740, t, 0.1, 'square', 0.06)); D.vib([40, 40, 40]); },
    pump() { Snd.tone(90, 0, 0.3, 'sine', 0.2, 50); Snd.noise(0, 0.2, 0.12, 700); },
    tick() { Snd.tone(880, 0, 0.08, 'square', 0.05); },
    go() { Snd.tone(1175, 0, 0.25, 'square', 0.07); },
    win() { [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => Snd.tone(mf(m), i * 0.07, 0.45, 'triangle', 0.14)); },
    lose() { [67, 63, 60, 55].forEach((m, i) => Snd.tone(mf(m), i * 0.14, 0.45, 'sawtooth', 0.06)); }
  };
  function setSound(on) { Snd.set(on); for (const id of ['#sound', '#sound0']) { const b = $(id); b.textContent = ''; b.insertAdjacentHTML('afterbegin', Look.icon(on ? 'sound' : 'mute')); b.append('Sound: ' + (on ? 'on' : 'off')); } }

  /* ---------- screens ---------- */
  const SCREENS = ['home', 'how', 'lvs', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  let bannerT = 0;
  function banner(t, ms = 1500, color, sub) { const b = $('#banner'); b.textContent = t; if (sub) b.append(el('small', '', sub)); b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- drawing the things on the stall ---------- */
  const FLESH = ['#ff9a80', '#fde6f2', '#eef0c4', '#ffb347', '#d2f5a8', '#fff2bd', '#fff9b0', '#eafcff', '#ffc978', '#f7dfa8', '#ffd9c2', '#ff8a2a', '#ffa48a'];
  const JUICE = ['#ef3b2d', '#d86bb0', '#8a3aa8', '#ff8a1a', '#37b24d', '#d9b46a', '#ffd21a', '#9be7ff', '#ff9a1a', '#e0b870', '#f59f4a', '#ff5a1a', '#e8261a'];
  function blob(c, r, col, hi) { const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); g.addColorStop(0, hi); g.addColorStop(1, col); c.fillStyle = g; }
  function drawItem(c, k, r, hp) {
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (k === K.TOM) {
      blob(c, r, '#e02a1c', '#ff7a5c'); c.beginPath(); c.ellipse(0, r * 0.04, r, r * 0.92, 0, 0, 7); c.fill();
      c.fillStyle = '#2f9e3f'; c.beginPath(); for (let i = 0; i < 5; i++) { const a = -1.57 + i * 1.2566; c.lineTo(Math.cos(a) * r * 0.42, -r * 0.62 + Math.sin(a) * r * 0.3); c.lineTo(Math.cos(a + 0.63) * r * 0.14, -r * 0.62 + Math.sin(a + 0.63) * r * 0.1); } c.fill();
      c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(-r * 0.38, -r * 0.3, r * 0.16, r * 0.26, -0.6, 0, 7); c.fill();
    } else if (k === K.ONI) {
      blob(c, r, '#c2408f', '#f7a8d8'); c.beginPath(); c.moveTo(0, -r * 1.02); c.bezierCurveTo(r * 0.3, -r * 0.7, r, -r * 0.5, r * 0.96, r * 0.15); c.bezierCurveTo(r * 0.9, r * 0.9, r * 0.25, r * 0.98, 0, r * 0.96); c.bezierCurveTo(-r * 0.25, r * 0.98, -r * 0.9, r * 0.9, -r * 0.96, r * 0.15); c.bezierCurveTo(-r, -r * 0.5, -r * 0.3, -r * 0.7, 0, -r * 1.02); c.fill();
      c.strokeStyle = '#ffffff55'; c.lineWidth = r * 0.06; for (const s of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(s * r * 0.2, -r * 0.8); c.quadraticCurveTo(s * r * 1.3, 0, s * r * 0.3, r * 0.88); c.stroke(); }
      c.strokeStyle = '#e8d2a0'; c.lineWidth = r * 0.07; for (const s of [-0.15, 0, 0.15]) { c.beginPath(); c.moveTo(0, r * 0.94); c.lineTo(s * r, r * 1.12); c.stroke(); }
    } else if (k === K.BRI) {
      blob(c, r, '#5b1f7a', '#a85bd0'); c.beginPath(); c.ellipse(0, r * 0.12, r * 0.7, r * 0.9, 0, 0, 7); c.fill();
      c.fillStyle = '#3f9e3a'; c.beginPath(); c.moveTo(-r * 0.5, -r * 0.5); c.quadraticCurveTo(0, -r * 1.0, r * 0.5, -r * 0.5); c.lineTo(r * 0.3, -r * 0.34); c.lineTo(r * 0.1, -r * 0.52); c.lineTo(-r * 0.1, -r * 0.3); c.lineTo(-r * 0.3, -r * 0.5); c.fill();
      c.strokeStyle = '#2f7a2c'; c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(0, -r * 0.75); c.lineTo(r * 0.12, -r * 1.08); c.stroke();
      c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(-r * 0.3, -r * 0.05, r * 0.1, r * 0.34, -0.2, 0, 7); c.fill();
    } else if (k === K.CAR) {
      c.fillStyle = '#2f9e3f'; for (const s of [-0.4, 0, 0.4]) { c.beginPath(); c.ellipse(s * r * 0.5, -r * 0.95, r * 0.13, r * 0.32, s, 0, 7); c.fill(); }
      const g = c.createLinearGradient(-r * 0.5, 0, r * 0.5, 0); g.addColorStop(0, '#ff9d2e'); g.addColorStop(1, '#f06a00'); c.fillStyle = g;
      c.beginPath(); c.moveTo(-r * 0.48, -r * 0.68); c.quadraticCurveTo(0, -r * 0.9, r * 0.48, -r * 0.68); c.quadraticCurveTo(r * 0.3, r * 0.5, 0, r * 1.05); c.quadraticCurveTo(-r * 0.3, r * 0.5, -r * 0.48, -r * 0.68); c.fill();
      c.strokeStyle = '#c95400'; c.lineWidth = r * 0.05; for (const y of [-0.35, 0, 0.35]) { c.beginPath(); c.moveTo(-r * 0.25, y * r); c.lineTo(r * 0.05, y * r + r * 0.05); c.stroke(); }
    } else if (k === K.CAP) {
      blob(c, r, '#2a9d3c', '#8fe07a'); for (const s of [-0.42, 0, 0.42]) { c.beginPath(); c.ellipse(s * r, r * 0.1, r * 0.52, r * 0.86, 0, 0, 7); c.fill(); }
      c.strokeStyle = '#1f6f2a'; c.lineWidth = r * 0.17; c.beginPath(); c.moveTo(0, -r * 0.7); c.quadraticCurveTo(r * 0.05, -r * 0.95, r * 0.22, -r * 1.05); c.stroke();
      c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(-r * 0.5, -r * 0.15, r * 0.1, r * 0.3, 0, 0, 7); c.fill();
    } else if (k === K.POT) {
      blob(c, r, '#c9964a', '#f0d08a'); c.beginPath(); c.ellipse(0, 0, r, r * 0.78, 0.2, 0, 7); c.fill();
      c.fillStyle = '#9a6e30'; for (const [x, y] of [[-0.4, -0.2], [0.3, 0.1], [0, 0.4], [0.5, -0.3], [-0.2, 0.15]]) { c.beginPath(); c.arc(x * r, y * r, r * 0.06, 0, 7); c.fill(); }
    } else if (k === K.LEMON) {
      c.shadowColor = '#ffe14a'; c.shadowBlur = r * 0.9; blob(c, r, '#ffc400', '#fffbc4');
      c.beginPath(); c.moveTo(-r * 1.05, 0); c.quadraticCurveTo(-r * 0.6, -r * 0.85, 0, -r * 0.8); c.quadraticCurveTo(r * 0.6, -r * 0.85, r * 1.05, 0); c.quadraticCurveTo(r * 0.6, r * 0.85, 0, r * 0.8); c.quadraticCurveTo(-r * 0.6, r * 0.85, -r * 1.05, 0); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#fff'; for (const [x, y, s] of [[-0.3, -0.3, 0.2], [0.35, 0.2, 0.13]]) { c.beginPath(); c.moveTo(x * r, (y - s) * r); c.lineTo((x + s * 0.3) * r, (y - s * 0.3) * r); c.lineTo((x + s) * r, y * r); c.lineTo((x + s * 0.3) * r, (y + s * 0.3) * r); c.lineTo(x * r, (y + s) * r); c.lineTo((x - s * 0.3) * r, (y + s * 0.3) * r); c.lineTo((x - s) * r, y * r); c.lineTo((x - s * 0.3) * r, (y - s * 0.3) * r); c.fill(); }
    } else if (k === K.ICE) {
      const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#f2fdff'); g.addColorStop(1, '#6fd0f5'); c.fillStyle = g; c.beginPath(); c.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.3); c.fill();
      c.strokeStyle = '#ffffffcc'; c.lineWidth = r * 0.09; for (let i = 0; i < 3; i++) { const a = i * 1.047; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); c.lineTo(-Math.cos(a) * r * 0.5, -Math.sin(a) * r * 0.5); c.stroke(); }
      c.fillStyle = '#ffffffaa'; c.beginPath(); c.roundRect(-r * 0.68, -r * 0.7, r * 0.5, r * 0.16, r * 0.08); c.fill();
    } else if (k === K.PUMP) {
      c.fillStyle = '#3f9e3a'; c.beginPath(); c.roundRect(-r * 0.1, -r * 1.0, r * 0.2, r * 0.3, r * 0.05); c.fill();
      for (const [x, w, col] of [[-0.62, 0.42, '#e86a00'], [0.62, 0.42, '#e86a00'], [-0.32, 0.5, '#ff8c1a'], [0.32, 0.5, '#ff8c1a'], [0, 0.46, '#ffa53a']]) { c.fillStyle = col; c.beginPath(); c.ellipse(x * r, r * 0.08, w * r, r * 0.8, 0, 0, 7); c.fill(); }
      if (hp < 3) { c.strokeStyle = '#7a2e00'; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(-r * 0.6, -r * 0.4); c.lineTo(-r * 0.2, -r * 0.05); c.lineTo(-r * 0.35, r * 0.3); c.lineTo(0, r * 0.6); c.stroke(); if (hp < 2) { c.beginPath(); c.moveTo(r * 0.65, -r * 0.3); c.lineTo(r * 0.3, 0); c.lineTo(r * 0.45, r * 0.4); c.stroke(); } }
    } else if (k === K.ROTI) {
      blob(c, r, '#e0b46a', '#fbe8b8'); c.beginPath(); c.ellipse(0, 0, r, r * 0.86, 0, 0, 7); c.fill();
      c.fillStyle = '#a8703088'; for (const [x, y, s] of [[-0.4, -0.3, 0.16], [0.3, -0.1, 0.2], [0, 0.4, 0.14], [0.5, 0.35, 0.1], [-0.5, 0.2, 0.12], [0.1, -0.5, 0.1]]) { c.beginPath(); c.ellipse(x * r, y * r, s * r, s * r * 0.8, x, 0, 7); c.fill(); }
      c.strokeStyle = '#c99a50'; c.lineWidth = r * 0.05; c.beginPath(); c.ellipse(0, 0, r * 0.97, r * 0.83, 0, 0, 7); c.stroke();
    } else if (k === K.COAL) {
      c.shadowColor = '#ff4a1a'; c.shadowBlur = r * 0.8; c.fillStyle = '#2a2024'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * 0.785, rr = r * (0.82 + ((i * 37) % 5) * 0.05); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#ff7a1a'; c.lineWidth = r * 0.1; c.beginPath(); c.moveTo(-r * 0.5, -r * 0.2); c.lineTo(-r * 0.1, r * 0.05); c.lineTo(r * 0.1, -r * 0.3); c.lineTo(r * 0.5, 0); c.moveTo(-r * 0.1, r * 0.05); c.lineTo(0, r * 0.5); c.stroke();
      c.strokeStyle = '#ffe14a'; c.lineWidth = r * 0.04; c.stroke();
    } else if (k === K.CHILLI) {
      c.strokeStyle = '#e8261a'; c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(-r * 0.75, r * 0.55); c.quadraticCurveTo(r * 0.3, r * 0.5, r * 0.55, -r * 0.55); c.stroke();
      c.strokeStyle = '#ff7a6a'; c.lineWidth = r * 0.1; c.beginPath(); c.moveTo(-r * 0.4, r * 0.42); c.quadraticCurveTo(r * 0.2, r * 0.3, r * 0.4, -r * 0.2); c.stroke();
      c.strokeStyle = '#2f9e3f'; c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(r * 0.56, -r * 0.6); c.quadraticCurveTo(r * 0.6, -r * 0.95, r * 0.85, -r * 1.0); c.stroke();
      c.fillStyle = '#2f9e3f'; c.beginPath(); c.arc(r * 0.56, -r * 0.62, r * 0.24, 0, 7); c.fill();
    } else if (k === K.PAW) {
      c.fillStyle = '#f59f3a'; c.beginPath(); c.roundRect(-r * 6, -r * 0.62, r * 6.2, r * 1.24, r * 0.6); c.fill();
      c.fillStyle = '#c9741a'; for (let i = 1; i < 6; i++) { c.beginPath(); c.roundRect(-r * i * 0.9, -r * 0.62, r * 0.22, r * 1.24, r * 0.1); c.fill(); }
      c.fillStyle = '#fff4e0'; c.beginPath(); c.ellipse(r * 0.15, 0, r * 0.85, r * 0.8, 0, 0, 7); c.fill();
      c.fillStyle = '#ff8aa8'; c.beginPath(); c.ellipse(r * 0.05, r * 0.05, r * 0.3, r * 0.26, 0, 0, 7); c.fill(); for (const y of [-0.5, 0, 0.5]) { c.beginPath(); c.ellipse(r * 0.62, y * r * 0.8, r * 0.17, r * 0.15, 0, 0, 7); c.fill(); }
    }
  }
  const icons = []; for (let k = 0; k < 13; k++) { const c = document.createElement('canvas'); c.width = c.height = 80; const x = c.getContext('2d'); x.translate(40, 42); if (k === K.PAW) x.translate(-8, 0); drawItem(x, k, k === K.PUMP ? 30 : 28, 3); icons.push(c); }
  const icon = k => { const c = document.createElement('canvas'); c.width = c.height = 80; c.getContext('2d').drawImage(icons[k], 0, 0); return c; };

  /* ---------- the stall behind everything ---------- */
  function paintBg() {
    bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height; const c = bg.getContext('2d'); c.scale(dpr, dpr);
    const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, '#ffd27a'); g.addColorStop(0.55, '#ffb454'); g.addColorStop(1, '#f08a3a'); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#ffffff1c'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(cw / 2, ch * 0.12); const a = -0.2 + i * 0.44; c.lineTo(cw / 2 + Math.cos(a) * cw * 1.5, ch * 0.12 + Math.sin(a) * cw * 1.5); c.lineTo(cw / 2 + Math.cos(a + 0.2) * cw * 1.5, ch * 0.12 + Math.sin(a + 0.2) * cw * 1.5); c.fill(); }
    // crates of produce at the back
    const u = Math.min(cw, ch) / 10, cols = ['#ef3b2d', '#37b24d', '#7b2d8e', '#ff8a1a', '#ffc21a', '#d86bb0'];
    const shelfY = ch * 0.5, n = Math.ceil(cw / (u * 2.3));
    for (let i = 0; i < n; i++) {
      const x = i * (cw / n) + (cw / n - u * 2) / 2, y = shelfY + (i % 2) * u * 0.25; c.globalAlpha = 0.55;
      c.fillStyle = cols[i % 6]; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + u * 0.3 + j * u * 0.35, y + (j % 2) * u * 0.1, u * 0.3, 0, 7); c.fill(); }
      c.fillStyle = '#b3682a'; c.fillRect(x, y + u * 0.15, u * 2, u * 0.9); c.fillStyle = '#8f4f1c'; c.fillRect(x, y + u * 0.42, u * 2, u * 0.1); c.fillRect(x, y + u * 0.75, u * 2, u * 0.1); c.globalAlpha = 1;
    }
    // the counter and four baskets
    const cy = ch * 0.9; c.fillStyle = '#9c5a22'; c.fillRect(0, cy, cw, ch - cy); c.fillStyle = '#c47a34'; c.fillRect(0, cy, cw, u * 0.22);
    c.strokeStyle = '#7a4418'; c.lineWidth = 2; for (let x = 0; x < cw; x += u * 1.6) { c.beginPath(); c.moveTo(x, cy + u * 0.22); c.lineTo(x, ch); c.stroke(); }
    for (let i = 0; i < 4; i++) {
      const x = cw * (0.14 + i * 0.24), w = u * 1.5; c.fillStyle = cols[(i * 2 + 1) % 6]; for (let j = -2; j <= 2; j++) { c.beginPath(); c.arc(x + j * w * 0.2, cy - u * 0.12, w * 0.17, 0, 7); c.fill(); }
      c.fillStyle = '#e0a44a'; c.beginPath(); c.moveTo(x - w * 0.6, cy - u * 0.1); c.lineTo(x + w * 0.6, cy - u * 0.1); c.lineTo(x + w * 0.45, cy + u * 0.5); c.lineTo(x - w * 0.45, cy + u * 0.5); c.fill();
      c.strokeStyle = '#a8702a'; c.lineWidth = 2; for (let j = 1; j < 4; j++) { c.beginPath(); c.moveTo(x - w * 0.58, cy - u * 0.1 + j * u * 0.15); c.lineTo(x + w * 0.58, cy - u * 0.1 + j * u * 0.15); c.stroke(); }
    }
    // the awning
    const ah = Math.max(34, ch * 0.085), sw = Math.max(34, cw / 16); c.fillStyle = '#0000002a'; c.fillRect(0, ah, cw, 10);
    for (let i = 0, x = -sw / 2; x < cw; i++, x += sw) { c.fillStyle = i % 2 ? '#fff8ec' : '#12b5b0'; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + sw, 0); c.lineTo(x + sw, ah); c.arc(x + sw / 2, ah, sw / 2, 0, Math.PI); c.fill(); }
    // bunting
    const bc = ['#ef3b2d', '#ffc21a', '#37b24d', '#7b2d8e', '#ff6fb0'], by = ah + sw / 2 + 6;
    c.strokeStyle = '#5a2f1a'; c.lineWidth = 1.5; c.beginPath(); for (let x = 0; x <= cw; x += 8) c.lineTo(x, by + Math.sin(x / cw * Math.PI * 3) * 8 + 6); c.stroke();
    for (let i = 0, x = 12; x < cw; i++, x += 30) { const y = by + Math.sin(x / cw * Math.PI * 3) * 8 + 6; c.fillStyle = bc[i % 5]; c.beginPath(); c.moveTo(x - 9, y); c.lineTo(x + 9, y); c.lineTo(x, y + 17); c.fill(); }
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); cw = innerWidth; ch = innerHeight; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); paintBg();
    if (G.mode === 'demo' || !G.g) newDemo();
  }
  const fieldW = () => Math.max(500, Math.min(2200, Math.round(cw / Math.max(1, ch) * 1000)));
  function view() { const g = G.g, W = g ? g.W : 1000, s = Math.min(cw / W, ch / S.H); return { s, ox: (cw - W * s) / 2, oy: (ch - S.H * s) / 2 }; }

  /* ---------- swipes ---------- */
  function toField(e) { const v = view(); return { x: Math.round((e.clientX - v.ox) / v.s), y: Math.round((e.clientY - v.oy) / v.s), px: e.clientX, py: e.clientY }; }
  const canCut = () => G.g && scr === null && !G.g.done && G.mode !== 'demo' && G.pre <= 0 && (G.mode !== 'online' || (G.M && G.M.ph === 'play'));
  cv.addEventListener('pointerdown', e => { Snd.audio(); if (scr !== null) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} const p = toField(e); strokes.set(e.pointerId, { id: ++sid, x: p.x, y: p.y, px: p.px, py: p.py, snd: 0 }); e.preventDefault(); });
  cv.addEventListener('pointermove', e => {
    const st = strokes.get(e.pointerId); if (!st) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    for (const m of (evs && evs.length ? evs : [e])) {
      const p = toField(m); if (p.x === st.x && p.y === st.y) continue;
      if (canCut()) cuts.push([st.x, st.y, p.x, p.y, st.id]);
      trail.push({ x0: st.px, y0: st.py, x1: p.px, y1: p.py, life: 1 });
      const d = Math.hypot(p.px - st.px, p.py - st.py); st.snd += d; if (st.snd > 160) { st.snd = 0; SFX.swish(); }
      st.x = p.x; st.y = p.y; st.px = p.px; st.py = p.py;
    }
    e.preventDefault();
  });
  const endStroke = e => strokes.delete(e.pointerId);
  cv.addEventListener('pointerup', endStroke); cv.addEventListener('pointercancel', endStroke);
  cv.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- effects from what happened in the stall ---------- */
  function pop(x, y, t, col, big) { pops.push({ x, y, t, col, big: big ? 1 : 0, life: 1 }); }
  function splash(x, y, k, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 7; parts.push({ t: 'd', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, r: 3 + Math.random() * 6, col: JUICE[k], life: 1 }); } }
  function halves(e) {
    const a = Math.atan2(e.dy, e.dx), r = e.r || S.RAD[e.k], nx = -Math.sin(a), ny = Math.cos(a), sp = 4 + Math.random() * 3;
    for (const sd of [-1, 1]) parts.push({ t: 'h', k: e.k, x: e.x, y: e.y, vx: nx * sd * sp + Math.cos(a) * 2, vy: ny * sd * sp - 5, rot: 0, vr: sd * (0.04 + Math.random() * 0.08), a, sd, r, life: 1 });
  }
  function events(g, mine) {
    for (const e of g.ev) {
      if (e.t === 'cut') {
        if (e.k !== K.PAW) halves(e); splash(e.x, e.y, e.k, e.bad ? 6 : 12);
        if (!mine) continue;
        if (e.bad) continue;
        SFX.cut(e.k);
        if (e.spoil) { SFX.spoil(); pop(e.x, e.y, 'Spoiled \u221215', '#ff6b4a'); shake = 6; }
        else if (e.ok) { SFX.fill(e.combo || 1); pop(e.x, e.y, '+' + e.pts + (e.combo >= 3 ? '  x' + e.combo : ''), e.combo >= 3 ? '#ffe14a' : '#fff'); }
        else if (e.pts) pop(e.x, e.y, '+' + e.pts, '#fff');
      } else if (e.t === 'chip') { splash(e.x, e.y, e.k, 8); if (mine) { SFX.cut(8); pop(e.x, e.y, e.hp + ' more', '#fff'); } }
      else if (!mine) continue;
      else if (e.t === 'hurt') { SFX.hurt(); shake = 14; pop(e.x, e.y, e.k === K.PAW ? 'Not the cat!' : e.k === K.ROTI ? 'That was your lunch!' : 'Hot coal!', '#ff6b4a', 1); }
      else if (e.t === 'order') { SFX.order(); pop(g.W / 2, 300, 'Order up! +' + e.pay, '#7dfc8c', 1); }
      else if (e.t === 'streak') banner(G.mode === 'online' ? 'Junk rush sent!' : 'Streak! +25', 1100, '#7dfc8c', G.mode === 'online' ? e.n + ' orders in a row. ' + them() + ' gets coals and rotis.' : e.n + ' orders in a row');
      else if (e.t === 'left') { SFX.left(); pop(g.W / 2, 300, 'The customer left', '#ffd9c2', 1); }
      else if (e.t === 'frenzy') { SFX.gold(); banner('Frenzy!', 1100, '#ffe14a', 'Every vegetable counts for 5 seconds'); }
      else if (e.t === 'ice') { SFX.ice(); banner('Slow motion', 1000, '#9be7ff'); }
      else if (e.t === 'chilli') { SFX.hot(); banner(G.mode === 'online' ? 'Chilli haze sent!' : 'Spicy!', 1100, '#ff7a5c', G.mode === 'online' ? them() + ' can hardly see' : 'Faster tosses, double coins for 5 seconds'); }
      else if (e.t === 'pump') { SFX.pump(); shake = 8; }
      else if (e.t === 'haze') { SFX.hot(); banner('Chilli haze!', 1300, '#ff7a5c', 'From ' + them()); }
      else if (e.t === 'rush') { SFX.alarm(); banner('Junk rush!', 1300, '#ff7a5c', them() + ' sent coals and rotis. Don\u2019t cut them.'); }
      else if (e.t === 'out') { banner('Stall closed!', 2000, '#ff6b4a', 'Out of lives'); }
      else if (e.t === 'time' && G.mode === 'solo') banner('Time!', 1400);
    }
  }

  /* ---------- HUD ---------- */
  let tkSig = '';
  function hud() {
    const g = G.g; if (!g) return;
    $('#coins').textContent = g.sc;
    const left = G.mode === 'online' && G.M ? (G.M.ph === 'play' ? Math.max(0, S.ROUND - G.M.pt) : G.M.ph === 'ready' ? S.ROUND : 0) : S.ROUND - g.t, s = Math.ceil(left / 60);
    $('#time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); $('#time').classList.toggle('low', s <= 10 && s > 0);
    const lv = $('#lives'); if (lv.dataset.n !== String(g.li)) { lv.dataset.n = g.li; lv.textContent = ''; for (let i = 0; i < 3; i++) lv.append(i < g.li ? '\u2665' : el('i', '', '\u2665')); }
    const o = g.ord, sig = o.i + ':' + o.n.join('');
    const tk = $('#ticket');
    if (sig !== tkSig) {
      tkSig = sig; tk.textContent = ''; tk.append(el('span', 'lab', 'Order ' + (o.i + 1)));
      const first = tk.dataset.i !== String(o.i); tk.dataset.i = o.i; if (first) tk.dataset.kinds = o.n.map((v, k) => v > 0 ? k : '').join('');
      for (const kc of (tk.dataset.kinds || '')) { const k = +kc, d = el('span', 'it' + (o.n[k] ? '' : ' done')); d.append(icon(k), o.n[k] ? '\u00d7' + o.n[k] : '\u2713'); d.setAttribute('aria-label', S.KN[k] + ' ' + o.n[k]); tk.append(d); }
      const p = el('div', 'pat'); p.append(el('i')); tk.append(p);
    }
    const pb = tk.querySelector('.pat i'); if (pb) { const f = Math.max(0, 1 - (g.t - o.t0) / S.PAT); pb.style.transform = 'scaleX(' + f.toFixed(3) + ')'; pb.style.background = f < 0.3 ? '#ef3b2d' : f < 0.6 ? '#ffb01a' : '#37b24d'; }
    tk.classList.toggle('frz', g.frenzy > 0);
    const chips = []; if (g.frenzy > 0) chips.push(['gold', 'Frenzy ' + Math.ceil(g.frenzy / 60) + 's']); if (g.slow > 0) chips.push(['ice', 'Slow ' + Math.ceil(g.slow / 60) + 's']); if (g.spicy > 0) chips.push(['hot', 'Spicy x2 ' + Math.ceil(g.spicy / 60) + 's']); if (g.haze > 0) chips.push(['hot', 'Haze ' + Math.ceil(g.haze / 60) + 's']); if (g.rush > 0) chips.push(['hot', 'Junk rush ' + Math.ceil(g.rush / 60) + 's']); if (g.streak > 0) chips.push(['', 'Streak ' + g.streak]);
    const cs = chips.map(c => c.join('|')).join(';'), ce = $('#chips'); if (ce.dataset.s !== cs) { ce.dataset.s = cs; ce.textContent = ''; for (const c of chips) ce.append(el('div', c[0], c[1])); }
    const M = G.M;
    if (G.mode === 'online' && M) {
      const a = M.ph === 'play' ? g.sc : M.sc[G.me], b = M.sc[1 - G.me], mx = Math.max(300, a, b);
      $('#bMe i').style.width = (a / mx * 100).toFixed(1) + '%'; $('#bThem i').style.width = (b / mx * 100).toFixed(1) + '%';
      $('#bMe span').textContent = 'You  \u20B9' + a + '  \u00b7  ' + g.od + ' orders  \u00b7  rounds ' + M.w[G.me];
      $('#bThem span').textContent = them() + '  \u20B9' + b + '  \u00b7  ' + M.od[1 - G.me] + ' orders  \u00b7  rounds ' + M.w[1 - G.me];
    }
  }

  /* ---------- starting and ending ---------- */
  const rseed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  function clearFx() { cuts = []; parts = []; pops = []; trail = []; tkSig = ''; $('#ticket').dataset.i = ''; shake = 0; }
  function newDemo() { G.mode = 'demo'; G.g = S.newGame(rseed(), 0, fieldW(), 0); G.mem = {}; G.M = null; clearFx(); }
  const them = () => N.them && N.them.name || 'Your friend';
  function startSolo(lv, seed) {
    G.mode = 'solo'; G.lv = lv; G.g = S.newGame(seed || rseed(), lv, fieldW(), 0); G.M = null; G.pre = 150; G.cnt = 0; G.paused = false; G.ended = false; clearFx();
    $('#duel').hidden = true; show(null); hud();
  }
  function soloOver() {
    if (G.ended) return; G.ended = true; const g = G.g, st = S.stars(g.lv, g.sc), b = best[g.lv] || { sc: 0, st: 0 }, isBest = g.sc > b.sc;
    if (isBest) { best[g.lv] = { sc: g.sc, st: Math.max(st, b.st) }; D.ls.set('sabzi-best', best); }
    const r = rec.solo('lv' + g.lv, st >= 1);
    $('#ovHead').textContent = g.out ? 'Stall closed!' : st >= 3 ? 'Master cook!' : st >= 1 ? 'Lunch rush done!' : 'Time!'; $('#ovHead').style.color = g.out ? '#ff8a70' : '';
    $('#ovScore').textContent = '\u20B9' + g.sc; $('#ovStars').hidden = false; const se = $('#ovStars'); se.textContent = ''; for (let i = 1; i <= 3; i++) se.append(i <= st ? el('b', '', '\u2605') : '\u2605');
    const nx = S.LV[g.lv].stars[st]; $('#ovLine').textContent = g.od + (g.od === 1 ? ' order' : ' orders') + ' served, ' + g.sp + ' spoiled.' + (st < 3 ? ' Next star at \u20B9' + nx + '.' : '');
    $('#ovRec').textContent = (isBest && b.sc ? 'New best on ' + S.LVN[g.lv] + '! (was \u20B9' + b.sc + ')' : isBest ? 'First score on ' + S.LVN[g.lv] + '.' : 'Best on ' + S.LVN[g.lv] + ': \u20B9' + b.sc + '.') + ' Rounds with a star: ' + r.w + ' of ' + (r.w + r.l) + '.';
    $('#ovAgain').textContent = 'Again'; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (st >= 1) SFX.win(); else SFX.lose(); show('over'); lvNotes();
  }
  function matchOver(w) {
    if (G.ended || !G.M) return; G.ended = true; const M = G.M, won = w === G.me, tie = w < 0;
    $('#ovHead').textContent = tie ? 'A tie!' : won ? 'You win the match!' : them() + ' wins the match'; $('#ovHead').style.color = won || tie ? '' : '#ff8a70';
    $('#ovScore').textContent = M.w[G.me] + ' \u2013 ' + M.w[1 - G.me]; $('#ovStars').hidden = true;
    const rs = []; for (let i = 0; i < M.hist.length; i += 2) rs.push('\u20B9' + M.hist[i + G.me] + ' \u2013 \u20B9' + M.hist[i + 1 - G.me]);
    $('#ovLine').textContent = 'Rounds (you \u2013 ' + them() + '): ' + rs.join(',  ');
    let line = ''; if (N.them && N.them.id && !tie) { const r = rec.friend(N.them.id, N.them.name, won); line = 'Your matches against ' + N.them.name + ': ' + r.w + ' won, ' + r.l + ' lost.'; }
    $('#ovRec').textContent = line; $('#ovAgain').textContent = 'Rematch'; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.win(); else SFX.lose(); show('over');
  }
  function onEvents(evs) {
    if (G.mode !== 'online') return;
    for (const e of evs) {
      if (e.t === 'go') { SFX.go(); banner('Slice!', 800, '#7dfc8c'); }
      else if (e.t === 'rend') { const M = N.eng ? N.eng.S : G.M, w = e.i, a = M ? M.sc[G.me] : 0, b = M ? M.sc[1 - G.me] : 0; if (w === G.me) SFX.win(); else if (w >= 0) SFX.lose(); banner(w < 0 ? 'Dead heat!' : w === G.me ? 'Round to you!' : 'Round to ' + them(), 3200, w === G.me ? '#7dfc8c' : w < 0 ? '' : '#ff8a70', '\u20B9' + a + ' \u2013 \u20B9' + b); }
      else if (e.t === 'end') setTimeout(() => matchOver(e.i), 600);
    }
  }
  const myInput = () => { const M = G.M, g = G.g; return M && g && G.lgRound === M.round && M.ph === 'play' ? S.enc(g, M.round) : 0; };

  const N = D.Online({
    app: 'sabzi-slash-v1', proto: 1, game: 'Sabzi Slash', invite: 'Race me in Sabzi Slash!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') { lobbyNote(); if (m.t === 'ready' && scr === 'over' && G.mode === 'online' && !N.readyMe) { $('#ovWait').textContent = them() + ' is ready for a rematch.'; $('#ovWait').hidden = false; } } },
    onGone(t) { const was = G.mode === 'online'; if (was) { G.mode = ''; G.M = null; show('online'); N.screen(); $('#onReady').hidden = true; newDemo(); } N.status(t, 1); },
    onStart(m) {
      G.mode = 'online'; G.me = N.side; G.M = S.newMatch(m.seed); G.lgRound = -1; G.ended = false; G.paused = false; G.pre = 0; G.cnt = 0; G.g = S.newGame(S.roundSeed(G.M), 1, fieldW(), 1); G.lgRound = 0; G.seenHz = G.seenRu = 0; clearFx();
      $('#duel').hidden = false; show(null); hud();
      return { state: G.M, step: S.mstep, onEvents };
    }
  });
  function lobbyNote() {
    const fn = them(), r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? 'Your matches against ' + fn + ': ' + r.w + ' won, ' + r.l + ' lost.' : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? 'Waiting for ' + fn + ' to be ready…' : N.readyThem ? fn + ' is ready. Tap “I\'m ready”.' : 'Connected to ' + fn + '. Tap “I\'m ready” to start.');
  }

  /* ---------- menus ---------- */
  function lvNotes() { const d = ['4 vegetables, gentle tosses', '5 vegetables, more coals', '6 vegetables, fast, lots of coals']; for (let i = 0; i < 3; i++) { const b = best[i]; $('#lv' + i).textContent = b && b.sc ? 'Best \u20B9' + b.sc + '  ' + '\u2605'.repeat(b.st) + '\u2606'.repeat(3 - b.st) : d[i]; } }
  const HOW = [
    [K.TOM, 'The ticket', 'Swipe through the vegetables on the order ticket. Each one pays \u20B910.'],
    [K.BRI, 'Wrong vegetable', 'Cutting one that is not on the ticket spoils the dish: \u221215.'],
    [K.COAL, 'Never cut these', 'A hot coal, your own roti or the cat\u2019s paw costs a life. You have 3.'],
    [K.ROTI, 'Orders', 'Finish the ticket for a bonus. Faster is worth more. Customers leave after 15 seconds.'],
    [K.CAR, 'Combos', 'Three or more ticket vegetables in one swipe pay extra.'],
    [K.LEMON, 'Golden lemon', 'Frenzy: every vegetable counts for 5 seconds.'],
    [K.ICE, 'Ice block', 'Slow motion for 4 seconds.'],
    [K.PUMP, 'Pumpkin', 'Needs 3 cuts. Pays \u20B945 in all.'],
    [K.CHILLI, 'Red chilli', 'Alone: faster tosses and double coins. Against a friend: fogs their screen.'],
    [K.PAW, 'Two phones', 'Same vegetables and orders for both. 3 orders in a row sends your friend a junk rush. Best of 3 rounds.']
  ];
  for (const h of HOW) { const d = el('div'), t = el('span'); t.append(el('b', '', h[1] + ': '), h[2]); d.append(icon(h[0]), t); $('#howG').append(d); }
  $('#goSolo').onclick = () => { SFX.ui(); lvNotes(); show('lvs'); };
  $('#lvBack').onclick = () => { SFX.ui(); show('home'); };
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); startSolo(+b.dataset.lv); });
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); $('#onReady').hidden = true; show('home'); };
  $('#sound').onclick = $('#sound0').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  function pause() { if (scr !== null) return; G.paused = G.mode === 'solo'; $('#pauseHead').textContent = G.mode === 'online' ? 'Menu' : 'Paused'; $('#pauseNote').textContent = G.mode === 'online' ? 'The round keeps going while this menu is open.' : ''; show('pause'); }
  $('#menuBtn').onclick = () => { SFX.ui(); pause(); };
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.M = null; $('#onReady').hidden = true; show('home'); newDemo(); }
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for ' + them() + '…'; $('#ovWait').hidden = false; N.ready(); } else startSolo(G.lv); };
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { if (scr === null) pause(); else if (scr === 'pause') $('#resume').click(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'solo' && scr === null) pause(); });

  /* ---------- the loop ---------- */
  function stepGame(sab) { const g = G.g; S.step(g, cuts.length ? cuts : null, sab); cuts = []; events(g, true); }
  function tick() {
    G.tick++;
    if (G.mode === 'demo') { const g = G.g; if (g.done) newDemo(); else { S.step(g, S.auto(g, 2, G.mem)); events(g, false); } }
    else if (G.mode === 'solo') {
      if (G.paused) { cuts = []; return; }
      const g = G.g;
      if (G.pre > 0) { const s = Math.ceil(G.pre / 50); if (s !== G.cnt) { G.cnt = s; banner(String(s), 600); SFX.tick(); } G.pre--; cuts = []; if (G.pre === 0) { banner('Slice!', 800, '#7dfc8c'); SFX.go(); } }
      else if (!g.done) stepGame(null);
      else if (!G.ended && ++G.cnt > 110) soloOver();
    } else if (G.mode === 'online' && N.eng) {
      const M = N.tick(myInput()); if (!M) return; G.M = M;
      if (G.lgRound !== M.round && (M.ph === 'ready' || M.ph === 'play')) { G.g = S.newGame(S.roundSeed(M), 1, fieldW(), 1); G.lgRound = M.round; G.seenHz = G.seenRu = 0; clearFx(); }
      if (M.ph === 'ready') { const s = Math.ceil((S.READY - M.pt) / 60); if (s !== G.cnt) { G.cnt = s; if (s > 0 && scr !== 'over') { banner(String(s), 700, '', 'Round ' + (M.round + 1)); SFX.tick(); } } cuts = []; } else G.cnt = 0;
      if (M.ph === 'play' && G.lgRound === M.round) {
        const g = G.g, o = 1 - G.me, target = Math.min(M.pt, S.ROUND); let n = 0, sab = null;
        if (((M.hz[o] - G.seenHz) & 7) > 0) { G.seenHz = M.hz[o]; sab = { hz: 1 }; }
        if (((M.ru[o] - G.seenRu) & 7) > 0) { G.seenRu = M.ru[o]; sab = sab || {}; sab.ru = 1; }
        while (!g.done && g.t < target && n++ < 12) { stepGame(sab); sab = null; }
        if (sab && !g.done) { if (sab.hz) g.haze = 300; if (sab.ru) g.rush = 300; }
      } else cuts = [];
    }
  }
  function render() {
    const g = G.g; cx.setTransform(1, 0, 0, 1, 0, 0); if (bg) cx.drawImage(bg, 0, 0);
    if (!g) return;
    const v = view(), sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake : 0; if (shake > 0) shake *= 0.85; if (shake < 0.5) shake = 0;
    const T = (x, y) => cx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * (v.ox + x * v.s + sx), dpr * (v.oy + y * v.s + sy));
    if (g.slow > 0) { cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = '#7fd8ff33'; cx.fillRect(0, 0, cw, ch); }
    // halves and juice behind the whole things
    for (const p of parts) {
      p.vy += 0.42; p.x += p.vx; p.y += p.vy;
      if (p.t === 'd') { p.life -= 0.022; if (p.life <= 0) continue; T(p.x, p.y); cx.globalAlpha = Math.min(1, p.life * 2); cx.fillStyle = p.col; cx.beginPath(); cx.arc(0, 0, p.r, 0, 7); cx.fill(); cx.globalAlpha = 1; }
      else {
        p.rot += p.vr; if (p.y > S.H + 200) { p.life = 0; continue; }
        T(p.x, p.y); cx.rotate(p.rot); cx.save(); cx.rotate(p.a); cx.beginPath(); cx.rect(-p.r * 2, p.sd > 0 ? 0 : -p.r * 2, p.r * 4, p.r * 2); cx.restore(); cx.save(); cx.clip(); drawItem(cx, p.k, p.r, 0); cx.restore();
        cx.save(); cx.rotate(p.a); cx.strokeStyle = FLESH[p.k]; cx.lineWidth = p.r * 0.2; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(-p.r * 0.72, p.sd * p.r * 0.06); cx.lineTo(p.r * 0.72, p.sd * p.r * 0.06); cx.stroke(); cx.restore();
      }
    }
    parts = parts.filter(p => p.life > 0); if (parts.length > 260) parts.splice(0, parts.length - 260);
    for (const it of g.it) {
      if (it.d > 0) continue; const x = it.x / 16, y = it.y / 16;
      T(x, y);
      if (it.k === K.PAW) { if (it.sd) cx.scale(-1, 1); drawItem(cx, it.k, it.r, 1); continue; }
      cx.rotate((it.id * 1.3 + g.t * 0.045 * (it.id % 2 ? 1 : -1)) * (it.k === K.PUMP ? 0.4 : 1));
      drawItem(cx, it.k, it.r, it.hp);
    }
    // floating words
    for (const p of pops) { p.life -= p.big ? 0.014 : 0.022; p.y -= 1.6; if (p.life <= 0) continue; T(p.x, p.y); const fs = (p.big ? 46 : 36) / Math.max(0.5, Math.min(1, v.s * 1.6)); cx.font = '400 ' + fs + 'px Chewy, Impact, sans-serif'; cx.textAlign = 'center'; { const hw = cx.measureText(p.t).width / 2 + 8, px = v.ox + p.x * v.s, nx = Math.max(hw * v.s, Math.min(cw - hw * v.s, px)); if (nx !== px) cx.translate((nx - px) / v.s, 0); } cx.globalAlpha = Math.min(1, p.life * 2.5); cx.lineWidth = fs * 0.13; cx.strokeStyle = '#3a1500'; cx.lineJoin = 'round'; cx.strokeText(p.t, 0, 0); cx.fillStyle = p.col; cx.fillText(p.t, 0, 0); cx.globalAlpha = 1; }
    pops = pops.filter(p => p.life > 0);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // chilli haze drifting across
    if (g.haze > 0) { const a = Math.min(1, g.haze / 40, (300 - g.haze) / 25 + 0.2); for (let i = 0; i < 9; i++) { const t = G.tick * 0.012 + i * 1.7, x = cw * (0.5 + 0.48 * Math.sin(t * 0.9 + i)), y = ch * (0.5 + 0.36 * Math.cos(t * 0.7 + i * 2)), r = Math.max(cw, ch) * 0.26, gr = cx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(226,60,30,' + (0.8 * a) + ')'); gr.addColorStop(0.6, 'rgba(240,110,40,' + (0.55 * a) + ')'); gr.addColorStop(1, 'rgba(240,110,40,0)'); cx.fillStyle = gr; cx.fillRect(x - r, y - r, r * 2, r * 2); } }
    const edge = g.frenzy > 0 ? '#ffd21a' : g.spicy > 0 || g.rush > 0 ? '#ff4a1a' : null;
    if (edge) { cx.strokeStyle = edge; cx.globalAlpha = 0.45 + 0.25 * Math.sin(G.tick * 0.25); cx.lineWidth = 14; cx.strokeRect(0, 0, cw, ch); cx.globalAlpha = 1; }
    // the blade
    cx.lineCap = 'round';
    for (const t of trail) { t.life -= 0.085; if (t.life <= 0) continue; cx.strokeStyle = 'rgba(255,255,255,' + t.life + ')'; cx.lineWidth = 2 + t.life * 9; cx.beginPath(); cx.moveTo(t.x0, t.y0); cx.lineTo(t.x1, t.y1); cx.stroke(); cx.strokeStyle = 'rgba(18,181,176,' + t.life * 0.8 + ')'; cx.lineWidth = 1 + t.life * 3; cx.stroke(); }
    trail = trail.filter(t => t.life > 0);
    if (scr === null || scr === 'pause') { hud(); $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20); $('#net').textContent = G.mode === 'online' ? N.netLine() : ''; }
  }

  setSound(Snd.on); Look.icons(); lvNotes();
  window.addEventListener('resize', resize); resize(); newDemo();
  window.__ss = { G, S, N, startSolo, soloOver, view, get scr() { return scr; }, get cuts() { return cuts; }, myInput, setAuto(sk) { G.autoSk = sk; } };
  // a test helper: let the computer cook play my stall (never on unless a test turns it on)
  const _tick = tick; const tick2 = () => { if (G.autoSk != null && canCut()) { const c = S.auto(G.g, G.autoSk, G.amem || (G.amem = {})); if (c) cuts.push(...c); } _tick(); };
  D.loop(tick2, render);
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
