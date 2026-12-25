// Beam Down's computer. Each open planet is a race to the aliens that win it: the fewer a side still needs, the likelier it is
// theirs. A position is worth the chance of getting three of the five that way (`chance`), and a pad what that comes to on
// average over everything the wheel could stop on. Easy and Normal take the pad worth most (with careless pads now and
// then); Hard also weighs the other player's best pad in reply.
import { other } from '../../core/util.js';
import { randInt } from '../../core/random.js';
import { beamBlanks, beamGoal, beamMoves, beamNeed, beamPut, beamResult, beamWheel, beamWon } from './rules.js';

const SHARP = 1.7;
// The chance p ends with the planets that win, with each open planet decided on its own.
function chance(pm, p) {
  const r = beamResult(pm);
  if (r.win) return r.win === p ? 1 : 0;
  if (r.note === 'tie') return 0.5;
  const need = beamNeed(pm), step = (beamWheel(pm) + 1) / 2, q = other(p), goal = beamGoal(pm);
  let d = [1];                                                     // d[k]: the chance of k planets so far
  pm.o.forEach((_, g) => {
    let w = pm.won[g] === p ? 1 : 0;
    if (pm.won[g] === '.') { const a = Math.max(0.35, (need - pm.cnt[p][g]) / step) ** SHARP, b = Math.max(0.35, (need - pm.cnt[q][g]) / step) ** SHARP; w = b / (a + b); }
    const e = Array(d.length + 1).fill(0); d.forEach((v, k) => { e[k] += v * (1 - w); e[k + 1] += v * w; }); d = e;
  });
  return d.reduce((s, v, k) => s + (k >= goal ? v : 0), 0);
}
const over = (pm, i, p, fn) => { const w = beamWheel(pm); const z = beamBlanks(pm); let s = z ? z * fn(pm) : 0; for (let n = 1; n <= w; n++) s += fn(beamPut(pm, i, p, n)); return s / (w + z); };

// The turns p still needs: its nearest planets, a planet at a time, a little less for the ones a shared pad brings together.
export function needs(pm, p) {
  const need = beamNeed(pm), step = (beamWheel(pm) + 1) / 2, k = beamGoal(pm) - beamWon(pm, p);
  if (k <= 0) return 0;
  const open = pm.o.map((_, g) => (pm.won[g] === '.' ? Math.ceil((need - pm.cnt[p][g]) / step) : 9)).sort((a, b) => a - b).slice(0, k);
  return Math.max(1, Math.round(open.reduce((s, v) => s + v, 0) * 0.8));
}
function replied(pm, me) {
  if (beamResult(pm).note) return chance(pm, me);
  let low = 9; for (const j of beamMoves(pm)) low = Math.min(low, over(pm, j, other(me), k => chance(k, me)));
  return low;
}
export function best(pm, me, rng, style, ctx = {}) {
  let opts = beamMoves(pm).map(i => ({ i, v: over(pm, i, me, k => chance(k, me)) })).sort((x, y) => y.v - x.v);
  if (ctx.level === 'hard') { const deep = []; for (const o of opts) { if (deep.length && ctx.until && ctx.until() <= 0) break; deep.push({ i: o.i, v: over(pm, o.i, me, k => replied(k, me)) }); } opts = deep; }
  const top = Math.max(...opts.map(o => o.v)), c = opts.filter(o => o.v > top - 1e-6);
  return { move: c[randInt(rng, c.length)].i };
}
// A careless pad: any but the good one.
export function worse(pm, me, rng, ctx = {}) {
  const c = beamMoves(pm).filter(i => i !== ctx.best);
  return c.length ? c[randInt(rng, c.length)] : null;
}
// Who is ahead, for the main board's pip: more planets, then more aliens on the ones still open.
export function lead(pm) {
  const v = p => beamWon(pm, p) * 100 + pm.cnt[p].reduce((s, n, g) => s + (pm.won[g] === '.' ? n : 0), 0), x = v('X'), o = v('O');
  return x > o ? 'X' : o > x ? 'O' : '';
}
