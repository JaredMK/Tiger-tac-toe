// Blocks: the rules (pure: no page, no clock; the server runs the same code).
// One shared board of 9 by 9 or 6 by 6, its nine boxes marked as on a number-puzzle grid, dealt partly
// filled with plain grey blocks (`fill` % of the cells, from the square's rng; no row, column or box closer than
// BLOX.gap cells to full, and at most `ready` of them left one shape from full). Every turn three shapes are on offer
// (`bloxOffer`: from the square's public seed and the turn's number, so every phone and the server make the same
// ones; original shapes of one to `maxSize` cells, as they are: no turning). A move places one of them on empty cells:
// `{ k, r, c }`, the shape's place in the offer and the board cell its top-left corner goes on. Every row, column and
// box the placement fills is cleared, all at once, and each counts one for the mover; the first to `clears` takes the
// square. An offer always has a shape that fits somewhere (one that has none is dealt again, and the single block is
// put in if it comes to that: a board with a full row cannot stand, so there is always an empty cell), so a turn is
// never stuck. Nothing hidden, nothing by chance once the square is dealt.
import { makeRng, needRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// A move's moments, ms from the move (view.js and the stylesheet's [blox] block mirror them): the shape set down, then
// each cleared line or box flashing and going, `step` apart, `clear` each.
export const BLOX = { n: 9, place: 240, step: 130, clear: 420, hold: 320, win: 400, gap: 2, redeals: 8, wt: [0, 0.5, 1, 2, 3, 3], pack: 0.6 };
// The shapes, each a family of fixed forms ([row, col] cells from the top-left of its box). Original small shapes of
// one to five cells: the single block, bars, corners, the square, the long L, the plus, the big corner and the cup.
const turn = cells => { const h = cells.reduce((m, q) => Math.max(m, q[0]), 0); return cells.map(([r, c]) => [c, h - r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
const forms = (cells, n) => { const out = [cells.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])]; for (let i = 1; i < n; i++) out.push(turn(out[i - 1])); return out; };
const FAMILIES = [
  { id: 'dot', forms: forms([[0, 0]], 1) },
  { id: 'bar2', forms: forms([[0, 0], [0, 1]], 2) },
  { id: 'bar3', forms: forms([[0, 0], [0, 1], [0, 2]], 2) },
  { id: 'bend3', forms: forms([[0, 0], [1, 0], [1, 1]], 4) },
  { id: 'box4', forms: forms([[0, 0], [0, 1], [1, 0], [1, 1]], 1) },
  { id: 'bar4', forms: forms([[0, 0], [0, 1], [0, 2], [0, 3]], 2) },
  { id: 'ell4', forms: forms([[0, 0], [1, 0], [2, 0], [2, 1]], 4) },
  { id: 'plus5', forms: forms([[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], 1) },
  { id: 'bar5', forms: forms([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], 2) },
  { id: 'vee5', forms: forms([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], 4) },
  { id: 'cup5', forms: forms([[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], 4) },
];
// Every shape, flat: { id, fam, size, cells, h, w }. A shape's id is its index here (the move never names it: the offer does).
export const SHAPES = [];
FAMILIES.forEach((f, fi) => f.forms.forEach(cells => SHAPES.push({ id: SHAPES.length, fam: fi, size: cells.length, cells, h: cells.reduce((m, q) => Math.max(m, q[0]), 0) + 1, w: cells.reduce((m, q) => Math.max(m, q[1]), 0) + 1 })));
const FIRST = FAMILIES.map((f, fi) => SHAPES.findIndex(s => s.fam === fi));
export const bloxN = cells => cells.length === 36 ? 6 : 9;
export function bloxCfg(mini) { const t = tune(mini), n = bloxN(mini.cells); return { clears: t.clears, offer: t.offer, maxSize: n === 6 ? Math.min(4, t.maxSize) : t.maxSize, n, box: n / 3 }; }
// A solid 2x2 fills an entire compact scoring box without any setup. New compact
// squares leave it out; saved squares keep their exact old pool and seeded offers.
export const bloxPool = (size, n = 9, version = 1) => SHAPES.filter(s => s.size <= Math.max(1, n === 6 ? Math.min(size, 4) : size) && (n !== 6 || Math.max(s.h, s.w) <= 3) && !(n === 6 && version >= 3 && s.size === 4 && s.h === 2 && s.w === 2));
// Does shape s fit with its top-left corner on (r, c)?
export function bloxFits(cells, s, r, c) {
  const N = bloxN(cells);
  if (!s || !Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r + s.h > N || c + s.w > N) return false;
  for (const [dr, dc] of s.cells) if (cells[(r + dr) * N + c + dc]) return false;
  return true;
}
export function bloxPlaces(cells, s) { const N = bloxN(cells), out = []; for (let r = 0; r + s.h <= N; r++) for (let c = 0; c + s.w <= N; c++) if (bloxFits(cells, s, r, c)) out.push([r, c]); return out; }
export const bloxAny = (cells, s) => { const N = bloxN(cells); for (let r = 0; r + s.h <= N; r++) for (let c = 0; c + s.w <= N; c++) if (bloxFits(cells, s, r, c)) return true; return false; };
// Rows, columns and nine boxes (a box: 0..8, row by row), indexed for each supported board.
const GRIDS = new Map(), LINE_LISTS = new Map();
function grid(n) {
  if (GRIDS.has(n)) return GRIDS.get(n);
  const boxSize = n / 3, line = { r: [], c: [], b: [] };
  for (let i = 0; i < n; i++) {
    line.r.push(Array.from({ length: n }, (_, k) => i * n + k));
    line.c.push(Array.from({ length: n }, (_, k) => k * n + i));
  }
  for (let i = 0; i < 9; i++) {
    const r0 = boxSize * Math.floor(i / 3), c0 = boxSize * (i % 3), box = [];
    for (let r = 0; r < boxSize; r++) for (let c = 0; c < boxSize; c++) box.push((r0 + r) * n + c0 + c);
    line.b.push(box);
  }
  GRIDS.set(n, line); return line;
}
export const bloxLine = (kind, i, n = 9) => grid(n)[kind][i];
export function bloxLines(n = 9) {
  if (!LINE_LISTS.has(n)) LINE_LISTS.set(n, Object.entries(grid(n)).flatMap(([kind, lines]) => lines.map((cells, i) => ({ kind, i, cells }))));
  return LINE_LISTS.get(n);
}
export const BLOX_LINES = bloxLines();
// The full lines among those the cells `at` touch: [['r', i] | ['c', i] | ['b', i]].
export function bloxFull(cells, at) {
  const N = bloxN(cells), box = N / 3, LINE = grid(N), seen = new Set(), out = [];
  for (const k of at) {
    const r = Math.floor(k / N), c = k % N;
    for (const [kind, i] of [['r', r], ['c', c], ['b', 3 * Math.floor(r / box) + Math.floor(c / box)]]) {
      const key = kind + i; if (seen.has(key)) continue; seen.add(key);
      if (LINE[kind][i].every(q => cells[q])) out.push([kind, i]);
    }
  }
  return out;
}
// A placement tried on a copy: { cells (after the clears), at (the cells laid), lines, gone ([[cell, what it was]]) }, or null where it does not fit.
export function bloxTry(cells, s, r, c, p) {
  if (!bloxFits(cells, s, r, c)) return null;
  const N = bloxN(cells), LINE = grid(N), next = cells.slice(), at = s.cells.map(([dr, dc]) => (r + dr) * N + c + dc);
  for (const k of at) next[k] = p;
  const lines = bloxFull(next, at), gone = [];
  if (lines.length) { const g = new Set(); for (const [kind, i] of lines) for (const k of LINE[kind][i]) g.add(k); for (const k of [...g].sort((a, b) => a - b)) { gone.push([k, next[k]]); next[k] = null; } }
  return { cells: next, at, lines, gone };
}
// The shapes on offer on turn `t` of this square: `offer` shape ids, of different families where there are enough,
// from the public seed and the turn's number, the bigger shapes likelier (BLOX.wt, by cells). An offer none of which fits is drawn again (the same for everyone: the
// board is public); past BLOX.redeals draws the single block takes the first place.
export function bloxOffer(mini) {
  const c = bloxCfg(mini), fams = [...new Set(bloxPool(c.maxSize, c.n, mini.v).map(s => s.fam))], n = Math.max(1, Math.min(4, c.offer));
  let out = [];
  for (let j = 0; j <= BLOX.redeals; j++) {
    const rng = makeRng(`blox:${mini.seed}:${mini.t}:${j}`), left = fams.slice();
    out = [];
    for (let k = 0; k < n; k++) {
      const from = left.length ? left : fams, tot = from.reduce((x, f) => x + BLOX.wt[FAMILIES[f].forms[0].length], 0);
      let v = rng() * tot, at = 0; for (let i = 0; i < from.length; i++) { v -= BLOX.wt[FAMILIES[from[i]].forms[0].length]; if (v < 0) { at = i; break; } }
      const pick = from[at]; if (left.length) left.splice(at, 1);
      out.push(FIRST[pick] + Math.floor(rng() * FAMILIES[pick].forms.length));
    }
    if (out.some(id => bloxAny(mini.cells, SHAPES[id]))) return out;
  }
  out[0] = 0;                                                      // (the single block: it fits wherever a cell is empty, and one always is)
  return out;
}
// The board a square starts with: `fill` % of the cells as plain blocks, laid a cell at a time, likelier where its row,
// column and box are already fuller (BLOX.pack: crowded lines beside open room, not an even scatter), none of the 27
// lines and boxes within BLOX.gap cells of full, and at most `ready` cells laid that leave a line one shape from full
// (0: nothing any shape could complete at once, so every clear is one a player set up).
export function bloxOpen(cells, pool) { return pool.some(s => bloxPlaces(cells, s).some(([r, c]) => bloxTry(cells, s, r, c, 'X').lines.length)); }
// Could one shape of the pool fill every empty cell of this line at once?
function fillable(cells, line, pool) {
  const N = bloxN(cells);
  const miss = line.filter(k => !cells[k]);
  if (!miss.length || miss.length > 5) return false;
  const r0 = Math.floor(miss[0] / N), c0 = miss[0] % N;
  for (const s of pool) {
    if (s.size < miss.length) continue;
    for (const [dr, dc] of s.cells) {                               // the shape laid with this cell of it on the line's first gap
      const r = r0 - dr, c = c0 - dc;
      if (!bloxFits(cells, s, r, c)) continue;
      const at = new Set(s.cells.map(([a, b]) => (r + a) * N + c + b));
      if (miss.every(k => at.has(k))) return true;
    }
  }
  return false;
}
function deal(rng, fill, maxSize, lines, N = 9, version = 1) {
  const box = N / 3, LINE = grid(N), boxCap = box * box - Math.min(2, box - 1);
  const want = Math.round(N * N * Math.max(0, Math.min(70, fill)) / 100), pool = bloxPool(maxSize, N, version), cap = N - BLOX.gap;
  const cells = Array(N * N).fill(null), rows = Array(N).fill(0), cols = Array(N).fill(0), boxes = Array(9).fill(0), ban = Array(N * N).fill(false);
  const boxOf = k => 3 * Math.floor(Math.floor(k / N) / box) + Math.floor((k % N) / box);
  let ready = 0;
  for (let n = 0, guard = 0; n < want && guard < 4 * N * N; guard++) {   // a cell at a time, likelier where its row, column and box are already fuller (BLOX.pack): crowded lines and open room, not an even scatter
    const w = []; let tot = 0;
    for (let k = 0; k < N * N; k++) {
      const r = Math.floor(k / N), c = k % N, b = boxOf(k);
      const v = cells[k] || ban[k] || rows[r] >= cap || cols[c] >= cap || boxes[b] >= boxCap ? 0 : Math.exp(BLOX.pack * (rows[r] + cols[c] + boxes[b]));
      w.push(v); tot += v;
    }
    if (!tot) break;
    let v = rng() * tot, k = 0; for (; k < N * N - 1; k++) { v -= w[k]; if (v < 0) break; }
    while (!w[k]) k = (k + 1) % (N * N);
    const r = Math.floor(k / N), c = k % N, b = boxOf(k);
    cells[k] = 'N';
    if (fillable(cells, LINE.r[r], pool) || fillable(cells, LINE.c[c], pool) || fillable(cells, LINE.b[b], pool)) { if (ready >= lines) { cells[k] = null; ban[k] = true; continue; } ready++; }   // (it would leave a line one shape from full: not this cell)
    rows[r]++; cols[c]++; boxes[b]++; n++;
  }
  return cells;
}
export function create(type, rng) {
  const t = tuneLive(type), r = needRng(rng);
  return { type, v: 3, seed: Math.floor(r() * 1e9), t: 0, cells: deal(r, t.fill, t.maxSize, t.ready, t.board === 6 ? 6 : 9, 3), got: { X: 0, O: 0 }, last: null };
}
export function canMove(mini, p) { return true; }                  // (an offer always holds a shape that fits)
export function apply(mini, p, m, rng, idx) {
  if (!m || typeof m !== 'object' || !Number.isInteger(m.k) || !Number.isInteger(m.r) || !Number.isInteger(m.c)) return { ok: false, reason: 'bad' };
  const offer = bloxOffer(mini), c = bloxCfg(mini);
  if (m.k < 0 || m.k >= offer.length) return { ok: false, reason: 'bad' };
  const s = SHAPES[offer[m.k]], t = bloxTry(mini.cells, s, m.r, m.c, p);
  if (!t) return { ok: false, reason: 'off' };
  const from = mini.got[p];
  mini.cells = t.cells; mini.got[p] = from + t.lines.length;
  mini.last = { by: p, k: m.k, s: s.id, r: m.r, c: m.c, at: t.at, lines: t.lines, gone: t.gone, from, to: mini.got[p], t: mini.t };
  mini.t++;
  if (mini.got[p] >= c.clears) return { ok: true, outcome: 'win', note: 'clears' };
  return { ok: true, outcome: 'continue', note: t.lines.length ? 'clear' : 'place' };
}
export function timeoutClose(mini, p) { return null; }            // (a move is one placement: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function bloxMoves(mini) { const out = []; bloxOffer(mini).forEach((id, k) => { for (const [r, c] of bloxPlaces(mini.cells, SHAPES[id])) out.push({ k, r, c }); }); return out; }
export function randomMove(mini, p, rng, from, empties) { const mv = bloxMoves(mini); return mv.length ? from(mv) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.bx = JSON.parse(JSON.stringify(mini.last)); }
export const bloxMs = l => BLOX.place + (l && l.lines && l.lines.length ? (l.lines.length - 1) * BLOX.step + BLOX.clear : 0);   // a move, played: the shape down, the last line gone
export function flashMs(f, winLen, won) { return bloxMs(f.bx) + BLOX.hold + (won ? BLOX.win : 0); }
