// Input: the page's click handler (each game's own controls go to its view.js: actions), the keyboard,
// scrolling lists, and joining by link.
import { busyNow } from './busy.js';
import { flipNewsCard, newsDone, openNewsHistory, refreshNewsHistory } from './news.js';
import { startChaos } from '../core/chaos.js';
import { settleTurn } from '../core/board.js';
import { restrictGames, freshGames, clearOut } from '../core/games.js';
import { levelOf } from '../core/aiw.js';
import { DEMO } from './demo.js';
import { NAME_MAX, dealable, normCpu, normLocal, normSetup, seatLocal, startCpu, startMatch } from '../core/match.js';
import { fillNine, noteBoard, prepDeal } from './rotation.js';
import { resignLocal } from '../core/records.js';
import { normTimer, speedMode, timerSpec, turnOpen, turnSecs } from '../core/timer.js';
import { hpSel, setHpSel } from '../games/hexapawn/view.js';
import { GAMES, TYPES } from '../games/index.js';
import { other, PRACTICE_SQ } from '../core/util.js';
import { SND } from '../audio/sound.js';
import { tapGear } from '../net/gear.js';
import {
  acct, afterLogin, askDelete, cancelDelete, connectQuiet, deleteAccount, gateAct, gateOn, loggedIn, loginMail, loginMsg, loginPass, loginReset, loginWith, logout,
  needAccount, saveUsername, setAfterLogin, setLoginMail, setLoginMsg, setLoginPass, setUnameDraft, unameDraft, isPremium
} from '../net/accounts.js';
import { activeElsewhere, searchBot, cancelSearch, closeIntro, findAgain, isMM, onIntroClosed, openFind, resignMM, resumeMatch, search, showSides, startSearch } from '../net/matchmaking.js';
import { attemptMove, dbOpen, setTapEl, showNotice, tapEl } from '../net/moves.js';
import { chatOn, chatOpen } from '../net/chat.js';
import { reactCooling, rx, sendReact } from '../net/reactions.js';
import { friendPick, isVault, nowReleases, outLineup, pickOk, releaseAt, rematchPick, scMode, scPicked, setMode, visibleTypes } from '../net/releases.js';
import {
  dbSetup, hostRoom, isHost, joinCode, joinName, joinRoom, leaveLobby, leaveLoses,
  applyMatch, blocked, leaveRoom, lockMine, presenting, mySide, pinned, remoteTurn, quitMatch, rematchCancel, rematchOnline, room, setJoinCode, setJoinInvite, setJoinName, inviteKeep, linkJoin,
  setNet, shareRoom, copyInvite, startOnline, validCode, replayLast
} from '../net/room.js';
import { stopPinned } from './stops.js';
import { attemptIn } from './underway.js';
import { liveSquare, liveUnwatch, liveWatch, setWatch } from '../net/live.js';
import { flipCard, lineupCanPlay, lineupOpen, setLineupOpen } from './lineup.js';
import { tapRate } from './rate.js';
import { castVote, voteNow } from '../net/votes.js';
import { setVotesOpen, votesOpen, voteTipDone } from './votes.js';
import { founderDone, setPerksOpen } from './perks.js';
import { unlockDone } from './unlocked.js';
import { premiumAsk, premiumAskClose, goPremium, premiumAction } from './premium.js';
import { askAct } from './acctask.js';
import { foundDone } from './foundask.js';
import { abandonHeld, continueHeld, holdingLocal, isParked, parkLocal, devAct, devStep, noteHelp, noteLeave, noteRematch, reportLocal, trackEnd, trackLeft, trackStart } from '../net/tracking.js';
import { markMine } from '../net/owner.js';
import {
  RNG, advOpen, app, commit, cpuPlan, cpuTimer, flashReady, menuNote, menuOpen, menuStep, save, setAdvOpen,
  sbx, setCpuPlan, setCpuTimer, setMenuNote, setMenuOpen, setMenuStep, state, zoomedType
} from './app.js';
import { clipStep, clipTap } from './clips.js';
import { closeExplain, explainT, openExplain, practiceEnd, practiceStart, resetCredits, toggleCredits } from './explainer.js';
import { fingGo } from './finger.js';
import { myTurnStop, startFx, tapPop } from './fx.js';
import { STARTER, coachOpen, firstOver, seenOnce } from './onboard.js';
import { nextSeries } from './series.js';
import { setPace } from './pace.js';
import { backspace, submitWord, typeLetter } from './keyboard.js';
import { render } from './render.js';
import { closeOnlineAsk, onlineAsk, onlineBlocked, openOnlineAsk, updateNeeded } from './update.js';
import { matchStale, setStaleConfirm } from './screens/stale.js';
import { haptic, startLink } from '../net/platform.js';
import { updateNow } from '../net/liveupdate.js';
import { setMarkNote, setMusic, setSound, setVibration, setLbShown } from './settings.js';
import { scJointFrame, scPopup, scSkip } from './chaos.js';
import { rep, repActive, repNote, repSkip, repVal } from './replay.js';
import { runGo } from './runner.js';
import { closeQuick, openQuick, quick, quickGone } from './screens/quickprof.js';
import { pickColor } from '../net/colors.js';
import { hist, loadRatingHistory, openHistory, openProfile, prof, profileBack, colorLocked, gearLocked, setGearTab, setHist } from './screens/profile.js';
import { openLeaderboard } from './screens/leaderboard.js';
import { chaosSetup, friendPicker, setGames, setupTypes, tplAct, tplCue, tplMore } from './screens/setup.js';
import { cpuStop, cpuTurn, dismissFlash, flashAnimating, scheduleCpu, skipFlash } from './turns.js';
import { closeReport, openReport } from './report.js';
import { challengeKind, setChallengeKind, setNotify, answer, cancelOut, cancelSent, challenge, dailyRematch, warmSocial, friendAdd, friendAnswer, friendDrop, reportClose, reportOpen, reportSend, reportSet, searchInput, sentDone, setBlock, setNote, setPrivacy } from '../net/social.js';
import { setMoreFor } from './screens/social.js';
import { gcOpen } from '../net/gamecenter.js';
import { setHeatBy, toggleAllMinis } from './screens/statspage.js';
import { pushStart } from '../net/push.js';
import { cancelDailyCode, daily, dailyAck, dailyNext, dailySeek, dailyUnseek, isDailyMatch, leaveDaily, leaveForLater, openDaily, seekBusy, seeking, showSeek } from '../net/daily.js';
import { shareResult } from './sharecard.js';


// The login screen's buttons: Google, Apple, the email's Log in and Create account (net/accounts.js loginWith).
const LOGIN_ACTS = { 'login-google': 'google', 'login-apple': 'apple', 'login-email': 'email', 'login-create': 'create' };
// A mini-game's own control: the view whose actions have it.
const gameAction = act => { for (const t in GAMES) { const a = GAMES[t].view && GAMES[t].view.actions; if (a && Object.hasOwn(a, act)) return a[act]; } return null; };
// A tap inside a scrolling list never moves it: anything the browser does on its own (bringing a box it
// focuses fully into view) is put back before the next frame. A drag is a scroll and fires no click.
let tapScroll = null;
// A shared link (/join/CODE, net/invite.js, or ?room=CODE): the code read forgivingly (any case, spaces or stray characters
// dropped), from any address that opened the game: the page's own at the start, or a deep link handed to the app (net/platform.js).
export function linkCode(url) {
  let v = null;
  try { const u = new URL(url || startLink(), 'https://tictacchaos.com/'), j = /^\/join\/([^/]+)\/?$/i.exec(u.pathname); v = j ? decodeURIComponent(j[1]) : u.searchParams.get('room'); } catch (e) { return null; }
  const c = String(v || '').toUpperCase().replace(/[^A-Z]/g, '');
  return validCode(c) ? c : null;
}
// A match is under way on this phone: online (a Find Match game, or a friend match that has started), or
// a local one on its board. A lobby, or a match already over, is not.
export function matchUnderway() {
  if (state.winner) return false;
  if (state.online) return isMM() || !!state.online.matchId;
  return ['board', 'mini'].includes(state.screen) && Array.isArray(state.squares) && state.squares.length === 9;
}
// The result on show is this phone's own move (not the computer's, not the other player's played back here).
function ownResult() { return !repActive() && !cpuTurn() && !remoteTurn() && !(state.sc); }
export let joinAsk = null;                             // a shared link opened during a match: { code }, until Leave & Join or Stay
// "Start a new game?" (November 2026): a local match saved from the last visit (net/tracking.js heldLocal, the menu's
// Continue match) is lost by anything that starts another match. Every new-match path goes through guardNew: with a saved
// match, the question first; Keep playing (the default) goes back into the saved match, Start new gives it up (reported
// as closed, as before) and then starts. Paths: Play (the first visit's), Play Computer's Start and Same phone's Start.
// (Find Match, hosting or joining a room, daily games and challenges put it aside instead: below.)
export let newAsk = null;                              // { go, at }: what Start new goes on to do, and when it was asked
export const setNewAsk = v => { newAsk = v; };
// December 2026 (Jared): only a new LOCAL match (local = true: Play Computer, Same phone, the first visit's Play)
// asks and gives the held match up; an online or daily game opened instead puts it aside (parkLocal) and it waits in
// Active Games for Continue.
export function guardNew(go, local = false) {
  if (!local && !isParked() && liveHere()) { parkLocal(); go(); return; }
  if (!holdingLocal()) { go(); return; }
  if (!local) { go(); return; }                         // (already parked: nothing in the page to lose)
  newAsk = { go, at: Date.now() }; SND.play('tap'); render();
}
// The question closed with nothing chosen: the saved match stays held, the screen under it as it was.
export function closeNewAsk() { newAsk = null; SND.play('ccBack'); render(); }
// Starting a game against a person, with this version too old for that (config/online: ui/update.js): the card instead.
// Games already under way are never asked here. guardOnline: the same for a link, back on the menu.
const PEOPLE = new Set(['host', 'host-share', 'join', 'search-go', 'find-again', 'so-ch', 'so-rematch', 'so-yes', 'ask-leave']);
function startsOnline(act) {
  if (PEOPLE.has(act)) return true;
  if (act === 'find-go') return !activeElsewhere();
  if (act === 'rand-go') return challengeKind === 'daily' ? !seeking : !activeElsewhere();
  if (act === 'host-retry') return !(state.online && room);      // (a room already open: only the line to it is made again)
  if (act === 'rematch') return !!state.online && !isDailyMatch();   // (a daily rematch may accept their request, which an older app may do: the server says)
  return false;
}
const playCpu = () => guardNew(() => { state.setup.mode = 'two'; state.setup.vs = 'cpu'; normSetup(state.setup); normCpu(state.setup); state.screen = 'setup'; setAdvOpen(false); commit(); }, true);
export function guardOnline(go) {
  if (!onlineBlocked()) { guardNew(go); return; }
  openOnlineAsk(); if (!state.online && (state.screen === 'join' || state.screen === 'find')) state.screen = 'menu'; commit();
}
const ASK_TAP_MS = 350;                                // a tap outside the card this soon after it opened is the opening tap's second half (a double tap), not a close
// A local match in the page, under way (on the menu or still on its board: the in-game menu's Play into a daily game).
const liveHere = () => !state.online && !state.practice && !state.winner && Array.isArray(state.squares) && (holdingLocal() || (state.stats && state.stats.id && !state.stats.sent && ['cpu', 'local'].includes(state.stats.mode)));
function resumeHeld() {
  if (!continueHeld()) return false;
  if (state.lock != null && !state.winner) { state.screen = 'mini'; state.zoom = state.lock; } else { state.screen = 'board'; state.zoom = null; }
  return true;
}
// Leave & Join: the match is left as from the menu (a loss where it counts, recorded), then the join form for the link's code.
async function leaveAndJoin(code) {
  joinAsk = null;
  clearTimeout(cpuTimer); setCpuTimer(null); setCpuPlan(null);
  noteLeave();
  if (isMM()) await resignMM();
  else if (state.online) leaveLobby();
  else if (leaveLoses() && resignLocal(state, state.setup.human === 'O' ? 'O' : 'X')) { trackEnd(); reportLocal(); }
  else trackLeft();                                // (a guest's match left: abandoned, net/tracking.js)
  setMenuNote('');
  setJoinCode(code); state.online = null; state.setup.mode = 'two'; state.screen = 'join'; setNet('idle', '');
  commit();
  linkJoin(code);                                                  // (the link joins at once; someone with no account is asked first)
}

// A local match just started (Play Computer, Same phone, a rematch): the side reveal first, "You are X" (or O) against
// the computer; on a shared phone, who is which.
function revealSides() {
  const n = p => { const v = state.setup.names[p]; return v && v !== p ? v : p === state.setup.human ? 'Player 1' : 'Player 2'; };   // (a name left blank is its side's letter: here, who it is)
  const players = { X: { name: n('X') }, O: { name: n('O') } };
  showSides(players, state.cpu && state.cpu.length === 1 ? other(state.cpu) : null);
}
// Play Computer's start (its setup screen's Start, and the rematch): you against the computer, your side as picked
// (Random drawn again each time), its level, the mini-games ticked.
// The guided first match (ui/onboard.js): the starter board, the player X and moving first, the computer on Easy; the
// setup's own checklist, side and level left as they were. coach: the first match's three tips (its rematches: none).
export function playStarter(coach, then, quiet) {   // (quiet: no side reveal: the first visit's own match, straight onto the board)
  const s = state.setup, keep = { games: s.games, vsCpu: s.vsCpu, vs: s.vs, mode: s.mode };
  s.vs = 'cpu'; s.mode = 'two';
  const vis = visibleTypes();
  // The first match: the starter's nine, topped up from the rest where one of them cannot be dealt here (not released
  // yet as this page has it, off on this platform), never a game twice (ui/rotation.js fillNine). Its rematches: every
  // game this player may play, as Play Computer deals (November 2026: a tester's rematches were the same nine each time).
  s.games = Object.fromEntries(TYPES.map(t => [t, coach ? STARTER.includes(t) : !isVault(t)]));
  s.vsCpu = { pick: 'X', level: 'easy' };
  const name = (loggedIn() ? acct.profile.username : '') || 'You';
  setMode('classic');
  restrictGames(s.games, vis);
  fillNine(s.games, vis, t => dealable(t), RNG);
  prepDeal(state);
  const ok = startCpu(state, RNG, name);
  Object.assign(s, keep);
  if (!ok) return false;
  state.starter = true; state.guided = coach ? { step: 0 } : null;
  if (coach) firstOver();                                       // (the first match is under way: finished or quit, the menu after it is the full one)
  noteBoard(state);
  if (then) then();
  trackStart(); if (!quiet) revealSides(); commit();
  return true;
}
export function playComputer(then) {
  const name = (loggedIn() ? acct.profile.username : '') || 'You';
  setMode('classic');
  const s = state.setup, vis = visibleTypes(), keep = freshGames(clearOut(s, nowReleases(), outLineup), vis.filter(t => !isVault(t)), releaseAt, Date.now()).games;   // (an out-of-lineup game: off until picked)
  s.games = restrictGames(Object.assign({}, keep), vis);       // never a game this player may not see (on a copy: the checklist keeps the rest as it was)
  prepDeal(state);                                            // (the games dealt here lately last: ui/rotation.js)
  let ok; try { ok = startCpu(state, RNG, name); } finally { s.games = keep; }
  if (!ok) return false;
  noteBoard(state);
  if (typeof then === 'function') then();
  trackStart(); revealSides(); commit();
  return true;
}

// Same phone's match (and its rematch): dealt from the friend set (net/releases.js friendPick: never a game with hidden
// hands), as Play Computer's checklist is left as it was; the match keeps its own list for its resets (state.games).
function startSame() {
  const s = state.setup, keep = s.games, pick = friendPick(true);
  s.games = Object.fromEntries(TYPES.map(t => [t, pick.includes(t)]));
  try { return startMatch(state, RNG); } finally { s.games = keep; }
}
const sq0Owned = i => !!(state.squares[i] && state.squares[i].owner);
// Its listeners: main.js calls this once, in the page's original order of listeners.
export function init() {
  onIntroClosed(scheduleCpu);                                     // the computer moves once the side reveal is gone

  /* ----- input ----- */
  app.addEventListener('focusin', e => { const t = e.target; if (t && t.closest && t.closest('main.zstay') && typeof t.blur === 'function') t.blur(); });   // the board standing in for the zoom into its square (ui/render.js boardStays) is on its way out: nothing on it is focused or pressed
  app.addEventListener('click', e => {
    if (e.target && e.target.closest && e.target.closest('main.zstay')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (busyNow()) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // signing in, setting up or deleting the account: nothing under the busy overlay is tapped (ui/busy.js)
    if (quick && !e.target.closest('.qpcard .card')) { e.preventDefault(); e.stopImmediatePropagation(); closeQuick(); return; }   // the opponent's quick profile: a tap outside its card only closes it, never reaches the board under it
    if (newAsk && !e.target.closest('.newask .card')) { e.preventDefault(); e.stopImmediatePropagation(); if (Date.now() - newAsk.at >= ASK_TAP_MS) closeNewAsk(); return; }   // Game in progress: a tap outside its card only closes it
    if (onlineAsk && !e.target.closest('.newask .card')) { e.preventDefault(); e.stopImmediatePropagation(); if (Date.now() - onlineAsk.at >= ASK_TAP_MS) { closeOnlineAsk(); SND.play('ccBack'); render(); } return; }
    if (rx.tray && !e.target.closest('.rtray, [data-act="react-open"]')) { rx.tray = false; render(); }   // a tap elsewhere closes the reaction tray
    if ((scPopup() || scJointFrame()) && e.target.closest('main.screplay') && !e.target.closest('[data-act="explain"]')) { e.preventDefault(); scSkip(); return; }   // Super Chaos's replay: a tap anywhere on it (or its Skip) goes to its end
    if (rep && rep.cpu && !speedMode() && state.screen === 'mini' && !menuOpen && !explainT && e.target.closest('main.mini') && !e.target.closest('[data-act="explain"], [data-act="pause"], [data-act="rep-skip"], .rxdock')) { e.preventDefault(); repSkip(); return; }   // the computer's replay: a tap anywhere finishes it (CL-1; Speed: any move, below)
    if (speedMode() && state.screen === 'mini' && !menuOpen && !explainT && e.target.closest('main.mini') && !e.target.closest('[data-act="explain"], [data-act="pause"], [data-act="rep-skip"], .rxdock')) {   // Speed: a tap on a move still playing finishes it at once (yours, the computer's, an opponent's replay)
      if (flashAnimating()) { e.preventDefault(); if (rep && rep.f === state.flash) repSkip(); else skipFlash(); return; }
      if (rep && rep.stage === 'inputs') { e.preventDefault(); repSkip(); return; }
    }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    if (updateNeeded()) { if (act === 'update-app') updateNow(render); return; }             // "Please update": its one button only
    if (gateOn()) {                                                                     // staging's gate: only its own buttons and the login's
      if (act.startsWith('gate-')) gateAct(act);
      else if (LOGIN_ACTS[act]) loginWith(LOGIN_ACTS[act]);
      else if (act === 'login-reset') loginReset();
      return;
    }
    if (matchStale()) {                                                                 // a match with a mini-game this version lacks (ui/screens/stale.js): its own buttons only
      if (act === 'stale-update') updateNow(render);
      else if (act === 'stale-leave') { setStaleConfirm(true); render(); }
      else if (act === 'stale-stay') { setStaleConfirm(false); render(); }
      else if (act === 'stale-leave-yes') { setStaleConfirm(false); quitMatch(); }      // the usual leaving: a resignation, the loss on the record (resignMM, or a room's leaveMatch)
      else if (act === 'stale-menu') leaveRoom();                                       // (the match over: the main menu, the other player told as ever)
      return;
    }
    if (act === 'explain') { e.preventDefault(); noteHelp(); openExplain(el.dataset.t); return; }   // (a "?" tapped in a square: counted for its play, net/tracking.js)    // never a move: open over anything, even mid-turn
    if (act === 'clip-step') { clipStep(Number(el.dataset.by)); return; }             // the walkthrough's step before or after
    if (act === 'clip-row') return;                                                   // (a tap that just missed an arrow: the card stays)
    if (act === 'clip-tap') { clipTap(); return; }                                     // the card's walkthrough stopped or started: the card stays
    if (act === 'explain-close') { closeExplain(); return; }
    if (act === 'intro-close') { closeIntro(); return; }
    if (act === 'news-ok') { SND.play('tap'); newsDone(); return; }
    if (act === 'founder-ok' || act === 'founder-perks') { SND.play('tap'); founderDone(act === 'founder-perks'); render(); return; }   // the founding members' thank-you (ui/perks.js): seen, and on to the perks page or not
    if (act === 'unlock-wear' || act === 'unlock-ok') { SND.play(act === 'unlock-wear' ? 'ccPick' : 'tap'); unlockDone(act === 'unlock-wear'); render(); return; }   // "New outfit unlocked!" (ui/unlocked.js)
    if (act === 'perks') { SND.play('tap'); premiumAskClose(); setPerksOpen(true); render(); return; }   // everything Premium gets you, in place of the Premium card
    if (act === 'perks-close') { setPerksOpen(false); render(); return; }
    if (act === 'found-not') { SND.play('tap'); foundDone(false); render(); return; }   // a guest's founding member offer (ui/foundask.js): not now, or on to the sign-up
    if (act === 'found-join') { SND.play('tap'); setPerksOpen(false); premiumAskClose(); foundDone(true); setAfterLogin(null); setLoginMsg(null); state.screen = 'login'; commit(); connectQuiet(); return; }
    if (act === 'perks-go') { SND.play('tap'); setPerksOpen(false); premiumAsk(); return; }
    if (act === 'news-recent' || act === 'news-history') {
      SND.play('tap');
      openNewsHistory(act === 'news-recent' ? 'menu' : 'settings');
      return;
    }
    if (act === 'news-retry') { refreshNewsHistory(); render(); return; }
    if (act === 'news-flip') { flipNewsCard(el); return; }
    if (act === 'news-try') { practiceStart(el.dataset.t, 'news', el); return; }
    if (act === 'practice') { practiceStart(el.dataset.t, undefined, el); return; }
    if (act === 'new-keep') { newAsk = null; if (resumeHeld()) SND.play('tap'); commit(); return; }
    if (act === 'new-close') { closeNewAsk(); return; }
    if (act === 'new-start') { const go = newAsk && newAsk.go; newAsk = null; abandonHeld(); if (go) go(); else commit(); return; }
    if (act === 'online-close') { closeOnlineAsk(); SND.play('ccBack'); render(); return; }
    if (act === 'online-update') { updateNow(render); return; }
    if (act === 'online-cpu') { closeOnlineAsk(); if (state.online) leaveRoom(); playCpu(); return; }
    if (onlineBlocked() && startsOnline(act)) { if (act === 'ask-leave') { joinAsk = null; scheduleCpu(); } openOnlineAsk(); render(); return; }
    if (act === 'ask-stay') { joinAsk = null; render(); scheduleCpu(); return; }
    if (act === 'ask-leave') { if (joinAsk) leaveAndJoin(joinAsk.code); return; }
    if (act === 'dismiss') { if (Date.now() >= flashReady) dismissFlash(); return; }   // not before the animation is over
    if (act === 'rep-skip') { repSkip(); return; }                                      // an opponent's replay: straight to its result
    if (act === 'test-back') { if (sbx.back) sbx.back(); return; }                   // the admin's Test play (ui/sandbox.js): back to the admin page, at any moment
    if (act === 'test-again') { if (sbx.again) sbx.again(); return; }
    if (act === 'practice-back') { practiceEnd(); return; }                             // a practice match's Back to How to Play (ui/explainer.js): at any moment, the computer's turn or a result on show too
    const free = ['anim-set', 'speed-try', 'set-sound', 'set-music', 'set-vib', 'pause-settings', 'pause', 'pause-games', 'pause-jump', 'pause-report', 'pause-resume', 'pause-main', 'pause-back', 'pause-leave', 'leave', 'lobby-back', 'menu', 'find-again', 'profile', 'prof-back', 'prof-hist', 'mystats', 'hist-open', 'hist-sq', 'hist-back', 'hist-close', 'leaderboard', 'set-lb', 'rejoin', 'host-retry', 'share', 'copy-invite', 'rematch', 'rematch-cancel', 'share-result', 'share-story', 'timer', 'review', 'review-sq', 'review-back', 'results', 'pview', 'react-open', 'react-send', 'del-account', 'del-cancel', 'del-confirm'];
    if (act === 'set-sound') { setSound(el.dataset.v === 'on'); return; }            // Settings (ui/settings.js): this phone and the account, any time, the menu open or not
    if (act === 'set-music') { setMusic(el.dataset.v === 'on'); return; }
    if (act === 'set-vib') { setVibration(el.dataset.v === 'on'); if (el.dataset.v === 'on') haptic('tap'); return; }
    if (act === 'set-lb') { setLbShown(el.dataset.v === 'on'); return; }             // Settings: show me on the leaderboard (the server's lbShow)
    if (act === 'pause-settings') { setMenuStep('settings'); startFx('menu', menuStep); render(); return; }
    if (act === 'anim-set') { setPace(el.dataset.v); return; }
    if (act === 'speed-try') { setPace('speed'); state.speedAsk = false; SND.play('tap'); return; }   // the first result's one-time offer (ui/screens/win.js speedOffer)                       // the player's Animation setting (ui/pace.js): this screen only, any time, the menu open or not   // (the press's own sound came with the press when it was still on)
    if (act === 'react-mute') { rx.mute = !rx.mute; if (rx.mute && rx.card && rx.card.side !== mySide()) { clearTimeout(rx.hide); rx.card = null; } render(); return; }   // this match only: the opponent's emoji stop showing and sounding
    if (act === 'pause') { setMenuOpen(true); setMenuStep('main'); startFx('menu', menuStep); render(); scheduleCpu(); return; }
    if (act === 'pause-resume') { closeReport(); setMenuOpen(false); setMenuStep('main'); render(); scheduleCpu(); return; }
    if (act === 'pause-main') { setMenuStep('confirm'); startFx('menu', menuStep); render(); return; }
    if (act === 'pause-back') { setMenuStep('main'); startFx('menu', menuStep); render(); return; }
    if (act === 'pause-leave') { quitMatch(); return; }
    if (act === 'daily-back') { leaveDaily(); return; }
    // Go home, or Play into another game, with a run or a round under way here: finished first (stops already made are kept: ui/stops.js)
    if ((act === 'pause-games' || act === 'pause-jump') && state.screen === 'mini' && !state.flash && !blocked() && attemptIn(state.zoom) && !stopPinned()) { setMenuOpen(false); setMenuStep('main'); SND.play('error'); showNotice('Finish your turn here first', 1600); return; }
    if (act === 'pause-jump') {                  // the in-game menu: Play, straight into the game where it is this player's turn
      const id = el.dataset.id; closeReport(); setMenuOpen(false); setMenuStep('main');
      if (!id) { render(); return; }
      if (state.online && state.online.mode !== 'daily' && !state.winner) { setMenuNote('Finish your live match first.'); render(); return; }
      if (!state.online) { cpuStop(); settleTurn(state); }   // (from a computer game: stopped and settled where it stands, then put aside, guardNew)
      guardNew(() => openDaily(id)); return;
    }
    if (act === 'pause-games') { closeReport(); leaveForLater(cpuStop, settleTurn, 'menu'); return; }   // the in-game menu: Go home, the match left as it is (net/daily.js leaveForLater)
    if (act === 'pause-report') { openReport(); return; }
    if (act === 'set-mine') { setMarkNote('busy'); render(); markMine().then(ok => { setMarkNote(ok ? 'ok' : 'fail'); render(); }); return; }   // (Settings, admin only: this device's stats left out by default, net/owner.js)
    if (act === 'set-report') { openReport('settings'); return; }                     // (Settings: a report from anywhere, outside a match too)                            // (a dialog of its own over the menu: ui/report.js)
    if (menuOpen) return;                         // the menu is up: nothing underneath reacts
    if (state.flash && !state.flash.live && !free.includes(act)) {         // everything else waits for the result to clear... (the other side's attempt streamed here, net/live.js, is not a result: the watcher's own taps go on)
      if (!ownResult() || Date.now() < flashReady) return;
      dismissFlash();                                 // ...except your own, once its animation is over and it can be read: a tap goes on at once
      if (state.flash || state.screen !== 'mini') return;   // (the turn passed: the tap took you back to the board; a result kept on show (Find the Pair's cards): nothing more)
    }
    if (state.done && !free.includes(act)) return;    // the result is still on show
    if (cpuTurn() && !free.includes(act)) return;   // the computer is playing
    if (repActive() && !free.includes(act)) return;   // an opponent's inputs are playing back
    if (state.screen === 'mini' && !free.includes(act) && !['zoom', 'back', 'sound', 'key', 'bksp', 'enter'].includes(act)) repNote(act, repVal(el));   // this phone's input, for the move's replay on the other side (the keyboard logs its own)
    if (act === 'react-open' && chatOn()) { chatOpen(!rx.tray); return; }
    if (act === 'react-open') { if (!reactCooling()) { rx.tray = !rx.tray; render(); } return; }   // (before the stamp: a reaction never clears a claim's stamp)
    if (act === 'react-send') {
      const id = el.dataset.i;
      sendReact(id?.startsWith('c') ? id : Number(id));
      return;
    }
    state.stamp = null; state.drawStamp = null;   // a claim (or a draw's stamp) stamps in once
    if (act === 'zoom') {                        // open squares to play, claimed squares to look
      const i = Number(el.dataset.i);
      if (state.winner || !state.squares[i]) { SND.play('error'); return; }
      if (state.practice && i !== PRACTICE_SQ) { SND.play('error'); return; }   // (a practice match: the centre square alone)
      if (lockMine() && state.lock !== i) { SND.play('error'); return; }
      if (state.screen === 'mini') {               // two panels (ui/duo.js): the board is there to tap while a square is open
        if (state.zoom === i) return;
        if (pinned()) { SND.play('error'); return; }   // (never out of an attempt under way)
        liveUnwatch();
      }
      myTurnStop();                                // (your turn's pulse stops as you open a square: ui/fx.js)
      coachOpen(state);                            // (the first match's tips move on: ui/onboard.js)
      if (!sq0Owned(i) && !remoteTurn() && !cpuTurn()) devStep('tap');   // (the first-run funnel: the first square opened on the board, once)
      state.screen = 'mini'; state.zoom = i; state.draft = ''; state.sel = []; state.notice = null; setHpSel(null); SND.play('tap'); haptic('tap');   // (a plain tap: no whoosh into the square; the app buzzes once with it)
      if (remoteTurn() && (liveSquare() === i || state.lock === i)) { setWatch({ sq: i }); if (room && !presenting()) applyMatch(room); }   // the square the other side is playing, opened: watched (net/live.js), its turn so far played in it
      if (!state.online) { state.pick = null; state.pickSq = null; }
      const sq = state.squares[i];                // online, a game with time of its own (60 s): opening it gives the turn that time and holds it there
      if (isMM() && !state.sc && state.turn === mySide() && !sq.owner && turnSecs(sq.mini.type) && turnOpen(state, i)) dbOpen(i);
      commit();
      if (!sq.owner && !state.practice && !remoteTurn() && !cpuTurn() && seenOnce(sq.mini.type)) openExplain(sq.mini.type);   // each game's "?" once, the first time this phone opens it on its own turn (ui/onboard.js)
    } else if (act === 'replay-last') {          // the board's foot, on this player's turn: the other side's last turn played back again (net/room.js replayLast)
      if (replayLast()) { SND.play('tap'); haptic('tap'); }
    } else if (act === 'watch') {                // the board's waiting bar: Watch, the other side's square, live and read-only (net/live.js)
      if (liveWatch()) { SND.play('tap'); haptic('tap'); if (room && !presenting()) applyMatch(room); commit(); }
    } else if (act === 'back') {
      if (lockMine() || pinned()) return;
      liveUnwatch();
      if (state.done || state.practice) return;                  // (a practice match never leaves its square)
      state.screen = 'board'; state.zoom = null; state.draft = ''; state.sel = []; state.notice = null; state.stamp = null;
      if (!state.online) { state.pick = null; state.pickSq = null; }
      commit();
    } else if (act === 'continue') {             // the main menu: back into the local match this phone was playing at its last visit (net/tracking.js heldLocal)
      if (resumeHeld()) SND.play('tap');
      commit();
    } else if (act === 'resume') {               // the main menu: back into the online match this phone was playing (held at the page's load)
      resumeMatch();
    } else if (act === 'first-go') {             // a first visit's one big Play (ui/onboard.js): straight onto the starter board, no setup, no side reveal, a square glowing to tap
      devStep('play');
      guardNew(() => playStarter(true, null, true), true);
    } else if (act === 'cpu-go' && DEMO) {       // the offline demo's menu: a new match at once, you as X against the computer on Easy (no setup screen)
      guardNew(() => { const v = normCpu(state.setup); v.pick = 'X'; v.level = 'easy'; state.setup.mode = 'two'; state.setup.vs = 'cpu'; playComputer(); }, true);
    } else if (act === 'cpu-go') {               // the main menu: Play Computer, its setup (You vs Computer, your side, mini-games, level), then Start
      playCpu();   // (a saved match: asked right here, as the player taps to play a new game)
    } else if (act === 'cside') {                // Play Computer: your side, X, O or Random (drawn at every start)
      normCpu(state.setup).pick = ['X', 'O', 'random'].includes(el.dataset.side) ? el.dataset.side : 'random'; save(); commit();
    } else if (act === 'clevel') {               // Play Computer: the computer's level, Easy, Normal or Hard
      normCpu(state.setup).level = levelOf(el.dataset.v); save(); commit();
    } else if (act === 'gmode') {                // the Mode, Super Chaos or Classic: Play Local (Super Chaos against the computer), the host's room, Find Match; kept on this device
      setMode(el.dataset.v);
      if (isHost()) { state.online.chaos = scMode(); commit(); dbSetup({ chaos: state.online.chaos }); return; }   // (only the Super Chaos games among those on are dealt)
      if (scPicked() && state.screen === 'setup') normLocal(state.setup).p2 = 'cpu';
      commit();
    } else if (act === 'review') {               // the results screen: look back over the final board
      if (state.winner) { state.screen = 'review'; state.zoom = null; render(); }
    } else if (act === 'review-sq') {
      if (state.winner) { state.screen = 'review-mini'; state.zoom = Number(el.dataset.i); render(); }
    } else if (act === 'review-back') {
      if (state.winner) { state.screen = 'review'; state.zoom = null; render(); }
    } else if (act === 'results') {
      if (state.winner) { state.screen = 'win'; state.zoom = null; render(); }
    } else if (act.startsWith('tpl-')) {           // the setup's Templates row, admin only (ui/screens/setup.js)
      tplAct(act, el);
    } else if (act === 'howto') {
      resetCredits(); state.screen = 'howto'; commit();
    } else if (act === 'credits') {
      toggleCredits();
    } else if (act === 'settings') {
      state.screen = 'settings'; commit();
    } else if (act === 'menu' && afterLogin === 'join' && (state.screen === 'login' || state.screen === 'username')) {   // (the login opened from the join screen: Back is the join screen, the invite kept)
      setAfterLogin(null); state.screen = 'join'; commit();
    } else if (act === 'menu') {
      state.screen = 'menu'; state.confirm = null; setMenuNote(''); commit();
    } else if (act === 'timer') {
      if (isHost()) { state.setup.timer = normTimer(Number(el.dataset.v)); commit(); dbSetup({ timer: state.setup.timer }); }
    } else if (act === 'clock') {                   // the host's timer (ui/screens/setup.js timerRows): a code, core/timer.js timerSpec
      if (isHost()) { state.setup.clock = timerSpec(el.dataset.v); commit(); dbSetup({ clock: state.setup.clock }); }
    } else if (act === 'rematch' && isDailyMatch()) {   // a daily game's rematch: a daily challenge to the same player
      if (!loggedIn()) { needAccount('menu'); return; }   // (a guest: a rematch is a challenge, an account's)
      const g = daily[state.online.game];
      if (g && g.opp) dailyRematch(g.opp, g.oppName, rematchPick(state.games));
    } else if (act === 'rematch') {               // the same settings again (a Random side drawn again)
      devAct('rematch');
      if (state.online) { rematchOnline(); return; }
      noteRematch();                               // (the new match's row names this one: rematch rates)
      const ser = state.series;                    // the best-of-3 carried (ui/series.js): a decided one starts afresh
      const carry = () => { state.series = nextSeries(ser); };
      if (state.starter && !state.sc) { playStarter(false, carry); return; }   // (the starter board's: another, no tips)
      if (state.quick && !state.sc) { playComputer(carry); return; }   // (Play Computer's: another, the side drawn again)
      seatLocal(state.setup, RNG);
      prepDeal(state);
      if (state.sc ? startChaos(state, RNG) : state.setup.vs === 'same' ? startSame() : startMatch(state, RNG)) { noteBoard(state); carry(); trackStart(); if (!state.sc) revealSides(); commit(); }   // (a Super Chaos match: another)
    } else if (act === 'rematch-cancel') {        // the rematch asked for, taken back
      rematchCancel();
    } else if (act === 'play-go') {               // (the Play screen is gone: its ways to play are on the main menu)
      state.screen = 'menu'; setNote(''); commit();
    } else if (act === 'human-go') {              // the main menu: Play Human (Game length: Live or Daily; Challenge a friend (by username or a code), Random opponent; Join with a code)
      state.screen = 'human'; setNet('idle', ''); setNote(''); setMenuNote(''); commit(); connectQuiet().then(ok => { if (ok) warmSocial(); });   // (its calls woken while the screen is read: net/connect.js warm)
      if (loggedIn()) pushStart(null, true);   // (the app: notifications asked for on Play Human and Active Games too, December 2026: a player who only played by code or Random opponent was never asked, so never told it was their turn)
    } else if (act === 'rand-go') {
      search.from = 'menu';                // the main menu's Random: live, Find Match; daily, the next player waiting or the queue (net/daily.js)
      if (challengeKind === 'daily') { if (!loggedIn()) { needAccount('menu'); return; } if (seeking && !seekBusy) { showSeek(); return; } dailySeek(); return; }   // (a search already on: its screen)
      guardNew(openFind);
    } else if (act === 'live-open') {             // Active Games: the live match under way (held at the page's load, or left for the menu)
      if (activeElsewhere()) openFind(); else resumeMatch();
    } else if (act === 'dcode-cancel') {          // Active Games: a daily code still open, cancelled (its room closed)
      cancelDailyCode(el.dataset.code);
    } else if (act === 'dcode-copy') {
      copyInvite(null, el.dataset.code);
    } else if (act === 'daily-ack') {             // Active Games' Recent: a finished daily game dismissed
      dailyAck(el.dataset.id); render();
    } else if (act === 'daily-unseek') {          // Active Games: stop looking for a daily opponent
      dailyUnseek();
    } else if (act === 'same-go') {               // Play Human: Same phone, two people on this phone (its setup: names, player 1's side, the mini-games; no clock, no account)
      state.setup.mode = 'two'; state.setup.vs = 'same'; normSetup(state.setup); normLocal(state.setup).p2 = 'human'; state.screen = 'setup'; setAdvOpen(false); commit();
    } else if (act === 'lside') {                 // Same phone: player 1's side, X, O or Random (drawn at every start)
      normLocal(state.setup).pick = ['X', 'O', 'random'].includes(el.dataset.side) ? el.dataset.side : 'X'; save(); commit();
    } else if (act === 'friend-go') {             // Play Human: Challenge a friend (find a player and challenge them, friends, what is waiting)
      setAdvOpen(false); state.screen = 'friend'; setNet('idle', ''); setNote(''); commit(); connectQuiet().then(ok => { if (ok) warmSocial(); });
      if (loggedIn()) pushStart(null, true);   // (the app: notifications asked for here, the first time, never at its start: net/push.js)
    } else if (act.startsWith('so-')) {           // friends, challenges, blocks, reports (net/social.js, ui/screens/social.js)
      socialAct(act, el);
    } else if (act === 'find-go') {
      search.from = state.screen === 'human' ? 'human' : 'menu';               // the main menu: Find Match (or back to the match in progress)
      guardNew(openFind);
    } else if (act === 'search-bot') {           // the search screen's offer, about 20 s alone: the computer (net/matchmaking.js searchBot)
      searchBot();
    } else if (act === 'search-go') {
      startSearch();
    } else if (act === 'search-cancel') {
      if (search.on) cancelSearch(); else { state.screen = search.from || 'menu'; commit(); }
    } else if (act === 'find-again') {
      findAgain();
    } else if (act === 'guest-acct') {              // a guest with a daily game going: on to the sign-up, the game comes along
      SND.play('tap'); devAct('acct-tap'); setAfterLogin('games'); setLoginMsg(null); state.screen = 'login'; commit(); connectQuiet();
    } else if (act === 'login') {
      premiumAskClose();
      setAfterLogin(null); setLoginMsg(null); state.screen = acct.user && acct.ready && !loggedIn() ? 'username' : 'login'; commit(); connectQuiet();
    } else if (act === 'del-account') {           // My Stats: Delete account, its question first
      askDelete();
    } else if (act === 'del-cancel') {
      cancelDelete();
    } else if (act === 'del-confirm') {
      deleteAccount();
    } else if (LOGIN_ACTS[act]) {
      loginWith(LOGIN_ACTS[act]);
    } else if (act === 'login-reset') {
      loginReset();
    } else if (act === 'uname-save') {
      saveUsername();
    } else if (act === 'logout') {
      logout();
    } else if (act === 'leaderboard') {
      openLeaderboard();
    } else if (act === 'mystats') {
      openProfile(null, 'menu');
    } else if (act === 'pview') {                 // your stats: Online, Local or All
      if (prof) { prof.view = ['online', 'local', 'all'].includes(el.dataset.v) ? el.dataset.v : 'online'; render(); }
    } else if (act === 'rating-range') {
      if (prof && state.screen === 'profstats') {
        prof.ratingRange = el.dataset.v === '30' ? '30' : 'all';
        render();
        app.querySelector('.rh-ranges .on')?.focus({ preventScroll: true });
      }
    } else if (act === 'rating-retry') {
      loadRatingHistory(true);
    } else if (act === 'st-all') {              // a stats page: every mini-game's win %, shown or folded (ui/screens/statspage.js)
      toggleAllMinis(); render();
    } else if (act === 'st-heat') {            // a stats page's board: the wins in each square, or the win rate
      setHeatBy(el.dataset.v); render();
    } else if (act === 'games-hist') {          // Active Games' link: every finished game, in Game History (Back returns to Active Games)
      openProfile(null, 'games', null, 'profhist');
    } else if (act === 'prof-hist') {
      state.screen = 'profhist'; render();
    } else if (act === 'prof-stats' || act === 'prof-friends') {   // your profile's Stats and Friends pages (ui/screens/profile.js)
      if (prof && prof.user) { state.screen = act === 'prof-stats' ? 'profstats' : 'proffriends'; render(); }
    } else if (act === 'gc-open') {            // your profile's Achievements: Game Center, in the app alone
      gcOpen(render);
    } else if (act === 'prof-gear') {          // your profile's Your look (premium accessories)
      if (prof && prof.user) { state.screen = 'profgear'; render(); }
    } else if (act === 'gear-set') {           // (a locked one says how to unlock it: ui/gearlocks.js) a piece of your look tapped, or its spot's None (one from each spot: ui/gear.js gearTap, gearClear)
      if (gearLocked(el.dataset.item)) { SND.play('ccBlip'); render(); }
      else if (tapGear(el.dataset.item, el.dataset.spot)) { SND.play('ccPick'); render(); } else SND.play('error');
    } else if (act === 'color-set') {          // a color on Your look (ui/colors.js); a locked one says how to unlock it
      if (colorLocked(el.dataset.item)) { SND.play('ccBlip'); render(); }
      else if (pickColor(el.dataset.item)) { SND.play('ccPick'); render(); } else SND.play('error');
    } else if (act === 'gear-tab') {           // Your look's class tabs (hat, glasses, neck, hands, shoes)
      if (setGearTab(el.dataset.spot)) { SND.play('ccPick'); render(); }
    } else if (act === 'intro-close') {
      closeIntro();
    } else if (act === 'hist-rematch') {        // a past game's Rematch (Game History): a daily challenge with that game's mini-games
      { const g = hist && hist.view && hist.view.games; dailyRematch(el.dataset.uid, el.dataset.name, rematchPick(g)); }
    } else if (act === 'qp-open') {             // the opponent's quick profile, over the game (ui/screens/quickprof.js)
      openQuick(el.dataset.side);
    } else if (act === 'qp-close') {
      closeQuick();
    } else if (act === 'qp-full') {             // the quick profile's Full profile: their whole profile, Back returns to the match where it was
      { quickGone(); openProfile(el.dataset.uid, 'match', el.dataset.name || null); }
    } else if (act === 'profile') {
      openProfile(el.dataset.uid || null, null, el.dataset.name || null);
    } else if (act === 'prof-back') {
      profileBack();
    } else if (act === 'hist-open') {
      openHistory(el.dataset.id);
    } else if (act === 'hist-sq') {
      if (hist) { hist.zoom = Number(el.dataset.i); state.screen = 'hreview-mini'; render(); }
    } else if (act === 'hist-back') {
      if (hist) { hist.zoom = null; state.screen = 'hreview'; render(); }
    } else if (act === 'hist-close') {
      { const to = hist && hist.from === 'profile' ? 'profile' : 'profhist'; setHist(null); state.screen = to; render(); }   // (back where the game was opened: the profile's recent games, or the whole list)
    } else if (act === 'lobby-back') {           // the online screens go back one step; a lobby is left cleanly
      if (state.online) leaveLobby(); else { state.screen = 'human'; setNet('idle', ''); commit(); }
    } else if (act === 'host') {                  // hosting needs an account: logged out, the login first, then straight back to Host
      setAdvOpen(false);
      if (!loggedIn()) { needAccount('host'); return; }
      guardNew(() => hostRoom(null, false, challengeKind));
    } else if (act === 'host-share') {   // Challenge a friend's Invite someone new: the room opens (its code drawn here at once) and the invite goes in the same tap
      setAdvOpen(false);
      if (!loggedIn()) { needAccount('host'); return; }
      guardNew(() => { hostRoom(null, false, challengeKind); if (state.online && state.online.code) shareRoom(); });
    } else if (act === 'share-result') {          // the win screen: the result card, through the share sheet (ui/sharecard.js)
      shareResult();
    } else if (act === 'share-story') {           // the same result as a tall card, for a story
      shareResult(true);
    } else if (act === 'host-retry') {
      hostRoom(state.online && room ? state.online.code : null, !!room, state.online && state.online.roomKind);
    } else if (act === 'join-go') {
      state.screen = 'join'; state.online = null; setJoinInvite(false); setNet('idle', ''); render();
    } else if (act === 'join') {
      const nameEl = document.getElementById('jname'), codeEl = document.getElementById('jcode');
      if (loggedIn()) setJoinName(acct.profile.username);          // (a logged-in player always plays under their username)
      else setJoinName((nameEl ? nameEl.value : joinName).trim().slice(0, NAME_MAX)); setJoinCode((codeEl ? codeEl.value : joinCode).toUpperCase().replace(/[^A-Z]/g, ''));
      if (!loggedIn() && !nameEl && validCode(joinCode)) { linkJoin(joinCode); return; }   // (Play a friend's code box, no account: the same choice as an invite's link)
      if (!joinName) { SND.play('error'); setNet('error', 'Type your name to play as a guest.'); commit(); const f = document.getElementById('jname'); if (f) f.focus(); return; }   // (a guest picks a name: never seated as "Friend" unasked, 28 December 2026)
      guardNew(() => joinRoom(joinCode, joinName, false));
    } else if (act === 'join-acct') {             // the join screen's Log in or create account: the login, then straight into the room under the username (accounts.js afterAccount 'join')
      const codeEl = document.getElementById('jcode'), nameEl = document.getElementById('jname');
      if (nameEl) setJoinName(nameEl.value.trim().slice(0, NAME_MAX));
      setJoinCode((codeEl ? codeEl.value : joinCode).toUpperCase().replace(/[^A-Z]/g, ''));
      inviteKeep(/^[A-Z]{5}$/.test(joinCode) ? joinCode : null); setNet('idle', '');
      needAccount('join');
    } else if (act === 'rejoin') {
      if (state.online) joinRoom(null, null, true);
    } else if (act === 'share') {
      shareRoom();
    } else if (act === 'copy-invite') {
      copyInvite();
    } else if (act === 'leave') {
      if (isDailyMatch() && state.winner) { leaveDaily(); return; }   // (a daily game over: back to Your games)
      leaveRoom();
    } else if (act === 'games') {                 // Your games (the daily games: ui/screens/games.js)
      state.screen = 'games'; commit();
      if (loggedIn()) pushStart(null, true);
    } else if (act === 'daily-open' || act === 'daily-next') {   // a daily game opened (from the list, Next game)
      const id = act === 'daily-next' ? (dailyNext() || {}).id : el.dataset.id;
      if (!id) { leaveDaily(); return; }
      if (state.online && state.online.mode !== 'daily' && !state.winner) { setMenuNote('Finish your live match first.'); state.screen = 'menu'; commit(); return; }
      guardNew(() => openDaily(id));
    } else if (act === 'acct-not' || act === 'acct-ask') {   // a guest's "Create an account" on the results (ui/acctask.js): Not now, or on to the sign-up
      if (askAct(act) === 'login') { setAfterLogin(null); setLoginMsg(null); state.screen = 'login'; commit(); connectQuiet(); } else render();
    } else if (act === 'lineup') {               // the main menu's Game lineup: open or shut its sheet (ui/lineup.js)
      setVotesOpen(false); setLineupOpen(!lineupOpen); render();
    } else if (act === 'votes') {                // the main menu's Vote button, under the lineup's: open or shut the weekly vote's screen (ui/votes.js)
      setLineupOpen(false); setVotesOpen(!votesOpen); render();
      if (votesOpen && voteNow()?.phase === 'open') devAct('vote-open');   // (the admin's Growth page: how many who open the vote playtest)
    } else if (act === 'vote') {                 // the weekly vote (net/votes.js): a premium member's ballot, shown at once
      SND.play('tap');
      if (!isPremium()) premiumAsk('vote'); else castVote(el.dataset.kind, el.dataset.t);   // (not a member: the same screen, the tap opens Go premium, ui/premium.js)
    } else if (act === 'vote-try') {             // the vote's Playtest: that game alone against the computer, back to the vote after (ui/explainer.js)
      const again = state.screen === 'win';
      voteTipDone(); if (!isPremium()) { SND.play('tap'); premiumAsk('test'); }   // (the first-time tap hint is done with, ui/votes.js)
      else practiceStart(el.dataset.t, 'vote');   // (never asks about a game in progress: the playtest puts it aside and gives it back)
      if (!again) devAct('vote-try', isPremium() ? 'play' : 'ask', el.dataset.t);   // (counted on the admin's Growth page; not the end card's Playtest again)
    } else if (act === 'prem-open') {
      SND.play('tap'); premiumAsk();
    } else if (act === 'prem-go') {
      SND.play('tap'); goPremium();
    } else if (act === 'prem-buy' || act === 'prem-restore' || act === 'prem-manage' || act === 'prem-refund') {
      SND.play('tap'); premiumAction(act, el.dataset.plan);
    } else if (act === 'prem-no') {
      SND.play('tap'); premiumAskClose();
    } else if (act === 'rate') {                 // a lineup game's thumb up or down (ui/rate.js)
      tapRate(el);
    } else if (act === 'lineup-try') {
      practiceStart(el.dataset.t, 'lineup');
    } else if (act === 'lineup-out') {            // an out-of-lineup game's Playtest: a premium member's practice; anyone else: Go premium (ui/premium.js)
      if (lineupCanPlay(el.dataset.t)) practiceStart(el.dataset.t, 'lineup'); else { SND.play('tap'); premiumAsk('test'); }
    } else if (act === 'lu-flip') {              // a lineup card: turned over to its back, or back again (one at a time; on the page, no redraw)
      flipCard(el);
      if (el.closest && el.closest('.vtpage')) voteTipDone();   // (the vote's first-time tap hint: gone for good once a card is turned)
    } else if (act === 'adv') {
      setAdvOpen(!advOpen); render();
    } else if (act === 'games-none') {            // Deselect all: every mini-game off, in place (Start waits for one)
      if (state.screen === 'setup' || state.screen === 'friend') setGames(g => { for (const t of chaosSetup() || friendPicker() ? setupTypes() : TYPES) g[t] = false; });
    } else if (act === 'games-all') {             // Select all: every mini-game on, in place
      if (state.screen === 'setup' || state.screen === 'friend') setGames(g => { for (const t of setupTypes()) g[t] = true; });
    } else if (act === 'fing-start') {           // Sky Hop, Scoop Stack, Pinball: the attempt starts now; from here the player stays in the square until it ends
      fingGo();
    } else if (act === 'run-go') {                // Dash, Lane Rush: the count, then the run
      runGo();
    } else if (act === 'move') {
      setHpSel(null);
      if (el.dataset.m === '[]') return;
      setTapEl(el);                                  // the control pressed: it shows the press at once, online (see dbMove)
      attemptMove(JSON.parse(el.dataset.m));
      setTapEl(null);
    } else if (act === 'key') {
      typeLetter(el.dataset.k);
    } else if (act === 'bksp') {
      backspace();
    } else if (act === 'enter') {
      submitWord();
    } else if (act === 'cancel') {
      state.confirm = null; commit();
    } else if (act === 'start') {
      if (state.online) { startOnline(); return; }
      if (state.setup.vs === 'cpu') { guardNew(() => playComputer(), true); return; }
      normLocal(state.setup).p2 = chaosSetup() ? 'cpu' : 'human';   // (Same phone: two people; Super Chaos, were it on: against the computer)
      guardNew(() => {
        seatLocal(state.setup, RNG);
        prepDeal(state);                                           // (Same phone deals the friend set: net/releases.js friendPick)
        if (chaosSetup() ? startChaos(state, RNG) : startSame()) { noteBoard(state); trackStart(); if (!state.sc) revealSides(); commit(); }
      }, true);
    } else {                                       // a mini-game's own control: its view's actions
      const own = gameAction(act);
      if (own) own(el, e, act);
    }
  });
  app.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button:not(:disabled)'); if (b) tapPop(b); }, { passive: true });   // every press pops under the finger (ui/fx.js: its own scale, the Effects intensity)
  app.addEventListener('scroll', e => { if (e.target.classList && (e.target.classList.contains('tpllist') || e.target.classList.contains('frlist'))) tplCue(e.target.classList.contains('long') ? e.target : null); }, { passive: true, capture: true });   // (the templates' and the friends list's "N more")
  app.addEventListener('pointerdown', e => {
    const sc = e.target.closest && e.target.closest('[data-keep-scroll]');
    const typing = e.target.closest && e.target.closest('input:not([type="checkbox"]), textarea, select');   // a text field may scroll up for the keyboard
    tapScroll = sc && !typing ? { sc, top: sc.scrollTop } : null;
  }, true);
  app.addEventListener('click', () => {
    const t = tapScroll; tapScroll = null;
    if (!t) return;
    const back = () => { if (t.sc.isConnected && t.sc.scrollTop !== t.top) t.sc.scrollTop = t.top; };
    requestAnimationFrame(back);
  }, true);
  // Tapping a game's name ticks its box without the browser focusing the box (which can scroll the list
  // to bring a half-hidden box into view): the label's own click is cancelled and the box flipped here.
  app.addEventListener('click', e => {
    const label = e.target.closest && e.target.closest('label.chk');
    if (!label || e.target.matches('input') || e.target.closest('.qbtn')) return;   // the "?" opens the game's explainer instead
    e.preventDefault();
    const box = label.querySelector('input[data-t]');
    if (!box || box.disabled) return;
    box.checked = !box.checked;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // Setup screen: names are saved as they are typed (no re-render, so the field keeps focus);
  // ticking a game updates the list in place.
  app.addEventListener('input', e => {
    const el = e.target;
    if (el.matches && el.matches('input[data-ln]') && state.setup) { normLocal(state.setup)[el.dataset.ln === 'n2' ? 'n2' : 'n1'] = el.value.slice(0, NAME_MAX); save(); }
    if (el.id === 'jname') setJoinName(el.value);
    if (el.id === 'sosearch') searchInput(el.value);
    if (el.id === 'sorepnote') reportSet('note', el.value.slice(0, 300));
    if (el.id === 'lemail') setLoginMail(el.value);
    if (el.id === 'lpass') setLoginPass(el.value);
    if (el.id === 'uname') setUnameDraft(el.value);
    if (el.id === 'jcode') { const v = el.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); if (v !== el.value) el.value = v; setJoinCode(v); const jb = app.querySelector('.hmjoinbtn'); if (jb) jb.hidden = v.length !== 5; }   // (Play Human: Join shows once the code is whole)
  });
  app.addEventListener('keydown', e => {
    if (busyNow()) { e.preventDefault(); return; }
    if (e.key === 'Enter' && e.target && (e.target.id === 'jcode' || e.target.id === 'jname')) { e.preventDefault(); const b = app.querySelector('[data-act="join"]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target && (e.target.id === 'lpass' || e.target.id === 'lemail')) { e.preventDefault(); loginWith('email'); }
    if (e.key === 'Enter' && e.target && e.target.id === 'uname') { e.preventDefault(); saveUsername(); }
  });
  app.addEventListener('change', e => {
    const el = e.target;
    if (el.matches && el.matches('input[data-t]') && state.setup) setGames(g => { g[el.dataset.t] = el.checked; });
  });
  // Physical keyboard, for desktops: Five Letters typing and Hangman letters.
  document.addEventListener('keydown', e => {
    if (explainT) { if (e.key === 'Escape' || e.key === 'Enter') closeExplain(); return; }
    if (newAsk && e.key === 'Escape') { closeNewAsk(); return; }
    if (onlineAsk && e.key === 'Escape') { closeOnlineAsk(); render(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;   // typing a name, or a report's note
    const type = zoomedType();
    if (!type) return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      if (type === 'wordle') typeLetter(e.key.toUpperCase());
      else if (type === 'hangman') { repNote('move', `m=${JSON.stringify(e.key.toUpperCase())}`); attemptMove(e.key.toUpperCase()); }
    } else if (e.key === 'Backspace') backspace();
    else if (e.key === 'Enter') submitWord();
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  // No zooming (with the viewport's maximum-scale and touch-action: manipulation): iPhone's pinch is a gesture
  // event that the viewport tag alone does not stop.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setJoinAsk(v) { joinAsk = v; }

// Friends, challenges, blocks and reports: one place for their taps (net/social.js does the calls).
function socialAct(act, el) {
  const uid = el.dataset.uid, name = el.dataset.name || 'Player', id = el.dataset.id;
  if (act === 'so-login') { needAccount('friend'); return; }
  if (act === 'so-kind') { setChallengeKind(el.dataset.v); return; }   // Play a Friend's Live | Daily: what a Challenge sends
  if (act === 'so-frmore') { tplMore(el); return; }             // (the friends list's "N more")
  if (act === 'so-ch' && !pickOk()) { setMoreFor(null); setNote(''); state.screen = 'friend'; setAdvOpen(true); commit(); return; }   // (too few mini-games picked to challenge with: Challenge a friend with its list open, which says "Pick at least 9")
  if (act === 'so-ch') { setMoreFor(null); if (challengeKind === 'daily') challenge(uid, name, 'daily'); else guardNew(() => challenge(uid, name, 'live')); return; }
  if (act === 'so-rematch') { dailyRematch(uid, name); return; }   // (Recent's Rematch: a new daily game asked for, or theirs accepted)
  if (act === 'so-unsend') { cancelSent(); return; }
  if (act === 'so-cancel') { cancelOut(id); return; }            // (the Sent list's Cancel: off the list at once)
  if (act === 'so-done') { sentDone(); return; }
  if (act === 'so-yes') { guardNew(() => answer(id, true)); return; }
  if (act === 'so-no') { answer(id, false); return; }
  if (act === 'so-add') { friendAdd(uid, name); return; }
  if (act === 'so-fyes') { friendAnswer(uid, true); return; }
  if (act === 'so-fno') { friendAnswer(uid, false); return; }
  if (act === 'so-unfriend') { friendDrop(uid); return; }
  if (act === 'so-block') { setMoreFor(null); setBlock(uid, true, name); return; }
  if (act === 'so-unblock') { setBlock(uid, false); return; }
  if (act === 'so-more') { setMoreFor({ uid, name, where: el.dataset.where || 'profile', ch: el.dataset.ch || null }); render(); return; }
  if (act === 'so-moreclose') { setMoreFor(null); render(); return; }
  if (act === 'so-report') { setMoreFor(null); reportOpen(uid, name, el.dataset.where, el.dataset.ch, el.dataset.where === 'game' && state.online && state.online.game); return; }
  if (act === 'so-why') { reportSet('why', el.dataset.v); return; }
  if (act === 'so-repblock') { reportSet('block', !!el.checked); return; }
  if (act === 'so-repsend') { reportSend(); return; }
  if (act === 'so-repclose') { reportClose(); return; }
  if (act === 'so-notify') { setNotify(el.dataset.k, el.dataset.v === 'on'); return; }
  if (act === 'so-blocked') { state.screen = 'blocked'; commit(); return; }
  if (act === 'so-notifs') { state.screen = 'notify'; commit(); return; }
}
