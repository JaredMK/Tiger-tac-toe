// Water Works: the rules (pure: no page, no clock; the server runs the same code).
// One pipe grid for both, `w` cells wide and `h` tall (`cells`: a string, one hex digit a cell, row by row from the
// top: a pipe's open sides as bits, 1 up, 2 right, 4 down, 8 left; '0' an empty cell). One tap stands over the middle
// of the top row, and the cell under it starts with a pipe open left, right and down. X's garden lies under the
// bottom left cell, O's under the bottom right one. Water runs from the tap through every pipe joined to it, open
// side to open side (`pipeWet`). The pipe to lay is on show before the turn (`offer`: 'I' a straight, 'L' a bend,
// 'T' a three-way; drawn at the deal and again at the end of every move, by the move's rng: the server's online). A
// move lays it, `{ c, m }`: the cell and the way round it lies (its open sides; a rotation of the offered shape).
// `mode` 'join' (the default): on an empty cell where it joins the water, and there it stays for good, so the grid
// only fills and a square must end. 'free': anywhere, also in place of a pipe with no water in it (`swap` 'once': the
// new pipe is bolted down, `bolt`). Never a lay that would leave either garden with no way to the water (`pipeNeed`),
// and never one that waters the other player's garden alone. Water out of the bottom of the mover's garden's corner
// cell takes the square. A player the offered pipe fits nowhere for passes ('pass': the pipe is swapped for another
// shape); a pipe that fits nowhere for either is turned to the next shape, and with none, or after `cap` turns, the
// square is a draw. Nothing hidden. One player alone can always lay a way to their garden.
import { needRng, randInt } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const PIPET = { lay: 280, flow: 150, hold: 360, win: 800 };  // ms: the pipe set down, the water's way on a cell at a time, the result, a garden's moment
export const PIPE_ROT = { I: [5, 10], L: [3, 6, 12, 9], T: [7, 14, 13, 11] };
export const PIPE_SHAPES = ['I', 'L', 'T'];
const DIRS = [[1, -1, 0, 4], [2, 0, 1, 8], [4, 1, 0, 1], [8, 0, -1, 2]];   // [side, row step, column step, the side it meets]
const hex = v => v.toString(16), bits = ch => parseInt(ch, 16) || 0;
export const pipeAt = (mini, i) => bits(mini.cells[i]);
export const pipeBolted = (mini, i) => !!mini.once && !!mini.bolt && mini.bolt[i] === '1';   // a pipe laid in place of another is bolted down: it is never changed again
export const pipeTap = mini => (mini.w >> 1);                      // the cell under the tap (in the top row)
export const pipeGarden = (mini, p) => (p === 'X' ? (mini.h - 1) * mini.w : mini.h * mini.w - 1);
export function pipeDraw(mini, rng) { const k = randInt(rng, 100), a = mini.wI, b = a + mini.wL; return k < a ? 'I' : k < b ? 'L' : 'T'; }
export function create(type, rng) {
  const t = tuneLive(type), num = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : d; };
  const w = num(t.width, 5, 3, 7) | 1, h = num(t.height, 3, 2, 5), wI = num(t.straights, 30, 0, 100), wL = num(t.bends, 40, 0, 100 - wI);
  const mini = { type, v: 1, w, h, wI, wL, cap: num(t.cap, 24, 8, 60), once: t.swap === 'once', join: t.mode !== 'free', cells: '', bolt: '0'.repeat(w * h), offer: 'I', n: 0, roll: 0, last: null };
  const cells = new Array(w * h).fill('0'); cells[w >> 1] = 'e'; mini.cells = cells.join('');
  pipeOffer(mini, needRng(rng));
  return mini;
}
// The cells with water in them (a list of true/false) and, with `order`, how many joins from the tap each is.
export function pipeWet(mini, cells, order) {
  cells = cells || mini.cells;
  const { w, h } = mini, wet = new Array(w * h).fill(false), dist = order ? new Array(w * h).fill(-1) : null, q = [w >> 1];
  wet[q[0]] = true; if (dist) dist[q[0]] = 0;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], r = Math.floor(i / w), c = i % w, m = bits(cells[i]);
    for (const [side, dr, dc, opp] of DIRS) {
      if (!(m & side)) continue;
      const r2 = r + dr, c2 = c + dc; if (r2 < 0 || r2 >= h || c2 < 0 || c2 >= w) continue;
      const j = r2 * w + c2; if (wet[j] || !(bits(cells[j]) & opp)) continue;
      wet[j] = true; if (dist) dist[j] = dist[i] + 1; q.push(j);
    }
  }
  return order ? { wet, dist } : wet;
}
export const pipeWatered = (mini, wet, p, cells) => { const g = pipeGarden(mini, p); return wet[g] && !!(bits((cells || mini.cells)[g]) & 4); };
// The fewest pipes still to lay (or change) for water to reach p's garden, Infinity when the wet pipes shut every way:
// the cheapest way from the tap, where a cell costs nothing when its pipe already joins the way in to the way out,
// one pipe when it is empty or dry (any two sides can be joined), and cannot be passed when its wet pipe does not.
export function pipeNeed(mini, p, cells) {
  cells = cells || mini.cells;
  const { w, h } = mini, wet = pipeWet(mini, cells), goal = pipeGarden(mini, p), INF = Infinity;
  const D = new Array(w * h * 4).fill(INF), IDX = { 1: 0, 2: 1, 4: 2, 8: 3 };
  // state: (cell, the side the water comes in by). The tap's cell is entered from above.
  const start = (w >> 1) * 4 + 0; D[start] = 0;
  const done = new Array(w * h * 4).fill(false);
  let best = INF;
  for (;;) {
    let u = -1, du = INF;
    for (let k = 0; k < D.length; k++) if (!done[k] && D[k] < du) { du = D[k]; u = k; }
    if (u < 0) break;
    done[u] = true;
    const i = u >> 2, inSide = [1, 2, 4, 8][u & 3], r = Math.floor(i / w), c = i % w, m = bits(cells[i]), isTap = i === (w >> 1);
    for (const [side, dr, dc, opp] of DIRS) {
      if (side === inSide) continue;
      const has = (m & side) && (isTap || (m & inSide));
      let cost;
      if (has) cost = 0; else if (wet[i] || isTap || pipeBolted(mini, i) || (mini.join && m)) continue; else cost = 1;
      if (i === goal && side === 4) { if (du + cost < best) best = du + cost; continue; }
      const r2 = r + dr, c2 = c + dc; if (r2 < 0 || r2 >= h || c2 < 0 || c2 >= w) continue;
      const v = (r2 * w + c2) * 4 + IDX[opp];
      // (one cell can serve only one way in this count: close enough for a count of pipes still needed)
      if (du + cost < D[v]) D[v] = du + cost;
    }
  }
  return best;
}
// Every lay of the offered pipe: [{ c, m }] (never the pipe a cell already has, never a wet cell).
export function pipeMoves(mini, p) {
  const wet = pipeWet(mini), out = [];
  for (let i = 0; i < mini.cells.length; i++) { if (wet[i] || pipeBolted(mini, i)) continue; for (const m of PIPE_ROT[mini.offer]) if (bits(mini.cells[i]) !== m && pipeTry(mini, p || 'X', { c: i, m })) out.push({ c: i, m }); }
  return out;
}
export const PIPE_PASS = 'pass';                                   // the move of a player the offered pipe fits nowhere for: it is swapped for a new one and the turn ends
// A lay worked out on a copy: the cells after, who is watered, who it takes the square for; null when not legal.
export function pipeTry(mini, p, mv) {
  if (!mv || typeof mv !== 'object' || Array.isArray(mv) || !Number.isInteger(mv.c) || !Number.isInteger(mv.m)) return null;
  if (mv.c < 0 || mv.c >= mini.cells.length || !PIPE_ROT[mini.offer] || !PIPE_ROT[mini.offer].includes(mv.m)) return null;
  const wet0 = pipeWet(mini); if (wet0[mv.c] || pipeBolted(mini, mv.c) || bits(mini.cells[mv.c]) === mv.m) return null;
  const cells = mini.cells.slice(0, mv.c) + hex(mv.m) + mini.cells.slice(mv.c + 1), wet = pipeWet(mini, cells), q = p === 'X' ? 'O' : 'X';
  const mine = pipeWatered(mini, wet, p, cells), theirs = pipeWatered(mini, wet, q, cells);
  if (mini.join && !wet[mv.c]) return null;                         // every pipe must join the water
  if (!mine && !theirs && (pipeNeed(mini, 'X', cells) === Infinity || pipeNeed(mini, 'O', cells) === Infinity)) return null;   // never a lay that shuts a garden off for good
  if (theirs && !mine) return null;                                // never a lay that waters the other garden alone
  return { cells, wet, wet0, w: mine ? p : null, both: mine && theirs };
}
// A fresh pipe on show: drawn, then turned to the next shape while it fits nowhere for either player; false when none does.
function pipeOffer(mini, rng) {
  mini.offer = pipeDraw(mini, rng);
  for (let k = 0; k < 3; k++) { if (pipeMoves(mini, 'X').length || pipeMoves(mini, 'O').length) return true; mini.offer = PIPE_SHAPES[(PIPE_SHAPES.indexOf(mini.offer) + 1) % 3]; }
  return false;
}
export function apply(mini, p, mv, rng, idx) {
  if (mv === PIPE_PASS) {
    if (pipeMoves(mini, p).length) return { ok: false, reason: 'canlay' };
    rng = needRng(rng);
    const shape = mini.offer; mini.roll = randInt(rng, 1e6); mini.n++;
    mini.last = { by: p, pass: true, shape, was: mini.cells };
    if (mini.n >= mini.cap) { mini.last.out = true; return { ok: true, outcome: 'draw', note: 'tie' }; }
    mini.offer = PIPE_SHAPES[(PIPE_SHAPES.indexOf(shape) + 1 + randInt(rng, 2)) % 3];   // another shape
    if (!pipeMoves(mini, 'X').length && !pipeMoves(mini, 'O').length && !pipeOffer(mini, rng)) { mini.last.shut = true; return { ok: true, outcome: 'draw', note: 'shut' }; }
    return { ok: true, outcome: 'continue', note: 'pass' };
  }
  const r = pipeTry(mini, p, mv);
  if (!r) return { ok: false, reason: mv && typeof mv === 'object' ? 'illegal' : 'bad' };
  rng = needRng(rng);
  const was = mini.cells, shape = mini.offer, swap = was[mv.c] !== '0';
  if (swap && mini.once) mini.bolt = mini.bolt.slice(0, mv.c) + '1' + mini.bolt.slice(mv.c + 1);
  mini.cells = r.cells; mini.n++;
  mini.last = { by: p, c: mv.c, m: mv.m, shape, was, swap, w: r.w, joined: r.wet[mv.c] };
  mini.roll = randInt(rng, 1e6);                                    // (of no meaning: never the same under two draws, so a phone never takes its own guess at the next pipe for the server's)
  if (r.w === p) return { ok: true, outcome: 'win', note: 'watered' };
  if (mini.n >= mini.cap) { mini.last.out = true; return { ok: true, outcome: 'draw', note: 'tie' }; }
  if (!pipeOffer(mini, rng)) { mini.last.shut = true; return { ok: true, outcome: 'draw', note: 'shut' }; }
  return { ok: true, outcome: 'continue', note: r.wet[mv.c] ? 'joined' : 'laid' };
}
export function timeoutClose(mini, p) { return null; }
export function publicView(mini) { return { type: 'pipes', v: mini.v, w: mini.w, h: mini.h, wI: mini.wI, wL: mini.wL, cap: mini.cap, once: mini.once, join: mini.join, cells: mini.cells, bolt: mini.bolt, offer: mini.offer, n: mini.n, roll: mini.roll || 0, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null }; }
export function randomMove(mini, p, rng, from, empties) { const all = pipeMoves(mini, p); return all.length ? from(all) : PIPE_PASS; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.pw = Object.assign(JSON.parse(JSON.stringify(mini.last)), { w0: mini.w, h0: mini.h, next: mini.last.w || mini.last.shut || mini.last.out ? null : mini.offer }); }
// How long the water takes to run through the cells a lay has newly joined (the furthest of them, a cell at a time).
export function pipeFlowMs(f) {
  const l = f.pw; if (!l || l.pass || !l.joined) return 0;
  const g = { w: l.w0, h: l.h0 }, before = pipeWet(g, l.was), cells = l.was.slice(0, l.c) + hex(l.m) + l.was.slice(l.c + 1), now = pipeWet(g, cells, true);
  let far = 0, base = now.dist[l.c];
  for (let i = 0; i < cells.length; i++) if (now.wet[i] && !before[i]) far = Math.max(far, now.dist[i] - base);
  return (far + 1) * PIPET.flow;
}
export function flashMs(f, winLen, won) { const l = f.pw; return !l ? 300 : l.pass ? PIPET.lay + PIPET.hold : PIPET.lay + pipeFlowMs(f) + PIPET.hold + (l.w ? PIPET.win : 0); }
