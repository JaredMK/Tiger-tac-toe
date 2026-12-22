// Beam Down's computer. A field is worth the chance of holding more planets than the other side at the end (shared/troops.js
// troopEval); a pad is worth that on average over everything the wheel could stop on. Easy and Normal take the pad worth most
// (with careless pads now and then); Hard also weighs the other player's best pad in reply, over every spin.
import { other } from '../../core/util.js';
import { randInt } from '../../core/random.js';
import { raceNeeds } from '../shared/placement.js';
import { troopEval, troopPut, troopResult, troopTally } from '../shared/troops.js';
import { beamFuture, beamMoves } from './rules.js';

const mean = w => Math.sqrt((w + 1) * (2 * w + 1) / 6);   // a spin's usual size, a big one counting for more
const evalOf = (pm, p) => { const f = beamFuture(pm); return troopEval(pm.o.length, pm.c, pm.own, pm.num, f.map(mean), f, p); };
const over = (pm, i, p, fn) => { const w = beamFuture(pm)[0]; let s = 0; for (let n = 1; n <= w; n++) s += fn(troopPut(pm, i, p, n)); return s / w; };

export function needs(pm, p) {
  const e = Math.max(-0.98, Math.min(0.98, evalOf(pm, p)));
  return raceNeeds(Math.log((1 + e) / (1 - e)), beamFuture(pm).length / 2, 1);
}
// The field after `me`'s aliens are down, weighed by the other side's best pad next.
function replied(pm, me) {
  const f = beamFuture(pm), r = troopResult(troopTally(pm.o.length, pm.c, pm.own, pm.num, f), f.length);
  if (r.win) return r.win === me ? 1 : -1;
  if (!f.length) return 0;
  let low = 9; for (const j of beamMoves(pm)) low = Math.min(low, over(pm, j, other(me), k => evalOf(k, me)));
  return low;
}
export function best(pm, me, rng, style, ctx = {}) {
  let opts = beamMoves(pm).map(i => ({ i, v: over(pm, i, me, k => evalOf(k, me)) })).sort((x, y) => y.v - x.v);
  if (ctx.level === 'hard') { const deep = []; for (const o of opts) { if (deep.length && ctx.until && Date.now() > ctx.until) break; deep.push({ i: o.i, v: over(pm, o.i, me, k => replied(k, me)) }); } opts = deep; }
  const top = Math.max(...opts.map(o => o.v)), c = opts.filter(o => o.v > top - 1e-6);
  return { move: c[randInt(rng, c.length)].i };
}
// A careless pad: any but the good one.
export function worse(pm, me, rng, ctx = {}) {
  const c = beamMoves(pm).filter(i => i !== ctx.best);
  return c.length ? c[randInt(rng, c.length)] : null;
}
