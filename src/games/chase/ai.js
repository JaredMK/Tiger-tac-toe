// Chase Around: the computer's play. Everything is on show but the next pair, so a position is the mover's distance and
// what each side has played, and Hard and Normal play the solved game: every position's chance of winning, worked out
// once for a square's settings (`solve`, a fraction of a second, kept) with both sides then playing their better card.
// Easy judges the two cards by what each leaves (`turns`: the turns a side still needs). Normal and Easy slip by their
// mistake rates (core/ai.js aiSlip).
import { CHASE_DRAW, TRAP, chaseCfg, chaseDeck, chaseDrawFrom, chaseDraws, chaseGap, chaseKeep, chaseMove, chaseNext, chasePairs, other } from './rules.js';

const shares = pairs => [0, 1, 2, 3, 4].map(k => pairs.reduce((s, q) => s + (q[0] === k || q[1] === k ? q[2] : 0), 0));
// About how many turns a side needs: the spaces at the best of each pair as its cards stand, or the Traps still to play
// at the rate they turn up.
function turns(c, pairs, share, gap, n) {
  const v = n.map((x, k) => chaseNext(c, x, k).v), run = pairs.reduce((s, [i, j, p]) => s + p * Math.max(v[i], v[j]), 0);
  const chase = Math.max(1, gap / Math.max(0.3, run));
  return c.trapWins && share[TRAP] ? Math.min(chase, Math.max(1, (3 - Math.min(2, n[TRAP])) / share[TRAP])) : chase;
}
// The solved game: a side's played counts as one number (`size` of them; a card worth the same every time needs none),
// `V[(gap * size + mine) * size + theirs]` the mover's chance of winning. A play only ever adds to a count, so the
// count pairs are taken from the fullest down; those that lead to each other (cards at their 3rd value) go round until
// they settle.
let solved = null;
export function solve(c) {
  const key = JSON.stringify(c); if (solved && solved.key === key) return solved;
  const N = c.n, pairs = chasePairs(c), wide = c.vals.map((v, k) => (v[0] === v[1] && v[1] === v[2] && !(k === TRAP && c.trapWins) ? 1 : 3)), pw = []; let size = 1;
  wide.forEach((w, k) => { pw[k] = size; size *= w; });
  const at = (s, k) => (wide[k] === 1 ? 0 : Math.floor(s / pw[k]) % 3), code = n => n.reduce((s, v, k) => s + (wide[k] === 1 ? 0 : Math.min(2, v) * pw[k]), 0);
  const nx = [], sum = [];
  for (let s = 0; s < size; s++) { nx.push([0, 1, 2, 3, 4].map(k => ({ ...chaseNext(c, at(s, k), k), s: wide[k] === 3 && at(s, k) < 2 ? s + pw[k] : s }))); sum.push([0, 1, 2, 3, 4].reduce((t, k) => t + at(s, k), 0)); }
  const V = new Float32Array(N * size * size).fill(0.5), q = [0, 0, 0, 0, 0];
  const play = (gap, a, b, k) => {
    const x = nx[a][k]; if (x.win || x.v >= gap) return 1;
    const g = N - (gap - x.v); return g <= 0 ? 0 : 1 - V[(g * size + b) * size + x.s];
  };
  const step = (a, b) => {
    let d = 0;
    for (let gap = 1; gap < N; gap++) {
      for (let k = 0; k < 5; k++) q[k] = play(gap, a, b, k);
      let v = 0; for (const [i, j, p] of pairs) v += p * Math.max(q[i], q[j]);
      const i = (gap * size + a) * size + b; d = Math.max(d, Math.abs(V[i] - v)); V[i] = v;
    }
    return d;
  };
  const by = [...Array(size).keys()].sort((x, y) => sum[y] - sum[x]), levels = [];
  for (let i = 0; i < size; i++) for (let j = i; j < size; j++) (levels[sum[by[i]] + sum[by[j]]] ||= []).push([by[i], by[j]]);
  for (let l = levels.length - 1; l >= 0; l--) for (const [a, b] of levels[l] || []) for (let r = 0; r < 80; r++) if (Math.max(step(a, b), a === b ? 0 : step(b, a)) < 1e-4) break;
  return solved = { key, play: (gap, a, b, k) => play(gap, code(a), code(b), k) };
}
// The one deck (v 2): the solved game above knows the kinds' shares but not which cards are used up, so Hard and Normal
// look `LOOK` plays ahead with the deck as it really stands (the pairs it can turn up, a card gone once played, the
// shuffle) and judge what lies beyond by the solved game. The mover's chance of winning by playing card k:
const LOOK = 3, LOOK_PASS = 4;
function ahead(c, S, gap, a, b, deck, k, depth) {
  const x = chaseMove(c, gap, a[k], k); if (x.end) return x.end === 'backed' ? 0 : 1;
  if (depth <= 1) return S.play(gap, a, b, k);
  const a2 = a.slice(); a2[k]++;
  const from = chaseDrawFrom(c, deck.map((v, i) => (i === k ? Math.max(0, v - 1) : v))), g = c.n - gap + x.v, q = [];
  let v = 0;
  for (const [i, j, p] of from.pairs) {
    if (q[i] == null) q[i] = ahead(c, S, g, b, a2, from.deck, i, depth - 1);
    if (q[j] == null) q[j] = ahead(c, S, g, b, a2, from.deck, j, depth - 1);
    v += p * Math.max(q[i], q[j]);
  }
  return 1 - v;
}
// Pass the card (v 3): the card not played goes to the other player, who draws one to go with it. The mover's chance of
// winning by playing k and handing j on, `deck` the deck once both are out of it: the other player's better play of j
// or the card they draw, and so on `depth` plays deep, then the solved long view.
function aheadPass(c, S, gap, a, b, deck, k, j, depth) {
  const x = chaseMove(c, gap, a[k], k); if (x.end) return x.end === 'backed' ? 0 : 1;
  if (depth <= 1) return S.play(gap, a, b, k);
  const a2 = a.slice(); a2[k]++;
  const from = chaseDraws(c, deck, j), g = c.n - gap + x.v; let v = 0;
  for (const [i, p] of from.draws) {
    const d2 = from.deck.map((n, q) => (q === i ? Math.max(0, n - 1) : n));
    v += p * Math.max(aheadPass(c, S, g, b, a2, d2, j, i, depth - 1), aheadPass(c, S, g, b, a2, d2, i, j, depth - 1));
  }
  return 1 - v;
}
export function needs(pm, p) {
  const c = chaseCfg(pm), pairs = chaseDrawFrom(c, chaseDeck(pm, c)).pairs;
  return turns(c, pairs, shares(pairs), chaseGap(pm, p, c.n), pm.n[p]);
}
export function best(pm, me, rng, style, ctx) {
  const c = chaseCfg(pm), deck = chaseDeck(pm, c), pairs = chaseDrawFrom(c, deck).pairs, gap = chaseGap(pm, me, c.n), a = pm.n[me], b = pm.n[other(me)];
  const wins = k => { const x = chaseMove(c, gap, a[k], k); return x.end === 'trap' || x.end === 'catch'; };
  const keep = chaseKeep(pm, c);
  if (!pm.offer) return { move: CHASE_DRAW, q: keep != null ? (wins(keep) ? 1 : chaseDraws(c, deck, keep).draws.reduce((s, [i, p]) => s + (wins(i) ? p : 0), 0)) : pairs.reduce((s, [i, j, p]) => s + (wins(i) || wins(j) ? p : 0), 0) };   // q: the chance this turn takes the square
  let worth;
  if ((!ctx || ctx.level !== 'easy') && c.pass) {
    const S = solve(c), o = pm.offer, d2 = deck.slice(); for (const i of keep != null ? [o[1]] : o) d2[i] = Math.max(0, d2[i] - 1);
    worth = k => aheadPass(c, S, gap, a, b, d2, k, k === o[0] ? o[1] : o[0], LOOK_PASS);
  } else if (!ctx || ctx.level !== 'easy') { const S = solve(c); worth = k => ahead(c, S, gap, a, b, deck, k, LOOK); }
  else {
    const share = shares(pairs);
    worth = k => {
      const x = chaseMove(c, gap, a[k], k); if (x.end) return x.end === 'backed' ? -99 : 99;
      return turns(c, pairs, share, c.n - gap + x.v, b) - turns(c, pairs, share, gap - x.v, a.map((v, i) => v + (i === k ? 1 : 0)));
    };
  }
  const w = pm.offer.map(worth), move = w[0] === w[1] ? Math.floor(rng() * 2) : w[0] > w[1] ? 0 : 1;
  return { move, q: wins(pm.offer[move]) ? 1 : 0 };
}
// A slip (core/ai.js aiSlip): the other card, never one that backs into the other player, nor past a win on show.
export function worse(pm, me, rng, ctx) {
  if (!pm.offer) return CHASE_DRAW;
  const good = ctx && ctx.best === 1 ? 1 : 0, c = chaseCfg(pm), gap = chaseGap(pm, me, c.n), end = i => chaseMove(c, gap, pm.n[me][pm.offer[i]], pm.offer[i]).end;
  return end(good) || end(1 - good) === 'backed' ? good : 1 - good;
}
