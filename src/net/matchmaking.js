// Find Match: the queue, the search, and a matchmaking game read live (its moves go to the server).
import { SND } from '../audio/sound.js';
import { acct, connectQuiet, loggedIn, needAccount } from './accounts.js';
import { bounce, call, fb, restGet, warm } from './connect.js';
import { devError } from './tracking.js';
import { liveListen } from './live.js';
import { joinSending } from './moves.js';
import { sending } from './sendmove.js';
import { listenReacts, reactsKnown } from './reactions.js';
import {
  applyMatch, awayNote, leaveRoom, lossNow, moveTimer, moveWait, net, pendingRoom, presUnsub, presence, presenceUp,
  presenting, presentingSeq, room, roomUnsub, setAwayNote, setMoveWait, setNet, setPendingRoom, setPresUnsub,
  setPresence, setPresentingSeq, setRoom, setRoomUnsub, setTimeoutBusy, stopListening, stopLobby, takeFields, setMySides, mergeMySides, tellLeft, timeoutBusy, listenLobby, closeSeat
} from './room.js';
import {
  app, commit, flashTimer, holdTimer, menuNote, menuOpen, menuStep, save, setFlashTimer, setHoldTimer, setMenuNote,
  setMenuOpen, setMenuStep, setSpotTimer, spotTimer, state
} from '../ui/app.js';
import { setTimeoutTry, timeoutTry } from '../ui/clock.js';
import { KEY } from '../ui/config.js';
import { settleTurn } from '../core/board.js';
import { lackedTypes } from '../core/client.js';
import { parseMatch } from '../core/records.js';
import { clientInfo } from './platform.js';
import { ANIM, dur, durRate, newTimer } from '../core/timer.js';
import { render } from '../ui/render.js';
import { h2hEarly } from './statscache.js';
import { noteNet } from '../ui/turnbar.js';

export let search = { on: false, found: false, since: 0, msg: '', bot: false }, searchTimer = null, searchBusy = false;
export const OFFER_MS = 20000;                    // alone this long: the search screen offers the computer (labelled; functions/index.js findMatch { bot: true })
let offerTimer = null;
// Find Match is on only while the admin page has it on (features/findMatch); off until the database says otherwise.
export let findOn = (() => { try { return localStorage.getItem(KEY + '.find') === 'on'; } catch (e) { return false; } })();
export function setFindOn(on) {
  if (on === findOn) return;
  findOn = on;
  try { localStorage.setItem(KEY + '.find', on ? 'on' : 'off'); } catch (e) { /* no storage: read again next visit */ }
  if (!on && search.on) { cancelSearch(); return; }   // switched off mid-search: out of the queue, back to the main menu
  render();
}
// Find Match (Play Human's Random, Live and Daily) is the admin's alone while features/findMatchAdmin is true (the launch
// lineup, December 2026; the server refuses everyone else too: functions/index.js findMatch, dailySeek); with it false
// (staging, scripts/set-releases.js findOpen1) every player has it while the switch is on. Unread: the admin's alone.
export let findAdminOnly = true;
export function setFindAdminOnly(v) { if (v === findAdminOnly) return; findAdminOnly = v; render(); }
export const findVisible = () => findOn && (!findAdminOnly || !!(acct && acct.admin));
export function isMM() { return !!(state.online && state.online.kind === 'mm'); }

/* ----- Find Match: a queue on the server; the phone checks in every few seconds while it waits ----- */
export async function openFind() {
  if (activeElsewhere()) { enterMatched(acct.active); return; }   // back to the match in progress
  if (!findVisible()) { state.screen = 'menu'; commit(); return; }   // switched off, or not the admin: back to the main menu
  const from = ['human', 'menu', 'games'].includes(state.screen) ? state.screen : null;
  if (!(await needAccount('find'))) return;
  search.msg = ''; search.found = false;
  if (from) search.from = from;                 // (Cancel goes back here: Play Human, or the menu)
  state.screen = 'find'; commit();
  startSearch();                                // straight into searching: nothing to choose
}
export function startSearch() {
  if (search.on || !loggedIn()) return;
  search.on = true; search.found = false; search.since = Date.now(); search.msg = ''; search.bot = false;   // (the searching screen is silent: only "found" sounds, when the match starts)
  clearTimeout(offerTimer); offerTimer = setTimeout(() => { if (search.on) render(); }, OFFER_MS + 50);   // (the offer shows on time, between the checks-in)
  render();
  searchTick();
}
async function searchTick() {
  clearTimeout(searchTimer); searchTimer = null;
  if (!search.on) return;
  if (!searchBusy) {
    searchBusy = true;
    try {
      const r = await call('findMatch', {});                     // Find Match is Classic: one queue, run by the server
      searchBusy = false;
      if (search.on && r.status === 'matched') { enterMatched(r); return; }
      search.msg = '';
    } catch (e) {
      searchBusy = false;
      if (e && e.details && e.details.online) { stopSearch(); state.screen = search.from || 'menu'; commit(); return; }   // this version is too old to play people: the card is up (net/connect.js call)
      if (e && e.details && e.details.off) { stopSearch(); setFindOn(false); state.screen = 'menu'; commit(); return; }   // switched off: already out of the queue
      search.msg = e && /precondition|invalid-argument|unauthenticated/.test(String(e.code)) ? String(e.message) : 'Connection trouble: still trying…';
    }
  }
  if (search.on) { render(); searchTimer = setTimeout(searchTick, 3000); }
}
export async function cancelSearch() {
  if (!search.on) return;
  stopSearch();
  state.screen = search.from || 'menu'; commit();   // back to the screen the search began from (Play Human, or the main menu)
  try { const r = await call('cancelSearch', {}); if (r.status === 'matched') enterMatched(r); }   // paired just before Cancel: the game is on
  catch (e) { /* a searcher who stops checking in is dropped from the queue anyway */ }
}
export function stopSearch() { search.on = false; search.bot = false; clearTimeout(searchTimer); searchTimer = null; clearTimeout(offerTimer); }
// The offer taken: the computer, now (the same queue entry, paired with a free bot; labelled "Computer" in the game).
export async function searchBot() {
  if (!search.on || search.bot) return;
  search.bot = true; render();
  try {
    const r = await call('findMatch', { bot: true });
    if (search.on && r.status === 'matched') { enterMatched(r); return; }
    search.msg = 'No computer free right now: still searching…';
  } catch (e) { search.msg = 'Connection trouble: still trying…'; }
  search.bot = false;
  if (search.on) render();
}
// A match against the computer from Find Match (its seat says bot: true).
export function vsBot() { return isMM() && room && room.pub && room.pub.players && !!Object.values(room.pub.players).some(p => p && p.bot); }
export function findAgain() {                          // the results screen: another game
  if (!findVisible()) return;
  leaveRoom(true);
  state.screen = 'find'; commit();
  startSearch();
}

// Paired: into the server's game (a Classic match the server runs: functions/index.js changeGame).
export function enterMatched(a) { enterGame(a.game, a.side); }
// A match of this player's in progress that this phone is not showing.
export function activeElsewhere() {
  const a = acct.active;
  return !!(a && a.game) && !(isMM() && state.online.game === a.game);
}
/* ----- a matchmaking game: the public game read live, moves sent to the server ----- */
export function enterGame(id, side, dailyEntry) {
  holdResume(null);                                // (in a match now: nothing held for the menu's Resume)
  if (search.on || search.found) SND.play('found');
  stopSearch();
  if (isMM() && state.online.game === id) return;
  if (state.online) { stopListening(); stopLobby(); }
  clearTimeout(spotTimer); setSpotTimer(null); clearTimeout(flashTimer); setFlashTimer(null); clearTimeout(holdTimer); setHoldTimer(null);
  clearTimeout(moveTimer); setMoveWait(null); setPresentingSeq(null); setAwayNote('');
  state.stats = null;                         // an online match: never recorded as a local one
  state.online = { kind: 'mm', game: id, me: side, uid: fb.uid, joined: true, shownSeq: null, matchId: null }; state.sc = null;
  // Firebase can deliver a cached snapshot during onValue itself. Have the Daily replay cursor ready first.
  if (dailyEntry) {
    const { seen, seq = 0 } = dailyEntry;
    state.online.mode = 'daily'; state.online.matchId = id;
    state.online.shownSeq = Number.isInteger(seen) && seen <= seq ? seen : Math.max(0, seq - 1);
  }
  state.setup.mode = 'online'; state.cpu = null; setMenuOpen(false); setMenuStep('main');
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.zoom = null;
  search.found = !dailyEntry;
  state.screen = dailyEntry ? 'board' : 'find';   // Find Match shows "Match found" until the game arrives
  setNet('connecting', 'Loading the match…');
  commit();
  listenGame(id);
  presenceUp();
  warm(['move', 'resign', 'tick', 'timeout']);         // (the calls a match may need in a hurry, woken now: net/connect.js; move too (December 2026): a daily game opened after a quiet spell met its first move cold, and the ping also readies this phone's connection and sign-in token for it)
}
/* ----- a fresh visit: the main menu, an online match in progress held for its "Resume match" button ----- */
// A page load always opens the main menu (main.js boot); a match of this phone's still being played online is
// never entered by itself but held here (kept on the device: a second reload still finds it) for the menu's
// Resume match, which goes back into it from the server's record as Find Match does (enterGame).
const RESUME_KEY = KEY + '.resume';
const resumeOk = r => !!(r && typeof r.game === 'string' && /^[-\w]{8,40}$/.test(r.game) && (r.me === 'X' || r.me === 'O') && (r.room == null || /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(r.room)));   // (a room's code as room.js validCode has it: read at load, so not from room.js, which imports this module)
export let resumable = (() => { try { const r = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); return resumeOk(r) ? r : null; } catch (e) { return null; } })();
let stopStatus = null;
export function holdResume(o, fromSave = false) {
  if (stopStatus) stopStatus();
  stopStatus = null;
  const r = o ? { game: o.game, me: o.me, room: o.room || null } : null;
  // A pre-uid save must first prove that this account (including an anonymous guest) owns that seat.
  const uid = o && (o.uid || (!fromSave && fb && fb.uid));
  if (uid) r.uid = uid;
  resumable = resumeOk(r) && o.mode !== 'daily' && (!uid || !fb?.uid || uid === fb.uid) ? r : null;
  keepResume();
  if (!fromSave && heldSeat()) watchStatus(r);
}
function keepResume() {
  try { if (resumable) localStorage.setItem(RESUME_KEY, JSON.stringify(resumable)); else localStorage.removeItem(RESUME_KEY); } catch (e) { /* this visit only */ }
}
export function resumeAccount(uid) {
  if (resumable && (!uid || (resumable.uid || fb?.uid) !== uid)) holdResume(null);
}
export function heldSeat() {
  return resumable?.uid && resumable.uid === fb?.uid && (!fb.auth || fb.auth.currentUser?.uid === fb.uid) ? resumable : null;
}
function forgetResume(r) {
  if (resumable === r) { holdResume(null); render(); }
}
// Keep only the status while at the menu. A timeout or a result here releases the hold, too.
function watchStatus(r) {
  if (stopStatus) return;
  const off = fb.m.onValue(fb.m.ref(fb.db, `games/${r.game}/pub/status`), s => {
    if (s.val() !== 'playing') forgetResume(r);
  }, e => { if (/permission/i.test(e.code || e.message)) forgetResume(r); });
  if (resumable === r) stopStatus = off; else off();
}
async function ownResume(r) {
  if (resumable !== r || !fb.uid) return false;
  if (!r.uid) {
    const uid = fb.uid;
    try {
      const pub = (await fb.m.get(fb.m.ref(fb.db, `games/${r.game}/pub`))).val();
      if (resumable !== r || uid !== fb.uid) return false;
      if (pub?.players?.[r.me]?.uid !== uid || pub.status !== 'playing' || pub.mode === 'daily') { forgetResume(r); return false; }
      r.uid = uid; keepResume();
    } catch (e) {
      if (/permission/i.test(e.code || e.message)) forgetResume(r);
      return false;                                              // a network failure keeps the old save for another try
    }
  }
  if (!heldSeat()) { forgetResume(r); return false; }
  return true;
}
export async function checkResume() {
  const r = resumable;
  if (!r || !(await connectQuiet()) || !(await ownResume(r)) || resumable !== r) return;
  watchStatus(r);
  if (heldSeat() === r) presenceUp(r);
}
export async function resumeMatch() {
  const r = resumable;
  if (!r || resumeBusy) return;
  resumeBusy = true; setMenuNote(''); render();
  const ok = await connectQuiet() && await ownResume(r);
  resumeBusy = false;
  if (resumable !== r || !['menu', 'games'].includes(state.screen)) return;   // (from the menu's Resume match or Active Games' row)
  if (!ok) { setMenuNote('Online play needs an internet connection. Check it and try again.'); render(); return; }
  enterGame(r.game, r.me);
  if (r.room) { state.online.room = r.room; state.online.code = r.room; listenLobby(r.room); }   // (a friend room's match: its room too, for the rematch and who left; its code, so leaving tells the room: tellLeft)
  state.screen = 'board'; commit();
}
export let resumeBusy = false;
// A fresh visit (main.js boot, no join link) opens the main menu: no other screen is restored from the saved state.
// An online match still in progress is held for Resume match, never entered by itself; a friend room's lobby left
// behind lets go of its seat; a local match is left as it was (a new one is set up from Play Local).
export function freshVisit() {
  const o = state.online;
  if (o && isMM() && !state.winner && o.mode !== 'daily') holdResume(o, true);   // (a daily game: in Your games, never Resume match)
  else if (o && !isMM() && /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(o.code || '') && o.me) connectQuiet().then(ok => { if (ok) closeSeat(o.code, o.me, o.role === 'host'); }).catch(() => {});
  if (o) { state.online = null; state.sc = null; state.setup.mode = 'two'; state.timer = newTimer(0); }
  else settleTurn(state);                                       // a local match's move cut short: settled as it would have played (the turn passed), never dropped
  state.flash = null; state.done = null; state.spot = null; state.zoom = null; state.confirm = null; state.notice = null;
  state.screen = 'menu';
}
export function listenGame(id) {
  stopListening();
  scSide = null; scPub = null;
  const o = state.online;
  let stopped = false;
  const here = () => !stopped && state.online === o && o.kind === 'mm' && o.game === id;
  const w = loadWatch(id, here);
  const offPub = fb.m.onValue(fb.m.ref(fb.db, `games/${id}/pub`), s => { w.got = true; if (here()) onGameValue(s.val()); }, () => { if (here()) { setNet('error', 'Lost access to this match.'); commit(); } });
  if (!here()) { offPub(); return; }
  const offSide = fb.m.onValue(fb.m.ref(fb.db, `games/${id}/sides/${o.me}`), s => {   // the private hand or race squares, or the Super Chaos side view
    if (!here()) return;
    let v = null; try { v = s.val() ? JSON.parse(s.val()) : null; } catch (e) { v = null; }
    if (scPub || state.online.chaos) { scSide = v; if (scPub) onGameValue(scPub); return; }
    setMySides(v); mergeMySides(); render();
  }, () => {});
  setRoomUnsub(() => { stopped = true; clearTimeout(loadWatchT); offPub(); offSide(); });
  setPresUnsub(fb.m.onValue(fb.m.ref(fb.db, `gpresence/${id}`), s => { if (!here()) return; setPresence(s.val()); noteNet(); if (state.online) render(); }));
  listenReacts(id);
  liveListen(id);                                                // the other side's turn as it happens (net/live.js)
}
// The match's first reading never coming (December 2026, Jared: "Loading the match…" stayed over the board until he left
// the game and came back): the SDK's socket can be dead without its knowing (it notices only when its keepalive fails, a
// minute or so), so a listener made on it hears nothing. LOAD_WATCH.ms after listening with nothing heard: the socket is
// bounced (a fresh one reads afresh) and the record read once over plain HTTP (connect.js restGet) and taken as the
// listener's would be; again every LOAD_WATCH.ms, and after LOAD_WATCH.tries the bar says so with Leave game. Logged once
// (devError 'load') for the admin's Health page.
export const LOAD_WATCH = { ms: 3000, tries: 4 };
let loadWatchT = null;
function loadWatch(id, here) {
  clearTimeout(loadWatchT);
  const w = { got: false };
  if (!fb.m.goOffline) return w;                                 // (a stand-in SDK, the tests': nothing to bounce or read)
  let n = 0;
  const check = () => {
    loadWatchT = null;
    if (w.got || !here()) return;
    n++;
    if (n === 1) { try { devError('load', `no match reading after ${LOAD_WATCH.ms} ms`); } catch (e) { /* (a log only) */ } }
    if (n > LOAD_WATCH.tries) { if (net.status === 'connecting') { setNet('error', "Couldn't load the match. Check your connection."); commit(); } return; }
    bounce();
    restGet(`games/${id}/pub`).then(v => { if (!w.got && here()) { w.got = true; onGameValue(v); } }).catch(() => {});
    loadWatchT = setTimeout(check, LOAD_WATCH.ms);
  };
  loadWatchT = setTimeout(check, LOAD_WATCH.ms);
  return w;
}
// A record gone quiet mid-match (December 2026, Jared's "Move didn't go through"): the listener on a socket dead without
// the SDK's knowing hears nothing, so the board stays as it was and the next tap is refused by the server (not this
// side's turn any more). Called by net/moves.js when a move the server took does not show on the record, or the server
// refused one: the socket bounced and games/{id}/pub read over HTTP. All sources share onGameValue's ordering check.
const pubSeq = pub => { try { const st = typeof pub.state === 'string' ? JSON.parse(pub.state) : pub.state; return st && typeof st.seq === 'number' ? st.seq : -1; } catch (e) { return -1; } };
function olderRecord(pub, prev) {
  if (!prev || pub === prev) return false;
  // A timeout, clock start, resignation or final result need not advance the move count.
  if (prev.status === 'over' && pub.status !== 'over' || prev.result && !pub.result) return true;
  const seq = pubSeq(pub), last = pubSeq(prev);
  if (seq !== last) return seq < last;
  if (pub.status === 'over' && prev.status !== 'over' || pub.result && !prev.result) return false;
  return pub.updated < prev.updated;
}
const recheckLogged = new Set();
export function recheckGame(why) {
  const o = state.online;
  if (!o || o.kind !== 'mm' || !fb || !fb.m || !fb.m.goOffline || o.chaos) return;
  const id = o.game, before = room;
  if (!recheckLogged.has(id + why)) { recheckLogged.add(id + why); try { devError('stale', `record re-read: ${why}`); } catch (e) { /* (a log only) */ } }
  bounce();
  restGet(`games/${id}/pub`).then(v => {
    if (!v || state.online !== o || o.game !== id) return;
    if (room && room.pub && v.state === room.pub.state && v.status === room.pub.status && !v.result) return;
    onGameValue(v, before);
  }).catch(() => {});
}
// A match holding a mini-game this client lacks (core/client.js lackedTypes: unknown to it, or newer than it), which only a
// client older than it was can meet (the app reinstalled older, an old page from a cache), on every way in (Find Match's
// pairing, a room's match, the menu's Resume match, a reload) and every change after: the record is taken as it is (so the
// clock and the result are known), but nothing of it is played back or drawn (its view could not draw that game); the page
// shows the stale screen (ui/screens/stale.js: Update, or Leave match by the usual resignation, never by itself).
function staleEnter(pub) {
  const o = state.online, rec = parseMatch({ state: pub.state });
  if (!rec || !lackedTypes(clientInfo(), rec.state).length) return false;
  setRoom({ kind: 'mm', game: o.game, status: pub.status, players: pub.players, match: { state: pub.state }, setup: { timer: pub.timer, chaos: !!pub.chaos }, pub });
  for (const s of ['X', 'O']) state.setup.names[s] = String(pub.players[s].name || s);
  o.mode = pub.mode; o.queue = pub.queue; o.introFor = o.game; o.chaos = !!pub.chaos;
  if (net.status !== 'connected') setNet('connected', '');
  takeFields(rec.state); o.shownSeq = rec.state.seq; o.matchId = rec.state.id;
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.zoom = null; state.screen = 'board'; search.found = false;
  setMenuOpen(false); setMenuStep('main');
  save(); render();
  return true;
}
// A Super Chaos match: the public state with this side's own move (or its progress) merged in from its own
// node (both are written together; the node still on its way: wait for it).
let scSide = null, scPub = null;
function scMerged(pub, me) {
  const st = JSON.parse(pub.state);
  st.sc.moves = Object.assign({}, st.sc.moves);
  const node = scSide && scSide.round === st.sc.round ? scSide : null;
  if (st.sc.moves[me] && !(node && node.me)) return null;
  st.sc.moves[me] = node && node.me ? node.me : false;
  if (node && node.prog) st.scProg = node.prog;
  return st;
}
export function onGameValue(pub, before = room) {
  const o = state.online;
  if (!o || o.kind !== 'mm' || !fb) return;
  // If a listener answered during a one-off read, only a demonstrably newer answer may replace it.
  if (room !== before && (!pub?.players || !room?.pub || !olderRecord(room.pub, pub))) return;
  if (!pub || !pub.players) { setMenuNote('That match is over.'); leaveRoom(true); return; }
  if (room && room.game === o.game && olderRecord(pub, room.pub)) return;
  if (staleEnter(pub)) return;                                    // a mini-game this version lacks: the stale screen, never the match
  let stateJson = pub.state;
  if (pub.chaos) { scPub = pub; const st = scMerged(pub, o.me); if (!st) return; stateJson = JSON.stringify(st); o.chaos = true; }
  setRoom({ kind: 'mm', game: o.game, status: 'playing', players: pub.players, match: { state: stateJson }, setup: { timer: pub.timer, chaos: !!pub.chaos }, pub });
  for (const s of ['X', 'O']) state.setup.names[s] = String(pub.players[s].name || s);
  state.setup.timer = pub.timer;
  o.mode = pub.mode; o.queue = pub.queue;
  if (!o.modeRead) { o.modeRead = true; reactsKnown(); }      // (a daily game's reaction from while away waits for the mode)
  if (net.status !== 'connected') setNet('connected', '');
  { const opp = pub.players[o.me === 'X' ? 'O' : 'X'];          // the head-to-head read while it is played: on the results at once (statscache.js)
    if (opp && opp.uid && !opp.bot && !pub.result) h2hEarly(opp.uid, String(pub.created || '') + ':' + opp.uid); }
  if (state.screen === 'find') { state.screen = 'board'; search.found = false; }
  if (o.introFor !== o.game) {                                    // a fresh game (Find Match's, or a friend room's match or rematch): who plays whom first
    o.introFor = o.game;
    let st0 = null; try { st0 = JSON.parse(pub.state); } catch (e) { /* shown as it comes */ }
    if (st0 && !st0.seq && !st0.moves && !st0.winner && !(st0.sc && st0.sc.round > 1)) showIntro(pub);
  }
  if (presenting()) { setPendingRoom(room); return; }
  applyMatch(room);
  if (!pub.chaos && sending(o.game)) joinSending(parseMatch(room.match)?.state);   // (a move made before this match was left: still going out)
}
// The side reveal that opens every match (Find Match, a friend room's, Play Computer's, Same phone's): who is X and who
// is O, "You" on this phone's side (none on a shared phone), about 3 seconds (or until tapped), then the board. Find
// Match's shows the players' records. Online, the server starts the first turn's clock late enough for it; the
// computer waits for it (ui/turns.js scheduleCpu, then afterIntro).
export let mmIntro = null, introTimer = null;
const INTRO_MS = 3000;
let afterIntro = null;
export function onIntroClosed(f) { afterIntro = f; }               // (input.js: the computer's turn, once the intro is gone)
function showIntro(pub) {
  const friend = pub.mode === 'friend', players = {};
  for (const s of ['X', 'O']) { const p = pub.players[s] || {}; players[s] = friend ? { name: p.name } : p; }   // (a friend room's match: no Find Match record)
  showSides(players, state.online.me);
}
// After the sides were already being drawn on screen while the match was made (an accepted challenge: net/social.js
// acceptShuffle), the reveal itself is half as long: the player has watched the draw (December 2026).
let introShort = false;
export function shortIntro() { introShort = true; }
export function showSides(players, me) {
  mmIntro = { players, me: me || null };
  const ms = introShort ? INTRO_MS / 2 : INTRO_MS; introShort = false;
  clearTimeout(introTimer); introTimer = setTimeout(closeIntro, ANIM.mode === 'speed' ? dur(ms) : ms);   // (Speed: 1.5 s at its default pace)
}
export function closeIntro() {
  clearTimeout(introTimer); introTimer = null;
  if (!mmIntro) return;
  mmIntro = null;
  const el = app.querySelector('.vsintro'); if (el) el.remove();
  if (afterIntro) afterIntro();
}
// The clock ran out on a matchmaking game: ask the server, which checks the deadline itself.
export async function fireTimeoutMM(seq, deadline) {
  const key = state.online.game + ':' + seq + ':' + deadline;
  if (timeoutTry.key === key && Date.now() - timeoutTry.at < 2000) return;
  setTimeoutTry({ key, at: Date.now() });
  setTimeoutBusy(true);
  try { await call('timeout', { game: state.online.game }); } catch (e) { /* the next tick tries again */ }
  setTimeoutBusy(false);
}
// Leaving a matchmaking game through the menu: a resignation, which loses the match.
export async function resignMM() {
  const id = state.online.game, over = !!state.winner, friend = !!state.online.room;
  setMenuOpen(false); setMenuStep('main');
  if (over) { leaveRoom(true); return; }
  lossNow();                                                      // (the loss screen at once: net/room.js; the server is told behind it)
  try {
    await call('resign', { game: id });                          // the record comes back with the loss, as shown
    if (friend) await tellLeft().catch(() => {});                // (a friend room: marked left, so the other phone offers no rematch)
  } catch (e) {                                                   // not reached: the clock runs out for this side; the main menu now
    if (!(state.online && state.online.game === id && state.online.quitting)) return;   // (moved on meanwhile)
    setMenuNote('You left the match: it counts as a loss.');
    leaveRoom(true);
  }
}
