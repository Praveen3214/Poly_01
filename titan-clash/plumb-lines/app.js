/* Plumb Lines: the board, dragging pipes, the puzzle packs, races against the computer and online races
   (rollback via ../common/duel.js; only progress and "solved" travel between phones). */
(function () {
  'use strict';
  const D = window.Duel, R = window.PLR, LV = window.PL_LEVELS, { $, Snd } = D;
  const COLS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#f97316', '#a855f7', '#22d3ee', '#f472b6', '#a3e635', '#b07a4f', '#e5e7eb', '#14b8a6', '#fb7185', '#94a3b8'];
  const INK = '#0a1420';
  const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
  const shade = (hex, f) => { const v = parseInt(hex.slice(1), 16); const ch = s => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * (1 + f)))); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
  Snd.init('plines-sound');
  const rec = D.records('plines-rec');
  const done = D.ls.get('plines-done', {}) || {};
  $('#name').value = D.prof.name;
  $('#name').addEventListener('change', () => { D.prof.name = D.cleanName($('#name').value); $('#name').value = D.prof.name; D.saveProf(); N.sendMe(); });

  /* ---------- a board being solved ---------- */
  function Board(str) {
    const P = R.parse(str), n = P.n, N = n * n, K = P.ends.length, endOf = new Int8Array(N).fill(-1);
    P.ends.forEach((e, k) => { endOf[e[0]] = k; endOf[e[1]] = k; });
    return { str, n, N, K, ends: P.ends, sol: P.sol, endOf, paths: P.ends.map(() => []), undo: [], moves: 0, hints: 0 };
  }
  const adj = (B, a, b) => { const ax = a % B.n, ay = (a / B.n) | 0, bx = b % B.n, by = (b / B.n) | 0; return Math.abs(ax - bx) + Math.abs(ay - by) === 1; };
  const complete = (B, k) => { const p = B.paths[k]; return p.length > 1 && B.endOf[p[p.length - 1]] === k && p[p.length - 1] !== p[0]; };
  function owners(B) { const o = new Int8Array(B.N).fill(-1); B.paths.forEach((p, k) => { for (const c of p) o[c] = k; }); B.ends.forEach((e, k) => { o[e[0]] = k; o[e[1]] = k; }); return o; }
  function covered(B) { let n = 0; const o = new Uint8Array(B.N); B.paths.forEach(p => { if (p.length > 1) for (const c of p) o[c] = 1; }); B.ends.forEach(e => { o[e[0]] = 1; o[e[1]] = 1; }); for (const v of o) n += v; return n; }
  const joined = B => B.paths.reduce((a, p, k) => a + (complete(B, k) ? 1 : 0), 0);
  const isSolved = B => joined(B) === B.K && covered(B) === B.N;
  const progress = B => isSolved(B) ? 100 : Math.min(99, Math.floor((covered(B) - 2 * B.K) / (B.N - 2 * B.K) * 70 + joined(B) / B.K * 30));
  // cut other pipes where a new pipe runs through them
  function settle(B, base, k, path) {
    const on = new Set(path);
    B.paths = base.map((p, j) => { if (j === k) return path.slice(); const i = p.findIndex(c => on.has(c)); return i < 0 ? p : i <= 1 ? [] : p.slice(0, i); });
  }

  /* ---------- state ---------- */
  const G = { mode: '', B: null, S: null, me: 0, lv: 1, mem: {}, paused: false, ended: false, pack: 0, idx: 0, time: 0, solved: false, roundLoaded: -1, size: 6, onSize: 6, demo: null, fx: [] };
  window.__pl = { G, R, get scr() { return scr; }, get N() { return N; }, down: c => down(c), move: c => move(c), up: () => up(), isSolved, progress };
  const SCREENS = ['home', 'how', 'levels', 'cpuSet', 'online', 'pause', 'solved', 'over'];
  let scr = 'home';
  function show(id) { scr = id; for (const s of SCREENS) $('#' + s).hidden = s !== id; $('#hud').hidden = !(id === null || id === 'pause'); }

  /* ---------- sound ---------- */
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const SFX = {
    ui() { Snd.audio(); Snd.tone(620, 0, 0.07, 'triangle', 0.14); },
    step(len) { Snd.tone(320 + Math.min(len, 30) * 14, 0, 0.05, 'triangle', 0.05); },
    back() { Snd.tone(260, 0, 0.05, 'sine', 0.04); },
    cut() { Snd.tone(180, 0, 0.09, 'square', 0.04, 120); },
    join() { Snd.tone(mf(76), 0, 0.12, 'triangle', 0.12); Snd.tone(mf(83), 0.07, 0.2, 'triangle', 0.1); Snd.noise(0, 0.25, 0.05, 2500, 'highpass'); },
    nope() { Snd.tone(150, 0, 0.15, 'sawtooth', 0.06); },
    solve() { [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => Snd.tone(mf(m), i * 0.07, 0.45, 'triangle', 0.15)); },
    lose() { [67, 63, 60, 55].forEach((m, i) => Snd.tone(mf(m), i * 0.14, 0.45, 'sawtooth', 0.06)); },
    tick() { Snd.tone(880, 0, 0.08, 'square', 0.05); }
  };
  function setSound(on) { Snd.set(on); $('#sound').innerHTML = Look.icon(on ? 'sound' : 'mute') + 'Sound: ' + (on ? 'on' : 'off'); }
  setSound(Snd.on);
  let bannerT = 0;
  function banner(t, ms = 1600, color) { const b = $('#banner'); b.textContent = t; b.style.color = color || ''; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }
  let tipT = 0; function tip(t, ms = 2200) { $('#tip').textContent = t; clearTimeout(tipT); tipT = setTimeout(() => { $('#tip').textContent = ''; }, ms); }

  /* ---------- dragging pipe ---------- */
  let drag = null;
  const canPlay = () => G.B && scr === null && !G.solved && (G.mode === 'solo' || (G.S && G.S.ph === 'play' && G.roundLoaded === G.S.round));
  function down(c) {
    if (!canPlay() || c < 0) return;
    const B = G.B, e = B.endOf[c]; let k = -1, start = null;
    if (e >= 0) { k = e; start = [c]; }
    else for (let j = 0; j < B.K; j++) { const i = B.paths[j].indexOf(c); if (i >= 0) { k = j; start = B.paths[j].slice(0, i + 1); break; } }
    if (k < 0) return;
    drag = { k, base: B.paths.map(p => p.slice()), before: JSON.stringify(B.paths), path: start };
    drag.base[k] = []; settle(B, drag.base, k, start); SFX.step(start.length);
  }
  function stepTo(c) {
    const B = G.B, p = drag.path, last = p[p.length - 1];
    if (c === last) return true;
    if (!adj(B, last, c)) return false;
    const i = p.indexOf(c);
    if (i >= 0) { p.length = i + 1; settle(B, drag.base, drag.k, p); SFX.back(); return true; }
    if (p.length > 1 && B.endOf[last] === drag.k) return false;          // already joined
    const e = B.endOf[c];
    if (e >= 0 && e !== drag.k) return false;                           // someone else's tap
    const had = owners(B)[c];
    p.push(c); settle(B, drag.base, drag.k, p);
    if (e === drag.k) SFX.join(); else if (had >= 0 && had !== drag.k) SFX.cut(); else SFX.step(p.length);
    return true;
  }
  function move(c) {
    if (!drag || c < 0) return;
    const n = G.B.n;
    for (let g = 0; g < 2 * n; g++) {
      const last = drag.path[drag.path.length - 1]; if (last === c) return;
      const dx = c % n - last % n, dy = ((c / n) | 0) - ((last / n) | 0);
      const nx = Math.abs(dx) >= Math.abs(dy) ? last + Math.sign(dx) : last + Math.sign(dy) * n;
      if (!stepTo(nx)) { // try the other way round an obstacle
        const alt = Math.abs(dx) >= Math.abs(dy) ? (dy ? last + Math.sign(dy) * n : -1) : (dx ? last + Math.sign(dx) : -1);
        if (alt < 0 || !stepTo(alt)) return;
      }
    }
  }
  function up() {
    if (!drag) return; const B = G.B;
    if (JSON.stringify(B.paths) !== drag.before) { B.undo.push(JSON.parse(drag.before)); if (B.undo.length > 60) B.undo.shift(); B.moves++; }
    drag = null; checkDone();
  }
  function checkDone() {
    const B = G.B; if (!B || G.solved) return;
    if (isSolved(B)) { G.solved = true; onSolved(); return; }
    if (joined(B) === B.K) tip('Every pair is joined. Now fill every square!', 2600);
  }
  // pointer on the board
  const cv = $('#cv'), g = cv.getContext('2d');
  let L = { ox: 0, oy: 0, cs: 40, n: 6 }, ptr = null;
  function cellAt(x, y) { const n = L.n, cx = Math.floor((x - L.ox) / L.cs), cy = Math.floor((y - L.oy) / L.cs); return cx >= 0 && cy >= 0 && cx < n && cy < n ? cy * n + cx : -1; }
  cv.addEventListener('pointerdown', e => { Snd.audio(); if (!canPlay()) return; cv.setPointerCapture(e.pointerId); ptr = { x: e.clientX, y: e.clientY }; down(cellAt(e.clientX, e.clientY)); });
  cv.addEventListener('pointermove', e => { if (!drag) return; ptr = { x: e.clientX, y: e.clientY }; move(cellAt(e.clientX, e.clientY)); });
  const end = () => { ptr = null; up(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  $('#undoBtn').onclick = () => { const B = G.B; if (!B || !canPlay() || !B.undo.length) return; SFX.back(); B.paths = B.undo.pop(); };
  $('#resetBtn').onclick = () => { const B = G.B; if (!B || !canPlay()) return; if (B.paths.some(p => p.length)) { B.undo.push(B.paths.map(p => p.slice())); B.paths = B.paths.map(() => []); SFX.cut(); } };
  $('#hintBtn').onclick = () => {
    const B = G.B; if (!B || !canPlay() || G.mode !== 'solo') return;
    const same = (a, b) => a.length === b.length && (a.every((c, i) => c === b[i]) || a.every((c, i) => c === b[b.length - 1 - i]));
    const k = B.sol.findIndex((s, j) => !same(B.paths[j], s)); if (k < 0) return;
    B.undo.push(B.paths.map(p => p.slice())); settle(B, B.paths.map(p => p.slice()), k, B.sol[k]); B.hints++; SFX.join();
    G.fx.push({ t: 0, k, flash: 1 }); checkDone();
  };

  /* ---------- drawing ---------- */
  let W = 0, H = 0, dpr = 1;
  function resize() { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  window.addEventListener('resize', resize); resize();
  function layout(n, race) {
    const top = race ? 118 : 62, bot = 64, side = 14, size = Math.max(120, Math.min(W - side * 2, H - top - bot));
    L = { n, cs: size / n, ox: (W - size) / 2, oy: top + (H - top - bot - size) / 2 };
  }
  function background(t) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#11253a'); gr.addColorStop(1, '#0a1624'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(125,211,252,.06)'; g.lineWidth = 1; const s = 28, o = (t * 6) % s;
    g.beginPath(); for (let x = -o; x < W; x += s) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = -o; y < H; y += s) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
  }
  const ctr = c => [L.ox + (c % L.n + 0.5) * L.cs, L.oy + (((c / L.n) | 0) + 0.5) * L.cs];
  function rrect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function pipe(p, col, cs, flowing, t, dim) {
    if (p.length < 2) return;
    const pts = p.map(ctr), line = (w, style, dx = 0, dy = 0) => { g.lineWidth = w; g.strokeStyle = style; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)); g.stroke(); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    line(cs * 0.6, 'rgba(0,0,0,.35)', 0, cs * 0.06);
    line(cs * 0.58, INK);
    line(cs * 0.44, dim ? shade(col, -0.35) : col);
    // collars where pipe pieces meet
    g.lineCap = 'butt'; g.lineWidth = cs * 0.09; g.strokeStyle = shade(col, -0.4);
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], mx = (ax + bx) / 2, my = (ay + by) / 2, px = -(by - ay) / cs * 0.25 * cs, py = (bx - ax) / cs * 0.25 * cs; g.beginPath(); g.moveTo(mx - px * 1.05, my - py * 1.05); g.lineTo(mx + px * 1.05, my + py * 1.05); g.stroke(); }
    g.lineCap = 'round';
    line(cs * 0.1, 'rgba(255,255,255,.45)', -cs * 0.07, -cs * 0.07);
    if (flowing) { g.setLineDash([cs * 0.16, cs * 0.5]); g.lineDashOffset = -t * cs * 1.6; line(cs * 0.12, 'rgba(255,255,255,.55)'); g.setLineDash([]); }
  }
  function tap(c, k, joinedNow, cs, pulse) {
    const [x, y] = ctr(c), col = COLS[k % COLS.length], r = cs * 0.36 * (1 + pulse * 0.08);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x, y + cs * 0.06, r + cs * 0.04, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, r + cs * 0.04, 0, 7); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = shade(col, -0.35); g.lineWidth = cs * 0.05; g.beginPath(); g.arc(x, y, r * 0.72, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.18, -0.6, 0, 7); g.fill();
    g.fillStyle = INK; g.font = `900 ${Math.round(cs * 0.3)}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String.fromCharCode(65 + k), x, y + cs * 0.02);
    if (joinedNow) { g.strokeStyle = '#e0b04a'; g.lineWidth = cs * 0.06; g.beginPath(); g.arc(x, y, r + cs * 0.09, 0, 7); g.stroke(); }
  }
  function board(B, t, o = {}) {
    layout(B.n, o.race); const { ox, oy, cs, n } = L, size = cs * n;
    g.fillStyle = 'rgba(0,0,0,.35)'; rrect(ox - 8, oy - 4, size + 16, size + 16, 16); g.fill();
    g.fillStyle = '#e0b04a'; rrect(ox - 9, oy - 9, size + 18, size + 18, 16); g.fill();
    g.fillStyle = '#0f2133'; rrect(ox - 5, oy - 5, size + 10, size + 10, 12); g.fill();
    const own = owners(B);
    for (let c = 0; c < B.N; c++) { const x = ox + (c % n) * cs, y = oy + ((c / n) | 0) * cs; g.fillStyle = (c % n + ((c / n) | 0)) % 2 ? '#13283d' : '#112538'; g.fillRect(x, y, cs, cs); if (own[c] >= 0 && B.endOf[c] < 0) { g.fillStyle = rgba(COLS[own[c] % COLS.length], 0.16); g.fillRect(x, y, cs, cs); } }
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < n; i++) { g.moveTo(ox + i * cs, oy); g.lineTo(ox + i * cs, oy + size); g.moveTo(ox, oy + i * cs); g.lineTo(ox + size, oy + i * cs); } g.stroke();
    const solvedNow = o.solved;
    B.paths.forEach((p, k) => pipe(p, COLS[k % COLS.length], cs, complete(B, k) && (solvedNow || !o.still), t, o.dim));
    B.ends.forEach((e, k) => { const j = complete(B, k), pu = drag && drag.k === k ? 0.5 + 0.5 * Math.sin(t * 10) : 0; tap(e[0], k, j, cs, pu); tap(e[1], k, j, cs, pu); });
    if (drag && ptr) { g.fillStyle = rgba(COLS[drag.k % COLS.length], 0.25); g.beginPath(); g.arc(ptr.x, ptr.y, cs * 0.7, 0, 7); g.fill(); }
    if (solvedNow) { const a = Math.max(0, 1 - (o.since || 0) * 1.5); if (a > 0) { g.fillStyle = `rgba(255,255,255,${a * 0.35})`; rrect(ox - 5, oy - 5, size + 10, size + 10, 12); g.fill(); } }
  }
  // sparks when a puzzle is solved
  function confetti() { for (let i = 0; i < 90; i++) G.fx.push({ t: 0, x: W / 2 + (Math.random() - 0.5) * W * 0.4, y: H * 0.45, vx: (Math.random() - 0.5) * 520, vy: -250 - Math.random() * 420, c: COLS[i % 11], s: 4 + Math.random() * 5 }); }
  function drawFx(dt) { for (let i = G.fx.length - 1; i >= 0; i--) { const f = G.fx[i]; f.t += dt; if (f.flash) { if (f.t > 0.6) G.fx.splice(i, 1); continue; } f.vy += 700 * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.fillStyle = f.c; g.globalAlpha = Math.max(0, 1 - f.t / 1.8); g.fillRect(f.x, f.y, f.s, f.s * 0.6); g.globalAlpha = 1; if (f.t > 1.8) G.fx.splice(i, 1); } }

  /* ---------- puzzle packs ---------- */
  let tab = 0;
  const key = (p, i) => LV.packs[p].n + ':' + i;
  function fmt(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function drawLevels() {
    $('#tabs').innerHTML = LV.packs.map((p, i) => { const d = p.levels.filter((_, j) => done[key(i, j)]).length; return `<button class="b ${i === tab ? '' : 'alt'}" data-tab="${i}">${p.n}×${p.n} <small style="display:inline;margin:0 0 0 4px">${d}/${p.levels.length}</small></button>`; }).join('');
    const p = LV.packs[tab], first = p.levels.findIndex((_, j) => !done[key(tab, j)]);
    $('#lvs').innerHTML = p.levels.map((_, j) => { const d = done[key(tab, j)]; return `<button class="lv ${d ? 'done' : ''} ${j === first ? 'next' : ''}" data-i="${j}" aria-label="Puzzle ${j + 1}${d ? ', solved' : ''}">${j + 1}${d ? `<small>${fmt(d)}</small>` : ''}</button>`; }).join('');
    const all = LV.packs.reduce((a, q, i) => a + q.levels.filter((_, j) => done[key(i, j)]).length, 0);
    $('#packNote').textContent = `${all} of 125 solved. Puzzles get harder further along each set.`;
    $('#tabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { SFX.ui(); tab = +b.dataset.tab; drawLevels(); });
    $('#lvs').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { SFX.ui(); openLevel(tab, +b.dataset.i); });
  }
  function openLevel(p, i) {
    G.mode = 'solo'; G.pack = p; G.idx = i; G.B = Board(LV.packs[p].levels[i]); G.time = 0; G.solved = false; G.paused = false; G.fx = [];
    $('#title').textContent = `${LV.packs[p].n}×${LV.packs[p].n} · Puzzle ${i + 1}`; $('#race').hidden = true; $('#hintBtn').hidden = false;
    show(null); tip('Drag from a tap to its partner', 2500);
  }
  function onSolved() {
    SFX.solve(); confetti(); D.vib(60); G.solvedAt = performance.now();
    if (G.mode === 'solo') {
      const k = key(G.pack, G.idx), prev = done[k], t = Math.max(1, G.time / 60); if (!prev || t < prev) done[k] = t; D.ls.set('plines-done', done);
      $('#svLine').textContent = `${fmt(t)} · ${G.B.moves} moves${G.B.hints ? ` · ${G.B.hints} hint${G.B.hints > 1 ? 's' : ''}` : ''}`;
      $('#svBest').textContent = prev ? (t < prev ? `New best! (was ${fmt(prev)})` : `Your best: ${fmt(prev)}`) : '';
      const last = G.pack === LV.packs.length - 1 && G.idx === LV.packs[G.pack].levels.length - 1; $('#svNext').hidden = last;
      setTimeout(() => { if (G.mode === 'solo' && G.solved) show('solved'); }, 1100);
    } else banner('Solved!', 1400, '#86efac');
  }
  $('#svNext').onclick = () => { SFX.ui(); let p = G.pack, i = G.idx + 1; if (i >= LV.packs[p].levels.length) { p++; i = 0; } openLevel(p, i); };
  $('#svLevels').onclick = () => { SFX.ui(); G.mode = ''; tab = G.pack; drawLevels(); show('levels'); };

  /* ---------- races ---------- */
  const them = () => G.mode === 'online' ? (N.them && N.them.name || 'Friend') : 'Computer';
  const esc = t => String(t).replace(/[&<>"']/g, '');   // names go into HTML in the race bars
  function sizeButtons(el, get, set) { const draw = () => { el.innerHTML = [6, 7, 8].map(n => `<button class="b sm ${get() === n ? '' : 'alt'}" data-n="${n}">${n}×${n}</button>`).join(''); el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { SFX.ui(); set(+b.dataset.n); draw(); }); }; draw(); }
  sizeButtons($('#cpuSizes'), () => G.size, v => { G.size = v; });
  sizeButtons($('#onSizes'), () => G.onSize, v => { G.onSize = v; });
  function startRace(mode, S) {
    G.mode = mode; G.S = S; G.mem = {}; G.ended = false; G.solved = false; G.roundLoaded = -1; G.paused = false; G.fx = [];
    $('#race').hidden = false; $('#hintBtn').hidden = true; loadRound(); show(null);
  }
  function loadRound() {
    const S = G.S; if (!S || G.roundLoaded === S.round) return;
    G.roundLoaded = S.round; G.B = Board(R.puzzle(S, LV.race)); G.solved = false; drag = null;
    $('#title').textContent = `${S.n}×${S.n} · Round ${S.round + 1}`;
  }
  function onEvents(evs) {
    if (G.mode !== 'cpu' && G.mode !== 'online') return;
    for (const e of evs) {
      if (e.t === 'go') { SFX.tick(); banner('Go!', 900, '#86efac'); }
      else if (e.t === 'rend') { const w = e.i; setTimeout(() => { if (!G.mode) return; if (w !== G.me) { if (w >= 0) SFX.lose(); } banner(w < 0 ? 'Dead heat!' : w === G.me ? 'Round to you!' : `${them()} got there first`, 2200, w === G.me ? '#86efac' : w < 0 ? '' : '#fca5a5'); }, 300); }
      else if (e.t === 'end') setTimeout(() => matchOver(e.i), 900);
    }
  }
  function myInput() { const S = G.S, B = G.B; if (!S || !B || G.roundLoaded !== S.round || S.ph !== 'play') return 0; return R.encode(progress(B), G.solved, S.round); }
  document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { SFX.ui(); G.lv = +b.dataset.lv; G.me = 0; startRace('cpu', R.newMatch((crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1, G.size)); });
  function matchOver(w) {
    if (G.ended || !G.S) return; G.ended = true; const S = G.S, won = w === G.me;
    $('#ovHead').textContent = won ? 'You win the race!' : `${them()} wins`; $('#ovHead').style.color = won ? 'var(--brass)' : '#fca5a5';
    $('#ovScore').innerHTML = `<span style="color:var(--me)">${S.score[G.me]}</span> – <span style="color:var(--them)">${S.score[1 - G.me]}</span>`;
    let line = '';
    if (G.mode === 'cpu') { const r = rec.solo('lv' + G.lv + ':' + S.n, won); line = `Against the ${['relaxed', 'normal', 'sharp'][G.lv]} computer on ${S.n}×${S.n}: ${r.w} won, ${r.l} lost.`; }
    else if (N.them && N.them.id) { const r = rec.friend(N.them.id, N.them.name, won); line = `Your races against ${N.them.name}: ${r.w} won, ${r.l} lost.`; }
    $('#ovRec').textContent = line; $('#ovAgain').disabled = false; $('#ovWait').hidden = true;
    if (won) SFX.solve(); else SFX.lose(); show('over');
  }
  $('#ovAgain').onclick = () => { SFX.ui(); if (G.mode === 'cpu') startRace('cpu', R.newMatch((crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1, G.S.n)); else if (G.mode === 'online') { $('#ovAgain').disabled = true; $('#ovWait').hidden = false; N.ready(); } };
  $('#ovMenu').onclick = () => { SFX.ui(); toMenu(); };

  const N = D.Online({
    app: 'plumb-lines-v1', proto: 1, game: 'Plumb Lines', invite: 'Race me in Plumb Lines!',
    makeStart: () => ({ n: G.onSize }),
    onPeer(side) { $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onSizes').style.display = side === 0 ? '' : 'none'; $('#sizeNote').textContent = side === 0 ? 'Board size' : 'Your friend picks the board size'; lobbyNote(); },
    onMsg(m) { if (m.t === 'them' || m.t === 'ready') lobbyNote(); },
    onGone(t) { const was = G.mode === 'online' && scr !== 'online'; G.S = null; if (G.mode === 'online') { G.mode = ''; G.B = null; show('online'); N.screen(); $('#onReady').hidden = true; } N.status(t, 1); if (was) newDemo(); },
    onStart(m) {
      const n = [6, 7, 8].includes(m.n) ? m.n : 6; G.me = N.side;
      startRace('online', R.newMatch(m.seed, n));
      return { state: G.S, step: R.step, onEvents };
    }
  });
  function lobbyNote() {
    const fn = N.them && N.them.name || 'Your friend', r = N.them && N.them.id && rec.r.f[N.them.id];
    $('#onRec').textContent = r ? `Your races against ${fn}: ${r.w} won, ${r.l} lost.` : '';
    if (scr === 'online' && N.peer) N.status(N.readyMe ? `Waiting for ${fn} to be ready…` : N.readyThem ? `${fn} is ready. Tap “I'm ready”.` : `Connected to ${fn}. Tap “I'm ready” to start.`);
  }
  $('#onReady').onclick = () => { SFX.ui(); $('#onReady').disabled = true; N.ready(); lobbyNote(); };
  $('#onBack').onclick = () => { SFX.ui(); N.leave(); G.mode = ''; $('#onReady').hidden = true; show('home'); };

  /* ---------- menus ---------- */
  $('#goLevels').onclick = () => { SFX.ui(); drawLevels(); show('levels'); };
  $('#goOnline').onclick = () => { SFX.ui(); show('online'); N.screen(); };
  $('#goCpu').onclick = () => { SFX.ui(); show('cpuSet'); };
  $('#goHow').onclick = () => { SFX.ui(); show('how'); };
  $('#howBack').onclick = () => { SFX.ui(); show('home'); };
  $('#lvBack').onclick = () => { SFX.ui(); show('home'); };
  $('#cpuBack').onclick = () => { SFX.ui(); show('home'); };
  function pause() { SFX.ui(); $('#pauseNote').textContent = G.mode === 'online' ? 'The race keeps going while this menu is open.' : G.mode === 'solo' ? 'The clock is stopped.' : ''; if (G.mode !== 'online') G.paused = true; show('pause'); }
  $('#menuBtn').onclick = pause;
  $('#resume').onclick = () => { SFX.ui(); G.paused = false; show(null); };
  $('#sound').onclick = () => { setSound(!Snd.on); SFX.ui(); };
  $('#quit').onclick = () => { SFX.ui(); const m = G.mode; if (m === 'solo') { G.mode = ''; tab = G.pack; drawLevels(); show('levels'); return; } toMenu(); };
  function toMenu() { if (G.mode === 'online') N.leave(); G.mode = ''; G.S = null; G.B = null; show('home'); newDemo(); }
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && scr === null) pause(); if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && scr === null) $('#undoBtn').click(); });

  /* ---------- the title board: a puzzle that solves itself ---------- */
  function newDemo() { const p = LV.packs[1 + ((Math.random() * 3) | 0)], s = p.levels[(Math.random() * p.levels.length) | 0]; G.demo = { B: Board(R.turn(s, (Math.random() * 8) | 0)), t: 0 }; }
  newDemo();
  function demoStep(dt) {
    const d = G.demo; d.t += dt; const B = d.B, total = B.sol.reduce((a, s) => a + s.length, 0), shown = Math.floor(d.t * 9);
    let left = shown; B.paths = B.sol.map(s => { const n = Math.max(0, Math.min(s.length, left)); left -= s.length; return n > 1 ? s.slice(0, n) : []; });
    if (shown > total + 30) newDemo();
  }

  /* ---------- the loop ---------- */
  function tick() {
    if (G.mode === 'solo' && !G.paused && !G.solved && scr === null) G.time++;
    if (G.mode === 'cpu' && G.S && !G.paused) { R.step(G.S, [myInput(), R.cpu(G.S, G.lv, G.mem)]); onEvents(G.S.ev); loadRound(); }
    else if (G.mode === 'online' && N.eng) { const S = N.tick(myInput()); if (S) { G.S = S; loadRound(); } }
  }
  let last = performance.now();
  function render(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); background(t);
    if (!G.mode || !G.B) { demoStep(dt); g.globalAlpha = 0.8; board(G.demo.B, t, { still: false }); g.globalAlpha = 1; return; }
    const S = G.S, race = G.mode === 'cpu' || G.mode === 'online';
    board(G.B, t, { race, solved: G.solved, since: G.solved ? (now - (G.solvedAt || now)) / 1000 : 0, still: !G.solved, dim: race && S && S.ph === 'ready' });
    drawFx(dt);
    const B = G.B;
    $('#stats').innerHTML = `Pipes <b>${joined(B)}/${B.K}</b> · Filled <b>${Math.round(covered(B) / B.N * 100)}%</b>` + (G.mode === 'solo' ? ` · <b>${fmt(G.time / 60)}</b>` : '');
    if (race && S) {
      const mine = G.roundLoaded === S.round ? progress(B) : 0, theirs = S.prog[1 - G.me];
      const dots = n => '<span class="dots">' + '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(R.WIN - n) + '</span>';
      $('#bMe>i').style.width = mine + '%'; $('#bMe span').innerHTML = `${esc(D.prof.name || 'You')} ${dots(S.score[G.me])} ${mine}%`;
      $('#bThem>i').style.width = theirs + '%'; $('#bThem span').innerHTML = `${esc(them())} ${dots(S.score[1 - G.me])} ${theirs}%`;
      if (S.ph === 'ready') { const s = Math.ceil((R.READY - S.pt) / 60); if (s !== G.cnt) { G.cnt = s; if (s > 0 && scr === null) { banner(String(s), 700); SFX.tick(); } } } else G.cnt = 0;
      $('#wait').hidden = !(G.mode === 'online' && N.stallT > 20);
      $('#net').textContent = G.mode === 'online' ? N.netLine() : '';
    } else $('#net').textContent = '';
  }
  D.loop(tick, render);
  const code = N.fromLink(); if (code) { show('online'); N.join(code, false); } else show('home');
})();
Look.icons();
