// Triple Up: the rules (pure: no page, no clock; the server runs the same code).
// One board for both players, `n` by `n` numbered tiles (`b`: a string of n * n characters, a tile's value its
// character's code less 48, row by row from the top). A move is one tap, a cell's number: that tile goes up by one.
// Then the board settles (`tupResolve`, the one function the server, the page and the computer all use): every group of
// three or more tiles of one value that touch up, down, left or right combines into ONE tile a value higher (it stays
// where the tapped tile is if that is in the group, else at the group's lowest, then leftmost, tile), the tiles above
// fall, new tiles drop in at the top (1 to `high`, drawn with the move's rng: the server's online), and again while
// any group is left: a chain. A point for every tile that combined, the chain's too, for the tapper.
// A turn is `taps` taps (`run`: { by, left } while taps are left; the turn held to the square, `again`; out of time it
// ends there, 'end'). The first to `target` points takes the square at once.
// Equal turns (`even`): on, a player who reaches the target having had a turn more than the other (`turns`) does not
// take the square yet (`final`: { by, pts }, note `reached`, the turn over): the other player has one turn to answer.
// Past the leader's total takes it (`passed`), tied at its end is a draw (`tie`), short leaves it to the leader
// (`held`, with `winner`); an answer never made is taken by the leader's next tap there (`unanswered`).
// `last` is enough to play the move again exactly: the board as it was (`was`), the cell, and for each step of the chain
// its groups (`m`: [where the new tile stands, the value that combined, the group's cells]) and the new tiles that came
// in (`g`: column by column from the left, each column's from the top); the falls follow from those (`tupFrames`).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

export const TUP = { bump: 170, join: 240, fall: 220, gap: 50, hold: 300, steps: 30, cap: 40, settle: 12 };
export const TUP_DEF = { size: 5, high: 7, target: 50, taps: 3, even: 'on' };
export const tupCfg = mini => { const t = Object.assign({}, TUP_DEF, tune(mini)); return { target: Math.max(1, t.target | 0), taps: Math.max(1, Math.min(9, t.taps | 0)), even: t.even === 'on', high: Math.max(2, Math.min(9, (mini && mini.high) || t.high | 0)) }; };
export const tupArr = b => Array.from(String(b || ''), ch => ch.charCodeAt(0) - 48);
export const tupStr = g => g.map(v => String.fromCharCode(48 + v)).join('');
export const tupLeft = mini => (mini.run ? mini.run.left : tupCfg(mini).taps);

// Every group of three or more touching tiles of one value (0, a tile not known yet, never groups): [[cells…]…].
export function tupGroups(g, n) {
  const seen = new Uint8Array(n * n), out = [];
  for (let i = 0; i < n * n; i++) {
    if (seen[i] || g[i] <= 0) continue;
    const v = g[i], grp = [i]; seen[i] = 1;
    for (let k = 0; k < grp.length; k++) {
      const c = grp[k], x = c % n;
      for (const d of [c - n, c + n, x > 0 ? c - 1 : -1, x < n - 1 ? c + 1 : -1]) if (d >= 0 && d < n * n && !seen[d] && g[d] === v) { seen[d] = 1; grp.push(d); }
    }
    if (grp.length >= 3) out.push(grp.sort((a, b) => a - b));
  }
  return out;
}
const anchorOf = (grp, n, at) => (grp.includes(at) ? at : grp.reduce((best, c) => { const rb = Math.floor(best / n), rc = Math.floor(c / n); return rc > rb || (rc === rb && c % n < best % n) ? c : best; }, grp[0]));
// One step on g (changed in place): the groups combine, the tiles fall, the top fills (rng null: with 0, not known).
// Returns { m, g: the new tiles, pts } or null with no group; `at`: the tapped cell, followed as it falls ({ at }).
function step(g, n, high, at, rng) {
  const groups = tupGroups(g, n);
  if (!groups.length) return null;
  const m = [], gone = new Uint8Array(n * n); let pts = 0;
  for (const grp of groups) {
    const a = anchorOf(grp, n, at), v = g[a];
    m.push([a, v, grp]); pts += grp.length;
    for (const c of grp) if (c !== a) gone[c] = 1;
    g[a] = Math.min(TUP.cap, v + 1);
  }
  const fresh = []; let to = at;
  for (let x = 0; x < n; x++) {
    const keep = [];
    for (let y = 0; y < n; y++) { const c = y * n + x; if (!gone[c]) keep.push([g[c], c]); }
    const k = n - keep.length;
    for (let y = 0; y < n; y++) {
      const c = y * n + x;
      if (y < k) { const v = rng ? 1 + randInt(rng, high) : 0; g[c] = v; fresh.push(v); }
      else { g[c] = keep[y - k][0]; if (keep[y - k][1] === at) to = c; }
    }
  }
  return { m, g: fresh, pts, at: to };
}
// A tap on cell c, settled: { g, steps: [{ m, g }], pts }. No rng: the new tiles are 0 (the computer's look ahead).
export function tupResolve(g0, n, high, c, rng) {
  const g = g0.slice(), steps = []; let pts = 0, at = c;
  g[c] = Math.min(TUP.cap, g[c] + 1);
  for (let i = 0; i < TUP.steps; i++) {
    const s = step(g, n, high, at, rng);
    if (!s) break;
    steps.push({ m: s.m, g: s.g }); pts += s.pts; at = s.at;
  }
  return { g, steps, pts };
}
// The move again from `last`: [{ g: the board before the step, m, after: the board after it, gone: the cells that went }…],
// the first g the board with the tapped tile already up by one.
export function tupFrames(l, n) {
  const g = tupArr(l.was), out = [];
  g[l.c] = Math.min(TUP.cap, g[l.c] + 1);
  const start = g.slice();
  for (const s of l.steps || []) {
    const before = g.slice(), gone = new Uint8Array(n * n), fresh = tupArr(s.g); let f = 0;
    for (const [a, v, grp] of s.m) { for (const c of grp) if (c !== a) gone[c] = 1; g[a] = Math.min(TUP.cap, v + 1); }
    const fallen = new Array(n * n).fill(0);   // (rows each cell of the new board fell: the view's)
    for (let x = 0; x < n; x++) {
      const keep = [];
      for (let y = 0; y < n; y++) { const c = y * n + x; if (!gone[c]) keep.push([g[c], y]); }
      const k = n - keep.length;
      for (let y = 0; y < n; y++) { const c = y * n + x; if (y < k) { g[c] = fresh[f++]; fallen[c] = k; } else { g[c] = keep[y - k][0]; fallen[c] = y - keep[y - k][1]; } }
    }
    out.push({ g: before, m: s.m, gone: Array.from(gone), after: g.slice(), fallen });
  }
  return { start, steps: out, end: g };
}
// A fresh board with no group ready.
export function tupDeal(n, high, rng) {
  const g = new Array(n * n).fill(0);
  for (let i = 0; i < n * n; i++) {
    for (let t = 0; t < 40; t++) { g[i] = 1 + randInt(rng, high); if (!tupGroups(g, n).length) break; }
    if (tupGroups(g, n).length) g[i] = ((i % n) + 2 * Math.floor(i / n)) % 3 + 1;
  }
  if (tupGroups(g, n).length) for (let i = 0; i < n * n; i++) g[i] = ((i % n) + 2 * Math.floor(i / n)) % 3 + 1;
  return g;
}

// The opening board: a fresh deal's easy groups are played out for nobody first (`TUP.settle` times the tap that
// combines most), so the first turn finds a board like any later one (a fresh deal gave the first to move 60% even
// with equal turns).
export function tupOpen(n, high, rng) {
  let g = tupDeal(n, high, rng);
  for (let i = 0; i < TUP.settle; i++) {
    let best = -1, pts = 0;
    for (let c = 0; c < n * n; c++) { const r = tupResolve(g, n, high, c, null); if (r.pts > pts) { pts = r.pts; best = c; } }
    if (best < 0) break;
    g = tupResolve(g, n, high, best, rng).g;
  }
  return g;
}

export function create(type, rng) {
  const t = Object.assign({}, TUP_DEF, tuneLive(type)), n = Math.max(4, Math.min(6, t.size | 0)), high = Math.max(3, Math.min(7, t.high | 0));
  return { type, v: 1, n, high, b: tupStr(tupOpen(n, high, needRng(rng))), pts: { X: 0, O: 0 }, turns: { X: 0, O: 0 }, run: null, final: null, last: null };
}
export function apply(mini, p, m, rng, idx) {
  const n = mini.n, g = tupArr(mini.b), o = p === 'X' ? 'O' : 'X', c = tupCfg(mini), fin = mini.final, mine = mini.run && mini.run.by === p;
  if (m === 'end') {                                              // a turn out of time part way: it ends where it stands
    if (!mine) return { ok: false, reason: 'bad' };
    mini.run = null;
    if (fin && fin.by !== p) return mini.pts[p] === fin.pts ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: o, note: 'held' };
    return { ok: true, outcome: 'continue', note: 'end' };
  }
  if (!Number.isInteger(m) || m < 0 || m >= n * n) return { ok: false, reason: 'bad' };
  if (g[m] >= TUP.cap) return { ok: false, reason: 'max' };
  const res = tupResolve(g, n, mini.high, m, needRng(rng)), from = mini.pts[p], to = from + res.pts;
  const left = (mine ? mini.run.left : c.taps) - 1;
  if (!mine) mini.turns[p] = (mini.turns[p] || 0) + 1;
  mini.last = { by: p, c: m, was: mini.b, steps: res.steps.map(s => ({ m: s.m, g: tupStr(s.g) })), n: res.pts, from, to, left, of: c.taps };
  mini.b = tupStr(res.g); mini.pts[p] = to; mini.run = left > 0 ? { by: p, left } : null;
  const note = res.steps.length > 1 ? 'chain' : res.steps.length ? 'join' : 'tap';
  if (fin && fin.by === p) { mini.run = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
  if (fin) {
    if (to > fin.pts) { mini.run = null; return { ok: true, outcome: 'win', note: 'passed' }; }
    if (left > 0) return { ok: true, outcome: 'continue', note, again: true };
    return to === fin.pts ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: o, note: 'held' };
  }
  if (to >= c.target) {
    mini.run = null;
    if (c.even && (mini.turns[p] || 0) > (mini.turns[o] || 0)) { mini.final = { by: p, pts: to }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'won' };
  }
  return left > 0 ? { ok: true, outcome: 'continue', note, again: true } : { ok: true, outcome: 'continue', note };
}
export function timeoutClose(mini, p) { return mini.run && mini.run.by === p ? 'end' : null; }
export function publicView(mini) { return { type: mini.type, v: mini.v, n: mini.n, high: mini.high, b: mini.b, pts: { X: mini.pts.X, O: mini.pts.O }, turns: { X: (mini.turns && mini.turns.X) || 0, O: (mini.turns && mini.turns.O) || 0 }, run: mini.run ? { by: mini.run.by, left: mini.run.left } : null, final: mini.final ? { by: mini.final.by, pts: mini.final.pts } : null, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null }; }
export function randomMove(mini, p, rng, from, empties) { const g = tupArr(mini.b), all = g.map((v, i) => (v < TUP.cap ? i : -1)).filter(i => i >= 0); return all.length ? from(all) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (m !== 'end' && mini.last) flash.tup = JSON.parse(JSON.stringify(mini.last)); }
// The move's moments (ms from the move): the tapped tile's bump, then each step's joining (`join`), fall (`fall`) and
// landing (`land`); the end.
export function tupTimes(l) {
  const k = l && l.steps ? l.steps.length : 0, per = TUP.join + TUP.fall + TUP.gap;
  const steps = Array.from({ length: k }, (_, i) => { const join = TUP.bump + i * per; return { join, fall: join + TUP.join, land: join + TUP.join + TUP.fall }; });
  return { steps, end: TUP.bump + k * per };
}
export function flashMs(f, winLen, won) { return f.tup ? tupTimes(f.tup).end + TUP.hold + (won ? 500 : 0) : 0; }
