// Fish Frenzy: the computer's play. Its round is a hand on the fish (rules.js frenzyAi): it swims for the meal worth
// most for the time it takes to reach and round the bigger fish it has noticed; by level it looks again sooner or
// later, aims more or less truly and notices a bigger fish more or less often. The round is worked out here from the
// square as the computer sees it (everything in it is public), so the same move comes out of the page's worker and
// the server's bots alike.
import { frenzyAi, frenzyCfg, frenzyHand, frenzyTarget } from './rules.js';

export const FF_GAIN = { points: 30, size: 17 };   // what a round adds to the total, about (Normal: tests/sim/frenzy.sim.js)
export function needs(pm, p) {
  const c = frenzyCfg(pm), q = p === 'X' ? 'O' : 'X';
  if (pm.final && pm.final.by === p) return 1;                     // (there, waiting on the answer)
  const goal = pm.final && pm.final.by === q ? pm.final.total + 1 : frenzyTarget(pm, c);
  return Math.max(1, (goal - pm.total[p]) / FF_GAIN[c.win]);
}
export function best(pm, me, rng, style, ctx) {
  const level = ctx && ctx.level === 'hard' ? 'hard' : ctx && ctx.level === 'easy' ? 'easy' : 'normal';
  const r = frenzyAi(pm, me, rng, frenzyHand(pm, level));
  return { move: r.move, q: r.move.end === 'top' ? 1 : 0.3 / needs(pm, me) };
}
