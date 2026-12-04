// Color Wars: the rules (pure: no page, no clock; the server runs the same code).
// One shared field of `n` by `n` cells. A cell is empty or holds a circle of one player's with 1 or more dots
// (`own[k]` 'X' | 'O' | null, `dots[k]`). A move is a tap on one of the mover's own circles: one more dot. A circle
// that reaches the burst count (`th`, 4) bursts: it empties, and each of its neighbours up, down, left and right (the
// ones on the field: a dot sent off the edge is gone) takes one dot and becomes the mover's, an empty one a new circle
// of 1. Neighbours that reach the burst count burst in turn, wave by wave: every circle at the count bursts in the same
// wave (they all empty first, then all their dots land, so the order within a wave changes nothing). The chain stops
// as soon as the other player has no circle left, and the mover takes the square; with the count at 4 it always comes
// to rest (dots only ever leave the field), and whatever the count it is cut after `CW.maxWaves` waves, any circle
// still over being held one under the count. The square is also the mover's once the chain has come to rest with
// `goal` circles or more in their colour (9 of the 25 by default; 0: only by taking every circle, which runs 25 to 60
// turns each: tests/sim/colorwars.sim.js). Each player starts with `start` circles of `sdots` dots, X's at seeded
// cells and O's at the same cells turned half way round the field (never touching, the two sides three steps apart
// where the field has the room): the same start for both, so nothing but the first move sets them apart. Nothing
// hidden, nothing by chance after the deal.
import { tuneLive } from '../../core/tune.js';

// A move's moments, ms from the move (view.js and the stylesheet's [colorwars] block mirror them): the dot pops in
// (`pop`), then a wave of bursts every `wave` (the dots fly to the neighbours over it), a hold on the settled field.
export const CW = { pop: 200, wave: 180, hold: 320, win: 400, maxWaves: 60 };
const other = p => (p === 'X' ? 'O' : 'X');
export const cwCount = (own, p) => own.reduce((s, v) => s + (v === p ? 1 : 0), 0);
export const cwDots = (own, dots, p) => own.reduce((s, v, k) => s + (v === p ? dots[k] : 0), 0);
export function cwNbrs(n, k) { const r = Math.floor(k / n), c = k % n, out = []; if (r > 0) out.push(k - n); if (c < n - 1) out.push(k + 1); if (r < n - 1) out.push(k + n); if (c > 0) out.push(k - 1); return out; }
export const cwMoves = (own, p) => { const out = []; for (let k = 0; k < own.length; k++) if (own[k] === p) out.push(k); return out; };
// A move played on copies: the field after it and its waves ([{ b: the cells that burst, got: the cells their dots
// landed on }, with `keep` the field after each too]), `won` when the other player was left with no circle or the
// mover holds `goal` circles at rest. Null where k is not one of p's circles.
export function cwPlay(own, dots, n, th, p, k, goal, keep) {
  if (!Number.isInteger(k) || k < 0 || k >= own.length || own[k] !== p) return null;
  const o = own.slice(), d = dots.slice(), q = other(p), waves = [];
  d[k]++;
  let won = false;
  for (let w = 0; w < CW.maxWaves; w++) {
    const b = []; for (let i = 0; i < d.length; i++) if (o[i] && d[i] >= th) b.push(i);
    if (!b.length) break;
    for (const i of b) { o[i] = null; d[i] = 0; }
    const got = [];
    for (const i of b) for (const j of cwNbrs(n, i)) { if (!got.includes(j)) got.push(j); o[j] = p; d[j]++; }
    waves.push(keep ? { b, got, own: o.slice(), dots: d.slice() } : { b, got });
    if (!o.includes(q)) { won = true; break; }
  }
  for (let i = 0; i < d.length; i++) if (o[i] && d[i] >= th) d[i] = th - 1;   // (cut short, or the square won mid-chain: a circle still over stands one under the count)
  if (!won && goal > 0 && cwCount(o, p) >= goal) won = true;
  return { own: o, dots: d, waves, won };
}
// The start: X's cells drawn from the seeded rng, O's the same turned half way round; no two circles on one cell or
// side by side, and the two sides at least `CW_APART` steps apart (no capture on the very first burst).
export const CW_APART = 3;
export function cwStart(n, start, rng) {
  const N = n * n, mirror = k => N - 1 - k, r = k => Math.floor(k / n), c = k => k % n;
  for (let t = 0; t < 600; t++) {
    const xs = [], strict = t < 300;                                 // (a start the field has no room for with every rule: the circles only kept off each other's cells)
    if (2 * start > N - (N % 2)) break;
    while (xs.length < start) { const k = Math.floor(rng() * N); if (!xs.includes(k)) xs.push(k); }
    const os = xs.map(mirror), all = xs.concat(os);
    if (new Set(all).size !== all.length) continue;
    if (strict && xs.some(k => cwNbrs(n, k).some(j => all.includes(j)))) continue;
    if (strict && xs.some(k => os.some(m => Math.abs(r(k) - r(m)) + Math.abs(c(k) - c(m)) < CW_APART))) continue;
    return { X: xs, O: os };
  }
  return { X: [0], O: [N - 1] };
}
export function create(type, rng) {
  const T = tuneLive(type), n = [4, 5, 6].includes(Number(T.size)) ? Number(T.size) : 5, th = [3, 4, 5].includes(Number(T.burst)) ? Number(T.burst) : 4;
  const start = Math.max(1, Math.min(4, Math.round(Number(T.start)) || 1)), sdots = Math.max(1, Math.min(th - 1, Math.round(Number(T.sdots)) || 1));
  const g = Math.round(Number(T.goal)) || 0, goal = g > 0 ? Math.max(start + 2, Math.min(n * n, g)) : 0;   // (never a count the start already holds, or one tap from it)
  const own = Array(n * n).fill(null), dots = Array(n * n).fill(0), at = cwStart(n, start, rng);
  for (const p of ['X', 'O']) for (const k of at[p]) { own[k] = p; dots[k] = sdots; }
  return { type, v: 1, n, th, goal, own, dots, last: null };
}
export function apply(mini, p, m, rng, idx) {
  const r = cwPlay(mini.own, mini.dots, mini.n, mini.th, p, m, mini.goal);
  if (!r) return { ok: false, reason: 'bad' };
  const cnt = o => ({ X: cwCount(o, 'X'), O: cwCount(o, 'O') });
  mini.last = { by: p, at: m, n: mini.n, th: mini.th, goal: mini.goal, pre: { own: mini.own.map(v => v || '.').join(''), dots: mini.dots.join('') }, w: r.waves.length, from: cnt(mini.own), to: cnt(r.own) };
  mini.own = r.own; mini.dots = r.dots;
  return r.won ? { ok: true, outcome: 'win', note: r.own.includes(other(p)) ? 'goal' : 'all' } : { ok: true, outcome: 'continue', note: r.waves.length ? 'burst' : 'dot' };
}
export function timeoutClose(mini, p) { return null; }          // (a move is one tap: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const mv = cwMoves(mini.own, p); return mv.length ? from(mv) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.cw = JSON.parse(JSON.stringify(mini.last)); }
// The field a move began from (its flash's `pre`), and the move played on it again, wave by wave, for the view and the
// sounds (the flash carries the field's size, burst count and goal, so it stands alone): the move's own arithmetic.
export const cwPre = l => ({ own: l.pre.own.split('').map(ch => (ch === '.' ? null : ch)), dots: l.pre.dots.split('').map(Number) });
export const cwReplay = l => { const pre = cwPre(l); return Object.assign(cwPlay(pre.own, pre.dots, l.n, l.th, l.by, l.at, l.goal, true), { pre }); };
export const cwMs = l => CW.pop + (l && l.w ? l.w : 0) * CW.wave;   // a move, played: the dot in, the last wave landed
export function flashMs(f, winLen, won) { return cwMs(f.cw) + CW.hold + (won ? CW.win : 0); }
