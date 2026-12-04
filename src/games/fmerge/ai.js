// Fruit Merge: the computer's play. It tries places along the top through the real drop (rules.js fmSim: the very
// simulation the move will run) and lets go where it does best, off by its level's aim error (the jar is touchy: a
// little off can miss the merge). Easy tries a few places at random; Normal an even spread, by the points the drop
// makes; Hard a finer spread, each place by its points less what it leaves the other player (their next fruit is on
// show: their best answer through the same drop), for as long as it is given (ctx.until).
import { gaussOf } from '../../core/random.js';
import { fmCfg, fmDrops, fmKind, fmLeft, fmSim } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
const spread = n => Array.from({ length: n }, (_, i) => (n < 2 ? 500 : Math.round(1000 * i / (n - 1))));
export function needs(pm, p) {
  const left = fmLeft(pm, p), lead = pm.score[p] - pm.score[other(p)];
  if (!left) return lead > 0 ? 1 : 9;                            // (out of drops: ahead, it waits on the other side's; behind, the square is all but lost)
  return Math.max(1, left + (lead < 0 ? 1 : 0));                 // (its drops still to make; one more for the side behind)
}
// The best points a fruit of kind k can make in the jar over the places xs.
function bestPts(c, jar, k, xs) { let top = 0; for (const x of xs) { const r = fmSim(c, jar, k, x, false); if (r.pts > top) top = r.pts; } return top; }
export function best(pm, me, rng, style, ctx) {
  const c = fmCfg(pm), t = c.t, o = other(me), level = (ctx && ctx.level) || 'normal', nth = fmDrops(pm), k = fmKind(pm, nth, c.kinds);
  const err = level === 'hard' ? t.aiErrHard : level === 'easy' ? t.aiErrEasy : t.aiErr, see = Math.max(1, (level === 'hard' ? t.aiSeeHard : level === 'easy' ? t.aiSeeEasy : t.aiSee) | 0);
  const xs = level === 'easy' ? Array.from({ length: see }, () => Math.floor(rng() * 1001)) : spread(see);
  const list = xs.map(x => { const r = fmSim(c, pm.jar, k, x, false); return { x, pts: r.pts, jar: r.jar, v: r.pts, tie: rng() }; });
  if (level === 'hard' && fmLeft(pm, o) > 0) {
    // what each place leaves the other player: their best answer with the fruit they will be handed (the best places first, while there is time)
    const until = ctx && typeof ctx.until === 'function' ? ctx.until : null, ko = fmKind(pm, nth + 1, c.kinds), ys = spread(11);
    list.sort((a, b) => b.pts - a.pts || a.tie - b.tie);
    let sum = 0, done = 0;
    for (const e of list) {
      if (done >= 3 && until && until() <= 0) break;
      e.reply = bestPts(c, e.jar, ko, ys); sum += e.reply; done++;
    }
    for (const e of list) e.v = e.pts - 0.8 * (e.reply == null ? sum / Math.max(1, done) : e.reply);
  }
  list.sort((a, b) => b.v - a.v || a.tie - b.tie);
  const e = list[0], x = Math.max(0, Math.min(1000, Math.round(e.x + (err > 0 ? gaussOf(rng) * err : 0))));
  // the chance this drop takes the square: the other side is out of drops and it leaves me ahead
  const last = fmLeft(pm, o) === 0 && pm.score[me] + e.pts > pm.score[o];
  return { move: { x }, q: last ? 0.7 : 0 };
}
