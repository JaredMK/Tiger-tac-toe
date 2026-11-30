// History Line: the computer's play. It "remembers" each event's year a little wrong: its guess is the true year
// plus an error with its level's spread (`aiErr` years: Normal 45, Hard 15, Easy 110), the same guess every time it
// looks at that event (drawn from the square's seed, the event and its side, so it never gets a second opinion by
// waiting). It plays the event it is surest of: the one whose guessed year sits furthest inside its gap, measured
// against that spread; Easy plays any of its events.
import { gaussOf, makeRng } from '../../core/random.js';
import { tlCfg, tlPlace, tlYear } from './rules.js';

const guess = (pm, me, id, sd) => tlYear(id) + gaussOf(makeRng(`tl:${pm.seed}:${me}:${id}`)) * sd;
// How sure a guessed year is of its gap: its distance to the nearer neighbour, in spreads (an open end counts as far).
function margin(line, g, at, sd) {
  const lo = at > 0 ? g - tlYear(line[at - 1]) : Infinity, hi = at < line.length ? tlYear(line[at]) - g : Infinity;
  return Math.min(lo, hi) / Math.max(1, sd);
}
// About how often a placement is right at a level, for the board's reckoning (a line gets denser as it grows).
const rate = (pm, level) => { const sd = tlCfg(pm).ai[level] || 45; return Math.max(0.2, Math.min(0.95, 1 - sd * pm.line.length / 900)); };
export function needs(pm, p) { return Math.max(1, pm.hand[p].length / rate(pm, 'normal')); }
export function best(pm, me, rng, style, ctx) {
  const level = (ctx && ctx.level) || 'normal', sd = Number(tlCfg(pm).ai[level]) || 0, hand = pm.hand[me];
  if (!hand.length) return { move: null, q: 0 };
  const opts = hand.map(id => { const g = guess(pm, me, id, sd), at = tlPlace(pm.line, g); return { id, at, m: margin(pm.line, g, at, sd) }; });
  const pick = level === 'easy' ? opts[Math.floor(rng() * opts.length)] : opts.reduce((a, b) => (b.m > a.m ? b : a));
  return { move: { c: pick.id, at: pick.at }, q: hand.length === 1 ? rate(pm, level) : 0 };
}
