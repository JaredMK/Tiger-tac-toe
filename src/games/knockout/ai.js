// Knockout: the computer's play. It tries candidate flicks through the rules' own motion (koRun) and keeps the one
// that leaves it best off, then flicks it with an error of its level's size on the angle and the power (a normal
// spread: the error stands in for a player's eye and finger).
// The candidates (koCands): each of its discs at each of the other player's (through its middle and a little to each
// side, at three powers). A flick is worth (koWorth): the square everything; else the discs it has left less theirs,
// a little for its own discs near the middle of the table and for theirs near the edge.
// Easy: a handful of the candidates and a big error. Normal: all of them. Hard: weighs its best few over unsteady
// flicks too (its own error either way), so it prefers the flick that forgives it, within ctx.until.
import { gaussOf } from '../../core/random.js';
import { other } from '../../core/util.js';
import { KO, koCfg, koCfgFor, koCount, koEnd, koMine, koRun, koSide } from './rules.js';

const left = until => (typeof until === 'function' ? until() : Infinity);
const RAD10 = 1800 / Math.PI;
const wrap = a => ((Math.round(a) % 3600) + 3600) % 3600;
export function koCands(c, ds, me, powers) {
  const out = [], o = other(me);
  for (const k of koMine(c, ds, me)) for (const j of koMine(c, ds, o)) for (const off of [0, -0.5, 0.5]) {
    const dx = ds[j][0] - ds[k][0], dy = ds[j][1] - ds[k][1], d = Math.sqrt(dx * dx + dy * dy) || 1, tx = ds[j][0] - dy / d * off * c.rd, ty = ds[j][1] + dx / d * off * c.rd;
    for (const p of powers) out.push({ k, a: wrap(Math.atan2(ty - ds[k][1], tx - ds[k][0]) * RAD10), p });
  }
  return out;
}
export function koWorth(c, r, me) {
  const end = koEnd(c, r.ds, me);
  if (end) return end === 'draw' ? -50 : end === me ? 100000 - r.steps : -100000;
  const n = koCount(c, r.ds); let v = 100 * (n[me] - n[other(me)]);
  r.ds.forEach((d, i) => { if (!d) return; const e = Math.sqrt((d[0] - KO.c) ** 2 + (d[1] - KO.c) ** 2) / c.R; v += (koSide(c, i) === me ? -1 : 1) * 14 * e * e; });
  return v;
}
export function needs(pm, p) { const c = koCfg(pm), n = koCount(c, pm.ds); return Math.max(1, n[other(p)] * 1.6 + (n[other(p)] - n[p]) * 0.5); }
const LV = { easy: ['aiAngEasy', 'aiPowEasy'], normal: ['aiAng', 'aiPow'], hard: ['aiAngHard', 'aiPowHard'] };
export function best(pm, me, rng, style, ctx) {
  const c = koCfgFor(pm, me), level = LV[ctx && ctx.level] ? ctx.level : 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const err = [Number(c.t[LV[level][0]]) || 0, Number(c.t[LV[level][1]]) || 0];
  let cands = koCands(c, pm.ds, me, level === 'hard' ? [100, 80, 62, 46] : [100, 75, 50]);
  if (level === 'easy') { const few = []; for (let i = 0; i < 9 && cands.length; i++) few.push(cands.splice(Math.floor(rng() * cands.length), 1)[0]); cands = few; }
  const scored = [];
  for (const m of cands) { if (scored.length && left(until) <= 0) break; scored.push({ m, v: koWorth(c, koRun(c, pm.ds, m.k, m.a, m.p, false), me) }); }
  scored.sort((a, b) => b.v - a.v);
  let pick = scored[0];
  if (level === 'hard') {
    let bv = -Infinity;
    for (const s of scored.slice(0, 6)) {
      if (left(until) <= 0) break;
      let v = Math.max(-400, Math.min(400, s.v)) * 2;
      for (const [da, dp] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) v += Math.max(-400, Math.min(400, koWorth(c, koRun(c, pm.ds, s.m.k, wrap(s.m.a + da * err[0] * 10), Math.max(1, Math.min(100, Math.round(s.m.p + dp * err[1]))), false), me)));
      if (v > bv) { bv = v; pick = s; }
    }
  }
  const n = koCount(c, pm.ds);
  return { move: { k: pick.m.k, a: wrap(pick.m.a + gaussOf(rng) * err[0] * 10), p: Math.max(10, Math.min(100, Math.round(pick.m.p + gaussOf(rng) * err[1]))) }, q: n[other(me)] === 1 ? 0.4 : 0.05 };
}
