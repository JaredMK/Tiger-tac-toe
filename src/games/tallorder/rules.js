// Tall Order: the rules (pure: no page, no clock; the server runs the same code).
// ONE tower for both players, on a site 100 wide. A turn is one run: a block slides left and right above the tower
// and a tap drops it: the part over the floor below stays as a new floor in the dropper's color, any part hanging off
// the side falls away, so every sloppy drop makes the next block narrower; a drop within `snap` of dead on sits
// exactly and loses nothing. Each block of a run slides faster than the last. The run goes on until a block misses
// the tower altogether: it knocks the top `crumble` floors off as it falls (whoever's they are), the turn ends, and a
// fresh wide deck (nobody's, `N`) is craned onto the tower for the next run. The first player with `goal` floors of
// their own standing in the tower takes the square, so a player alone there always can.
// The move is the run's taps, `{ t: [ms since that block began to slide, ...] }`: where a block is at a moment is the
// rules' own (`tallX`), so the server works every drop out again and the other phone replays the run from the same
// numbers. A run that ends without a miss or the win (left part way, out of time) lets its next block fall: a miss.
// How long a finger waited is the phone's word, so the game is held out of Find Match (core/games.js FIND_MATCH_HOLD).
import { needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';

export const TALL = { W: 100, Q: 100, maxMs: 9000, cap: 40, land: 300, fall: 620, crash: 520, gap: 240, pre: 350, top: 900, hold: 500 };   // the site's width; parts a unit; the longest a block may slide before it drops by itself; the most taps a move may hold; ms: a drop's landing, a missed block's fall, the crumble and the new deck, the pause before the next block, a replay's lead-in, the winning floor's moment, a result on show
const q = v => Math.round(v * TALL.Q) / TALL.Q;
export function tallCfg(mini) {
  const t = tune(mini);
  return { goal: t.goal, width: Math.min(90, Math.max(8, t.width)), speed: t.speed, ramp: t.rampPct / 100, max: t.rampMax, snap: t.snap, crumble: t.crumble,
    ai: { easy: t.aiMsEasy, normal: t.aiMs, hard: t.aiMsHard } };
}
export function create(type, rng) { needRng(rng); return { type, fl: [], n: 0, last: null }; }
// The tower, bottom first: [left edge, width, who] (who: 'X' or 'O' a floor of theirs, 'N' a deck).
export const tallFloors = mini => (Array.isArray(mini.fl) ? mini.fl : []);
export const tallCount = (fl, p) => fl.reduce((s, f) => s + (f[2] === p ? 1 : 0), 0);
const deck = c => [q((TALL.W - c.width) / 2), c.width, 'N'];
// What the next block lands on: the top of the tower, or the ground slab.
export function tallTop(c, fl) { const f = fl[fl.length - 1] || deck(c); return { a: f[0], w: f[1] }; }
// How fast the r-th block of a run (0 the first) slides, units a second.
export const tallSpeed = (c, r) => c.speed * Math.min(c.max, 1 + c.ramp * r);
// The block's left edge t ms after it began to slide: there and back across the whole site, starting from the left
// for even drops of the square (n) and from the right for odd ones.
export function tallX(c, r, w, n, t) {
  const L = TALL.W - w, v = tallSpeed(c, r), d = (v * t / 1000) % (2 * L), x = d <= L ? d : 2 * L - d;
  return q(n % 2 ? L - x : x);
}
// The moments (ms, rising, up to `until`) the block is dead on the floor below.
export function tallAligns(c, r, top, n, until) {
  const L = TALL.W - top.w, v = tallSpeed(c, r), P = 2 * L / v * 1000, a = n % 2 ? L - top.a : top.a, out = [];
  for (let k = 0; k * P <= until; k++) for (const t of [k * P + a / v * 1000, k * P + (2 * L - a) / v * 1000]) if (t <= until) out.push(Math.round(t));
  return out.sort((x, y) => x - y);
}
// One drop: where the block was, and what came of it.
export function tallDrop(c, fl, r, n, t) {
  const top = tallTop(c, fl), x = tallX(c, r, top.w, n, t), off = q(x - top.a);
  if (Math.abs(off) <= c.snap) return { x, off, kind: 'perfect', a: top.a, w: top.w };
  const a = Math.max(x, top.a), b = Math.min(x + top.w, top.a + top.w), w = q(b - a);
  if (w <= 0.5) return { x, off, kind: 'miss', a: x, w: top.w };
  return { x, off, kind: 'trim', a: q(a), w };
}
// A miss on the tower: the decks on top go, then the top `crumble` floors, then a fresh deck (none on bare ground).
export function tallMiss(c, fl) {
  const gone = [];
  while (fl.length && fl[fl.length - 1][2] === 'N') fl.pop();
  for (let k = 0; k < c.crumble && fl.length; k++) { gone.push(fl.pop()); while (fl.length && fl[fl.length - 1][2] === 'N') fl.pop(); }
  if (fl.length) fl.push(deck(c));
  return gone;
}
export function apply(mini, p, m, rng, idx) {
  const c = tallCfg(mini);
  if (!m || typeof m !== 'object' || !Array.isArray(m.t) || m.t.length > TALL.cap) return { ok: false, reason: 'bad' };
  if (!m.t.every(v => Number.isInteger(v) && v >= 0 && v <= TALL.maxMs)) return { ok: false, reason: 'bad' };
  const fl = tallFloors(mini).map(f => f.slice()), was = fl.map(f => f.slice()), n0 = mini.n || 0, drops = [];
  const from = { X: tallCount(fl, 'X'), O: tallCount(fl, 'O') };
  let n = n0, end = null;
  for (let i = 0; i <= m.t.length && !end; i++) {
    const tapped = i < m.t.length, t = tapped ? m.t[i] : TALL.maxMs, top = tallTop(c, fl), d = tallDrop(c, fl, i, n, t);
    const o = { t, x: d.x, kind: tapped ? d.kind : 'miss', a: tapped ? d.a : d.x, w: tapped ? d.w : top.w, r: i, k: n, on: [top.a, top.w] };
    drops.push(o); n++;
    if (o.kind === 'miss') { o.gone = tallMiss(c, fl); end = 'miss'; }
    else { fl.push([o.a, o.w, p]); if (tallCount(fl, p) >= c.goal) end = 'win'; }
  }
  if (m.t.length > drops.length) return { ok: false, reason: 'bad' };   // (taps after the run was over)
  mini.fl = fl; mini.n = n;
  mini.last = { by: p, n0, was, drops, from, to: { X: tallCount(fl, 'X'), O: tallCount(fl, 'O') }, end };
  if (end === 'win') return { ok: true, outcome: 'win', note: 'top' };
  return { ok: true, outcome: 'continue', note: 'miss' };
}
export function timeoutClose(mini, p) { return null; }   // (a run is played on the phone and goes in as it stands; none begun: nothing)
export function publicView(mini) {
  return { type: 'tallorder', fl: tallFloors(mini).map(f => f.slice()), n: mini.n || 0, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null, ...(mini.tune ? { tune: mini.tune } : {}) };
}
// The tests' stand-in: a run of taps each up to 90 ms off dead on, until one misses.
export function randomMove(mini, p, rng, from, empties) {
  const c = tallCfg(mini), r = needRng(rng), fl = tallFloors(mini).map(f => f.slice()), t = [];
  let n = mini.n || 0;
  while (t.length < TALL.cap - 1 && tallCount(fl, p) < c.goal) {
    const al = tallAligns(c, t.length, tallTop(c, fl), n, TALL.maxMs).filter(v => v >= 300), at = Math.max(0, Math.min(TALL.maxMs, Math.round((al[0] == null ? 500 : al[0]) + (r() * 2 - 1) * 90)));
    const d = tallDrop(c, fl, t.length, n, at); t.push(at); n++;
    if (d.kind === 'miss') break;
    fl.push([d.a, d.w, p]);
  }
  return { t };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.tall = JSON.parse(JSON.stringify(mini.last)); flash.tall.cfg = (({ goal, width, speed, ramp, max, snap, crumble }) => ({ goal, width, speed, ramp, max, snap, crumble }))(tallCfg(mini)); }
// A run's timeline: for each drop, when its block begins to slide (s), when it is let go (d) and when the next may
// begin (e); `end` the whole run. `own`: the mover's phone played it live, so its flash is the result alone.
export function tallPlan(drops) {
  let t = 0; const at = drops.map((o, i) => { const s = t + (i ? TALL.gap : 0), d = s + o.t, e = d + (o.kind === 'miss' ? TALL.fall + TALL.crash : TALL.land); t = e; return { s, d, e }; });
  return { at, end: t };
}
export function flashMs(f, winLen, won) { return f.tall ? TALL.pre + tallPlan(f.tall.drops).end + (won ? TALL.top : 0) : 0; }
