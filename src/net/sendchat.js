// The chat messages this phone has not got onto the server yet (December 2026, Jared: "it's missing a message I sent").
// One is shown the moment it is typed, so it is kept here (and on the device) until the server has it: sent again after a
// lost request or answer, from another screen or match too, and after a closed app the next time the game opens, in the
// order typed. The same message is never written twice: it carries its own id (functions/chatRules.js withMessage). One
// the server refuses stays in its match's list as not sent, with why, until the player edits or deletes it.
import { KEY } from '../ui/config.js';
import { call, connected, fb } from './connect.js';

export const CHAT_SEND = {
  tryMs: 10000,                                                    // one request's wait for its answer before another goes
  again: [400, 1000, 2000, 5000, 10000],                           // the pause before each next one (the last repeats)
  giveUpMs: 90000,                                                 // with the line up and the server still failing: this long, then "not sent"
  keepMs: 24 * 60 * 60 * 1000,                                     // one kept from another visit is sent within this, else shown as not sent
  forgetMs: 14 * 24 * 60 * 60 * 1000, max: 40,                     // and how long, and how many, are kept at all
};
const STORE = KEY + '.chout';
const FINAL = /(unauthenticated|permission-denied|invalid-argument|failed-precondition|not-found|unimplemented|out-of-range)$/;   // (as net/sendmove.js: another try cannot change these)
let all = load(), changed = () => {};
const busy = new Map();                                            // game → { wake }: its messages going out now, one at a time
export function onChatSend(f) { changed = f; }                     // (net/chat.js: the list drawn again)

// A message: { id, g: game, u: account, s: side, m: text, at, why: the refusal's code or absent, sent: the server has it }.
function load() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v.filter(o => o && o.id && o.g && typeof o.m === 'string' && Date.now() - o.at < CHAT_SEND.forgetMs) : []; }
  catch (e) { return []; }
}
function save() {
  try { const v = all.filter(o => !o.sent).slice(-CHAT_SEND.max); if (v.length) localStorage.setItem(STORE, JSON.stringify(v)); else localStorage.removeItem(STORE); } catch (e) { /* no storage: this visit only */ }
}
const mine = o => !!fb && o.u === fb.uid;
export const unsent = game => all.filter(o => o.g === game && mine(o));
export function dropUnsent(id) { const n = all.length; all = all.filter(o => o.id !== id); if (all.length !== n) save(); }

export function queueChat(game, side, text) {
  const o = { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12).padEnd(10, '0'), g: game, u: fb.uid, s: side, m: text, at: Date.now() };
  all.push(o); save();
  return run(game);
}
const timeLimit = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('no answer'), { code: 'timeout' })), CHAT_SEND.tryMs); })]).finally(() => clearTimeout(t)); };

// Sends a game's messages one after another until none waits.
function run(game) {
  if (busy.has(game)) return busy.get(game).done;
  const b = { wake: null };
  busy.set(game, b);
  b.done = (async () => {
    for (let o; (o = unsent(game).find(x => !x.why && !x.sent));) { await deliver(o, b); save(); changed(game); }
  })().finally(() => { busy.delete(game); });
  return b.done;
}
async function deliver(o, b) {
  if (Date.now() - o.at > CHAT_SEND.keepMs) { o.why = 'late'; return; }
  const from = Date.now();
  for (let n = 0; mine(o) && all.includes(o); n++) {
    try {
      const a = await timeLimit(call('chatSend', { game: o.g, text: o.m, id: o.id }));
      if (a && a.ok) { o.id = a.id; o.m = a.m; o.sent = true; }
      else if (a && a.reason === 'empty') dropUnsent(o.id);            // (nothing in it to show)
      else o.why = (a && a.reason) || 'fail';
      return;
    } catch (e) {
      if (FINAL.test(String((e && e.code) || '')) || (connected && n >= CHAT_SEND.again.length && Date.now() - from > CHAT_SEND.giveUpMs)) { o.why = 'fail'; return; }
    }
    await new Promise(ok => { const t = setTimeout(ok, CHAT_SEND.again[Math.min(n, CHAT_SEND.again.length - 1)]); b.wake = () => { clearTimeout(t); ok(); }; });
    b.wake = null;
  }
}
// The line is back: no waiting out the pause.
export function chatNow() { for (const b of busy.values()) if (b.wake) b.wake(); }
// The messages kept from another visit, sent as this account's sign-in is known (net/accounts.js onAuthUser).
export function chatKept() { for (const g of new Set(all.filter(o => mine(o) && !o.why && !o.sent).map(o => o.g))) run(g); }
