// Page Turner: the computer's play. It judges where the target lies in the book by eye, off by a normal spread of
// `aiErr` % of the book at Normal (`aiErrHard` at Hard, `aiErrEasy` at Easy), then flips there: one long hold and a tap
// or two (`ptHoldsFor`), so its attempt replays as a person's would. A stand-in for an eye, never a sure page.
import { gaussOf } from '../../core/random.js';
import { ptCfg, ptHoldsFor, ptStart, ptTarget, ptWaits } from './rules.js';

function within(w, sd) {                                         // the chance a normal error of spread sd lands within w either way
  if (sd <= 0) return 1;
  const x = w / (sd * Math.SQRT2), k = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x);
}
export function ptWorth(c, sd) { const w = c.b.map(b => within(b, sd)); return c.p[0] * w[0] + c.p[1] * (w[1] - w[0]) + c.p[2] * (w[2] - w[1]); }
export function needs(pm, p) {
  const c = ptCfg(pm), left = c.goal - pm.pts[p];
  if (ptWaits(pm, p)) return 1;
  return left <= 0 ? 0 : Math.max(1, left / Math.max(0.05, ptWorth(c, c.ai.normal)));
}
export function best(pm, me, rng, style, ctx) {
  if (ptWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = ptCfg(pm), level = (ctx && ctx.level) || 'normal', sd = c.ai[level] == null ? c.ai.normal : c.ai[level];
  const target = ptTarget(pm, me), start = ptStart(pm, me), page = target + gaussOf(rng) * sd / 100 * c.pages;
  const s = Math.max(1, Math.min(c.leaves - 1, Math.round(page / 2)));
  const left = c.goal - pm.pts[me], w = c.b.map(b => within(b, sd));
  const q = left <= c.p[2] ? w[2] : left <= c.p[1] ? w[1] : left <= c.p[0] ? w[0] : 0;
  return { move: { h: ptHoldsFor(c, s - start, 300 + Math.floor(rng() * 500), Math.floor(rng() * 3)) }, q };
}
