// Long Shot: the computer's play. It flies candidate launches through the rules' own flight (lsFly: every angle three
// degrees apart, every power five points apart) and looks at where each ends. Hard takes the launch that still does
// well when its angle and power are a little off (the mean of it and its neighbors); Normal and Easy the one that
// ends farthest. Then the angle is off by a normal spread of `aiAng` degrees and the power by `aiPow` points, by
// level: the error stands in for a player's eye and hand, and a launch a little off misses the bomb it was meant for.
import { gaussOf } from '../../core/random.js';
import { LS, lsCfg, lsFly, lsWaits } from './rules.js';

const AVG = 160;                                                   // (meters a Normal launch gains, about: tests/sim/longshot.sim.js)
const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const worth = (c, f) => f.x;
// Every candidate launch from where `me` stands: [{ a, p, v }] with v where it ends.
export function lsCands(c, pm, me) {
  const out = [], x0 = pm.at[me];
  for (let a = 12; a <= 78; a += 3) for (let p = 40; p <= LS.pmax; p += 5) out.push({ a, p, v: worth(c, lsFly(c, pm.it, x0, { a, p })) });
  return out;
}
export function needs(pm, p) { const c = lsCfg(pm); if (lsWaits(pm, p)) return 1; return Math.max(1, (c.len - pm.at[p]) / AVG); }
export function best(pm, me, rng, style, ctx) {
  if (lsWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = lsCfg(pm), level = (ctx && ctx.level) || 'normal', e = c.ai[level] || c.ai.normal, x0 = pm.at[me], all = lsCands(c, pm, me);
  let pick = all[0];
  if (level === 'hard') {
    const top = all.slice().sort((a, b) => b.v - a.v).slice(0, 8); let bv = -Infinity;
    for (const s of top) {
      let sum = s.v * 2, n = 2;
      for (const [da, dp] of [[-1, 0], [1, 0], [0, -2], [0, 2]]) { sum += worth(c, lsFly(c, pm.it, x0, { a: clampI(s.a + da, LS.amin, LS.amax), p: clampI(s.p + dp, LS.pmin, LS.pmax) })); n++; }
      if (sum / n > bv) { bv = sum / n; pick = s; }
    }
  } else for (const s of all) if (s.v > pick.v) pick = s;
  const left = c.len - x0, q = pick.v >= c.len ? (level === 'hard' ? 0.8 : level === 'easy' ? 0.3 : 0.55) : left < AVG ? 0.2 : 0;
  return { move: { a: clampI(pick.a + gaussOf(rng) * e[0], LS.amin, LS.amax), p: clampI(pick.p + gaussOf(rng) * e[1], LS.pmin, LS.pmax) }, q };
}
