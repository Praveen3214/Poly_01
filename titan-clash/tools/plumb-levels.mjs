// Makes plumb-lines/levels.js: the puzzles for Plumb Lines, each with exactly one solution.
// Run: node tools/plumb-levels.mjs   (no packages needed; the same seeds always give the same puzzles)
// How a puzzle is made: a random path visits every square once (a serpentine shuffled with "backbite" moves),
// it is cut into pieces of 3 or more squares, and each piece's two ends become a pair of taps. A solver then
// checks there is no other way to join the pairs and fill the board; if there is, the puzzle is thrown away.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

function rng(seed) { let x = seed | 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
const nbs = n => { const N = []; for (let c = 0; c < n * n; c++) { const x = c % n, y = (c / n) | 0, a = []; if (y > 0) a.push(c - n); if (x < n - 1) a.push(c + 1); if (y < n - 1) a.push(c + n); if (x > 0) a.push(c - 1); N.push(a); } return N; };

// a random path through every square
function hamilton(n, R, NB) {
  let p = []; for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) p.push(y * n + (y % 2 ? n - 1 - i : i));
  const pos = new Int32Array(n * n);
  for (let it = 0; it < n * n * n * 12; it++) {
    if (R() < 0.5) p.reverse();
    const e = p[0], ns = NB[e]; const m = ns[(R() * ns.length) | 0];
    p.forEach((c, i) => { pos[c] = i; }); const i = pos[m]; if (i === 1) continue;
    p = p.slice(0, i).reverse().concat(p.slice(i));
  }
  return p;
}
// cut it into pieces of 3..max squares; a piece never runs alongside itself (that would leave room for a shortcut)
function cut(p, R, lo, hi, maxK, NB) {
  const seg = []; let cur = [], L = lo + ((R() * (hi - lo + 1)) | 0);
  const touches = c => { for (let i = 0; i < cur.length - 1; i++) if (NB[c].includes(cur[i])) return true; return false; };
  for (const c of p) {
    if (cur.length && (cur.length >= L || touches(c))) { if (cur.length < lo) return null; seg.push(cur); cur = []; L = lo + ((R() * (hi - lo + 1)) | 0); }
    cur.push(c);
  }
  if (cur.length < lo) { const last = seg[seg.length - 1]; if (!last) return null; for (const c of cur) { const tmp = cur; cur = last; if (touches(c)) { cur = tmp; return null; } cur = tmp; last.push(c); } }
  else seg.push(cur);
  return seg.length > maxK ? null : seg;
}

// counts solutions (stops at 2, or gives up past a node limit)
function solve(n, ep, NB, limit) {
  const K = ep.length, N = n * n, own = new Int8Array(N).fill(-1), head = ep.map(e => e[0]), tgt = ep.map(e => e[1]), done = new Uint8Array(K);
  ep.forEach((e, k) => { own[e[0]] = k; own[e[1]] = k; });
  let found = 0, nodes = 0, filled = 2 * K;
  const reg = new Int16Array(N), Q = new Int16Array(N);
  function ok() {
    // every empty square needs two ways in; every colour still needs a way through; every empty patch must belong to someone
    const hd = new Int8Array(N).fill(-1); for (let k = 0; k < K; k++) if (!done[k]) { hd[head[k]] = k; }
    for (let c = 0; c < N; c++) if (own[c] < 0) {
      let w = 0; for (const d of NB[c]) { if (own[d] < 0) w++; else { const k = own[d]; if (!done[k] && (head[k] === d || tgt[k] === d)) w++; } }
      if (w < 2) return false;
    }
    reg.fill(-1); let R = 0;
    for (let c = 0; c < N; c++) if (own[c] < 0 && reg[c] < 0) { let qh = 0, qt = 0; Q[qt++] = c; reg[c] = R; while (qh < qt) { const a = Q[qh++]; for (const d of NB[a]) if (own[d] < 0 && reg[d] < 0) { reg[d] = R; Q[qt++] = d; } } R++; }
    const served = new Uint8Array(R);
    for (let k = 0; k < K; k++) if (!done[k]) {
      const h = head[k], t = tgt[k]; let link = NB[h].includes(t);
      const rh = new Set(), rt = new Set(); for (const d of NB[h]) if (own[d] < 0) rh.add(reg[d]); for (const d of NB[t]) if (own[d] < 0) rt.add(reg[d]);
      for (const r of rh) if (rt.has(r)) { link = true; served[r] = 1; }
      if (!link) return false;
    }
    for (let r = 0; r < R; r++) if (!served[r]) return false;
    return true;
  }
  function moves(k) { const h = head[k], t = tgt[k], m = []; for (const d of NB[h]) if (own[d] < 0 || d === t) m.push(d); return m; }
  function go() {
    if (found >= 2 || nodes > limit) return; nodes++;
    let best = -1, bm = null;
    for (let k = 0; k < K; k++) if (!done[k]) { const m = moves(k); if (!m.length) return; if (!bm || m.length < bm.length) { best = k; bm = m; if (m.length === 1) break; } }
    if (best < 0) { if (filled === N) found++; return; }
    const k = best, h = head[k];
    for (const m of bm) {
      if (m === tgt[k]) { done[k] = 1; if (ok()) go(); done[k] = 0; }
      else { own[m] = k; head[k] = m; filled++; if (ok()) go(); own[m] = -1; head[k] = h; filled--; }
      if (found >= 2 || nodes > limit) return;
    }
  }
  if (ok()) go();
  return { found: nodes > limit ? -1 : found, nodes };
}

const LET = 'abcdefghijklmnopqrstuvwxyz';
function make(n, seed, maxK) {
  const NB = nbs(n);
  for (let tries = 0; tries < 4000; tries++) {
    const R = rng(seed * 7919 + tries * 104729 + n);
    const p = hamilton(n, R, NB);
    const hi = 2 * n;
    const seg = cut(p, R, 3, hi, maxK, NB); if (!seg) continue;
    // pairs whose taps sit side by side make dull puzzles
    if (seg.some(s => NB[s[0]].includes(s[s.length - 1]))) continue;
    const ep = seg.map(s => [s[0], s[s.length - 1]]);
    const r = solve(n, ep, NB, 60000);
    if (r.found !== 1) continue;
    const g = new Array(n * n); seg.forEach((s, k) => s.forEach((c, i) => { g[c] = i === 0 || i === s.length - 1 ? LET[k].toUpperCase() : LET[k]; }));
    return { s: g.join(''), k: seg.length, nodes: r.nodes };
  }
  throw new Error('no puzzle for ' + n + ' ' + seed);
}

const PACKS = [[5, 25], [6, 25], [7, 25], [8, 25], [9, 25]], RACE = [[6, 30], [7, 30], [8, 30]], MAXK = { 5: 5, 6: 7, 7: 8, 8: 10, 9: 11 };
const out = { packs: [], race: {} };
const t0 = Date.now();
for (const [n, cnt] of PACKS) {
  const list = []; for (let i = 0; i < cnt; i++) list.push(make(n, 1000 * n + i, MAXK[n]));
  list.sort((a, b) => a.nodes - b.nodes);   // easier first, by how hard the solver had to look
  out.packs.push({ n, levels: list.map(l => l.s) });
  console.log(n + 'x' + n, 'colours', list.map(l => l.k).join(','), ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
for (const [n, cnt] of RACE) { const list = []; for (let i = 0; i < cnt; i++) list.push(make(n, 50000 + 1000 * n + i, MAXK[n]).s); out.race[n] = list; console.log('race', n, ((Date.now() - t0) / 1000).toFixed(1) + 's'); }
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'plumb-lines');
writeFileSync(join(dir, 'levels.js'), '/* Plumb Lines puzzles, made by tools/plumb-levels.mjs. Each string is the solved board row by row:\n   a letter is a colour, capitals are the two taps of that colour. Every puzzle has exactly one solution. */\n' +
  'window.PL_LEVELS = ' + JSON.stringify(out) + ';\n');
console.log('done', ((Date.now() - t0) / 1000).toFixed(1) + 's');
