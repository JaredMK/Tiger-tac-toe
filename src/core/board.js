// The main board and the turn flow: a move played (playMove), the result shown and cleared (endFlash),
// leaving a square, timeouts, and the match won or drawn (mainResult).
import { chaosPlay } from './chaos.js';
import { dealOpts, dealable, pickReset } from './match.js';
import { isRace } from './race.js';
import { anyMove, applyMove, canMove, newMini } from './minis.js';
import { miniVersion } from './tune.js';
import { needRng } from './random.js';
import { repMove, repNorm } from './replay.js';
import { other, PRACTICE_SQ } from './util.js';
import { ATT_TYPES } from '../games/shared/attention.js';
import { FINGER_TYPES } from '../games/shared/finger.js';
import { RUN_TYPES, runLog } from '../games/shared/runner.js';
import { markCoins } from '../games/coins/rules.js';
import { triviaDeal } from '../games/trivia/rules.js';
import { TYPES, rulesOf } from '../games/index.js';
import { noteDealt } from './recentwords.js';

export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
// The player to move ran out of time. Nothing is played for them. A turn with no move made is missed: it
// passes to the other player, and a second miss in a row loses the match. A move already under way (the
// player held to its square) ends as it stands: timeoutClose's move where the game has one (Risky Rolls
// banks the turn's points, Blackjack stands, a round or an attempt begun counts as failed), else nothing
// more is played there (a bonus shot, letter or guess owed is not taken); either way the turn passes, and it
// is not a miss.
export function timeoutMove(state, rng) {
  rng = needRng(rng);
  const p = state.turn, t = state.timer;
  if (state.winner || state.flash || state.done) return { ok: false, reason: 'busy' };
  t.missN = (t.missN || 0) + 1;
  if (t.kind === 'match') {                                       // a match clock at zero: that player loses the match, at once ("ran out of time")
    t.bank[p] = 0; t.miss = { by: p, kind: 'clock', n: t.missN };
    state.winner = other(p); state.winLine = null; state.winReason = 'clock'; state.resigned = null; state.counts = null;
    state.lock = null; state.lockBy = null; state.done = null; state.flash = null; state.spot = null; t.deadline = null; t.startBy = null;
    state.screen = 'win'; state.zoom = null;
    return { ok: true, lost: p };
  }                                  // (each timeout once: the phones say so once)
  const held = state.lockBy === 'open' ? null : state.lock;      // (a square only opened, nothing begun there: a turn missed)
  if (held != null && state.squares[held] && !state.squares[held].owner) {
    const hs = state.squares[held];
    if (!hs.to) hs.to = { X: 0, O: 0 };
    hs.to[p] += 1;                                                // (a turn run out in this play: its timeouts)
    const m = timeoutClose(hs.mini, p);
    if (m != null) {
      const r = playMove(state, held, m, rng, { forced: true, noAgain: true });
      if (r.ok) { t.miss = { by: p, kind: 'closed', n: t.missN }; return { ok: true, square: held, move: m, closed: true }; }
    }
    passTurn(state, p, rng);
    t.miss = { by: p, kind: 'ended', n: t.missN };
    return { ok: true, square: held, ended: true };
  }
  t.timeouts[p] += 1; t.streak[p] += 1;
  t.miss = { by: p, kind: 'missed', n: t.missN };
  if (t.streak[p] >= 2) {
    state.winner = other(p); state.winLine = null; state.winReason = 'timeout'; state.resigned = p; state.counts = null;   // (a forfeit: two turns in a row missed)
    state.lock = null; state.lockBy = null; state.done = null; state.flash = null; state.spot = null; t.deadline = null; t.startBy = null;
    state.screen = 'win'; state.zoom = null;
    return { ok: true, lost: p };
  }
  passTurn(state, p, rng);
  return { ok: true, missed: p };
}
// A move under way when the time runs out: the move that ends it, with no choice made for the player, or
// null where nothing more is played (a bonus move owed is simply not taken).
export function timeoutClose(mini, p) {
  const own = rulesOf(mini.type);
  if (own && typeof own.timeoutClose === 'function') return own.timeoutClose(mini, p);   // (a game's own: its rules.js timeoutClose, e.g. Ship, Captain & Crew's)
  if (mini.type === 'pig' || (mini.type === 'wheels' && mini.v === 2)) return mini.turn && mini.turn.by === p && mini.turn.pot ? 'bank' : null;   // (Risky Rolls, Risky Spins: the pot banked)
  if (mini.type === 'bj') return mini.hand && mini.hand.by === p ? 'auto' : null;   // stand, on the hand in play (a hand won, the next not dealt yet: nothing dealt)
  if (mini.type === 'shut') return mini.roll && mini.roll.by === p ? 'drop' : null;   // (Shut the Box: a roll waiting for tiles: nothing flipped)
  if (ATT_TYPES.includes(mini.type) || FINGER_TYPES.includes(mini.type) || mini.type === 'trivia') return 'auto';   // a round, an attempt or a question begun: a failed one
  return null;
}
// The turn passes with no move made (a timeout): to the other player, unless they have no move anywhere.
function passTurn(state, p, rng) {
  tickBombs(state, rng);                                          // (a turn missed is a turn on the board: every live bomb ticks)
  if (state.winner) { state.lock = null; state.lockBy = null; state.screen = 'win'; state.zoom = null; return; }
  let next = other(p);
  if (!anyMove(state, next) && anyMove(state, p)) next = p;
  state.turn = next; state.lock = null; state.lockBy = null; state.pick = null; state.pickSq = null; state.draft = ''; state.sel = [];
  state.screen = 'board'; state.zoom = null;
  markCoins(state, next, rng);
}
// After every turn on the main board (a move whose turn passes, a turn passed or missed): each bomb on the board ticks
// and rolls (a game's rules.js boardTick: Hot Potato), with the turn's rng (the server's online). An explosion gives
// that square to the winner it names (the holder loses it), which can decide the match. None once the match is won.
// Returns what happened, square by square: [{ i, n, pct, holder, boom, winner }] (a move's flash carries it: `bombs`).
export function tickBombs(state, rng, at) {
  const out = [];
  if (state.winner || state.sc) return out;
  state.squares.forEach((sq, i) => {
    if (state.winner || sq.owner || !sq.mini) return;
    const tick = rulesOf(sq.mini.type).boardTick;
    if (typeof tick !== 'function') return;
    const w = tick(sq.mini, rng);
    const t = sq.mini.tick;
    if (!t) return;
    out.push({ i, n: t.n, pct: t.pct, holder: t.holder, boom: !!w, winner: w || null });
    if (!w) return;
    sq.owner = w;
    if (!Array.isArray(state.sqlog)) state.sqlog = [];
    state.sqlog.push(sqEntry(sq, sq.mini, 'won', w, i, at, state));
    const mr = state.practice ? { winner: w, line: null, reason: 'practice', counts: null } : mainResult(state.squares);
    if (mr) { state.winner = mr.winner; state.winLine = mr.line; state.winReason = mr.reason; state.counts = mr.counts || null; }
    if (!state.practice) notePoint(state, w);
  });
  return out;
}
export function lineOpen(squares, p) { return LINES.some(line => line.every(k => squares[k].owner !== other(p))); }
export function mainResult(squares) {
  for (const line of LINES) {
    const o = squares[line[0]].owner;
    if (o && o === squares[line[1]].owner && o === squares[line[2]].owner) return { winner: o, line, reason: 'line' };
  }
  if (!lineOpen(squares, 'X') && !lineOpen(squares, 'O')) {
    const x = squares.filter(s => s.owner === 'X').length, o = squares.filter(s => s.owner === 'O').length;
    return { winner: 'draw', line: null, reason: 'blocked', counts: { X: x, O: o } };
  }
  return null;
}
// The old rule, for checking results reported from before the change: most squares on a full board.
export function majorityResult(squares) {
  if (!squares.every(s => s.owner) || LINES.some(l => l.every(k => squares[k].owner === squares[l[0]].owner))) return null;
  const x = squares.filter(s => s.owner === 'X').length;
  return { winner: x > 9 - x ? 'X' : 'O', line: null, reason: 'majority', counts: { X: x, O: 9 - x } };
}

// A full move: the player to move makes move m in square i. On success state.flash
// describes the result; the UI animates it, then calls endFlash, which leaves the result on
// show in the mini-game (state.done). The turn passes only when the player heads back to the
// board (leaveSquare), unless the mini-game grants the same player another move at once
// (flash.kind === 'again'). A square where neither player has a legal move resets like a draw,
// and a player with no legal move anywhere on the board is skipped (flash.pass) so the match
// never freezes.
// A square's line in the match's log of finished mini-games (state.sqlog, for the stats): its type, how it ended, the winner,
// the turns each side spent in it, and (December 2026) the settings version it was dealt under (v), the side that made its
// first move (f) and the time spent in it (ms: the time from the move before, anywhere on the board, to each move made in
// it, summed: opts.at, the clock the caller has, a gap capped at SQ_GAP_MS; none where the caller gave no clock).
export const SQ_GAP_MS = 120000;
// A play's facts (December 2026, the match data for the games' quality and the players' stats; one entry per mini-game dealt
// into a square and played, in the order the plays began): its square i (0-8: a corner 0 2 6 8, a side 1 3 5 7, the centre 4),
// its pick number k (1 for the match's first play begun, then 2...), oj (1: begun in the square the other side had just played),
// s and e (its first move and its end, ms after the match's first move), per side: the time spent on its turns there (mX, mO),
// the turns that followed the other side into the square it had just played (jX, jO: the play's first turn too) and the turns
// missed while held there (toX, toO). The side that began it is f (who picked it: whoever opens a square moves in it).
// dX, dO (1): that side was two moves down there, the other side having taken two more turns in it with the play still open
// (28 December 2026, Jared: how often a side comes back from it, the admin's Comeback %).
export function sqEntry(sq, mini, end, w, i, at, state) {
  const e = Object.assign({ t: mini.type, end, w, X: sq.mv ? sq.mv.X : 0, O: sq.mv ? sq.mv.O : 0, v: miniVersion(mini) }, isRace(mini) ? { race: 1 } : {}, RUN_TYPES.includes(mini.type) ? runLog(mini) : {});   // (race: a Race mode square; a runner: its runs and crashes, for the tuning)
  if (sq.f === 'X' || sq.f === 'O') e.f = sq.f;
  if (Number.isFinite(sq.ms)) e.ms = Math.round(sq.ms);
  if (Number.isInteger(i) && i >= 0 && i <= 8) e.i = i;
  if (Number.isInteger(sq.k)) e.k = sq.k;
  if (sq.oj) e.oj = 1;
  if (Number.isFinite(sq.s0)) e.s = Math.round(sq.s0);
  if (Number.isFinite(at) && state && Number.isFinite(state.at0)) e.e = Math.round(at - state.at0);
  for (const p of ['X', 'O']) {
    if (sq.mt && sq.mt[p] > 0) e['m' + p] = Math.round(sq.mt[p]);
    if (sq.j && sq.j[p] > 0) e['j' + p] = sq.j[p];
    if (sq.to && sq.to[p] > 0) e['to' + p] = sq.to[p];
    if (sq.dn && sq.dn[p]) e['d' + p] = 1;
  }
  return e;
}
// A square's play under way, cleared when the square is dealt again (a draw): its facts start over with the new game.
const PLAY_KEYS = ['mv', 'f', 'ms', 'k', 'oj', 's0', 'mt', 'j', 'to', 'dn'];
export function clearPlay(sq) { for (const k of PLAY_KEYS) delete sq[k]; sq.mv = { X: 0, O: 0 }; }
// The side with a line of its own two claimed squares and the third open (a match point), the first time it happens
// (state.mp, with the move count: who reached match point first). The claimer is checked first: a claim can give both.
function notePoint(state, p) {
  if (state.mp) return;
  for (const s of [p, other(p)]) {
    if (LINES.some(l => l.filter(k => state.squares[k].owner === s).length === 2 && l.some(k => !state.squares[k].owner))) { state.mp = s; state.mpn = state.moves + 1; return; }
  }
}
// Whether a move drew something from a game's list that the match should remember (core/recentwords.js): Letter Hive's letters,
// Drop a Pin's next photo, History Line's new event, Patterns' next puzzle. (Trivia notes its questions as it deals them.)
const drewNew = (type, res) => (type === 'hive' ? res.note === 'go' : res.outcome === 'continue' && (type === 'geopin' || (type === 'timeline' && res.note === 'wrong') || (type === 'patterns' && res.note === 'right')));
export function playMove(state, i, m, rng, opts) {
  if (state.sc) return chaosPlay(state, i, m, rng, opts);   // Super Chaos: a move in a simultaneous round (core/chaos.js; in a friend room too, on this phone's own copy)
  rng = needRng(rng); opts = opts || {};
  if (state.winner) return { ok: false, reason: 'over' };
  if (state.flash) return { ok: false, reason: 'busy' };
  if (state.done) return { ok: false, reason: 'done' };          // one move per visit: head back to the board first
  if (state.lock != null && state.lock !== i) return { ok: false, reason: 'locked' };
  if (state.practice && i !== PRACTICE_SQ) return { ok: false, reason: 'locked' };   // (a practice match: the centre square alone)
  const sq = state.squares[i];
  if (!sq) return { ok: false, reason: 'bad' };
  if (sq.owner) return { ok: false, reason: 'claimed' };
  const p = state.turn;
  const range = sq.mini.type === 'hilo' ? [sq.mini.lo, sq.mini.hi] : null;   // the range before the guess, for the UI
  const bjFrom = sq.mini.type === 'bj' && sq.mini.hand ? sq.mini.hand.cards.length : 0;   // Blackjack: the player's cards before (0: this move deals)
  const bonus = state.lock === i && state.lockBy !== 'open' && !(sq.mini.type === 'trivia' && sq.mini.fresh === p) && !ATT_TYPES.includes(sq.mini.type) && !FINGER_TYPES.includes(sq.mini.type);   // a bonus move within the same turn (Hangman, Risky Rolls); the hold of a Trivia reveal or an attention game's Start is not one
  const res = applyMove(sq.mini, p, m, rng, state.skip);
  if (!res.ok) return res;
  if (state.skip && drewNew(sq.mini.type, res)) noteDealt(state.skip, sq.mini.type === 'timeline' ? { type: 'timeline', line: [sq.mini.last.drew] } : sq.mini);   // (what the move drew: core/recentwords.js)
  state.lockBy = null;                                            // (a move made: the square's hold is the move's now)
  const mini = sq.mini;
  if (mini.type === 'trivia' && res.outcome === 'continue') triviaDeal(state, sq, rng);   // a new question once the last was answered right (before the square is judged stuck), from the match's unasked ones
  if (!sq.mv) sq.mv = { X: 0, O: 0 };
  if (!bonus) sq.mv[p] += 1;                                    // turns each side has spent in this mini-game (for the stats)
  if (Number.isFinite(opts.at) && !Number.isFinite(state.at0)) state.at0 = opts.at;   // (the match's first move: every play's times are from it)
  if (sq.f !== 'X' && sq.f !== 'O') {                           // the play begins: who began it, its pick number, whether it followed the other side in, when
    sq.f = p; sq.k = state.picks = (state.picks || 0) + 1;
    if (state.lastBy === other(p) && state.lastSquare === i) sq.oj = 1;
    if (Number.isFinite(opts.at) && Number.isFinite(state.at0)) sq.s0 = opts.at - state.at0;
  }
  if (!bonus && state.lastBy === other(p) && state.lastSquare === i) { if (!sq.j) sq.j = { X: 0, O: 0 }; sq.j[p] += 1; }   // a turn spent in the square the other side had just played
  if (Number.isFinite(opts.at)) {                                // (the time spent in it: from the move before, anywhere on the board)
    const dt = Number.isFinite(state.lastAt) ? Math.max(0, Math.min(SQ_GAP_MS, opts.at - state.lastAt)) : 0;
    sq.ms = (Number.isFinite(sq.ms) ? sq.ms : 0) + dt; state.lastAt = opts.at;
    if (!sq.mt) sq.mt = { X: 0, O: 0 };
    sq.mt[p] += dt;                                             // (and the mover's share of it: their time per turn)
  }
  if (!Array.isArray(state.sqlog)) state.sqlog = [];
  let outcome = res.outcome, note = res.note || null;
  if (outcome === 'continue' && !canMove(mini, 'X') && !canMove(mini, 'O')) { outcome = 'draw'; note = 'stuck'; }
  const again = !!res.again && !opts.noAgain;                   // a timed-out player's lucky letter does not earn another go
  const flash = {
    kind: outcome === 'win' ? 'claim' : outcome === 'draw' ? 'draw' : again ? 'again' : 'move',
    by: p, next: p, square: i, type: mini.type, note, pass: null, timeout: !!opts.forced,
  };
  const game = rulesOf(mini.type);
  if (game.moveFlash) game.moveFlash(m, p, range, bjFrom, mini, flash);
  const priv = typeof game.privateMove === 'function' && !!game.privateMove(mini, m);   // a move that holds something the other player must not see (Paintball's pick of a wall to hide behind): neither it nor the taps that made it ride the flash
  const sm = priv ? undefined : repMove(m), rep = priv ? null : repNorm(opts.rep);   // the replay: the move (small enough to ride) and the mover's inputs before it (core/replay.js)
  if (sm !== undefined) flash.m = sm;
  if (rep) flash.rep = rep;
  if (outcome === 'continue' && !again) for (const q of ['X', 'O']) if (sq.mv[other(q)] - sq.mv[q] >= 2) (sq.dn = sq.dn || {})[q] = 1;   // (the turn over and the play still open: q is two moves down in it)
  if (outcome === 'win') {
    const w = res.winner || p;                   // a mini-game may hand the square to the other player
    sq.owner = w;
    state.sqlog.push(sqEntry(sq, mini, 'won', w, i, opts.at, state));
    mini.winCells = res.cells || null;
    flash.winner = w; flash.counts = res.counts || null;
    const mr = state.practice ? { winner: w, line: null, reason: 'practice', counts: null } : mainResult(state.squares);   // (practice: the centre square is the whole match)
    if (mr) {
      state.winner = mr.winner; state.winLine = mr.line; state.winReason = mr.reason; state.counts = mr.counts || null;
      flash.kind = 'match';
    }
    if (!state.practice) notePoint(state, w);
  } else if (outcome === 'draw') {
    flash.drawn = mini;                          // keep the full board for the result overlay
    flash.counts = res.counts || null;
    const dealt = (state.games || []).filter(t => TYPES.includes(t) && dealable(t));      // an older match's list may name a game no longer dealt
    const pool = dealt.length ? dealt : TYPES.filter(t => dealable(t));
    state.sqlog.push(sqEntry(sq, mini, 'draw', null, i, opts.at, state));
    clearPlay(sq);
    // A Treasure Keys draw calls for a new chest. Other games rotate through the match pool.
    const nextType = res.resetType === mini.type ? mini.type : pickReset(state, pool, rng, i);
    sq.mini = newMini(nextType, rng, dealOpts(state));
    if (sq.mini.type === 'trivia') triviaDeal(state, sq, rng);
    flash.newType = sq.mini.type;
  }
  if (!opts.forced && state.timer) state.timer.streak[p] = 0;   // a move made in time
  if (again) {
    state.lock = i;
  } else {
    state.lock = null;
    const bombs = tickBombs(state, rng, opts.at);                // the turn is over: every live bomb ticks (Hot Potato)
    if (bombs.length) flash.bombs = bombs;                        // (a bomb that decides the match: state.winner, and the results follow as after any match point: ui/turns.js)
    let next = other(p);
    if (!state.winner && state.practice && sq.mini.type === 'treasure') next = sq.mini.next;
    else if (!state.winner && !anyMove(state, next) && anyMove(state, p)) { flash.pass = next; next = p; }
    flash.next = next;                           // who takes over once the phone goes back to the board
    if (!state.winner) markCoins(state, next, rng);   // their turn is about to start: the coins their flips would turn
    if (!state.winner) state.done = flash;       // the move is made; the turn itself passes in leaveSquare
  }
  state.draft = ''; state.pick = null; state.sel = [];
  state.moves += 1; state.lastSquare = i; state.lastBy = p;
  state.prev = Object.assign({}, state.prev, { [p]: i });   // each side's last square played (the board marks both: ui/board.js lastOf)
  state.flash = flash;
  return { ok: true, flash };
}

// The result overlay is over: the win screen if the match is decided; the same mini-game if the
// mover goes again (bonus move) or if `hold` asks for the result to stay a moment longer (Find the Pair's
// cards turning back over); otherwise straight back to the board, where the turn passes.
export function endFlash(state, hold) {
  if (!state.flash) return false;
  const f = state.flash;
  state.flash = null;
  if (f.recap && state.sc) { if (!f.recapMore) { state.screen = 'board'; state.zoom = null; } return true; }   // Super Chaos: a square's round result, shown in the recap (ui/chaos.js goes on from there; recapMore: another step of the same move follows in the pop-up)
  if (state.sc && (f.waits || (f.phys && f.phys.locked)) && !state.winner) { state.done = null; state.screen = 'mini'; state.zoom = f.square; return true; }   // Super Chaos: a move settled only at the round's end (a Mini Golf shot, a Bump spin) locked in: the player stays in the square, where it plays out once the round ends
  if (state.winner) { state.screen = 'win'; state.zoom = null; state.done = null; }
  else if (f.kind === 'again') { state.screen = 'mini'; state.zoom = state.lock; }
  else if (hold && state.done) { state.screen = 'mini'; state.zoom = f.square; }
  else leaveSquare(state, !!state.practice);                   // (a practice match stays in its square)
  return true;
}

// A move's result settled at once, as the board will stand once it has played (December 2026: a turn finishing while the
// app was closed or put away). playMove makes the move and decides the pass in the same update (state.done.next); the
// result's animation and the zoom out only show it. Whatever lets go of a result before it has played (the saved match,
// a reload, the app reopened, a render that failed) takes this instead of dropping it, so the turn is never left with
// the player who has just moved: the pass applied (done.next), a bonus move kept (its lock: back in its square), the
// match's end kept. Top-level fields only, so it can run on a shallow copy (ui/app.js save). Local play: an online
// match's turn is the record's (the server passes it in the same transaction as the move, core/records.js settle).
export function settleTurn(state) {
  if (!state || state.sc || state.online) return false;
  const f = state.flash, d = state.done;
  if (!f && !d) return false;
  state.flash = null;
  state.draft = ''; state.pick = null; state.sel = [];
  if (state.winner) { state.done = null; state.screen = 'win'; state.zoom = null; return true; }
  if (d) { state.turn = d.next; state.done = null; state.lock = null; }
  if (state.lock != null) { state.screen = 'mini'; state.zoom = state.lock; }
  else if (!state.practice) { state.screen = 'board'; state.zoom = null; }
  return true;
}

// Back to the board. This is where the turn passes: the mover keeps the turn indicator while the
// result is on show, and the next player takes over as the board comes back. Just looking at a
// square passes nothing. Refused while a result is still playing out, while a bonus move is owed,
// or once the match is over.
// `stay`: a practice match (core/match.js startPractice) never leaves its square: the turn passes where it stands.
export function leaveSquare(state, stay) {
  if (state.flash || state.lock != null || state.winner) return false;
  const d = state.done;
  if (stay && !state.sc) {
    if (d) { state.turn = d.next; state.done = null; }
    state.stamp = null; state.drawStamp = null; state.draft = ''; state.pick = null; state.sel = []; state.notice = null;
    return true;
  }
  state.stamp = null; state.drawStamp = null; state.boomSq = null;
  if (d && state.sc) state.done = null;                         // Super Chaos: the move is in; nothing passes until the round ends
  else if (d) {
    state.turn = d.next;
    const boom = (d.bombs || []).find(b => b.boom);               // a bomb gone off as the turn ended: that square stamps in too (with the claim, or alone)
    state.stamp = d.kind === 'claim' ? d.square : boom ? boom.i : null;
    state.stampId = d.kind === 'claim' || boom ? `${state.id || 'm'}:${state.moves}` : null;  // this claim's stamp: it plays once, whatever re-renders follow
    state.boomSq = boom && d.kind === 'claim' ? boom.i : null;
    state.drawStamp = d.kind === 'draw' ? d.square : null;       // a square drawn and reset: its Draw stamp, then the shuffle into the new game (ui/board.js), once
    state.drawId = d.kind === 'draw' ? `${state.id || 'm'}:${state.moves}:d` : null;
    state.done = null;
  }
  state.screen = 'board'; state.zoom = null; state.draft = ''; state.pick = null; state.sel = []; state.notice = null;
  return true;
}
