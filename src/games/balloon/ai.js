// Balloon Launch: the computer's play.
// Hard plays the race exactly (W: the chance the side on the move wins from its points, the other's and the air in its
// balloon, by value iteration over every state): it pumps while pumping wins more often than letting go. Normal lets
// go at a fixed number of pumps (`aiGo`, 4: about the most points a turn), Easy sooner (`aiGoEasy`, 3; it never chases
// a lead); both let go what wins, and Normal goes for it all when the other side would win with its next turn.
import { other } from '../../core/util.js';
import { balloonCfg, balloonPop, balloonPts } from './rules.js';

const keyOf = c => [c.target, c.safe, c.pop0, c.step, c.cap, c.max, c.every].join(':');
const pop = (c, k) => balloonPop(c, k) / 100;
// What a turn that lets go at g pumps (or sooner, when less is needed: r points) ends with: [[points, chance]], 0 a burst.
function turnDist(c, g, r) {
  const out = []; let alive = 1, n = 0;
  for (;;) {
    if (n && (n >= g || n >= c.max || balloonPts(c, n) >= r)) { out.push([balloonPts(c, n), alive]); break; }
    const q = pop(c, n + 1); alive *= 1 - q; n++;
    if (alive <= 0) break;
  }
  out.push([0, 1 - alive]);
  return out;
}
// The turns it takes to score r more points, letting go at g pumps each turn.
const TURNS = new Map();
export function balloonTurns(c, r, g) {
  const key = keyOf(c) + ':' + g; let t = TURNS.get(key);
  if (!t) TURNS.set(key, t = [0]);
  for (let x = t.length; x <= r; x++) {
    let sum = 1, stay = 0;
    for (const [v, pr] of turnDist(c, g, x)) { if (v === 0) stay += pr; else sum += pr * t[Math.max(0, x - v)]; }
    t[x] = stay >= 1 ? 99 : sum / (1 - stay);
  }
  return t[Math.max(0, r)];
}
// The exact race: W[i][j][n] the chance the side on the move wins (its points i, the other's j, n pumps in its balloon).
const SOLVED = new Map();
export const BALLOON_SOLVE_MAX = 60;
export function balloonSolve(c) {
  const key = keyOf(c);
  if (SOLVED.has(key)) return SOLVED.get(key);
  const T = c.target, R = c.max + 1, W = new Float64Array(T * T * R).fill(0.5), at = (i, j, n) => (i * T + j) * R + n;
  const goV = (i, j, n) => (n ? (i + balloonPts(c, n) >= T ? 1 : 1 - W[at(j, i + balloonPts(c, n), 0)]) : -1);
  const pumpV = (i, j, n) => { if (n >= c.max || (n && i + balloonPts(c, n) >= T)) return -1; const q = pop(c, n + 1); return q * (1 - W[at(j, i, 0)]) + (1 - q) * W[at(i, j, n + 1)]; };
  for (let it = 0; it < 400; it++) {
    let d = 0;
    for (let i = T - 1; i >= 0; i--) for (let j = T - 1; j >= 0; j--) for (let n = R - 1; n >= 0; n--) {
      const v = Math.max(goV(i, j, n), pumpV(i, j, n)), a = at(i, j, n);
      d = Math.max(d, Math.abs(v - W[a])); W[a] = v;
    }
    if (d < 1e-7) break;
  }
  const out = { W, at, pumpBetter: (i, j, n) => pumpV(i, j, n) > goV(i, j, n) };
  SOLVED.set(key, out); return out;
}
// The turns a side still needs (the let-go-at rule's average; mid-turn, the air it holds counted in part).
export function needs(pm, p) {
  const c = balloonCfg(pm), r = c.target - pm.bank[p], t = pm.turn && pm.turn.by === p ? pm.turn : null;
  if (r <= 0) return 0;
  const held = t ? balloonPts(c, t.n) : 0;
  if (held >= r) return 0.5;                                       // only Let go is left
  return balloonTurns(c, Math.max(1, r - Math.round(held * 0.8)), c.aiGo);
}
// The chance this turn reaches the points still needed (from the air it holds now).
function reach(c, n, r) {
  let alive = 1;
  for (let k = n; k < c.max && balloonPts(c, k) < r; k++) alive *= 1 - pop(c, k + 1);
  return balloonPts(c, c.max) < r && alive > 0 && balloonPts(c, Math.max(n, c.max)) < r ? 0 : alive;
}
export function best(pm, me, rng, style, ctx) {
  const c = balloonCfg(pm), level = (ctx && ctx.level) || 'normal', t = pm.turn && pm.turn.by === me ? pm.turn : null;
  const n = t ? t.n : 0, mine = pm.bank[me], theirs = pm.bank[other(me)], r = c.target - mine, held = balloonPts(c, n);
  const q = reach(c, n, r);
  if (!n) return { move: 'pump', q };
  if (held >= r || n >= c.max) return { move: 'go', q: held >= r ? 1 : 0 };
  if (level === 'hard' && c.target <= BALLOON_SOLVE_MAX) return { move: balloonSolve(c).pumpBetter(mine, theirs, n) ? 'pump' : 'go', q };
  let g = level === 'easy' ? c.aiGoEasy : c.aiGo;
  if (level !== 'easy' && c.target - theirs <= balloonPts(c, Math.max(1, c.aiGo - 1))) g = c.max;   // the other side wins with its next fair turn: go for it all
  return { move: n >= g ? 'go' : 'pump', q };
}
