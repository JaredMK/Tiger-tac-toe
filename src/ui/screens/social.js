// The Play menu and the social screens (December 2026, modeled on chess.com's one Play menu): Play (Play Computer, Play a
// Friend, Play Random = Find Match), Play a Friend (find a player by username and challenge them or add them as a friend;
// the challenges and friend requests waiting for this player; their friends; a code or link to invite with, and Same phone,
// as the second way), the challenger's waiting screen (its 5 minutes counting down, Cancel), the blocked players list
// (from Settings), the report dialog, an incoming challenge's banner over the menus, and the actions on another player's
// profile. Information flat, taps panels and pills (Comic Chaos). The state and the calls: net/social.js.
import { loggedIn, acct } from '../../net/accounts.js';
import { activeElsewhere, findVisible } from '../../net/matchmaking.js';
import {
  NOTIFY, PRIVACY, REPORT_WHY, answering, social, askedMe, blockedList, friendList, inboxCount, incoming, isBlocked, isFriend, leftText, note, now,
  challengeKind, outgoing, reportFor, requested, requests, search, sent,
} from '../../net/social.js';
import { esc, state } from '../app.js';
import { CHEV, toon } from '../art.js';
import { bubble, panel } from '../comic.js';
import { playSection } from './games.js';
import { dailyWaiting } from '../../net/daily.js';
import { pushSupported } from '../../net/push.js';

const back = (act, label, aria) => `<button class="back" data-act="${act}" aria-label="${aria || label}">${CHEV}${label}</button>`;
const pill = (act, label, attrs = '', cls = '') => `<button class="pk sopill${cls ? ' ' + cls : ''}" data-act="${act}"${attrs}>${label}</button>`;
const uidA = (uid, name) => ` data-uid="${esc(uid)}" data-name="${esc(name)}"`;

// Play: the three ways to play, one screen (the main menu's Play).
export function renderPlay() {
  const n = loggedIn() ? inboxCount() : 0;
  const elsewhere = activeElsewhere();
  const games = loggedIn() ? playSection() : '';                 // (daily games: what is waiting, at the top: ui/screens/games.js)
  return `<main class="scr setup play-scr cc calm${games ? ' hasgames' : ''}">
    <div class="bar">${back('menu', 'Menu', 'Back to the main menu')}<div class="ttl"><b>Play</b></div></div>
    <div class="online-mid"><div class="menu-card">
    ${games || `<p class="ccfr" aria-hidden="true"><span class="pal X">${toon('X')}</span><span class="pal O">${toon('O')}</span></p>`}
    ${panel('cpu-go', 'Play Computer', { tag: '1 player', cls: 'k', k: 1 })}
    ${panel('friend-go', `Play a Friend${n ? `<i class="sobadge" aria-label="${n} waiting">${n}</i>` : ''}`, { tag: 'live or daily', cls: 'r fr', k: 2 })}
    ${loggedIn() ? panel('games', `Daily games${dailyWaiting() ? `<i class="sobadge" aria-label="${dailyWaiting()} waiting">${dailyWaiting()}</i>` : ''}`, { tag: 'a day a move', cls: 'y', k: 3 }) : ''}
    ${elsewhere ? panel('find-go', 'Back to your match', { tag: 'online', cls: 'c', k: 3 }) : findVisible() ? panel('find-go', 'Play Random', { tag: 'anyone online', cls: 'c', k: 3 }) : ''}
  </div></div></main>`;
}

// A player's row: the name (opens their profile) and its buttons.
const nameBtn = (uid, name) => `<button class="sonm" data-act="profile" data-uid="${esc(uid)}" aria-label="${esc(name)}: open their profile">${esc(name)}</button>`;
const row = (uid, name, btns, sub = '', wide = false) => `<div class="sorow${wide ? ' wide' : ''}">${nameBtn(uid, name)}${sub ? `<small class="sosub">${sub}</small>` : ''}<span class="sobtns">${btns}</span></div>`;
const more = (uid, name, where, ch) => pill('so-more', '⋯', `${uidA(uid, name)} data-where="${where}"${ch ? ` data-ch="${esc(ch)}"` : ''} aria-label="More: block or report ${esc(name)}"`, 'somore');

// Play a Friend.
export function renderFriend() {
  const t = now();
  let top;
  if (!loggedIn()) {
    top = `<div class="sosec"><p class="sohint">Log in to find friends by username and challenge them.</p>${panel('so-login', 'Log in', { cls: 'y', k: 1 })}</div>`;
  } else {
    const users = search.users;
    const res = users == null ? (search.busy ? '<p class="sohint" role="status">Searching…</p>' : '')
      : search.busy ? '<p class="sohint" role="status">Searching…</p>'
      : users.length ? users.map(u => row(u.uid, u.name, `${pill('so-ch', challengeKind === 'daily' ? 'Daily' : 'Challenge', uidA(u.uid, u.name), 'go')}${isFriend(u.uid) ? '<span class="sotag">Friend</span>' : requested(u.uid) ? '<span class="sotag">Requested</span>' : askedMe(u.uid) ? pill('so-fyes', 'Accept', uidA(u.uid, u.name)) : pill('so-add', 'Add', uidA(u.uid, u.name) + ` aria-label="Add ${esc(u.name)} as a friend"`)}`)).join('')
      : `<p class="sohint">${esc(search.msg || 'No players found.')}</p>`;
    const inbox = [
      ...incoming(t).map(c => `<div class="sorow soin wide">${nameBtn(c.uid, c.name)}<small class="sosub">${c.daily ? 'daily game · ' : ''}challenges you · <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - t)}</b></small><span class="sobtns">${pill('so-yes', answering === c.id ? 'Starting…' : 'Accept', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`, 'go')}${pill('so-no', 'Decline', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`)}${more(c.uid, c.name, 'challenge', c.id)}</span></div>`),
      ...requests().map(r => row(r.uid, r.name, `${pill('so-fyes', 'Accept', uidA(r.uid, r.name), 'go')}${pill('so-fno', 'Decline', uidA(r.uid, r.name))}${more(r.uid, r.name, 'friend')}`, 'wants to be friends', true)),
      ...outgoing(t).map(c => row(c.uid, c.name, pill('so-cancel', 'Cancel', ` data-id="${esc(c.id)}"`), `${c.daily ? 'daily · ' : ''}waiting · <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - t)}</b>`)),
    ];
    const friends = friendList();
    const dly = challengeKind === 'daily';
    const kindRow = `<div class="sokind" role="radiogroup" aria-label="What a challenge starts">${[['live', 'Live', 'play now'], ['daily', 'Daily', 'a day a move']].map(([v, l, sub]) => `<button class="pk${challengeKind === v ? ' on' : ''}" role="radio" aria-checked="${challengeKind === v}" data-act="so-kind" data-v="${v}"><b>${l}</b><small>${sub}</small></button>`).join('')}</div>
      <p class="sohint sokindtx">${dly ? 'Daily: a day for each move, many games at once. They have 3 days to accept. <button class="delq sogames" data-act="games">Your games ›</button>' : 'Live: you play now. They have 5 minutes to accept.'}</p>`;
    top = `${kindRow}<div class="sosec"><label class="sosearch"><span class="sr">Find a player by username</span><input id="sosearch" type="search" value="${esc(search.q)}" maxlength="16" placeholder="Find a player by username" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"></label>
      <div class="sores" aria-live="polite">${res}</div></div>
      ${note ? `<p class="sonote" role="status">${esc(note)}</p>` : ''}
      ${inbox.length ? `<h3 class="hh"><span>Waiting for you</span></h3><div class="solist">${inbox.join('')}</div>` : ''}
      <h3 class="hh"><span>Friends</span><small>${friends.length || ''}</small></h3><div class="solist">${friends.length ? friends.map(f => row(f.uid, f.name, pill('so-ch', challengeKind === 'daily' ? 'Daily' : 'Challenge', uidA(f.uid, f.name), 'go'))).join('') : '<p class="sohint">No friends yet. Find a player above and tap Add.</p>'}</div>`;
  }
  return `<main class="scr setup friend-scr cc calm">
    <div class="bar">${back('play-go', 'Back', 'Back to Play')}<div class="ttl"><b>Play a Friend</b></div></div>
    <div class="setup-box" data-keep-scroll="friend">${top}
    <h3 class="hh soinv"><span>Or invite with a code</span></h3>
    <div class="soinvrow">${panel('host', 'Host game', { tag: 'make a room', cls: 'y', k: 4 })}${panel('join-go', 'Join game', { tag: 'code', cls: 'c fr', k: 5 })}</div>
    <button class="link wide same" data-act="same-go">Same phone</button></div></main>`;
}

// The challenger's wait: the 5 minutes counting down, Cancel; then what came of it.
export function renderChallenge() {
  const s = sent || { state: 'gone', name: '' }, nm = esc(s.name || 'them');
  const t = now();
  const say = s.state === 'sending' ? 'Sending…' : s.state === 'pending' ? `Waiting for <b>${nm}</b>…` : s.state === 'accepted' ? 'Accepted! Starting…'
    : s.state === 'declined' ? `${nm} declined.` : s.state === 'expired' ? `No answer from ${nm}.` : s.state === 'cancelled' ? 'Challenge cancelled.' : s.state === 'error' ? esc(s.msg) : 'That challenge is closed.';
  const waiting = s.state === 'sending' || s.state === 'pending';
  return `<main class="scr setup chal-scr cc calm">
    <div class="bar">${waiting ? '' : back('so-done', 'Back', 'Back to Play a Friend')}<div class="ttl"><b>Challenge</b></div></div>
    <div class="online-mid"><div class="menu-card">
    <div class="chvs" aria-hidden="true"><span class="pal X">${toon('X')}</span><b>VS</b><span class="pal O">${toon('O')}</span></div>
    <p class="chname">${nm}</p>
    ${bubble(say, '', 'chsay')}
    <p class="chclock" aria-live="off">${s.state === 'pending' ? `<b class="sotime" data-exp="${s.exp}">${leftText(s.exp - t)}</b>` : '&nbsp;'}</p>
    ${waiting ? panel('so-unsend', 'Cancel', { cls: 'w', k: 2 }) : s.state === 'accepted' ? '' : panel('so-done', 'OK', { cls: 'y', k: 2 })}
  </div></div></main>`;
}

// Challenges and blocks (Settings' Challenges row): who may challenge this player (everyone, friends, no one: prefs/{uid}/
// challenge, the server's check), and the blocked players, each with Unblock.
export function renderBlocked() {
  const list = blockedList();
  return `<main class="scr setup blocked-scr cc calm">
    <div class="bar">${back('settings', 'Settings', 'Back to Settings')}<div class="ttl"><b>Challenges</b></div></div>
    <div class="setup-box" data-keep-scroll="blocked">
    <h3 class="hh"><span>Who can challenge me</span></h3>
    <div class="sopick" role="radiogroup" aria-label="Who can challenge me">${PRIVACY.map(([v, l]) => `<button class="pk${social.privacy === v ? ' on' : ''}" role="radio" aria-checked="${social.privacy === v}" data-act="so-privacy" data-v="${v}">${l}</button>`).join('')}</div>
    ${pushSupported() ? `<h3 class="hh"><span>Daily game notifications</span></h3>
    <div class="sonotif">${NOTIFY.map(([k, l]) => { const on = social.notify[k] !== false; return `<div class="setrow"><span class="setname">${l}</span><span class="setctl"><button class="pk${on ? ' on' : ''}" data-act="so-notify" data-k="${k}" data-v="on" aria-pressed="${on}">On</button><button class="pk${on ? '' : ' on'}" data-act="so-notify" data-k="${k}" data-v="off" aria-pressed="${!on}">Off</button></span></div>`; }).join('')}</div>` : ''}
    <h3 class="hh"><span>Blocked players</span><small>${list.length || ''}</small></h3><div class="solist">${list.length ? list.map(b => `<div class="sorow"><span class="sonm ro">${esc(b.name)}</span><span class="sobtns">${pill('so-unblock', 'Unblock', uidA(b.uid, b.name))}</span></div>`).join('') : '<p class="sohint">Nobody is blocked.</p>'}</div>
    <p class="sohint">A blocked player can't challenge you, send you a friend request or find you in search.</p></div></main>`;
}

// Another player's profile: Challenge, Add or Remove friend, Block or Unblock, Report.
export function profileActions(uid, name) {
  if (!loggedIn() || !uid || (acct.user && uid === acct.user.uid)) return '';
  const a = uidA(uid, name), blk = isBlocked(uid);
  return `<div class="soprof" role="group" aria-label="${esc(name)}">${blk ? '' : pill('so-ch', challengeKind === 'daily' ? 'Daily challenge' : 'Challenge', a, 'go')}${blk ? '' : isFriend(uid) ? pill('so-unfriend', 'Remove friend', a) : requested(uid) ? '<span class="sotag">Requested</span>' : askedMe(uid) ? pill('so-fyes', 'Accept friend', a) : pill('so-add', 'Add friend', a)}${pill(blk ? 'so-unblock' : 'so-block', blk ? 'Unblock' : 'Block', a)}${pill('so-report', 'Report', a + ' data-where="profile"')}</div>${note ? `<p class="sonote" role="status">${esc(note)}</p>` : ''}`;
}

// An incoming challenge, over the menus (never over a match): the first one waiting, its clock, Accept or Decline, and
// See all (Play a Friend, where Block and Report are).
const BANNER_SCREENS = ['menu', 'play', 'settings', 'howto', 'profile', 'profhist', 'blocked', 'games', 'setup', 'lineup'];
export function renderChallengeBanner() {
  if (!loggedIn() || state.online || !BANNER_SCREENS.includes(state.screen) || (state.screen === 'setup' && state.setup.vs !== 'cpu' && state.setup.vs !== 'same')) return '';
  const all = incoming(), c = all[0];
  if (!c) return '';
  return `<div class="chban" role="alert"><span class="chbtx"><b>${esc(c.name)}</b> challenges you${c.daily ? ' to a daily game' : ''}! <b class="sotime${c.daily ? ' long' : ''}" data-exp="${c.exp}">${leftText(c.exp - now())}</b></span>
    <span class="sobtns">${pill('so-yes', answering === c.id ? 'Starting…' : 'Accept', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`, 'go')}${pill('so-no', 'Decline', ` data-id="${esc(c.id)}"${answering ? ' disabled' : ''}`)}${pill('friend-go', all.length > 1 ? `All ${all.length}` : 'More', ' aria-label="See all challenges"')}</span></div>`;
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
