// Tall Order: the computer's play. For each block it waits a moment, finds the next time the sliding block is dead
// on the floor below (rules.js tallAligns) and taps then, early or late by a timing error of its level's size (ms, a
// normal spread: `aiMs` at Normal, `aiMsHard`, `aiMsEasy`): a stand-in for a finger, never a perfect tap. It goes on
// until a block misses or the tower is topped, as a player's run does.
import { gaussOf } from '../../core/random.js';
import { TALL, tallCfg, tallFloors, tallCount, tallTop, tallSpeed, tallAligns, tallDrop } from './rules.js';

// The chance a normal error of spread sd lands within w either way (Abramowitz and Stegun's erf, 7.1.26).
function within(w, sd) {
  if (sd <= 0) return 1;
  const x = w / (sd * Math.SQRT2), k = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x);
}
// A hand of spread sd starting a run on this tower: the floors it adds on average, and its chance of adding `left`
// (each drop expected to lose 0.8 of a spread's travel in width, less what a perfect drop forgives).
export function tallOdds(c, fl, sd, left) {
  let w = tallTop(c, fl).w, p = 1, add = 0, win = 0;
  for (let r = 0; r < 30 && p > 0.01; r++) {
    const v = tallSpeed(c, r) / 1000, ok = within(w / v, sd);
    p *= ok; add += p; if (r + 1 === left) win = p;
    w = Math.max(1, w - Math.max(0, 0.8 * sd * v - c.snap * 0.5));
  }
  return { add, win };
}
export function needs(pm, p) {
  const c = tallCfg(pm), fl = tallFloors(pm), left = c.goal - tallCount(fl, p); if (left <= 0) return 0;
  return Math.max(1, left / Math.max(0.5, tallOdds(c, fl, c.ai.normal, left).add - c.crumble));
}
export function best(pm, me, rng, style, ctx) {
  const c = tallCfg(pm), level = (ctx && ctx.level) || 'normal', sd = c.ai[level] == null ? c.ai.normal : c.ai[level];
  const fl = tallFloors(pm).map(f => f.slice()), t = [], q = tallOdds(c, fl, sd, c.goal - tallCount(fl, me)).win;
  let n = pm.n || 0;
  while (tallCount(fl, me) < c.goal && t.length < TALL.cap - 1) {
    const wait = 320 + rng() * 420, al = tallAligns(c, t.length, tallTop(c, fl), n, TALL.maxMs).filter(v => v >= wait);
    const at = Math.max(0, Math.min(TALL.maxMs, Math.round((al.length ? al[0] : wait) + gaussOf(rng) * sd)));
    const d = tallDrop(c, fl, t.length, n, at); t.push(at); n++;
    if (d.kind === 'miss') break;
    fl.push([d.a, d.w, me]);
  }
  return { move: { t }, q };
}
