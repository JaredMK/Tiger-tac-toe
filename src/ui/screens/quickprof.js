// The opponent's quick profile (December 2026): in an online match against a person, a tap on their character or
// name in the top bar opens a small card over the game (never leaving it: the match plays on underneath): their name,
// their total games and win rate, the games you two have played and your record against them (wins–losses, –draws when any), Add friend, Full profile and Report. It lies over the
// board (never moving it: #app > .qpcard is fixed), and a tap anywhere outside the card only closes it (ui/input.js). A computer, a bot or a guest
// with no profile: no card (the bar's side is not tappable, or the card says so).
import { acct, connectQuiet, loggedIn } from '../../net/accounts.js';
import { proTag } from '../../net/pro.js';
import { fb } from '../../net/connect.js';
import { room } from '../../net/room.js';
import { askedMe, isBlocked, isFriend, noteOn, requested, setNote } from '../../net/social.js';
import { esc, state } from '../app.js';
import { toon } from '../art.js';
import { viewRec, winPct } from '../pstats.js';

export let quick = null;                                       // { uid, name, side, user, h2h, error }
const seen = new Map();                                        // uid -> { user, h2h, at }: kept a minute, so a second look is instant
const KEEP_MS = 60000;

// The opponent this phone may look at: an online match's other seat, with an account, never a bot.
export function quickOpp(p) {
  if (!state.online || !room || !room.pub || !room.pub.players) return null;
  const me = state.online.me;
  if (!me || p === me) return null;
  const o = room.pub.players[p];
  if (!o || o.bot || !o.uid) return null;
  return { uid: String(o.uid), name: String(o.name || p), side: p };
}

export function openQuick(p) {
  const o = quickOpp(p);
  if (!o) return;
  setNote('');                                                 // (nothing left from an earlier screen)
  const kept = seen.get(o.uid);
  quick = Object.assign(o, { user: kept ? kept.user : null, h2h: kept ? kept.h2h : null, error: null, loading: !kept });
  rerender();
  if (!kept || Date.now() - kept.at > KEEP_MS) fetchQuick(o.uid);
}
export function closeQuick() { quick = null; rerender(); }
export function quickGone() { quick = null; }                  // (closed with no redraw of its own: Full profile draws the next screen)
function rerender() { import('../render.js').then(m => m.render()); }

async function fetchQuick(uid) {
  try {
    if (!(await connectQuiet())) { if (quick && quick.uid === uid && quick.loading) { quick.error = 'No connection.'; quick.loading = false; rerender(); } return; }
    const m = fb.m, me = acct.user && acct.user.uid;
    const [u, h] = await Promise.all([
      m.get(m.ref(fb.db, 'profiles/' + uid)).then(s => s.val()).catch(() => null),
      me && me !== uid ? m.get(m.ref(fb.db, `oppStats/${me}/${uid}`)).then(s => s.val()).catch(() => null) : null,
    ]);
    const h2h = h ? { wins: h.wins || 0, losses: h.losses || 0, draws: h.draws || 0 } : null;
    seen.set(uid, { user: u, h2h, at: Date.now() });
    if (!quick || quick.uid !== uid) return;
    quick.user = u; quick.h2h = h2h; quick.loading = false;
    if (!u) quick.error = 'Playing as a guest: no profile.';
    rerender();
  } catch (e) {
    if (quick && quick.uid === uid) { quick.loading = false; quick.error = "Couldn't load their profile."; rerender(); }
  }
}

// The card: drawn over the game (render.js, beside the in-game menu), a dialog of its own.
export function renderQuick() {
  const q = quick;
  if (!q) return '';
  if (!state.online || !['board', 'mini'].includes(state.screen)) { quick = null; return ''; }   // (the match left or ended to its results: gone)
  const u = q.user;
  let body;
  if (q.loading && !u) body = '<p class="qpwait">Loading…</p>';
  else if (q.error && !u) body = `<p class="qpwait">${esc(q.error)}</p>`;
  else {
    const r = viewRec(u, u.local, 'all'), n = r.wins + r.losses + r.draws;   // every game they have played: against people and the computer
    const h = q.h2h, hn = h ? h.wins + h.losses + h.draws : 0;
    const since = u.joined ? (() => { try { return new Date(u.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); } catch (e) { return ''; } })() : '';
    body = `<div class="qpstats">
        <span class="qps"><b>${n}</b><small>total games</small></span>
        <span class="qps"><b>${winPct(r)}</b><small>win rate</small></span>
        <span class="qps"><b>${hn}</b><small>games together</small></span>
      </div>
      <p class="qph2h"><small>Your record vs them</small><b>${h ? h.wins : 0}–${h ? h.losses : 0}${h && h.draws ? '–' + h.draws : ''}</b></p>${since ? `<p class="qpsince">Joined ${esc(since)}</p>` : ''}`;
  }
  const btns = [];
  if (u && loggedIn() && acct.user && acct.user.uid !== q.uid) {
    const a = ` data-uid="${esc(q.uid)}" data-name="${esc(q.name)}"`;
    if (!isBlocked(q.uid)) {
      if (isFriend(q.uid)) btns.push('<span class="qptag">Friends ✓</span>');
      else if (requested(q.uid)) btns.push('<span class="qptag">Friend request sent</span>');
      else if (askedMe(q.uid)) btns.push(`<button class="btn go" data-act="so-fyes"${a}>Accept friend</button>`);
      else btns.push(`<button class="btn go" data-act="so-add"${a}>Add friend</button>`);
    }
  }
  if (u || !q.error) btns.push(`<button class="btn" data-act="qp-full" data-uid="${esc(q.uid)}" data-name="${esc(q.name)}">Full profile</button>`);
  btns.push('<button class="btn" data-act="qp-close">Close</button>');
  // Report: a quiet link under Close, never a button as big as the rest (Jared, December 2026).
  if (u && loggedIn() && acct.user && acct.user.uid !== q.uid) btns.push(`<button class="qprep" data-act="so-report" data-uid="${esc(q.uid)}" data-name="${esc(q.name)}" data-where="game">Report player</button>`);
  return `<div class="flash pause qpcard" role="dialog" aria-label="${esc(q.name)}'s profile"><div class="card">
    <div class="qphead"><span class="qptoon ${q.side}">${toon(q.side)}</span><h2>${esc(q.name)}${proTag(q.uid)}</h2></div>
    ${body}${u && noteOn(q.uid) ? `<p class="qpnote" role="status">${esc(noteOn(q.uid))}</p>` : ''}
    <div class="row col">${btns.join('')}</div></div></div>`;
}
