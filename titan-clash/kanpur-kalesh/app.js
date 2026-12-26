/* Kanpur Kalesh: menus, controls, the HUD, jobs and their words, the wardrobe, saving, sound, and play on two phones. */
(function () {
  'use strict';
  const D = window.Duel, Snd = D.Snd, G = window.MM, MV = window.MMView, V = MV.V, Mu = window.MMMusic, KD = window.KANPUR, $ = D.$;
  const N = G.N, P = G.P, T = G.T, TAU = Math.PI * 2, mid = G.mid;
  Snd.init('kalesh-sound'); const REC = D.records('kalesh-rec');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  /* ---------- what is kept between visits ---------- */
  const DEF = { cash: 0, snack: 0, crk: 3, up: 0, hat: 0, shirt: 3, own: { h: [0], s: [3] }, story: 1, stars: {}, best: {}, feats: {}, sam: [0, 0], tod: 0, set: { steer: 'stick', sens: 1, left: false, gfx: 'auto', auto: false, btn: {} }, hints: {}, coach: {}, intro: false };
  const SAVE = (() => { const s = D.ls.get('kalesh-save', null) || {}, o = JSON.parse(JSON.stringify(DEF)); for (const k in o) if (s[k] != null && typeof s[k] === typeof o[k]) o[k] = s[k]; o.set = Object.assign({}, DEF.set, o.set); if (!o.set.btn || typeof o.set.btn !== 'object') o.set.btn = {}; o.own = { h: Array.isArray(o.own.h) ? o.own.h : [0], s: Array.isArray(o.own.s) ? o.own.s : [3] }; if (!Array.isArray(o.sam) || o.sam.length !== 2) o.sam = [0, 0]; o.sam = o.sam.map(v => v | 0); for (const k of ['cash', 'snack', 'crk', 'up', 'hat', 'shirt', 'story', 'tod']) o[k] = Math.max(0, o[k] | 0); o.up = Math.min(3, o.up); o.tod = o.tod % 3; o.story = Math.max(1, Math.min(11, o.story)); return o; })();
  const save = () => D.ls.set('kalesh-save', SAVE);

  /* ---------- the words ---------- */
  const JT = {
    1: { n: 'Pehla Gear', who: 'Mausi ji, at the Bimal Pan Palace counter', p: 'Beta, you have come to Lal Bangla with one suitcase and zero wheels. Take my old scooter up Lal Bangla Road to the chauraha and back. Bring it home in one piece. The scooter, I mean.', go: 'Ride through the marigold gates', win: 'Mausi ji checks the scooter for scratches, then checks you. Both pass. You get a meetha paan.' },
    2: { n: 'Garam Tiffin', who: 'Mausi ji', p: 'Two tiffins for two hungry families in the lanes, and dal that sulks when it goes cold. Stop gently at each door, or the kadhi ends up on your shirt.', go: 'Deliver the tiffins while they are hot', win: 'Both tiffins arrived warm. One customer cried a little.' },
    3: { n: 'Meter Down', who: 'The tempo stand on Shivkatra side', p: 'The stand is one driver short and the evening rush is on. Three fares. Passengers remember every bump, and tip accordingly.', go: 'Pick up and drop three passengers', win: 'Three fares, no arguments about the meter. A Kanpur first.' },
    4: { n: 'Shaadi Wali Gaadi', who: 'Babloo, of Babloo Motors', p: 'I polished this wedding car for six hours. SIX. Take it to the marriage lawn without one scratch, or I will cry in front of the customers.', go: 'Drive the wedding car to the marriage lawn. Not a scratch!', win: 'Babloo inspects the paint with a torch. He nods. He is still a little teary.' },
    5: { n: 'Bakri Faraar', who: 'A worried uncle', p: 'Champa the goat has eaten the garlands and bolted. Catch her three times before she eats the rest of the wedding.', go: 'Catch Champa the goat', win: 'Champa is back, unrepentant, and wearing what is left of a garland.' },
    6: { n: 'Baraat on Time', who: 'The bandmaster', p: 'Lead my brass band through the lanes to the baraat. We walk. We also stop to play when we feel like it. Do not lose us, we have the groom\'s shoes.', go: 'Lead the band; stay close to them', win: 'The baraat started on time. Nobody can remember this ever happening before.' },
    7: { n: 'Gully ka Raja', who: 'Pappi Seth, on a purple scooter', p: 'Nobody in Lal Bangla outrides Pappi Seth! Three gates through the lanes. When you lose, you wash my scooter.', go: 'Beat Seth through the gates', win: 'Seth says his scooter had a cold. The mohalla says otherwise.' },
    8: { n: 'Chakkar pe Chakkar', who: 'The mela committee', p: 'The mela needs a stunt show and the stunt man has gone to his sister\'s in Jajmau. Slide the car sideways and chain the slides. The crowd is counting.', go: 'Hold DRIFT in the turns to score', win: 'The crowd wants an encore. The tyres want a holiday.' },
    9: { n: 'Cut-out Katao', who: 'Everyone at the mela', p: 'Seth has planted cardboard Seths all over the mela corner, each one pointing at himself. Sixty seconds, one tempo. Flatten the lot.', go: 'Knock down Seth\'s cut-outs', win: 'The mela corner has never looked better.' },
    10: { n: 'Sunehra Paan', who: 'Mausi ji, out of breath', p: 'Seth has grabbed the Sunehra Paan, the golden trophy for Lal Bangla\'s favourite person, and is making for the far end of Lal Bangla Road in his jeep! Bump him five times before he gets away. Gently. Well, firmly.', go: 'Bump Seth\'s jeep before he gets away', win: 'Seth hands over the Sunehra Paan and asks for a lift home. The whole mohalla is outside Bimal Pan Palace. Mausi ji has made 400 meetha paans.' },
    11: { n: 'Sawaari, Sawaari!', who: 'The lane auto stand', p: 'Three minutes. As many fares as you can manage. Any vehicle will do, but an auto pays best.', go: 'Carry passengers until the time runs out' },
    12: { n: 'Parcel Express', who: 'Chintu Kirana', p: 'Four parcels, four doors. Stop properly at each. The clock is not on your side.', go: 'Deliver the parcels' },
    13: { n: 'Photo Studio', who: 'Laddu Photo', p: 'Stand still at three spots around here and say paneer. On foot only; the camera is shy of engines.', go: 'Walk to each photo spot and stand still' },
    14: { n: 'Kati Patang', who: 'A small boy, looking up', p: 'My kites are stuck! Four of them. Run to each one and JUMP to pull it free.', go: 'Jump under each kite' },
    15: { n: 'Samosa Chor', who: 'A furious halwai', p: 'That fellow in the red cap took a whole tray! Catch him twice and he will give up.', go: 'Catch the samosa thief' },
    16: { n: 'Dhamaal Minute', who: 'The mela committee', p: 'One minute. Knock over whatever is not nailed down, quickly, for points. Chains score double and more.', go: 'Scatter things for points' },
    17: { n: 'Drift Adda', who: 'The pump boys', p: 'One minute of sideways. Show us your longest chain.', go: 'Drift for points' }
  };
  const SIDE = { 11: 'colony', 12: 'bazaar', 13: 'ghat', 14: 'park', 15: 'school', 16: 'mela', 17: 'pump' };
  const WHY = { 1: 'The clock won this round.', 2: 'The car picked up a dent. Babloo is inconsolable.', 3: 'They got there first.', 4: 'The constable caught up with you.', 5: 'They got clean away.', 6: 'Not enough points this time.', 9: 'Job dropped.' };
  const FEATS = { fly: ['Udta Insaan', 'Send someone flying 25 m'], knock: ['Bowling Night', 'Tumble 15 people'], dip: ['Talab mein Dubki', 'Take a dip in the park pond'], bail: ['Filmy Exit', 'Jump from a moving vehicle'], air: ['Hawa Hawai', 'Stay in the air for 1.2 seconds'], stall: ['Sabzi Bhaji', 'Scatter 20 stalls and carts'], sam: ['Samosa Samrat', 'Find all 30 golden samosas'], bribe: ['Chai-Paani', 'Settle a matter with a samosa'], drift: ['Tedhi Chaal', 'Bank a 400-point drift'], cow: ['Gau Mata Wins', 'Shove a cow and regret it'] };
  const RANKS = [[27, 'Kanpur ki Shaan'], [20, 'Lal Bangla ka Badshah'], [12, 'Mohalla Hero'], [0, 'Naya Panchhi']];
  const PLACE = { station: 'Tempo stand', chowk: 'Lal Bangla Chauraha', bazaar: 'Chintu Kirana', ghat: 'Laddu Photo', park: 'Kite corner', school: 'Halwai corner', cinema: 'Chandni Talkies', pump: 'Petrol pump', chowki: 'Chowki', garage: 'Babloo Motors', dhaba: 'Bimal Pan Palace', wedding: 'Marriage lawn', mela: 'Mela corner', colony: 'Auto stand' };
  const BARKS = [['Samosa-wala', 'Garam samose! Ten rupees, and the chutney is free!'], ['Sabzi-wali', 'Tamatar, tamatar! Fresh from this morning, mostly!'], ['Chai-wala', 'One cutting chai fixes everything. Two fixes the rest.'], ['Uncle', 'In my day we walked to Ramadevi. And we liked it.'], ['Aunty', 'Beta, slow down. Where is the fire?'], ['Paan-wala', 'Meetha paan? No? Next time then.'], ['Kid', 'Bhaiya, one round on the scooter? Please?'], ['Tailor', 'Alteration in one day. Gossip is free.'], ['Tempo-wala', 'Ramadevi? Ramadevi? Twenty rupees. Okay, ten.'], ['Uncle', 'That cow has been standing there since Tuesday.'], ['Aunty', 'Kanpur ki garmi and you are running? Hero.']];
  const BUSTWHO = ['The havaldar has a word', 'The havaldar licks his pencil', 'The havaldar sighs deeply', 'The havaldar adjusts his cap'];
  const BUST = ['“Fourteen years on this road and I have never seen a turn like that one.”', '“The cow has given a statement. It was not kind.”', '“My nephew drives better, and he is six, and it is a tricycle.”', '“Next time run past the other chowki. They have less paperwork.”', '“Licence? A library card will also do.”', '“This is a no-flying-fruit zone.”', '“You again. I was just telling my wife about you.”', '“Do you know how fast you were not stopping?”'];
  const SHIRTS = [0xf1ead8, 0xe23d28, 0x2a6fdb, 0xf5b301, 0x3fa34d, 0xe85d9f, 0x12a5b5, 0x7b4fd6];
  const HATS = [['Bare head', 0], ['Cap', 60], ['Pagdi', 150], ['Sun hat', 90], ['Helmet', 120], ['Party hat', 200]];
  const myLook = () => ({ shirt: SHIRTS[SAVE.shirt % 8], pants: 0x2a4a6b, skin: MV.SKIN[0], hair: 0x2c2a33, hat: SAVE.hat, hatc: SAVE.hat === 2 ? 0xe23d28 : SAVE.hat === 4 ? 0xf5b301 : SAVE.hat === 5 ? 0xff4f9a : 0x2a6fdb });
  const PAL = { shirt: 0x12a5b5, pants: 0x5b4a3a, skin: MV.SKIN[2], hair: 0x2c2a33, hat: 1, hatc: 0xe23d28 };

  /* ---------- state ---------- */
  const A = { S: null, mode: '', kind: '', me: 0, scr: 'load', paused: false, hold: false, sc: 0, way: -1, route: null, rk: '', offerId: 0, skip: 0, hintT: 0, hintK: '', toastT: 0, barkT: 0, nextBark: 600, tick: 0, fps: 60, fpsT: 0, fpsN: 0, low: 0, cine: 0, onMode: 1, mapImg: null, knock: 0, stalls: 0, engine: null, musT: 0, musWant: 'title', resT: 0, drag: false, edit: false, city: false };
  const I = { sx: 0, sy: 0, sid: -1, keys: {}, btn: [0, 0, 0, 0, 0, 0, 0, 0, 0], arrow: 0, act: 0, grab: 0, crk: 0, tilt: 0, tiltOn: false, tilt0: null, look: -1, lx: 0, ly: 0 };

  /* ---------- screens ---------- */
  const SCR = ['title', 'how', 'set', 'shop', 'online', 'load'];
  function show(name) {
    A.scr = name; for (const s of SCR) $('#' + s).hidden = s !== name;
    $('#hud').hidden = name !== 'game'; if (name !== 'game') for (const o of ['offer', 'res', 'over', 'pause']) $('#' + o).hidden = true;
    if (name === 'title') { titleText(); Mu.play('title'); engine(0); }
  }
  function titleText() { $('#stSub').textContent = SAVE.story > 10 ? 'Finished! Replay any job' : SAVE.story > 1 ? 'Next: ' + JT[SAVE.story].n : 'Arrive with one suitcase'; $('#shSub').textContent = '₹' + SAVE.cash + ' in your pocket'; document.querySelectorAll('#todChips .chip').forEach(c => c.classList.toggle('on', +c.dataset.tod === SAVE.tod)); }
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { sfx.ui(); show('title'); });
  document.querySelectorAll('#todChips .chip').forEach(c => c.onclick = () => { sfx.ui(); SAVE.tod = +c.dataset.tod; save(); MV.setTod(SAVE.tod); titleText(); });

  /* ---------- sound ---------- */
  const tn = Snd.tone, nz = Snd.noise;
  const sfx = {
    ui() { Snd.audio(); tn(660, 0, 0.06, 'triangle', 0.12); },
    horn(k, v) { if (k === 0) { tn(520, 0, 0.14, 'square', 0.1 * v); tn(660, 0.02, 0.14, 'square', 0.08 * v); } else if (k === 1) { tn(300, 0, 0.12, 'sawtooth', 0.14 * v); tn(300, 0.16, 0.16, 'sawtooth', 0.14 * v); } else if (k === 3) { tn(1900, 0, 0.12, 'sine', 0.12 * v); tn(2300, 0.1, 0.2, 'sine', 0.1 * v); } else if (k === 4) tn(210, 0, 0.3, 'sawtooth', 0.16 * v); else if (k === 5) tn(600, 0, 0.35, 'square', 0.1 * v, 900); else { tn(420, 0, 0.22, 'square', 0.09 * v); tn(530, 0, 0.22, 'square', 0.08 * v); } },
    bump(v, big) { nz(0, big ? 0.3 : 0.15, 0.3 * v, big ? 500 : 800); tn(90, 0, 0.14, 'sine', 0.3 * v, 50); },
    scat(v, k) { nz(0, 0.18, 0.22 * v, k === 2 ? 2600 : 1400, 'bandpass'); for (let i = 0; i < 3; i++) tn(520 - i * 90 + Math.random() * 60, 0.05 + i * 0.07, 0.07, 'sine', 0.1 * v); },
    boing(v) { tn(280, 0, 0.2, 'sine', 0.2 * v, 760); }, thud(v) { tn(110, 0, 0.12, 'sine', 0.26 * v, 60); nz(0, 0.08, 0.1 * v, 500); },
    moo(v) { tn(150, 0, 0.6, 'sawtooth', 0.12 * v, 105); tn(152, 0, 0.6, 'square', 0.04 * v, 107); },
    whistle(v) { for (let i = 0; i < 6; i++) tn(i & 1 ? 2500 : 2300, i * 0.045, 0.05, 'sine', 0.1 * v); }, coin() { tn(1250, 0, 0.08, 'triangle', 0.16); tn(1650, 0.07, 0.14, 'triangle', 0.16); },
    bust() { tn(500, 0, 0.16, 'square', 0.12); tn(400, 0.16, 0.16, 'square', 0.12); tn(280, 0.32, 0.4, 'square', 0.12); }, win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tn(f, i * 0.1, 0.22, 'triangle', 0.18)); },
    fail() { tn(330, 0, 0.25, 'sawtooth', 0.12, 280); tn(262, 0.25, 0.5, 'sawtooth', 0.12, 180); }, bang(v) { nz(0, 0.4, 0.5 * v, 1800); tn(80, 0, 0.3, 'sine', 0.4 * v, 40); for (let i = 0; i < 4; i++) nz(0.1 + i * 0.06, 0.05, 0.2 * v, 3000, 'highpass'); },
    splash(v) { nz(0, 0.5, 0.3 * v, 900, 'bandpass'); tn(300, 0, 0.3, 'sine', 0.1 * v, 120); }, jump() { tn(380, 0, 0.1, 'sine', 0.08, 620); }, whoosh() { nz(0, 0.1, 0.1, 3000, 'highpass'); },
    ding() { tn(880, 0, 0.1, 'triangle', 0.16); tn(1175, 0.09, 0.2, 'triangle', 0.16); }, heat() { tn(700, 0, 0.14, 'square', 0.1, 1000); tn(700, 0.16, 0.14, 'square', 0.1, 1000); }, clear() { tn(660, 0, 0.3, 'sine', 0.14, 400); },
    drift(n) { tn(500 + Math.min(600, n), 0, 0.12, 'triangle', 0.14, 900 + Math.min(600, n)); }, grab() { tn(300, 0, 0.08, 'triangle', 0.12, 420); }, go() { tn(880, 0, 0.3, 'square', 0.12); }
  };
  function engine(on, sp, k) {
    const c = Snd.ctx; if (!c) return;
    try {
      if (!A.engine) { if (!on) return; const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(Snd.bus || c.destination); o.start(); A.engine = { o, g }; }
      const e = A.engine, t = c.currentTime; e.g.gain.setTargetAtTime(on && Snd.on && k !== 3 ? 0.035 : 0, t, 0.08); if (on) e.o.frequency.setTargetAtTime((k === 0 ? 78 : k === 1 ? 62 : k === 4 ? 48 : 55) + sp * 7, t, 0.06);
    } catch (e) {}
  }

  /* ---------- maps: the folded paper one ---------- */
  const MCOL = ['#f1dfb4', '#fffdf4', '#e79a74', '#8fd3f2', '#bfe39a', '#dfe6a0', '#f6e2b6', '#8a7a8a'];
  function paintMap(M) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, t = M.t[i]; g.fillStyle = t === G.BLD ? (M.sp[i] && M.sp[i] !== 9 ? '#d9705a' : (M.col[i] & 1 ? '#e7a584' : '#ebb394')) : t === G.ROAD && M.cls[i] >= 2 ? (M.cls[i] === 3 ? '#ffd76a' : '#fff1b8') : MCOL[t]; g.fillRect(x * 4, y * 4, 4, 4); }
    A.mapImg = c;
  }
  const locName = (tx, ty) => { const M = G.map; let b = '', bd = 55 * 55; for (const l of M.locs) { const d = (l.x - tx) * (l.x - tx) + (l.y - ty) * (l.y - ty); if (d < bd) { bd = d; b = l.name; } } return b; };
  const whereIs = i => { const M = G.map; return M.rnames[M.rn[i] - 1] || locName(i % N, (i / N) | 0) || 'Kanpur'; };
  function routeTo(goal) {
    const M = G.map, S = A.S; if (!S || goal < 0) return null; const p = S.p[A.me], cur = M.near[G.tidx(p.x, p.y)], key = cur + ':' + goal; if (key === A.rk) return A.route; A.rk = key;
    const f = G.field(goal), path = [cur]; let c = cur;
    while (f[c] > 0 && path.length < 900) { let b = -1, bv = f[c]; const x = c % N, y = (c / N) | 0; for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const j = (y + dy) * N + x + dx; if (x + dx >= 0 && y + dy >= 0 && x + dx < N && y + dy < N && f[j] >= 0 && f[j] < bv) { bv = f[j]; b = j; } } if (b < 0) break; path.push(b); c = b; }
    return (A.route = path.length > 1 ? path : null);
  }
  const mk = (i, c, k) => ({ x: mid(i % N) + 3000, y: mid((i / N) | 0) + 3000, c, k });
  function markers() {
    const M = G.map, S = A.S, out = []; if (A.mode !== 'solo' || !S || (S.m.k && !S.m.res)) return out;
    const used = new Set();
    if (A.kind === 'story' && SAVE.story <= 10) { const i = M.poi[G.JOBS[SAVE.story].from]; used.add(i); out.push(Object.assign(mk(i, 0xffd23a, SAVE.story), { story: 1 })); }
    for (const id in SIDE) { const i = M.poi[SIDE[id]]; if (used.has(i)) continue; out.push(mk(i, 0xff4f9a, +id)); }
    return out;
  }
  function jobTarget() {
    const S = A.S; if (!S) return null; const p = S.p[A.me];
    if (S.vs) { if (S.vs.res) return null; if (S.vs.k === 2) { const t = S.vs.pts[p.cp]; return t == null ? null : { x: mid(t % N), y: mid((t / N) | 0), c: 0xffd23a, t }; } if (S.vs.k === 4 && p.fs) return { x: mid(p.ft % N), y: mid((p.ft / N) | 0), c: p.fs === 1 ? 0x4fe06a : 0xffd23a, t: p.ft, pass: p.fs === 1 }; return null; }
    const m = S.m; if (!m.k || m.res || A.me !== 0) return null;
    if (m.id === 1 && p.v < 0 && m.v >= 0 && S.v[m.v].k >= 0) { const v = S.v[m.v]; return { x: v.x, y: v.y, c: 0x4fe06a, r: 0.6, t: G.tidx(v.x, v.y) }; }
    if (m.k === 1) { const t = m.p[m.i]; if (t == null) return null; return { x: mid(t % N), y: mid((t / N) | 0), c: (m.f & G.F.AIR) ? 0xff4f9a : 0xffd23a, r: (m.f & G.F.FOOT) ? 0.6 : 1, t }; }
    if (m.k === 2 && p.fs) return { x: mid(p.ft % N), y: mid((p.ft / N) | 0), c: p.fs === 1 ? 0x4fe06a : 0xffd23a, t: p.ft, pass: p.fs === 1 };
    if (m.k === 5 && S.q[m.q] && S.q[m.q].k >= 0) { const q = S.q[m.q]; return { x: q.x, y: q.y, c: 0xff4f9a, r: 0.5, t: G.tidx(q.x, q.y) }; }
    if (m.k === 6 && S.v[m.v] && S.v[m.v].k >= 0) { const v = S.v[m.v]; return { x: v.x, y: v.y, c: 0xb45cff, r: 0.8, t: G.tidx(v.x, v.y) }; }
    return null;
  }
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  function drawMini() {
    const S = A.S, M = G.map; if (!S || !A.mapImg) return; const cv = $('#mini'), g = cv.getContext('2d'), W = cv.width, p = S.p[A.me], span = 26, px = W / span;
    const cx = p.x / T, cy = p.y / T, X = x => (x - cx) * px + W / 2, Y = y => (y - cy) * px + W / 2;
    g.fillStyle = '#f6e8c4'; g.fillRect(0, 0, W, W); g.imageSmoothingEnabled = false;
    g.drawImage(A.mapImg, 0, 0, 1024, 1024, X(0), Y(0), N * px, N * px);
    const dot = (x, y, r, c, ring) => { let sx = X(x / T), sy = Y(y / T); const edge = sx < 8 || sy < 8 || sx > W - 8 || sy > W - 8; sx = Math.max(8, Math.min(W - 8, sx)); sy = Math.max(8, Math.min(W - 8, sy)); g.beginPath(); g.arc(sx, sy, edge ? r * 0.8 : r, 0, 7); if (ring) { g.lineWidth = 4; g.strokeStyle = c; g.stroke(); } else { g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1b1440'; g.stroke(); } };
    if (A.route) { g.strokeStyle = '#12a5d5'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); let on = false; for (const t of A.route) { const x = X(t % N + 0.5), y = Y(((t / N) | 0) + 0.5); if (x < -40 || y < -40 || x > W + 40 || y > W + 40) { on = false; continue; } if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); }
    for (const m of markers()) if (Math.abs(m.x - p.x) < 60 * T && Math.abs(m.y - p.y) < 60 * T) dot(m.x, m.y, m.story ? 9 : 6, m.story ? '#ffb400' : '#ff4f9a');
    for (const v of M.vend) if (Math.abs(v.x - p.x) < 14 * T && Math.abs(v.y - p.y) < 14 * T) dot(v.x, v.y, 4, '#ff8a1a');
    if (p.heat > 0 || S.mode >= 2) { for (const q of S.q) if (q.k === 1 && q.tg === A.me) dot(q.x, q.y, 5, (A.tick >> 3) & 1 ? '#ff3b30' : '#3b7bff'); for (const v of S.v) if (v.k >= 0 && v.dr === 3 && v.tg === A.me) dot(v.x, v.y, 7, (A.tick >> 3) & 1 ? '#ff3b30' : '#3b7bff'); }
    const tg = jobTarget(); if (tg) dot(tg.x, tg.y, 9 + Math.sin(A.tick * 0.15) * 2, tg.c ? hex(tg.c) : '#ffb400', true);
    if (A.way >= 0 && !tg) dot(mid(A.way % N), mid((A.way / N) | 0), 8, '#12a5d5', true);
    if (S.np > 1) { const o = S.p[1 - A.me]; dot(o.x, o.y, 7, '#12d5a5'); }
    const a = (p.v >= 0 ? S.v[p.v].a / 16 : p.a) * TAU / 1024; g.save(); g.translate(W / 2, W / 2); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fillStyle = '#e63b2e'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#1b1440'; g.stroke(); g.restore();
  }
  /* the big map: the Lal Bangla streets you can play in, or all of Kanpur's main roads with the play square marked */
  function drawBig() {
    const S = A.S, M = G.map; if (!S || !A.mapImg) return; const cv = $('#mapC'), g = cv.getContext('2d'), W = cv.width;
    g.font = '800 14px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
    const label = (x, y, t, big) => { g.font = (big ? '900 17px' : '800 13px') + ' Nunito, Arial, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#fff4d8'; g.fillStyle = '#1b1440'; g.strokeText(t, x, y); g.fillText(t, x, y); };
    const p = S.p[A.me];
    if (A.city) {
      // city units are 20 m; show 20 km across
      const sc = W / 1000, X = v => W / 2 + (v + 60) * sc, Y = v => W / 2 + (v - 150) * sc;
      g.fillStyle = '#f1dfb4'; g.fillRect(0, 0, W, W);
      for (const pass of [4, 2, 3]) { g.strokeStyle = pass === 4 ? '#8a7a8a' : pass === 3 ? '#e8a020' : '#fffdf4'; g.lineWidth = pass === 3 ? 2.6 : pass === 4 ? 1.2 : 1.4; g.beginPath(); for (const l of KD.city) { if (l[0] !== pass) continue; for (let k = 1; k + 1 < l.length; k += 2) { const x = X(l[k]), y = Y(l[k + 1]); if (k === 1) g.moveTo(x, y); else g.lineTo(x, y); } } g.stroke(); }
      const h = N * 10 / 20 / 2; g.fillStyle = 'rgba(230,59,46,.18)'; g.fillRect(X(-h), Y(-h), 2 * h * sc, 2 * h * sc); g.strokeStyle = '#e63b2e'; g.lineWidth = 3; g.strokeRect(X(-h), Y(-h), 2 * h * sc, 2 * h * sc);
      for (const l of KD.cityloc) label(X(l[1]), Y(l[2]), String(l[0]).slice(0, 24));
      label(X(0), Y(-h) - 8, 'Lal Bangla: you can play here', true);
      g.beginPath(); g.arc(X((p.x / P - N * 5) / 20), Y((p.y / P - N * 5) / 20), 6, 0, 7); g.fillStyle = '#e63b2e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1b1440'; g.stroke();
      return;
    }
    const k = W / N; g.imageSmoothingEnabled = false; g.drawImage(A.mapImg, 0, 0, W, W);
    if (A.route) { g.strokeStyle = '#12a5d5'; g.lineWidth = 5; g.beginPath(); A.route.forEach((t, n) => { const x = (t % N + 0.5) * k, y = (((t / N) | 0) + 0.5) * k; if (n) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
    const dot = (x, y, r, c) => { g.beginPath(); g.arc(x / T * k, y / T * k, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1b1440'; g.stroke(); };
    for (const l of M.labels) { g.beginPath(); g.arc((l.x + 0.5) * k, (l.y + 0.5) * k, 3.5, 0, 7); g.fillStyle = l.kind === 5 ? '#2f9a4a' : l.kind === 6 ? '#3a6fd8' : '#b0562a'; g.fill(); }
    for (const l of M.locs) label((l.x + 0.5) * k, (l.y + 0.5) * k, l.name, true);
    for (const m of markers()) dot(m.x, m.y, m.story ? 9 : 6, m.story ? '#ffb400' : '#ff4f9a');
    dot(mid(M.gz % N), mid((M.gz / N) | 0), 6, '#5a9ae8');
    { const i = M.poi.dhaba; label((i % N + 0.5) * k, (((i / N) | 0) + 0.5) * k - 10, 'Bimal Pan Palace', true); }
    const tg = jobTarget(); if (tg) { g.beginPath(); g.arc(tg.x / T * k, tg.y / T * k, 11, 0, 7); g.lineWidth = 5; g.strokeStyle = '#e63b2e'; g.stroke(); }
    if (A.way >= 0) { g.beginPath(); g.arc((A.way % N + 0.5) * k, (((A.way / N) | 0) + 0.5) * k, 9, 0, 7); g.lineWidth = 5; g.strokeStyle = '#12a5d5'; g.stroke(); }
    if (S.np > 1) { const o = S.p[1 - A.me]; dot(o.x, o.y, 8, '#12d5a5'); }
    dot(p.x, p.y, 8, '#e63b2e');
  }
  $('#mapC').addEventListener('pointerdown', e => { if (A.city || !A.S) return; const r = e.target.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * N), y = Math.floor((e.clientY - r.top) / r.height * N); if (x < 0 || y < 0 || x >= N || y >= N) return; A.way = G.map.near[y * N + x]; A.rk = ''; A.route = routeTo(A.way); sfx.ding(); drawBig(); $('#mapNote').textContent = 'Line set to ' + whereIs(A.way) + '. Follow the blue line.'; });
  $('#mapClr').onclick = () => { A.way = -1; A.route = null; A.rk = ''; drawBig(); $('#mapNote').textContent = 'Tap a street to draw a line to it.'; };

  /* ---------- toasts, barks, hints ---------- */
  function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); A.toastT = performance.now() + (ms || 1800); }
  function bark(who, line) { const e = $('#bark'); e.textContent = ''; e.append(el('b', '', who + ': '), document.createTextNode(line)); e.classList.add('on'); A.barkT = performance.now() + 3600; }
  function hint(k, t) { if (SAVE.hints[k] || A.hintK === k || A.hintK) return; A.hintK = k; A.hintT = performance.now() + 8000; const e = $('#hint'); e.textContent = t; e.hidden = false; }
  function hintDone(k) { if (A.hintK === k) { A.hintK = ''; A.hintT = 0; $('#hint').hidden = true; } if (!SAVE.hints[k]) { SAVE.hints[k] = 1; save(); } }
  function feat(k) { if (SAVE.feats[k]) return; SAVE.feats[k] = 1; save(); toast('Feat: ' + FEATS[k][0] + '!', 2600); sfx.win(); }

  /* ---------- starting and stopping ---------- */
  function resetRun() { A.paused = false; A.hold = false; A.sc = 0; A.way = -1; A.route = null; A.rk = ''; A.offerId = 0; A.skip = 0; A.dwell = 0; A.noOffer = performance.now() + 5000; A.knock = 0; A.stalls = 0; I.act = I.grab = I.crk = 0; I.btn.fill(0); V.prev = new Map(); V.yaw = Math.PI / 2; V.pitch = 0.42; }
  function startSolo(kind) {
    Snd.audio();
    const S = G.newGame({ seed: (Math.random() * 2e9) | 0 || 1, mode: 0, cash: SAVE.cash, snack: SAVE.snack, crk: SAVE.crk, up: SAVE.up });
    S.sam = SAVE.sam.slice();
    A.S = S; A.mode = 'solo'; A.kind = kind; A.me = 0; resetRun(); show('game'); MV.setTod(SAVE.tod); hudMode();
    if (kind === 'story' && !SAVE.intro) { SAVE.intro = true; save(); A.hold = true; $('#ofT').textContent = 'Welcome to Lal Bangla'; $('#ofWho').textContent = 'Kanpur, on a warm afternoon'; $('#ofP').textContent = 'You step off the tempo on Shivkatra Avenue with one suitcase and a letter for your Mausi ji, who minds the counter at Bimal Pan Palace. This week the mohalla picks who gets the Sunehra Paan, the golden trophy for Lal Bangla\'s favourite person. Pappi Seth thinks it is already his. Walk into the gold marker to begin.'; $('#ofR').textContent = ''; A.offerId = -1; $('#ofNo').hidden = true; $('#offer').hidden = false; }
    if (touch) { if (!SAVE.coach.foot && !A.hold) coach('foot'); } else hint('walk', 'WASD to move, drag the mouse to look around, E to get on anything with wheels.');
  }
  function keep() { const S = A.S; if (!S || A.mode !== 'solo') return; const p = S.p[0]; SAVE.cash = p.cash; SAVE.snack = p.snack; SAVE.crk = p.crk; SAVE.sam = S.sam.slice(); save(); }
  function toTitle() { keep(); if (A.mode === 'online') N_.leave(); A.mode = ''; engine(0); demo(); show('title'); }
  function demo() { A.S = G.newGame({ seed: 7, mode: 0 }); A.mode = ''; A.me = 0; V.prev = new Map(); MV.setTod(SAVE.tod); }
  function hudMode() { const on = A.mode === 'online', vs = A.S && A.S.vs; $('#vs').hidden = !vs; $('#cash').hidden = !!vs && vs.k !== 4; $('#bag').hidden = !!vs; $('#net').textContent = ''; $('#mSlo').hidden = on; $('#cbF').classList.toggle('off', on); $('#cbF').hidden = on; $('#heatRow').hidden = true; $('#job').hidden = true; $('#drift').hidden = true; labK = ''; }

  /* ---------- jobs: offer, result ---------- */
  function offer(id) {
    const j = JT[id], J = G.JOBS[id]; A.offerId = id; A.hold = true; sfx.ding();
    $('#ofT').textContent = j.n; $('#ofWho').textContent = j.who; $('#ofP').textContent = j.p;
    const st = SAVE.stars[id] | 0, best = SAVE.best[id] | 0; $('#ofR').textContent = (J.pay ? 'Pays ₹' + J.pay + ' for each mirchi. ' : '') + (st ? 'Your best: ' + '🌶'.repeat(st) : '') + (best ? ' Best score: ' + best : '');
    $('#ofNo').hidden = false; $('#offer').hidden = false;
  }
  $('#ofGo').onclick = () => { sfx.ui(); $('#offer').hidden = true; A.hold = false; A.noOffer = performance.now() + 2500; const id = A.offerId; A.offerId = 0; if (id <= 0 && touch && !SAVE.coach.foot && A.mode === 'solo') coach('foot'); if (id > 0) { G.startJob(A.S, id); onEv(A.S.ev); A.way = -1; A.rk = ''; Mu.play('job'); if (id === 8 || id === 17) hint('drift', 'Hold DRIFT while turning to slide. The longer the slide, the bigger the chain.'); } };
  $('#ofNo').onclick = () => { sfx.ui(); $('#offer').hidden = true; A.hold = false; A.skip = A.offerId; A.offerId = 0; if (touch && !SAVE.coach.foot && A.mode === 'solo') coach('foot'); };
  /* caught: a proper slip of paper, with the havaldar's opinion */
  function bust(fine) {
    const n = (A.bustN = (A.bustN | 0) + 1); $('#buWho').textContent = BUSTWHO[n % BUSTWHO.length]; $('#buP').textContent = BUST[(A.tick + n) % BUST.length];
    $('#buX').textContent = fine ? 'Fine paid: ₹' + fine + '. You are let off outside the chowki, and the lamps are out.' : 'Your pockets are empty, so he lets you off with a lecture. You are back outside the chowki.';
    $('#bust').hidden = false; clearTimeout(A.bustT);
    if (A.mode === 'solo') A.hold = true; else A.bustT = setTimeout(() => { $('#bust').hidden = true; }, 3800);
  }
  $('#buOk').onclick = () => { sfx.ui(); clearTimeout(A.bustT); $('#bust').hidden = true; if (A.mode === 'solo') A.hold = !$('#res').hidden || !$('#offer').hidden; A.noOffer = performance.now() + 3000; };
  const total = () => { let t = 0; for (let k = 1; k <= 10; k++) t += SAVE.stars[k] | 0; return t; };
  function result(e) {
    const S = A.S, m = S.m, id = m.id, won = e.t === 'win', j = JT[id]; A.hold = true; A.resId = id;
    $('#rsT').textContent = won ? 'Kaam ho gaya!' : 'Arre yaar!';
    const mm = $('#rsM'); mm.textContent = ''; if (won) for (let k = 0; k < 3; k++) mm.append(el('i', k < m.stars ? 'on' : '', '🌶'));
    let extra = '';
    if (won) {
      const first = !(SAVE.stars[id] > 0); SAVE.stars[id] = Math.max(SAVE.stars[id] | 0, m.stars);
      const score = m.k === 2 && m.need === 99 ? S.p[0].fn : (m.k === 3 || m.k === 4) ? m.sc : 0; if (score > (SAVE.best[id] | 0)) { SAVE.best[id] = score; extra = 'New best: ' + score + '. '; }
      if (id === SAVE.story && id <= 10) SAVE.story++;
      $('#rsP').textContent = (j.win || 'Nicely done.') + (e.k ? ' You earned ₹' + e.k + '.' : '');
      if (id === 10) { const tot = total(); extra += 'Rank: ' + RANKS.find(r => tot >= r[0])[1] + ' (' + tot + ' of 30 mirchis).'; }
      else if (first && SAVE.story <= 10 && id < 11) extra += 'Next: ' + JT[SAVE.story].n + ', at ' + (PLACE[G.JOBS[SAVE.story].from] || 'the gold marker') + '.';
      REC.solo('job', true);
    } else { $('#rsP').textContent = WHY[e.n] || 'It did not work out.'; REC.solo('job', false); }
    $('#rsX').textContent = extra; $('#rsRe').textContent = won ? 'Do it again' : 'Try again'; $('#res').hidden = false; keep();
  }
  $('#rsOk').onclick = () => { sfx.ui(); $('#res').hidden = true; A.hold = false; A.noOffer = performance.now() + 6000; A.dwell = 0; if (A.S) A.S.m = { k: 0 }; Mu.play('town'); };
  $('#rsRe').onclick = () => { sfx.ui(); $('#res').hidden = true; A.hold = false; G.startJob(A.S, A.resId); onEv(A.S.ev); };

  /* ---------- what just happened ---------- */
  function onEv(list) {
    const S = A.S; if (!S || !list) return; const me = A.me, p = S.p[me];
    for (const e of list) {
      MV.event(e, S);
      const mine = e.i === me, by = e.by === me;
      const vol = o => { if (!o) return 0; const d = Math.hypot(o.x - p.x, o.y - p.y) / P; return d > 70 ? 0 : Math.max(0.15, 1 - d / 70); };
      switch (e.t) {
        case 'horn': { const v = vol(S.v[e.i]); if (v) sfx.horn(e.k, v); break; }
        case 'crash': case 'bump': { const v = vol(S.v[e.i]); if (v) sfx.bump(v, e.big); if (by && e.big) D.vib(30); break; }
        case 'scat': { const pr = G.map.props[e.i], v = vol(pr); if (v) sfx.scat(v, e.k); if (by && (e.k === 0 || e.k === 9)) { if (++A.stalls >= 20) feat('stall'); if (A.stalls === 1) bark('Sabzi-wali', 'My tomatoes! They were almost fresh!'); } break; }
        case 'hit': { const v = vol(S.q[e.i]); if (v) sfx.boing(v); if (by) { if (++A.knock >= 15) feat('knock'); D.vib(20); } break; }
        case 'ouch': if (mine) { sfx.boing(1); D.vib(40); toast('Oof!', 900); } else sfx.boing(vol(S.p[e.i])); break;
        case 'land': { const v = vol(S.q[e.i]); if (v) sfx.thud(v); if (by && e.n >= 6) toast(e.n + ' metres!', 1400); if (by && e.n >= 25) feat('fly'); break; }
        case 'pland': if (mine) sfx.thud(1); break;
        case 'moo': { const v = vol(S.q[e.i]); if (v) sfx.moo(v); if (e.big && p.st === 1) { feat('cow'); toast('The cow did not move.', 1600); } break; }
        case 'whistle': { const v = vol(S.q[e.i]); if (v) sfx.whistle(v); break; }
        case 'jump': if (mine) sfx.jump(); break;
        case 'punch': case 'crk': if (mine) sfx.whoosh(); break;
        case 'grab': case 'throw': if (mine) sfx.grab(); break;
        case 'bang': sfx.bang(vol({ x: e.x, y: e.y }) || 0.15); break;
        case 'smash': { const v = vol({ x: e.x, y: e.y }); if (v) sfx.scat(v, e.k); break; }
        case 'dip': sfx.splash(vol({ x: e.x, y: e.y }) || 0.2); if (mine) { toast('Chhapaak!', 1500); feat('dip'); } break;
        case 'borrow': if (mine) { sfx.grab(); if (e.big) bark('Driver', ['Arre! That is my scooter!', 'Oye! Bring it back by dinner!', 'Again? Third time this week!'][A.tick % 3]); hintDone('ride'); if (touch) { if (!SAVE.coach.drive && A.mode === 'solo') setTimeout(() => { if (A.scr === 'game' && inVeh() && !A.hold && !A.paused) coach('drive'); }, 500); } else hint('drive', 'W or the up arrow goes, A and D steer, Space brakes, X drifts, Shift is turbo.'); } break;
        case 'bail': if (mine) { feat('bail'); toast('Filmy exit!', 1400); } break;
        case 'air': if (mine && e.n >= 72) feat('air'); break;
        case 'ramp': if (by) sfx.jump(); break;
        case 'vland': if (by) sfx.thud(1); break;
        case 'heat': if (mine) { sfx.heat(); toast(['', 'Someone is tutting.', 'A whistle blows!', 'Constables on the way!', 'A jeep is coming!', 'Full laal-batti!'][e.n] || 'Uh oh.', 1700); hint('heat', 'Red lamps! Get out of sight of the constables until the chip says HIDDEN, and stay there.'); } break;
        case 'clear': if (mine) { sfx.clear(); toast('They have lost interest.', 1700); hintDone('heat'); } break;
        case 'bust': if (mine) { sfx.bust(); D.vib([60, 40, 60]); bust(e.n | 0); keep(); } break;
        case 'bribe': if (mine) { sfx.coin(); feat('bribe'); bark('Havaldar', 'Hm. Still warm. ...I saw nothing.'); } break;
        case 'nobribe': if (mine) bark('Havaldar', e.n ? 'This is a three-samosa matter at least. Come with me.' : 'No samosa, no mercy.'); break;
        case 'paint': if (mine) { sfx.coin(); toast('Fresh paint. Who, me?', 1800); } break;
        case 'fix': if (mine) { sfx.coin(); toast('Good as new. ₹20.', 1500); } break;
        case 'snack': if (mine) { sfx.coin(); toast('Samosa × ' + e.n, 1200); } break;
        case 'broke': if (mine) bark('Samosa-wala', p.snack >= 9 ? 'Your pockets are full of samosas already!' : 'Ten rupees, beta. This is a business.'); break;
        case 'locked': if (mine) toast('Not that one.', 1000); break;
        case 'sam': sfx.coin(); if (mine) toast('Golden samosa ' + e.n + ' of 30', 1600); if (e.n >= 30) feat('sam'); break;
        case 'board': if (mine) { sfx.ding(); bark('Passenger', ['Bhaiya, jaldi. But not too jaldi.', 'Mind the potholes, I have eggs.', 'Take the short way. I know the short way.'][A.tick % 3]); } break;
        case 'paid': if (mine) { sfx.coin(); toast('+₹' + e.n + (e.k >= 90 ? '  Smooth ride!' : e.k < 60 ? '  Bumpy...' : ''), 1500); } break;
        case 'cp': if (mine || A.mode === 'solo') sfx.ding(); break;
        case 'catch': sfx.boing(1); toast(e.k === 4 ? 'Got her! ' + e.n : 'Got him! ' + e.n, 1400); break;
        case 'ram': sfx.bump(1, 1); toast('Bump ' + e.n + ' of 5!', 1300); break;
        case 'wait': toast('Wait for the band!', 1400); break;
        case 'drift': if (mine) { sfx.drift(e.n); toast('Drift +' + e.n, 1100); if (e.n >= 400) feat('drift'); hintDone('drift'); } break;
        case 'red': if (mine) toast('That was a red light.', 1200); break;
        case 'wrong': if (mine) toast('Wrong side, hero.', 1200); break;
        case 'smoke': if (S.v[e.i] && S.v[e.i].dr === me) toast('Engine is coughing. Find Babloo or another ride.', 2400); break;
        case 'win': sfx.win(); A.resT = performance.now() + 900; A.resE = e; break;
        case 'fail': sfx.fail(); A.resT = performance.now() + 700; A.resE = e; break;
        case 'go': sfx.go(); toast(e.i === 1 ? 'Sipahi is loose!' : 'Chalo!', 1200); break;
        case 'tag': sfx.bust(); toast((e.i === me ? 'Caught' : 'Got them') + ' after ' + e.n + ' s', 2200); break;
        case 'safe': sfx.win(); toast(e.i === me ? 'You got away!' : 'They got away!', 2200); break;
        case 'round': toast('Swap! ' + (S.vs.it === me ? 'You are the sipahi.' : 'You are the chor. Run!'), 2600); break;
        case 'over': versusOver(e.i); break;
      }
    }
  }

  /* ---------- controls ---------- */
  const KEYMAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return; const k = e.code;
    if (KEYMAP[k]) { I.keys[KEYMAP[k]] = 1; e.preventDefault(); return; }
    if (e.repeat) return;
    if (k === 'KeyE' || k === 'Enter') I.act++; else if (k === 'KeyG') press(3); else if (k === 'KeyQ') press(4); else if (k === 'Space') { I.keys.sp = 1; e.preventDefault(); } else if (k === 'KeyF' || k === 'KeyH') I.keys.f = 1; else if (k === 'KeyX') I.keys.x = 1; else if (k === 'ShiftLeft' || k === 'ShiftRight') I.keys.sh = 1; else if (k === 'KeyC') I.keys.c = 1;
    else if ((k === 'KeyM' || k === 'Escape' || k === 'KeyP') && A.scr === 'game') { if (!$('#coach').hidden) coachEnd(); else if ($('#pause').hidden) pause('map'); else unpause(); }
  });
  addEventListener('keyup', e => { const k = e.code; if (KEYMAP[k]) I.keys[KEYMAP[k]] = 0; else if (k === 'Space') I.keys.sp = 0; else if (k === 'KeyF' || k === 'KeyH') I.keys.f = 0; else if (k === 'KeyX') I.keys.x = 0; else if (k === 'ShiftLeft' || k === 'ShiftRight') I.keys.sh = 0; else if (k === 'KeyC') I.keys.c = 0; });
  addEventListener('blur', () => { I.keys = {}; I.btn.fill(0); I.sx = I.sy = 0; });
  const inVeh = () => A.S && A.S.p[A.me] && A.S.p[A.me].v >= 0;
  function press(s) { if (s === 0) I.act++; else if (!inVeh() && s === 3) I.grab++; else if (!inVeh() && s === 4) I.crk++; }
  const tap = n => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} };
  document.querySelectorAll('.cb').forEach(b => {
    const s = +b.dataset.s;
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (A.edit) return; Snd.audio(); try { b.setPointerCapture(e.pointerId); } catch (x) {} I.btn[s] = 1; b.classList.add('dn'); tap(s === 0 || s === 6 ? 14 : 9); press(s); });
    const up = () => { I.btn[s] = 0; b.classList.remove('dn'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
  { const st = $('#stick'), nub = st.firstElementChild;
    const mv = e => { const r = st.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } I.sx = x; I.sy = y; nub.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; };
    st.addEventListener('pointerdown', e => { e.preventDefault(); if (A.edit) return; Snd.audio(); try { st.setPointerCapture(e.pointerId); } catch (x) {} I.sid = e.pointerId; mv(e); if (!SAVE.hints.stick) { SAVE.hints.stick = 1; save(); } st.classList.add('used'); });
    st.addEventListener('pointermove', e => { if (e.pointerId === I.sid) mv(e); });
    const up = e => { if (e.pointerId !== I.sid) return; I.sid = -1; I.sx = I.sy = 0; nub.style.transform = ''; }; st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up); }
  { const cv = $('#cv'); let looked = 0;
    cv.addEventListener('pointerdown', e => { if (A.scr !== 'game' || I.look >= 0) return; Snd.audio(); I.look = e.pointerId; I.lx = e.clientX; I.ly = e.clientY; A.drag = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', e => { if (e.pointerId !== I.look) return; V.yaw += (e.clientX - I.lx) * 0.0075; V.pitch = Math.max(0.1, Math.min(1.25, V.pitch + (e.clientY - I.ly) * 0.005)); I.lx = e.clientX; I.ly = e.clientY; if (++looked > 20) { hintDone('walk'); if (!SAVE.hints.look) { SAVE.hints.look = 1; save(); } $('#lookHint').classList.add('used'); } });
    const up = e => { if (e.pointerId === I.look) { I.look = -1; A.drag = false; } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); }
  function onTilt(e) { if (e.beta == null) return; const o = (screen.orientation && screen.orientation.angle) || window.orientation || 0, v = o === 90 ? e.beta : o === 270 || o === -90 ? -e.beta : e.gamma; if (I.tilt0 == null) I.tilt0 = v; I.tilt = Math.max(-1, Math.min(1, (v - I.tilt0) / 26)); }
  async function tiltOn(on) { if (!on) { removeEventListener('deviceorientation', onTilt); I.tiltOn = false; return true; } try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return false; } } catch (e) { return false; } if (!window.DeviceOrientationEvent || !touch) return false; I.tilt0 = null; addEventListener('deviceorientation', onTilt); I.tiltOn = true; return true; }
  function buildInput() {
    const S = A.S, p = S.p[A.me], veh = p.v >= 0, K = I.keys, B = I.btn;
    let sx = I.sx, sy = I.sy; const kx = (K.r ? 1 : 0) - (K.l ? 1 : 0), ky = (K.d ? 1 : 0) - (K.u ? 1 : 0); if (kx || ky) { sx = kx; sy = ky; }
    let bits = 0;
    if (!veh) {
      const m = Math.hypot(sx, sy); if (m > 0.18) { const ang = V.yaw + Math.atan2(sx, -sy), dir = Math.round(ang / TAU * 64) & 63, mag = (kx || ky) ? (K.sh ? 1 : 2) : m > 0.74 ? 2 : 1; bits = dir | (mag << 6); }
      bits |= 8 << 8; if (B[1] || K.sp) bits |= 1 << 14; if (B[2] || K.f) bits |= 1 << 15;
    } else {
      const tilt = SAVE.set.steer === 'tilt' && I.tiltOn && !(kx || ky), arr = (B[8] ? 1 : 0) - (B[7] ? 1 : 0); I.arrow = arr ? Math.max(-1, Math.min(1, I.arrow + arr * 0.09 + (Math.sign(I.arrow) !== arr ? arr * 0.2 : 0))) : Math.abs(I.arrow) < 0.2 ? 0 : I.arrow * 0.6; let s = tilt ? I.tilt : I.arrow ? I.arrow : sx; const sens = [0.72, 1, 1.3][SAVE.set.sens] || 1; s = Math.sign(s) * Math.pow(Math.abs(s), 1.25) * sens; const steer = Math.max(-7, Math.min(7, Math.round(s * 7)));
      const brake = sy > 0.35 || B[1] || K.sp, gas = !brake && (sy < -0.25 || tilt || B[6] || K.u || (SAVE.set.auto && touch));
      bits = ((steer + 8) << 8) | (gas ? 1 << 12 : 0) | (brake ? 1 << 13 : 0); if (B[2] || K.f) bits |= 1 << 15; if (B[3] || K.x) bits |= 1 << 16; if (B[4] || K.sh) bits |= 1 << 17;
    }
    if ((B[5] || K.c) && A.mode === 'solo') bits |= 1 << 18;
    return bits | ((I.act & 3) << 19) | ((I.grab & 3) << 21) | ((I.crk & 3) << 23);
  }

  /* ---------- the HUD ---------- */
  const fmt = t => { t = Math.max(0, Math.ceil(t / 60)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const VNAME = ['Scooter', 'Auto', 'Car', 'Cycle', 'Tempo', 'Jeep'];
  const setBtn = (id, icon, word) => { const b = $(id); b.querySelector('use').setAttribute('href', '#i-' + icon); const sp = b.querySelector('span'); if (sp.firstElementChild) sp.firstElementChild.textContent = word; else sp.textContent = word; };
  let labK = '';
  function hud() {
    const S = A.S, p = S.p[A.me], veh = p.v >= 0, M = G.map;
    // the gold button only shows when there is something to do with it, and says what
    let a0 = '', a1 = '', ai = 'getin';
    if (veh) { a0 = 'Get out'; ai = 'exit'; a1 = VNAME[S.v[p.v].k] || ''; }
    else if (p.heat > 0 && S.q.some(q => q.k === 1 && q.st === 0 && Math.hypot(q.x - p.x, q.y - p.y) < 3600)) { a0 = 'Bribe'; a1 = 'one samosa'; ai = 'bribe'; }
    else { let bv = null, bd = 1900; for (const v of S.v) if (v.k >= 0) { const d = Math.hypot(v.x - p.x, v.y - p.y) - G.VT[v.k].r; if (d < bd) { bd = d; bv = v; } }
      if (bv) { a0 = 'Get in'; a1 = VNAME[bv.k] || ''; } else if (M.vend.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 4200)) { a0 = 'Buy'; a1 = 'snack stall'; ai = 'buy'; } }
    let grab = 0; if (!veh) { if (p.ca) grab = 2; else { for (const q of S.q) if (q.k >= 0 && Math.hypot(q.x - p.x, q.y - p.y) < 2600) { grab = 1; break; }
      if (!grab) { const tx = Math.floor(p.x / G.T), ty = Math.floor(p.y / G.T), PK = G.PK; for (let dy = -1; dy <= 1 && !grab; dy++) for (let dx = -1; dx <= 1 && !grab; dx++) { const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= N || y >= N) continue; const L = M.pt[y * N + x]; if (L) for (const n of L) { const pr = M.props[n]; if ((pr.k === PK.crate || pr.k === PK.matka || pr.k === PK.cone || pr.k === PK.bin) && !S.pr[n] && Math.hypot(pr.x - p.x, pr.y - p.y) < 2900) { grab = 1; break; } } } } } }
    const k = (veh ? 1 : 0) + a0 + a1 + grab + '.' + p.crk + (A.mode === 'online' ? 'o' : '') + SAVE.set.steer + (SAVE.set.auto ? 'a' : '');
    if (k !== labK) { labK = k; document.body.classList.toggle('veh', veh); document.body.classList.toggle('arrows', SAVE.set.steer === 'arrows'); document.body.classList.toggle('tilt', SAVE.set.steer === 'tilt');
      const pr = $('#prompt'); pr.classList.toggle('off', !a0); if (a0) { setBtn('#prompt', ai, a0); pr.querySelector('small').textContent = a1; }
      $('#cbB').className = 'cb ' + (veh ? 'stop' : 'go'); $('#cbC').className = 'cb ' + (veh ? 'time' : 'stop');
      if (veh) { setBtn('#cbB', 'brake', 'Brake'); setBtn('#cbC', 'horn', 'Horn'); setBtn('#cbD', 'drift', 'Drift'); setBtn('#cbE', 'turbo', 'Turbo'); }
      else { setBtn('#cbB', 'jump', 'Jump'); setBtn('#cbC', 'shove', 'Shove'); setBtn('#cbD', grab === 2 ? 'throw' : 'grab', grab === 2 ? 'Throw' : 'Grab'); setBtn('#cbE', 'boom', 'Boom'); }
      $('#cbD').classList.toggle('off', !veh && !grab); $('#cbE').classList.toggle('off', !veh && !p.crk); $('#cbE').querySelector('em').hidden = veh; $('#cbE').querySelector('em').textContent = p.crk;
      $('#cbG').classList.toggle('off', !!SAVE.set.auto); $('#cbF').classList.toggle('off', A.mode === 'online');
      $('#stickLab').textContent = veh ? 'STEER' : 'MOVE'; if (veh && !SAVE.hints.steer) $('#stick').classList.remove('used'); else if (SAVE.hints.stick) $('#stick').classList.add('used'); if (veh && I.sid >= 0 && !SAVE.hints.steer) { SAVE.hints.steer = 1; save(); }
      if (SAVE.hints.look) $('#lookHint').classList.add('used'); applyLayout(); }
    if (veh) { $('#cbE').classList.toggle('dim', p.bst < 60); if (I.sid >= 0 && !SAVE.hints.steer) { SAVE.hints.steer = 1; save(); $('#stick').classList.add('used'); } }
    $('#cash').textContent = '₹' + p.cash; $('#bag').textContent = '🥟 ' + p.snack + '  ·  🧨 ' + p.crk;
    const L = G.level(p.heat), hr = $('#heatRow'); hr.hidden = !L;
    if (L) { const lamps = $('#lamps'); lamps.classList.toggle('hot', !!p.seen); [...lamps.children].forEach((c, i) => c.classList.toggle('on', i < L)); const sn = $('#seen'); sn.textContent = p.seen ? 'SEEN' : 'HIDDEN'; sn.classList.toggle('yes', !!p.seen); }
    $('#mBst i').style.width = Math.max(0, Math.min(100, Math.round(p.bst / 3))) + '%'; $('#mSlo i').style.width = Math.max(0, Math.min(100, Math.round(p.slo / 3))) + '%'; $('#mBst').style.visibility = veh ? 'visible' : 'hidden';
    const dr = $('#drift'); if (p.dr > 20) { dr.hidden = false; dr.textContent = 'DRIFT ' + Math.floor(p.dr / 10) + '  ×' + (1 + Math.min(4, Math.floor(p.dm / 80))); } else dr.hidden = true;
    $('#area').textContent = whereIs(G.tidx(p.x, p.y));
    const jb = $('#job'), m = S.m;
    if (A.mode === 'solo' && m.k && !m.res) {
      jb.hidden = false; jb.textContent = ''; const j = JT[m.id]; let t = j.go, x = '';
      if (m.id === 1 && !veh) t = touch ? 'Hop on Mausi ji\'s scooter: stand next to it and tap the gold Get in button' : 'Hop on Mausi ji\'s scooter: stand next to it and press E';
      if (m.k === 1) x = m.i + '/' + m.p.length + ((m.f & G.F.CARE) && S.v[m.v] ? ' · paint ' + S.v[m.v].hp + '%' : '') + ((m.f & G.F.RIVAL) ? ' · Seth ' + m.j + '/' + m.p.length : '');
      else if (m.k === 2) { t = !veh ? 'Get on something with wheels' : p.fs === 1 ? 'Stop beside the waving passenger' : 'Drop them at the gold beam. Gently!'; x = (m.need < 99 ? p.fn + '/' + m.need : p.fn + ' fares') + (p.fs === 2 ? ' · comfort ' + p.fc + '%' : ''); }
      else if (m.k === 3 || m.k === 4) x = m.sc + (m.goal ? '/' + m.goal : '') + ' pts' + (m.k === 4 && m.c > 0 && m.c2 > 1 ? ' · chain ×' + m.c2 : '');
      else if (m.k === 5 || m.k === 6) x = m.n + '/' + m.need;
      const tg = jobTarget(); if (tg && tg.t != null && m.k <= 2) t += ' (' + whereIs(G.map.near[tg.t]) + ')';
      jb.append(el('b', '', j.n), document.createTextNode(t + ' '), el('i', '', '⏱ ' + fmt(m.tm) + (x ? ' · ' + x : '')));
    } else jb.hidden = true;
    const vs = S.vs;
    if (vs) {
      const o = S.p[1 - A.me], nm = them();
      if (vs.k === 2) { $('#vsA').textContent = 'You ' + p.cp + '/' + vs.pts.length; $('#vsB').textContent = nm + ' ' + o.cp + '/' + vs.pts.length; }
      else if (vs.k === 3) { $('#vsA').textContent = (vs.it === A.me ? 'SIPAHI' : 'CHOR') + ' · ' + Math.floor(vs.sv[A.me] / 60) + ' s free'; $('#vsB').textContent = nm + ' ' + Math.floor(vs.sv[1 - A.me] / 60) + ' s'; }
      else { $('#vsA').textContent = 'You ' + p.fn + ' fares'; $('#vsB').textContent = nm + ' ' + o.fn; }
      $('#vsT').textContent = vs.go > 0 ? String(Math.ceil(vs.go / 60)) : vs.k === 3 && vs.hs > 0 ? 'Head start ' + Math.ceil(vs.hs / 60) : fmt(vs.tm);
    }
    if (A.mode === 'online') $('#net').textContent = (N_.stallT > 40 ? 'Waiting for your friend… ' : '') + N_.netLine();
  }

  /* ---------- pause: map, jobs, feats, options ---------- */
  function pause(tab) { if (A.scr !== 'game') return; A.paused = true; $('#pause').hidden = false; $('#pzQuitJob').hidden = !(A.mode === 'solo' && A.S.m.k && !A.S.m.res); $('#pzQuit').textContent = A.mode === 'online' ? 'Leave the room' : 'Save and leave'; setTab(tab || 'map'); engine(0); keep(); }
  function unpause() { A.paused = false; $('#pause').hidden = true; }
  function setTab(t) {
    document.querySelectorAll('#pause .tabs .chip').forEach(c => c.classList.toggle('on', c.dataset.tab === t));
    $('#tabMap').hidden = t !== 'map'; $('#tabJobs').hidden = t !== 'jobs'; $('#tabFeats').hidden = t !== 'feats'; $('#tabOpts').hidden = t !== 'opts';
    if (t === 'map') {
      drawBig(); const lg = $('#mapLeg'); lg.textContent = '';
      const zb = el('button', 'b sm alt', A.city ? 'Show Lal Bangla streets' : 'Show all of Kanpur'); zb.id = 'mapZoom'; zb.onclick = () => { sfx.ui(); A.city = !A.city; setTab('map'); }; lg.append(zb);
      if (!A.city) for (const [c, tx] of [['#e63b2e', 'You'], ['#ffb400', 'The next story job'], ['#ff4f9a', 'Side jobs'], ['#5a9ae8', 'Babloo Motors: repaint and repair'], ['#b0562a', 'Temples, mosques, churches'], ['#3a6fd8', 'Schools'], ['#2f9a4a', 'Parks'], ['#12d5a5', 'Your friend']]) { const d = el('div'), s = el('span', 'sw'); s.style.background = c; d.append(el('span', '', tx), s); lg.append(d); }
      else lg.append(el('p', 'dim', 'Main roads and railways of Kanpur. The red square (2.56 km a side, around Lal Bangla) is the part built with every lane.'));
      lg.append(el('p', 'dim', 'Map data ' + KD.credit + '.'));
      $('#mapNote').textContent = A.city ? 'Kanpur' : 'Tap a street to draw a line to it.';
    } else if (t === 'jobs') {
      const tot = total(); $('#rank').textContent = 'Rank: ' + RANKS.find(r => tot >= r[0])[1] + '  ·  ' + tot + ' of 30 mirchis';
      const L = $('#jobList'); L.textContent = '';
      for (let id = 1; id <= 17; id++) { const J = G.JOBS[id], j = JT[id], st = SAVE.stars[id] | 0, lock = id <= 10 && id > SAVE.story, d = el('div', lock ? 'lock' : ''), a = el('span'); a.append(el('b', '', (id <= 10 ? id + '. ' : '') + j.n), document.createTextNode(lock ? '  (locked)' : '  ' + (PLACE[J.from || SIDE[id]] || ''))); d.append(a, el('span', '', st ? '🌶'.repeat(st) : SAVE.best[id] ? 'best ' + SAVE.best[id] : '—'));
        if (!lock && A.mode === 'solo') { const b = el('button', 'b sm alt', 'Show'); b.onclick = () => { A.city = false; A.way = G.map.poi[J.from || SIDE[id]]; A.rk = ''; A.route = routeTo(A.way); setTab('map'); }; d.append(b); } L.append(d); }
    } else if (t === 'feats') { const L = $('#featList'); L.textContent = ''; for (const k in FEATS) { const d = el('div', SAVE.feats[k] ? '' : 'lock'), a = el('span'); a.append(el('b', '', FEATS[k][0]), document.createTextNode('  ' + FEATS[k][1])); d.append(a, el('span', '', SAVE.feats[k] ? '✔' : '')); L.append(d); } let c = 0; for (let k = 0; k < 30; k++) c += (SAVE.sam[k >= 15 ? 1 : 0] >> (k % 15)) & 1; const d = el('div'); d.append(el('span', '', 'Golden samosas'), el('span', '', c + ' / 30')); L.append(d); }
    else settings($('#tabOpts'));
  }
  document.querySelectorAll('#pause .tabs .chip').forEach(c => c.onclick = () => { sfx.ui(); setTab(c.dataset.tab); });
  $('#pauseB').onclick = () => { sfx.ui(); pause('map'); }; $('#mini').addEventListener('pointerdown', () => { if (!A.edit) pause('map'); });
  $('#miniBig').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); sfx.ui(); SAVE.hints.bigmap = SAVE.hints.bigmap ? 0 : 1; save(); document.body.classList.toggle('bigmap', !!SAVE.hints.bigmap); });
  $('#pzGo').onclick = () => { sfx.ui(); unpause(); }; $('#pzQuit').onclick = () => { sfx.ui(); toTitle(); };
  $('#pzQuitJob').onclick = () => { sfx.ui(); G.failJob(A.S, 9); A.S.m = { k: 0 }; A.resT = 0; unpause(); };

  /* ---------- the tour of the controls: one ring, one sentence, one thing at a time ---------- */
  const COACH = {
    foot: [['#stick', 'Walk', 'Push this to walk. Push it all the way to run.'], ['#lookHint', 'Look around', 'Drag anywhere on the picture to turn the camera.', 1], ['#cbB', 'Jump and Shove', 'Green jumps. Red gives whatever is in front of you a good shove.', '#cbC'], ['#prompt', 'The gold button', 'It appears when there is something to do, and says what: Get in, Buy, Bribe. Stand by a scooter to see it.', 2], ['#mini', 'The map', 'Tap the map to open it and pick a place. The round button makes it bigger.', '#miniBig'], ['#tr', 'Money and trouble', 'Your rupees live here. Cause a scene and red lamps light up below them: get out of sight until they go out.']],
    drive: [['#stick', 'Steer', 'Push left and right to steer. Settings has arrow buttons or tilt if you prefer.', 3], ['#cbG', 'Go', 'Hold the green pedal to drive.'], ['#cbB', 'Brake', 'The red pedal brakes, then reverses once you have stopped.'], ['#cbD', 'Drift, Turbo, Horn', 'Hold Drift in a corner to slide. Turbo is a short burst. The horn moves people. It does not move cows.', '#cbC'], ['#prompt', 'Get out', 'The gold button lets you hop off again.']] };
  function coach(kind) {
    if (!touch || A.scr !== 'game') return; A.coach = { kind, i: 0, held: A.mode === 'solo' && !A.hold }; if (A.coach.held) A.hold = true; I.btn.fill(0); I.sx = I.sy = 0; $('#coach').hidden = false; coachStep();
  }
  function coachStep() {
    const c = A.coach, L = COACH[c.kind], st = L[c.i]; let e = $(st[0]), fake = false;
    if (st[3] === 3 && SAVE.set.steer === 'arrows') e = $('#steer');
    if (e.id === 'lookHint') e.classList.remove('used'); if (e.classList.contains('off')) { e.classList.remove('off'); fake = true; c.fake = e; }
    let r = e.getBoundingClientRect(); if (typeof st[3] === 'string') { const r2 = $(st[3]).getBoundingClientRect(); if (r2.width) r = { left: Math.min(r.left, r2.left), top: Math.min(r.top, r2.top), right: Math.max(r.right, r2.right), bottom: Math.max(r.bottom, r2.bottom) }; }
    if (!r.right || r.right - r.left < 4) r = { left: innerWidth / 2 - 60, right: innerWidth / 2 + 60, top: innerHeight / 2 - 30, bottom: innerHeight / 2 + 30 };
    const ring = $('#coachRing'), pad = 8; ring.style.left = r.left - pad + 'px'; ring.style.top = r.top - pad + 'px'; ring.style.width = r.right - r.left + pad * 2 + 'px'; ring.style.height = r.bottom - r.top + pad * 2 + 'px';
    $('#coachT').textContent = st[1]; $('#coachP').textContent = st[2]; $('#coachN').textContent = (c.i + 1) + ' of ' + L.length; $('#coachNext').textContent = c.i === L.length - 1 ? 'Got it' : 'Next';
    const card = $('#coachCard'), cw = card.offsetWidth, ch = card.offsetHeight, cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; let x, y;
    if (innerWidth > innerHeight) { x = cx < innerWidth / 2 ? r.right + 20 : r.left - 20 - cw; y = cy - ch / 2; if (x < 8 || x + cw > innerWidth - 8) { x = cx - cw / 2; y = cy < innerHeight / 2 ? r.bottom + 18 : r.top - 18 - ch; } }
    else { x = cx - cw / 2; y = cy < innerHeight / 2 ? r.bottom + 18 : r.top - 18 - ch; }
    card.style.left = Math.max(8, Math.min(innerWidth - cw - 8, x)) + 'px'; card.style.top = Math.max(8, Math.min(innerHeight - ch - 8, y)) + 'px';
  }
  function coachEnd() { const c = A.coach; if (!c) return; if (c.fake) { labK = ''; c.fake = null; } $('#coach').hidden = true; if (c.held) A.hold = false; SAVE.coach[c.kind] = 1; save(); A.coach = null; labK = ''; A.noOffer = performance.now() + 2500; if (SAVE.hints.look) $('#lookHint').classList.add('used'); }
  $('#coachNext').onclick = () => { sfx.ui(); const c = A.coach; if (!c) return; if (c.fake) { c.fake.classList.add('off'); c.fake = null; } if (++c.i >= COACH[c.kind].length) coachEnd(); else coachStep(); };
  $('#coachSkip').onclick = () => { sfx.ui(); if (A.coach && A.coach.fake) A.coach.fake.classList.add('off'); coachEnd(); };
  /* the picture of the controls in How to play */
  { const ic = n => '<svg class="ic" viewBox="0 0 24 24"><use href="#i-' + n + '"/></svg>', u = (x, y, w, col, icon, word, h) => '<u style="right:' + x + 'px;bottom:' + y + 'px;width:' + w + 'px;height:' + (h || w) + 'px;background:' + col + (h ? ';border-radius:9px' : '') + '">' + ic(icon) + word + '</u>';
    const stick = lab => '<u style="left:10px;bottom:10px;width:58px;height:58px;background:#1b144088;color:#fff4d8">' + lab + '</u>';
    $('#dia').innerHTML = '<div><h4>On foot</h4>' + stick('MOVE') + '<q style="left:34%;top:34px">drag to look</q>' + u(8, 8, 44, '#58d67a', 'jump', 'Jump') + u(56, 8, 38, '#ff6f5e', 'shove', 'Shove') + u(8, 56, 36, '#ff9ac8', 'grab', 'Grab') + u(48, 52, 34, '#fff4d8', 'boom', 'Boom') + u(98, 14, 32, '#8fd8ff', 'slo', 'Slo') + '<u style="right:8px;bottom:98px;width:74px;height:26px;border-radius:13px;background:#ffc93c;flex-direction:row;gap:3px">' + ic('getin') + 'Get in</u></div>' +
      '<div><h4>Driving</h4>' + stick('STEER') + u(8, 8, 46, '#58d67a', 'go', 'Go', 54) + u(58, 8, 40, '#ff6f5e', 'brake', 'Brake', 46) + u(8, 66, 32, '#ff9ac8', 'drift', 'Drift') + u(43, 66, 32, '#fff4d8', 'turbo', 'Turbo') + u(78, 66, 32, '#ff6f5e', 'horn', 'Horn') + '<u style="right:8px;bottom:104px;width:74px;height:26px;border-radius:13px;background:#ffc93c;flex-direction:row;gap:3px">' + ic('exit') + 'Get out</u></div>'; }

  /* ---------- settings ---------- */
  function settings(root) {
    root.textContent = ''; const g = el('div', 'setg');
    const row = (label, opts, cur, fn) => { const d = el('div'), c = el('div', 'chips'); d.append(el('span', '', label), c); for (const [v, t] of opts) { const b = el('button', 'chip' + (v === cur ? ' on' : ''), t); b.onclick = async () => { sfx.ui(); const msg = await fn(v); settings(root); if (msg) { const m = $('#setMsg'); if (m) m.textContent = msg; } }; c.append(b); } g.append(d); };
    row('Steering', [['stick', 'Stick'], ['arrows', 'Arrow buttons'], ['tilt', 'Tilt the phone']], SAVE.set.steer, async v => { let msg = ''; if (v === 'tilt') { const ok = await tiltOn(true); if (!ok) { v = 'stick'; msg = 'Tilt is not available on this device.'; } } else tiltOn(false); SAVE.set.steer = v; save(); return msg; });
    row('Steering strength', [[0, 'Soft'], [1, 'Normal'], [2, 'Strong']], SAVE.set.sens, v => { SAVE.set.sens = v; save(); });
    row('Go pedal', [[false, 'I press it'], [true, 'Auto-go']], !!SAVE.set.auto, v => { SAVE.set.auto = v; save(); labK = ''; });
    row('Buttons on the', [[false, 'Right'], [true, 'Left']], !!SAVE.set.left, v => { SAVE.set.left = v; save(); applyLayout(); });
    row('Graphics', [['auto', 'Auto'], ['low', 'Fastest'], ['med', 'Medium'], ['high', 'Best']], SAVE.set.gfx, v => { SAVE.set.gfx = v; save(); A.low = 0; MV.setQuality(v === 'auto' ? (touch ? 'med' : 'high') : v); });
    row('Time of day', [[0, 'Afternoon'], [1, 'Golden hour'], [2, 'Night']], SAVE.tod, v => { SAVE.tod = v; save(); MV.setTod(v); });
    row('Sound', [[true, 'On'], [false, 'Off']], !!Snd.on, v => { Snd.audio(); Snd.set(v); });
    row('Music', [[true, 'On'], [false, 'Off']], !!Mu.state().on, v => { Snd.audio(); Mu.set(v); });
    const d = el('div'), b = el('button', 'b sm alt', 'Move the buttons'); b.onclick = () => { sfx.ui(); editOn(); }; d.append(el('span', '', 'Touch layout'), b); if (A.scr === 'game' && touch) { const c = el('button', 'b sm alt', 'Show me the controls'); c.id = 'ctlShow'; c.style.marginLeft = '6px'; c.onclick = () => { sfx.ui(); unpause(); coach(inVeh() ? 'drive' : 'foot'); }; d.append(c); } g.append(d);
    const m = el('p', 'dim'); m.id = 'setMsg'; m.style.minHeight = '1.3em'; root.append(g, m);
  }
  const mvKey = e => e.dataset.mv + (e.classList.contains('cb') && document.body.classList.contains('veh') ? 'v' : '');
  function applyLayout() { document.body.classList.toggle('left', !!SAVE.set.left); document.body.classList.toggle('touch', touch); document.body.classList.toggle('bigmap', !!SAVE.hints.bigmap); document.querySelectorAll('[data-mv]').forEach(e => { const o = SAVE.set.btn[mvKey(e)]; e.style.translate = o ? (o.x | 0) + 'px ' + (o.y | 0) + 'px' : ''; }); }
  function editOn() { A.edit = true; A.editFrom = A.scr; A.editVeh = document.body.classList.contains('veh'); document.body.classList.add('edit'); for (const s of SCR) $('#' + s).hidden = true; $('#pause').hidden = true; $('#hud').hidden = false; $('#editBar').hidden = false; $('#edMode').textContent = A.editVeh ? 'Show on foot' : 'Show driving'; applyLayout(); }
  $('#edMode').onclick = () => { const v = !document.body.classList.contains('veh'); document.body.classList.toggle('veh', v); $('#edMode').textContent = v ? 'Show on foot' : 'Show driving'; applyLayout(); };
  $('#edDone').onclick = () => { A.edit = false; document.body.classList.remove('edit'); document.body.classList.toggle('veh', !!A.editVeh); labK = ''; $('#editBar').hidden = true; save(); applyLayout(); if (A.editFrom === 'game') { A.scr = 'game'; pause('opts'); } else { document.body.classList.remove('veh'); settings($('#setBody')); show('set'); } };
  $('#edReset').onclick = () => { SAVE.set.btn = {}; save(); applyLayout(); };
  document.querySelectorAll('[data-mv]').forEach(e => {
    let id = -1, sx = 0, sy = 0, ox = 0, oy = 0;
    e.addEventListener('pointerdown', ev => { if (!A.edit) return; ev.preventDefault(); ev.stopPropagation(); id = ev.pointerId; try { e.setPointerCapture(id); } catch (x) {} const o = SAVE.set.btn[mvKey(e)] || { x: 0, y: 0 }; sx = ev.clientX; sy = ev.clientY; ox = o.x | 0; oy = o.y | 0; }, true);
    e.addEventListener('pointermove', ev => { if (!A.edit || ev.pointerId !== id) return; const x = Math.max(-innerWidth, Math.min(innerWidth, ox + ev.clientX - sx)), y = Math.max(-innerHeight, Math.min(innerHeight, oy + ev.clientY - sy)); SAVE.set.btn[mvKey(e)] = { x: Math.round(x), y: Math.round(y) }; e.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px'; });
    const up = ev => { if (ev.pointerId !== id) return; id = -1; const r = e.getBoundingClientRect(); if (r.right < 30 || r.bottom < 30 || r.left > innerWidth - 30 || r.top > innerHeight - 30) { delete SAVE.set.btn[mvKey(e)]; e.style.translate = ''; } }; e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
  });

  /* ---------- wardrobe and garage ---------- */
  function shop() {
    $('#shCash').textContent = '₹' + SAVE.cash; const msg = t => { $('#shMsg').textContent = t; };
    const sh = $('#shShirt'); sh.textContent = '';
    SHIRTS.forEach((c, i) => { const own = SAVE.own.s.includes(i), b = el('button', 'chip' + (SAVE.shirt === i ? ' on' : '')), s = el('span', 'sw'); s.style.background = hex(c); b.append(s, document.createTextNode(own ? '' : ' ₹40')); b.setAttribute('aria-label', 'Shirt ' + (i + 1)); b.onclick = () => { if (!own) { if (SAVE.cash < 40) { msg('Not enough rupees. Shirts are ₹40.'); sfx.fail(); return; } SAVE.cash -= 40; SAVE.own.s.push(i); sfx.coin(); } else sfx.ui(); SAVE.shirt = i; save(); shop(); msg(''); }; sh.append(b); });
    const hh = $('#shHat'); hh.textContent = '';
    HATS.forEach(([n, cost], i) => { const own = SAVE.own.h.includes(i), b = el('button', 'b sm ' + (SAVE.hat === i ? '' : 'alt')); b.append(el('span', '', n), el('small', '', own ? (SAVE.hat === i ? 'Wearing' : 'Owned') : '₹' + cost)); b.onclick = () => { if (!own) { if (SAVE.cash < cost) { msg('Not enough rupees for the ' + n.toLowerCase() + '.'); sfx.fail(); return; } SAVE.cash -= cost; SAVE.own.h.push(i); sfx.coin(); } else sfx.ui(); SAVE.hat = i; save(); shop(); msg(''); }; hh.append(b); });
    const uu = $('#shUp'); uu.textContent = '';
    const item = (n, sub, cost, ok, fn) => { const b = el('button', 'b sm alt'); b.append(el('span', '', n), el('small', '', sub)); b.disabled = !ok; b.onclick = () => { if (SAVE.cash < cost) { msg('Not enough rupees.'); sfx.fail(); return; } SAVE.cash -= cost; fn(); sfx.coin(); save(); shop(); msg(''); }; uu.append(b); };
    const uc = [250, 500, 900][SAVE.up]; item('Engine tune ' + (SAVE.up < 3 ? SAVE.up + 1 : 'MAX'), SAVE.up < 3 ? '₹' + uc + ' · every ride goes faster' : 'Babloo can do no more', uc || 0, SAVE.up < 3, () => { SAVE.up++; });
    item('Phatakha × 5', '₹50 · you have ' + SAVE.crk, 50, SAVE.crk < 30, () => { SAVE.crk += 5; });
    item('Samosa × 3', '₹25 · you have ' + SAVE.snack, 25, SAVE.snack < 7, () => { SAVE.snack = Math.min(9, SAVE.snack + 3); });
  }

  /* ---------- menu buttons ---------- */
  $('#bStory').onclick = () => { sfx.ui(); startSolo('story'); };
  $('#bRoam').onclick = () => { sfx.ui(); startSolo('roam'); };
  $('#bHow').onclick = () => { sfx.ui(); show('how'); };
  $('#bSet').onclick = () => { sfx.ui(); settings($('#setBody')); show('set'); };
  $('#bShop').onclick = () => { sfx.ui(); shop(); $('#shMsg').textContent = ''; show('shop'); };
  $('#bOnline').onclick = () => { sfx.ui(); openOnline(); };
  $('#rotX').onclick = () => { $('#rot').style.display = 'none'; SAVE.hints.rot = 1; save(); };

  /* ---------- two phones ---------- */
  const MDNOTE = { 1: 'Wander the same Lal Bangla together. Constables, cows and golden samosas included. No jobs.', 2: 'Eight gold gates through the lanes on scooters. First through the last one wins.', 3: 'One is the chor, one the sipahi. The chor gets a head start; then you swap. Longest time free wins.', 4: 'Three minutes in autos. Most passengers delivered wins.' };
  const N_ = D.Online({
    app: 'kanpur-kalesh-v1', proto: 2, game: 'Kanpur Kalesh', invite: 'Come and run around Lal Bangla with me!',
    makeStart: () => ({ md: A.onMode }),
    onPeer(side) { $('#onReady').hidden = false; $('#onReady').disabled = false; $('#onPick').hidden = false; document.querySelectorAll('#onModes .chip').forEach(c => { c.disabled = side !== 0; }); $('#pickNote').textContent = side === 0 ? 'Pick the game' : 'Your friend picks the game'; pickMode(A.onMode, false); if (side === 0) N_.send({ t: 'md', md: A.onMode }); lobby(); },
    onMsg(m) { if (m && m.t === 'md' && N_.side === 1 && [1, 2, 3, 4].includes(m.md)) pickMode(m.md, false); if (m && m.t === 'ready' && A.scr === 'game' && !$('#over').hidden && !N_.readyMe) { $('#ovWait').textContent = them() + ' wants another go.'; $('#ovWait').hidden = false; } lobby(); },
    onGone(t) { if (A.mode === 'online') { A.mode = ''; demo(); } show('online'); N_.screen(); $('#onReady').hidden = true; $('#onPick').hidden = true; N_.status(t, 1); },
    onStart(m) {
      const md = [1, 2, 3, 4].includes(m.md) ? m.md : 1;
      A.S = G.newGame({ seed: m.seed, mode: md, crk: 3 }); A.mode = 'online'; A.kind = 'online'; A.me = N_.side; resetRun(); show('game'); $('#over').hidden = true; MV.setTod(SAVE.tod); hudMode(); Mu.play(md === 1 ? 'town' : 'job');
      toast(md === 3 ? (A.S.vs.it === A.me ? 'You are the sipahi. Count to five!' : 'You are the chor. Run!') : md === 2 ? 'Follow the gold beams!' : md === 4 ? 'Find the waving passengers!' : 'Lal Bangla, together', 2600);
      return { state: A.S, step: G.step, onEvents: onEv };
    }
  });
  const them = () => (N_.them && N_.them.name) || 'Your friend';
  function lobby() { if (A.scr === 'online' && N_.peer) N_.status(N_.readyMe ? 'Waiting for ' + them() + ' to be ready…' : 'Connected to ' + them() + '. Tap “I\'m ready” to start.'); }
  function pickMode(md, tell) { A.onMode = md; document.querySelectorAll('#onModes .chip').forEach(c => c.classList.toggle('on', +c.dataset.md === md)); $('#mdNote').textContent = MDNOTE[md]; if (tell && N_.side === 0 && N_.peer) N_.send({ t: 'md', md }); }
  document.querySelectorAll('#onModes .chip').forEach(c => c.onclick = () => { if (N_.side !== 0) return; sfx.ui(); pickMode(+c.dataset.md, true); });
  $('#onReady').onclick = () => { sfx.ui(); $('#onReady').disabled = true; if (N_.side === 0) N_.send({ t: 'md', md: A.onMode }); N_.ready(); lobby(); };
  $('#onBack').onclick = () => { sfx.ui(); N_.leave(); N_.screen(); $('#onReady').hidden = true; $('#onPick').hidden = true; show('title'); };
  $('#nameIn').addEventListener('change', () => { D.prof.name = D.cleanName($('#nameIn').value); $('#nameIn').value = D.prof.name; if (D.saveProf) D.saveProf(); N_.sendMe(); });
  function openOnline() { $('#nameIn').value = D.prof.name || ''; show('online'); N_.screen(); pickMode(A.onMode, false); }
  function versusOver(r) {
    const me = A.me, won = r === 3 ? null : r === 1 + me, S = A.S, vs = S.vs; $('#ovT').textContent = won == null ? 'A draw!' : won ? 'You win!' : them() + ' wins';
    $('#ovP').textContent = vs.k === 2 ? 'Gates: you ' + S.p[me].cp + ', ' + them() + ' ' + S.p[1 - me].cp + '.' : vs.k === 3 ? 'Time free: you ' + Math.floor(vs.sv[me] / 60) + ' s, ' + them() + ' ' + Math.floor(vs.sv[1 - me] / 60) + ' s.' : 'Fares: you ' + S.p[me].fn + ', ' + them() + ' ' + S.p[1 - me].fn + '.';
    let rec = null; try { rec = N_.them ? REC.friend(N_.them.id, N_.them.name, won === null ? undefined : won) : null; } catch (e) {} $('#ovRec').textContent = rec && rec.w != null ? 'Against ' + them() + ': ' + rec.w + ' won, ' + rec.l + ' lost.' : '';
    N_.ended = true; $('#ovWait').hidden = true; $('#ovAgain').disabled = false; setTimeout(() => { if (A.mode === 'online') $('#over').hidden = false; }, 1200); if (won) sfx.win(); else sfx.fail();
  }
  $('#ovAgain').onclick = () => { sfx.ui(); $('#ovAgain').disabled = true; $('#ovWait').textContent = 'Waiting for ' + them() + '…'; $('#ovWait').hidden = false; N_.ready(); };
  $('#ovMenu').onclick = () => { sfx.ui(); toTitle(); };

  /* ---------- the loop ---------- */
  function tick() {
    A.tick++; const S = A.S; if (!S || V.build) return;
    if (A.scr !== 'game') { if (A.mode === '' && !A.edit) G.step(S, [0, 0]); return; }
    if (A.mode === 'online') { if (N_.eng) { const s = N_.tick(buildInput()); if (s) A.S = s; } else return; }
    else if (!A.paused && !A.hold) {
      const slow = S.p[0].sm; if (slow) { if (A.sc === 0) { G.step(S, [buildInput(), 0]); onEv(S.ev); } A.sc = (A.sc + 1) % 3; } else { A.sc = 0; G.step(S, [buildInput(), 0]); onEv(S.ev); }
    } else return;
    const p = A.S.p[A.me];
    if (!(A.tick % 12)) {
      if (A.mode === 'solo' && !A.hold && !A.paused && !A.S.m.k && p.st === 0) { let near = 0; for (const m of markers()) { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < 5500) near = m.k; if (d < 30000 && SAVE.hints.walk) hint('job', 'Walk into the spinning marker to hear about a job.'); } if (near && near !== A.skip && (p.v < 0 || Math.hypot(A.S.v[p.v].vx, A.S.v[p.v].vy) < 3 * G.V1)) { A.dwell = (A.dwell | 0) + 1; if (A.dwell >= 4 && performance.now() > (A.noOffer || 0) && $('#coach').hidden) { A.dwell = 0; hintDone('job'); offer(near); } } else { A.dwell = 0; if (!near) A.skip = 0; } }
      if (p.v < 0 && !SAVE.hints.ride && SAVE.hints.walk) for (const v of A.S.v) if (v.k >= 0 && Math.hypot(v.x - p.x, v.y - p.y) < 6000) { hint('ride', touch ? 'Stand next to anything with wheels and a gold Get in button appears. Yes, even if someone is on it.' : 'Stand next to anything with wheels and press E. Yes, even if someone is on it.'); break; }
      if (A.hintK === 'walk' && Math.hypot(p.x - mid(G.map.spawn % N), p.y - mid((G.map.spawn / N) | 0)) > 9000) hintDone('walk');
      const tg = jobTarget(); A.route = tg && tg.t != null ? routeTo(tg.t) : A.way >= 0 ? routeTo(A.way) : null; if (A.way >= 0 && G.map.near[G.tidx(p.x, p.y)] === A.way && !tg) { A.way = -1; A.route = null; }
      const L = G.level(p.heat), z = G.map.zn[G.tidx(p.x, p.y)], Z = G.Z, want = L >= 2 ? 'chase' : (A.S.m.k && !A.S.m.res) || A.S.mode >= 2 ? 'job' : z === Z.bazaar || z === Z.chowk || z === Z.mela || z === Z.dhaba ? 'bazaar' : z === Z.park || z === Z.ghat || z === Z.wedding || z === Z.river ? 'calm' : z === Z.colony ? 'old' : 'town';
      if (want !== A.musWant) { A.musWant = want; A.musT = A.tick; } else if (A.tick - A.musT > 90) Mu.play(want);
    }
    if (A.tick >= A.nextBark && A.mode === 'solo') { A.nextBark = A.tick + 700 + Math.floor(Math.random() * 900); let near = false; for (const q of A.S.q) if (q.k === 0 && q.st === 0 && Math.hypot(q.x - p.x, q.y - p.y) < 9000) near = true; if (near && performance.now() > A.barkT) { const b = BARKS[Math.floor(Math.random() * BARKS.length)]; bark(b[0], b[1]); } }
    if (!(A.tick % 300)) keep();
  }
  let lastNow = 0;
  function render(now, alpha) {
    if (typeof now !== 'number') now = performance.now(); if (typeof alpha !== 'number') alpha = 1;
    const dt = Math.min(0.1, (now - lastNow) / 1000) || 0.016; lastNow = now;
    const S = A.S; if (!S || V.build || !V.M) { if (V.ren) V.ren.render(V.scene, V.cam); return; }
    const game = A.scr === 'game', frozen = game && A.mode !== 'online' && (A.paused || A.hold);
    let al = frozen ? 1 : alpha; if (game && A.mode === 'solo' && S.p[0].sm && !frozen) al = (((A.sc + 2) % 3) + alpha) / 3;
    const o = { me: A.me, al, dt: frozen ? 0.0001 : dt, looks: A.mode === 'online' ? (A.me === 0 ? [myLook(), PAL] : [PAL, myLook()]) : [myLook(), PAL], follow: true, dragging: A.drag };
    if (game) {
      const tg = jobTarget(); o.target = tg; if (tg && tg.pass) o.pass = tg; o.marks = markers(); o.route = A.route; if (A.mode === 'online') { o.names = []; o.names[1 - A.me] = them(); }
      if (!o.target && A.way >= 0) o.target = { x: mid(A.way % N), y: mid((A.way / N) | 0), c: 0x12d5e5, r: 0.7 };
    } else { A.cine += dt * 0.06; V.yaw = A.cine; V.pitch = 0.62; const c = G.map.poi.dhaba; o.cine = { x: (c % N) * 10 + 5, y: ((c / N) | 0) * 10 + 5, d: 34 }; }
    MV.frame(S, o);
    if (game) {
      if (!(A.tick % 3)) hud(); if (!(A.tick % 2)) drawMini();
      const p = S.p[A.me]; if (p.v >= 0 && !frozen) { const v = S.v[p.v]; engine(1, Math.hypot(v.vx, v.vy) / G.V1, v.k); } else engine(0);
      if (A.resT && now > A.resT && A.mode === 'solo') { A.resT = 0; if (S.m.res) result(A.resE); }
    }
    if (A.toastT && now > A.toastT) { A.toastT = 0; $('#toast').classList.remove('on'); } if (A.barkT && now > A.barkT) { A.barkT = 0; $('#bark').classList.remove('on'); } if (A.hintT && now > A.hintT) { A.hintT = 0; if (A.hintK) hintDone(A.hintK); }
    A.fpsN++; if (now - A.fpsT > 2000) { A.fps = A.fpsN * 1000 / (now - A.fpsT); A.fpsT = now; A.fpsN = 0; if (SAVE.set.gfx === 'auto' && game && !frozen && document.visibilityState === 'visible') { if (A.fps < 27) { if (++A.low >= 2 && V.q !== 'low') { MV.setQuality(V.q === 'high' ? 'med' : 'low'); A.low = 0; } } else A.low = 0; } }
  }
  addEventListener('resize', () => MV.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && A.scr === 'game' && A.mode === 'solo' && $('#pause').hidden && !A.hold) pause('map'); if (document.hidden) keep(); });
  addEventListener('pagehide', keep);

  /* ---------- start-up ---------- */
  async function boot() {
    applyLayout(); const bar = $('#bar i'); bar.style.width = '8%';
    try { await Promise.race([Promise.all([document.fonts.load('400 40px Shrikhand'), document.fonts.load('800 30px "Baloo 2"', 'पान'), document.fonts.load('900 16px Nunito')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
    MV.init($('#cv')); MV.setQuality(SAVE.set.gfx === 'auto' ? (touch ? 'med' : 'high') : SAVE.set.gfx); MV.setTod(SAVE.tod);
    if (SAVE.set.steer === 'tilt') { const ok = await tiltOn(true).catch(() => false); if (!ok) SAVE.set.steer = 'stick'; }
    const M = G.useMap(G.town()); MV.setMap(M); paintMap(M);
    D.loop(tick, render);
    const go = () => { let p = 0; for (let k = 0; k < 2 && p < 1; k++) p = MV.buildStep(); bar.style.width = Math.round(8 + p * 92) + '%'; if (p < 1) requestAnimationFrame(go); else { demo(); show('title'); if (touch && innerHeight > innerWidth && !SAVE.hints.rot) $('#rot').style.display = 'block'; const r = N_.fromLink(); if (r) { openOnline(); N_.join(r, false); } } };
    requestAnimationFrame(go);
  }
  window.__mm = { A, I, G, MV, V, SAVE, N: N_, save, startSolo, offer, whereIs, job: id => { G.startJob(A.S, id); onEv(A.S.ev); }, state: () => A.S, info: () => ({ fps: A.fps, q: V.q, calls: V.ren.info.render.calls, tris: V.ren.info.render.triangles, chunks: V.chunks.length, scr: A.scr, mode: A.mode }) };
  boot();
})();
