// Top Cup: the computer's play. A position is scored by the rows still open to each side (`score`: a row holding
// only one side's top cups counts by how many, a little more for big cups, which are harder to cover), plus the big
// cups still in hand. Every level takes a win it sees and never hands the square over where another move will do.
// Each level's play is its settings (meta.js TUNE, Computer: Easy / Normal / Hard): whether it blocks a row the other
// side could finish next move (`aiBlock<Level>`), how many moves ahead it searches (`aiLook<Level>`: 1 its best move
// by score, 2 and more a search of the replies, within `ctx.until`) how loosely it judges (`aiLoose<Level>`: any move within that many points of its best is as good to it, so it does
// not play the same game every time) and its mistakes (`aiMiss<Level>`: any legal move).
// It reads the stacks as the record has them: it never forgets what a cup covers.
import { other } from '../../core/util.js';
import { tune } from '../../core/tune.js';
import { TC_LINES, tcMoves, tcTop, tcTry } from './rules.js';

const W = [0, 1, 5, 40];
export function score(pos, me) {
  let s = 0; const o = other(me), tops = pos.cells.map(tcTop);
  for (const l of TC_LINES) {
    let a = 0, b = 0, sa = 0, sb = 0;
    for (const i of l) { const t = tops[i]; if (!t) continue; if (t.p === me) { a++; sa += t.s; } else { b++; sb += t.s; } }
    if (a && !b) s += W[a] + sa * 0.3; else if (b && !a) s -= (W[b] + sb * 0.3) * 1.1;
  }
  for (let k = 0; k < pos.sizes; k++) s += (pos.hand[me][k] - pos.hand[o][k]) * (k + 1) * 0.5;
  const c = tops[4]; if (c) s += (c.p === me ? 1 : -1) * c.s * 0.4;
  return s;
}
const after = (pos, r) => ({ sizes: pos.sizes, lift: pos.lift, cells: r.cells, hand: r.hand });
// Every move of p with what it comes to, best first by the score after it (a win first, a square handed over last).
function ranked(pos, p) {
  const out = [];
  for (const m of tcMoves(pos, p)) { const r = tcTry(pos, p, m); if (!r) continue; out.push({ m, r, v: r.w === p ? 1e6 : r.w ? -1e6 : score(after(pos, r), p) }); }
  out.sort((x, y) => y.v - x.v); return out;
}
function canWin(pos, p) { for (const m of tcMoves(pos, p)) { const r = tcTry(pos, p, m); if (r && r.w === p) return true; } return false; }
// The search: the value of pos for `me` with p to move, `d` moves deep (alpha-beta; out of time: the score as it stands).
function search(pos, p, me, d, a, b, until) {
  if (d <= 0 || (typeof until === 'function' && until() <= 0)) return score(pos, me);
  const all = ranked(pos, p); if (!all.length) return score(pos, me);
  let best = p === me ? -Infinity : Infinity;
  for (const x of all) {
    const v = x.r.w ? (x.r.w === me ? 1e5 + d : -1e5 - d) : search(after(pos, x.r), other(p), me, d - 1, a, b, until);
    if (p === me) { if (v > best) best = v; if (best > a) a = best; } else { if (v < best) best = v; if (best < b) b = best; }
    if (a >= b) break;
  }
  return best;
}
// The moves a side still needs: three, less the cups it has on top in its best open row.
export function needs(pm, p) {
  let most = 0; const tops = pm.cells.map(tcTop);
  for (const l of TC_LINES) { let a = 0, b = 0; for (const i of l) { const t = tops[i]; if (t) { if (t.p === p) a++; else b++; } } if (!b) most = Math.max(most, a); }
  return Math.max(1, 3 - most);
}
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export const LOOK = { easy: 1, normal: 1, hard: 3 }, BLOCK = { easy: 'on', normal: 'on', hard: 'on' }, LOOSE = { easy: 8, normal: 2, hard: 1 };
export function levelCfg(pm, level) {
  const t = tune(pm), L = LV[level] ? level : 'normal', k = LV[L], v = Number(t['aiLook' + k]), ls = Number(t['aiLoose' + k]);
  return { look: Number.isFinite(v) && v >= 1 ? Math.min(5, Math.round(v)) : LOOK[L], block: (t['aiBlock' + k] || BLOCK[L]) === 'on', loose: t['aiLoose' + k] != null && t['aiLoose' + k] !== '' && Number.isFinite(ls) ? Math.max(0, ls) : LOOSE[L] };
}
export function best(pm, me, rng, style, ctx) {
  const level = (ctx && ctx.level) || 'normal', cfg = levelCfg(pm, level), o = other(me), all = ranked(pm, me);
  if (!all.length) return { move: 'pass', q: 0 };
  const out = x => ({ move: x.m, q: x.r.w === me ? 1 : 0.05 });
  if (all[0].r.w === me) return out(all[0]);
  const live = all.filter(x => !x.r.w);
  if (!live.length) return out(all[0]);
  const safe = cfg.block ? live.filter(x => !canWin(after(pm, x.r), o)) : live, pool = safe.length ? safe : live;
  if (cfg.look > 1) for (const x of pool) x.v = search(after(pm, x.r), o, me, cfg.look - 1, -Infinity, Infinity, ctx && ctx.until) + x.v * 0.001;
  const top = Math.max(...pool.map(x => x.v)), tops = pool.filter(x => x.v >= top - cfg.loose - 1e-9);
  return out(tops[Math.floor(rng() * tops.length)]);
}
