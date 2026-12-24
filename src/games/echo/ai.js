// Echo: the computer's play. It bets, then repeats the pattern right as often as its length allows.
import { tune } from '../../core/tune.js';
import { echoCfg } from './rules.js';

const num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
const SUF = { easy: 'Easy', hard: 'Hard' };
// A level's hand: how often it repeats the smallest bet right, how much less often for each step more, and how far
// from its best bet it strays (the admin's settings).
function hand(pm, lv) {
  const t = tune(pm), s = SUF[lv] || '', d = lv === 'easy' ? [85, 9, 4] : lv === 'hard' ? [98, 5, 0] : [94, 7, 2];
  return { pass: num(t['aiPass' + s], d[0]) / 100, drop: num(t['aiDrop' + s], d[1]) / 100, wild: num(t['aiWild' + s], d[2]) };
}
export const echoOdds = (pm, lv, n) => { const h = hand(pm, lv), c = echoCfg(tune(pm)); return Math.max(0.03, Math.min(0.99, h.pass - h.drop * (n - c.lo))); };
// The bet worth most on average, never more than it needs to win.
function bestBet(pm, lv, need) {
  const c = echoCfg(tune(pm)); let b = c.lo, bv = -1;
  for (let n = c.lo; n <= c.hi; n++) { const v = Math.min(n, need) * echoOdds(pm, lv, n); if (v > bv + 1e-9) { bv = v; b = n; } }
  return { n: b, v: bv };
}
const left = (pm, p) => Math.max(1, echoCfg(tune(pm)).target - ((pm.pts && pm.pts[p]) || 0));
export function needs(pm, p) {
  const need = left(pm, p), far = bestBet(pm, 'normal', 99);
  return Math.max(1, need / Math.max(0.5, far.v));
}
export function best(pm, me, rng, style, ctx) {
  const lv = (ctx && ctx.level) || 'normal', c = echoCfg(tune(pm)), need = left(pm, me);
  if (pm.bet && pm.bet.by === me) {                              // the attempt (its taps come from the pattern itself: core/ai.js cpuEcho)
    const q = echoOdds(pm, lv, pm.bet.n);
    return { move: { echo: rng() < q ? 'pass' : 'fail', at: rng() }, q: pm.bet.n >= need ? q : 0 };
  }
  const b = bestBet(pm, lv, need), w = hand(pm, lv).wild;
  let n = b.n + (w ? Math.round((rng() * 2 - 1) * w) : 0);
  n = Math.max(c.lo, Math.min(c.hi, n));
  return { move: { bet: n }, q: n >= need ? echoOdds(pm, lv, n) : 0 };
}
