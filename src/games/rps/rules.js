// Rock Paper Scissors: the rules (pure: no page, no clock; the server runs the same code).
import { needRng } from '../../core/random.js';
import { goAgain, tune, tuneLive } from '../../core/tune.js';

// ---------- Rock Paper Scissors (November 2026; December 2026: no house deck) ----------
// Each player plays against the house, which throws rock, paper or scissors at random, each as likely, drawn only as
// the move is made (the server online). A move is one throw: the player picks rock, paper or scissors ('r', 'p', 's')
// and both throws show; rock beats scissors, scissors beat paper, paper beats rock. A win scores 1; a loss scores
// nothing and ends the turn; a tie keeps the turn (`again`, note 'tie'): the player picks again (the turn is one move
// until it is decided). First to `goal` (3) wins. With "Go again on success" on, a win keeps the turn too.
// A timeout while a tie waits for its re-throw plays nothing (the turn passes, not a miss: timeoutClose).
// (A square dealt with the old deck keeps its wins; its deck is ignored and dropped at its next move.)
// Opponent throw mode (the `throws` setting, November 2026, kept on the square as `mode`): 'random' (the default: the
// house as above, the game as it always was; the move a throw, 'r', 'p' or 's') or 'pick' (Paintball's opponent-picks:
// a move is `{ t, h }`, the mover's throw and the throw they set for the OTHER player's next throw, hidden; a set throw
// is used once, shown as that throw lands; with none set (the game's first throw, or a tie's re-throw) the house
// throws at random). The pick is the server's alone (secret/hide), each player's own on their side's channel
// (sidePart/sideMerge), and the move never rides the flash (privateMove). Two on one phone always play 'random'.
export const RPS = { kinds: ['r', 'p', 's'], beats: { r: 's', s: 'p', p: 'r' } };
export const RPS_NAME = { r: 'rock', p: 'paper', s: 'scissors' };
export const rpsBeater = k => RPS.kinds.find(t => RPS.beats[t] === k);   // the throw that beats k
export const rpsCfg = mini => Object.assign({ goal: 3 }, tune(mini));
export function rpsJudge(t, h) { return t === h ? 'tie' : RPS.beats[t] === h ? 'win' : 'lose'; }
export function create(type, rng, opts) {
  const pick = tuneLive(type).throws === 'pick' && !(opts && opts.shared);
  return Object.assign({ type, score: { X: 0, O: 0 }, tie: null, last: null }, pick ? { mode: 'pick', set: { X: null, O: null } } : {});
}
const other = p => (p === 'X' ? 'O' : 'X');
export function apply(mini, p, m, rng, idx) {
  const pick = mini.mode === 'pick', t = pick ? m && m.t : m;
  if (!RPS.kinds.includes(t) || (pick && (!m || typeof m !== 'object' || !RPS.kinds.includes(m.h)))) return { ok: false, reason: 'bad' };
  const r = needRng(rng), goal = rpsCfg(mini).goal;
  if (mini.deck) delete mini.deck;                                // (a square from before: the deck is gone)
  const set = pick ? mini.set || (mini.set = { X: null, O: null }) : null, picked = !!(set && RPS.kinds.includes(set[other(p)]));
  const h = picked ? set[other(p)] : RPS.kinds[Math.min(2, Math.floor(r() * 3))], res = rpsJudge(t, h);
  if (set) { set[other(p)] = null; set[p] = m.h; }                // (theirs used; the mover's set for the other's next throw)
  m = t;
  if (res === 'win') mini.score[p] = Math.min(goal, mini.score[p] + 1);
  mini.tie = res === 'tie' ? p : null;
  mini.last = Object.assign({ by: p, t: m, h, res, score: { X: mini.score.X, O: mini.score.O } }, picked ? { picked: true } : {});
  if (mini.score[p] >= goal) return { ok: true, outcome: 'win', note: 'won' };
  if (res === 'tie') return { ok: true, outcome: 'continue', note: 'tie', again: true };   // a tie: throw again, the same turn
  if (res === 'win' && goAgain(mini)) return { ok: true, outcome: 'continue', note: 'won', again: true };
  return { ok: true, outcome: 'continue', note: res === 'win' ? 'won' : 'lost' };
}
// A timeout while a tie waits for its re-throw: nothing more is thrown (the turn passes, not a miss).
export function timeoutClose(mini, p) { return null; }
export function publicView(mini, forSide) {
  const v = { type: 'rps', score: { X: mini.score.X, O: mini.score.O }, tie: mini.tie || null, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
  if (mini.mode === 'pick') { v.mode = 'pick'; const s = mini.set || {}; v.set = { X: forSide === 'X' ? s.X || null : null, O: forSide === 'O' ? s.O || null : null }; }   // (the other player's set throw never)
  return v;
}
// The hidden set throws: the server's alone until used; each player's own goes to that player (their side's channel).
export function secret(mini) { return mini.mode === 'pick' && mini.set ? { set: { X: mini.set.X, O: mini.set.O } } : null; }
export function hide(m, k, st) { if (m.mode === 'pick') m.set = { X: null, O: null }; }
export function sidePart(mini, p) { return mini.mode === 'pick' && mini.set && mini.set[p] ? { set: mini.set[p] } : null; }
export function sideMerge(mini, p, part) { if (part && RPS.kinds.includes(part.set)) mini.set = Object.assign({ X: null, O: null }, mini.set, { [p]: part.set }); }
export const privateMove = (mini, m) => mini.mode === 'pick';   // the move holds the mover's set throw: never on the flash, nor the taps that made it
export function randomMove(mini, p, rng, from, empties) { const r = needRng(rng), t = RPS.kinds[Math.floor(r() * 3)]; return mini.mode === 'pick' ? { t, h: RPS.kinds[Math.floor(r() * 3)] } : t; }
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last;
  flash.rps = Object.assign({ t: l.t, h: l.h, res: l.res, score: Object.assign({}, l.score) }, l.picked ? { picked: true } : {});
}
// The move's moments (ms from the move): both fists shake (`shake`), the throws show (`show`), the verdict (`judge`: the
// winner's hand strikes, landing `strike` later), the end.
export const RPST = { shake: 720, judge: 260, strike: 130, hold: 520, tie: 380 };
export function rpsTimes(f) {
  const show = RPST.shake, judge = show + RPST.judge;
  return { show, judge, end: judge + (f && f.res === 'tie' ? RPST.tie : RPST.hold) };
}
export function flashMs(f, winLen, won) { return rpsTimes(f.rps).end + (won ? 600 : 0); }
