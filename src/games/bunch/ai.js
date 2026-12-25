// Bunch Pop: the computer's play, from the board both players see. A tap is worth the blocks it pops. Easy and
// Normal take the biggest bunch they notice (each bunch noticed `aiEasy` / `aiNormal` % of the time). Hard looks
// through the rest of its own turn on the blocks it knows (a block still to drop in is unknown and joins nothing) and
// takes off `aiHard` % of the biggest bunch it would leave the other player, within `ctx.until`.
import { bunchAll, bunchArr, bunchCfg, bunchDrop } from './rules.js';

// What one tap brings on average with the biggest bunch taken (tests/sim/bunch.sim.js), by the colors on the board.
export const BUNCH_AVG = { 3: 9, 4: 5.2, 5: 3.7, 6: 3 };
const avgTurn = (pm, c) => (BUNCH_AVG[pm.kinds] || 3.7) * c.moves;
export function needs(pm, p) {
  const c = bunchCfg(pm), fin = pm.final;
  if (fin) return 1;
  const left = c.target - pm.pts[p];
  return left <= 0 ? 0 : Math.max(1, left / avgTurn(pm, c));
}
const biggest = (g, n, min) => { const a = bunchAll(g, n, min); return a.length ? a[0].cells.length : 0; };
// The best the rest of a turn can bring on the board known: `left` taps of mine, then what is left for the other side.
function ahead(g, n, min, left, w, wide) {
  if (left <= 0) return -w * biggest(g, n, min);
  const all = bunchAll(g, n, min).slice(0, wide);
  if (!all.length) return 0;
  let b = -Infinity;
  for (const e of all) { const v = e.cells.length + ahead(bunchDrop(g, n, e.cells, null).g, n, min, left - 1, w, Math.max(2, wide >> 1)); if (v > b) b = v; }
  return b;
}
export function best(pm, me, rng, style, ctx) {
  const c = bunchCfg(pm), level = (ctx && ctx.level) || 'normal', n = pm.n, g = bunchArr(pm.b), fin = pm.final;
  const mine = !!(pm.run && pm.run.by === me);
  if (fin && fin.by === me && !mine) return { move: 0, q: 1 };       // never answered: any tap takes the square
  const all = bunchAll(g, n, c.min).map(e => ({ k: e.k, cells: e.cells, pts: e.cells.length }));
  if (!all.length) return { move: mine ? 'end' : null, q: 0 };
  const left = (mine ? pm.run.left : c.moves) - 1;                   // taps still mine after this one
  const need = fin && fin.by !== me ? fin.pts + 1 - pm.pts[me] : c.target - pm.pts[me];
  const until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const out = e => ({ move: e.cells[Math.floor(rng() * e.cells.length)], q: e.pts >= need ? 1 : need - e.pts <= avgTurn(pm, c) ? 0.3 : 0 });
  const top = (list, val) => { let b = -Infinity, pick = []; for (const e of list) { const v = val(e); if (v > b + 1e-9) { b = v; pick = [e]; } else if (Math.abs(v - b) <= 1e-9) pick.push(e); } return pick[Math.floor(rng() * pick.length)]; };
  // the bunches this level notices: each with its level's chance, one at least
  const seen = share => { const l = all.filter(() => rng() * 100 < share); return l.length ? l : [all[Math.floor(rng() * all.length)]]; };
  if (level === 'easy') return out(top(seen(c.aiEasy), e => e.pts));
  if (level !== 'hard') return out(top(seen(c.aiNormal), e => e.pts));
  if (all[0].pts >= need) return out(all[0]);
  const w = (fin ? 0 : c.aiHard) / 100; let n0 = 0;                // (an answer is one turn: all it can get)
  for (const e of all) {
    if (until && n0 >= 3 && until() <= 0) break;
    e.v = e.pts + ahead(bunchDrop(g, n, e.cells, null).g, n, c.min, Math.min(left, 2), w, 6); n0++;
  }
  const mean = n0 ? all.slice(0, n0).reduce((s, e) => s + (e.v - e.pts), 0) / n0 : 0;
  return out(top(all, e => (e.v != null ? e.v : e.pts + mean)));
}
// A weaker move: a tap on any other bunch.
export function worse(pm, me, rng) {
  const all = bunchAll(bunchArr(pm.b), pm.n, bunchCfg(pm).min);
  return all.length ? all[Math.floor(rng() * all.length)].k : null;
}
