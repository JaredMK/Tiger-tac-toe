// Hibachi Chef: the computer's play. Pure luck: whoever it throws at, one standing diner in k opens, so no diner is a
// better target than another and every level throws at a random standing diner.
import { hbCfg, hbStanding } from './rules.js';

// The throws a side still needs, about: each catch takes as many throws as there are diners standing, and the other
// side seats one for every one of its own.
export function needs(pm, p) {
  const left = hbCfg(pm).goal - pm.score[p], k = hbStanding(pm).length;
  let n = 0;
  for (let j = 0; j < left; j++) n += Math.max(1, k - 2 * j);
  return Math.max(0, n);
}
export function best(pm, me, rng, style, ctx) {
  const up = hbStanding(pm);
  if (!up.length) return { move: null, q: 0 };
  return { move: up[Math.floor(rng() * up.length)], q: hbCfg(pm).goal - pm.score[me] === 1 ? 1 / up.length : 0 };
}
