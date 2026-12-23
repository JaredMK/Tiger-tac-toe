// Hippo Gobble: the computer's play. Its round is a hand on the hippo (rules.js hippoAi): it watches the food and
// lunges when what is right in front of it is mostly its own mark (the other mark counted when it notices); by level it looks
// sooner or later, times the snap more or less truly and notices the other mark more or less often. The round is
// worked out here from the square as the computer sees it (everything in it is public), so the same move comes out
// of the page's worker and the server's bots alike.
import { hippoAi, hippoCfg, hippoHand } from './rules.js';

export const HIP_GAIN = 5.6;   // pieces the computer gains a round, about (Normal: tests/sim/hippo.sim.js)
export function needs(pm, p) { const c = hippoCfg(pm); return Math.max(1, (c.balls - pm.ate[p]) / HIP_GAIN); }
export function best(pm, me, rng, style, ctx) {
  const level = ctx && ctx.level === 'hard' ? 'hard' : ctx && ctx.level === 'easy' ? 'easy' : 'normal';
  const r = hippoAi(pm, me, rng, hippoHand(pm, level));
  return { move: r.move, q: r.move.end === 'won' ? 1 : 0.3 / needs(pm, me) };
}
