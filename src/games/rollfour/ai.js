// Roll Four: the computer's play. The roll is no choice; the cell is. A board is scored by the windows a line can
// still lie in (`score`: a window holding only one side's pieces counts by how many; a piece that bumped is worth a
// little more, it cannot be lost). Every level takes a line it can finish. Normal plays the dice (a piece for each, or one for their total) to the best
// board; Hard takes from that the other side's average best answer over every roll of the dice (`reply`); Easy is
// Normal with its mistakes (`aiMissEasy`: any matching cell).
import { other } from '../../core/util.js';
import { r4Cells, r4Dice, r4Spend, r4Windows } from './rules.js';

const W = [0, 1, 4, 18, 400, 400];
const up = c => (c === 'x' ? 'X' : c === 'o' ? 'O' : c);
export function score(pm, cells, me) {
  let s = 0; const o = other(me);
  for (const w of r4Windows(pm.n, pm.line)) {
    let a = 0, b = 0, la = 0, lb = 0;
    for (const i of w) { const c = cells[i]; if (c === '.') continue; if (up(c) === me) { a++; if (c !== me) la++; } else { b++; if (c !== o) lb++; } }
    if (a && !b) s += W[a] + la * 0.6; else if (b && !a) s -= W[b] + lb * 0.6;
    else if (a && b) { if (!lb && pm.bump !== false) s += 0.3 * a; if (!la && pm.bump !== false) s -= 0.3 * b; }   // (a mixed window is still open to whoever could bump the other out of it)
  }
  return s;
}
const put = (cells, i, p) => cells.slice(0, i) + (cells[i] === '.' ? p : p.toLowerCase()) + cells.slice(i + 1);
const wins = (pm, cells, p) => r4Windows(pm.n, pm.line).some(w => w.every(i => up(cells[i]) === p));
// The other side's average best answer to a board, over the 21 different rolls (weighed by their chance).
function reply(pm, cells, o) {
  let v = 0; const pos = Object.assign({}, pm, { cells });
  for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
    const wgt = a === b ? 1 : 2, opts = r4Cells(pos, o, [a, b]); let best = score(pm, cells, o);
    for (const i of opts) { const c2 = put(cells, i, o); best = Math.max(best, wins(pm, c2, o) ? 1000 : score(pm, c2, o)); }
    v += wgt * best;
  }
  return v / 36;
}
// The chance p's next roll lets it finish a line.
export function winChance(pm, p) {
  let n = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (r4Cells(pm, p, [a, b]).some(i => wins(pm, put(pm.cells, i, p), p))) n++;
  return n / 36;
}
export function needs(pm, p) {
  let most = 0; const o = other(p);
  for (const w of r4Windows(pm.n, pm.line)) { let a = 0, b = 0; for (const i of w) { const c = up(pm.cells[i]); if (c === p) a++; else if (c === o) b++; } if (!b) most = Math.max(most, a); }
  return Math.max(1, (pm.line - most) * 1.25);
}
// The best a side can make of the dice still to play from a board: { v, first } (its score once they are played; a line: 1000).
function plan(pm, cells, me, dice, val) {
  const pos = Object.assign({}, pm, { cells }), opts = r4Cells(pos, me, dice);
  let top = null;
  for (const i of opts) {
    const c2 = put(cells, i, me); let v;
    if (wins(pm, c2, me)) v = 1000;
    else { const left = r4Spend(dice, pm.nums[i]), nx = left.length ? plan(pm, c2, me, left, val) : null; v = nx ? nx.v : val(c2); }
    if (!top || v > top.v + 1e-9) top = { v, first: [i] }; else if (v > top.v - 1e-9) top.first.push(i);
  }
  return top;
}
export function best(pm, me, rng, style, ctx) {
  const d = r4Dice(pm);
  if (!d || !r4Cells(pm, me, d).length) return { move: 'roll', q: winChance(pm, me) };
  const o = other(me), hard = ctx && ctx.level === 'hard';
  const top = plan(pm, pm.cells, me, d, c2 => score(pm, c2, me) - (hard ? 0.8 * reply(pm, c2, o) : 0));
  return { move: top.first[Math.floor(rng() * top.first.length)], q: top.v >= 1000 ? 1 : 0 };
}
