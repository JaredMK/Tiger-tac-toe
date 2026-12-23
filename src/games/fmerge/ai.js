// Fruit Merge: the computer's play. It tries places along the top through the real drop (rules.js fmSim: the very
// simulation the move will run) and lets go where it does best, off by its level's aim error (the jar is touchy: a
// little off can miss the merge). Easy tries a few places at random; Normal an even spread, by the points the drop
// makes; Hard a finer spread, each place by its points less what it leaves the other player (their next fruit is on
// show: their best answer through the same drop), for as long as it is given (ctx.until).
import { gaussOf } from '../../core/random.js';
import { fmCfg, fmDrops, fmKind, fmSim } from './rules.js';

const AVG = 6;                                                   // the points a Normal drop makes, about (tests/sim/fmerge.sim.js)
const WIN = 1000;                                                // what a drop that takes the square is worth: more than any points
const other = p => (p === 'X' ? 'O' : 'X');
const spread = n => Array.from({ length: n }, (_, i) => (n < 2 ? 500 : Math.round(1000 * i / (n - 1))));
export function needs(pm, p) {
  return Math.max(1, Math.ceil((fmCfg(pm).goal - pm.score[p]) / AVG));
}
// The best points a fruit of kind k can make in the jar over the places xs.
function bestPts(c, jar, k, xs) { let top = 0; for (const x of xs) { const r = fmSim(c, jar, k, x, false); if (r.pts > top) top = r.pts; } return top; }
export function best(pm, me, rng, style, ctx) {
  const c = fmCfg(pm), t = c.t, o = other(me), level = (ctx && ctx.level) || 'normal', short = c.goal - pm.score[me], shortO = c.goal - pm.score[o], nth = fmDrops(pm), k = fmKind(pm, nth, c.kinds);
  const err = level === 'hard' ? t.aiErrHard : level === 'easy' ? t.aiErrEasy : t.aiErr, see = Math.max(1, (level === 'hard' ? t.aiSeeHard : level === 'easy' ? t.aiSeeEasy : t.aiSee) | 0);
  const xs = level === 'easy' ? Array.from({ length: see }, () => Math.floor(rng() * 1001)) : spread(see);
  const list = xs.map(x => { const r = fmSim(c, pm.jar, k, x, false); return { x, pts: r.pts, jar: r.jar, v: r.pts >= short ? WIN : r.pts, tie: rng() }; });
  if (level === 'hard' && !list.some(e => e.v === WIN)) {
    // what each place leaves the other player: their best answer with the fruit they will be handed (the best places first, while there is time)
    const until = ctx && typeof ctx.until === 'function' ? ctx.until : null, ko = fmKind(pm, nth + 1, c.kinds), ys = spread(11);
    list.sort((a, b) => b.pts - a.pts || a.tie - b.tie);
    let sum = 0, done = 0;
    for (const e of list) {
      if (done >= 3 && until && until() <= 0) break;
      e.reply = bestPts(c, e.jar, ko, ys); sum += e.reply; done++;
    }
    for (const e of list) { const y = e.reply == null ? sum / Math.max(1, done) : e.reply; e.v = e.pts - 0.8 * y - (y >= shortO ? WIN : 0); }
  }
  list.sort((a, b) => b.v - a.v || a.tie - b.tie);
  const e = list[0], x = Math.max(0, Math.min(1000, Math.round(e.x + (err > 0 ? gaussOf(rng) * err : 0))));
  return { move: { x }, q: e.pts >= short ? 0.7 : 0 };             // (q: the chance this drop takes the square, its aim being off a little)
}
