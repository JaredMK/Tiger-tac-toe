// King of the Ring: the computer's play. It tries candidate throws through the rules' own motion (rkTry) and keeps
// the one that leaves it best off, then throws it with an error of its level's size on the angle and the power (a
// normal spread: the error stands in for a player's eye and finger).
// The candidates (rkCands): from five places along the line, a draw to the ring's middle and to four points round it
// (the power that stops a stone alone exactly there), and a hit on every stone of the other player's (through its
// middle and a little to each side, at two powers). A throw is worth (rkWorth): the square everything; else its
// stones in the ring less theirs, a little for its stones near the middle and for theirs far from it.
// Easy: a handful of the candidates and a big error. Normal: all of them. Hard: also weighs its best few over
// unsteady throws (its own error either way), so it prefers the throw that forgives it, within ctx.until.
import { gaussOf } from '../../core/random.js';
import { other } from '../../core/util.js';
import { RK, rkCfg, rkCount, rkIn, rkOwner, rkReach, rkTry } from './rules.js';

const left = until => (typeof until === 'function' ? until() : Infinity);
const RAD10 = 1800 / Math.PI;
const clampA = a => Math.max(RK.a0, Math.min(RK.a1, Math.round(a)));
// The power that stops a stone alone after `d` units.
export function rkPowerFor(c, d) { let lo = 1, hi = 100; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (rkReach(c, m) < d) lo = m; else hi = m; } return Math.max(1, Math.min(100, Math.round(hi))); }
export function rkCands(c, st, me) {
  const out = [], xs = [30, 40, 50, 60, 70], o = me === 'X' ? 2 : 1, q = c.ringR * 0.5;
  const draws = [[RK.cx, RK.cy], [RK.cx - q, RK.cy], [RK.cx + q, RK.cy], [RK.cx, RK.cy - q], [RK.cx, RK.cy + q]];
  for (const x of xs) for (const t of draws) { const dx = t[0] - x, dy = t[1] - RK.y0; out.push({ x, a: clampA(Math.atan2(dy, dx) * RAD10), p: rkPowerFor(c, Math.sqrt(dx * dx + dy * dy)) }); }
  for (const s of st) {
    if (s[2] !== o) continue;
    for (const x of xs) for (const off of [0, -c.rs * 0.7, c.rs * 0.7]) { const dx = s[0] + off - x, dy = s[1] - RK.y0, a = clampA(Math.atan2(dy, dx) * RAD10), d = Math.sqrt(dx * dx + dy * dy); for (const add of [18, 45]) out.push({ x, a, p: rkPowerFor(c, d + add) }); }
  }
  return out;
}
export function rkWorth(c, r, me) {
  if (r.w) return r.w === me ? 100000 - r.steps : -100000;
  let v = 100 * (r.n[me] - r.n[other(me)]);
  for (const s of r.st) { const d = Math.sqrt((s[0] - RK.cx) ** 2 + (s[1] - RK.cy) ** 2), mine = rkOwner(s) === me; if (rkIn(c, s)) v += (mine ? 1 : -1) * 12 * (1 - d / c.ringR); else v += (mine ? 1 : -1) * 3 * Math.max(0, 1 - (d - c.ringR) / 30); }
  return v;
}
export function needs(pm, p) { const c = rkCfg(pm), n = rkCount(c, pm.st); return Math.max(1, c.goal - n[p]) + 0.7 * n[other(p)]; }
const LV = { easy: ['aiAngEasy', 'aiPowEasy'], normal: ['aiAng', 'aiPow'], hard: ['aiAngHard', 'aiPowHard'] };
export function best(pm, me, rng, style, ctx) {
  const c = rkCfg(pm), level = LV[ctx && ctx.level] ? ctx.level : 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const err = [Number(c.t[LV[level][0]]) || 0, Number(c.t[LV[level][1]]) || 0];
  let cands = rkCands(c, pm.st, me);
  if (level === 'easy') { const few = []; for (let i = 0; i < 6 && cands.length; i++) few.push(cands.splice(Math.floor(rng() * cands.length), 1)[0]); cands = few; }
  const scored = [];
  for (const m of cands) { if (scored.length && left(until) <= 0) break; scored.push({ m, v: rkWorth(c, rkTry(c, pm.st, me, m, false), me) }); }
  scored.sort((a, b) => b.v - a.v);
  let pick = scored[0];
  if (level === 'hard') {                                           // its best few, each over throws a little off either way
    let bv = -Infinity;
    for (const s of scored.slice(0, 6)) {
      if (left(until) <= 0) break;
      let v = s.v * 2;
      for (const [da, dp] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const m2 = { x: s.m.x, a: clampA(s.m.a + da * err[0] * 10), p: Math.max(1, Math.min(100, Math.round(s.m.p + dp * err[1]))) }; v += Math.max(-400, Math.min(400, rkWorth(c, rkTry(c, pm.st, me, m2, false), me))); }
      if (v > bv) { bv = v; pick = s; }
    }
  }
  const a = clampA(pick.m.a + gaussOf(rng) * err[0] * 10), p = Math.max(5, Math.min(100, Math.round(pick.m.p + gaussOf(rng) * err[1])));
  const n = rkCount(c, pm.st);
  return { move: { x: pick.m.x, a, p }, q: n[me] >= c.goal - 1 ? 0.45 : 0.05 };
}
