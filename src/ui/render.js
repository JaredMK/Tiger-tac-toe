// Rendering: everything drawn from state, kept in place (no element is replaced when it need not be).
import { musicSync } from '../audio/music.js';
import { settleTurn } from '../core/board.js';
import { syncFriendSearch } from '../net/social.js';
import { room, net } from '../net/room.js';
import { liveNote } from '../net/live.js';
import { busFly } from '../games/bus/view.js';
import { cardFly } from './cardfly.js';
import { refusedNote } from '../net/moves.js';
import { devError, devWatch } from '../net/tracking.js';
import { app, entering, esc, lastView, menuOpen, setEntering, setLastView, setMenuOpen, state } from './app.js';
import { fitBoardKey, renderBoard, reviewSquares } from './board.js';
import { scJointFrame, scPopup, scShown } from './chaos.js';
import { clipMount } from './clips.js';
import { duoOn, restPanel } from './duo.js';
import { GAME_SCREENS } from './duofit.js';
import { closeExplain, explainT, renderExplain, renderHowTo, renderPracticeEnd } from './explainer.js';
import { renderSettings } from './settings.js';
import { fingPaint } from './finger.js';
import { anchorFx, animate, fx, fxAt, startFx, swapCancel, swapPrep, swapRun, sweepBursts, zoomPrep, zoomRun } from './fx.js';
import { refocus, typingIn } from './keyboard.js';
import { pauseMenu, renderMini } from './mini.js';
import { physPaint } from './physics.js';
import { repActive, repMark, repStop } from './replay.js';
import { runPaint } from './runner.js';
import { renderGate, renderLogin, renderUsername } from './screens/account.js';
import { gate, gateOn, warmAccount } from '../net/accounts.js';
import { busyKey, busyNow, renderBusy } from './busy.js';
import { renderOnlineAsk, renderUpdate, updateNeeded } from './update.js';
import { renderDailySeek, renderFind, renderIntro } from './screens/find.js';
import { fitMenu, renderMenu } from './screens/menu.js';
import { renderJoin, renderJoinAsk, renderNewAsk } from './screens/online.js';
import { renderQuick } from './screens/quickprof.js';
import { renderBlocked, renderNotify, renderChallenge, renderChallengeBanner, renderFriend, renderHuman, renderMore, renderReport } from './screens/social.js';
import { renderGames } from './screens/games.js';
import { renderLeaderboard } from './screens/leaderboard.js';
import { hist, renderHistory, renderProfFriends, renderProfGear, renderProfHist, renderProfStats, renderProfile } from './screens/profile.js';
import { renderSandbox, renderSandboxBoard } from './sandbox.js';
import { renderGameSheet, renderSetup, tplCue } from './screens/setup.js';
import { fitLineupArt, lineupOpen, renderLineup } from './lineup.js';
import { renderVotes, votesOpen } from './votes.js';
import { renderPremiumAsk } from './premium.js';
import { perksOpen, renderFounder, renderPerks } from './perks.js';
import { renderUnlocked } from './unlocked.js';
import { newsMenuShown, newsRedraw, renderNews, renderNewsHistory } from './news.js';
import { matchStale, renderStale } from './screens/stale.js';
import { renderWin } from './screens/win.js';
import { syncChat } from './chat.js';
import { aimTail, renderHeader, renderReactDock } from './turnbar.js';
import { reactOn } from '../net/reactions.js';
import { matchEnded, menuShown } from '../net/statscache.js';
import { matchDone } from './onboard.js';
import { noteOnlineWords } from './words.js';
import { renderFoundAsk } from './foundask.js';
import { askMatchDone, endKey } from './acctask.js';
import { devAct } from '../net/tracking.js';
import { loadViews, prepareDeal, squareTypes } from './views.js';
import { GAMES } from '../games/index.js';
import { seriesRecord } from './series.js';
import { playFlash } from './turns.js';
import { syncGear } from '../net/gear.js';
import { watchApplePremium } from '../net/apple-premium.js';
import { proWatch } from '../net/pro.js';

// A screen that throws while drawing must never leave the page stuck on what it showed before (a square's view, a
// result): the error goes to the device log (`devError('render')`, the admin's Match inspector), what was on show
// (a result, a glow, a replay, the square) is let go and the match drawn again from its board; a board that throws
// too shows a plain card with Main menu, so there is always a way on. (November 2026: a claimed Race square's
// miniature threw and the board never came back from the square.)
let rendering = 0, renderFails = 0;
busyKey(() => (gateOn() ? 'gate:' + gate : state.screen), () => render());   // (the busy overlay ends when the screen it was raised on is left: ui/busy.js)
export function render() {
  if (rendering) return;                                        // (a render from inside a render: the one under way draws the state as it stands)
  rendering = 1;
  try { renderNow(); renderFails = 0; }
  catch (e) {
    renderFails++;
    devError('render', `${state.screen}${state.zoom != null ? ' ' + state.zoom : ''}${state.flash ? ' flash ' + (state.flash.type || '') : ''}: ${e && e.message}`);
    if (renderFails === 1 && !state.winner) {                   // what was on show, let go: the board again, the square's result or glow gone
      settleTurn(state);                                        // (a local match: the move on show settled, its turn passed, before it is let go)
      state.flash = null; state.done = null; state.spot = null; state.screen = ['board', 'mini', 'review-mini'].includes(state.screen) ? 'board' : state.screen; state.zoom = null;
      repStop();
      try { renderNow(); renderFails = 0; } catch (e2) { renderFails++; fallback(e2); }
    } else fallback(e);
  } finally { rendering = 0; }
  try { musicSync(); } catch (e) { /* (the music follows the screen: never what breaks a render) */ }   // board or square (audio/music.js)
  try { syncChat(); } catch (e) { devError('chat', e && e.message); }   // the chat panel beside the page (ui/chat.js)
  try { liveNote(); } catch (e) { /* (the live layer is a nicety: never what breaks a render) */ }   // this phone's open square, for the other side (net/live.js)
}
export const drawn = () => !renderFails && !!app.querySelector('main');   // (a screen of the game is up, not the card below: net/liveupdate.js)
function fallback(e) {
  app.innerHTML = `<main class="scr"><div class="card" style="margin:24px auto;max-width:360px;padding:20px;text-align:center"><b>Something went wrong drawing this screen.</b><p class="muted" style="margin:10px 0 16px">${esc(String(e && e.message || e).slice(0, 120))}</p><button class="primary" data-act="${state.online ? 'leave' : 'menu'}">Main menu</button></div></main>`;
}
function renderNow() {
  syncFriendSearch(state.screen);
  watchApplePremium();                                         // sync once per signed-in app session and on StoreKit updates
  proWatch(render);                                             // (the premium tag's readings redraw the page as they land: net/pro.js)
  syncGear(render);                                             // who wears what (premium accessories: net/gear.js), before anything draws a character
  // The in-game menu belongs to the game's screens (the board and a square, live or under review after the
  // match): it closes when the screen leaves them (the results screen has no menu card to close it, so a
  // menu left open would refuse every tap there). After the match, View board's Menu opens it as ever.
  if (menuOpen && (matchStale() || !['board', 'mini', 'review', 'review-mini'].includes(state.screen) || (state.winner && (state.screen === 'board' || state.screen === 'mini')))) setMenuOpen(false);
  for (const t in GAMES) { const v = GAMES[t].view; if (v && typeof v.boardWatch === 'function') { try { v.boardWatch(); } catch (e) { /* (a nicety: never what breaks a render) */ } } }   // a game that acts on the board's turns notes what it shows now (Hot Potato's ticks), before the draw
  if (state.screen === 'board') for (const t in GAMES) { const v = GAMES[t].view, i = v && typeof v.holdSq === 'function' ? v.holdSq() : null; if (i != null) { state.screen = 'mini'; state.zoom = i; break; } }   // an attempt already begun this turn: back into its square (Bullseye's stopped line)
  const view = state.screen + ':' + state.zoom, prev = lastView;
  setEntering(view !== lastView); setLastView(view);
  if (entering) { startFx('enter', view); fx.enter.from = prev; }   // a new screen: the event for its own entry (the zoom into a square; from which: the board's zoom-out from a square)
  const zp = entering ? zoomPrep(prev, view) : null;           // into a square or back to the board: what the zoom needs of the screen that is going (ui/fx.js), measured before it goes
  const sp = entering && !zp ? swapPrep(prev, view) : null;
  const duo = duoOn();
  if (entering && !(duo && app.classList.contains('duo') && GAME_SCREENS.includes(String(prev).split(':')[0]))) boardAt = performance.now();   // (two panels: the board came into view now; a square opened beside it is no entry of its own)
  if (entering && zp) swapCancel();     // between the menus' screens, into a match, into its results: the panel slide or the burst wipe (ui/fx.js)
  if (entering && explainT) closeExplain(true);                 // another screen (Back, a menu, a move): no explainer left over it
  const kept = entering ? [] : [...app.querySelectorAll('[data-keep-scroll]')].map(e => [e.dataset.keepScroll, e.scrollTop]);
  const focus = entering ? null : typingIn();
  const boards = entering ? [] : KEEP_BOARDS.map(sel => [sel, app.querySelector(sel)]).filter(([, e]) => e);
  const stale = matchStale();                                   // (a match with a mini-game this version lacks: its screen alone, no turn bar, menu or reactions around it)
  app.classList.toggle('duo', duo && !stale);                    // (the two panels' layout: styles.css)
  app.classList.toggle('rxon', reactOn() && !stale);             // (an online match: the reactions' strip at the bottom, kept the whole match)
  let ask = '';
  const html = (stale ? '' : renderHeader()) + renderMain() + (stale ? '' : renderReactDock()) + renderGameSheet() + renderLineup(state.screen) + renderVotes(state.screen) + renderPremiumAsk(state.screen) + renderPerks(state.screen) + renderExplain() + renderIntro() + renderJoinAsk() + (stale ? '' : renderChallengeBanner()) + (stale ? '' : renderQuick()) + renderMore() + renderReport() + (ask = renderNewAsk() || renderOnlineAsk(!!state.online && !state.winner)) + (stale ? '' : renderFounder(state.screen, lineupOpen || votesOpen || !!ask || busyNow() || !!explainT) || renderFoundAsk(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT) || renderUnlocked(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT) || renderNews(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT)) + (refusedNote && state.online ? `<div class="refused" role="status">${esc(refusedNote)}</div>` : '') + renderBusy();
  if (!boards.length) app.innerHTML = html;
  else {
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    graft(app, fresh, boards.map(([sel, old]) => [old, fresh.querySelector(sel), sel]).filter(([old, now, sel]) => now && (PATCH_BOARDS.has(sel) || sameShape(old, now)) && sameChain(old, now, app, fresh)).map(([old, now, sel]) => { if (PATCH_BOARDS.has(sel)) patched.add(old); return [old, now]; }));
  }
  if (explainT) clipMount();                                   // the "?" card's walkthrough goes on in the card drawn afresh
  swapRun(sp);
  zoomRun(zp);                                                // the zoom starts (or, on a redraw part way through, carries on: never starts again)
  const keptEls = [];
  for (const [k, top] of kept) { const e = app.querySelector(`[data-keep-scroll="${k}"]`); if (e) { e.scrollTop = top; keptEls.push([e, top]); } }
  if (keptEls.length && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { for (const [e, top] of keptEls) if (e.isConnected && e.scrollTop < top - 1) e.scrollTop = top; });   // (iOS can drop a scroll set on a scroller made this very frame: the weekly vote jumped to its top on every vote; set again once it is laid out)   // the same screen again: lists stay where they were scrolled
  if (focus) refocus(focus);                                  // and a field being typed in keeps the focus, and the cursor
  const wl = document.getElementById('wlist') || document.getElementById('mmlist');
  if (wl) wl.scrollTop = wl.scrollHeight;
  animate();
  busFly();
  try { aimTail(app); } catch (e) { /* (no layout here: the tail at its default) */ }                                             // the turn bubble's tail at the side on the move (ui/turnbar.js)
  if (state.screen === 'friend') tplCue();                    // (the friends list's "N more", as it stands scrolled)
  if (state.screen === 'menu') { try { fitMenu(app); } catch (e) { /* (a nicety: never what breaks a render) */ } }   // the main menu tightened until it fits the screen less its safe areas (ui/screens/menu.js)
  try { fitBoardKey(app); } catch (e) { /* (a nicety) */ }    // the board's key: under the foot, or at its left where there is no room (ui/board.js)
  fitLineupArt(app);                                          // the Game lineup's art: each board miniature scaled to its card (ui/lineup.js)
  cardFly();                                                  // cards and tiles a move moves: each from where it was (ui/cardfly.js), before anchorFx sets their time
  anchorFx();
  repMark();                                                  // a replay: the control just pressed
  runPaint();
  physPaint();
  fingPaint();
  if (state.flash && !state.spot && fxAt('move', state.flash) == null) { console.error('A result on show without its move event', state.flash); playFlash(true); }   // (never expected: no animation, but the result still clears)
  sweepBursts();
  devWatch();                                                 // a match starting or ending here: the playtest log
}
// Boards kept across a re-render of the same screen: their cells take the new classes and labels, but
// the elements stay, so only a cell that changed repaints (rebuilding the whole Hex board on a tap made
// phones blank part of it for a frame) and a running animation runs on (the Find Match hop).
const KEEP_BOARDS = ['.hexboard', '.searching .spinner', '.vsintro', '.hdr .tbar', '.g-brl', '.vtpage', '.wtbw'];   // (the weekly vote's page: a vote changes words and classes alone, so its scroller is never made anew and stays where it was scrolled, Jared, December 2026) (the turn bar: its bounce runs on through re-renders; Barrel Launch: its canvas stays through a redraw, never made anew mid-shot)   // (the searching hop: re-rendered every few seconds, it would restart and hitch)
// Kept even when their cells change shape: only the cells that changed are made anew (Word Tiles' board: a tile laid
// rebuilt all 121 squares and the board's size containers, and on a phone the whole board shook for a frame, Jared,
// December 2026).
const PATCH_BOARDS = new Set(['.wtbw']);
const patched = new WeakSet();
const onlyEls = e => [...e.childNodes].every(c => c.nodeType === 1 || (c.nodeType === 3 && !c.textContent.trim()));
function patchNode(a, b, depth) {
  if (sameShape(a, b)) return syncNode(a, b);
  if (depth <= 0 || a.tagName !== b.tagName || !onlyEls(a) || !onlyEls(b)) return a.replaceWith(b);
  syncAttrs(a, b);
  const ac = [...a.children], bc = [...b.children];
  bc.forEach((c, k) => (k < ac.length ? patchNode(ac[k], c, depth - 1) : a.appendChild(c)));
  for (let k = bc.length; k < ac.length; k++) ac[k].remove();
}
function sameShape(a, b) {
  if (a.tagName !== b.tagName || a.children.length !== b.children.length) return false;
  for (let k = 0; k < a.children.length; k++) if (!sameShape(a.children[k], b.children[k])) return false;
  return true;
}
// the same tags all the way up to the two roots
function sameChain(a, b, ra, rb) {
  for (; a !== ra && b !== rb; a = a.parentNode, b = b.parentNode) if (!a || !b || a.tagName !== b.tagName) return false;
  return a === ra && b === rb;
}
function syncAttrs(a, b) {
  if (a.hasAttribute('data-own')) return;                       // (an element its view's script sizes and moves itself, a kept scene's canvas: its attributes are that script's alone)
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
}
function syncNode(a, b) {
  syncAttrs(a, b);
  if (!b.children.length) { if (a.textContent !== b.textContent) a.textContent = b.textContent; return; }
  for (let k = 0; k < b.children.length; k++) syncNode(a.children[k], b.children[k]);
}
// The new screen put in place around the kept boards: everything else is replaced, but a kept board and
// the elements it sits in never leave the page (taken out even for a moment, its animations start over).
function graft(oldP, newP, pairs) {
  const top = (e, p) => { while (e.parentNode !== p) e = e.parentNode; return e; };
  const stay = new Map();                                       // a new child -> the old one it stays as, and the boards inside
  for (const [old, now] of pairs) {
    const nc = top(now, newP), oc = top(old, oldP);
    if (!stay.has(nc)) stay.set(nc, [oc, []]);
    if (stay.get(nc)[0] === oc) stay.get(nc)[1].push([old, now]);
  }
  const olds = new Set([...stay.values()].map(v => v[0]));
  for (const c of [...oldP.childNodes]) if (!olds.has(c)) c.remove();
  let at = oldP.firstChild;
  for (const nc of [...newP.childNodes]) {
    const s = stay.get(nc);
    if (!s) { oldP.insertBefore(nc, at); continue; }
    const [oc, inner] = s;
    if (oc !== at) oldP.insertBefore(oc, at);                   // two boards the other way round: moved
    if (inner.some(([old]) => old === oc)) { if (patched.has(oc)) patchNode(oc, nc, 2); else syncNode(oc, nc); }
    else { syncAttrs(oc, nc); graft(oc, nc, inner); }
    at = oc.nextSibling;
  }
}
newsRedraw(() => render());
// A history entry has its own board, independent of any match still open. During a reset
// or a Super Chaos recap the old game can still be on screen while its replacement is dealt.
function screenTypes() {
  switch (state.screen) {
    case 'hreview': case 'hreview-mini': return squareTypes(hist?.view?.squares);
    case 'review': case 'review-mini': return squareTypes(reviewSquares());
    case 'mini': case 'board': {
      const types = squareTypes(state.squares);
      if (state.sc) state.squares.forEach((_, i) => types.push(scShown(i)?.mini?.type));
      types.push(state.flash?.type, state.spot?.before?.mini?.type);
      return types;
    }
    default: return null;
  }
}
let waiting = null;
function loadingViews() {
  const types = screenTypes();
  if (!types) { waiting = null; return false; }
  const key = types.join(',');
  if (waiting === key) return true;
  const wait = loadViews(types);
  waiting = wait ? key : null;
  if (wait) wait.then(() => { if (waiting === key) { waiting = null; render(); } });
  return !!wait;
}
const renderViewsLoading = () => '<main class="scr cc calm loadviews"><div class="loadbox" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span><b>Loading the games…</b></div></main>';
export function renderMain() {
  if (updateNeeded()) return renderUpdate();                  // too old a client for its platform (config/clients): nothing but "Please update"
  if (gateOn()) return renderGate();                          // staging: only testers on the allowlist get past this
  if (state.screen === 'board' && state.online?.mode === 'daily' && !room && net.status === 'connecting') return renderViewsLoading();   // switching dailies: the old board stays hidden until this game's first reading
  if (matchStale()) return renderStale();                     // an online match with a mini-game this version lacks (a client older than it was): never the board, only Update or Leave match
  if (state.screen === 'sandbox') return renderSandbox();     // (the admin's test play, while it checks or when it cannot run)
  // Allow a local deal to include Trivia and the physics games. The first-visit menu
  // and its guided board need neither. A saved/online board requests its own dependencies.
  if (entering && ['setup', 'howto', 'win'].includes(state.screen)) prepareDeal?.();
  if (loadingViews()) return renderViewsLoading();
  if (state.screen === 'menu') { menuShown(); newsMenuShown(); return renderMenu(); }   // (the stats refreshed in the background, at most every few minutes)
  if (state.screen === 'play') { state.screen = 'menu'; return renderMenu(); }   // (the Play screen is gone: a page held there opens the menu)
  if (state.screen === 'human') return renderHuman();
  if (state.screen === 'friend') return renderFriend();
  if (state.screen === 'challenge') return renderChallenge();
  if (state.screen === 'blocked') return renderBlocked();
  if (state.screen === 'notify') return renderNotify();
  if (state.screen === 'games') return renderGames();
  if (state.screen === 'join') return renderJoin();
  if (state.screen === 'setup') return renderSetup();
  if (state.screen === 'login') { warmAccount(); return renderLogin(); }   // (the username's call woken while the player signs in: net/accounts.js)
  if (state.screen === 'howto') return renderHowTo();
  if (state.screen === 'settings') return renderSettings();
  if (state.screen === 'news-history') return renderNewsHistory();
  if (state.screen === 'username') { warmAccount(); return renderUsername(); }
  if (state.screen === 'find') return renderFind();
  if (state.screen === 'dseek') return renderDailySeek();
  if (state.screen === 'leaderboard') return renderLeaderboard();
  if (state.screen === 'profile') return renderProfile();
  if (state.screen === 'profhist') return renderProfHist();
  if (state.screen === 'profstats') return renderProfStats();
  if (state.screen === 'proffriends') return renderProfFriends();
  if (state.screen === 'profgear') return renderProfGear();
  if (state.screen === 'hreview' || state.screen === 'hreview-mini') return renderHistory();
  if (state.screen === 'win' && state.winner && state.practice) return renderPracticeEnd();   // a practice match's end (How to Play's Practice): Practice again or Back to How to Play
  if (state.screen === 'win' && state.winner) { if (!state.practice) { seriesRecord(state); } if (!state.practice) { matchDone(endKey(state)); askMatchDone(endKey(state)); noteOnlineWords(state, endKey(state)); } if (state.online && state.online.room && state.online.role === 'guest') devAct('invite-done', state.online.code); matchEnded((state.id || 'm') + ':' + state.moves + ':' + state.winner); return renderWin(); }   // (the player's stats are refreshed in the background once a match is over)
  if (!duoOn()) boardWas = null;
  else {
    const review = state.screen.startsWith('review');
    if (!review || state.winner) return renderPanels(review, state.screen.endsWith('mini') && state.zoom != null ? (review ? reviewSquares() : state.squares)[state.zoom] : null);
  }
  if (state.screen === 'review' && state.winner) return renderBoard(true);
  if (state.screen === 'review-mini' && state.winner && state.zoom != null) {
    const sq = reviewSquares()[state.zoom];
    if (sq) return renderMini(sq, true);
  }
  if (state.screen === 'mini' && state.zoom != null) {
    const sq = scShown(state.zoom) || state.squares[state.zoom];   // (Super Chaos's recap: the square before its claim or reset)
    if (sq && (scPopup() || scJointFrame())) return renderBoard() + renderMini(sq, false, true);   // the recap's replay of the computer's move: a pop-up over the board
    if (sq) return renderMini(sq) + renderSandboxBoard();      // (the admin's Test play: its Board view over the game, ui/sandbox.js)
  }
  return renderBoard();
}

// Two panels (ui/duo.js): the square's half first in the page, so a view that looks up its own elements finds its screen
// before the same game's miniature; then the board's half, and one menu over both. While a move plays in the square, the
// board stays exactly as it was drawn before it: a claim, a count or whose turn it is never shows there ahead of the move
// itself. The board's animations count from its own coming into view, not from each square opened beside it.
let boardAt = 0, boardWas = null;                                 // boardWas: { key, html }, the board as last drawn with no move playing
export function renderPanels(review, sq, open = state.zoom) {
  const key = `${review ? 'r' : ''}${state.id || ''}`, moving = !review && !!sq && !!(state.flash || state.done || repActive());
  const board = moving && boardWas && boardWas.key === key ? boardWas.html : renderBoard(review, { at: boardAt, open: sq ? open : null });
  boardWas = { key, html: board };
  return (sq ? renderMini(sq, review, false, true) : restPanel(review)) + board + pauseMenu();
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setRender(v) { render = v; }
