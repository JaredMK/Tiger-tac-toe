// Stop Watch: the computer's play. It counts in its head and taps off the target by an error that grows with the
// target (Weber's law: a person's sense of time is off by about the same share of it whatever its length): a normal
// spread of `aiErr` % of the target at Normal, `aiErrHard` at Hard, `aiErrEasy` (7) at Easy. A stand-in for a person's
// counting, never a perfect stop.
import { gaussOf } from '../../core/random.js';
import { stwCfg, stwTarget, stwWaits } from './rules.js';

function within(w, sd) {                                         // the chance a normal error of spread sd lands within w either way
  if (sd <= 0) return 1;
  const x = w / (sd * Math.SQRT2), k = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x);
}
// The points an attempt makes on average with a spread of sd %.
export function stwWorth(c, sd) { const w = c.b.map(b => within(b, sd)); return c.p[0] * w[0] + c.p[1] * (w[1] - w[0]) + c.p[2] * (w[2] - w[1]); }
export function needs(pm, p) {
  const c = stwCfg(pm), left = c.goal - pm.pts[p];
  if (stwWaits(pm, p)) return 1;
  return left <= 0 ? 0 : Math.max(1, left / Math.max(0.05, stwWorth(c, c.ai.normal)));
}
export function best(pm, me, rng, style, ctx) {
  if (stwWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = stwCfg(pm), level = (ctx && ctx.level) || 'normal', sd = c.ai[level] == null ? c.ai.normal : c.ai[level];
  const target = stwTarget(pm, me), ms = Math.max(0, Math.min(target * 1000 + 2999, Math.round(target * 1000 * (1 + gaussOf(rng) * sd / 100))));
  const left = c.goal - pm.pts[me], w = c.b.map(b => within(b, sd));
  const q = left <= c.p[2] ? w[2] : left <= c.p[1] ? w[1] : left <= c.p[0] ? w[0] : 0;
  return { move: { ms }, q };
}
