// Online moves: the server's move function (every online match, Find Match's and a friend room's, is the server's);
// instant moves shown at once and rolled back if refused.
import { playMove } from '../core/board.js';
import { applyOnlineMove } from '../core/records.js';
import { isRace } from '../core/race.js';
import { GAMES, rulesOf } from '../games/index.js';
import { makeRng } from '../core/random.js';
import { PHYS_TYPES, physicsReady } from '../games/shared/physics.js';
import { setTriviaFlip, triviaFlip } from '../games/trivia/view.js';
import { SND } from '../audio/sound.js';
import { call, connected, fb } from './connect.js';
import { isMM, recheckGame } from './matchmaking.js';
import { onSending, sendMove, sending } from './sendmove.js';
import {
  blocked, cantMove, moveTimer, moveWait, parseMatch, presentEntry, remoteTurn, room, setMoveWait, setPresentingSeq, showLatest
} from './room.js';
import { N, RNG, commit, flashTimer, holdTimer, noticeTimer, setFlashTimer, setHoldTimer, setNoticeTimer, state } from '../ui/app.js';
import { startFx } from '../ui/fx.js';
import { render } from '../ui/render.js';
import { physDrop, physLaunch } from '../ui/physics.js';
import { repTake } from '../ui/replay.js';
import { playFlash } from '../ui/turns.js';
import { devStep, matchLog } from './tracking.js';
import { scRequest } from './chaos.js';
import { noteNet } from '../ui/turnbar.js';

// ---------- moves: a request to the server ----------
// a move request from this phone, or the move itself when the game is played here
export function attemptMove(m) {
  if (state.online) devStep('move');                               // online this is a request, still subject to the server's decision
  const rep = repTake();                                          // this phone's inputs before the move: they ride with it, for the other side's replay
  if (state.online && state.sc) { scRequest(state.zoom, m, rep); return true; }   // Super Chaos online: the server plays it (net/chaos.js)
  if (state.online) { dbMove(state.zoom, m, rep); return true; }
  const r = playMove(state, state.zoom, m, RNG, { rep, at: Date.now() });   // (at: the square's time, core/board.js sqEntry)
  if (r.ok) { devStep('move'); playFlash(); commit(); } else SND.play('error');
  return r;
}
// ---- instant moves: your own move shows at once, and the server still decides ----
// A move the phone can work out from what it can see (tic-tac-toe, Four in a Row, Hex, Hexapawn) is checked by the
// same rules the server runs, and shown straight away; the server's record then confirms it, or corrects it. A
// move the server refuses is taken back, with a note. The mini-games whose result is hidden or random are sent
// as before, and show their result when the server has it.
// December 2026: every move the phone can work out alone is shown at once, not only those four: a game with nothing
// hidden (no secret, no per-side part, not a race square), neither a physics shot (shotPredict, below) nor a real-time
// attempt (played live already), whose move comes out the same under two different draws of chance (Districts, Roads,
// Flood, Takeover, a Backgammon turn, a Dice Combo claim, a Shut the Box flip...). A move that rolls, spins or deals is
// left to the server, as before, its control shown pressed until the record lands.
const PREDICT = ['ttt', 'c4', 'hex', 'hexapawn'];
export let predicted = null;                            // { seq, entry, squares, state }: the move shown here, not yet confirmed (state: the match as it stands after it)
function predictable(mini) {
  if (PREDICT.includes(mini.type)) return true;
  const R = rulesOf(mini.type), meta = (GAMES[mini.type] || {}).meta || {};
  return !!R && !R.secret && !R.hide && !R.sidePart && !meta.realTime && !PHYS_TYPES.includes(mini.type) && !isRace(mini);
}
function predictMove(i, m, rep) {
  const sq = state.squares && state.squares[i];
  if (!sq || !state.online || !predictable(sq.mini)) return null;
  if (state.squares.some(s => !s.owner && s.mini && typeof (rulesOf(s.mini.type) || {}).boardTick === 'function' && s.mini.holder)) return null;   // a live bomb on the board (Hot Potato) ticks by chance as every turn ends: the server's roll is the one shown
  const rec = parseMatch(room && room.match);
  if (!rec) return null;
  let r = null, r2 = null;
  try { r = applyOnlineMove(Object.assign({ secrets: {} }, rec), state.online.me, i, m, makeRng('pa'), { rep }); } catch (e) { return null; }
  if (!r.ok) return PREDICT.includes(sq.mini.type) ? { ok: false, reason: r.reason } : null;   // (refused here: the four sure games say so at once; the others let the server judge)
  if (r.entries[0] && r.entries[0].kind === 'draw') return null;   // a draw deals the square a random new game: the server's draw is the one shown
  if (!PREDICT.includes(sq.mini.type)) {                           // chance in it: left to the server
    try { r2 = applyOnlineMove(Object.assign({ secrets: {} }, parseMatch(room.match)), state.online.me, i, m, makeRng('pb'), { rep }); } catch (e) { return null; }
    if (!r2 || !r2.ok || JSON.stringify(r2.rec.state.squares) !== JSON.stringify(r.rec.state.squares) || JSON.stringify(r2.entries) !== JSON.stringify(r.entries)) return null;
  }
  return { ok: true, seq: r.rec.state.seq, entry: r.entries[0], squares: JSON.stringify(r.rec.state.squares), rec: r.rec };
}
// The move on its way, until the server's record shows it (net/room.js applyMatch lets this phone go on from then: the
// call's own answer can come later, after the server's log writes).
export let sendSeq = null, moveTok = 0;
export function moveSeen(st) {
  if (sendSeq == null || !st || st.seq <= sendSeq || !moveWait) return false;
  if (!(st.recent || []).some(e => e.seq > sendSeq && e.by === state.online.me)) return false;
  sendSeq = null; setMoveWait(null); clearTimeout(moveTimer);
  return true;
}
// ---- physics shots: played here at once, and the server still decides ----
// Mini Golf, Pool and Bowling online: the shot is worked out here exactly as the server will work it out (the same
// rules and simulation on the same record), and its motion plays at once (ui/physics.js physLaunch) while the move goes
// to the server; the server's record then takes it over (physJoin), and its result is the one shown. The entry the
// server would make, or null (not a physics square, or refused here: then it is only sent, as before).
export function shotPredict(rec, me, i, m, rng) {
  const sq = rec && rec.state && Array.isArray(rec.state.squares) ? rec.state.squares[i] : null;
  if (!sq || !sq.mini || !PHYS_TYPES.includes(sq.mini.type) || !physicsReady()) return null;
  let r = null;
  try { r = applyOnlineMove(Object.assign({}, rec, { secrets: {} }), me, i, m, rng || makeRng('shot'), {}); } catch (e) { return null; }   // (a throwaway rng: a square reset by it is the server's to deal)
  const e = r && r.ok && r.entries && r.entries[0];
  return e && e.by === me && e.phys && e.phys.rec ? e : null;
}
function launchShot(i, m) {
  if (!state.online || state.sc || !room) return false;
  const e = shotPredict(parseMatch(room.match), state.online.me, i, m);
  return !!e && physLaunch(i, e.by, e.phys);
}
// The server refused the move, or could not be reached: the board goes back to what the server last showed.
function rollbackMove(reason) {
  physDrop();                                             // (a physics shot playing here: taken back)
  const shown = !!predicted;
  predicted = null;
  for (const t in GAMES) { const v = GAMES[t].view; if (v && v.refused) v.refused(); }   // (a view already showing its own move takes it back: Gem Swap)
  moveRejected(reason);
  if (shown && room && room.match) {
    clearTimeout(flashTimer); setFlashTimer(null); clearTimeout(holdTimer); setHoldTimer(null); setPresentingSeq(null);
    const last = parseMatch(room.match);
    if (last) showLatest(last.state);   // (the state the server last confirmed)
  }
}
let recheckT = null;
export function stopMoves() {
  clearTimeout(recheckT);
  predicted = null; sendSeq = null; moveTok++;
  physDrop(true);
}
export const RECHECK_MS = 1500, RECHECKS = 6;           // a move the server took and the record still does not show after this: read it again (net/matchmaking.js recheckGame), up to RECHECKS times
export let tapEl = null;                                // the control just tapped (set by the tap, read by dbMove)
export async function dbMove(i, m, rep) {
  const pressed = tapEl; tapEl = null;
  if (cantMove() || !fb || !room || i == null) { tapHeld(i); return false; }   // (never silently: the player hears and reads why, and the match log keeps it)
  setMoveWait(Date.now());
  const shot = isMM() && launchShot(i, m);                       // a physics shot: its motion from now, the server's result to come
  if (isMM() && pressed && !shot) pressed.classList.add('pend'); else render();   // online: the press shows on the control at once (no redraw until the server answers)
  if (!isMM()) { setMoveWait(null); render(); return false; }   // (a lobby: no match to move in)
  const pr = shot ? null : predictMove(i, m, rep);               // the server checks and makes the move
  if (pr && !pr.ok) { setMoveWait(null); moveRejected(pr.reason); render(); return true; }   // refused by the rules here: nothing is sent
  if (pr) { predicted = { seq: pr.seq, entry: pr.entry, squares: pr.squares, state: pr.rec.state }; presentEntry(pr.rec.state, pr.entry, []); }   // shown now
  const tok = ++moveTok; sendSeq = (parseMatch(room.match) || { state: { seq: 0 } }).state.seq;
  const sent = sendSeq, o = state.online, game = o.game;
  const current = () => state.online === o && o.game === game && tok === moveTok;
  // The move waits for its answer however long the line takes (net/sendmove.js sends it again until the server has it), and
  // the controls stay shut until the record shows it: a board from before the move never asks for it a second time.
  let r = null, err = null;
  try { r = await sendMove(Object.assign({ game, square: i, move: m, seq: sent }, rep ? { rep } : {})); } catch (e) { err = e; }
  if (!current()) return true;
  if (r && r.ok) { if (sendSeq === sent) awaitRecord(sent, current); return true; }
  rollbackMove(err ? 'network' : r.reason);
  matchLog({ k: 'reject', q: i, why: err ? String(err.code || err.message || 'network').slice(0, 60) : r.reason || 'refused' });
  if (err || !['notword', 'notallowed'].includes(r.reason)) recheckGame('refused');   // (a refusal may be a stale board: read the record again)
  freeMove();
  return true;
}
function freeMove() { sendSeq = null; clearTimeout(recheckT); clearTimeout(moveTimer); setMoveWait(null); render(); }
// Taken by the server, but not on the record here yet (a quiet socket?): read again until it is (moveSeen frees the
// controls as it lands), then let go all the same.
const recordHas = sent => { const st = room && room.match ? (parseMatch(room.match) || {}).state : null; return !!(st && st.seq > sent && (st.recent || []).some(e => e.seq > sent && e.by === state.online.me)); };   // the record as last received, shown yet or not
function awaitRecord(sent, current, n = 0) {
  clearTimeout(recheckT);
  recheckT = setTimeout(() => {
    if (!current() || sendSeq !== sent) return;
    if (n >= RECHECKS) { freeMove(); return; }
    if (!recordHas(sent)) recheckGame('unseen');   // (here already, waiting its turn behind a move still playing, net/matchmaking.js onGameValue: nothing to read again, no socket to bounce)
    awaitRecord(sent, current, n + 1);
  }, n ? 2 * RECHECK_MS : RECHECK_MS);
}
// A match opened while a move made in it is still going out (left for the menu, or the app closed, before the server
// answered): the controls wait for that move too (net/matchmaking.js onGameValue).
export function joinSending(st) {
  const o = state.online, s = isMM() ? sending(o.game) : null;
  if (!s || moveWait || predicted || !st || st.winner || st.turn !== o.me || s.data.seq !== st.seq) return;
  const sent = s.data.seq, tok = ++moveTok, current = () => state.online === o && o.game === s.data.game && tok === moveTok;
  sendSeq = sent; setMoveWait(Date.now());
  s.promise.then(r => { if (!current()) return; if (r.ok) { if (sendSeq === sent) awaitRecord(sent, current); } else { recheckGame('refused'); freeMove(); } },
    () => { if (current()) freeMove(); });
}
onSending(() => { if (state.online) { noteNet(); render(); } });
// A tap the phone could not send (the move before still on its way, the other side on the move, the line down): the error
// sound and a short note say so, and the match log keeps why (the admin's Match inspector), so a tap never just dies.
// (The controls are disabled while the phone is blocked, so this is the odd tap that lands between a change and its redraw.)
let heldAt = 0;
function tapHeld(i) {
  const why = !fb || !room ? 'no-match' : moveWait ? 'sending' : !connected ? 'offline' : remoteTurn() ? 'their-turn' : 'blocked';
  if (Date.now() - heldAt > 400) { heldAt = Date.now(); SND.play('error'); showNotice(why === 'sending' ? 'Still sending your last move…' : why === 'offline' ? 'No connection' : why === 'their-turn' ? (state.online && state.online.mode === 'daily' ? `${N(state.turn)}'s turn` : `Waiting for ${N(state.turn)}`) : 'Not now', 1200); }
  matchLog({ k: 'note', what: 'tap', q: i, why, turn: state.turn, scr: state.screen });
}
export function moveRejected(reason) {
  SND.play('error');
  if (reason === 'notword') showNotice('Not a word', 1200);
  else if (reason === 'notallowed') showNotice('Not allowed', 1200);
  else if (reason === 'network') showNotice('No connection', 1200);
  else showRefused("Move didn't go through");
}
// A move the server refused, on any game screen: a short note under the top bar, and it goes.
export let refusedNote = null, refusedTimer = null;
function showRefused(text) {
  refusedNote = text; render();
  clearTimeout(refusedTimer); refusedTimer = setTimeout(() => { refusedNote = null; render(); }, 1600);
}
// A short note (a word that is not one, no connection, a copied link): it pops up, once, as it is shown.
export let noticeSeq = 0;
export function showNotice(text, ms) {
  state.notice = text; noticeSeq += 1; startFx('notice', noticeSeq);
  render();
  clearTimeout(noticeTimer); setNoticeTimer(setTimeout(() => { state.notice = null; render(); }, ms));
}
// Trivia online: the question turned up in the room (the server, or the room's own record), for both phones.
export async function dbReveal(i) {
  if (blocked() || !fb || !room || !isMM()) return;
  const o = state.online, game = o.game;
  setMoveWait(Date.now()); render();
  let ok = false;
  try { const r = await call('move', { game, square: i, kind: 'reveal' }); ok = !!(r && (r.data || r).ok); } catch (e) { /* nothing to show */ }
  if (state.online !== o || o.game !== game) return;
  setMoveWait(null);
  if (ok) { setTriviaFlip({ sq: i, at: performance.now() }); SND.play('reveal'); }
  render();
}
// Headcount, Flash, Snapshot, Sky Hop, Scoop Stack, Pinball: Start, on the server first (Classic: move with kind
// 'start'; Super Chaos: scStart). It holds the player to the square and times the round or the attempt from its own
// clock (core/verify.js); an attention game's round, the server's until now, comes back with its answer (r.round).
export async function dbStart(i) {
  if (!fb || !room || !isMM()) return { ok: true };
  const o = state.online, game = o.game;
  try {
    const r = await call(state.sc ? 'scStart' : 'move', Object.assign({ game, square: i }, state.sc ? {} : { kind: 'start' }));
    if (state.online !== o || o.game !== game) return null;
    return r && typeof r === 'object' ? r : { ok: false, reason: 'network' };
  } catch (e) { return state.online === o && o.game === game ? { ok: false, reason: 'network' } : null; }
}
// A game with time of its own opened on this phone's turn (meta.js turnSecs: runners, Sky Hop, Echo, Risky Rolls...):
// the server gives the turn that time and holds it to the square (core/timer.js turnOpen; shown here at once).
export async function dbOpen(i) {
  if (!fb || !room || !isMM() || state.sc) return;
  try { await call('move', { game: state.online.game, square: i, kind: 'open' }); } catch (e) { /* the turn keeps the match's time */ }
}
// The other side's turn has played back here (or was skipped): this player's turn clock starts now (the server's
// applyOnlineGo; it never starts later than its own fallback, startBy). Once a turn: `key` the match and its move count.
let goSent = null;
export async function dbGo(key) {
  if (!fb || !isMM() || state.sc || !state.online.game || goSent === key) return;
  goSent = key;
  try { await call('move', { game: state.online.game, kind: 'go' }); } catch (e) { /* the server's fallback starts it */ }
}
export async function dbPick(i, card) {
  if (blocked() || !fb || !room || !isMM()) return;
  const o = state.online, game = o.game;
  setMoveWait(Date.now()); render();
  try { await call('move', { game, square: i, kind: 'pick', card }); } catch (e) { /* nothing to show */ }
  if (state.online !== o || o.game !== game) return;
  setMoveWait(null); render();
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setMoveRejected(v) { moveRejected = v; }
export function setPredicted(v) { predicted = v; }
export function setTapEl(v) { tapEl = v; }
