// Only the revealed hands enter the choice. A duplicate sign is the same action,
// even if the opponent happens to have thrown it more than once.
import { randInt, shuffle } from '../../core/random.js';
import { RPS } from '../rps/rules.js';
import { judge, minusCfg, points, randomMove } from './rules.js';

export const lead = m => m.score.X === m.score.O ? '' : m.score.X > m.score.O ? 'X' : 'O';
export function needs(m, p) {
  return 2 * Math.max(1, minusCfg(m).goal - m.score[p]) + (m.phase === 'throw' ? 1 : 0);
}

// Maximize the worst expected point difference. With two rows or two columns,
// an optimum mixes at most two actions. Check each pure action and each crossing
// of two payoff lines. The only three-by-three case is full, symmetric RPS.
export function keepMix(mine, theirs, cfg) {
  const rows = [...new Set(mine)].map(a => mine.indexOf(a));
  const cols = [...new Set(theirs)].map(b => theirs.indexOf(b));
  if (rows.length === 3 && cols.length === 3) return [1 / 3, 1 / 3, 1 / 3];
  const a = rows.map(i => cols.map(j => {
    const d = judge(mine[i], theirs[j]);
    return d === 1 ? points(mine, theirs, i, cfg) : d === -1 ? -points(theirs, mine, j, cfg) : 0;
  }));
  let best = -Infinity, weights;
  function consider(i, j, p) {
    if (p < 0 || p > 1) return;
    const v = Math.min(...cols.map((_, k) => p * a[i][k] + (1 - p) * a[j][k]));
    if (v <= best) return;
    best = v;
    weights = mine.map(() => 0);
    weights[rows[i]] = p; weights[rows[j]] += 1 - p;
  }
  for (let i = 0; i < rows.length; i++) {
    consider(i, i, 1);
    for (let j = 0; j < i; j++) {
      for (let k = 0; k < cols.length; k++) for (let l = 0; l < k; l++) {
        const d = a[j][l] - a[j][k], span = d + a[i][k] - a[i][l];
        if (span) consider(i, j, d / span);
      }
    }
  }
  return weights;
}
export function chooseKeep(mine, theirs, c, hard, rng) {
  if (hard) {
    // Occasionally ignore the calculated mix and keep any available hand.
    // At zero, keep the original mix and its RNG sequence unchanged.
    const random = Math.min(100, Math.max(0, Number(c.hardRandom) || 0));
    if (random === 100 || random > 0 && rng() < random / 100) return randInt(rng, mine.length);
    const weights = keepMix(mine, theirs, c);
    let n = rng();
    for (let i = 0; i < weights.length; i++) if ((n -= weights[i]) < 0) return i;
    return weights.lastIndexOf(Math.max(...weights));
  }
  const all = mine.map((_, i) => i);
  const safe = all.filter(i => theirs.some(b => judge(mine[i], b) >= 0));
  const distinct = safe.filter(i => !theirs.includes(mine[i]));
  const pool = distinct.length && rng() < c.unique / 100 ? distinct : safe.length ? safe : all;
  return pool[randInt(rng, pool.length)];
}
export function best(m, me, rng, style, ctx) {
  const c = minusCfg(m), level = m.mode === 'computer' ? ctx?.level || 'normal' : c.skill === 'match' ? ctx?.level : c.skill;
  if (!m.hands) {
    const move = level === 'easy' ? randomMove(m, me, rng) : { hands: shuffle(RPS.kinds.slice(), rng).slice(0, c.hands) };
    return { move, q: 0 };
  }
  const mine = m.hands[me], theirs = m.hands[me === 'X' ? 'O' : 'X'];
  const i = level === 'easy' ? randInt(rng, mine.length) : chooseKeep(mine, theirs, c, level === 'hard', rng);
  const q = m.score[me] + points(mine, theirs, i, c) >= c.goal
    ? theirs.filter(b => judge(mine[i], b) > 0).length / theirs.length : 0;
  return { move: { keep: i }, q };
}
