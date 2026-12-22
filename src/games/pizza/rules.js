// Pizza Chef: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own points and their own pizzas. An attempt is one whole pizza to cut into `slices` (4, 6, 8 or 12)
// even slices, so half as many cuts, every one a straight line through the middle. The chef runs round the pizza at
// `speed` degrees a second with a line showing exactly where he will cut; a tap stops him and he cuts there and then,
// right across to the far side; from there he sets off the other way round (`faster` % quicker after each cut), and so
// on to the last cut. Which way he goes first, where he starts and the toppings are drawn per pizza from the square's
// public seed, the player and the pizza's number (`pzStart`, `pzTopping`). The move is how long each run lasted,
// `{ t: [ms, ...] }`, one a cut (a run nobody stops ends by itself at PZ.leg); fewer than the cuts asked for is a pizza
// left unfinished: no points. The cuts and the slices are worked out from the runs in tenths of a degree (`pzCuts`,
// `pzSlices`), the same on every phone and the server.
// How even: each slice's size against an equal share, averaged (`pzOff`, % off), shown as 100 less that ("94% even").
// Three bands: `b1`, `b2`, `b3` % off for `p1`, `p2`, `p3` points, set for 8 slices and scaled by the number asked for, to whole percents
// (the same slip of the hand is a bigger share of a smaller slice), so any setting is about as hard. First to `goal`
// takes the square. Equal turns (`even`, on by default: every pizza adds about the same): a player who reaches the goal
// having cut one more than the other waits (`mini.final`) for one answering pizza: there too with more points takes it
// ('passed'), fewer leaves it ('held'); level on points, the more even last pizza; level on both, a draw ('tie', the
// square resets); never answered, the leader's next move there takes it ('claim', 'unanswered'). The server takes the
// phone's moments as said (it cannot time a tap), so the game is held out of Find Match (core/games.js FIND_MATCH_HOLD).
import { makeRng, needRng, randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';

export const PZ = { leg: 12000, cut: 440, beat: 420, show: 2200, rep: 8000 };   // ms: the longest run round before he cuts by himself; a cut across; the beat before the slices part; the result on show; the most of someone else's runs a replay takes
export const TOPPINGS = ['cheese', 'pepperoni', 'mushroom', 'veggie', 'basil', 'olive'];
const sum = a => a.reduce((x, y) => x + y, 0), r10 = v => Math.round(v * 10) / 10;
export function pzCfg(mini) {
  const t = tune(mini), n = [4, 6, 8, 12].includes(Number(t.slices)) ? Number(t.slices) : 8;
  const lo = Math.min(t.b1, t.b2, t.b3), hi = Math.max(t.b1, t.b2, t.b3), mid = Math.min(Math.max(t.b2, lo), hi), k = n / 8;
  return { n, cuts: n / 2, speed: t.speed, faster: t.faster, top: t.toppings, goal: t.goal, even: t.even !== 'off', b: [lo, mid, hi].map(v => Math.max(1, Math.round(v * k))), p: [t.p1, t.p2, t.p3], ai: { easy: t.aiErrEasy, normal: t.aiErr, hard: t.aiErrHard } };
}
export function create(type, rng) { return { type, seed: randInt(needRng(rng), 1e9), pts: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }; }
// Where the chef starts on p's pizza n (default: the next), in degrees clockwise from the top, and which way he goes first (1 clockwise, -1 the other).
export function pzStart(mini, p, n) {
  const r = makeRng(`pizza:${mini.seed}:${p}:${n == null ? mini.n[p] : n}`);
  return { a: Math.floor(r() * 360), d: r() < 0.5 ? -1 : 1 };
}
// What is on it: never the same twice running for a player.
export function pzTopping(mini, p, n) {
  const c = pzCfg(mini), k = n == null ? mini.n[p] : n; if (c.top !== 'mixed') return 'cheese';
  const r = makeRng(`pizza-top:${mini.seed}:${p}`), a = TOPPINGS.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a[k % a.length];
}
// The chef's speed on run i (degrees a second), and where he is (tenths of a degree, unwrapped) after ms of a run that set off from a.
export const pzSpeed = (c, i) => c.speed * (1 + i * c.faster / 100);
export const pzAt = (c, i, a, d, ms) => a + (i % 2 ? -d : d) * pzSpeed(c, i) * ms / 100;
// The runs of an attempt: each cut's { from, to } in tenths of a degree (the chef's own place; he comes out on the far side, 180 degrees on).
export function pzRuns(c, st, t) {
  const out = []; let a = st.a * 10;
  t.forEach((ms, i) => { const to = Math.round(pzAt(c, i, a, st.d, ms)); out.push({ from: a, to }); a = to + 1800; });
  return out;
}
const mod = (v, m) => ((v % m) + m) % m;
// The lines cut (tenths of a degree, 0 to 1799: a line has two ends), in the order made, and the slices they leave, clockwise from the first line's own angle in size order of place.
export const pzCuts = (c, st, t) => pzRuns(c, st, t).map(r => mod(r.to, 1800));
export function pzSlices(cuts) {
  if (!cuts.length) return [];
  const e = cuts.flatMap(a => [a, a + 1800]).sort((x, y) => x - y);
  return e.map((a, i) => ({ a, w: (i + 1 < e.length ? e[i + 1] : e[0] + 3600) - a }));
}
// How far from even, % of an equal share, averaged over the slices (one decimal).
export function pzOff(c, cuts) { const s = pzSlices(cuts), w = 3600 / c.n; return r10(100 * sum(s.map(x => Math.abs(x.w - w))) / (s.length * w)); }
export function pzBand(c, off) { if (off == null) return 3; for (let i = 0; i < 3; i++) if (off <= c.b[i]) return i; return 3; }
export const pzPts = (c, band) => (band < 3 ? c.p[band] : 0);
// Everything that came of an attempt.
export function pzResult(mini, p, t) {
  const c = pzCfg(mini), cuts = pzCuts(c, pzStart(mini, p), t), done = t.length === c.cuts, off = done ? pzOff(c, cuts) : null, band = pzBand(c, off);
  return { by: p, n: mini.n[p], t, off, band, pts: pzPts(c, band) };
}
const other = p => (p === 'X' ? 'O' : 'X');
// A player waiting on the other's answer has no pizza to cut: their next move there takes the square ('claim').
export const pzWaits = (mini, p) => !!(mini.final && mini.final.by === p);
export function apply(mini, p, m, rng, idx) {
  const c = pzCfg(mini), o = other(p);
  if (pzWaits(mini, p)) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
  if (!m || typeof m !== 'object' || !Array.isArray(m.t) || m.t.length > c.cuts || !m.t.every(v => Number.isInteger(v) && v >= 0 && v <= PZ.leg)) return { ok: false, reason: 'bad' };
  const r = pzResult(mini, p, m.t.slice()), from = mini.pts[p], f = mini.final;
  mini.pts[p] = from + r.pts;                                     // (uncapped: an answer is judged on its total; the tallies show it up to the goal)
  mini.last = { ...r, from, to: mini.pts[p] };
  mini.n[p]++;
  const there = mini.pts[p] >= c.goal, off = r.off == null ? 1e9 : r.off;
  if (f && f.by === o) {
    const d = there ? (mini.pts[p] - f.pts) || (f.off - off) : -1;
    mini.last.ans = d > 0 ? 'passed' : d < 0 ? 'held' : 'tie';
    return d > 0 ? { ok: true, outcome: 'win', note: 'passed' } : d < 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
  }
  if (!there) return { ok: true, outcome: 'continue', note: r.pts ? 'score' : 'miss' };
  if (c.even && mini.n[p] > mini.n[o]) { mini.final = { by: p, pts: mini.pts[p], off }; mini.last.reached = true; return { ok: true, outcome: 'continue', note: 'reached' }; }
  return { ok: true, outcome: 'win', note: 'won' };
}
export function timeoutClose(mini, p) { return null; }          // (no move is played for a player out of time; an attempt under way goes in from the phone as it stands)
export function publicView(mini) {
  return { type: 'pizza', seed: mini.seed, pts: { X: mini.pts.X, O: mini.pts.O }, n: { X: mini.n.X, O: mini.n.O }, final: mini.final ? { ...mini.final } : null, last: mini.last ? { ...mini.last } : null };
}
// The run that takes the chef from a to the first of `lines` (tenths of a degree) he comes to at least `min` ms on: its ms and which line.
export function pzNext(c, i, a, d, lines, min) {
  const dir = i % 2 ? -d : d, v = pzSpeed(c, i) / 100; let b = null;
  lines.forEach((l, k) => { const gap = mod(dir * (l - a) - min * v, 1800) / v + min; if (!b || gap < b.ms) b = { ms: gap, k }; });
  return b;
}
// An attempt by a hand that is `err` degrees off (a normal spread, drawn by g()) at each cut: the first anywhere, the rest at the even places from it.
export function pzHand(mini, p, rng, err, g) {
  const c = pzCfg(mini), st = pzStart(mini, p), t = []; let a = st.a * 10, left = [];
  for (let i = 0; i < c.cuts; i++) {
    const min = i ? 480 : 700 + Math.floor(rng() * 700);
    let ms = min;
    if (i) { const b = pzNext(c, i, a, st.d, left, min); left.splice(b.k, 1); ms = b.ms + g() * err * 1000 / pzSpeed(c, i); }
    ms = Math.max(0, Math.min(PZ.leg, Math.round(ms))); t.push(ms);
    const to = Math.round(pzAt(c, i, a, st.d, ms)); a = to + 1800;
    if (!i) left = Array.from({ length: c.cuts - 1 }, (_, k) => to + (k + 1) * 3600 / c.n);
  }
  return t;
}
export function randomMove(mini, p, rng, from, empties) {        // (the tests' stand-in: a careful but shaky hand)
  if (pzWaits(mini, p)) return 'claim';
  const r = needRng(rng); return { t: pzHand(mini, p, r, 6, () => r() * 2 - 1) };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (mini.last) flash.pz = { ...mini.last }; }
// Someone else's attempt as played: each run and its cut (long ones all quickened alike to fit PZ.rep), the beat, the result.
export const pzRate = l => Math.max(1, sum(l.t) / PZ.rep);
export const pzRunMs = l => Math.round(sum(l.t) / pzRate(l)) + l.t.length * PZ.cut;
export function flashMs(f, winLen, won) { return f.pz ? pzRunMs(f.pz) + PZ.beat + PZ.show + (won ? 400 : 0) : 0; }
