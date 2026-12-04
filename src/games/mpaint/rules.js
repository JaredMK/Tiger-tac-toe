// Maze Paint: the rules (pure: no page, no clock; the server runs the same code).
// A small maze of open cells and walls, dealt from the square's rng. A paint ball rolls: a move is one roll, a way
// ('n', 'e', 's', 'w'), and the ball runs that way until a wall or the maze's edge stops it, painting the cell it left
// and every cell it passes in the mover's colour. A roll that cannot move a single cell is refused. A turn is `rolls`
// rolls, `raceRolls` in a race (the turn held between them, `again`, `mini.run`; a turn out of time ends where it stands: 'end').
// Boards (`boards`):
//   'shared' (the default): one maze for both, of an odd count of open cells, and a ball each, started at opposite
//     corners (the balls pass through each other; one ball rolled by both in turn was tried and dropped: whoever is
//     ahead can keep dragging it away from the paint the other needs, and the square never ends). `over` on (the
//     default): a cell in the other player's colour is painted over, once: the second coat is dry and stays
//     ('x'/'o'), so every cell changes hands once at most and the square must end. `over` off: a painted cell stays
//     its painter's. The first to hold MORE THAN HALF of the open cells takes the square, on the roll that does it (it
//     cannot be lost again within the turn, so that is the same as holding it when the turn ends).
//   'race': a maze each, never the same one (the second to move would copy the first one's route): the same size,
//     as many rolls for the same solver (mpSolve) and as many open cells, give or take what the deal could find. The
//     first to paint every open cell of their own maze takes the square. Equal turns (`even`): the first mover done
//     with a turn in hand, the other player has that turn to answer: done too in fewer rolls takes it, in as many is
//     a draw, in more or not done leaves it (`mini.final`; Block Drop's way).
// Every maze dealt can always be finished: from every place a ball can come to rest, every open cell can still be
// painted (mpSound). Nothing hidden, nothing by chance once the square is dealt.
import { needRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// A roll's moments, ms from the move (view.js mirrors them): the ball a cell every `cell` ms, a squash as it stops.
export const MPT = { cell: 42, thunk: 130, hold: 330, win: 450 };
export const MP = { tries: 240, keep: 24, few: 6, minOpen: 0.62 };
export const DIRS = { n: [-1, 0], e: [0, 1], s: [1, 0], w: [0, -1] };
export const WAYS = ['n', 'e', 's', 'w'];
const other = p => (p === 'X' ? 'O' : 'X');
export function mpCfg(mini) {
  const t = tune(mini);
  return { rolls: Math.max(1, (mini.boards === 'race' ? t.raceRolls : t.rolls) | 0), over: t.over !== 'off', even: t.even !== 'off' };
}
// The roll from `pos` the way `d` on the board `g` (a string, a char a cell: '#' a wall, '.' open, 'X'/'O' painted, 'x'/'o' painted over and dry):
// the cells in order, the first the one the ball leaves. One cell alone: it cannot move that way.
export function mpRoll(g, w, h, pos, d) {
  const [dr, dc] = DIRS[d], path = [pos];
  let r = Math.floor(pos / w), c = pos % w;
  for (;;) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= h || nc >= w || g[nr * w + nc] === '#') break;
    r = nr; c = nc; path.push(r * w + c);
  }
  return path;
}
export const mpOpen = g => { let n = 0; for (let i = 0; i < g.length; i++) if (g[i] !== '#') n++; return n; };
export const mpCount = (g, p) => { let n = 0; const q = p.toLowerCase(); for (let i = 0; i < g.length; i++) if (g[i] === p || g[i] === q) n++; return n; };
// What a roll's path is worth to p on g: cells new to p ('.' always; the other's first coat only with painting over:
// a cell painted over is dry, 'x'/'o', and stays its second painter's for good, so every cell changes hands once at most).
export function mpGain(g, path, p, over) { let n = 0; const o = other(p); for (const c of path) { const ch = g[c]; if (ch === '.' || (over && ch === o)) n++; } return n; }
export function mpPaint(g, path, p, over) { const a = g.split(''), o = other(p), dry = p.toLowerCase(); for (const c of path) { if (a[c] === '.') a[c] = p; else if (over && a[c] === o) a[c] = dry; } return a.join(''); }
// The places a ball can come to rest starting from `pos` (pos among them), each with its rolls ({ way: path }).
export function mpStops(g, w, h, pos) {
  const seen = new Map(), q = [pos];
  seen.set(pos, null);
  for (let i = 0; i < q.length; i++) {
    const at = q[i], rolls = {};
    for (const d of WAYS) { const path = mpRoll(g, w, h, at, d); if (path.length > 1) { rolls[d] = path; const to = path[path.length - 1]; if (!seen.has(to)) { seen.set(to, null); q.push(to); } } }
    seen.set(at, rolls);
  }
  return seen;
}
// Can every open cell be painted from every place a ball starting at `pos` can come to rest?
export function mpSound(g, w, h, pos) {
  const open = mpOpen(g), all = mpStops(g, w, h, pos);
  for (const at of all.keys()) {
    const cov = new Set();
    for (const rolls of mpStops(g, w, h, at).values()) for (const d in rolls) for (const c of rolls[d]) cov.add(c);
    if (cov.size !== open) return false;
  }
  return true;
}
// The next roll of a plain solver (the deal's measure and the computer's Normal): the roll that paints most now
// (`pick` breaks ties: the first of them without one); nothing to paint from here: the first roll of the shortest
// way to a place where a roll paints something. null: nothing left to paint anywhere.
export function mpNext(g, w, h, pos, p, over, pick) {
  let top = 0, tied = [];
  for (const d of WAYS) { const path = mpRoll(g, w, h, pos, d); if (path.length < 2) continue; const v = mpGain(g, path, p, over); if (v > top) { top = v; tied = [d]; } else if (v === top && v > 0) tied.push(d); }
  if (top > 0) return tied.length > 1 && pick ? pick(tied) : tied[0];
  const first = new Map([[pos, null]]), q = [pos];
  for (let i = 0; i < q.length; i++) {
    const at = q[i];
    for (const d of WAYS) {
      const path = mpRoll(g, w, h, at, d); if (path.length < 2) continue;
      const f = first.get(at) || d;
      if (mpGain(g, path, p, over) > 0) return f;
      const to = path[path.length - 1]; if (!first.has(to)) { first.set(to, f); q.push(to); }
    }
  }
  return null;
}
// The rolls the plain solver takes to paint a whole maze alone from `pos`.
export function mpSolve(g, w, h, pos) {
  let n = 0;
  for (; n < 400; n++) { const d = mpNext(g, w, h, pos, 'X', false); if (!d) break; const path = mpRoll(g, w, h, pos, d); g = mpPaint(g, path, 'X', false); pos = path[path.length - 1]; }
  return n;
}
// A maze: walls scattered by `walls` %, the cells no roll could ever paint walled up, kept only if it is sound (from
// the second ball's start too) and open enough, and, when `odd`, of an odd count of open cells (a shared maze: so one
// player always ends with more than half). null: not this one.
function carve(rng, w, h, walls, odd, startOf, otherOf) {
  const n = w * h, a = Array(n).fill('.'), p = Math.max(0, Math.min(60, walls)) / 100;
  for (let i = 0; i < n; i++) if (rng() < p) a[i] = '#';
  let g = a.join(''), start = -1;
  for (let pass = 0; pass < 12; pass++) {
    start = startOf(g); if (start < 0) return null;
    const cov = new Set();
    for (const rolls of mpStops(g, w, h, start).values()) for (const d in rolls) for (const c of rolls[d]) cov.add(c);
    let changed = false; const b = g.split('');
    for (let i = 0; i < n; i++) if (b[i] !== '#' && !cov.has(i)) { b[i] = '#'; changed = true; }
    g = b.join('');
    if (!changed) break;
  }
  start = startOf(g); if (start < 0) return null;
  const open = mpOpen(g);
  if (open < MP.minOpen * n * (1 - p) || open < 6 || (odd && open % 2 === 0) || !mpSound(g, w, h, start)) return null;
  const start2 = otherOf ? otherOf(g) : start;
  if (otherOf && (start2 === start || !mpSound(g, w, h, start2))) return null;
  return { g, start, start2, open, solve: mpSolve(g, w, h, start) };
}
// Where a ball starts: the open cell nearest the bottom left corner (the other ball of a shared maze: the one nearest
// the top right).
const cornerStart = (w, h) => g => { let at = -1, best = 1e9; for (let i = 0; i < g.length; i++) if (g[i] !== '#') { const r = Math.floor(i / w), c = i % w, v = (h - 1 - r) * 1.01 + c; if (v < best) { best = v; at = i; } } return at; };
const farStart = (w, h) => g => { let at = -1, best = 1e9; for (let i = 0; i < g.length; i++) if (g[i] !== '#') { const r = Math.floor(i / w), c = i % w, v = r * 1.01 + (w - 1 - c); if (v < best) { best = v; at = i; } } return at; };
// No maze found (the settings' ranges hardly allow it): a ring round a walled middle, which is always sound.
function plain(w, h) {
  let g = ''; for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) g += r === 0 || c === 0 || r === h - 1 || c === w - 1 ? '.' : '#';
  return { g, start: (h - 1) * w, start2: w - 1, open: mpOpen(g), solve: mpSolve(g, w, h, (h - 1) * w), ring: true };
}
export function mpDeal(rng, t) {
  const w = Math.max(3, Math.min(9, t.w | 0)), h = Math.max(3, Math.min(10, t.h | 0)), race = t.boards === 'race';
  const found = [], want = race ? MP.keep : MP.few, route = Number(t.route) > 0 ? Number(t.route) : 15, startOf = cornerStart(w, h);
  for (let k = 0; k < MP.tries && found.length < want; k++) { const m = carve(rng, w, h, t.walls, !race, startOf, race ? null : farStart(w, h)); if (m) found.push(m); }
  if (!found.length) found.push(plain(w, h));
  if (!race) { const m = found.slice().sort((a, b) => Math.abs(a.solve - route) - Math.abs(b.solve - route))[0]; return { w, h, boards: 'shared', mz: { S: m.g }, at: { X: m.start, O: m.start2 } }; }
  // A race: of every pair found, the two mazes nearest each other by the solver's rolls, then by open cells, then nearest the length asked for, `route`.
  if (found.length < 2) found.push(found[0]);
  let best = null;
  for (let i = 0; i < found.length; i++) for (let j = i + 1; j < found.length; j++) {
    const v = Math.abs(found[i].solve - found[j].solve) * 100 + Math.abs(found[i].open - found[j].open) * 40 + Math.abs((found[i].solve + found[j].solve) / 2 - route) * 15;
    if (!best || v < best.v) best = { v, i, j };
  }
  const a = found[best.i], b = found[best.j], flip = rng() < 0.5, mx = flip ? b : a, mo = flip ? a : b;
  return { w, h, boards: 'race', mz: { X: mx.g, O: mo.g }, at: { X: mx.start, O: mo.start } };
}
export function create(type, rng) {
  const t = tuneLive(type), d = mpDeal(needRng(rng), t);
  return Object.assign({ type, v: 1 }, d, { n: { X: 0, O: 0 }, k: { X: 0, O: 0 }, turns: { X: 0, O: 0 }, run: null, final: null, last: null });
}
export const mpKey = (mini, p) => (mini.boards === 'race' ? p : 'S');
export const mpBoard = (mini, p) => mini.mz[mpKey(mini, p)];
// What p must hold to take the square: more than half of a shared maze, the whole of their own in a race.
export const mpGoal = (mini, p) => { const open = mpOpen(mpBoard(mini, p)); return mini.boards === 'race' ? open : Math.floor(open / 2) + 1; };
export function mpWays(mini, p) { const g = mpBoard(mini, p); return WAYS.filter(d => mpRoll(g, mini.w, mini.h, mini.at[p], d).length > 1); }
export function canMove(mini, p) { return true; }
export function apply(mini, p, m, rng, idx) {
  const c = mpCfg(mini), o = other(p), mine = !!(mini.run && mini.run.by === p), race = mini.boards === 'race';
  const answering = !!(mini.final && mini.final.by === o);
  if (m === 'end') { if (!mine) return { ok: false, reason: 'norun' }; mini.run = null; return answering ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'continue', note: 'end' }; }
  if (typeof m !== 'string' || !Object.prototype.hasOwnProperty.call(DIRS, m)) return { ok: false, reason: 'bad' };
  const key = mpKey(mini, p), g = mini.mz[key], path = mpRoll(g, mini.w, mini.h, mini.at[p], m);
  if (path.length < 2) return { ok: false, reason: 'wall' };
  if (mini.final && mini.final.by === p) { mini.last = null; return { ok: true, outcome: 'win', note: 'unanswered' }; }   // (the answer was never made: the square is the leader's)
  if (!mine) mini.turns[p] = (mini.turns[p] || 0) + 1;
  const over = !race && c.over, was = path.map(q => g[q]).join(''), from = mini.n[p], ofrom = mini.n[o];
  const ng = mpPaint(g, path, p, over);
  mini.mz[key] = ng; mini.n[p] = mpCount(ng, p); if (!race) mini.n[o] = mpCount(ng, o);
  mini.at[p] = path[path.length - 1];
  mini.k[p] = (mini.k[p] || 0) + 1;
  const left = (mine ? mini.run.left : c.rolls) - 1;
  mini.last = { by: p, d: m, b: key, path, was, from, to: mini.n[p], ofrom, oto: mini.n[o], left, k: c.rolls - left };
  if (mini.n[p] >= mpGoal(mini, p)) {
    mini.run = null;
    if (!race) return { ok: true, outcome: 'win', note: 'half' };
    if (answering) {                                                // the answer painted its maze too: the fewer rolls
      const dk = mini.k[p] - mini.final.k; mini.last.ans = { k: mini.k[p], fk: mini.final.k };
      return dk < 0 ? { ok: true, outcome: 'win', note: 'passed' } : dk > 0 ? { ok: true, outcome: 'win', winner: o, note: 'held' } : { ok: true, outcome: 'draw', note: 'tie' };
    }
    if (c.even && (mini.turns[p] || 0) > (mini.turns[o] || 0)) { mini.final = { by: p, k: mini.k[p] }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'all' };
  }
  if (!race && !/[.XO]/.test(over ? ng : ng.replace(/[XO]/g, '#'))) { mini.run = null; return { ok: true, outcome: 'draw', note: 'tie' }; }   // (nothing left to paint and nobody over half: only a maze of an even count, which the deal never makes)
  if (answering && (left <= 0 || mini.k[p] >= mini.final.k)) { mini.run = null; return { ok: true, outcome: 'win', winner: o, note: 'held' }; }   // (out of rolls, or as many as the leader took with cells still to paint)
  mini.run = left > 0 ? { by: p, left } : null;
  return { ok: true, outcome: 'continue', note: mini.last.to > from ? 'paint' : 'roll', again: left > 0 };
}
export function timeoutClose(mini, p) { return mini.run && mini.run.by === p ? 'end' : null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const ways = mpWays(mini, p); return ways.length ? from(ways) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { if (m !== 'end' && mini.last) flash.mp = JSON.parse(JSON.stringify(mini.last)); }
export const mpRollMs = l => (l && l.path ? (l.path.length - 1) * MPT.cell + MPT.thunk : 0);
export function flashMs(f, winLen, won) { return f.mp ? mpRollMs(f.mp) + MPT.hold + (won ? MPT.win : 0) : 0; }
