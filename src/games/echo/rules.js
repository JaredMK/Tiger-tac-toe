// Echo: the rules (pure: no page, no clock; the server runs the same code).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// Echo (December 2026, v 2: the bet): four pads. A turn is two moves. First the bet, { bet: n }: how many steps the
// player says they can repeat (minBet 4 to maxBet 15); a pattern of exactly that many steps is drawn then, with the
// move's rng (the server's online: nothing of it exists before the bet), and the turn is held to the square. Then the
// attempt: the pads tapped back in order (an array of pads; 'auto', a timeout, is a failed attempt). Right all the
// way: the bet's steps as points. A slip: nothing. First to `target` points takes the square; a player alone there
// always gets there. A square from before (levels, one shared pattern) is dealt again online (stale) and starts
// afresh on a phone (echoUp).
export const ECHO = { pads: 4, minBet: 4, maxBet: 15, target: 25, step: 450, flash: 300, gap: 500, tap: 360, bet: 500 };   // a step every 450 ms, its pad lit 300 ms of it (a repeat flashes twice)
const num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
export function echoCfg(t) {
  t = t || {};
  const lo = Math.max(2, Math.min(15, Math.round(num(t.minBet, ECHO.minBet)))), hi = Math.max(lo, Math.min(20, Math.round(num(t.maxBet, ECHO.maxBet))));
  return { lo, hi, target: Math.max(1, Math.round(num(t.target, ECHO.target))), step: num(t.step, ECHO.step) };
}
export const echoGoal = mini => echoCfg(tune(mini)).target;
export const echoPts = mini => (mini.v === 2 && mini.pts) || { X: 0, O: 0 };
export const echoBet = (mini, p) => (mini.v === 2 && mini.bet && mini.bet.by === p ? mini.bet : null);   // p's bet waiting for its attempt
export const stale = mini => mini.v !== 2;
function echoUp(mini) { if (mini.v === 2) return; delete mini.level; delete mini.base; delete mini.seqs; mini.v = 2; mini.pts = { X: 0, O: 0 }; mini.bet = null; mini.last = null; }
export function create(type, rng) {
  tuneLive(type);
  return { type, v: 2, pts: { X: 0, O: 0 }, bet: null, last: null };
}
export function apply(mini, p, m, rng, idx) {
  echoUp(mini);
  const c = echoCfg(tune(mini));
  if (mini.pts[p] >= c.target) return { ok: false, reason: 'done' };
  const b = echoBet(mini, p);
  if (!b) {                                                        // the bet: the pattern drawn now
    if (!m || typeof m !== 'object' || Array.isArray(m) || !Number.isInteger(m.bet) || m.bet < c.lo || m.bet > c.hi) return { ok: false, reason: 'bad' };
    rng = needRng(rng);
    mini.bet = { by: p, n: m.bet, seq: Array.from({ length: m.bet }, () => randInt(rng, ECHO.pads)) };
    mini.last = { by: p, bet: m.bet };
    return { ok: true, outcome: 'continue', note: 'bet', again: true };
  }
  const seq = b.seq;
  let taps;
  if (m === 'auto') taps = [];
  else if (Array.isArray(m) && m.length <= seq.length && m.every(k => Number.isInteger(k) && k >= 0 && k < ECHO.pads)) taps = m.slice();
  else return { ok: false, reason: 'bad' };
  let failAt = -1;
  for (let k = 0; k < seq.length; k++) if (taps[k] !== seq[k]) { failAt = k; break; }
  const pass = failAt < 0, from = mini.pts[p];
  if (pass) mini.pts[p] += seq.length;
  mini.bet = null;
  mini.last = { by: p, taps, pass, failAt, len: seq.length, seq: seq.slice(), from, to: mini.pts[p] };
  if (mini.pts[p] >= c.target) return { ok: true, outcome: 'win', note: 'pass' };
  return { ok: true, outcome: 'continue', note: pass ? 'pass' : 'fail' };
}
export function timeoutClose(mini, p) { return echoBet(mini, p) ? 'auto' : null; }   // a bet made and the time gone: a failed attempt; nothing bet: nothing played
export function publicView(mini) {
  const pts = echoPts(mini), b = mini.v === 2 ? mini.bet : null;
  return { type: 'echo', v: 2, pts: { X: pts.X, O: pts.O }, bet: b ? { by: b.by, n: b.n, seq: b.seq.slice() } : null, tune: mini.tune };
}
export function randomMove(mini, p, rng, from, empties) {
  return echoBet(mini, p) ? 'auto' : { bet: echoCfg(tune(mini)).lo };   // (a failed attempt, or the smallest bet)
}
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last, st = tune(mini).step;
  if (l.bet) { flash.echo = { bet: l.bet }; return; }
  flash.echo = { len: l.len, pass: l.pass, failAt: l.failAt, taps: l.taps.slice(), seq: (l.seq || []).slice(), from: l.from, to: l.to, goal: echoGoal(mini) };
  if (st && st !== ECHO.step) flash.echo.step = st;                // (the admin's settings: the pattern's pace, for the replay)
}
export function flashMs(f, winLen, won) {
  if (f.echo && f.echo.bet) return ECHO.bet;
  return (f.echo && !f.timeout ? echoAim(f.echo).end : 0) + ECHO.result + (won ? 600 : 0);   // (the phone that tapped skips the replay: it has just played it)
}
ECHO.result = 800;   // the result's own animation: a pattern repeated lights the pads in a rising run, a slip shakes the wrong pad and shows the right one (view.js ECHO_FX)
// Echo: someone else's attempt, as their screen showed it: the pattern step by step, a beat, then their taps
// one by one (up to the slip); then the result. ms from the move: tap(k) when tap k lands, end when the result shows.
export function echoAim(e) {
  const S = e.step || ECHO.step, n = (e.seq || []).length, t0 = n * S + ECHO.gap, k = (e.taps || []).length;
  return { play: n * S, t0, tap: i => t0 + i * ECHO.tap, end: k ? t0 + (k - 1) * ECHO.tap + ECHO.gap : n ? n * S : 0 };
}
