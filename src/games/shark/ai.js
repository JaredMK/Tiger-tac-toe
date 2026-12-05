// Shark Snack: the computer's play. Its round is a hand on the shark (rules.js sharkAi): it swims for the ball of
// its own colour it can reach soonest and away from a ball of the other colour that is about to reach its mouth; by
// level it looks again sooner or later, aims more or less truly and notices the danger more or less often. The round
// is worked out here from the square as the computer sees it (everything in it is public), so the same move comes out
// of the page's worker and the server's bots alike.
import { sharkAi, sharkCfg, sharkHand } from './rules.js';

export const SHK_GAIN = 6;   // fish the computer gains a round, about (Normal: tests/sim/shark.sim.js)
export function needs(pm, p) { const c = sharkCfg(pm); return Math.max(1, (c.balls - pm.ate[p]) / SHK_GAIN); }
export function best(pm, me, rng, style, ctx) {
  const level = ctx && ctx.level === 'hard' ? 'hard' : ctx && ctx.level === 'easy' ? 'easy' : 'normal';
  const r = sharkAi(pm, me, rng, sharkHand(pm, level));
  return { move: r.move, q: r.move.end === 'won' ? 1 : 0.3 / needs(pm, me) };
}
