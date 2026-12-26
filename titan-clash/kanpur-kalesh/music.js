/* Kanpur Kalesh: the music. Every note is made here by the Web Audio API; no recordings and no radio.
   Each part of town has its own little tune, grown from a seed; a chase and a job have theirs. Music has its own switch. */
(function () {
  'use strict';
  const D = window.Duel, Snd = D.Snd;
  const M = { on: D.ls.get('kalesh-music', true) !== false, mode: null, bus: null, step: 0, next: 0, notes: 0, err: '' };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const SCALES = { day: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21], sweet: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16], dusk: [0, 2, 3, 7, 8, 12, 14, 15, 19, 20], hot: [0, 1, 4, 5, 7, 8, 11, 12, 13, 16] };
  const MODES = {
    title: { bpm: 96, key: 50, sc: 'sweet', seed: 11, rest: 38, drum: 'k..h..k.k..h.kh.', lead: 'triangle', vol: 0.19 },
    town: { bpm: 104, key: 48, sc: 'day', seed: 23, rest: 34, drum: 'k.h.k.hhk.h.kkh.', lead: 'triangle', vol: 0.17 },
    bazaar: { bpm: 118, key: 52, sc: 'day', seed: 37, rest: 22, drum: 'k.hkk.h.k.hkkshs', lead: 'square', vol: 0.13 },
    calm: { bpm: 80, key: 45, sc: 'sweet', seed: 51, rest: 48, drum: 'k.......h...k...', lead: 'sine', vol: 0.2 },
    old: { bpm: 92, key: 47, sc: 'dusk', seed: 67, rest: 36, drum: 'k..k..h.k..k.hh.', lead: 'triangle', vol: 0.18 },
    chase: { bpm: 150, key: 50, sc: 'hot', seed: 83, rest: 12, drum: 'k.hkkshkk.hkkshs', lead: 'sawtooth', vol: 0.11 },
    job: { bpm: 128, key: 53, sc: 'day', seed: 97, rest: 20, drum: 'k.h.kkh.k.h.kshh', lead: 'square', vol: 0.13 }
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
  function bus() { const c = Snd.ctx; if (!c) return null; if (!M.bus) { M.bus = c.createGain(); M.bus.gain.value = M.on ? 0.42 : 0; const cmp = c.createDynamicsCompressor(); M.bus.connect(cmp); cmp.connect(c.destination); } return M.bus; }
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
  M.play = mode => { if (mode === M.mode) return; M.mode = mode; M.step = 0; M.next = 0; if (mode && M.on && Snd.ctx) { bus(); schedule(); } };
  M.set = on => { M.on = !!on; D.ls.set('kalesh-music', M.on); if (on) { Snd.audio(); bus(); M.next = 0; } if (M.bus) M.bus.gain.value = on ? 0.42 : 0; };
  M.state = () => ({ on: M.on, mode: M.mode, notes: M.notes, step: M.step, ctx: Snd.ctx ? Snd.ctx.state : 'none', err: M.err });
  M.timer = setInterval(() => { if (Snd.ctx && !M.bus && M.on && M.mode) bus(); schedule(); }, 90);
  window.MMMusic = M;
})();
