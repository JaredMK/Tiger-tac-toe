// Pizza Chef: the computer's play. It cuts anywhere first, then at the even places from there, each cut off by its
// level's error in degrees (a normal spread: `aiErr` at Normal, `aiErrHard`, `aiErrEasy`): a stand-in for a person's eye
// and finger, never a perfect stop.
import { gaussOf, makeRng } from '../../core/random.js';
import { pzBand, pzCfg, pzCuts, pzHand, pzOff, pzPts, pzStart, pzWaits } from './rules.js';

// What a pizza is worth on average to a hand that is `err` degrees off, and how often it is worth `left` or more (a fixed set of tries, kept by settings).
const KEPT = new Map();
export function pzWorth(pm, err) {
  const c = pzCfg(pm), key = JSON.stringify([c, err]); if (KEPT.has(key)) return KEPT.get(key);
  const rng = makeRng('pizza-worth'), pts = []; let m = { ...pm, seed: 1, n: { X: 0, O: 0 }, final: null };
  for (let i = 0; i < 300; i++) { m.n.X = i; const t = pzHand(m, 'X', rng, err, () => gaussOf(rng)); pts.push(pzPts(c, pzBand(c, pzOff(c, pzCuts(c, pzStart(m, 'X'), t))))); }
  const out = { avg: pts.reduce((a, b) => a + b, 0) / pts.length, pts };
  if (KEPT.size > 40) KEPT.clear();
  KEPT.set(key, out); return out;
}
export function needs(pm, p) {
  if (pzWaits(pm, p)) return 1;
  const c = pzCfg(pm), left = c.goal - pm.pts[p];
  return left <= 0 ? 0 : Math.max(1, left / Math.max(0.05, pzWorth(pm, c.ai.normal).avg));
}
export function best(pm, me, rng, style, ctx) {
  if (pzWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = pzCfg(pm), level = (ctx && ctx.level) || 'normal', err = c.ai[level] == null ? c.ai.normal : c.ai[level], left = c.goal - pm.pts[me], w = pzWorth(pm, err).pts;
  return { move: { t: pzHand(pm, me, rng, err, () => gaussOf(rng)) }, q: w.filter(v => v >= left).length / w.length };
}
