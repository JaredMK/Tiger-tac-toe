// Paint Mix: the computer's play. It knows what every recipe the bowl can hold mixes to (rules.js paintAll, paintMix); its
// level is its eye for color: how many of those mixes it weighs against its target before it takes the nearest of them
// (`aiSee`, a share of them all, drawn at random: Normal 4%, a dozen or so; Easy 2%, a handful, so a rough one; Hard 7%,
// some fifty: at 100% it would mix every target exactly and take every square in three mixes, which nobody could answer).
import { movesPerTurn } from '../../core/tune.js';
import { PM_KEYS, paintAll, paintCfg, paintMatch, paintMix, paintOpen, paintTarget, paintWaits } from './rules.js';

const MIXED = {};                                                  // every recipe's color, by bowl size (worked out once)
function mixes(max) { return MIXED[max] || (MIXED[max] = paintAll(max).map(m => ({ m, c: paintMix(m) }))); }
const steps = (a, b) => PM_KEYS.reduce((s, k) => s + Math.abs(a[k] - b[k]), 0);   // squirts put in and taken out to turn one recipe into the other
const WORTH = 1.5, WORTH2 = 2.2;                                                // what a mix makes on average at Normal with the default bands (tests/sim/paintmix.sim.js: 12 points in 7 to 8 mixes); with a second try at the color
export function needs(pm, p) { const c = paintCfg(pm), left = c.target - pm.score[p]; return paintWaits(pm, p) ? 1 : left <= 0 ? 0 : Math.max(1, left / ((movesPerTurn(pm) > 1 ? WORTH2 : WORTH) * c.bands[0][1] / 3)); }
export function best(pm, me, rng, style, ctx) {
  if (paintWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = paintCfg(pm), level = (ctx && ctx.level) || 'normal', see = Math.max(1, Math.min(100, c.see[level] || c.see.normal));
  // its own mix open (Mixes per turn): it looks over the same number of small changes to it, and finishes where none it sees is nearer
  const open = paintOpen(pm, me) ? pm.last : null, every = mixes(c.squirts), all = open ? every.filter(x => { const d = steps(x.m, open.m); return d > 0 && d <= 2; }) : every, t = paintTarget(pm, me).c, left = c.target - pm.score[me];
  let pick = null, top = -1;
  const weigh = x => { const v = paintMatch(x.c, t); if (v > top) { top = v; pick = x; } };
  if (see >= 100) { for (const x of all) { weigh(x); if (top === 100) break; } }
  else { const n = Math.max(2, Math.round(every.length * see / 100)); for (let i = 0; i < n; i++) weigh(all[Math.floor(rng() * all.length)]); }
  if (open && top <= open.pct) return { move: 'done', q: open.pts >= left ? 0.7 : 0 };
  const band = c.bands.find(b => top >= b[0]), pts = top === 100 ? c.perfect : band ? band[1] : 0;
  return { move: Object.assign({}, pick.m), q: pts >= left ? 0.7 : left <= c.perfect ? 0.15 : 0 };
}
