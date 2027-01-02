// Daily games on the page (December 2026, docs/daily-games-design.md): 48 hours a move, many at once. The list is the server's
// (daily/{uid}/{game}: functions/socialRules.js dailyEntry, kept with every change to a game; this player writes only `seen`,
// the moves they have seen played back); a game is opened from it as Resume match opens one (net/matchmaking.js enterGame),
// the other side's moves since `seen` played back once, condensed (net/room.js applyMatch); leaving one is never a
// resignation (Your games); the in-game menu's Resign is. Never a live layer, never the 2-minute offline rule (the server's).
import { fb, call, bounce, connected, restGet, serverNow, warm } from './connect.js';
import { connectQuiet } from './accounts.js';
import { enterGame, heldSeat, holdResume, resumable } from './matchmaking.js';
import { showNotice } from './moves.js';
import { closeSeat, presenceDown, stopLobby, stopListening } from './room.js';
import { KEY } from '../ui/config.js';
import { setMenuOpen, setMenuStep, setMenuNote, commit, state } from '../ui/app.js';
import { newTimer } from '../core/timer.js';
import { render } from '../ui/render.js';

export const DAILY_KEEP_MS = 14 * 86400 * 1000;
export let daily = {};                                        // game id -> its entry
let uidNow = null, openRequest = 0;
export let seeking = null;                                    // Daily Random: { at } while this player waits in the queue (dailyQueue/{uid})
export function dailyReset() { resetSeen(); daily = {}; uidNow = null; seekEnd(); openRequest++; snaps++; }
// The list fast (December 2026, Jared: a "your move" notification, then the app opened, and Active Games took a few seconds
// to say so): (1) the last list read is kept on the device (KEY.daily, this account's alone) and shown the moment the
// account is known, before the database has answered; (2) whenever the app comes back in front, the list is read at once
// over plain HTTP (connect.js restGet: the SDK's socket may be dead after the background without its knowing, and would
// hold the old list until its keepalive fails) while the socket is bounced, so the listener is live again too. A snapshot
// from the listener that lands after the HTTP read began wins over it (it is the newer).
const LIST_KEY = KEY + '.daily';
let snaps = 0;
function listCache(uid) { try { const v = JSON.parse(localStorage.getItem(LIST_KEY) || 'null'); return v && v.uid === uid && v.list && typeof v.list === 'object' ? v.list : null; } catch (e) { return null; } }
function listKeep() { try { if (uidNow) localStorage.setItem(LIST_KEY, JSON.stringify({ uid: uidNow, list: daily || {} })); } catch (e) { /* no storage */ } }
export function dailyClearCache() { try { localStorage.removeItem(LIST_KEY); } catch (e) { /* no storage */ } }
function listGot(v) {
  const n0 = Object.keys(daily).length; daily = v || {}; listKeep();
  if (Object.keys(daily).length !== n0) checkDailyCodes(true);
  if (seekPaired()) return;
  render();
}
export async function dailyFresh() {
  const uid = uidNow; if (!uid || !fb || !fb.auth || !fb.auth.currentUser) return false;
  const n0 = snaps;
  let v;
  try { v = await restGet(`daily/${uid}`, 4000); } catch (e) { return false; }
  if (uid !== uidNow || snaps !== n0) return false;            // (another account now, or the listener answered meanwhile)
  listGot(v);
  return true;
}
let wired = false;
function wireFront() {
  if (wired || typeof document === 'undefined') return;
  wired = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !uidNow || !fb) return;
    if (!state.online && !heldSeat() && connected) bounce();   // (in a match, or with no connection, connect.js bounces it already)
    dailyFresh();
  });
}
export function listenDaily(uid) {
  if (uid !== uidNow) resetSeen();
  uidNow = uid;
  const c = listCache(uid);
  if (c && !Object.keys(daily).length) daily = c;             // (shown at once; the database's answer replaces it)
  wireFront();
  return [fb.m.onValue(fb.m.ref(fb.db, `daily/${uid}`), s => { if (uid !== uidNow) return; snaps++; listGot(s.val()); }, () => {}),
    fb.m.onValue(fb.m.ref(fb.db, `dailyQueue/${uid}`), s => { if (uid === uidNow) queueGot(s.val() || null); }, () => {})];
}
// Daily Random (December 2026): the next player waiting, or the queue. Paired: into the game at once. Waiting: back to
// Active Games, where "Looking for an opponent" stands with Cancel until someone comes (a push tells them, 'dpaired').
const SEEK_WHY = { update: 'Update the game to play daily games.', dmax: 'You have too many daily games going. Finish some first.', closed: 'Random is not open yet.', games: "Couldn't deal a game. Try again." };
export let seekBusy = false;
let seekKnown = null;                                             // (the daily games there were when the search began: a new one is the pairing)
// One request at a time, in the order tapped (December 2026, Jared: Random cancelled and tapped again stood at 0:00). Side
// by side, a slow "stop looking" could reach the server after the next search had joined the queue and take that search
// out of it: the screen said Searching with nobody looking. seekWant is the latest tap; an older request's answer changes
// nothing on screen, and the queue as the database shows it (queueGot) waits until the last request has answered.
let seekWant = 0, seekLine = Promise.resolve(), seekPending = 0, queueSaw, seekSince = null, seekLost = null;
const SEEK_LOST_MS = 4000;
function seekInTurn(send) {
  seekPending++;
  const p = seekLine.then(send).finally(() => { seekPending--; });
  seekLine = p.catch(() => {});
  return p;
}
function seekEnd() { seekWant++; seekBusy = false; seeking = null; seekSince = null; queueSaw = undefined; clearTimeout(seekLost); seekLost = null; }
function queueGot(v) {
  if (seekPending) { queueSaw = v; return; }
  queueSaw = undefined; clearTimeout(seekLost); seekLost = null;
  // Out of the queue with the search screen up: a pairing (its game reaches the list a moment later), the word of an older
  // cancel, or the search is over (stopped on another device, too old): given a moment, then the screen says so.
  if (!v && seeking && state.screen === 'dseek') { seekLost = setTimeout(seekGone, SEEK_LOST_MS); return; }
  seeking = v; if (!v) seekSince = null;
  render();
}
function seekGone() {
  if (seekPending) return;
  seekEnd();
  if (state.screen === 'dseek') { setMenuNote('Your search stopped. Tap Random to look again.'); state.screen = 'menu'; commit(); } else render();
}
const queueSettle = () => { if (!seekPending && queueSaw !== undefined) queueGot(queueSaw); };
// How long this search has been going: from the tap, by this phone's clock alone (never restarted by the server's own time
// for it); one begun before this visit by the server's time.
export const seekMs = () => !seeking ? 0 : Math.max(0, seekSince != null ? Date.now() - seekSince : serverNow() - (seeking.at || serverNow()));
export function showSeek() { seekKnown = new Set(Object.keys(daily || {})); state.screen = 'dseek'; commit(); }   // (a search already on: its screen again)
// Paired while the search screen is up (the queue's entry gone, a game new to the list): into it at once.
function seekPaired() {
  if (state.screen !== 'dseek' || seekBusy || !seekKnown) return false;
  const id = Object.keys(daily || {}).find(k => !seekKnown.has(k) && daily[k] && !daily[k].over);
  if (!id) return false;
  seekKnown = null; seekEnd(); openDaily(id);
  return true;
}
export const SEEK_TEXT = "Looking for an opponent. You don't need to wait here. You'll be notified when there's a match.";
export async function dailySeek() {
  if (seekBusy) { showSeek(); return; }
  // Shown at once (December 2026): the search screen, the call behind it. Paired: into the game (if the player is still on
  // the menus); refused: the search goes and the reason is said.
  const want = ++seekWant, uid = uidNow;
  clearTimeout(seekLost); seekLost = null;
  if (!seeking) seekSince = Date.now();
  seekBusy = true; seeking = seeking || { at: Date.now(), soon: true }; setMenuNote(''); showSeek();
  warm(['dailyUnseek']);                                       // (Cancel search answers fast, so a new search is never held up behind it)
  const onMenus = () => ['games', 'human', 'menu', 'dseek'].includes(state.screen) && !state.online;
  const refused = msg => { const saw = queueSaw; seekEnd(); if (saw) seeking = saw; setMenuNote(msg); if (state.screen === 'dseek') state.screen = 'menu'; commit(); };
  try {
    const r = await seekInTurn(() => (want === seekWant ? call('dailySeek', {}) : null));   // (cancelled before it was sent: never sent)
    if (uid !== uidNow) { queueSettle(); return; }
    if (r && r.ok && r.paired && r.game) { seekKnown = null; seekEnd(); if (onMenus()) await openDailySoon(r.game); else render(); return; }
    if (want !== seekWant) return;
    seekBusy = false;
    if (r && r.ok && r.waiting) { if (!seekPaired()) { queueSettle(); render(); } return; }   // the listener may have the pairing already
    refused(SEEK_WHY[r && r.reason] || "Couldn't join the queue. Try again.");
  } catch (e) { if (want === seekWant) refused((e && e.details && e.details.update) ? SEEK_WHY.update : 'No connection. Try again.'); }
}
export async function dailyUnseek() {
  seekEnd(); setMenuNote('');
  const p = seekInTurn(() => call('dailyUnseek', {}));
  if (state.screen === 'dseek') { state.screen = 'menu'; commit(); } else render();   // (Cancel search on its screen: back to the main menu, where Random lives)
  try { await p; queueSaw = undefined; } catch (e) { queueSettle(); }   // (not reached: whatever the queue still says is shown)
}
// A game just made (a daily code joined, Daily Random paired, a challenge accepted): its entry reaches this phone's list a
// moment after the server answers; wait for it (3 s at most), then open it.
export async function openDailySoon(id) {
  const req = ++openRequest, from = state.online, screen = state.screen;
  for (let k = 0; k < 20 && !daily[id]; k++) await new Promise(ok => setTimeout(ok, 150));
  if (req === openRequest && from === state.online && screen === state.screen) return openDaily(id);
}
const list = () => Object.entries(daily || {}).map(([id, g]) => Object.assign({ id }, g || {}));
export const now = () => Date.now();
// The three groups: on my turn (the soonest deadline first), on theirs (the latest move first), finished lately.
export function dailyGroups(t = now()) {
  const all = list(), fresh = g => g.over && !g.ack && t - (g.over.at || 0) < DAILY_KEEP_MS;
  return {
    // (a game the other side's last move ended, that move not yet watched here: still "Your turn", first, until it has
    // played back (dailyUnseen); its result screen then takes it off the list for good, ui/screens/win.js. Recent holds only
    // the finished games whose result this player has not seen yet; the rest are in Game History, December 2026)
    mine: all.filter(g => fresh(g) && dailyUnseen(g)).sort((a, b) => (b.over.at || 0) - (a.over.at || 0)).concat(all.filter(g => !g.over && g.turn === 'me').sort((a, b) => (a.dl || 0) - (b.dl || 0))),
    theirs: all.filter(g => !g.over && g.turn !== 'me').sort((a, b) => (b.upd || 0) - (a.upd || 0)),
    done: all.filter(g => fresh(g) && !dailyUnseen(g)).sort((a, b) => (b.over.at || 0) - (a.over.at || 0)),
  };
}
// A finished game whose ending this player has not watched: it ended by a move (never a resignation or missed turns:
// nothing to watch) and the moves seen here stop short of it (`seen` under `seq`: the one who made the last move has
// seen it, their phone played it).
const ENDED_QUIETLY = ['resign', 'timeout', 'clock'];
export const dailyUnseen = g => !!(g && g.over && !g.ack && !ENDED_QUIETLY.includes(g.over.how) && Number.isInteger(g.seq) && g.seq > 0 && (g.seen || 0) < g.seq);
export const dailyWaiting = () => dailyGroups().mine.length;
export const dailyAny = () => list().length > 0;
// A list is being kept: an account's, or a guest sign-in's (an invited friend playing before signing up: net/accounts.js guestDailySync).
export const dailyOn = () => !!uidNow;
export const isDailyMatch = () => !!(state.online && state.online.kind === 'mm' && state.online.mode === 'daily');
// The next game waiting on me, other than the one on screen.
export function dailyNext() {
  const here = state.online && state.online.game;
  return dailyGroups().mine.find(g => g.id !== here) || null;
}
// How many daily games wait on me, other than the one on screen (Next game's count, December 2026: never a computer game).
export function dailyNextCount() {
  const here = state.online && state.online.game;
  return dailyGroups().mine.filter(g => g.id !== here).length;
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
// made: { side } for a game the server has just made and named this player's side in its answer (an accepted challenge,
// December 2026): opened at once, never waiting for its entry to reach this phone's list.
export async function openDaily(id, made) {
  const req = ++openRequest, from = state.online, screen = state.screen;
  const current = () => req === openRequest && from === state.online && (from || screen === state.screen);
  const fail = msg => {
    if (from) { showNotice(msg, 2600); return; }
    setMenuNote(msg); state.screen = 'games'; commit();
  };
  if (from && !isDailyMatch() && !state.winner) return;
  if (typeof id !== 'string' || !/^[-\w]{8,40}$/.test(id)) return fail('That game is no longer there.');
  const ok = await connectQuiet();
  if (!current()) return;
  if (!ok) return fail('Daily games need an internet connection.');
  const uid = uidNow || fb.uid;
  const sameUser = () => uid && (!uidNow || uidNow === uid) && fb.uid === uid && fb.auth.currentUser?.uid === uid;
  if (!sameUser()) return;
  let e = daily[id] || (made && { side: made.side, seq: 0, seen: 0 });
  // A notification can arrive before the list's first snapshot. Read just this account's entry.
  if (!e) {
    let entry;
    try { entry = (await fb.m.get(fb.m.ref(fb.db, `daily/${uid}/${id}`))).val(); }
    catch (err) { if (!daily[id]) { if (current() && sameUser()) fail('Daily games need an internet connection.'); return; } }
    if (!current() || !sameUser()) return;
    e = daily[id] || entry;
    if (entry && !daily[id] && ['X', 'O'].includes(entry.side)) { daily[id] = entry; listKeep(); }
  }
  if (!e || (e.side !== 'X' && e.side !== 'O')) return fail('That game is no longer there.');
  if (state.online && state.online.kind === 'mm' && state.online.game === id) { state.screen = 'board'; commit(); return; }
  if (resumable && resumable.game && resumable.game !== id) { setMenuNote('Finish your live match first: it is in Active Games.'); state.screen = 'games'; commit(); return; }   // (a live match held for Resume is never dropped by opening a daily game: its clock is running)
  if (isDailyMatch()) leaveDaily(true);                        // (another daily game on screen: let go of it, nothing lost)
  enterGame(id, e.side, e);
}
// Seen: the moves played back here (net/room.js showLatest), written once a second at most.
let seenAt = 0, seenVal = {}, seenPending = {}, seenTimer = null;
function resetSeen() {
  clearTimeout(seenTimer); seenTimer = null;
  seenAt = 0; seenVal = {}; seenPending = {};
}
function flushSeen() {
  seenTimer = null;
  if (!uidNow || !fb) return;
  const id = Object.keys(seenPending)[0];
  if (!id) return;
  const wait = Math.max(0, 1000 - (now() - seenAt));
  if (wait) { seenTimer = setTimeout(flushSeen, wait); return; }
  const seq = seenPending[id];
  delete seenPending[id];
  if (daily[id] && (daily[id].seen || 0) < seq) {
    seenAt = now(); seenVal[id] = seq;
    fb.m.set(fb.m.ref(fb.db, `daily/${uidNow}/${id}/seen`), seq).catch(() => {});
  }
  if (Object.keys(seenPending).length) {
    seenTimer = setTimeout(flushSeen, Math.max(0, 1000 - (now() - seenAt)));
  }
}
export function dailySeen(id, seq) {
  if (!uidNow || !id || !daily[id] || !Number.isInteger(seq) || (seenVal[id] ?? -1) >= seq) return;
  if ((daily[id].seen || 0) >= seq) { seenVal[id] = seq; return; }
  // Coalesce snapshots while throttled. One timer serves every active game, and
  // account changes discard its queue before any receipt can reach another user.
  seenPending[id] = Math.max(seenPending[id] ?? -1, seq);
  if (!seenTimer) flushSeen();
}
// A finished game seen (its result opened here) or dismissed from Recent: it leaves the list (daily/{uid}/{game}/ack, this
// player's own mark, as `seen` is). Until then it stays under Recent, so its result and Rematch can be reached.
export function dailyAck(id) {
  const g = daily[id];
  if (!uidNow || !id || !g || g.ack) return;
  g.ack = true;
  fb.m.set(fb.m.ref(fb.db, `daily/${uidNow}/${id}/ack`), true).catch(() => {});
}
export const dailyDone = () => dailyGroups().done.length;       // (finished and not yet seen: the menu's Active Games counts them)
// Back to the list: the game stays as it is (the clock keeps running), nothing resigned.
export function leaveDaily(quiet, to = 'games') {
  const o = state.online;
  if (o && o.me) presenceDown(o.me);
  stopListening(); stopLobby();
  state.online = null; state.timer = newTimer(0); state.setup.mode = 'two';
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.zoom = null;
  setMenuOpen(false); setMenuStep('main');
  if (!quiet) { state.screen = to; commit(); }
}
// The in-game menu's Back to active games (December 2026), for any match under way: a daily game as leaveDaily; a live
// online match held for Active Games as a page load holds it (net/matchmaking.js holdResume: its clock keeps running, its
// presence stays up, so it is never the 2-minute drop); a local match settled where it stands and held (net/tracking.js
// holdingLocal on Active Games), the computer stopped until Continue.
export function leaveForLater(cpuStop, settle, to = 'games') {   // (the in-game menu's Go home passes 'menu')
  if (isDailyMatch()) { leaveDaily(false, to); return; }
  const o = state.online;
  setMenuOpen(false); setMenuStep('main');
  if (o && o.kind === 'mm') { holdResume(o); stopListening(); stopLobby(); state.online = null; state.timer = newTimer(0); state.setup.mode = 'two'; }
  else if (!o) { cpuStop(); settle(state); }
  state.flash = null; state.done = null; state.spot = null; state.zoom = null; state.confirm = null;
  state.screen = to; commit();
}
// Daily codes still open (the audit's 3): a daily code room outlives its host's lobby screen. Leaving the lobby keeps the
// room (net/room.js leaveLobby) and the code is remembered on this device ({ code, side, at, uid }), listed on Active Games
// ("Code ABCDE · waiting for a friend", Copy and Cancel) until a friend joins (the game is then on the list, and a push says
// so), it is cancelled, or its 3 days are up (functions/index.js joinRoom).
const CODES_KEY = KEY + '.dcodes', CODE_MS = 72 * 3600 * 1000;
function codesAll() { try { const v = JSON.parse(localStorage.getItem(CODES_KEY) || '[]'); return Array.isArray(v) ? v.filter(c => c && typeof c.code === 'string') : []; } catch (e) { return []; } }
function codesSave(v) { try { localStorage.setItem(CODES_KEY, JSON.stringify(v.slice(-5))); } catch (e) { /* no storage */ } }
export const dailyCodes = (t = now()) => (uidNow ? codesAll().filter(c => c.uid === uidNow && t - (c.at || 0) < CODE_MS) : []);
export function keepDailyCode(code, side) {
  const uid = uidNow || (fb && fb.uid);
  if (!uid || !code) return;
  codesSave(codesAll().filter(c => c.code !== code).concat([{ code, side, at: now(), uid }]));
}
export function dropDailyCode(code) { codesSave(codesAll().filter(c => c.code !== code)); }
let codesAt = 0;
export function checkDailyCodes(force, again) {                      // (a code whose room has gone or started is forgotten)
  const t = now();
  if (!fb || !fb.m || (!force && t - codesAt < 5000)) return;
  codesAt = t;
  for (const c of dailyCodes(t)) {
    fb.m.get(fb.m.ref(fb.db, `rooms/${c.code}`)).then(s => { const r = s.val(); if (!r || r.status !== 'lobby' || r.host !== c.uid) { dropDailyCode(c.code); render(); } else if (force && !again) setTimeout(() => checkDailyCodes(true, true), 2500); })   // (a game just listed: its room says so a moment later)
      .catch(e => { if (e && /permission/i.test(String(e.code || e.message))) { dropDailyCode(c.code); render(); } });
  }
}
export function cancelDailyCode(code) {
  const c = dailyCodes().find(x => x.code === code);
  dropDailyCode(code);
  if (c && fb) closeSeat(c.code, c.side === 'O' ? 'O' : 'X', true);
  render();
}
// (the tests)
export function setDaily(v) { daily = v || {}; }
export function setSeeking(v) { seeking = v; }
