/* Kanpur Kalesh: menus, controls, the guided start, objectives, the map, chatter and two-phone play. */
(function () {
  'use strict';
  const D = window.Duel, $ = D.$, Snd = D.Snd, W = window.KKW, G = window.KKSim, V = window.KKView, AC = window.KKActors, TK = window.KKTalk, Mu = window.MMMusic, PU = 256;
  const A = { scr: 'load', S: null, mode: '', me: 0, hold: false, onMode: 1, wp: null, route: null, tgt: null, evSeen: new Map(), log: [], fps: 60, stuck: 0, resetT: 0, tick: 0 };
  const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window, QS = new URLSearchParams(location.search);
  Snd.init('kalesh-sound');
  /* ---------- saved progress ---------- */
  const FRESH = () => ({ v: 3, sub: 1, pf: null, tut: 0, easy: 1, gfx: 1, tod: 0, big: 0, bub: 1, fails: {}, hints: {}, note: '' });
  let SAVE = D.ls.get('kalesh2-save', null); if (SAVE && SAVE.v === 2) { SAVE.v = 3; SAVE.sub = 1; if (SAVE.pf) G.mig(SAVE.pf); } /* a v2 save comes along as it is */ if (!SAVE || SAVE.v !== 3) { SAVE = FRESH(); try { if (localStorage.getItem('kalesh-save') != null) { localStorage.removeItem('kalesh-save'); SAVE.note = 'The city is all new, so your old Lal Bangla progress could not come along. Here is ₹200 to start again.'; SAVE.gift = 200; } } catch (e) {} }
  let savedT = 0; function save(show) { if (A.S && A.S.pf && A.mode === 'solo') { G.savePos(A.S); SAVE.pf = A.S.pf; } D.ls.set('kalesh2-save', SAVE); if (show) { $('#saved').classList.add('on'); clearTimeout(savedT); savedT = setTimeout(() => $('#saved').classList.remove('on'), 1400); } }
  const sfx = { ui: () => Snd.tone(660, 0, 0.06, 'triangle', 0.12), win: () => [523, 659, 784, 1047].forEach((f, i) => Snd.tone(f, i * 0.1, 0.18, 'triangle', 0.2)), fail: () => [330, 262, 196].forEach((f, i) => Snd.tone(f, i * 0.14, 0.22, 'sawtooth', 0.12)), coin: () => { Snd.tone(988, 0, 0.07, 'square', 0.1); Snd.tone(1319, 0.07, 0.12, 'square', 0.1); }, horn: two => { Snd.tone(two ? 620 : 420, 0, 0.28, 'square', 0.14); Snd.tone(two ? 780 : 520, 0, 0.28, 'square', 0.1); }, thud: v => Snd.noise(0, 0.16, Math.min(0.5, 0.15 + v / 60), 300), whistle: () => { Snd.tone(2100, 0, 0.12, 'sine', 0.14, 2500); Snd.tone(2300, 0.14, 0.2, 'sine', 0.14, 2000); }, boom: () => { Snd.noise(0, 0.5, 0.5, 500); Snd.tone(90, 0, 0.3, 'sine', 0.3, 40); },
    voice: (kind, n) => { const base = kind === 'cop' ? 150 : kind === 'cow' ? 110 : kind === 'dog' ? 320 : kind === 'goat' ? 480 : kind === 'f' ? 330 : 220, ty = kind === 'cow' ? 'sawtooth' : kind === 'dog' || kind === 'goat' ? 'square' : 'triangle', k = kind === 'cow' ? 1 : 3 + n % 3; for (let i = 0; i < k; i++) Snd.tone(base * (1 + ((n >> i) % 5) * 0.09), i * 0.075, kind === 'cow' ? 0.5 : 0.06, ty, 0.07, kind === 'cow' ? base * 0.8 : undefined); } };
  const KS = window.KKSound; function engine(on, sp, kind, gas) { if (on) KS.engine(true, sp, kind, gas); else KS.quiet(); }
  /* ---------- screens ---------- */
  const SCR = ['load', 'title', 'pause', 'result', 'shop', 'ask', 'over', 'online'];
  function show(s) { A.scr = s; for (const k of SCR) $('#' + k).hidden = k !== s; $('#hud').hidden = !(s === 'game' || s === 'pause' || s === 'result' || s === 'shop' || s === 'ask' || s === 'over') || !A.mode; $('#credit').hidden = !(s === 'title' || s === 'load' || s === 'pause'); if (s !== 'game') { $('#tour').hidden = true; $('#talk').hidden = true; } else tourShow(); }
  let toastT = 0; function toast(t, ms) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms || 2600); }
  function ask(text, yes) { const back = A.scr; $('#askT').textContent = text; show('ask'); $('#askY').onclick = () => { sfx.ui(); show(back); yes(); }; $('#askN').onclick = () => { sfx.ui(); show(back); }; }
  const chips = (id, get, set) => { const box = $('#' + id), upd = () => box.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', String(get()) === c.dataset.v)); box.querySelectorAll('.chip').forEach(c => { c.onclick = () => { sfx.ui(); set(+c.dataset.v); upd(); save(); }; }); upd(); return upd; };
  /* ---------- starting and stopping ---------- */
  let POI = null;
  function newSolo() { const b = new Uint32Array(1); crypto.getRandomValues(b); A.S = G.newGame({ solo: 1, seed: (b[0] % 2000000000) + 1, easy: SAVE.easy, pf: SAVE.pf || undefined, den: SAVE.lo ? 0 : SAVE.gfx }); G.setNight(A.S, SAVE.tod === 2); A.first = !SAVE.pf; if (SAVE.gift) { A.S.P[0].rs += SAVE.gift; A.S.pf.rs = A.S.P[0].rs; SAVE.gift = 0; } SAVE.pf = A.S.pf; A.me = 0; resetRun(); }
  function resetRun() { A.wp = null; A.route = null; A.tgt = null; A.evSeen.clear(); A.stuck = 0; A.hold = false; A.lastRes = null; bubbles.forEach(b => b.el.remove()); bubbles.length = 0; V.setRoute(null); V.setBeacons([]); V.camYaw = Math.atan2(POI.uy, POI.ux) + Math.PI + 0.35 * (POI.px * Math.cos(Math.atan2(POI.uy, POI.ux) + Math.PI / 2) + POI.py * Math.sin(Math.atan2(POI.uy, POI.ux) + Math.PI / 2) > 0 ? -1 : 1); V.camPitch = 0.2; }
  function demo() { A.mode = ''; newSoloDemo(); }
  function newSoloDemo() { A.S = G.newGame({ solo: 1, seed: 77, easy: 1 }); A.me = 0; resetRun(); }
  function play() { Snd.audio(); A.mode = 'solo'; newSolo(); show('game'); V.setTod(SAVE.tod); Mu.play('town'); if (SAVE.note) { toast(SAVE.note, 6000); SAVE.note = ''; save(); } if (A.first && !QS.has('noscene')) { A.first = false; scene(TK.SCENE.open); } if (touch && innerHeight > innerWidth && !SAVE.hints.rot) $('#rot').hidden = false; }
  function toTitle() { if (A.mode === 'online') N_.leave(); save(); A.mode = ''; newSoloDemo(); show('title'); Mu.play(''); engine(false, 0); titleNote(); }
  function titleNote() { const pf = SAVE.pf, n = pf ? Object.keys(pf.done).length : 0; $('#titleNote').textContent = pf ? '₹' + pf.rs + ' · ' + n + ' of ' + G.STORY + ' big jobs done · ' + pf.sm.length + ' golden samosas' : 'New here? Play starts with a two-minute tour.'; $('#bPlay').textContent = pf ? 'Continue' : 'Play'; }
  /* ---------- controls ---------- */
  const I = { jx: 0, jy: 0, btn: {}, key: {}, latch: {} };
  const FOOT = [['act', ''], ['jump', 'JUMP'], ['shove', 'PUSH'], ['grab', 'GRAB'], ['boom', 'PATAKHA'], ['punch', 'PUNCH']], DRIVE = [['gas', 'GAS'], ['rev', 'BRAKE'], ['act', 'EXIT'], ['horn', 'HORN'], ['drift', 'DRIFT'], ['turbo', 'TURBO']];
  let padMode = -1; function setPad(drv) { if (padMode === drv) return; padMode = drv; const L = drv ? DRIVE : FOOT; for (let i = 0; i < 6; i++) { const b = $('#k' + (i + 1)), d = L[i]; b.hidden = !d; if (d) { b.dataset.k = d[0]; b.textContent = d[1]; } b.classList.remove('on'); } I.btn = {}; $('#stickT').textContent = drv ? 'STEER' : 'MOVE'; }
  for (let i = 1; i <= 6; i++) { const b = $('#k' + i), set = on => e => { e.preventDefault(); Snd.audio(); I.btn[b.dataset.k] = on; if (on) I.latch[b.dataset.k] = 5; b.classList.toggle('on', on); if (on && b.dataset.k === 'act') actTap(); }; b.addEventListener('pointerdown', set(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  { const st = $('#stick'), nub = st.querySelector('i'); let id = -1; const mv = e => { const r = st.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } I.jx = x; I.jy = -y; nub.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; }; st.addEventListener('pointerdown', e => { e.preventDefault(); Snd.audio(); id = e.pointerId; st.setPointerCapture(id); mv(e); }); st.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); const up = e => { if (e.pointerId !== id) return; id = -1; I.jx = I.jy = 0; nub.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up); }
  { const c = $('#c'); let id = -1, lx = 0, ly = 0; c.addEventListener('pointerdown', e => { if (A.scr !== 'game') return; id = e.pointerId; lx = e.clientX; ly = e.clientY; V.dragging = true; try { c.setPointerCapture(id); } catch (x) {} }); c.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; V.camYaw -= dx * 0.007; V.camPitch = Math.max(0.05, Math.min(1.0, V.camPitch + dy * 0.005)); A.looked = (A.looked || 0) + Math.abs(dx); }); const up = e => { if (e.pointerId === id) { id = -1; V.dragging = false; V.dragT = performance.now(); } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); }
  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'space', KeyE: 'act', ShiftLeft: 'drift', ShiftRight: 'drift', KeyT: 'turbo', KeyH: 'horn', KeyF: 'shove', KeyG: 'grab', KeyB: 'boom', KeyR: 'reset', KeyV: 'punch' };
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = KEYMAP[e.code]; if (k) { if (!I.key[k] && k === 'act' && A.scr === 'game') actTap(); I.key[k] = true; e.preventDefault(); Snd.audio(); } if (e.code === 'Escape') { if (A.scr === 'game') openPause('map'); else if (A.scr === 'pause') resume(); } if (e.code === 'KeyM' && A.scr === 'game') openPause('map'); });
  addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) I.key[k] = false; });
  function buildInput() { // a quick tap still counts: each press is held for a few ticks
    const S = A.S, p = S.P[A.me], K = I.key, B = {}; for (const k in I.btn) B[k] = I.btn[k]; for (const k in I.latch) if (I.latch[k] > 0) { I.latch[k]--; B[k] = true; } if (A.scr !== 'game' || !$('#talk').hidden) return 0; const drv = p.v >= 0; let jx = I.jx, jy = I.jy; if (K.left) jx -= 1; if (K.right) jx += 1; if (!drv) { if (K.up) jy += 1; if (K.down) jy -= 1; }
    const o = { ang: 0, mag: 0, steer: 0 }; if (drv) { o.steer = Math.round(-Math.max(-1, Math.min(1, jx)) * 15); o.gas = B.gas || K.up || K.space; o.rev = B.rev || K.down; o.drift = B.drift || K.drift; o.turbo = B.turbo || K.turbo; o.horn = B.horn || K.horn; }
    else { const l = Math.min(1, Math.hypot(jx, jy)); if (l > 0.15) { const a = V.camYaw + Math.PI + Math.atan2(-jx, jy); o.ang = Math.round(a / (Math.PI * 2) * 64) & 63; o.mag = l > 0.8 ? 3 : l > 0.45 ? 2 : 1; } o.jump = B.jump || K.space; o.shove = B.shove || K.shove; o.grab = B.grab || K.grab; o.boom = B.boom || K.boom; o.punch = B.punch || K.punch; }
    o.act = (B.act || K.act) && !A.noAct; o.reset = K.reset || A.resetT > 0; if (A.resetT > 0) A.resetT--; return G.enc(o);
  }
  // the big button, before the game sees it: the paan shop's keeper is not in the game state, so talking to him starts here
  const nearGarage = () => { const S = A.S, p = S.P[A.me]; if (A.mode !== 'solo' || p.v < 0 || S.job && S.job.go && S.job.t !== 'fare') return false; const v = S.V[p.v], b = S.N[1]; return b.on && Math.abs(v.sp) < 200 && Math.hypot(v.x - b.x, v.y - b.y) < 14 * PU; };
  function actTap() { A.noAct = false; const S = A.S, p = S.P[A.me]; if (A.scr === 'game' && nearGarage()) { A.noAct = true; openShop(1); return; } if (A.scr !== 'game' || p.v >= 0 || G.target(S, A.me)) return; if (nearShop()) { A.noAct = true; if (A.mode === 'solo') openTalk(5); else say(['s', 0], TK.pick('shop', S.t >> 6), ''); } }
  const nearShop = () => { const p = A.S.P[A.me]; return p.v < 0 && Math.hypot(p.x - POI.bimal[0], p.y - POI.bimal[1]) < 3.4 * PU; };
  /* ---------- speech bubbles ---------- */
  const bubbles = [], cool = {};
  function whoPos(w) { const S = A.S; if (w[0] === 'n') { const n = S.N[w[1]]; if (!n || !n.on) return null; if (n.st === 6) { const p = S.P[0], q = p.v >= 0 ? S.V[p.v] : p; return [q.x, q.y, 2.3]; } return [n.x, n.y, n.k === 3 ? 2.0 : n.k >= 4 && n.k <= 5 ? 1.2 : 2.05]; } if (w[0] === 'v') { const v = S.V[w[1]]; return v && v.on ? [v.x, v.y, 2.4] : null; } if (w[0] === 'p') { const q = G.pos(S, w[1]); return [q.x, q.y, 2.3]; } if (w[0] === 's') return [POI.bimal[0], POI.bimal[1], 2.1]; return [w[1], w[2], 2]; }
  function say(w, text, cls, name) {
    if (!text) return; const pos = whoPos(w), me = G.pos(A.S, A.me); if (!pos || Math.hypot(pos[0] - me.x, pos[1] - me.y) > 45 * PU) return; const key = w.join('_'), now = performance.now(); if (cool[key] > now) return; cool[key] = now + 2600;
    A.log.push((name || whoName(w)) + ': ' + text); if (A.log.length > 40) A.log.shift(); AC.speaking = AC.speaking || {}; AC.speaking[w[0] + w[1]] = (AC.now || 0) + 2.4;
    const kind = cls === 'cop' ? 'cop' : w[0] === 'n' && A.S.N[w[1]] ? ({ 3: 'cow', 4: 'dog', 5: 'goat' }[A.S.N[w[1]].k] || ((A.S.N[w[1]].id >> 3) % 5 < 2 ? 'f' : 'm')) : 'm'; sfx.voice(kind, text.length * 7 + text.charCodeAt(0));
    if (!SAVE.bub) return; while (bubbles.length >= 4) bubbles.shift().el.remove(); const old = bubbles.findIndex(b => b.key === key); if (old >= 0) bubbles.splice(old, 1)[0].el.remove();
    const el = document.createElement('div'); el.className = 'bub ' + (cls || ''); el.textContent = text; $('#bubbles').appendChild(el); bubbles.push({ el, w, key, until: now + 1600 + text.length * 55 });
  }
  function whoName(w) { const S = A.S; if (w[0] === 's') return TK.WHO[5]; if (w[0] === 'n') { const n = S.N[w[1]]; if (!n) return 'Someone'; return n.k === 6 ? TK.WHO[n.id] : n.k === 2 ? (w[1] === 4 ? TK.WHO[4] : 'Havaldar') : n.k === 1 ? 'Stall keeper' : n.k === 3 ? 'Cow' : n.k === 4 ? 'Dog' : n.k === 5 ? 'Goat' : n.k === 7 ? 'Passenger' : 'Passer-by'; } return w[0] === 'v' ? 'Driver' : 'You'; }
  function placeBubbles() { const now = performance.now(), Wd = innerWidth, H = innerHeight; for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; if (now > b.until) { b.el.remove(); bubbles.splice(i, 1); continue; } const p = whoPos(b.w), s = p && V.project(p[0], p[1], p[2]); if (!s || s[0] < 20 || s[0] > Wd - 20 || s[1] < 70 || (s[0] < 190 && s[1] > H - 150) || (s[0] > Wd - 260 && s[1] > H - 190)) { if (b.sh !== 0) { b.sh = 0; b.el.style.display = 'none'; } continue; } if (b.sh !== 1) { b.sh = 1; b.el.style.display = ''; } const bx = Math.round(Math.max(100, Math.min(Wd - 100, s[0]))), by = Math.round(s[1]); if (bx !== b.px || by !== b.py) { b.px = bx; b.py = by; b.el.style.left = bx + 'px'; b.el.style.top = by + 'px'; } } }
  const nearestN = (x, y, r, f) => { let b = -1, bd = r * r * PU * PU; const S = A.S; for (let i = 0; i < S.N.length; i++) { const n = S.N[i]; if (!n.on || n.st === 6 || (f && !f(n, i))) continue; const d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y); if (d < bd) { bd = d; b = i; } } return b; };
  const animal = n => n.k >= 3 && n.k <= 5, aLine = (n, h) => TK.pick(['cow', 'dog', 'goat'][n.k - 3], h);
  /* ---------- what just happened in the game ---------- */
  function events() {
    const S = A.S, me = A.me; for (const e of S.ev) { if (e[0] < S.t - 20) continue; const sig = e.join('|'); if (A.evSeen.has(sig)) continue; A.evSeen.set(sig, S.t); onEv(e); }
    if ((S.t & 63) === 0) for (const [k, t] of A.evSeen) if (t < S.t - 200) A.evSeen.delete(k);
  }
  function onEv(e) {
    const S = A.S, k = e[1], x = e[2], y = e[3], a = e[4], b = e[5], h = (e[0] >> 2) + a * 7 + b * 3, mine = a === A.me, q = G.pos(S, A.me), near = Math.hypot(x - q.x, y - q.y) < 60 * PU, N = S.N[a];
    try { AC.onEv && AC.onEv(k, x, y, a, b); window.KKFx && window.KKFx.onEv && window.KKFx.onEv(k, x, y, a, b); } catch (er) { /* the picture never stops the game */ }
    switch (k) {
      case 'bump': if (N) say(['n', a], animal(N) ? aLine(N, h) : TK.pick('bump', h), ''); if (near) { sfx.thud(20); KS.buzz(30); } break;
      case 'near': if (N) say(['n', a], animal(N) ? aLine(N, h) : TK.pick('near', h), ''); break;
      case 'cow': say(['n', a], TK.pick('cow', h), ''); if (near) sfx.thud(10); break;
      case 'stall': say(['n', a], TK.pick('stall', h), ''); if (near) { Snd.noise(0, 0.4, 0.3, 1800, 'highpass'); KS.buzz(40); } break;
      case 'grab': say(['n', a], TK.pick('grab', h), ''); break; case 'throw': say(['n', a], TK.pick('throw', h), ''); break;
      case 'getup': if (h % 3 === 0 && N && !animal(N)) say(['n', a], TK.pick('getup', h), ''); break;
      case 'horn': if (near) KS.horn(b, mineEv(x, y) ? S.P[A.me].hn : 0); { const i = nearestN(x, y, 14, n => !animal(n) && n.k !== 6); if (i >= 0 && h % 2 === 0) say(['n', i], TK.pick('honk', h), ''); } break;
      case 'honk': if (near) { sfx.horn(0); say(['v', a], TK.pick('hey', h), ''); } break;
      case 'getin': if (near) Snd.tone(180, 0, 0.1, 'square', 0.1); { const i = nearestN(x, y, 5, n => n.st === 2 && n.k === 0); if (i >= 0) say(['n', i], TK.pick('taken', h), ''); } if (mine && A.mode === 'solo' && !SAVE.hints.drive && touch) { SAVE.hints.drive = 1; toast('Hold GAS, steer with the stick. EXIT gets you off.', 3600); } break;
      case 'getout': case 'leap': if (near) Snd.tone(140, 0, 0.08, 'square', 0.08); break;
      case 'crash': case 'ram': if (near) { KS.crash(b); if (a === S.P[A.me].v || k === 'ram') KS.buzz(Math.min(120, 20 + b * 4)); } break;
      case 'ouch': if (near) sfx.thud(20); break;
      case 'lit': if (near) KS.fuse(); break;
      case 'boom': if (near) { sfx.boom(); KS.buzz(80); } { const i = nearestN(x, y, 16, n => !animal(n)); if (i >= 0) say(['n', i], TK.pick('boom', h), ''); } break;
      case 'bribe': say(['n', a], TK.pick('bribe', h), 'cop'); sfx.coin(); break;
      case 'whistle': if (near) KS.whistle(); say(['n', a], TK.pickNR('whistle', h), 'cop'); if (mineEv(x, y) || near) { KS.buzz(40); if (!SAVE.hints.cop && A.mode === 'solo') { SAVE.hints.cop = 1; toast('A constable has seen you! Get out of his sight, or stand still and he will take you to the chowki.', 5200); } } break;
      case 'punch': if (near) KS.punch(b & 1); if ((b & 1) && near) { KS.buzz(25); const i = nearestN(x, y, 4, n => !animal(n) && n.st === 1); if (i >= 0) say(['n', i], TK.pickNR('punch', h), ''); const j = nearestN(x, y, 10, n => n.st === 2 && n.k === 0); if (j >= 0) say(['n', j], TK.pickNR('flee', h), ''); } break;
      case 'scrape': if (near && a === S.P[A.me].v) { KS.scrape(); KS.buzz(12); } break;
      case 'nograb': if (a === A.me) toast('Nobody close enough to grab. Walk right up to someone.', 1800); break;
      case 'swap': if (A.mode === 'solo') toast('A different vehicle: the havaldar is not so sure it is you. One lamp off.', 3200); break;
      case 'disguise': toast('New paint! Nobody recognises this one. Two lamps off.', 3200); sfx.coin(); break;
      case 'block': toast('Naakabandi ahead! A patrol car is parked across the road.', 3000); break;
      case 'called': sfx.coin(); toast('Your ' + G.VK[b].n.toLowerCase() + ' is at the kerb beside you.', 2600); break;
      case 'spill': if (near) Snd.noise(0, 0.15, 0.1, 1500, 'bandpass'); toast(TK.pickNR('spill', h) + '  (' + a + '% of the dal left)', 2200); KS.buzz(30); break;
      case 'disc': { const l = (POI.lmk || [])[a]; sfx.win(); toast('Discovered: ' + (l ? l.n : 'a landmark') + '! ₹' + b + '. You can fast-travel here from the Jobs tab.', 4600); save(true); } break;
      case 'travel': Snd.tone(523, 0, 0.3, 'triangle', 0.15, 1047); break;
      case 'talk': if (!mineEv(x, y)) break; if (A.mode === 'solo' && a < G.NAMED && N) openTalk(N.k === 2 ? 4 : N.id); else if (N) say(['n', a], animal(N) ? aLine(N, h) : N.k === 2 ? TK.pick('cop1', h) : N.k === 1 ? TK.pick('vendor' + N.id % 3, h) : TK.pick('greet', h + N.id), N.k === 2 ? 'cop' : ''); break;
      case 'bust': { sfx.whistle(); const i = nearestN(x, y, 30, n => n.k === 2); if (i >= 0) say(['n', i], TK.pick('bust', h), 'cop'); const j = nearestN(x, y, 25, n => n.k === 0); if (j >= 0) say(['n', j], TK.pick('caught', h), ''); if (a === A.me) toast(b ? 'Caught! A fine of ₹' + b + ', and your patakhe are taken away. You are at the chowki.' : 'Caught! Your patakhe are taken away. You are at the chowki.', 4200); A.jingle = 1; Mu.play('caught'); setTimeout(() => { A.jingle = 0; }, 6000); } break;
      case 'lost': { const i = nearestN(q.x, q.y, 60, n => n.k === 2); if (i >= 0) say(['n', i], TK.pick('lost', h), 'cop'); toast('The havaldar has given up. All calm again.'); } break;
      case 'samosa': if (a === A.me) { sfx.coin(); toast('A golden samosa! ₹25.'); save(true); } break;
      case 'cp': if (near) Snd.tone(880, 0, 0.1, 'triangle', 0.16, 1320); break;
      case 'jobgo': Mu.play('job'); break;
      case 'jobwin': A.jingle = 1; Mu.play('win'); setTimeout(() => { A.jingle = 0; }, 7000); break; case 'jobfail': break;
      case 'f_call': say(['n', a], TK.pick('f_call', h), ''); break; case 'f_in': say(['n', a], TK.pick('f_in', h), '', 'Passenger'); Snd.tone(520, 0, 0.1, 'triangle', 0.12); break;
      case 'f_fast': say(['n', a], TK.pick('f_fast', h), '', 'Passenger'); break; case 'f_bump': say(['n', a], TK.pick('f_bump', h), '', 'Passenger'); break; case 'f_left': say(['n', a], TK.pick('f_left', h), ''); break;
      case 'f_done': say(['n', a], TK.pick('f_done', h), ''); if (near) sfx.coin(); if (A.mode === 'solo') { toast('Fare paid: ₹' + b); save(true); } break; case 'f_late': say(['n', a], TK.pick('f_late', h), ''); if (A.mode === 'solo') toast('Late! Only ₹' + b + '.'); break;
      case 'tag': sfx.whistle(); toast(a === A.me ? 'Caught them! Swap sides.' : 'Caught! Swap sides.'); break; case 'ranaway': toast(a === A.me ? 'You got away! Swap sides.' : 'They got away. Swap sides.'); break;
      case 'reset': if (a === A.me) { toast('Back on the road.'); A.stuck = 0; } break;
    }
  }
  const mineEv = (x, y) => { const p = A.S.P[A.me]; return Math.abs(p.x - x) < PU && Math.abs(p.y - y) < PU; };
  // chatter that comes from the situation rather than one event; picked from the game clock so both phones agree
  function ambient() {
    const S = A.S, t = S.t, q = G.pos(S, A.me), p = S.P[A.me], lvl = G.level(S); if (t % 30) return; const h = t / 30 | 0;
    if (S.h > 0 && S.seen && h % 6 === 0) { const i = nearestN(q.x, q.y, 45, n => n.k === 2 && n.st !== 1); if (i >= 0) { say(['n', i], TK.pick('cop' + Math.max(1, Math.min(5, lvl)), h), 'cop'); sfx.whistle(); } }
    if (S.h > 1000 && S.seen && h % 10 === 5) { const i = nearestN(q.x, q.y, 22, n => n.k === 0 && !n.st); if (i >= 0) say(['n', i], TK.pick('chase', h), ''); }
    if (h % 8 === 3) { const i = nearestN(q.x, q.y, 16, n => n.k === 1 && n.st !== 5); if (i >= 0) say(['n', i], TK.pick('vendor' + S.N[i].id % 3, h + i), ''); }
    if (p.v < 0 && h % 4 === 1 && !S.h) { const i = nearestN(q.x, q.y, 4.5, n => (n.k === 0 || n.k === 6) && !n.st || n.st === 4 && n.k === 6); if (i >= 0 && !(cool['g' + i] > t)) { cool['g' + i] = t + 1500; say(['n', i], S.N[i].k === 6 ? greetNamed(S.N[i].id) : TK.pick('greet', h + S.N[i].id), ''); } }
    if (h % 14 === 7) { const i = nearestN(q.x, q.y, 12, n => animal(n) && !n.st); if (i >= 0) say(['n', i], aLine(S.N[i], h), ''); }
    if (p.v < 0 && nearShop() && h % 20 === 2) say(['s', 0], TK.pick('shop', h), '');
    { const q0 = G.pos(S, A.me); let c = 0; for (const n of S.N) if (n.on && Math.abs(n.x - q0.x) < 40 * PU && Math.abs(n.y - q0.y) < 40 * PU) c++; A.crowd = c / 14; }
    if (h % 9 === 4 && A.scr === 'game' && $('#talk').hidden) { // two people nearby pass the time, about whatever is going on
      const q0 = G.pos(S, A.me), i = nearestN(q0.x, q0.y, 16, n => n.k === 0 && n.st === 0), j = i >= 0 ? nearestN(S.N[i].x, S.N[i].y, 14, n => n.k <= 1 && n.st !== 1 && n !== S.N[i]) : -1;
      if (i >= 0 && j >= 0) { let ctx = S.h > 0 ? 'heat' : SAVE.tod === 2 ? 'night' : S.job && S.job.go ? 'job' : 'market'; for (const l of POI.lmk) if (Math.hypot(l.x - q0.x, l.y - q0.y) < 220 * PU) ctx = S.h > 0 ? 'heat' : l.type; const ex = TK.chat(ctx, h); ex.forEach((l, k) => setTimeout(() => { if (A.S === S && A.scr === 'game') say(['n', l[0] ? j : i], l[1], ''); }, k * 1700)); } }
    if (A.mode === 'solo' && S.job && S.job.go && h % 50 === 25 && TK.JL[S.job.id]) toast(TK.WHO[GIVER[S.job.id]] + ' (on the phone): ' + TK.JL[S.job.id][1], 3200);
  }
  const greetNamed = id => { const nx = A.mode === 'solo' ? G.nextStory(A.S) : 0; return nx && GIVER[nx] === id ? 'Idhar aao! Kaam hai tumhare liye.' : ['Aao beta!', 'Gaadi theek hai na?', 'Naap dena hai?', 'Sawari chahiye?', 'Hmm.'][id] || 'Namaste!'; };
  /* ---------- talking to the named people ---------- */
  const GIVER = { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 2, 7: 0, 8: 3, 9: 2, 10: 3 }, GWHERE = ['at Bimal Pan Palace', 'at the garage up the road', 'at the tailor down the road', 'at the auto stand', 'at the chowki', 'at Bimal Pan Palace'];
  let TD = null;
  function openTalk(who) { const S = A.S, job = S.job ? 0 : G.nextStory(S); TD = TK.dialog(who, { job, jname: job ? G.J[job].n : '', giver: GIVER[job], giverName: job ? TK.WHO[GIVER[job]] : '', heat: S.h > 0, done: Object.keys(S.pf.done).length, busts: S.pf.c.busts | 0 }); TD.who = who; A.hold = true; AC.talking = 0; if (S.job && GIVER[S.job.id] === who) { TD.steps = [{ t: TK.JL[S.job.id][1], r: [['Ja raha hoon!', 'end']] }]; } talkStep(0); $('#talk').hidden = false; $('#tour').hidden = true; if (A.tour === 3 && who === 5) tourNext(); }
  function talkStep(i) { const st = TD.steps[i]; if (st.who != null) { TD.name = TK.WHO[st.who]; TD.role = TK.ROLE[st.who]; TD.who = st.who; } $('#talkN').textContent = TD.name; $('#talkR').textContent = TD.role; $('#talkT').textContent = st.t; { let su = $('#talkS'); if (!su) { su = document.createElement('small'); su.id = 'talkS'; su.style.cssText = 'display:block;color:#5a4a80;margin:-4px 0 8px;font-style:italic'; $('#talkT').after(su); } su.textContent = SAVE.sub !== 0 ? (st.en || TK.sub(st.t)) : ''; } A.log.push(TD.name + ': ' + st.t); sfx.voice(TD.who === 0 ? 'f' : TD.who === 4 ? 'cop' : 'm', st.t.length); const box = $('#talkRep'); box.textContent = ''; for (const [label, next] of st.r) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { sfx.ui(); talkGo(next); }; box.appendChild(b); } }
  // a little scene: people speak in turn, then the game carries on
  function scene(list) { TD = { name: '', role: '', who: 0, steps: list.map((l, i) => ({ t: l[1], en: l[2], who: l[0], r: [[i === list.length - 1 ? 'Chalo!' : 'Aage…', i === list.length - 1 ? 'end' : i + 1]] })) }; A.hold = true; $('#talk').hidden = false; $('#tour').hidden = true; talkStep(0); }
  function closeTalk() { $('#talk').hidden = true; A.hold = false; AC.talking = -1; tourShow(); }
  function talkGo(next) {
    const S = A.S; if (typeof next === 'number') return talkStep(next); closeTalk();
    if (next === 'job') { const id = G.nextStory(S); if (id && G.startJob(S, id)) jobStarted(id); }
    else if (next === 'side11' || next === 'side12') { if (S.job) return toast('Finish the job you are on first.'); const id = +next.slice(4); if (G.startJob(S, id)) jobStarted(id); }
    else if (next === 'shop') openShop(TD.who);
  }
  function jobStarted(id) { const d = G.J[id], q = G.pos(A.S, 0); A.retry = [q.x, q.y]; A.wp = null; sfx.coin(); toast(d.n + (d.t === 'fare' ? ': pick up waving passengers. Give up from the pause menu when you have had enough.' : A.S.job.go ? ': go! The clock is running.' : ': ride to the start. The clock only starts when you get there.'), 4200); A.objT = 0; }
  /* ---------- shops ---------- */
  function openShop(who) {
    const S = A.S, p = S.P[0], box = $('#shopL'); box.textContent = ''; $('#shopT').textContent = who === 1 ? 'Babloo Motors' : who === 2 ? 'Master ji, tailor' : 'Bimal Pan Palace'; $('#shopN').textContent = 'You have ₹' + p.rs + '.';
    const row = (name, cost, label, ok, fn) => { const r = document.createElement('div'); r.className = 'job'; const b = document.createElement('b'); b.textContent = name; const i = document.createElement('i'); i.textContent = cost ? '₹' + cost : ''; const btn = document.createElement('button'); btn.className = 'b sm'; btn.textContent = label; btn.disabled = !ok; btn.onclick = () => { if (fn() !== 0) { sfx.coin(); save(true); openShop(who); } }; r.append(b, i, btn); box.appendChild(r); };
    const item = (name, cost, ok, fn) => row(name, cost, 'Buy', ok && p.rs >= cost, () => G.buy(S, cost) ? (fn(), 1) : 0);
    if (who === 1) { const v = G.mendable(S), seated = p.v >= 0, nm = v ? G.VK[v.k].n.toLowerCase() : ''; // Babloo comes to the window: no need to get off
      item(v ? 'Mend the ' + nm + (seated ? '' : ' parked outside') + ' (' + v.hp + '% healthy)' : 'Mend a vehicle (bring one to the garage)', 60, v && v.hp < 100, () => G.repair(S));
      item(v ? 'A new coat of paint' + (S.h > 0 ? ' (the havaldar will not know it)' : '') : 'Paint (bring a vehicle to the garage)', 40, !!v, () => G.paint(S)); }
    else if (who === 5) { item('Six patakhe (you have ' + p.bm + ')', 30, p.bm < 6, () => G.refill(S)); }
    for (const c of G.catalog(S, who)) { const k = c.k, nm = c.n + (c.use ? '  ✓ in use' : c.own ? '  ✓ yours' : c.lock ? '  (locked: buy the one before it)' : '');
      if (c.own && (k === 'h' || k === 'o' || k === 'p')) row(nm, 0, c.use ? 'Take off' : 'Use', true, () => G.useItem(S, c.use ? k + '0' : c.id));
      else if (c.own && k === 'v') row(nm, 0, 'Bring it', p.v < 0, () => G.callVehicle(S, +c.id.slice(1)) ? 1 : (toast('No room at the kerb here, or it was called a moment ago.'), 0));
      else row(nm, c.c, c.own ? 'Owned' : c.lock ? 'Locked' : 'Buy', !c.own && !c.lock && p.rs >= c.c && !(k === 's' && c.use), () => G.buyItem(S, c.id)); }
    show('shop');
  }
  $('#shopX').onclick = () => { sfx.ui(); show('game'); };
  /* ---------- the guided start ---------- */
  const TOUR = [null,
    ['Look around', touch ? 'Drag a finger across the right half of the screen to turn the camera.' : 'Drag with the mouse to turn the camera.'],
    ['Walk', (touch ? 'Push the MOVE stick (bottom left)' : 'Use the arrow keys') + ' and walk into the yellow beam at the paan counter.'],
    ['Talk', 'Chhote Lal runs the shop. ' + (touch ? 'Tap the big TALK button.' : 'Press E to talk.')],
    ['Your scooter', 'It is parked just outside, in the yellow beam. Walk up to it and ' + (touch ? 'tap GET IN.' : 'press E.')],
    ['Ride', (touch ? 'Hold GAS and steer with the stick.' : 'Hold the up arrow, steer with left and right.') + ' Follow the blue line to the beam.'],
    ['The map', touch ? 'Tap the little map in the top left corner.' : 'Press M to open the map.'],
    ['Anywhere in Kanpur', 'Touch any road on the map to set a waypoint. A blue line will lead you there. Then tap “Back to the game”.'],
    ['All set!', 'Mausi has your first job. Follow the blue line back to Bimal Pan Palace and talk to her. Tap ? whenever you are lost.']];
  function tourShow() { const t = A.mode === 'solo' ? SAVE.tut : 0, on = t > 0 && t < TOUR.length && A.scr === 'game' && $('#talk').hidden; A.tour = on ? t : 0; $('#tour').hidden = !on; document.body.classList.toggle('touring', !!on); if (on) { $('#tourN').textContent = 'Step ' + t + ' of ' + (TOUR.length - 1) + ': ' + TOUR[t][0]; $('#tourT').textContent = TOUR[t][1]; $('#tourNext').textContent = t === TOUR.length - 1 ? 'Got it' : 'Next'; } }
  function tourNext() { if (!SAVE.tut) return; SAVE.tut++; if (SAVE.tut >= TOUR.length) SAVE.tut = 0; Snd.tone(784, 0, 0.1, 'triangle', 0.15, 1047); A.objT = 0; A.tourT = 0; save(); tourShow(); }
  $('#tourNext').onclick = () => { sfx.ui(); tourNext(); }; $('#tourSkip').onclick = () => { sfx.ui(); SAVE.tut = 0; save(); tourShow(); A.objT = 0; toast('Tour skipped. The ? button (top right) always says what to do next.', 3600); };
  function tourTick() {
    const S = A.S, p = S.P[0], t = A.tour; if (!t) return; A.tourT = (A.tourT || 0) + 1; const q = G.pos(S, 0), at = (pt, r) => Math.hypot(q.x - pt[0], q.y - pt[1]) < r * PU;
    if (t === 1 && (A.looked > 120 || A.tourT > 900)) tourNext(); else if (t === 2 && (at(POI.bimal, 3.2) || p.v >= 0)) tourNext(); else if (t === 4 && p.v >= 0) tourNext(); else if (t === 5 && at(A.tourPt || (A.tourPt = tourPoint()), 14)) tourNext(); else if (t === 7 && A.tourT > 60 && A.scr === 'game' && A.wp) tourNext();
  }
  /* ---------- what to do next ---------- */
  const km = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';
  function objective() { // -> {t, tgt: [x, y] or null, r, col}
    const S = A.S, p = S.P[A.me], me = A.me, drv = p.v >= 0, t = A.tour;
    if (S.mode > 1) { const m = S.m, o = S.P[1 - me], oq = G.pos(S, 1 - me); if (m.k === 2) { const c = m.pts[p.sc]; return { t: 'Race! Gate ' + Math.min(p.sc + 1, m.pts.length) + ' of ' + m.pts.length + ' · friend at ' + o.sc, tgt: c, tm: m.tm }; } if (m.k === 3) { const it = m.it === me; return { t: m.tm > 57 * 60 ? (it ? 'Sipahi: count to three…' : 'Chor: run!') : it ? 'You are the SIPAHI. Catch your friend!' : 'You are the CHOR. Stay away!', tgt: it ? [oq.x, oq.y] : null, tm: m.tm, sub: 'Round ' + (m.rd + 1) + ' of 4 · you ' + p.sc + ', friend ' + o.sc }; } return Object.assign(fareObj(p), { tm: m.tm, sub2: 'Fares: you ' + p.sc + ', friend ' + o.sc }); }
    if (S.mode === 1 && !S.solo) return { t: 'Roam Kanpur together', tgt: A.wp, sub: A.wp ? '' : 'Your friend is the white ring on the map' };
    if (t === 2) return { t: 'Walk to the paan counter', tgt: POI.bimal, r: 2 }; if (t === 3) return { t: 'Talk to Chhote Lal', tgt: POI.bimal, r: 2 };
    if (t === 4) { const v = S.V.findIndex(v => v.on && v.keep && v.dr < 0); return { t: 'Get on your scooter', tgt: v >= 0 ? [S.V[v].x, S.V[v].y] : POI.scooter, r: 2 }; }
    if (t === 5) { A.tourPt = A.tourPt || tourPoint(); return { t: 'Ride to the beam', tgt: A.tourPt }; } if (t === 6) return { t: 'Open the map (top left)', tgt: null }; if (t === 1) return { t: 'Look around', tgt: null };
    const job = S.job; if (job) { const d = G.J[job.id], pt = job.pts[job.st];
      if (job.t === 'fare') return fareObj(p);
      if (!job.go) return { t: d.n + ': ride to the start', tgt: pt, sub: 'The clock starts when you arrive' };
      if (d.v != null && !drv && d.t !== 'go') return { t: d.n + ': get in the ' + (job.lv >= 0 || job.t === 'care' ? 'waiting ' : '') + G.VK[job.lv >= 0 ? d.lend : d.v].n.toLowerCase(), tgt: job.lv >= 0 ? [S.V[job.lv].x, S.V[job.lv].y] : job.tv >= 0 && job.t === 'care' ? [S.V[job.tv].x, S.V[job.tv].y] : pt, tm: job.tm, r: 2.5 };
      if (job.t === 'care' && p.v !== job.tv) return { t: d.n + ': get in the sedan', tgt: [S.V[job.tv].x, S.V[job.tv].y], tm: job.tm, r: 2.5 };
      if (job.t === 'drift') return { t: 'Drift! Hold DRIFT in the turns', sub: job.sc + ' of ' + d.need, tm: job.tm, tgt: null }; if (job.t === 'smash') return { t: 'Knock over stalls, startle the street', sub: job.sc + ' of ' + d.need, tm: job.tm, tgt: null };
      if (job.t === 'chase') { const v = S.V[job.tv]; return { t: 'Bump the wagon to stop it', sub: job.sc + ' of ' + d.need + ' bumps', tm: job.tm, tgt: [v.x, v.y], live: 1 }; }
      if (job.t === 'race') return { t: 'Beat the rival to the finish', tgt: pt, tm: job.tm }; if (job.t === 'care') return { t: 'Drive it gently to the garage', sub: 'Car health ' + S.V[job.tv].hp + '%', tgt: pt, tm: job.tm };
      return { t: d.n + ': stop ' + Math.min(job.st + 1 - (job.pts[0][2] ? 1 : 0), job.pts.length) + ' of ' + (job.pts.length - (job.pts[0][2] ? 1 : 0)), tgt: pt, tm: job.tm }; }
    if (A.wp) return { t: 'To your waypoint', tgt: A.wp, wp: 1 };
    const nx = G.nextStory(S); if (nx) { const g = GIVER[nx], n = S.N[g]; return { t: 'See ' + TK.WHO[g] + ' ' + GWHERE[g] + ' for a job', tgt: [n.x, n.y], r: 2.2 }; }
    return { t: 'All ten jobs done! Kanpur is yours to roam.', tgt: null };
  }
  function fareObj(p) { const f = p.f; if (!f || f.st === 0) return { t: 'Looking for a passenger…', tgt: null }; if (p.v < 0) return { t: 'Get in a vehicle to carry passengers', tgt: null }; return f.st === 1 ? { t: 'Pick up the waving passenger. Stop beside them.', tgt: [f.x, f.y], r: 3 } : { t: 'Drop the passenger at the beam', tgt: [f.x, f.y], tm: f.tm > 0 ? f.tm : 0 }; }
  function tourPoint() { const a = W.nearNode(POI.road[0], POI.road[1]), l = W.findLoc('Lal Bangla'), b = l ? W.nearNode(l[1] * PU, l[2] * PU) : a, r = W.route(a, b); if (!r || r.nodes.length < 2) return POI.road; let acc = 0; for (let i = 1; i < r.nodes.length; i++) { acc += Math.hypot(W.NX[r.nodes[i]] - W.NX[r.nodes[i - 1]], W.NY[r.nodes[i]] - W.NY[r.nodes[i - 1]]) / PU; if (acc > 170) return [W.NX[r.nodes[i]], W.NY[r.nodes[i]]]; } const n = r.nodes[r.nodes.length - 1]; return [W.NX[n], W.NY[n]]; }
  function guide() { // objective box, route line, beam; a few times a second
    const S = A.S, O = objective(), q = G.pos(S, A.me), p = S.P[A.me]; A.O = O; let dist = 0, sub = O.sub || '';
    if (O.tgt) { const straight = Math.hypot(O.tgt[0] - q.x, O.tgt[1] - q.y) / PU, key = Math.round(O.tgt[0] / 512) + '_' + Math.round(O.tgt[1] / 512); dist = straight;
      if (straight > 30 && (A.routeKey !== key || S.t - (A.routeT || 0) > 150 || !A.route)) { const a = W.nearNode(q.x, q.y), b = W.nearNode(O.tgt[0], O.tgt[1]), r = a >= 0 && b >= 0 ? W.route(a, b) : null; A.routeKey = key; A.routeT = S.t; if (r && r.nodes.length > 1) { let pts = Array.from(W.routePts(r)); { let bi = 0, bd = 1e18; const lim = Math.min(pts.length - 2, 80); for (let i = 0; i <= lim; i += 2) { const d = (pts[i] - q.x) * (pts[i] - q.x) + (pts[i + 1] - q.y) * (pts[i + 1] - q.y); if (d < bd) { bd = d; bi = i; } } pts = [q.x, q.y].concat(pts.slice(Math.min(bi + 2, pts.length - 2))); } pts.push(O.tgt[0], O.tgt[1]); A.route = { pts, m: r.m }; V.setRoute(pts); } else { A.route = null; V.setRoute(null); } }
      else if (straight <= 30 && A.route) { A.route = null; V.setRoute(null); }
      if (A.route) dist = Math.max(straight, A.route.m); V.setBeacons([[O.tgt[0], O.tgt[1], O.wp ? 0x35c8ff : 0xffd23a, O.r || 5]]);
    } else { if (A.route) { A.route = null; V.setRoute(null); } V.setBeacons([]); }
    if (O.tgt && !sub && p.v < 0 && dist > 80 && S.solo) { const v = S.V.findIndex(v => v.on && v.keep && v.dr < 0); if (v >= 0) { const d = Math.hypot(S.V[v].x - q.x, S.V[v].y - q.y) / PU; if (d > 15 && d < 400) sub = 'Long walk! Your ' + G.VK[S.V[v].k].n.toLowerCase() + ' is ' + km(d) + ' away (white square on the map)'; } }
    txt('#objT', O.t); txt('#objD', (O.tgt ? km(dist) + (sub ? ' · ' : '') : '') + sub + (O.sub2 ? ' · ' + O.sub2 : '')); const tm = $('#timer'); tm.hidden = O.tm == null; if (O.tm != null) { const s = Math.ceil(O.tm / 60); tm.textContent = ' ' + (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); tm.classList.toggle('low', s < 20); }
  }
  function hint() {
    const S = A.S, p = S.P[A.me], O = A.O || objective(), drv = p.v >= 0; let t;
    if (A.tour) t = ['', 'The camera turns when you drag anywhere on the picture. Try a slow swipe.', 'The yellow beam marks the paan counter, a few steps ahead of you.', 'Stand in the beam, facing the counter; the big button then says TALK.', 'The scooter is the blue two-wheeler by the road, under its own yellow beam.', 'Keep GAS held; small pushes on the stick are enough to steer. BRAKE slows you.', 'The little round map is in the top left corner of the screen.', 'Any road will do. A blue ring appears where you touched.', 'Mausi stands by the shop under a yellow beam.'][A.tour] || TOUR[A.tour][1]; else if (O.tgt) t = (A.route ? 'Follow the blue line on the road (and on the little map) to the ' + (O.wp ? 'blue' : 'yellow') + ' beam. ' : 'The beam is close: look for the yellow light. ') + (drv ? '' : (O.r ? (touch ? 'When you are next to it, tap the big button.' : 'When you are next to it, press E.') : 'It is quicker on wheels: walk up to any vehicle and ' + (touch ? 'tap GET IN.' : 'press E.')));
    else if (S.job) t = S.job.t === 'drift' ? 'Get some speed, then hold DRIFT while turning. Wide roads are easiest.' : S.job.t === 'smash' ? 'Drive or walk into fruit and chai stalls, or light a patakha near a crowd.' : 'Keep going!'; else t = 'Nothing is pressing. Open the map and touch a road to go exploring, or pick up fares from Dada at the auto stand.';
    toast(t, 5200); A.routeT = 0;
  }
  $('#bHint').onclick = () => { sfx.ui(); hint(); };
  /* ---------- heads-up display ---------- */
  const TXC = {}; function txt(sel, v) { let e = TXC[sel]; if (!e) e = TXC[sel] = { el: $(sel), v: null }; v = '' + v; if (e.v !== v) { e.v = v; e.el.textContent = v; } }
  function hud() {
    const S = A.S, p = S.P[A.me], drv = p.v >= 0, q = G.pos(S, A.me); setPad(drv ? 1 : 0); txt('#rs', S.mode > 1 ? '' : '₹' + p.rs);
    { const j = S.job, fr = j && j.go && j.fr != null ? j.fr : null, hd = j && j.go && j.hd > 0 ? j.hd : null, el = $('#frag'), on = fr != null || hd != null; if (el.hidden === on) el.hidden = !on; if (on) { const v = fr != null ? fr : hd, mx = fr != null ? Math.max(100, A.frMax = Math.max(A.frMax || 0, fr)) : Math.max(A.hdMax = Math.max(A.hdMax || 1, hd), 1), w = Math.round(Math.max(0, Math.min(1, v / mx)) * 100); txt('#fragL', fr != null ? 'Load safe' : 'Hold'); const b = $('#fragB'), ws = w + '%'; if (b.style.width !== ws) { b.style.width = ws; b.style.background = fr != null ? (w > 50 ? '#5fe08a' : w > 25 ? '#ffb84a' : '#ff5a4a') : '#35c8ff'; } } else { A.frMax = 0; A.hdMax = 0; } }
    const lvl = G.level(S), hb = $('#heat'); hb.querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < lvl)); hb.classList.toggle('hide', lvl > 0 && !S.seen); txt('#heatT', lvl ? (S.seen ? 'SEEN ' : 'HIDDEN ') : ''); if (A.mode === 'solo') { S.calm = A.tour && SAVE.easy ? 1 : 0; const mood = lvl >= 2 ? 'chase' : S.job && S.job.go ? 'job' : SAVE.tod === 2 ? 'night' : 'town'; if (A.scr === 'game' && !A.jingle) Mu.play(mood); } hb.style.visibility = S.mode > 1 ? 'hidden' : '';
    $('#veh').hidden = !drv; if (drv) { const v = S.V[p.v]; txt('#vehN', G.VK[v.k].n); txt('#vehS', Math.round(Math.abs(v.sp) / 68.27 * 3.6)); $('#vehH').style.width = v.hp + '%'; $('#vehH').style.background = v.hp > 50 ? '#5fe08a' : v.hp > 25 ? '#ffb84a' : '#ff5a4a'; }
    if (!drv) { const tg = G.target(S, A.me), k1 = $('#k1'); let lab = '—', off = true; if (tg) { off = false; lab = tg[0] === 'veh' ? 'GET IN' : tg[0] === 'bribe' ? 'GIVE SAMOSA' : 'TALK'; } else if (nearShop()) { off = false; lab = 'TALK'; } if (k1.textContent !== lab) k1.textContent = lab; if (off) k1.dataset.off = 1; else delete k1.dataset.off; const k5 = $('#k5'); if (k5.textContent !== 'PATAKHA ' + p.bm) k5.textContent = 'PATAKHA ' + p.bm; const k4 = $('#k4'), gl = p.g >= 0 ? 'THROW' : 'GRAB'; if (k4.textContent !== gl) k4.textContent = gl; } else { delete $('#k1').dataset.off; const k3 = $('#k3'), l3 = nearGarage() ? 'GARAGE' : 'EXIT'; if (k3.textContent !== l3) k3.textContent = l3; }
    const nr = W.near(q.x, q.y, 1), loc = W.locality(q.x, q.y), rn = nr ? W.roadName(nr.e) : ''; txt('#where', (TK.label(rn) ? TK.label(rn) + ', ' : '') + (TK.label(loc) || 'Kanpur'));
    // stuck? offer the way out, and take it for them if it goes on
    const moving = drv ? Math.abs(S.V[p.v].sp) > 40 : true, trying = drv ? (I.btn.gas || I.key.up || I.key.space || I.btn.rev || I.key.down) : false, off = W.blk(q.x, q.y); A.stuck = (trying && !moving) || off ? A.stuck + 1 : Math.max(0, A.stuck - 2); $('#bRoad').hidden = A.stuck < 12; if (A.stuck > 45) { A.resetT = 4; A.stuck = 0; }
  }
  $('#bRoad').onclick = () => { sfx.ui(); A.resetT = 4; A.stuck = 0; $('#bRoad').hidden = true; };
  // the little map
  const mini = $('#mini canvas'), mg = mini.getContext('2d');
  function shape(g, x, y, kind, col, s) { g.fillStyle = col; g.strokeStyle = '#1b1440'; g.lineWidth = 2; g.beginPath(); if (kind === 'dia') { g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); } else if (kind === 'sq') g.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6); else if (kind === 'tri') { g.moveTo(x, y - s); g.lineTo(x + s, y + s * 0.8); g.lineTo(x - s, y + s * 0.8); } else g.arc(x, y, s, 0, 7); g.closePath(); g.fill(); g.stroke(); }
  // a landmark pin: a purple drop, filled in once you have been there
  function pin(g, x, y, s, got) { g.fillStyle = got ? '#8a3fd0' : '#fff'; g.strokeStyle = got ? '#fff' : '#8a3fd0'; g.lineWidth = Math.max(1.5, s * 0.3); g.beginPath(); g.arc(x, y - s * 0.9, s * 0.72, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(x, y + s * 0.25); g.closePath(); g.fill(); g.stroke(); g.fillStyle = got ? '#fff' : '#8a3fd0'; g.beginPath(); g.arc(x, y - s * 0.9, s * 0.25, 0, 7); g.fill(); }
  function found(l) { const S = A.S, d = S && S.pf && S.pf.disc; return !!(d && (d.indexOf(l.id) >= 0 || d.indexOf(POI.lmk.indexOf(l)) >= 0)); }
  function drawMini() {
    const S = A.S, q = G.pos(S, A.me), g = mg, Wd = 224, sc = 0.72, cx = q.x / PU, cy = q.y / PU, X = x => Wd / 2 + (x / PU - cx) * sc, Y = y => Wd / 2 - (y / PU - cy) * sc; g.fillStyle = '#d9cfb6'; g.fillRect(0, 0, Wd, Wd); drawOver(g, x => Wd / 2 + (x - cx) * sc, y => Wd / 2 - (y - cy) * sc, cx - 170, cy - 170, cx + 170, cy + 170, 2, 0); const seen = new Set();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = W.edgesAt(q.x + dx * 128 * PU, q.y + dy * 128 * PU); if (l) for (const e of l) seen.add(e); }
    for (const pass of [0, 1]) for (const e of seen) { const c = W.EC[e], main = c <= 3; if (main !== !!pass) continue; const p = W.pts(e); g.strokeStyle = main ? '#fff' : '#f6f0e2'; g.lineWidth = Math.max(2, W.wid[c] * sc * 0.9); g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[i]), Y(p[i + 1])); g.stroke(); }
    if (A.route) { g.strokeStyle = '#1e9be0'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); const p = A.route.pts; for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[i]), Y(p[i + 1])); g.stroke(); }
    const edge = (x, y) => { let px = X(x) - Wd / 2, py = Y(y) - Wd / 2; const l = Math.hypot(px, py), m = Wd / 2 - 12; if (l > m) { px *= m / l; py *= m / l; } return [px + Wd / 2, py + Wd / 2]; };
    for (let i = 0; i < S.V.length; i++) { const v = S.V[i]; if (!v.on) continue; if (v.ai === 2) { const e = edge(v.x, v.y); shape(g, e[0], e[1], 'tri', '#ff4a3a', 8); } else if (v.keep && v.dr < 0 && v.ai === 0) { const e = edge(v.x, v.y); shape(g, e[0], e[1], 'sq', '#fff', 6); } }
    for (let i = 0; i < S.N.length; i++) { const n = S.N[i]; if (!n.on) continue; if (n.k === 2 && S.h > 0) { const e = edge(n.x, n.y); shape(g, e[0], e[1], 'tri', '#ff4a3a', 7); } }
    if (S.solo && !S.job) { const nx = G.nextStory(S); if (nx) { const n = S.N[GIVER[nx]], e = edge(n.x, n.y); shape(g, e[0], e[1], 'sq', '#2fd06a', 8); g.fillStyle = '#04260f'; g.font = '900 14px Nunito'; g.textAlign = 'center'; g.fillText('!', e[0], e[1] + 5); } }
    for (const l of POI.lmk || []) { const lx = X(l.rx), ly = Y(l.ry); if (lx > 8 && lx < Wd - 8 && ly > 8 && ly < Wd - 8) pin(g, lx, ly, 7, found(l)); }
    if (A.O && A.O.tgt) { const e = edge(A.O.tgt[0], A.O.tgt[1]); shape(g, e[0], e[1], A.O.wp ? 'o' : 'dia', A.O.wp ? '#35c8ff' : '#ffd23a', 10); }
    if (!S.solo) { const o = G.pos(S, 1 - A.me), e = edge(o.x, o.y); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(e[0], e[1], 8, 0, 7); g.stroke(); g.strokeStyle = '#1b1440'; g.lineWidth = 1.5; g.beginPath(); g.arc(e[0], e[1], 10.5, 0, 7); g.stroke(); }
    const a = (S.P[A.me].v >= 0 ? S.V[S.P[A.me].v].a : S.P[A.me].a) * Math.PI / 2048; g.save(); g.translate(Wd / 2, Wd / 2); g.rotate(-a); g.fillStyle = '#e8262a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(13, 0); g.lineTo(-9, 9); g.lineTo(-4, 0); g.lineTo(-9, -9); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.fillStyle = '#1b1440'; g.font = '900 16px Nunito'; g.textAlign = 'center'; g.fillText('N', Wd / 2, 18);
  }
  /* ---------- river, parks and railway outlines (drawn on the maps; the railway is also laid in the world) ---------- */
  const OV = { poly: [], rail: [] };
  async function loadOver() {
    const gun = async u => { const r = await fetch(u); if (!r.ok) return null; const raw = await r.arrayBuffer(), b = new Uint8Array(raw); if (b[0] !== 0x1f || b[1] !== 0x8b) return raw; return await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
    const box = p => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } return [x0, y0, x1, y1]; };
    try { const o = await gun('map/over.bin.gz'); if (o) { const d = new DataView(o); let i = 0; while (i + 3 <= d.byteLength) { const k = d.getUint8(i), n = d.getUint16(i + 1, true); i += 3; const p = new Float32Array(n * 2); for (let j = 0; j < n * 2; j++) p[j] = d.getUint16(i + j * 2, true) / 2; i += n * 4; OV.poly.push({ k, p, b: box(p) }); } }
      const r = await gun('map/rail.bin.gz'); if (r) { const d = new DataView(r); let i = 0; while (i + 2 <= d.byteLength) { const n = d.getUint16(i, true); i += 2; const p = new Float32Array(n * 2); for (let j = 0; j < n * 2; j++) p[j] = d.getUint16(i + j * 2, true) / 2; i += n * 4; OV.rail.push({ p, b: box(p) }); } V.setRail(OV.rail.map(l => l.p)); } MP.dirty = true; } catch (e) { /* the maps simply stay plain */ }
  }
  function drawOver(g, X, Y, x0, y0, x1, y1, lw, rails) { // X, Y take metres
    if (!rails) for (const o of OV.poly) { if (o.b[2] < x0 || o.b[0] > x1 || o.b[3] < y0 || o.b[1] > y1) continue; g.fillStyle = o.k === 1 ? '#9fd0ee' : '#cfe6b0'; g.beginPath(); const p = o.p; for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[i]), Y(p[i + 1])); g.closePath(); g.fill(); }
    if (rails) { g.strokeStyle = '#5a5560'; g.lineWidth = lw; g.setLineDash([lw * 3, lw * 2]); g.beginPath(); for (const o of OV.rail) { if (o.b[2] < x0 || o.b[0] > x1 || o.b[3] < y0 || o.b[1] > y1) continue; const p = o.p; for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[i]), Y(p[i + 1])); } g.stroke(); g.setLineDash([]); }
  }
  /* ---------- the city map ---------- */
  const MP = { cx: 0, cy: 0, z: 0.5, dirty: true }, mc = $('#mapC'); let LBL = null;
  function labels() { if (LBL) return LBL; LBL = [['Bimal Pan Palace', POI.bimal, 1], ['Kanpur Central', POI.central, 1], ['Ganga Barrage', POI.barrage, 1], ['Green Park', POI.greenpark, 1], ['Phool Bagh', POI.phool, 1], ['Moti Jheel', POI.moti, 1]].map(l => ({ n: l[0], x: l[1][0] / PU, y: l[1][1] / PU, big: 1 })); for (const l of W.meta.loc || []) LBL.push({ n: l[0], x: l[1], y: l[2], loc: 1, w: l[3] }); return LBL; }
  function drawMap() {
    if (!MP.dirty || $('#p-map').hidden || A.scr !== 'pause') return; MP.dirty = false; const r = mc.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); if (mc.width !== Math.round(r.width * dpr)) { mc.width = Math.round(r.width * dpr); mc.height = Math.round(r.height * dpr); } const g = mc.getContext('2d'), Wd = mc.width, H = mc.height, z = MP.z * dpr, X = x => Wd / 2 + (x - MP.cx) * z, Y = y => H / 2 - (y - MP.cy) * z;
    g.fillStyle = '#efe8d8'; g.fillRect(0, 0, Wd, H); const x0 = MP.cx - Wd / 2 / z, x1 = MP.cx + Wd / 2 / z, y0 = MP.cy - H / 2 / z, y1 = MP.cy + H / 2 / z, maxC = MP.z < 0.045 ? 2 : MP.z < 0.11 ? 3 : MP.z < 0.3 ? 4 : 5, m = 300 * PU, lx0 = x0 * PU - m, lx1 = x1 * PU + m, ly0 = y0 * PU - m, ly1 = y1 * PU + m;
    drawOver(g, X, Y, x0, y0, x1, y1, 1.6 * dpr, 0);
    const ST = [['#f4a81a', 3.2], ['#f7c04a', 2.6], ['#ffffff', 2], ['#ffffff', 1.5], ['#fbf7ee', 1], ['#f4efe2', 0.8]];
    for (let c = maxC; c >= 0; c--) { g.strokeStyle = c <= 3 ? '#b9ae96' : '#d3c9b2'; g.lineWidth = Math.max(ST[c][1] * dpr, W.wid[c] * z) + 2 * dpr; g.beginPath(); const fine = MP.z > 0.25; for (let e = 0; e < W.nE; e++) { if (W.EC[e] !== c) continue; const ax = W.NX[W.EA[e]], ay = W.NY[W.EA[e]]; if (ax < lx0 || ax > lx1 || ay < ly0 || ay > ly1) continue; if (fine || c <= 2) { const p = W.pts(e); g.moveTo(X(p[0] / PU), Y(p[1] / PU)); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i] / PU), Y(p[i + 1] / PU)); } else { g.moveTo(X(ax / PU), Y(ay / PU)); g.lineTo(X(W.NX[W.EB[e]] / PU), Y(W.NY[W.EB[e]] / PU)); } } g.stroke(); g.strokeStyle = ST[c][0]; g.lineWidth = Math.max(ST[c][1] * dpr, W.wid[c] * z); g.stroke(); }
    if (A.route) { g.strokeStyle = '#1e9be0'; g.lineWidth = 5 * dpr; g.lineJoin = 'round'; g.beginPath(); const p = A.route.pts; for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i] / PU), Y(p[i + 1] / PU)) : g.moveTo(X(p[0] / PU), Y(p[1] / PU)); g.stroke(); }
    drawOver(g, X, Y, x0, y0, x1, y1, 1.6 * dpr, 1);
    g.textAlign = 'center'; g.lineJoin = 'round'; for (const l of labels()) { if (l.x < x0 || l.x > x1 || l.y < y0 || l.y > y1) continue; if (l.loc && MP.z < 0.03 && l.w < 60) continue; if (l.loc && MP.z < 0.06 && l.w < 15) continue; g.font = (l.big ? '900 ' : '800 ') + (l.big ? 13 : 12) * dpr + 'px Nunito'; g.strokeStyle = '#fffdf4'; g.lineWidth = 4 * dpr; g.strokeText(l.n, X(l.x), Y(l.y) - (l.big ? 10 * dpr : 0)); g.fillStyle = l.big ? '#b3125c' : '#3a2a6a'; g.fillText(l.n, X(l.x), Y(l.y) - (l.big ? 10 * dpr : 0)); if (l.big) shape(g, X(l.x), Y(l.y), 'sq', '#b3125c', 4 * dpr); }
    if (MP.z > 0.35) { g.font = '700 ' + 10 * dpr + 'px Nunito'; g.fillStyle = '#6a5a4a'; const used = new Set(); for (const l of W.meta.lm || []) { if (l[2] < x0 || l[2] > x1 || l[3] < y0 || l[3] > y1 || /New Delhi|Massacre|Kanpur Central/.test(l[0])) continue; const nm = TK.label(l[0]), cell = Math.round(X(l[2]) / (110 * dpr)) + '_' + Math.round(Y(l[3]) / (22 * dpr)); if (!nm || used.has(cell)) continue; used.add(cell); g.fillText(nm, X(l[2]), Y(l[3])); } } // one name per patch of map
    for (const l of POI.lmk || []) { const lx = l.rx / PU, ly = l.ry / PU; if (lx < x0 || lx > x1 || ly < y0 || ly > y1) continue; pin(g, X(lx), Y(ly), 7 * dpr, found(l)); if (MP.z > 0.05) { g.font = '900 ' + 11 * dpr + 'px Nunito'; g.textAlign = 'center'; g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr; g.strokeText(l.n, X(lx), Y(ly) + 20 * dpr); g.fillStyle = '#5a1f8a'; g.fillText(l.n, X(lx), Y(ly) + 20 * dpr); } }
    const S = A.S, q = G.pos(S, A.me); if (A.O && A.O.tgt && !A.O.wp) shape(g, X(A.O.tgt[0] / PU), Y(A.O.tgt[1] / PU), 'dia', '#ffd23a', 9 * dpr); if (A.wp) shape(g, X(A.wp[0] / PU), Y(A.wp[1] / PU), 'o', '#35c8ff', 8 * dpr);
    if (S.solo) { const nx = G.nextStory(S); if (nx && !S.job) { const n = S.N[GIVER[nx]]; shape(g, X(n.x / PU), Y(n.y / PU), 'sq', '#2fd06a', 7 * dpr); } } else { const o = G.pos(S, 1 - A.me); g.strokeStyle = '#fff'; g.lineWidth = 4 * dpr; g.beginPath(); g.arc(X(o.x / PU), Y(o.y / PU), 8 * dpr, 0, 7); g.stroke(); g.strokeStyle = '#1b1440'; g.lineWidth = 1.5 * dpr; g.stroke(); }
    const a = (S.P[A.me].v >= 0 ? S.V[S.P[A.me].v].a : S.P[A.me].a) * Math.PI / 2048; g.save(); g.translate(X(q.x / PU), Y(q.y / PU)); g.rotate(-a); g.scale(dpr, dpr); g.fillStyle = '#e8262a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(13, 0); g.lineTo(-9, 9); g.lineTo(-4, 0); g.lineTo(-9, -9); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  function mapInfo() { const el = $('#mapInfo'); if (A.wp) { const loc = W.locality(A.wp[0], A.wp[1]), nr = W.near(A.wp[0], A.wp[1], 1), rn = nr ? W.roadName(nr.e) : ''; el.textContent = 'Waypoint: ' + (rn ? rn + ', ' : '') + (loc || 'Kanpur') + (A.route ? ' · ' + km(A.route.m) + ' by road' : '') + '. Tap ✕ to clear it.'; } else el.textContent = 'Drag to move, pinch or + − to zoom. Touch a road to set a waypoint.'; }
  { const pts = new Map(); let moved = 0, pd = 0; const wrap = $('#mapWrap');
    wrap.addEventListener('pointerdown', e => { if (e.target.closest('#mapBtns')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; try { wrap.setPointerCapture(e.pointerId); } catch (x) {} if (pts.size === 2) { const v = [...pts.values()]; pd = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); } });
    wrap.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (pts.size === 1) { MP.cx -= dx / MP.z; MP.cy += dy / MP.z; moved += Math.abs(dx) + Math.abs(dy); } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const v = [...pts.values()], d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); if (pd > 0) MP.z = Math.max(0.02, Math.min(3, MP.z * d / pd)); pd = d; moved = 99; } MP.dirty = true; });
    const up = e => { const had = pts.delete(e.pointerId); if (!had || moved > 10 || pts.size) return; const r = mc.getBoundingClientRect(), wx = (MP.cx + (e.clientX - r.left - r.width / 2) / MP.z) * PU, wy = (MP.cy - (e.clientY - r.top - r.height / 2) / MP.z) * PU, n = W.nearNode(wx, wy); if (n < 0) return; if (A.S.job && A.S.solo) { toast('Finish or give up the job first: its route is on the map.'); return; } A.wp = [W.NX[n], W.NY[n]]; let wn = ''; for (const l of POI.lmk) if (Math.hypot(l.x - wx, l.y - wy) < 160 * PU) { A.wp = [l.rx, l.ry]; wn = l.n; break; } A.routeT = 0; A.route = null; sfx.ui(); guide(); mapInfo(); if (wn) $('#mapInfo').textContent = 'Waypoint: ' + wn + '. Tap ✕ to clear it.'; toast('Waypoint set' + (wn ? ': ' + wn : '') + '. Follow the blue line.', 1800); MP.dirty = true; if (A.tour === 7) { A.tourT = 0; } };
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', e => pts.delete(e.pointerId)); wrap.addEventListener('wheel', e => { MP.z = Math.max(0.02, Math.min(3, MP.z * (e.deltaY < 0 ? 1.25 : 0.8))); MP.dirty = true; e.preventDefault(); }, { passive: false });
    $('#mapIn').onclick = () => { MP.z = Math.min(3, MP.z * 1.6); MP.dirty = true; }; $('#mapOut').onclick = () => { MP.z = Math.max(0.02, MP.z / 1.6); MP.dirty = true; }; $('#mapMe').onclick = () => { const q = G.pos(A.S, A.me); MP.cx = q.x / PU; MP.cy = q.y / PU; MP.dirty = true; }; $('#mapClr').onclick = () => { A.wp = null; A.route = null; V.setRoute(null); guide(); mapInfo(); MP.dirty = true; }; }
  /* ---------- pause menu ---------- */
  function openPause(tab) { if (A.scr !== 'game') return; sfx.ui(); show('pause'); setTab(tab || 'map'); $('#bQuitJob').hidden = !(A.mode === 'solo' && A.S.job); engine(false, 0); if (A.tour === 6) tourNext(); }
  function resume() { sfx.ui(); show('game'); if (A.tour === 7 && A.wp) tourNext(); }
  function setTab(t) { document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); for (const k of ['map', 'jobs', 'ctl', 'set', 'help', 'log']) $('#p-' + k).hidden = k !== t; if (t === 'map') { const q = G.pos(A.S, A.me); MP.cx = q.x / PU; MP.cy = q.y / PU; if (!MP.set) { MP.z = 0.5; MP.set = 1; } MP.dirty = true; mapInfo(); } if (t === 'jobs') jobsPane(); if (t === 'log') { const el = $('#p-log'); el.textContent = ''; if (!A.log.length) el.textContent = 'Nobody has said anything yet. Walk up to people!'; for (const l of A.log.slice().reverse()) { const p = document.createElement('p'); p.textContent = l; el.appendChild(p); } } }
  document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => { sfx.ui(); setTab(b.dataset.t); }; });
  function jobsPane() { const el = $('#p-jobs'), S = A.S; el.textContent = ''; if (A.mode !== 'solo') { el.textContent = 'Jobs are for one player. With a friend you roam, race, play chor–sipahi or count fares.'; return; } const nx = G.nextStory(S); for (let i = 1; i <= G.STORY; i++) { const d = G.J[i], st = S.pf.done[i] || 0, r = document.createElement('div'); r.className = 'job'; const b = document.createElement('b'); b.textContent = i + '. ' + (st || i === nx ? d.n : '▒▒▒▒▒ ▒▒▒  · pays ₹' + d.pay) + (i === nx ? (S.job && S.job.id === i ? '  (on it now)' : '  (next: see ' + TK.WHO[GIVER[i]] + ' ' + GWHERE[GIVER[i]] + ')') : ''); const s = document.createElement('i'); s.textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : i === nx ? 'next' : 'locked'; r.append(b, s); el.appendChild(r); } const p = document.createElement('p'); p.className = 'dim'; p.textContent = 'Side work any time from Dada at the auto stand: carry passengers or deliver dabbas. Golden samosas found: ' + S.pf.sm.length + ' of 60. Fares carried: ' + S.pf.c.fares + '.'; el.appendChild(p);
    const head = t => { const h = document.createElement('h4'); h.textContent = t; h.style.margin = '10px 0 4px'; el.appendChild(h); }, line = (name, label, ok, fn) => { const r = document.createElement('div'); r.className = 'job'; const b = document.createElement('b'); b.textContent = name; const btn = document.createElement('button'); btn.className = 'b sm'; btn.textContent = label; btn.disabled = !ok; btn.onclick = () => { sfx.ui(); fn(); }; r.append(b, btn); el.appendChild(r); };
    head('Your vehicles'); for (const k of S.pf.own) line(G.VK[k].n + ' (kept by Bimal Pan Palace)', 'Call it here', S.P[0].v < 0 && !S.job, () => { if (G.callVehicle(S, k)) show('game'); else toast('Stand by a road on foot, and give it a moment between calls.'); });
    head('Landmarks found: ' + S.pf.disc.length + ' of ' + POI.lmk.length); const free = !S.h && !S.job; line('Home: Bimal Pan Palace', 'Go', free, () => { if (G.travel(S, 'home')) { show('game'); toast('Home again.'); } });
    for (const l of POI.lmk) { const got = S.pf.disc.indexOf(l.id) >= 0; line(got ? l.n : '▒▒▒▒▒▒ (not found yet: ' + l.type + ')', got ? 'Go' : 'Locked', got && free, () => { if (G.travel(S, l.id)) { show('game'); toast('Fast travel: ' + l.n + '.'); } }); }
    if (!free) { const q = document.createElement('p'); q.className = 'dim'; q.textContent = 'Fast travel works when no job is running and the havaldar is calm.'; el.appendChild(q); } }
  $('#bPause').onclick = () => openPause('map'); $('#mini').onclick = () => openPause('map'); $('#bResume').onclick = resume;
  $('#bQuit').onclick = () => { if (A.mode === 'solo' && A.S.job) ask('Leave the game? The job you are on will be given up.', toTitle); else if (A.mode === 'online') ask('Leave the game with your friend?', toTitle); else { sfx.ui(); toTitle(); } };
  $('#bQuitJob').onclick = () => ask('Give up “' + G.J[A.S.job.id].n + '”? You can start it again from the same person.', () => { A.quiet = 1; G.cancelJob(A.S); A.S.res = null; A.quiet = 0; show('game'); toast('Job given up.'); });
  $('#bWipe').onclick = () => ask('Erase all your rupees, jobs and samosas and start again?', () => { SAVE = Object.assign(FRESH(), { gfx: SAVE.gfx, auto: SAVE.auto, lo: SAVE.lo, bench: SAVE.bench, tod: SAVE.tod, big: SAVE.big, bub: SAVE.bub, tut: 1 }); D.ls.set('kalesh2-save', SAVE); if (A.mode === 'solo') { newSolo(); show('game'); } else titleNote(); });
  /* ---------- results ---------- */
  function result(r) {
    const d = G.J[r.id], S = A.S; if (r.win) { sfx.win(); delete SAVE.fails[r.id]; } else { sfx.fail(); SAVE.fails[r.id] = (SAVE.fails[r.id] || 0) + 1; } save(true); A.lastRes = r;
    if (d.t === 'fare') { toast('Sawari shift over. Fares so far: ' + S.pf.c.fares + '.'); return; }
    $('#resT').textContent = r.win ? d.n + ': done!' : d.n + ': not this time'; $('#resS').textContent = r.win ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : ''; $('#resP').textContent = r.win ? 'You earned ₹' + r.pay + '.' : (r.why || 'It did not work out.'); const jl = TK.JL[r.id]; $('#resW').textContent = jl ? TK.WHO[GIVER[r.id]] + ': “' + jl[r.win ? 2 : 3] + '”' : '';
    $('#resRetry').hidden = !!r.win; $('#resSkip').hidden = r.win || d.side || (SAVE.fails[r.id] || 0) < 3; $('#resOk').textContent = r.win ? 'Carry on' : 'Leave it for now'; show('result'); engine(false, 0);
  }
  $('#resOk').onclick = () => { sfx.ui(); show('game'); const nx = G.nextStory(A.S); if (A.lastRes && A.lastRes.win && !G.J[A.lastRes.id].side) toast(nx ? 'Next: ' + TK.WHO[GIVER[nx]] + ' ' + GWHERE[GIVER[nx]] + ' has a job. Follow the blue line.' : 'That was the last big job. Kanpur salutes you!', 4200); if (A.lastRes && A.lastRes.win && A.lastRes.id === G.STORY && !SAVE.hints.fin) { SAVE.hints.fin = 1; save(); scene(TK.SCENE.close); } };
  $('#resRetry').onclick = () => { sfx.ui(); const S = A.S, id = A.lastRes.id, d = G.J[id]; show('game'); const at = d.from ? d.from() : A.retry || POI.road, n = W.nearNode(at[0], at[1]); warp(W.NX[n], W.NY[n]); if (G.startJob(S, id, 1)) jobStarted(id); toast('Again, from the start of the job. ' + (SAVE.easy ? '' : 'Easy mode (in Settings) gives more time.'), 3600); };
  $('#resSkip').onclick = () => ask('Skip “' + G.J[A.lastRes.id].n + '” and move on? It will count as done with one star.', () => { A.S.pf.done[A.lastRes.id] = 1; delete SAVE.fails[A.lastRes.id]; save(true); show('game'); toast('Skipped. On to the next one.'); });
  function warp(x, y) { const S = A.S, p = S.P[0]; if (p.v >= 0) { const v = S.V[p.v]; v.x = x; v.y = y; v.sp = 0; } else { p.x = x; p.y = y; } S.h = 0; }
  /* ---------- two phones ---------- */
  const MDNOTE = { 1: 'Ride around the same Kanpur together. No jobs, no score.', 2: 'Scooters from Bimal Pan Palace through gold gates along the main roads. First to the last gate wins.', 3: 'One is the chor, one the sipahi. Four rounds of a minute; you swap each time.', 4: 'Three minutes. Whoever carries more passengers wins.' };
  const N_ = D.Online({ app: 'kanpur-kalesh-v1', proto: 4, game: 'Kanpur Kalesh', invite: 'Come and ride around Kanpur with me!', makeStart: () => ({ md: A.onMode }),
    onPeer(side) { $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onPick').hidden = false; document.querySelectorAll('#onModes .chip').forEach(c => { c.disabled = side !== 0; }); $('#pickNote').textContent = side === 0 ? 'Pick the game' : 'Your friend picks the game'; pickMode(A.onMode, false); if (side === 0) N_.send({ t: 'md', md: A.onMode }); lobby(); },
    onMsg(m) { if (m && m.t === 'md' && N_.side === 1 && [1, 2, 3, 4].includes(m.md)) pickMode(m.md, false); if (m && m.t === 'ready' && A.scr === 'over' && !N_.readyMe) { $('#ovWait').textContent = them() + ' wants another go.'; $('#ovWait').hidden = false; } lobby(); },
    onGone(t) { if (A.mode === 'online') { A.mode = ''; newSoloDemo(); } show('online'); N_.screen(); $('#onReady').hidden = true; $('#onPick').hidden = true; N_.status(t, 1); },
    onStart(m) { const md = [1, 2, 3, 4].includes(m.md) ? m.md : 1; A.S = G.newGame({ seed: m.seed, mode: md }); A.mode = 'online'; A.me = N_.side; resetRun(); A.ovShown = false; show('game'); V.setTod(SAVE.tod); Mu.play(md === 1 ? 'town' : 'job'); toast(md === 3 ? (A.S.m.it === A.me ? 'You are the sipahi. Count to three!' : 'You are the chor. Run!') : md === 2 ? 'Get on your scooter and follow the gates!' : md === 4 ? 'Get a vehicle and find the waving passengers!' : 'Kanpur, together', 3200); return { state: A.S, step: G.step }; } });
  const them = () => (N_.them && N_.them.name) || 'Your friend';
  function lobby() { if (A.scr === 'online' && N_.peer) N_.status(N_.readyMe ? 'Waiting for ' + them() + ' to be ready…' : 'Connected to ' + them() + '. Tap “I\'m ready” to start.'); }
  function pickMode(md, tell) { A.onMode = md; document.querySelectorAll('#onModes .chip').forEach(c => c.classList.toggle('on', +c.dataset.md === md)); $('#mdNote').textContent = MDNOTE[md]; if (tell) N_.send({ t: 'md', md }); }
  document.querySelectorAll('#onModes .chip').forEach(c => { c.onclick = () => { if (N_.side !== 0) return; sfx.ui(); pickMode(+c.dataset.md, true); }; });
  $('#onReady').onclick = () => { sfx.ui(); $('#onReady').disabled = true; N_.ready(); lobby(); };
  $('#onBack').onclick = () => { sfx.ui(); D.prof.name = D.cleanName($('#nameIn').value) || D.prof.name; D.saveProf(); N_.leave(); show('title'); };
  $('#nameIn').addEventListener('change', () => { D.prof.name = D.cleanName($('#nameIn').value) || D.prof.name; D.saveProf(); N_.sendMe(); });
  function openOnline() { $('#nameIn').value = D.prof.name || ''; show('online'); N_.screen(); pickMode(A.onMode, false); $('#onReady').hidden = !N_.peer; $('#onPick').hidden = !N_.peer; }
  const REC = D.records('kalesh-rec');
  function versusOver() { const S = A.S, m = S.m, me = A.me, won = m.win === -1 ? null : m.win === me; $('#ovT').textContent = won == null ? 'A draw!' : won ? 'You win!' : them() + ' wins'; $('#ovP').textContent = m.k === 2 ? 'Gates: you ' + S.P[me].sc + ', ' + them() + ' ' + S.P[1 - me].sc + '.' : m.k === 3 ? 'Points: you ' + S.P[me].sc + ', ' + them() + ' ' + S.P[1 - me].sc + '.' : 'Fares: you ' + S.P[me].sc + ', ' + them() + ' ' + S.P[1 - me].sc + '.'; let rec = null; try { rec = N_.them ? REC.friend(N_.them.id, N_.them.name, won === null ? undefined : won) : null; } catch (e) {} $('#ovRec').textContent = rec && rec.w != null ? 'Against ' + them() + ': ' + rec.w + ' won, ' + rec.l + ' lost.' : ''; N_.ended = true; $('#ovWait').hidden = true; $('#ovAgain').disabled = false; show('over'); if (won) sfx.win(); else sfx.fail(); engine(false, 0); }
  $('#ovAgain').onclick = () => { sfx.ui(); $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for ' + them() + '…'; $('#ovWait').hidden = false; N_.ready(); };
  $('#ovMenu').onclick = () => { sfx.ui(); toTitle(); };
  /* ---------- the loop ---------- */
  function tick() { tick0(); if (A.S) AC.snap(A.S); } // after every step: remember positions for smooth drawing
  function tick0() {
    A.tick++; const S = A.S; if (!S) return;
    if (A.mode === '') { if (A.scr === 'title') G.step(S, [0]); return; }
    if (A.mode === 'online') { if (!N_.eng) return; const s = N_.tick(buildInput()); if (s) A.S = s; }
    else { if (A.scr !== 'game' || A.hold) return; G.step(S, [buildInput()]); }
    const T = A.S; events(); ambient(); if (A.mode === 'solo') { tourTick(); if (T.res && !A.quiet) { const r = T.res; T.res = null; result(r); } if (T.t % 600 === 0) save(); }
    if (A.mode === 'online' && T.m && T.m.win > -2 && !A.ovShown) { A.ovShown = true; setTimeout(versusOver, 900); }
    if (T.t % 6 === 0) hud(); if (T.t % 12 === 0) guide(); if (T.t % 8 === 0) drawMini(); if (T.t % 30 === 0) V.setSamosas(T, POI);
  }
  let fN = 0, fT = performance.now(), lastR = 0, slow = 0, quick = 0, chgT = 0, raiseT = -1e9, noRaise = false, raises = 0, mapBad = 0, mapLoad = 0;
  /* Picture quality. The ladder is: Fastest at a smaller size, Fastest, Medium, Best. On Auto the game steps down when it
     cannot hold about 28 frames a second for three seconds, and carefully back up (never to Best, at most once a minute). */
  const GFXN = ['Fastest', 'Medium', 'Best']; const autoOn = () => SAVE.auto !== 0 && !QS.has('noauto');
  function applyGfx() { V.scale = SAVE.gfx === 0 && SAVE.lo ? 0.72 : 1; V.setQuality(SAVE.gfx); }
  function autoGfx(now) {
    if (!autoOn() || document.hidden || !(A.scr === 'game' || A.scr === 'title') || V.boot) { slow = quick = 0; return; }
    if (A.fps < 28) { quick = 0; if (++slow >= (SAVE.bench ? 3 : 2)) { slow = 0; if (SAVE.gfx > 0) SAVE.gfx--; else if (!SAVE.lo) SAVE.lo = 1; else return; if (now - raiseT < 20000) noRaise = true; chgT = now; applyGfx(); gfxUpd(); if (A.scr === 'game') toast('Picture set to ' + GFXN[SAVE.gfx] + ' to keep things smooth.'); save(); } }
    else { slow = 0; if (A.fps >= 50 && !noRaise && raises < 2 && (SAVE.lo || SAVE.gfx < 1)) { if (++quick >= 20 && now - chgT > 60000) { quick = 0; if (SAVE.lo) SAVE.lo = 0; else SAVE.gfx++; raises++; raiseT = chgT = now; applyGfx(); gfxUpd(); save(); } } else quick = 0; }
    if (!SAVE.bench && now - benchT > 9000) { SAVE.bench = 1; save(); }
  }
  let benchT = 0;
  function mapNote() { const st = V.mapState(); if (st === 'retry') { mapBad++; if (A.scr === 'game' && mapBad % 4 === 1) toast('No connection. Retrying the map…', 3600); } else { if (mapBad && A.scr === 'game') toast('The map is back.', 1600); mapBad = 0; if (st === 'load') { if (++mapLoad >= 2 && A.scr === 'game') toast('Loading map…', 1300); } else mapLoad = 0; } }
  function render(now, alpha) {
    const dt = Math.min(0.1, (now - lastR) / 1000) || 0.016; lastR = now; if (!A.S || !V.ready) return; if (A.scr === 'title' || A.scr === 'online') V.camYaw += dt * 0.08;
    V.frame(A.S, A.me, dt, alpha); V.cull(); placeBubbles(); drawMap(); const p = A.S.P[A.me]; if (A.scr === 'game' && p.v >= 0) { const v = A.S.V[p.v]; KS.engine(true, Math.abs(v.sp) / 68.27, v.k, I.btn.gas || I.key.up || I.key.space); KS.skid(Math.min(1, Math.abs(((v.va - v.a + 6144) & 4095) - 2048) / 500) * (Math.abs(v.sp) > 400 ? 1 : 0)); } else { KS.engine(false, 0, 4); KS.skid(0); if (A.scr === 'game' && (I.jx || I.jy || I.key.up || I.key.left || I.key.right || I.key.down) && p.st === 0) KS.step(Math.hypot(I.jx, I.jy) > 0.8); }
    if (A.scr === 'game') { KS.ambience(true, SAVE.tod === 2, Math.min(1, A.crowd || 0)); KS.siren(A.S.mode <= 1 && A.S.h > 2000 && A.S.V.some(c => c.on && c.ai === 2)); } else { KS.ambience(false, 0, 0); KS.siren(false); }
    fN++; if (now - fT > 1000) { A.fps = fN * 1000 / (now - fT); fN = 0; fT = now; if (!benchT) benchT = now; autoGfx(now); mapNote(); if (QS.has('debug')) { const s = V.stats; $('#dbg').hidden = false; $('#dbg').textContent = `${A.fps.toFixed(0)} fps  calls ${s.calls}  tris ${s.tris}  skinned ${AC.stats.skinned}  tex ${s.tex}  geo ${s.geo}  tiles ${s.tiles || 0}`; } }
  }
  /* ---------- settings and buttons ---------- */
  let gfxUpd = () => {};
  // volume, buzz and subtitles: added to the settings page here
  function moreSettings() { const pane = $('#p-set'), after = $('#sMus').closest('.set'); if (!after || $('#sVolS')) return;
    const slider = (id, label, get, set) => { const r = document.createElement('div'); r.className = 'set'; const sp = document.createElement('span'); sp.textContent = label; const i = document.createElement('input'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.id = id; i.value = Math.round(get() * 100); i.style.cssText = 'flex:1;min-width:120px;height:36px'; i.oninput = () => { Snd.audio(); set(i.value / 100); }; i.onchange = () => sfx.ui(); r.append(sp, i); return r; };
    const onoff = (id, label, get, set) => { const r = document.createElement('div'); r.className = 'set'; const sp = document.createElement('span'); sp.textContent = label; const box = document.createElement('div'); box.className = 'chips'; box.id = id; for (const [v, t] of [[1, 'On'], [0, 'Off']]) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.v = v; b.textContent = t; box.appendChild(b); } r.append(sp, box); after.after(r); chips(id, get, set); return r; };
    onoff('sSub', 'English under the Hinglish', () => SAVE.sub === 0 ? 0 : 1, v => { SAVE.sub = v; }); onoff('sVib', 'Vibration', () => KS.vib ? 1 : 0, v => { KS.setVib(!!v); if (v) KS.buzz(40); });
    after.after(slider('sVolM', 'Music volume', () => Mu.vol, v => Mu.setVol(v))); after.after(slider('sVolS', 'Sound volume', () => KS.vol, v => KS.setVol(v)));
    const cue = document.createElement('p'); cue.className = 'dim'; cue.textContent = '↓ More settings below: scroll down.'; pane.prepend(cue); pane.addEventListener('scroll', () => { cue.hidden = pane.scrollTop > 20; }); }
  function wire() {
    chips('sDiff', () => SAVE.easy, v => { SAVE.easy = v; if (A.S && A.mode === 'solo') A.S.easy = v; }); gfxUpd = chips('sGfx', () => SAVE.auto !== 0 ? 3 : SAVE.gfx, v => { if (v === 3) SAVE.auto = 1; else { SAVE.auto = 0; SAVE.gfx = v; SAVE.lo = 0; } applyGfx(); if (A.S && A.mode === 'solo') G.setDen(A.S, SAVE.gfx); }); chips('sCam', () => SAVE.cam === 0 ? 0 : 1, v => { SAVE.cam = v; V.camAuto = v !== 0; }); chips('sTod', () => SAVE.tod, v => { SAVE.tod = v; V.setTod(v); if (A.S && A.mode === 'solo') G.setNight(A.S, v === 2); });
    chips('sBig', () => SAVE.big, v => { SAVE.big = v; document.body.classList.toggle('bigtext', !!v); }); chips('sSnd', () => Snd.on ? 1 : 0, v => { Snd.audio(); KS.setOn(!!v); }); moreSettings(); chips('sMus', () => Mu.on ? 1 : 0, v => Mu.set(!!v)); chips('sBub', () => SAVE.bub, v => { SAVE.bub = v; });
    document.body.classList.toggle('bigtext', !!SAVE.big);
    $('#bPlay').onclick = () => { sfx.ui(); if (!SAVE.pf && !SAVE.tut) SAVE.tut = 1; play(); }; $('#bOnline').onclick = () => { Snd.audio(); sfx.ui(); openOnline(); };
    const menuTab = t => () => { Snd.audio(); sfx.ui(); A.scr = 'game'; A.fromTitle = true; show('pause'); setTab(t); $('#bQuitJob').hidden = true; $('#bResume').textContent = 'Back'; };
    $('#bSet').onclick = menuTab('set'); $('#bHelp').onclick = menuTab('help');
    $('#bResume').onclick = () => { if (A.fromTitle) { A.fromTitle = false; $('#bResume').textContent = 'Back to the game'; sfx.ui(); show('title'); titleNote(); } else resume(); };
    $('#bQuit').addEventListener('click', () => { if (A.fromTitle) { A.fromTitle = false; $('#bResume').textContent = 'Back to the game'; } }, true);
    $('#rotX').onclick = () => { $('#rot').hidden = true; SAVE.hints.rot = 1; save(); };
    addEventListener('resize', () => { V.resize(); MP.dirty = true; }); document.addEventListener('visibilitychange', () => { if (document.hidden && A.mode === 'solo' && A.scr === 'game') openPause('map'); if (document.hidden) save(); });
  }
  /* ---------- start-up ---------- */
  async function boot() {
    const bar = $('#bar i'), tip = $('#loadTip'); let ti = (Math.random() * TK.TIPS.length) | 0; tip.textContent = 'Tip: ' + TK.TIPS[ti]; const tipT = setInterval(() => { tip.textContent = 'Tip: ' + TK.TIPS[++ti % TK.TIPS.length]; }, 3500);
    try {
      const t0 = performance.now(); await W.load('map/', p => { bar.style.width = Math.round(4 + p * 46) + '%'; }); A.loadMap = performance.now() - t0; POI = G.places(); loadOver();
      $('#loadT').textContent = 'Waking up the neighbours…'; V.init($('#c')); applyGfx(); V.camAuto = SAVE.cam !== 0; V.setTod(SAVE.tod); await AC.load(p => { bar.style.width = Math.round(50 + p * 35) + '%'; }); V.setPieces(POI);
      newSoloDemo(); wire(); $('#loadT').textContent = 'Sweeping the street outside Bimal Pan Palace…'; V.boot = true; D.loop(tick, render);
      await new Promise(res => { let n = 0; const go = () => { n++; bar.style.width = Math.min(99, 85 + n) + '%'; if ((V.pending() === 0 && n > 10) || n > 400) res(); else setTimeout(go, 60); }; go(); });
      clearInterval(tipT); A.loadAll = performance.now() - t0; V.boot = false; show('title'); titleNote(); const r = N_.fromLink(); if (r) { openOnline(); N_.join(r, false); }
    } catch (e) { console.error(e); clearInterval(tipT); $('#loadT').textContent = 'The map of Kanpur would not load. Check your connection and reload the page.'; }
  }
  window.KK = { A, G, V, W, AC, I, KS, Mu, openShop, scene, N: N_, SAVE: () => SAVE, warp, play, objective, tourNext, openPause, POI: () => POI };
  boot();
})();
