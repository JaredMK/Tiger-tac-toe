// Paint Mix: the computer's play. It knows what every recipe the bowl can hold mixes to (rules.js paintAll, paintMix); its
// level is its eye for color: how many of those mixes it weighs against its target before it takes the nearest of them
// (`aiSee`, a share of them all, drawn at random: Normal 4%, a dozen or so; Easy 2%, a handful, so a rough one; Hard 7%,
// some fifty: at 100% it would mix every target exactly and take every square in three mixes, which nobody could answer).
import { movesPerTurn } from '../../core/tune.js';
import { paintAll, paintCfg, paintMatch, paintMix, paintTarget, paintWaits } from './rules.js';

const MIXED = {};                                                  // every recipe's color, by bowl size (worked out once)
function mixes(max) { return MIXED[max] || (MIXED[max] = paintAll(max).map(m => ({ m, c: paintMix(m) }))); }
const WORTH = 1.5;                                                // what a mix makes on average at Normal with the default bands (tests/sim/paintmix.sim.js: 12 points in 7 to 8 mixes)
export function needs(pm, p) { const c = paintCfg(pm), left = c.target - pm.score[p]; return paintWaits(pm, p) ? 1 : left <= 0 ? 0 : Math.max(1, left / (WORTH * movesPerTurn(pm) * c.bands[0][1] / 3)); }
export function best(pm, me, rng, style, ctx) {
  if (paintWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = paintCfg(pm), level = (ctx && ctx.level) || 'normal', see = Math.max(1, Math.min(100, c.see[level] || c.see.normal));
  const all = mixes(c.squirts), t = paintTarget(pm, me).c, left = c.target - pm.score[me];
  let pick = null, top = -1;
  const weigh = x => { const v = paintMatch(x.c, t); if (v > top) { top = v; pick = x; } };
  if (see >= 100) { for (const x of all) { weigh(x); if (top === 100) break; } }
  else { const n = Math.max(2, Math.round(all.length * see / 100)); for (let i = 0; i < n; i++) weigh(all[Math.floor(rng() * all.length)]); }
  const band = c.bands.find(b => top >= b[0]), pts = top === 100 ? c.perfect : band ? band[1] : 0;
  return { move: Object.assign({}, pick.m), q: pts >= left ? 0.7 : left <= c.perfect ? 0.15 : 0 };
}
