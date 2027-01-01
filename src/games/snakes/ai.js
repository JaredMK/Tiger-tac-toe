// Snakes and Ladders: the computer's play.
import { tune } from '../../core/tune.js';
import { SNL, snlExpected } from './rules.js';

export function needs(pm, p) {
  return Math.max(1, snlExpected(pm)[pm.pos[p]]);
}
// Who is ahead, for the main board's shading: the piece further along (Jared, January 2027). Not needs: the expected
// rolls left showed a piece still at the start, both ladders before it, ahead of one five spaces on.
export function lead(pm) {
  return pm.pos.X > pm.pos.O ? 'X' : pm.pos.O > pm.pos.X ? 'O' : '';
}
export function best(pm, me, rng, style, ctx) {
  const need = SNL.n - pm.pos[me], D = tune(pm).die || SNL.die; return { move: 'roll', q: need <= D ? (D + 1 - need) / D : 0 };
}
