// Road Hop: the computer's play. Its attempt is a hand on the hopper (rules.js rhAi): it hops when the square ahead
// will stay clear, heads for its own tokens while it wants more, then for the far kerb; by level it misjudges a hop
// more or less often and is more or less greedy. The attempt is worked out here from the square as the computer sees
// it (everything in it is public), so the same move comes out of the page's worker and the server's bots alike.
import { rhAi, rhCfg, rhHand } from './rules.js';

export const RH_GAIN = 0.75;   // tokens the computer banks an attempt, about (Normal: tests/sim/roadhop.sim.js)
export function needs(pm, p) { const c = rhCfg(pm); return Math.max(1, (c.target - pm.bank[p]) / RH_GAIN); }
export function best(pm, me, rng, style, ctx) {
  const level = ctx && ctx.level === 'hard' ? 'hard' : ctx && ctx.level === 'easy' ? 'easy' : 'normal';
  const r = rhAi(pm, me, rng, rhHand(pm, level)), c = rhCfg(pm);
  return { move: r.move, q: r.move.end === 'home' && pm.bank[me] + r.move.got >= c.target ? 1 : 0.3 / needs(pm, me) };
}
