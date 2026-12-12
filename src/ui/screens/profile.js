// Profiles, game history and the leaderboard.
// Your own profile (tap your name; December 2026) is a hub of three buttons, top to bottom, each with a taste of what
// it opens: Game History (the 3 most recent games under it; the whole list, renderProfHist), Stats (the overall
// wins-losses-draws under it; the record by Online / vs Computer / All, the mini-games, the board and the highlights,
// renderProfStats) and Friends (the friend played most under it; friend requests, every friend and the Top opponents,
// renderProfFriends). Someone else's profile is one page, as ever.
import { hashSvg } from '../hash.js';
import { friendRequests, profileActions, chBtn } from './social.js';
import { askedMe, challengeKind, dailyPending, friendList, isBlocked, isFriend, note, requested, requests } from '../../net/social.js';
import { pickOk } from '../../net/releases.js';
import { CPU_NAME } from '../../core/match.js';
import { panel } from '../comic.js';
import { statsSections } from './statspage.js';
const SNAP_HASH = hashSvg('hash', 16);   // the history snapshot's # (a bolder stroke: it is drawn 46px across)
import { newState } from '../../core/match.js';
import { upgradeMini } from '../../core/minis.js';
import { TYPES } from '../../games/index.js';
import { acct, connectQuiet, needAccount, pendingMe } from '../../net/accounts.js';
import { fb } from '../../net/connect.js';
import { fetchOwnStats, readStats, writeStats } from '../../net/statscache.js';
import { NAV_SCREENS, RNG, commit, esc, state, withView } from '../app.js';
import { CHEV } from '../art.js';
import { renderBoard } from '../board.js';
import { RATINGS_ENABLED } from '../config.js';
import { renderMini } from '../mini.js';
import { accountRow, deleteDialog } from './account-row.js';
import { viewRec, winPct } from '../pstats.js';
import { render } from '../render.js';

let lb = null;                               // the leaderboard as last loaded: { rows, me, error }
export let prof = null;                             // the profile on show: { uid, user, hist, opps, back, prev, error }
export let hist = null;                             // a past game on the review board: { entry, view, zoom }

/* ----- the leaderboard: the top 100 by rating (players with 5+ ranked games), and your own rank ----- */
export async function openLeaderboard() {
  lb = { rows: null, me: null, error: null };
  state.screen = 'leaderboard'; commit();
  if (!(await connectQuiet())) { lb.error = 'No connection. Check your internet and try again.'; render(); return; }
  try {
    const m = fb.m, top = await m.get(m.query(m.ref(fb.db, 'leaderboard'), m.orderByChild('rating'), m.limitToLast(100)));
    const rows = [];
    top.forEach(c => { rows.push(Object.assign({ uid: c.key }, c.val())); });
    rows.sort((a, b) => b.rating - a.rating || (a.username < b.username ? -1 : 1));
    rows.forEach(r => { r.rank = 1 + rows.filter(x => x.rating > r.rating).length; });   // equal ratings share a rank
    lb.rows = rows;
    const uid = acct.user && acct.user.uid;
    if (uid && !rows.some(r => r.uid === uid)) {
      const mine = (await m.get(m.ref(fb.db, 'leaderboard/' + uid))).val();
      if (mine) {
        const above = await m.get(m.query(m.ref(fb.db, 'leaderboard'), m.orderByChild('rating'), m.startAfter(mine.rating)));
        lb.me = Object.assign({ uid, rank: above.size + 1 }, mine);
      } else lb.me = { uid, unlisted: true, games: acct.profile ? acct.profile.games : 0 };
    }
  } catch (e) { lb.error = "Couldn't load the leaderboard. Try again."; }
  render();
}

/* ----- profiles and game history ----- */
export async function openProfile(uid, back, name, sub) {
  const early = pendingMe();                                     // the last account on this phone, its sign-in still coming back
  if (!uid && early) uid = early.uid;
  if (!uid) { if (!(await needAccount('profile'))) return; uid = acct.user.uid; }
  if (prof && prof.uid === uid && prof.user && SUB_SCREENS.includes(state.screen)) { state.screen = 'profile'; render(); return; }   // back from its game history, stats or friends
  const from = state.screen === 'profile' || state.screen === 'proffriends' || (state.screen === 'hreview' && hist) ? state.screen : null;   // (a past game's final board too: Back returns to it)
  const prev = from && prof && prof.uid !== uid && prof.user ? prof : null;   // a friend's or a Top opponent's, from a profile or its Friends page: Back returns there
  const own = !!(acct.user ? uid === acct.user.uid : early && uid === early.uid);
  prof = { uid, own, user: own && early && early.uid === uid ? early.profile : null, hist: null, local: null, opps: null, oppsAll: null, cached: false, prev, prevScreen: prev ? from : null, view: prof && prof.uid === uid ? prof.view : 'online', back: back || (NAV_SCREENS.includes(state.screen) ? state.screen : state.screen === 'win' ? 'win' : 'menu'), error: null };
  if (name && !own) prof.name = String(name).slice(0, 24);       // (opened from a row that names them: the name and their buttons show at once, the record as it comes)
  const kept = own ? readStats(uid) : null;                      // the last stats kept on this device: shown at once, refreshed in place below (a "Loading…" only when there is no copy)
  if (kept) { prof.user = kept.user; prof.hist = kept.hist; prof.local = kept.local; prof.opps = kept.opps; prof.oppsAll = kept.oppsAll || kept.opps; prof.cached = true; }
  state.screen = own && SUB_SCREENS.includes(sub) ? sub : 'profile'; commit();   // (sub: one of your profile's pages, straight there: a friend request's notification opens Friends; it shows the profile until the record is in)
  if (!(await connectQuiet())) { if (!prof.cached) prof.error = 'No connection. Check your internet and try again.'; render(); return; }
  try {
    const m = fb.m;
    if (!own) {                                                   // someone else: their public profile alone (profiles/{uid}: the username, records, join date); their history and opponents are theirs
      const u = await m.get(m.ref(fb.db, 'profiles/' + uid));
      if (!prof || prof.uid !== uid) return;
      prof.user = u.val();
      if (!prof.user) prof.error = 'This player has no profile.';
      render(); return;
    }
    const d = await fetchOwnStats(uid);
    if (!prof || prof.uid !== uid) return;
    prof.user = d.user; prof.opps = d.opps; prof.oppsAll = d.oppsAll || d.opps; prof.local = d.local; prof.hist = d.hist; prof.cached = false;
    if (!prof.user) prof.error = 'This player has no profile.'; else writeStats(uid, d);
  } catch (e) { if (prof && !prof.cached) prof.error = "Couldn't load this profile. Try again."; }
  render();
}
export function profileBack() {
  if (prof && prof.prev) { const to = prof.prevScreen || 'profile'; prof = prof.prev; state.screen = to; render(); return; }   // back to the profile (or its Friends page) it was opened from
  const back = prof && prof.back;
  if (back === 'win' && state.winner) state.screen = 'win';
  else if (back === 'leaderboard' && RATINGS_ENABLED) state.screen = 'leaderboard';
  else state.screen = 'menu';
  commit();
}
// A past game on the read-only review board: the final state with everything revealed.
export function openHistory(id) {
  const e = prof && prof.hist && prof.hist.find(x => x.id === id);
  if (!e) return;
  let f;
  try { f = JSON.parse(e.final); } catch (err) { return; }
  const v = newState(RNG);
  Object.assign(v, { squares: f.squares, winner: f.winner || null, winLine: f.winLine || null, winReason: f.winReason || null, counts: f.counts || null, resigned: f.resigned || null, games: f.games || TYPES.slice(), moves: f.moves || 0, screen: 'review' });
  v.setup.names = Object.assign({ X: 'X', O: 'O' }, f.names || {});
  v.squares.forEach(sq => upgradeMini(sq.mini));
  hist = { entry: e, view: v, zoom: null, from: state.screen === 'profile' ? 'profile' : 'profhist' };   // (opened from the profile's recent games, or the whole list: Back returns there)
  state.screen = 'hreview'; render();
}
const REVIEW_LIVE = { back: 'results', backLabel: 'Results', backAria: 'Back to the results', sq: 'review-sq', mback: 'review-back' };
const REVIEW_HIST = { back: 'hist-close', backLabel: 'Games', backAria: 'Back to the game history', sq: 'hist-sq', mback: 'hist-back', foot: () => histActions() };
// A past game against a person (December 2026): under its final board, their profile, Add friend and Challenge them again.
// A game against the computer, a bot or a guest (no account): none.
export function histActions() {
  const e = hist && hist.entry, o = e && e.opponent;
  if (!o || !o.uid || e.mode === 'local' || o.name === CPU_NAME || !acct.user || o.uid === acct.user.uid) return '';
  const uid = String(o.uid), name = String(o.name || '?'), a = ` data-uid="${esc(uid)}" data-name="${esc(name)}"`;
  const btn = (act, label, cls = '', extra = '') => `<button class="btn hab${cls ? ' ' + cls : ''}" data-act="${act}"${a}${extra}>${label}</button>`;
  const out = [btn('profile', 'Profile')];
  if (!isBlocked(uid)) {
    out.push(isFriend(uid) ? '<span class="habtag">Friends ✓</span>' : requested(uid) ? '<span class="habtag">Request sent</span>' : askedMe(uid) ? btn('so-fyes', 'Accept friend') : btn('so-add', 'Add friend'));
    out.push(challengeKind === 'daily' && dailyPending(uid) ? '<span class="habtag">Challenge sent</span>' : btn('so-ch', 'Challenge', 'go', pickOk() ? '' : ' disabled'));
  }
  return `<div class="hacts" role="group" aria-label="${esc(name)}">${out.join('')}</div>${note ? `<p class="hanote" role="status">${esc(note)}</p>` : ''}`;
}
export let reviewCtx = REVIEW_LIVE;
export function renderHistory() {
  if (!hist) return renderProfile();
  const mini = state.screen === 'hreview-mini' && hist.zoom != null;      // (read before the past game takes the place of the live state)
  reviewCtx = REVIEW_HIST;
  try {
    return withView(hist.view, () => (mini ? renderMini(state.squares[hist.zoom], true) : renderBoard(true)));
  } finally { reviewCtx = REVIEW_LIVE; }
}
const fmtDate = t => { try { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
const HOW_TEXT = { line: 'three in a row', majority: 'most squares', timeout: 'timeout', clock: 'out of time', resign: 'resignation', draw: 'no line left' };
const MODE_TEXT = RATINGS_ENABLED ? { ranked: 'Ranked', casual: 'Casual', match: 'Find Match', friend: 'Unrated', local: 'vs Computer' } : { ranked: 'Find Match', casual: 'Find Match', match: 'Find Match', friend: 'Friend', local: 'vs Computer' };
export function record(u) { u = u || {}; return `${u.wins || 0}-${u.losses || 0}-${u.draws || 0}`; }   // wins-losses-draws
export function signed(d) { return (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d); }
export function renderLeaderboard() {
  const rowOf = (r, me) => `<button class="lbrow${me ? ' me' : ''}" data-act="profile" data-uid="${esc(r.uid)}" aria-label="#${r.rank} ${esc(r.username)}, rating ${r.rating}, ${record(r)}"><b class="rk">#${r.rank}</b><span class="nm">${esc(r.username)}</span><b class="rt">${r.rating}</b><small class="rc">${record(r)}</small></button>`;
  const uid = acct.user && acct.user.uid;
  let body;
  if (!lb || (!lb.rows && !lb.error)) body = '<p class="hint center">Loading…</p>';
  else if (lb.error) body = `<div class="warn">${esc(lb.error)}</div><button class="btn" data-act="leaderboard">Try again</button>`;
  else if (!lb.rows.length) body = '<p class="hint center">Nobody is listed yet: play five ranked games to be the first.</p>';
  else body = `<div class="lb">${lb.rows.map(r => rowOf(r, r.uid === uid)).join('')}</div>`;
  let mine = '';
  if (lb && lb.me) mine = lb.me.unlisted ? `<p class="lbme hint">Play ${Math.max(1, 5 - (lb.me.games || 0))} more ranked game${5 - (lb.me.games || 0) === 1 ? '' : 's'} to be listed.</p>`
    : `<div class="lbme"><small>Your rank</small>${rowOf(lb.me, true)}</div>`;
  else if (!uid) mine = '<p class="lbme hint"><button class="link" data-act="login">Log in</button> to see your own rank.</p>';
  return `<main class="scr setup acct-scr lb-scr cc calm">
    <div class="bar"><button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button>
      <div class="ttl"><b>Leaderboard</b><small>Top 100 by rating · players with 5+ ranked games</small></div></div>
    <div class="setup-box" data-keep-scroll="leaderboard">${body}</div>${mine}</main>`;
}
// The screens under your own profile (its Back returns to the hub).
export const SUB_SCREENS = ['profhist', 'profstats', 'proffriends'];
const page = (backHtml, title, sub, body, keep, after = '') => `<main class="scr setup acct-scr prof-scr cc calm">
    <div class="bar">${backHtml}<div class="ttl"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>
    <div class="setup-box" data-keep-scroll="${keep}">${body}</div>${after}</main>`;
const toHub = p => `<button class="back" data-act="profile" data-uid="${esc(p.uid || '')}" aria-label="Back to your profile">${CHEV}Profile</button>`;
// The vs Computer record: mine, or the public profile's (December 2026).
const localOf = (p, u, own) => (own ? p.local : (u.local || u.lminis ? Object.assign({}, u.local, { minis: u.lminis }) : null));
// The record: Online (Find Match and friend games together), vs Computer, or All (the tabs: your own, or a profile that
// carries a vs Computer record), the win rate, the join date.
function recordCard(p, u, loc, own) {
  const view = p.view || 'online';
  const rec = viewRec(u, loc, view);
  const games = rec.wins + rec.losses + rec.draws;
  const tabs = own || loc ? `<div class="ptabs" role="tablist" aria-label="Which games">${[['online', 'vs Human'], ['local', 'vs Computer'], ['all', 'All']].map(([v, l]) => `<button class="seg${view === v ? ' on' : ''}" role="tab" aria-selected="${view === v}" data-act="pview" data-v="${v}">${l}</button>`).join('')}</div>` : '';
  const label = { online: 'vs Human record', local: 'vs Computer record', all: 'All games' }[view];
  return `${tabs}<div class="pcard rec">${RATINGS_ENABLED ? `<div class="prt"><small>Rating</small><b>${u.rating}</b></div>` : ''}
      <div class="prec"><small>${label}</small><b>${record(rec)}</b><small>wins-losses-draws · ${games} game${games === 1 ? '' : 's'}</small></div>
      <div class="ppct"><small>Win rate</small><b>${winPct(rec)}</b></div>
      ${view === 'online' ? `<div class="pfr"><small>Find Match ${record(u)} · Friends ${record(u.friend)}</small></div>` : ''}
      <small class="pjoin">Joined ${fmtDate(u.joined)}</small></div>`;
}
// An opponent's row: their name and the record against them; it opens their profile. `lead`: the rank, or nothing.
const oppBtn = (r, lead, tag = '') => `<button class="popp" data-act="profile" data-uid="${esc(r.uid)}" data-name="${esc(r.name)}" aria-label="${esc(r.name)}${tag ? `, ${tag}` : ''}: ${r.games ? `${r.wins} won, ${r.losses} lost, ${r.draws} drawn` : 'no games yet'}. Open their profile"><b class="prk">${lead}</b><span class="pnm">${esc(r.name)}${tag ? `<small class="ptagl">${tag}</small>` : ''}</span><b class="pr">${r.games ? record(r) : '–'}</b><i class="pc" aria-hidden="true">${CHEV}</i></button>`;
// Top opponents: the three people played most online (never a bot or the computer), each with the record against them;
// three rows always, so nothing moves whatever there is to show.
function topOppBox(opps) {
  opps = opps || [];
  const row = (r, i) => (r ? oppBtn(r, i + 1) : `<div class="popp${i === 0 ? ' none' : ''}"${i ? ' aria-hidden="true"' : ''}>${i === 0 ? 'No online opponents yet' : ''}</div>`);
  return `<h3 class="hh hopp"><span>Top opponents</span><small>W-L-D</small></h3><div class="popps">${[0, 1, 2].map(i => row(opps[i], i)).join('')}</div>`;
}
// The friend played most (finished online matches, the server's tally of opponents): null with no friends, or none played yet.
export function topFriend(p) {
  return ((p && (p.oppsAll || p.opps)) || []).find(r => isFriend(r.uid)) || null;
}
// A profile. Your own: the hub (Game History, Stats, Friends, each with its taste under it, then the account row).
// Someone else's: their buttons, the public record and their stats; their game history and opponents are theirs to see
// (security review F9/F11).
export function renderProfile() {
  const p = prof || {};
  const own = acct.user ? p.uid === acct.user.uid : !!p.own;     // (own before the sign-in is back: the cached account's, openProfile)
  const backLabel = p.prev ? 'Back' : p.back === 'win' ? 'Results' : p.back === 'leaderboard' && RATINGS_ENABLED ? 'Leaderboard' : 'Menu';
  const u = p.user;
  let body = '';
  if (p.error) body = `<div class="warn">${esc(p.error)}</div>`;
  else if (!u) body = `${!own && p.name ? profileActions(p.uid, p.name) : ''}<p class="hint center">Loading…</p>`;
  else if (own) {
    const nh = p.hist ? p.hist.length : null, recent = (p.hist || []).slice(0, 3);
    const hum = viewRec(u, p.local, 'online'), games = hum.wins + hum.losses + hum.draws;   // (vs Human first: the tabs on Stats hold the rest)
    const nreq = requests().length, nfr = friendList().length, best = topFriend(p);
    body = `<section class="phsec" aria-label="Game history">${panel('prof-hist', 'Game History', { cls: 'y', k: 0, attrs: p.hist ? '' : ' disabled', aria: `Game history${nh != null ? `: ${nh} game${nh === 1 ? '' : 's'}` : ''}` })}
        ${recent.length ? `<div class="hlist phrecent">${recent.map(histRow).join('')}</div>` : `<p class="hint center phnone">${p.hist ? 'No games yet.' : 'Loading games…'}</p>`}</section>
      <section class="phsec" aria-label="Stats">${panel('prof-stats', 'Stats', { cls: 'c fr', k: 1 })}
        <div class="pcard rec phrec"><div class="prec"><small>vs Human</small><b>${record(hum)}</b><small>wins-losses-draws · ${games} game${games === 1 ? '' : 's'}</small></div>
        <div class="ppct"><small>Win rate</small><b>${winPct(hum)}</b></div></div></section>
      <section class="phsec" aria-label="Friends">${panel('prof-friends', `Friends${nreq ? `<i class="sobadge" aria-label="${nreq} friend request${nreq === 1 ? '' : 's'}">${nreq}</i>` : ''}`, { cls: 'r', k: 2 })}
        <div class="popps phfriend">${best ? oppBtn(best, '★', 'most played') : `<div class="popp none">${nfr ? 'No games with a friend yet' : 'No friends yet'}</div>`}</div></section>`;
  } else {
    const loc = localOf(p, u, false);
    body = `${profileActions(p.uid, u.username || 'Player')}${recordCard(p, u, loc, false)}${statsSections(u, loc, u.username, p.view || 'online')}<p class="hint center ppriv">Game history and opponents are private.</p>`;
  }
  return page(`<button class="back" data-act="prof-back" aria-label="Back">${CHEV}${backLabel}</button>`, own ? esc(u ? u.username : 'My Profile') : esc(u ? u.username : p.name || 'Profile'), own ? '' : 'Player profile',
    `${body}${own ? accountRow() : ''}`, 'profile', own ? deleteDialog() : '');
}
// Your stats (the profile's Stats button): the record by Online / vs Computer / All, then the stats page (ui/screens/
// statspage.js): mini-games, the board heat map, highlights.
export function renderProfStats() {
  const p = prof || {}, u = p.user;
  if (!u || p.error) return renderProfile();
  return page(toHub(p), 'Stats', esc(u.username || ''), `${recordCard(p, u, p.local, true)}${statsSections(u, p.local, 'You', p.view || 'online')}`, 'profstats');
}
// Your friends (the profile's Friends button): the friend requests waiting, every friend with the record against them
// (most played first) with a Challenge button beside each, a way to find more, and the Top opponents.
export function renderProfFriends() {
  const p = prof || {}, u = p.user;
  if (!u || p.error) return renderProfile();
  const tally = new Map((p.oppsAll || p.opps || []).map(r => [r.uid, r]));
  const fr = friendList().map(f => tally.get(f.uid) ? Object.assign({}, tally.get(f.uid), { name: f.name }) : { uid: f.uid, name: f.name, wins: 0, losses: 0, draws: 0, games: 0 })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
  const list = fr.length ? `<div class="popps pfl">${fr.map((r, i) => `<div class="pfrow">${oppBtn(r, i === 0 && r.games ? '★' : '', i === 0 && r.games ? 'most played' : '')}${chBtn(r.uid, r.name, 'Challenge')}</div>`).join('')}</div>` : '<div class="popps pfl"><div class="popp none">No friends yet</div></div>';
  return page(toHub(p), 'Friends', esc(u.username || ''), `${friendRequests()}<h3 class="hh hopp"><span>Friends</span><small>${fr.length ? `${fr.length} · W-L-D` : ''}</small></h3>${list}
      <div class="pfind"><button class="pk sopill" data-act="friend-go">Find a friend</button></div>${topOppBox(p.opps)}`, 'proffriends');
}
// A past game's final main board, small: X, O and empty squares, the profile's own squares outlined.
const SNAP = new Map();                                    // entry id -> its squares' owners (each final parsed once)
function histSnap(h) {
  let own = SNAP.get(h.id);
  if (!own) {
    try { const f = JSON.parse(h.final); own = (f.squares || []).map(q => (q && (q.owner === 'X' || q.owner === 'O') ? q.owner : '')); } catch (e) { own = []; }
    if (own.length !== 9) own = new Array(9).fill('');
    SNAP.set(h.id, own);
  }
  const me = h.side === 'X' || h.side === 'O' ? h.side : null;
  return `<span class="hsnap" aria-hidden="true">${own.map(o => `<i class="${o}${o && o === me ? ' mine' : ''}">${esc(o)}</i>`).join('')}${SNAP_HASH}</span>`;
}
// A past game's row: the final board small, the result, the opponent, how it ended and when; it opens its final board.
function histRow(h) {
  const r = h.result === 'win' ? 'Won' : h.result === 'loss' ? 'Lost' : 'Draw';
  const chg = RATINGS_ENABLED && h.ratingAfter != null ? `<small class="hchg ${h.ratingAfter >= h.ratingBefore ? 'up' : 'down'}">${h.ratingBefore} → ${h.ratingAfter} (${signed(h.ratingAfter - h.ratingBefore)})</small>` : '';
  return `<button class="hirow ${h.result}" data-act="hist-open" data-id="${esc(h.id)}" aria-label="${r} against ${esc(h.opponent && h.opponent.name)}${h.side === 'X' || h.side === 'O' ? `, you played ${h.side}` : ''}, ${HOW_TEXT[h.how] || ''}, ${fmtDate(h.date)}. Tap to see the final board">
    <span class="hin">${histSnap(h)}<span class="hres">${r}</span><span class="hvs"><span class="hname">vs ${esc(h.opponent && h.opponent.name || '?')}</span><small>${HOW_TEXT[h.how] || ''} · ${fmtDate(h.date)}</small></span><span class="hmeta">${h.side === 'X' || h.side === 'O' ? `<i class="hyou ${h.side}">You: ${h.side}</i>` : ''}<i class="badge ${h.mode}">${MODE_TEXT[h.mode] || ''}</i>${chg}</span></span></button>`;
}
// The game history of the profile on show: every online game, newest first, each opening its final board.
export function renderProfHist() {
  const p = prof || {}, u = p.user;
  let list;
  if (!p.hist) list = '<p class="hint center">Loading games…</p>';
  else if (!p.hist.length) list = '<p class="hint center">No games yet.</p>';
  else list = `<div class="hlist">${p.hist.map(histRow).join('')}</div>`;
  return `<main class="scr setup acct-scr prof-scr cc calm">
    <div class="bar">${toHub(p)}
      <div class="ttl"><b>Game history</b><small>${esc(u ? u.username : '')}</small></div></div>
    <div class="setup-box" data-keep-scroll="profhist">${list}</div></main>`;
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setHist(v) { hist = v; }
export function setProf(v) { prof = v; }
