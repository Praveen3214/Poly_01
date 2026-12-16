/* Depth Charge: the screen. Draws both seas on one canvas, handles laying out the fleet and aiming,
   and runs games against the computer (cpu.js) or a friend online (rollback via ../common/duel.js).
   Before a game ends, everything drawn of the other side comes from DCS.view(): only what you may know. */
(function () {
  'use strict';
  const D = window.Duel, SIM = window.DCS, CPU = window.DCC, { $, Snd } = D;
  const { N: GN, NN, LENS, K, TORP, SONAR, CHARGE, SHOW_HIT } = SIM;
  const ME = '#fbbf24', FOE = '#fb7185', SONARC = '#5eead4';
  Snd.init('dcharge-sound');
  const rec = D.records('dcharge-rec');
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  /* ---------- sound ---------- */
  const SFX = {
    ui() { Snd.audio(); Snd.tone(520, 0, 0.06, 'square', 0.07); },
    aim() { Snd.tone(760, 0, 0.05, 'sine', 0.1); },
    lock() { Snd.tone(330, 0, 0.08, 'square', 0.08); Snd.tone(495, 0.08, 0.12, 'square', 0.08); },
    ping(v = 0.18) { Snd.tone(1250, 0, 0.55, 'sine', v, 1190); Snd.tone(1250, 0.22, 0.45, 'sine', v * 0.3, 1190); },
    launch() { Snd.noise(0, 0.35, 0.16, 1500, 'bandpass'); Snd.tone(230, 0, 0.3, 'sawtooth', 0.05, 90); },
    splash() { Snd.noise(0, 0.45, 0.16, 2600, 'highpass'); Snd.tone(300, 0, 0.2, 'sine', 0.06, 120); },
    hit(v = 1) { Snd.noise(0, 0.5, 0.38 * v, 520); Snd.tone(150, 0, 0.4, 'sawtooth', 0.18 * v, 42); },
    boom() { Snd.noise(0, 0.9, 0.5, 260); Snd.tone(92, 0, 0.8, 'sine', 0.35, 30); },
    sunk() { Snd.tone(72, 0.15, 1.2, 'sawtooth', 0.22, 28); Snd.noise(0.2, 1, 0.22, 180); },
    drop() { Snd.tone(180, 0, 0.12, 'triangle', 0.1, 120); },
    bad() { Snd.tone(160, 0, 0.12, 'square', 0.07); },
    win() { [523, 659, 784, 1047].forEach((f, i) => Snd.tone(f, i * 0.12, 0.3, 'triangle', 0.16)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => Snd.tone(f, i * 0.16, 0.34, 'triangle', 0.14)); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  let bannerT = 0;
  function banner(t, ms = 1600, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

  /* ---------- state ---------- */
  const G = { mode: '', S: null, me: 0, lv: 1, mem: null, paused: false, ended: false, lay: null, ready: false, streamN: 0, aim: null, fire: false, turnSeen: 0, tool: TORP, drag: null, note: '', noteT: 0, demo: null, run: 0, phSeen: '', cnt: 0, dbg: { foe: 0 } };
  const SCREENS = ['home', 'how', 'cpuSet', 'online', 'pause', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'your friend') : ['the Cadet', 'the Officer', 'the Captain'][G.lv];
  const Them = () => { const n = them(); return n[0].toUpperCase() + n.slice(1); };   // for the start of a sentence
  const rnd = m => Math.floor(Math.random() * m);
  const seed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  function begin(mode, S) {
    Object.assign(G, { mode, S, mem: { rs: seed() }, paused: false, ended: false, lay: SIM.randLayout(rnd), ready: false, streamN: 0, aim: null, fire: false, turnSeen: 0, tool: TORP, drag: null, note: '', phSeen: '', cnt: 0 });
    G.run++; LAY = null; $('#banner').classList.remove('on'); show(null);
  }
  function note(t) { G.note = t; G.noteT = performance.now() + 1700; }

  /* ---------- canvas and layout ---------- */
  const cv = $('#cv'), g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, LAY = null;
  function resize() { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); LAY = null; }
  window.addEventListener('resize', resize); resize();
  function layout() {
    const cs = getComputedStyle($('#safe')), st = parseFloat(cs.paddingTop) || 0, sr = parseFloat(cs.paddingRight) || 0, sb = parseFloat(cs.paddingBottom) || 0, sl = parseFloat(cs.paddingLeft) || 0;
    const top = Math.max(8, st) + 50, pad = 10, cap = 22, lab = 15, place = !!G.S && G.S.ph === 'place', L = { port: H >= W, place };
    if (L.port) {
      const stH = 44, botMin = place ? 66 : 204, bot = Math.max(6, sb);
      const s = Math.floor(Math.min(W - 2 * pad - lab - sl - sr, H - top - cap - lab - stH - botMin - bot - 4));
      L.big = { x: Math.round((W - s + lab) / 2), y: top + cap + lab, s };
      L.status = { x: pad, y: L.big.y + s + 2, w: W - 2 * pad, h: stH };
      const y1 = L.status.y + stH + 2, h1 = H - bot - y1;
      if (place) { L.small = null; L.ctl = { x: pad, y: y1 + Math.min(30, (h1 - 60) / 3), w: W - 2 * pad, wide: true }; }
      else {
        const ss = Math.floor(Math.min(h1 - cap - 2, (W - sl - sr) * 0.47)), dy = Math.max(0, Math.min(44, (h1 - Math.max(ss + cap, 200)) / 2));
        L.small = { x: pad + sl + 2, y: y1 + cap + dy, s: ss };
        const cx = L.small.x + ss + 10; L.ctl = { x: cx, y: y1 + 2 + dy, w: W - sr - pad - cx };
      }
    } else {
      const bot = Math.max(8, sb), s = Math.floor(Math.min(H - top - cap - lab - bot, W * 0.5));
      L.big = { x: pad + sl + lab, y: top + cap + lab, s };
      const x1 = L.big.x + s + 16, w1 = W - sr - pad - x1;
      L.status = { x: x1, y: top, w: w1, h: 44 };
      if (place) { L.small = null; L.ctl = { x: x1, y: top + 70, w: w1, wide: true }; }
      else { const ss = Math.floor(Math.min(H - top - 48 - cap - bot, w1 * 0.5)); L.small = { x: W - sr - pad - ss, y: top + 48 + cap, s: ss }; L.ctl = { x: x1, y: top + 50, w: w1 - ss - 12 }; }
    }
    const se = $('#status').style, ce = $('#ctl').style;
    se.left = L.status.x + 'px'; se.top = L.status.y + 'px'; se.width = L.status.w + 'px'; se.height = L.status.h + 'px';
    ce.left = L.ctl.x + 'px'; ce.top = L.ctl.y + 'px'; ce.width = L.ctl.w + 'px'; $('#ctl').classList.toggle('wide', !!L.ctl.wide);
    for (const id of ['tTorp', 'tSonar', 'tCharge', 'fire']) $('#' + id).hidden = place;
    $('#shuffle').hidden = $('#ready').hidden = !place;
    return L;
  }
  const cellAt = (R, x, y) => { if (!R) return -1; const c = R.s / GN, cx = Math.floor((x - R.x) / c), cy = Math.floor((y - R.y) / c); return cx >= 0 && cx < GN && cy >= 0 && cy < GN ? cy * GN + cx : -1; };
  const cellXY = (R, c) => ({ x: R.x + (c % GN + 0.5) * R.s / GN, y: R.y + (((c / GN) | 0) + 0.5) * R.s / GN });

  /* ---------- drawing ---------- */
  function rr(q, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); q.beginPath(); q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); }
  const back = f => { f = Math.max(0, Math.min(1, f)); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(f - 1, 3) + c1 * Math.pow(f - 1, 2); };
  function background(t) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#07303f'); gr.addColorStop(1, '#041a24'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.lineWidth = 2; g.strokeStyle = 'rgba(120,220,240,0.045)';
    for (let i = 0; i < 9; i++) { g.beginPath(); const yy = H * (i + 0.5) / 9; for (let x = 0; x <= W; x += 24) { const y = yy + Math.sin(x * 0.012 + t * 0.5 + i * 1.7) * 9 + Math.sin(x * 0.031 - t * 0.35 + i) * 4; if (x) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  }
  function drawSub(q, R, k, c0, o, style, col) {
    const c = R.s / GN, len = LENS[k], L = len * c, m = c * 0.16, hh = c - 2 * m;
    q.save(); q.translate(R.x + (c0 % GN) * c, R.y + ((c0 / GN) | 0) * c); if (o) q.transform(0, 1, 1, 0, 0, 0);
    if (style === 'wreck') {
      rr(q, m, m, L - 2 * m, hh, hh / 2); q.fillStyle = 'rgba(3,12,18,.5)'; q.fill();
      q.setLineDash([c * 0.16, c * 0.11]); q.lineWidth = Math.max(1.5, c * 0.065); q.strokeStyle = col; q.stroke(); q.setLineDash([]);
    } else {
      if (style === 'lift') { q.shadowColor = '#000a'; q.shadowBlur = c * 0.3; q.shadowOffsetY = c * 0.12; }
      q.fillStyle = '#0f1b29'; q.beginPath(); q.moveTo(m * 1.3, c / 2); q.lineTo(m * 0.25, c * 0.22); q.lineTo(m * 0.25, c * 0.78); q.closePath(); q.fill();
      rr(q, m * 0.8, m, L - 1.6 * m, hh, hh / 2);
      const gr = q.createLinearGradient(0, m, 0, m + hh); gr.addColorStop(0, style === 'bad' ? '#7f1d1d' : '#5b6b82'); gr.addColorStop(1, style === 'bad' ? '#450a0a' : '#1e293b'); q.fillStyle = gr; q.fill();
      q.shadowColor = 'transparent'; q.lineWidth = Math.max(1, c * 0.05); q.strokeStyle = '#060d16'; q.stroke();
      q.fillStyle = col; rr(q, L - m - c * 0.44, m + hh * 0.14, c * 0.13, hh * 0.72, c * 0.05); q.fill();
      rr(q, L / 2 - c * 0.21, c / 2 - hh * 0.25, c * 0.42, hh * 0.5, hh * 0.2); q.fillStyle = '#7c8aa0'; q.fill(); q.stroke();
      q.fillStyle = col; q.beginPath(); q.arc(L / 2, c / 2, hh * 0.11, 0, 7); q.fill();
      q.strokeStyle = 'rgba(255,255,255,.25)'; q.lineWidth = Math.max(1, c * 0.04); q.beginPath(); q.moveTo(m * 2, m + hh * 0.22); q.lineTo(L - m * 2.4, m + hh * 0.22); q.stroke();
    }
    q.restore();
  }
  function miss(q, x, y, c, sc) { q.lineWidth = Math.max(1.5, c * 0.075); q.strokeStyle = 'rgba(255,255,255,.85)'; q.beginPath(); q.arc(x, y, c * 0.2 * sc, 0, 7); q.stroke(); q.fillStyle = 'rgba(255,255,255,.55)'; q.beginPath(); q.arc(x, y, c * 0.055 * sc, 0, 7); q.fill(); }
  function hit(q, x, y, c, sc) {
    q.fillStyle = 'rgba(4,9,14,.5)'; q.beginPath(); q.arc(x, y, c * 0.38, 0, 7); q.fill();
    q.beginPath(); for (let i = 0; i < 16; i++) { const r = (i & 1 ? 0.16 : 0.35) * c * sc, a = i * Math.PI / 8 - Math.PI / 2; if (i) q.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else q.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } q.closePath();
    q.fillStyle = '#fb923c'; q.fill(); q.lineWidth = Math.max(1, c * 0.045); q.strokeStyle = '#7c2d12'; q.stroke();
    q.fillStyle = '#fde047'; q.beginPath(); q.arc(x, y, c * 0.1 * sc, 0, 7); q.fill();
  }
  function areaRect(R, c) { const cc = R.s / GN, x = c % GN, y = (c / GN) | 0, x0 = Math.max(0, x - 1), y0 = Math.max(0, y - 1), x1 = Math.min(GN - 1, x + 1), y1 = Math.min(GN - 1, y + 1); return [R.x + x0 * cc, R.y + y0 * cc, (x1 - x0 + 1) * cc, (y1 - y0 + 1) * cc]; }
  /* o: {t, labels, edge, sh, hide:Set, pop:{set, f}, subs:[{k,c,o,style,col}], notes, aim:{a,c,locked}, anim:{a,c,pt,hitCells:Set}, caption, afloat:[...], col} */
  function drawSea(q, R, o) {
    const s = R.s, c = s / GN, t = o.t || 0;
    rr(q, R.x - 4, R.y - 4, s + 8, s + 8, 10); q.fillStyle = '#03161d'; q.fill();
    q.save(); rr(q, R.x, R.y, s, s, 6); const gr = q.createLinearGradient(0, R.y, 0, R.y + s); gr.addColorStop(0, '#0f5266'); gr.addColorStop(1, '#0a3546'); q.fillStyle = gr; q.fill(); q.clip();
    q.lineWidth = Math.max(1, c * 0.07); q.strokeStyle = 'rgba(160,238,255,0.075)';
    for (let i = 0; i < 6; i++) { q.beginPath(); const yy = R.y + s * (i + 0.5) / 6; for (let j = 0; j <= 16; j++) { const x = R.x + s * j / 16, y = yy + Math.sin(j * 0.45 + t * 0.7 + i * 1.9) * c * 0.2 + Math.sin(j * 1.1 - t * 0.5 + i) * c * 0.07; if (j) q.lineTo(x, y); else q.moveTo(x, y); } q.stroke(); }
    q.strokeStyle = 'rgba(200,240,250,0.17)'; q.lineWidth = 1; q.beginPath(); for (let i = 1; i < GN; i++) { q.moveTo(R.x + i * c, R.y); q.lineTo(R.x + i * c, R.y + s); q.moveTo(R.x, R.y + i * c); q.lineTo(R.x + s, R.y + i * c); } q.stroke();
    // sonar notes sit under the markers
    if (o.notes) for (let i = 0; i < o.notes.length; i += 3) {
      if (o.hideNote === i) continue;
      const [ax, ay, aw, ah] = areaRect(R, o.notes[i]); const left = o.notes[i + 1] > 0; q.globalAlpha = left ? 1 : 0.4; q.fillStyle = 'rgba(94,234,212,.07)'; q.fillRect(ax, ay, aw, ah);
      q.setLineDash([c * 0.14, c * 0.12]); q.lineWidth = Math.max(1.5, c * 0.05); q.strokeStyle = 'rgba(94,234,212,.8)'; rr(q, ax + 2, ay + 2, aw - 4, ah - 4, c * 0.2); q.stroke(); q.setLineDash([]); q.globalAlpha = 1;
    }
    for (const u of o.subs || []) drawSub(q, R, u.k, u.c, u.o, u.style, u.col);
    for (let cell = 0; cell < NN; cell++) {
      const v = o.sh ? o.sh[cell] : 0; if (!v || (o.hide && o.hide.has(cell))) continue;
      const p = cellXY(R, cell), sc = o.pop && o.pop.set.has(cell) ? back(o.pop.f) : 1;
      if (v === 1) miss(q, p.x, p.y, c, sc); else hit(q, p.x, p.y, c, sc);
    }
    if (o.aim) {
      const a = o.aim, p = cellXY(R, a.c), pulse = a.locked ? 1 : 1 + Math.sin(t * 6) * 0.08, col = a.a === SONAR ? SONARC : a.a === CHARGE ? '#fb923c' : ME;
      if (a.a !== TORP) { const [ax, ay, aw, ah] = areaRect(R, a.c); q.fillStyle = a.a === SONAR ? 'rgba(94,234,212,.2)' : 'rgba(251,146,60,.24)'; q.fillRect(ax, ay, aw, ah); q.lineWidth = Math.max(2, c * 0.07); q.strokeStyle = col; q.strokeRect(ax + 1.5, ay + 1.5, aw - 3, ah - 3); }
      q.lineWidth = Math.max(2, c * 0.075); q.strokeStyle = col; q.beginPath(); q.arc(p.x, p.y, c * 0.33 * pulse, 0, 7); q.stroke();
      q.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { q.moveTo(p.x + dx * c * 0.2, p.y + dy * c * 0.2); q.lineTo(p.x + dx * c * 0.47, p.y + dy * c * 0.47); } q.stroke();
    }
    if (o.anim && o.anim.c >= 0) {
      const A = o.anim, p = cellXY(R, A.c), big = A.a === CHARGE;
      if (A.pt < SHOW_HIT) { if (A.a !== SONAR) { const f = A.pt / SHOW_HIT; q.lineWidth = Math.max(2, c * 0.08); q.strokeStyle = `rgba(255,236,170,${0.35 + f * 0.6})`; q.beginPath(); q.arc(p.x, p.y, c * (big ? 2.6 - f * 1.3 : 1.5 - f * 1.15), 0, 7); q.stroke(); } }
      else {
        const f = Math.min(1, (A.pt - SHOW_HIT) / 45);
        if (A.a === SONAR) { for (const d of [0, 0.3]) { const ff = Math.max(0, Math.min(1, f * 1.3 - d)); if (ff <= 0 || ff >= 1) continue; q.lineWidth = Math.max(2, c * 0.09); q.strokeStyle = `rgba(94,234,212,${1 - ff})`; q.beginPath(); q.arc(p.x, p.y, c * (0.2 + ff * 1.9), 0, 7); q.stroke(); } }
        else if (f < 1) for (const cell of A.cells) { const pp = cellXY(R, cell), h = A.hitCells.has(cell); q.lineWidth = Math.max(2, c * 0.08); q.strokeStyle = h ? `rgba(253,186,116,${1 - f})` : `rgba(255,255,255,${0.8 * (1 - f)})`; q.beginPath(); q.arc(pp.x, pp.y, c * (0.25 + f * (h ? 0.75 : 0.5)), 0, 7); q.stroke(); }
      }
    }
    q.restore();
    rr(q, R.x, R.y, s, s, 6); q.lineWidth = 2; q.strokeStyle = o.edge || '#2f7f97'; q.stroke();
    // each sonar note: how many sub squares in its block are still unhit, shown on the block's corner
    if (o.notes) for (let i = 0; i < o.notes.length; i += 3) {
      if (o.hideNote === i) continue;
      const [ax, ay] = areaRect(R, o.notes[i]), n = o.notes[i + 1], r = Math.max(7.5, c * 0.24), bx = Math.max(R.x + 2, ax + 2), by = Math.max(R.y + 2, ay + 2);
      q.fillStyle = n ? '#065f58' : '#0b2f3d'; q.beginPath(); q.arc(bx, by, r, 0, 7); q.fill(); q.lineWidth = 1.5; q.strokeStyle = n ? SONARC : 'rgba(94,234,212,.45)'; q.stroke();
      q.fillStyle = n ? '#eafffb' : 'rgba(209,255,247,.6)'; q.font = `900 ${Math.round(r * 1.4)}px Nunito,sans-serif`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(String(n), bx, by + 1);
    }
    const lab = o.labels ? 15 : 0;
    if (o.labels) {
      q.fillStyle = '#9cc4d0'; q.font = '800 11px Nunito,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
      for (let i = 0; i < GN; i++) { q.fillText(String.fromCharCode(65 + i), R.x + (i + 0.5) * c, R.y - 9); q.fillText(String(i + 1), R.x - 10, R.y + (i + 0.5) * c + 1); }
    }
    if (o.caption) {
      q.fillStyle = '#d9f1f7'; q.font = '900 13px Nunito,sans-serif'; q.textAlign = 'left'; q.textBaseline = 'alphabetic'; q.fillText(o.caption, R.x, R.y - lab - 7);
      if (o.afloat) { let x = R.x + s; const u = 5, hgt = 8, y = R.y - lab - 15; for (let k = K - 1; k >= 0; k--) { const w = LENS[k] * u; x -= w; rr(q, x, y, w, hgt, 4); if (o.afloat[k]) { q.fillStyle = o.col; q.fill(); } else { q.lineWidth = 1.5; q.strokeStyle = 'rgba(255,255,255,.4)'; q.stroke(); } x -= 5; } }
    }
  }
  const overlapAt = (L, k) => { const mine = new Set(SIM.cells(L[k].c, L[k].o, LENS[k])); return L.some((s, j) => j !== k && SIM.cells(s.c, s.o, LENS[j]).some(c => mine.has(c))); };

  /* what to draw of each sea, from one side's point of view */
  function seaOpts(S, me, t, reveal) {
    const V = SIM.view(S, me), show = S.ph === 'show', before = show && S.pt < SHOW_HIT, f = show ? (S.pt - SHOW_HIT) / 22 : 1;
    const foe = { t, labels: true, sh: V.sh, notes: V.notes, subs: V.wrecks.map(w => ({ k: w.k, c: w.c, o: w.o, style: 'wreck', col: FOE })), caption: 'ENEMY SEA', afloat: V.esunk.map(v => !v), col: FOE };
    const own = { t, sh: V.mine.sh, subs: V.mine.subs.map((u, k) => ({ k, c: u.c, o: u.o, style: V.mine.sunk[k] ? 'wreck' : '', col: ME })), caption: 'YOUR SEA', afloat: V.mine.sunk.map(v => !v), col: ME, edge: '#8a6a1a' };
    if (show && V.last) {
      const A = V.last; foe.anim = { a: A.a, c: A.c, pt: S.pt, cells: A.nw, hitCells: new Set(A.nw.filter(c => V.sh[c] >= 2)) };
      if (before) { foe.hide = new Set(A.nw); if (A.a === SONAR) foe.hideNote = V.notes.length - 3; if (A.s) { foe.subs = foe.subs.filter(u => !(A.s >> u.k & 1)); foe.afloat = foe.afloat.map((v, k) => v || !!(A.s >> k & 1)); } }
      else foe.pop = { set: new Set(A.nw), f };
    }
    if (show && V.mine.last) {
      const A = V.mine.last; own.anim = { a: A.a, c: A.c, pt: S.pt, cells: A.nw, hitCells: new Set(A.nw.filter(c => V.mine.sh[c] >= 2)) };
      if (before) { own.hide = new Set(A.nw); if (A.s) { own.subs.forEach(u => { if (A.s >> u.k & 1) u.style = ''; }); own.afloat = own.afloat.map((v, k) => v || !!(A.s >> k & 1)); } }
      else own.pop = { set: new Set(A.nw), f };
    }
    if (reveal) foe.subs = S.subs[1 - me].map((u, k) => ({ k, c: u.c, o: u.o, style: S.sunk[1 - me][k] ? 'wreck' : '', col: FOE }));
    return { V, foe, own };
  }

  /* ---------- status text ---------- */
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const lenOf = mask => { for (let k = 0; k < K; k++) if (mask >> k & 1) return LENS[k]; return 0; };
  function mineLine(A) {
    if (!A) return '';
    const pre = A.auto ? 'Out of time, random shot: ' : '';
    if (A.a === SONAR) return A.n ? `Sonar: ${plural(A.n, 'sub square')} in there` : 'Sonar: nothing in there';
    if (A.s) return pre + `You sank a ${lenOf(A.s)}-long sub!`;
    if (A.a === CHARGE) return A.h ? `Depth charge: ${plural(A.h, 'hit')}!` : 'Depth charge: no hits';
    return pre + (A.h ? 'Hit!' : 'Miss');
  }
  function theirLine(A) {
    if (!A) return ''; const n = Them();
    if (A.a === SONAR) return `${n} used sonar`;
    if (A.s) return `${n} sank your ${lenOf(A.s)}-long sub`;
    if (A.a === CHARGE) return A.h ? `${n}'s depth charge: ${plural(A.h, 'hit')} on you` : `${n}'s depth charge missed`;
    return A.h ? `${n} hit your sub` : `${n} missed`;
  }
  function statusText(S, V) {
    if (S.ph === 'place') return V.lock || G.ready ? ['Fleet hidden', `Waiting for ${them()}…`] : ['Hide your subs', 'Drag a sub to move it. Tap it to turn it.'];
    if (S.ph === 'aim') {
      const l2 = V.themLock ? `${Them()} is locked in` : '';
      if (V.lock || G.fire) return ['Locked in', V.themLock ? '' : `Waiting for ${them()}…`];
      if (G.aim) return [G.aim.a === SONAR ? 'Press Ping to lock in' : G.aim.a === CHARGE ? 'Press Drop to lock in' : 'Press Fire to lock in', l2];
      return [G.tool === SONAR ? 'Pick the middle of a 3×3 block to scan' : G.tool === CHARGE ? 'Pick the middle of a 3×3 block to blast' : 'Pick a square on the enemy sea', l2];
    }
    if (S.ph === 'show') {
      if (S.pt < SHOW_HIT) return [V.last.a === SONAR ? 'Sonar ping…' : V.last.a === CHARGE ? 'Depth charge away…' : 'Torpedo away…', ''];
      return [mineLine(V.last), theirLine(V.mine.last)];
    }
    return ['', ''];
  }
  const txt = {}; function setText(id, v, html) { if (txt[id] === v) return; txt[id] = v; const el = $('#' + id); if (html) el.innerHTML = v; else el.textContent = v; }
  function setFlag(id, key, v) { const k = id + ':' + key; if (txt[k] === v) return; txt[k] = v; const el = $('#' + id); if (key === 'disabled') el.disabled = v; else el.classList.toggle(key, v); }

  /* ---------- events from the game ---------- */
  const cur = () => G.mode === 'online' && N.eng ? N.eng.S : G.S;
  function onEvents(evs) {
    if (G.mode !== 'cpu' && G.mode !== 'online') return;
    const run = G.run, later = (ms, f) => setTimeout(() => { if (G.run === run && G.mode) f(); }, ms);
    for (const e of evs) {
      if (e.t === 'start') { banner('Dive!', 1100, '#86efac'); SFX.ping(); }
      else if (e.t === 'res') {
        const S = cur(); if (!S) continue; const A = S.last[G.me], B = S.last[1 - G.me]; if (!A || !B) continue;
        if (A.a === SONAR) SFX.ping(); else if (A.a === CHARGE) SFX.drop(); else SFX.launch();
        later(300, () => {
          if (A.a === CHARGE) SFX.boom(); else if (A.a === TORP) { if (A.h) SFX.hit(); else SFX.splash(); }
          if (B.h) { if (A.a === SONAR || (A.a === TORP && !A.h)) SFX.hit(0.6); D.vib(B.s ? [60, 40, 120] : 50); }
          if (A.s || B.s) later(250, () => SFX.sunk());
          if (A.s) banner(`You sank a ${lenOf(A.s)}-long sub!`, 1300, '#86efac'); else if (B.s) banner(`${Them()} sank your ${lenOf(B.s)}-long sub`, 1300, '#fca5a5');
        });
      }
      else if (e.t === 'end') { const w = e.i; later(700, () => matchOver(w)); }
    }
  }

  /* ---------- starting games, the end screen ---------- */
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); G.lv = +b.dataset.lv; G.me = 0; begin('cpu', SIM.newMatch(seed())); });
  function mini(id, opts) { const c = $('#' + id), w = c.clientWidth || 150, r = Math.min(2, window.devicePixelRatio || 1); c.width = c.height = Math.round(w * r); const q = c.getContext('2d'); q.setTransform(r, 0, 0, r, 0, 0); q.clearRect(0, 0, w, w); opts.labels = false; opts.caption = ''; opts.anim = null; opts.hide = null; opts.pop = null; drawSea(q, { x: 4, y: 4, s: w - 8 }, opts); }
  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, me = G.me, won = w === 2 ? undefined : w === me;
    $('#ovHead').textContent = w === 2 ? 'Draw!' : won ? 'You win!' : `${Them()} wins`; $('#ovHead').style.color = w === 2 ? '#e2e8f0' : won ? 'var(--amber)' : '#fca5a5';
    $('#ovCapA').textContent = G.mode === 'online' ? `${Them()}'s sea` : 'Enemy sea';
    $('#ovLine').textContent = (w === 2 ? 'Both fleets went down on the same turn. ' : '') + `Turns played: ${S.turn}.`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv, won); line = `Against ${them()}: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your games against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.win(); else if (won === false) SFX.lose();
    show('over'); const o = seaOpts(S, me, 0, true); mini('ovA', o.foe); mini('ovB', o.own);
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') begin('cpu', SIM.newMatch(seed())); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  /* ---------- online ---------- */
  const N = D.Online({
    app: 'depth-charge-v1', proto: 1, game: 'Depth Charge', invite: 'Hunt my subs in Depth Charge!',
    onPeer() { $('#onReady').hidden = false; $('#onReady').disabled = false; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { G.S = null; G.run++; if (G.mode === 'online') { G.mode = ''; show('online'); N.screen(); $('#onReady').hidden = true; newDemo(); } N.status(t, 1); },
    onStart(m) { G.me = N.side; begin('online', SIM.newMatch(m.seed)); return { state: G.S, step: SIM.step, onEvents }; }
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
  $('#goCpu').onclick = () => { SFX.ui(); const s = rec.r.solo, parts = ['Cadet', 'Officer', 'Captain'].map((n, i) => s['lv' + i] ? `${n} ${s['lv' + i].w}–${s['lv' + i].l}` : '').filter(Boolean); $('#cpuRec').textContent = parts.length ? 'Your wins and losses: ' + parts.join(' · ') : ''; show('cpuSet'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { if (scr !== null) return; SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The game keeps going while this menu is open.' : 'The timer is stopped.'; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.run++; show('home'); newDemo(); }

  /* ---------- laying out the fleet ---------- */
  function endDrag(cancel) {
    const d = G.drag; if (!d) return; G.drag = null; const u = G.lay[d.k];
    if (cancel || (d.moved && overlapAt(G.lay, d.k))) { if (d.moved && !cancel) { SFX.bad(); note('Subs can\'t overlap.'); } G.lay[d.k] = d.orig; return; }
    if (d.moved) { SFX.drop(); return; }
    // a tap: turn the sub about the square that was touched
    const len = LENS[d.k], o = 1 - u.o, px = d.cell % GN, py = (d.cell / GN) | 0, tries = [];
    for (const sh of [0, 1, -1, 2, -2, 3, -3]) for (const side of [0, 1, -1]) tries.push([sh, side]);
    for (const [sh, side] of tries) {
      let x = o ? px + side : px - d.idx + sh, y = o ? py - d.idx + sh : py + side;
      x = Math.max(0, Math.min(o ? GN - 1 : GN - len, x)); y = Math.max(0, Math.min(o ? GN - len : GN - 1, y));
      G.lay[d.k] = { c: y * GN + x, o }; if (!overlapAt(G.lay, d.k)) { SFX.aim(); return; }
    }
    G.lay[d.k] = d.orig; SFX.bad(); note('No room to turn it here.');
  }
  $('#shuffle').onclick = () => { if (G.ready || !G.S || G.S.ph !== 'place') return; SFX.ui(); endDrag(true); G.lay = SIM.randLayout(rnd); };
  $('#ready').onclick = () => { if (G.ready || !G.S || G.S.ph !== 'place') return; endDrag(true); G.ready = true; SFX.lock(); };

  /* ---------- pointer ---------- */
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', e => {
    if (scr !== null || !G.S || !LAY) return; Snd.audio(); const S = G.S, p = pos(e), cell = cellAt(LAY.big, p.x, p.y);
    if (S.ph === 'place') {
      if (G.ready || cell < 0) return;
      const k = G.lay.findIndex((u, j) => SIM.cells(u.c, u.o, LENS[j]).includes(cell)); if (k < 0) return;
      const u = G.lay[k]; G.drag = { k, cell, idx: SIM.cells(u.c, u.o, LENS[k]).indexOf(cell), orig: { c: u.c, o: u.o }, moved: false, id: e.pointerId, x: p.x, y: p.y };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (S.ph === 'aim') {
      if (cell < 0 || G.fire || S.lock[G.me] || G.turnSeen !== S.turn) return;
      if (G.tool === TORP && S.sh[G.me][cell] !== 0) { SFX.bad(); note('You already fired there.'); return; }
      G.aim = { a: G.tool, c: cell }; SFX.aim();
    }
  });
  cv.addEventListener('pointermove', e => {
    const d = G.drag; if (!d || e.pointerId !== d.id || !LAY) return; const p = pos(e), c = LAY.big.s / GN;
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < Math.max(8, c * 0.3)) return;
    const u = G.lay[d.k], len = LENS[d.k];
    let cx = Math.floor((p.x - LAY.big.x) / c), cy = Math.floor((p.y - LAY.big.y) / c);
    if (u.o) cy -= d.idx; else cx -= d.idx;
    cx = Math.max(0, Math.min(u.o ? GN - 1 : GN - len, cx)); cy = Math.max(0, Math.min(u.o ? GN - len : GN - 1, cy));
    d.moved = true; G.lay[d.k] = { c: cy * GN + cx, o: u.o };
  });
  const up = e => { if (G.drag && e.pointerId === G.drag.id) endDrag(e.type === 'pointercancel'); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  document.querySelectorAll('#ctl .tool').forEach(b => b.onclick = () => {
    const S = G.S, a = +b.dataset.a; if (!S || S.ph !== 'aim' || G.fire || S.lock[G.me]) return;
    if ((a === SONAR && !S.tools[G.me][0]) || (a === CHARGE && !S.tools[G.me][1])) return;
    SFX.ui(); G.tool = a; if (G.aim) { if (a === TORP && S.sh[G.me][G.aim.c] !== 0) G.aim = null; else G.aim.a = a; }
  });
  function fire() { const S = G.S; if (!S || S.ph !== 'aim' || !G.aim || G.fire || S.lock[G.me] || G.turnSeen !== S.turn) return; Snd.audio(); G.fire = true; SFX.lock(); }
  $('#fire').onclick = fire;
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && scr === null) pause(); else if ((e.key === 'Enter' || e.key === ' ') && scr === null && document.activeElement === document.body) { e.preventDefault(); fire(); } });

  /* ---------- the title sea: two computer fleets hunting each other ---------- */
  function newDemo() { G.demo = { S: SIM.newMatch(seed()), m: [{ rs: seed(), fast: true }, { rs: seed(), fast: true }], hold: 0 }; }
  newDemo();
  function demoTick() { const d = G.demo; if (d.S.ph === 'over') { if (++d.hold > 150) newDemo(); return; } SIM.step(d.S, [CPU.input(SIM.view(d.S, 0), 1, d.m[0]), CPU.input(SIM.view(d.S, 1), 1, d.m[1])]); }

  /* ---------- input for this tick ---------- */
  function myInput() {
    const S = G.S; if (!S) return 0; const me = G.me;
    if (S.ph === 'place') {
      if (S.lock[me]) return 0;
      if (!G.ready && S.pt >= SIM.PLACE_T) { endDrag(true); G.ready = true; }
      if (!G.ready) return 0;
      const i = G.streamN++ % K; return SIM.encPlace(i, G.lay[i].c, G.lay[i].o);   // one sub per tick, round and round, until the game has all four
    }
    if (S.ph === 'aim') { if (S.lock[me] || !G.aim || G.turnSeen !== S.turn) return 0; return SIM.encAim(G.aim.a, G.aim.c, G.fire, S.turn); }
    return 0;
  }
  function sync() {
    const S = G.S; if (!S) return;
    if (G.phSeen !== S.ph) { if (S.ph !== 'place') endDrag(true); if ((G.phSeen === 'place') !== (S.ph === 'place')) LAY = null; G.phSeen = S.ph; }
    if (S.ph === 'aim' && G.turnSeen !== S.turn) { G.turnSeen = S.turn; G.aim = null; G.fire = false; if ((G.tool === SONAR && !S.tools[G.me][0]) || (G.tool === CHARGE && !S.tools[G.me][1])) G.tool = TORP; }
  }

  /* ---------- the loop ---------- */
  function tick() {
    if (!G.mode) { demoTick(); return; }
    if (G.mode === 'cpu' && G.S && !G.paused) { SIM.step(G.S, [myInput(), CPU.input(SIM.view(G.S, 1), G.lv, G.mem)]); onEvents(G.S.ev); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(myInput()); if (S) G.S = S; }
    sync();
  }
  function render(now) {
    const t = now / 1000; g.setTransform(dpr, 0, 0, dpr, 0, 0); background(t); G.dbg.foe = 0;
    if (!G.mode || !G.S) {
      const d = G.demo, s = Math.floor(Math.min(W, H) * 0.86), o = seaOpts(d.S, 0, t, false).foe; o.labels = false; o.caption = '';
      g.globalAlpha = 0.9; drawSea(g, { x: (W - s) / 2, y: (H - s) / 2, s }, o); g.globalAlpha = 1; return;
    }
    if (!LAY) LAY = layout();
    const S = G.S, me = G.me, L = LAY, o = seaOpts(S, me, t, S.ph === 'over'), V = o.V;
    if (S.ph === 'place') {
      const lay = V.lock ? S.subs[me] : G.lay, d = G.drag;
      drawSea(g, L.big, { t, labels: true, caption: 'YOUR SEA', edge: '#8a6a1a', subs: lay.map((u, k) => ({ k, c: u.c, o: u.o, col: ME, style: d && d.k === k && d.moved ? (overlapAt(lay, k) ? 'bad' : 'lift') : '' })) });
    } else {
      if (S.ph === 'aim' && G.aim && G.turnSeen === S.turn) o.foe.aim = { a: G.aim.a, c: G.aim.c, locked: G.fire || !!V.lock };
      G.dbg.foe = S.ph === 'over' ? 0 : o.foe.subs.filter(u => u.style !== 'wreck').length;
      drawSea(g, L.big, o.foe); if (L.small) drawSea(g, L.small, o.own);
    }
    // the words and buttons
    const st = statusText(S, V), live = performance.now() < G.noteT;
    setText('st1', st[0]); setText('st2', live ? G.note : st[1]);
    $('#st2').style.color = live ? '#fde68a' : '';
    setText('title', S.ph === 'place' ? 'Hide your subs' : S.ph === 'over' ? 'Game over' : 'Turn ' + S.turn);
    const total = S.ph === 'place' ? SIM.PLACE_T : SIM.AIM_T, leftT = S.ph === 'place' || S.ph === 'aim' ? Math.max(0, total - S.pt) : 0, secs = Math.ceil(leftT / 60);
    $('#tbar>i').style.transform = `scaleX(${S.ph === 'show' ? 0 : leftT / total})`;
    const mineDone = S.ph === 'place' ? (G.ready || !!V.lock) : (G.fire || !!V.lock);
    setFlag('tbar', 'low', (S.ph === 'aim' && secs <= 3) || (S.ph === 'place' && secs <= 5));
    if ((S.ph === 'aim' && secs <= 3 || S.ph === 'place' && secs <= 3) && !mineDone && !G.paused) { if (secs !== G.cnt) { G.cnt = secs; if (secs > 0 && scr === null) SFX.ping(0.1); } } else G.cnt = 0;
    if (S.ph === 'place') { setFlag('ready', 'disabled', mineDone); setFlag('shuffle', 'disabled', mineDone); setText('ready', mineDone ? 'Ready ✓' : 'Ready'); }
    else {
      const can = S.ph === 'aim' && !mineDone, tl = S.tools[me];
      setText('nSonar', String(tl[0])); setText('nCharge', String(tl[1]));
      setFlag('tTorp', 'disabled', !can); setFlag('tSonar', 'disabled', !can || !tl[0]); setFlag('tCharge', 'disabled', !can || !tl[1]);
      setFlag('tTorp', 'on', G.tool === TORP); setFlag('tSonar', 'on', G.tool === SONAR); setFlag('tCharge', 'on', G.tool === CHARGE);
      const locked = S.ph === 'aim' && mineDone;
      setText('fire', locked ? 'Locked in' : G.tool === SONAR ? 'Ping' : G.tool === CHARGE ? 'Drop' : 'Fire'); setFlag('fire', 'locked', locked); setFlag('fire', 'disabled', !can || !G.aim);
    }
    $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
    setText('net', G.mode === 'online' ? N.netLine() : '');
  }
  window.__dc = {
    G, SIM, CPU, get scr() { return scr; }, get N() { return N; }, get L() { if (!LAY && G.S) LAY = layout(); return LAY; },
    xy(sea, c) { const L = window.__dc.L, R = sea === 'small' ? L.small : L.big, p = cellXY(R, c), r = cv.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top }; }
  };
  D.loop(tick, render);
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
Look.icons();
