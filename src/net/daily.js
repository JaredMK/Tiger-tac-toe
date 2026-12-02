// Daily games on the page (December 2026, docs/daily-games-design.md): a day a move, many at once. The list is the server's
// (daily/{uid}/{game}: functions/socialRules.js dailyEntry, kept with every change to a game; this player writes only `seen`,
// the moves they have seen played back); a game is opened from it as Resume match opens one (net/matchmaking.js enterGame),
// the other side's moves since `seen` played back once, condensed (net/room.js applyMatch); leaving one is never a
// resignation (Your games); the in-game menu's Resign is. Never a live layer, never the 2-minute offline rule (the server's).
import { fb } from './connect.js';
import { connectQuiet } from './accounts.js';
import { enterGame } from './matchmaking.js';
import { presenceDown, stopLobby, stopListening } from './room.js';
import { setMenuOpen, setMenuStep, setMenuNote, commit, state } from '../ui/app.js';
import { newTimer } from '../core/timer.js';
import { render } from '../ui/render.js';

export const DAILY_KEEP_MS = 14 * 86400 * 1000;
export let daily = {};                                        // game id -> its entry
let uidNow = null;
export function dailyReset() { daily = {}; uidNow = null; }
export function listenDaily(uid) {
  uidNow = uid;
  return [fb.m.onValue(fb.m.ref(fb.db, `daily/${uid}`), s => { daily = s.val() || {}; render(); }, () => {})];
}
const list = () => Object.entries(daily || {}).map(([id, g]) => Object.assign({ id }, g || {}));
export const now = () => Date.now();
// The three groups: on my turn (the soonest deadline first), on theirs (the latest move first), finished lately.
export function dailyGroups(t = now()) {
  const all = list();
  return {
    mine: all.filter(g => !g.over && g.turn === 'me').sort((a, b) => (a.dl || 0) - (b.dl || 0)),
    theirs: all.filter(g => !g.over && g.turn !== 'me').sort((a, b) => (b.upd || 0) - (a.upd || 0)),
    done: all.filter(g => g.over && t - (g.over.at || 0) < DAILY_KEEP_MS).sort((a, b) => (b.over.at || 0) - (a.over.at || 0)),
  };
}
export const dailyWaiting = () => list().filter(g => !g.over && g.turn === 'me').length;
export const dailyAny = () => list().length > 0;
export const isDailyMatch = () => !!(state.online && state.online.kind === 'mm' && state.online.mode === 'daily');
// The next game waiting on me, other than the one on screen.
export function dailyNext() {
  const here = state.online && state.online.game;
  return dailyGroups().mine.find(g => g.id !== here) || null;
}
// "5h left", "42m left", "2d left".
export function leftText(ms) {
  if (ms == null) return '';
  const m = Math.max(0, Math.floor(ms / 60000));
  return m >= 2880 ? `${Math.floor(m / 1440)}d left` : m >= 60 ? `${Math.floor(m / 60)}h left` : `${m}m left`;
}
// "moved 2h ago", "moved just now".
export function agoText(t, at) {
  const m = Math.max(0, Math.floor((t - (at || t)) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 2880 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
}

// Open one: from the list, a push, Next game. A live match under way is never left by this (the caller asks first).
export async function openDaily(id) {
  const g = daily[id];
  if (!g) { if (!(await connectQuiet())) return; }
  const e = daily[id];
  if (!e || (e.side !== 'X' && e.side !== 'O')) { setMenuNote('That game is no longer there.'); state.screen = 'games'; commit(); return; }
  if (state.online && state.online.kind === 'mm' && state.online.game === id) { state.screen = 'board'; commit(); return; }
  if (isDailyMatch()) leaveDaily(true);                        // (another daily game on screen: let go of it, nothing lost)
  if (!(await connectQuiet())) { setMenuNote('Daily games need an internet connection.'); commit(); return; }
  enterGame(id, e.side);
  const o = state.online;
  o.mode = 'daily'; o.matchId = id;                            // (the moves since I last looked play back, condensed: room.js applyMatch from `seen`)
  o.shownSeq = Number.isInteger(e.seen) && e.seen <= (e.seq || 0) ? e.seen : Math.max(0, (e.seq || 0) - 1);
  state.screen = 'board'; commit();
}
// Seen: the moves played back here (net/room.js showLatest), written once a second at most.
let seenAt = 0, seenVal = {};
export function dailySeen(id, seq) {
  if (!uidNow || !id || !daily[id] || !Number.isInteger(seq) || seenVal[id] === seq) return;
  if ((daily[id].seen || 0) >= seq) { seenVal[id] = seq; return; }
  seenVal[id] = seq;
  const t = now();
  if (t - seenAt < 1000) { setTimeout(() => dailySeen(id, seq), 1100); seenVal[id] = null; return; }
  seenAt = t;
  fb.m.set(fb.m.ref(fb.db, `daily/${uidNow}/${id}/seen`), seq).catch(() => {});
}
// Back to the list: the game stays as it is (the clock keeps running), nothing resigned.
export function leaveDaily(quiet) {
  const o = state.online;
  if (o && o.me) presenceDown(o.me);
  stopListening(); stopLobby();
  state.online = null; state.timer = newTimer(0); state.setup.mode = 'two';
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.zoom = null;
  setMenuOpen(false); setMenuStep('main');
  if (!quiet) { state.screen = 'games'; commit(); }
}
// (the tests)
export function setDaily(v) { daily = v || {}; }
