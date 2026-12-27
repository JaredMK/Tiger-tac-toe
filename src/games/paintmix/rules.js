// Paint Mix: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own score and their own targets: a color to match for each of their rounds (`paintTarget`: a recipe
// drawn from the square's public seed, the player and their round's number, so every phone and the server have the same
// one; both players' round n has the same shape of recipe (as many paints, in the same amounts: as hard), never the same
// color: the second would copy the first). A move is a recipe, `{ r, y, b, k, w }`: squirts of red, yellow, blue, black
// and white, 1 to `squirts` in all. The paints mix as paints do (`paintMix`: each paint's absorption over its scattering,
// channel by channel, averaged by amount and strength, then back to a color: Kubelka and Munk's sum; only + - * / and
// the square root, so every phone and the server get the very same whole numbers): red and yellow make orange, yellow
// and blue green, red and blue purple, all three brown; white tints, black shades. How near the mix is to the target
// (`paintMatch`: a weighted color distance as a match of 0 to 100%) picks the band and its points (95% and up: 3, 85%:
// 2, 70%: 1; a perfect 100%: 5, `perfect`, `last.perf`); first to the target score (12) wins. A target is always a mix that can be made, so 100% is always there.
// Equal turns (`even`, on by default: every mix adds about the same, so without it the first to mix takes 64% of the
// squares): a player who reaches the target having mixed once more than the other (`mini.final`: their points, uncapped,
// and that last mix's match) does not take the square yet: the other player has one mix to answer. Reaching the target
// too, the one with more points takes it ('passed' or 'held'); level on points, the nearer of the two last mixes; level
// on both, a draw (the square resets). An answer never made (the leader moves there again first) leaves it the leader's.
// Mixes per turn (`moves`, 1 by default, the admin's): a turn holds that many (`go` whose turn is under way, `left` its
// mixes left), each with a target of its own and its points added. Equal turns are then whole turns (`turns` begun): the
// leader plays theirs out, and the other player's whole turn is the answer (won at once if it passes the leader).
// Nothing is hidden and nothing drawn by chance: the server works the same mix out from the same recipe.
import { makeRng, needRng, randInt } from '../../core/random.js';
import { movesPerTurn, tune } from '../../core/tune.js';

export const PM_KEYS = ['r', 'y', 'b', 'k', 'w'];
// The paints: each one's own color (what a pot shows and a squirt of it alone mixes to) and its strength in a mix (in tenths).
export const PM_PAINT = { r: { name: 'Red', c: [226, 40, 70], s: 10 }, y: { name: 'Yellow', c: [252, 214, 28], s: 16 }, b: { name: 'Blue', c: [44, 84, 208], s: 10 }, k: { name: 'Black', c: [46, 42, 44], s: 6 }, w: { name: 'White', c: [250, 248, 242], s: 25 } };
const ksOf = v => { const R = Math.max(5, v) / 255; return (1 - R) * (1 - R) / (2 * R); };
const KS = {}; for (const k of PM_KEYS) KS[k] = PM_PAINT[k].c.map(ksOf);
// ms: a squirt going in (each), the pause before the swirl, the swirl, the bowl's slide to the target, the match counting up, the result's hold.
export const PMT = { drop: 95, pre: 160, swirl: 760, slide: 380, count: 520, hold: 800 };
export const PM = { per: 3, far: 34, tries: 40, max: 8 };     // distance units a point of match; how far apart the two players' targets must be (match points); tries at it; the most squirts a bowl holds

export function paintCfg(mini) {
  const t = tune(mini), bands = [[t.band1, t.pts1], [t.band2, t.pts2], [t.band3, t.pts3]].sort((x, y) => y[0] - x[0]);
  return { target: t.target, even: t.even !== 'off', squirts: Math.max(3, Math.min(PM.max, t.squirts)), bands, perfect: Math.max(t.ptsPerfect, bands[0][1]), diff: t.diff, preview: t.preview === 'on', see: { easy: t.aiSeeEasy, normal: t.aiSee, hard: t.aiSeeHard } };
}
export function create(type, rng) { return { type, seed: randInt(needRng(rng), 1e9), score: { X: 0, O: 0 }, raw: { X: 0, O: 0 }, n: { X: 0, O: 0 }, turns: { X: 0, O: 0 }, go: null, left: 0, final: null, last: null }; }
// A recipe as its five whole counts, or null (not a recipe: a count missing, negative or not whole, none at all, more than `max`).
export function paintRecipe(m, max) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const out = {}; let sum = 0;
  for (const k of Object.keys(m)) if (!PM_KEYS.includes(k)) return null;
  for (const k of PM_KEYS) { const v = m[k] == null ? 0 : m[k]; if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > PM.max) return null; out[k] = v; sum += v; }
  return sum >= 1 && sum <= max ? out : null;
}
export const paintSum = m => PM_KEYS.reduce((s, k) => s + (m[k] || 0), 0);
// The color a recipe mixes to: [r, g, b], whole numbers 0..255 (an empty bowl: its white enamel).
export function paintMix(m) {
  let tot = 0; const acc = [0, 0, 0];
  for (const k of PM_KEYS) { const n = m[k] || 0; if (!n) continue; const w = n * PM_PAINT[k].s; tot += w; for (let i = 0; i < 3; i++) acc[i] += w * KS[k][i]; }
  if (!tot) return [244, 241, 232];
  return acc.map(a => { const q = a / tot; return Math.max(0, Math.min(255, Math.round(255 * (1 + q - Math.sqrt(q * q + 2 * q))))); });
}
// How far apart two colors look (red, green and blue weighted as the eye weighs them), and that as a match, 0..100 (whole).
export function paintDist(a, b) { const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db); }
export function paintMatch(a, b) { return Math.max(0, 100 - Math.round(paintDist(a, b) / PM.per)); }
// The shapes of recipe a target is drawn from, by difficulty (the amounts, largest first; the paints are drawn per player).
const SHAPES = {
  1: [[1, 1], [2, 1], [3, 1]],
  2: [[2, 1], [3, 1], [3, 2], [1, 1, 1], [2, 1, 1], [2, 2, 1]],
  3: [[3, 2], [2, 1, 1], [2, 2, 1], [3, 1, 1], [3, 2, 1], [1, 1, 1, 1], [2, 1, 1, 1]],
};
function drawRecipe(shape, r) {
  const ks = PM_KEYS.slice(), m = { r: 0, y: 0, b: 0, k: 0, w: 0 };
  for (let i = ks.length - 1; i > 0; i--) { const j = randInt(r, i + 1), t = ks[i]; ks[i] = ks[j]; ks[j] = t; }
  shape.forEach((n, i) => { m[ks[i]] = n; });
  return m;
}
// p's target for their round n (their next one when n is left out): { m: the recipe, c: its color }.
export function paintTarget(mini, p, n) {
  const c = paintCfg(mini), k = n == null ? mini.n[p] : n;
  const pool = (SHAPES[c.diff] || SHAPES[2]).filter(s => s.reduce((a, b) => a + b, 0) <= c.squirts), sr = makeRng(`paintmix:${mini.seed}:s:${k}`);
  const shape = pool[randInt(sr, pool.length)];
  const draw = (q, a) => { const m = drawRecipe(shape, makeRng(`paintmix:${mini.seed}:${q}:${k}:${a}`)); return { m, c: paintMix(m) }; };
  let x = null, o = null;                                          // the pair is drawn together until the two colors are well apart (both anew: neither player's is the one that had to give way)
  for (let a = 0; a < PM.tries; a++) { x = draw('X', a); o = draw('O', a); if (paintMatch(o.c, x.c) <= 100 - PM.far) break; }
  return p === 'X' ? x : o;
}
// What a mix scores against its target: { pct, pts, band (0 the best, -1 none) }.
export function paintScore(c, mix, target) {
  const pct = paintMatch(mix, target), band = c.bands.findIndex(x => pct >= x[0]);
  if (pct === 100) return { pct, pts: c.perfect, band: 0, perf: true };
  return { pct, pts: band < 0 ? 0 : c.bands[band][1], band };
}
// Every recipe a bowl of `max` squirts can hold (the computer's list, the tests').
const ALL = {};
export function paintAll(max) {
  if (ALL[max]) return ALL[max];
  const out = [];
  for (let r = 0; r <= max; r++) for (let y = 0; r + y <= max; y++) for (let b = 0; r + y + b <= max; b++) for (let k = 0; r + y + b + k <= max; k++) for (let w = 0; r + y + b + k + w <= max; w++) if (r + y + b + k + w) out.push({ r, y, b, k, w });
  return (ALL[max] = out);
}
const other = p => (p === 'X' ? 'O' : 'X');
// A player waiting on the other's answer has nothing to mix: their next move there takes the square ('claim').
export const paintWaits = (mini, p) => !!(mini.final && mini.final.by === p);
// The mixes p has left: what remains of a turn under way (`go`, `left`), else a whole turn's (the Mixes per turn setting).
export const paintLeft = (mini, p) => (mini.go === p ? Math.max(1, mini.left || 1) : movesPerTurn(mini));
export function apply(mini, p, m, rng, idx) {
  const c = paintCfg(mini), o = other(p), begun = mini.go === p;
  if (m === 'end') {                                              // a turn run out part way (timeoutClose): it ends with the mixes made
    if (!begun) return { ok: false, reason: 'noturn' };
    mini.go = null; mini.left = 0;
    return settle(mini, p, c) || { ok: true, outcome: 'continue', note: 'end' };
  }
  if (paintWaits(mini, p)) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }   // (the answer was never made: the square is the leader's)
  const rec = paintRecipe(m, c.squirts);
  if (!rec) return { ok: false, reason: 'bad' };
  const t = paintTarget(mini, p), mix = paintMix(rec), s = paintScore(c, mix, t.c), from = mini.score[p], f = mini.final;
  mini.raw[p] += s.pts; mini.score[p] = Math.min(c.target, mini.raw[p]);
  mini.last = { by: p, n: mini.n[p], m: rec, c: mix, t: t.c, pct: s.pct, pts: s.pts, band: s.band, ...(s.perf ? { perf: true } : null), from, to: mini.score[p] };
  const left = paintLeft(mini, p) - 1;
  mini.turns = turnsOf(mini); if (!begun) mini.turns[p]++;
  mini.n[p]++;
  mini.go = left > 0 ? p : null; mini.left = left;
  const won = f ? mini.raw[p] >= c.target && mini.raw[p] > f.raw : mini.raw[p] >= c.target && !(c.even && mini.turns[p] > mini.turns[o]);
  if (won) { mini.go = null; mini.left = 0; if (f) mini.last.ans = 'passed'; return { ok: true, outcome: 'win', note: f ? 'passed' : 'won' }; }   // (nothing left to answer, or the answer is already past the leader: at once, mixes left or not)
  const note = s.pts ? 'mixed' : 'off';
  if (left > 0) return { ok: true, outcome: 'continue', note, again: true };
  return settle(mini, p, c) || { ok: true, outcome: 'continue', note };
}
// p's turn over without the square won in it (`last` is its last mix): an answer level on points goes to the nearer last
// mix, level on both a draw, else it fell short; the target reached with a turn more made waits for the other player's
// whole turn (`final`). null: play goes on.
function settle(mini, p, c) {
  const f = mini.final, l = mini.last, there = mini.raw[p] >= c.target;
  if (f) {
    const d = there ? (mini.raw[p] - f.raw) || (l.pct - f.pct) : -1;
    l.ans = d > 0 ? 'passed' : d < 0 ? 'held' : 'tie';
    return d > 0 ? { ok: true, outcome: 'win', note: 'passed' } : d < 0 ? { ok: true, outcome: 'win', winner: f.by, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
  }
  if (!there) return null;
  mini.final = { by: p, raw: mini.raw[p], pct: l.pct }; l.reached = true;
  return { ok: true, outcome: 'continue', note: 'reached' };
}
// The turns each player has begun (a square dealt before the setting: one mix a turn, so its mixes).
const turnsOf = mini => Object.assign({ X: 0, O: 0 }, mini.turns || mini.n);
// A turn out of time: one part way through (mixes still to make) ends there, its points kept; else nothing (a bowl being filled is this phone's alone).
export function timeoutClose(mini, p) { return mini.go === p ? 'end' : null; }
export function publicView(mini) {
  return { type: 'paintmix', seed: mini.seed, score: { X: mini.score.X, O: mini.score.O }, raw: { X: mini.raw.X, O: mini.raw.O }, n: { X: mini.n.X, O: mini.n.O }, turns: turnsOf(mini), go: mini.go || null, left: mini.left || 0, final: mini.final ? Object.assign({}, mini.final) : null, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
}
export function randomMove(mini, p, rng, from, empties) { if (paintWaits(mini, p)) return 'claim'; const all = paintAll(paintCfg(mini).squirts); return Object.assign({}, all[randInt(needRng(rng), all.length)]); }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.pm = m !== 'end' && mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
// The move's moments (ms): the last squirt in and the swirl begun, the swirl done (the color), the bowl beside the target, the figures in.
export function paintTimes(l) { const mixAt = paintSum(l.m) * PMT.drop + PMT.pre, col = mixAt + PMT.swirl, side = col + PMT.slide; return { mixAt, col, side, say: side + PMT.count }; }
export function flashMs(f, winLen, won) { return (f && f.pm ? paintTimes(f.pm).say : PMT.swirl + PMT.slide + PMT.count) + PMT.hold + (won ? 500 : 0); }
