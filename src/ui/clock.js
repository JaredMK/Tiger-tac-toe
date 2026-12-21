// The turn clock on screen: one deadline a turn, counted the same on both phones; timeouts.
import { liveTick } from '../net/live.js';
import { render } from './render.js';
import { incoming, leftText, sentTick } from '../net/social.js';
import { checkDailyCodes, seeking } from '../net/daily.js';
import { applyOnlineTimeout } from '../core/records.js';
import { armClock, clockDeadline, clockLeft as timesLeft, isDaily, matchClock, turnLimit } from '../core/timer.js';
import { SND } from '../audio/sound.js';
import { call, connected, fb, serverNow } from '../net/connect.js';
import { fireTimeoutMM, isMM, search } from '../net/matchmaking.js';
import { parseMatch, room, setTimeoutBusy, timeoutBusy } from '../net/room.js';
import { RNG, state } from './app.js';
import { startFx } from './fx.js';
import { scClockLeft, scTick } from './chaos.js';
import { runDraft, runEnd } from './runner.js';
import { dismissFlash, flashLeft } from './turns.js';
import { repActive } from './replay.js';
import { physPendOn } from './physics.js';
import { spotTimer, flashTimer, setSpotTimer } from './app.js';
import { devError } from '../net/tracking.js';
import { applyPending } from '../net/room.js';

/* ----- the turn clock: a deadline in server time on the record, so both phones count the same; either may call it ----- */
// The clock's last ten seconds: a woodblock a second, and for the last three a higher one that climbs a step each
// second (E, G, A: the palette's key), so the end is heard coming.
const TICK_UP = { 3: 1, 2: 2 ** (3 / 12), 1: 2 ** (5 / 12) };
function clockTick(sec) { if (sec <= 3) SND.play('tickLoud', { rate: TICK_UP[sec] || 1 }); else SND.play('tickSoft'); }
export function clockLeft() {
  if (state.sc) return scClockLeft();                         // Super Chaos: the round's clock (this phone's, in a friend room too)
  const t = state.timer, dl = clockDeadline(t);                 // (not started yet: the full time shows until this turn's player has seen the move before it)
  if (dl == null) return null;
  return Math.max(0, Math.min(turnLimit(t) * 1000, dl - serverNow()));   // (this turn's time: the match's, or its game's once opened)
}
// A daily game's attempt under way (Start tapped: core/timer.js dailyLapse): the clock shows the attempt's own minutes.
export const attemptClock = () => !!(state.online && state.online.mode === 'daily' && state.timer && state.timer.lapse != null && !state.winner);
export function clockText() {
  const left = clockLeft();
  if (left == null && state.sc) return state.sc.online ? fmtClock(state.sc.limit * 1000) : '';   // (against the computer a round has no clock)
  if (left == null) return state.timer && state.timer.limit ? fmtClock(turnLimit(state.timer) * 1000) : '';
  return fmtClock(left);
}
// A match clock's increment, seen as it lands: the clock that was on the move hands over (the record's timer.for changes
// sides), and the mover's clock shows "+5" (turnbar.js .pinc). Once per move, from the record's change; none on a first
// look at a match (a reload, a reconnect).
let incSeen = null;
export let incShow = null;                             // { key, side, n }: the "+N" on show
function incCheck() {
  const t = state.timer;
  if (!state.online || !matchClock(t)) { incSeen = null; return; }
  const was = incSeen;
  incSeen = { id: state.id, for: t.for, moves: state.moves };
  if (!was || was.id !== state.id || !was.for || !t.for || was.for === t.for || !t.inc || state.winner) return;
  const key = `${state.id}:${state.moves}:${was.for}`;
  incShow = { key, side: was.for, n: t.inc };
  startFx('inc', key);
  import('./render.js').then(m => m.render()).catch(() => {});
}
// A match clock's two times left now (ms), both phones counting the same from the record (server time); null without one.
export function matchLeft() { return matchClock(state.timer) ? timesLeft(state.timer, serverNow()) : null; }
export function fmtClock(ms) { const sec = Math.ceil(ms / 1000); return sec >= 3600 ? `${Math.floor(sec / 3600)}h ${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}m` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }   // (a daily game's day: hours and minutes)
// The clock for the turn just started: the time limit, plus what the move just made takes to play
// back, so the countdown is seen to begin once the animation is over.
// Runs four times a second: keeps the clock on screen current and, online, calls time when it is up.
let tickSec = null;
export function tick() {
  stuckWatch(); liveTick(); socialTick();
  const w = search.on && document.getElementById('mmwait');
  if (w) w.textContent = fmtClock(Date.now() - search.since);
  const dw = state.screen === 'dseek' && seeking && document.getElementById('dswait');   // (Random opponent's daily search: its clock)
  if (dw) dw.textContent = fmtClock(Math.max(0, Date.now() - (seeking.at || Date.now())));
  const el = document.getElementById('clock');
  if (el) {
    const left = clockLeft();
    el.textContent = clockText();
    el.classList.toggle('low', left != null && left <= 10000);
    el.classList.toggle('att', attemptClock());
    el.classList.toggle('held', !!state.online && !connected);
    if (left != null && left <= 10000 && left > 0) { const sec = Math.ceil(left / 1000); if (sec !== tickSec) { tickSec = sec; clockTick(sec); } }
    else tickSec = null;
  }
  incCheck();
  const ml = matchLeft();
  if (ml) for (const p of ['X', 'O']) {                           // a match clock: both players' times, the one on the move counting down
    const e = document.getElementById('pclk-' + p);
    if (!e) continue;
    const on = p === state.turn && !state.winner;
    e.textContent = fmtClock(ml[p]);
    e.classList.toggle('on', on); e.classList.toggle('low', on && ml[p] <= 30000); e.classList.toggle('held', !!state.online && !connected);
    if (on && ml[p] <= 10000 && ml[p] > 0) { const sec = Math.ceil(ml[p] / 1000); if (sec !== tickSec) { tickSec = sec; clockTick(sec); } }
  }
  const wl = document.querySelector('.wband .wleft');
  if (wl) wl.textContent = fmtClock(clockLeft() || 0);          // the waiting band's countdown (board.js)
  const sl = state.sc && document.querySelector('.scleft');
  if (sl) sl.textContent = fmtClock(clockLeft() || 0);          // Super Chaos in a friend room: the countdown by "Waiting for…" (the record's clock)
  if (runDraft && runDraft.phase === 'run' && clockLeft() != null && clockLeft() <= 0) runEnd(true);   // a run under way when the turn's time is up: it ends there, the distance saved
  if (state.sc) { scTick(); return; }                             // Super Chaos: the round's time up, the game's timeout rule
  if (!state.online || !fb || !connected || !room || !room.match || timeoutBusy || state.online.joined === false) return;
  const rec = clockRec(room.match);
  if (!rec) return;
  const st = rec.state, t = st.timer;
  if (isMM() && !st.winner && st.turn !== state.online.me && !isDaily(t)) nudgeMM();   // (a daily game: no bot and no 2-minute drop, so nothing to nudge while the other side has a day to move)
  const dl = clockDeadline(t);
  if (dl == null || st.winner || serverNow() < dl) return;
  fireTimeout(st.seq, dl);
}
// The record parsed once per change, not four times a second (a match left open for hours on a daily turn).
let recSrc = null, recVal = null;
function clockRec(m) {
  if (!m || m.state !== recSrc) { recSrc = m ? m.state : null; recVal = parseMatch(m); }
  return recVal;
}
// A matchmaking game, the other side on the move: a word to the server every few seconds, which keeps
// its own timings for the game going.
let nudgeAt = 0;
const NUDGE_MS = 2500;
function nudgeMM() {
  if (Date.now() - nudgeAt < NUDGE_MS) return;
  nudgeAt = Date.now();
  call('tick', { game: state.online.game }).catch(() => {});
}
// The deadline passed: the player on the move misses the turn (core/board.js timeoutMove: nothing is played for
// them; a second miss in a row loses), written once whichever phone gets there first.
async function fireTimeout(seq, deadline) {
  if (isMM()) fireTimeoutMM(seq, deadline);                      // (every online match is the server's: it checks the deadline itself)
}
export let timeoutTry = { key: null, at: 0 };       // a matchmaking game's last call for time (at most every 2 s)

// Setters for the names other modules reassign (an imported name is read-only there).
export function setTimeoutTry(v) { timeoutTry = v; }

// A result (state.flash) or a square's glow (state.spot) left on show with nothing to end it: its timer gone (a timer chain
// broken while the page was in the background, an exception in a view) would leave every tap refused for good (ui/input.js
// waits for the result to clear). Online, after STUCK_MS past its end with no replay, shot or timer pending, it is cleared
// as its timer would have, the match log told (devError 'stuck': the admin's Match inspector), and the record read again.
export const STUCK_MS = 4000;
let stuckSince = 0;
function stuckWatch() {
  if (state.sc) { stuckSince = 0; return; }                    // (local play too: a result whose timer died while the app was put away)
  const flashStuck = !!state.flash && !state.flash.live && !flashTimer && !repActive() && !physPendOn() && flashLeft() <= 0;
  const spotStuck = !!state.spot && !spotTimer;
  if (!flashStuck && !spotStuck) { stuckSince = 0; return; }
  if (!stuckSince) { stuckSince = Date.now(); return; }
  if (Date.now() - stuckSince < STUCK_MS) return;
  stuckSince = 0;
  devError('stuck', `${flashStuck ? 'flash ' + (state.flash.type || '') + ' ' + (state.flash.kind || '') : 'spot'} screen=${state.screen} turn=${state.turn}`);
  if (spotStuck) { state.spot = null; setSpotTimer(null); }
  if (flashStuck) dismissFlash(); else applyPending();
}

// The social screens' clocks (a challenge's 5 minutes: ui/screens/social.js .sotime): their text in place, and the
// challenger's wait told when it runs out (net/social.js sentTick).
function socialTick() {
  const t = Date.now();
  sentTick(t);
  if (state.screen === 'games' && document.querySelector('.dgcode')) checkDailyCodes();   // (a daily code still open on Active Games: is it still? At most every 5 s)
  for (const el of document.querySelectorAll('.sotime[data-exp]')) { const v = leftText(Number(el.dataset.exp) - t); if (el.textContent !== v) el.textContent = v; }
  if (incoming(t).length !== shownIn) { shownIn = incoming(t).length; render(); }   // (a challenge past its time leaves the banner and the lists)
}
let shownIn = 0;
