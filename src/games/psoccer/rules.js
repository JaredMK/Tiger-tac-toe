// Pool Soccer: the rules (pure: no page, no clock, no chance; the server runs the same code).
// One pitch for both, 100 wide and 140 long (PS.w, PS.h), seen from above: X defends the goal on the line y = 0 and
// attacks up the pitch, O defends y = 140. Each side has `pieces` round discs in a mirrored formation and one ball
// lies on the centre spot. A move is one flick of one of the mover's own discs, { k, a, p }: `k` the disc (0 the
// keeper...), `a` its direction in tenths of a degree (0 along +x, 900 up the pitch, 0 to 3599), `p` its power, 1 to
// 100 (the disc leaves at p% of the full speed). Then everything rolls: the discs and the ball bounce off each other
// along the line through their centres (the ball lighter and livelier), off the walls, the ball off the goalposts, all
// slowed by the pitch, until everything rests (or PS.cap steps). The goals are gaps in the end walls for the ball
// alone (a disc bounces off the goal line as off a wall): a ball wholly over a goal line scores for the side attacking
// that goal, whoever flicked (an own goal counts for the other side). After a goal that does not take the square the
// discs and the ball go back to the kick-off and the turn passes. Both goals are SHUT for each player's own first
// flick in the square (psShut, December 2026, Jared: no first kick may win): the ball bounces off a shut goal line as
// off a wall, so that flick never scores, for either side. First to `goals` takes the square. `maxTurns` turns
// each from a kick-off with no goal end it: the side ahead on goals takes it, level is a draw (the square resets).
// The motion is worked out in fixed steps (PS.hz a second) of plain arithmetic (+ - * / and sqrt; the flick's
// direction by dsin/dcos below, never Math.sin), so it is the same to the last bit on every phone and the server:
// a move is its three numbers, nothing is hidden and nothing is by chance, and the move shows at once online
// (net/moves.js predictable). The view plays a move by running it again from the places before it (psRun's frames).
import { tune, tuneLive } from '../../core/tune.js';
import { other } from '../../core/util.js';

// (post: a goalpost's radius; net: a goal's depth, for the drawing; mBall: the ball's mass, a disc's being 1; eBall,
// ePc: the bounce of a disc off the ball and off a disc; eWall: off a wall or a post; ballMu: the ball's friction as a
// share of a disc's; v0: the full flick's speed and mu: the pitch's drag, units a second and a second squared, at 100%.)
export const PS = { w: 100, h: 140, hz: 120, cap: 960, post: 1.4, net: 9, mBall: 0.55, eBall: 0.9, ePc: 0.8, eWall: 0.7, ballMu: 0.8, v0: 150, mu: 75, pmin: 5 };
// A move's moments in the view (ms): the flick's wind-up, a goal's celebration, the hold after.
export const PST = { pre: 240, goal: 1300, hold: 350 };
export const PS_DEF = { goals: 1, pieces: 5, friction: 100, power: 100, pieceR: 5.5, ballR: 3.5, goalW: 36, maxTurns: 12 };
const r2 = v => Math.round(v * 100) / 100 + 0;
export function psCfg(mini) {
  const t = Object.assign({}, PS_DEF, tune(mini)), num = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
  return { goals: Math.round(num(t.goals, 1, 1, 5)), pieces: Math.round(num(t.pieces, 5, 3, 5)), friction: num(t.friction, 100, 40, 250), power: num(t.power, 100, 50, 160), rp: num(t.pieceR, 5.5, 4, 7), rb: num(t.ballR, 3.5, 2.5, 5),
    gw: num(t.goalW, 36, 18, 50), maxTurns: Math.round(num(t.maxTurns, 12, 3, 40)), t };
}
// Sine and cosine by arithmetic alone (the same to the last bit on every engine): the angle brought within a quarter
// turn, then the series.
export const dsin = a0 => {
  const TAU = 6.283185307179586, PI = 3.141592653589793;
  let a = a0 - TAU * Math.floor((a0 + PI) / TAU);
  if (a > PI / 2) a = PI - a; else if (a < -PI / 2) a = -PI - a;
  const x = a * a;
  return a * (1 - x / 6 * (1 - x / 20 * (1 - x / 42 * (1 - x / 72 * (1 - x / 110 * (1 - x / 156 * (1 - x / 210)))))));
};
export const dcos = a => dsin(a + 1.5707963267948966);
const DEG10 = 0.0017453292519943296;
// The kick-off: X's discs (the keeper first), O's the same mirrored up the pitch, the ball on the centre spot. The
// keeper stands close on its line, on the way from the centre spot to every part of its goal, with a disc or two in
// front of it up the middle: at the settings' defaults no first flick can score (tests/games/psoccer.test.js tries a
// sample of every disc, angle and power; 1.7 million of them, every tenth of a degree, were tried when these places
// were chosen: a keeper alone, or with its backs wide, could be beaten by a full-power flick up the middle).
export const PS_FORM = {
  3: [[50, 7], [50, 28], [50, 50]],
  4: [[50, 7], [40, 22], [60, 22], [50, 48]],
  5: [[50, 7], [50, 28], [24, 24], [76, 24], [50, 50]],
};
export function psKickoff(n) {
  const f = PS_FORM[n] || PS_FORM[5];
  return { pcs: f.map(q => [q[0], q[1]]).concat(f.map(q => [q[0], PS.h - q[1]])), ball: [PS.w / 2, PS.h / 2] };
}
// Whether p's next flick finds the goals shut: their first in this square (`n`, never reset by a goal).
export const psShut = (mini, p) => !(mini.n && mini.n[p] > 0);
export const psSide = (c, i) => (i < c.pieces ? 'X' : 'O');
export const psIndex = (c, p, k) => (p === 'X' ? k : c.pieces + k);
// The settings with the goals as p's next flick finds them (`shut`: psRun's).
export const psCfgFor = (mini, p) => { const c = psCfg(mini); if (psShut(mini, p)) c.shut = true; return c; };
// One flick played out from the places `pcs` (every disc, X's first) and `ball`: disc `idx` leaves at angle `a`
// (tenths of a degree) and power `p`; `c.shut`: the goals are walls for the ball too. Returns the places after ({ pcs, ball }, to 1/100), `goal` (the side that
// scored, or null), `steps`, and with `rec`: `frames` (every second step: the places of every disc then the ball,
// flat) and `ev` (what was struck: [step, kind, speed, x, y], kind 'k' a disc on the ball, 'c' two discs, 'w' a wall,
// 'p' a post, 'g' the goal), for the view and the sounds.
export function psRun(c, pcs, ball, idx, a, p, rec) {
  const n = pcs.length, N = n + 1, dt = 1 / PS.hz, W = PS.w, H = PS.h, mid = W / 2, half = c.gw / 2;
  const x = new Array(N), y = new Array(N), vx = new Array(N).fill(0), vy = new Array(N).fill(0), r = new Array(N), im = new Array(N), dec = new Array(N);
  for (let i = 0; i < n; i++) { x[i] = pcs[i][0]; y[i] = pcs[i][1]; r[i] = c.rp; im[i] = 1; dec[i] = PS.mu * c.friction / 100 * dt; }
  x[n] = ball[0]; y[n] = ball[1]; r[n] = c.rb; im[n] = 1 / PS.mBall; dec[n] = PS.mu * PS.ballMu * c.friction / 100 * dt;
  const v = PS.v0 * c.power / 100 * Math.max(PS.pmin, Math.min(100, p)) / 100;
  vx[idx] = v * dcos(a * DEG10); vy[idx] = v * dsin(a * DEG10);
  const frames = rec ? [] : null, ev = rec ? [] : null;
  const note = (s, k, sp, ex, ey) => { if (ev && ev.length < 80 && (sp > 6 || k === 'g')) ev.push([s, k, Math.round(sp), r2(ex), r2(ey)]); };
  const snap = () => { const f = new Array(N * 2); for (let i = 0; i < N; i++) { f[2 * i] = r2(x[i]); f[2 * i + 1] = r2(y[i]); } frames.push(f); };
  const posts = [[mid - half, 0], [mid + half, 0], [mid - half, H], [mid + half, H]];
  let goal = null, steps = 0;
  if (rec) snap();
  for (let s = 1; s <= PS.cap; s++) {
    steps = s;
    let moving = false;
    for (let i = 0; i < N; i++) {
      if (vx[i] === 0 && vy[i] === 0) continue;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
      if (sp <= dec[i]) { vx[i] = 0; vy[i] = 0; } else { const k = (sp - dec[i]) / sp; vx[i] *= k; vy[i] *= k; moving = true; }
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = x[j] - x[i], dy = y[j] - y[i], rr = r[i] + r[j], d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), nx = d > 1e-9 ? dx / d : 1, ny = d > 1e-9 ? dy / d : 0, tot = im[i] + im[j], over = rr - d;
      x[i] -= nx * over * im[i] / tot; y[i] -= ny * over * im[i] / tot; x[j] += nx * over * im[j] / tot; y[j] += ny * over * im[j] / tot;
      const vn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;
      if (vn >= 0) continue;
      const e = j === n ? PS.eBall : PS.ePc, imp = -(1 + e) * vn / tot;
      vx[i] -= imp * im[i] * nx; vy[i] -= imp * im[i] * ny; vx[j] += imp * im[j] * nx; vy[j] += imp * im[j] * ny;
      moving = true; note(s, j === n ? 'k' : 'c', -vn, x[i] + nx * r[i], y[i] + ny * r[i]);
    }
    for (let i = 0; i < N; i++) {
      const ri = r[i];
      if (x[i] < ri) { x[i] = ri; if (vx[i] < 0) { note(s, 'w', -vx[i], 0, y[i]); vx[i] = -vx[i] * PS.eWall; } }
      else if (x[i] > W - ri) { x[i] = W - ri; if (vx[i] > 0) { note(s, 'w', vx[i], W, y[i]); vx[i] = -vx[i] * PS.eWall; } }
      const mouth = i === n && !c.shut && x[i] > mid - half && x[i] < mid + half;
      if (!mouth) {
        if (y[i] < ri) { y[i] = ri; if (vy[i] < 0) { note(s, 'w', -vy[i], x[i], 0); vy[i] = -vy[i] * PS.eWall; } }
        else if (y[i] > H - ri) { y[i] = H - ri; if (vy[i] > 0) { note(s, 'w', vy[i], x[i], H); vy[i] = -vy[i] * PS.eWall; } }
      }
    }
    if (y[n] < 0 || y[n] > H) {                                       // the ball in a goal's mouth: held between its sides
      if (x[n] < mid - half + 0.01) { x[n] = mid - half + 0.01; if (vx[n] < 0) vx[n] = -vx[n] * PS.eWall; } else if (x[n] > mid + half - 0.01) { x[n] = mid + half - 0.01; if (vx[n] > 0) vx[n] = -vx[n] * PS.eWall; }
    }
    for (const q of posts) {                                         // the ball off a goalpost
      const dx = x[n] - q[0], dy = y[n] - q[1], rr = c.rb + PS.post, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), nx = d > 1e-9 ? dx / d : 0, ny = d > 1e-9 ? dy / d : (q[1] === 0 ? 1 : -1);
      x[n] = q[0] + nx * rr; y[n] = q[1] + ny * rr;
      const vn = vx[n] * nx + vy[n] * ny;
      if (vn < 0) { vx[n] -= (1 + PS.eWall) * vn * nx; vy[n] -= (1 + PS.eWall) * vn * ny; note(s, 'p', -vn, q[0], q[1]); }
    }
    if (y[n] < -c.rb || y[n] > H + c.rb) { goal = y[n] < 0 ? 'O' : 'X'; note(s, 'g', Math.sqrt(vx[n] * vx[n] + vy[n] * vy[n]), x[n], y[n]); if (rec) snap(); break; }
    if (rec && s % 2 === 0) snap();
    if (!moving) break;
  }
  if (rec && !goal && steps % 2) snap();
  const out = { pcs: [], ball: [r2(x[n]), r2(y[n])], goal, steps };
  for (let i = 0; i < n; i++) out.pcs.push([r2(x[i]), r2(y[i])]);
  if (rec) { out.frames = frames; out.ev = ev; }
  return out;
}
export function create(type, rng) {
  const c = psCfg({ type, tune: tuneLive(type) }), k = psKickoff(c.pieces);
  return { type, v: 1, pcs: k.pcs, ball: k.ball, goals: { X: 0, O: 0 }, n: { X: 0, O: 0 }, ko: { X: 0, O: 0 }, last: null };
}
export const psOk = (m, c) => !!m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length === 3 && Number.isInteger(m.k) && Number.isInteger(m.a) && Number.isInteger(m.p)
  && m.k >= 0 && m.k < c.pieces && m.a >= 0 && m.a < 3600 && m.p >= 1 && m.p <= 100;
export function apply(mini, p, m, rng, idx) {
  const c = psCfgFor(mini, p);
  if (!psOk(m, c) || mini.pcs.length !== 2 * c.pieces) return { ok: false, reason: 'bad' };
  const q = other(p), was = { pcs: mini.pcs.map(v => v.slice()), ball: mini.ball.slice() }, from = { X: mini.goals.X, O: mini.goals.O };
  const r = psRun(c, mini.pcs, mini.ball, psIndex(c, p, m.k), m.a, m.p, false);
  mini.pcs = r.pcs; mini.ball = r.ball; mini.n[p]++; mini.ko[p]++;
  mini.last = { by: p, k: m.k, a: m.a, p: m.p, was, goal: r.goal, from, steps: r.steps };
  if (c.shut) mini.last.shut = true;
  if (r.goal) {
    mini.goals[r.goal]++;
    if (mini.goals[r.goal] >= c.goals) return r.goal === p ? { ok: true, outcome: 'win', note: 'goal' } : { ok: true, outcome: 'win', winner: q, note: 'gift' };
    const k = psKickoff(c.pieces); mini.pcs = k.pcs; mini.ball = k.ball; mini.ko = { X: 0, O: 0 };
    return { ok: true, outcome: 'continue', note: r.goal === p ? 'goal' : 'own' };
  }
  if (mini.ko.X >= c.maxTurns && mini.ko.O >= c.maxTurns) {          // no goal from this kick-off in time: the side ahead takes it, level is a draw
    mini.last.out = true;
    if (mini.goals.X === mini.goals.O) return { ok: true, outcome: 'draw', note: 'tie' };
    return mini.goals[p] > mini.goals[q] ? { ok: true, outcome: 'win', note: 'ahead' } : { ok: true, outcome: 'win', winner: q, note: 'ahead' };
  }
  return { ok: true, outcome: 'continue', note: 'move' };
}
// The shot clock: the flicks still to come from this kick-off before the square ends (each side's own up to `maxTurns`;
// a side past its share counts nothing more), back to full after a goal, 0 once it has run out.
export function psShotsLeft(mini, c) {
  c = c || psCfg(mini); const ko = mini.ko || { X: 0, O: 0 };
  return Math.max(0, c.maxTurns - (ko.X || 0)) + Math.max(0, c.maxTurns - (ko.O || 0));
}
export function timeoutClose(mini, p) { return null; }          // (a move is one flick: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) {
  const c = psCfg(mini);
  return { k: Math.floor(rng() * c.pieces), a: Math.floor(rng() * 3600), p: 30 + Math.floor(rng() * 71) };
}
// The flash: the move, the places before it and the settings the motion needs (`cfg`), so the view and the sounds play
// it again from the flash alone (the square itself may be at a new kick-off by then, or dealt again after a draw).
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const c = psCfg(mini);
  flash.ps = Object.assign(JSON.parse(JSON.stringify(mini.last)), { to: { X: mini.goals.X, O: mini.goals.O }, cfg: { pieces: c.pieces, friction: c.friction, power: c.power, rp: c.rp, rb: c.rb, gw: c.gw } });
  if (mini.last.shut) flash.ps.cfg.shut = true;
}
// A flick, played (ms from the move): the wind-up, the roll (its steps in real time), then a goal's celebration.
export const psMs = s => PST.pre + s.steps / PS.hz * 1000;
export function flashMs(f, winLen, won) { return f.ps ? psMs(f.ps) + (f.ps.goal ? PST.goal : 0) + PST.hold + (won ? 300 : 0) : 0; }
