// The turn bar: whose turn, the clock, the network state.
import { other } from '../core/util.js';
import { connected, netLost } from '../net/connect.js';
import { chatEmoji } from '../core/chat-emojis.js';
import { chat, chatOn } from '../net/chat.js';
import { chatEmojiIds, reactCooling, reactOn, rx } from '../net/reactions.js';
import { awayNote, net, presence, room } from '../net/room.js';
import { sendingSlow } from '../net/sendmove.js';
import { N, NAV_SCREENS, esc, menuOpen, state, isYou } from './app.js';
import { toon } from './art.js';
import { scTurnText } from './chaos.js';
import { attemptClock, clockText, incShow, matchLeft, fmtClock } from './clock.js';
import { animMs, fx, fxAt, fxAttr, myTurnNow, startFx } from './fx.js';
import { mySide } from './haptics.js';
import { flashLine, otherTurns } from './mini.js';
import { practiceBack } from './explainer.js';
import { quickOpp } from './screens/quickprof.js';
import { PRO_STAR, isPro, sideUid } from '../net/pro.js';
// The in-game Menu button, with a dot when it is this player's turn in another (daily) game: the menu says which.
const menuBtn = () => { const n = otherTurns().length; return `<button class="menubtn${n ? ' mndot' : ''}" data-act="pause" aria-label="Menu${n ? `: your turn in ${n === 1 ? 'another game' : n + ' other games'}` : ''}">Menu</button>`; };

// The game screen's top: a slim row with Menu and the clock in its own fixed box, then the turn bar:
// X and O with their names on each side (the player on the move bouncing gently), and whose turn it is.
export function renderHeader() {
  if (['setup', 'menu', 'online', 'play', 'human', 'friend', 'challenge', 'blocked', 'games', 'join', 'win', 'dseek'].includes(state.screen) || NAV_SCREENS.includes(state.screen)) return '';   // (the match-end screen: its one menu button is at the bottom)
  // The outcome can be in the record before the key turns or the hands pull back.
  const reveal = state.screen === 'mini' && (state.flash?.treasure || state.flash?.minusone || state.flash?.redlight);
  const won = state.winner && !state.spot && !reveal;
  const drawn = won && state.winner === 'draw';                  // a draw: nobody can make a line any more
  const t = won && !drawn ? state.winner : state.turn;
  const sc = state.sc;                                          // Super Chaos: the round and the round's clock (against the computer, or in a friend room)
  const clock = sc && sc.online ? `<span class="clock" id="clock" aria-label="Time left this round">${clockText()}</span>`   // (kept to the results screen: the bar never changes shape; against the computer a round has no clock)
    : state.timer && state.timer.limit && !state.winner ? `<span class="clock${attemptClock() ? ' att' : ''}" id="clock" aria-label="${attemptClock() ? 'Time left for this attempt' : 'Time left this turn'}">${clockText()}</span>` : '';   // (a daily game's attempt begun with Start: its own minutes, labelled, so the day is not thought lost)
  // A match clock (online): each player's time left under their name, the one on the move lit, red and pulsing in its
  // last 30 seconds (ui/clock.js tick keeps them current); the turn line's own clock box stays, empty.
  const ml = state.online && !sc ? matchLeft() : null;
  const inc = p => { const at = incShow && incShow.side === p ? fxAt('inc', incShow.key) : null; return at != null && performance.now() - at < 1400 ? `<i class="pinc"${fxAttr(at, 'rt')} aria-hidden="true">+${incShow.n}</i>` : ''; };   // the increment as it lands (clock.js incCheck): a brief "+5"
  const pclk = p => (ml ? `<b class="pclk${p === state.turn && !state.winner ? ' on' : ''}${ml[p] <= 30000 && p === state.turn && !state.winner ? ' low' : ''}" id="pclk-${p}" aria-label="${p}'s time left">${fmtClock(ml[p])}</b>${inc(p)}` : '');
  // The reaction bubble (December 2026, Jared: it covered the sender's name and took their half's greying): hung under
  // the turn line, over the top of the board, on the sender's side, its tail pointing up at them; laid over, so
  // nothing moves, and always fully lit.
  const rc = rx.card && !menuOpen ? rx.card : null;              // (not over the in-game menu)
  const rbub = `<span class="rbub${rc ? ` on rx-${rc.side}${rc.text ? ' txt' : ''}` : ''}"${rc ? fxAttr(rc.at, 'rt') : ''} aria-live="polite">${rc ? esc(rc.e) : ''}</span>`;   // straight out of the sender's character: a child of the top bar, so the greyed side never dims it
  const me = !sc ? mySide() : null;                              // whose side this phone plays: its half of the VS bar in its color, the other greyed (December 2026)
  const mt = myTurnNow();                                         // your turn come round: your character pops (ui/fx.js myTurnNow), once
  const side = p => `<div class="tside ${p}${p === t ? ' on' : ''}${mt && mt.me === p && mt.loud ? ' mypop' : ''}"><span class="tg">${mt && mt.me === p && mt.loud ? toon(p).replace('<svg ', `<svg${fxAttr(mt.at)} `) : toon(p)}</span>${quickOpp(p) ? `<b class="nm nmlink"><span class="nmt">${N(p)}</span>${isPro(sideUid(p)) ? PRO_STAR : ''}<i class="nmgo" aria-hidden="true">›</i></b>` : `<b class="nm"><span class="nmt">${N(p)}</span>${isPro(sideUid(p)) ? PRO_STAR : ''}</b>`}${pclk(p)}${quickOpp(p) ? `<button class="tsopen" data-act="qp-open" data-side="${p}" aria-label="${esc(quickOpp(p).name)}'s profile"></button>` : ''}</div>`;
  return `<header class="hdr t-${t}${me ? ` me me-${me}` : ''}${clock || ml ? ' has-clock' : ''}${ml ? ' mclock' : ''}">
    <div class="hdrrow">${practiceBack() || menuBtn()}<div class="tbar">${side('X')}${side('O')}${rbub}</div></div>
    <div class="hdrrow2"><div class="turn" aria-live="polite">${resultLine(drawn ? `<span class="who">Draw · ${state.winReason === 'both' ? 'both made a line' : 'no line left'}</span>` : won ? `<span class="g">${t}</span><span class="who">${isYou(t) ? 'You win!' : `${N(t)} wins!`}</span>` : sc ? scTurnText() : `<span class="g">${t}</span><span class="who">${isYou(t) ? 'Your move!' : `${N(t)}<i class="suf">'s move</i>`}</span>`)}</div><span class="clockbox">${clock}</span></div>
  </header>`;
}
// The reactions' button, at the bottom of the game screen in a strip kept for it (#app.rxon: the board and the
// mini-game are that much shorter, the whole match long), over everything but a dialog, never dimmed; its tray
// opens above it.
// The reactions' button's drawing (Comic Chaos: a speech bubble with three dots, in ink).
const CHAT_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 9h34v22H22l-9 8v-8H7z" fill="#fff" stroke="#161210" stroke-width="3.5" stroke-linejoin="round"/><circle cx="17" cy="20" r="2.6" fill="#161210"/><circle cx="24" cy="20" r="2.6" fill="#161210"/><circle cx="31" cy="20" r="2.6" fill="#161210"/></svg>';
export function renderReactDock() {
  if (!reactOn()) return '';
  const cool = reactCooling();
  if (chatOn()) {   // (typed chat on: the button opens the panel, ui/chat.js; "!": one of ours was not sent)
    const bad = chat.out.some(o => o.why), n = bad ? '!' : chat.unread ? Math.min(chat.unread, 9) : '';
    return `<div class="rxdock"><button class="rbtn" data-act="react-open" aria-label="Chat${chat.unread ? `, ${chat.unread} new` : ''}${bad ? ', a message was not sent' : ''}" aria-expanded="${rx.tray}">${CHAT_ICON}</button>${n ? `<b class="rxn" aria-hidden="true">${n}</b>` : ''}</div>`;
  }
  const tray = rx.tray && !menuOpen ? `<div class="rtray" role="group" aria-label="Send a reaction">${chatEmojiIds.map(i => {
    const [emoji, name] = chatEmoji(i);
    return `<button data-act="react-send" data-i="${esc(i)}" aria-label="${esc(name)}"${cool ? ' disabled' : ''}>${esc(emoji)}</button>`;
  }).join('')}</div>` : '';
  return `<div class="rxdock"><button class="rbtn${cool ? ' cool' : ''}" data-act="react-open" aria-label="Send a reaction" aria-expanded="${rx.tray}"${cool ? ' aria-disabled="true"' : ''}>${CHAT_ICON}</button>${tray}</div>`;
}

// A move's result in words, in the turn line (the reserved place on every game screen: nothing laid over the
// game): from the end of the move's animation, while the result is up; the turn text before it.
function resultLine(turn) {
  const f = state.flash, line = f && state.screen === 'mini' ? flashLine(f) : '';
  if (!line) return turn;
  const ms = animMs(f);
  return `<span class="tswap"${fxAttr(fxAt('move', f), 'm')}><span class="tu" style="--u:${ms}ms">${turn}</span><span class="tf flres" style="--f:${ms}ms" role="status">${line}</span></span>`;
}
// The connection banner during online play: nothing while all is well. It pops in when what it says
// changes (noteNet, called where the connection, the other player's presence or a note change).
function netInfo() {
  const o = state.online;
  if (!o) return null;
  if (net.status === 'error') return { cls: 'error', html: `${esc(net.msg)} <button class="btn" data-act="leave">Leave game</button>` };
  if (net.status === 'connecting') return { cls: 'connecting', html: esc(net.msg || 'Connecting…') };
  if (!connected) return netLost ? { cls: 'lost', html: 'Connection lost — reconnecting…' } : null;   // (a blip shows nothing: net/connect.js lostWatch, after NET_LOST.afterMs)
  if (o.game && sendingSlow(o.game)) return { cls: 'note', html: 'Slow connection. Still sending your move…' };
  if (awayNote) return { cls: 'note', html: esc(awayNote) };
  if (o.me && o.joined && o.mode !== 'daily' && room && room.status === 'playing' && !state.winner && presence) {   // (presence null: not read yet; a daily game: being away is the normal state, never said, December 2026)
    const them = other(o.me), p = presence[them];
    if (!p || !p.online || p.away) return { cls: 'away', html: `${N(them)} is away` };
  }
  return null;
}
export function noteNet() { const b = netInfo(), k = b ? b.cls + ':' + b.html : null; if (k && !(fx.net && fx.net.key === k)) startFx('net', k); }
export function netBar() {
  const b = netInfo();
  return b ? `<div class="netbar ${b.cls}" role="status"${fxAttr(fxAt('net', b.cls + ':' + b.html), 'rt')}>${b.html}</div>` : '';
}
// The turn bubble's tail points at the side on the move (November 2026: a tester saw it come out of the Menu button):
// at the centre of that side's character in the VS bar above, measured after each render (the Menu button's width and
// the bar's layout change with the screen and the language); the bubble's own ends hold it in, so O's tail (whose
// character sits over the clock's box) points from the bubble's right end towards it.
export function aimTail(root) {
  const hdr = root && root.querySelector('.hdr'), turn = hdr && hdr.querySelector('.turn');
  if (!turn) return;
  const side = /\bt-O\b/.test(hdr.className) ? 'O' : 'X', tg = hdr.querySelector(`.tside.${side} .tg`);
  if (!tg) { turn.style.removeProperty('--tail'); return; }
  const a = turn.getBoundingClientRect(), b = tg.getBoundingClientRect();
  if (!a.width) return;
  const k = turn.offsetWidth / a.width;                          // (mid-zoom the page is scaled: back to the bubble's own px)
  const x = Math.max(18, Math.min(turn.offsetWidth - 22, ((b.left + b.width / 2) - a.left) * k - 5));
  turn.style.setProperty('--tail', Math.round(x) + 'px');
}

