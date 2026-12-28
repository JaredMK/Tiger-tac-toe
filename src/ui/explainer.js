// The "?" explainer pop-up and How to Play (each game's meta.js: explainer).
import { parkLocal, unparkLocal } from '../net/tracking.js';
import { dealable, dealOpts, startPractice } from '../core/match.js';
import { deviceWords } from './words.js';
import { isRace, raceDealt } from '../core/race.js';
import { shipWords } from '../games/bs/meta.js';
import { other } from '../core/util.js';
import { acct, loggedIn } from '../net/accounts.js';
import { closeIntro, showSides } from '../net/matchmaking.js';
import { pigConfig, pigGoal } from '../games/pig/rules.js';
import { wheelsConfig } from '../games/wheels/rules.js';
import { tune, tuneLive } from '../core/tune.js';
import { gameText, withGameText } from '../core/gametext.js';
import { PHYS_TYPES } from '../games/shared/physics.js';
import { GAMES, SC_ONLY, TYPES } from '../games/index.js';
import { SUPER_CHAOS_ENABLED } from '../core/config.js';
import { photoCreditsUrl, privacyUrl } from '../net/platform.js';
import { testBadge, visibleTypes } from '../net/releases.js';
import { RNG, app, commit, esc, flashTimer, holdTimer, setFlashTimer, setHoldTimer, setMenuOpen, setMenuStep, setSpotTimer, spotTimer, state } from './app.js';
import { CHEV, ICONS, gameIcon, toon } from './art.js';
import { hashSvg } from './hash.js';
import { clipHtml, clipMount, clipOpen, clipShut } from './clips.js';
import { seenOnce } from './onboard.js';
import { burstSvg, fxAt, fxAttr, startFx } from './fx.js';
import { render } from './render.js';
import { repStop } from './replay.js';
import { cutHaptics } from './haptics.js';
import { SND } from '../audio/sound.js';
import { chaosSetup } from './screens/setup.js';
import { renderWin } from './screens/win.js';
import { CICON, smallPanel } from './comic.js';
import { cpuStop, scheduleCpu } from './turns.js';
import { setVotesOpen, votesOpen } from './votes.js';
import { authorizePlaytest, playtestOk, vote } from '../net/votes.js';
import { flippedCard, lineupCanPlay, lineupNow, lineupOpen, setLineupOpen } from './lineup.js';
import { newsPracticeOrigin, returnToNews } from './news.js';
import { prepareDeal } from './views.js';

/* ----- explainers: the rules in short, from the "?" in a mini-game, the game list, or How to Play ----- */
const RULES_CORE = [
  'Tic-tac-toe, where every square is its own mini-game. Win it to claim the square.',
  'On your turn, make one move in any square.',
  'Three squares in a row wins the match. No line left for anyone? A draw.',
];
export const EXPLAIN = Object.fromEntries(Object.keys(GAMES).map(t => [t, GAMES[t].meta.explainer]));
// Super Chaos: the mode's own explainer (its switch on the setup screen), and a game's Super Chaos rules where they differ.
const SC_EXPLAIN = { name: 'Super Chaos', play: "Both players move at the same time. Each round, pick any square and make one move. When you're both done (or time runs out), you'll see what your opponent did. If both players win the same square in the same round, it resets. Run out of time and you miss the round; miss two in a row and you lose.", win: 'Three in a row wins.' };   // (against the computer and online alike)
// The Mode selector's "?": the two modes, one plain line each.
const MODE_EXPLAIN = { name: 'Mode', lines: [['Super Chaos', 'X and O move at the same time.'], ['Classic', 'X goes first, then you take turns.']] };
// The host's Timer "?" (ui/screens/setup.js timerRows): the match clock, one plain paragraph.
const TIMER_EXPLAIN = { name: 'Timer', text: 'Your time for the whole game. +5s a move. Run out and you lose.' };
const CLOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>';
const SC_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"><path d="M13.5 2 5 13.5h6L9.5 22 19 9.5h-6z"/></svg>';
const scNow = () => !!(state.sc && ['board', 'mini'].includes(state.screen)) || (state.screen === 'setup' && chaosSetup());
// Race mode (core/race.js): the open square's own mode, else the mode the game would be dealt in now (never on a shared phone).
const raceNow = t => { const sq = state.screen === 'mini' && state.squares && state.squares[state.zoom]; if (sq && sq.mini && sq.mini.type === t) return isRace(sq.mini); return raceDealt(t, dealOpts(state)); };
// A game's own other words for the square open or the one dealt now (meta.js explainerFor(mini | null, settings): Sea Battle's shared grid).
function altExplainer(t) {
  const f = GAMES[t] && GAMES[t].meta.explainerFor; if (!f) return null;
  const sq = state.screen === 'mini' && state.squares && state.squares[state.zoom], open = sq && sq.mini && sq.mini.type === t ? sq.mini : null;
  if (!open && dealOpts(state).shared) return null;   // (two on one phone: always the classic sea)
  try { return f(open, open ? tune(open) : tuneLive(t)) || null; } catch (e) { return null; }
}
export function explainOf(t) {
  if (t === 'superchaos') return SC_EXPLAIN;
  if (t === 'mode') return MODE_EXPLAIN;
  if (t === 'timer') return TIMER_EXPLAIN;
  const m = GAMES[t] && GAMES[t].meta, sc = scNow() && m && m.scExplainer, alt = !sc && altExplainer(t), race = !sc && !alt && m && m.raceExplainer && raceNow(t) && m.raceExplainer;
  const base = sc || alt || race || EXPLAIN[t];
  return fillTune(t, sc ? base : withGameText(t, base, alt ? 'grid' : race ? 'race' : 'base'));   // (the admin's Game text, config/text: core/gametext.js; the code's words where there is none)
}
// A setting in the text ({k}: meta.js TUNE, or a game's own config named in its EXPLAIN_KEYS): the square's own
// value when it is open, else the one dealt now.
const CFG_KEYS = { bs: (mini) => ({ shipLen: shipWords(mini && mini.len ? mini.len : tuneLive('bs').len) }), pig: (mini) => ({ target: mini ? pigGoal(mini) : pigConfig().target }), wheels: (mini) => ({ target: mini ? mini.target : wheelsConfig().target }) };   // Risky Rolls' target (config/pig), Risky Spins' (config/wheels)
function fillTune(t, x) {
  if (!x || !x.play || !/\{\w+\}/.test(x.play + x.win)) return x;
  const sq = state.screen === 'mini' && state.squares && state.squares[state.zoom], open = sq && sq.mini && sq.mini.type === t ? sq.mini : null;
  const v = Object.assign({}, CFG_KEYS[t] ? CFG_KEYS[t](open) : {}, open ? tune(open) : tuneLive(t));
  const ga = GAMES[t] && GAMES[t].meta.goAgainText;   // {goAgain}: the game's words for "Go again on success" on or off (core/tune.js AGAIN_TUNE)
  if (ga) v.goAgain = v.again === 'on' ? gameText(t, 'goAgainOn', ga.on) : gameText(t, 'goAgainOff', ga.off);
  const ev = GAMES[t] && GAMES[t].meta.evenText;      // {evenText}: Bowling's words for "Equal rolls" on or off (its TUNE `even`)
  if (ev) v.evenText = v.even === 'on' ? gameText(t, 'evenOn', ev.on) : gameText(t, 'evenOff', ev.off);
  const xv = GAMES[t] && GAMES[t].meta.explainVars;   // a game's own words from its settings (meta.js explainVars(values) -> { key: text })
  if (xv) Object.assign(v, xv(v));
  const f = s => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
  return { name: x.name, play: f(x.play), win: f(x.win) };
}
// A game's list under Play and Win (meta.js explainerList: { key: 'Label: meaning' }, e.g. Dice Combo's combos).
const exList = t => { const l = GAMES[t] && GAMES[t].meta.explainerList; if (!l) return ''; return `<ul class="exlist">${Object.entries(l).map(([k, v0]) => gameText(t, 'list_' + k, v0)).map(v => { const i = v.indexOf(': '); return `<li>${i > 0 ? `<b>${v.slice(0, i)}</b> ${v.slice(i + 2)}` : v}</li>`; }).join('')}</ul>`; };
export let explainT = null;                          // the mini-game whose explainer is open
// What opens the card: "Learn to play" in a mini-game's title bar, a small "?" (a 26px sticker in a 40px tap target) in a list.
export const qBtn = (t, cls) => cls === 'sm' ? `<button class="qbtn sm" data-act="explain" data-t="${t}" aria-label="How to play ${explainOf(t).name}"><i>?</i></button>`
  : `<button class="qbtn learn" data-act="explain" data-t="${t}" aria-label="Learn to play ${explainOf(t).name}"><span>Learn<br>to play</span></button>`;
const CAT_LABEL = { luck: 'More luck', skill: 'More skill', brain: 'More brain' };   // a game's kind (meta.js category), at the top of its "?"
// The game's walkthrough (ui/clips.js), where its film shows the game this card explains: never a Race square's or, for Sea
// Battle, the classic sea's (its film is the shared grid).
// (meta.js clipIf(settings): a film that only fits some of its game's settings, e.g. Paint Mix's two attempts)
const clipFits = t => { const f = GAMES[t].meta.clipIf, m = f && state.screen === 'mini' && state.squares?.[state.zoom]?.mini; return !f || !!f(m && m.type === t ? tune(m) : tuneLive(t)); };
const clipFor = t => (GAMES[t] && !scNow() && clipFits(t) && (t === 'bs' ? altExplainer(t) : !raceNow(t)) ? clipHtml(t) : '');
// A card with a walkthrough shows no Play and Win lines: the film says it. They stay in the card, hidden (comic.css), and
// show by themselves where there is no film or it could not be loaded (clips.js takes it out).
const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19"/></svg>';
export function renderExplain() {
  const x = explainT && explainOf(explainT);
  if (!x) return '';
  const clip = clipFor(explainT), list = !x.text && !x.lines ? exList(explainT) : '';   // (with a film the card is .hasclip, with a list .haslist: comic.css; classes, never :has(): tests/ui/css-has.test.mjs)
  return `<div class="explain" data-act="explain-close" role="dialog" aria-modal="true" aria-label="How to play ${x.name}"${fxAttr(fxAt('explain', explainT))}><div class="excard${clip ? ' hasclip' : ''}${list ? ' haslist' : ''}">
    <button class="exx" data-act="explain-close" aria-label="Close"><i>${CROSS}</i></button>
    <p class="excat">${GAMES[explainT] && CAT_LABEL[GAMES[explainT].meta.category] || '&nbsp;'}</p>
    <h2>${gameIcon(explainT, explainT === 'timer' ? CLOCK_ICON : explainT === 'superchaos' || explainT === 'mode' ? SC_ICON : null)}<span>${x.name}</span></h2>
    ${clip}${x.text ? `<p class="exline wide"><span>${x.text}</span></p>` : x.lines ? x.lines.map(([k, v]) => `<p class="exline wide"><b>${k}</b><span>${v}</span></p>`).join('') : `<p class="exline play"><b>Play</b><span>${x.play}</span></p>
    <p class="exline win"><b>Win</b><span>${x.win}</span></p>${list}`}
    ${practiceOffered(explainT) ? `<button class="btn practice" data-act="practice" data-t="${explainT}">Practice</button>` : ''}
    <small>Tap anywhere to close</small></div></div>`;
}
/* ----- Practice (How to Play): one mini-game alone against the computer on Easy -----
 * Each game's explainer opened from How to Play (and the practice match's own end screen) has a Practice button: a Play
 * Computer match of that mini-game alone, every square that game, the player's side drawn, the computer on Easy
 * (core/match.js startPractice: state.practice = { type }), with the side reveal as every match. While it runs, a Back to
 * How to Play stands where Menu does on the board and in the square (ui/turnbar.js, practiceBack); tapping it ends the
 * match with nothing recorded (no loss, no stats, no history: net/tracking.js skips a practice match) and opens How to
 * Play at that game's explainer. The match's end shows the usual result screen with Practice again and Back to How to
 * Play alone (renderPracticeEnd, ui/render.js). A practice match is never restored (ui/app.js load, freshVisit). */
const practiceOffered = t => !!(!state.online && GAMES[t] && !SC_ONLY.includes(t) && visibleTypes().includes(t) &&
  (state.screen === 'howto' || (state.screen === 'win' && state.practice?.type === t && !state.practice.from)));
export const practiceName = () => (loggedIn() && acct.profile.username) || 'You';
// from 'vote': a premium member's playtest of a game in this week's vote (net/votes.js voteNow), released or not; its
// Back and its end go back to the weekly vote's screen (ui/votes.js).
export function practiceStart(t, from, button) {
  if (from === 'vote') return startVotePractice(t);
  if (from === 'lineup') return startLineupPractice(t);
  if (from === 'news') return startNewsPractice(t, button);
  if (!practiceOffered(t)) return false;
  if (dealable(t)) return startPracticeMatch(t);
  const { screen, squares } = state, explaining = explainT;
  return preparePractice(t, button).then(ready => ready && state.screen === screen && state.squares === squares && explainT === explaining && practiceOffered(t) && startPracticeMatch(t));
}
async function startLineupPractice(type) {
  const { screen, squares, practice } = state, key = flippedCard();
  const current = () => state.screen === screen && state.squares === squares && lineupCanPlay(type) &&
    (screen === 'menu' ? lineupOpen && (key === 'r:' + type || key === 's:' + type || key === 'o:' + type) && flippedCard() === key : screen === 'win' && practice?.from === 'lineup' && practice.type === type);
  if (!current()) return false;
  if (!dealable(type) && (!await preparePractice(type, app.querySelector?.(`[data-act="lineup-try"][data-t="${type}"]`)) || !current())) return false;
  return startPracticeMatch(type, 'lineup');
}
async function preparePractice(type, button) {
  if (button?.disabled) return false;
  const label = button?.querySelector('b') || button, text = label?.textContent;
  if (button) button.disabled = true;
  if (label) label.textContent = 'Loading…';
  try { await prepareDeal?.(type); } catch (e) { /* the deal may be retried */ }
  const ready = dealable(type);
  if (button) button.disabled = false;
  if (label) label.textContent = ready ? text : 'Try again';
  return ready;
}
async function startNewsPractice(type, button) {
  const { screen, squares, practice } = state, again = screen === 'win';
  const origin = again ? practice?.from === 'news' && practice.type === type && practice.newsOrigin : newsPracticeOrigin(type, button?.dataset?.lu);
  if (!origin || !lineupCanPlay(type)) return false;
  if (!dealable(type) && (!await preparePractice(type, button) || state.screen !== screen || state.squares !== squares ||
    !(again ? state.practice === practice && lineupCanPlay(type) : newsPracticeOrigin(type, origin.key)))) return false;
  return startPracticeMatch(type, 'news', origin);
}
// The vote's Playtest opens at once (December 2026, Jared: it waited on the server, 3-5 s on a cold start, and looked
// dead): the phone's own checks start it (net/votes.js playtestOk), and the server's check of the vote's window, the
// membership and the candidate runs behind it; refused, the playtest ends there, back on the vote with why. A check that
// could not be made (offline, busy) leaves the playtest be.
const PLAYTEST_NO = ['closed', 'pick', 'premium', 'hidden'];
async function startVotePractice(type) {
  const { screen, squares } = state;
  const here = () => state.screen === screen && state.squares === squares && (screen !== 'menu' || votesOpen);
  if (!playtestOk(type)) { vote.msg = 'This playtest is no longer available.'; render(); return false; }
  const check = authorizePlaytest(type);                      // (sent now, never waited for before the game opens)
  if (!dealable(type) && (!await preparePractice(type, app.querySelector?.(`[data-act="vote-try"][data-t="${type}"]`)) || !here())) return false;
  vote.msg = '';
  if (!startPracticeMatch(type, 'vote')) return false;
  const mine = state.practice, result = await check;
  if (result?.ok || !PLAYTEST_NO.includes(result?.reason)) return true;
  if (state.practice === mine) practiceEnd();
  vote.msg = 'This playtest is no longer available.';
  render();
  return false;
}
function startPracticeMatch(t, from, newsOrigin) {
  const offered = from === 'vote' || (from === 'lineup' || from === 'news') && lineupCanPlay(t) || visibleTypes().includes(t);
  if (state.online || !TYPES.includes(t) || !dealable(t) || !offered) return false;
  const lineupScroll = from === 'lineup' && (state.practice?.lineupScroll ?? app.querySelector?.('.lubody')?.scrollTop ?? 0);
  closeExplain(true);
  closeIntro();
  const parked = parkLocal() || !!state.practice?.parked;
  state.skip = deviceWords();                                    // (its words and photos: none dealt lately, ui/words.js)
  const human = startPractice(state, RNG, t, practiceName());
  if (!human) return false;
  if (parked) state.practice.parked = true;
  if (from) state.practice.from = from;
  if (newsOrigin) state.practice.newsOrigin = newsOrigin;
  if (from === 'vote') setVotesOpen(false);
  if (from === 'lineup') { state.practice.lineupScroll = lineupScroll; setLineupOpen(false); }
  const n = p => { const v = state.setup.names[p]; return v && v !== p ? v : p; };
  showSides({ X: { name: n('X') }, O: { name: n('O') } }, human);   // the side reveal, as every match opens (net/matchmaking.js)
  commit();
  if (from === 'vote') votePlaytestCard(t);
  return true;
}
// A vote's playtest opens the game's card with the game (December 2026, Jared), the first time each game is playtested on
// this phone, even one whose card was seen in a match before.
function votePlaytestCard(t) {
  const first = seenOnce('vote:' + t);
  seenOnce(t);                                                   // (seen: a match with this game doesn't open it again)
  if (first) openExplain(t);
}
// The header's top-left in a practice match (ui/turnbar.js, in Menu's place): Back to How to Play, always there.
export function practiceBack() {
  if (!state.practice || !['board', 'mini'].includes(state.screen)) return '';
  if (state.practice.test) return `<button class="menubtn pback" data-act="test-back" aria-label="Back to the admin page">${CHEV}<span>Back to admin</span></button>`;   // (the admin's Test play: ui/sandbox.js)
  if (state.practice.from === 'vote') return `<button class="menubtn pback" data-act="practice-back" aria-label="Back to the weekly vote">${CHEV}<span>Back to vote</span></button>`;
  if (state.practice.from === 'lineup') return `<button class="menubtn pback" data-act="practice-back" aria-label="Back to Game Lineup">${CHEV}<span>Back to lineup</span></button>`;
  if (state.practice.from === 'news') return `<button class="menubtn pback" data-act="practice-back" aria-label="Back to What’s New">${CHEV}<span>Back to What’s New</span></button>`;
  return `<button class="menubtn pback" data-act="practice-back" aria-label="Back to How to Play">${CHEV}<span>Back to How to Play</span></button>`;
}
// Back to How to Play: the practice match ends here, whatever its state, with nothing recorded, and How to Play opens at
// the game's explainer (the entry brought into view).
export function practiceEnd() {
  const p = state.practice;
  if (!p) { state.screen = 'howto'; commit(); return; }
  cpuStop();                                                    // everything of the match stops at once: the computer (its timer and its thinking),
  clearTimeout(spotTimer); setSpotTimer(null);                  // the glow, the move and its hold, a replay, the side reveal,
  clearTimeout(flashTimer); setFlashTimer(null);
  clearTimeout(holdTimer); setHoldTimer(null); repStop(); closeIntro();
  SND.cut(); cutHaptics();                                      // every sound of a move or replay still playing or to come, and the buzzes
  setMenuOpen(false); setMenuStep('main');
  state.flash = null; state.done = null; state.spot = null; state.lock = null; state.confirm = null; state.notice = null; state.stamp = null; state.drawStamp = null;
  state.practice = null; state.quick = false; state.stats = null;   // (left part way: the match simply stops, no result of anyone's; nothing is sent anywhere, net/tracking.js)
  if (p.parked) unparkLocal();
  state.screen = p.from ? 'menu' : 'howto'; state.zoom = null;
  if (p.from === 'news') { returnToNews(p.newsOrigin); return; }
  if (p.from === 'vote') { setVotesOpen(true); commit(); return; }
  if (p.from === 'lineup') {
    { const L = lineupNow(); setLineupOpen(true, (L.soon.includes(p.type) ? 's:' : L.now.includes(p.type) ? 'r:' : 'o:') + p.type); }
    commit();
    const list = app.querySelector?.('.lubody');
    if (list) list.scrollTop = p.lineupScroll;
    app.querySelector?.('.lupage .luflip.on')?.focus({ preventScroll: true });
    return;
  }
  commit();
  openExplain(p.type);
  const row = app.querySelector && app.querySelector(`.howlist [data-act="explain"][data-t="${p.type}"]`);
  if (row && typeof row.scrollIntoView === 'function') try { row.scrollIntoView({ block: 'center' }); } catch (e) { /* (an old browser: the explainer is open anyway) */ }
}
// The practice match's end: the result screen as every match's (ui/screens/win.js), its buttons Practice again and Back
// to How to Play alone (no rematch, no main menu, no share).
export function renderPracticeEnd() {
  const t = state.practice && state.practice.type;
  if (state.practice && state.practice.test) {                   // the admin's Test play (ui/sandbox.js): the result, then back to the admin page by itself
    const tr = `<div class="endgo"><button class="pn y big" data-act="test-again" style="--k:6"><b>Play again</b><small>same game, same settings</small></button></div><div class="ccsmall endsmall">${smallPanel('test-back', CICON.home, 'Back to admin', { k: 7 })}</div>`;
    return renderWin(tr);
  }
  if (state.practice && state.practice.from === 'vote') return renderWin(`<div class="endgo"><button class="pn y big" data-act="vote-try" data-t="${t}" style="--k:6"><b>Playtest again</b></button></div>${vote.msg ? `<p class="vtmsg" role="status">${esc(vote.msg)}</p>` : ''}<div class="ccsmall endsmall">${smallPanel('practice-back', CICON.home, 'Back to vote', { k: 7, aria: 'Back to the weekly vote' })}</div>`);
  if (state.practice?.from === 'lineup') return renderWin(`${lineupCanPlay(t) ? `<div class="endgo"><button class="pn y big" data-act="lineup-try" data-t="${t}" style="--k:6"><b>Playtest again</b></button></div>` : ''}<div class="ccsmall endsmall">${smallPanel('practice-back', CICON.home, 'Back to lineup', { k: 7, aria: 'Back to Game Lineup' })}</div>`);
  if (state.practice?.from === 'news') return renderWin(`${lineupCanPlay(t) ? `<div class="endgo"><button class="pn y big" data-act="news-try" data-t="${t}" style="--k:6"><b>Playtest again</b></button></div>` : ''}<div class="ccsmall endsmall">${smallPanel('practice-back', CICON.home, 'Back to What’s New', { k: 7 })}</div>`);
  const row = `<div class="endgo"><button class="pn y big" data-act="practice" data-t="${t}" style="--k:6"><b>Practice again</b></button></div><div class="ccsmall endsmall">${smallPanel('practice-back', CICON.help, 'How to play', { k: 7, aria: 'Back to How to Play' })}</div>`;
  return renderWin(row);
}
// Opened and closed in place: the screen underneath is not drawn again (no scroll jump, no move used).
export function openExplain(t) {
  if (!explainOf(t)) return;
  closeExplain(true);
  clipShut();
  clipOpen();
  explainT = t;
  startFx('explain', t);
  app.insertAdjacentHTML('beforeend', renderExplain());
  clipMount();
  scheduleCpu();
}
export function closeExplain(quiet) {
  const el = app.querySelector('.explain');
  if (el) el.remove();
  if (!explainT) return;
  explainT = null;
  clipShut();
  if (!quiet) scheduleCpu();
}
// How to Play (Comic Chaos, calm): the three core rules as three drawn comic panels (information: flat frames, no
// shadow or skew), then every mini-game as a tappable tile (a panel: its "?" rules), then the credits.
const HOW_PICS = ['ttt', 'c4', 'pig', 'bs', 'memory', 'hilo', 'coins', 'snakes', 'wordle'];
function howPanels() {
  const sq = (inner, cls = '') => `<i class="hsq${cls ? ' ' + cls : ''}">${inner}</i>`;
  const p1 = `<div class="hwgrid" aria-hidden="true">${HOW_PICS.map((t, i) => sq(ICONS[t] || '', i === 4 ? 'lit' : '')).join('')}${hashSvg('hash', 9)}</div>`;
  const p2 = `<div class="hduo" aria-hidden="true"><span class="hme">${toon('X')}</span><div class="hwgrid sm">${Array.from({ length: 9 }, (_, i) => sq('', i === 2 ? 'tap' : '')).join('')}${hashSvg('hash', 9)}</div></div>`;
  const p3 = `<div class="hwgrid sm win" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => sq([0, 4, 8].includes(i) ? toon('X') : i === 2 || i === 3 ? toon('O') : '')).join('')}${hashSvg('hash', 9)}<span class="hwinb">${burstSvg('WIN!', 'w', 120, 70, 30)}</span></div>`;
  const panel = (n, pic, text, cls) => `<figure class="cpanel ${cls}" style="--k:${n}"><figcaption class="cap">${n}</figcaption>${pic}<p>${text}</p></figure>`;
  return `<div class="cpanels">${panel(1, p1, RULES_CORE[0], 'wide')}${panel(2, p2, RULES_CORE[1], 'half')}${panel(3, p3, RULES_CORE[2], 'half')}</div>`;
}
// The credits stay shut until the small Credits button opens them (December 2026); leaving How to Play shuts them again.
let credOpen = false;
export function toggleCredits() { credOpen = !credOpen; render(); }
export function resetCredits() { credOpen = false; }
export function renderHowTo() {
  return `<main class="scr setup howto-scr cc calm">
    <div class="bar"><button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button>
      <div class="ttl"><b>How to Play</b></div></div>
    <div class="setup-box" data-keep-scroll="howto">
      ${howPanels()}
      ${SUPER_CHAOS_ENABLED ? `<div class="games-h"><span>Modes</span><small></small></div>
      <div class="games howlist"><button class="pn gt w" data-act="explain" data-t="superchaos" aria-label="How to play Super Chaos">${gameIcon('superchaos', SC_ICON)}<b>Super Chaos</b></button></div>` : ''}
      <div class="games-h"><span>Mini-games</span><small></small></div>
      <div class="games howlist">${visibleTypes().filter(t => SUPER_CHAOS_ENABLED || !SC_ONLY.includes(t)).sort((a, b) => EXPLAIN[a].name.localeCompare(EXPLAIN[b].name, undefined, { numeric: true, sensitivity: 'base' })).map(t => `<button class="pn gt w" data-act="explain" data-t="${t}" aria-label="How to play ${EXPLAIN[t].name}">${gameIcon(t)}<b>${EXPLAIN[t].name.replace(/\//g, '/<wbr>')}</b>${testBadge(t)}</button>`).join('')}</div>
      <button class="pn w credbtn${credOpen ? ' on' : ''}" data-act="credits" aria-expanded="${credOpen}"><b>Credits</b></button>
      ${credOpen ? `<div class="games-h"><span>Credits</span></div><div class="rulecard credits">${visibleTypes().includes('trivia') ? '<p>Trivia questions from the <a href="https://opentdb.com" target="_blank" rel="noopener noreferrer">Open Trivia Database</a>, opentdb.com, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</p>' : ''}${visibleTypes().some(t => PHYS_TYPES.includes(t) || t === 'pinball') ? '<p>Mini Golf, Pool, Bowling and Pinball run on <a href="https://brm.io/matter-js" target="_blank" rel="noopener noreferrer">Matter.js</a> (MIT licence).</p>' : ''}${visibleTypes().includes('wtiles') ? '<p>Word Tiles checks its words against the ENABLE word list (public domain).</p>' : ''}${visibleTypes().includes('hive') ? '<p>Letter Hive puzzles are made from the ENABLE word list (public domain).</p>' : ''}${visibleTypes().includes('geopin') ? `<p>Drop a Pin: street photos from <a href="https://panoramax.xyz" target="_blank" rel="noopener noreferrer">Panoramax</a> contributors (CC BY-SA 4.0 and Licence Ouverte 2.0): <a href="${photoCreditsUrl()}" target="_blank" rel="noopener noreferrer">who took each one</a>. Map from Natural Earth (public domain).</p>` : ''}<p>Fonts: Luckiest Guy, Patrick Hand, Bangers and Comic Neue (SIL Open Font License).</p><p class="priv">What the game keeps about you, and how to delete your account: <a href="${privacyUrl()}" target="_blank" rel="noopener noreferrer">Privacy policy</a></p></div>` : ''}
    </div></main>`;
}
