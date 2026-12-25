// Roll Four: the rules (pure: no page, no clock; the server runs the same code).
// One shared board of numbers, `n` a side (`nums[i]`, dealt at random from ROLL4_NUMS: the low numbers, which a single
// die can match, three times each, the totals only a pair makes fewer times). A turn is two moves: 'roll' throws two
// dice (the move's rng, so the server's online; `again`: the turn goes on, held to the square), then a piece for
// each die, or one piece for their total: each a move, the cell it goes on (its number one of the dice still to
// play, or with both left their total; `dice`: the dice still to play), empty or held by a piece of the other player's that
// has not itself bumped one (the setting `bump`, on): theirs comes off and the new piece is safe for good (`cells`: a
// string, '.' empty, 'X'/'O' a piece, 'x'/'o' a piece that bumped: it stays). A roll that matches nothing free ends
// the turn there, and a second die that matches nothing is lost. `line` of a player's pieces in a row, any direction, takes the square. Every placement fills an
// empty cell or locks one, so a square ends: once neither side could still make a line it is a draw. Nothing hidden.
// Out of time after the roll: nothing is placed, and the dice stay for whoever plays here next.
import { needRng, randInt, shuffle } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const ROLL4 = 'roll';
// A deal's numbers for a side of 5 (25: 1 to 6 three times each, 7 to 9 twice, one 10) and of 4 (16).
export const ROLL4_NUMS = { 5: [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 8, 8, 9, 9, 10], 4: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 9, 10] };
export const R4T = { land: 620, judge: 140, none: 700, drop: 300, bump: 260, hold: 320, win: 420 };   // ms: the dice's tumble, the beat before the cells light, a roll that matches nothing, a piece coming down, the bumped one flying off, the result, the line
const other = p => (p === 'X' ? 'O' : 'X');
const up = c => (c === 'x' ? 'X' : c === 'o' ? 'O' : c);
export function create(type, rng) {
  const t = tuneLive(type), n = Number(t.size) === 4 ? 4 : 5, line = Math.max(3, Math.min(n, Math.round(Number(t.line) || 4)));
  return { type, v: 1, n, line, bump: t.bump !== 'off', nums: shuffle(ROLL4_NUMS[n].slice(), needRng(rng)), cells: '.'.repeat(n * n), dice: null, roll: 0, last: null };
}
export const r4Dice = mini => (mini && Array.isArray(mini.dice) && mini.dice.length ? mini.dice : null);
export const r4Owner = (mini, i) => { const c = up(mini.cells[i]); return c === 'X' || c === 'O' ? c : null; };
export const r4Locked = (mini, i) => mini.cells[i] === 'x' || mini.cells[i] === 'o';
// The numbers the dice still to play can cover: each die, and with both left their total.
export const r4Values = dice => (dice.length === 2 ? [dice[0], dice[1], dice[0] + dice[1]] : dice.slice());
// The cells p may play with these dice (the dice still to play: both, or the one left).
export function r4Cells(mini, p, dice) {
  const out = [], vals = r4Values(dice), o = other(p);
  for (let i = 0; i < mini.cells.length; i++) {
    if (!vals.includes(mini.nums[i])) continue;
    const c = mini.cells[i];
    if (c === '.' || (mini.bump !== false && c === o)) out.push(i);
  }
  return out;
}
// The dice left once number v is covered: one die spent for its own number, both for their total.
export function r4Spend(dice, v) { const k = dice.indexOf(v); return k < 0 ? [] : dice.filter((d, i) => i !== k); }
// Every window a line can lie in (lists of cells), kept by size.
const WIN = {};
export function r4Windows(n, k) {
  const key = n + ':' + k; if (WIN[key]) return WIN[key];
  const out = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const er = r + dr * (k - 1), ec = c + dc * (k - 1); if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
    out.push(Array.from({ length: k }, (_, j) => (r + dr * j) * n + c + dc * j));
  }
  return (WIN[key] = out);
}
export function r4Line(mini, p) { for (const w of r4Windows(mini.n, mini.line)) if (w.every(i => up(mini.cells[i]) === p)) return w; return null; }
// Could p still make a line: a window with none of the other player's pieces that can no longer be bumped.
export function r4Open(mini, p) {
  const o = other(p), lock = o.toLowerCase();
  return r4Windows(mini.n, mini.line).some(w => w.every(i => { const c = mini.cells[i]; return c !== lock && (c !== o || mini.bump !== false); }));
}
export function apply(mini, p, m, rng, idx) {
  const dice = r4Dice(mini);
  if (m === ROLL4) {
    if (dice && r4Cells(mini, p, dice).length) return { ok: false, reason: 'rolled' };   // (dice left by a turn that ran out of time, with nothing on the board for this player: they roll afresh)
    rng = needRng(rng);
    const d = [1 + randInt(rng, 6), 1 + randInt(rng, 6)];
    mini.roll = randInt(rng, 1e6);                                  // (a number of no meaning, never the same under two draws: a phone never takes its own guess at the dice for the server's, net/moves.js predictMove)
    if (!r4Cells(mini, p, d).length) { mini.dice = null; mini.last = { by: p, dice: d, none: true }; return { ok: true, outcome: 'continue', note: 'none' }; }
    mini.dice = d; mini.last = { by: p, dice: d, rolled: true };
    return { ok: true, outcome: 'continue', note: 'roll', again: true };
  }
  if (!Number.isInteger(m) || m < 0 || m >= mini.cells.length) return { ok: false, reason: 'bad' };
  if (!dice) return { ok: false, reason: 'noroll' };
  if (!r4Cells(mini, p, dice).includes(m)) return { ok: false, reason: 'nomatch' };
  const bump = mini.cells[m] !== '.';
  mini.cells = mini.cells.slice(0, m) + (bump ? p.toLowerCase() : p) + mini.cells.slice(m + 1);
  let left = r4Spend(dice, mini.nums[m]);
  mini.last = { by: p, at: m, dice: dice.slice(), bump };
  const run = r4Line(mini, p);
  if (run) { mini.dice = null; mini.last.line = run; return { ok: true, outcome: 'win', cells: run, note: 'line' }; }
  if (!r4Open(mini, 'X') && !r4Open(mini, 'O')) { mini.dice = null; return { ok: true, outcome: 'draw', note: 'blocked' }; }
  if (left.length && !r4Cells(mini, p, left).length) { mini.last.lost = left[0]; left = []; }   // the other die matches nothing: it is lost
  mini.dice = left.length ? left : null; mini.last.left = left.slice();
  return { ok: true, outcome: 'continue', note: bump ? 'bump' : 'put', again: left.length > 0 };
}
export function timeoutClose() { return null; }
export function publicView(mini) { const d = r4Dice(mini); return { type: 'rollfour', v: mini.v, n: mini.n, line: mini.line, bump: mini.bump, nums: mini.nums.slice(), cells: mini.cells, dice: d ? d.slice() : null, roll: mini.roll || 0, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null }; }
export function randomMove(mini, p, rng, from, empties) { const d = r4Dice(mini), c = d ? r4Cells(mini, p, d) : []; return c.length ? from(c) : ROLL4; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.r4 = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { const l = f.r4; return !l ? 300 : l.rolled ? R4T.land + R4T.judge : l.none ? R4T.land + R4T.none : R4T.drop + R4T.hold + (won ? R4T.win : 0); }
