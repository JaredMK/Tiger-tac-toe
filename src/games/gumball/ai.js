// Gumball Guess: the computer's play. The gumball is drawn evenly from those left, and the rarer a color, the more it is
// worth (rules.js gumWorth): a guess weighs its chance against its points. Normal and Hard both take the color on the
// quickest way to the goal (the fewest turns to be expected, the machine taken to stay as it is; ties: any of them):
// t(r) = the least over the colors of 1/p + t(r - worth). Easy guesses any color left with its level's slips
// (core/ai.js aiSlip, the game's mistake setting: rules.js randomMove).
import { goAgain } from '../../core/tune.js';
import { gumCfg, gumLeft, gumWorth } from './rules.js';

// For each number of points still to go, up to p's: t the turns to be expected (go again: the wrong guesses, each ends a
// turn), q the chance to get there within one turn, by the best color; and p's best colors now.
function plan(pm, p) {
  const left = gumLeft(pm), worth = gumWorth(pm), n = pm.balls.length || 1, on = goAgain(pm), need = Math.max(1, gumCfg(pm).goal - (pm.got[p] || 0));
  const cols = [0, 1, 2, 3, 4].filter(c => left[c] > 0), t = [0], q = [1]; let picks = [];
  for (let r = 1; r <= need; r++) {
    let min = Infinity; picks = [];
    for (const c of cols) {
      const pr = left[c] / n, v = (on ? (1 - pr) / pr : 1 / pr) + t[Math.max(0, r - worth[c])];
      if (v < min - 1e-9) { min = v; picks = [c]; } else if (v < min + 1e-9) picks.push(c);
    }
    const c = picks[0], to = Math.max(0, r - worth[c]); t.push(min); q.push(c == null ? 0 : left[c] / n * (to && !on ? 0 : q[to]));
  }
  return { t: t[need], q: q[need], picks };
}
export function needs(pm, p) { return Math.max(1, plan(pm, p).t + (goAgain(pm) ? 1 : 0)); }
export function best(pm, me, rng, style, ctx) {
  const { picks, q } = plan(pm, me);
  return picks.length ? { move: picks[Math.floor(rng() * picks.length)], q } : { move: null, q: 0 };   // q: the chance this turn takes the square
}
