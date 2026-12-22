// Reactions between the two players of an online match.
import { other } from '../core/util.js';
import { chatEmoji, DEFAULT_CHAT_EMOJI_IDS, enabledChatEmojiIds } from '../core/chat-emojis.js';
import { SND } from '../audio/sound.js';
import { fb } from './connect.js';
import { isMM } from './matchmaking.js';
import { mySide } from './room.js';
import { state } from '../ui/app.js';
import { render } from '../ui/render.js';
import { KEY } from '../ui/config.js';

/* ----- Each side
 * writes only its own node (reacts/{room code or game id}/{side}, see database.rules.json), which the rules
 * accept only as { e: emoji ID, t: server time }, one every 2 seconds. A new one shows as a bubble straight out of
 * the sender's character for RX_SHOW_MS (about 5 s, Jared, December 2026), or until a new one replaces it; local
 * games have none. Each node keeps the latest one: opening the game shows the other player's once if this device has not seen
 * it (within RX_KEEP_MS), the moment last seen kept per game on the device (KEY + '.rxseen'), in every online game
 * (December 2026). ----- */
export let chatEmojiIds = DEFAULT_CHAT_EMOJI_IDS;
let chatEmojisUnsub = null;
function setChatEmojis(value) {
  chatEmojiIds = enabledChatEmojiIds(value);
  if (rx.tray) render();
}
export const RX_SHOW_MS = 5000;
const RX_COOL_MS = 2000, RX_KEEP_MS = 3 * 86400000, RX_SEEN_MAX = 60;
export let reactUnsub = null, rx = freshRx();
function freshRx() { return { last: null, tray: false, card: null, seen: null, ready: false, pending: false, until: 0, mute: false, hide: null, cool: null }; }
export const reactOn = () => !!state.online && !!mySide() && ['board', 'mini'].includes(state.screen);
export const reactKey = () => (isMM() ? state.online.game : state.online.code);
export const reactCooling = () => rx.pending || Date.now() < rx.until;
export function listenReacts(key) {
  stopReacts();
  reactUnsub = fb.m.onValue(fb.m.ref(fb.db, 'reacts/' + key), s => { if (state.online && (state.online.game === key || state.online.code === key)) onReacts(s.val()); }, () => {});
  chatEmojisUnsub = fb.m.onValue(fb.m.ref(fb.db, 'config/chatEmojis'), s => setChatEmojis(s.val()), () => {});
}
// The match's record has come (its mode now known): a first reading held back for it is read now.
export function reactsKnown() { if (reactUnsub && !rx.ready && rx.last) onReacts(rx.last); }
export function stopReacts() {
  if (reactUnsub) reactUnsub();
  if (chatEmojisUnsub) chatEmojisUnsub();
  chatEmojisUnsub = null;
  reactUnsub = null; clearTimeout(rx.hide); clearTimeout(rx.cool);
  rx = freshRx();                                    // (the mute lasts this match only)
}
// The moment of the other player's latest reaction this device has seen, per game (a reload never shows it twice).
function seenAt(key) { try { return (JSON.parse(localStorage.getItem(KEY + '.rxseen')) || {})[key] || 0; } catch (e) { return 0; } }
function noteSeen(key, t) {
  try {
    const m = JSON.parse(localStorage.getItem(KEY + '.rxseen')) || {};
    delete m[key]; m[key] = t;
    const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - RX_SEEN_MAX)).forEach(k => delete m[k]);
    localStorage.setItem(KEY + '.rxseen', JSON.stringify(m));
  } catch (e) { /* no storage: shown live only */ }
}
// The other player's latest emoji. Each send carries its own server time, so a new one is known from the
// last; the first reading shows one this device has not seen yet (and not older than RX_KEEP_MS) as the game
// opens, in every online game (Jared, December 2026), and never one it has seen, so a reload does not show it twice.
function onReacts(v) {
  const me = mySide();
  rx.last = v;
  if (!me || (!rx.ready && state.online.kind === 'mm' && !state.online.modeRead)) return;   // (the match's mode not read yet: reactsKnown reads it again)

  const opp = other(me), r = v && v[opp], t = r && r.t ? r.t : null;
  const first = !rx.ready, prev = rx.seen, key = reactKey();
  rx.ready = true; rx.seen = t;
  if (!t || t === prev || rx.mute) return;
  const emoji = chatEmoji(r.e);
  if (!emoji) return;
  if (first && !(t > seenAt(key) && Date.now() - t < RX_KEEP_MS)) { noteSeen(key, t); return; }
  noteSeen(key, t);
  showReact(opp, emoji[0]);
  SND.play('pop');
}
// One bubble at a time: a new reaction replaces the one on show. It shows for RX_SHOW_MS as it is sent, and on
// the other phone as it arrives or, sent while that player was away, as they open the game (Jared, December 2026).
export function showReact(side, emoji, o = {}) {              // (o.text: a typed message's bubble, up for o.ms: net/chat.js)
  clearTimeout(rx.hide);
  const card = rx.card = { side, e: emoji, at: performance.now(), text: !!o.text }, mine = rx;
  mine.hide = setTimeout(() => { if (mine.card === card) { mine.card = null; if (rx === mine && state.online) render(); } }, o.ms || RX_SHOW_MS);
  render();
}
// Our own: shown at once (the pop is ours to play), then written. The button stays greyed until the write is
// in and the cooldown is over, so the rules never see two inside the two seconds.
export function sendReact(i) {
  const me = mySide(), key = reactKey(), mine = rx;
  if (!reactOn() || !chatEmojiIds.includes(i) || reactCooling()) return;
  const emoji = chatEmoji(i);
  if (!emoji) return;
  mine.tray = false; mine.pending = true;
  showReact(me, emoji[0]);
  SND.play('pop');
  fb.m.set(fb.m.ref(fb.db, `reacts/${key}/${me}`), { e: i, t: fb.m.serverTimestamp() }).then(
    () => { mine.until = Date.now() + RX_COOL_MS; },
    () => { if (mine.card && mine.card.side === me) { mine.card = null; clearTimeout(mine.hide); } mine.until = 0; }   // refused or lost: not shown as sent
  ).finally(() => {
    mine.pending = false;
    if (rx !== mine) return;                          // the match changed meanwhile
    clearTimeout(mine.cool);
    mine.cool = setTimeout(() => { if (state.online) render(); }, Math.max(0, mine.until - Date.now()) + 30);
    render();
  });
}
