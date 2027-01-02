// The Play menu and the social screens (December 2026, modeled on chess.com's one Play menu): Play (Play Computer, Play a
// Friend, Play Random = Find Match), Play a Friend (find a player by username and challenge them or add them as a friend;
// the challenges and friend requests waiting for this player; their friends; a code or link to invite with, and Same phone,
// as the second way), the challenger's waiting screen (its 5 minutes counting down, Cancel), the blocked players list
// (from Settings), the report dialog, an incoming challenge's banner over the menus, and the actions on another player's
// profile. Information flat, taps panels and pills (Comic Chaos). The state and the calls: net/social.js.
import { myGear } from '../../net/gear.js';
import { myColor, pairStyle, theirColor } from '../../net/colors.js';
import { START, paint } from '../colors.js';
import { proTag } from '../../net/pro.js';
import { loggedIn, acct } from '../../net/accounts.js';
import {
  NOTIFY, PRIVACY, REPORT_WHY, answering, social, askedMe, blockedList, friendList, incoming, isBlocked, isFriend, leftText, note, noteOn, now,
  challengeKind, dailyPending, outgoing, reportFor, requested, requests, search, sent,
} from '../../net/social.js';
import { esc, state } from '../app.js';
import { CHEV, toon } from '../art.js';
import { bubble, panel } from '../comic.js';
import { pushSupported } from '../../net/push.js';
// The test notification's answer (net/push.js pushTest), shown under its button until the screen is left.
import { joinCode } from '../../net/room.js';
import { pickOk } from '../../net/releases.js';
import { cueHtml, friendGamesRow, pickLine } from './setup.js';
import { readStats } from '../../net/statscache.js';

const back = (act, label, aria) => `<button class="back" data-act="${act}" aria-label="${aria || label}">${CHEV}${label}</button>`;
const pill = (act, label, attrs = '', cls = '') => `<button class="pk sopill${cls ? ' ' + cls : ''}" data-act="${act}"${attrs}>${label}</button>`;
// The challenge button: a daily challenge to this player already waiting (until accepted, declined or expired: net/social.js
// dailyPending) shows Sent, never a second (December 2026).
// Fewer than PICK_MIN mini-games picked: on Challenge a friend, where the Mini-games row says so, every Challenge is disabled
// (.needpick, kept in step in place: setup.js setGames). Anywhere else (your Friends page, a profile) nothing would say why, so
// it stays live and a tap opens that Mini-games list (ui/input.js so-ch; December 2026, Jared: "Why is challenge greyed out?").
// (sent: the same button, greyed and disabled, "Sent" or the caller's words: the profile's "Challenge sent", December 2026)
export const chBtn = (uid, name, label, sentLabel = 'Sent') => challengeKind === 'daily' && dailyPending(uid) ? `<button class="pk sopill sosent" disabled aria-label="Daily challenge sent to ${esc(name)}">${sentLabel}</button>` : pill('so-ch', label, uidA(uid, name) + (state.screen === 'friend' && !pickOk() ? ' disabled' : ''), 'go needpick');
const uidA = (uid, name) => ` data-uid="${esc(uid)}" data-name="${esc(name)}"`;

// A player's row: the name (opens their profile) and its buttons.
const nameBtn = (uid, name) => `<button class="sonm" data-act="profile" data-uid="${esc(uid)}" data-name="${esc(name)}" aria-label="${esc(name)}: open their profile">${esc(name)}${proTag(uid)}</button>`;
const row = (uid, name, btns, sub = '', wide = false) => `<div class="sorow${wide ? ' wide' : ''}">${nameBtn(uid, name)}${sub ? `<small class="sosub">${sub}</small>` : ''}<span class="sobtns">${btns}</span></div>`;
const more = (uid, name, where, ch) => pill('so-more', '⋯', `${uidA(uid, name)} data-where="${where}"${ch ? ` data-ch="${esc(ch)}"` : ''} aria-label="More: block or report ${esc(name)}"`, 'somore');

// Play a friend (the main menu's Friend tile; December 2026: Random opponent moved to the main menu): Challenge a
// friend, Same phone; then, set apart at the bottom, Join with a code, typed in place (Join shows once the code is
// whole: ui/input.js).
export function renderHuman() {
  const full = joinCode.length === 5;
  return `<main class="scr setup human-scr cc calm">
    <div class="bar">${back('menu', 'Menu', 'Back to the main menu')}<div class="ttl"><b>Play a friend</b></div></div>
    <div class="setup-box" data-keep-scroll="human">
    <div class="hmways">${panel('friend-go', 'Challenge a friend', { cls: 'r fr', k: 0 })}
    ${panel('same-go', 'Same phone', { cls: 'w', k: 1 })}</div>
    ${note ? `<p class="sonote" role="status">${esc(note)}</p>` : ''}
    <div class="hmjoin"><label class="hmcode"><span class="sohint">Friend sent you a code?</span><input id="jcode" class="codein" value="${esc(joinCode)}" maxlength="5" placeholder="ENTER CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="latin" aria-label="Game code"></label>
    <button class="pn y hmjoinbtn" data-act="join"${full ? '' : ' hidden'} style="--k:0"><b>Join</b></button></div>
    </div></main>`;
}

// Challenge a friend (Play Human's): find a player by username, the challenges and requests waiting, your friends.
// The challenges waiting on this player, Accept or Decline: on Active Games (December 2026; never on Play Human).
export const incomingRows = (t = now()) => incoming(t).map(c => `<div class="sorow soin wide">${nameBtn(c.uid, c.name)}<small class="sosub">${c.daily ? 'daily game · ' : ''}${c.n ? `${c.n} mini-games · ` : ''}challenges you · <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - t)}</b></small><span class="sobtns">${pill('so-yes', answering === c.id ? 'Starting…' : 'Accept', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`, 'go')}${pill('so-no', 'Decline', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`)}${more(c.uid, c.name, 'challenge', c.id)}</span></div>`);
// The friends Challenge a friend shows: every one (December 2026, Jared: only three showed), the most played first (this
// device's copy of the opponents' tally), then by name; none: no section. Past FR_ROWS the list scrolls in its own box, the
// next row half in view and "N more" over it (setup.js tplCue), so the search and the invite stay in reach.
export const FR_ROWS = 3;
export function friendsPlayed(friends) {
  const me = acct && acct.user && acct.user.uid, st = me ? readStats(me) : null;
  const games = new Map(((st && (st.oppsAll || st.opps)) || []).map(r => [r.uid, r.games || 0]));
  return friends.slice().sort((a, b) => (games.get(b.uid) || 0) - (games.get(a.uid) || 0));
}
// Challenge a friend (December 2026, Jared: the page was confusing): the games to draw from, the friends, a username
// search, then one way to invite someone new (the share sheet, else copied: net/room.js shareRoom); yellow is Challenge's alone.
export function renderFriend() {
  const t = now();
  let top;
  if (!loggedIn()) {
    top = `<div class="sosec"><p class="sohint">Log in to challenge a friend by username or share a code.</p>${panel('so-login', 'Log in', { cls: 'y', k: 1 })}</div>`;
  } else {
    const users = search.users;
    const busy = '<p class="sohint sobusy" role="status" aria-live="polite"><i class="sospin" aria-hidden="true"></i>Searching…</p>';   // (shown from the first key that starts a search: the spinner while the server answers)
    const res = users == null ? (search.busy ? busy : '')
      : search.busy ? busy
      : users.length ? users.map(u => row(u.uid, u.name, `${chBtn(u.uid, u.name, 'Challenge')}${isFriend(u.uid) ? '<span class="sotag">Friend</span>' : requested(u.uid) ? '<span class="sotag">Requested</span>' : askedMe(u.uid) ? pill('so-fyes', 'Accept', uidA(u.uid, u.name)) : pill('so-add', 'Add', uidA(u.uid, u.name) + ` aria-label="Add ${esc(u.name)} as a friend"`)}`)).join('')
      : `<p class="sohint">${esc(search.msg || 'No players found.')}</p>`;
    const sentRows = [                                              // (challenges this player sent: their own heading, never "Waiting for you")
      ...outgoing(t).map(c => row(c.uid, c.name, pill('so-cancel', 'Cancel', ` data-id="${esc(c.id)}"`), `${c.daily ? 'daily · ' : ''}waiting · <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - t)}</b>`)),
    ];
    const friends = friendList();
    const ok = pickOk();
    const fr = friendsPlayed(friends), long = fr.length > FR_ROWS;
    top = `<div class="sopick">${friendGamesRow()}<i class="pickwarn" role="status">${ok ? '' : pickLine}</i></div>
      ${fr.length ? `<div class="sosec sofr"><h3 class="mkh">Friends</h3><div class="solist frlist${long ? ' long' : ''}"${long ? ' data-keep-scroll="friends" role="group" aria-label="Friends"' : ''}>${long ? cueHtml('up', 0, 'so-frmore', 'friends') : ''}${fr.map(f => row(f.uid, f.name, chBtn(f.uid, f.name, 'Challenge'))).join('')}${long ? cueHtml('dn', fr.length - FR_ROWS, 'so-frmore', 'friends') : ''}</div></div>` : ''}
      <div class="sosec"><h3 class="mkh">Search by username</h3><label class="sosearch"><span class="sr">Search for a player by username</span><input id="sosearch" type="search" value="${esc(search.q)}" maxlength="16" placeholder="Enter their username" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"></label>
      <div class="sores" aria-live="polite">${res}</div></div>
      <div class="sosec soinv">${pill('host-share', 'Invite someone new', ok ? '' : ' disabled', 'needpick mkinv')}<p class="sohint mkc">Sends them a link and a code</p></div>
      ${note ? `<p class="sonote" role="status">${esc(note)}</p>` : ''}
      ${sentRows.length ? `<div class="sosec"><h3 class="mkh">Sent</h3><div class="solist sosentl">${sentRows.join('')}</div></div>` : ''}`;
  }
  return `<main class="scr setup friend-scr cc calm">
    <div class="bar">${back('human-go', 'Back', 'Back to Play Human')}<div class="ttl"><b>Challenge a friend</b></div></div>
    <div class="setup-box" data-keep-scroll="friend">${top}</div></main>`;
}

// The challenger's wait: the 5 minutes counting down, Cancel; then what came of it.
export function renderChallenge() {
  const s = sent || { state: 'gone', name: '' }, nm = esc(s.name || 'them');
  const t = now();
  const say = s.state === 'sending' ? 'Sending…' : s.state === 'pending' ? `Waiting for <b>${nm}</b>…` : s.state === 'accepted' ? 'Accepted! Starting…'
    : s.state === 'declined' ? `${nm} declined.` : s.state === 'expired' ? `No answer from ${nm}.` : s.state === 'cancelled' ? 'Challenge cancelled.' : s.state === 'error' ? esc(s.msg) : 'That challenge is closed.';
  const waiting = s.state === 'sending' || s.state === 'pending';
  const pc = paint('X', myColor(), s.to ? theirColor(s.to) : START);
  return `<main class="scr setup chal-scr cc calm">
    <div class="bar">${waiting ? '' : back('so-done', 'Back', 'Back to Challenge a friend')}<div class="ttl"><b>Challenge</b></div></div>
    <div class="online-mid"><div class="menu-card">
    <div class="chvs" aria-hidden="true"><span class="pal X">${toon('X', myGear(), pc.X)}</span><b>VS</b><span class="pal O">${toon('O', null, pc.O)}</span></div>
    <p class="chname">${nm}</p>
    ${bubble(say, '', 'chsay')}
    <p class="chclock" aria-live="off">${s.state === 'pending' ? `<b class="sotime" data-exp="${s.exp}">${leftText(s.exp - t)}</b>` : '&nbsp;'}</p>
    <p class="sohint chterms">${waiting ? '48 hours a move. They have 3 days to accept.' : '&nbsp;'}</p>
    ${waiting ? panel('so-unsend', 'Cancel', { cls: 'w', k: 2 }) : s.state === 'accepted' ? '' : panel('so-done', 'OK', { cls: 'y', k: 2 })}
  </div></div></main>`;
}

// Notifications (Settings' Notifications row, December 2026: their own screen, the iPhone app alone): each kind of daily
// game notification on or off (prefs/{uid}/notify).
export function renderNotify() {
  return `<main class="scr setup notify-scr cc calm">
    <div class="bar">${back('settings', 'Settings', 'Back to Settings')}<div class="ttl"><b>Notifications</b></div></div>
    <div class="setup-box" data-keep-scroll="notify">
    ${pushSupported() ? `<div class="sonotif">${NOTIFY.map(([k, l]) => { const on = social.notify[k] !== false; return `<div class="setrow"><span class="setname">${l}</span><span class="setctl"><button class="pk${on ? ' on' : ''}" data-act="so-notify" data-k="${k}" data-v="on" aria-pressed="${on}">On</button><button class="pk${on ? '' : ' on'}" data-act="so-notify" data-k="${k}" data-v="off" aria-pressed="${!on}">Off</button></span></div>`; }).join('')}</div>` : `<p class="sohint">Notifications come to the iPhone app. The website gets none.</p>`}</div></main>`;
}
// Blocked players (the foot of your profile's Friends page, December 2026: moved off Settings), each with Unblock.
export function renderBlocked() {
  const list = blockedList();
  return `<main class="scr setup blocked-scr cc calm">
    <div class="bar">${back('prof-friends', 'Friends', 'Back to Friends')}<div class="ttl"><b>Blocked players</b></div></div>
    <div class="setup-box" data-keep-scroll="blocked">
    <div class="solist">${list.length ? list.map(b => `<div class="sorow"><span class="sonm ro">${esc(b.name)}</span><span class="sobtns">${pill('so-unblock', 'Unblock', uidA(b.uid, b.name))}</span></div>`).join('') : '<p class="sohint">Nobody is blocked.</p>'}</div>
    <p class="sohint">A blocked player can't challenge you, send you a friend request or find you in search.</p></div></main>`;
}

// Friend requests (December 2026: on the account's own page, the name on the main menu, which carries their count; never on
// Challenge a friend): each with Accept, Decline and the "⋯" (Block, Report). Nothing when there are none.
export function friendRequests() {
  if (!loggedIn()) return '';
  const rs = requests();
  if (!rs.length) return '';
  const said = rs.map(r => noteOn(r.uid)).find(Boolean);         // (only a line about one of these)
  return `<h3 class="hh hreq"><span>Friend requests</span><small>${rs.length}</small></h3><div class="solist soreqs">${rs.map(r => row(r.uid, r.name, `${pill('so-fyes', 'Accept', uidA(r.uid, r.name), 'go')}${pill('so-fno', 'Decline', uidA(r.uid, r.name))}${more(r.uid, r.name, 'friend')}`, 'wants to be friends', true)).join('')}</div>${said ? `<p class="sonote" role="status">${esc(said)}</p>` : ''}`;
}
// Another player's profile: Challenge and Add friend (Remove friend, Block and Report at its foot, profileSafety).
export function profileActions(uid, name) {
  if (!loggedIn() || !uid || (acct.user && uid === acct.user.uid)) return '';
  const a = uidA(uid, name), blk = isBlocked(uid), said = noteOn(uid);
  if (blk) return said ? `<p class="sonote" role="status">${esc(said)}</p>` : '';
  return `<div class="soprof" role="group" aria-label="${esc(name)}">${blk ? '' : chBtn(uid, name, 'Challenge', 'Challenge sent')}${blk ? '' : isFriend(uid) ? '' : requested(uid) ? '<button class="pk sopill sosent" disabled>Friend request sent</button>' : askedMe(uid) ? pill('so-fyes', 'Accept friend', a) : pill('so-add', 'Add friend', a)}</div>${said ? `<p class="sonote" role="status">${esc(said)}</p>` : ''}`;
}
// Remove friend, Block or Unblock, and Report: small quiet links at the foot of another player's profile, never up by their
// name (Jared, December 2026).
export function profileSafety(uid, name) {
  if (!loggedIn() || !uid || (acct.user && uid === acct.user.uid)) return '';
  const a = uidA(uid, name), blk = isBlocked(uid), fr = !blk && isFriend(uid);
  return `<div class="soprofx" role="group" aria-label="${fr ? 'Remove, block' : 'Block'} or report ${esc(name)}">${fr ? `<button class="soqlink" data-act="so-unfriend"${a}>Remove friend</button>` : ''}<button class="soqlink" data-act="${blk ? 'so-unblock' : 'so-block'}"${a}>${blk ? 'Unblock' : 'Block'}</button><button class="soqlink" data-act="so-report"${a} data-where="profile">Report</button></div>`;
}

// An incoming challenge, over the menus (never over a match): the first one waiting, its clock, Accept or Decline, and
// See all (Play a Friend, where Block and Report are).
const BANNER_SCREENS = ['menu', 'play', 'human', 'friend', 'settings', 'howto', 'profile', 'profhist', 'profstats', 'proffriends', 'profgear', 'blocked', 'notify', 'setup', 'lineup'];   // (not on Active Games: it lists them itself, December 2026)
export function renderChallengeBanner() {
  if (!loggedIn() || state.online || !BANNER_SCREENS.includes(state.screen) || (state.screen === 'setup' && state.setup.vs !== 'cpu')) return '';
  const all = incoming(), c = all[0];
  if (!c) return '';
  return `<div class="chban" role="alert"><span class="chbtx"><b>${esc(c.name)}</b> challenges you${c.daily ? ' to a daily game' : ''}${c.n ? ` (${c.n} mini-games)` : ''}! <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - now())}</b></span>
    <span class="sobtns">${pill('so-yes', answering === c.id ? 'Starting…' : 'Accept', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`, 'go')}${pill('so-no', 'Decline', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`)}${pill('games', all.length > 1 ? `All ${all.length}` : 'More', ' aria-label="See all challenges on Active Games"')}</span></div>`;
}

// The ⋯ sheet: Block or Report this player (a challenge's or a request's row).
export let moreFor = null;
export function setMoreFor(v) { moreFor = v; }
export function renderMore() {
  if (!moreFor) return '';
  const a = uidA(moreFor.uid, moreFor.name), w = ` data-where="${moreFor.where}"${moreFor.ch ? ` data-ch="${esc(moreFor.ch)}"` : ''}`;
  return `<div class="flash pause ask somorecard" role="dialog" aria-label="${esc(moreFor.name)}"><div class="card"><h2>${esc(moreFor.name)}</h2>
    <div class="row col">${pill('so-block', 'Block', a + ' data-close="1"')}${pill('so-report', 'Report', a + w)}${pill('so-moreclose', 'Cancel')}</div></div></div>`;
}

// The report dialog: why (one of four), a short note, and Also block.
export function renderReport() {
  const r = reportFor;
  if (!r) return '';
  if (r.state === 'done') return `<div class="flash pause ask soreport" role="dialog" aria-label="Report sent"><div class="card"><h2>Thanks</h2><p>We'll look into it.${r.block ? ` ${esc(r.name)} is blocked.` : ''}</p><div class="row">${pill('so-repclose', 'OK', '', 'go')}</div></div></div>`;
  const busy = r.state === 'busy';
  return `<div class="flash pause ask soreport" role="dialog" aria-modal="true" aria-label="Report ${esc(r.name)}"><div class="card"><h2>Report ${esc(r.name)}</h2>
    <div class="sowhy" role="radiogroup" aria-label="Why">${REPORT_WHY.map(([k, l]) => `<button class="pk${r.why === k ? ' on' : ''}" role="radio" aria-checked="${r.why === k}" data-act="so-why" data-v="${k}"${busy ? ' disabled' : ''}>${l}</button>`).join('')}</div>
    <label class="sonotein"><span class="sr">What happened (optional)</span><textarea id="sorepnote" maxlength="300" rows="2" placeholder="What happened? (optional)"${busy ? ' disabled' : ''}>${esc(r.note)}</textarea></label>
    <label class="soblk"><input type="checkbox" data-act="so-repblock"${r.block ? ' checked' : ''}${busy ? ' disabled' : ''}> Also block ${esc(r.name)}</label>
    ${r.state === 'error' ? '<div class="warn" role="status">Not sent. Try again.</div>' : ''}
    <div class="row">${pill('so-repclose', 'Cancel', busy ? ' disabled' : '')}${pill('so-repsend', busy ? 'Sending…' : 'Send report', r.why && !busy ? '' : ' disabled', 'go')}</div></div></div>`;
}
