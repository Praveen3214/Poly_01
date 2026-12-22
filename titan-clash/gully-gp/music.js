/* Gully Grand Prix: the music. Every note is made here by the Web Audio API; no recordings.
   Two original tunes: a lazy menu theme and a driving race loop that speeds up and climbs for the last stretch.
   Music has its own switch, apart from sound effects. */
(function () {
  'use strict';
  const D = window.Duel, Snd = D.Snd;
  const M = { on: D.ls.get('ggp-music', true) !== false, mode: null, final: false, bus: null, step: 0, next: 0, timer: 0, notes: 0, err: '' };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  // a five-note scale on D with one borrowed colour note, written as steps above the key note
  const SC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const TUNE = {
    menu: {
      bpm: 92, key: 50, swing: 0.16,
      // lead: scale steps per eighth note (-1 rest), four bars
      lead: [5, -1, 6, 7, -1, 6, 5, -1, 4, -1, 5, 3, -1, -1, 2, 3, 5, -1, 6, 7, -1, 8, 7, 6, 5, -1, 4, 5, 3, -1, -1, -1],
      bass: [0, -1, -1, 0, -1, -1, 3, -1, 0, -1, -1, 0, -1, 4, 3, -1, 0, -1, -1, 0, -1, -1, 3, -1, 2, -1, -1, 2, 3, -1, 4, -1],
      drum: 'k..h.k.hk..h.khh'
    },
    race: {
      bpm: 134, key: 52, swing: 0,
      lead: [5, 5, 7, 5, 8, 7, 5, 4, 5, -1, 7, 8, 9, 8, 7, -1, 5, 5, 7, 5, 8, 7, 5, 4, 3, 4, 5, 7, 5, -1, -1, -1,
        9, 9, 8, 7, 8, -1, 7, 5, 7, 7, 5, 4, 5, -1, -1, -1, 9, 9, 8, 7, 8, 9, 10, 9, 8, 7, 5, 7, 5, -1, 5, -1],
      bass: [0, 0, -1, 0, 0, -1, 0, 3, 0, 0, -1, 0, 4, -1, 3, -1, 0, 0, -1, 0, 0, -1, 0, 3, 2, 2, -1, 2, 3, -1, 4, -1,
        3, 3, -1, 3, 3, -1, 3, 4, 0, 0, -1, 0, 0, -1, 4, 3, 3, 3, -1, 3, 3, -1, 3, 4, 4, 4, -1, 4, 4, 3, 2, -1],
      drum: 'k.hkk.h.k.hkkshs'
    }
  };
  function bus() {
    const c = Snd.ctx; if (!c) return null;
    if (!M.bus) { M.bus = c.createGain(); M.bus.gain.value = M.on ? 0.5 : 0; const cmp = c.createDynamicsCompressor(); M.bus.connect(cmp); cmp.connect(c.destination); }
    return M.bus;
  }
  function pluck(t, f, dur, vol, type) {
    const c = Snd.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f * 1.012, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(M.bus); o.start(t); o.stop(t + dur + 0.03); M.notes++;
  }
  function drum(t, k) {
    const c = Snd.ctx;
    if (k === 'k' || k === 's') {   // a hand drum: a sine that drops in pitch
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(k === 'k' ? 150 : 330, t); o.frequency.exponentialRampToValueAtTime(k === 'k' ? 52 : 190, t + 0.14);
      g.gain.setValueAtTime(k === 'k' ? 0.5 : 0.26, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 'k' ? 0.22 : 0.13));
      o.connect(g); g.connect(M.bus); o.start(t); o.stop(t + 0.25);
    }
    if (k === 'h' || k === 's') {   // a shaker: a short burst of hiss
      if (!M.hiss) { const b = c.createBuffer(1, c.sampleRate * 0.2 | 0, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; M.hiss = b; }
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = M.hiss; f.type = 'highpass'; f.frequency.value = 6000;
      g.gain.setValueAtTime(k === 'h' ? 0.1 : 0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      s.connect(f); f.connect(g); g.connect(M.bus); s.start(t); s.stop(t + 0.08);
    }
    M.notes++;
  }
  function schedule() {
    const c = Snd.ctx; if (!c || !M.mode || !M.on) return;
    try {
      if (c.state !== 'running') return;
      const T = TUNE[M.mode], fin = M.mode === 'race' && M.final, bpm = T.bpm * (fin ? 1.12 : 1), e8 = 30 / bpm, key = T.key + (fin ? 2 : 0);
      if (M.next < c.currentTime) M.next = c.currentTime + 0.06;
      while (M.next < c.currentTime + 0.3) {
        const i = M.step, t = M.next + ((i & 1) ? T.swing * e8 : 0);
        const l = T.lead[i % T.lead.length], b = T.bass[i % T.bass.length], dk = T.drum[i % T.drum.length];
        if (l >= 0) pluck(t, hz(key + 12 + SC[l]), M.mode === 'menu' ? 0.5 : 0.26, M.mode === 'menu' ? 0.2 : 0.17, M.mode === 'menu' ? 'triangle' : 'square');
        if (b >= 0) pluck(t, hz(key - 12 + SC[b]), e8 * 1.6, 0.3, 'sawtooth');
        if (dk !== '.') drum(t, dk);
        if (fin && (i & 1)) drum(t, 'h');
        if (i % 16 === 0) { pluck(t, hz(key), e8 * 15, 0.07, 'sine'); pluck(t, hz(key + 7), e8 * 15, 0.05, 'sine'); }   // a soft drone under it all
        M.step++; M.next += e8;
      }
    } catch (e) { M.err = String(e && e.message || e); }
  }
  M.play = mode => {
    if (mode === M.mode) return; M.mode = mode; M.step = 0; M.next = 0; M.final = false;
    if (mode && M.on) { Snd.audio(); bus(); schedule(); }
  };
  M.setFinal = on => { M.final = !!on; };
  M.set = on => { M.on = !!on; D.ls.set('ggp-music', M.on); if (on) { Snd.audio(); bus(); M.next = 0; } if (M.bus) M.bus.gain.value = on ? 0.5 : 0; };
  M.kick = () => { if (M.mode && M.on && Snd.ctx) { bus(); } };   // call after the first tap, when the browser allows sound
  M.state = () => ({ on: M.on, mode: M.mode, final: M.final, notes: M.notes, step: M.step, ctx: Snd.ctx ? Snd.ctx.state : 'none', err: M.err });
  M.timer = setInterval(() => { if (Snd.ctx && !M.bus && M.on && M.mode) bus(); schedule(); }, 90);
  window.GGPM = M;
})();
