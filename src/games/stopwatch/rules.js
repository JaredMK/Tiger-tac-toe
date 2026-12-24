// Stop Watch: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own points and their own targets. An attempt: a stopwatch starts at Start and counts up; it is on
// show for its first `fade` ms (2 s), then dissolves, and the player taps when they think the target has come. The
// target is a whole number of seconds drawn per attempt between `tMin` and `tMax` from the square's public seed, the
// player and the attempt's number (`stwTarget`: the same on every phone and the server, a fresh one every attempt and
// never the same draw for both players). The move is the moment of the tap, `{ ms }` (ms from Start), or `{ ms: null }`
// for no tap (the watch stops by itself `late` ms past the target). How far off it was, as a share of the target, picks
// the band (`stwBand`: within `b1` 1% scores `p1` 7, within `b2` 3% `p2` 3, within `b3` 10% `p3` 1, else nothing);
// first to `goal` 9 takes the square. A perfect tap (`perfect`, on by default: the time shown, to the hundredth, is the
// target exactly, `stwPerfect`) takes the square at once (note 'perfect'), whatever the points and any answer owed. Equal turns (`even`, on by default: a plain race of attempts that each add about
// the same gave the first to tap 63-65%): a player who reaches the goal having had an attempt more than the other waits
// (`mini.final`: their points, uncapped, and how far off their last tap was) for one answering attempt: there too with
// more points takes it ('passed'), fewer leaves it ('held'); level on points, the nearer last tap; level on both, a draw
// ('tie', the square resets); never answered, the leader's next move there takes it ('claim', 'unanswered'). The server takes the phone's moment as said (it cannot time a tap), so the game is
// held out of Find Match (core/games.js FIND_MATCH_HOLD).
import { makeRng, needRng, randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';

export const STW = { late: 3000, show: 1800, beat: 300 };   // ms: how long past the target the watch stops by itself; the result on show; the beat from the stopped time to its verdict
export function stwCfg(mini) {
  const t = tune(mini), lo = Math.min(t.tMin, t.tMax), hi = Math.max(t.tMin, t.tMax);
  const b1 = Math.min(t.b1, t.b2, t.b3), b3 = Math.max(t.b1, t.b2, t.b3), b2 = Math.min(Math.max(t.b2, b1), b3);
  return { goal: t.goal, even: t.even !== 'off', perfect: t.perfect !== 'off', lo, hi, fade: t.fade, b: [b1, b2, b3], p: t.p1 > 0 || t.p2 > 0 || t.p3 > 0 ? [t.p1, t.p2, t.p3] : [1, 0, 0]   /* (never a square nobody can score in: the nearest band is worth a point at least) */, ai: { easy: t.aiErrEasy, normal: t.aiErr, hard: t.aiErrHard } };
}
export function create(type, rng) { return { type, seed: randInt(needRng(rng), 1e9), pts: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }; }
// The target (whole seconds) of p's attempt n (default: the next).
export function stwTarget(mini, p, n) {
  const c = stwCfg(mini), r = makeRng(`stopwatch:${mini.seed}:${p}:${n == null ? mini.n[p] : n}`);
  return c.lo + Math.floor(r() * (c.hi - c.lo + 1));
}
// How far off a tap was, % of the target (one decimal); null for no tap.
export const stwOff = (target, ms) => (ms == null ? null : Math.round(Math.abs(ms - target * 1000) / (target * 10) * 10) / 10);
// A perfect tap: the time shown, to the hundredth, is the target exactly (within 5 ms).
export const stwPerfect = (target, ms) => ms != null && Math.round(ms / 10) === target * 100;
// The band a share off falls in: 0 the best, 1, 2, or 3 nothing (no tap too); and its points.
export function stwBand(c, off) { if (off == null) return 3; for (let i = 0; i < 3; i++) if (off <= c.b[i]) return i; return 3; }
export const stwPts = (c, band) => (band < 3 ? c.p[band] : 0);
const other = p => (p === 'X' ? 'O' : 'X');
// A player waiting on the other's answer has no attempt to make: their next move there takes the square ('claim').
export const stwWaits = (mini, p) => !!(mini.final && mini.final.by === p);
export function apply(mini, p, m, rng, idx) {
  const c = stwCfg(mini), o = other(p);
  if (stwWaits(mini, p)) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }   // (the answer was never made: the square is the leader's)
  const target = stwTarget(mini, p), cap = target * 1000 + STW.late;
  if (!m || typeof m !== 'object' || !('ms' in m) || !(m.ms === null || (Number.isInteger(m.ms) && m.ms >= 0 && m.ms <= cap))) return { ok: false, reason: 'bad' };
  const off = stwOff(target, m.ms), band = stwBand(c, off), pts = stwPts(c, band), from = mini.pts[p], f = mini.final;
  mini.pts[p] = from + pts;                                       // (uncapped: an answer is judged on its total; the tallies show it up to the goal)
  mini.last = { by: p, n: mini.n[p], target, ms: m.ms, off, band, pts, from, to: mini.pts[p] };
  mini.n[p]++;
  if (c.perfect && stwPerfect(target, m.ms)) { mini.last.perfect = true; mini.final = null; return { ok: true, outcome: 'win', note: 'perfect' }; }
  const there = mini.pts[p] >= c.goal;
  if (f && f.by === o) {                                          // the answer: there too with more points takes it; level on points, the nearer last tap; level on both, a draw
    const d = there ? (mini.pts[p] - f.pts) || ((f.off == null ? 1e9 : f.off) - (off == null ? 1e9 : off)) : -1;
    mini.last.ans = d > 0 ? 'passed' : d < 0 ? 'held' : 'tie';
    return d > 0 ? { ok: true, outcome: 'win', note: 'passed' } : d < 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
  }
  if (!there) return { ok: true, outcome: 'continue', note: pts ? 'score' : 'miss' };
  if (c.even && mini.n[p] > mini.n[o]) { mini.final = { by: p, pts: mini.pts[p], off }; mini.last.reached = true; return { ok: true, outcome: 'continue', note: 'reached' }; }
  return { ok: true, outcome: 'win', note: 'won' };
}
export function timeoutClose(mini, p) { return null; }          // (no move is played for a player out of time; an attempt under way goes in from the phone as it stands)
export function publicView(mini) {
  return { type: 'stopwatch', seed: mini.seed, pts: { X: mini.pts.X, O: mini.pts.O }, n: { X: mini.n.X, O: mini.n.O }, final: mini.final ? { ...mini.final } : null, last: mini.last ? { ...mini.last } : null };
}
export function randomMove(mini, p, rng, from, empties) {        // (the tests' stand-in: a tap within a tenth of the target either way)
  if (stwWaits(mini, p)) return 'claim';
  const t = stwTarget(mini, p); return { ms: Math.max(0, Math.round(t * 1000 * (1 + (needRng(rng)() * 2 - 1) * 0.1))) };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (mini.last) { const c = stwCfg(mini); flash.stw = { ...mini.last, fade: c.fade }; } }
// Someone else's attempt as played: the watch from Start to the tap (or to its own stop), the beat, the reveal.
export const stwRunMs = l => (l.ms == null ? l.target * 1000 + STW.late : l.ms);
export function flashMs(f, winLen, won) { return f.stw ? stwRunMs(f.stw) + STW.beat + STW.show + (won ? 400 : 0) + (f.stw.perfect ? 300 : 0) : 0; }
