// Squad Up (squads): one battlefield of block forts for both players, with camps on the paths between them. A move sends a
// squad to a free camp, and the squads grow as the square goes on: the 1st placement is 1 soldier, the next two 2, the next three
// 3, the next four 4 and so on, whoever makes them. A camp's soldiers count at every fort a path joins it to (1, 2 or 3),
// and more soldiers holds a fort. A fort nobody could win back any more is locked (shared/troops.js); locking more than half
// takes the square, else whoever holds more once every camp is taken (as many: more soldiers counting at them); level is a draw and the square resets. Nothing is
// hidden and nothing is by chance at a move.
import { needRng, randInt, shuffle } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';
import { troopPut, troopResult, troopTally, troopsDown } from '../shared/troops.js';

export const SQF = { W: 100, H: 112 };   // the battlefield, in its own units
// The soldiers in the squad of placement k (0 the first): 1, 2 2, 3 3 3, 4 4 4 4...
export function squadSize(k) { let s = 1; while (s * (s + 1) / 2 <= k) s++; return s; }

// The fort layouts: where each stands, and which three make a triangle with a camp in the middle. Up to 14 camps five forts stand
// in a chain of three triangles (two shapes of it); 16 need the fourth.
const LAYOUTS = {
  small: [
    { f: [[50, 14], [15, 45], [85, 45], [28, 97], [72, 97]], t: [[0, 1, 2], [1, 2, 3], [2, 3, 4]] },   // a pentagon
    { f: [[14, 28], [27, 84], [50, 28], [73, 84], [86, 28]], t: [[0, 1, 2], [1, 2, 3], [2, 3, 4]] },   // a W
  ],
  big: [{ f: [[16, 17], [84, 17], [50, 56], [16, 95], [84, 95]], t: [[0, 1, 2], [0, 2, 3], [1, 2, 4], [2, 3, 4]] }],   // one in the middle of four
};
// A battlefield: the forts, and `n` camps: one in the middle of every triangle (3 forts), some beside a fort (1: three of
// ten, four of twelve or more), the rest drawn from the middles of its sides (2 forts). The camps fill up exactly as the last squad is out: with
// camps to spare whoever sends the last, biggest squad picks its place and takes most squares (tests/sim/squads.sim.js).
export function squadMap(rng, n) {
  const set = LAYOUTS[n > 14 ? 'big' : 'small'], L = set[randInt(rng, set.length)], fx = rng() < 0.5, fy = rng() < 0.5;
  const f = L.f.map(([x, y]) => [fx ? SQF.W - x : x, fy ? SQF.H - y : y]);
  const mid = r => ({ x: Math.round(10 * r.reduce((s, g) => s + f[g][0], 0) / r.length) / 10, y: Math.round(10 * r.reduce((s, g) => s + f[g][1], 0) / r.length) / 10, r });
  const tri = L.t.map(mid), key = new Set(), sides = [];
  for (const [a, b, c] of L.t) for (const r of [[a, b], [a, c], [b, c]]) { const k = r.join(); if (!key.has(k)) { key.add(k); sides.push(mid(r)); } }
  const one = f.map(([x, y], g) => {   // away from the middle of the field, inside it
    const all = [...tri, ...sides, ...f.map(q => ({ x: q[0], y: q[1] }))];
    let best = null;
    for (let k = 0; k < 24; k++) {
      const X = x + 17 * Math.cos(k * Math.PI / 12), Y = y + 17 * Math.sin(k * Math.PI / 12);
      if (X < 7 || X > SQF.W - 7 || Y < 7 || Y > SQF.H - 7) continue;
      const d = Math.min(...all.map(q => Math.hypot(q.x - X, q.y - Y)));
      if (!best || d > best.d) best = { d, x: Math.round(10 * X) / 10, y: Math.round(10 * Y) / 10, r: [g] };
    }
    return best;
  }).filter(b => b && b.d >= 13).map(({ x, y, r }) => ({ x, y, r }));
  const lone = Math.max(1, Math.min(4, Math.floor(n / 2) - 2)), three = Math.min(tri.length, n - lone), two = Math.max(0, n - lone - three);
  let c = null, most = 0;
  for (let k = 0; k < 30 && most < 3; k++) {   // every fort with three camps to fight over where the draw can give it (never one alone: its first soldier would lock it)
    shuffle(sides, rng); shuffle(one, rng);
    const d = [...tri.slice(0, three), ...sides.slice(0, two), ...one.slice(0, lone), ...sides.slice(two), ...one.slice(lone)].slice(0, n), least = Math.min(...f.map((_, g) => d.filter(q => q.r.includes(g)).length));
    if (least > most) { most = least; c = d; }
  }
  return { f, c };
}
export const squadLeft = mini => mini.total - troopsDown(mini.own);
export const squadFuture = mini => { const k = troopsDown(mini.own); return Array.from({ length: Math.max(0, mini.total - k) }, (_, i) => squadSize(k + i)); };
export const squadTally = mini => troopTally(mini.f.length, mini.c, mini.own, mini.num, squadFuture(mini));

export function create(type, rng) {
  needRng(rng);
  const map = squadMap(rng, tuneLive('squads').total), n = map.c.length;
  return { type, f: map.f, c: map.c, own: '.'.repeat(n), num: Array(n).fill(0), total: n, last: null };
}
export const squadMoves = mini => [...mini.own].map((v, i) => (v === '.' ? i : -1)).filter(i => i >= 0);
export const randomMove = (mini, p, rng) => { const e = squadMoves(mini); return e[randInt(rng, e.length)]; };
export function apply(mini, p, m) {
  if (!Number.isInteger(m) || m < 0 || m >= mini.own.length) return { ok: false, reason: 'bad' };
  if (mini.own[m] !== '.') return { ok: false, reason: 'taken' };
  const k = troopsDown(mini.own), n = squadSize(k), was = squadTally(mini), nx = troopPut(mini, m, p, n);
  mini.own = nx.own; mini.num = nx.num;
  const tal = squadTally(mini), left = squadLeft(mini), r = troopResult(tal, left);
  mini.last = { by: p, at: m, n, k, was: was.map(a => [a.X, a.O, a.lock ? 1 : 0]), now: tal.map(a => [a.X, a.O, a.lock ? 1 : 0]) };
  if (r.win) return { ok: true, outcome: 'win', ...(r.win === p ? {} : { winner: r.win }), note: r.note };
  return { ok: true, outcome: r.note === 'tie' ? 'draw' : 'continue', note: r.note };
}
export const publicView = mini => mini;
export const timeoutClose = () => null;

// A move's moments (ms): the squad marches in, a soldier every `step`, then the forts'
// counts tick up one path after another, then any lock slams on.
export const SQT = { walk: 420, step: 110, run: 260, tick: 130, count: 260, lock: 460, hold: 350 };
export function squadTimes(l) {
  const inAt = SQT.walk + SQT.step * (l.n - 1), hits = l.now.map((a, g) => (a[0] !== l.was[g][0] || a[1] !== l.was[g][1] ? g : -1)).filter(g => g >= 0);
  const hit = hits.map((g, i) => ({ g, t: inAt + SQT.run + SQT.tick * i })), counted = inAt + SQT.run + SQT.tick * Math.max(0, hits.length - 1) + SQT.count;
  const locks = l.now.map((a, g) => (a[2] && !l.was[g][2] ? g : -1)).filter(g => g >= 0);
  return { in: inAt, hit, locks, lockAt: counted, end: counted + (locks.length ? SQT.lock : 0) };
}
export function moveFlash(m, p, range, from, mini, flash) { flash.sq = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
export const flashMs = f => (f && f.sq ? squadTimes(f.sq).end + SQT.hold : 0);
