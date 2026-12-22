// New v4 squares send two junk rows per clear and can hold one piece. Saved v3 battles send one row.
// Each junk row of a v4 square has `battleGaps` gaps (the admin's), a v3 one a single gap.
// The line-race description below applies to saved v2 and earlier squares.
// Block Drop: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own board (`grid[p]`: rows from the bottom, each cell 0 or a piece's colour) and their own run of
// pieces (the k-th piece of a player is the same wherever it is worked out: `blockKind`, from the square's public
// seed). A turn is `pieces` pieces, one a move (the turn is held between them, `again`): a move is where to drop the
// piece, `{ r, c }` (its turn of four, its left column); it falls straight down and rests on what is there. A full
// row clears and counts a line. A piece that would rest above the top fills the board: it is cleared and its player
// loses a line, and the turn ends. First to `lines` lines takes the square. Nothing hidden, nothing by chance: the
// server makes the same move.
// Equal turns (`even`, on by default: without it both players finish on the same turn nearly every time and the first
// to move takes three squares in four): a player who reaches the target having had a turn more than the other
// (`mini.final`) does not take the square yet: the other player has one turn to answer. Reaching the target too, the
// fewer pieces used wins; level, the fewer blocks left on the board; still level, a draw and the square resets.
// Falling short leaves it to the first (`held`, with `winner`); an answer never made is taken by the leader's next
// move there (`unanswered`). A turn left unfinished when its time runs out ends there ('end', timeoutClose).
// Junk rows (`junk`, off by default): two or more rows cleared by one piece send one junk row fewer than that to the
// other player's board, pushed in under their stack (one gap in each, drawn by the move's rng); a stack pushed over
// the top clears that board and costs its player a line.
import { makeRng, needRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

export const BLOCKS = { fall: 300, clear: 300, sink: 240, hold: 380, junkCol: 9 };   // ms: the piece's fall, a cleared row's flash, the blocks above dropping into the gap; the colour of a junk cell
// How far each block above a cleared row drops once the rows have gone: the number of cleared rows under it.
export const blockSink = (cleared, y) => cleared.reduce((n, r) => n + (r < y ? 1 : 0), 0);
const sinks = bd => !bd.over && bd.cleared.length > 0 && (bd.was.some((row, y) => !bd.cleared.includes(y) && blockSink(bd.cleared, y) && row.some(v => v)) || bd.at.some(([, y]) => !bd.cleared.includes(y) && blockSink(bd.cleared, y)));
// The pieces, each turn of it as cells [x, y], y up from its foot. A square dealt before (no `v`) draws the first four
// (never more than three cells but for the square); a square dealt from November 2026 (`v: 2`) draws the seven
// tetrominoes (I, O, T, S, Z, J, L: KINDS 4 to 10), each as often as another.
const turns = base => {                                           // every distinct quarter turn of a shape, each moved to its corner
  const out = [], key = c => c.map(q => q.join(',')).sort().join(' ');
  let c = base;
  for (let k = 0; k < 4; k++) {
    const mx = Math.min(...c.map(q => q[0])), my = Math.min(...c.map(q => q[1])), n = c.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    if (!out.some(o => key(o) === key(n))) out.push(n);
    c = c.map(([x, y]) => [y, -x]);
  }
  return out;
};
export const KINDS = [
  { id: 'two', w: 2, rot: [[[0, 0], [1, 0]], [[0, 0], [0, 1]]] },
  { id: 'three', w: 2, rot: [[[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]]] },
  { id: 'corner', w: 3, rot: [[[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]], [[1, 0], [0, 1], [1, 1]], [[0, 0], [0, 1], [1, 1]]] },
  { id: 'square', w: 1, rot: [[[0, 0], [1, 0], [0, 1], [1, 1]]] },
  { id: 'I', w: 1, rot: turns([[0, 0], [1, 0], [2, 0], [3, 0]]) },
  { id: 'O', w: 1, rot: turns([[0, 0], [1, 0], [0, 1], [1, 1]]) },
  { id: 'T', w: 1, rot: turns([[0, 1], [1, 1], [2, 1], [1, 0]]) },
  { id: 'S', w: 1, rot: turns([[0, 0], [1, 0], [1, 1], [2, 1]]) },
  { id: 'Z', w: 1, rot: turns([[1, 0], [2, 0], [0, 1], [1, 1]]) },
  { id: 'J', w: 1, rot: turns([[0, 0], [1, 0], [2, 0], [0, 1]]) },
  { id: 'L', w: 1, rot: turns([[0, 0], [1, 0], [2, 0], [2, 1]]) },
];
const SET = mini => (mini && mini.v >= 2 ? [4, 5, 6, 7, 8, 9, 10] : [0, 1, 2, 3]);
export const blockJunk = mini => (mini && mini.v >= 2 ? 30 : BLOCKS.junkCol);   // a junk cell's value (a square from before: 9)
export const blockBattle = mini => !!mini && mini.v >= 3;
// The gaps in a junk row on a board `cols` wide: at least one, and always a block or more left in the row.
export const blockGaps = (n, cols) => Math.max(1, Math.min(cols - 1, Math.floor(Number(n)) || 1));
// The columns left open in one junk row: `n` different ones, each as likely as another.
function junkGaps(random, cols, n) {
  const free = Array.from({ length: cols }, (_, x) => x), out = [];
  while (out.length < n) out.push(free.splice(Math.floor(random() * free.length), 1)[0]);
  return out.sort((a, b) => a - b);
}
export function blocksCfg(mini) {
  const t = tune(mini), battle = blockBattle(mini);
  return { battle, attackRows: mini?.v >= 4 ? 2 : 1, gaps: mini?.v >= 4 ? blockGaps(t.battleGaps, mini.cols) : 1, lines: t.lines, pieces: battle ? t.battlePieces : t.pieces, junk: battle || t.junk === 'on', even: !battle && t.even !== 'off' };
}
// Rows are indexed from the floor. Each inserted row raises every existing row. `holes` is the open columns of each row.
// Keep an overflow flag even though the cells above the ceiling leave the array.
export function blockGarbage(grid, holes, value = 30) {
  const next = grid.map(row => row.slice()), cols = grid[0].length;
  let over = false;
  for (const gaps of holes) {
    if (next[next.length - 1].some(Boolean)) over = true;
    next.pop();
    next.unshift(Array.from({ length: cols }, (_, x) => gaps.includes(x) ? 0 : value));
  }
  return { grid: next, over };
}
export function create(type, rng) {
  const t = tuneLive(type), cols = t.battleCols, rows = t.battleRows, empty = () => Array.from({ length: rows }, () => Array(cols).fill(0));
  const seed = Math.floor(needRng(rng)() * 1e9), m = { type, v: 4, seed, sent: { X: 0, O: 0 }, over: null, cols, rows, grid: { X: empty(), O: empty() }, lines: { X: 0, O: 0 }, k: { X: 0, O: 0 }, turns: { X: 0, O: 0 }, run: null, final: null, last: null };
  m.current = { X: blockDraw(m, 'X', 0), O: blockDraw(m, 'O', 0) };
  m.next = { X: 1, O: 1 }; m.held = { X: null, O: null }; m.holdUsed = { X: false, O: false };
  return m;
}
function blockDraw(mini, p, k) { const r = makeRng(`blocks:${mini.seed}:${p}:${k}`), set = SET(mini), tot = set.reduce((x, i) => x + KINDS[i].w, 0); let v = r() * tot; for (const i of set) { v -= KINDS[i].w; if (v < 0) return i; } return set[0]; }
export function blockKind(mini, p, k) {
  if (mini.v >= 4) {
    if (k === mini.k[p]) return mini.current[p];
    if (k > mini.k[p]) return blockDraw(mini, p, mini.next[p] + k - mini.k[p] - 1);
  }
  return blockDraw(mini, p, k);
}
export const blockCanHold = (mini, p) => !!(mini?.v >= 4 && (p === 'X' || p === 'O') && !mini.over && !mini.holdUsed[p] && (!mini.run || mini.run.by === p));
export function blockHold(mini, p) {
  if (!blockCanHold(mini, p)) return null;
  const copy = JSON.parse(JSON.stringify(mini));
  return battleHold(copy, p).ok ? copy : null;
}
function battleHold(mini, p) {
  if (!blockCanHold(mini, p)) return { ok: false, reason: 'hold' };
  const c = blocksCfg(mini), o = p === 'X' ? 'O' : 'X', mine = mini.run && mini.run.by === p;
  const currentFrom = mini.current[p], heldFrom = mini.held[p];
  if (!mine) mini.turns[p] = (mini.turns[p] || 0) + 1;
  mini.held[p] = currentFrom;
  mini.current[p] = heldFrom == null ? blockDraw(mini, p, mini.next[p]++) : heldFrom;
  mini.holdUsed[p] = true;
  const left = mine ? mini.run.left : c.pieces;
  mini.run = { by: p, left };
  mini.last = { battle: true, hold: true, action: 'hold', by: p, kind: currentFrom,
    currentFrom, currentTo: mini.current[p], heldFrom, heldTo: mini.held[p],
    r: 0, c: 0, at: [], cleared: [], over: false, junk: 0, holes: [], hit: false, topped: null,
    from: mini.lines[p], to: mini.lines[p], sentFrom: mini.sent[p], sentTo: mini.sent[p], left,
    was: mini.grid[p].map(row => row.slice()), enemyWas: mini.grid[o].map(row => row.slice()), enemyAfter: mini.grid[o].map(row => row.slice()) };
  return { ok: true, outcome: 'continue', note: 'hold', again: true };
}
export const blockCells = (kind, r) => { const q = KINDS[kind].rot; return q[((r % q.length) + q.length) % q.length]; };
export const blockWide = cells => cells.reduce((x, c) => Math.max(x, c[0]), 0) + 1;
// Where a piece dropped with its left edge on column c comes to rest on a grid: its cells [x, y], or null off the sides.
export function blockRest(grid, cells, c) {
  const cols = grid[0].length, rows = grid.length;
  if (!Number.isInteger(c) || c < 0 || c + blockWide(cells) > cols) return null;
  const top = x => { for (let y = rows - 1; y >= 0; y--) if (grid[y][x]) return y + 1; return 0; };
  const y0 = cells.reduce((m, [dx, dy]) => Math.max(m, top(c + dx) - dy), 0);
  return cells.map(([dx, dy]) => [c + dx, y0 + dy]);
}
// The move worked out on a copy: { grid, at (the cells), cleared (rows, as they stood), over (the board filled) }.
export function blockTry(grid, kind, r, c) {
  const at = blockRest(grid, blockCells(kind, r), c); if (!at) return null;
  const rows = grid.length, cols = grid[0].length;
  if (at.some(q => q[1] >= rows)) return { grid: grid.map(() => Array(cols).fill(0)), at, cleared: [], over: true };
  const g = grid.map(row => row.slice()); at.forEach(([x, y]) => { g[y][x] = kind + 1; });
  const cleared = []; g.forEach((row, y) => { if (row.every(v => v)) cleared.push(y); });
  const kept = g.filter((row, y) => !cleared.includes(y)); while (kept.length < rows) kept.push(Array(cols).fill(0));
  return { grid: kept, at, cleared, over: false };
}
export function blockPlaces(grid, kind) { const out = []; KINDS[kind].rot.forEach((cells, r) => { for (let c = 0; c + blockWide(cells) <= grid[0].length; c++) out.push({ r, c }); }); return out; }
export function apply(mini, p, m, rng, idx) {
  if (blockBattle(mini)) return battleApply(mini, p, m, rng);
  const c = blocksCfg(mini), o = p === 'X' ? 'O' : 'X', mine = mini.run && mini.run.by === p;
  const answering = mini.final && mini.final.by === o;
  if (m === 'end') { if (!mine) return { ok: false, reason: 'norun' }; mini.run = null; return answering ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'continue', note: 'end' }; }
  if (!m || typeof m !== 'object' || !Number.isInteger(m.r) || m.r < 0 || m.r > 3 || !Number.isInteger(m.c)) return { ok: false, reason: 'bad' };
  const kind = blockKind(mini, p, mini.k[p]), t = blockTry(mini.grid[p], kind, m.r, m.c);
  if (!t) return { ok: false, reason: 'off' };
  if (mini.final && mini.final.by === p) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }   // (the answer was never made: the square is the leader's)
  if (!mine) mini.turns[p] = (mini.turns[p] || 0) + 1;
  const was = mini.grid[p].map(row => row.slice()), from = mini.lines[p];
  mini.grid[p] = t.grid; mini.k[p]++;
  mini.lines[p] = t.over ? Math.max(0, from - 1) : Math.min(c.lines, from + t.cleared.length);
  let junk = 0, hit = false;
  if (c.junk && t.cleared.length > 1 && mini.lines[p] < c.lines) {    // junk rows in under the other player's stack
    const r = needRng(rng), g = mini.grid[o]; junk = t.cleared.length - 1;
    if (g.slice(mini.rows - junk).some(row => row.some(v => v))) { mini.grid[o] = g.map(() => Array(mini.cols).fill(0)); mini.lines[o] = Math.max(0, mini.lines[o] - 1); hit = true; }
    else { for (let k = 0; k < junk; k++) { const gap = Math.floor(r() * mini.cols); g.pop(); g.unshift(Array.from({ length: mini.cols }, (_, x) => (x === gap ? 0 : blockJunk(mini)))); } }
  }
  const left = t.over ? 0 : (mine ? mini.run.left : c.pieces) - 1;
  mini.last = { by: p, kind, r: m.r % KINDS[kind].rot.length, c: m.c, at: t.at, cleared: t.cleared, over: t.over, junk, hit, from, to: mini.lines[p], left, was };
  const blocksLeft = q => mini.grid[q].reduce((x, row) => x + row.filter(v => v).length, 0);
  if (mini.lines[p] >= c.lines) {
    mini.run = null;
    if (answering) {                                                // the answer reached the target too: the fewer pieces, then the cleaner board
      const f = mini.final, mineLeft = blocksLeft(p), d = (mini.k[p] - f.k) || (mineLeft - f.left);
      mini.last.ans = { k: mini.k[p], left: mineLeft, fk: f.k, fleft: f.left };
      return d < 0 ? { ok: true, outcome: 'win', note: 'passed' } : d > 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
    }
    if (c.even && (mini.turns[p] || 0) > (mini.turns[o] || 0)) { mini.final = { by: p, k: mini.k[p], left: blocksLeft(p) }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'won' };
  }
  if (answering && left <= 0) { mini.run = null; return { ok: true, outcome: 'win', winner: o, note: 'held' }; }
  mini.run = left > 0 ? { by: p, left } : null;
  return { ok: true, outcome: 'continue', note: t.over ? 'over' : t.cleared.length ? 'line' : 'place', again: left > 0 };
}
function battleApply(mini, p, m, rng) {
  const c = blocksCfg(mini), o = p === 'X' ? 'O' : 'X', mine = mini.run && mini.run.by === p;
  if (mini.over || (mini.run && !mine)) return { ok: false, reason: 'over' };
  if (m === 'hold') return battleHold(mini, p);
  if (m === 'end') {
    if (!mine) return { ok: false, reason: 'norun' };
    mini.run = null;
    return { ok: true, outcome: 'continue', note: 'end' };
  }
  if (!m || typeof m !== 'object' || !Number.isInteger(m.r) || m.r < 0 || m.r > 3 || !Number.isInteger(m.c)) return { ok: false, reason: 'bad' };
  const kind = blockKind(mini, p, mini.k[p]), t = blockTry(mini.grid[p], kind, m.r, m.c);
  if (!t) return { ok: false, reason: 'off' };
  const junk = t.over ? 0 : t.cleared.length * c.attackRows;
  const random = junk ? needRng(rng) : null;
  const holes = Array.from({ length: junk }, () => junkGaps(random, mini.cols, c.gaps));
  const was = mini.grid[p].map(row => row.slice()), enemyWas = mini.grid[o].map(row => row.slice());
  const attack = blockGarbage(enemyWas, holes, blockJunk(mini));
  const from = mini.lines[p], sentFrom = mini.sent?.[p] || 0;
  if (!mine) mini.turns[p] = (mini.turns[p] || 0) + 1;
  mini.k[p]++;
  if (mini.v >= 4) { mini.current[p] = blockDraw(mini, p, mini.next[p]++); mini.holdUsed[p] = false; }
  // A failed placement tops out immediately and keeps the old stack for its result.
  mini.grid[p] = t.over ? was : t.grid;
  mini.lines[p] = from + t.cleared.length;
  mini.sent = Object.assign({ X: 0, O: 0 }, mini.sent, { [p]: sentFrom + junk });
  mini.grid[o] = attack.grid;
  const topped = t.over ? p : attack.over ? o : null;
  const left = topped ? 0 : (mine ? mini.run.left : c.pieces) - 1;
  mini.last = { battle: true, by: p, kind, r: m.r % KINDS[kind].rot.length, c: m.c, at: t.at,
    cleared: t.cleared, over: t.over, junk, holes, hit: attack.over, topped,
    from, to: mini.lines[p], sentFrom, sentTo: mini.sent[p], left, was, enemyWas, enemyAfter: attack.grid.map(row => row.slice()) };
  mini.run = !topped && left > 0 ? { by: p, left } : null;
  if (topped) {
    mini.over = topped;
    return { ok: true, outcome: 'win', winner: topped === p ? o : p, note: topped === p ? 'over' : 'attack' };
  }
  return { ok: true, outcome: 'continue', note: junk ? 'line' : 'place', again: left > 0 };
}
export function timeoutClose(mini, p) { return mini.run && mini.run.by === p ? 'end' : null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }
// A move without thought, but not without sense (the tests' stand-in, the flows'): a place that clears a row where
// there is one, else one of the lowest places the piece can rest (any of them at random).
export function randomMove(mini, p, rng, from, empties) {
  const g = mini.grid[p], kind = blockKind(mini, p, mini.k[p]), all = blockPlaces(g, kind).map(m => { const t = blockTry(g, kind, m.r, m.c); return { m, n: t.cleared.length, top: t.over ? 99 : t.at.reduce((x, q) => Math.max(x, q[1]), 0) }; });
  const clear = all.filter(e => e.n > 0); if (clear.length) return from(clear).m;
  const low = Math.min(...all.map(e => e.top)); return from(all.filter(e => e.top === low)).m;
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (m !== 'end' && mini.last) flash.bd = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { return f.bd?.hold ? BLOCKS.hold : f.bd ? BLOCKS.fall + (f.bd.cleared.length || f.bd.over ? BLOCKS.clear : 0) + (sinks(f.bd) ? BLOCKS.sink : 0) + (f.bd.battle && f.bd.junk ? BLOCKS.sink : 0) + BLOCKS.hold + (won ? 500 : 0) : 0; }
export const blockSinks = sinks;
