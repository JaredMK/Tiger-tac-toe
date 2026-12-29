// Top Cup: the rules (pure: no page, no clock; the server runs the same code).
// Three in a row with cups that nest. One shared board of nine spots; each player has cups in `sizes` sizes, `each` of
// every size (`hand[p][s - 1]`: how many of size s are still off the board). A spot is a stack (`cells[i]`: '-' empty,
// else its cups bottom first, two characters a cup: owner and size, 'X1O3'); only its top cup counts and shows.
// A move puts one cup down: a new one from the hand, `{ s, to }`, or (the setting `move`, off by default) one of the mover's own
// top cups from another spot, `{ f, to }`; onto an empty spot or over any smaller cup, either player's. Lifting a
// cup uncovers what it stood over. After the move: three of the mover's cups on top in a row takes the square; else
// three of the other player's (a lift that uncovered them) hands it to them (`winner`, note 'gift'). A square not won
// once both have made `maxTurns` moves, or once neither has a cup that fits (`canMove`), is a draw. Nothing by chance; the stacks ride the public state (the screen
// shows only the tops unless `peek` is on: remembering what is underneath is the player's own work).
import { needRng } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const TCT = { drop: 300, slide: 360, hold: 320, win: 420 };   // ms: a new cup coming down, a cup carried across, the result, the line
export const TC_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const other = p => (p === 'X' ? 'O' : 'X');
export function create(type, rng) {
  const t = tuneLive(type), sizes = Math.max(2, Math.min(4, Math.round(Number(t.sizes) || 3))), each = Math.max(1, Math.min(3, Math.round(Number(t.each) || 2)));
  return { type, v: 1, sizes, cells: Array(9).fill('-'), hand: { X: Array(sizes).fill(each), O: Array(sizes).fill(each) }, turns: { X: 0, O: 0 }, cap: Math.max(4, Math.round(Number(t.maxTurns) || 12)), lift: t.move === 'on', peek: t.peek === 'on', last: null };
}
// A spot's top cup: { p, s }, or null for an empty spot.
export function tcTop(cell) { return !cell || cell === '-' ? null : { p: cell[cell.length - 2], s: Number(cell[cell.length - 1]) }; }
const fits = (cell, s) => { const t = tcTop(cell); return !t || t.s < s; };
// Every move p may make: new cups from the hand first, then lifts.
export function tcMoves(mini, p) {
  const out = [];
  for (let s = 1; s <= mini.sizes; s++) if (mini.hand[p][s - 1] > 0) for (let i = 0; i < 9; i++) if (fits(mini.cells[i], s)) out.push({ s, to: i });
  if (mini.lift !== false) for (let f = 0; f < 9; f++) { const t = tcTop(mini.cells[f]); if (!t || t.p !== p) continue; for (let i = 0; i < 9; i++) if (i !== f && fits(mini.cells[i], t.s)) out.push({ f, to: i }); }
  return out;
}
// A player with no cup that fits can't play here (core/minis.js canMove): the other plays on alone, and with neither able to the square is a draw.
export function canMove(mini, p) { return tcMoves(mini, p).length > 0; }
// The line p holds with its top cups (its three spots), or null.
export function tcLine(cells, p) { for (const l of TC_LINES) if (l.every(i => { const t = tcTop(cells[i]); return t && t.p === p; })) return l; return null; }
// A move made on a copy of the spots and hands (the rules', the computer's and the view's): null when it is not legal.
export function tcTry(mini, p, m) {
  if (!m || typeof m !== 'object' || !Number.isInteger(m.to) || m.to < 0 || m.to > 8) return null;
  const cells = mini.cells.slice(), hand = { X: mini.hand.X.slice(), O: mini.hand.O.slice() }; let s, f = null;
  if (Number.isInteger(m.f)) {
    if (mini.lift === false || m.s != null || m.f < 0 || m.f > 8 || m.f === m.to) return null;
    const t = tcTop(cells[m.f]); if (!t || t.p !== p) return null;
    s = t.s; f = m.f;
  } else { if (!Number.isInteger(m.s) || m.s < 1 || m.s > mini.sizes || !(hand[p][m.s - 1] > 0)) return null; s = m.s; }
  if (!fits(cells[m.to], s)) return null;
  const cov = tcTop(cells[m.to]);
  if (f != null) cells[f] = cells[f].length > 2 ? cells[f].slice(0, -2) : '-'; else hand[p][s - 1]--;
  cells[m.to] = (cells[m.to] === '-' ? '' : cells[m.to]) + p + s;
  const mine = tcLine(cells, p), theirs = mine ? null : tcLine(cells, other(p));
  return { cells, hand, s, f, to: m.to, cov, rev: f != null ? tcTop(cells[f]) : null, line: mine || theirs, w: mine ? p : theirs ? other(p) : null };
}
export function apply(mini, p, m, rng, idx) {
  if (m === 'pass') { if (tcMoves(mini, p).length) return { ok: false, reason: 'canmove' }; mini.turns[p]++; mini.last = { by: p, pass: true }; return mini.turns.X >= mini.cap && mini.turns.O >= mini.cap ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'continue', note: 'pass' }; }
  const r = tcTry(mini, p, m);
  if (!r) return { ok: false, reason: m && typeof m === 'object' ? 'illegal' : 'bad' };
  mini.cells = r.cells; mini.hand = r.hand; mini.turns[p]++;
  mini.last = { by: p, s: r.s, f: r.f, to: r.to, cov: r.cov ? r.cov.p + r.cov.s : null, rev: r.rev ? r.rev.p + r.rev.s : null, line: r.line, w: r.w };
  if (r.w === p) return { ok: true, outcome: 'win', cells: r.line, note: 'line' };
  if (r.w) return { ok: true, outcome: 'win', winner: r.w, cells: r.line, note: 'gift' };
  if (mini.turns.X >= mini.cap && mini.turns.O >= mini.cap) return { ok: true, outcome: 'draw', note: 'tie' };
  return { ok: true, outcome: 'continue', note: r.cov ? 'cover' : r.f != null ? 'lift' : 'put' };
}
export function publicView(mini) {
  return { type: 'topcup', v: mini.v, sizes: mini.sizes, cells: mini.cells.slice(), hand: { X: mini.hand.X.slice(), O: mini.hand.O.slice() }, turns: { X: mini.turns.X, O: mini.turns.O }, cap: mini.cap, lift: mini.lift, peek: mini.peek, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
}
export function randomMove(mini, p, rng, from, empties) { const all = tcMoves(mini, p); return all.length ? from(all) : 'pass'; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.tc = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { const l = f.tc; return !l || l.pass ? 120 : (l.f != null ? TCT.slide : TCT.drop) + TCT.hold + (l.w ? TCT.win : 0); }
void needRng;
