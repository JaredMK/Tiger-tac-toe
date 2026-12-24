// Balloon Launch: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own height points. A turn is one balloon on the pump: Pump adds a breath of air and keeps the turn
// (`mini.turn` { by, n }, `again`), but every pump past the safe ones may burst it, the likelier the fuller it is (the
// move's rng: the server's online, drawn as the pump is made, so nothing is hidden); a burst ends the turn with
// nothing. Let go ends the turn: the balloon shoots up, deflating, and scores for how high it gets, which is its air
// alone (`balloonPts`: each pump lifts it further than the last). First to the target takes the square, so a player
// alone there always wins it. Once letting go would win, or the balloon holds all it can, only Let go is left.
import { needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';

const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
export function balloonCfg(mini) {
  const t = tune(mini);
  return {
    target: Math.max(1, num(t.target, 20)), safe: Math.max(0, num(t.safe, 1)), pop0: Math.max(0, num(t.pop0, 8)), step: Math.max(0, num(t.popStep, 8)),
    cap: Math.max(1, Math.min(100, num(t.popCap, 90))), max: Math.max(2, num(t.maxPumps, 10)), every: Math.max(1, num(t.every, 2)),
    aiGo: num(t.aiGo, 4), aiGoEasy: num(t.aiGoEasy, 3),
  };
}
// The chance (%) that pump number k of a balloon bursts it.
export function balloonPop(c, k) { return k <= c.safe ? 0 : Math.min(c.cap, c.pop0 + c.step * (k - c.safe - 1)); }
// What a balloon of n pumps scores let go: pump k lifts it 1 + floor((k - 1) / every) points (1, 1, 2, 2, 3, 3…).
export function balloonPts(c, n) { let s = 0; for (let k = 1; k <= n; k++) s += 1 + Math.floor((k - 1) / c.every); return s; }
// The most a balloon can score (the top of the view's ruler).
export const balloonTop = c => balloonPts(c, c.max);

export function create(type, rng) { return { type, bank: { X: 0, O: 0 }, turn: null, k: 0, last: null }; }   // turn: { by, n } while a balloon is on the pump; k: balloons so far (the next one's color)
export function apply(mini, p, m, rng, idx) {
  if (m !== 'pump' && m !== 'go') return { ok: false, reason: 'bad' };
  const c = balloonCfg(mini), t = mini.turn;
  if (t && t.by !== p) return { ok: false, reason: 'busy' };
  const n = t ? t.n : 0, k = mini.k || 0;
  if (m === 'go') {
    if (!n) return { ok: false, reason: 'empty' };
    const pts = balloonPts(c, n);
    mini.bank[p] += pts; mini.turn = null; mini.k = k + 1;
    mini.last = { by: p, kind: 'go', n, pts, k };
    return { ok: true, outcome: mini.bank[p] >= c.target ? 'win' : 'continue', note: 'go' };
  }
  if (n >= c.max) return { ok: false, reason: 'full' };
  if (n && mini.bank[p] + balloonPts(c, n) >= c.target) return { ok: false, reason: 'enough' };   // enough to win: only Let go is left
  const risk = balloonPop(c, n + 1);
  if (risk > 0 && needRng(rng)() * 100 < risk) {
    mini.turn = null; mini.k = k + 1;
    mini.last = { by: p, kind: 'pop', n: n + 1, pts: balloonPts(c, n), risk, k };
    return { ok: true, outcome: 'continue', note: 'pop' };
  }
  mini.turn = { by: p, n: n + 1 };
  mini.last = { by: p, kind: 'pump', n: n + 1, pts: balloonPts(c, n + 1), risk, k };
  return { ok: true, outcome: 'continue', note: 'pump', again: true };
}
// Out of time with air in the balloon: it is let go (no choice made for the player); none: nothing.
export function timeoutClose(mini, p) { return mini.turn && mini.turn.by === p && mini.turn.n ? 'go' : null; }
export function publicView(mini) {
  return { type: 'balloon', bank: { X: mini.bank.X, O: mini.bank.O }, turn: mini.turn ? Object.assign({}, mini.turn) : null, k: mini.k || 0, last: mini.last ? Object.assign({}, mini.last) : null };
}
export function randomMove(mini, p, rng, from, empties) {
  const c = balloonCfg(mini), t = mini.turn && mini.turn.by === p ? mini.turn : null, n = t ? t.n : 0;
  return n && (n >= c.max || mini.bank[p] + balloonPts(c, n) >= c.target || n >= c.aiGoEasy) ? 'go' : 'pump';
}
// A move's moments (ms from the move, Normal pace): a pump's stroke and the balloon's swell; a burst; a flight, longer
// the higher it goes (`balloonFly`), then its fall back as a limp scrap and the points counting on.
export const BAL = { down: 150, swell: 430, pump: 560, snap: 170, pop: 1250, off: 160, fly0: 700, flyPt: 55, flyMax: 1500, hang: 260, count: 500, hold: 350 };
export const balloonFly = pts => Math.min(BAL.flyMax, BAL.fly0 + BAL.flyPt * pts);
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last; flash.bl = { kind: l.kind, n: l.n, pts: l.pts, risk: l.risk || 0, k: l.k, bank: mini.bank[p] };
}
export function flashMs(f, winLen, won) {
  const s = f.bl || {};
  return f.note === 'go' ? BAL.off + balloonFly(s.pts || 0) + BAL.hang + BAL.count + BAL.hold : f.note === 'pop' ? BAL.down + BAL.snap + BAL.pop : BAL.pump;
}
