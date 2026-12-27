/* Kanpur Kalesh: the music. Every note is made here by the Web Audio API; no recordings and no radio.
   Each part of town has its own little tune, grown from a seed; a chase and a job have theirs. Music has its own switch. */
(function () {
  'use strict';
  const D = window.Duel, Snd = D.Snd;
  const M = { on: D.ls.get('kalesh-music', true) !== false, vol: +D.ls.get('kalesh-mvol', 0.7), mode: null, bus: null, step: 0, next: 0, notes: 0, err: '' };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const SCALES = { day: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21], sweet: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16], dusk: [0, 2, 3, 7, 8, 12, 14, 15, 19, 20], hot: [0, 1, 4, 5, 7, 8, 11, 12, 13, 16] };
  const MODES = {
    title: { bpm: 96, key: 50, sc: 'sweet', seed: 11, rest: 38, drum: 'k..h..k.k..h.kh.', lead: 'triangle', vol: 0.19 },
    town: { bpm: 104, key: 48, sc: 'day', seed: 23, rest: 34, drum: 'k.h.k.hhk.h.kkh.', lead: 'triangle', vol: 0.17 },
    bazaar: { bpm: 118, key: 52, sc: 'day', seed: 37, rest: 22, drum: 'k.hkk.h.k.hkkshs', lead: 'square', vol: 0.13 },
    calm: { bpm: 80, key: 45, sc: 'sweet', seed: 51, rest: 48, drum: 'k.......h...k...', lead: 'sine', vol: 0.2 },
    old: { bpm: 92, key: 47, sc: 'dusk', seed: 67, rest: 36, drum: 'k..k..h.k..k.hh.', lead: 'triangle', vol: 0.18 },
    chase: { bpm: 150, key: 50, sc: 'hot', seed: 83, rest: 12, drum: 'k.hkkshkk.hkkshs', lead: 'sawtooth', vol: 0.11 },
    job: { bpm: 128, key: 53, sc: 'day', seed: 97, rest: 20, drum: 'k.h.kkh.k.h.kshh', lead: 'square', vol: 0.13 },
    night: { bpm: 72, key: 45, sc: 'dusk', seed: 131, rest: 52, drum: 'k.......h.......', lead: 'sine', vol: 0.2 },
    win: { bpm: 132, key: 55, sc: 'sweet', seed: 149, rest: 10, drum: 'k.hkk.hsk.hkkshs', lead: 'triangle', vol: 0.16 },
    caught: { bpm: 66, key: 43, sc: 'dusk', seed: 163, rest: 44, drum: 'k...h...k..kh...', lead: 'triangle', vol: 0.17 }
  };
  // grow a 64-step tune: the lead wanders by small steps and comes home at the end of each bar pair; the bass walks under it
  for (const k in MODES) {
    const T = MODES[k]; let x = T.seed * 2654435761 | 0; const r = n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; };
    T.l = []; T.b = []; let p = 4;
    for (let i = 0; i < 64; i++) {
      if (i % 32 === 0) p = 4; const end = i % 16 >= 14;
      if (end) { T.l.push(i % 16 === 14 ? (i % 32 > 16 ? 5 : 2) : -1); } else if (r(100) < T.rest && i % 4) T.l.push(-1); else { p += [-2, -1, -1, 0, 1, 1, 2, 3][r(8)]; p = p < 0 ? 1 : p > 9 ? 8 : p; T.l.push(p); }
      T.b.push(i % 8 === 0 ? [0, 0, 3, 4, 0, 2, 3, 4][(i >> 3) & 7] : i % 8 === 3 || i % 8 === 6 ? (r(3) ? [0, 0, 3, 4, 0, 2, 3, 4][(i >> 3) & 7] : 2) : -1);
    }
  }
  function bus() { const c = Snd.ctx; if (!c) return null; if (!M.bus) { M.bus = c.createGain(); M.bus.gain.value = M.on ? 0.6 * M.vol : 0; const cmp = c.createDynamicsCompressor(); M.bus.connect(cmp); cmp.connect(c.destination); } return M.bus; }
  function pluck(t, f, dur, vol, type) {
    const c = Snd.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f * 1.014, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(M.bus); o.start(t); o.stop(t + dur + 0.03); M.notes++;
  }
  function drum(t, k) {
    const c = Snd.ctx;
    if (k === 'k' || k === 's') { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(k === 'k' ? 160 : 340, t); o.frequency.exponentialRampToValueAtTime(k === 'k' ? 56 : 200, t + 0.13); g.gain.setValueAtTime(k === 'k' ? 0.45 : 0.24, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 'k' ? 0.2 : 0.12)); o.connect(g); g.connect(M.bus); o.start(t); o.stop(t + 0.24); }
    if (k === 'h' || k === 's') { if (!M.hiss) { const b = c.createBuffer(1, c.sampleRate * 0.2 | 0, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; M.hiss = b; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = M.hiss; f.type = 'highpass'; f.frequency.value = 6500; g.gain.setValueAtTime(k === 'h' ? 0.09 : 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); s.connect(f); f.connect(g); g.connect(M.bus); s.start(t); s.stop(t + 0.08); }
    M.notes++;
  }
  function schedule() {
    const c = Snd.ctx; if (!c || !M.mode || !M.on) return;
    try {
      if (c.state !== 'running') return; const T = MODES[M.mode], e8 = 30 / T.bpm, sc = SCALES[T.sc];
      if (M.next < c.currentTime) M.next = c.currentTime + 0.06;
      while (M.next < c.currentTime + 0.3) {
        const i = M.step, t = M.next + ((i & 1) ? 0.12 * e8 : 0), l = T.l[i % 64], b = T.b[i % 64], dk = T.drum[i % 16];
        if (l >= 0) pluck(t, hz(T.key + 12 + sc[l]), T.lead === 'sine' ? 0.7 : 0.3, T.vol, T.lead);
        if (b >= 0) pluck(t, hz(T.key - 12 + sc[b]), e8 * 1.5, 0.26, 'sawtooth');
        if (dk !== '.') drum(t, dk);
        if (i % 16 === 0) { pluck(t, hz(T.key), e8 * 15, 0.06, 'sine'); pluck(t, hz(T.key + 7), e8 * 15, 0.045, 'sine'); }
        M.step++; M.next += e8;
      }
    } catch (e) { M.err = String(e && e.message || e); }
  }
  // one tune fades out as the next comes in
  const level = () => M.on ? 0.6 * M.vol : 0;
  M.play = mode => { if (mode === M.mode || mode === M.want) return; M.want = mode; const c = Snd.ctx; clearTimeout(M.xf);
    const go = () => { M.mode = mode; M.want = undefined; M.step = 0; M.next = 0; if (mode && M.on && Snd.ctx) { bus(); const t = Snd.ctx.currentTime; M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(0.0001, t); M.bus.gain.linearRampToValueAtTime(level(), t + 0.5); schedule(); } };
    if (c && M.bus && M.mode && M.on) { const t = c.currentTime; M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(M.bus.gain.value, t); M.bus.gain.linearRampToValueAtTime(0.0001, t + 0.35); M.xf = setTimeout(go, 380); } else go(); };
  M.set = on => { M.on = !!on; D.ls.set('kalesh-music', M.on); if (on) { Snd.audio(); bus(); M.next = 0; } if (M.bus) { M.bus.gain.cancelScheduledValues(0); M.bus.gain.value = level(); } };
  M.setVol = v => { M.vol = Math.max(0, Math.min(1, +v || 0)); D.ls.set('kalesh-mvol', M.vol); if (M.bus) { M.bus.gain.cancelScheduledValues(0); M.bus.gain.value = level(); } };
  M.state = () => ({ on: M.on, mode: M.mode, notes: M.notes, step: M.step, ctx: Snd.ctx ? Snd.ctx.state : 'none', err: M.err });
  M.timer = setInterval(() => { if (Snd.ctx && !M.bus && M.on && M.mode) bus(); schedule(); }, 90);
  window.MMMusic = M;

  /* ---- the sounds of the street: engines, tyres, feet, the air of the place, the whistle and the siren ---- */
  const K = { vol: +D.ls.get('kalesh-svol', 0.8), vib: D.ls.get('kalesh-vib', true) !== false, eng: null, amb: null, sir: null, skd: null, stepT: 0 };
  // engine character by vehicle kind: [base Hz, Hz per m/s, wave, filter, loudness, putter depth]
  const ENG = { 0: [72, 5.6, 'sawtooth', 520, 1, 0.5], 1: [58, 6.4, 'sawtooth', 700, 1.15, 0.7], 2: [64, 4.2, 'square', 420, 1.1, 0.9], 3: [52, 3.4, 'sawtooth', 380, 0.9, 0.2], 4: [50, 3.6, 'sawtooth', 420, 0.85, 0.15], 5: [46, 3.3, 'sawtooth', 460, 0.9, 0.12], 6: [36, 2.2, 'sawtooth', 300, 1.2, 0.35], 7: [48, 3.8, 'sawtooth', 500, 1, 0.15], 8: [40, 2.6, 'square', 320, 1.1, 0.5], 9: [38, 2.4, 'sawtooth', 300, 1.15, 0.3], 10: [0, 0, 'sine', 200, 0, 0] };
  const out = () => { const c = Snd.ctx; if (!c) return null; if (!K.bus) { K.bus = c.createGain(); K.bus.gain.value = 1; K.bus.connect(Snd.bus); Snd.bus.gain.value = Snd.on ? 0.9 * K.vol : 0; } return K.bus; };
  const noiseBuf = sec => { const c = Snd.ctx, b = c.createBuffer(1, c.sampleRate * sec | 0, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l * 2; } return b; };
  const loop = (freq, type, q) => { const c = Snd.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = K.nb || (K.nb = noiseBuf(2)); s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(out()); s.start(); return { s, f, g }; };
  K.engine = (on, sp, kind, gas) => { const c = Snd.ctx; if (!c || !out()) return; const E = ENG[kind] || ENG[4], t = c.currentTime;
    if (!K.eng) { const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); f.type = 'lowpass'; g.gain.value = 0; o2.type = 'square'; lfo.type = 'square'; lfo.connect(lg); lg.connect(g.gain); o.connect(f); o2.connect(f); f.connect(g); g.connect(K.bus); o.start(); o2.start(); lfo.start(); K.eng = { o, o2, f, g, lfo, lg }; }
    const e = K.eng, fr = E[0] + sp * E[1] + (gas ? 6 : 0), v = on && Snd.on && E[4] ? (0.03 + Math.min(0.03, sp / 600) + (gas ? 0.012 : 0)) * E[4] : 0; if (e.o.type !== E[2]) e.o.type = E[2];
    e.o.frequency.setTargetAtTime(fr, t, 0.08); e.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.08); e.f.frequency.setTargetAtTime(E[3] + sp * 28, t, 0.1); e.g.gain.setTargetAtTime(v, t, 0.1); e.lfo.frequency.setTargetAtTime(Math.max(6, fr / 4), t, 0.1); e.lg.gain.setTargetAtTime(v * E[5] * 0.5, t, 0.1);
    if (on && kind === 10 && sp > 1 && c.currentTime > K.stepT) { K.stepT = c.currentTime + Math.max(0.18, 1.6 / sp); Snd.tone(1900, 0, 0.02, 'square', 0.02); } }; // a cycle only ticks
  K.skid = amt => { const c = Snd.ctx; if (!c || !out()) return; if (!K.skd) K.skd = loop(1800, 'bandpass', 3); K.skd.g.gain.setTargetAtTime(Snd.on ? Math.min(0.11, amt * 0.11) : 0, c.currentTime, 0.06); K.skd.f.frequency.setTargetAtTime(1500 + amt * 900, c.currentTime, 0.1); };
  K.siren = on => { const c = Snd.ctx; if (!c || !out()) return; if (!K.sir) { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 760; l.frequency.value = 0.55; lg.gain.value = 150; g.gain.value = 0; l.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(K.bus); o.start(); l.start(); K.sir = { g }; } K.sir.g.gain.setTargetAtTime(on && Snd.on ? 0.05 : 0, c.currentTime, 0.3); };
  // the air of the place: a soft wash of traffic by day, crickets at night, more bustle in a crowd
  K.ambience = (on, night, busy) => { const c = Snd.ctx; if (!c || !out()) return; if (!K.amb) K.amb = { a: loop(320, 'lowpass'), b: loop(2600, 'bandpass', 1.2), t: 0 }; const t = c.currentTime, A = K.amb, ok = on && Snd.on;
    A.a.g.gain.setTargetAtTime(ok ? (night ? 0.02 : 0.045 + busy * 0.03) : 0, t, 0.8); A.b.g.gain.setTargetAtTime(ok && !night ? 0.004 + busy * 0.012 : 0, t, 0.8);
    if (ok && t > A.t) { A.t = t + 1.2 + Math.random() * (night ? 1.5 : 5); if (night) { for (let i = 0; i < 3; i++) Snd.tone(4200, i * 0.07, 0.035, 'sine', 0.012); } else if (Math.random() < 0.5) { const f = 2400 + Math.random() * 1400; Snd.tone(f, 0, 0.07, 'sine', 0.016, f * 1.25); Snd.tone(f * 1.1, 0.1, 0.06, 'sine', 0.014, f * 0.9); } else if (busy > 0.4) Snd.tone(1250 + Math.random() * 300, 0, 0.25, 'sine', 0.012); } }; // crickets, a bird, a cycle bell
  K.step = run => { const c = Snd.ctx; if (!c || !Snd.on || c.currentTime < K.stepT) return; K.stepT = c.currentTime + (run ? 0.27 : 0.42); Snd.noise(0, 0.05, 0.05, 500 + Math.random() * 300); };
  K.horn = (kind, variant) => { const two = kind <= 1 || kind === 10; if (kind === 10) { Snd.tone(1500, 0, 0.3, 'sine', 0.1); Snd.tone(1500, 0.16, 0.3, 'sine', 0.09); return; }
    if (variant === 1) { [523, 659, 784, 659].forEach((f, i) => Snd.tone(f, i * 0.11, 0.1, 'square', 0.1)); return; } if (variant === 2 || kind === 6 || kind === 9) { Snd.tone(185, 0, 0.5, 'sawtooth', 0.16); Snd.tone(233, 0, 0.5, 'sawtooth', 0.12); return; }
    if (kind === 2 || kind === 8) { Snd.tone(700, 0, 0.09, 'square', 0.12); Snd.tone(700, 0.13, 0.09, 'square', 0.12); return; } Snd.tone(two ? 620 : 420, 0, 0.28, 'square', 0.14); Snd.tone(two ? 780 : 520, 0, 0.28, 'square', 0.1); };
  K.crash = v => { Snd.noise(0, 0.18, Math.min(0.5, 0.15 + v / 60), 300); if (v > 8) { Snd.noise(0.02, 0.3, 0.12, 3500, 'highpass'); Snd.tone(110, 0, 0.16, 'square', 0.1, 60); } };
  K.scrape = () => Snd.noise(0, 0.12, 0.07, 2200, 'bandpass');
  K.punch = hit => { Snd.noise(0, 0.07, hit ? 0.3 : 0.08, hit ? 700 : 2500, hit ? 'lowpass' : 'highpass'); if (hit) Snd.tone(140, 0, 0.08, 'sine', 0.2, 70); };
  K.whistle = () => { for (let i = 0; i < 2; i++) { Snd.tone(2500, i * 0.22, 0.16, 'sine', 0.13, 2300); Snd.tone(2580, i * 0.22, 0.16, 'square', 0.02); } };
  K.fuse = () => Snd.noise(0, 0.9, 0.06, 5000, 'highpass');
  K.click = () => Snd.tone(880, 0, 0.035, 'triangle', 0.1, 660);
  K.setVol = v => { K.vol = Math.max(0, Math.min(1, +v || 0)); D.ls.set('kalesh-svol', K.vol); if (Snd.bus) Snd.bus.gain.value = Snd.on ? 0.9 * K.vol : 0; };
  K.setOn = on => { Snd.set(!!on); if (Snd.bus) Snd.bus.gain.value = on ? 0.9 * K.vol : 0; };
  K.setVib = on => { K.vib = !!on; D.ls.set('kalesh-vib', K.vib); };
  K.buzz = p => { if (K.vib) D.vib(p); };
  K.quiet = () => { K.engine(false, 0, 4); if (K.skd) K.skid(0); if (K.sir) K.siren(false); if (K.amb) K.ambience(false, 0, 0); };
  // phones put the sound to sleep when the page is hidden; wake it on return and on the next touch
  K.resume = () => { const c = Snd.ctx; if (c && c.state !== 'running' && !document.hidden) { try { c.resume(); } catch (e) {} } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) K.resume(); else K.quiet(); }); addEventListener('pointerdown', K.resume, true); addEventListener('keydown', K.resume, true); addEventListener('pageshow', K.resume);
  window.KKSound = K;
})();
