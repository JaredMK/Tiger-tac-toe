// Bunch Pop (December 2026, Jared's idea): one shared board of colored blocks. A move is a tap on a block: it and every
// block of its color joined to it up, down, left or right (its bunch) pop, a point a block; the blocks above fall and new
// ones drop in at the top (the move's rng: the server's online). A turn is `moves` taps (the admin's "Moves per turn");
// first to `target` takes the square. Pure: every draw from the rng passed in.
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// The move's timings (ms, base figures): the bunch's burst, the fall, a fresh board's wipe, the hold after.
export const BUNCH = { pop: 260, fall: 300, wipe: 560, hold: 420, tries: 40, cap: 5 };
export const BUNCH_DEF = { size: 8, colors: 5, minGroup: 2, target: 35, moves: 2, even: 'on', aiEasy: 72, aiNormal: 93, aiHard: 60 };
export const BUNCH_KINDS = 6;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v) || lo));
export const bunchCfg = mini => {
  const t = Object.assign({}, BUNCH_DEF, tune(mini));
  return { target: clamp(t.target, 5, 200), moves: clamp(t.moves, 1, 5), min: clamp(t.minGroup, 2, 3), even: t.even === 'on',
    aiEasy: +t.aiEasy, aiNormal: +t.aiNormal, aiHard: +t.aiHard };
};
export const bunchArr = b => Array.from(String(b || ''), ch => ch.charCodeAt(0) - 48);
export const bunchStr = g => g.join('');

// The bunch a cell belongs to: the cells of its color joined to it by their sides, the cell first.
export function bunchOf(g, n, k) {
  const col = g[k]; if (col == null || col < 0) return [];
  const seen = new Uint8Array(n * n), out = [k]; seen[k] = 1;
  for (let i = 0; i < out.length; i++) {
    const c = out[i], r = (c / n) | 0, q = c % n;
    const nb = [r > 0 ? c - n : -1, r < n - 1 ? c + n : -1, q > 0 ? c - 1 : -1, q < n - 1 ? c + 1 : -1];
    for (const j of nb) if (j >= 0 && !seen[j] && g[j] === col) { seen[j] = 1; out.push(j); }
  }
  return out;
}
// Every bunch of `min` blocks or more, each once: [{ k: its first cell, cells }], biggest first.
export function bunchAll(g, n, min = 2) {
  const seen = new Uint8Array(n * n), out = [];
  for (let k = 0; k < n * n; k++) {
    if (seen[k] || g[k] < 0) continue;
    const cells = bunchOf(g, n, k); for (const c of cells) seen[c] = 1;
    if (cells.length >= min) out.push({ k, cells });
  }
  return out.sort((a, b) => b.cells.length - a.cells.length || a.k - b.k);
}
// The board after a bunch pops: what is left falls, the new blocks (`draw()` each, null: unknown, -1) fill each column
// from its top. → { g: the board after, fresh: the new blocks' kinds, column by column, each from the top }
export function bunchDrop(g, n, cells, draw) {
  const gone = new Uint8Array(n * n); for (const c of cells) gone[c] = 1;
  const out = g.slice(), fresh = [];
  for (let c = 0; c < n; c++) {
    let w = n - 1;
    for (let r = n - 1; r >= 0; r--) if (!gone[r * n + c]) { out[w * n + c] = g[r * n + c]; w--; }
    for (let r = 0; r <= w; r++) { const v = draw ? draw() : -1; out[r * n + c] = v; fresh.push(v); }
  }
  return { g: out, fresh };
}
// A board to start from: no bunch bigger than BUNCH.cap where it can be had (a big one would be the first mover's gift),
// and always a bunch to pop. Ends under any rng.
export function bunchDeal(n, kinds, min, rng) {
  let best = null, bestMax = Infinity;
  for (let i = 0; i < BUNCH.tries; i++) {
    const g = Array.from({ length: n * n }, () => randInt(rng, kinds));
    const all = bunchAll(g, n, min); if (!all.length) continue;
    const mx = all[0].cells.length;
    if (mx < bestMax) { best = g; bestMax = mx; }
    if (mx <= BUNCH.cap) break;
  }
  if (best) return best;
  // nothing drawn had a bunch: stripes two rows deep, so every block has one
  return Array.from({ length: n * n }, (_, k) => (((k / n) | 0) >> 1) % kinds);
}

export function create(type, rng) {
  rng = needRng(rng);
  const t = Object.assign({}, BUNCH_DEF, tuneLive(type));
  const n = clamp(t.size, 6, 10), kinds = clamp(t.colors, 3, BUNCH_KINDS), min = clamp(t.minGroup, 2, 3);
  return { type: 'bunch', v: 1, n, kinds, b: bunchStr(bunchDeal(n, kinds, min, rng)), pts: { X: 0, O: 0 }, turns: { X: 0, O: 0 }, run: null, final: null, last: null };
}

const other = p => (p === 'X' ? 'O' : 'X');
// The answer's end (equal turns): the leader's total stands unless passed; level is a draw.
function answerEnd(mini, p) {
  const fin = mini.final, o = other(p);
  mini.run = null;
  return mini.pts[p] === fin.pts ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: o, note: 'held' };
}

export function apply(mini, p, m, rng) {
  const c = bunchCfg(mini), o = other(p), fin = mini.final;
  const mine = !!(mini.run && mini.run.by === p);
  if (m === 'end') {
    if (!mine) return { ok: false, reason: 'norun' };
    if (fin && fin.by !== p) return answerEnd(mini, p);
    mini.run = null;
    return { ok: true, outcome: 'continue', note: 'end' };
  }
  if (!Number.isInteger(m) || m < 0 || m >= mini.n * mini.n) return { ok: false, reason: 'bad' };
  // the leader back here before any answer: the square is theirs
  if (fin && fin.by === p && !mine) { mini.final = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
  const n = mini.n, g = bunchArr(mini.b), cells = bunchOf(g, n, m);
  if (cells.length < c.min) return { ok: false, reason: 'small' };
  rng = needRng(rng);
  if (!mine) { mini.turns[p] = (mini.turns[p] || 0) + 1; }
  const left = (mine ? mini.run.left : c.moves) - 1;
  const d = bunchDrop(g, n, cells, () => randInt(rng, mini.kinds));
  let after = d.g, sh = null;
  if (!bunchAll(after, n, c.min).length) { after = bunchDeal(n, mini.kinds, c.min, rng); sh = bunchStr(after); }
  const from = mini.pts[p], to = from + cells.length;
  mini.pts[p] = to;
  mini.last = { by: p, c: m, k: g[m], was: mini.b, x: cells.slice().sort((a, b) => a - b), g: bunchStr(d.fresh), n: cells.length, from, to, left };
  if (sh) mini.last.sh = sh;
  mini.b = bunchStr(after);
  mini.run = left > 0 ? { by: p, left } : null;
  if (fin && fin.by !== p) {                                  // an answering turn
    if (to > fin.pts) { mini.run = null; mini.final = null; return { ok: true, outcome: 'win', note: 'passed' }; }
    if (left > 0) return { ok: true, outcome: 'continue', note: 'pop', again: true };
    return answerEnd(mini, p);
  }
  if (to >= c.target) {
    if (c.even && (mini.turns[p] || 0) > (mini.turns[o] || 0)) {   // a turn more played: the other player gets theirs
      mini.final = { by: p, pts: to };
      return left > 0 ? { ok: true, outcome: 'continue', note: 'reached', again: true } : { ok: true, outcome: 'continue', note: 'reached' };
    }
    mini.run = null;
    return { ok: true, outcome: 'win', note: 'won' };
  }
  return left > 0 ? { ok: true, outcome: 'continue', note: 'pop', again: true } : { ok: true, outcome: 'continue', note: 'pop' };
}

// Out of time with taps still to make: the turn ends as it stands.
export function timeoutClose(mini, p) { return mini.run && mini.run.by === p ? 'end' : null; }
export function publicView(mini) {
  return { type: 'bunch', v: mini.v, n: mini.n, kinds: mini.kinds, b: mini.b, pts: { X: mini.pts.X, O: mini.pts.O },
    turns: { X: (mini.turns && mini.turns.X) || 0, O: (mini.turns && mini.turns.O) || 0 },
    run: mini.run ? { by: mini.run.by, left: mini.run.left } : null, final: mini.final ? { by: mini.final.by, pts: mini.final.pts } : null,
    last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
}
export function randomMove(mini, p, rng, from) {
  if (mini.final && mini.final.by === p && !(mini.run && mini.run.by === p)) return 0;
  const all = bunchAll(bunchArr(mini.b), mini.n, bunchCfg(mini).min); if (!all.length) return null;
  return from(all).k;
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (m !== 'end' && mini.last) flash.bun = JSON.parse(JSON.stringify(mini.last)); }

// A move as the view plays it: the board after the fall (before any fresh deal) and how many rows each of its blocks
// dropped (`d`; a new block: the gap its column had).
export function bunchFrames(l, n) {
  const g = bunchArr(l.was), gone = new Uint8Array(n * n); for (const c of l.x) gone[c] = 1;
  const fresh = bunchArr(l.g), after = g.slice(), d = new Array(n * n).fill(0), isNew = new Array(n * n).fill(false);
  let f = 0;
  for (let c = 0; c < n; c++) {
    let w = n - 1;
    for (let r = n - 1; r >= 0; r--) if (!gone[r * n + c]) { after[w * n + c] = g[r * n + c]; d[w * n + c] = w - r; w--; }
    const gap = w + 1;
    for (let r = 0; r <= w; r++) { after[r * n + c] = fresh[f++]; d[r * n + c] = gap; isNew[r * n + c] = true; }
  }
  return { before: g, after, d, isNew };
}
// The move's moments (ms from the move): the burst, the landing, a fresh board's wipe (null without one), the end.
export function bunchTimes(l) {
  const land = BUNCH.pop + BUNCH.fall, sh = l && l.sh ? land : null;
  return { pop: 0, fall: BUNCH.pop, land, sh, end: land + (sh != null ? BUNCH.wipe : 0) };
}
export function flashMs(f, winLen, won) { return f.bun ? bunchTimes(f.bun).end + BUNCH.hold + (won ? 400 : 0) : 0; }
