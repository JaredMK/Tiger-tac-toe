// ABC Tac Toe: the computer's play. The draw is no choice; the place in the column is. The whole game is small enough
// to work out exactly (`abcValue`: every board, the next tile weighed by the tiles left): Hard plays by that. Normal
// looks one mark ahead: it finishes a row, else blocks one the other player could finish, else takes the cell with the
// most rows still open to it. Easy finishes a row but blocks only `aiBlockEasy` % of the time. Each also slips
// (`aiMiss<Level>`: any empty cell of the column).
import { other } from '../../core/util.js';
import { tune } from '../../core/tune.js';
import { LINES } from '../../core/board.js';
import { ABC_DRAW, abcCells, abcOffer } from './rules.js';

const wins = (cells, p, i) => LINES.some(l => l.includes(i) && l.every(k => k === i || cells[k] === p));   // p's mark at i makes three
const MEMO = new Map();
// What the board is worth to p with p to draw: the chance p wins less the chance the other side does, both at their best.
export function abcValue(cells, p) {
  const key = cells.map(c => (c ? (c === p ? '1' : '2') : '0')).join('');
  if (MEMO.has(key)) return MEMO.get(key);
  let v = 0, n = 0;
  for (let c = 0; c < 3; c++) {
    const open = [c, c + 3, c + 6].filter(i => !cells[i]); if (!open.length) continue;
    n += open.length; v += open.length * Math.max(...open.map(i => placeValue(cells, p, i)));
  }
  v = n ? v / n : 0; MEMO.set(key, v); return v;
}
export function placeValue(cells, p, i) {
  if (wins(cells, p, i)) return 1;
  const next = cells.slice(); next[i] = p;
  return -abcValue(next, other(p));
}
// The chance that p's next turn here takes the square: the tiles whose column finishes a row.
export function winChance(pm, p) {
  let n = 0, w = 0;
  for (let c = 0; c < 3; c++) { const open = abcCells(pm, c); n += open.length; if (open.some(i => wins(pm.cells, p, i))) w += open.length; }
  return n ? w / n : 0;
}
// The turns p still needs: the marks short of three in its best open row, and a little for a tile that has to come.
export function needs(pm, p) {
  let most = -1;
  for (const l of LINES) { if (l.some(i => pm.cells[i] === other(p))) continue; most = Math.max(most, l.filter(i => pm.cells[i] === p).length); }
  if (most < 0) return 9;
  return 3 - most + (most === 2 ? Math.min(2, 1 / Math.max(0.2, winChance(pm, p)) - 1) : 0.7);
}
const LV = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
export function best(pm, me, rng, style, ctx) {
  const c = abcOffer(pm);
  if (c == null) return { move: ABC_DRAW, q: winChance(pm, me) };
  const level = LV[ctx && ctx.level] ? ctx.level : 'normal', open = abcCells(pm, c), o = other(me), any = a => a[Math.floor(rng() * a.length)];
  const win = open.filter(i => wins(pm.cells, me, i));
  if (win.length) return { move: any(win), q: 1 };
  let val;
  if (level === 'hard') val = i => placeValue(pm.cells, me, i);
  else {
    const guard = level === 'normal' || rng() * 100 < Number(tune(pm).aiBlockEasy);
    val = i => (guard && wins(pm.cells, o, i) ? 100 : 0) + LINES.reduce((s, l) => s + (l.includes(i) && !l.some(k => pm.cells[k] === o) ? 1 + 2 * l.filter(k => pm.cells[k] === me).length : 0), 0);
  }
  const v = open.map(val), top = Math.max(...v);
  return { move: any(open.filter((i, k) => v[k] >= top - 1e-9)), q: 0 };
}
