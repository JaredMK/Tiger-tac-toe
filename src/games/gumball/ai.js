// Gumball Guess: the computer's play. The gumball is drawn evenly from those left, so the best guess is the color
// there is most of (ties: any of them), which is also worth the most points: Normal and Hard both play it (there is nothing more to work out). Easy guesses
// any color left with its level's slips (core/ai.js aiSlip, the game's mistake setting: rules.js randomMove).
import { goAgain } from '../../core/tune.js';
import { gumCfg, gumLeft, gumWorth } from './rules.js';

const top = pm => { const left = gumLeft(pm), n = pm.balls.length || 1, max = Math.max(...left); return { left, max, p: max / n }; };
// The right guesses still to come, at the top color's points.
const hits = (pm, p) => Math.max(1, Math.ceil((gumCfg(pm).goal - (pm.got[p] || 0)) / Math.max(1, ...gumWorth(pm))));
export function needs(pm, p) {
  const k = hits(pm, p), q = Math.max(0.05, top(pm).p);
  return Math.max(1, goAgain(pm) ? 1 + k * (1 - q) / q : k / q);   // (the turns to k right guesses at about the best color's share; go again: only a wrong guess ends a turn)
}
export function best(pm, me, rng, style, ctx) {
  const t = top(pm), picks = [0, 1, 2, 3, 4].filter(c => t.max > 0 && t.left[c] === t.max);
  if (!picks.length) return { move: null, q: 0 };
  const k = hits(pm, me);
  return { move: picks[Math.floor(rng() * picks.length)], q: k <= 1 ? t.p : goAgain(pm) ? Math.pow(t.p, k) : 0 };   // q: the chance this turn takes the square
}
