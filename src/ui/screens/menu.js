// The main menu.
import { trophyButton } from './leaderboard.js';
import { acct, loggedIn, pendingMe } from '../../net/accounts.js';
import { proTag } from '../../net/pro.js';
import { activeElsewhere, resumable } from '../../net/matchmaking.js';
import { requests } from '../../net/social.js';
import { activeCount, activeDone, activePending, activeWaiting } from './games.js';
import { holdingLocal } from '../../net/tracking.js';
import { dailyGroups, leftText } from '../../net/daily.js';
import { privacyUrl } from '../../net/platform.js';
import { esc, menuNote } from '../app.js';
import { toon } from '../art.js';
import { RATINGS_ENABLED } from '../config.js';
import { burstSvg } from '../fx.js';
import { CICON, bubble, panel, rays, smallPanel } from '../comic.js';
import { firstVisit } from '../onboard.js';
import { lineupButton } from '../lineup.js';
import { voteButton } from '../votes.js';
import { DEMO, storeLink } from '../demo.js';
import { getAppLink } from '../getapp.js';

/* ----- main menu ----- */
// The studio credit at the foot of the main menu: the JarHead Labs jar (assets/brand/jarhad-labs-logo.svg, the studio's logo, without its background) and a link to its X account.
const JARHEAD_URL = 'https://x.com/jarheadlabs';
const JARHEAD_LOGO = '<svg class="jhl" aria-hidden="true" focusable="false" viewBox="296 106 434 764"><defs><clipPath id="jhIn"><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365Z"/></clipPath></defs><path d="M611 136V186H663" fill="none" stroke="#f7982e" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/><circle cx="490" cy="186" r="32" fill="#8150b5"/><circle cx="553" cy="252" r="17" fill="#00adbf"/><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365Z" fill="#ffffff"/><path clip-path="url(#jhIn)" d="M300 612C372 586 420 628 488 610S612 566 730 578V880H300Z" fill="#00adbf"/><circle cx="568" cy="682" r="19" fill="#ffffff"/><circle cx="505" cy="740" r="13" fill="#ffffff"/><path d="M401 365V402C401 436 321 432 321 497V790Q321 854 385 854H640Q704 854 704 790V497C704 432 624 436 624 402V365" fill="none" stroke="#0f2a30" stroke-width="22" stroke-linejoin="round"/><rect x="371" y="301" width="283" height="53" rx="20" fill="#ffffff" stroke="#0f2a30" stroke-width="22"/><ellipse cx="443" cy="500" rx="15" ry="23" fill="#0f2a30"/><ellipse cx="577" cy="500" rx="15" ry="23" fill="#0f2a30"/><path d="M472 551Q510 586 548 551" fill="none" stroke="#0f2a30" stroke-width="18" stroke-linecap="round"/></svg>';
export function renderMenu() {
  // Comic Chaos at full volume (comic.css .cc.loud): the logo punched in over rays and a red and yellow page, X and O
  // either side of a speech bubble, a skewed panel for each way to play with its caption tag and a line of what it is,
  // Find Match a small "soon" tag while the admin has it off, How to Play and Settings as small panels. The order of
  // the controls (and their data-act) is the menu's as ever.
  const held = holdingLocal();
  const first = !held && !resumable && !activeElsewhere() && !acctLoading && !(acct.user && !acct.ready) && !acct.user && !pendingMe() && firstVisit(null);   // a first visit (ui/onboard.js): one big Play alone, straight onto the starter board, and a small Log in; never with an account in or coming back
  return `<main class="scr menu cc loud${first ? ' first' : ''}">${rays()}${menuTop(first)}<div class="menu-card">
    <h1 class="title ccpunch"><span class="sr">Tic Tac Chaos</span><span class="ttop wob" aria-hidden="true">${'TIC TAC'.split('').map((c, k) => c === ' ' ? '<span>&nbsp;</span>' : `<span style="animation-delay:${(k * .09).toFixed(2)}s">${c}</span>`).join('')}</span><span class="chaos wob">${burstSvg('CHAOS!', 'w', 300, 150, 54)}</span></h1>
    ${first ? `<div class="ccpals"><span class="pal X" aria-hidden="true">${toon('X')}</span>${bubble('Win a mini-game to claim a square.<br>Get three in a row to win!', '', 'ccpunch')}<span class="pal O" aria-hidden="true">${toon('O')}</span></div>` : DEMO ? '' : turnCard()}${menuNote ? `<div class="notice" role="status">${esc(menuNote)}</div>` : ''}
    ${first ? `${panel('first-go', 'Play!', { tag: 'First time? Play here', cls: 'k firstgo', k: 2, aria: 'First time? Play here: you against the computer' })}
    <button class="firstlog" data-act="login" style="--k:4">Have an account? <b>Log in</b></button>` : `${DEMO && held ? panel('continue', 'Continue match', { tag: 'saved', cls: 'g', k: 1 }) : ''}
    ${DEMO ? `${panel('cpu-go', 'New match', { tag: 'vs computer', cls: 'k', k: 2 })}
    ${storeLink('c', 3)}` : playPanels()}`}
    ${first ? '' : `<div class="ccsmall">${smallPanel('howto', CICON.help, 'How to play', { k: 5 })}${smallPanel('settings', CICON.cog, 'Settings', { cls: 'w fr', k: 6 })}</div>`}
  </div><div class="menu-foot">${first ? '' : getAppLink('menu')}<a class="credit" href="${JARHEAD_URL}" target="_blank" rel="noopener noreferrer" aria-label="by JarHead Labs, on X (opens in a new tab)">${JARHEAD_LOGO}<span>by JarHead Labs</span></a>${DEMO ? '' : `<a class="privacy" href="${privacyUrl()}" target="_blank" rel="noopener noreferrer" aria-label="Privacy policy (opens in a new tab)">Privacy</a>`}</div></main>`;
}
// Your turn (December 2026, in place of the "Who's playing?" pals): a daily game waiting on this player, its opponent
// and time left, and Play straight into the one nearest its deadline (the in-game menu's Play, ui/mini.js; the same
// `pause-jump`); nothing when no game waits on them.
const turnsNow = () => (loggedIn() ? dailyGroups().mine.filter(g => !g.over) : []);
function turnCard() {
  const due = turnsNow(), g = due[0];
  if (!g) return '';
  const who = due.length === 1 ? `vs ${esc(g.oppName || 'your opponent')}` : `in ${due.length} games`;
  const left = g.dl ? ` · ${leftText(g.dl - Date.now())}` : '';
  return `<button class="ytcard" data-act="pause-jump" data-id="${esc(g.id)}" style="--k:1" aria-label="Your turn ${who.replace(/<[^>]*>/g, '')}${left}: play"><i class="ytdot" aria-hidden="true"></i><span class="yttx"><b>Your turn</b><small>${who}${left}</small></span><em>Play ›</em></button>`;
}
// The ways to play (December 2026 rework): Play Computer; Play Human (Live or Daily: Random, Challenge a friend, Invite
// with a code, and Join with a code; the challenges and friend requests waiting counted on it); Active Games (every live,
// daily and computer game under way, and a Daily Random search: greyed out when there is none; the games waiting on this
// player counted on it).
const badge = n => (n ? `<i class="sobadge" aria-label="${n} waiting">${n}</i>` : '');
function playPanels() {
  const na = activeCount(), nw = activeWaiting(), nd = activeDone(), np = activePending();
  const due = dailyGroups().mine.filter(g => !g.over && g.dl).map(g => g.dl).sort((a, b) => a - b)[0];   // (your move somewhere: the soonest deadline, "23h left", beside the badge)   // (Active Games: its games waiting and the challenges to answer; friend requests: the badge on the name, menuTop)
  return `${panel('cpu-go', 'Play Computer', { tag: '1 player', cls: 'k', k: 2 })}
    ${panel('human-go', 'Play Human', { tag: '2 players', cls: 'r fr', k: 3 })}
    ${panel('games', `Active Games${badge(nw)}`, { tag: turnsNow().length ? `${na} going` : due ? leftText(due - Date.now()) : na ? `${na} going` : nd ? `${nd} finished` : nw ? 'challenges' : np ? `${np} pending` : 'none yet', cls: `y${na || nw || np ? '' : ' none'}`, k: 4, attrs: na || nw || np ? '' : ' disabled aria-disabled="true"' })}`;   // (a challenge to answer opens it too)
}
// The main menu's top row: the Game lineup at the left; the leaderboard's trophy and the account (Log in, or your username) at the right.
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
  return `<div class="menu-top"><div class="menu-left">${lineupButton()}${voteButton()}</div><div class="menu-right">${trophyButton()}${chip}</div></div>`;   // (the leaderboard's trophy beside your name, December 2026: ui/screens/leaderboard.js; your stats: tap your username)   // (the Game lineup: on every full menu, ui/lineup.js)   // (sound and the rest: Settings)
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
