// Color Wars: the computer's play. A position is worth its circles and dots, the mover's less the other side's
// (`value`). Normal is greedy with one look over its shoulder: the tap that leaves the best position after its chain,
// less the most the other side could take straight back by bursting one of its circles that is one dot short (so it
// does not feed a loaded circle next door). Easy plays Normal with its level's slips (a random circle of its own:
// core/ai.js aiSlip, the game's own mistake setting). Hard searches whole turns ahead (three plies, more near the end
// while it has the time), within the time it is given.
import { cwCount, cwDots, cwMoves, cwPlay } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
const WIN = 10000;
export const CW_AI = { circle: 3, dot: 1, depth: 3 };
function value(own, dots, me) {
  const q = other(me), a = cwCount(own, me), b = cwCount(own, q);
  if (!b) return WIN; if (!a) return -WIN;
  return CW_AI.circle * (a - b) + CW_AI.dot * (cwDots(own, dots, me) - cwDots(own, dots, q));
}
export function needs(pm, p) {
  const q = other(p), mine = cwCount(pm.own, p), theirs = cwCount(pm.own, q);
  return Math.max(1, Math.ceil(theirs / 2) + (mine < theirs ? 1 : 0));   // (a good burst takes a couple of circles; one more for the side behind)
}
// Normal's score for a tap: the position after it, less the best single burst the other side then has.
function plain(pm, me, k) {
  const q = other(me), r = cwPlay(pm.own, pm.dots, pm.n, pm.th, me, k, pm.goal);
  if (r.won) return WIN;
  const v = value(r.own, r.dots, me);
  let worst = v;
  for (const j of cwMoves(r.own, q)) {
    if (r.dots[j] < pm.th - 1) continue;
    const s = cwPlay(r.own, r.dots, pm.n, pm.th, q, j, pm.goal), w = s.won ? -WIN : value(s.own, s.dots, me);
    if (w < worst) worst = w;
  }
  return worst;
}
// The value of the field for `me`, `p` to move, `depth` taps on.
function search(own, dots, n, th, goal, p, me, depth, a, b, until) {
  const moves = cwMoves(own, p);
  if (!moves.length) return p === me ? -WIN : WIN;
  if (depth <= 0 || (typeof until === 'function' && until() <= 0)) return value(own, dots, me);   // (ctx.until: the ms a Hard search may still spend; none: its fixed depth)
  const kids = moves.map(k => cwPlay(own, dots, n, th, p, k, goal)), mine = p === me;
  const val = r => (r.won ? (mine ? WIN : -WIN) : value(r.own, r.dots, me));
  kids.sort((x, y) => (mine ? 1 : -1) * (val(y) - val(x)));      // (the likely best first: more cut off)
  let v = mine ? -Infinity : Infinity;
  for (const r of kids) {
    const w = r.won ? (mine ? WIN + depth : -WIN - depth) : search(r.own, r.dots, n, th, goal, other(p), me, depth - 1, a, b, until);
    if (mine) { if (w > v) v = w; if (v > a) a = v; } else { if (w < v) v = w; if (v < b) b = v; }
    if (a >= b) break;
  }
  return v;
}
export function best(pm, me, rng, style, ctx) {
  const moves = cwMoves(pm.own, me);
  if (!moves.length) return { move: null, q: 0 };
  const level = (ctx && ctx.level) || 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const few = cwCount(pm.own, 'X') + cwCount(pm.own, 'O') <= 6;
  let scored;
  if (level === 'hard') scored = moves.map(k => { const r = cwPlay(pm.own, pm.dots, pm.n, pm.th, me, k, pm.goal); return [k, r.won ? WIN * 2 : search(r.own, r.dots, pm.n, pm.th, pm.goal, other(me), me, CW_AI.depth - 1 + (few ? 1 : 0), -Infinity, Infinity, until)]; });
  else scored = moves.map(k => [k, plain(pm, me, k)]);
  const top = Math.max(...scored.map(s => s[1])), bestMoves = scored.filter(s => s[1] === top).map(s => s[0]);
  const lead = cwCount(pm.own, me) - cwCount(pm.own, other(me));
  return { move: bestMoves[Math.floor(rng() * bestMoves.length)], q: lead > 0 ? 0.3 : 0.1 };
}
