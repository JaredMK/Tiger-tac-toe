// Beam Down (beams): one patch of space for both players: the force fields of its planets are rings that overlap, with landing
// pads inside them. A move is a free pad; then the wheel spins for how many of the mover's aliens beam down onto it. The wheel starts
// with only a 1 on it and gains a number every round (or every spin: TUNE grow) up to 1 to 5, every number as likely as
// the next. A pad's aliens count for every ring it is inside, and more aliens holds a ring. A ring nobody could win
// back any more is locked (shared/troops.js); locking more than half takes the square, else whoever holds more once every spin is
// used (as many: more aliens counting in them); level is a draw and the square resets. The pad is chosen before the spin; the spin is the move's rng (the server's online).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { troopPut, troopResult, troopTally, troopsDown } from '../shared/troops.js';

export const BMF = { W: 100, H: 110 };
// How many numbers the wheel has for spin k (0 the first).
export const beamWheel = (c, k) => Math.min(c.wheel, (c.grow === 'turn' ? k : Math.floor(k / 2)) + 1);

// The planets' rings [x, y, r]: a few arrangements, each turned and nudged a little.
const RINGS = {
  5: [
    [[31, 30, 27], [69, 30, 27], [50, 55, 27], [31, 80, 27], [69, 80, 27]],
    [[50, 28, 26], [28, 47, 26], [72, 47, 26], [36, 80, 26], [64, 80, 26]],
    [[30, 29, 27], [64, 36, 27], [32, 63, 27], [70, 68, 27], [44, 83, 25]],
  ],
  7: [[[50, 25, 23], [25, 40, 23], [75, 40, 23], [50, 55, 23], [25, 70, 23], [75, 70, 23], [50, 85, 23]]],
};
const cover = (o, x, y) => o.map(([a, b, r], g) => ({ g, d: r - Math.hypot(a - x, b - y) }));
// `n` pads, thrown at the field and kept `gap` apart and clear of every ring's edge, a pad inside at least one and at most three
// rings: a few inside three, most inside two, and every ring with three pads or more.
export function beamMap(rng, planets, n) {
  let o, best = null;
  for (let tries = 0; tries < 12; tries++) {
    const L = RINGS[planets][randInt(rng, RINGS[planets].length)], fx = rng() < 0.5, fy = rng() < 0.5;
    o = L.map(([x, y, r]) => [fx ? BMF.W - x : x, fy ? BMF.H - y : y, r]);
    const pads = [], quota = { 3: Math.round(n * 0.3), 2: Math.round(n * 0.45) }; quota[1] = n - quota[3] - quota[2];
    for (const gap of [15, 14, 13, 12]) {
      for (const k of [3, 2, 1]) for (let i = 0; i < 260 && pads.length < n && pads.filter(q => q.r.length === k).length < quota[k]; i++) {
        const x = 8 + rng() * (BMF.W - 16), y = 8 + rng() * (BMF.H - 16), c = cover(o, x, y), r = c.filter(v => v.d > 0).map(v => v.g);
        if (r.length !== k || c.some(v => Math.abs(v.d) < 3.2) || pads.some(q => Math.hypot(q.x - x, q.y - y) < gap)) continue;
        pads.push({ x: Math.round(10 * x) / 10, y: Math.round(10 * y) / 10, r });
      }
    }
    for (let i = 0; i < 600 && pads.length < n; i++) {   // short of some kind: any pad that fits
      const x = 8 + rng() * (BMF.W - 16), y = 8 + rng() * (BMF.H - 16), c = cover(o, x, y), r = c.filter(v => v.d > 0).map(v => v.g);
      if (!r.length || r.length > 3 || c.some(v => Math.abs(v.d) < 2.6) || pads.some(q => Math.hypot(q.x - x, q.y - y) < 12)) continue;
      pads.push({ x: Math.round(10 * x) / 10, y: Math.round(10 * y) / 10, r });
    }
    const least = Math.min(...o.map((_, g) => pads.filter(q => q.r.includes(g)).length)), score = pads.length * 10 + Math.min(3, least);
    if (!best || score > best.score) best = { score, o, c: pads };
    if (pads.length === n && least >= 3) break;
  }
  return { o: best.o, c: best.c };
}
export const beamLeft = mini => mini.total - troopsDown(mini.own);
// The most, and the average, each spin still to come can beam down.
export const beamFuture = mini => { const k = troopsDown(mini.own), c = tune(mini); return Array.from({ length: Math.max(0, mini.total - k) }, (_, i) => beamWheel(c, k + i)); };
export const beamTally = mini => troopTally(mini.o.length, mini.c, mini.own, mini.num, beamFuture(mini));

export function create(type, rng) {
  needRng(rng);
  const c = tuneLive('beams'), map = beamMap(rng, c.planets === 7 ? 7 : 5, c.total + c.spare), n = map.c.length;
  return { type, o: map.o, c: map.c, own: '.'.repeat(n), num: Array(n).fill(0), total: Math.min(c.total, n), last: null };
}
export const beamMoves = mini => [...mini.own].map((v, i) => (v === '.' ? i : -1)).filter(i => i >= 0);
export const randomMove = (mini, p, rng) => { const e = beamMoves(mini); return e[randInt(rng, e.length)]; };
export function apply(mini, p, m, rng) {
  if (!Number.isInteger(m) || m < 0 || m >= mini.own.length) return { ok: false, reason: 'bad' };
  if (mini.own[m] !== '.') return { ok: false, reason: 'taken' };
  needRng(rng);
  const k = troopsDown(mini.own), w = beamWheel(tune(mini), k), n = 1 + randInt(rng, w), stop = Math.round(1000 * (0.18 + 0.64 * rng())) / 1000;
  const was = beamTally(mini), nx = troopPut(mini, m, p, n);
  mini.own = nx.own; mini.num = nx.num;
  const tal = beamTally(mini), r = troopResult(tal, beamLeft(mini));
  mini.last = { by: p, at: m, n, w, k, stop, was: was.map(a => [a.X, a.O, a.lock ? 1 : 0]), now: tal.map(a => [a.X, a.O, a.lock ? 1 : 0]) };
  if (r.win) return { ok: true, outcome: 'win', ...(r.win === p ? {} : { winner: r.win }), note: r.note };
  return { ok: true, outcome: r.note === 'tie' ? 'draw' : 'continue', note: r.note };
}
export const publicView = mini => mini;
export const timeoutClose = () => null;

// A move's moments (ms): the wheel spins (a wheel with one number on it only nudges round), a beat on its number, the saucer
// lights its beam and the aliens drop one after another, then the rings' counts tick up, then any lock.
export const BMT = { spin: 2000, spin1: 900, beat: 320, beam: 260, drop: 150, land: 300, tick: 130, count: 260, lock: 460, hold: 350 };
export function beamTimes(l) {
  const stop = l.w === 1 ? BMT.spin1 : BMT.spin, beam = stop + BMT.beat, down = beam + BMT.beam + BMT.drop * (l.n - 1) + BMT.land;
  const hits = l.now.map((a, g) => (a[0] !== l.was[g][0] || a[1] !== l.was[g][1] ? g : -1)).filter(g => g >= 0), hit = hits.map((g, i) => ({ g, t: down + BMT.tick * i }));
  const counted = down + BMT.tick * Math.max(0, hits.length - 1) + BMT.count, locks = l.now.map((a, g) => (a[2] && !l.was[g][2] ? g : -1)).filter(g => g >= 0);
  return { stop, beam, down, hit, locks, lockAt: counted, end: counted + (locks.length ? BMT.lock : 0) };
}
export function moveFlash(m, p, range, from, mini, flash) { flash.bm = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
export const flashMs = f => (f && f.bm ? beamTimes(f.bm).end + BMT.hold : 0);
