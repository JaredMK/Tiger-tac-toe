// Pool Soccer: the computer's play. It tries candidate flicks through the rules' own motion (psRun) and keeps the one
// that leaves it best off, then flicks it with an error of its level's size on the angle and the power (a normal
// spread: the error stands in for a player's eye and finger).
// The candidates (psCands): for each of its discs, the flick that strikes the ball so that it leaves towards a point of
// the other goal's mouth (the "ghost ball": the disc aimed at the place a disc would touch the ball from, straight
// behind it on that line), straight at the ball's middle, and, for Hard, towards the goal's reflection in each side
// wall (a ball off the wall); each at a few powers. A flick is worth (psWorth): a goal for it everything, an own goal
// the worst; else how far up the pitch the ball rests, a little for the ball near the middle of the pitch's width, and
// its own keeper's place in front of its goal.
// Easy: a handful of the candidates, a big error. Normal: all the plain ones. Hard: more powers and the wall shots,
// and for its best few it looks at the other side's best plain reply (psThreat: a reply that scores costs it dear),
// within the time it is given (ctx.until). Its own first flick, and the reply to it, are weighed with the goals shut
// where they will be (psCfgFor).
import { gaussOf } from '../../core/random.js';
import { other } from '../../core/util.js';
import { PS, psCfg, psCfgFor, psIndex, psRun } from './rules.js';

const left = until => (typeof until === 'function' ? until() : Infinity);
const RAD10 = 1800 / Math.PI;
const ang10 = (dx, dy) => { const a = Math.round(Math.atan2(dy, dx) * RAD10); return ((a % 3600) + 3600) % 3600; };
const up = (p, y) => (p === 'X' ? y : PS.h - y);                   // how far up the pitch for p (its own goal line 0)
// The candidate flicks of `me` from these places: [{ k, a, p }].
export function psCands(c, pcs, ball, me, powers, banks) {
  const out = [], gy = me === 'X' ? PS.h + c.rb : -c.rb, reach = c.gw / 2 - c.rb - 1, seen = new Set();
  const targets = [[PS.w / 2, gy], [PS.w / 2 - reach * 0.7, gy], [PS.w / 2 + reach * 0.7, gy]];
  if (banks) targets.push([-PS.w / 2, gy], [PS.w * 1.5, gy]);        // the goal seen in a side wall
  const add = (k, a) => { for (const p of powers) { const key = k * 1e6 + a * 100 + p; if (!seen.has(key)) { seen.add(key); out.push({ k, a, p }); } } };
  for (let k = 0; k < c.pieces; k++) {
    const q = pcs[psIndex(c, me, k)];
    for (const t of targets) {
      const dx = t[0] - ball[0], dy = t[1] - ball[1], d = Math.sqrt(dx * dx + dy * dy) || 1, gx = ball[0] - dx / d * (c.rp + c.rb), gyy = ball[1] - dy / d * (c.rp + c.rb);
      if ((gx - q[0]) * dx + (gyy - q[1]) * dy <= 0) continue;       // the disc is on the wrong side of the ball for that line
      add(k, ang10(gx - q[0], gyy - q[1]));
    }
    add(k, ang10(ball[0] - q[0], ball[1] - q[1]));
  }
  return out;
}
// What the places are worth to `me` once a flick has played out (r: psRun's result).
export function psWorth(c, r, me) {
  if (r.goal) return r.goal === me ? 100000 - r.steps : -100000;
  const b = r.ball, adv = up(me, b[1]), keep = r.pcs[psIndex(c, me, 0)];
  let v = adv - 0.12 * Math.abs(b[0] - PS.w / 2);
  v -= 0.25 * Math.max(0, Math.abs(keep[0] - PS.w / 2) - 4) + 0.15 * Math.max(0, up(me, keep[1]) - 14);   // the keeper at home
  if (adv < 30) v -= (30 - adv) * 0.8;                              // the ball near its own goal
  return v;
}
// The other side's best plain reply from these places: true where one of them scores.
export function psThreat(c, pcs, ball, me, until) {                // (c: the settings as the other side's flick finds them)
  if (c.shut) return false;
  const o = other(me);
  for (const m of psCands(c, pcs, ball, o, [100, 70], false)) {
    if (left(until) <= 0) return false;
    if (psRun(c, pcs, ball, psIndex(c, o, m.k), m.a, m.p, false).goal === o) return true;
  }
  return false;
}
export function needs(pm, p) {
  const c = psCfg(pm), adv = up(p, pm.ball[1]) / PS.h;
  return Math.max(1, (c.goals - pm.goals[p] - 1) * 4.5 + 5 - 2.5 * adv);
}
const LV = { easy: ['aiAngEasy', 'aiPowEasy'], normal: ['aiAng', 'aiPow'], hard: ['aiAngHard', 'aiPowHard'] };
export function best(pm, me, rng, style, ctx) {
  const c = psCfgFor(pm, me), co = psCfgFor(pm, other(me)), level = LV[(ctx && ctx.level)] ? ctx.level : 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const err = [Number(c.t[LV[level][0]]) || 0, Number(c.t[LV[level][1]]) || 0];
  let cands = psCands(c, pm.pcs, pm.ball, me, level === 'hard' ? [100, 85, 70, 55] : [100, 75, 50], level === 'hard');
  if (level === 'easy') { const few = []; for (let i = 0; i < 8 && cands.length; i++) few.push(cands.splice(Math.floor(rng() * cands.length), 1)[0]); cands = few; }
  if (!cands.length) cands = [{ k: 0, a: me === 'X' ? 900 : 2700, p: 60 }];
  const scored = [];
  for (const m of cands) {
    if (scored.length && left(until) <= 0) break;
    const r = psRun(c, pm.pcs, pm.ball, psIndex(c, me, m.k), m.a, m.p, false);
    scored.push({ m, r, v: psWorth(c, r, me) });
  }
  scored.sort((a, b) => b.v - a.v);
  let pick = scored[0];
  if (level === 'hard' && !pick.r.goal) {                           // its best few, each against the other side's best plain reply
    let bv = -Infinity;
    for (const s of scored.slice(0, 6)) {
      if (left(until) <= 0) break;
      const v = s.v - (psThreat(co, s.r.pcs, s.r.ball, me, until) ? 60 : 0);
      if (v > bv) { bv = v; pick = s; }
    }
  }
  const a = (((Math.round(pick.m.a + gaussOf(rng) * err[0] * 10)) % 3600) + 3600) % 3600, p = Math.max(10, Math.min(100, Math.round(pick.m.p + gaussOf(rng) * err[1])));
  const adv = up(me, pm.ball[1]) / PS.h;
  return { move: { k: pick.m.k, a, p }, q: Math.max(0.05, Math.min(0.5, 0.08 + 0.3 * adv)) };
}
