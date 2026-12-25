// Merge Tiles: the computer's play. Easy swipes any legal way (its level's mistake setting, 100%: core/ai.js aiSlip).
// Normal takes the swipe worth most now, less half of what the other player's best swipe would then be worth on
// average over the tile that may appear (shared board: wary of leaving a big merge); with a board each, plus half of
// its own best next swipe. Hard looks further: its swipe, the other player's best reply and its own swipe after, the
// average taken over every tile that may appear, within the time it is given (ctx.until).
import { movesPerTurn } from '../../core/tune.js';
import { MT_DIRS, mtBoard, mtLeft, mtSlide } from './rules.js';

const other = p => (p === 'X' ? 'O' : 'X');
const WIN = 1000;
export function needs(pm, p) { const n = movesPerTurn(pm), per = n > 1 ? 4 * n : pm.target / 4.5; if (pm.final) return 1; return Math.max(1, (pm.target - pm.score[p]) / Math.max(4, per)); }   // (a swipe is worth a little under a quarter of the default target: the sim's average)
// The boards a swipe may leave once its new tile is on: [cells, weight] (a 2 or a 4 on each empty cell; `thin`: 2s alone).
function spawns(cells, four, thin) {
  const out = [], empty = []; cells.forEach((v, k) => { if (!v) empty.push(k); });
  const vals = thin || !(four > 0) ? [[2, 1]] : four >= 1 ? [[4, 1]] : [[2, 1 - four], [4, four]];
  for (const k of empty) for (const [v, w] of vals) { const c = cells.slice(); c[k] = v; out.push([c, w / empty.length]); }
  return out;
}
// What the board is worth to the player about to swipe on it, `depth` swipes on. Shared: the swipes alternate (the
// next one's worth counts against); a board each: every swipe on it is this player's own (the next counts for, less).
// `left`: the swipes this player still has in the turn after this one (then the next swipe is theirs too).
function value(cells, pm, depth, need, oppNeed, race, until, left, per) {
  let top = -Infinity;
  for (const d of MT_DIRS) {
    const s = mtSlide(cells, pm.n, d); if (!s.moved) continue;
    let v = s.gain;
    const own = race || left > 0;
    if (s.gain >= need) v += WIN;
    else if (depth > 1 && !(until && until() <= 0)) {
      let e = 0;
      for (const [c, w] of spawns(s.cells, pm.four, true)) e += w * (own ? value(c, pm, depth - 1, need - s.gain, oppNeed, race, until, left - 1, per) : value(c, pm, depth - 1, oppNeed, need - s.gain, race, until, per - 1, per));
      v += race ? 0.7 * e : own ? e : -e;
    }
    if (v > top) top = v;
  }
  return top === -Infinity ? 0 : top;                              // (no swipe: the board is dealt afresh, worth nothing known)
}
export function best(pm, me, rng, style, ctx) {
  const b = mtBoard(pm, me), n = pm.n, race = !pm.bd.S, level = (ctx && ctx.level) || 'normal', until = ctx && typeof ctx.until === 'function' ? ctx.until : null;
  const need = pm.target - pm.score[me], oppNeed = pm.target - pm.score[other(me)], hard = level === 'hard', scored = [], per = movesPerTurn(pm), left = mtLeft(pm, me) - 1, own = race || left > 0;
  if (pm.final) {                                                // a board each, the target reached: the one swipe left is worth what it scores
    const g = MT_DIRS.map(d => [d, mtSlide(b.cells, n, d)]).filter(x => x[1].moved).sort((x, y) => y[1].gain - x[1].gain);
    return g.length ? { move: g[0][0], q: pm.final.by === me ? 1 : 0.2 } : { move: null, q: 0 };
  }
  for (const d of MT_DIRS) {
    const s = mtSlide(b.cells, n, d); if (!s.moved) continue;
    let v = s.gain;
    if (s.gain >= need) v += WIN;
    else if (!(hard && until && until() <= 0)) {                   // (out of time: the swipes left go by what they score now)
      let e = 0;
      for (const [c, w] of spawns(s.cells, pm.four, false)) e += w * (own ? value(c, pm, hard ? 2 : 1, need - s.gain, oppNeed, race, until, left - 1, per) : value(c, pm, hard ? 2 : 1, oppNeed, need - s.gain, race, until, per - 1, per));
      v += hard ? (race ? 0.7 * e : own ? e : -e) : own ? 0.5 * e : -0.5 * e;
    }
    scored.push([d, v]);
  }
  if (!scored.length) return { move: null, q: 0 };
  const top = Math.max(...scored.map(s => s[1])), tied = scored.filter(s => s[1] >= top - 1e-9).map(s => s[0]);
  return { move: tied[Math.floor(rng() * tied.length)], q: Math.max(0.05, Math.min(0.9, 1 / needs(pm, me))) };
}
