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
import { anchorFx, animate, fx, fxAt, startFx, swapCancel, swapPrep, swapRun, sweepBursts, unparkAnims, zoomPrep, zoomRun } from './fx.js';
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
import { stopSq } from './stops.js';
import { wobbleSync } from './wobble.js';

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
  try { wobbleSync(); } catch (e) { /* (a look: never what breaks a render) */ }   // the title's boil ticks only while it is on the page (ui/wobble.js)
}
export const drawn = () => !renderFails && !!app.querySelector('main:not(.zstay)');   // (a screen of the game is up, not the card below: net/liveupdate.js)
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
  if (state.screen === 'board') { const i = stopSq(); if (i != null) { state.screen = 'mini'; state.zoom = i; } }   // a move already begun this turn, its first stop made: back into its square (ui/stops.js)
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
  const mainHtml = renderMain(), kinds = pageKinds(mainHtml);
  for (const k in kinds) app.classList.toggle('pg-' + k, kinds[k]);   // the page behind the screen: comic.css #app.pg-loud … (classes, never #app:has(> main…))
  const ban = stale ? '' : renderChallengeBanner();
  app.classList.toggle('chbanon', !!ban);                        // (a challenge's banner over the page: a list's end scrolls clear of it, comic.css; a class here, never #app:has(.chban))
  const html = (stale ? '' : renderHeader()) + mainHtml + (stale ? '' : renderReactDock()) + renderGameSheet() + renderLineup(state.screen) + renderVotes(state.screen) + renderPremiumAsk(state.screen) + renderPerks(state.screen) + renderExplain() + renderIntro() + renderJoinAsk() + ban + (stale ? '' : renderQuick()) + renderMore() + renderReport() + (ask = renderNewAsk() || renderOnlineAsk(!!state.online && !state.winner)) + (stale ? '' : renderFounder(state.screen, lineupOpen || votesOpen || !!ask || busyNow() || !!explainT) || renderFoundAsk(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT) || renderUnlocked(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT) || renderNews(state.screen, lineupOpen || votesOpen || perksOpen || !!ask || busyNow() || !!explainT)) + (refusedNote && state.online ? `<div class="refused" role="status">${esc(refusedNote)}</div>` : '') + renderBusy();
  if (entering && zp && canMorph() && boardStays(zp, html)) { /* into a square or back out of it: the board stayed (below) */ }
  else if (entering || !canMorph()) { parked = null; app.innerHTML = html; }   // a new screen: all of it made anew
  else {                                                         // the same screen again: only what changed is (morph, below)
    const fresh = document.createElement('div');
    fresh.innerHTML = html;
    const pairs = boards.map(([sel, old]) => [old, fresh.querySelector(sel), sel]).filter(([old, now, sel]) => now && (PATCH_BOARDS.has(sel) || sameShape(old, now)) && sameChain(old, now, app, fresh)).map(([old, now, sel]) => { if (PATCH_BOARDS.has(sel)) patched.add(old); return [old, now]; });
    try { morph(app, fresh, pairs); }
    catch (e) { devError('morph', `${state.screen}${state.zoom != null ? ' ' + state.zoom : ''}: ${e && e.message}`); app.innerHTML = html; }   // (never expected: the screen made anew, as before December 2026)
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
/* ----- The same screen drawn again: only what changed is made anew (December 2026) -----
 * Until then every redraw of a screen threw its whole page away and built it again (innerHTML), so the browser worked
 * out the look and the place of every element afresh each time: 25 to 100 ms on a slow phone for a clock tick, a glow on
 * one square or a room update, each one a hitch in whatever was moving. Now the new page is parsed aside and laid over the
 * one on show: an element that is the same stays; one whose attributes changed takes the new ones and its children are
 * gone through in turn; only what differs in kind is put in new. The page ends up exactly as innerHTML would leave it,
 * and what an element carries besides its markup is made to match a fresh one's:
 *  - its animations: every one is set by its event, never by when its element was made (fx.js anchorFx), so one running on
 *    a kept element is where a fresh one would be put. An element whose own event changed (data-fx) is made anew with all
 *    inside it, so what had played for the event before plays for the new one. A transition a changed attribute would
 *    start is finished at once (a fresh element has none), and an element a script is animating (a card's flight, a
 *    piece's hops, a hand sowing) is made anew, so the view that started it starts it again as it always has;
 *  - a canvas, a field, a film: always made anew (what is drawn or typed in one is not in its markup);
 *  - a list scrolled goes back to its top unless it asks to keep its place (data-keep-scroll), and a focused button lets
 *    go, as when both were made anew;
 *  - a press: a redraw from inside a mouse's press (a control taken on the press itself) used to replace the pressed
 *    element, so no click ever followed; a kept element's click is swallowed that once. (A finger's tap is clicked on
 *    whatever is under it as it lifts: that click came before and comes now.) A redraw that merely lands while a mouse
 *    button is down (a timer, the server) no longer loses the click.
 * The boards of KEEP_BOARDS keep their own, older ways (their attributes and data-fx followed in place, their canvases
 * kept), and so does everything they sit in. A new screen (`entering`) is still made anew, and so is any page where the
 * morph throws (logged as a device error, `morph`). `setMorph(false)` turns it off (the tests, a comparison). */
// The kinds of page the screens on show stand on: a Comic Chaos screen's loud or calm one, a lost match's (comic.css
// #app.pg-loud, .pg-calm, .pg-loss, in that order, as the rules they stand in for), from the classes of each screen as drawn.
export function pageKinds(html) {
  const k = { loud: false, calm: false, loss: false };
  for (const m of String(html).matchAll(/<main class="([^"]*)"/g)) {
    const c = ` ${m[1]} `, cc = c.includes(' cc ');
    if (cc && c.includes(' scr ') && c.includes(' loud ')) k.loud = true;
    if (cc && c.includes(' scr ') && c.includes(' calm ')) k.calm = true;
    if (cc && c.includes(' win-scr ') && c.includes(' loss ')) k.loss = true;
  }
  return k;
}
let morphOn = true, M = null;
export function setMorph(v) { morphOn = !!v; }
const canMorph = () => morphOn && typeof Node !== 'undefined' && app instanceof Node && typeof app.isEqualNode === 'function';
const STATEFUL = /^(?:CANVAS|INPUT|TEXTAREA|SELECT|VIDEO|AUDIO|IFRAME|OBJECT|EMBED)$/;
const STATEFUL_IN = 'canvas, input, textarea, select, video, audio, iframe, object, embed';
const first = e => { const c = e.getAttribute('class'); if (!c) return ''; const k = c.indexOf(' '); return k < 0 ? c : c.slice(0, k); };
// Two nodes in the same place that can be one: of a kind (the tag, the id, the leading class), of the same event.
function same(o, n) {
  if (o.nodeType !== n.nodeType) return false;
  if (o.nodeType !== 1) return o.nodeType === 3 || o.nodeType === 8;
  if (o.tagName !== n.tagName || STATEFUL.test(o.tagName) || M.moving.has(o)) return false;
  return o.getAttribute('data-fx') === n.getAttribute('data-fx') && o.getAttribute('data-fxk') === n.getAttribute('data-fxk') && o.id === n.id && first(o) === first(n);
}
// The elements a script is animating (a card's flight, a piece's hops, a hand sowing: Web Animations with no id; the
// zoom's and the slide's carry one and keep themselves): always made anew, as every element was before, since the view
// that started one starts it again on the element it finds new (some remember the element they started: Mancala's
// hand, Glass Bridge's jump).
function movingIn(root) {
  const out = new Set();
  if (typeof root.getAnimations !== 'function') return out;
  for (const a of root.getAnimations({ subtree: true })) {
    const t = a.effect && a.effect.target;
    if (t && t !== root && !a.id && a.animationName == null && a.transitionProperty == null) out.add(t);
  }
  return out;
}
const holdsMoving = o => { for (const t of M.moving) if (o.contains(t)) return true; return false; };
function morphNode(o, n) {
  if (o.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; return; }
  if (M.keep.get(o) === n) { if (patched.has(o)) patchNode(o, n, 2); else syncNode(o, n); return; }   // a kept board: as ever
  if (M.chain.get(o) === n) { syncAttrs(o, n); morphKids(o, n); return; }                             // what a kept board sits in: never replaced
  if (o.isEqualNode(n) && !o.querySelector(STATEFUL_IN) && !holdsMoving(o)) return;   // (the same markup: it stays whole, unless it holds a canvas, a field or an element a script is animating, which are gone down to and made anew)
  syncAttrs(o, n);
  morphKids(o, n);
}
// A run of children with no kept board among them: the same ones from the start and from the end stay, the middle is put in new.
function morphRun(op, P, F, before) {
  let a = 0, eo = P.length, en = F.length;
  while (a < eo && a < en && same(P[a], F[a])) a++;
  while (eo > a && en > a && same(P[eo - 1], F[en - 1])) { eo--; en--; }
  for (let k = 0; k < a; k++) morphNode(P[k], F[k]);
  for (let k = a; k < eo; k++) P[k].remove();
  const ref = eo < P.length ? P[eo] : before;
  for (let k = a; k < en; k++) op.insertBefore(F[k], ref);
  for (let k = eo, j = en; k < P.length; k++, j++) morphNode(P[k], F[j]);
}
function morphKids(op, np) {
  const top = op === M.root, out = top && parked ? parked.el : null;   // (the board that stays under its square is no part of the square's screen: left be, and last)
  const P = out ? [...op.childNodes].filter(c => c !== out) : [...op.childNodes], F = [...np.childNodes];
  const stay = P.map(o => M.keep.get(o) || M.chain.get(o) || null);         // each old child that must stay: the new one it stays as
  if (!stay.some(Boolean)) return morphRun(op, P, F, out);
  let oi = 0, ni = 0;
  for (let k = 0; k < P.length; k++) {
    if (!stay[k]) continue;
    const nk = F.indexOf(stay[k], ni);
    if (nk < 0) { graft(op, np, M.pairs.filter(([old]) => op.contains(old))); return; }   // (two boards the other way round: the older way, which moves them)
    morphRun(op, P.slice(oi, k), F.slice(ni, nk), P[k]);
    morphNode(P[k], F[nk]);
    oi = k + 1; ni = nk + 1;
  }
  morphRun(op, P.slice(oi), F.slice(ni), out);
}
const scrolled = new Set();                                         // what has been scrolled on this page (a scroll does not show in the markup)
let scrollHooked = false, swallow = null;
const PRESS = /^(?:pointerdown|pointerup|mousedown|mouseup|touchstart|touchend)$/;
function morph(root, fresh, pairs) {
  if (!scrollHooked) {
    scrollHooked = true;
    root.addEventListener('scroll', e => { if (e.target && e.target.nodeType === 1) scrolled.add(e.target); }, { passive: true, capture: true });
    window.addEventListener('pointerdown', () => { swallow = null; }, true);   // (a new press: its click is its own, never the one before's)
    window.addEventListener('click', e => { const w = swallow, t = e.target; swallow = null; if (w && performance.now() < w.until && t && t.nodeType === 1 && (t === w.el || w.el.contains(t) || t.contains(w.el))) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }
  if (parked && parked.el.parentNode !== root) parked = null;
  M = { root, keep: new Map(), chain: new Map(), pairs, moving: movingIn(root) };
  if (parked) for (const t of [...M.moving]) if (parked.el.contains(t)) M.moving.delete(t);
  for (const [old, now] of pairs) { M.keep.set(old, now); for (let a = old.parentNode, b = now.parentNode; a !== root && b !== fresh; a = a.parentNode, b = b.parentNode) M.chain.set(a, b); }
  const legacy = e => { for (const [old] of pairs) if (old.contains(e)) return true; return false; };
  try { morphKids(root, fresh); } finally { M = null; }
  tidy(root, legacy);
}
// What the elements that stayed carry besides their markup: as fresh ones.
function tidy(root, legacy) {
  if (typeof root.getAnimations === 'function') for (const a of root.getAnimations({ subtree: true })) {
    const t = a.effect && a.effect.target;
    if (!t || t === root || a.id || legacy(t)) continue;           // (the screen's own shake; the zoom's and the slide's, which keep themselves; a kept board's)
    if (parked && parked.el !== root && parked.el.contains(t)) continue;   // (the board that stays under its square: its fade as the zoom goes in, its loops stopped, are the zoom's to end)
    try { if (a.transitionProperty != null) a.finish(); } catch (e) { /* (gone meanwhile) */ }
  }
  for (const e of scrolled) {
    if (!e.isConnected) { scrolled.delete(e); continue; }
    if (e.hasAttribute('data-keep-scroll') || legacy(e)) continue;
    if (e.scrollTop) e.scrollTop = 0;
    if (e.scrollLeft) e.scrollLeft = 0;
    scrolled.delete(e);
  }
  const f = document.activeElement;
  if (f && f !== document.body && root.contains(f) && !STATEFUL.test(f.tagName) && !legacy(f) && typeof f.blur === 'function') f.blur();
  // (a mouse's press alone: a browser sends no click once the pressed element has left the page, but a finger's tap is
  // clicked on whatever lies under it as it lifts, so on a phone the click always came, to the new element, and still does)
  const ev = typeof window !== 'undefined' ? window.event : null, pt = ev && PRESS.test(ev.type) && (ev.pointerType === 'mouse' || ev.type.startsWith('mouse')) ? ev.target : null;
  if (pt && pt.nodeType === 1 && pt.isConnected && root.contains(pt) && !legacy(pt)) swallow = { el: pt, until: performance.now() + 700 };
}
/* ----- The board stays under its open square (December 2026) -----
 * Opening a square used to take the board's screen off the page, put it back in a stand-in for the zoom and throw it
 * away, and coming back built the whole board again: the browser worked out the look and the place of the board's 500
 * elements twice a turn (about 60 ms each on a slow phone, right as each zoom should start). Now the board's screen never
 * leaves the page: on the way in it stays where it is, out of the flow, as the zoom's own stand-in, and is then put out
 * of sight (styles.css main.zstay, .zpark; fx.js zoomEnd); on the way back it takes the new board's markup the way a
 * redraw of one screen does (morph, above), so only the square just played is made anew. Everything else on the page
 * (the top bar, the square's screen, the pop-ups) is made anew at both, as a new screen always is. Only with the zoom
 * (so not with reduced motion or two panels), and only for the same board (the match, or its review): any other screen
 * takes the page whole, and the board with it. The square's screen comes first in the page, the board after it, as with
 * two panels: what looks up its own elements finds the square's. */
let parked = null;                                                  // { el, key }: the board's screen under its open square
const stayKey = () => `${state.screen.startsWith('hreview') ? 'h' : state.screen.startsWith('review') ? 'r' : 'b'}:${state.id || ''}`;   // (the match's board, its review's, a past game's: each its own)
function boardStays(zp, html) {
  const fresh = document.createElement('div');
  fresh.innerHTML = html;
  const now = fresh.querySelector(':scope > main.scr');
  if (!now) return false;
  if (zp.dir === 'in') {
    const old = zp.old, r = zp.oldRect;
    if (!old || old.parentNode !== app || !old.classList.contains('board-scr')) return false;
    old.classList.add('zstay'); old.setAttribute('aria-hidden', 'true');
    old.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    for (const c of [...app.childNodes]) if (c !== old) c.remove();
    for (const c of [...fresh.childNodes]) app.insertBefore(c, old);
    parked = { el: old, key: stayKey() };
    zp.stays = true;
    return true;
  }
  const p = parked;
  parked = null;
  if (!p || p.el.parentNode !== app || p.key !== stayKey() || !now.classList.contains('board-scr') || !p.el.classList.contains('zpark')) { if (p && p.el.parentNode) p.el.remove(); return false; }
  for (const c of [...app.childNodes]) if (c !== p.el) c.remove();   // (the square's screen with them: the zoom holds it, and stands it in)
  let after = false;
  for (const c of [...fresh.childNodes]) { if (c === now) after = true; else app.insertBefore(c, after ? null : p.el); }
  M = { root: app, keep: new Map(), chain: new Map(), pairs: [], moving: movingIn(p.el) };
  try { morphNode(p.el, now); } finally { M = null; }
  unparkAnims(p.el);                                              // (its loops, stopped while it was out of sight: fx.js)
  tidy(p.el, () => false);
  return true;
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
    if (sq && (scPopup() || scJointFrame())) return renderBoard().replace('<main class="scr board-scr', '<main class="scr board-scr underrep') + renderMini(sq, false, true);   // the recap's replay of the computer's move: a pop-up over the board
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
