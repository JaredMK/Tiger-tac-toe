// Reversi: the computer's play. Each level looks a set number of moves ahead (its settings, aiLook<Level>): Easy one,
// its move alone by the discs, the corners and the moves each side is left (0: the most discs flipped), with its level's slips (a random legal move: core/ai.js
// aiSlip, the game's own mistake setting); Normal its move and the reply, by the discs, the corners and the moves each
// side is left; Hard on the 4 by 4 board to the very end (it is small enough to play out), on 6 by 6 at most four
// moves deep, within the time it is given, with a few slips of its own so that it can be beaten.
import { revCount, revFlips, revMoves } from './rules.js';
import { tune } from '../../core/tune.js';

const other = p => (p === 'X' ? 'O' : 'X');
export function needs(pm, p) {
  const left = pm.cells.reduce((s, v) => s + (v ? 0 : 1), 0), lead = revCount(pm.cells, p) - revCount(pm.cells, other(p));
  return Math.max(1, left / 2 + (lead < 0 ? 1 : 0));           // (about half the empty squares are this player's still to fill; one more for the side behind)
}
const play = (cells, n, p, k) => { const c = cells.slice(); c[k] = p; for (const f of revFlips(cells, n, p, k)) c[f] = p; return c; };
const corners = n => [0, n - 1, n * (n - 1), n * n - 1];
function score(cells, n, p, final) {
  const q = other(p), d = revCount(cells, p) - revCount(cells, q);
  if (final) return d > 0 ? 1000 + d : d < 0 ? -1000 + d : 0;
  let v = d; for (const k of corners(n)) v += cells[k] === p ? 6 : cells[k] === q ? -6 : 0;
  return v + 0.6 * (revMoves(cells, n, p).length - revMoves(cells, n, q).length);
}
// The value of the position for `me`, `p` to move, looking `depth` moves on (the whole game where depth runs out the squares).
function search(cells, n, p, me, depth, a, b, until) {
  const mine = revMoves(cells, n, p);
  if (!mine.length) { if (!revMoves(cells, n, other(p)).length) return score(cells, n, me, true); return search(cells, n, other(p), me, depth, a, b, until); }
  if (depth <= 0 || (typeof until === 'function' && until() <= 0)) return score(cells, n, me, false);   // (ctx.until: the ms a Hard search may still spend; none: its fixed depth)
  if (p === me) { let v = -Infinity; for (const k of mine) { v = Math.max(v, search(play(cells, n, p, k), n, other(p), me, depth - 1, a, b, until)); a = Math.max(a, v); if (a >= b) break; } return v; }
  let v = Infinity; for (const k of mine) { v = Math.min(v, search(play(cells, n, p, k), n, other(p), me, depth - 1, a, b, until)); b = Math.min(b, v); if (a >= b) break; } return v;
}
export function best(pm, me, rng, style, ctx) {
  const n = pm.n, moves = revMoves(pm.cells, n, me);
  if (!moves.length) return { move: null, q: 0 };
  const level = (ctx && ctx.level) || 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const t = tune(pm) || {}, DEF = { easy: 1, normal: 2, hard: 12 }, raw = Number(t['aiLook' + level[0].toUpperCase() + level.slice(1)]);
  const look = Math.min(n === 4 ? 12 : 4, Number.isFinite(raw) ? raw : DEF[level] != null ? DEF[level] : 2);   // (6 by 6: four moves at most, it is too big to play out)
  let scored;
  if (look > 0) scored = moves.map(k => [k, search(play(pm.cells, n, me, k), n, other(me), me, look - 1, -Infinity, Infinity, until)]);
  else scored = moves.map(k => [k, revFlips(pm.cells, n, me, k).length]);
  const top = Math.max(...scored.map(s => s[1])), bestMoves = scored.filter(s => s[1] === top).map(s => s[0]);
  const lead = revCount(pm.cells, me) - revCount(pm.cells, other(me));
  return { move: bestMoves[Math.floor(rng() * bestMoves.length)], q: lead > 0 ? 0.3 : 0.1 };
}
