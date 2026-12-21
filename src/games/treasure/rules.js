// The server deals the shuffled board, answer and prize in one seeded draw. Only the
// board and attempts travel to the phones. No seed is kept, even in replays.
import { needRng, randInt, shuffle } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { PRIZES, prizeById } from './prizes.js';

export const treasureCfg = m => tune(m);
const other = p => p === 'X' ? 'O' : 'X';
const reactions = ['clunk', 'trombone', 'raspberry', 'bend'];
const pick = (list, rng) => list[randInt(rng, list.length)];
export function create(type, rng) {
  const c = tuneLive(type);
  const order = shuffle(Array.from({ length: c.keys }, (_, i) => i), needRng(rng));
  const next = c.first === 'random' && rng() < .5 ? 'O' : 'X';
  const answer = pick(order, rng), rare = rng() < .02;
  const prize = pick(PRIZES.filter(x => !!x.rare === rare && (c.pool === 'all' || !x.silly)), rng).id;
  return { type, v: 2, order, used: [], next, last: null, answer, prize };
}
export function secret(m) {
  return m.answer == null ? null : { answer: m.answer, prize: m.prize };
}
export function hide(m) { delete m.answer; delete m.prize; }
export function publicView(m) {
  const { type, order, used, next, last } = m;
  return { type, ...(m.v ? { v: m.v } : {}), order: order.slice(), used: used.slice(), next, last: last ? { ...last, t: { ...last.t } } : null };
}
// In a match, the board owns the turn. A chest must not reserve untouched
// squares for X or require the opponent to visit this chest between our turns.
// `next` still selects the first player and alternation in standalone Practice.
export const canMove = (m, p) => m.v >= 2 ? (p === 'X' || p === 'O') && m.next != null : m.next === p;
export function randomMove(m, p, rng) {
  if (!canMove(m, p)) return null;
  return pick(m.order.filter(k => !m.used.includes(k)), needRng(rng));
}
function timing(suspense, opened, auto, rare) {
  const insert = 600, result = insert + { short: 450, normal: 1000, long: 1700 }[suspense];
  const open = result + (auto != null ? 1800 : 0);
  return { insert, result, open, end: open + (opened ? 2600 : 1100) + (rare ? 1000 : 0) };
}
export function apply(m, p, key, rng) {
  if (!canMove(m, p) || m.answer == null || !Number.isInteger(key) || !m.order.includes(key) || m.used.includes(key)) return { ok: false, reason: 'bad' };
  const c = treasureCfg(m), hit = key === m.answer;
  // Cycle through all four reactions in a random rotation. Even the last three
  // attempts look different. The rotation carries no information about the lock.
  const wrong = hit ? null : m.last?.wrong ? reactions[(reactions.indexOf(m.last.wrong) + 1) % reactions.length] : pick(reactions, needRng(rng));
  m.used.push(key);
  const oneLeft = !hit && m.used.length === m.order.length - 1;
  const auto = oneLeft && c.last === 'open' ? m.answer : null;
  const draw = oneLeft && auto == null, opened = hit || auto != null;
  const prize = opened ? m.prize : null, rare = !!prize && !!prizeById(prize).rare;
  m.last = { by: p, key, tryNo: m.used.length, wrong, prize, rare, auto, draw, t: timing(c.suspense, opened, auto, rare) };
  m.next = other(p);
  if (!opened && !draw) return { ok: true, outcome: 'continue', note: 'jam' };
  // The engine keeps a claimed square and a draw's outgoing board for replay.
  // Discard the private fields before either copy is made.
  m.next = null;
  hide(m);
  if (draw) return { ok: true, outcome: 'draw', note: 'tie', resetType: m.type };
  return { ok: true, outcome: 'win', winner: hit ? p : other(p), note: hit ? 'open' : 'last' };
}
export function moveFlash(move, p, range, bjFrom, mini, flash) { flash.treasure = mini.last; }
export function flashMs(f) { return f.treasure?.t.end || 0; }
