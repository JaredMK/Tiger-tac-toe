// Paintball: the computer's play. Nothing tells it where the other player is (a cover drawn afresh, or a pick it
// never sees), so every standing cover is as good a shot as another, and with picks it ducks behind one of its own
// standing covers drawn at random: any pattern would be one to read. The same at every level.
import { pbCfg, pbShotsLeft, pbStanding } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
export function needs(pm, p) { return Math.max(1, pbShotsLeft(pm, p)); }   // (the shots still to expect: a shot at one of k standing covers hits one time in k)
export function best(pm, me, rng, style, ctx) {
  const t = pbStanding(pm, other(me)), o = pbStanding(pm, me), c = pbCfg(pm), s = t[Math.floor(rng() * t.length)];
  return { move: pm.mode === 'pick' ? { s, h: o[Math.floor(rng() * o.length)] } : { s }, q: c.hits - pm.hits[me] <= 1 ? 1 / Math.max(1, t.length) : 0 };
}
