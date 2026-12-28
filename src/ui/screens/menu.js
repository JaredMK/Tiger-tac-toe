// The main menu.
import { TROPHY } from './leaderboard.js';
import { acct, loggedIn, pendingMe } from '../../net/accounts.js';
import { proTag } from '../../net/pro.js';
import { activeElsewhere, findVisible, resumable } from '../../net/matchmaking.js';
import { requests } from '../../net/social.js';
import { activeCount, activeDone, activePending, activeWaiting } from './games.js';
import { holdingLocal } from '../../net/tracking.js';
import { dailyAny, dailyGroups, leftText, seeking } from '../../net/daily.js';
import { lbVisible } from '../../net/releases.js';
import { privacyUrl } from '../../net/platform.js';
import { esc, menuNote } from '../app.js';
import { toon } from '../art.js';
import { RATINGS_ENABLED } from '../config.js';
import { burstSvg } from '../fx.js';
import { CICON, bubble, panel, rays } from '../comic.js';
import { firstVisit } from '../onboard.js';
import { lineupNew, lineupShown } from '../lineup.js';
import { VOTE_WORDS, voteMenu } from '../votes.js';
import { DEMO, storeLink } from '../demo.js';
import { getAppLink } from '../getapp.js';
import { foundCallout } from '../foundask.js';

/* ----- main menu ----- */
// The studio credit at the foot of the main menu: the JarHead Labs jar (assets/brand/jarhad-labs-logo.svg, the studio's logo, without its background) and a link to its X account.
const JARHEAD_URL = 'https://x.com/jarheadlabs';
const JARHEAD_LOGO = '<svg class="jhl" aria-hidden="true" focusable="false" viewBox="296 106 434 764"><defs><clipPath id="jhIn"><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365Z"/></clipPath></defs><path d="M611 136V186H663" fill="none" stroke="#f7982e" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/><circle cx="490" cy="186" r="32" fill="#8150b5"/><circle cx="553" cy="252" r="17" fill="#00adbf"/><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365Z" fill="#ffffff"/><path clip-path="url(#jhIn)" d="M300 612C372 586 420 628 488 610S612 566 730 578V880H300Z" fill="#00adbf"/><circle cx="568" cy="682" r="19" fill="#ffffff"/><circle cx="505" cy="740" r="13" fill="#ffffff"/><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365" fill="none" stroke="#0f2a30" stroke-width="22" stroke-linejoin="round"/><rect x="371" y="301" width="283" height="53" rx="20" fill="#ffffff" stroke="#0f2a30" stroke-width="22"/><ellipse cx="443" cy="500" rx="15" ry="23" fill="#0f2a30"/><ellipse cx="577" cy="500" rx="15" ry="23" fill="#0f2a30"/><path d="M472 551Q510 586 548 551" fill="none" stroke="#0f2a30" stroke-width="18" stroke-linecap="round"/></svg>';
export function renderMenu() {
  // Comic Chaos at full volume (comic.css .cc.loud). The full menu (December 2026, Jared's pick C of the home screen
  // mock-ups): Settings at the top left opposite the account, the logo, My games (the daily games waiting on this player,
  // each one tap from its board, then All games), New game (Computer, Friend, Random: one tap each), and a row of small
  // tiles for what is not a game (Lineup, Vote, Ranks, How to Play). A first visit and the offline demo keep their own.
  const held = holdingLocal();
  const first = !held && !resumable && !activeElsewhere() && !acctLoading && !(acct.user && !acct.ready) && !acct.user && !pendingMe() && firstVisit(null);   // a first visit (ui/onboard.js): one big Play alone, straight onto the starter board, and a small Log in; never with an account in or coming back
  const hub = !first && !DEMO;
  const ga = first ? '' : getAppLink('menu');                    // (the web's Get the iPhone app link: with it the foot is .hasapp, comic.css)
  return `<main class="scr menu cc loud${first ? ' first' : ''}${hub ? ' hub' : ''}">${rays()}${menuTop(first)}<div class="menu-card">
    <h1 class="title ccpunch"><span class="sr">Tic Tac Chaos</span><span class="ttop wob" aria-hidden="true">${'TIC TAC'.split('').map((c, k) => c === ' ' ? '<span>&nbsp;</span>' : `<span style="animation-delay:${(k * .09).toFixed(2)}s">${c}</span>`).join('')}</span><span class="chaos wob">${burstSvg('CHAOS!', 'w', 300, 150, 54)}</span></h1>
    ${first ? `<div class="ccpals"><span class="pal X" aria-hidden="true">${toon('X')}</span>${bubble('Win a mini-game to claim a square.<br>Get three in a row to win!', '', 'ccpunch')}<span class="pal O" aria-hidden="true">${toon('O')}</span></div>` : hub && !quietGames() ? myGames() : ''}${menuNote ? `<div class="notice" role="status">${esc(menuNote)}</div>` : ''}
    ${first ? `${panel('first-go', 'Play!', { tag: 'First time? Play here', cls: 'k firstgo', k: 2, aria: 'First time? Play here: you against the computer' })}
    ${foundCallout(3)}
    <button class="firstlog" data-act="login" style="--k:4">Have an account? <b>Log in</b></button>` : `${DEMO && held ? panel('continue', 'Continue match', { tag: 'saved', cls: 'g', k: 1 }) : ''}
    ${DEMO ? `${panel('cpu-go', 'New match', { tag: 'vs computer', cls: 'k', k: 2 })}
    ${storeLink('c', 3)}
    <div class="ccsmall">${tile('howto', CICON.help, 'How to play', 'pn sm', 5)}${tile('settings', CICON.cog, 'Settings', 'pn sm w fr', 6)}</div>` : `${foundCallout(1)}${newGame()}${hub && quietGames() ? myGames(true) : ''}${moreBar()}`}`}
  </div><div class="menu-foot${ga ? ' hasapp' : ''}">${ga}<a class="credit" href="${JARHEAD_URL}" target="_blank" rel="noopener noreferrer" aria-label="by JarHead Labs, on X (opens in a new tab)">${JARHEAD_LOGO}<span>by JarHead Labs</span></a>${DEMO ? '' : `<a class="privacy" href="${privacyUrl()}" target="_blank" rel="noopener noreferrer" aria-label="Privacy policy (opens in a new tab)">Privacy</a>`}</div></main>`;
}
const tile = (act, icon, label, cls, k, more = '', attrs = '') => `<button class="${cls}" data-act="${act}" style="--k:${k}"${attrs}>${icon}<b>${label}</b>${more}</button>`;
const ICO = {                                         // (the menu's own drawings: ink strokes in the tile's color)
  cpu: '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"><rect x="6" y="9" width="20" height="15" rx="3"/><path d="M16 9V5M12 28h8"/><circle cx="12.5" cy="16" r="1.6" fill="currentColor"/><circle cx="19.5" cy="16" r="1.6" fill="currentColor"/></svg>',
  friend: '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"><circle cx="11" cy="11" r="4"/><circle cx="22" cy="12" r="3.4"/><path d="M3.5 26c0-4.5 3.3-7 7.5-7s7.500 2.500 7.500 7M20 19.200c4.500-.6 8.500 1.800 8.500 6.300"/></svg>',
  globe: '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"><circle cx="16" cy="16" r="11"/><path d="M5 16h22M16 5c4 3.500 4 18.500 0 22M16 5c-4 3.500-4 18.500 0 22"/></svg>',
  cards: '<svg viewBox="0 0 32 32" aria-hidden="true" fill="#fff" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><rect x="5" y="8" width="14" height="18" rx="2" transform="rotate(-10 12 17)"/><rect x="13" y="7" width="14" height="18" rx="2" transform="rotate(8 20 16)"/></svg>',
  vote: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 13v7h16v-7"/><path d="M8 11l3 3 6-7"/></svg>',
};
// My games: the daily games waiting on this player (the two nearest their deadline, each one tap from its board: the
// in-game menu's Play, `pause-jump`), then All games (Active Games: every game under way, the challenges to answer, a
// search, the finished ones not yet seen). Its badge counts what waits on this player beyond the rows above it. Nothing
// under way, waiting, pending or finished: no block at all.
const turnsNow = () => ((loggedIn() || dailyAny()) ? dailyGroups().mine.filter(g => !g.over) : []);
const badge = n => (n > 0 ? `<i class="sobadge" aria-label="${n} waiting">${n}</i>` : '');
export const MENU_TURNS = 2;
// Nothing waits on this player (no turn of theirs against a person, no challenge to answer, no result unseen; a game
// against the computer never counts): My games gives up the top of the menu and is one quiet row under New game
// (23 December 2026, Jared).
const quietGames = () => !activeWaiting() && !activeDone();
function myGames(quiet) {
  const na = activeCount(), nw = activeWaiting(), nd = activeDone(), np = activePending();
  if (!(na || nw || np || nd)) return '';
  if (quiet) {
    const q = [na ? `${na} going` : '', np ? `${np} pending` : ''].filter(Boolean).join(' · ');
    return `<section class="mgames quiet" aria-label="My games"><div class="mghub"><button class="mgrow mgall" data-act="games" aria-label="My games: ${q}"><span class="mgtx"><b>My games</b><small>${q}</small></span><em>See all ›</em></button></div></section>`;
  }
  const due = turnsNow().slice(0, MENU_TURNS);
  const rows = due.map((g, k) => {
    const who = `vs ${esc(g.oppName || 'your opponent')}`, left = g.dl ? ` · ${leftText(g.dl - Date.now())}` : '';   // (a long name gives way with "…"; the time left never does)
    return `<button class="mgrow mgturn" data-act="pause-jump" data-id="${esc(g.id)}" aria-label="Your turn ${who}${left}: play"><i class="ytdot" aria-hidden="true"></i><span class="mgtx"><b>Your turn</b><small><span class="mgwho">${who}</span>${left ? `<span class="mgleft">${left}</span>` : ''}</small></span><em>Play ›</em></button>`;
  }).join('');
  const sub = [na ? `${na} going` : '', np ? `${np} pending` : '', nd ? `${nd} finished` : ''].filter(Boolean).slice(0, 2).join(' · ') || 'challenges';
  return `<section class="mgames" aria-label="My games"><h2 class="mcap">My games</h2><div class="mghub">${rows}<button class="mgrow mgall" data-act="games" aria-label="All games: ${sub}"><span class="mgtx"><b>All games${badge(nw - due.length)}</b><small>${sub}</small></span><em>See all ›</em></button></div></section>`;
}
// New game: one tap each. Computer (its setup), Friend (Challenge a friend, a code, Same phone), Random (a daily game
// against the next player looking: an account's; a search already on opens its screen). Random is a small "soon" tile
// while Find Match is switched off.
function newGame() {
  const seek = loggedIn() && seeking;
  const rand = findVisible() ? tile('rand-go', ICO.globe, 'Random', 'pn c mtile', 4, seek ? '<i class="ptag">searching</i>' : '', ' aria-label="Random opponent"')
    : `<button class="pn w mtile soon" disabled style="--k:4" aria-label="Random opponent: coming soon">${ICO.globe}<b>Random</b><i class="ptag">soon</i></button>`;
  return `<section class="mnew" aria-label="New game"><h2 class="mcap">New game</h2><div class="mtiles">${tile('cpu-go', ICO.cpu, 'Computer', 'pn k mtile', 2, '', ' aria-label="Play the computer"')}${tile('human-go', ICO.friend, 'Friend', 'pn r mtile fr', 3, '', ' aria-label="Play a friend"')}${rand}</div></section>`;
}
// What is not a game: the Game lineup (NEW while it has something unseen), the weekly vote (only while one is planned
// and Premium shows; the votes still to cast counted), the leaderboard (only once launched) and How to Play.
function moreBar() {
  const v = voteMenu(), closed = v && v.v.phase === 'closed';
  return `<div class="mbar">${lineupShown() ? tile('lineup', ICO.cards, 'Lineup', 'pn w mut', 5, lineupNew() ? '<i class="lunew" aria-hidden="true">NEW</i>' : '', ` aria-haspopup="dialog" aria-label="Game lineup${lineupNew() ? ': new games' : ''}"`) : ''}${
    v ? tile('votes', ICO.vote, closed ? VOTE_WORDS.results : VOTE_WORDS.voting, `pn w mut mvote${closed ? ' done' : ''}`, 6, v.todo ? `<i class="sobadge vtn" aria-hidden="true">${v.todo}</i>` : '', ` aria-haspopup="dialog" aria-label="${VOTE_WORDS.title}${closed ? ': results' : v.todo ? `: ${v.todo} to cast` : ''}"`) : ''}${
    lbVisible() ? tile('leaderboard', TROPHY, 'Ranks', 'pn w mut mrank lbbtn', 7, '', ' aria-label="Leaderboard"') : ''}${
    tile('howto', CICON.help, 'How to Play', 'pn w mut mhow fr', 8)}</div>`;
}
// The main menu's top row: Settings at the left, the account (Log in, or your username) opposite it at the right.
export let acctLoading = false;                     // a returning player's account is being fetched at start
function menuTop(first) {
  const p = acct.profile, nf = loggedIn() ? requests().length : 0;   // (friend requests waiting: counted on the name, whose page lists them)
  if (DEMO || first) return `<div class="menu-top"><div class="menu-left"></div></div>`;   // (the offline demo: no account, no lineup; a first visit: the one Play and its Log in link alone)
  const chip = loggedIn() ? (RATINGS_ENABLED ? `<button class="btn chip in" data-act="profile" aria-label="Your profile: ${esc(p.username)}, rating ${p.rating}"><span>${esc(p.username)}</span><b>${p.rating}</b></button>`
      : `<button class="btn chip in${nf ? ' req' : ''}" data-act="profile" aria-label="Your profile: ${esc(p.username)}${nf ? `, ${nf} friend request${nf === 1 ? '' : 's'}` : ''}"><span>${esc(p.username)}</span>${proTag(acct.user.uid)}${nf ? `<i class="sobadge chipb" aria-hidden="true">${nf}</i>` : ''}</button>`)
    : pendingMe() ? `<button class="btn chip in" data-act="profile" aria-label="Your profile: ${esc(pendingMe().username)}"><span>${esc(pendingMe().username)}</span></button>`   // (the last account on this phone, while its sign-in comes back: never "…")
    : acct.user && acct.ready ? '<button class="btn chip" data-act="login">Pick a username</button>'
    : acct.user || acctLoading ? '<button class="btn chip" disabled aria-label="Loading your account">…</button>'
    : '<button class="btn chip" data-act="login">Log in</button>';
  return `<div class="menu-top"><div class="menu-left"><button class="btn mset" data-act="settings" aria-label="Settings">${CICON.cog}</button></div><div class="menu-right">${chip}</div></div>`;   // (the lineup, the vote and the leaderboard: the row of small tiles under New game, moreBar)
}

// The menu always fits its screen (December 2026: in the iOS app, with "Continue match" up, How to Play, Settings and the
// credit went below the home bar). The sizes come from the viewport (--u), but the app's screen is the viewport less its safe
// areas (the notch, the home bar), and a fifth panel (Continue or Resume, Find Match) adds a row. After every draw of the
// menu (ui/render.js) and on a resize, the menu is tightened a step at a time (data-fit 1 to 4, comic.css: smaller gaps,
// the pals' row folded away, a smaller title and burst, lower panels, never under 44px a tap) until nothing overflows.
export const MENU_FIT_MAX = 4;
export function fitMenu(root) {
  const m = root && root.querySelector && root.querySelector('main.scr.menu');
  if (!m) return 0;
  const foot = m.querySelector('.menu-foot') || m.lastElementChild;
  const over = () => {                                  // (the foot pushed past the screen's content box: a transform mid-entrance never counts)
    const mb = m.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(m).paddingBottom) || 0);
    return !!foot && foot.getBoundingClientRect().bottom > mb + 1;
  };
  let k = 0;
  m.removeAttribute('data-fit');
  while (over() && k < MENU_FIT_MAX) m.dataset.fit = String(++k);
  return k;
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => { try { fitMenu(document.getElementById('app')); } catch (e) { /* (a nicety) */ } });

// Setters for the names other modules reassign (an imported name is read-only there).
export function setAcctLoading(v) { acctLoading = v; }
