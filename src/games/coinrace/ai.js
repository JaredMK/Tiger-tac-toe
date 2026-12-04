// Coin Flip Race: the computer's play. There is no choice to make (its one move is the flip), so every level plays the
// same; `needs` is the expected flips still to turn its wrong coins, `q` the chance this flip takes the square.
import { raceCfg, raceNeeds, raceWrong } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
export function needs(pm, p) {
  if (pm.final && pm.final.by === p) return 1;                   // (all right side up, waiting on the answer)
  return Math.max(1, raceNeeds(raceWrong(pm, p), raceCfg(pm).chance));
}
export function best(pm, me, rng, style, ctx) {
  const c = raceCfg(pm), o = other(me), all = Math.pow(c.chance, raceWrong(pm, me));
  if (pm.final && pm.final.by === o) return { move: 'flip', q: 0, qLose: 1 - all };   // (the answering flip: a draw at best)
  if (pm.final && pm.final.by === me) return { move: 'flip', q: 1 };                  // (the answer was never made)
  const answered = c.even && (pm.turns[me] || 0) >= (pm.turns[o] || 0);               // (finishing now would leave the other player a flip to answer)
  return { move: 'flip', q: answered ? all * (1 - Math.pow(c.chance, raceWrong(pm, o))) : all };
}
