// Only the player-ready flags are public during each half-round. Never put the
// raw move or the taps behind it in a replay, even on the second commitment.
import { randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { RPS } from '../rps/rules.js';

export function minusCfg(m) {
  const v = tune(m);
  return { ...v, identical: v.identical !== 'off', bonus: v.bonus === 'on' };
}
const empty = () => ({ X: false, O: false });
const other = p => p === 'X' ? 'O' : 'X';
export function create(type) {
  return { type, score: { X: 0, O: 0 }, phase: 'throw', hands: null, pending: {}, ready: empty(),
    replay: false, last: null, revealed: null };
}
export const canMove = (m, p) => !m.ready[p];
export const privateMove = () => true;
export function secret(m) { return m.pending ? { pending: m.pending } : null; }
export function hide(m) { delete m.pending; }
export function publicView(m) {
  const copy = { ...m };
  hide(copy);
  return JSON.parse(JSON.stringify(copy));
}
export const judge = (a, b) => a === b ? 0 : RPS.beats[a] === b ? 1 : -1;
export function weak(hands, theirs, index) {
  const value = a => theirs.reduce((n, b) => n + judge(a, b), 0);
  const chosen = value(hands[index]);
  return hands.some(a => value(a) > chosen);
}
export function points(hands, theirs, i, c) {
  return c.bonus && weak(hands, theirs, i) ? 2 : 1;
}
function event(m, c, data) {
  const ms = data.kind === 'commit' ? 560 : c.speed;
  const t = { show: Math.round(ms * .26), pull: Math.round(ms * .16), hit: Math.round(ms * .53), end: ms };
  m.last = { ...data, t, ms };
  if (data.kind !== 'commit') m.revealed = m.last;
}

export function apply(m, p, move) {
  const c = minusCfg(m), phase = m.phase, o = other(p), bad = { ok: false, reason: 'bad' };
  if (!canMove(m, p) || !m.pending || !move || typeof move !== 'object' || Object.keys(move).length !== 1) return bad;
  if (phase === 'throw') {
    const h = move.hands;
    if (!Array.isArray(h) || h.length !== c.hands || ![...h].every(a => RPS.kinds.includes(a)) ||
        (!c.identical && new Set(h).size !== h.length)) return bad;
    m.pending[p] = h.slice();
  } else {
    if (!Number.isInteger(move.keep) || move.keep < 0 || move.keep >= c.hands) return bad;
    m.pending[p] = move.keep;
  }
  if (!m.ready[o]) {
    m.ready[p] = true;
    event(m, c, { kind: 'commit', by: p, phase });
    return { ok: true, outcome: 'continue', note: 'commit' };
  }
  const picks = m.pending;
  m.pending = {}; m.ready = empty();
  if (phase === 'throw') {
    m.phase = 'keep'; m.hands = picks;
    event(m, c, { kind: 'reveal', by: p, phase, hands: m.hands });
    return { ok: true, outcome: 'continue', note: 'reveal' };
  }
  const hands = m.hands, d = judge(hands.X[picks.X], hands.O[picks.O]);
  const winner = d > 0 ? 'X' : d < 0 ? 'O' : null;
  const gain = winner ? points(hands[winner], hands[other(winner)], picks[winner], c) : 0;
  if (winner) m.score[winner] = Math.min(c.goal, m.score[winner] + gain);
  // A replay never strands a square on an unbreakable tie. After one rematch
  // (or immediately if every sign is the same), start a fresh throw.
  m.replay = !winner && c.tie === 'replay' && !m.replay && new Set([...hands.X, ...hands.O]).size > 1;
  if (!m.replay) { m.phase = 'throw'; m.hands = null; }
  event(m, c, { kind: 'showdown', by: p, phase, hands, keep: picks, winner, points: gain, replay: m.replay });
  return winner && m.score[winner] >= c.goal ? { ok: true, outcome: 'win', winner, note: 'won' }
    : { ok: true, outcome: 'continue', note: winner ? 'point' : 'tie' };
}
export function randomMove(m, p, rng) {
  if (!canMove(m, p)) return null;
  const c = minusCfg(m);
  if (m.phase === 'keep') return { keep: randInt(rng, c.hands) };
  const pool = RPS.kinds.slice(), hands = [];
  while (hands.length < c.hands) {
    const i = randInt(rng, pool.length);
    hands.push(pool[i]);
    if (!c.identical) pool.splice(i, 1);
  }
  return { hands };
}
export function moveFlash(move, p, range, bjFrom, m, flash) { flash.minusone = m.last; }
export function flashMs(f, winLen, won) { return (f.minusone?.ms || 0) + (won ? 400 : 0); }
