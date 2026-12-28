// Online match records: what the shared database holds (the public state, the secrets kept apart), moves
// settled on the record, timeouts, resigning.
import { endFlash, playMove, timeoutMove } from './board.js';
import { SC_ONLINE, chaosResolveOnline, scTypes, startChaosOnline } from './chaos.js';
import { defaultSetup, newState, startMatch } from './match.js';
import { upgradeMini } from './minis.js';
import { isRace, raceFlashHide, raceHide, raceOld, raceSides } from './race.js';
import { newMini } from './minis.js';
import { makeRng } from './random.js';
import { triviaDeal } from '../games/trivia/rules.js';
import { armClock, clockDeadline, newTimer, startClock, turnOpen } from './timer.js';
import { other } from './util.js';
import { ATT_TYPES, attStart } from '../games/shared/attention.js';
import { PHYS_TYPES } from '../games/shared/physics.js';
import { triviaReveal } from '../games/trivia/rules.js';
import { TYPES, rulesOf } from '../games/index.js';
import { MATCH_KEEP, trimWords } from './recentwords.js';

/* ===================== Online match records (what the shared database holds) =====================
 * Over the network a match is a record { state, secrets }: `state` is what either phone may render,
 * with the hidden values of unclaimed squares left out; `secrets` keeps those values, square by square.
 * To make a move the two are joined again, the usual move logic runs, the result is settled at once
 * (the turn passes here, not after an animation) and the record is split back. state.recent keeps the
 * last few moves, so a phone that was away can play back what it missed, one move at a time.
 */
export const RECENT_MAX = 8;
export const MATCH_FIELDS = ['id', 'seq', 'recent', 'games', 'squares', 'turn', 'lock', 'lockBy', 'moves', 'winner', 'winLine', 'winReason', 'resigned', 'counts', 'lastSquare', 'lastBy', 'prev', 'pick', 'pickSq', 'timer', 'sqlog', 'sc', 'lastAt', 'at0', 'picks', 'mp', 'mpn', 'quitBy'];   // (quitBy: how a resignation came, 'drop' for a phone offline 2 minutes: the abandonment data, core/quit.js)   // (lastAt: the last move's time, for the time spent in a square: core/board.js)   // (sc: a Super Chaos match's round, the moves sent in, the last recap)
// The hidden part of a mini-game, or null when it has none.
export function secretOf(mini) {
  const game = rulesOf(mini.type);
  if (game.secret) return game.secret(mini);
  return null;
}
// Strip a mini-game's secret in place, leaving only what the board is allowed to show: the Hangman
// word as its pattern, the Treasure hunt's clues, the Find the Pair cards that have been seen (or picked).
export function hideMini(m, k, st) {
  if (PHYS_TYPES.includes(m.type)) { if (m.last) delete m.last.rec; return; }   // nothing hidden; the recording rides the move's entry, not the square
  const game = rulesOf(m.type);
  if (game.hide) game.hide(m, k, st);
  if (isRace(m)) raceHide(m);                                     // a race square: each side's part goes, the shapes stay (core/race.js)
}
// The per-side channel (November 2026): a game whose players hold something the other must not see (a hand, a rack)
// gives each side's own part (rules.js sidePart(mini, side)) and takes it back (sideMerge(mini, side, part)). The record
// keeps it under sides[side][square] (games/{id}/sides/{side}: that side alone reads it, the server alone writes it); the
// public state, the moves' entries and the other phone never hold it (the game's hide strips it). The server keeps the
// whole of it in the secrets too, so its own state never depends on the sides; a phone merges its own (net/room.js).
export function sidePartOf(mini, side) {
  const game = rulesOf(mini.type);
  return game.sidePart ? game.sidePart(mini, side) : null;
}
export function sideMergeOf(mini, side, part) {
  const game = rulesOf(mini.type);
  if (game.sideMerge && part) { game.sideMerge(mini, side, JSON.parse(JSON.stringify(part))); return true; }
  return false;
}
// The record of a match from a full state: the public state and the secrets, kept apart.
export function matchRecord(full) {
  const secrets = {}, sides = { X: {}, O: {} };                   // sides: each side's own part of the squares still open (games/{id}/sides/{side}: that side alone reads it): a race square's (core/race.js) or a hand's (sidePart)
  full.squares.forEach((sq, i) => {
    const s = secretOf(sq.mini); if (s) secrets[i] = s;
    const rs = !sq.owner && raceSides(sq.mini);
    if (rs) for (const p of ['X', 'O']) if (rs[p]) sides[p][i] = JSON.parse(JSON.stringify(rs[p]));
    if (!sq.owner) for (const p of ['X', 'O']) { const part = sidePartOf(sq.mini, p); if (part) sides[p][i] = JSON.parse(JSON.stringify(part)); }
  });
  if (full.skip) secrets.skip = Object.assign(trimWords(full.skip, MATCH_KEEP, full.games), full.skip.fresh ? { fresh: full.skip.fresh } : {});   // (the words dealt lately, those in play among them: the server's alone, core/recentwords.js)
  const state = {};
  for (const k of MATCH_FIELDS) if (full[k] !== undefined) state[k] = JSON.parse(JSON.stringify(full[k]));
  if (!Array.isArray(state.recent)) state.recent = [];
  if (!Number.isInteger(state.seq)) state.seq = 0;
  state.squares.forEach((sq, k) => { if (!sq.owner || PHYS_TYPES.includes(sq.mini.type)) hideMini(sq.mini, k, full); });
  return { state, secrets, sides };
}
// A record's sides as given: each a map of square -> that side's part, as an object or as the JSON string the database holds.
const sideMap = v => { if (!v) return {}; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
// A match as the database holds it: { state, secrets } as JSON strings. Only the match's own fields are taken
// (MATCH_FIELDS: anything else in the blob is dropped, never applied to the page), and each is held to its shape:
// a record that does not hold together is no match at all (a tampered or corrupt blob is ignored).
const SIDE = v => v === 'X' || v === 'O';
const FIELD_OK = {
  id: v => typeof v === 'string' && v.length <= 60, seq: Number.isInteger, recent: Array.isArray, games: Array.isArray, squares: Array.isArray,
  turn: SIDE, lock: v => v === null || (Number.isInteger(v) && v >= 0 && v < 9), lockBy: v => v === null || v === 'open', moves: Number.isInteger,
  winner: v => v === null || SIDE(v) || v === 'draw', winLine: v => v === null || (Array.isArray(v) && v.every(Number.isInteger)),
  winReason: v => v === null || typeof v === 'string', resigned: v => v === null || SIDE(v), counts: v => v === null || (v && typeof v === 'object'),
  quitBy: v => v === null || v === 'drop',
  lastSquare: v => v === null || Number.isInteger(v), lastBy: v => v === null || SIDE(v), prev: v => v === null || (!!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => SIDE(k) && Number.isInteger(v[k]) && v[k] >= 0 && v[k] <= 8)), pick: v => v === null || Number.isInteger(v), pickSq: v => v === null || Number.isInteger(v),
  timer: v => v === null || (v && typeof v === 'object'), sqlog: Array.isArray, sc: v => v === null || (v && typeof v === 'object'), lastAt: v => v === null || Number.isFinite(v),
  at0: v => v === null || Number.isFinite(v), picks: v => v === null || (Number.isInteger(v) && v >= 0), mp: v => v === null || SIDE(v), mpn: v => v === null || Number.isInteger(v),   // (the match data, December 2026: its first move's time, the plays begun, who reached match point first and when: core/board.js)
};
export function parseMatch(v) {
  if (!v || typeof v.state !== 'string') return null;
  try {
    const raw = JSON.parse(v.state);
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.squares) || raw.squares.length !== 9 || !raw.squares.every(q => q && typeof q === 'object' && q.mini && typeof q.mini === 'object' && typeof q.mini.type === 'string' && (q.owner == null || SIDE(q.owner)))) return null;   // not a match: ignored (a refused write shows locally for a moment)
    const st = {};
    for (const k of MATCH_FIELDS) { if (raw[k] === undefined) continue; if (!FIELD_OK[k](raw[k])) return null; st[k] = raw[k]; }
    const secrets = v.secrets ? JSON.parse(v.secrets) : {};
    const out = { state: st, secrets: secrets && typeof secrets === 'object' && !Array.isArray(secrets) ? secrets : {} };
    if (v.sides && typeof v.sides === 'object') out.sides = { X: sideMap(v.sides.X), O: sideMap(v.sides.O) };
    return out;
  } catch (e) { return null; }
}
export function packMatch(rec) { return Object.assign({ state: JSON.stringify(rec.state), secrets: JSON.stringify(rec.secrets || {}) }, rec.sides ? { sides: { X: JSON.stringify(rec.sides.X || {}), O: JSON.stringify(rec.sides.O || {}) } } : {}); }
// A change to the room's match as a database transaction makes it: fn gets the record and returns the new
// one, or nothing to leave it (then nothing is written, not even where no match is). The seats ride along.
export function matchTxn(fn) {
  return cur => {
    const rec = parseMatch(cur);
    if (!rec) return undefined;                                   // no match there (or not in the cache yet): nothing to apply, nothing written
    const out = fn(rec);
    return out ? Object.assign(packMatch(out), cur.seats ? { seats: cur.seats } : {}) : undefined;
  };
}
// The full state again, from a record: the secrets back in their squares, the screen-only fields blank.
export function fullState(rec) {
  const st = JSON.parse(JSON.stringify(rec.state));
  const secrets = rec.secrets || {}, sides = rec.sides ? { X: sideMap(rec.sides.X), O: sideMap(rec.sides.O) } : null;
  st.squares.forEach((sq, k) => {
    const s = secrets[k];
    if (s) Object.assign(sq.mini, JSON.parse(JSON.stringify(s)));
    if (sides && isRace(sq.mini)) {                                // a race square: each side's part back in (those the record holds), the shapes let go
      const side = {};
      for (const p of ['X', 'O']) if (sides[p][k]) side[p] = JSON.parse(JSON.stringify(sides[p][k]));
      if (Object.keys(side).length) sq.mini.side = Object.assign({}, sq.mini.side, side);
      if (sq.mini.side) delete sq.mini.shape;
    }
    if (sides && !s) for (const p of ['X', 'O']) if (sides[p][k] && !isRace(sq.mini)) sideMergeOf(sq.mini, p, sides[p][k]);   // (a hand's parts: the secrets hold them whole; a record without them takes the sides)
    if (sq.mini.type === 'hunt') delete sq.mini.clues;
    const g = rulesOf(sq.mini.type);
    if (!sq.owner && g.stale && g.stale(sq.mini)) sq.mini = newMini(sq.mini.type, makeRng(`${st.id || 'm'}:${k}:stale`));   // a square of a game reworked since it was dealt (Rummy Lite, Word Tiles: v 1): dealt again
    else if (!sq.owner && raceOld(sq.mini)) { const r = makeRng(`${st.id || 'm'}:${k}:rv2`); sq.mini = newMini(sq.mini.type, r); if (sq.mini.type === 'trivia') triviaDeal(st, sq, r); }   // a race square from before the rework (one target, private parts): dealt again as it is now (core/race.js; deterministic, so a phone's prediction and the server agree)
    upgradeMini(sq.mini);
  });
  Object.assign(st, { flash: null, done: null, screen: 'board', zoom: null, draft: '', sel: [], notice: null, stamp: null, spot: null, cpu: null, online: null, confirm: null });
  if (secrets.skip) st.skip = trimWords(secrets.skip, MATCH_KEEP);   // (without `fresh`: that is each change's own)
  if (!st.timer) st.timer = newTimer(0);
  if (!Array.isArray(st.recent)) st.recent = [];
  if (!Array.isArray(st.sqlog)) st.sqlog = [];
  if (!Array.isArray(st.games) || !st.games.length) st.games = TYPES.slice();
  return st;
}
// The move just made is settled: its result goes on the record as an entry for the phones to play
// back, and the turn passes at once (or the mover keeps it for a bonus move). The entry has the square
// as the move left it (after) and, when known, as it was before (before, from the record as it stood):
// a phone playing the move back shows the square as it was until the move plays there.
export function settle(full, before) {
  const f = full.flash, sq = full.squares[f.square];
  const after = JSON.parse(JSON.stringify(sq));
  if (!after.owner || PHYS_TYPES.includes(after.mini.type)) hideMini(after.mini, f.square, full);
  full.seq = (full.seq || 0) + 1;
  let entry = Object.assign(JSON.parse(JSON.stringify(f)), { seq: full.seq, moves: full.moves, after }, before ? { before: JSON.parse(JSON.stringify(before)) } : {});
  if (isRace(sq.mini) || (f.drawn && isRace(f.drawn))) entry = raceFlashHide(entry, sq.mini);   // a race square: the entry goes to both phones, so the move, its inputs and its feedback go; the shape change stays (core/race.js)
  if (entry.drawn) hideMini(entry.drawn, f.square, full);        // (a reset's old board: as the public state would show it)
  endFlash(full, false);
  full.recent = (full.recent || []).map(e => { const o = e.phys && e.phys.rec ? Object.assign({}, e, { phys: Object.assign({}, e.phys, { rec: null }) }) : e; if (o.rep) { const c = Object.assign({}, o); delete c.rep; return c; } return o; }).concat([entry]).slice(-RECENT_MAX);   // (a physics recording and a replay log ride only the latest entry: the record stays small)
  return entry;
}
// One move by `side`, applied to a record: { ok, rec, entries } or { ok: false, reason }.
export function applyOnlineMove(rec, side, i, m, rng, opts) {   // opts.rep: the mover's inputs before the move (core/replay.js), kept on the entry for the other phone's replay
  const full = fullState(rec);
  if (full.winner) return { ok: false, reason: 'over' };
  if (full.turn !== side) return { ok: false, reason: 'turn' };
  const r = playMove(full, i, m, rng, opts);
  if (!r.ok) return r;
  const entries = [settle(full, rec.state.squares && rec.state.squares[i])];
  return { ok: true, rec: matchRecord(full), entries };
}
// A phone's request to move says how many actions the record held as the move was made (`seq`), so one sent again (its
// answer lost on a weak connection: net/sendmove.js) is never played twice. null: the record stands where the move was
// made, play it (or an older app, which says nothing); { ok, again }: this very move is on the record already;
// { ok: false, 'stale' }: the match has moved on without it.
export function moveAgain(state, side, seq) {
  if (!Number.isInteger(seq) || !state || (state.seq || 0) === seq) return null;
  const e = (state.recent || []).find(x => x.seq === seq + 1);
  return e && e.by === side && !e.timeout ? { ok: true, again: true } : { ok: false, reason: 'stale' };
}
// The player on the move ran out of time (core/board.js timeoutMove): nothing is played for them. A missed
// turn passes (no entry: nothing to play back; timer.miss tells the phones), a second miss in a row loses the
// match; a move under way ends as it stands (its closing move, a Risky Rolls bank or a Blackjack stand, is
// an entry like any other).
export function applyOnlineTimeout(rec, rng) {
  const full = fullState(rec);
  const before = full.lock != null && rec.state.squares ? rec.state.squares[full.lock] : null;
  const r = timeoutMove(full, rng);
  if (!r.ok) return r;
  if (r.lost) return { ok: true, rec: matchRecord(full), entries: [], lost: r.lost };
  const entries = r.closed ? [settle(full, before)] : [];
  return { ok: true, rec: matchRecord(full), entries, missed: r.missed || null };
}
// Trivia: the square's question turned up by the player to move, for both phones.
export function applyOnlineReveal(rec, side, i) {
  const full = fullState(rec);
  const r = triviaReveal(full, i, side);
  return r.ok ? { ok: true, rec: matchRecord(full) } : r;
}
// Headcount, Flash, Snapshot: Start holds the player to the square (the server too, online), so the
// round's answer, or a timeout counted as a wrong one, goes to that square.
export function applyOnlineStart(rec, side, i, now) {   // now: server time (the round or the attempt is timed from it: core/verify.js); an attention game's round, the server's until now, goes back with it
  const full = fullState(rec);
  const r = attStart(full, i, side, now);
  if (!r.ok) return r;
  const mini = full.squares[i].mini;
  return { ok: true, rec: matchRecord(full), out: ATT_TYPES.includes(mini.type) ? { round: JSON.parse(JSON.stringify(mini.round[side])) } : {} };
}
// The player on the move opens square i, a game with more time than the match's turn (meta.js turnSecs): the turn
// takes that time and is held to the square (core/timer.js turnOpen). Anything else changes nothing ('same': not written).
export function applyOnlineOpen(rec, side, i) {
  const full = fullState(rec);
  if (full.winner || full.turn !== side) return { ok: false, reason: 'turn' };
  if (!full.squares[i] || full.squares[i].owner) return { ok: false, reason: 'bad' };
  if (!turnOpen(full, i)) return { ok: false, reason: 'same' };
  return { ok: true, rec: matchRecord(full) };
}
// The player on the move has seen the other side's turn play back here (or skipped it): their turn's clock starts now
// (core/timer.js startClock: once a turn, never later than the server's own fallback, startBy).
export function applyOnlineGo(rec, side, now) {
  const st = rec && rec.state;
  if (!st || st.winner || st.turn !== side) return { ok: false, reason: 'turn' };
  if (!startClock(st, side, now)) return { ok: false, reason: 'same' };
  return { ok: true, rec };
}
// Find the Pair: the first card chosen is turned up for both phones (or turned back when tapped again).
export function applyOnlinePick(rec, side, i, card) {
  const full = fullState(rec);
  if (full.winner || full.turn !== side) return { ok: false, reason: 'turn' };
  const sq = full.squares[i];
  if (!sq || sq.owner || sq.mini.type !== 'memory') return { ok: false, reason: 'bad' };
  if (full.lock != null && full.lock !== i) return { ok: false, reason: 'locked' };
  if (card != null && !(Number.isInteger(card) && card >= 0 && card < 9)) return { ok: false, reason: 'bad' };
  const same = full.pickSq === i && full.pick === card;
  full.pick = card == null || same ? null : card;
  full.pickSq = full.pick == null ? null : i;
  // A race: the picked card's face is the picker's alone (their part's `faces`, in their side of the record), never the
  // public state's (the rules' `hide` shows no pick in a race: core/race.js, the Online rule).
  const part = full.pick != null && sq.mini.race && sq.mini.side && sq.mini.side[side], c = part && sq.mini.cards && sq.mini.cards[full.pick];
  if (part && c) { if (!Array.isArray(part.faces)) part.faces = new Array(9).fill(null); part.faces[full.pick] = { s: c.s, c: c.c }; }
  return { ok: true, rec: matchRecord(full) };
}
// A fresh match for a room: the names, the mini-games and the time per turn from the lobby.
export function newOnlineMatch(setup, rng, id, now, skip) {   // now: server time (a Super Chaos match's first round is timed from it); skip: the words its players were dealt lately (core/recentwords.js)
  const st = newState(rng);
  st.setup = Object.assign(defaultSetup(), setup || {}, { mode: 'online' });
  if (setup && setup.games) st.setup.games = Object.assign({}, st.setup.games, setup.games);
  if (skip) st.skip = skip;
  if (!startMatch(st, rng, st.setup.chaos ? scTypes() : null)) return null;
  if (st.setup.chaos) startChaosOnline(st, rng, now || 0);      // Super Chaos: simultaneous rounds (core/chaos.js)
  st.id = id; st.seq = 0; st.recent = [];
  return matchRecord(st);
}
// Super Chaos in a friend room (the record is the round's one truth: core/chaos.js). A player's move for this
// round, sent in once it is over on their phone (scMoveOf); the second one in settles the round on the record,
// its recap starting a moment ahead (now: server time), on the mover's phone once its own result has played
// (lead, ms). A move in after the deadline still counts while the round is unsettled.
export function applyChaosSubmit(rec, side, mv, rng, now, lead) {
  const st = rec.state, sc = st.sc;
  if (!sc || !sc.online) return { ok: false, reason: 'bad' };
  if (st.winner) return { ok: false, reason: 'over' };
  if (side !== 'X' && side !== 'O' || !mv || mv.side !== side) return { ok: false, reason: 'bad' };
  if (mv.round !== sc.round) return { ok: false, reason: 'round' };
  if (sc.moves && sc.moves[side]) return { ok: false, reason: 'moved' };   // one move a round: a second is refused, whatever it holds
  if (sc.deadline == null) return { ok: false, reason: 'recap' };   // (the round has not begun: its recap is playing)
  const sq = Number.isInteger(mv.square) ? st.squares[mv.square] : null;   // the move must be in an open square of the game it says
  if (!sq || sq.owner || !mv.mini || mv.mini.type !== sq.mini.type || !Array.isArray(mv.steps)) return { ok: false, reason: 'bad' };
  const full = fullState(rec);
  full.sc.moves = Object.assign({}, full.sc.moves, { [side]: JSON.parse(JSON.stringify(mv)) });
  const both = full.sc.moves.X && full.sc.moves.O;
  const rc = both ? chaosResolveOnline(full, rng, now || 0, { [side]: lead || 0 }) : null;
  if (both && !rc) return { ok: false, reason: 'bad' };
  full.seq = (full.seq || 0) + 1;                                // (a change the phones notice)
  return { ok: true, rec: matchRecord(full), resolved: !!rc };
}
// The round's deadline has passed: a side not in has missed the round (nothing is played for it), and the
// round settles. Either phone may call it (the first to, past the deadline and the grace for the other phone
// to send a move it finished in time); refused before then, or once the round is settled.
export function applyChaosDeadline(rec, now, rng) {
  const st = rec.state, sc = st.sc;
  if (!sc || !sc.online) return { ok: false, reason: 'bad' };
  if (st.winner) return { ok: false, reason: 'over' };
  if (sc.deadline == null) return { ok: false, reason: 'recap' };
  if (now < sc.deadline + SC_ONLINE.graceMs) return { ok: false, reason: 'early' };
  const full = fullState(rec);
  full.sc.moves = Object.assign({}, full.sc.moves);
  for (const side of ['X', 'O']) if (!full.sc.moves[side]) full.sc.moves[side] = { round: sc.round, side, square: null, missed: true };
  const rc = chaosResolveOnline(full, rng, now);
  if (!rc) return { ok: false, reason: 'bad' };
  full.seq = (full.seq || 0) + 1;
  return { ok: true, rec: matchRecord(full), resolved: true };
}
// The recap is over on a phone (side): the next round begins on the record, its deadline from now (server
// time), once both phones are through it, or once one has waited readyWaitMs for the other (a phone gone).
// Until then the record keeps who is through (sc.ready: when); 'waiting' writes nothing.
export function applyChaosBegin(rec, now, side) {
  const st = rec.state, sc = st.sc;
  if (!sc || !sc.online || st.winner) return { ok: false, reason: 'bad' };
  if (sc.deadline != null) return { ok: false, reason: 'begun' };
  const full = fullState(rec), r = scReady(full.sc, now, side);
  if (!r.ok) return r;
  full.seq = (full.seq || 0) + 1;
  return { ok: true, rec: matchRecord(full), begun: r.begun };
}
// A side through the recap (or none: the sweep's look) on the round's record sc: the round begins once both are,
// or one has waited too long. { ok, begun } or { ok: false, reason: 'waiting' } (nothing changed).
export function scReady(sc, now, side) {
  const ready = Object.assign({}, sc.ready), was = JSON.stringify(ready);
  if ((side === 'X' || side === 'O') && !ready[side]) ready[side] = now;
  const at = Object.values(ready);
  if ((ready.X && ready.O) || (at.length && now >= Math.min(...at) + SC_ONLINE.readyWaitMs)) { sc.deadline = now + sc.limit * 1000; sc.began = now; sc.ready = null; return { ok: true, begun: true }; }
  if (JSON.stringify(ready) === was) return { ok: false, reason: 'waiting' };
  sc.ready = ready;
  return { ok: true, begun: false };
}
// A phone that has been waiting a while reads the record afresh (net/chaos.js scResync: by HTTP, past a
// connection that may be dead without the SDK knowing yet). What the fresh record tells it: apply, the record has
// moved on past what its listener holds (hand it over, and drop the connection so the listener catches up);
// resend, its own move for this round is not on the record (a send that never got there: sent again). loc: the
// phone's own round (sc), have: the record its listener holds, fresh: the record just read.
export function scResyncPlan(loc, me, have, fresh) {
  const fs = fresh && fresh.state, hs = have && have.state;
  if (!fs || !fs.sc || !fs.sc.online) return { apply: false, resend: false };
  const apply = !hs || fs.id !== hs.id || (fs.seq || 0) > (hs.seq || 0);
  const sc = fs.sc, mine = !!(sc.moves && sc.moves[me]);
  const resend = !!loc && !!loc.online && !!loc.me && loc.round === sc.round && !sc.recap && sc.deadline != null && !mine && !fs.winner;
  return { apply, resend };
}
// The server's look at a friend room's match, whether or not either phone is open (functions/index.js: the
// deadline check on every write and the sweep each minute). Being away never pauses a turn or a round:
// Classic, a turn past its deadline is missed (applyOnlineTimeout; its start counted at the latest when the
// replay before it would be over, startBy); Super Chaos, a round past its deadline and grace settles with no
// move for a side not in (applyChaosDeadline), and a recap neither phone gets through begins the next round
// (after SC_ROOM.recapMaxMs, or the wait for a phone gone). A second miss in a row ends the match as a forfeit.
export const SC_ROOM = { recapMaxMs: 90000, classicGraceMs: 4000 };
export function roomDue(rec) {
  const st = rec && rec.state;
  if (!st || st.winner) return null;
  const sc = st.sc;
  if (sc && sc.online) {
    if (sc.deadline != null) return sc.deadline + SC_ONLINE.graceMs;
    if (!sc.recap) return null;
    const at = Object.values(sc.ready || {}), gone = (sc.recap.at || 0) + SC_ROOM.recapMaxMs;
    return at.length ? Math.min(gone, Math.min(...at) + SC_ONLINE.readyWaitMs) : gone;
  }
  const dl = clockDeadline(st.timer);
  return dl == null ? null : dl + SC_ROOM.classicGraceMs;   // (a phone open fires at the deadline itself; the server a moment later)
}
export function applyRoomSweep(rec, now, rng) {
  const due = roomDue(rec);
  if (due == null || now < due) return { ok: false, reason: 'early' };
  const st = rec.state, sc = st.sc;
  if (sc && sc.online) {
    if (sc.deadline != null) return applyChaosDeadline(rec, now, rng);
    const full = fullState(rec);
    full.sc.deadline = now + full.sc.limit * 1000; full.sc.began = now; full.sc.ready = null;   // the recap left unfinished: the next round begins, timed from now
    full.seq = (full.seq || 0) + 1;
    return { ok: true, rec: matchRecord(full), begun: true };
  }
  const r = applyOnlineTimeout(rec, rng);
  if (!r.ok) return r;
  armClock(r.rec.state, r.entries, now);   // (as a phone's own timeout write: ui/clock.js fireTimeout)
  return r;
}
// A player gives up the match (leaving a matchmaking game through the menu): the other side wins.
export function applyOnlineResign(rec, side, how) {
  const full = fullState(rec);
  if (full.winner) return { ok: false, reason: 'over' };
  if (side !== 'X' && side !== 'O') return { ok: false, reason: 'bad' };
  full.winner = other(side); full.winLine = null; full.winReason = 'resign'; full.resigned = side;
  if (how === 'drop') full.quitBy = 'drop';
  full.lock = null; full.pick = null; full.pickSq = null;
  if (full.timer) { full.timer.deadline = null; full.timer.for = null; }
  return { ok: true, rec: matchRecord(full) };
}

// A local match left through the menu: it ends as a loss for the side that left.
export function resignLocal(state, side) {
  if (state.winner || (side !== 'X' && side !== 'O')) return false;
  state.winner = other(side); state.winLine = null; state.winReason = 'resign'; state.resigned = side; state.counts = null;
  state.lock = null; state.flash = null; state.done = null; state.spot = null;
  return true;
}
