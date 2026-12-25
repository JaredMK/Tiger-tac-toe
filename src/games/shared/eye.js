// The judge-by-eye games (Safety Net, Croc Bite, Full House, Tippy Tray, Ramp Up, Lumberjack, Leftover Pizza, Patio Job,
// Marching Band, Bird Song): the rules and the computer they share (pure: no page, no clock; the server runs the same).
// Each player their own points and their own puzzles. An attempt: a puzzle (`round`: from the square's public seed, the
// player and the attempt's number, so every phone and the server get the same, and never the same for both players), and
// one guess at a value in it, `{ v }` (a whole number in the puzzle's `range`). How far off the guess is (`off`, in the
// game's own unit: % or degrees) picks the band: within `b1` scores `p1`, within `b2` `p2`, within `b3` `p3`, else
// nothing; first to `goal` takes the square. Equal turns (`even`, on by default: a race where every go adds about the
// same favours whoever goes first): a player who reaches the goal with an attempt more waits (`mini.final`) for one
// answering attempt: more points takes it ('passed'), level on points the nearer guess, level on both a draw ('tie'),
// else 'held'; never answered, the leader's next move there takes it ('claim', 'unanswered').
// A game may score its nearest guesses higher still (Croc Bite; eyeTune's `top`): an exact guess `pExact`, one within
// `bNear` `pNear`. The band stays the best one (0); `last.top` says which (0 exact, 1 near), and only such a game has it.
// A game's `spec`: { type, round(t, r) -> q, range(q) -> [lo, hi], off(q, v), place(q, err) -> v (the guess that is err
// units off), times(q, l) -> { peek, set, show, say } (ms: the look, the guess being made as another phone sees it, the
// answer's animation, and when in it the result is said), and for a move of another shape ok(q, m), read(q, m) -> v or
// null, keep(q, m) -> what `last` keeps of it, make(q, v, rng) -> the move }.
import { gaussOf, makeRng, needRng, randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';

const other = p => (p === 'X' ? 'O' : 'X');
export function eyeCfg(mini) {
  const t = tune(mini), s = [t.b1, t.b2, t.b3].sort((a, b) => a - b);
  return { goal: t.goal, even: t.even !== 'off', b: s, p: [t.p1, t.p2, t.p3], top: t.pExact == null ? null : [[0, t.pExact], [t.bNear, t.pNear]], ai: { easy: t.aiErrEasy, normal: t.aiErr, hard: t.aiErrHard } };
}
export const eyeWaits = (mini, p) => !!(mini.final && mini.final.by === p);
export function eyeBand(c, off) { if (off == null) return 3; for (let i = 0; i < 3; i++) if (off <= c.b[i]) return i; return 3; }
// A guess nearer still than the best band: 0 exact, 1 near, null neither (or a game without them, or one set to add nothing).
export function eyeTop(c, off) { if (!c.top || off == null) return null; const k = c.top.findIndex(([w, pts]) => off <= w && pts > c.p[0]); return k < 0 ? null : k; }
export const eyePts = (c, band, top = null) => (top != null ? c.top[top][1] : band < 3 ? c.p[band] : 0);
// Everything that scores, nearest first: [how far off it may be, its points] (a guess is a whole number: exact is within a half).
const tiers = c => [...(c.top || []).map(([w, pts]) => [w + 0.5, Math.max(pts, c.p[0])]), ...c.b.map((b, i) => [b, c.p[i]])];
export const round1 = x => Math.round(x * 10) / 10;
// The chance a normal error of spread sd lands within w either way.
function within(w, sd) {
  if (sd <= 0) return 1;
  const x = w / (sd * Math.SQRT2), k = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x);
}
export function eyeWorth(c, sd) { let ev = 0, was = 0; for (const [w, pts] of tiers(c)) { const pr = Math.max(was, within(w, sd)); ev += pts * (pr - was); was = pr; } return ev; }

export function eyeRules(spec) {
  const type = spec.type, clamp = (q, v) => { const [lo, hi] = spec.range(q); return Math.max(lo, Math.min(hi, Math.round(v))); };
  // p's puzzle for attempt n (default: the next).
  const roundOf = (mini, p, n) => spec.round(tune(mini), makeRng(`${type}:${mini.seed}:${p}:${n == null ? mini.n[p] : n}`));
  const ok = spec.ok || ((q, m) => { const [lo, hi] = spec.range(q); return Number.isInteger(m.v) && m.v >= lo && m.v <= hi; });
  const read = spec.read || ((q, m) => m.v), make = spec.make || ((q, v) => ({ v }));
  const R = {
    spec, roundOf,
    create: (t, rng) => ({ type, seed: randInt(needRng(rng), 1e9), pts: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }),
    apply(mini, p, m) {
      const c = eyeCfg(mini), o = other(p), f = mini.final;
      if (eyeWaits(mini, p)) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }
      const q = roundOf(mini, p);
      if (!m || typeof m !== 'object' || !ok(q, m)) return { ok: false, reason: 'bad' };
      const v = read(q, m), off = v == null ? null : spec.off(q, v), band = eyeBand(c, off), top = eyeTop(c, off), pts = eyePts(c, band, top), from = mini.pts[p];
      mini.pts[p] = from + pts;                                   // (uncapped: an answer is judged on its total; the tallies show it up to the goal)
      mini.last = { by: p, n: mini.n[p], v, off, band, pts, from, to: from + pts, ...(top == null ? null : { top }), ...(spec.keep ? spec.keep(q, m) : null) };
      mini.n[p]++;
      const there = mini.pts[p] >= c.goal;
      if (f && f.by === o) {
        const d = there ? (mini.pts[p] - f.pts) || (f.off - off) : -1;
        mini.last.ans = d > 0 ? 'passed' : d < 0 ? 'held' : 'tie';
        return d > 0 ? { ok: true, outcome: 'win', note: 'passed' } : d < 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
      }
      if (!there) return { ok: true, outcome: 'continue', note: pts ? 'score' : 'miss' };
      if (c.even && mini.n[p] > mini.n[o]) { mini.final = { by: p, pts: mini.pts[p], off }; mini.last.reached = true; return { ok: true, outcome: 'continue', note: 'reached' }; }
      return { ok: true, outcome: 'win', note: 'won' };
    },
    timeoutClose: () => null,                                     // (no guess is made for a player out of time)
    publicView: mini => ({ type, seed: mini.seed, pts: { ...mini.pts }, n: { ...mini.n }, final: mini.final ? { ...mini.final } : null, last: mini.last ? { ...mini.last } : null }),
    randomMove(mini, p, rng) {                                    // (the tests' stand-in: anywhere within the outer band and a half)
      if (eyeWaits(mini, p)) return 'claim';
      const q = roundOf(mini, p), r = needRng(rng); return make(q, clamp(q, spec.place(q, (r() * 2 - 1) * eyeCfg(mini).b[2] * 1.5)), r);
    },
    // The flash carries the attempt and its times: the puzzle is worked out again from the seed.
    moveFlash(m, p, range, bjFrom, mini, flash) { if (mini.last) { const l = mini.last, q = roundOf(mini, l.by, l.n), t = spec.times(q, l); flash.eye = { ...l, tm: t }; } },
    flashMs: (f, winLen, won) => (f.eye ? eyePre(f.eye) + f.eye.tm.show + (won ? 300 : 0) : 0),
  };
  return R;
}
// What another phone sees before the answer: the look, then the guess being made.
export const eyePre = l => (l.tm.peek || 0) + (l.tm.set || 0);

export function eyeAi(R) {
  const { spec, roundOf } = R, make = spec.make || ((q, v) => ({ v }));
  return {
    needs(pm, p) {
      const c = eyeCfg(pm), left = c.goal - pm.pts[p];
      return eyeWaits(pm, p) ? 1 : left <= 0 ? 0 : Math.max(1, left / Math.max(0.05, eyeWorth(c, c.ai.normal)));
    },
    // The computer has an eye, not the answer: its guess is off by a normal error of its level's spread.
    best(pm, me, rng, style, ctx) {
      if (eyeWaits(pm, me)) return { move: 'claim', q: 1 };
      const c = eyeCfg(pm), sd = c.ai[(ctx && ctx.level) || 'normal'] ?? c.ai.normal, q = roundOf(pm, me), [lo, hi] = spec.range(q);
      const v = Math.max(lo, Math.min(hi, Math.round(spec.place(q, gaussOf(rng) * sd))));
      const left = c.goal - pm.pts[me], k = tiers(c).reverse().find(([, pts]) => pts >= left);
      return { move: make(q, v, rng), q: k ? within(k[0], sd) : 0 };
    },
  };
}

// The settings they share (the admin's Games page): the points, the three bands in the game's unit, equal turns and the
// computer's error; `top` { exact, near, pts }: the nearest guesses' own points; a game's own settings go in `more`.
export function eyeTune({ unit, b, max, step = 0.5, err, goal = 10, p = [5, 3, 1], top = null, more = [] }) {
  const band = (i, name) => [
    { k: 'b' + (i + 1), label: `${name} band: within (${unit})`, def: b[i], min: step, max, step, group: 'Rules' },
    { k: 'p' + (i + 1), label: `${name} band: points`, def: p[i], min: 0, max: 10, step: 1, group: 'Rules' }];
  const e = (k, i, group) => ({ k, label: `How far off its guesses are (${unit}, typical)`, def: err[i], min: 0.1, max: max * 2, step: 0.1, group });
  return [
    { k: 'goal', label: 'Points to take the square', def: goal, min: 1, max: 30, step: 1, group: 'Rules' },
    ...(top ? [
      { k: 'pExact', label: 'Exact guess: points', def: top.exact, min: 0, max: 30, step: 1, group: 'Rules' },
      { k: 'bNear', label: `Almost exact: within (${unit})`, def: top.near, min: step, max, step, group: 'Rules' },
      { k: 'pNear', label: 'Almost exact: points', def: top.pts, min: 0, max: 30, step: 1, group: 'Rules' }] : []),
    ...band(0, 'Best'), ...band(1, 'Middle'), ...band(2, 'Outer'),
    { k: 'even', label: 'Equal turns (the other player gets one go to answer; more points wins, then the closer guess)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
    ...more, e('aiErr', 1, 'Computer: Normal'), e('aiErrHard', 2, 'Computer: Hard'), e('aiErrEasy', 0, 'Computer: Easy')];
}
export const eyeVars = v => ({ evenText: v.even !== 'off' ? ' If the first player gets there first, the other gets one more go to answer: more points wins, then the closer guess.' : '' });
