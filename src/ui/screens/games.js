// Active Games (December 2026 rework, in place of "Your games"): every game under way on one list, by whose turn it is:
// the daily games (net/daily.js: Your turn, soonest deadline first; Their turn, the latest move first), a live online match
// (a Find Match or code room match left for the menu, or held from the last visit: net/matchmaking.js), the game against the
// computer (one at a time: net/tracking.js holdingLocal), and a Daily Random search waiting for its opponent (Cancel).
// Then the daily games finished lately, with Rematch. The main menu's Active Games is greyed out while none is under way.
import { dailyGroups, agoText, leftText, now, seeking, dailyAny, dailyDone, dailyCodes, checkDailyCodes, dailyUnseen } from '../../net/daily.js';
import { activeElsewhere, resumable, resumeBusy } from '../../net/matchmaking.js';
import { heldMatch } from '../../net/tracking.js';
import { acct, loggedIn } from '../../net/accounts.js';
import { fb } from '../../net/connect.js';
import { incoming, note, outgoing } from '../../net/social.js';
import { incomingRows } from './social.js';
import { esc, menuNote, state } from '../app.js';
import { CHEV, CPU_ICON, toon } from '../art.js';
import { render } from '../render.js';
import { myColor, pairStyle, theirColor } from '../../net/colors.js';
import { START, paint } from '../colors.js';
import { panel } from '../comic.js';
import { boardSnap } from '../../core/ai.js';

const back = (act, label, aria) => `<button class="back" data-act="${act}" aria-label="${aria || label}">${CHEV}${label}</button>`;
// A 3x3 of the board: who holds each square (the history snapshot's look, small), and a light tint where a side is
// ahead in a square still open (boardSnap's 'x'/'o').
// A row in its own match's colors, as its board will show them (ui/colors.js).
const rowColors = (me, uid) => paint(me === 'O' ? 'O' : 'X', myColor(), uid ? theirColor(uid, render) : START);
const snap = sq => `<span class="dgsnap" aria-hidden="true">${String(sq || '.........').split('').slice(0, 9).map(c => `<i class="${c === 'X' ? 'X' : c === 'O' ? 'O' : c === 'x' ? 'lX' : c === 'o' ? 'lO' : ''}"></i>`).join('')}</span>`;
const RES = { win: 'You won', loss: 'You lost', draw: 'Draw' };
const kindTag = k => k === 'daily' ? '' : `<i class="dgkind ${k}">${k === 'live' ? 'Live' : 'Computer'}</i>`;   // (every game is daily now: only Live and Computer are tagged)
export function gameRow(g, t = now()) {
  const pc = rowColors(g.side, g.opp), st = ` style="${pairStyle(pc)}"`;
  if (dailyUnseen(g)) {                                           // the other side's last move ended it: nothing of the result here (no words, no score, no final board): it is watched first
    return `<div class="dgrow mine dgend"${st}><button class="dgopen" data-act="daily-open" data-id="${esc(g.id)}" aria-label="Your daily game against ${esc(g.oppName)}: they made the last move. Watch it">
      ${snap('')}<span class="dgtx"><span class="dgnm"><i class="dgme ${g.side}" aria-hidden="true">${toon(g.side, null, pc[g.side])}</i>vs ${esc(g.oppName)}${kindTag('daily')}</span><small><b class="dgurg">They moved · game over</b></small></span><b class="dgsc dgwatch">Watch</b></button></div>`;
  }
  const sub = g.over ? `${RES[g.over.res] || 'Over'}${g.over.how === 'timeout' ? ' · missed turns' : g.over.how === 'resign' ? ' · resigned' : ''}`
    : g.turn === 'me' ? `<b class="dgurg${g.dl && g.dl - t < 2 * 3600000 ? ' low' : ''}">Your turn · ${leftText(g.dl ? g.dl - t : null)}</b>`
    : `Their turn · moved ${agoText(t, g.upd)}`;
  const warn = !g.over && g.turn === 'me' && g.miss >= 1 ? '<span class="dgwarn">1 miss: miss again and you lose</span>' : '';
  return `<div class="dgrow${g.turn === 'me' && !g.over ? ' mine' : ''}"${st}><button class="dgopen" data-act="daily-open" data-id="${esc(g.id)}" aria-label="Your daily game against ${esc(g.oppName)}">
      ${snap(g.sq)}<span class="dgtx"><span class="dgnm"><i class="dgme ${g.side}" aria-hidden="true">${toon(g.side, null, pc[g.side])}</i>vs ${esc(g.oppName)}${g.over ? '' : kindTag('daily')}</span><small>${sub}</small>${warn}</span></button>
      ${g.over && g.opp ? `<button class="pk sopill" data-act="so-rematch" data-uid="${esc(g.opp)}" data-name="${esc(g.oppName)}" aria-label="Rematch ${esc(g.oppName)}: a daily challenge">Rematch</button>` : ''}${g.over ? `<button class="dgx" data-act="daily-ack" data-id="${esc(g.id)}" aria-label="Dismiss the finished game against ${esc(g.oppName)}">×</button>` : ''}</div>`;
}

// The live online match under way (one at a time): its id and side, from the server's `active` (Find Match) or the match
// held at the page's load (a code room's too). Whose turn it is comes from its record, read once when the list is shown.
function liveGame() {
  const a = activeElsewhere() ? acct.active : null;
  if (a && a.game) return { id: a.game, me: a.side };
  if (resumable && resumable.game) return { id: resumable.game, me: resumable.me };
  return null;
}
const LIVE_EVERY_MS = 4000;
const liveInfo = {};                                              // game id -> { turn: 'me'|'them'|null, opp, sq } (read once)
function liveRead(g) {
  const was = liveInfo[g.id], t = Date.now();
  if (!fb || !fb.m || (was && t - was.at < LIVE_EVERY_MS)) return;   // (read again whenever the list is drawn, at most every few seconds: a live match moves on)
  liveInfo[g.id] = Object.assign({ turn: null, opp: '', sq: '' }, was, { at: t });
  fb.m.get(fb.m.ref(fb.db, `games/${g.id}/pub`)).then(s => {
    const p = s.val();
    if (!p) return;
    let st = null; try { st = JSON.parse(p.state || 'null'); } catch (e) { st = null; }
    const opp = g.me === 'X' ? 'O' : 'X';
    const before = JSON.stringify(liveInfo[g.id]);
    liveInfo[g.id] = { at: liveInfo[g.id].at, turn: p.status !== 'playing' ? 'over' : st && st.turn ? (st.turn === g.me ? 'me' : 'them') : null,
      opp: (p.players && p.players[opp] && p.players[opp].name) || '', uid: (p.players && p.players[opp] && !p.players[opp].bot && p.players[opp].uid) || null, sq: st && Array.isArray(st.squares) ? boardSnap(st.squares) : '' };
    if (JSON.stringify(liveInfo[g.id]) !== before) render();
  }).catch(() => {});
}
// The computer game (held: left for the menu, or from the last visit).
function cpuGame() {
  const m = heldMatch();                                          // (in the page, or parked aside while another game is open: net/tracking.js)
  if (!m || !Array.isArray(m.squares)) return null;
  const me = m.setup.human === 'O' ? 'O' : 'X';
  return { me, turn: m.turn === me ? 'me' : 'them', sq: boardSnap(m.squares) };
}
// What the main menu's Active Games counts as "N going": the games under way alone (December 2026, Jared: never a game
// still pending, a Daily Random search, a code waiting for a friend or a challenge sent and not yet accepted).
export function activeCount() {
  const g = (loggedIn() || dailyAny()) ? dailyGroups() : { mine: [], theirs: [] };   // (an account's games, or a guest's: a guest sign-in's list: net/accounts.js guestDailySync)
  return g.mine.length + g.theirs.length + (liveGame() ? 1 : 0) + (cpuGame() ? 1 : 0);
}
// The pending ones, listed on Active Games but not counted: they still open it ("1 pending" when nothing is under way).
export const activePending = () => (loggedIn() ? (seeking ? 1 : 0) + dailyCodes().length + outgoing().length : 0);
export const activeDone = () => (loggedIn() || dailyAny() ? dailyDone() : 0);    // (daily games finished and not yet seen: Recent)
export function activeWaiting() {
  const lg = liveGame(), li = lg && liveInfo[lg.id];
  return ((loggedIn() || dailyAny()) ? dailyGroups().mine.length + incoming().length + dailyDone() : 0) + (li && li.turn === 'me' ? 1 : 0);   // (and the challenges to answer: the badge, December 2026)
}
function liveRow(lg) {
  liveRead(lg);
  const li = liveInfo[lg.id] || {};
  const sub = li.turn === 'me' ? '<b class="dgurg">Your turn</b>' : li.turn === 'them' ? 'Their turn' : li.turn === 'over' ? 'Over' : 'In progress';
  const busy = resumeBusy ? ' disabled' : '', pc = rowColors(lg.me, li.uid);
  return `<div class="dgrow${li.turn === 'me' ? ' mine' : ''}" style="${pairStyle(pc)}"><button class="dgopen" data-act="live-open"${busy} aria-label="Your live match${li.opp ? ` against ${esc(li.opp)}` : ''}">
      ${snap(li.sq)}<span class="dgtx"><span class="dgnm"><i class="dgme ${lg.me}" aria-hidden="true">${toon(lg.me, null, pc[lg.me])}</i>vs ${esc(li.opp || 'your opponent')}${kindTag('live')}</span><small>${sub}</small></span></button></div>`;
}
function cpuRow(c) {
  const pc = rowColors(c.me, null);
  return `<div class="dgrow${c.turn === 'me' ? ' mine' : ''}" style="${pairStyle(pc)}"><button class="dgopen" data-act="continue" aria-label="Your game against the computer">
      ${snap(c.sq)}<span class="dgtx"><span class="dgnm"><i class="dgme ${c.me}" aria-hidden="true">${toon(c.me, null, pc[c.me])}</i>vs <i class="dgcpu">${CPU_ICON}</i>Computer${kindTag('cpu')}</span><small>${c.turn === 'me' ? '<b class="dgurg">Your turn</b>' : "Computer's turn"}</small></span></button></div>`;
}
const seekRow = () => `<div class="dgrow dgseek"><span class="dgopen ro"><span class="dgsnap spin" aria-hidden="true"></span><span class="dgtx"><span class="dgnm">Random match</span><small>Looking for an opponent</small></span></span>
    <button class="pk sopill" data-act="daily-unseek" aria-label="Stop looking for a daily opponent">Cancel</button></div>`;

// A daily code still open (net/daily.js dailyCodes): waiting for a friend, with Copy (the invite again) and Cancel.
const codeRow = (c, t) => `<div class="dgrow dgseek dgcode"><span class="dgopen ro"><span class="dgsnap spin" aria-hidden="true"></span><span class="dgtx"><span class="dgnm">Code ${esc(c.code)}${kindTag('daily')}</span><small>Waiting for a friend · ${leftText(72 * 3600000 - (t - c.at))}</small></span></span>
    <button class="pk sopill" data-act="dcode-copy" data-code="${esc(c.code)}" aria-label="Copy the invite for code ${esc(c.code)}">Copy</button><button class="pk sopill" data-act="dcode-cancel" data-code="${esc(c.code)}" aria-label="Cancel code ${esc(c.code)}">Cancel</button></div>`;

// A challenge this player sent, still waiting for the other player to accept (December 2026): under Their turn, as a search
// is, with the time it has left and Cancel (the Sent list's own `so-cancel`). Accepted, it leaves and its game takes its place.
// (Shown before the server has it, id '~…', there is nothing to cancel yet: Cancel wakes with the server's own entry.)
const sentRow = (c, t) => `<div class="dgrow dgseek dgsent"><span class="dgopen ro"><span class="dgsnap spin" aria-hidden="true"></span><span class="dgtx"><span class="dgnm">vs ${esc(c.name)}${kindTag(c.daily ? 'daily' : 'live')}</span><small>Challenge sent · waiting to accept · ${leftText(c.exp - t)}</small></span></span>
    <button class="pk sopill" data-act="so-cancel" data-id="${esc(c.id)}"${c.id[0] === '~' ? ' disabled' : ''} aria-label="Cancel your challenge to ${esc(c.name)}">Cancel</button></div>`;

// A guest with a daily game going (an invited friend, no account yet): the one line that says what an account adds, and
// the way into it. The games come along (net/accounts.js guestKeepNow).
export const guestPlaying = () => !acct.user && dailyGroups().mine.length + dailyGroups().theirs.length > 0;
export const GUEST_KEEP = 'You are playing as a guest. Create an account to keep this game on any device and get notified when it is your turn.';
export function guestKeepHtml() {
  return guestPlaying() ? `<div class="acctask guestkeep" role="region" aria-label="Create an account"><p>${GUEST_KEEP}</p><div class="askrow">${panel('guest-acct', 'Create account', { cls: 'g', k: 2 })}</div></div>` : '';
}
// The game against the computer is always the last one under way, whoever's turn it is (December 2026, Jared).
export function renderGames() {
  const g = (loggedIn() || dailyAny()) ? dailyGroups() : { mine: [], theirs: [], done: [] }, t = now();
  const lg = liveGame(), li = lg ? (liveRead(lg), liveInfo[lg.id] || {}) : null, cpu = cpuGame();
  const mine = [], theirs = [];
  if (lg) (li.turn === 'me' ? mine : theirs).push(liveRow(lg));   // (only a turn known to be mine goes under Your turn)
  mine.push(...g.mine.map(x => gameRow(x, t)));
  theirs.push(...g.theirs.map(x => gameRow(x, t)));
  if (loggedIn() && seeking) theirs.unshift(seekRow());
  const codes = loggedIn() ? dailyCodes(t) : [];
  if (codes.length) { checkDailyCodes(); theirs.unshift(...codes.map(c => codeRow(c, t))); }
  if (loggedIn()) theirs.unshift(...outgoing(t).map(c => sentRow(c, t)));
  const sec = (title, rows, empty, w) => `<h3 class="hh dghh"><span>${title}</span>${rows.length ? `<b class="dgnum${w ? ' w' : ''}" aria-label="${rows.length}">${rows.length}</b>` : ''}</h3><div class="dglist">${rows.length ? rows.join('') : `<p class="sohint">${empty}</p>`}</div>`;
  const msg = note || menuNote;
  const ch = loggedIn() ? incomingRows(t) : [];                    // (challenges to accept or decline, live and daily: here, December 2026, not on Play Human)
  return `<main class="scr setup games-scr cc calm">
    <div class="bar">${back('menu', 'Menu', 'Back to the main menu')}<div class="ttl"><b>Active Games</b></div></div>
    <div class="setup-box" data-keep-scroll="games">
      ${msg ? `<p class="sonote" role="status">${esc(msg)}</p>` : ''}
      ${guestKeepHtml()}
      ${ch.length ? `<h3 class="hh"><span>Challenges</span></h3><div class="solist dgch">${ch.join('')}</div>` : ''}
      ${sec('Your turn', mine, 'Nothing waiting on you.')}
      ${sec('Their turn', theirs, 'None.', true)}
      ${cpu ? `<h3 class="hh dghh"><span>vs Computer</span></h3><div class="dglist">${cpuRow(cpu)}</div>` : ''}
      ${g.done.length ? `<h3 class="hh dgrecent"><span>Recent</span></h3><div class="dglist">${g.done.map(x => gameRow(x, t)).join('')}</div>` : ''}
      ${loggedIn() ? `<button class="link dgall dghist" data-act="games-hist">${g.done.length ? 'See all recent games in Game History ›' : 'Finished games are in Game History ›'}</button>` : ''}
      ${!mine.length && !theirs.length && !cpu && !ch.length && !dailyAny() ? '<button class="link dgall" data-act="human-go">Play Human ›</button>' : ''}
    </div></main>`;
}
