// Thin Ice: the rules (pure: no page, no clock, no chance; the server runs the same code).
// One ice sheet for both, `n` tiles a side (`tiles`: a string, '1' a tile still there, '0' open water). Each player
// has one penguin (`at[p]`: its tile's number, row by row from the top): X's starts in the middle of the bottom row,
// O's in the middle of the top row. A move is the whole turn, `{ s, b }`: the penguin slides one step to a tile next
// to it (`steps`: 'king' any of the eight around it, 'orth' the four beside it) that is still there and not the other
// penguin's, then the mover smashes one tile, `b`: any tile still there with no penguin on it. With `melt` on the
// tile a penguin leaves sinks behind it too. After the move: the other penguin with no step left is trapped and the
// mover takes the square (note 'trapped'); else a mover who has left their own penguin with no step loses it (the
// other player's, note 'self'). Nothing hidden and nothing by chance: the move shows at once online. A player alone
// in the square smashes the tiles round the other penguin one a turn, so it can always be won alone.
import { needRng, shuffle } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const ICET = { step: 260, crack: 220, sink: 420, hold: 300, trap: 700 };   // ms: the penguin's slide, the smashed tile cracking, sinking, the result, a trapped penguin's moment
const other = p => (p === 'X' ? 'O' : 'X');
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]], ORTH = [[-1, 0], [0, -1], [0, 1], [1, 0]];
const cut = (tiles, i) => tiles.slice(0, i) + '0' + tiles.slice(i + 1);
export function create(type, rng) {
  const t = tuneLive(type), n = Math.max(4, Math.min(6, Math.round(Number(t.size) || 5))), mid = n >> 1, king = t.steps !== 'orth';
  const at = { X: (n - 1) * n + mid, O: n % 2 ? mid : mid - 1 };
  // open water from the start (`holes`): pairs of tiles, each with its mirror through the sheet's middle, so the sheet
  // is the same for both; never a penguin's tile or one next to it
  let tiles = '1'.repeat(n * n);
  const keep = new Set([at.X, at.O, ...iceNear(n, true, at.X), ...iceNear(n, true, at.O)]), spare = [];
  for (let i = 0; i < n * n; i++) if (!keep.has(i) && i < n * n - 1 - i) spare.push(i);
  shuffle(spare, needRng(rng));
  for (let k = 0, left = Math.max(0, Math.round(Number(t.holes) || 0)); k < spare.length && left >= 2; k++, left -= 2) { tiles = cut(cut(tiles, spare[k]), n * n - 1 - spare[k]); }
  return { type, v: 1, n, king, melt: t.melt === 'on', tiles, at, turns: { X: 0, O: 0 }, last: null };
}
// The tiles next to tile i a penguin could step to as the sheet stands (`tiles`, the two penguins `a` and `b`).
export function iceNear(n, king, i) {
  const r = Math.floor(i / n), c = i % n, out = [];
  for (const [dr, dc] of king ? KING : ORTH) { const r2 = r + dr, c2 = c + dc; if (r2 >= 0 && r2 < n && c2 >= 0 && c2 < n) out.push(r2 * n + c2); }
  return out;
}
export const iceStepsOf = (n, king, tiles, from, block) => iceNear(n, king, from).filter(j => tiles[j] === '1' && j !== block);
export const iceSteps = (mini, p) => iceStepsOf(mini.n, mini.king !== false, mini.tiles, mini.at[p], mini.at[other(p)]);
// The tiles p may smash once its penguin stands on `s` (having left `from`).
export function iceBreaks(mini, p, s) {
  const o = mini.at[other(p)], tiles = mini.melt ? cut(mini.tiles, mini.at[p]) : mini.tiles, out = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === '1' && i !== s && i !== o) out.push(i);
  return out;
}
// A move worked out on a copy (the rules', the computer's and the view's): null when it is not legal.
export function iceTry(mini, p, m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Number.isInteger(m.s)) return null;
  if (!iceSteps(mini, p).includes(m.s)) return null;
  const q = other(p), can = iceBreaks(mini, p, m.s);
  if (can.length ? !can.includes(m.b) : m.b != null && m.b !== -1) return null;
  let tiles = mini.melt ? cut(mini.tiles, mini.at[p]) : mini.tiles;
  if (can.length) tiles = cut(tiles, m.b);
  const king = mini.king !== false, theirs = iceStepsOf(mini.n, king, tiles, mini.at[q], m.s).length, mine = iceStepsOf(mini.n, king, tiles, m.s, mini.at[q]).length;
  return { tiles, s: m.s, b: can.length ? m.b : -1, from: mini.at[p], w: !theirs ? p : !mine ? q : null };
}
export function apply(mini, p, m, rng, idx) {
  const r = iceTry(mini, p, m);
  if (!r) return { ok: false, reason: m && typeof m === 'object' ? 'illegal' : 'bad' };
  mini.tiles = r.tiles; mini.at[p] = r.s; mini.turns[p]++;
  mini.last = { by: p, from: r.from, to: r.s, b: r.b, w: r.w, melt: !!mini.melt };
  if (r.w === p) return { ok: true, outcome: 'win', note: 'trapped' };
  if (r.w) return { ok: true, outcome: 'win', winner: r.w, note: 'self' };
  return { ok: true, outcome: 'continue', note: 'move' };
}
export function timeoutClose(mini, p) { return null; }          // (a move is one whole turn: nothing is ever under way)
export function publicView(mini) { return { type: 'thinice', v: mini.v, n: mini.n, king: mini.king, melt: mini.melt, tiles: mini.tiles, at: { X: mini.at.X, O: mini.at.O }, turns: { X: mini.turns.X, O: mini.turns.O }, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null }; }
export function randomMove(mini, p, rng, from, empties) { const s = from(iceSteps(mini, p)), can = iceBreaks(mini, p, s); return { s, b: can.length ? from(can) : -1 }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.ice = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { const l = f.ice; return !l ? 300 : ICET.step + (l.b >= 0 ? ICET.crack + ICET.sink : 0) + ICET.hold + (l.w ? ICET.trap : 0); }
