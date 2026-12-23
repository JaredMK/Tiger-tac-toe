// Stack Trail: the rules (pure: no page, no clock; the server runs the same code).
// One shared tray of `n` by `n` spots. A spot holds a stack of chips, bottom first (`st[k]`: a string, a character a
// chip: 'N' a plain stone of the deal, 'X' or 'O' a player's chip); the deal puts `start` plain stones on each corner.
// Each player has `left[p]` chips in hand (`chips` at the start). A move is the whole turn, `{ c, path }`: the mover
// puts one of their chips on top of a stack that is not empty (spot c), picks that whole stack up and walks it over
// the tray, a spot at a time up, down, left or right, leaving its BOTTOM chip on every spot stepped on (`path`: as
// many spots as the stack has chips; a step never goes straight back to the spot just left, but the walk may turn and
// cross itself). The chip just placed is the top one, so it lands last, on top of the walk's last spot.
// Only the top chip of a stack counts: `L` tops of one player's in a row (across, down or diagonal) take the square.
// The mover's own line wins (also when the walk makes one for both); a line for the other player alone is theirs
// (`winner`, note 'gift'). A player with no chips left cannot move here; once neither has one the square is a draw
// and resets. Nothing hidden, nothing by chance.
import { tuneLive } from '../../core/tune.js';

// A move's moments, ms from the move (view.js and the stylesheet's [strail] block mirror them): the chip set on the
// stack, the stack lifted, then a step a spot (a chip left as each ends), the line lit.
export const SKT = { place: 220, lift: 200, step: 240, hold: 320, win: 450 };
const other = p => (p === 'X' ? 'O' : 'X');
export const sktTop = s => (s ? s[s.length - 1] : '');
export function sktNbrs(n, k) { const r = Math.floor(k / n), c = k % n, out = []; if (r > 0) out.push(k - n); if (c < n - 1) out.push(k + 1); if (r < n - 1) out.push(k + n); if (c > 0) out.push(k - 1); return out; }
// The spots the walk may step to next: beside where it stands (`path`'s last spot, or c), never the spot it just left.
export function sktNext(n, c, path) {
  const at = path.length ? path[path.length - 1] : c, back = path.length > 1 ? path[path.length - 2] : path.length ? c : -1;
  return sktNbrs(n, at).filter(k => k !== back);
}
export function sktPathOk(st, n, c, path) {
  if (!Number.isInteger(c) || c < 0 || c >= n * n || !st[c] || !Array.isArray(path) || path.length !== st[c].length + 1) return false;
  for (let i = 0; i < path.length; i++) if (!Number.isInteger(path[i]) || !sktNext(n, c, path.slice(0, i)).includes(path[i])) return false;
  return true;
}
// The tray after p's move (a copy; the move taken as legal).
export function sktPlay(st, p, c, path) {
  const out = st.slice(), s = st[c] + p; out[c] = '';
  for (let i = 0; i < path.length; i++) out[path[i]] += s[i];
  return out;
}
// Every run of L spots in a line on an n by n tray (kept per shape).
const LINES = {};
export function sktLines(n, L) {
  const key = n + ':' + L; if (LINES[key]) return LINES[key];
  const out = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const er = r + dr * (L - 1), ec = c + dc * (L - 1);
    if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
    out.push(Array.from({ length: L }, (_, i) => (r + dr * i) * n + c + dc * i));
  }
  return (LINES[key] = out);
}
// The first line of tops all p's ([] where there is none).
export function sktLine(st, n, L, p) { for (const ln of sktLines(n, L)) if (ln.every(k => sktTop(st[k]) === p)) return ln; return []; }
export function create(type, rng) {
  const t = tuneLive(type), n = Number(t.size) === 5 ? 5 : 4, L = Math.max(4, Math.min(n, Number(t.line) || 4));
  const start = Math.max(1, Math.min(3, Number(t.start) || 2)), chips = Math.max(4, Math.min(12, Number(t.chips) || 10));
  const st = Array(n * n).fill('');
  const own = t.own !== 'off';
  [0, n - 1, n * (n - 1), n * n - 1].forEach((k, i) => { st[k] = 'N'.repeat(start) + (own ? (i === 0 || i === 3 ? 'X' : 'O') : ''); });
  return { type, v: 1, n, L, st, left: { X: chips, O: chips }, chips, moves: 0, last: null };
}
export function canMove(mini, p) { return mini.left[p] > 0; }
export function apply(mini, p, m, rng, idx) {
  const n = mini.n, q = other(p);
  if (!(mini.left[p] > 0)) return { ok: false, reason: 'out' };
  if (!m || typeof m !== 'object' || !sktPathOk(mini.st, n, m.c, m.path)) return { ok: false, reason: 'bad' };
  const pre = mini.st.slice(), path = m.path.slice();
  mini.st = sktPlay(pre, p, m.c, path); mini.left[p]--; mini.moves++;
  const mine = sktLine(mini.st, n, mini.L, p), theirs = mine.length ? [] : sktLine(mini.st, n, mini.L, q);
  const win = mine.length ? mine : theirs;
  mini.last = { by: p, c: m.c, path, pre, win, left: { X: mini.left.X, O: mini.left.O } };
  mini.winCells = win.length ? win : null;
  if (mine.length) return { ok: true, outcome: 'win', note: 'line' };
  if (theirs.length) return { ok: true, outcome: 'win', winner: q, note: 'gift' };
  if (!mini.left.X && !mini.left.O) return { ok: true, outcome: 'draw', note: 'tie' };
  return { ok: true, outcome: 'continue', note: 'move' };
}
export function timeoutClose(mini, p) { return null; }          // (the whole turn is one move: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
// Every legal walk from spot c (at most `cap`: a tall stack has thousands; past the cap, walks drawn at random).
export function sktPaths(st, n, c, cap, rng) {
  const len = st[c].length + 1, out = [];
  let count = 4; for (let i = 1; i < len; i++) count *= 3;
  if (cap && count > cap && rng) {
    for (let t = 0; t < cap; t++) { const path = []; for (let i = 0; i < len; i++) { const nx = sktNext(n, c, path); path.push(nx[Math.floor(rng() * nx.length)]); } out.push(path); }
    return out;
  }
  const walk = path => { if (path.length === len) { out.push(path.slice()); return; } for (const k of sktNext(n, c, path)) { path.push(k); walk(path); path.pop(); } };
  walk([]);
  return out;
}
export function sktMoves(st, n, cap, rng) { const out = []; for (let c = 0; c < st.length; c++) if (st[c]) for (const path of sktPaths(st, n, c, cap, rng)) out.push({ c, path }); return out; }
export function randomMove(mini, p, rng, from, empties) {
  if (!(mini.left[p] > 0)) return null;
  const spots = []; mini.st.forEach((s, k) => { if (s) spots.push(k); });
  const c = from(spots), path = [];
  for (let i = 0; i <= mini.st[c].length; i++) path.push(from(sktNext(mini.n, c, path)));
  return { c, path };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.sk = JSON.parse(JSON.stringify(mini.last)); }
export const sktMs = l => SKT.place + SKT.lift + (l && l.path ? l.path.length : 0) * SKT.step;   // a move, played: the last chip down
export function flashMs(f, winLen, won) { return sktMs(f.sk) + SKT.hold + (won ? SKT.win : 0); }
