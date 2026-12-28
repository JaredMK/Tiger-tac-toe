// Friend games: the room (host and guest: the lobby on the database, opened and joined through the server), presence,
// the match as the server runs it (a games/{id} match like Find Match's: net/matchmaking.js reads it, the moves go to
// the server), and the opponent's moves played back on this phone.
import { copyText, shareText } from './platform.js';
import { buildInvite, inviteLink } from './invite.js';
import { pickText, restrictGames } from '../core/games.js';
import { NAME_MAX, playerName } from '../core/match.js';
import { upgradeMini } from '../core/minis.js';
import { isRace } from '../core/race.js';
import { MATCH_FIELDS, packMatch, parseMatch, resignLocal, sideMergeOf } from '../core/records.js';
import { ANIM, dur, durRate, newTimer, normTimer, PLAYER_TIMERS, replaySpeed, setupSpec, turnReplaySpeed, speedMode, TIMER_DEFAULT } from '../core/timer.js';
import { other } from '../core/util.js';
import { echoPinned } from '../games/echo/view.js';
import { oddPinned } from '../games/oddone/view.js';
import { TYPES, viewOf } from '../games/index.js';
import { SND, matchEndSound } from '../audio/sound.js';
import { acct, connectQuiet, hadAccount, loggedIn, redirectPending, setAfterLogin } from './accounts.js';
import { call, connectFirebase, connected, fb, netLost, serverNow } from './connect.js';
import { heldSeat, isMM, listenGame, onGameValue, resignMM } from './matchmaking.js';
import { scFollow } from './chaos.js';
import { dbGo, moveSeen, predicted, setPredicted, showNotice, stopMoves } from './moves.js';
import { liveElapsed, liveSeen, liveStop, watch } from './live.js';
import { dailySeen, dropDailyCode, keepDailyCode, openDailySoon } from './daily.js';
import { firstOver } from '../ui/onboard.js';
import { listenReacts, stopReacts } from './reactions.js';
import { friendPick, scMode, timerDefault, visibleTypes } from './releases.js';
import { matchLog, noteLeave, reportLocal, trackEnd, trackLeft, devAct } from './tracking.js';
import {
  NAV_SCREENS, spotMs, commit, cpuPlan, cpuTimer, flashTimer, holdTimer, menuNote, menuOpen, menuStep,
  pickKey, save, setCpuPlan, setCpuTimer, setFlashTimer, setHoldTimer, setMenuNote, setMenuOpen, setMenuStep,
  setSpotTimer, spotTimer, state
} from '../ui/app.js';
import { attPinned } from '../ui/attention.js';
import { scWaiting } from '../ui/chaos.js';
import { DRAW_MS, STAMP_MS } from '../ui/board.js';
import { KEY } from '../ui/config.js';
import { fingPinned } from '../ui/finger.js';
import { fxAt, startFx, zoomBusy, zoomLeft } from '../ui/fx.js';
import { render } from '../ui/render.js';
import { loadViews, squareTypes } from '../ui/views.js';
import { repStart, repStop } from '../ui/replay.js';
import { physJoin } from '../ui/physics.js';
import { noteNet } from '../ui/turnbar.js';
import { cpuTurn, playFlash, turnAlert } from '../ui/turns.js';

const REPLAY_MAX = 6;
let cond = null;                                    // the other side's turn being played back condensed: { id, to (its last action's seq), speed }
const TURN_MAX = 16;                               // a turn of many actions (rolls, draws): played back whole up to this many                              // at most this many missed moves are played back after a time away
export let net = { status: 'idle', msg: '' };             // 'idle' | 'connecting' | 'waiting' | 'connected' | 'error'
export let room = null, pendingRoom = null, roomUnsub = null, presUnsub = null;   // the room (the lobby, then the match the server runs for it) as last read; one that arrived mid-playback
export let lobby = null, lobbyUnsub = null;        // a friend room's own node (rooms/{code}: the seats, the setup, the match's id, the rematch flags, who left), kept while the match plays
export let presence = null;
export let presentingSeq = null;                          // the move being played back here right now
export let moveWait = null, moveTimer = null, timeoutBusy = false, joinCode = '', joinName = '', awayNote = '', awayTimer = null;

export function validCode(c) { return typeof c === 'string' && /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(c); }   // no constants: load() calls this before they exist
export function online() { return state.online || null; }
export function isHost() { return !!state.online && state.online.role === 'host'; }     // the host set the room up; in the match both phones are equal
function isGuest() { return !!state.online && state.online.role === 'guest'; }
// the side played at this phone: our own side online, the person's side against the computer, null when both play here
export function mySide() { return state.online ? state.online.me : state.cpu && state.cpu.length === 1 ? other(state.cpu) : null; }   // a match the computer plays both sides of has no side here
export function remoteTurn() { return !!state.online && !state.winner && state.turn !== state.online.me; }
// nothing to tap: the computer or the other player is on the move, a move of ours is still being written, or the line is down
<<<<<<< HEAD
// (a blip in the connection, under NET_LOST.afterMs, shuts nothing: a move made in it is kept and sent, net/sendmove.js)
export function blocked() { return cantMove() || (!!state.online && !connected && (netLost || !!state.sc)); }
// ...the same but for the line: an attempt played through a lost connection still goes in (net/moves.js dbMove keeps it).
export function cantMove() { return cpuTurn() || remoteTurn() || !!moveWait || scWaiting(); }   // (Super Chaos: the move is in for this round)
export function pinned() { return echoPinned() || oddPinned() || attPinned() || fingPinned() || !!viewOf('redlight').redPinned?.(); }   // an attempt under way that the player has started (Echo's pattern played, Odd One Out's grid revealed): they stay in the square until it goes in
=======
export function blocked() { return cpuTurn() || remoteTurn() || !!moveWait || (!!state.online && !connected) || scWaiting(); }   // (Super Chaos: the move is in for this round)
export function pinned() { return echoPinned() || oddPinned() || attPinned() || fingPinned() || !!viewOf('redlight').redPinned?.() || !!viewOf('bullseye').bullsPinned?.(); }   // an attempt under way that the player has started (Echo's pattern played, Odd One Out's grid revealed): they stay in the square until it goes in
>>>>>>> origin/staging
export function lockMine() { return state.lock != null && (mySide() == null || state.turn === mySide()); }
export function setNet(status, msg) { net = { status, msg: msg || '' }; noteNet(); if (status === 'error' || status === 'idle') { startBusy = false; startTap = null; startNote = null; } }   // (an error, or out of the room: Start game is a button again)
export function roomRef(path) { return fb.m.ref(fb.db, 'rooms/' + state.online.code + (path ? '/' + path : '')); }
function presRef(side, o = state.online) { return fb.m.ref(fb.db, o.game ? `gpresence/${o.game}/${side}` : `presence/${o.code}/${side}`); }
const inRoomGame = () => !!(state.online && state.online.kind === 'mm' && state.online.room);   // a friend room's match (the server runs it, as Find Match's)
export { packMatch, parseMatch };                                 // (core/records.js: the record as the database holds it)
// ----- presence: this phone's seat says whether it is online and whether the app is in front -----
export function presenceUp(o = state.online) {
  if (!fb || !o || !o.me || !(o.code || o.game) || (o.uid && o.uid !== fb.uid)) return;
  const r = presRef(o.me, o);
  fb.m.onDisconnect(r).update({ online: false, at: fb.m.serverTimestamp() }).catch(() => {});
  fb.m.update(r, { online: true, away: document.visibilityState === 'hidden', at: fb.m.serverTimestamp() }).catch(() => {});
}
export function presenceDown(side) {
  if (!fb || !state.online || !side) return;
  const r = presRef(side);
  fb.m.onDisconnect(r).cancel().catch(() => {});
  fb.m.remove(r).catch(() => {});
  if (inRoomGame()) { const l = fb.m.ref(fb.db, `presence/${state.online.room}/${side}`); fb.m.onDisconnect(l).cancel().catch(() => {}); fb.m.remove(l).catch(() => {}); }   // (the lobby's seat too)
}
function resync() {
  const o = state.online;
  if (!fb || !o) return;
  const { game, code } = o, before = room;
  // A foreground read may outlive a game switch, a rematch (same room) or a newer listener value.
  const ref = isMM() ? fb.m.ref(fb.db, `games/${game}/pub`) : roomRef();
  fb.m.get(ref).then(s => {
    if (state.online !== o || o.game !== game || o.code !== code) return;
    if (isMM()) onGameValue(s.val(), before); else if (room === before) onRoomValue(s.val());
  }).catch(() => {});
}
// The room's own node, read while this phone is in the room: the lobby, and through the match (its id, the rematch flags,
// who left). Only its two players may read it: a read refused means the room is gone (the host closed it, or it expired).
export function listenLobby(code) {
  stopLobby();
  const o = state.online;
  lobbyUnsub = fb.m.onValue(fb.m.ref(fb.db, 'rooms/' + code), s => { if (state.online === o) onRoomValue(s.val()); }, () => { if (state.online !== o) return; if (isMM()) { lobby = null; render(); } else { setMenuNote('The room was closed.'); leaveRoom(true); } });
}
export function stopLobby() { if (lobbyUnsub) lobbyUnsub(); lobbyUnsub = null; lobby = null; }
function listenRoom(code) {
  stopListening();
  listenLobby(code);
  presUnsub = fb.m.onValue(fb.m.ref(fb.db, 'presence/' + code), s => { presence = s.val(); noteNet(); if (state.online) render(); });
  listenReacts(code);
}
// This side's own parts of the match's squares (games/{id}/sides/{me}: that side alone reads it: a race square's, core/race.js;
// a hand's or a rack's, core/records.js sidePartOf): merged into
// the squares wherever the record is taken (takeFields, presentEntry), and again when the node arrives after the record.
let mySides = null;
export function setMySides(v) { mySides = v && typeof v === 'object' ? v : null; }
export function mergeMySides() {
  const me = state.online && state.online.me;
  if (!me || !mySides || !Array.isArray(state.squares)) return;
  state.squares.forEach((sq, k) => {
    if (!sq || !sq.mini || sq.owner || mySides[k] == null) return;
    if (isRace(sq.mini)) sq.mini.side = Object.assign({}, sq.mini.side, { [me]: JSON.parse(JSON.stringify(mySides[k])) });
    else sideMergeOf(sq.mini, me, mySides[k]);                     // a hand or a rack this side alone holds (rules.js sideMerge: Rummy Lite, Word Tiles)
  });
}
export function stopListening() {                                 // (the match's listeners; the room's own node stays until the room is left: stopLobby)
  mySides = null;
  clearTimeout(pendingTimer); pendingTimer = null;
  clearTimeout(spotTimer); setSpotTimer(null); clearTimeout(flashTimer); setFlashTimer(null); clearTimeout(holdTimer); setHoldTimer(null);
  clearTimeout(moveTimer); moveWait = null; presentingSeq = null; awayNote = '';
  repStop(); stopMoves();
  if (roomUnsub) roomUnsub();
  if (presUnsub) presUnsub();
  stopReacts(); liveStop();
  roomUnsub = presUnsub = null; room = pendingRoom = null; presence = null;
}

// Why a daily code room could not be opened or joined (functions/index.js openRoom, joinRoom).
const ROOM_WHY = { username: 'Daily games need an account with a username. Log in first.', update: 'Update the game to play daily games.', dmax: 'You have too many daily games going. Finish some first.', few: 'Pick at least 9 mini-games.', old: 'Your friend has to update their game before you can play together.' };
// The server refused this version a game against a person (config/online; the card is up, net/connect.js call): out of the room.
function refusedOnline(e) {
  if (!(e && e.details && e.details.online)) return false;
  state.online = null; state.screen = 'human'; setNet('idle', ''); commit(); return true;
}
// A daily code room's game has started (the friend joined: functions/index.js autoStart): this phone lets go of the room and
// opens the daily game, as from Active Games.
function enterDailyRoom(id) {
  const o = state.online;
  if (o && o.code) dropDailyCode(o.code);
  if (o && o.me) presenceDown(o.me);
  stopListening(); stopLobby();
  state.online = null; state.setup.mode = 'two'; setNet('idle', '');
  openDailySoon(id);
}
// ---------- the host: opens a room (the server picks its code), shares it, sets the match up, starts it ----------
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';               // (the server's alphabet: no I or O)
export function drawCode() {
  const a = new Uint32Array(5);
  try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 5; i++) a[i] = Math.floor(Math.random() * 1e9); }
  return Array.from(a, v => CODE_LETTERS[v % CODE_LETTERS.length]).join('');
}
export async function hostRoom(code, resume, kind) {
  if (!resume) {
    const roomKind = kind === 'daily' ? 'daily' : 'live';   // (December 2026: a code room is Live or Daily, chosen on Play Human; it starts as the friend joins)
    state.setup.hostPick = 'random';            // the host is Player 1, the friend Player 2: X and O are drawn when each match starts (the server's startRoom)
    state.stats = null;                         // an online match: never recorded as a local one
    state.online = { role: 'host', code: '', me: 'X', joined: false, shownSeq: null, matchId: null, chaos: scMode(), roomKind }; state.sc = null;   // (the room's mode: this device's choice to begin with; the code comes from the server)
    state.setup.mode = 'online'; state.screen = 'setup';
    state.setup.timer = normTimer(state.setup.timer);           // an older 1 or 3 minute choice: 30 seconds
    state.setup.clock = acct.admin || PLAYER_TIMERS.includes(timerDefault) ? timerDefault : TIMER_DEFAULT;   // the room's clock: the admin's Timer to begin with, a player's own choices only (an admin host may pick any)
  }
  setNet('connecting', resume ? `Reopening room ${state.online.code}…` : 'Opening the room…');
  commit();
  if (!resume && !validCode(state.online.code)) { state.online.code = drawCode(); commit(); }   // (the code on screen before anything goes to the server)
  if (!(await connectFirebase()) || !isHost()) return;
  const o = state.online;
  if (!resume) {
    try {
      const name = String((acct.profile && acct.profile.username) || '').slice(0, NAME_MAX) || 'Player 1';   // (hosting needs an account: always its username; the server holds to it too)
      state.setup.names[o.me] = name;
      if (!validCode(o.code)) o.code = drawCode();             // the code, drawn here and shown at once (the server opens the room under it: functions/index.js openRoom)
      commit();
      const pick = friendPick();                                   // (the mini-games picked on Challenge a friend: the server deals only those, at least PICK_MIN)
      const setupNow = () => ({ games: Object.fromEntries(visibleTypes().map(t => [t, pick.includes(t)])),
        timer: state.setup.timer || 0, clock: setupSpec(state.setup) });
      const sent = setupNow();
      const r = await call('openRoom', { want: o.code, name, side: o.me, kind: o.roomKind || 'live', pick: pickText(pick), setup: Object.assign({}, sent, { hostPick: 'random', chaos: !!o.chaos }) });
      if (state.online !== o) { if (r && r.ok) closeSeat(r.code, r.side, true); return; }   // went back while the room was opening
      if (r && r.reason === 'name') { setNet('error', 'Please pick another name.'); commit(); return; }   // (a guest's name the server's filter refused)
      if (r && r.reason && ROOM_WHY[r.reason]) { setNet('error', ROOM_WHY[r.reason]); commit(); return; }
      if (!r || !r.ok) throw new Error('refused');
      o.code = r.code; o.me = r.side;
      const now = setupNow();                                    // (the checklist or timer changed while the room was opening: that write was refused, the room did not exist yet; send it now)
      if (JSON.stringify(now) !== JSON.stringify(sent)) await dbSetup(now);
    } catch (e) {
      if (state.online !== o || refusedOnline(e)) return;
      setNet('error', e && /permission/i.test(String(e.code)) ? String(e.message) : "Couldn't open a room. Check your internet connection (switching to Wi-Fi helps) and try again."); commit(); return;
    }
  }
  if (!isHost() || !validCode(o.code)) return;
  listenRoom(o.code);
  presenceUp();
  setNet('waiting', 'Waiting for friend…'); commit();
}
function guestName() { return state.online && state.online.me ? playerName(state, other(state.online.me)) : ''; }
export async function dbSetup(patch) {
  if (!fb || !isHost() || !validCode(state.online.code)) return;
  try { await fb.m.update(roomRef('setup'), patch); } catch (e) { /* the next change tries again */ }
}
// Start: the server makes the match (a games/{id} match, as Find Match's) and points the room at it; both phones follow it there.
// The button answers the tap at once ("Starting…", a spinner, no more taps: ui/screens/setup.js reads `starting`), and stays
// so until the match's record lands (the room's `game`, then the board) or the server says no. The request is safe to
// send twice: the server takes a `starting` lock on the room and makes one match (functions/index.js startRoom; a second
// call answers { started: false } and the room's listener brings that phone along). The start's lag (the tap to the
// server's answer, then to the board) goes to the match log (`note` 'start': the admin's Match inspector).
let startBusy = false, startTap = null, startNote = null, autoStartT = null;
export const starting = () => startBusy;
// The host's Start, shown at once (December 2026): the moment it is tapped, the side reveal comes up drawing the sides
// (both names, the marks shuffling between them) while the server makes the match in the background; the real "You are
// X/O" takes its place the moment the match lands (showSides), or it goes with the error if the server says no.
export function startShuffle() {
  const o = state.online;
  if (!startBusy || !o || !o.me || state.screen !== 'setup') return null;
  return { a: playerName(state, o.me) || 'You', b: playerName(state, other(o.me)) || 'Friend' };
}
export async function startOnline() {
  const o = state.online;
  if (!fb || !isHost() || !lobby || !o.joined || !connected || startBusy) return;
  startBusy = true; startTap = Date.now(); render();
  let ok = false;
  try {
    const r = await call('startRoom', { code: o.code });
    ok = !!(r && (r.ok || r.reason === 'playing'));              // ('playing': the match is already made, from a request before: the room's game brings the board)
    if (!ok && state.online === o) setNet('error', r.reason === 'games' ? 'No mini-game can be dealt with these settings. Turn some on.' : "Couldn't start the match. Try again.");
    if (ok) startNote = { lag: Date.now() - startTap, code: o.code };
  } catch (e) { if (state.online === o) setNet('error', "Couldn't start the match. Check your connection and try again."); }
  if (!ok || state.online !== o) { startBusy = false; startTap = null; }   // (started: the room's game brings the board, which lets the button go: enterRoomGame)
  if (state.online === o) commit();
}
// The match reached from the lobby: the Starting… state ends, the start's timings go to the match log once.
function startLanded() {
  const was = startBusy; startBusy = false;
  if (startNote && startTap) { const n = startNote; startNote = null; matchLog({ k: 'note', what: 'start', lag: n.lag, board: Date.now() - startTap }); }
  startTap = null;
  return was;
}

// ---------- the guest: joins with the code (or the shared link) and takes the free seat ----------
export const JOIN_WAIT_MS = 15000, JOIN_RETRY_MS = 1500;   // (a room still opening on the host's phone: up to 15 s, asked every 1.5 s)
// A challenge accepted (net/social.js): the server has opened a friend room for the two and started its match, the
// challenger seated as the host. Each phone goes straight into it: the room's node names the match (onRoomValue), and
// from there it is a friend room's match like any other (rematches, Leave, the record).
export async function enterChallengeRoom(code, role) {
  if (!validCode(code)) return;
  stopLobby(); stopListening();
  state.stats = null; state.sc = null;
  state.online = { role: role === 'host' ? 'host' : 'guest', code, me: null, name: loggedIn() ? acct.profile.username : '', joined: true, shownSeq: null, matchId: null };
  state.setup.mode = 'online'; state.screen = 'join';
  setNet('connecting', 'Starting the match…');
  commit();
  if (!(await connectFirebase()) || !state.online || state.online.code !== code) return;
  listenRoom(code);
}
export async function joinRoom(code, name, resume) {
  if (!resume) {
    code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!validCode(code)) { setNet('error', 'Enter the 5-letter room code.'); render(); return; }
    try { localStorage.setItem(KEY + '.name', name); } catch (e) { /* no storage */ }
    state.stats = null;                         // an online match: never recorded as a local one
    state.online = { role: 'guest', code, me: null, name, joined: false, shownSeq: null, matchId: null }; state.sc = null;
    state.setup.mode = 'online'; state.screen = 'join';
  }
  setNet('connecting', resume ? 'Reconnecting…' : 'Connecting…');
  commit();
  if (!(await connectFirebase()) || !isGuest()) return;
  const o = state.online;
  try {
    // A code shared the moment it showed can reach a friend before its room is open (the host's phone draws it at once):
    // a room not there yet is "Connecting to room…" and asked for again for JOIN_WAIT_MS before it is said to be missing.
    const ask = () => call('joinRoom', Object.assign({ code: o.code, guest: true }, resume ? {} : { name: String(o.name || '').trim().slice(0, NAME_MAX) || 'Friend' }));   // the server seats this phone (the free seat, or its own from before)
    let r = await ask();
    for (const t0 = Date.now(); r && r.reason === 'missing' && state.online === o && Date.now() - t0 < JOIN_WAIT_MS;) {
      setNet('connecting', 'Connecting to room…'); commit();
      await new Promise(ok => setTimeout(ok, JOIN_RETRY_MS));
      if (state.online !== o) break;
      r = await ask();
    }
    if (state.online !== o) { if (r && r.ok && !resume) closeSeat(o.code, r.side, false); return; }   // went back while joining
    if (r && r.reason === 'name') { state.online = null; setNet('error', 'Please pick another name.'); commit(); return; }   // (a guest's name the server's filter refused: the form again, to change it)
    if (r && r.reason && ROOM_WHY[r.reason]) { state.online = null; setNet('error', ROOM_WHY[r.reason]); commit(); return; }
    if (!r || !r.ok) {
      const why = r && r.reason;
      setNet('error', why === 'full' ? 'That room is full: two players are in it already.' : why === 'started' ? 'That match has already started without you.'
        : why === 'expired' ? `The game ${o.code} has expired. Ask the host for a new code.` : `No game with the code ${o.code} is open. Check the code with the host.`);
      commit(); return;
    }
    o.me = r.side;
    if (!resume) devAct('invite-join');                           // (the growth events: a room joined)
    if (r.daily && r.game) { firstOver(); enterDailyRoom(r.game); return; }    // (a daily code: the game made as this phone joined; into it)
  } catch (e) {
    if (state.online !== o || refusedOnline(e)) return;
    setNet('error', e && /permission/i.test(String(e.code)) ? String(e.message) : 'No connection. Check your internet (switching to Wi-Fi helps) and try again.');
    commit(); return;
  }
  if (!isGuest()) return;
  o.joined = true;
  listenRoom(o.code);
  presenceUp();
  setNet('connected', ''); commit();
}

// ---------- the room as the database holds it: every change lands here ----------
function onRoomValue(r) {
  const o = state.online;
  if (!o || !fb) return;
  lobby = r;
  if (!r || !r.players) { setMenuNote('The room was closed.'); leaveRoom(true); return; }
  const mine = ['X', 'O'].find(s => r.players[s] && r.players[s].uid === fb.uid);
  if (!mine) { setMenuNote('You are no longer in that room.'); leaveRoom(true); return; }
  const inGame = o.kind === 'mm' && !!o.game && o.game === r.game;   // this phone is in the match the room points at
  if (o.me !== mine) { const old = o.me; o.me = mine; if (!inGame) { if (old) presenceDown(old); presenceUp(); } if (isHost()) state.setup.human = mine; }
  if (r.left && r.left.side !== o.me && !(inGame && state.winner)) { setMenuNote(`${String(r.left.name || other(o.me)).slice(0, NAME_MAX)} left the match`); leaveRoom(true); return; }   // (a finished match stays on show: the win screen says they left)
  if (!inGame) for (const s of ['X', 'O']) state.setup.names[s] = r.players[s] ? String(r.players[s].name || s).slice(0, NAME_MAX) : s;   // (in the match the names are the game's)
  if (r.setup) {
    if (r.setup.games && !inGame) state.setup.games = Object.assign({}, state.setup.games, r.setup.games);
    if (!inGame) { state.setup.timer = normTimer(r.setup.timer); state.setup.clock = setupSpec(r.setup); }
    o.chaos = !!r.setup.chaos;                                    // (the room's Super Chaos switch)
  }
  const wasJoined = o.joined;
  o.joined = !!(r.players.X && r.players.X.uid && r.players.O && r.players.O.uid);
  if (r.rematch && r.rematch.X && r.rematch.O && !r.left && inGame && state.winner) rematchStart();   // both want a rematch: the server starts it (either phone asks; it makes one match)
  if (wasJoined === false && o.joined && !inGame) SND.play('join');
  if (o.joined && !o.joinedAt) { o.joinedAt = Date.now(); setTimeout(() => { if (state.online === o) render(); }, 4500); }   // (the match starts as the friend joins; a start that failed shows the host a Start after a few seconds: ui/screens/setup.js)
  if (r.kind === 'daily' && r.game && r.status === 'playing') { enterDailyRoom(r.game); return; }   // (a daily code room: the game is the friend list's now, net/daily.js)
  if (r.game && (r.status === 'playing' || r.status === 'over')) {   // the match (the server runs it): into it, or the rematch's new one
    if (!inGame) enterRoomGame(r.game, mine); else render();
    return;
  }
  // the lobby
  room = r;
  // A live code whose friend joined while this host was away (the server holds the start: functions/index.js autoStart):
  // back in front, the host's phone starts it. Safe beside the server's own start (one match: the room's lock).
  if (isHost() && o.joined && r.status === 'lobby' && r.kind !== 'daily' && !startBusy && !autoStartT && document.visibilityState === 'visible') {
    autoStartT = setTimeout(() => { autoStartT = null; if (state.online === o && lobby && lobby.status === 'lobby' && o.joined && !startBusy) startOnline(); }, 1500);
  }
  if (isHost()) setNet(o.joined ? 'connected' : 'waiting', o.joined ? '' : 'Waiting for friend…');
  else if (net.status !== 'error') setNet('connected', '');
  const screen = isHost() ? 'setup' : 'join';
  if (state.screen !== screen) state.screen = screen;
  save(); render();
}
// The room's match: the same listeners and calls as a Find Match game (net/matchmaking.js), this phone's seat kept.
function enterRoomGame(id, mine) {
  const o = state.online;
  startLanded();                                                  // (Start game's Starting… ends here: the match is the room's now)
  clearTimeout(spotTimer); setSpotTimer(null); clearTimeout(flashTimer); setFlashTimer(null); clearTimeout(holdTimer); setHoldTimer(null);
  clearTimeout(moveTimer); moveWait = null; presentingSeq = null; awayNote = ''; repStop();
  state.stats = null;
  Object.assign(o, { kind: 'mm', game: id, me: mine, uid: fb.uid, joined: true, shownSeq: null, matchId: null, room: o.code }); state.sc = null;
  state.setup.mode = 'online'; state.cpu = null; setMenuOpen(false); setMenuStep('main');
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.zoom = null; state.winner = null; state.endPick = null;
  state.screen = 'board';
  setNet('connecting', 'Loading the match…');
  commit();
  listenGame(id);                                                 // (the match's listeners; the room's own node stays listened to)
  presenceUp();
}
// The room's match is over (the result on show, a rematch possible).
const matchOver = r => !!(r && r.game && isMM() && state.online.game === r.game && state.winner);
export function presenting() { return !!((state.flash && !state.flash.live) || state.done || state.spot || presentingSeq != null || stampLeft() > 0); }   // (presentingSeq covers a replay's inputs playing before the move)
// A square's stamp still playing on the board (ms left): the next move played back waits for it.
function stampLeft() {
  const at = state.stamp != null ? fxAt('stamp', state.stampId) : null, dat = state.drawStamp != null ? fxAt('draw', state.drawId) : null;   // (a drawn square's Draw stamp and shuffle too: ui/board.js DRAW_MS)
  const s = at == null ? 0 : Math.max(0, dur(speedMode() ? STAMP_MS * 0.6 : STAMP_MS) - (performance.now() - at));
  const d = dat == null ? 0 : Math.max(0, dur(DRAW_MS) - (performance.now() - dat));
  return Math.max(s, d);
}   // (Speed: the next move's glow starts as the stamp settles, not after it)
let pendingTimer = null;
// The match as the record has it: moves not yet seen here are played back first, one at a time.
export function applyMatch(r) {
  const o = state.online, rec = parseMatch(r.match);
  if (!rec) return;
  const st = rec.state;
  if (st.sc && st.sc.online) { scFollow(rec); return; }          // Super Chaos: both move at once (net/chaos.js)
  moveSeen(st);                                                   // (this phone's move in the record: the next tap can go, the call's answer or not)
  if (predicted && st.seq >= predicted.seq) {     // the server has the move that was shown here: confirmed (shown already) or corrected
    if (JSON.stringify(st.squares) === predicted.squares) o.shownSeq = Math.max(o.shownSeq || 0, predicted.seq);
    setPredicted(null);
  }
  if (o.quitting && o.matchId === st.id) { if (!st.winner) return; o.quitting = false; }   // (resigned here, shown at once, lossNow: the record's own resignation is waited for)
  if (o.matchId !== st.id) { o.matchId = st.id; o.shownSeq = st.seq; presentingSeq = null; moveWait = null; state.endPick = null; o.quitting = false; }   // a new match: nothing to play back
  if (o.shownSeq == null) o.shownSeq = st.seq;
  let missed = (st.recent || []).filter(e => e.seq > o.shownSeq).sort((a, b) => a.seq - b.seq);
  // The other side's turn still under way (their last action kept the turn, held to its square: Risky Rolls' rolls, a
  // card taken, a hit) and this phone not watching it: the board shows each action at once (the square's miniature as
  // it stands, its glow: ui/board.js), nothing played back yet; the whole turn plays back once it is over. Watching it
  // (net/live.js watch), each action plays in the square as it lands, so a turn watched whole is never replayed.
  const by = missed.length ? missed[missed.length - 1].by : null;
  if (missed.length && !st.winner && by !== o.me && st.turn === by && st.lock != null && missed.every(e => e.by === by) && !(watch && watch.sq === st.lock)) { showLive(st); return; }
  let run = 0; for (let k = missed.length - 1; k >= 0 && missed[k].by === missed[missed.length - 1].by; k--) run++;   // (the last turn's actions: played back whole, up to TURN_MAX)
  const cap = Math.max(REPLAY_MAX, Math.min(TURN_MAX, run));
  const skipped = Math.max(0, st.seq - o.shownSeq - Math.min(missed.length, cap));
  if (missed.length > cap) missed = missed.slice(-cap);
  // The other side's turn, not watched live: condensed to its outcome, every action of it at the one speed that fits
  // the whole turn into about 4 s with the glow and zoom (core/timer.js TURN_REPLAY, turnReplaySpeed), after one glow and zoom.
  if (missed.length && missed[0].by !== o.me && !(cond && cond.id === st.id && missed[0].seq <= cond.to)) {
    const theirs = []; for (const e of missed) { if (e.by !== missed[0].by) break; theirs.push(e); }
    cond = { id: st.id, to: theirs[theirs.length - 1].seq, speed: turnReplaySpeed(theirs) };
  }
  if (skipped > 0) { o.shownSeq = missed.length ? missed[0].seq - 1 : st.seq; sayAway(`${skipped} move${skipped === 1 ? '' : 's'} happened while you were away`); }
  if (missed.length) {
    // Opening a daily game cold or replaying a square that reset: wait for the old game's
    // replay hooks as well as the board. Newer records queue as usual during presentation.
    const e = missed[0], rest = missed.slice(1);
    const own = e.by === o.me && viewOf(e.type).settling, settle = own ? own() : null;   // (this phone's own move still sliding into place there: its record, a heavy redraw, waits for the slide's end: Gem Swap)
    const wait = settle ? settle.then(() => loadViews(squareTypes(st.squares))) : loadViews(squareTypes(st.squares).concat(missed.map(m => m.type)));
    if (!wait) presentEntry(st, e, rest);
    else {
      const game = o.game;
      presentingSeq = e.seq;
      wait.then(() => {
        if (state.online === o && o.game === game && o.matchId === st.id && presentingSeq === e.seq) presentEntry(st, e, rest);
      });
    }
    return;
  }
  // The move shown here is still on its way and the record is from before it: the board stays as the move left it (it went
  // back to before the move once its animation was over, as if it had not been saved).
  if (predicted && predicted.state && st.id === predicted.state.id && st.seq < predicted.seq && st.turn === o.me && !st.winner) { showLatest(predicted.state); return; }
  showLatest(st);
}
// Replay last move (December 2026): on the board, on this player's turn, the other side's last turn (every action of it,
// as the record still has them: st.recent) can be played back again from the board's foot (ui/board.js). Nothing on the
// record changes: the moves are only marked unseen here and played back as they first were (presentEntry), then the board
// is as it was. Online Classic only; none while a move plays, a square is held, or the match is over.
export function lastTurnEntries() {
  const o = state.online;
  if (!o || !o.me || state.sc || state.winner || state.turn !== o.me || state.lock != null || !room || !room.match) return null;
  const rec = parseMatch(room.match), st = rec && rec.state;
  if (!st || st.id !== o.matchId || st.winner || st.seq !== o.shownSeq || st.turn !== o.me) return null;
  const recent = (st.recent || []).slice().sort((a, b) => a.seq - b.seq), run = [];
  for (let k = recent.length - 1; k >= 0 && recent[k].by !== o.me; k--) run.unshift(recent[k]);
  if (!run.length || run[run.length - 1].seq !== st.seq) return null;   // (the last entry must be theirs, and the record's latest)
  for (let k = 1; k < run.length; k++) if (run[k].seq !== run[k - 1].seq + 1) return null;
  return run.length && run[0].after ? run : null;
}
export function replayLast() {
  const run = lastTurnEntries();
  if (!run || presenting()) return false;
  state.online.shownSeq = run[0].seq - 1;
  applyMatch(room);
  return true;
}
// The other side's turn under way, not watched: the record as it stands on the board (their square's miniature with
// each action, the turn held there), nothing marked as seen: the turn's actions play back once it is over.
function showLive(st) {
  const scr = state.screen, zoom = state.zoom;
  takeFields(st);
  state.flash = state.flash && state.flash.live ? null : state.flash; state.done = null; state.spot = null;
  state.screen = ['board', 'mini'].includes(scr) ? scr : 'board'; state.zoom = state.screen === 'mini' ? zoom : null;
  if (state.screen === 'mini' && (state.zoom == null || state.zoom === st.lock)) { state.screen = 'board'; state.zoom = null; }   // (their square is theirs to play: looked at, it is watched, above)
  save(); liveSeen();
}
function sayAway(text) {
  awayNote = text; noteNet(); render();
  clearTimeout(awayTimer); awayTimer = setTimeout(() => { awayNote = ''; noteNet(); render(); }, 5000);
}
export function takeFields(st) {
  for (const k of MATCH_FIELDS) {
    if (k === 'recent') continue;
    state[k] = st[k] === undefined ? (k === 'games' ? TYPES.slice() : k === 'timer' ? newTimer(0) : null) : JSON.parse(JSON.stringify(st[k]));
  }
  if (!Array.isArray(state.games) || !state.games.length) state.games = TYPES.slice();
  if (Array.isArray(state.squares)) state.squares.forEach(sq => upgradeMini(sq.mini));
  mergeMySides();
  state.cpu = null; state.confirm = null; state.sel = [];
}
export function showLatest(st) {
  const o = state.online, pick0 = pickKey(), live = ['board', 'mini'].includes(state.screen);
  repStop();
  takeFields(st);
  if (pickKey() != null && pickKey() !== pick0) { startFx('pick', pickKey()); SND.play('flipUp'); }   // a Find the Pair card just turned up (on the other phone, or this one's own pick coming back)
  if (live && state.winner && !state.flash) SND.play(matchEndSound());   // the match ended while this phone was on the board (not on a reload)
  state.flash = null; state.done = null; state.spot = null;
  o.shownSeq = st.seq;
  if (o.mode === 'daily') dailySeen(o.game, st.seq);              // (a daily game: the moves seen here, for the next time it is opened: net/daily.js)
  if (state.winner) { if (!['review', 'review-mini'].concat(NAV_SCREENS).includes(state.screen)) state.screen = 'win'; }   // looking back over the final board, or at a profile: stay there
  else if (!['board', 'mini'].includes(state.screen)) state.screen = 'board';
  if (!state.winner && state.lock != null && state.turn === o.me) { state.screen = 'mini'; state.zoom = state.lock; }   // our bonus move
  if (state.screen === 'mini' && state.zoom == null) state.screen = 'board';
  sayMissed(st);
  turnAlert();                                                    // (the turn come round here without a replay: a missed turn, a move while away)
  save(); liveSeen();
}
// The other side's turn has played back here (or was skipped; ui/turns.js turnAlert, from every way the turn comes round
// to this phone): this player's turn clock starts now (net/moves.js dbGo; the server's own fallback is startBy).
export function clockGo() {
  const o = state.online, t = state.timer;
  if (!o || !o.me || state.sc || state.winner || state.turn !== o.me || !t || t.for !== o.me || t.deadline != null || t.startBy == null || state.flash || state.spot) return;
  dbGo(`${o.matchId}:${state.moves}:${t.startBy}`);
}
// A turn's time ran out (core/board.js timeoutMove): both phones say so once (the record's timer.miss).
let missSeen = null;                                              // `${match}:${n}`: the last one seen here
function sayMissed(st) {
  const m = st.timer && st.timer.miss, key = `${st.id}:${m ? m.n : 0}`, seen = missSeen;
  missSeen = key;
  if (!m || key === seen || !seen || seen.split(':')[0] !== String(st.id)) return;   // (the first look at a match: what is there already is not news)
  if (m.kind === 'closed' || m.kind === 'clock') return;           // (a move under way, ended: its entry plays back with the words; a match clock at zero: the result screen says so)
  const who = state.online.me === m.by ? 'You' : playerName(state, m.by);
  sayAway(m.kind === 'missed' ? `${who} ran out of time · turn missed` : `${who} ran out of time · turn over`);   // (the match's note line, as for moves made while away)
}
// One move from the record, played back as a phone that watched it live would see it, in order: the
// square lit up on the board as it was before the move (unclaimed, not yet filled in), the zoom and the
// move, then back to the board, where a square won stamps in. Squares that moves still to play back will
// change show what they were until their turn comes (a phone catching up plays them one by one).
export function presentEntry(st, e, rest) {
  const o = state.online, view = state.squares;                 // this phone's board, as it last showed it
  const clone = x => JSON.parse(JSON.stringify(x));
  takeFields(st);
  for (const k of new Set((rest || []).map(x => x.square))) {
    if (k === e.square) continue;
    const next = rest.find(x => x.square === k), was = next.before || (view && view[k]);
    if (was) state.squares[k] = clone(was);
  }
  const before = e.before || (view && view[e.square]) || null;
  state.squares[e.square] = clone(e.after); mergeMySides();
  state.turn = e.by; state.lock = e.kind === 'again' ? e.square : null;
  state.moves = e.moves; state.lastSquare = e.square; state.lastBy = e.by;
  const over = e.kind === 'match' || (!!st.winner && (e.bombs || []).some(b => b.boom));   // (or a bomb gone off as the turn ended decided it: Hot Potato)
  state.winner = over ? st.winner || e.winner : null;           // (the match's result: a square won can also leave a draw)
  if (!over) { state.winLine = null; state.winReason = null; state.counts = null; }
  const f = Object.assign({}, e); delete f.after; delete f.seq; delete f.moves; delete f.before;
  const done = !over && e.kind !== 'again' ? f : null;
  state.spot = null; state.stamp = null;
  presentingSeq = e.seq;
  if (e.by === o.me && !e.timeout) { state.flash = f; state.done = done; state.screen = 'mini'; state.zoom = e.square; state.draft = ''; state.notice = null; physJoin(f) || playFlash(); }   // (physJoin: a physics shot already moving here plays on from where it is)
  else {
    // The other player's move: the square as it was until their inputs have played (ui/replay.js), then the
    // square as the move left it and the move's own animation.
    const mini0 = before ? clone(before) : null;
    if (mini0) { state.squares[e.square] = clone(mini0); mergeMySides(); }   // (this side's own part goes on the square as it was, too: its hand or rack is not the other player's move's to change, and never turns to backs while their move replays)
    const el = liveElapsed(e);                                   // (watched live as it went: the move carries on from where it was shown, at its own speed)
    const start = () => repStart({ sq: e.square, by: e.by, type: f.type, mini: mini0 ? mini0.mini : state.squares[e.square].mini, move: f.m, list: mini0 ? f.rep : null, timeout: !!f.timeout, speed: el ? 1 : cond && cond.id === st.id && e.seq <= cond.to ? cond.speed : replaySpeed(),
      onMove: () => { state.squares[e.square] = clone(e.after); mergeMySides(); state.flash = f; state.done = done; state.draft = ''; state.notice = null; if (el) playFlash(false, 1, undefined, undefined, el); else playFlash(); save(); render(); } });
    showRemoteMove(e.square, moveLabel(e), mini0, start);
  }
  save(); render();
}
// After a result has played out here: the move counts as seen, and the record is looked at again.
export function applyPending() {
  clearTimeout(pendingTimer); pendingTimer = null;
  if (!state.online) return;
  if (presentingSeq != null) { state.online.shownSeq = Math.max(state.online.shownSeq || 0, presentingSeq); presentingSeq = null; save(); }   // seen: never played back again
  const wait = Math.max(stampLeft(), zoomLeft());                 // (the stamp's event waits for the zoom-out to land: counted in it; with none, the zoom-out itself)
  if (wait > 0) { pendingTimer = setTimeout(applyPending, wait + 30); return; }   // a square just won stamps in first, then the next move
  const r = pendingRoom || room; pendingRoom = null;
  if (r && !presenting()) { if (r.kind === 'mm') onGameValue(r.pub); else onRoomValue(r); }
}
// A move by the other player (or a timed-out one): the board first, with the square lit up and a
// label (and drawn as it was before the move), then the zoom and the move's animation. The flash is
// already set; it only starts as the mini-game comes into view (playFlash), not while the square glows.
function showRemoteMove(i, label, before, start) {
  clearTimeout(spotTimer); setSpotTimer(null);
  if (state.screen === 'mini' && state.zoom === i && !state.spot) { state.draft = ''; state.notice = null; start(); return; }   // already looking at this square (a bonus move, or a watcher): it plays right here
  state.spot = { square: i, by: state.turn, label, before: before || null };
  startFx('spot', state.spot); SND.play('spot');
  state.screen = 'board'; state.zoom = null; state.draft = ''; state.notice = null;
  setSpotTimer(setTimeout(() => {
    setSpotTimer(null);
    if (!state.spot) return;
    const sq = state.spot.square;
    state.spot = null;
    state.screen = 'mini'; state.zoom = sq;
    save(); render();                                             // the zoom into the square (ui/fx.js)...
    const z = zoomBusy();
    if (z > 0) setSpotTimer(setTimeout(() => { setSpotTimer(null); start(); save(); render(); }, z));   // ...then the move, once it has landed
    else { start(); save(); render(); }
  }, spotMs()));
}
function moveLabel(f) { return f.timeout ? `${playerName(state, f.by)} ran out of time` : `${playerName(state, f.by)} plays here`; }
// Rematch: both players have to want it. A tap puts this side's flag on the room (rooms/{code}/rematch/{side}); the
// other phone shows "[name] wants a rematch" under its Rematch button, and the requester waits ("Waiting for
// [name]…", Cancel takes the flag off). Once both flags are in, the server starts the next match (startRoom, asked
// for by either phone: it makes one match, the same choice of sides as before; the host's Random is drawn again).
export async function rematchOnline() {
  const o = state.online;
  if (!fb || !lobby || !state.winner || !connected || !o || !o.me || !validCode(o.code) || lobby.left) return;
  if (lobby.rematch && lobby.rematch[o.me]) return;             // asked already: waiting
  try { await fb.m.set(roomRef('rematch/' + o.me), fb.m.serverTimestamp()); } catch (e) { /* the button stays */ }
}
export async function rematchCancel() {
  const o = state.online;
  if (!fb || !o || !o.me || !validCode(o.code)) return;
  try { await fb.m.remove(roomRef('rematch/' + o.me)); } catch (e) { /* the flag stays; the next tap tries again */ }
}
let rematchBusy = false;
async function rematchStart() {
  const o = state.online;
  if (!fb || !o || !validCode(o.code) || !connected || rematchBusy) return;
  rematchBusy = true;
  try { await call('startRoom', { code: o.code }); } catch (e) { if (e && e.details && e.details.online) await rematchCancel(); /* else the flags stay: the next room value tries again */ }
  rematchBusy = false;
}
// The database side of leaving a friend room: a match under way ends as a loss for the one leaving (the server's
// resign), then the room is marked left (the other phone shows the result, with no rematch).
export function tellLeft() {
  const o = state.online;
  if (!fb || !o || !validCode(o.code) || !o.me || !lobby || lobby.left) return Promise.resolve();
  const code = o.code, left = { side: o.me, name: playerName(state, o.me), at: fb.m.serverTimestamp() };
  const resign = o.kind === 'mm' && o.game && (!state.winner || o.quitting) ? call('resign', { game: o.game }).catch(() => {}) : Promise.resolve();   // a match under way: it ends as a loss for the one leaving
  return resign.then(() => fb.m.set(fb.m.ref(fb.db, `rooms/${code}/left`), left));
}
// Leaving a friend match under way through the menu: it ends as a loss for this side (the server's record), and this phone
// stays for the result (the loss screen, from the record as it comes back) before the main menu; the other phone
// sees the win screen. A phone that cannot reach the server goes straight to the menu.
export function leaveMatch() {
  const o = state.online;
  setMenuOpen(false); setMenuStep('main'); state.confirm = null;
  if (!fb || !o || !validCode(o.code) || !lobby) { leaveRoom(false); return; }
  if (state.winner || o.kind !== 'mm' || !o.game) { leaveRoom(false); return; }   // over already (or no match yet): the main menu
  lossNow();                                                      // (the loss screen at once; the server is told behind it)
  tellLeft().catch(() => { if (state.online && state.online.code === o.code && state.online.quitting) { setMenuNote('You left the match: it counts as a loss.'); leaveRoom(true); } });
}
// Resigning shows its result at once (December 2026: the loss screen waited for the server's answer, seconds after a
// quiet spell): the resignation is applied to this phone's copy of the match as the server will apply it to the record
// (core/records.js resignLocal: the other side wins, 'resign'), the loss screen with its sound comes up, and the call
// runs behind it. Until the record says the same, anything else it brings (the other side's move, landed in between) is
// left alone (applyMatch: `quitting`), so the screen never goes back to the board.
export function lossNow() {
  const o = state.online;
  if (!o || !o.me || state.winner) return false;
  clearTimeout(spotTimer); setSpotTimer(null); clearTimeout(flashTimer); setFlashTimer(null); clearTimeout(holdTimer); setHoldTimer(null);
  clearTimeout(moveTimer); moveWait = null; presentingSeq = null; repStop();
  if (!resignLocal(state, o.me)) return false;
  o.quitting = true;
  state.zoom = null; state.confirm = null; state.endPick = null; state.screen = 'win';
  SND.play('swish'); SND.play(matchEndSound(), { at: 0.25 });
  commit();
  return true;
}
// Leaving through the menu or from the result: the other player is told (a match under way is lost) and this phone
// goes to the main menu.
export function leaveRoom(silent) {
  const o = state.online;
  if (fb && o && o.me) presenceDown(o.me);
  if (fb && o && validCode(o.code) && !silent) tellLeft().catch(() => {});
  stopListening(); stopLobby();
  state.online = null;
  setNet('idle', '');
  setMenuOpen(false); setMenuStep('main');
  state.screen = 'menu'; state.confirm = null; state.setup.mode = 'two'; state.spot = null; state.flash = null; state.done = null; state.lock = null;
  state.timer = newTimer(0);
  commit();
}
// Back out of a lobby, before the match starts. The host closes the room: it is deleted, so the code
// stops working and a friend already in it is told. A guest gives up the seat and the host's room
// stays open for them to try again. Either way this phone lets go of the room and goes back one
// screen: the host to Play Online, the guest to the join form (name and code still filled in).
export function leaveLobby() {
  const o = state.online;
  if (!o) return;
  if (o.kind === 'mm' && o.game) { leaveRoom(); return; }           // a match is on: leaving it tells the other player
  const host = o.role === 'host';
  if (host && o.roomKind === 'daily' && fb && validCode(o.code) && o.me && lobby && lobby.status === 'lobby') {   // a daily code outlives its lobby screen (December 2026): the room stays, listed on Active Games (net/daily.js)
    keepDailyCode(o.code, o.me);
    const pr = fb.m.ref(fb.db, `presence/${o.code}/${o.me}`); fb.m.onDisconnect(pr).cancel().catch(() => {}); fb.m.remove(pr).catch(() => {});
    stopListening(); stopLobby();
    setMenuNote(`Code ${o.code} stays open for 3 days. Your game starts when a friend joins.`);
    state.online = null; setNet('idle', '');
    state.screen = 'games'; state.setup.mode = 'two'; state.notice = null; state.timer = newTimer(0);
    commit(); return;
  }
  if (fb && validCode(o.code) && o.me) closeSeat(o.code, o.me, host);
  stopListening(); stopLobby();
  state.online = null;
  setNet('idle', '');
  state.screen = host ? 'friend' : 'join'; state.setup.mode = 'two'; state.notice = null; state.timer = newTimer(0);
  commit();
}
// The database side of leaving a lobby: this phone's presence first (the rules want the seat still
// ours for that), then the seat or, for the host, the whole room and both presence entries.
export function closeSeat(code, side, host) {
  const { m, db } = fb, pres = s => m.ref(db, `presence/${code}/${s}`);
  m.onDisconnect(pres(side)).cancel().catch(() => {});
  m.remove(pres(side)).catch(() => {})
    .then(() => m.remove(m.ref(db, host ? `rooms/${code}` : `rooms/${code}/players/${side}`)))
    .then(() => host ? Promise.all(['X', 'O'].map(s => m.remove(pres(s)).catch(() => {}))) : null)
    .catch(() => {});
}
// Leave whatever match is on (the in-game menu's Main menu): online that tells the other player too.
// Whether leaving the match now counts as a loss: any online match under way, or a local one while logged in.
export function leaveLoses() {
  if (state.winner) return false;
  if (isMM()) return true;
  if (state.online) return false;                                 // (a lobby: nothing to lose)
  return loggedIn();
}
export function quitMatch() {
  noteLeave();                                                    // (the square on screen as the match is left: net/tracking.js)
  if (isMM()) { if (state.online.room) leaveMatch(); else resignMM(); return; }   // (a friend room's match: the loss, then the room marked left)
  if (state.online) { leaveLobby(); return; }
  let lost = false;
  if (leaveLoses() && resignLocal(state, state.setup.human === 'O' ? 'O' : 'X')) { trackEnd(); reportLocal(); lost = true; }   // a loss for player 1, recorded
  else trackLeft();                                               // (a guest's local match left part way: abandoned, its end reported all the same)
  clearTimeout(cpuTimer); setCpuTimer(null); setCpuPlan(null);
  clearTimeout(spotTimer); setSpotTimer(null);
  clearTimeout(flashTimer); setFlashTimer(null);
  clearTimeout(holdTimer); setHoldTimer(null); repStop();
  setMenuOpen(false); setMenuStep('main');
  state.flash = null; state.done = null; state.spot = null; state.lock = null;
  state.screen = lost ? 'win' : 'menu'; state.zoom = null; state.confirm = null;   // a loss that counts: its summary first, then the main menu
  if (lost) state.endPick = null;
  commit();
}
// The invite (Share invite, Copy invite): the one text net/invite.js buildInvite makes, the code and the /join/CODE link in
// it, shared as that text alone with no separate url field (some apps share the url instead of the text; AirDrop alone
// gets the link, net/platform.js shareText) and copied as the same text. The link joins at once; the code goes in the Join screen.
export async function shareRoom() {
  const text = buildInvite(state.online.code);
  devAct('invite', 'share');                                      // (the growth events: an invite sent, by its channel)
  try { if (await shareText(text, inviteLink(state.online.code))) return; }                      // (the share sheet: the app's or the browser's, net/platform.js)
  catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(String(e.message || '')))) return; }
  await copyInvite(true);                                          // (no share sheet here: the invite is copied instead)
}
// Copy invite: the same text, on the clipboard.
export async function copyInvite(fallback, code) {                // (code: a daily code still open, copied again from Active Games)
  const text = buildInvite(code || state.online.code);
  if (!fallback) devAct('invite', 'copy');
  let note = 'Invite copied';
  try { await copyText(text); } catch (e) { note = text; }
  showNotice(note, 1800);
}
// Back after a reload or a time away: the same room and seat, from localStorage.
export function resumeOnline() {
  if (!state.online) return;
  if (isMM()) {
    const o = state.online;
    setNet('connecting', 'Reconnecting…'); render();
    connectQuiet().then(ok => {
      if (!isMM() || state.online !== o) return;
      if (!ok) { setNet('error', 'Online play needs an internet connection. Check it and try again.'); commit(); return; }
      listenGame(o.game); if (validCode(o.room)) listenLobby(o.room); presenceUp();   // (a friend room's match: its room too, for the rematch and who left)
    });
    return;
  }
  if (state.online.role === 'host') hostRoom(state.online.code, true);
  else joinRoom(null, null, true);
}

// Its listeners: main.js calls this once, in the page's original order of listeners.
export function init() {
  document.addEventListener('visibilitychange', () => {
    const held = heldSeat();
    if (held) presenceUp(held);
    const o = state.online;
    if (!fb || !o || !o.me || !(o.code || o.game)) return;
    fb.m.update(presRef(o.me), { online: true, away: document.visibilityState === 'hidden', at: fb.m.serverTimestamp() }).catch(() => {});
    if (document.visibilityState === 'visible') resync();   // back in front: whatever happened meanwhile
  });
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setAwayNote(v) { awayNote = v; }
export function setJoinCode(v) { joinCode = v; }
// A join link opened (main.js, ui/input.js's Leave & Join), 28 December 2026, Jared: someone with no account is asked
// first, on the join screen (ui/screens/online.js renderJoin): Log in or create account, or a name to play as a guest.
// It no longer seats them as "Friend" unasked. Someone logged in, or whose saved sign-in is on its way back, joins at
// once as before (the server seats an account under its username). The code is kept on the device while they sign in
// (a sign-in that leaves the page comes back to it: accounts.js afterAccount 'join').
export let joinInvite = false;
const INVITE_KEY = KEY + '.joinLink';
export function setJoinInvite(v) { joinInvite = !!v; }
export function inviteKeep(code) { try { if (code) localStorage.setItem(INVITE_KEY, code); else localStorage.removeItem(INVITE_KEY); } catch (e) { /* no storage */ } }
export function inviteKept() { try { const c = localStorage.getItem(INVITE_KEY) || ''; return /^[A-Z]{5}$/.test(c) ? c : ''; } catch (e) { return ''; } }
export function linkJoin(code) {
  if (loggedIn() || hadAccount() || redirectPending()) { joinInvite = false; joinRoom(code, joinName.trim() || 'Friend', false); return; }
  joinInvite = true; joinCode = code; state.online = null; state.screen = 'join'; setNet('idle', ''); commit();
}
export function setJoinName(v) { joinName = v; }
export function setMoveTimer(v) { moveTimer = v; }
export function setMoveWait(v) { moveWait = v; }
export function assignNet(v) { net = v; }
export function setPendingRoom(v) { pendingRoom = v; }
export function setPresUnsub(v) { presUnsub = v; }
export function setPresence(v) { presence = v; }
export function setPresentingSeq(v) { presentingSeq = v; }
export function setRoom(v) { room = v; }
export function setLobby(v) { lobby = v; }   // (the tests)
export function setRoomUnsub(v) { roomUnsub = v; }
export function setTimeoutBusy(v) { timeoutBusy = v; }
