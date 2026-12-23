// ABC Tac Toe: the rules (pure: no page, no clock; the server runs the same code).
// Tic-tac-toe where a tile says which column to play. One shared 3x3 board, its columns A, B and C, and one bag of
// nine letter tiles, three of each. A turn is two moves: 'draw' takes a tile out of the bag at random (the move's rng,
// so the server's online; `again`: the turn goes on, held to the square), then the cell the mark goes in (0 to 8, row
// by row), an empty one of that column. A tile drawn is used up. Every mark on the board used one tile of its own
// column, so the tiles left for a column are always exactly its empty cells (`abcLeft`): **a drawn column always has
// room**, and the bag needs no place in the record. Three of a player's marks in a row takes the square; a board on
// which nobody can make three any more is a draw. Nothing hidden. Either player can play every turn here, so a player
// left alone in the square can always finish it.
// Out of time after the draw: nothing is played for anyone, and the tile stays out: whoever plays here next plays it.
import { needRng, randInt } from '../../core/random.js';
import { findRun } from '../shared/lines.js';
import { tttOpen } from '../ttt/rules.js';

export const ABC_DRAW = 'draw';
export const ABC_COLS = ['A', 'B', 'C'];
export const ABCT = { shake: 380, out: 340, turn: 300, rest: 160 };   // ms, a draw: the bag shaken, the tile out of it, turned over to its letter (its column lights up as it shows), a moment's rest
export const abcShows = () => ABCT.shake + ABCT.out + ABCT.turn / 2;  // when the letter shows
export function create(type, rng) { return { type, cells: new Array(9).fill(null), offer: null, roll: 0, last: null }; }
// The column of the tile that is out (0 A, 1 B, 2 C), or null (a record that drops the null reads the same).
export const abcOffer = mini => (mini && Number.isInteger(mini.offer) && mini.offer >= 0 && mini.offer < 3 ? mini.offer : null);
export const abcCells = (mini, c) => [c, c + 3, c + 6].filter(i => !mini.cells[i]);   // a column's empty cells
// The tiles still in the bag, by column: the column's empty cells, less the tile that is out.
export const abcLeft = mini => [0, 1, 2].map(c => abcCells(mini, c).length - (abcOffer(mini) === c ? 1 : 0));
export function apply(mini, p, m, rng, idx) {
  const out = abcOffer(mini);
  if (m === ABC_DRAW) {
    if (out != null) return { ok: false, reason: 'drawn' };
    const left = abcLeft(mini);
    rng = needRng(rng);
    let k = randInt(rng, left[0] + left[1] + left[2]), c = 0;
    while (k >= left[c]) k -= left[c++];
    mini.offer = c; mini.roll = randInt(rng, 1e6);                  // (roll: a number of no meaning, never the same under two draws, so a phone never takes its own guess at the tile for the server's: net/moves.js predictMove)
    return { ok: true, outcome: 'continue', note: 'draw', again: true };
  }
  if (!idx(9)) return { ok: false, reason: 'bad' };
  if (out == null) return { ok: false, reason: 'nodraw' };
  if (m % 3 !== out) return { ok: false, reason: 'column' };
  if (mini.cells[m]) return { ok: false, reason: 'taken' };
  mini.cells[m] = p; mini.last = m; mini.offer = null;
  const run = findRun(mini.cells, 3, 3, 3, p);
  if (run) return { ok: true, outcome: 'win', cells: run };
  if (!tttOpen(mini.cells, 'X') && !tttOpen(mini.cells, 'O')) return { ok: true, outcome: 'draw', note: 'blocked' };
  return { ok: true, outcome: 'continue' };
}
export function publicView(mini) { return { type: 'abctac', cells: mini.cells.slice(), offer: abcOffer(mini), roll: mini.roll || 0, last: Number.isInteger(mini.last) ? mini.last : null }; }
export function randomMove(mini, p, rng, from, empties) { const c = abcOffer(mini); return c == null ? ABC_DRAW : from(abcCells(mini, c)); }
export function timeoutClose() { return null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.abc = m === ABC_DRAW ? { draw: true, by: p, col: mini.offer } : { by: p, at: m, col: m % 3 }; }
export function flashMs(f, winLen, won) { return f.abc && f.abc.draw ? ABCT.shake + ABCT.out + ABCT.turn + ABCT.rest : won ? 950 : 450; }   // (a mark: tic-tac-toe's own moments)
