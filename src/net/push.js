// Push notifications (December 2026), the iOS app alone: a challenge, a friend request, a request accepted reach the phone
// while the app is closed. The Capacitor Firebase Messaging plugin (@capacitor-firebase/messaging) gives the app's FCM token,
// which goes to the server with the account (functions/index.js registerPush: pushTokens/{uid}, at most ten a player; the
// server sends with Firebase Cloud Messaging, socialRules.js pushText, and drops a token APNs no longer takes). The
// permission is asked the first time a signed-in player opens Play a Friend (never at the app's start); refused, nothing
// more is asked. Logging out takes this phone's token off the account. A tap on a notification opens Play a Friend, where
// the challenge or request is waiting. The web page has none (no service worker): challenges reach it in the page itself.
// The setup the owner does once (the APNs key in the Firebase console of each project): docs/push-setup.md.
import { NATIVE } from './platform.js';
import { call } from './connect.js';
import { KEY } from '../ui/config.js';

const plugin = () => (NATIVE && typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseMessaging) || null;
let token = null, listening = false, onOpen = null;
const ASKED = KEY + '.pushAsked';
const asked = () => { try { return localStorage.getItem(ASKED) === '1'; } catch (e) { return false; } };
const noteAsked = () => { try { localStorage.setItem(ASKED, '1'); } catch (e) { /* (asked again next time) */ } };
export const pushSupported = () => !!plugin();

// The listeners, once: a new token goes to the server; a tap on a notification opens Play a Friend.
function listen() {
  const P = plugin();
  if (!P || listening) return;
  listening = true;
  try {
    P.addListener('tokenReceived', e => { if (e && e.token) send(e.token); });
    P.addListener('notificationActionPerformed', e => { if (onOpen) onOpen((e && e.notification && e.notification.data) || {}); });   // (a daily game's: its game; a friend request's: your profile's Friends; a challenge's: Active Games: accounts.js openFriends)
  } catch (e) { /* (an older plugin: the token below still goes) */ }
}
async function send(t) {
  token = t;
  try { await call('registerPush', { token: t, p: 'ios' }); } catch (e) { /* (sent again with the next start) */ }
}
// A signed-in player (with a username): ask once if not yet asked (ask: true from Play a Friend), then register the token.
export async function pushStart(open, ask) {
  const P = plugin();
  if (!P) return false;
  onOpen = open || onOpen;
  listen();
  try {
    let st = (await P.checkPermissions()).receive;
    if (st === 'prompt' || st === 'prompt-with-rationale') {
      if (!ask || asked()) return false;
      noteAsked();
      st = (await P.requestPermissions()).receive;
    }
    if (st !== 'granted') return false;
    const r = await P.getToken();
    if (r && r.token) await send(r.token);
    return true;
  } catch (e) { return false; }
}
// Logging out: this phone's token off the account (it would else bring the account's challenges to whoever uses it next).
export async function pushStop() {
  const t = token; token = null;
  if (!t) return;
  try { await call('unregisterPush', { token: t }); } catch (e) { /* (the token stays: the next account's register replaces nothing, but the server drops tokens APNs refuses) */ }
}
// The test notification (December 2026, Settings → Challenges): asks for the permission if never asked, registers this
// phone's token again and has the server send a notification to this phone (functions/index.js pushCheck),
// so a player sees at once why nothing arrives. Answers a line to show: { ok, text }.
export async function pushTest() {
  const P = plugin();
  if (!P) return { ok: false, text: 'Notifications work in the iPhone app only.' };
  let st;
  try {
    st = (await P.checkPermissions()).receive;
    if (st === 'prompt' || st === 'prompt-with-rationale') { noteAsked(); st = (await P.requestPermissions()).receive; }
  } catch (e) { return { ok: false, text: 'Could not check notifications on this phone.' }; }
  if (st !== 'granted') return { ok: false, text: 'Notifications are off. Turn them on in iPhone Settings → Tic Tac Chaos → Notifications.' };
  let t = null;
  try { const r = await P.getToken(); t = r && r.token; } catch (e) { return { ok: false, text: 'This phone could not get a notification token (' + String((e && e.message) || e).slice(0, 80) + ').' }; }
  if (!t) return { ok: false, text: 'This phone could not get a notification token.' };
  await send(t);
  try {
    const r = (await call('pushCheck', { token: t })) || {};
    if (r.reason === 'rate') return { ok: false, text: 'Wait a minute and try again.' };
    if (!r.here) return { ok: false, text: 'This phone is not registered with your account yet. Try again.' };
    if (r.ok) return { ok: true, text: 'Sent. It should arrive in a few seconds.' };
    return { ok: false, text: 'The notification was refused: ' + (r.error || 'unknown error') + '.' };
  } catch (e) { return { ok: false, text: 'Could not reach the server.' }; }
}
