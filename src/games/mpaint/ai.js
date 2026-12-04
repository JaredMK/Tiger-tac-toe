// Maze Paint: the computer's play. Easy plays Normal's roll with its level's slips (any legal roll: core/ai.js aiSlip,
// the game's own mistake setting). Normal is the plain solver (rules.js mpNext): the roll that paints most now (with
// painting over, a cell taken from the other player counts twice: it is theirs no longer), else the first roll of the
// shortest way to somewhere a roll paints. Hard looks ahead within the time it is given: in a race, every run of its
// next few rolls, each played on by the plain solver to the end, the shortest whole route kept; on a shared maze, every
// way to play out the rolls its turn has left, each weighed by its lead once the other player has made the best turn
// in reply.
import { WAYS, mpBoard, mpCfg, mpCount, mpGain, mpGoal, mpNext, mpPaint, mpRoll } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
export const MP_AI = { perRoll: 2.6, deep: 3, win: 1000 };
export function needs(pm, p) {
  const c = mpCfg(pm), left = Math.max(0, mpGoal(pm, p) - pm.n[p]);
  return Math.max(1, Math.ceil(left / (MP_AI.perRoll * c.rolls)));
}
// A roll's worth on a shared maze: the cells it adds to p's count plus the ones it takes off the other's.
function swing(g, path, p, over) { let v = 0; const o = other(p); for (const q of path) { const ch = g[q]; if (ch === '.') v += 1; else if (over && ch === o) v += 2; } return v; }   // ('x'/'o': dry, nobody's to take)
function normalShared(pm, me, rng, over) {
  const g = pm.mz.S; let top = -1, tied = [];
  for (const d of WAYS) { const path = mpRoll(g, pm.w, pm.h, pm.at[me], d); if (path.length < 2) continue; const v = swing(g, path, me, over); if (v > top) { top = v; tied = [d]; } else if (v === top) tied.push(d); }
  if (top > 0) return tied[Math.floor(rng() * tied.length)];
  return mpNext(g, pm.w, pm.h, pm.at[me], me, over, t => t[Math.floor(rng() * t.length)]) || tied[Math.floor(rng() * tied.length)];
}
// The most p can lead by after `left` more rolls of a turn from this board (their count less the other's), with the
// first roll of the line that does it; a line that takes the square is worth MP_AI.win.
function bestTurn(g, w, h, pos, p, over, left, goal, live) {
  let top = -Infinity, way = null;
  for (const d of WAYS) {
    const path = mpRoll(g, w, h, pos, d); if (path.length < 2) continue;
    const ng = mpPaint(g, path, p, over), n = mpCount(ng, p);
    let v;
    if (n >= goal) v = MP_AI.win + left;
    else if (left > 1 && (!live || live())) v = bestTurn(ng, w, h, path[path.length - 1], p, over, left - 1, goal, live).v;
    else v = n - mpCount(ng, other(p));
    if (v > top) { top = v; way = d; }
  }
  return { v: top, way };
}
function hardShared(pm, me, rng, c, live) {
  const o = other(me), goal = mpGoal(pm, me), left = pm.run && pm.run.by === me ? pm.run.left : c.rolls, w = pm.w, h = pm.h;
  let top = -Infinity, way = null;
  const walk = (g, pos, n, first) => {
    for (const d of WAYS) {
      const path = mpRoll(g, w, h, pos, d); if (path.length < 2) continue;
      const ng = mpPaint(g, path, me, c.over), f = first || d, to = path[path.length - 1];
      let v;
      if (mpCount(ng, me) >= goal) v = MP_AI.win + n;
      else if (n > 1 && live()) { walk(ng, to, n - 1, f); continue; }
      else { const r = live() ? bestTurn(ng, w, h, pm.at[o], o, c.over, c.rolls, goal, live) : { v: mpCount(ng, o) - mpCount(ng, me) }; v = -r.v; }
      v += rng() * 0.01;
      if (v > top) { top = v; way = f; }
    }
  };
  walk(pm.mz.S, pm.at[me], left, null);
  return way;
}
// A race: every run of the next rolls (MP_AI.deep of them), each played on to the end by the plain solver: the first
// roll of the shortest whole route.
function hardRace(pm, me, rng, live) {
  const w = pm.w, h = pm.h, goal = mpGoal(pm, me);
  let top = Infinity, way = null;
  const finish = (g, pos) => { let n = 0; for (; n < 200; n++) { const d = mpNext(g, w, h, pos, me, false); if (!d) break; const path = mpRoll(g, w, h, pos, d); g = mpPaint(g, path, me, false); pos = path[path.length - 1]; } return n; };
  const walk = (g, pos, depth, used, first) => {
    for (const d of WAYS) {
      const path = mpRoll(g, w, h, pos, d); if (path.length < 2) continue;
      const ng = mpPaint(g, path, me, false), f = first || d, to = path[path.length - 1];
      if (mpCount(ng, me) < goal && depth < MP_AI.deep && live()) { walk(ng, to, depth + 1, used + 1, f); continue; }
      const v = used + 1 + (mpCount(ng, me) >= goal ? 0 : finish(ng, to)) + rng() * 0.01;
      if (v < top) { top = v; way = f; }
    }
  };
  walk(mpBoard(pm, me), pm.at[me], 1, 0, null);
  return way;
}
export function best(pm, me, rng, style, ctx) {
  const c = mpCfg(pm), level = (ctx && ctx.level) || 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const race = pm.boards === 'race', over = !race && c.over, live = () => !until || until() > 0;
  let move = null;
  if (level === 'hard') move = race ? hardRace(pm, me, rng, live) : hardShared(pm, me, rng, c, live);
  if (!move) move = race ? mpNext(mpBoard(pm, me), pm.w, pm.h, pm.at[me], me, false, t => t[Math.floor(rng() * t.length)]) : normalShared(pm, me, rng, over);
  if (!move) { const ways = WAYS.filter(d => mpRoll(mpBoard(pm, me), pm.w, pm.h, pm.at[me], d).length > 1); move = ways[Math.floor(rng() * ways.length)] || null; }
  const left = mpGoal(pm, me) - pm.n[me], oleft = mpGoal(pm, other(me)) - pm.n[other(me)];
  return { move, q: Math.max(0.1, Math.min(0.9, 0.5 + (oleft - left) * 0.04)) };
}
