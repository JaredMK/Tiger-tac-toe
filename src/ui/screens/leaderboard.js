// The leaderboard (December 2026, Jared's choices; the rules in src/core/leaderboard.js): the trophy on the main menu opens
// it. Two tabs: This week (wins against people this week, New York's Monday to Sunday) and All time (the Elo rating, players
// with LB_MIN rated games who played in the last 30 days). The top LB_TOP of each, every row opening that player's profile,
// and your own row pinned under the list when you are not in it (or why you are not listed). Read straight from the
// database (lbWeek/{week}, lbAll, lbMine/{uid}: database.rules.json), nothing written here; hiding from the boards is
// Settings' (ui/settings.js setLbShown, the server's lbShow).
import { LB_MIN, LB_IDLE_MS, LB_TOP, lbWeek, lbWeekRange, lbRank, lbPct } from '../../core/leaderboard.js';
import { acct, connectQuiet, loggedIn } from '../../net/accounts.js';
import { proTag } from '../../net/pro.js';
import { fb } from '../../net/connect.js';
import { commit, esc, state } from '../app.js';
import { CHEV } from '../art.js';
import { render } from '../render.js';
import { lbShown } from '../settings.js';
import { lbVisible } from '../../net/releases.js';

export let lb = null;                          // { tab, week: rows | null, all: rows | null, mine, error }
const TABS = [['week', 'This week'], ['all', 'All time']];

export async function openLeaderboard(tab) {
  if (!lbVisible()) { state.screen = 'menu'; commit(); return; }   // not launched yet (features/leaderboard): the admin's alone
  lb = { tab: tab === 'all' ? 'all' : (lb && lb.tab) || 'week', week: null, all: null, mine: null, error: null, at: Date.now() };
  state.screen = 'leaderboard'; commit();
  if (!(await connectQuiet())) { lb.error = 'No connection. Check your internet and try again.'; render(); return; }
  const me = lb, m = fb.m, t = me.at, wk = lbWeek(t);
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
export function lbTab(tab) { if (lb && (tab === 'week' || tab === 'all')) { lb.tab = tab; render(); } }

// This week: the wins with their win rate beside them (Jared, December 2026).
const figure = (r, tab) => (tab === 'all' ? `${r.elo}` : `${r.w || 0}<small class="lbpct">${lbPct(r) ?? 0}%</small>`);
const detail = (r, tab) => (tab === 'all' ? `${r.n} game${r.n === 1 ? '' : 's'}` : `${r.w || 0}-${r.l || 0}-${r.d || 0}`);
const rowOf = (r, tab, me) => `<button class="popp lbr${me ? ' me' : ''}" data-act="profile" data-uid="${esc(r.uid)}" data-name="${esc(r.name)}" aria-label="Number ${r.rank}, ${esc(r.name)}${me ? ' (you)' : ''}: ${tab === 'all' ? `rating ${r.elo}, ${detail(r, tab)}` : `${r.w || 0} wins, ${r.l || 0} losses, ${r.d || 0} draws, ${lbPct(r) ?? 0}% won`}. Open their profile"><b class="prk">${r.rank}</b><span class="pnm">${proTag(r.uid) ? `<span class="pnr">${esc(r.name)}${proTag(r.uid)}</span>` : esc(r.name)}<small class="ptagl">${detail(r, tab)}</small></span><b class="pr lbfig">${figure(r, tab)}</b><i class="pc" aria-hidden="true">${CHEV}</i></button>`;

// Your own line under the list: your row when you are ranked but not in the top, else why you are not on it.
function mineLine(tab, list) {
  if (!loggedIn()) return '<p class="lbme hint"><button class="link" data-act="login">Log in</button> to get on the board.</p>';
  const uid = acct.user.uid, at = list.findIndex(r => r.uid === uid);
  if (at >= 0 && at < LB_TOP) return '';
  if (at >= 0) return `<div class="lbme"><small>You</small>${rowOf(list[at], tab, true)}</div>`;
  if (!lbShown) return '<p class="lbme hint">You are hidden from the leaderboard. Change it in Settings.</p>';
  const m = lb.mine || {};
  if (tab === 'week') return '<p class="lbme hint">Play someone this week to get on the board.</p>';
  if ((m.n || 0) < LB_MIN) { const k = LB_MIN - (m.n || 0); return `<p class="lbme hint">${k === 1 ? 'Play a game' : `Play ${k} more games`} against people to appear here.</p>`; }
  if (lb.at - (m.at || 0) >= LB_IDLE_MS) return `<p class="lbme hint">Your rating is ${m.elo}. Play a game against someone to get back on the board.</p>`;
  return '';
}

export function renderLeaderboard() {
  const L = lb || { tab: 'week' }, tab = L.tab;
  const tabs = `<div class="ptabs lbtabs" role="tablist" aria-label="Which leaderboard">${TABS.map(([v, l]) => `<button class="seg${tab === v ? ' on' : ''}" role="tab" aria-selected="${tab === v}" data-act="lb-tab" data-v="${v}">${l}</button>`).join('')}</div>`;
  // This week: the week's dates over the list; All time: what counts, under it (Jared, December 2026).
  const sub = tab === 'week' ? `<p class="lbsub">Games ended ${lbWeekRange(L.at || Date.now())}</p>` : '';
  const foot = tab === 'all' ? `<p class="lbsub lbfoot">Rating · players who played in the last 30 days</p>` : '';
  const list = L[tab];
  let body, mine = '';
  if (L.error) body = `<div class="warn">${esc(L.error)}</div><button class="btn" data-act="leaderboard">Try again</button>`;
  else if (!list) body = '<p class="hint center">Loading…</p>';
  else {
    const top = list.slice(0, LB_TOP), uid = acct.user && acct.user.uid;
    body = top.length ? `<div class="popps lb">${top.map(r => rowOf(r, tab, r.uid === uid)).join('')}</div>`
      : `<p class="hint center lbnone">${tab === 'week' ? 'No games against people yet this week. Win one to top the board!' : 'Nobody has a rating yet.'}</p>`;
    mine = mineLine(tab, list);
  }
  return `<main class="scr setup acct-scr lb-scr cc calm">
    <div class="bar"><button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button>
      <div class="ttl"><b>Leaderboard</b></div></div>
    ${tabs}${sub}
    <div class="setup-box" data-keep-scroll="leaderboard-${tab}">${body}${list && !L.error ? foot : ''}</div>${mine}</main>`;
}

// The trophy on the main menu's top row (ui/screens/menu.js menuTop).
export const TROPHY = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M9 5h14v6a7 7 0 0 1-14 0z" fill="var(--o)" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 8H5c0 4 2 6 5 6M23 8h4c0 4-2 6-5 6" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/><path d="M16 18v5M11 27h10l-1-4h-8z" fill="var(--o)" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/></svg>';
export const trophyButton = () => !lbVisible() ? '' : `<button class="btn lbbtn" data-act="leaderboard" aria-label="Leaderboard">${TROPHY}</button>`;
