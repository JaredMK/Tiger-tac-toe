// The online screens: Play a Friend, Join.
import { NAME_MAX, playerName } from '../../core/match.js';
import { other } from '../../core/util.js';
import { acct, loggedIn } from '../../net/accounts.js';
import { joinCode, joinName, leaveLoses, net, online, presence, room } from '../../net/room.js';
import { esc, state } from '../app.js';
import { CHEV } from '../art.js';
import { joinAsk, newAsk } from '../input.js';

/* ----- online screens ----- */
export function renderJoin() {
  const o = online(), seated = !!(o && o.me && o.joined);
  const hostSide = o && o.me ? other(o.me) : null;
  const hostName = seated && room && room.players && room.players[hostSide] ? room.players[hostSide].name : null;
  const hp = seated && presence ? presence[hostSide] : null, hostAway = seated && room && !!presence && room.kind !== 'daily' && !(hp && hp.online && !hp.away);   // (presence null: not read yet; once read it holds this phone's own seat at least)   // (a live code: it starts only while the host is there)
  const status = net.status === 'error' ? `<div class="warn">${esc(net.msg)}</div>`
    : seated && room && hostAway ? `<div class="status"><b>${esc(hostName || 'The host')}</b> isn't here right now. The match starts when they are back.</div>`
    : seated && room ? `<div class="status ok">Joined <b>${esc(hostName || 'the host')}</b>'s game · starting…</div>`
    : o && net.status === 'connecting' ? `<div class="status">${esc(net.msg)}</div>`
    : o ? '<div class="status">Connected · waiting for the host…</div>' : '';
  const form = o ? '' : `${loggedIn() ? `<div class="field"><span>You play as</span><div class="namebox">${esc(acct.profile.username)}</div></div>` : `<label class="field"><span>Your name</span><input id="jname" value="${esc(joinName)}" maxlength="${NAME_MAX}" placeholder="Your name" autocomplete="off" autocapitalize="words"></label>`}
    <label class="field"><span>Room code</span><input id="jcode" class="codein" value="${esc(joinCode)}" maxlength="5" placeholder="ABCDE" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="latin"></label>`;
  return `<main class="scr setup cc calm join-scr">
    <div class="bar"><button class="back" data-act="lobby-back" aria-label="${o ? 'Leave the room and go back' : 'Back to Play Human'}">${CHEV}Back</button>
      <div class="ttl"><b>Join with a code</b><small>${o ? `Room ${esc(o.code)}` : ''}</small></div></div>
    <div class="setup-box" data-keep-scroll="setup">${form}${status}${o && net.status === 'error' ? '<button class="primary" data-act="rejoin">Try again</button>' : ''}</div>
    ${o ? '' : `<div class="setup-foot"><button class="primary" data-act="join">Join</button></div>`}</main>`;
}
export function renderJoinAsk() {
  if (!joinAsk) return '';
  const me = state.online ? state.online.me : state.setup.human === 'O' ? 'O' : 'X';
  const opp = me ? esc(playerName(state, other(me))) : 'someone';
  return `<div class="flash pause ask" role="dialog" aria-label="Join another game?"><div class="card"><h2>Join another game?</h2>
    <p>You're in a match with <b>${opp}</b>. Leave it and join this one?${leaveLoses() ? ' <b>Leaving counts as a loss.</b>' : ''}</p>
    <div class="row"><button class="btn" data-act="ask-stay">Stay</button><button class="btn go" data-act="ask-leave">Leave &amp; Join</button></div></div></div>`;
}
// "Start a new game?" (ui/input.js guardNew): a saved local match is lost by starting another. Keep playing, the default and
// the big button, goes back into it; Start new gives it up; the × (or a tap outside the card, or Escape) only closes the
// question, the saved match still held and the screen under it as it was. A flat ink-framed card like the other dialogs.
export function renderNewAsk() {
  if (!newAsk) return '';
  return `<div class="flash pause ask newask" role="dialog" aria-modal="true" aria-label="Game in progress"><div class="card"><button class="askx" data-act="new-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button><h2>Game in progress</h2>
    <p>You have a game against the computer going. Continue it, or start a new game? (A new game ends that one.)</p>
    <div class="row"><button class="btn go" data-act="new-keep" autofocus>Continue</button><button class="btn" data-act="new-start">New game</button></div></div></div>`;
}

