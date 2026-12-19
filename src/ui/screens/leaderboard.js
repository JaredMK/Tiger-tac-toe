// The leaderboard (December 2026, Jared's choices; the rules in src/core/leaderboard.js): the trophy on the main menu opens
// it. All time (Elo for active players) and This week (wins from Monday to Sunday in New York) scroll independently.
// The top LB_TOP of each opens player profiles, with a player's own rank pinned under its list. Read straight from the
// database (lbWeek/{week}, lbAll, lbMine/{uid}: database.rules.json), nothing written here; hiding from the boards is
// Settings' (ui/settings.js setLbShown, the server's lbShow).
import { LB_MIN, LB_IDLE_MS, LB_TOP, lbWeek, lbWeekRange, lbRank, lbPct } from '../../core/leaderboard.js';
import { acct, connectQuiet, loggedIn } from '../../net/accounts.js';
import { isPro } from '../../net/pro.js';
import { fb } from '../../net/connect.js';
import { commit, esc, state } from '../app.js';
import { CHEV } from '../art.js';
import { render } from '../render.js';
import { lbShown } from '../settings.js';
import { lbVisible } from '../../net/releases.js';

export let lb = null;

export async function openLeaderboard() {
  if (!lbVisible()) { state.screen = 'menu'; commit(); return; }   // not launched yet (features/leaderboard): the admin's alone
  const me = lb = { week: null, all: null, mine: null, error: null, at: Date.now() };
  state.screen = 'leaderboard'; commit();
  if (!(await connectQuiet())) {
    if (lb === me) { me.error = 'No connection. Check your internet and try again.'; render(); }
    return;
  }
  if (lb !== me) return;
  const m = fb.m, t = me.at, wk = lbWeek(t);
  try {
    const uid = acct.user && acct.user.uid;
    const [w, a, mine] = await Promise.all([
      m.get(m.query(m.ref(fb.db, 'lbWeek/' + wk), m.orderByChild('w'), m.limitToLast(200))),
      m.get(m.query(m.ref(fb.db, 'lbAll'), m.orderByChild('elo'), m.limitToLast(400))),
      uid && loggedIn() ? m.get(m.ref(fb.db, 'lbMine/' + uid)) : Promise.resolve(null),
    ]);
    if (lb !== me) return;
    me.week = lbRank(w.val(), 'week', t);
    me.all = lbRank(a.val(), 'all', t);
    me.mine = mine ? mine.val() : null;
  } catch (e) { if (lb === me) me.error = "Couldn't load the leaderboard. Try again."; }
  if (lb === me) render();
}
export function setLb(v) { lb = v; }   // (the tests)
function rowOf(r, period, mine, pinned = false) {
  const all = period === 'all', winRate = lbPct(r) ?? 0;
  const score = all ? r.elo.toLocaleString('en-US') : `${r.w || 0}<small class="lbpct">${winRate}%</small>`;
  const description = all ? `rating ${r.elo}, ${r.n} game${r.n === 1 ? '' : 's'}`
    : `${r.w || 0} wins, ${r.l || 0} losses, ${r.d || 0} draws, ${winRate}% won`;
  const name = esc(r.name), pro = isPro(r.uid);
  return `<button class="lbr${mine ? ' me' : ''}" data-act="profile" data-uid="${esc(r.uid)}" data-name="${name}" aria-label="Number ${r.rank}, ${name}${mine ? ' (you)' : ''}${pro ? ', Premium member' : ''}: ${description}. Open their profile">
    <span class="lbrank">${r.rank}</span><span class="lbentry">
      <span class="lbidentity"><span class="lbname" title="${name}">${pinned ? 'You' : name}</span>${pro ? '<mark class="protag" aria-hidden="true">Pro</mark>' : ''}</span>
      <span class="lbscore"><b class="lbfig">${score}</b></span>
    </span></button>`;
}

function mineLine(L, period, list) {
  if (!loggedIn() || !lbShown) return '';
  const mine = list.find(r => r.uid === acct.user.uid);
  if (mine) return `<div class="lbme">${rowOf(mine, period, true, true)}</div>`;
  const m = L.mine || {};
  let hint = '';
  if (period === 'week') hint = 'Play someone this week to get on the board.';
  else if ((m.n || 0) < LB_MIN) {
    const k = LB_MIN - (m.n || 0);
    hint = `${k === 1 ? 'Play a game' : `Play ${k} more games`} against people to appear here.`;
  } else if (L.at - (m.at || 0) >= LB_IDLE_MS) {
    hint = `Your rating is ${m.elo}. Play a game against someone to get back on the board.`;
  }
  return hint ? `<p class="lbme lbnote">${hint}</p>` : '';
}

function panel(L, period, label) {
  const all = period === 'all', list = L[period], uid = acct.user?.uid;
  const top = list?.slice(0, LB_TOP);
  const sub = all ? 'Rating' : `Wins · ${lbWeekRange(L.at)}`;
  let body = '';
  if (top) {
    body = top.length ? top.map(r => rowOf(r, period, r.uid === uid)).join('')
      : `<p class="lbnote">${all ? 'Nobody has a rating yet.' : 'No games against people yet this week.'}</p>`;
    if (all) body += '<p class="lbnote">Rating · players who played in the last 30 days</p>';
  }
  return `<section class="lbpanel" aria-labelledby="lb-title-${period}">
    <header class="lbpanelhead"><h2 class="bang" id="lb-title-${period}">${label}</h2><p>${sub}</p></header>
    <div class="lbscroll" role="region" aria-label="${label} rankings" tabindex="0" data-keep-scroll="leaderboard-${period}">${body}</div>
    ${list ? mineLine(L, period, list) : ''}</section>`;
}

export function renderLeaderboard() {
  const L = lb || { at: Date.now() };
  let status = '';
  if (L.error) status = `<p role="status">${esc(L.error)}</p><button class="btn" data-act="leaderboard">Try again</button>`;
  else if (!L.all || !L.week) status = '<p role="status">Loading…</p>';
  else if (!loggedIn()) status = '<p><button class="link" data-act="login">Log in</button> to get on the board.</p>';
  else if (!lbShown) status = '<p>You are hidden from the leaderboard. Change it in Settings.</p>';
  return `<main class="scr setup lb-scr cc calm">
    <header class="bar"><button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button><h1 class="ttl"><b>Leaderboard</b></h1></header>
    ${status ? `<div class="lbstatus">${status}</div>` : ''}
    <div class="lbpanels">${panel(L, 'all', 'All time')}${panel(L, 'week', 'This week')}</div></main>`;
}

// The trophy on the main menu's top row (ui/screens/menu.js menuTop).
export const TROPHY = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M9 5h14v6a7 7 0 0 1-14 0z" fill="var(--o)" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 8H5c0 4 2 6 5 6M23 8h4c0 4-2 6-5 6" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/><path d="M16 18v5M11 27h10l-1-4h-8z" fill="var(--o)" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/></svg>';
export const trophyButton = () => !lbVisible() ? '' : `<button class="btn lbbtn" data-act="leaderboard" aria-label="Leaderboard">${TROPHY}</button>`;
