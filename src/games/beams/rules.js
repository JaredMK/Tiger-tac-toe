// Beam Down (beams): five planets for both players, each overlapping its neighbors, with landing pads on them. A move is
// a free pad; then the wheel spins for how many of the mover's aliens beam down there, 0 to 4, every number as likely (0: nobody
// lands and the pad stays free). They count on
// the planet the pad is on, or on both planets where two overlap. The first to land `need` aliens on a planet wins it and
// it is closed; the first with three planets takes the square. If the pads run out first, more planets takes it and the
// same number is a draw (the square resets). The pad is chosen before the spin; the spin is the move's rng (the server's online).
//
// (December 2026, v: 2, Jared: "difficult to tell what's going on ... simplify this game": it was a random tangle of rings up
// to three deep, a wheel that grew, and rings that locked "once nobody can win them back". A square from before is dealt
// again as the record is read, `stale`.)
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

export const BMF = { W: 100, H: 100, R: 24 };   // the field, and a planet's radius
export const stale = mini => mini.v !== 2;

// The maps, each set out by hand's rule and the same on both sides: planets' centers, the pairs that overlap (a pad in the middle of
// each overlap) and the pads of a planet's own, `out` degrees either side of straight away from its overlaps.
const rad = Math.PI / 180, r1 = v => Math.round(v * 10) / 10;
const STAR = flip => { const q = Array.from({ length: 5 }, (_, i) => { const a = (72 * i - 90) * rad; return [50 + 27 * Math.cos(a), 52.6 + 27 * Math.sin(a)]; }); return flip ? q.map(([x, y]) => [x, 100 - y]) : q; };
const MAPS = [
  { o: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]], join: [[0, 2], [1, 2], [2, 3], [2, 4]], own: [[180, -90, 90], [180, -90, 90], [], [180, -90, 90], [180, -90, 90]] },   // (a die's five)
  { o: STAR(false), join: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], own: Array(5).fill([48, -48]) },
  { o: STAR(true), join: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], own: Array(5).fill([48, -48]) },
];
export const BEAM_MAPS = MAPS.length;
export function beamMap(k) {
  const M = MAPS[k] || MAPS[0], o = M.o.map(([x, y]) => [r1(x), r1(y)]), c = M.join.map(([a, b]) => ({ x: r1((o[a][0] + o[b][0]) / 2), y: r1((o[a][1] + o[b][1]) / 2), r: [a, b] }));
  o.forEach(([x, y], g) => {
    const near = M.join.filter(j => j.includes(g)).map(j => o[j[0] === g ? j[1] : j[0]]), ax = near.reduce((s, q) => s + q[0] - x, 0), ay = near.reduce((s, q) => s + q[1] - y, 0), away = Math.atan2(-ay, -ax);
    for (const d of M.own[g]) { const a = away + (d === 180 ? 0 : d * rad); c.push({ x: r1(x + 17.4 * Math.cos(a)), y: r1(y + 17.4 * Math.sin(a)), r: [g] }); }
  });
  return { o, c };
}
export const beamNeed = mini => Math.max(1, tune(mini).need);                  // aliens that win a planet
export const beamWheel = mini => Math.max(1, tune(mini).wheel);                // the highest number on the wheel
export const beamBlanks = mini => Math.max(0, tune(mini).blanks);                // the wheel's zeros (nobody lands, the pad stays free)
export const beamGoal = mini => Math.floor(mini.o.length / 2) + 1;             // planets that take the square
export const beamWon = (mini, p) => mini.won.split(p).length - 1;

export function create(type, rng) {
  needRng(rng); tuneLive('beams');
  const { o, c } = beamMap(randInt(rng, MAPS.length));
  return { type, v: 2, o, c, own: '.'.repeat(c.length), num: Array(c.length).fill(0), cnt: { X: Array(5).fill(0), O: Array(5).fill(0) }, won: '.'.repeat(5), last: null };
}
// The pads to pick from: free, and on a planet still open (one whose planets are all won counts for nothing).
export const beamMoves = mini => [...mini.own].map((v, i) => (v === '.' && mini.c[i].r.some(g => mini.won[g] === '.') ? i : -1)).filter(i => i >= 0);
export const randomMove = (mini, p, rng) => { const e = beamMoves(mini); return e[randInt(rng, e.length)]; };
const put = (s, i, v) => s.slice(0, i) + v + s.slice(i + 1);
// `n` of p's aliens down on pad i, on a copy: the counts, the planets won, and what that makes of the square.
export function beamPut(mini, i, p, n) {
  const need = beamNeed(mini), cnt = { X: mini.cnt.X.slice(), O: mini.cnt.O.slice() }, num = mini.num.slice(); num[i] = n;
  let won = mini.won;
  for (const g of mini.c[i].r) if (won[g] === '.') { cnt[p][g] = Math.min(need, cnt[p][g] + n); if (cnt[p][g] >= need) won = put(won, g, p); }
  return { ...mini, own: put(mini.own, i, p), num, cnt, won };
}
export function beamResult(mini) {
  const x = beamWon(mini, 'X'), o = beamWon(mini, 'O'), goal = beamGoal(mini);
  if (x >= goal || o >= goal) return { win: x >= goal ? 'X' : 'O', note: 'planets' };
  if (beamMoves(mini).length) return { win: null, note: undefined };
  return x === o ? { win: null, note: 'tie' } : { win: x > o ? 'X' : 'O', note: 'most' };
}
export function apply(mini, p, m, rng) {
  if (!Number.isInteger(m) || m < 0 || m >= mini.own.length) return { ok: false, reason: 'bad' };
  if (mini.own[m] !== '.') return { ok: false, reason: 'taken' };
  if (!beamMoves(mini).includes(m)) return { ok: false, reason: 'closed' };
  needRng(rng);
  const w = beamWheel(mini), n = Math.max(0, 1 + randInt(rng, w + beamBlanks(mini)) - beamBlanks(mini)), stop = Math.round(1000 * (0.18 + 0.64 * rng())) / 1000, nx = n ? beamPut(mini, m, p, n) : { ...mini };
  mini.last = { by: p, at: m, n, w, z: beamBlanks(mini), stop, was: { cnt: mini.cnt, won: mini.won }, now: { cnt: { X: nx.cnt.X.slice(), O: nx.cnt.O.slice() }, won: nx.won } };
  mini.own = nx.own; mini.num = nx.num; mini.cnt = nx.cnt; mini.won = nx.won;
  const r = beamResult(mini);
  if (r.win) return { ok: true, outcome: 'win', ...(r.win === p ? {} : { winner: r.win }), note: r.note };
  return { ok: true, outcome: r.note === 'tie' ? 'draw' : 'continue', note: r.note };
}
export const publicView = mini => mini;
export const timeoutClose = () => null;

// A move's moments (ms): the wheel spins, a beat on its number, the saucer lights its beam and the aliens drop one after
// another, then the planet's dots fill in one by one (both planets together), then a planet won turns its winner's color.
export const BMT = { spin: 1700, beat: 320, beam: 260, drop: 170, land: 300, wait: 160, dot: 190, count: 220, win: 520, none: 420, hold: 450 };
export function beamTimes(l) {
  const stop = BMT.spin, beam = stop + BMT.beat, down = l.n ? beam + BMT.beam + BMT.drop * (l.n - 1) + BMT.land : beam + BMT.none;
  const hit = l.now.cnt[l.by].map((v, g) => ({ g, from: l.was.cnt[l.by][g], to: v })).filter(h => h.to !== h.from), most = Math.max(0, ...hit.map(h => h.to - h.from));
  const dots = down + BMT.wait, counted = most ? dots + BMT.dot * (most - 1) + BMT.count : down, wins = [...l.now.won].map((v, g) => (v !== l.was.won[g] ? g : -1)).filter(g => g >= 0);
  return { stop, beam, down, hit, dots, most, wins, winAt: counted, end: counted + (wins.length ? BMT.win : 0) };
}
export function moveFlash(m, p, range, from, mini, flash) { flash.bm = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
export const flashMs = f => (f && f.bm ? beamTimes(f.bm).end + BMT.hold : 0);
