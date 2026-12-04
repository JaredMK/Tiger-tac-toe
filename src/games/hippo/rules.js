// Hippo Gobble: the rules (pure: no page, no clock; the server runs the same code).
// Each player has `balls` balls of their own colour to eat (X's red, O's yellow: here the players' colours are the
// balls'). A move is ONE round, played in real time on the mover's phone: a pond seen from above, the mover's balls
// still to eat bouncing about it with balls of the OTHER colour among them, and the mover's hippo, which swims
// towards the finger at its top speed. A ball of its own colour that it touches is eaten, for good (`mini.ate[p]`:
// the next round has that many fewer). A ball of the other colour is a wrong bite (the setting `penalty`): 'end' the
// round is over there (what was eaten stands); 'spit' the hippo coughs one of its own back into the pond and is
// stunned for a moment; 'stun' the stun alone. The round also ends after `secs` seconds. First to have eaten all of
// their own takes the square.
// Boards: 'race' (the default: a pond each; the other colour's balls in it are `hazards`, the same number every
// round, for both) or 'shared' (one pond: the other colour's balls are the very ones the other player still has to
// eat, so a player who is ahead leaves the other an emptier, easier pond). Equal turns (`even`, race only): a player
// who clears their pond having played a round more than the other does not take the square yet: the other player has
// one round to answer; clearing theirs too is a draw (the square resets), else the square is the first's.
// A round is worked out here in fixed steps of whole-number arithmetic (HIP.hz a second; one square root a step, the
// same to the last bit everywhere), so the same inputs give the same round on every phone and the server: the phone
// sends where its finger was, step by step (the log: [step, place] each time the place changed), with what it says
// came of it, and the server plays it through again and takes the result only when it is the same (hippoCheck;
// core/verify.js holds the round to the time the turn has lasted). A round's balls come from the square's public
// seed, the player and the number of their round. The balls bounce off the pond's banks and pass over one another.
import { makeRng, needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { fingLog, fingUnlog } from '../shared/finger.js';

// W, H: the pond (units); Q: whole-number parts of a unit; ball: a ball's radius; clear: no ball starts nearer the
// hippo than this; every: the finger's place goes into the log at most every this many steps; end: a live round's
// last moment on show, ms, by how it ended; rep: someone else's round replays this many times faster, and no longer
// than replayMax ms; pre: the beat before it; slackSteps: steps past the time a round may claim.
export const HIP = { hz: 60, W: 100, H: 110, Q: 100, ball: 3.2, clear: 34, every: 3, rep: 2, replayMax: 9000, pre: 300, end: { won: 900, bite: 800, time: 500, stop: 300 }, slackSteps: 4 };
export const HIP_ENDS = ['won', 'bite', 'time', 'stop'];
const other = p => (p === 'X' ? 'O' : 'X');
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
export function hippoCfg(mini) {
  const t = tune(mini), boards = t.boards === 'shared' ? 'shared' : 'race';
  const hand = s => ({ react: Math.max(2, Math.round(num(t['aiReact' + s], 200) * HIP.hz / 1000)), err: Math.max(0, num(t['aiErr' + s], 6)), care: Math.max(0, Math.min(100, num(t['aiCare' + s], 70))) / 100 });
  return { balls: Math.max(1, Math.round(num(t.balls, 12))), hazards: Math.max(0, Math.round(num(t.hazards, 6))), speed: Math.max(4, num(t.speed, 26)), hippo: Math.max(10, num(t.hippo, 60)), mouth: Math.max(2, num(t.mouth, 6)), secs: Math.max(3, num(t.secs, 30)),
    penalty: ['end', 'spit', 'stun'].includes(t.penalty) ? t.penalty : 'end', stun: Math.max(0, num(t.stun, 900)), boards, even: t.even === 'on' && boards === 'race', ai: { easy: hand('Easy'), normal: hand(''), hard: hand('Hard') } };
}
export const hippoMaxSteps = c => Math.round(c.secs * HIP.hz);
export function create(type, rng) { return { type, seed: Math.floor(needRng(rng)() * 1e9), ate: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }; }
// How many of the other colour are in p's pond.
export const hippoHazards = (mini, p, c) => { const cc = c || hippoCfg(mini); return cc.boards === 'shared' ? Math.max(0, cc.balls - mini.ate[other(p)]) : cc.hazards; };

// ---- a round ----
// Its start: the hippo in the pond's middle, p's balls still to eat (k 0) and the other colour's (k 1) at drawn
// places away from it, each with a drawn heading and a speed within a fifth of the setting.
export function hippoStart(mini, p) {
  const c = hippoCfg(mini), Q = HIP.Q, r = makeRng(`hippo:${mini.seed}:${p}:${mini.n[p]}`), rad = Math.round(HIP.ball * Q), W = HIP.W * Q, H = HIP.H * Q;
  const left = Math.max(0, c.balls - mini.ate[p]), haz = hippoHazards(mini, p, c), balls = [], hx = W / 2, hy = H / 2, clear = HIP.clear * Q;
  for (let i = 0; i < left + haz; i++) {
    let x = 0, y = 0;
    for (let k = 0; k < 40; k++) { x = rad + Math.floor(r() * (W - 2 * rad)); y = rad + Math.floor(r() * (H - 2 * rad)); if ((x - hx) * (x - hx) + (y - hy) * (y - hy) >= clear * clear) break; }
    let ux = 0, uy = 0, d = 0;
    for (let k = 0; k < 40; k++) { ux = r() * 2 - 1; uy = r() * 2 - 1; d = Math.sqrt(ux * ux + uy * uy); if (d >= 0.3 && d <= 1 && Math.abs(ux) > 0.12 * d && Math.abs(uy) > 0.12 * d) break; }
    if (!(d >= 0.3)) { ux = 0.6; uy = 0.8; d = 1; }
    const v = c.speed * Q / HIP.hz * (0.8 + 0.4 * r());
    balls.push({ x, y, vx: Math.round(ux / d * v) || 1, vy: Math.round(uy / d * v) || 1, k: i < left ? 0 : 1, on: true, safe: false });
  }
  return { c, p, n: 0, max: hippoMaxSteps(c), balls, hx, hy, tx: hx, ty: hy, px: hx, py: hy, ate: mini.ate[p], from: mini.ate[p], got: 0, spat: 0, bites: 0, stun: 0, end: left ? null : 'won', ev: [],
    hv: Math.max(1, Math.round(c.hippo * Q / HIP.hz)), R: Math.round((c.mouth + HIP.ball) * Q), rad, W, H, stunSteps: Math.round(c.stun * HIP.hz / 1000) };
}
export const hippoCell = (x, y) => Math.max(0, Math.min(HIP.H, Math.round(y))) * (HIP.W + 1) + Math.max(0, Math.min(HIP.W, Math.round(x)));   // a place in the pond (whole units) as the log's number
// One step: `cell` (a place, or null) is where the finger is from this step on. sim.ev: what happened this step
// ([kind, ball]: 'eat', 'bite', 'spit'), for the drawing and the sounds.
export function hippoStep(sim, cell) {
  sim.ev = [];
  if (sim.end) return sim;
  const Q = HIP.Q;
  if (cell != null) { sim.tx = (cell % (HIP.W + 1)) * Q; sim.ty = Math.min(HIP.H, Math.floor(cell / (HIP.W + 1))) * Q; }
  sim.px = sim.hx; sim.py = sim.hy;
  if (sim.stun > 0) sim.stun -= 1;
  else {
    const dx = sim.tx - sim.hx, dy = sim.ty - sim.hy, d2 = dx * dx + dy * dy, v = sim.hv;
    if (d2 <= v * v) { sim.hx = sim.tx; sim.hy = sim.ty; } else { const d = Math.sqrt(d2); sim.hx += Math.round(dx * v / d); sim.hy += Math.round(dy * v / d); }
  }
  const lo = sim.rad, xh = sim.W - sim.rad, yh = sim.H - sim.rad;
  for (const b of sim.balls) {
    if (!b.on) continue;
    b.x += b.vx; b.y += b.vy;
    if (b.x < lo) { b.x = 2 * lo - b.x; b.vx = -b.vx; } else if (b.x > xh) { b.x = 2 * xh - b.x; b.vx = -b.vx; }
    if (b.y < lo) { b.y = 2 * lo - b.y; b.vy = -b.vy; } else if (b.y > yh) { b.y = 2 * yh - b.y; b.vy = -b.vy; }
  }
  const R2 = sim.R * sim.R, count = sim.balls.length;
  for (let i = 0; i < count && !sim.end; i++) {
    const b = sim.balls[i]; if (!b.on) continue;
    const dx = b.x - sim.hx, dy = b.y - sim.hy, touch = dx * dx + dy * dy <= R2;
    if (!touch) { b.safe = false; continue; }
    if (b.safe || sim.stun > 0) continue;                        // (a ball it has just bitten or spat, still by its mouth; or the hippo stunned: nothing is eaten)
    if (b.k === 0) { b.on = false; sim.ate += 1; sim.got += 1; sim.ev.push(['eat', i]); if (sim.ate >= sim.c.balls) sim.end = 'won'; continue; }
    sim.bites += 1; sim.ev.push(['bite', i]); b.safe = true;
    if (sim.c.penalty === 'end') { sim.end = 'bite'; break; }
    sim.stun = sim.stunSteps;
    if (sim.c.penalty === 'spit' && sim.ate > 0) {               // one of its own comes back out, sent off across the other ball's way
      sim.ate -= 1; sim.spat += 1;
      sim.balls.push({ x: Math.max(lo, Math.min(xh, sim.hx)), y: Math.max(lo, Math.min(yh, sim.hy)), vx: -b.vy || 1, vy: b.vx || 1, k: 0, on: true, safe: true });
      sim.ev.push(['spit', sim.balls.length - 1]);
    }
  }
  sim.n += 1;
  if (!sim.end && sim.n >= sim.max) sim.end = 'time';
  return sim;
}
export const hippoLog = fingLog;
export const hippoUnlog = (str, steps) => fingUnlog(str, steps, (HIP.W + 1) * (HIP.H + 1) - 1);
// A round played through from its inputs ([step, place] pairs): the same steps the phone took.
export function hippoReplay(mini, p, log, steps) {
  const sim = hippoStart(mini, p);
  let k = 0;
  while (sim.n < steps && !sim.end) { let d = null; if (k < log.length && log[k][0] === sim.n) d = log[k++][1]; hippoStep(sim, d); }
  return sim;
}
// A round as sent, played through again: { why } (refused: 'bad', 'replay') or { why: null, sim, end }.
export function hippoCheck(mini, p, m) {
  if (!m || typeof m !== 'object') return { why: 'bad' };
  const steps = Number(m.steps), c = hippoCfg(mini);
  if (!Number.isInteger(steps) || steps < 0 || steps > hippoMaxSteps(c) + HIP.slackSteps || !HIP_ENDS.includes(m.end)) return { why: 'bad' };
  const log = hippoUnlog(m.log, steps);
  if (!log) return { why: 'bad' };
  const sim = hippoReplay(mini, p, log, steps), end = sim.end || 'stop';   // (not ended by its last step: the round was left there; what it ate stands)
  if (sim.n !== steps || m.end !== end || Number(m.got) !== sim.ate) return { why: 'replay' };
  return { why: null, sim, end };
}
// The square as it was before a round (for its replay).
export function hippoBefore(mini, b) { const m = JSON.parse(JSON.stringify(mini)); m.ate[b.by] = b.from; m.n[b.by] = b.try; return m; }
export const hippoRaw = b => (!b ? 0 : Math.round(Number(b.steps || 0) * 1000 / HIP.hz));
export const hippoMs = b => Math.min(Math.round(hippoRaw(b) / HIP.rep), HIP.replayMax);
export function apply(mini, p, m, rng, idx) {
  const c = hippoCfg(mini), q = other(p), ch = hippoCheck(mini, p, m);
  if (ch.why) return { ok: false, reason: ch.why };
  const from = mini.ate[p], sim = ch.sim, answering = !!(mini.final && mini.final.by === q), unanswered = !!(mini.final && mini.final.by === p);
  mini.ate[p] = sim.ate;
  mini.last = { by: p, log: m.log, steps: sim.n, end: ch.end, from, to: sim.ate, got: sim.got, spat: sim.spat, bites: sim.bites, try: mini.n[p], of: c.balls };
  mini.n[p] += 1;
  const done = sim.ate >= c.balls;
  if (unanswered) return { ok: true, outcome: 'win', note: 'unanswered' };   // (the answer was never made: the square is the first's)
  if (answering) { mini.final = null; return done ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: q, note: 'held' }; }
  if (done) {
    if (c.even && mini.n[p] > mini.n[q]) { mini.final = { by: p }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'won' };
  }
  return { ok: true, outcome: 'continue', note: ch.end === 'bite' ? 'bite' : sim.got > sim.spat ? 'round' : 'none' };
}
export function timeoutClose(mini, p) { return null; }          // (a round under way when the turn's time runs out goes in from the phone as it stands; none sent: the turn passes)
export function publicView(mini) { const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.log; return c; }   // (the inputs ride the move's entry, not the square)
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.hp = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { return (f.hp && !f.timeout ? HIP.pre + hippoMs(f.hp) + (HIP.end[f.hp.end] || 0) : 0) + 500 + (won ? 500 : 0); }

// ---------- the computer: a hand on the hippo ----------
// It stands in for a finger. Every `react` steps it looks again and puts its finger somewhere: on the own ball it can
// reach soonest (where that ball will be when it gets there, off by up to `err` units), or, when a ball of the other
// colour is about to reach its mouth and it NOTICES (`care`: the share of looks on which it does), away from that
// ball. A way that runs by a ball of the other colour is passed over for a clearer one, when it notices.
const fold = (v, lo, hi) => { const span = hi - lo; let u = (v - lo) % (2 * span); if (u < 0) u += 2 * span; return lo + (u > span ? 2 * span - u : u); };   // a ball's place after bouncing between two banks
export function hippoHand(mini, level) { const c = hippoCfg(mini); return c.ai[level] || c.ai.normal; }
function look(sim, rng, hand) {
  const Q = HIP.Q, lo = sim.rad, xh = sim.W - sim.rad, yh = sim.H - sim.rad, at = (b, k) => [fold(b.x + b.vx * k, lo, xh), fold(b.y + b.vy * k, lo, yh)];
  const sees = rng() < hand.care, danger = sim.R + 3 * Q, cell = (x, y) => hippoCell(x / Q, y / Q), clampX = x => Math.max(5 * Q, Math.min(sim.W - 5 * Q, x)), clampY = y => Math.max(5 * Q, Math.min(sim.H - 5 * Q, y));
  if (sees) {                                                     // a ball of the other colour closing on the mouth: away from where it will be
    let worst = null, wd = Infinity;
    for (const b of sim.balls) {
      if (!b.on || b.k !== 1 || b.safe) continue;
      for (const k of [0, 5, 10, 16]) { const [x, y] = at(b, k), d = Math.hypot(x - sim.hx, y - sim.hy); if (d < danger + k * 6 && d < wd) { wd = d; worst = [x, y, b]; } }
    }
    if (worst) {
      let ax = sim.hx - worst[0], ay = sim.hy - worst[1];
      if (Math.hypot(ax, ay) < 1) { ax = -worst[2].vy; ay = worst[2].vx; }
      const s = 24 * Q / (Math.hypot(ax, ay) || 1);
      let fx = clampX(sim.hx + ax * s), fy = clampY(sim.hy + ay * s);
      if (Math.hypot(fx - sim.hx, fy - sim.hy) < 8 * Q) { fx = clampX(sim.hx - ay * s); fy = clampY(sim.hy + ax * s); }   // (cornered: along the bank)
      return cell(fx, fy);
    }
  }
  let best = null, bs = Infinity;
  for (const b of sim.balls) {
    if (!b.on || b.k !== 0) continue;
    let k = Math.hypot(b.x - sim.hx, b.y - sim.hy) / sim.hv, x = b.x, y = b.y;
    for (let i = 0; i < 2; i++) { [x, y] = at(b, k); k = Math.hypot(x - sim.hx, y - sim.hy) / sim.hv; }   // where it will be when the hippo gets there
    let score = k;
    if (sees) for (const h of sim.balls) {                        // a ball of the other colour by the way there, or by the meal
      if (!h.on || h.k !== 1) continue;
      for (const f of [0.5, 1]) { const [zx, zy] = at(h, k * f), mx = sim.hx + (x - sim.hx) * f, my = sim.hy + (y - sim.hy) * f; if (Math.hypot(zx - mx, zy - my) < danger + 2 * Q) score += 50; }
    }
    if (score < bs) { bs = score; best = [x, y]; }
  }
  if (!best) return null;
  const e = hand.err * Q;
  return cell(best[0] + (rng() + rng() - 1) * e, best[1] + (rng() + rng() - 1) * e);
}
export function hippoAi(mini, p, rng, hand) {
  const sim = hippoStart(mini, p), pairs = [];
  let cell = null, next = 0;
  while (!sim.end) {
    let d = null;
    if (sim.n >= next) { const t = look(sim, rng, hand); next = sim.n + hand.react; if (t != null && t !== cell) { cell = t; d = t; pairs.push([sim.n, t]); } }
    hippoStep(sim, d);
  }
  return { move: { log: hippoLog(pairs), steps: sim.n, end: sim.end, got: sim.ate }, sim };
}
export function randomMove(mini, p, rng, from, empties) { return hippoAi(mini, p, needRng(rng), { react: 30, err: 14, care: 0.3 }).move; }
