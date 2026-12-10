/* Titan Clash online play.
 *
 * Rollback netcode (the GGPO approach used by modern fighting games):
 * - Your own button presses apply after a small fixed delay (2 frames), so the
 *   fight always runs at full speed on your phone.
 * - Your friend's presses are predicted (we assume they keep doing the same
 *   thing). When their real input arrives and differs, we rewind to that frame,
 *   restore the saved state and replay the frames with the corrected input.
 * - Inputs travel on an unreliable, unordered WebRTC data channel so one lost
 *   packet never holds up the next. Every packet repeats all inputs the other
 *   side has not acknowledged yet, so a loss is repaired by the next packet.
 * - The phone that runs ahead waits a frame now and then so both stay in step.
 * - Every second both phones compare a checksum of the fight to catch desyncs.
 *
 * Connection: Trystero (vendor/trystero.js) finds your friend through public
 * Nostr relays using the room code, then connects the phones directly. If a
 * direct path is impossible (common on mobile data), WebRTC falls back to the
 * TURN relay returned by /api/turn.
 */
(function () {
  'use strict';
  const BUF = 128;          // saved states kept (frames)
  const MAXRB = 10;         // never predict further than this many frames ahead
  const APP = 'titan-clash-online-v1';
  const PROTO = 6;          // bump whenever game rules change, so mismatched versions refuse to play

  /* ---------- checksum: FNV-1a over a canonical walk of the state ---------- */
  function hashState(S) {
    let h = 2166136261;
    const mix = s => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); };
    const walk = v => {
      if (v === null || v === undefined) { mix('n'); return; }
      const t = typeof v;
      if (t === 'number') { mix(Object.is(v, -0) ? '0' : String(v)); mix(','); return; }
      if (t === 'string') { mix('"' + v + '"'); return; }
      if (t === 'boolean') { mix(v ? 'T' : 'F'); return; }
      if (Array.isArray(v)) { mix('['); for (const x of v) walk(x); mix(']'); return; }
      if (t === 'object') {
        mix('{');
        for (const k of Object.keys(v).sort()) { if (k === 'ev' || v[k] === undefined) continue; mix(k + ':'); walk(v[k]); }
        mix('}');
      }
    };
    walk(S);
    return h >>> 0;
  }

  /* ---------- rollback engine ---------- */
  class Rollback {
    /* opts: state, step(S, [in0,in1]), me (0|1), delay, send(packet), onEvents(list) */
    constructor(o) {
      this.S = o.state; this.stepFn = o.step; this.me = o.me; this.delay = o.delay == null ? 2 : o.delay;
      this.send = o.send; this.onEvents = o.onEvents || (() => {}); this.mid = o.mid || 0;
      this.f = 0;                 // next frame to simulate
      this.local = [];            // my inputs, by frame
      this.remote = [];           // friend's confirmed inputs, by frame
      this.used = [];             // friend's input actually used for each simulated frame
      this.snap = new Array(BUF); // state before each frame
      this.emitted = new Map();
      for (let i = 0; i < this.delay; i++) { this.local[i] = 0; this.remote[i] = 0; }
      this.rconf = this.delay - 1;   // friend's inputs known for every frame up to here
      this.lastR = 0;                // friend's latest known input (our prediction)
      this.rollFrom = -1;            // earliest frame that must be replayed
      this.ackLocal = this.delay - 1;// friend has my inputs up to here
      this.remoteF = 0; this.remoteAdv = 0; this.advAvg = 0;
      this.rtt = 0;
      this.stall = 0;                // consecutive frames we could not advance
      this.waits = 0;                // frames skipped to let the friend catch up
      this.rolls = 0; this.maxRoll = 0;
      this.hashes = new Map(); this.rhashes = new Map(); this.nextHash = 60; this.desync = -1;
      this.lastRecv = performance.now();
    }

    /* Called once per 60 Hz tick with my current buttons. Returns 'ok', 'wait' or 'stall'. */
    tick(m) {
      // stay in step: if I am clearly ahead of my friend, skip a frame now and then
      const ahead = (this.advAvg - this.remoteAdv) / 2;
      this.tk = (this.tk || 0) + 1;
      if (ahead > 1.5 && this.tk % 5 === 0 && this.stall === 0) { this.waits++; this.sendInputs(); return 'wait'; }
      if (this.f - this.rconf > MAXRB) { this.stall++; this.sendInputs(); this.applyRollback(); return 'stall'; }
      this.stall = 0;
      const idx = this.f + this.delay;
      if (this.local[idx] === undefined) this.local[idx] = m | 0;
      this.sendInputs();
      this.applyRollback();
      this.advance(false);
      this.checkHashes();
      return 'ok';
    }

    sendInputs() {
      const from = this.ackLocal + 1, hi = Math.min(this.local.length - 1, from + 63);
      const a = from <= hi ? this.local.slice(from, hi + 1) : [];
      const radv = this.f - (this.remoteF + Math.round(this.rtt / 2 / (1000 / 60)));
      this.advAvg = this.advAvg * 0.9 + radv * 0.1;
      this.send({ t: 'i', m: this.mid, s: from, a, k: this.rconf, f: this.f, v: Math.round(this.advAvg * 10) / 10 });
    }

    /* Input packet from the friend. */
    recv(p) {
      if (p.m !== this.mid) return;
      this.lastRecv = performance.now();
      if (p.k > this.ackLocal) this.ackLocal = Math.min(p.k, this.local.length - 1);
      if (p.f > this.remoteF) this.remoteF = p.f;
      if (typeof p.v === 'number') this.remoteAdv = p.v;
      const a = p.a || [];
      for (let j = 0; j < a.length; j++) {
        const fr = p.s + j;
        if (fr <= this.rconf || this.remote[fr] !== undefined) continue;
        this.remote[fr] = a[j] | 0;
      }
      while (this.remote[this.rconf + 1] !== undefined) {
        const fr = ++this.rconf, v = this.remote[fr];
        if (fr < this.f && this.used[fr] !== v && (this.rollFrom < 0 || fr < this.rollFrom)) this.rollFrom = fr;
        this.lastR = v;
      }
    }

    applyRollback() {
      if (this.rollFrom < 0) return;
      const from = this.rollFrom, end = this.f;
      this.rollFrom = -1;
      if (from >= end) return;
      this.S = structuredClone(this.snap[from % BUF]);
      this.f = from;
      while (this.f < end) this.advance(true);
      this.rolls++; this.maxRoll = Math.max(this.maxRoll, end - from);
    }

    advance(resim) {
      const fr = this.f;
      this.snap[fr % BUF] = structuredClone(this.S);
      const r = fr <= this.rconf ? this.remote[fr] : this.lastR;
      const l = this.local[fr] | 0;
      this.used[fr] = r;
      this.stepFn(this.S, this.me === 0 ? [l, r] : [r, l]);
      this.emit(fr, this.S.ev);
      this.f++;
      // forget old frames
      const old = fr - BUF;
      if (old >= 0) { delete this.used[old]; this.emitted.delete(old); if (old < this.rconf) { delete this.remote[old]; } if (old < this.ackLocal) delete this.local[old]; }
    }

    /* Sound and effects: each event plays once, even when a frame is replayed. */
    emit(fr, evs) {
      if (!evs || !evs.length) return;
      let seen = this.emitted.get(fr);
      if (!seen) { seen = new Set(); this.emitted.set(fr, seen); }
      const out = [], count = {};
      for (const e of evs) {
        let sig = e.t + '|' + (e.i === undefined ? '' : e.i) + '|' + (e.big ? 1 : 0);
        count[sig] = (count[sig] || 0) + 1; sig += '#' + count[sig];
        if (seen.has(sig)) continue;
        seen.add(sig); out.push(e);
      }
      if (out.length) this.onEvents(out);
    }

    checkHashes() {
      // the state before frame k is final once all inputs before k are confirmed
      while (this.nextHash <= this.rconf + 1 && this.nextHash < this.f && this.rollFrom < 0) {
        const k = this.nextHash; this.nextHash += 60;
        if (k < this.f - BUF + 2) continue;
        const h = hashState(this.snap[k % BUF]);
        this.hashes.set(k, h);
        this.send({ t: 'h', m: this.mid, k, h });
        this.compare(k);
      }
    }
    recvHash(p) { if (p.m !== this.mid) return; this.rhashes.set(p.k, p.h); this.compare(p.k); }
    compare(k) {
      const a = this.hashes.get(k), b = this.rhashes.get(k);
      if (a === undefined || b === undefined) return;
      this.checked = (this.checked || 0) + 1;
      if (a !== b && this.desync < 0) this.desync = k;
      this.hashes.delete(k); this.rhashes.delete(k);
    }
    silence() { return performance.now() - this.lastRecv; }
  }

  /* ---------- connection ---------- */
  const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

  async function iceServers(url) {
    let extra = [];
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3500);
      const r = await fetch(url || 'api/turn', { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (r.ok) { const j = await r.json(); if (Array.isArray(j.iceServers)) extra = j.iceServers; }
    } catch (e) { /* no TURN relay available: direct connections only */ }
    const hasStun = extra.some(s => [].concat(s.urls).some(u => /^stun:/.test(u)));
    return { list: hasStun ? extra : STUN.concat(extra), turn: extra.some(s => [].concat(s.urls).some(u => /^turns?:/.test(u))) };
  }

  /* Test hook: a local signalling relay may be used, but only on this machine. */
  function relayOverride() {
    try {
      const r = new URLSearchParams(location.search).get('relay');
      if (r && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(r)) return [r];
    } catch (e) {}
    return null;
  }

  /* h: {onStatus(text), onPeer(side), onLeave(), onMsg(msg), onInput(packet), onError(text)}
     o (optional, for other games on the same site): {app: room namespace, turn: TURN endpoint URL, proto: version sent in hello} */
  async function connect(code, h, o = {}) {
    if (!window.Trystero) throw new Error('Online library missing');
    const ice = await iceServers(o.turn);
    const relays = relayOverride();
    const room = window.Trystero.joinRoom({ appId: o.app || APP, maxUsers: 2, rtcConfig: { iceServers: ice.list }, ...(relays ? { relayConfig: { urls: relays } } : {}) }, 'room-' + code);
    const act = room.makeAction('tc');
    const self = await room.getSelf();
    const C = { room, code, peer: null, side: -1, fast: null, fastOpen: false, kind: '', rtt: 0, turn: ice.turn, closed: false, timers: [] };

    const handle = (msg, from) => {
      if (!msg || typeof msg !== 'object' || from !== C.peer) return;
      if (msg.t === 'i' && h.onInput) { h.onInput(msg); return; }
      if (msg.t === 'p') { C.sendFast({ t: 'q', ts: msg.ts }); return; }
      if (msg.t === 'q') { const r = performance.now() - msg.ts; if (r >= 0 && r < 10000) C.rtt = C.rtt ? C.rtt * 0.7 + r * 0.3 : r; return; }
      h.onMsg(msg);
    };

    C.send = msg => { if (C.peer && !C.closed) act.send(msg, { target: C.peer }).catch(() => {}); };
    C.sendFast = msg => {
      if (!C.peer || C.closed) return;
      if (C.fast && C.fast.readyState === 'open') { try { C.fast.send(JSON.stringify(msg)); return; } catch (e) {} }
      act.send(msg, { target: C.peer }).catch(() => {});
    };
    act.onMessage((data, ctx) => handle(data, ctx && ctx.peerId));

    const openFast = () => {
      const info = room.getPeers()[C.peer];
      const pc = info && info.connection;
      if (!pc) return;
      C.pc = pc;
      try {
        const dc = pc.createDataChannel('tc-fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
        dc.onopen = () => { C.fastOpen = true; };
        dc.onclose = () => { C.fastOpen = false; };
        dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } handle(m, C.peer); };
        C.fast = dc;
      } catch (e) { console.warn('fast channel unavailable', e); }
    };

    const updKind = async () => {
      if (!C.pc || C.closed) return;
      try {
        const st = await C.pc.getStats();
        let pair = null, loc = {};
        st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
        if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
        if (pair) { loc = st.get(pair.localCandidateId) || {}; const rem = st.get(pair.remoteCandidateId) || {};
          C.kind = loc.candidateType === 'relay' || rem.candidateType === 'relay' ? 'Relay' : 'Direct'; }
      } catch (e) {}
    };

    room.onPeerJoin(({ peerId }) => {
      if (C.peer && C.peer !== peerId) return;      // only one friend per room
      C.peer = peerId;
      C.side = self.peerId < peerId ? 0 : 1;
      openFast();
      C.send({ t: 'hello', v: o.proto != null ? o.proto : PROTO });
      updKind();
      h.onPeer(C.side);
    });
    room.onPeerLeave(({ peerId }) => {
      if (peerId !== C.peer) return;
      C.peer = null; C.fast = null; C.fastOpen = false; C.pc = null; C.kind = '';
      h.onLeave();
    });
    room.onError(err => {
      if (err && err.code === 'room-full') h.onError('That room already has two players. Ask your friend for a new code.');
      else if (err && err.code === 'peer-connect-failed') h.onError(err.turnConfigured ? 'Could not connect to your friend. Try again, or switch one phone to Wi-Fi.' : 'Could not connect to your friend. Your networks block direct links. Try Wi-Fi on both phones (no relay server is set up).');
      else if (err && err.code === 'relay-failed') h.onStatus('Having trouble reaching the matchmaking servers…');
    });

    C.timers.push(setInterval(() => { if (C.peer) C.sendFast({ t: 'p', ts: performance.now() }); }, 1000));
    C.timers.push(setInterval(updKind, 3000));
    C.leave = () => { if (C.closed) return; try { C.send({ t: 'bye' }); } catch (e) {} C.closed = true; C.timers.forEach(clearInterval); setTimeout(() => room.leave().catch(() => {}), 150); };
    return C;
  }

  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newCode() {
    const b = new Uint8Array(6); crypto.getRandomValues(b);
    let s = ''; for (const x of b) s += CODE_CHARS[x % CODE_CHARS.length];
    return s;
  }
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  window.TCNet = { Rollback, hashState, connect, newCode, cleanCode, PROTO, MAXRB };
})();
