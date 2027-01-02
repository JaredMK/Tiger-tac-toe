// Profiles and game history (the leaderboard: ./leaderboard.js).
// Your own profile (tap your name; December 2026) is a hub of three buttons, top to bottom, each with a taste of what
// it opens: Game History (the 3 most recent games under it; the whole list, renderProfHist), Stats (the overall
// wins-losses-draws under it; the record by Online / vs Computer / All, the mini-games, the board and the highlights,
// renderProfStats) and Friends (the friend played most under it; friend requests, every friend and the Top opponents,
// renderProfFriends). Someone else's profile is one page, as ever.
import { hashSvg } from '../hash.js';
import { friendRequests, profileActions, profileSafety, chBtn } from './social.js';
import { blockedList, dailyPending, friendList, isBlocked, isFriend, noteOn, requests, setNote } from '../../net/social.js';
import { CPU_NAME } from '../../core/match.js';
import { panel } from '../comic.js';
import { statsSections } from './statspage.js';
const SNAP_HASH = hashSvg('hash', 16);   // the history snapshot's # (a bolder stroke: it is drawn 46px across)
import { newState } from '../../core/match.js';
import { upgradeMini } from '../../core/minis.js';
import { TYPES } from '../../games/index.js';
import { acct, connectQuiet, isPremium, needAccount, pendingMe } from '../../net/accounts.js';
import { fb, serverNow } from '../../net/connect.js';
import { fetchOwnStats, readStats, writeStats } from '../../net/statscache.js';
import { NAV_SCREENS, RNG, commit, esc, state, withView } from '../app.js';
import { CHEV, toon, toonFit } from '../art.js';
import { renderBoard } from '../board.js';
import { RATINGS_ENABLED, premStar } from '../config.js';
import { lbVisible, premiumVisible, salesOpen } from '../../net/releases.js';
import { gearMine, gearRefresh, playerGear } from '../../net/gear.js';
import { gameCenterOn, gcNote } from '../../net/gamecenter.js';
import { proTag } from '../../net/pro.js';
import { COLORS, COLOR_IDS, colorKey, colorOf } from '../colors.js';
import { myColor, theirColor } from '../../net/colors.js';
import { GEAR_ITEMS, GEAR_SPOTS, SPOT_NAMES, gearIds, gearSvg } from '../gear.js';
import { colorLock, lockOn } from '../gearlocks.js';
import { duoOn } from '../duo.js';
import { renderMini } from '../mini.js';
import { renderPanels } from '../render.js';
import { tok } from '../tok.js';
import { accountRow, deleteDialog } from './account-row.js';
import { viewRec, winPct } from '../pstats.js';
import { render } from '../render.js';
import { renderRatingHistory } from './rating-chart.js';

export let prof = null;                             // the profile on show: { uid, user, hist, opps, back, prev, error }
export let hist = null;                             // a past game on the review board: { entry, view, zoom }

/* ----- profiles and game history ----- */
export async function openProfile(uid, back, name, sub) {
  const early = pendingMe();                                     // the last account on this phone, its sign-in still coming back
  if (!uid && early) uid = early.uid;
  if (!uid) { if (!(await needAccount('profile'))) return; uid = acct.user.uid; }
  if (prof && prof.uid === uid && prof.user && SUB_SCREENS.includes(state.screen)) { state.screen = 'profile'; render(); return; }   // back from its game history, stats or friends
  setNote('');                                                   // (a line left from another player's page or card)
  const from = state.screen === 'profile' || state.screen === 'proffriends' || (state.screen === 'hreview' && hist) ? state.screen : null;   // (a past game's final board too: Back returns to it)
  const prev = from && prof && prof.uid !== uid && prof.user ? prof : null;   // a friend's or a Top opponent's, from a profile or its Friends page: Back returns there
  const own = !!(acct.user ? uid === acct.user.uid : early && uid === early.uid);
  prof = { uid, own, user: own && early && early.uid === uid ? early.profile : null, hist: null, local: null, opps: null, oppsAll: null, cached: false, prev, prevScreen: prev ? from : null, view: prof && prof.uid === uid ? prof.view : 'online', home: own && back === 'games' && sub === 'profhist' ? 'games' : null, back: back || (NAV_SCREENS.includes(state.screen) ? state.screen : state.screen === 'win' ? 'win' : 'menu'), error: null };
  if (back === 'match') prof.matchScreen = ['board', 'mini'].includes(state.screen) ? state.screen : 'board';   // (opened from the quick profile in a match: Back returns to the match where it was)
  if (name && !own) prof.name = String(name).slice(0, 24);       // (opened from a row that names them: the name and their buttons show at once, the record as it comes)
  const kept = own ? readStats(uid) : null;                      // the last stats kept on this device: shown at once, refreshed in place below (a "Loading…" only when there is no copy)
  if (kept) { prof.user = kept.user; prof.hist = kept.hist; prof.local = kept.local; prof.opps = kept.opps; prof.oppsAll = kept.oppsAll || kept.opps; prof.lb = kept.lb || null; prof.cached = true; }
  if (!own) gearRefresh(uid, render);
  state.screen = own && SUB_SCREENS.includes(sub) ? sub : 'profile'; commit();   // (sub: one of your profile's pages, straight there: a friend request's notification opens Friends; it shows the profile until the record is in)
  if (!(await connectQuiet())) { if (!prof.cached) prof.error = 'No connection. Check your internet and try again.'; render(); return; }
  try {
    const m = fb.m;
    if (!own) {                                                   // someone else: their public profile alone (profiles/{uid}: the username, records, join date); their history and opponents are theirs
      const me = acct.user && acct.user.uid;
      const [u, lbr, hh] = await Promise.all([m.get(m.ref(fb.db, 'profiles/' + uid)), m.get(m.ref(fb.db, 'lbAll/' + uid)).catch(() => null),
        me ? m.get(m.ref(fb.db, `oppStats/${me}/${uid}`)).catch(() => null) : null]);   // (your record against them: your own tally, yours to read)
      if (!prof || prof.uid !== uid) return;
      prof.user = u.val(); prof.lb = lbr ? lbr.val() : null;
      if (hh) { const v = hh.val() || {}; prof.h2h = { wins: v.wins || 0, losses: v.losses || 0, draws: v.draws || 0 }; }
      if (!prof.user) prof.error = 'This player has no profile.';
      render(); return;
    }
    const d = await fetchOwnStats(uid);
    if (!prof || prof.uid !== uid) return;
    prof.user = d.user; prof.opps = d.opps; prof.oppsAll = d.oppsAll || d.opps; prof.local = d.local; prof.hist = d.hist; prof.lb = d.lb || null; prof.cached = false;
    if (!prof.user) prof.error = 'This player has no profile.'; else writeStats(uid, d);
  } catch (e) { if (prof && !prof.cached) prof.error = "Couldn't load this profile. Try again."; }
  render();
}
export function profileBack() {
  if (prof && prof.prev) { const to = prof.prevScreen || 'profile'; prof = prof.prev; state.screen = to; render(); return; }   // back to the profile (or its Friends page) it was opened from
  const back = prof && prof.back;
  if (back === 'match' && state.online && !state.winner) { state.screen = prof.matchScreen || 'board'; render(); return; }
  if (back === 'win' && state.winner) state.screen = 'win';
  else if (back === 'leaderboard') state.screen = 'leaderboard';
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
const REVIEW_HIST = { back: 'hist-close', backLabel: 'Games', backAria: 'Back to the game history', sq: 'hist-sq', mback: 'hist-back', foot: () => histActions(), opp: () => histOpp() };
// A past game against a person (December 2026): their name in the title opens their profile (Add friend, Challenge there:
// histOpp), and one Rematch under the board, a daily challenge with that game's mini-games. The computer, a bot or a guest: none.
export function histOpp() {
  const e = hist && hist.entry, o = e && e.opponent;
  if (!o || !o.uid || e.mode === 'local' || o.name === CPU_NAME || !acct.user || o.uid === acct.user.uid) return null;
  return { uid: String(o.uid), name: String(o.name || '?'), side: e.side === 'X' ? 'O' : e.side === 'O' ? 'X' : null };
}
// Whose the sides of the past game on show are (net/colors.js): this player's, and the other's account where it has one.
export function pastSides() {
  const e = hist && hist.entry, side = e && (e.side === 'X' || e.side === 'O') ? e.side : null, o = histOpp();
  return { side, uid: o ? o.uid : null };
}
export function histActions() {
  const o = histOpp();
  if (!o || isBlocked(o.uid)) return '';
  const btn = dailyPending(o.uid) ? '<button class="btn hab sosent" disabled>Rematch sent</button>'
    : `<button class="btn go hab" data-act="hist-rematch" data-uid="${esc(o.uid)}" data-name="${esc(o.name)}" aria-label="Rematch: challenge ${esc(o.name)} to a new daily game">Rematch ${esc(o.name)}</button>`;
  return `<div class="hacts">${btn}</div>${noteOn(o.uid) ? `<p class="hanote" role="status">${esc(noteOn(o.uid))}</p>` : ''}`;
}
export let reviewCtx = REVIEW_LIVE;
export function renderHistory() {
  if (!hist) return renderProfile();
  const mini = state.screen === 'hreview-mini' && hist.zoom != null;      // (read before the past game takes the place of the live state)
  const duo = duoOn();
  reviewCtx = REVIEW_HIST;
  try {
    return withView(hist.view, () => (duo ? renderPanels(true, mini ? state.squares[hist.zoom] : null, hist.zoom) : mini ? renderMini(state.squares[hist.zoom], true) : renderBoard(true)));
  } finally { reviewCtx = REVIEW_LIVE; }
}
const fmtDate = t => { try { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
const HOW_TEXT = { line: 'three in a row', majority: 'most squares', timeout: 'timeout', clock: 'out of time', resign: 'resignation', draw: 'no line left' };
export function record(u) { u = u || {}; return `${u.wins || 0}-${u.losses || 0}-${u.draws || 0}`; }   // wins-losses-draws
export function signed(d) { return (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d); }
// The screens under your own profile (its Back returns to the hub).
const myLook = () => (isPremium() ? gearMine.look : null);
// Your look (premium accessories, December 2026): your X and O as they appear in your matches, a count ("Pick up to
// 2") and every piece as a card: a tap puts it on, takes it off, or swaps it with the piece worn on the same spot
// (tagged Swap); with two on, the rest wait (net/gear.js tapGear). Without premium: the picture bare and "Go premium".
export function renderProfGear() {
  const p = prof || {}, prem = isPremium(), look = myLook() || {}, dis = prem ? '' : ' disabled';
  const ghost = inner => `<svg class="pc pO gghost" viewBox="0 0 100 100" aria-hidden="true"><circle class="ol" cx="50" cy="50" r="32"/><circle class="fl" cx="50" cy="50" r="32"/>${inner}</svg>`;
  const card = id => {
    const it = GEAR_ITEMS[id], on = look[it.spot] === id, k = lockFor(id, look, p);
    const count = k && k.n !== null ? `, ${k.n} of ${k.goal}` : '';
    return `<button class="gcard${on ? ' on' : ''}${k ? ' glock' : ''}${k && gearAsk === id ? ' ask' : ''}" data-act="gear-set" data-item="${id}"${dis} role="radio" aria-checked="${on}" aria-label="${it.name}${k ? `, locked: ${k.text}${count}` : ''}">${ghost(gearSvg('O', { [it.spot]: id }))}${k ? `${LOCK}<i class="glbar" aria-hidden="true"><u style="width:${Math.round(100 * (k.n || 0) / k.goal)}%"></u></i>` : ''}</button>`;
  };
  // A tab a class (hat, glasses, neck, hands, shoes; December 2026, five pieces each: one class on show at a time, so
  // the page still fits a screen), a dot on a tab whose class is worn; under them that class's cards, None first: one
  // of the six is always the pick.
  const s = GEAR_SPOTS.includes(gearTab) ? gearTab : 'color', mc = myColor(), own = colorOf(mc);
  const tabs = `<div class="gtabs" role="tablist" aria-label="What to change"><button class="gtab${s === 'color' ? ' on' : ''}" role="tab" aria-selected="${s === 'color'}" data-act="gear-tab" data-spot="color"><b>Color</b></button>${GEAR_SPOTS.map(t => `<button class="gtab${t === s ? ' on' : ''}" role="tab" aria-selected="${t === s}" data-act="gear-tab" data-spot="${t}"${look[t] ? ` aria-label="${SPOT_NAMES[t]}, wearing ${GEAR_ITEMS[look[t]].name}"` : ''}><b>${SPOT_NAMES[t]}</b>${look[t] ? '<i class="gdot" aria-hidden="true"></i>' : ''}</button>`).join('')}</div>`;
  // The Color tab (January 2027): every color beside its shiny version, the one in use the pick.
  const colorCard = v => {
    const c = colorOf(v), on = v === mc, k = colorLock(v, mc, p), name = `${c.shiny ? 'Shiny ' : ''}${c.shiny ? COLORS[c.id].name.toLowerCase() : COLORS[c.id].name}`;
    return `<button class="gcard gcol${on ? ' on' : ''}${k ? ' glock' : ''}${k && gearAsk === v ? ' ask' : ''}" data-act="color-set" data-item="${v}"${dis} role="radio" aria-checked="${on}" aria-label="${name}${k ? `, locked: ${k.text}${k.n !== null ? `, ${k.n} of ${k.goal}` : ''}` : ''}">${toon('O', null, c)}${k ? `${LOCK}<i class="glbar" aria-hidden="true"><u style="width:${Math.round(100 * (k.n || 0) / k.goal)}%"></u></i>` : ''}</button>`;
  };
  const row = s === 'color' ? `<div class="grow gcols" role="radiogroup" aria-label="Color">${COLOR_IDS.flatMap(id => [id, colorKey(id, true)]).map(colorCard).join('')}</div>` : `<div class="grow" role="radiogroup" aria-label="${SPOT_NAMES[s]}"><button class="gcard gnone${look[s] ? '' : ' on'}" data-act="gear-set" data-spot="${s}"${dis} role="radio" aria-checked="${!look[s]}" aria-label="No ${SPOT_NAMES[s].toLowerCase()}">${ghost('<path class="gno" d="M24 76 L76 24"/>')}</button>${gearIds(s).map(card).join('')}</div>`;
  // A box under the cards (always the same height) for how the locked one tapped is unlocked; empty until then.
  const ask = !prem || !gearAsk ? null : s === 'color' ? colorLock(gearAsk, mc, p) : GEAR_ITEMS[gearAsk] && GEAR_ITEMS[gearAsk].spot === s ? lockFor(gearAsk, look, p) : null;
  const how = !prem ? '' : `<p class="glhow" role="status">${ask ? `<span>${ask.text}${ask.n === null || ask.goal === 1 ? '' : ` (${ask.n} of ${ask.goal})`}</span>` : ''}</p>`;
  return page(toHub(p), 'Your look', '',
    `<div class="gearpv gbig">${toon('X', myLook(), own)}${toon('O', myLook(), own)}</div><div class="grows">${tabs}${row}${how}</div>${prem ? '' : `<button class="btn go gearhint gearprem" data-act="prem-open">${salesOpen() ? 'Go premium' : 'About Premium'}</button>`}`, 'profgear');
}
// Which class Your look shows (kept while the page is open; a tap on a tab: ui/input.js gear-tab).
let gearTab = 'color';
const lockFor = (id, look, d) => lockOn(id, look, d, gearMine.keep);
export function setGearTab(t) { if (t !== 'color' && !GEAR_SPOTS.includes(t)) return false; gearTab = t; gearAsk = null; return true; }
// A tap on a locked piece says what unlocks it and puts nothing on (true); any other tap clears that (false).
const LOCK = '<svg class="glpad" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="3.2"/><rect x="4" y="10.5" width="16" height="11.5" rx="2" fill="currentColor"/></svg>';
let gearAsk = null;
export function colorLocked(v) { gearAsk = colorLock(v, myColor(), prof) ? v : null; return !!gearAsk; }
export function gearLocked(id) { gearAsk = id && lockFor(id, myLook(), prof) ? id : null; return !!gearAsk; }
export const SUB_SCREENS = ['profhist', 'profstats', 'proffriends', 'profgear'];
const page = (backHtml, title, sub, body, keep, after = '', side = '') => `<main class="scr setup acct-scr prof-scr cc calm">
    <div class="bar${title.includes('prof-title') ? ' pbar' : ''}">${backHtml}<div class="ttl"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${side}</div>
    <div class="setup-box" data-keep-scroll="${keep}">${body}</div>${after}</main>`;
const toHub = p => `<button class="back" data-act="profile" data-uid="${esc(p.uid || '')}" aria-label="Back to your profile">${CHEV}Profile</button>`;
// The vs Computer record: mine, or the public profile's (December 2026).
const localOf = (p, u, own) => (own ? p.local : (u.local || u.lminis ? Object.assign({}, u.local, { minis: u.lminis }) : null));
// The record: Online (Find Match and friend games together), vs Computer, or All (the tabs: your own, or a profile that
// carries a vs Computer record), the win rate, the join date.
// The score beside the record and win rate (December 2026, Jared's ask): the leaderboard's rating (Elo, vs Human), from
// lbMine/{uid} for your own, lbAll/{uid} for anyone else's. Shown from the first game (Jared, December 2026): your own
// starts at RATING_START before any rated game; LB_MIN games are only what it takes to appear on the leaderboard. Someone
// else's with no row (hidden from the boards, or never rated) reads '–'.
// Shown only once the leaderboard is (features/leaderboard, net/releases.js lbVisible): the admin's alone until then.
export const RATING_START = 1000;                      // (functions/serverRules.js SKILL_START)
export function scoreOf(lb, own) { return lb && Number.isFinite(lb.elo) ? String(lb.elo) : own ? String(RATING_START) : '–'; }
// The four numbers (December 2026, Jared's ask): games, W/L/D, win rate and, while the leaderboard is visible, the rating;
// the same on the hub's Stats card and at the top of the Stats page. `rated`: show the rating cell (vs Human and All:
// games against the computer never move it).
const cell = (v, l, c = '') => `<div class="p4s${c}"><b>${v}</b><small>${l}</small></div>`;
function fourStats(p, rec, rated) {
  const games = rec.wins + rec.losses + rec.draws, rt = rated && lbVisible();
  return `<div class="p4${rt ? '' : ' n3'}">${cell(games, games === 1 ? 'Game' : 'Games')}${cell(record(rec), 'W/L/D', ' wld')}${cell(winPct(rec), 'Win rate')}${rt ? cell(scoreOf(p.lb, !!(acct.user ? p.uid === acct.user.uid : p.own)), 'Rating', ' pelo') : ''}</div>`;
}
// The join date, by the name at the top (December 2026, Jared: out of the record's box).
const joinedLine = u => `<span class="pjoin">Joined ${fmtDate(u.joined)}</span>`;
function recordCard(p, u, loc, own) {
  // Someone else's profile (December 2026, Jared): their record against people alone, no tabs and no "vs Human" anywhere.
  const view = own ? p.view || 'online' : 'online';
  const rec = viewRec(u, loc, view);
  const tabs = own ? `<div class="ptabs" role="tablist" aria-label="Which games">${[['online', 'vs Human'], ['local', 'vs Computer'], ['all', 'All']].map(([v, l]) => `<button class="seg${view === v ? ' on' : ''}" role="tab" aria-selected="${view === v}" data-act="pview" data-v="${v}">${l}</button>`).join('')}</div>` : '';
  const label = own ? { online: 'vs Human record', local: 'vs Computer record', all: 'All games' }[view] : 'Record';
  return `${tabs}<div class="pcard rec p4c" aria-label="${label}">${fourStats(p, rec, view !== 'local')}</div>`;
}
// An opponent's row: their name and the record against them; it opens their profile. `lead`: the rank, or nothing.
const oppBtn = (r, lead, tag = '') => `<button class="popp" data-act="profile" data-uid="${esc(r.uid)}" data-name="${esc(r.name)}" aria-label="${esc(r.name)}${tag ? `, ${tag}` : ''}: ${r.games ? `${r.wins} won, ${r.losses} lost, ${r.draws} drawn` : 'no games yet'}. Open their profile"><b class="prk">${lead}</b><span class="pnm">${esc(r.name)}${proTag(r.uid)}${tag ? `<small class="ptagl">${tag}</small>` : ''}</span><b class="pr">${r.games ? record(r) : '–'}</b><i class="pc" aria-hidden="true">${CHEV}</i></button>`;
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
// Your friends by games played (December 2026, Jared's ask: the hub shows the top five): played most first, each with the
// record against them; friends not played yet after them by name.
export const TOP_FRIENDS = 5;
export function friendsByGames(p) {
  const tally = new Map(((p && (p.oppsAll || p.opps)) || []).map(r => [r.uid, r]));
  return friendList().map(f => tally.get(f.uid) ? Object.assign({}, tally.get(f.uid), { name: f.name }) : { uid: f.uid, name: f.name, wins: 0, losses: 0, draws: 0, games: 0 })
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}
export function topFriends(p, n = TOP_FRIENDS) { return friendsByGames(p).slice(0, n); }
// Your record against someone (their profile, December 2026, Jared's ask): oppStats/{me}/{them}, the server's tally of
// finished online matches, read with their profile. Shown at the top of their page.
function h2hCard(p, name) {
  if (!p.h2h) return '';
  // One line (Jared, December 2026): "You lead 4–2" or "You trail 4–2", the bigger number first; no line under it.
  const h = p.h2h, n = h.wins + h.losses + h.draws, hi = Math.max(h.wins, h.losses), lo = Math.min(h.wins, h.losses);
  const line = !n ? 'No games yet' : h.wins > h.losses ? `You lead ${hi}–${lo}` : h.losses > h.wins ? `You trail ${hi}–${lo}` : `All square ${hi}–${lo}`;
  return `<div class="pcard ph2h" aria-label="Your record against ${esc(name)}: ${h.wins} won, ${h.losses} lost, ${h.draws} drawn"><small>You vs ${esc(name)}</small><b>${line}</b></div>`;
}
// A profile. Your own: the hub (Game History, Stats, Friends, each with its taste under it, then the account row).
// Someone else's: their buttons, the public record and their stats; their game history and opponents are theirs to see
// (security review F9/F11).
export function renderProfile() {
  const p = prof || {};
  const own = acct.user ? p.uid === acct.user.uid : !!p.own;     // (own before the sign-in is back: the cached account's, openProfile)
  const backLabel = p.prev ? 'Back' : p.back === 'win' ? 'Results' : p.back === 'leaderboard' ? 'Leaderboard' : 'Menu';
  const u = p.user;
  let body = '';
  if (p.error) body = `<div class="warn">${esc(p.error)}</div>`;
  else if (!u) body = `${!own && p.name ? profileActions(p.uid, p.name) : ''}<p class="hint center">Loading…</p>`;
  else if (own) {
    const nh = p.hist ? p.hist.length : null, recent = (p.hist || []).slice(0, 3);
    const hum = viewRec(u, p.local, 'online');   // (vs Human first: the tabs on Stats hold the rest)
    const nreq = requests().length, nfr = friendList().length, tops = topFriends(p);
    // A hub button opens a page: an arrow at its right end says so (December 2026, Jared).
    const go = h => h.replace('</button>', '<i class="phgo" aria-hidden="true"><svg viewBox="0 0 14 22"><path d="M3 3 11 11 3 19"/></svg></i></button>');
    body = `<section class="phsec" aria-label="Game history">${go(panel('prof-hist', 'Game History', { cls: 'y', k: 0, attrs: p.hist ? '' : ' disabled', aria: `Game history${nh != null ? `: ${nh} game${nh === 1 ? '' : 's'}` : ''}` }))}
        ${recent.length ? `<div class="hlist phrecent">${recent.map(histRow).join('')}</div>` : `<p class="hint center phnone">${p.hist ? 'No games yet.' : 'Loading games…'}</p>`}</section>
      <section class="phsec" aria-label="Stats">${go(panel('prof-stats', 'Stats', { cls: 'c fr', k: 1 }))}
        <div class="pcard rec phrec p4c" aria-label="vs Human">${fourStats(p, hum, true)}</div></section>
      <section class="phsec" aria-label="Friends">${go(panel('prof-friends', `Friends${nreq ? `<i class="sobadge" aria-label="${nreq} friend request${nreq === 1 ? '' : 's'}">${nreq}</i>` : ''}`, { cls: 'r', k: 2 }))}
        <div class="popps phfriend">${tops.length ? tops.map((r, i) => oppBtn(r, i + 1, i === 0 && r.games ? 'most played' : '')).join('') : `<div class="popp none">${nfr ? 'No games with a friend yet' : 'No friends yet'}</div>`}</div></section>
      ${gameCenterOn() ? `<section class="phsec" aria-label="Achievements">${go(panel('gc-open', 'Achievements', { cls: 'w', k: 3, aria: 'Achievements, in Game Center' }))}
        ${gcNote ? `<p class="hint center phnone" role="status">Sign in to Game Center in your iPhone's Settings first.</p>` : ''}</section>` : ''}
      ${premiumVisible() ? `<section class="phsec" aria-label="Your look">${go(panel('prof-gear', `Your look${premStar('prembadge')}`, { cls: 'g', k: 3, aria: isPremium() ? 'Your look, premium' : 'Your look, a premium feature' }))}
        <div class="gearpv phgear">${toon('X', myLook(), colorOf(myColor()))}${toon('O', myLook(), colorOf(myColor()))}</div></section>
      <section class="phsec" aria-label="Premium features">${go(panel('perks', 'Premium features', { cls: 'k', k: 4 }))}</section>` : ''}`;     // (everything Premium gets you: ui/perks.js)
  } else {
    const loc = localOf(p, u, false);
    body = `${profileActions(p.uid, u.username || 'Player')}${h2hCard(p, u.username || 'Player')}${recordCard(p, u, loc, false)}${statsSections(u, loc, u.username, 'online')}<p class="hint center ppriv">Game history and opponents are private.</p>${profileSafety(p.uid, u.username || 'Player')}`;
  }
  const name = esc(u ? u.username : own ? 'My Profile' : p.name || 'Profile');
  const badge = proTag(own ? acct.user?.uid : p.uid);
  const heading = `<span class="prof-title" style="--n:${Math.max(6, (u ? u.username : own ? 'My Profile' : p.name || 'Profile').length)}"><span>${name}</span>${badge}</span>`;
  // Their X and O at the top right, wearing what they wear (December 2026, Jared).
  const look = p.error ? null : playerGear(own ? acct.user?.uid : p.uid, render);
  const pc = colorOf(own ? myColor() : theirColor(p.uid, render));
  const pals = p.error ? '' : `<span class="profpals" aria-hidden="true">${toonFit('X', look, pc)}${toonFit('O', look, pc)}</span>`;
  return page(`<button class="back" data-act="prof-back" aria-label="Back">${CHEV}${backLabel}</button>`, heading, !own && u ? joinedLine(u) : '',
    `${body}${own ? accountRow() : ''}`, 'profile', own ? deleteDialog() : '', pals);
}
// Your stats (the profile's Stats button): the record by Online / vs Computer / All, then the stats page (ui/screens/
// statspage.js): mini-games, the board heat map, highlights.
export async function loadRatingHistory(retry = false) {
  const p = prof;
  if (!p?.own || p.uid !== acct.user?.uid || !lbVisible() || p.ratingLoading || (!retry && p.ratingHistory !== undefined)) return;
  p.ratingLoading = true;
  try {
    if (!(await connectQuiet()) || acct.user?.uid !== p.uid) throw new Error('Rating history unavailable');
    const m = fb.m;
    p.ratingHistory = (await m.get(m.ref(fb.db, 'lbTrend/' + p.uid))).val() || {};
  } catch (e) { p.ratingHistory = null; }
  finally { p.ratingLoading = false; }
  if (prof === p && acct.user?.uid === p.uid && state.screen === 'profstats') render();
}
export function renderProfStats() {
  const p = prof || {}, u = p.user;
  if (!u || p.error) return renderProfile();
  const view = p.view || 'online';
  let rating = '';
  if (p.own && p.uid === acct.user?.uid && lbVisible() && view !== 'local') {
    loadRatingHistory();
    rating = renderRatingHistory(p.ratingHistory, p.lb, p.ratingRange || 'all', serverNow());
  }
  return page(toHub(p), 'Stats', `${esc(u.username || '')} · ${joinedLine(u)}`, `${recordCard(p, u, p.local, true)}${rating}${statsSections(u, p.local, 'You', view)}`, 'profstats');
}
// Your friends (the profile's Friends button): the friend requests waiting, every friend with the record against them
// (most played first) with a Challenge button beside each, a way to find more, and the Top opponents.
export function renderProfFriends() {
  const p = prof || {}, u = p.user;
  if (!u || p.error) return renderProfile();
  const fr = friendsByGames(p);
  const list = fr.length ? `<div class="popps pfl">${fr.map((r, i) => `<div class="pfrow">${oppBtn(r, i === 0 && r.games ? '★' : '', i === 0 && r.games ? 'most played' : '')}${chBtn(r.uid, r.name, 'Challenge')}</div>`).join('')}</div>` : '<div class="popps pfl"><div class="popp none">No friends yet</div></div>';
  return page(toHub(p), 'Friends', esc(u.username || ''), `${friendRequests()}<h3 class="hh hopp"><span>Friends</span><small>${fr.length ? `${fr.length} · W-L-D` : ''}</small></h3>${list}
      <div class="pfind"><button class="pk sopill" data-act="friend-go">Find a friend</button></div>${topOppBox(p.opps)}
      <div class="pblk"><button class="pk sopill" data-act="so-blocked" aria-label="Blocked players: ${blockedList().length}">Blocked players · ${blockedList().length || 'None'} ›</button></div>`, 'proffriends');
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
// A past game's row: the final board small, the result, the X or O they played beside the opponent's name, how it ended
// and when; it opens its final board.
function histRow(h) {
  const r = h.result === 'win' ? 'Won' : h.result === 'loss' ? 'Lost' : 'Draw';
  const chg = RATINGS_ENABLED && h.ratingAfter != null ? `<small class="hchg ${h.ratingAfter >= h.ratingBefore ? 'up' : 'down'}">${h.ratingBefore} → ${h.ratingAfter} (${signed(h.ratingAfter - h.ratingBefore)})</small>` : '';
  return `<button class="hirow ${h.result}" data-act="hist-open" data-id="${esc(h.id)}" aria-label="${r} against ${esc(h.opponent && h.opponent.name)}${h.side === 'X' || h.side === 'O' ? `, you played ${h.side}` : ''}, ${HOW_TEXT[h.how] || ''}, ${fmtDate(h.date)}. Tap to see the final board">
    <span class="hin">${histSnap(h)}<span class="hres">${r}</span><span class="hvs"><span class="hwho">${h.side === 'X' || h.side === 'O' ? tok(h.side) : ''}<span class="hname">vs ${esc(h.opponent && h.opponent.name || '?')}</span></span><small>${HOW_TEXT[h.how] || ''} · ${fmtDate(h.date)}</small></span>${chg}</span></button>`;
}
// The game history of the profile on show: every online game, newest first, each opening its final board.
export function renderProfHist() {
  const p = prof || {}, u = p.user;
  let list;
  if (!p.hist) list = '<p class="hint center">Loading games…</p>';
  else if (!p.hist.length) list = '<p class="hint center">No games yet.</p>';
  else list = `<div class="hlist">${p.hist.map(histRow).join('')}</div>`;
  return `<main class="scr setup acct-scr prof-scr cc calm">
    <div class="bar">${p.home === 'games' ? `<button class="back" data-act="games" aria-label="Back to Active Games">${CHEV}Active Games</button>` : toHub(p)}
      <div class="ttl"><b>Game history</b><small>${esc(u ? u.username : '')}</small></div></div>
    <div class="setup-box" data-keep-scroll="profhist">${list}</div></main>`;
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setHist(v) { hist = v; }
export function setProf(v) { prof = v; }
