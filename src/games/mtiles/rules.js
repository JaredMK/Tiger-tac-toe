// Merge Tiles: the rules (pure: no page, no clock; the server runs the same code).
// A board of `n` by `n` numbered tiles (4 by default). A move is one swipe, 'u' | 'd' | 'l' | 'r': every tile slides
// that way as far as it can go, and two equal tiles that meet become one of twice the value (a tile merges once a
// swipe, the pair nearest the wall the tiles slide to first); the mover scores the value of every tile so made. A swipe
// that moves nothing is no move. The first score at `target` takes the square.
// The new tile: after every swipe a tile (a 2, a 4 with chance `fourPct`) appears on a random empty cell of that
// board, drawn with the move's rng (the server's online) at the END of the move: it is the next swipe's tile, on show
// before that swipe is chosen (`nx` its cell), so a swipe itself draws nothing the mover has not seen. (What it leaves
// is still the server's: the tile after it. So online the swipe shows when the record lands, not before.)
// Boards (`boards`): 'shared' (the default: one board for both, bd.S: what a swipe leaves is the other player's to
// merge) or 'race' (a board each, bd.X and bd.O, dealt alike; the tile after a swipe is the swiper's own next one).
// A board each is played in equal swipes: the target takes the square outright only for a player who has not swiped
// more often (`sw`); reached with a swipe in hand (`final = { by }`, note 'reached' still a 'continue'), the other
// player gets one swipe to answer: more points takes it ('passed'), level is a draw ('tie', the square resets), fewer
// leaves it ('held', `winner`); the leader swiping there again first takes it ('unanswered').
// Never stuck: when the board the next swipe is on has no swipe that moves a tile, it is cleared and dealt afresh
// (`fresh`: the start tiles and a new tile, the scores kept), so the player on the move always has a swipe.
// Nothing hidden.
import { tuneLive } from '../../core/tune.js';

// A move's moments, ms from the move (view.js and the stylesheet's [mtiles] block mirror them): the tiles slide, the
// merged ones pop, the new tile appears; a board dealt afresh wipes after them.
export const MT = { slide: 150, pop: 190, spawn: 170, wipe: 420, hold: 320, win: 400 };
export const MT_DIRS = ['u', 'd', 'l', 'r'];
// The cells of each line a swipe slides along, the wall end first.
function lines(n, dir) {
  const out = [];
  for (let a = 0; a < n; a++) {
    const l = [];
    for (let b = 0; b < n; b++) l.push(dir === 'l' || dir === 'r' ? a * n + b : b * n + a);
    out.push(dir === 'r' || dir === 'd' ? l.reverse() : l);
  }
  return out;
}
// A swipe worked out without making it: { cells (after), moves: [[from, to, value, merged 0|1]] for every tile, gain
// (the values of the tiles made), moved }.
export function mtSlide(cells, n, dir) {
  const out = Array(n * n).fill(0), moves = [];
  let gain = 0, moved = false;
  if (!MT_DIRS.includes(dir)) return { cells: cells.slice(), moves, gain, moved };
  for (const l of lines(n, dir)) {
    let j = 0, open = false;                                       // open: the tile at j - 1 may still merge
    for (const k of l) {
      const v = cells[k]; if (!v) continue;
      if (open && out[l[j - 1]] === v) { out[l[j - 1]] = 2 * v; gain += 2 * v; open = false; moves.push([k, l[j - 1], v, 1]); moved = true; }
      else { out[l[j]] = v; open = true; moves.push([k, l[j], v, 0]); if (l[j] !== k) moved = true; j++; }
    }
  }
  return { cells: out, moves, gain, moved };
}
export const mtDirs = (cells, n) => MT_DIRS.filter(d => mtSlide(cells, n, d).moved);
export const mtCfg = t => {
  const n = [3, 4, 5].includes(Number(t.size)) ? Number(t.size) : 4;
  return { n, target: Math.max(4, Math.round(Number(t.target)) || 40), start: Math.max(0, Math.min(n * n - 2, Math.round(Number(t.start)) || 0)), four: Math.max(0, Math.min(100, Number(t.fourPct) || 0)) / 100, race: t.boards === 'race' };
};
// The board a player's swipe is on (shared: the one board).
export const mtKey = (mini, p) => (mini.bd.S ? 'S' : p);
export const mtBoard = (mini, p) => mini.bd[mtKey(mini, p)];
function spawn(cells, c, rng) {
  const empty = []; cells.forEach((v, k) => { if (!v) empty.push(k); });
  if (!empty.length) return null;
  const k = empty[Math.floor(rng() * empty.length)], v = rng() < c.four ? 4 : 2;
  cells[k] = v; return [k, v];
}
// A fresh board: the start tiles and the new tile on it, dealt until some swipe moves a tile (a board with a tile
// and a gap nearly always has one; the loop is capped, and a last board of one tile in a corner always has two).
function deal(c, rng) {
  for (let t = 0; t < 30; t++) {
    const cells = Array(c.n * c.n).fill(0);
    for (let i = 0; i < c.start; i++) spawn(cells, c, rng);
    const s = spawn(cells, c, rng);
    if (mtDirs(cells, c.n).length) return { cells, nx: s ? s[0] : -1 };
  }
  const cells = Array(c.n * c.n).fill(0); cells[0] = 2; return { cells, nx: 0 };
}
const cfgOf = mini => ({ n: mini.n, target: mini.target, start: mini.start, four: mini.four, race: !mini.bd.S });
export function create(type, rng) {
  const c = mtCfg(tuneLive(type)), b = deal(c, rng), bd = {};
  for (const key of c.race ? ['X', 'O'] : ['S']) bd[key] = { cells: b.cells.slice(), nx: b.nx };   // (a board each: dealt alike)
  const mini = { type, v: 1, n: c.n, target: c.target, start: c.start, four: c.four, bd, score: { X: 0, O: 0 }, last: null };
  if (c.race) { mini.sw = { X: 0, O: 0 }; mini.final = null; }
  return mini;
}
export function canMove(mini, p) { return true; }                // (the board the next swipe is on always has one: apply deals it afresh otherwise)
export function apply(mini, p, m, rng, idx) {
  const n = mini.n, key = mtKey(mini, p), b = mini.bd[key], s = typeof m === 'string' ? mtSlide(b.cells, n, m) : null;
  if (!s || !s.moved) return { ok: false, reason: 'bad' };
  const before = b.cells.slice(), from = mini.score[p], c = cfgOf(mini);
  b.cells = s.cells; mini.score[p] = from + s.gain;
  const last = { by: p, dir: m, key, before, was: b.nx, moves: s.moves, gain: s.gain, from, to: mini.score[p], sp: null, fresh: null };
  mini.last = last;
  if (!mini.bd.S) {                                               // a board each: equal swipes
    const q = p === 'X' ? 'O' : 'X', fin = mini.final;
    mini.sw[p]++;
    if (fin && fin.by === q) {                                      // the answer: more takes it, level is a draw, fewer leaves it
      b.nx = -1;
      if (mini.score[p] > mini.score[q]) return { ok: true, outcome: 'win', note: 'passed' };
      return mini.score[p] === mini.score[q] ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: q, note: 'held' };
    }
    if (fin && fin.by === p) { b.nx = -1; return { ok: true, outcome: 'win', note: 'unanswered' }; }   // (the leader swiped there again before any answer)
    if (mini.score[p] >= mini.target && mini.sw[p] > mini.sw[q]) mini.final = { by: p };   // reached with a swipe in hand: the other player gets one to answer
    else if (mini.score[p] >= mini.target) { b.nx = -1; return { ok: true, outcome: 'win', note: 'reached' }; }
  } else if (mini.score[p] >= mini.target) { b.nx = -1; return { ok: true, outcome: 'win', note: 'reached' }; }
  last.sp = spawn(b.cells, c, rng); b.nx = last.sp ? last.sp[0] : -1;
  if (!mtDirs(b.cells, n).length) {                               // no swipe left on it: the board is dealt afresh
    const f = deal(c, rng); b.cells = f.cells; b.nx = f.nx;
    last.fresh = { cells: f.cells.slice(), nx: f.nx };
  }
  return { ok: true, outcome: 'continue', note: mini.final && mini.final.by === p && mini.sw[p] > 0 && last.to >= mini.target ? 'reached' : s.gain ? 'merge' : 'slide' };
}
export function timeoutClose(mini, p) { return null; }          // (a move is one swipe: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const d = mtDirs(mtBoard(mini, p).cells, mini.n); return d.length ? from(d) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.mt = JSON.parse(JSON.stringify(mini.last)); }
// A move, played: the slide, the pops where tiles merged, the new tile; then the wipe of a board dealt afresh.
export const mtMs = l => MT.slide + (l && l.gain ? MT.pop : 0) + (l && l.sp ? MT.spawn : 0) + (l && l.fresh ? MT.wipe : 0);
export function flashMs(f, winLen, won) { return mtMs(f.mt) + MT.hold + (won ? MT.win : 0); }
