// Hibachi Chef: the rules (pure: no page, no clock; the server runs the same code).
// One shared row of `diners` diners, all standing. A move is one throw at a standing diner (its index). On every throw
// one standing diner, drawn at random with the move's rng (the server's online; drawn afresh each throw, so nothing is
// hidden and nothing is known before the throw lands), opens their mouth: the target, and they catch it: a point for the
// thrower, and that diner sits down for good (for both players: `seat[i]` names who fed them). Anyone else: a miss (the
// food bounces off; `last.open` says who opened, for the view). Fewer diners standing, better odds: 1 in 5, then 1 in
// 4... First to `goal` catches takes the square. Should the diners run out first (only where the settings leave fewer
// than 2 x goal - 1 of them), more catches takes it and level is a draw (the square resets).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// The throw's moments, ms from the move (view.js and the stylesheet's [hibachi-chef] block mirror them): the chef's
// flick, the food in the air, its landing (the mouth opens as it lands); then a catch's chomp and the diner sitting
// down, or a miss's bounce off.
export const HBT = { flick: 140, fly: 560, sit: 520, bounce: 460, hold: 240, win: 400 };
export const hbLand = () => HBT.flick + HBT.fly;
export const hbCfg = mini => { const t = tune(mini); return { goal: Math.max(1, Math.min(5, Math.round(Number(t.goal)) || 3)) }; };
export const hbStanding = mini => mini.seat.map((s, i) => (s == null ? i : -1)).filter(i => i >= 0);
export function create(type, rng) {
  const n = Math.max(3, Math.min(7, Math.round(Number(tuneLive(type).diners)) || 5));
  return { type, v: 1, seat: Array(n).fill(null), score: { X: 0, O: 0 }, throws: 0, last: null };
}
export function apply(mini, p, m, rng, idx) {
  const up = hbStanding(mini);
  if (!Number.isInteger(m) || !up.includes(m)) return { ok: false, reason: 'bad' };
  const c = hbCfg(mini), o = p === 'X' ? 'O' : 'X', open = up[randInt(needRng(rng), up.length)], hit = open === m;
  const from = { X: mini.score.X, O: mini.score.O };
  if (hit) { mini.seat[m] = p; mini.score[p]++; }
  mini.throws++;
  mini.last = { by: p, at: m, open, hit, from, n: mini.throws };
  if (mini.score[p] >= c.goal) return { ok: true, outcome: 'win', note: 'won' };
  if (!hbStanding(mini).length) {                                // the diners ran out short of the goal: more catches, or a draw
    if (mini.score.X === mini.score.O) return { ok: true, outcome: 'draw', note: 'tie' };
    return mini.score[p] > mini.score[o] ? { ok: true, outcome: 'win', note: 'out' } : { ok: true, outcome: 'win', winner: o, note: 'out' };
  }
  return { ok: true, outcome: 'continue', note: hit ? 'catch' : 'miss' };
}
export function timeoutClose(mini, p) { return null; }          // (a throw is one tap: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const up = hbStanding(mini); return up.length ? from(up) : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.hb = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { const s = f.hb; return hbLand() + (s && s.hit ? HBT.sit : HBT.bounce) + HBT.hold + (won ? HBT.win : 0); }
