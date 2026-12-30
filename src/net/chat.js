// Typed chat between the two players of an online match (December 2026, Jared's ask), while the admin's switch
// features/textChat is on (net/releases.js textChat); off, only the reactions (net/reactions.js).
import { other } from '../core/util.js';
import { SND } from '../audio/sound.js';
import { fb } from './connect.js';
import { dropUnsent, onChatSend, queueChat, unsent } from './sendchat.js';
import { isMM } from './matchmaking.js';
import { mySide } from './room.js';
import { sideUid } from './pro.js';
import { textChat } from './releases.js';
import { reactOn, rx, showReact } from './reactions.js';
import { state } from '../ui/app.js';
import { render } from '../ui/render.js';
import { KEY } from '../ui/config.js';

/* ----- The messages are chat/{game}/{id} { s: side, m: text, t }, written by the server's chatSend alone (the words, the
 * links, the blocks and the limits are its to refuse: functions/chatRules.js). A new one from the other player shows as a
 * bubble out of their character while the panel is shut and counts on the chat button until the panel is opened: the
 * moment read is kept per game on the device, so a daily game says what came while this player was away. ----- */
export const TEXT_MAX = 140, TEXT_SHOW_MS = 8000;
const BUBBLE_MAX = 60, SEEN_MAX = 60;
export let chat = fresh(null);
let unsub = null;
function fresh(key) { return { key, list: [], get out() { return key ? unsent(key) : []; }, ready: false, unread: 0, draft: '', note: '', emojis: false }; }
// Chat in this match: online, the server's own match, against a person (never a bot).
export const chatOn = () => textChat && reactOn() && isMM() && !!sideUid(other(mySide()));

const WHY = {
  late: 'It waited too long for a connection.', word: "That has a word that isn't allowed.", link: "Links and phone numbers can't be sent.", rate: 'Too many at once. Wait a moment.',
  blocked: "This player isn't taking messages.", nobody: "This player is on a guest account, so you can only send emojis.", old: 'Their app needs an update to see messages. Emojis still work.',
  guest: 'Log in to type messages.', off: 'Chat is switched off right now.',
};
const EMOJI_ONLY = ['nobody', 'old'];      // (nothing typed can reach them: the panel gives the emojis in place of the message box)
const OFFLINE = 'Check your connection.';

function readAt(key) { try { return (JSON.parse(localStorage.getItem(KEY + '.chseen')) || {})[key] || 0; } catch (e) { return 0; } }
function noteRead() {
  const t = Math.max(0, ...chat.list.map(x => x.t || 0));
  chat.unread = 0;
  if (!chat.key || t <= readAt(chat.key)) return;
  try {
    const m = JSON.parse(localStorage.getItem(KEY + '.chseen')) || {};
    delete m[chat.key]; m[chat.key] = t;
    const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - SEEN_MAX)).forEach(k => delete m[k]);
    localStorage.setItem(KEY + '.chseen', JSON.stringify(m));
  } catch (e) { /* no storage: this visit only */ }
}
// Follows the match on screen (ui/chat.js syncChat, after every render): listens to its messages, lets go of the last one's.
export function chatFollow() {
  const key = chatOn() ? state.online.game : null;
  if (key === chat.key) return;
  if (!key && state.online && isMM() && state.online.game === chat.key && textChat) return;   // (the results, the menu over it: the same match still)
  if (unsub) unsub();
  unsub = null;
  chat = fresh(key);
  if (key && fb) unsub = fb.m.onValue(fb.m.ref(fb.db, 'chat/' + key), s => { if (chat.key === key) onChat(s.val()); }, () => {});
}
export function onChat(v) {
  const me = mySide(), had = new Set(chat.list.map(x => x.id)), first = !chat.ready;
  chat.list = Object.entries(v || {}).filter(([, x]) => x && typeof x.m === 'string').map(([id, x]) => ({ id, s: x.s, m: x.m, t: x.t || 0 })).sort((a, b) => a.t - b.t);
  for (const o of chat.out) if (chat.list.some(x => x.id === o.id)) dropUnsent(o.id);
  chat.ready = true;
  if (rx.tray) noteRead();
  const at = readAt(chat.key), news = rx.mute ? [] : chat.list.filter(x => x.s !== me && x.t > at);
  chat.unread = rx.tray ? 0 : news.length;
  const last = chat.list[chat.list.length - 1], came = last && last.s !== me && !had.has(last.id) && !rx.mute;
  if (came && !rx.tray && news.includes(last)) { showReact(last.s, short(last.m), { text: true, ms: TEXT_SHOW_MS }); SND.play('pop'); }
  else { if (came && !first) SND.play('pop'); render(); }
}
// What fits a bubble: the start of a long message, cut at a word (the whole of it is in the panel).
export function short(m) {
  if ([...m].length <= BUBBLE_MAX) return m;
  const cut = [...m].slice(0, BUBBLE_MAX - 1).join(''), at = cut.lastIndexOf(' ');
  return (at > BUBBLE_MAX / 2 ? cut.slice(0, at) : cut).trimEnd() + '…';
}
// The panel opened or shut (its open state is the reactions' tray: one button, one state).
export function chatOpen(on) { rx.tray = on; if (on) { noteRead(); chat.note = ''; } render(); }
// Ours: in the list at once, faded until the server has it, sent until it does (net/sendchat.js); refused, it stays there
// as not sent, with the reason, until it is edited or deleted.
export function chatSend(text) {
  const m = String(text || '').replace(/\s+/g, ' ').trim();
  if (!m || !chat.key || !fb) return Promise.resolve();
  chat.draft = ''; chat.note = '';
  const p = queueChat(chat.key, mySide(), m);
  SND.play('pop');
  render();
  return p;
}
export const whyNot = o => 'Not sent. ' + (WHY[o.why] || OFFLINE);
// One of ours that was not sent: deleted, or put back in the box to change (never over something being typed there).
export function chatDrop(id, edit) {
  const o = chat.out.find(x => x.id === id && x.why);
  if (!o) return;
  if (edit && chat.draft.trim()) { chat.note = 'Send or clear what you are typing first.'; render(); return; }
  dropUnsent(id);
  chat.note = '';
  if (edit) { chat.draft = o.m; chat.back = true; }
  render();
}
onChatSend(game => {
  if (chat.key !== game) return;
  if (chat.out.some(o => EMOJI_ONLY.includes(o.why))) chat.emojis = true;
  for (const o of chat.out) if (o.sent && chat.list.some(x => x.id === o.id)) dropUnsent(o.id);
  render();
});
