// Triple Up: the computer's play, from the board both players see. A tap is worth the tiles it is sure to combine: its
// own group and every chain the tiles already on the board decide (the new tiles are not known yet: a cell filled from
// the top joins nothing, `tupResolve` with no rng). Easy takes the tap worth most now, but for `aiEasy` % taken at
// random. Normal plans two taps ahead within its turn, but for `aiNormal` % taken at random. Hard plans three taps
// ahead and, where the plan ends its turn, takes off `aiHard` % of the best two taps it would leave the other player
// (the board is shared: a pair left ready is a gift), within `ctx.until`.
import { tune } from '../../core/tune.js';
import { TUP, tupArr, tupCfg, tupResolve } from './rules.js';

// What a tap brings on average with good play (tests/sim/tripleup.sim.js).
export const TUP_TAP = 2.6;
// The best run of up to `depth` taps from g: { pts, g: the board after }.
function run(g, n, depth) {
  let best = { pts: 0, g };
  if (depth <= 0) return best;
  for (let c = 0; c < n * n; c++) {
    if (g[c] <= 0 || g[c] >= TUP.cap) continue;
    const r = tupResolve(g, n, 0, c, null);
    if (depth > 1 && !r.pts && !near(r.g, n, c)) continue;         // (a tap that joins nothing and sets nothing up leads nowhere)
    const more = depth > 1 ? run(r.g, n, depth - 1) : { pts: 0, g: r.g };
    if (r.pts + more.pts > best.pts) best = { pts: r.pts + more.pts, g: more.g };
  }
  return best;
}
// Does the tile at c touch a tile of its value, or one a tap short of it?
function near(g, n, c) {
  const x = c % n, v = g[c];
  for (const d of [c - n, c + n, x > 0 ? c - 1 : -1, x < n - 1 ? c + 1 : -1]) if (d >= 0 && d < n * n && g[d] > 0 && (g[d] === v || g[d] === v + 1 || g[d] + 1 === v)) return true;
  return false;
}
export function needs(pm, p) { const c = tupCfg(pm), left = c.target - pm.pts[p]; return pm.final ? 1 : left <= 0 ? 0 : Math.max(1, left / (TUP_TAP * c.taps)); }
export function best(pm, me, rng, style, ctx) {
  const c = tupCfg(pm), level = (ctx && ctx.level) || 'normal', n = pm.n, g = tupArr(pm.b), fin = pm.final, t = tune(pm);
  const need = fin && fin.by === me ? 0 : fin ? fin.pts + 1 - pm.pts[me] : c.target - pm.pts[me];
  const until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const taps = pm.run && pm.run.by === me ? pm.run.left : c.taps;
  const open = []; for (let i = 0; i < n * n; i++) if (g[i] < TUP.cap) open.push(i);
  if (!open.length) return { move: null, q: 0 };
  const num = (k, d) => (Number.isFinite(Number(t[k])) ? Number(t[k]) : d);
  const depth = Math.min(taps, level === 'hard' ? 3 : 2);
  const all = open.map(cell => { const r = tupResolve(g, n, 0, cell, null), more = depth > 1 ? run(r.g, n, depth - 1) : { pts: 0, g: r.g }; return { m: cell, now: r.pts, pts: r.pts + more.pts, g: more.g }; });
  const out = e => ({ move: e.m, q: e.now >= need ? 1 : e.pts >= need ? 0.6 : 0 });
  const top = (list, val) => { let b = -Infinity, pick = []; for (const e of list) { const v = val(e); if (v > b + 1e-9) { b = v; pick = [e]; } else if (Math.abs(v - b) <= 1e-9) pick.push(e); } return pick[Math.floor(rng() * pick.length)]; };
  const slip = level === 'easy' ? num('aiEasy', 22) : level === 'normal' ? num('aiNormal', 10) : 0;
  if (rng() * 100 < slip) return out(all[Math.floor(rng() * all.length)]);
  // (ties: the points sooner, so a win is never put off)
  if (level !== 'hard' || depth < taps) return out(top(all, e => e.pts + e.now * 0.01));
  const win = all.filter(e => e.pts >= need);
  if (win.length) return out(top(win, e => e.now));
  const w = num('aiHard', 60) / 100, back = Math.min(2, c.taps); let seen = 0;
  all.sort((a, b) => b.pts - a.pts);
  for (const e of all) {
    if (seen >= 10 || (until && seen >= 3 && until() <= 0)) break;
    e.v = e.pts - w * run(e.g, n, back).pts; seen++;
  }
  const mean = seen ? all.slice(0, seen).reduce((s, e) => s + (e.v - e.pts), 0) / seen : 0;
  return out(top(all, e => (e.v != null ? e.v : e.pts + mean) + e.now * 0.01));
}
