// Push notifications (December 2026), the iOS app alone: a challenge, a friend request, a request accepted reach the phone
// while the app is closed. The Capacitor Firebase Messaging plugin (@capacitor-firebase/messaging) gives the app's FCM token,
// which goes to the server with the account (functions/index.js registerPush: pushOwners by uid, at most ten a player; the
// server sends with Firebase Cloud Messaging, socialRules.js pushText, and drops a token APNs no longer takes). The
// permission is asked the first time a signed-in player opens Play a Friend (never at the app's start); refused, nothing
// more is asked. Logging out takes this phone's token off the account. A tap on a notification opens Play a Friend, where
// the challenge or request is waiting. The web page has none (no service worker): challenges reach it in the page itself.
// The setup the owner does once (the APNs key in the Firebase console of each project): docs/push-setup.md.
import { NATIVE } from './platform.js';
import { call, fb } from './connect.js';
import { KEY } from '../ui/config.js';

const plugin = () => (NATIVE && typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseMessaging) || null;
let listening = false;
const ASKED = KEY + '.pushAsked';
const asked = () => { try { return localStorage.getItem(ASKED) === '1'; } catch (e) { return false; } };
const noteAsked = () => { try { localStorage.setItem(ASKED, '1'); } catch (e) { /* (asked again next time) */ } };
export const pushSupported = () => !!plugin();

const STORE = KEY + '.push';
// Keep the last attempted registration before calling the server. Even a request whose response was lost
// may have succeeded. A retry after sign-out uses the same installation secret and sequence, never the
// current account's authority to delete a previous account's registration.
function saved() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE));
    if (s && /^[a-f0-9]{32}$/.test(s.install) && Number.isSafeInteger(s.seq) && Array.isArray(s.pending)) return s;
  } catch (e) { /* this visit only */ }
  return { install: Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''), seq: 0, pending: [] };
}
let device, session, retryTimer;
const cleaning = new Set();
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(device)); } catch (e) { /* this visit only */ } };
const active = s => s && session === s && s.uid === fb?.auth?.currentUser?.uid && !fb.auth.currentUser.isAnonymous;
function retire() {
  const row = device.current;
  if (!row) return;
  device.pending = device.pending.filter(r => r.token !== row.token);
  device.pending.push({ token: row.token, seq: row.seq });
  delete device.current;
  save();
}
function retryLater() {
  if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; retry(); }, 30000);
}
async function flush() {
  if (!device.pending.length || !fb?.auth?.currentUser) return;
  await Promise.all(device.pending.map(async row => {
    if (cleaning.has(row)) return;
    cleaning.add(row);
    try {
      if ((await call('unregisterPush', { ...row, install: device.install }))?.ok) {
        device.pending = device.pending.filter(r => r !== row);
        save();
      }
    } catch (e) { /* retry after reconnect, even as a guest */ }
    finally { cleaning.delete(row); }
  }));
  if (device.pending.length) retryLater();
}
function retry() {
  flush();
  if (active(session) && session.retry) pushStart(null, false);
}

// Called for every Auth transition, including a guest after a cold start or a change outside the logout button.
export function pushAccount(uid) {
  const P = plugin();
  if (!P) return;
  if (!device) {
    device = saved();
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') retry(); });
  }
  if ((session?.uid || null) !== uid || (device.current && device.current.uid !== uid)) {
    if ((session || device.current) && device.current?.uid !== uid) {
      retire();
      try { P.removeAllDeliveredNotifications().catch(() => {}); } catch (e) { /* older plugin */ }
    }
    session = uid ? { uid } : null;
  }
  return flush();
}

// Token refreshes, permission prompts and notification taps must never bring back the previous session.
function listen() {
  const P = plugin();
  if (!P || listening) return;
  listening = true;
  try {
    P.addListener('tokenReceived', e => { if (active(session) && session.allowed && e?.token) send(session, e.token); });
    P.addListener('notificationActionPerformed', e => {
      const data = e?.notification?.data || {};
      if (active(session) && session.open && (!data.uid || data.uid === session.uid)) session.open(data);
    });
  } catch (e) { /* (an older plugin: the token below still goes) */ }
}
async function send(s, token) {
  if (!active(s)) return;
  if (device.current && device.current.token !== token) { retire(); flush(); }
  const row = device.current = { token, uid: s.uid, seq: ++device.seq };
  save();
  let ok = false;
  try { ok = (await call('registerPush', { ...row, install: device.install, p: 'ios' }))?.ok; } catch (e) { /* retry below */ }
  if (!active(s) || row !== device.current) return;
  s.retry = !ok;
  if (!ok) retryLater();
  else {
    device.pending = device.pending.filter(r => r.token !== token);
    save();
  }
}
// A signed-in player (with a username): ask once if not yet asked (ask: true from Play a Friend), then register the token.
export async function pushStart(open, ask) {
  const P = plugin(), s = session;
  if (!P || !active(s)) return false;
  s.open = open || s.open;
  listen();
  try {
    let st = (await P.checkPermissions()).receive;
    if (!active(s)) return false;
    if (st === 'prompt' || st === 'prompt-with-rationale') {
      if (!ask || asked()) return false;
      noteAsked();
      st = (await P.requestPermissions()).receive;
    }
    if (!active(s)) return false;
    s.allowed = st === 'granted';
    if (!s.allowed) { retire(); flush(); return false; }
    const r = await P.getToken();
    if (!r?.token || !active(s)) return false;
    await send(s, r.token);
    return true;
  } catch (e) {
    if (active(s)) { s.retry = true; retryLater(); }
    return false;
  }
}
// Never keep the player signed in waiting for a cold function or a lost network.
export async function pushStop() {
  if (!plugin()) return;
  let timer;
  try { await Promise.race([pushAccount(null), new Promise(resolve => { timer = setTimeout(resolve, 1000); })]); }
  finally { clearTimeout(timer); }
}
// The test notification (December 2026, Settings → Challenges): asks for the permission if never asked, registers this
// phone's token again and has the server send a notification to this phone (functions/index.js pushCheck),
// so a player sees at once why nothing arrives. Answers a line to show: { ok, text }.
export async function pushTest() {
  const P = plugin();
  if (!P) return { ok: false, text: 'Notifications work in the iPhone app only.' };
  const s = session;
  let st;
  try {
    st = (await P.checkPermissions()).receive;
    if (st === 'prompt' || st === 'prompt-with-rationale') { noteAsked(); st = (await P.requestPermissions()).receive; }
  } catch (e) { return { ok: false, text: 'Could not check notifications on this phone.' }; }
  if (st !== 'granted') return { ok: false, text: 'Notifications are off. Turn them on in iPhone Settings → Tic Tac Chaos → Notifications.' };
  let t = null;
  try { const r = await P.getToken(); t = r && r.token; } catch (e) { return { ok: false, text: 'This phone could not get a notification token (' + String((e && e.message) || e).slice(0, 80) + ').' }; }
  if (!t) return { ok: false, text: 'This phone could not get a notification token.' };
  await send(s, t);
  if (!active(s)) return { ok: false, text: 'This phone is not registered with your account yet. Try again.' };
  try {
    const r = (await call('pushCheck', { token: t })) || {};
    if (r.reason === 'rate') return { ok: false, text: 'Wait a minute and try again.' };
    if (!r.here) return { ok: false, text: 'This phone is not registered with your account yet. Try again.' };
    if (r.ok) return { ok: true, text: 'Sent. It should arrive in a few seconds.' };
    return { ok: false, text: 'The notification was refused: ' + (r.error || 'unknown error') + '.' };
  } catch (e) { return { ok: false, text: 'Could not reach the server.' }; }
}
