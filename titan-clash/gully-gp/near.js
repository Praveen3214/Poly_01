/* Gully Grand Prix: "Race near me". Turns the roads around the player into a course.
   1. locate()      asks the phone where it is (rounded to about 100 m before anything leaves the phone)
   2. fetchArea()   asks the public OpenStreetMap "Overpass" servers for the main roads and big named places nearby
   3. buildRoute()  walks the road network and picks about 2.2 km of it
   4. toCourse()    turns that into the small whole-number "course spec" that sim.js races on
   Map data © OpenStreetMap contributors (ODbL). Nothing here is sent anywhere except the rounded location, to the map server. */
(function () {
  'use strict';
  const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const NP = 280, PIECE = 8, TARGET = NP * PIECE, MINLEN = 600, RAD = 0.00123;
  const BLK = [14, 50, 10, 36, 36, 26, 14, 42, 34, 18];        // pieces of each stretch, as in sim.js
  const CAP = [0, 46, 40, 44, 60, 40, 30, 46, 30, 0];          // sharpest bend allowed in each stretch
  const CLS = { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 1, living_street: 0, service: 0 };
  /* kinds of place shown on banners: [kind number, importance] */
  const KIND = { other: 0, mall: 1, hospital: 2, school: 3, college: 4, station: 5, park: 6, society: 7, worship: 8, cinema: 9, market: 10, hotel: 11, fuel: 12, office: 13, locality: 14, stadium: 15 };
  const IMP = [1, 10, 9, 5, 8, 10, 6, 6, 6, 7, 7, 4, 3, 3, 7, 8];

  /* ---------- names ---------- */
  function cleanName(s) {
    if (typeof s !== 'string') return '';
    s = s.normalize ? s.normalize('NFC') : s;
    s = s.replace(/[^\p{L}\p{M}\p{N} .,\-()\/]/gu, ' ').replace(/\s+/g, ' ').trim();
    const cp = Array.from(s); if (cp.length > 28) { s = cp.slice(0, 28).join('').replace(/[\s.,\-(\/]+$/u, '').trim(); }
    while (s && /^\p{M}/u.test(s)) s = s.slice(1);
    return /[\p{L}\p{N}]/u.test(s) ? s : '';
  }
  const latinOrDeva = s => !/[^\u0000-\u024f\u0900-\u097f\u2000-\u206f]/.test(s);
  function tagName(t) { let n = t.name; if (n && !latinOrDeva(n) && t['name:en']) n = t['name:en']; return cleanName(n || t['name:en'] || ''); }

  /* ---------- reading the map data ---------- */
  function validData(d) { return !!d && typeof d === 'object' && Array.isArray(d.elements); }
  const num = v => typeof v === 'number' && isFinite(v);
  function parse(data, origin) {
    const k = Math.cos(origin.lat * Math.PI / 180) * 111320, P = (lat, lon) => [(lon - origin.lon) * k, (lat - origin.lat) * 110540];
    const roads = [], places = [], seen = new Set();
    for (const e of data.elements) {
      if (!e || typeof e !== 'object') continue;
      const t = e.tags && typeof e.tags === 'object' ? e.tags : {};
      if (e.type === 'way' && typeof t.highway === 'string' && Array.isArray(e.geometry)) {
        const base = t.highway.replace(/_link$/, ''); if (!(base in CLS)) continue;
        if (t.area === 'yes' || t.access === 'private' || t.access === 'no') continue;
        const pts = []; for (const g of e.geometry) if (g && num(g.lat) && num(g.lon) && Math.abs(g.lat) <= 90 && Math.abs(g.lon) <= 180) pts.push({ key: g.lat.toFixed(6) + ',' + g.lon.toFixed(6), p: P(g.lat, g.lon) });
        if (pts.length >= 2) roads.push({ pts, cls: CLS[base], name: tagName(t), ref: cleanName(t.ref || '') });
        continue;
      }
      const name = tagName(t); if (!name) continue;
      let lat, lon;
      if (num(e.lat) && num(e.lon)) { lat = e.lat; lon = e.lon; }
      else if (e.center && num(e.center.lat) && num(e.center.lon)) { lat = e.center.lat; lon = e.center.lon; }
      else if (Array.isArray(e.geometry) && e.geometry.length) { let a = 0, b = 0, n = 0; for (const g of e.geometry) if (g && num(g.lat) && num(g.lon)) { a += g.lat; b += g.lon; n++; } if (!n) continue; lat = a / n; lon = b / n; }
      else if (e.bounds && num(e.bounds.minlat)) { lat = (e.bounds.minlat + e.bounds.maxlat) / 2; lon = (e.bounds.minlon + e.bounds.maxlon) / 2; }
      else continue;
      if (!num(lat) || !num(lon)) continue;
      let kind = -1; const a = t.amenity, sh = t.shop, le = t.leisure, to = t.tourism, lu = t.landuse;
      if (sh === 'mall' || sh === 'department_store') kind = KIND.mall; else if (sh === 'supermarket') kind = KIND.market;
      else if (a === 'hospital') kind = KIND.hospital; else if (a === 'school') kind = KIND.school; else if (a === 'college' || a === 'university') kind = KIND.college;
      else if (t.railway === 'station' || t.railway === 'halt' || a === 'bus_station' || t.public_transport === 'station') kind = KIND.station;
      else if (le === 'park' || le === 'garden') kind = KIND.park; else if (le === 'stadium' || le === 'sports_centre' || to === 'attraction' || to === 'museum') kind = KIND.stadium;
      else if (a === 'place_of_worship') kind = KIND.worship; else if (a === 'cinema') kind = KIND.cinema; else if (a === 'marketplace') kind = KIND.market;
      else if (to === 'hotel') kind = KIND.hotel; else if (a === 'fuel') kind = KIND.fuel; else if (a === 'police' || a === 'bank' || a === 'townhall') kind = KIND.office;
      else if (typeof t.place === 'string') kind = KIND.locality;
      else if (lu === 'residential' || lu === 'commercial' || lu === 'retail') kind = KIND.society;
      if (kind < 0) continue;
      const key = name.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
      const p = P(lat, lon); places.push({ x: p[0], y: p[1], kind, imp: IMP[kind], name, place: typeof t.place === 'string' ? t.place : '' });
    }
    let locality = '', best = 1e9;
    for (const q of places) if (q.kind === KIND.locality) { const w = { neighbourhood: 0, quarter: 0, suburb: 200, village: 300, locality: 300, town: 1500, city: 4000 }[q.place]; if (w === undefined) continue; const d = Math.hypot(q.x, q.y) + w; if (d < best) { best = d; locality = q.name; } }
    return { roads, places, locality };
  }

  /* ---------- choosing a route ---------- */
  function rng(seed) { let s = (seed | 0) || 0x2545f491; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s |= 0; return (s >>> 0) / 4294967296; }; }
  function graph(roads) {
    const id = new Map(), N = [], adj = [];
    const node = q => { let i = id.get(q.key); if (i === undefined) { i = N.length; id.set(q.key, i); N.push(q.p); adj.push([]); } return i; };
    let eid = 0;
    for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
      const a = node(r.pts[i - 1]), b = node(r.pts[i]); if (a === b) continue;
      const len = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); if (!(len > 0.2)) continue;
      const e = { id: eid++, a, b, len, cls: r.cls, name: r.name || r.ref };
      adj[a].push(e); adj[b].push(e);
    }
    return { N, adj };
  }
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  /* one walk from node `from`: returns the list of [node, edge taken to get there] */
  function walk(G, from, heading, want, rnd, usedE, usedN) {
    const out = []; let cur = from, h = heading, len = 0, sinceTurn = 120;
    while (len < want) {
      let tot = 0; const opts = [];
      for (const e of G.adj[cur]) {
        if (usedE.has(e.id)) continue; const o = e.a === cur ? e.b : e.a; if (usedN.has(o)) continue;
        const eh = Math.atan2(G.N[o][0] - G.N[cur][0], G.N[o][1] - G.N[cur][1]), turn = h === null ? 0 : Math.abs(wrap(eh - h));
        let w = Math.pow(e.cls + 1, 1.5);
        if (turn > 2.6) w *= 0.02; else if (turn > 0.45) w *= sinceTurn > 180 ? (turn < 2.1 ? 1.7 : 0.5) : 0.25;
        w *= 0.35 + rnd(); opts.push([e, o, eh, turn, w]); tot += w;
      }
      if (!opts.length) break;
      let q = rnd() * tot, pick = opts[opts.length - 1]; for (const op of opts) { if (q < op[4]) { pick = op; break; } q -= op[4]; }
      const [e, o, eh, turn] = pick;
      usedE.add(e.id); usedN.add(o); out.push([o, e]); len += e.len; sinceTurn = turn > 0.45 ? 0 : sinceTurn + e.len; h = eh; cur = o;
    }
    return { steps: out, len };
  }
  /* a route as evenly spaced samples: p (metres), cls, name. ds is the real metres between samples */
  function sample(G, nodes, edges, useLen) {
    const total = edges.reduce((s, e) => s + e.len, 0), L = Math.min(total, useLen), ds = L / NP, S = [];
    let ei = 0, acc = 0;
    for (let i = 0; i <= NP; i++) {
      const d = Math.min(L - 1e-6, i * ds);
      while (ei < edges.length - 1 && acc + edges[ei].len < d) { acc += edges[ei].len; ei++; }
      const e = edges[ei], a = G.N[nodes[ei]], b = G.N[nodes[ei + 1]], f = Math.max(0, Math.min(1, (d - acc) / e.len));
      S.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], cls: e.cls, name: e.name });
    }
    return { S, ds, L, total };
  }
  function turnsOf(S, ds) {
    const w = Math.max(1, Math.round(40 / ds)); let n = 0, last = -99; const at = [];
    const hd = i => Math.atan2(S[i + 1].p[0] - S[i].p[0], S[i + 1].p[1] - S[i].p[1]);
    for (let i = w; i < S.length - 1 - w; i++) { const t = Math.abs(wrap(hd(Math.min(S.length - 2, i + w)) - hd(i - w))); if (t > 0.6 && i - last > 2 * w) { n++; last = i; at.push(i); } }
    return { n, at };
  }
  /* data: Overpass JSON. origin {lat, lon}. Returns { ok, why, quality, S (samples), ds, len, turns, names, locality, places } */
  function buildRoute(data, origin, seed) {
    if (!validData(data) || !origin || !num(origin.lat) || !num(origin.lon)) return { ok: false, why: 'bad-data' };
    const M = parse(data, origin), G = graph(M.roads);
    if (G.N.length < 2) return { ok: false, why: 'no-roads', places: M.places, locality: M.locality };
    // where to start: the nearest point on a proper road, or failing that any road
    const starts = []; for (let i = 0; i < G.N.length; i++) { if (!G.adj[i].length) continue; const top = G.adj[i].reduce((m, e) => Math.max(m, e.cls), 0); starts.push([Math.hypot(G.N[i][0], G.N[i][1]) + (top >= 2 ? 0 : 500), i]); }
    starts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cand = starts.slice(0, Math.min(starts.length, 40));
    let best = null;
    for (let k = 0; k < 90; k++) {
      const rnd = rng(Math.imul((seed | 0) + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)); for (let i = 0; i < 4; i++) rnd();
      const st = cand[Math.min(cand.length - 1, Math.floor(rnd() * rnd() * cand.length))], from = st[1];
      const usedE = new Set(), usedN = new Set([from]);
      const A = walk(G, from, null, TARGET + 40, rnd, usedE, usedN);
      let nodes = [from].concat(A.steps.map(s => s[0])), edges = A.steps.map(s => s[1]), len = A.len;
      if (len < TARGET && edges.length) {   // ran out of road: grow the other end too
        const n0 = G.N[nodes[0]], n1 = G.N[nodes[1]], h = Math.atan2(n0[0] - n1[0], n0[1] - n1[1]);
        const B = walk(G, from, h, TARGET + 40 - len, rnd, usedE, usedN);
        nodes = B.steps.map(s => s[0]).reverse().concat(nodes); edges = B.steps.map(s => s[1]).reverse().concat(edges); len += B.len;
      }
      if (len < MINLEN || !edges.length) continue;
      const R = sample(G, nodes, edges, TARGET), T = turnsOf(R.S, R.ds);
      const cls = R.S.reduce((s, q) => s + q.cls, 0) / R.S.length, names = new Set(R.S.map(q => q.name).filter(Boolean));
      const far = Math.hypot(R.S[0].p[0], R.S[0].p[1]);
      const score = Math.min(len, TARGET) / TARGET * 100 + cls * 6 + Math.min(T.n, 6) * 5 - Math.max(0, T.n - 9) * 6 + Math.min(names.size, 5) * 3 - far / 60;
      if (!best || score > best.score + 1e-9) best = { score, R, T, len, cls, names: Array.from(names) };
    }
    if (!best) return { ok: false, why: 'few-roads', places: M.places, locality: M.locality };
    const quality = best.len >= TARGET ? (best.cls >= 1.5 ? 2 : 1) : 0;
    return { ok: true, why: '', quality, S: best.R.S, ds: best.R.ds, len: Math.round(best.R.L), scale: PIECE / best.R.ds, turns: best.T.n, turnAt: best.T.at, names: best.names, cls: best.cls, places: M.places, locality: M.locality };
  }

  /* ---------- route -> course spec ---------- */
  const PERMS = (() => { const out = [], go = (a, r) => { if (!r.length) out.push(a); for (let i = 0; i < r.length; i++) go(a.concat(r[i]), r.slice(0, i).concat(r.slice(i + 1))); }; go([], [1, 2, 3, 4, 5, 7]); return out; })();
  function spans(o) { const sp = [[0, 0, BLK[0]]]; let i = BLK[0]; for (const z of o) { sp.push([z, i, i + BLK[z]]); i += BLK[z]; if (z === 5) { sp.push([6, i, i + BLK[6]]); i += BLK[6]; } } sp.push([8, i, i + BLK[8]]); i += BLK[8]; sp.push([9, i, i + BLK[9]]); return sp; }
  function toCourse(route, opts) {
    opts = opts || {};
    if (!route || !route.ok || !Array.isArray(route.S) || route.S.length !== NP + 1) return null;
    const S = route.S, hd = [], dl = [];
    for (let i = 0; i < NP; i++) hd.push(Math.atan2(S[i + 1].p[0] - S[i].p[0], S[i + 1].p[1] - S[i].p[1]));
    for (let i = 0; i < NP; i++) dl.push(i ? wrap(hd[i] - hd[i - 1]) : 0);
    // prefix sums for scoring stretches
    const pc = [0], pt = [0]; for (let i = 0; i < NP; i++) { pc.push(pc[i] + S[i].cls); pt.push(pt[i] + Math.abs(dl[i])); }
    const avgC = (a, b) => (pc[b] - pc[a]) / (b - a), bend = (a, b) => (pt[b] - pt[a]) / (b - a);
    const junction = i => { for (let j = Math.max(1, i - 3); j < Math.min(NP, i + 4); j++) if (S[j].name !== S[j - 1].name || Math.abs(dl[j]) > 0.25) return true; return false; };
    let bo = PERMS[0], bs = -1e9;
    for (const o of PERMS) {
      let sc = 0;
      for (const [z, a, b] of spans(o)) {
        if (z === 4) sc += (4 - avgC(a, b)) * 3 + bend(a, b) * 60;
        else if (z === 5) sc += avgC(a, b + BLK[6]) * 3 - bend(a, b + BLK[6]) * 80;
        else if (z === 3) sc += avgC(a, b) * 2 - bend(a, b) * 50;
        else if (z === 2) sc += junction(a + 5) ? 8 : 0;
      }
      if (sc > bs + 1e-9) { bs = sc; bo = o; }
    }
    const sp = spans(bo), zoneOf = new Array(NP); for (const [z, a, b] of sp) for (let i = a; i < b; i++) zoneOf[i] = z;
    // bends: follow the real heading, but no sharper than the stretch allows; what cannot be turned yet is carried on
    const cv = []; let err = 0;
    for (let i = 0; i < NP; i++) { err += dl[i]; const cap = CAP[zoneOf[i]]; let c = Math.round(err * 0.45 / RAD); c = c > cap ? cap : c < -cap ? -cap : c; cv.push(c); err -= c * RAD; if (err > 2.4) err = 2.4; if (err < -2.4) err = -2.4; }
    // names of the stretches
    const fallback = c => c >= 4 ? 'Main Road' : c >= 2 ? 'Link Road' : 'Gali';
    const zn = new Array(10).fill('');
    for (const [z, a, b] of sp) {
      const cnt = new Map(); for (let i = a; i < b; i++) { const n = S[i].name; if (n) cnt.set(n, (cnt.get(n) || 0) + 1); }
      let nm = '', mx = 0; for (const [n, c] of cnt) if (c > mx) { mx = c; nm = n; }
      zn[z] = cleanName(nm) || fallback(avgC(a, b));
    }
    zn[9] = 'Finish';
    // places for banners: near the route, the bigger the better, spread out
    const cand = [];
    for (const q of route.places || []) {
      let bd = 1e9, bi = 0; for (let i = 0; i <= NP; i += 2) { const d = Math.hypot(q.x - S[i].p[0], q.y - S[i].p[1]); if (d < bd) { bd = d; bi = i; } }
      const lim = q.kind === KIND.locality ? 900 : 380; if (bd > lim) continue;
      const j = Math.min(NP - 1, bi), cross = Math.sin(hd[j]) * (q.y - S[j].p[1]) - Math.cos(hd[j]) * (q.x - S[j].p[0]);
      cand.push({ d: Math.max(70, Math.min(2040, bi * PIECE)), side: cross < 0 ? 1 : 0, kind: q.kind, name: q.name, sc: q.imp - bd / 90 });
    }
    cand.sort((a, b) => b.sc - a.sc || a.d - b.d || (a.name < b.name ? -1 : 1));
    const pl = []; for (const c of cand) { if (pl.length >= 10) break; if (pl.some(p => Math.abs(p[0] - c.d) < 130)) continue; pl.push([c.d, c.side, c.kind, c.name]); }
    pl.sort((a, b) => a[0] - b[0]);
    // a small picture of the route for the preview, in metres from its start
    const mp = [], x0 = S[0].p[0], y0 = S[0].p[1]; for (let i = 0; i <= NP; i += 5) mp.push(Math.max(-6000, Math.min(6000, Math.round(S[i].p[0] - x0))), Math.max(-6000, Math.min(6000, Math.round(S[i].p[1] - y0))));
    const nm = cleanName(route.locality || '') || cleanName(opts.name || '') || 'Your area';
    return { v: 1, nm, lk: opts.look === 1 || opts.look === 2 ? opts.look : 0, o: bo.slice(), cv, zn, pl, mp };
  }

  /* ---------- the phone's location ---------- */
  function locate(opts) {
    opts = opts || {};
    return new Promise((res, rej) => {
      const fail = kind => rej(Object.assign(new Error(kind), { kind }));
      if (typeof window === 'undefined' || typeof navigator === 'undefined') return fail('unavailable');
      if (window.isSecureContext === false) return fail('insecure');
      if (!navigator.geolocation) return fail('unavailable');
      let done = false; const t = setTimeout(() => { if (!done) { done = true; fail('timeout'); } }, (opts.timeout || 15000) + 1500);
      navigator.geolocation.getCurrentPosition(p => {
        if (done) return; done = true; clearTimeout(t);
        const lat = p && p.coords && p.coords.latitude, lon = p && p.coords && p.coords.longitude;
        if (!num(lat) || !num(lon)) return fail('unavailable');
        res({ lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 });
      }, e => { if (done) return; done = true; clearTimeout(t); fail(e && e.code === 1 ? 'denied' : e && e.code === 3 ? 'timeout' : 'unavailable'); },
      { enableHighAccuracy: false, timeout: opts.timeout || 15000, maximumAge: 600000 });
    });
  }

  /* ---------- asking the map servers ---------- */
  function query(lat, lon, wide) {
    const R = wide ? 3500 : 1800, a = r => `(around:${r},${lat},${lon})`, A = a(R);
    const roads = `way[highway~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"]${A};` + (wide ? `way[highway~"^(unclassified|residential|living_street)$"]${a(1500)};` : '');
    const P = a(Math.min(R, 2600));
    const places = `node[place~"^(suburb|neighbourhood|quarter|village|town|city|locality)$"][name]${a(R + 1500)};`
      + `nwr[name][amenity~"^(hospital|school|college|university|marketplace|place_of_worship|cinema|fuel|police|bank|bus_station|townhall)$"]${P};`
      + `nwr[name][shop~"^(mall|supermarket|department_store)$"]${P};nwr[name][leisure~"^(park|stadium|sports_centre|garden)$"]${P};`
      + `nwr[name][tourism~"^(attraction|hotel|museum)$"]${P};nwr[name][railway~"^(station|halt)$"]${P};nwr[name][landuse~"^(residential|commercial|retail)$"]${P};`;
    return `[out:json][timeout:20];(${roads})->.r;.r out tags geom qt;(${places})->.p;.p out tags center qt;`;
  }
  /* returns { data, host }. Tries each server in turn; an answer that is not the expected JSON counts as a failure. */
  async function fetchArea(lat, lon, opts) {
    opts = opts || {}; const hosts = opts.hosts || HOSTS, per = opts.timeout || 12000, body = 'data=' + encodeURIComponent(query(lat, lon, !!opts.wide));
    let last = 'network';
    for (let i = 0; i < hosts.length; i++) {
      if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { kind: 'aborted' });
      if (opts.onProgress) opts.onProgress({ step: 'fetch', host: i, hosts: hosts.length, wide: !!opts.wide });
      const ac = new AbortController(), onAbort = () => ac.abort(); if (opts.signal) opts.signal.addEventListener('abort', onAbort);
      const timer = setTimeout(() => ac.abort(), per);
      try {
        const r = await fetch(hosts[i], { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal, credentials: 'omit', cache: 'no-store' });
        if (!r.ok) { last = r.status === 429 || r.status === 504 ? 'busy' : 'server'; continue; }
        const text = await r.text(); if (text.length > 12e6) { last = 'too-big'; continue; }
        let d = null; try { d = JSON.parse(text); } catch (e) { d = null; }
        if (!validData(d)) { last = 'server'; continue; }
        return { data: d, host: hosts[i] };
      } catch (e) {
        if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { kind: 'aborted' });
        last = e && e.name === 'AbortError' ? 'slow' : 'network';
      } finally { clearTimeout(timer); if (opts.signal) opts.signal.removeEventListener('abort', onAbort); }
    }
    throw Object.assign(new Error(last), { kind: last });
  }
  /* data already in hand -> { ok, spec, route } */
  function fromData(data, origin, seed, opts) {
    const route = buildRoute(data, origin, seed); if (!route.ok) return { ok: false, why: route.why, route };
    const spec = toCourse(route, opts); if (!spec) return { ok: false, why: 'bad-data', route };
    return { ok: true, why: '', spec, route };
  }
  /* the whole thing after the location is known: fetch, build, and look wider once if the first try is thin.
     resolves { ok, spec, route, data, origin, wide } or { ok:false, why }; rejects only on abort */
  async function plan(origin, seed, opts) {
    opts = opts || {}; let why = 'few-roads', got = null;
    for (const wide of [false, true]) {
      let A; try { A = await fetchArea(origin.lat, origin.lon, Object.assign({}, opts, { wide })); } catch (e) { if (e.kind === 'aborted') throw e; return got || { ok: false, why: e.kind || 'network' }; }
      if (opts.onProgress) opts.onProgress({ step: 'build', wide });
      const R = fromData(A.data, origin, seed, opts);
      if (R.ok) { const out = { ok: true, why: '', spec: R.spec, route: R.route, data: A.data, origin, wide, host: A.host }; if (R.route.quality > 0) return out; got = got || out; if (wide) return out.route.len >= got.route.len ? out : got; }
      else why = R.why;
    }
    return got || { ok: false, why };
  }

  const api = { HOSTS, NP, TARGET, KIND, cleanName, validData, parse, buildRoute, toCourse, fromData, locate, query, fetchArea, plan };
  if (typeof window !== 'undefined') window.GGPNear = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
