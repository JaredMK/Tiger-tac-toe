// Hippo Gobble: the rules (pure: no page, no clock; the server runs the same code).
// `v: 3` (22 December 2026, Jared's ask: as in the board game, the player only picks WHEN): the hippo sits at the
// mover's side of the pond (the bottom bank, its head pointing in) and a tap, wherever it lands, makes it LUNGE
// straight ahead: its head shoots out `reach` units and its jaws snap shut on everything right in front of it, the
// whole lane `bite` across from the bank to as far as it reached (hippoLane); then it draws back, and it cannot lunge
// again until `cooldown` ms after the tap. There is no aim: neither the tap's place nor the hippo ever moves it.
// Each player has `balls` pieces of food of their own mark in the pond (X's red, O's yellow) and needs `goal` of them
// eaten to win (a setting of its own; 0, the default: all of them). A move is ONE round, played
// in real time on the mover's phone: the mover's food still to eat and food of the OTHER mark bounce about the whole
// pond. Food of the mover's own mark caught in a bite is eaten, for good (`mini.ate[p]`: the next round has that many
// fewer). Food of the other mark caught in a bite is a penalty and NEVER ends the round: for each one, `penalty` of
// the mover's eaten pieces are put back into the pond (the setting, 1; 0: none; nothing eaten: nothing to put back),
// and the piece itself is spat out and bounces on. The round ends after `secs` seconds (or the moment the
// piece that wins is eaten). First to have eaten `goal` of their own takes the square.
// `gift` (a setting, off): on, food of the other mark that is bitten is eaten and counts for the OTHER player
// (`mini.ate[other]`), and `penalty` applies as ever; it is gone from the pond. The bite that feeds the other player
// the last piece they need ends the round there (end 'gift') and hands them the square (`winner`, note 'gift').
// Boards: 'race' (the default: a pond each; the other mark's food in it is `hazards` pieces, the same number every
// round, for both) or 'shared' (one pond: the other mark's food is the very pieces the other player still has to
// eat). Equal turns (`even`, race only): a player who gets there having played a round more than the other
// does not take the square yet: the other player has one round to answer; getting there too is a draw (the square
// resets), else the square is the first's.
// A round is worked out here in fixed steps of whole-number arithmetic (HIP.hz a second), so the same inputs give the
// same round on every phone and the server: the phone sends its lunges (the log: [step, 0] for each one), with what it says came of it, and the server plays
// it through again and takes the result only when it is the same (hippoCheck; core/verify.js holds the round to the
// time the turn has lasted). A round's food comes from the square's public seed, the player and the number of their
// round. The food bounces off the pond's banks and passes over one another.
// A square dealt before (`v: 2`, a lunge aimed by the tap at a round bite at its far end; none, the hippo that swam to
// the finger, now Shark Snack, games/shark) is dealt again as the record is read (`stale`, core/records.js).
import { makeRng, needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { fingLog, fingUnlog } from '../shared/finger.js';

// W, H: the scene (units); floor: the pond ends here (the hippo's bank below it); px, py: the hippo's neck, the
// point its head shoots out from; rest: its mouth at rest, this far out from the neck; Q: whole-number parts of a
// unit; ball: a piece's radius; lip: how far past the mouth the
// jaws close; hold: steps they stay shut on a bite; back: steps the head takes to draw back; end: a live round's last
// moment on show, ms, by how it ended; rep: someone else's round replays this many times faster, and no longer than replayMax ms; pre: the beat
// before it; slackSteps: steps past the time a round may claim.
export const HIP = { hz: 60, W: 100, H: 110, floor: 95, px: 50, py: 107, rest: 15, Q: 100, ball: 3.2, lip: 5, hold: 5, back: 9, rep: 2, replayMax: 9000, pre: 300, end: { won: 900, gift: 900, time: 500, stop: 300 }, slackSteps: 4 };
export const HIP_ENDS = ['won', 'gift', 'time', 'stop'];
const other = p => (p === 'X' ? 'O' : 'X');
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
export function hippoCfg(mini) {
  const t = tune(mini), boards = t.boards === 'shared' ? 'shared' : 'race';
  const hand = s => ({ react: Math.max(1, Math.round(num(t['aiReact' + s], 260) * HIP.hz / 1000)), err: Math.max(0, num(t['aiErr' + s], 90)) * HIP.hz / 1000, care: Math.max(0, Math.min(100, num(t['aiCare' + s], 75))) / 100 });
  const reach = Math.max(25, Math.min(90, num(t.reach, 52))), balls = Math.max(1, Math.round(num(t.balls, 12))), want = Math.round(num(t.goal, 0));
  return { balls, goal: want > 0 ? Math.min(want, balls) : balls,   // goal: the pieces that win (0, or more than there are: all of them)
    hazards: Math.max(0, Math.round(num(t.hazards, 6))), speed: Math.max(4, num(t.speed, 24)), reach, bite: Math.max(6, num(t.bite, 24)),
    lunge: Math.max(30, num(t.lunge, 130)), cooldown: Math.max(200, num(t.cooldown, 600)), secs: Math.max(3, num(t.secs, 8)),
    penalty: Math.max(0, Math.min(3, Math.round(num(t.penalty, 1)))), gift: t.gift === 'on', boards, even: t.even === 'on' && boards === 'race', ai: { easy: hand('Easy'), normal: hand(''), hard: hand('Hard') } };
}
export const hippoMaxSteps = c => Math.round(c.secs * HIP.hz);
export function create(type, rng) { return { type, v: 3, seed: Math.floor(needRng(rng)() * 1e9), ate: { X: 0, O: 0 }, n: { X: 0, O: 0 }, final: null, last: null }; }
export const stale = mini => mini.v !== 3;                         // (a square from before the straight lunge: dealt again, core/records.js)
// How many of the other mark are in p's pond.
export const hippoHazards = (mini, p, c) => { const cc = c || hippoCfg(mini); return cc.boards === 'shared' ? Math.max(0, cc.balls - mini.ate[other(p)]) : cc.hazards; };

// ---- a round ----
// What a lunge takes: everything whose middle is in the lane right in front of the hippo, in whole parts of a unit:
// { x0, x1 } its sides, y the far end, by the mouth's place at full stretch (the lane runs back to the bank).
export function hippoLane(c) {
  const Q = HIP.Q, half = Math.round((c.bite / 2 + HIP.ball / 2) * Q), by = Math.round((HIP.py - c.reach) * Q);
  return { x0: HIP.px * Q - half, x1: HIP.px * Q + half, y: by - HIP.lip * Q, by };
}
const DIRS = [[-0.6, -0.8], [0.6, -0.8], [-0.92, -0.39], [0.92, -0.39], [-0.28, -0.96], [0.28, -0.96]];   // the ways a piece put back leaves the mouth, in turn
// Its start: p's food still to eat (k 0) and the other mark's (k 1) at drawn places all over the pond, each with a
// drawn heading and a speed within a fifth of the setting. The hippo at rest, ready.
export function hippoStart(mini, p) {
  const c = hippoCfg(mini), Q = HIP.Q, r = makeRng(`hippo3:${mini.seed}:${p}:${mini.n[p]}`), rad = Math.round(HIP.ball * Q), W = HIP.W * Q, F = HIP.floor * Q;
  const left = Math.max(0, c.balls - mini.ate[p]), haz = hippoHazards(mini, p, c), balls = [];
  for (let i = 0; i < left + haz; i++) {
    const x = rad + Math.floor(r() * (W - 2 * rad)), y = rad + Math.floor(r() * (F - 2 * rad));
    let ux = 0, uy = 0, d = 0;
    for (let k = 0; k < 40; k++) { ux = r() * 2 - 1; uy = r() * 2 - 1; d = Math.sqrt(ux * ux + uy * uy); if (d >= 0.3 && d <= 1 && Math.abs(ux) > 0.12 * d && Math.abs(uy) > 0.12 * d) break; }
    if (!(d >= 0.3)) { ux = 0.6; uy = 0.8; d = 1; }
    const v = c.speed * Q / HIP.hz * (0.8 + 0.4 * r());
    balls.push({ x, y, vx: Math.round(ux / d * v) || 1, vy: Math.round(uy / d * v) || 1, k: i < left ? 0 : 1, on: true });
  }
  const out = Math.max(2, Math.round(c.lunge * HIP.hz / 1000));
  return { c, p, n: 0, max: hippoMaxSteps(c), balls, ate: mini.ate[p], from: mini.ate[p], theirs: mini.ate[other(p)], theirs0: mini.ate[other(p)], got: 0, spat: 0, bites: 0, lunges: 0, L: null, cool: 0, end: mini.ate[p] >= c.goal ? 'won' : null, ev: [],
    out, cd: Math.max(out + HIP.hold + HIP.back, Math.round(c.cooldown * HIP.hz / 1000)), lane: hippoLane(c), sv: Math.max(1, Math.round(c.speed * Q / HIP.hz)), rad, W, F };
}
export const hippoReady = sim => !sim.end && !sim.L && sim.cool <= 0;   // it may lunge now
// One step: `v` (0, or null for none) is a tap made at this step: a lunge, if the hippo is ready (else nothing). sim.ev:
// what happened this step ([kind, piece]: 'lunge', then at the snap 'eat', 'bite', 'give' (it counted for the other player), 'spit' or 'miss'), for the drawing
// and the sounds. sim.L: the lunge under way { n0: the step it began, hit: how many it caught }.
export function hippoStep(sim, v) {
  sim.ev = [];
  if (sim.end) return sim;
  if (v != null && hippoReady(sim)) { sim.L = { n0: sim.n, hit: 0 }; sim.cool = sim.cd; sim.lunges += 1; sim.ev.push(['lunge', -1]); }
  const lo = sim.rad, xh = sim.W - sim.rad, yh = sim.F - sim.rad;
  for (const b of sim.balls) {
    if (!b.on) continue;
    b.x += b.vx; b.y += b.vy;
    if (b.x < lo) { b.x = 2 * lo - b.x; b.vx = -b.vx; } else if (b.x > xh) { b.x = 2 * xh - b.x; b.vx = -b.vx; }
    if (b.y < lo) { b.y = 2 * lo - b.y; b.vy = -b.vy; } else if (b.y > yh) { b.y = 2 * yh - b.y; b.vy = -b.vy; }
  }
  sim.n += 1;
  if (sim.cool > 0) sim.cool -= 1;
  const L = sim.L;
  if (L && sim.n - L.n0 === sim.out) {                             // the jaws snap: its own first (eaten), then the other mark's (each a penalty)
    const Z = sim.lane, mx = HIP.px * HIP.Q, count = sim.balls.length, wrong = [];
    for (let i = 0; i < count; i++) {
      const b = sim.balls[i]; if (!b.on) continue;
      if (b.x < Z.x0 || b.x > Z.x1 || b.y < Z.y) continue;
      if (b.k === 0) { b.on = false; sim.ate += 1; sim.got += 1; L.hit += 1; sim.ev.push(['eat', i]); } else wrong.push(i);
    }
    for (const i of wrong) {
      const b = sim.balls[i]; sim.bites += 1; L.hit += 1; sim.ev.push(['bite', i]);
      if (sim.c.gift) { b.on = false; if (sim.theirs < sim.c.goal) { sim.theirs += 1; sim.ev.push(['give', i]); } }   // eaten, for the other player (they have all they need already: it counts for nobody)
      b.vy = -Math.abs(b.vy); b.y = Math.max(lo, Math.min(b.y, Z.by)); if (b.x < mx) b.vx = -Math.abs(b.vx); else b.vx = Math.abs(b.vx);   // spat out from the far end of the lunge: on up the pond, away from the mouth
      for (let j = 0; j < sim.c.penalty && sim.ate > 0; j++) {       // one of its own goes back into the pond, out of the mouth
        const d = DIRS[sim.spat % DIRS.length]; sim.ate -= 1; sim.spat += 1;
        sim.balls.push({ x: mx, y: Math.max(lo, Math.min(yh, Z.by)), vx: Math.round(d[0] * sim.sv) || 1, vy: Math.round(d[1] * sim.sv) || -1, k: 0, on: true });
        sim.ev.push(['spit', sim.balls.length - 1]);
      }
    }
    if (!L.hit) sim.ev.push(['miss', -1]);
    if (sim.ate >= sim.c.goal) sim.end = 'won'; else if (sim.theirs > sim.theirs0 && sim.theirs >= sim.c.goal) sim.end = 'gift';
  }
  if (L && sim.n - L.n0 >= sim.out + HIP.hold + HIP.back) sim.L = null;
  if (!sim.end && sim.n >= sim.max) sim.end = 'time';
  return sim;
}
// Where the mouth is, `t` steps (not whole) into a lunge: [x, y, k] in parts of a unit; k: 0 at rest to 1 at the bite.
export function hippoMouth(sim, t) {
  const Q = HIP.Q, L = sim.L, rx = HIP.px * Q, ry = (HIP.py - HIP.rest) * Q;
  if (!L || t == null) return [rx, ry, 0];
  const u = t <= sim.out ? Math.max(0, t / sim.out) : t <= sim.out + HIP.hold ? 1 : Math.max(0, 1 - (t - sim.out - HIP.hold) / HIP.back), k = t <= sim.out ? u * u * (3 - 2 * u) * 0.35 + u * 0.65 : u * u * (3 - 2 * u);
  return [rx, ry + (sim.lane.by - ry) * k, k];
}
export const hippoLog = fingLog;
export const hippoUnlog = (str, steps) => fingUnlog(str, steps, 0);
// A round played through from its inputs ([step, 0] pairs): the same steps the phone took.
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
export function hippoBefore(mini, b) { const m = JSON.parse(JSON.stringify(mini)); m.ate[b.by] = b.from; if (b.ob != null) m.ate[other(b.by)] = b.ob; m.n[b.by] = b.try; return m; }
export const hippoRaw = b => (!b ? 0 : Math.round(Number(b.steps || 0) * 1000 / HIP.hz));
export const hippoMs = b => Math.min(Math.round(hippoRaw(b) / HIP.rep), HIP.replayMax);
export function apply(mini, p, m, rng, idx) {
  const c = hippoCfg(mini), q = other(p), ch = hippoCheck(mini, p, m);
  if (ch.why) return { ok: false, reason: ch.why };
  const from = mini.ate[p], sim = ch.sim, answering = !!(mini.final && mini.final.by === q), unanswered = !!(mini.final && mini.final.by === p);
  mini.ate[p] = sim.ate; mini.ate[q] = sim.theirs;
  mini.last = { by: p, log: m.log, steps: sim.n, end: ch.end, from, to: sim.ate, ob: sim.theirs0, oa: sim.theirs, got: sim.got, spat: sim.spat, bites: sim.bites, lunges: sim.lunges, try: mini.n[p], of: c.goal };
  mini.n[p] += 1;
  const done = sim.ate >= c.goal;
  if (unanswered) return { ok: true, outcome: 'win', note: 'unanswered' };   // (the answer was never made: the square is the first's)
  if (answering) { mini.final = null; return done ? { ok: true, outcome: 'draw', note: 'tie' } : { ok: true, outcome: 'win', winner: q, note: 'held' }; }
  if (ch.end === 'gift') return { ok: true, outcome: 'win', winner: q, note: 'gift' };   // (it fed the other player the last piece they needed)
  if (done) {
    if (c.even && mini.n[p] > mini.n[q]) { mini.final = { by: p }; return { ok: true, outcome: 'continue', note: 'reached' }; }
    return { ok: true, outcome: 'win', note: 'won' };
  }
  return { ok: true, outcome: 'continue', note: sim.ate > from ? 'round' : 'none' };
}
export function timeoutClose(mini, p) { return null; }          // (a round under way when the turn's time runs out goes in from the phone as it stands; none sent: the turn passes)
export function publicView(mini) { const c = JSON.parse(JSON.stringify(mini)); if (c.last) delete c.last.log; return c; }   // (the inputs ride the move's entry, not the square)
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.hg = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { return (f.hg && !f.timeout ? HIP.pre + hippoMs(f.hg) + (HIP.end[f.hg.end] || 0) : 0) + 500 + (won ? 500 : 0); }

// ---------- the computer: a hand on the hippo ----------
// It stands in for a finger. While the hippo is ready it looks every `react` steps: it counts the food that will be
// right in front when the jaws snap, as it judges the moment (off by up to `err` steps: its timing), its own mark for
// and, when it NOTICES (`care`: the share of looks on which it does), the other mark against, and lunges when that is
// worth `HIP_AI.want` pieces, a little less for each look it has let go by (it does not wait for ever).
// With `gift` on a piece of the other mark weighs more (`give`), and one that could be the other player's last is never
// worth it (`last`).
export const HIP_AI = { want: 1.5, tire: 0.12, least: 0.6, bad: 1.2, give: 1.6, last: 20 };
const fold = (v, lo, hi) => { const span = hi - lo; let u = (v - lo) % (2 * span); if (u < 0) u += 2 * span; return lo + (u > span ? 2 * span - u : u); };   // a piece's place after bouncing between two banks
export function hippoHand(mini, level) { const c = hippoCfg(mini); return c.ai[level] || c.ai.normal; }
function look(sim, rng, hand, waited) {
  const lo = sim.rad, xh = sim.W - sim.rad, yh = sim.F - sim.rad, sees = rng() < hand.care, k = sim.out + (rng() + rng() - 1) * hand.err, Z = sim.lane;
  let sc = 0, wrong = 0;
  for (const b of sim.balls) {
    if (!b.on) continue;
    const x = fold(b.x + b.vx * k, lo, xh), y = fold(b.y + b.vy * k, lo, yh);
    if (x >= Z.x0 && x <= Z.x1 && y >= Z.y) { if (b.k === 0) sc += 1; else if (sees) wrong += 1; }
  }
  sc -= wrong * (!sim.c.gift ? HIP_AI.bad : sim.theirs + wrong >= sim.c.goal ? HIP_AI.last : HIP_AI.give);
  return sc >= Math.max(HIP_AI.least, HIP_AI.want - HIP_AI.tire * waited);
}
export function hippoAi(mini, p, rng, hand) {
  const sim = hippoStart(mini, p), pairs = [];
  let next = hand.react, waited = 0;
  while (!sim.end) {
    let d = null;
    if (hippoReady(sim) && sim.n >= next) {
      if (look(sim, rng, hand, waited)) { d = 0; pairs.push([sim.n, 0]); waited = 0; next = sim.n + sim.cd + hand.react; }
      else { waited += 1; next = sim.n + Math.max(1, Math.round(hand.react / 3)); }
    }
    hippoStep(sim, d);
  }
  return { move: { log: hippoLog(pairs), steps: sim.n, end: sim.end, got: sim.ate }, sim };
}
export function randomMove(mini, p, rng, from, empties) { return hippoAi(mini, p, needRng(rng), { react: 30, err: 12, care: 0.3 }).move; }
