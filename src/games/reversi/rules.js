// Reversi: the rules (pure: no page, no clock; the server runs the same code).
// One shared board of `n` by `n` (4 by default, 6 as a setting), the four middle squares filled two each on the
// diagonals. A move places a disc of the mover's on an empty square so that, in at least one of the eight directions,
// a straight run of the other player's discs lies between it and another of the mover's: every such run flips to the
// mover. A player with no such move passes (the turn stays with the other player: `again`, note 'pass'; never a move
// of its own). When neither can move (a full board, or no flips left for either) the square ends: more discs takes
// it, level is a draw (the square resets). Nothing hidden, nothing by chance.
import { tuneLive } from '../../core/tune.js';

// A move's moments, ms from the move (view.js and the stylesheet's [reversi] block mirror them): the disc set down,
// then each flipped disc turning in the order the runs leave the placed one, `step` apart, each turn `flip` long.
export const REV = { place: 180, step: 90, flip: 260, hold: 260, win: 400 };
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const other = p => (p === 'X' ? 'O' : 'X');
// The discs a disc of p's on cell k would flip, nearest first along each run ([] where it is no move).
export function revFlips(cells, n, p, k) {
  if (cells[k]) return [];
  const r = Math.floor(k / n), c = k % n, q = other(p), out = [];
  for (const [dr, dc] of DIRS) {
    const run = [];
    let i = r + dr, j = c + dc;
    while (i >= 0 && i < n && j >= 0 && j < n && cells[i * n + j] === q) { run.push(i * n + j); i += dr; j += dc; }
    if (run.length && i >= 0 && i < n && j >= 0 && j < n && cells[i * n + j] === p) out.push(...run);
  }
  return out;
}
export function revMoves(cells, n, p) { const out = []; for (let k = 0; k < cells.length; k++) if (!cells[k] && revFlips(cells, n, p, k).length) out.push(k); return out; }
export const revCount = (cells, p) => cells.reduce((s, v) => s + (v === p ? 1 : 0), 0);
export function create(type, rng) {
  const n = Number(tuneLive(type).size) === 6 ? 6 : 4, cells = Array(n * n).fill(null), a = n / 2 - 1, b = n / 2;
  cells[a * n + a] = 'O'; cells[b * n + b] = 'O'; cells[a * n + b] = 'X'; cells[b * n + a] = 'X';
  return { type, v: 1, n, cells, last: null };
}
export function canMove(mini, p) { return revMoves(mini.cells, mini.n, p).length > 0; }   // (a player with no move here has none to make: the turn is played elsewhere or passes, core/board.js anyMove; neither having one never rests: apply ends the square there)
export function apply(mini, p, m, rng, idx) {
  const n = mini.n, q = other(p), flips = Number.isInteger(m) && m >= 0 && m < n * n ? revFlips(mini.cells, n, p, m) : [];
  if (!flips.length) return { ok: false, reason: 'bad' };
  const from = { X: revCount(mini.cells, 'X'), O: revCount(mini.cells, 'O') };
  mini.cells[m] = p; for (const k of flips) mini.cells[k] = p;
  const to = { X: revCount(mini.cells, 'X'), O: revCount(mini.cells, 'O') }, theirs = revMoves(mini.cells, n, q).length, mine = revMoves(mini.cells, n, p).length;
  mini.last = { by: p, at: m, flips, from, to, pass: !theirs && mine > 0 };
  if (!theirs && !mine) {                                          // neither can move: more discs takes it
    if (to.X === to.O) return { ok: true, outcome: 'draw', note: 'tie' };
    return to[p] > to[q] ? { ok: true, outcome: 'win', note: 'more' } : { ok: true, outcome: 'win', winner: q, note: 'more' };
  }
  if (!theirs) return { ok: true, outcome: 'continue', again: true, note: 'pass' };   // the other player has no move: they pass
  return { ok: true, outcome: 'continue', note: 'move' };
}
export function timeoutClose(mini, p) { return null; }          // (a move is one tap: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const mv = revMoves(mini.cells, mini.n, p); return mv.length ? from(mv) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.rv = JSON.parse(JSON.stringify(mini.last)); }
export const revMs = l => REV.place + (l && l.flips ? l.flips.length : 0) * REV.step + REV.flip;   // a move, played: the disc down, the last flip done
export function flashMs(f, winLen, won) { return revMs(f.rv) + REV.hold + (won ? REV.win : 0); }
