// Palette Duel: the computer's play. It works as a person does: with no good guess on show it looks over some of all
// the mixes the bowl can hold and takes the nearest; once a guess (anyone's) is `NEAR` % or better it changes that one
// by a squirt or two (or more, once four guesses in a row have come no nearer). Its level is its eye: the share of the mixes in front of it that it weighs (`aiEye`, by level).
import { PM_KEYS, paintAll, paintMatch, paintMix } from '../paintmix/rules.js';
import { palBest, palCfg, palGuesses, palRecipe } from './rules.js';

const NEAR = 75;
const MIXED = {};                                                  // every recipe's color, by bowl size (worked out once)
const mixes = max => MIXED[max] || (MIXED[max] = paintAll(max).map(m => ({ m, c: paintMix(m) })));
const steps = (a, b) => PM_KEYS.reduce((s, k) => s + Math.abs(a[k] - b[k]), 0);   // squirts put in and taken out to turn one recipe into the other
// Both players work from the same guesses, so neither is ever ahead: the turns still to come, by how near the nearest guess is.
export function needs(pm, p) { const top = palBest(pm); return !top ? 5 : top.pct >= 95 ? 2 : top.pct >= 85 ? 3 : 4; }
export function best(pm, me, rng, style, ctx) {
  const c = palCfg(pm), level = (ctx && ctx.level) || 'normal', see = Math.max(1, Math.min(100, c.eye[level] || c.eye.normal)), top = palBest(pm);
  const been = new Set(palGuesses(pm).map(q => String(paintMix(palRecipe(q.m))))), fresh = x => !been.has(String(x.c)), all = mixes(c.squirts), from = top && top.pct >= NEAR ? palRecipe(top.m) : null;
  const reach = top ? 2 + Math.floor((palGuesses(pm).length - 1 - palGuesses(pm).indexOf(top)) / 4) : 2;
  let pool = from ? all.filter(x => steps(x.m, from) <= reach && fresh(x)) : all.filter(fresh);
  if (!pool.length) pool = all.filter(fresh);
  const n = Math.max(1, Math.round(pool.length * see / 100));
  let pick = null, v = -1;
  for (let i = 0; i < n; i++) { const j = i + Math.floor(rng() * (pool.length - i)), x = pool[j]; pool[j] = pool[i]; pool[i] = x; const q = paintMatch(x.c, pm.t); if (q > v) { v = q; pick = x; } }
  return { move: Object.assign({}, pick.m), q: v >= c.need ? 0.7 : top && top.pct >= 90 ? 0.2 : 0.05 };
}
