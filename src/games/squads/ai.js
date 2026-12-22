// Squad Up's computer. A field is worth the chance of holding more forts than the other side at the end (shared/troops.js
// troopEval). Easy takes the camp that leaves its own best field, never minding the reply, with careless camps now and then;
// Normal the same with fewer; Hard searches on, both sides' best squads in turn, as deep as its time allows.
import { other } from '../../core/util.js';
import { randInt } from '../../core/random.js';
import { raceNeeds } from '../shared/placement.js';
import { troopEval, troopPut, troopResult, troopTally } from '../shared/troops.js';
import { squadFuture, squadMoves } from './rules.js';

const evalOf = (pm, p) => { const f = squadFuture(pm); return troopEval(pm.f.length, pm.c, pm.own, pm.num, f, f, p); };
const after = (pm, i, p) => { const f = squadFuture(pm); return troopPut(pm, i, p, f[0]); };
const DEPTH = { easy: 1, normal: 2, hard: 3 };

export function needs(pm, p) {
  const e = Math.max(-0.98, Math.min(0.98, evalOf(pm, p)));
  return raceNeeds(Math.log((1 + e) / (1 - e)), squadFuture(pm).length / 2, 1);
}
// The chance-like worth of the field to `me` with `p` to move, `d` squads on (alpha-beta, the camps best first).
function search(pm, p, me, d, a, b, until) {
  const f = squadFuture(pm), res = troopResult(troopTally(pm.f.length, pm.c, pm.own, pm.num, f), f.length);
  if (res.win) return res.win === me ? 1 + 0.01 * d : -1 - 0.01 * d;
  if (!d || !f.length || (until && until() <= 0)) return troopEval(pm.f.length, pm.c, pm.own, pm.num, f, f, me);
  let kids = squadMoves(pm).map(i => after(pm, i, p));
  if (d > 1) kids = kids.map(k => ({ k, v: evalOf(k, p) })).sort((x, y) => y.v - x.v).map(x => x.k);
  let best = p === me ? -9 : 9;
  for (const k of kids) {
    const v = search(k, other(p), me, d - 1, a, b, until);
    if (p === me) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); b = Math.min(b, v); }
    if (a >= b) break;
  }
  return best;
}
export function best(pm, me, rng, style, ctx = {}) {
  const level = ctx.level || 'normal', left = squadFuture(pm).length, d = level === 'hard' ? (left <= 7 ? 7 : DEPTH.hard) : DEPTH[level] || 1;
  let opts = [];
  const rank = squadMoves(pm).map(i => ({ i, v: evalOf(after(pm, i, me), me) })).sort((x, y) => y.v - x.v);
  if (d === 1) opts = rank;
  else { let a = -9; for (const { i } of rank) { const v = search(after(pm, i, me), other(me), me, d - 1, a - 1e-9, 9, ctx.until); if (opts.length && ctx.until && ctx.until() <= 0) break; opts.push({ i, v }); a = Math.max(a, v); } }   // (out of time: the camp being weighed is dropped, so only whole answers are compared)
  const top = Math.max(...opts.map(o => o.v)), c = opts.filter(o => o.v > top - 1e-6);
  return { move: c[randInt(rng, c.length)].i };
}
// A careless squad: any camp but the good one.
export function worse(pm, me, rng, ctx = {}) {
  const c = squadMoves(pm).filter(i => i !== ctx.best);
  return c.length ? c[randInt(rng, c.length)] : null;
}
