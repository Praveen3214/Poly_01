/* Shared pieces for the two-player games on this site (Blast Maze, Siege Rush):
   player name and id, records, a small sound kit, and online play with rollback (see ../net.js).
   A game supplies a deterministic step(S, [in0, in1]) and integer inputs; this file does the rest of the online plumbing. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);

  /* ---------- name, id and records ---------- */
  const cleanName = t => String(t || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const prof = ls.get('tclash-prof', {}) || {};
  if (typeof prof.id !== 'string' || !/^[0-9a-f]{16}$/.test(prof.id)) { const b = new Uint8Array(8); crypto.getRandomValues(b); prof.id = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }
  prof.name = cleanName(prof.name);
  function saveProf() { const cur = ls.get('tclash-prof', {}) || {}; cur.id = prof.id; cur.name = prof.name; ls.set('tclash-prof', cur); }
  saveProf();
  function records(key) {
    const r = ls.get(key, {}) || {}; r.solo = r.solo || {}; r.f = r.f || {};
    return {
      r, save() { ls.set(key, r); },
      solo(k, won) { const x = r.solo[k] || { w: 0, l: 0 }; if (won === true) x.w++; else if (won === false) x.l++; r.solo[k] = x; ls.set(key, r); return x; },
      friend(id, name, won) { if (!id) return null; const x = r.f[id] || { n: name, w: 0, l: 0 }; x.n = name; if (won === true) x.w++; else if (won === false) x.l++; r.f[id] = x; ls.set(key, r); return x; }
    };
  }

  /* ---------- sound ---------- */
  const Snd = { ctx: null, bus: null, on: true, key: '' };
  Snd.init = key => { Snd.key = key; Snd.on = ls.get(key, true) !== false; };
  Snd.audio = () => {
    if (Snd.ctx) { if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); return Snd.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const c = Snd.ctx = new AC(); Snd.bus = c.createGain(); Snd.bus.gain.value = Snd.on ? 0.9 : 0;
    const comp = c.createDynamicsCompressor(); Snd.bus.connect(comp); comp.connect(c.destination); return c;
  };
  Snd.set = on => { Snd.on = on; ls.set(Snd.key, on); if (Snd.bus) Snd.bus.gain.value = on ? 0.9 : 0; };
  Snd.tone = (f, dt, dur, type = 'sine', vol = 0.2, f2) => { const c = Snd.ctx; if (!c || !Snd.on) return; const t0 = c.currentTime + (dt || 0), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(Snd.bus); o.start(t0); o.stop(t0 + dur + 0.05); };
  Snd.noise = (dt, dur, vol, freq = 800, type = 'lowpass') => { const c = Snd.ctx; if (!c || !Snd.on) return; const t0 = c.currentTime + (dt || 0), b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(f); f.connect(g); g.connect(Snd.bus); s.start(t0); };
  const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

  /* ---------- online ---------- */
  /* o: {app, proto, game (name for invites), invite (text), onPeer(side), onStart(msg), onMsg(msg), onGone(text), makeStart() -> extra fields for the start message}
     Expects these elements: #onStart #onWait #mkRoom #codeIn #joinRoom #codeOut #shareCode #onStatus */
  function Online(o) {
    const N = { c: null, tok: 0, code: '', side: 0, peer: false, them: null, readyMe: false, readyThem: false, eng: null, mid: 0, stallT: 0, ended: false };
    const inClaude = /(^|\.)claude\.(ai|site)$|claudeusercontent|anthropic/.test(location.hostname);
    N.status = (t, err) => { const el = $('#onStatus'); if (!el) return; el.textContent = t; el.style.color = err ? '#ff6b6b' : ''; };
    N.screen = () => { $('#onStart').hidden = !!N.c; $('#onWait').hidden = !N.c; if (inClaude) N.status('Online play works on the game\'s own website, not inside the Claude app.', 1); };
    N.sendMe = () => { if (N.c && N.peer) N.c.send({ t: 'me', id: prof.id, name: prof.name }); };
    N.send = m => { if (N.c && N.peer) N.c.send(m); };
    const setRoomParam = c => { try { const u = new URL(location.href); if (c) u.searchParams.set('room', c); else u.searchParams.delete('room'); history.replaceState(null, '', u.pathname + u.search); } catch (e) {} };
    N.join = async (code, created) => {
      if (!window.TCNet || !window.Trystero || !window.RTCPeerConnection) { N.status('Online play is not supported in this browser. Try Chrome.', 1); return; }
      if (N.c) N.leave();
      Object.assign(N, { code, peer: false, them: null, readyMe: false, readyThem: false, eng: null, ended: false });
      $('#codeOut').textContent = code; $('#onStart').hidden = true; $('#onWait').hidden = false; N.status('Connecting…'); setRoomParam(code);
      const tok = ++N.tok, ok = f => (...a) => { if (tok === N.tok) f(...a); };
      let c;
      try {
        c = await window.TCNet.connect(code, {
          onStatus: ok(t => { if (!N.peer) N.status(t); }),
          onError: ok(t => { if (!N.peer) N.status(t, 1); }),
          onPeer: ok(side => { N.side = side; N.peer = true; N.sendMe(); N.status('Connected!'); vib(30); o.onPeer && o.onPeer(side); }),
          onLeave: ok(() => N.gone('Your friend left. They can rejoin with the same code.')),
          onInput: ok(p => { if (N.eng) N.eng.recv(p); }),
          onMsg: ok(msg)
        }, { app: o.app, turn: '../api/turn', proto: o.proto });
      } catch (e) { console.warn(e); N.status('Could not start online play. Check your internet connection and try again.', 1); return; }
      if (tok !== N.tok) { c.leave(); return; }
      N.c = c; if (!N.peer) N.status(created ? 'Room ready. Share the code, then wait here for your friend.' : 'Looking for your friend\'s room… (they must have it open too)');
    };
    N.leave = () => { N.tok++; if (N.c) N.c.leave(); N.c = null; N.peer = false; N.eng = null; setRoomParam(''); };
    N.gone = t => { const was = N.peer; N.peer = false; N.eng = null; N.readyMe = N.readyThem = false; if (was || N.c) o.onGone && o.onGone(t); };
    function msg(m) {
      if (m.t === 'hello') { if (m.v !== o.proto) { N.gone('You and your friend have different versions of the game. Both of you reload the page.'); N.leave(); } return; }
      if (m.t === 'me') { N.them = { id: typeof m.id === 'string' && /^[0-9a-f]{16}$/.test(m.id) ? m.id : '', name: cleanName(m.name) || 'Friend' }; o.onMsg && o.onMsg({ t: 'them' }); return; }
      if (m.t === 'bye') { N.gone('Your friend left. They can rejoin with the same code.'); return; }
      if (m.t === 'h') { if (N.eng) N.eng.recvHash(m); return; }
      if (m.t === 'ready') { N.readyThem = true; o.onMsg && o.onMsg(m); N.maybeStart(); return; }
      if (m.t === 'start' && N.side === 1) { N.begin(m); return; }
      o.onMsg && o.onMsg(m);
    }
    N.ready = () => { N.readyMe = true; N.send({ t: 'ready' }); N.maybeStart(); };
    N.maybeStart = () => {
      if (N.side !== 0 || !N.readyMe || !N.readyThem || !N.c) return;
      const rtt = N.c.rtt || 60, delay = rtt < 100 ? 2 : rtt < 180 ? 3 : 4, b = new Uint32Array(1); crypto.getRandomValues(b);
      const m = { t: 'start', mid: N.mid + 1, seed: (b[0] % 2000000000) + 1, delay, ...(o.makeStart ? o.makeStart() : {}) };
      N.send(m); N.begin(m);
    };
    N.begin = m => {
      if (!Number.isInteger(m.seed) || !Number.isInteger(m.mid)) return;
      N.readyMe = N.readyThem = false; N.mid = m.mid; N.ended = false; N.stallT = 0;
      const delay = [2, 3, 4].includes(m.delay) ? m.delay : 3;
      const g = o.onStart(m);   // the game returns {state, step, onEvents}
      N.eng = new window.TCNet.Rollback({ state: g.state, step: g.step, me: N.side, delay, mid: m.mid, send: p => N.c && N.c.sendFast(p), onEvents: g.onEvents });
      N.eng.rtt = N.c ? N.c.rtt : 0;
    };
    /* one 60 Hz tick with my input; returns the current state */
    N.tick = input => {
      const E = N.eng; if (!E) return null;
      E.rtt = N.c ? N.c.rtt : 0; const r = E.tick(input | 0); N.stallT = r === 'stall' ? N.stallT + 1 : 0;
      if (!N.ended && E.silence() > 6000) { N.gone('The connection to your friend was lost.'); return null; }
      return E.S;
    };
    N.netLine = () => { if (!N.c) return ''; const r = Math.round(N.c.rtt || 0); return (r ? r + ' ms' : '') + (N.c.kind ? ' · ' + N.c.kind : '') + (N.eng && N.eng.desync >= 0 ? ' · out of sync' : ''); };
    N.inClaude = inClaude;
    // wire the online screen
    $('#mkRoom').onclick = () => { Snd.audio(); N.join(window.TCNet.newCode(), true); };
    $('#joinRoom').onclick = () => { Snd.audio(); const c = window.TCNet.cleanCode($('#codeIn').value); if (c.length < 6) { N.status('Type the 6-character code your friend sent you.', 1); return; } N.join(c, false); };
    $('#codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('#joinRoom').click(); });
    $('#shareCode').onclick = async () => {
      const url = location.origin + location.pathname + '?room=' + N.code, text = `${o.invite} Join room ${N.code} in ${o.game}:`;
      if (navigator.share) { try { await navigator.share({ title: o.game, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text + ' ' + url); N.status('Invite copied. Paste it to your friend.'); } catch (e) { N.status('Send your friend this code: ' + N.code); }
    };
    // an invite link opens straight into the room
    N.fromLink = () => { try { const r = window.TCNet && window.TCNet.cleanCode(new URLSearchParams(location.search).get('room')); if (r && r.length === 6 && !inClaude) { $('#codeIn').value = r; return r; } } catch (e) {} return null; };
    return N;
  }

  /* ---------- fixed 60 Hz loop ---------- */
  function loop(tick, render) {
    let acc = 0, last = performance.now(), errs = 0; const STEP = 1000 / 60;
    function f(now) {
      requestAnimationFrame(f);
      acc += Math.min(200, now - last); last = now; let n = 0;
      try { while (acc >= STEP && n < 5) { tick(); acc -= STEP; n++; } if (n >= 5) acc = 0; render(now, acc / STEP); }
      catch (e) { if (errs++ < 3) console.error(e); }
    }
    requestAnimationFrame(f);
  }

  /* deterministic random numbers kept inside a game state (an integer, so it survives copying) */
  function rnd(S) { let x = S.rs | 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; S.rs = x | 0; return (x >>> 0) % 1000003 / 1000003; }
  const isqrt = n => Math.floor(Math.sqrt(n));

  window.Duel = { $, prof, saveProf, cleanName, ls, records, Snd, vib, Online, loop, rnd, isqrt };
  if (typeof module !== 'undefined' && module.exports) module.exports = window.Duel;
})();
