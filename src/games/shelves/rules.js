// Shelves: the rules (pure: no page, no clock; the server runs the same code).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// Shelves (v 2, December 2026: the wheel): `n` shelves of `per` spots, filled from the left. A move picks a shelf
// with room; then the wheel says how many boxes of the mover's go on it (1 to `wheel`, the move's rng: the
// server's online; never more than the room left). A shelf is won the moment a player has more than half its
// spots (`shelfMaj`: 3 of 5; 25 December 2026, Jared), and nothing more goes on it (the spots are an odd number, so never level); the first to hold more than half the shelves takes the square, on
// whoever's move it happens. One player alone fills every shelf and wins. The first version (a mark a spot and a
// grey mark after it; be on the most shelves) gave the first mover nearly every square: a square from then is
// dealt again as the record is read (`stale`).
export const SHELF = { n: 5, per: 5, wheel: 4, blanks: 1 };
// The spinner's faces, each as likely: 1 to `wheel` boxes and `blanks` blanks (a blank puts nothing on: the turn is spent).
export const shelfFaces = c => { const f = []; for (let k = 1; k <= Math.max(1, c.wheel); k++) f.push(k); for (let k = 0; k < Math.max(0, Math.min(3, c.blanks | 0)); k++) f.push(0); return f; };
export const SHELFT = { spin: 1150, box: 170, take: 380, hold: 420 };   // the wheel, each box landing, a shelf taken, the hold
export const shelfCfg = m => { const c = Object.assign({}, SHELF, tune(m)); if (m && m.cells && c.n * c.per !== m.cells.length) c.n = Math.round(m.cells.length / c.per); return c; };
const row = (cells, s, per) => cells.slice(s * per, s * per + per);
// A shelf: how many boxes each has on it, the room left, and whose it is once full.
export const shelfMaj = per => Math.floor(per / 2) + 1;   // the boxes that win a shelf
export function shelfAt(cells, s, per) {
  const r = row(cells, s, per), x = r.filter(c => c === 'X').length, o = r.filter(c => c === 'O').length, room = per - x - o;
  const maj = shelfMaj(per), own = x >= maj ? 'X' : o >= maj ? 'O' : room ? null : x > o ? 'X' : o > x ? 'O' : null;
  return { X: x, O: o, room: own ? 0 : room, own };   // (won the moment one side has more than half its spots: nothing more goes on it)
}
// The shelves p holds (full, with more boxes on).
export const shelfOn = (cells, p, per = SHELF.per) => { let n = 0; for (let s = 0; s * per < cells.length; s++) if (shelfAt(cells, s, per).own === p) n++; return n; };
export const shelfNeed = n => Math.floor(n / 2) + 1;
export const shelfOpen = (cells, per) => { const out = []; for (let s = 0; s * per < cells.length; s++) if (shelfAt(cells, s, per).room) out.push(s); return out; };
export const stale = mini => mini.v !== 2;
export function create(type, rng) {
  const c = Object.assign({}, SHELF, tuneLive(type));
  return { type, v: 2, cells: new Array(c.n * c.per).fill(null), last: null };
}
// The boxes go on (worked out on the cells given): where they went and whose the shelf is now.
export function shelfPut(cells, per, p, s, k) {
  const at = [];
  for (let i = s * per; i < s * per + per && at.length < k && !shelfAt(cells, s, per).own; i++) if (!cells[i]) { cells[i] = p; at.push(i); }
  return { at, took: shelfAt(cells, s, per).own };
}
export function apply(mini, p, m, rng) {
  const c = shelfCfg(mini), per = c.per, n = mini.cells.length / per;
  if (!Number.isInteger(m) || m < 0 || m >= n || !shelfAt(mini.cells, m, per).room) return { ok: false, reason: 'bad' };
  const faces = shelfFaces(c), at = randInt(needRng(rng), faces.length), roll = faces[at], put = shelfPut(mini.cells, per, p, m, roll);
  mini.last = { by: p, s: m, roll, face: at, put: put.at.length, from: put.at.length ? put.at[0] : -1, took: put.at.length ? put.took : null };
  const need = shelfNeed(n), x = shelfOn(mini.cells, 'X', per), o = shelfOn(mini.cells, 'O', per), counts = { X: x, O: o };
  if (x >= need || o >= need) { const w = x >= need ? 'X' : 'O'; return { ok: true, outcome: 'win', note: w === p ? 'shelves' : 'gift', winner: w, counts }; }
  if (!shelfOpen(mini.cells, per).length) return { ok: true, outcome: 'draw', note: 'tie', counts };   // (only with an even number of shelves or spots: the admin's settings keep them odd)
  return { ok: true, outcome: 'continue', note: !roll ? 'blank' : put.took ? 'took' : 'boxes', counts };
}
export function publicView(mini) {
  return { type: 'shelves', v: mini.v, cells: mini.cells.slice(), tune: mini.tune };
}
export function randomMove(mini, p, rng) {
  const open = shelfOpen(mini.cells, shelfCfg(mini).per); return open[randInt(needRng(rng), open.length)];
}
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last, per = shelfCfg(mini).per;
  flash.shelf = { s: l.s, roll: l.roll, face: l.face, put: l.put, from: l.from, took: l.took, on: { X: shelfOn(mini.cells, 'X', per), O: shelfOn(mini.cells, 'O', per) } };
}
export const shelfTimes = sh => { const boxes = SHELFT.spin + (sh ? sh.put : 0) * SHELFT.box; return { boxes, end: boxes + (sh && sh.took ? SHELFT.take : 0) }; };
export function flashMs(f, winLen, won) {
  return shelfTimes(f.shelf).end + SHELFT.hold + (won ? 600 : 0);
}
