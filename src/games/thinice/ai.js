// Thin Ice: the computer's play. A sheet is scored by room to move (`score`: the tiles each penguin could still reach,
// and the steps it has right now, the other penguin's counted double: fewer steps for them is the way to a trap).
// Every level takes a trap it sees and never traps itself where another move will do. Each level's play is its
// settings (meta.js TUNE): how many turns it looks ahead (`aiLook<Level>`: 1 its best move as the sheet stands, 2 the
// other side's best answer too, 3 its own after that; within ctx.until) and its mistakes (`aiMiss<Level>`: a step and a
// smash at random). To keep the search small it smashes only tiles near either penguin (`near`), unless none is left.
import { other } from '../../core/util.js';
import { tune } from '../../core/tune.js';
import { iceBreaks, iceNear, iceSteps, iceStepsOf, iceTry } from './rules.js';

function reach(pos, from, block) {                                 // the tiles a penguin could still get to
  const seen = new Set([from]), q = [from];
  for (let h = 0; h < q.length; h++) for (const j of iceStepsOf(pos.n, pos.king !== false, pos.tiles, q[h], block)) if (!seen.has(j)) { seen.add(j); q.push(j); }
  return seen.size - 1;
}
export function score(pos, me) {
  const o = other(me), a = pos.at[me], b = pos.at[o], k = pos.king !== false;
  return 2 * iceStepsOf(pos.n, k, pos.tiles, a, b).length - 4 * iceStepsOf(pos.n, k, pos.tiles, b, a).length + 0.5 * reach(pos, a, b) - 0.7 * reach(pos, b, a);
}
const after = (pos, p, r) => ({ n: pos.n, king: pos.king, melt: pos.melt, tiles: r.tiles, at: p === 'X' ? { X: r.s, O: pos.at.O } : { X: pos.at.X, O: r.s } });
// The moves worth a look: every step, each with the tiles to smash that lie within two steps of either penguin.
export function iceMoves(pos, p, wide) {
  const out = [], o = other(p), k = pos.king !== false;
  for (const s of iceSteps(pos, p)) {
    const can = iceBreaks(pos, p, s);
    if (!can.length) { out.push({ s, b: -1 }); continue; }
    let pick = can;
    if (!wide) {
      const near = new Set();
      for (const j of iceNear(pos.n, k, pos.at[o])) { near.add(j); for (const j2 of iceNear(pos.n, k, j)) near.add(j2); }
      for (const j of iceNear(pos.n, k, s)) near.add(j);
      const few = can.filter(i => near.has(i)); if (few.length) pick = few;
    }
    for (const b of pick) out.push({ s, b });
  }
  return out;
}
function ranked(pos, p) {
  const out = [];
  for (const m of iceMoves(pos, p)) { const r = iceTry(pos, p, m); if (!r) continue; out.push({ m, r, v: r.w === p ? 1e6 : r.w ? -1e6 : score(after(pos, p, r), p) }); }
  out.sort((x, y) => y.v - x.v); return out;
}
function search(pos, p, me, d, a, b, until) {
  if (d <= 0 || (typeof until === 'function' && until() <= 0)) return score(pos, me);
  const all = ranked(pos, p).slice(0, 14); if (!all.length) return score(pos, me);
  let best = p === me ? -Infinity : Infinity;
  for (const x of all) {
    const v = x.r.w ? (x.r.w === me ? 1e5 + d : -1e5 - d) : search(after(pos, p, x.r), other(p), me, d - 1, a, b, until);
    if (p === me) { if (v > best) best = v; if (best > a) a = best; } else { if (v < best) best = v; if (best < b) b = best; }
    if (a >= b) break;
  }
  return best;
}
// The turns p still needs: a smash for each step the other penguin has left.
export function needs(pm, p) { return Math.max(1, iceSteps(pm, other(p)).length); }
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' }, LOOK = { easy: 1, normal: 1, hard: 3 }, LOOSE = { easy: 6, normal: 1.5, hard: 0 };
export function best(pm, me, rng, style, ctx) {
  const level = LV[ctx && ctx.level] ? ctx.level : 'normal', t = tune(pm), lk = Number(t['aiLook' + LV[level]]), ls = Number(t['aiLoose' + LV[level]]);
  const look = Number.isFinite(lk) && lk >= 1 ? Math.min(4, Math.round(lk)) : LOOK[level], loose = Number.isFinite(ls) && t['aiLoose' + LV[level]] !== '' ? Math.max(0, ls) : LOOSE[level];
  const all = ranked(pm, me), o = other(me);
  if (!all.length) return { move: { s: iceSteps(pm, me)[0], b: -1 }, q: 0 };
  if (all[0].r.w === me) return { move: all[0].m, q: 1 };
  const live = all.filter(x => !x.r.w), pool = (live.length ? live : all).slice(0, look > 1 ? 16 : 999);
  if (look > 1 && live.length) for (const x of pool) x.v = search(after(pm, me, x.r), o, me, look - 1, -Infinity, Infinity, ctx && ctx.until) + x.v * 0.001;
  const top = Math.max(...pool.map(x => x.v)), tops = pool.filter(x => x.v >= top - loose - 1e-9);
  return { move: tops[Math.floor(rng() * tops.length)].m, q: iceSteps(pm, o).length <= 1 ? 0.5 : 0.05 };
}
