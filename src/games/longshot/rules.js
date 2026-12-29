// Long Shot: the rules (pure: no page, no clock; the server runs the same code).
// One long course for both players, `len` meters from the start to the finish line. Each player has a cat and a
// cannon; `at[p]` is how far along the course p's cannon stands (both start at 0). A move is one launch, `{ a, p }`:
// the barrel's angle (whole degrees, LS.amin to LS.amax) and the power (a whole number, LS.pmin to LS.pmax: that share
// of the full `speed`). The cat flies in fixed steps (LS.hz a second) of plain arithmetic alone (+, -, *, / and
// sqrt; the angle through Tank Duel's dsin/dcos, never the built-in sine: the same to the last bit on every phone and the
// server), bounces along the ground losing speed, slides and stops; the cannon is set down where it stopped, and the
// player's next launch starts from there. The first cat past the finish line takes the square, so a player alone
// always wins it. Equal turns (`even`, on by default: every launch gains about the same and the first to launch also
// gets to the kegs first, which gave them two squares in three): a player over the line with a launch more than the
// other waits (`final`: { by, x }) for one answering launch: farther than `x` takes the square ('passed'), exactly as
// far is a draw ('tie'), short of it leaves it ('held', `winner`); an answer never made is taken by the leader's
// next move there ('claim', 'unanswered'). The ground runs on past the line, bare, so the finishing launch still
// counts for how far it goes.
// Things on the course (`it`: [kind, x, y] each, in whole meters):
//   's' spikes (on the ground): a cat that comes down on them, or slides into them, stops dead;
//   't' a trampoline (on the ground): throws the cat back up, higher than it came down;
//   'k' a powder keg (on the ground): touched, it blasts the cat up and forward, and is used up;
//   'b' a sky bomb (floating): touched, it kicks the cat up and forward, and is used up;
//   'r' a rocket (floating): touched, it carries the cat forward a while, and is used up.
// Spikes and trampolines stay. A keg, bomb or rocket used up is gone for both players, and a new one of its kind
// appears near where it stood (its place from the square's public `seed` and the count of
// those replaced so far, `sp`: nothing is drawn by chance at a move, so the move shows at once online and the server
// works out the very same flight). Nothing is hidden.
// `last` is the launch just made, with the course as it was (`it0`): the view flies it again from that.
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { other } from '../../core/util.js';
import { dcos, dsin } from '../tanks/rules.js';

// (R: the cat, a ball this big; cy, bar: the cannon's pivot above the ground and its barrel's length; cap: the most
// steps a flight may take; vmax: the fastest a cat ever goes forward; rest: a landing slower than this slides
// instead of bouncing; sw, tw: half a spike patch's and half a trampoline's width; kr, br: a keg's and a floating
// thing's size; ky: a keg's middle above the ground; first, tail: nothing stands this near the start or the finish;
// near: a replaced thing appears within this far of where the old one stood; min: the least a launch gains; tmax:
// the most a trampoline throws a cat up, tvx: the forward speed it adds; kx: the share of a keg's or bomb's kick that
// goes forward; rv, rup: a rocket's speed forward and upward, rout, rvy: the cat's as it lets go.)
// (29 December 2026, Jared: "not going fast": the whole flight runs one and a half times as fast as before: every
// speed times 1.5, gravity and the slide's slowing times 2.25, so a launch flies the very same path in two thirds of
// the time; `v: 3`.)
export const LS = { hz: 120, R: 3.5, cy: 5.5, bar: 8, amin: 10, amax: 80, pmin: 20, pmax: 100, cap: 2400, vmax: 102, rest: 13.5, sw: 5, tw: 6, kr: 4, ky: 4, br: 4.5, first: 18, tail: 10, near: 30, min: 2, tmax: 66, kx: 0.5, tvx: 4.5, rv: 108, rup: 13.5, rout: 81, rvy: 21 };
// The move's moments (ms; a base figure each): the fuse before the shot, the flight at its own time, the stop, the hold.
export const LST = { pre: 500, stop: 700, win: 1500, hold: 500 };
export const LS_DEF = { len: 2000, spikes: 20, tramps: 11, kegs: 10, bombs: 17, rockets: 4, speed: 90, gravity: 100, bounce: 55, grip: 80, slide: 100, kegKick: 51, bombKick: 42, tramp: 45, rocketSecs: 3, even: 'on', aimMs: 1700, powMs: 1100,
  aiAng: 4, aiPow: 6, aiAngHard: 2.5, aiPowHard: 3.5, aiAngEasy: 14, aiPowEasy: 22 };
export function lsCfg(mini) {
  const t = Object.assign({}, LS_DEF, tune(mini));
  return { len: (mini && mini.len) || t.len, speed: t.speed, gravity: t.gravity, bounce: t.bounce / 100, grip: t.grip / 100, slide: t.slide, kegKick: t.kegKick, bombKick: t.bombKick, tramp: t.tramp, ride: Math.round(t.rocketSecs / 10 * LS.hz),
    even: t.even !== 'off', aimMs: t.aimMs, powMs: t.powMs, ai: { easy: [t.aiAngEasy, t.aiPowEasy], normal: [t.aiAng, t.aiPow], hard: [t.aiAngHard, t.aiPowHard] }, t };
}
const DEG = 0.017453292519943295, r1 = v => Math.round(v * 10) / 10 + 0;
const GROUND = { s: 1, t: 1, k: 1 }, USED = { k: 1, b: 1, r: 1 };
// A whole number from the square's seed and a count (whole-number arithmetic alone: the same everywhere).
export function lsHash(a, b) { let h = (a ^ Math.imul(b + 1, 0x9E3779B1)) | 0; h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B); h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35); return (h ^ (h >>> 16)) >>> 0; }

// The launch's two sweeps (the view's alone: the move is still the angle and the power they were stopped at): the
// barrel swings up and down between LS.amin and LS.amax, `aimMs` there and back, and the power meter runs up and down
// between LS.pmin and LS.pmax, `powMs` there and back, both at once from the same moment. lsWave is where a sweep
// stands (0 to 1) `ms` after it began; lsSweep the angle and the power at that moment.
export function lsWave(ms, per) { const f = ((ms / Math.max(1, per)) % 1 + 1) % 1; return f < 0.5 ? 2 * f : 2 - 2 * f; }
export const lsSweep = (c, ms) => ({ a: Math.round(LS.amin + lsWave(ms, c.aimMs) * (LS.amax - LS.amin)), p: Math.round(LS.pmin + lsWave(ms + c.powMs * 0.3, c.powMs) * (LS.pmax - LS.pmin)) });
export const stale = mini => mini.v !== 3;                        // (a square from before the faster flight: dealt again as the record is read, core/records.js)

// ---- the deal ----
// The course: the things on the ground one to a stretch (so no two stand nearer than 12), the floating ones likewise.
function deal(t, r) {
  const L = t.len, it = [], lo = LS.first, hi = L - LS.tail;
  const lay = (kinds, y) => {
    const n = kinds.length; if (!n) return;
    for (let i = n - 1; i > 0; i--) { const j = randInt(r, i + 1), k = kinds[i]; kinds[i] = kinds[j]; kinds[j] = k; }
    const w = (hi - lo) / n, room = Math.max(0, Math.floor(w - 12));
    for (let i = 0; i < n; i++) it.push([kinds[i], Math.round(lo + i * w + 6 + (room ? randInt(r, room + 1) : 0)), y(kinds[i])]);
  };
  const rep = (k, n) => Array.from({ length: Math.max(0, n | 0) }, () => k);
  lay([...rep('s', t.spikes), ...rep('t', t.tramps), ...rep('k', t.kegs)], () => 0);
  lay([...rep('b', t.bombs), ...rep('r', t.rockets)], k => (k === 'b' ? 11 + randInt(r, 16) : 10 + randInt(r, 13)));
  if (!it.length) it.push(['t', Math.round((lo + hi) / 2), 0]);   // (a course is never bare: the record keeps its list)
  return it.sort((a, b) => a[1] - b[1]);
}
export function create(type, rng) {
  const t = Object.assign({}, LS_DEF, tuneLive(type)), r = needRng(rng);
  return { type, v: 3, seed: randInt(r, 0x7fffffff), len: t.len, at: { X: 0, O: 0 }, n: { X: 0, O: 0 }, it: deal(t, r), sp: 0, final: null, last: null };
}

// ---- the flight ----
// A cat fired from the cannon at `x0` at angle `a` and power `p` over the things `it`: { x where it ended (to a
// tenth; past the finish line the ground runs on, bare), end: 'stop' | 'spike' | 'time', over: it passed the line, n the steps it took, used: the places in `it` of what it used up,
// hits: how many of each kind it met }. With `tr` (an object), every step's place goes onto tr.path ([x, y, ...]) and
// what happened onto tr.ev ([step, kind, x, y, strength]: 'bounce', 't', 'k', 'b', 'r', 'ride' (a rocket letting go),
// 'slide', 's', 'stop', 'finish').
export function lsFly(c, it, x0, m, tr) {
  const dt = 1 / LS.hz, ca = dcos(m.a * DEG), sa = dsin(m.a * DEG), v = c.speed * m.p / 100, g = c.gravity * dt, R = LS.R, L = c.len;
  let x = x0 + LS.bar * ca, y = LS.cy + LS.bar * sa, vx = v * ca, vy = v * sa, air = true, ride = 0, n = 0, end = 'time', lo = 0, over = false;
  const gone = {}, used = [], hits = { s: 0, t: 0, k: 0, b: 0, r: 0 }, ev = tr ? (tr.ev = []) : null, path = tr ? (tr.path = []) : null;
  const note = (k, s) => { if (ev) ev.push([n, k, r1(x), r1(y), s == null ? 0 : r1(s)]); };
  const cap = () => { if (vx > LS.vmax) vx = LS.vmax; };
  for (; n < LS.cap; n++) {
    if (path) path.push(x, y);
    if (!over && x >= L) { over = true; note('finish'); }
    if (ride > 0) {                                                // on a rocket: straight ahead, a little upwards
      x += LS.rv * dt; y += LS.rup * dt; ride--;
      if (!ride) { vx = LS.rout; vy = LS.rvy; air = true; note('ride'); }
      continue;
    }
    if (air) { vy -= g; x += vx * dt; y += vy * dt; } else {
      vx -= c.slide * dt;
      if (vx <= 0) { end = 'stop'; note('stop'); break; }
      x += vx * dt;
    }
    // what it touches: the floating things and the kegs by their roundness, the spikes and trampolines by the ground
    let hit = false;
    while (lo < it.length && it[lo][1] < x - 12) lo++;             // (the list is in order along the course and a cat only goes forward)
    for (let i = lo; i < it.length && !hit; i++) {
      const q = it[i], k = q[0], dx = x - q[1]; if (dx < -12) break;
      if (gone[i]) continue;
      if (k === 'k' || k === 'b' || k === 'r') {
        const dy = y - (k === 'k' ? LS.ky : q[2]), rr = R + (k === 'k' ? LS.kr : LS.br);
        if (dx * dx + dy * dy > rr * rr) continue;
        gone[i] = 1; used.push(i); hits[k]++; hit = true;
        if (k === 'k') { vx += c.kegKick * LS.kx; vy = vy > c.kegKick ? vy : c.kegKick; air = true; cap(); note('k'); }
        else if (k === 'b') { vx += c.bombKick * LS.kx; vy = vy > c.bombKick ? vy : c.bombKick; air = true; cap(); note('b'); }
        else { ride = c.ride; air = true; note('r'); }
      }
    }
    if (hit) continue;
    if (y <= R) {
      y = R;
      let under = null;
      for (let i = lo; i < it.length; i++) { const q = it[i]; if (q[1] - x > 12) break; if ((q[0] === 's' && Math.abs(x - q[1]) <= LS.sw) || (q[0] === 't' && Math.abs(x - q[1]) <= LS.tw)) { under = q[0]; break; } }
      if (under === 's') { hits.s++; end = 'spike'; note('s'); break; }
      if (under === 't') {
        const up = air ? Math.max(c.tramp, Math.min(LS.tmax, -vy)) : c.tramp * 0.8;
        hits.t++; vy = up; vx += LS.tvx; cap(); air = true; note('t', up);
      } else if (air) {
        if (-vy > LS.rest) { note('bounce', -vy); vy = -vy * c.bounce; vx *= c.grip; }
        else { vy = 0; air = false; note('slide'); }
      }
    }
  }
  if (path) path.push(x, y);
  return { x: r1(Math.max(x, x0 + LS.min)), end, n, used, hits, over: over || x >= L };
}
// The course after a launch: what was used up taken away, and for each a new one of its kind near where it stood
// (so the player who comes after finds as much as the one who went first: placed ahead of whoever used it, the first
// to launch won 71%; ahead of the player further back, 42%), clear of everything on its level and of both cannons;
// `sp` counts them.
export function lsRefill(c, mini, it, used, at) {
  const left = it.filter((q, i) => !used.includes(i)), hi = Math.floor(c.len - LS.tail);
  let sp = mini.sp || 0;
  for (const i of used) {
    const k = it[i][0]; let put = null;
    const w0 = Math.max(LS.first, it[i][1] - LS.near), w1 = Math.min(hi, it[i][1] + LS.near);   // (near where the old one stood)
    if (w1 - w0 >= 4) for (let tryN = 0; tryN < 10 && !put; tryN++) {
      const h = lsHash(mini.seed, sp * 16 + tryN), x = w0 + h % (w1 - w0 + 1), y = k === 'k' ? 0 : k === 'b' ? 11 + (h >>> 12) % 16 : 10 + (h >>> 12) % 13;
      if (left.some(q => !!GROUND[q[0]] === !!GROUND[k] && Math.abs(q[1] - x) < 11)) continue;
      if (Math.abs(x - at.X) < 10 || Math.abs(x - at.O) < 10) continue;
      put = [k, x, y];
    }
    sp++;
    if (put) left.push(put);
  }
  return { it: left.sort((a, b) => a[1] - b[1]), sp };
}
export const lsOk = m => !!m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length === 2 && Number.isInteger(m.a) && Number.isInteger(m.p)
  && m.a >= LS.amin && m.a <= LS.amax && m.p >= LS.pmin && m.p <= LS.pmax;
// A player who is over the line with a launch more than the other (`final`) has no launch to make: their next move
// there takes the square ('claim').
export const lsWaits = (mini, p) => !!(mini.final && mini.final.by === p);
export function apply(mini, p, m, rng, idx) {
  const o = other(p), fin = mini.final || null;
  if (fin && fin.by === p) {                                       // the answer never came
    if (m !== 'claim' && !lsOk(m)) return { ok: false, reason: 'bad' };
    mini.last = { by: p, claim: 1 };
    return { ok: true, outcome: 'win', note: 'unanswered' };
  }
  if (!lsOk(m)) return { ok: false, reason: 'bad' };
  const c = lsCfg(mini);
  if (!fin && (mini.at.X >= c.len || mini.at.O >= c.len)) return { ok: false, reason: 'over' };
  const from = mini.at[p], it0 = mini.it, f = lsFly(c, it0, from, m);
  mini.at[p] = f.x; mini.n[p]++;
  const nx = lsRefill(c, mini, it0, f.used.filter(i => USED[it0[i][0]]), mini.at);
  mini.it = nx.it.length ? nx.it : [['t', Math.round(c.len / 2), 0]]; mini.sp = nx.sp;
  mini.last = { by: p, a: m.a, p: m.p, from, to: f.x, n: f.n, end: f.end, hits: f.hits, it0, oc: mini.at[o] };
  if (fin) {                                                       // the answering launch: farther takes it
    mini.last.ans = fin.x;
    if (f.x > fin.x) return { ok: true, outcome: 'win', note: 'passed' };
    if (f.x === fin.x) return { ok: true, outcome: 'draw', note: 'tie' };
    return { ok: true, outcome: 'win', winner: fin.by, note: 'held' };
  }
  if (f.x >= c.len) {
    if (c.even && mini.n[p] > mini.n[o]) { mini.final = { by: p, x: f.x }; mini.last.reached = 1; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'finish' };
  }
  return { ok: true, outcome: 'continue', note: f.end };
}
// A timeout: nothing (a move is the whole turn: one not made is simply missed).
export function timeoutClose(mini, p) { return null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }
export function randomMove(mini, p, rng, from, empties) { if (lsWaits(mini, p)) return 'claim'; const r = needRng(rng); return { a: 20 + randInt(r, 51), p: 50 + randInt(r, 51) }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.ls = Object.assign(JSON.parse(JSON.stringify(mini.last)), { len: lsCfg(mini).len }); }
// The move's moments (ms from the move): the shot (`fire`), the cat at rest or over the line (`land`), its end.
export function lsTimes(s) {
  const fire = LST.pre, fly = s.n / LS.hz * 1000, land = fire + fly;
  return { fire, fly, land, end: land + (s.to >= (s.len || Infinity) ? LST.win : LST.stop) + LST.hold };
}
export function flashMs(f, winLen, won) { return f.ls ? (f.ls.claim ? 0 : lsTimes(f.ls).end) : 0; }
