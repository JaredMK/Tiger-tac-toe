// Pool: the rules (pure: no page, no clock; the server runs the same code).
import { other } from '../../core/util.js';
import { goAgain } from '../../core/tune.js';
import { PHYSICS, physLast, physRandom, physRun, physShot } from '../shared/physics.js';
export { physicsMoveFlash as moveFlash } from '../shared/physics.js';

export const POOLG = { aiErr: [0.02, 0.025], hold: 100, pop: 700, order: ['cue', 'x1', 'x2', 'x3', 'o1', 'o2', 'o3', 'black'] };
// Pool's power for a speed (units a second): the meter's level goes with the square root of the speed (physics.js: POOL.curve);
// vMax: the square's full-power speed (its settings), the table's by default.
export const poolPow = (speed, vMax) => Math.min(1, Math.pow(Math.max(0, speed) / (vMax || PHYSICS.lib.POOL.vMax), 1 / (PHYSICS.lib.POOL.curve || 1)));
// Pool's balls by id: the cue, each side's (x1, x2 ... and o1, o2 ...), the black; in that order everywhere (the
// recording, the drawing). A side wins by sinking all of its own on the table (poolLeft: how many are still there; a
// scratch brings a ball back or adds one: poolExtra).
export const poolRank = id => (id === 'cue' ? 0 : id === 'black' ? 3 : id[0] === 'x' ? 1 : 2);
export const poolIds = mini => Object.keys(mini.balls).sort((a, b) => poolRank(a) - poolRank(b) || a.localeCompare(b, 'en', { numeric: true }));
export const poolOwns = (p, id) => id[0] === (p === 'X' ? 'x' : 'o') && id !== 'cue';
export const poolMine = (p, mini) => (mini ? poolIds(mini).filter(id => poolOwns(p, id)) : p === 'X' ? ['x1', 'x2', 'x3'] : ['o1', 'o2', 'o3']);
export function poolExtra(p, mini) {                    // the id of a new extra ball for p (x4, x5 ...)
  const c = p === 'X' ? 'x' : 'o', n = Object.keys(mini.balls).filter(id => id[0] === c && id !== 'cue').map(id => Number(id.slice(1)) || 0);
  return c + (Math.max(0, ...n) + 1);
}
export const poolLeft = (p, mini) => poolMine(p, mini).filter(id => !mini.down[id]).length;
// A free spot for a new ball: the nearest point of a grid to the black's spot that is clear of every ball
// on the table (and of the cue ball's spot), and well away from the pockets.
export function poolFree(mini) {
  const L = PHYSICS.lib, S = L.POOL, R = S.ballR, pts = [];
  for (let x = 14; x <= S.w - 14; x += 6) for (let y = 14; y <= S.h - 14; y += 6) pts.push([x, y]);
  pts.sort((u, v) => Math.hypot(u[0] - S.start.black[0], u[1] - S.start.black[1]) - Math.hypot(v[0] - S.start.black[0], v[1] - S.start.black[1]) || u[0] - v[0] || u[1] - v[1]);
  const taken = poolIds(mini).filter(id => !mini.down[id]).map(id => mini.balls[id]).concat([S.start.cue]);
  return (pts.find(q => taken.every(b => Math.hypot(b[0] - q[0], b[1] - q[1]) > R * 2.6) && S.pockets.every(([x, y, r]) => Math.hypot(x - q[0], y - q[1]) > r + R * 3)) || [S.w / 2, S.h / 2]).slice();
}
// The pool cue ball's spot, or the nearest free spot below it when a ball sits there.
export function poolSpot(mini) {
  const L = PHYSICS.lib, start = L.POOL.start.cue, R = L.POOL.ballR;
  for (let k = 0; k < 20; k++) {
    const y = start[1] + k * R * 2.2;
    if (!poolIds(mini).some(id => id !== 'cue' && !mini.down[id] && Math.hypot(mini.balls[id][0] - start[0], mini.balls[id][1] - y) < R * 2.1)) return [start[0], Math.min(y, L.POOL.h - R - 1)];
  }
  return start.slice();
}
// ---- the aim, worked out (the guides the table draws while a shot is lined up: poolGuide below, games/pool/view.js) ----
// What the cue ball meets first on its way along an aim (0 straight up the table, as a shot's): another ball, a pocket
// or a rail. balls: { id: [x, y] | null } as they stand, the cue among them. Pure geometry on the table's own numbers
// (the rails where a ball's centre turns back, a ball's width from the cloth's edge; a pocket's reach; two balls'
// centres a ball's width apart), so the line drawn is the line played. Returns { kind: 'ball' | 'pocket' | 'rail',
// t (how far the cue ball's centre travels to it), at (its centre there), dir (the aim as a unit vector) } and, for a
// ball: id, n (the unit vector from the cue ball's centre to that ball's at the touch: the way the struck ball sets
// off), cut (how full the hit is: 1 dead on, towards 0 a graze), off (the cue ball's way on from there, a unit vector)
// and share (how much of the speed each keeps: { obj, cue }); for a rail: off (the way it comes off the cushion).
export const POOL_BOUNCE = 0.88;                          // the balls' bounce off each other, and how much of its speed into a cushion a ball comes back off it with (physics-sim.js ball)
// The first thing a ball rolling from a point along (ux, uy) meets: a rail, a pocket or a ball (never those in skip).
function poolMeets(balls, skip, c, ux, uy, S) {
  const R = S.ballR;
  let best = { kind: 'rail', t: Infinity, off: [ux, uy] };
  const rail = (t, nx) => {                                       // (off a cushion: along it as it came, back from it a little slower, as the simulation has it)
    t = Math.max(0, t);
    if (t >= best.t) return;
    const ox = nx ? -ux * POOL_BOUNCE : ux, oy = nx ? uy : -uy * POOL_BOUNCE, l = Math.hypot(ox, oy);
    best = { kind: 'rail', t, off: [ox / l, oy / l], keep: l };
  };
  if (ux > 1e-9) rail((S.w - R - c[0]) / ux, true); else if (ux < -1e-9) rail((R - c[0]) / ux, true);
  if (uy > 1e-9) rail((S.h - R - c[1]) / uy, false); else if (uy < -1e-9) rail((R - c[1]) / uy, false);
  const meet = (x, y, reach, ball) => {                           // how far along the way the ball's centre comes within reach of a point
    const wx = x - c[0], wy = y - c[1], along = wx * ux + wy * uy, off2 = wx * wx + wy * wy - along * along;
    if (off2 >= reach * reach || (ball && along <= 0)) return Infinity;   // (a ball it touches already but rolls away from is not in its way)
    const t = along - Math.sqrt(reach * reach - off2);
    return t < 0 ? (wx * wx + wy * wy < reach * reach ? 0 : Infinity) : t;
  };
  for (const [px, py, pr] of S.pockets) { const t = meet(px, py, pr); if (t < best.t) best = { kind: 'pocket', t, pocket: [px, py, pr] }; }
  for (const id of Object.keys(balls)) {
    const b = balls[id];
    if (!b || skip.includes(id)) continue;
    const t = meet(b[0], b[1], 2 * R, true);
    if (t < best.t) best = { kind: 'ball', t, id };
  }
  best.dir = [ux, uy]; best.at = [c[0] + ux * best.t, c[1] + uy * best.t];
  if (best.kind === 'ball') {
    const b = balls[best.id], nx = (b[0] - best.at[0]) / (2 * R), ny = (b[1] - best.at[1]) / (2 * R), cut = Math.max(0, ux * nx + uy * ny);
    const keep = (1 - POOL_BOUNCE) / 2, tx = ux - cut * nx, ty = uy - cut * ny;   // (equal balls: the struck one takes most of the speed along the line of centres, the other keeps what is across it)
    const ox = tx + keep * cut * nx, oy = ty + keep * cut * ny, ol = Math.hypot(ox, oy);
    best.n = [nx, ny]; best.cut = cut; best.off = ol > 1e-9 ? [ox / ol, oy / ol] : [0, 0]; best.share = { obj: (1 - keep) * cut, cue: ol };
  }
  return best;
}
export function poolSight(balls, aim, S) {
  S = S || PHYSICS.lib.POOL;
  return balls && balls.cue ? poolMeets(balls, ['cue'], balls.cue, Math.sin(aim), -Math.cos(aim), S) : null;
}
// How far a ball at a speed (table units a second) rolls before it stops, by the table's own slowing (a share of its
// speed and a steady roll), and the speed it has left after a distance.
const drag = S => ({ a: S.air * 60, r: S.roll });
export function poolRoll(v, S) { const { a, r } = drag(S || PHYSICS.lib.POOL); return v / a - (r / (a * a)) * Math.log(1 + (a * v) / r); }
function poolSlowed(v, dist, S) {
  const left = poolRoll(v, S) - dist;
  if (left <= 0) return 0;
  let lo = 0, hi = v;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (poolRoll(m, S) < left) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// Where the balls go (the guides the table draws while a shot is lined up, December 2026): the white's way to the ball
// it hits, round up to two cushions (cue); then the struck ball's way (ball, its id) and the white's way on (on), each
// up to its next touch past one cushion, or to where it runs out of speed. Each way is { pts, end }: its corners, the
// ball's centre at each, and what ends it: 'ball' | 'pocket' | 'rail' (more bounces than are shown) | 'stop'. ball and
// on are null where the white hits nothing. Every other ball counts as standing still, so a ball knocked into the way
// meanwhile is not foreseen.
export const POOL_GUIDE = { cue: 2, ball: 1, on: 1 };      // the cushions each way is followed round
export function poolGuide(balls, aim, power, vMax, S) {
  S = S || PHYSICS.lib.POOL;
  if (!balls || !balls.cue) return null;
  const way = (from, dir, v, skip, rails) => {
    const pts = [from.slice()];
    for (let c = from, d = dir, k = 0; ; k++) {
      const m = poolMeets(balls, skip, c, d[0], d[1], S), roll = poolRoll(v, S);
      if (roll < m.t) { pts.push([c[0] + d[0] * roll, c[1] + d[1] * roll]); return { pts, end: 'stop' }; }
      pts.push(m.at);
      const now = poolSlowed(v, m.t, S);
      if (m.kind !== 'rail' || k >= rails) return { pts, end: m.kind, hit: m, v: now };
      c = m.at; d = m.off; v = now * m.keep;
    }
  };
  const p = Math.max(0, Math.min(1, Number(power) || 0));
  const cue = way(balls.cue, [Math.sin(aim), -Math.cos(aim)], Math.pow(p, S.curve || 1) * (Number(vMax) || S.vMax), ['cue'], POOL_GUIDE.cue), out = { cue, ball: null, on: null };
  if (cue.end !== 'ball') return out;
  const h = cue.hit, gone = ['cue', h.id];
  out.ball = Object.assign({ id: h.id }, way(balls[h.id], h.n, cue.v * h.share.obj, gone, POOL_GUIDE.ball));
  out.on = way(h.at, h.off, cue.v * h.share.cue, gone, POOL_GUIDE.on);
  return out;
}
// How far a ball struck at a power rolls on open cloth before it stops (table units; Infinity: further than the table
// is long, so it reaches whatever is in its way). Measured, not reckoned: the table's own simulation rolls a lone ball
// up an empty table at each power once (in steps of 0.02, until one reaches the far rail), and the powers between are
// read off the line. vMax: the square's full-power speed (its settings).
const REACH = new Map(), REACH_STEP = 0.02;
export function poolReach(power, vMax) {
  const L = PHYSICS.lib;
  if (!L || !L.POOL) return Infinity;
  const S = L.POOL, key = Number(vMax) || S.vMax;
  let tab = REACH.get(key);
  if (!tab) {
    tab = [0];
    const y0 = S.h - S.ballR - 0.5;
    for (let k = 1; k * REACH_STEP <= 1.0001; k++) {
      const r = L.run('pool', { balls: { cue: [S.w / 2, y0] }, down: {} }, 'X', { aim: 0, power: k * REACH_STEP }, { vMax: key });
      if (!r || !r.final.cue || r.events.some(e => e.k === 'wall' || e.k === 'pocket')) break;
      tab.push(y0 - r.final.cue[1]);
    }
    if (REACH.size > 8) REACH.clear();
    REACH.set(key, tab);
  }
  const f = Math.max(0, Math.min(1, Number(power) || 0)) / REACH_STEP, i = Math.floor(f);
  if (i + 1 >= tab.length) return i < tab.length && f - i < 1e-9 ? tab[i] : Infinity;
  return tab[i] + (tab[i + 1] - tab[i]) * (f - i);
}
export function create(type, rng) {   // the fixed layout: the cue ball, three of each color, the black
  const L = PHYSICS.lib, st = L ? L.POOL.start : { cue: [50, 140], black: [50, 50], x1: [34, 68], x2: [66, 68], x3: [50, 84], o1: [50, 68], o2: [34, 84], o3: [66, 84] };
  return { type, balls: Object.fromEntries(POOLG.order.filter(id => st[id]).map(id => [id, st[id].slice()])), down: {}, pocketed: { X: 0, O: 0 }, last: null };
}
export function apply(mini, p, m, rng, idx) {   // a shot from the cue ball: own ball down, shoot again; theirs counts for them; the black loses; every scratch returns the cue and puts a ball back for the shooter (one of their own pocketed, else a new extra one; nothing for the other side); all of a side's balls on the table down wins
  const shot = physShot(m);
  if (!shot) return { ok: false, reason: 'bad' };
  const r = physRun(mini, p, shot);
  if (!r) return { ok: false, reason: 'nophys' };
  const o = other(p), pk = r.result.pocketed;
  for (const id of Object.keys(r.final)) { if (r.final[id] === null) mini.down[id] = true; else mini.balls[id] = r.final[id]; }
  const black = pk.includes('black'), scratch = pk.includes('cue'), own = pk.filter(id => poolOwns(p, id)).length, theirs = pk.filter(id => poolOwns(o, id)).length;
  mini.pocketed[p] += own; mini.pocketed[o] += theirs;
  let back = null;
  let added = false;
  if (scratch) {                                          // every scratch: the white back on its spot, and one ball more for the shooter on the table at a free spot: one of their own pocketed balls, or (none down) a new extra one
    delete mini.down.cue; mini.balls.cue = poolSpot(mini);
    back = poolMine(p, mini).find(id => mini.down[id]) || null;
    if (back) { delete mini.down[back]; mini.pocketed[p] = Math.max(0, mini.pocketed[p] - 1); }
    else { back = poolExtra(p, mini); added = true; }
    mini.balls[back] = poolFree(mini);
  }
  mini.last = physLast(p, shot, r, Object.assign({ pocketed: pk.slice(), black, scratch, own, theirs, cue: mini.balls.cue.slice() }, back ? { back, at: mini.balls[back].slice(), added } : {}));
  if (black) return { ok: true, outcome: 'win', note: 'black', winner: o };
  if (!poolLeft(p, mini) && !poolLeft(o, mini)) return { ok: true, outcome: 'draw', note: 'tie' };   // both sides' last balls down on the one shot: a draw, the square resets
  if (!poolLeft(p, mini)) return { ok: true, outcome: 'win', note: 'cleared' };
  if (!poolLeft(o, mini)) return { ok: true, outcome: 'win', note: 'gift', winner: o };
  const again = own > 0 && !theirs && !scratch && goAgain(mini);   // (own ball down: another shot only with "Go again on success" on)
  return Object.assign({ ok: true, outcome: 'continue', note: again ? 'again' : scratch ? 'scratch' : theirs ? 'theirs' : own ? 'own' : 'shot' }, again ? { again: true } : {});
}
export function publicView(mini) {
  const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.rec; return c;
}
export function randomMove(mini, p, rng, from, empties) {
  return physRandom(mini, p, rng);   // a random gentle shot
}
export function flashMs(f, winLen, won) {
  return (f.phys ? f.phys.ms : 3000) + (f.phys && f.phys.back ? POOLG.pop : 0) + POOLG.hold + (won ? 600 : 0);   // (a scratch's ball popping back onto the table, after the shot: ui/physics.js poolPop)
}
