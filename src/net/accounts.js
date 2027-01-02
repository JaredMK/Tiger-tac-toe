// Accounts: signing in (Google, Apple, email: net/auth.js for the providers), the username, the account kept on this phone.
import { busyOff, busyOn } from '../ui/busy.js';
import { ownerAuto } from './owner.js';
import { PLATFORM } from './platform.js';
import { PROVIDERS, appleRevoke, providerSignIn, providerSignOut } from './auth.js';
import { NET_MS, call, configured, connectStep, fb, loadFirebase, setConnectWhy, warm } from './connect.js';
import { enterMatched, holdResume, resumeAccount, search, startSearch, stopSearch } from './matchmaking.js';
import { hostRoom, inviteKeep, inviteKept, joinCode, joinRoom, setJoinCode, setJoinInvite } from './room.js';
import { sendKept } from './sendmove.js';
import { chatKept } from './sendchat.js';
import { fetchReleases, fetchStagingMode } from './releases.js';
import { clearStats, refreshStats } from './statscache.js';
import { devAct, devError, flushGuest, flushLocal, guestSignedUp, pendingLocal, testerTag, track } from './tracking.js';
import { commit, save, setMenuNote, state } from '../ui/app.js';
import { KEY } from '../ui/config.js';
import { firstOver } from '../ui/onboard.js';
import { applyAccountPrefs } from '../ui/settings.js';
import { render } from '../ui/render.js';
import { openProfile, prof, setProf } from '../ui/screens/profile.js';

import { challengeKind, listenSocial, socialReset } from './social.js';
import { dailyAny, dailyClearCache, dailyFresh, dailyReset, listenDaily, openDaily } from './daily.js';
import { showNotice } from './moves.js';
import { guardNew } from '../ui/input.js';
import { pushAccount, pushStart, pushStop } from './push.js';
import { colorReset, setMyColor } from './colors.js';
import { gearReset, setGearKeep, setMyGear } from './gear.js';
import { proReset } from './pro.js';
export let acct = { user: null, profile: null, active: null, ready: false };   // the logged-in player (user null: a guest)
let acctUnsubs = [];
let premiumSync;
export let afterLogin = null;                       // where to go once logged in and named: 'find', 'profile' or 'host'
export let loginMsg = null, loginBusy = false, loginMail = '', loginPass = '', unameMsg = null, unameDraft = '';
const ACCT_KEY = KEY + '.acct';

export function loggedIn() { return !!(acct.user && acct.profile && acct.profile.username); }
function rememberAccount(on) { try { if (on) localStorage.setItem(ACCT_KEY, '1'); else localStorage.removeItem(ACCT_KEY); } catch (e) { /* no storage */ } }
export function hadAccount() { try { return localStorage.getItem(ACCT_KEY) === '1'; } catch (e) { return false; } }
// The last signed-in account on this device (its uid, username and profile, users/{uid}): shown at once on launch (the
// menu's username, My Stats) while the saved sign-in comes back, then confirmed or refreshed by the account's own
// profile once it is (onAuthUser); gone with a sign-out, another account or a guest session.
const ME_KEY = KEY + '.me';
export function cachedMe() {
  try {
    const v = JSON.parse(localStorage.getItem(ME_KEY) || 'null');
    return v && typeof v.uid === 'string' && v.uid && typeof v.username === 'string' && v.username ? v : null;
  } catch (e) { return null; }
}
export function cacheMe(uid, profile) {
  try {
    if (uid && profile && profile.username) localStorage.setItem(ME_KEY, JSON.stringify({ uid, username: String(profile.username), profile }));
    else localStorage.removeItem(ME_KEY);
  } catch (e) { /* no storage */ }
}
// The cached account while its sign-in is still coming back (none once the account is known: its own profile then).
export function pendingMe() {
  const c = cachedMe();
  if (!c || loggedIn() || !hadAccount()) return null;
  if (acct.user && (acct.user.uid !== c.uid || acct.ready)) return null;
  return c;
}
// A Google sign-in that left the page (a redirect, when the browser would not open the sign-in window):
// where the player was heading, kept until the page is back and the sign-in is finished.
const LOGIN_KEY = KEY + '.login';
function loginPending(v) {
  try {
    if (v === undefined) return localStorage.getItem(LOGIN_KEY);
    if (v) localStorage.setItem(LOGIN_KEY, v); else localStorage.removeItem(LOGIN_KEY);
  } catch (e) { /* no storage */ }
  return null;
}
export function redirectPending() {
  if (loginPending()) return true;
  try { return Object.keys(sessionStorage).some(k => k.startsWith('firebase:pendingRedirect')); } catch (e) { return false; }
}
// The page is back from a redirect sign-in (or a sign-in finished while it was away): the menu, logged
// in, or the username to pick first. Never the login buttons again unless the sign-in failed.
export let loginFinishing = false;

/* ----- staging: only accounts on the admin's allowlist get in -----
 * On staging (src/env.js) the page shows nothing but this gate until the player has logged in with an account
 * on the allowlist (the admin page's Staging access, admin/staging/allow). The server checks the list and puts
 * a `staging` flag on the account (functions/index.js stagingAccess); staging's database rules and its server
 * calls refuse anyone without it, so the gate is not only on the page. The tests (window.TTT_FIREBASE) and a
 * page with no Firebase project set up have no gate. The admin's switch (config/staging/mode) Open takes the gate away:
 * read once as the page starts (fetchStagingMode), so switching back to Allowlist gates every new session. */
export const GATED = typeof window !== 'undefined' && !!(window.TTC_ENV && window.TTC_ENV.staging) && !window.TTT_FIREBASE;
export let gate = GATED ? 'checking' : 'ok';          // 'checking' | 'login' | 'denied' | 'offline' | 'ok'
export let gateEmail = '';
export function gateOn() { return GATED && configured() && gate !== 'ok'; }
function setGate(g) { if (gate !== g) { gate = g; render(); } }
let gateSeq = 0;
export let stagingOpen = false;                       // the admin's switch read Open as this page started: no gate at all
let modeP = null;                                     // the switch's read (gateStart): the gate waits for it
export const stagingMode = () => modeP || (modeP = GATED && configured() ? fetchStagingMode().then(m => { stagingOpen = m === 'open'; if (stagingOpen) setGate('ok'); return m; }) : Promise.resolve('allowlist'));
export function gateUser(u) {
  const n = ++gateSeq;
  stagingMode().then(() => { if (n !== gateSeq) return; if (stagingOpen) setGate('ok'); else gateAsk(u, n); });   // (the switch first: Open needs no login, no list)
}
function gateAsk(u, n) {
  if (!u || u.isAnonymous) { gateEmail = ''; setGate('login'); return; }
  gateEmail = u.email || '';
  if (gate !== 'ok') setGate('checking');
  (async () => {
    const r = await u.getIdTokenResult();
    if (r.claims.admin === true || r.claims.staging === true) { if (n === gateSeq) setGate('ok'); return; }
    const res = await call('stagingAccess', {});
    if (n !== gateSeq) return;
    if (res && res.ok) {                                                            // the flag is on the account now: a fresh token, and the account's listeners again with it (no reload)
      await u.getIdToken(true);
      if (n !== gateSeq) return;
      onAuthUser(u, true); setGate('ok'); fetchReleases(); afterAccount(); commit();
      return;
    }
    setGate('denied');
  })().catch(() => { if (n === gateSeq) setGate('offline'); });
}
// The gate's buttons: check again (after a network failure, or once added to the list), log out.
export async function gateAct(act) {
  if (act === 'gate-out') { await logout(); gateEmail = ''; setGate('login'); return; }
  if (!(await connectQuiet())) { setGate('offline'); return; }
  const u = fb.auth.currentUser;
  if (u) await u.reload().catch(() => {});
  gateUser(fb.auth.currentUser);
}
// At the start, on staging: connect at once (the gate needs to know who this is).
export function gateStart() { if (gateOn()) { stagingMode(); connectQuiet().then(ok => { if (!ok && !stagingOpen) setGate('offline'); }); } }
export function finishLogin() {
  const go = loginPending();
  loginPending(null);
  if (fb && fb.redirectError) {
    const how = /apple/.test(JSON.stringify((fb.redirectError && fb.redirectError.customData) || {})) ? 'apple' : 'google';   // (the web's redirect: Google, or Apple)
    logAuthError(fb.redirectError, how);
    const msg = authError(fb.redirectError, how);
    fb.redirectError = null;
    if (msg && !(acct.user)) { loginMsg = msg; state.screen = 'login'; save(); return; }
  }
  if (!go || !acct.user) return;
  afterLogin = ['find', 'profile', 'host', 'friend', 'human', 'games', 'join'].includes(go) ? go : null;
  loginFinishing = true;
  if (state.screen !== 'username') state.screen = 'login';   // shows "Logging you in…" until the profile is in
  afterAccount();
  save();
}
// The SDK and a session, without any error on screen: the account screens say what went wrong themselves.
export async function connectQuiet() {
  if (!configured()) return false;
  try { await Promise.race([loadFirebase(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NET_MS.connect))]); setConnectWhy(''); return !!(fb && fb.auth); }
  catch (e) { setConnectWhy(String((e && (e.code || e.name)) || 'error') + ': ' + String((e && e.message) || e).slice(0, 160) + (connectStep && connectStep !== 'done' ? ' (at: ' + connectStep + ')' : '')); return false; }   // (what failed, shown small under "No connection": a phone with no developer tools can say why)
}

// The signed-in user changed (or the page started): follow their profile and their matchmaking game.
// again: listen afresh even to the same account (staging's gate, once its flag is on: the listeners refused before it).
export function onAuthUser(u, again) {
  if (!fb || !fb.auth) return;
  resumeAccount(u && u.uid);
  pushAccount(u && !u.isAnonymous ? u.uid : null);
  if (GATED && !again) gateUser(u);                   // staging: is this account on the allowlist?
  if (!u) { fb.authM.signInAnonymously(fb.auth).catch(() => {}); return; }   // logged out: a guest again, for friend games
  fb.uid = u.uid;
  sendKept();                                                       // (a move the app was closed on before the server had it: net/sendmove.js)
  chatKept();                                                       // (and a chat message: net/sendchat.js)
  const uid = u.isAnonymous ? null : u.uid;
  if (!again && (acct.user ? acct.user.uid : null) === uid && (acct.ready || uid)) { if (u.isAnonymous && guestDaily.uid !== u.uid) { dailyReset(); guestDailySync(u); } return; }   // (a guest sign-in after a log-out: its own daily list)
  for (const off of acctUnsubs) off();
  acctUnsubs = [];
  socialReset(); dailyReset();
  guestDailySync(u);
  premiumSync = null;
  acct = { user: uid ? { uid, email: u.email || '' } : null, profile: null, active: null, ready: !uid, admin: false, premium: null, applePremium: null, premiumReady: false };
  gearReset(); colorReset(); proReset();
  rememberAccount(!!uid);
  if (uid) firstOver();                                              // (an account logged in on this phone: never the first visit's menu again, ui/onboard.js)
  const c = cachedMe(); if (c && c.uid !== uid) { cacheMe(null); clearStats(); }    // a guest or another account now: the cached one goes
  setTemplates(null);                                                // (another account, or a guest: the templates go with the one before)
  if (uid) { const me = acct; u.getIdTokenResult(true).then(r => { if (acct === me && r && r.claims) { if (r.claims.admin === true) { me.admin = true; listenTemplates(uid); ownerAuto(); render(); } else if (r.claims.premiumTester === true) { me.premiumTester = true; render(); } } }).catch(() => {}); }   // the admin flag: admin-only games show, and the admin's game templates are read
  if (uid && !again) track({ ev: 'login' });                     // a login (or a returning one) for the stats
  if (!uid && (state.screen === 'login' || state.screen === 'username')) return;   // a guest session starting: nothing on these screens changes
  if (uid) {
    const me = acct;
    const listen = (path, apply) => acctUnsubs.push(fb.m.onValue(fb.m.ref(fb.db, `${path}/${uid}`), s => {
      if (acct === me && fb.auth.currentUser?.uid === uid) apply(s.val());
    }, () => {}));
    listen('users', profile => { acct.profile = profile; acct.ready = true; cacheMe(uid, profile); if (profile?.username) { refreshStats(false); pushStart(openFriends, false); } afterAccount(); render(); });
    listen('active', active => { acct.active = active; onActive(); render(); });
    listen('prefs', applyAccountPrefs);
    listen('premium', membership => {
      acct.premiumSuspended = membership?.suspended === true;
      acct.premium = premiumOf(membership);
      acct.applePremium = premiumOf({ ...membership?.sources?.apple, via: 'apple' });
      render();
    });
    listen('gear', gear => { setMyGear(gear); render(); });
    listen('color', v => { setMyColor(v); render(); });
    listen('gearKeep', keep => { setGearKeep(keep); render(); });
    syncAccountPremium();
    for (const off of listenSocial(uid)) acctUnsubs.push(off);
    for (const off of listenDaily(uid)) acctUnsubs.push(off);   // the daily games' list (net/daily.js)   // friends, requests, challenges, blocks, the challenge setting (net/social.js)   // the Settings (sound, volume, animation, vibration): the account's, else this device's put on it (ui/settings.js)
  }
  render();
}
// A guest's daily games (December 2026: an invited friend plays a daily code's game before signing up). The guest sign-in
// has a list of its own (daily/{its uid}, readable by it alone), listened to like an account's, so the game is on the
// menu and Active Games. Signing up or logging in is another uid: the guest's ID token is taken just before the login
// (guestTokenKeep) and handed to the server once the account has its username (guestKeepNow → functions guestKeep), which
// moves the games under way to the account. Kept on the device through a sign-in that leaves the page (55 minutes).
let guestDaily = { uid: null, offs: [] };
function guestDailySync(u) {
  for (const off of guestDaily.offs) off();
  const uid = u && u.isAnonymous ? u.uid : null;
  guestDaily = { uid, offs: uid && fb && fb.m ? listenDaily(uid) : [] };
}
const GUEST_TOK = KEY + '.guestTok', GUEST_TOK_MS = 55 * 60000;
async function guestTokenKeep() {
  const u = fb && fb.auth && fb.auth.currentUser;
  if (!u || !u.isAnonymous || !dailyAny()) return;
  try { const t = await u.getIdToken(true); localStorage.setItem(GUEST_TOK, JSON.stringify({ t, at: Date.now() })); } catch (e) { /* the games stay the guest's */ }
}
let guestKeeping = false;
function guestKeepNow() {
  if (guestKeeping) return;
  let v = null;
  try { v = JSON.parse(localStorage.getItem(GUEST_TOK) || 'null'); } catch (e) { v = null; }
  if (!v || !v.t) return;
  if (Date.now() - (v.at || 0) > GUEST_TOK_MS) { try { localStorage.removeItem(GUEST_TOK); } catch (e) { /* no storage */ } return; }
  guestKeeping = true;
  call('guestKeep', { token: v.t }).then(r => {
    try { localStorage.removeItem(GUEST_TOK); } catch (e) { /* no storage */ }
    if (r && r.moved) { devAct('guest-kept'); dailyFresh(); }
  }).catch(() => {}).then(() => { guestKeeping = false; });      // (no answer: asked again with the account's next reading, while the token lasts)
}
// The server reconciles early signup eligibility even when the Premium screen is hidden.
export function syncAccountPremium() {
  const me = acct;
  if (!me.user || me.premiumReady) return Promise.resolve(!!me.premiumReady);
  if (premiumSync) return premiumSync;
  premiumSync = Promise.resolve().then(() => acct === me ? call('premiumSync', {}) : null).then(result => {
    if (acct !== me) return false;
    if (!result?.ok) throw new Error('Premium account lookup failed');
    // The callable may return before the listener sees a newly added lifetime grant.
    if (me.premiumSuspended === undefined && result.premium?.suspended) me.premiumSuspended = true;
    if (!me.premiumSuspended && result.premium?.on && result.premium.via === 'early') me.premium = premiumOf(result.premium);
    me.premiumReady = true;
    return true;
  }).catch(() => false).finally(() => {
    if (acct === me) { premiumSync = null; render(); }
  });
  return premiumSync;
}

// The server writes the effective grant for older clients, including the end time of a paid subscription.
export const premiumOf = v => (v && typeof v === 'object' && v.on === true ? { via: typeof v.via === 'string' ? v.via : 'admin', at: Number(v.at) || 0, until: Number.isFinite(v.until) ? v.until : null } : null);
const activeMembership = (v, now) => v && (v.until == null || v.until > now) ? v : null;
export const isPremium = (now = Date.now()) => !!activeMembership(acct?.premium, now);
export function appleMembership(now = Date.now()) {
  return activeMembership(acct?.applePremium || (acct?.premium?.via === 'apple' ? acct.premium : null), now);
}
// One of the player's Settings on the account (prefs/{uid}/{key}, theirs alone: database.rules.json), when logged in.
export function savePref(key, value) {
  if (!acct.user || !fb || !fb.m || !fb.db) return;
  fb.m.set(fb.m.ref(fb.db, `prefs/${acct.user.uid}/${key}`), value).catch(() => {});
}
export function saveAnimPref(mode) { savePref('anim', mode === 'speed' ? 'speed' : 'normal'); }

/* ----- game templates (admin only for now): named mini-game selections kept on the account -----
 * templates/{uid}/{id} = { name (1-24 characters), games: { type: true, ... } (known types only), at }: the owner alone reads
 * and writes them (database.rules.json, as tight as the prefs). Read once the account is known to be the admin's
 * (listenTemplates, from onAuthUser), kept in memory here and written through the SDK (no server call). The setup
 * screens' Templates row (ui/screens/setup.js) saves, uses, updates, renames and deletes them. A write goes into memory
 * first, so the row answers at once (and works with no connection for this visit). */
export const TPL_NAME_MAX = 24, TPL_MAX = 40;
export let templates = null;                           // { id: { name, games, at } } once read; null: none read (not the admin, or logged out)
const tplId = () => 't' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');
const tplName = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, TPL_NAME_MAX);
// A template as it may be: its name a string, its games a map of true by known type (anything else dropped).
function tplClean(v, known) {
  if (!v || typeof v !== 'object' || typeof v.name !== 'string') return null;
  const name = tplName(v.name); if (!name) return null;
  const games = {};
  for (const t of Object.keys(v.games && typeof v.games === 'object' ? v.games : {})) if (v.games[t] === true && (!known || known.includes(t))) games[t] = true;
  return { name, games, at: Number.isFinite(v.at) ? v.at : 0 };
}
export function setTemplates(v) {
  if (!v || typeof v !== 'object') { templates = v === undefined ? templates : null; return; }
  templates = {};
  for (const id of Object.keys(v)) { const t = /^[A-Za-z0-9_-]{4,32}$/.test(id) ? tplClean(v[id]) : null; if (t) templates[id] = t; }
}
function listenTemplates(uid) {
  if (!fb || !fb.m || !fb.db) return;
  acctUnsubs.push(fb.m.onValue(fb.m.ref(fb.db, `templates/${uid}`), s => { setTemplates(s.val() || {}); render(); }, () => {}));
}
const tplRef = id => fb.m.ref(fb.db, `templates/${acct.user.uid}/${id}`);
const tplWrite = (id, v) => { if (acct.user && fb && fb.m && fb.db) (v == null ? fb.m.remove(tplRef(id)) : fb.m.set(tplRef(id), v)).catch(() => {}); };
// The templates in order of name (the row's list).
export const templateList = () => Object.keys(templates || {}).map(id => Object.assign({ id }, templates[id])).sort((a, b) => a.name.localeCompare(b.name) || a.at - b.at);
// Save a selection as a template (a new one, or over the one `id` names: its games, and its name when one is given).
// Returns the template's id, or null (no name, nothing selected, or too many).
export function saveTemplate(name, games, id, known) {
  const cur = id && templates && templates[id];
  const t = tplClean({ name: name != null ? name : cur ? cur.name : '', games, at: Date.now() }, known);
  if (!t || !Object.keys(t.games).length) return null;
  if (!cur) { if (templateList().length >= TPL_MAX) return null; id = tplId(); }
  (templates || (templates = {}))[id] = t;
  tplWrite(id, t);
  return id;
}
export function renameTemplate(id, name) {
  const cur = templates && templates[id], n = tplName(name);
  if (!cur || !n) return false;
  cur.name = n;
  tplWrite(id, cur);
  return true;
}
export function deleteTemplate(id) {
  if (!templates || !templates[id]) return false;
  delete templates[id];
  tplWrite(id, null);
  return true;
}
// Logged in: a username if there is none yet, then wherever the player was heading (no email verification: December 2026).
export function afterAccount() {
  if (!acct.user || !acct.ready) return;
  if (loggedIn()) { guestKeepNow(); flushLocal(); flushGuest().then(c => { if (c) refreshStats(true); }).catch(() => {}); }   // local matches still waiting to be recorded; a new account's guest matches from this device (tracking.js)
  if (!acct.profile || !acct.profile.username) { if (state.screen === 'login') { state.screen = 'username'; unameMsg = null; loginFinishing = false; save(); } return; }
  if (state.screen !== 'login' && state.screen !== 'username') return;
  loginFinishing = false;
  const go = afterLogin; afterLogin = null;
  if (go === 'profile') { openProfile(acct.user.uid, 'menu'); return; }
  if (go === 'host') { hostRoom(null, false, challengeKind); return; }       // logged in on the way to hosting: the room opens at once
  if (go === 'join') {                                                       // logged in from the join screen (an invite's link, or a typed code): into the room under the username
    const code = /^[A-Z]{5}$/.test(joinCode) ? joinCode : inviteKept();
    inviteKeep(null); setJoinInvite(false); state.screen = 'join'; state.online = null;
    if (code) { setJoinCode(code); guardNew(() => joinRoom(code, acct.profile.username, false)); } else save();
    return;
  }
  state.screen = go === 'find' ? 'find' : go === 'friend' ? 'friend' : go === 'human' ? 'human' : go === 'games' ? 'games' : 'menu';   // (games: a guest with a daily game going, signed up from Active Games)
  save();
  if (go === 'find') startSearch();             // logged in on the way to Find Match: searching at once
}
// The server made a game for this player while searching: straight into it.
function onActive() {
  const a = acct.active;
  if (a && a.game && (search.on || search.found)) enterMatched(a);
}
// Find Match, a profile, hosting a friend game: these need an account (and a username). Otherwise the login screen.
export async function needAccount(next) {
  afterLogin = next;
  if (loggedIn()) return true;
  loginMsg = null;
  state.screen = acct.user && acct.ready ? 'username' : 'login';
  commit();
  if (!(await connectQuiet())) { loginMsg = { text: 'No connection. Check your internet and try again.' }; render(); }
  else if (loggedIn()) { afterAccount(); return false; }
  return false;
}
// What a failed sign-in says, by its code: the Firebase SDK's (auth/...), or the app's native sheet's (the Capacitor
// plugin's message, Apple's AuthorizationError number). Each way of logging in names itself; nothing is ever only
// "Try again" without the code beside it. Every failure is logged in full first (logAuthError).
const PROVIDER_NAME = { google: 'Google', apple: 'Apple' };
export function authError(e, how) {
  const c = String((e && e.code) || ''), m = String((e && e.message) || (typeof e === 'string' ? e : '')), both = c + ' ' + m;
  const apple = PLATFORM === 'ios' || !!(typeof window !== 'undefined' && window.TTC_ENV && window.TTC_ENV.apple);   // (Continue with Apple shown: always in the iOS app, on the web by src/env.js apple; never offered when hidden)
  const who = PROVIDER_NAME[how], other = how === 'apple' ? 'Google or email' : how === 'google' ? (apple ? 'Apple or email' : 'email') : apple ? 'Google or Apple' : 'Google';
  if (/popup-closed|cancelled-popup|user-cancel/.test(c) || (who && /canceled|cancelled|\b1001\b/i.test(both))) return null;   // (closed without signing in: nothing to say)
  if (/popup-blocked/.test(c)) return { text: PLATFORM === 'ios' ? "The sign-in window couldn't open. Try again." : 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.' };   // (the app's words never name a browser)
  if (/invalid-email/.test(c)) return { text: "That email address doesn't look right." };
  if (!who && /user-not-found|wrong-password|invalid-credential|invalid-login/.test(c)) return { text: 'Wrong email or password.' };
  if (/email-already-in-use/.test(c)) return { text: 'There is already an account with that email: log in instead.' };
  if (/weak-password/.test(c)) return { text: 'Use a password of at least 6 characters.' };
  if (/missing-password/.test(c)) return { text: 'Enter a password.' };
  if (/too-many-requests/.test(c)) return { text: 'Too many tries. Wait a minute, then try again.' };
  if (/user-disabled/.test(c)) return { text: 'This account has been switched off.' };
  if (/network/.test(c)) return { text: 'No connection. Check your internet and try again.' };
  if (/account-exists-with-different-credential/.test(c)) return { text: 'That email already has an account with another way of logging in.' };
  if (/web-storage-unsupported/.test(c)) return { text: PLATFORM === 'ios' ? "The app couldn't keep the sign-in. Close and reopen it, or log in with email." : "This browser won't keep the sign-in (private browsing?). Try another browser, or log in with email." };
  // Not set up: the provider off in Firebase (operation-not-allowed), the app built without its Firebase file (the
  // plugin's "provider is not enabled": GoogleService-Info.plist missing from the app), or the plugin missing.
  if (who && /provider is not enabled|not configured|No Firebase App/i.test(m)) return { text: `${who} sign-in isn't set up in this version of the app yet. Use ${other} for now.`, code: c || 'not-enabled' };
  if (who && /UNIMPLEMENTED|not implemented/i.test(both)) return { text: `This version of the app can't log in with ${who}. Update the app, or use ${other}.`, code: c || 'unimplemented' };
  if (/operation-not-allowed|admin-restricted-operation/.test(c)) return { text: who ? `${who} sign-in isn't set up yet. Use ${other} for now.` : "Email login isn't available right now. Use Google or Apple.", code: c };
  if (/unauthorized-domain/.test(c)) return { text: "Logging in isn't allowed from this address yet.", code: c };
  if (/invalid-oauth|invalid-api-key|app-not-authorized|argument-error/.test(c)) return { text: `${who || 'This'} sign-in is set up wrongly. Use ${other} for now.`, code: c };
  if (how === 'apple' && /\b1000\b|AuthorizationError/.test(both)) return { text: "Apple sign-in couldn't start. Check you're signed in with your Apple ID in Settings, or use Google or email.", code: c || '1000' };
  if (who && /invalid-credential|invalid-idp-response|missing-or-invalid-nonce/.test(c)) return { text: `${who} didn't accept the sign-in. Try again, or use ${other}.`, code: c };
  if (who && /internal-error/.test(c)) return { text: `Couldn't start ${who} sign-in. Check your connection (or a content blocker), then try again.`, code: c };
  const why = window.TTC_ENV && window.TTC_ENV.staging ? `: ${m.slice(0, 140)}` : '';   // (staging: the whole message too, for a tester with no developer tools)
  return { text: "Couldn't log in. Try again.", code: (c || (e && e.name) || 'error') + why };
}
// Every failed sign-in in full: the console (Safari's Web Inspector on the app), and the device's log for the admin's
// playtest page (devError: kind "login"), with the way, the code, the name and the message.
function logAuthError(e, how) {
  const c = String((e && e.code) || ''), m = String((e && e.message) || e || '');
  try { console.error('[login]', how, { code: c, name: e && e.name, message: m, customData: e && e.customData, error: e }); } catch (x) { /* (never in the way) */ }
  try { devError('login', `${how} ${c || (e && e.name) || '-'} ${m}`); } catch (x) { /* (best effort: the log needs a connection) */ }
}
export async function loginWith(how) {
  if (loginBusy) return;
  const mailEl = document.getElementById('lemail'), passEl = document.getElementById('lpass');
  if (mailEl) loginMail = mailEl.value.trim();
  if (passEl) loginPass = passEl.value;
  if (!PROVIDERS.includes(how)) {
    if (!loginMail) { loginMsg = { text: 'Enter your email address.' }; render(); return; }
    if (!loginPass) { loginMsg = { text: 'Enter a password.' }; render(); return; }
  }
  loginBusy = true; loginMsg = null; busyOn(how === 'create' ? 'Setting up your account…' : 'Signing in…'); render();   // (the overlay until the screen moves on, or the error: ui/busy.js)
  try {
    if (!(await connectQuiet())) throw { code: 'auth/network-request-failed' };
    warmAccount();                                              // (the username's call, woken while the sign-in runs)
    await guestTokenKeep();                                     // (a guest with a daily game going: it comes along into the account)
    const A = fb.authM;
    if (PROVIDERS.includes(how)) {                              // Google or Apple: the provider's own sign-in (net/auth.js: the web's window, the app's native sheet)
      const r = await providerSignIn(fb, how, () => { loginPending(afterLogin || 'menu'); save(); });
      if (r === 'away') return;                                 // (the page is off to the provider; it comes back signed in)
      onAuthUser(fb.auth.currentUser);                          // signed in: on to the username or the menu, without waiting for the event
    }
    else if (how === 'create') await A.createUserWithEmailAndPassword(fb.auth, loginMail, loginPass);   // (straight in: no email verification, December 2026)
    else await A.signInWithEmailAndPassword(fb.auth, loginMail, loginPass);
    loginPass = '';
  } catch (e) { logAuthError(e, how); loginMsg = authError(e, how); busyOff(); }
  loginBusy = false; render();
}
export async function loginReset() {
  const mailEl = document.getElementById('lemail');
  if (mailEl) loginMail = mailEl.value.trim();
  if (!loginMail) { loginMsg = { text: 'Enter your email address above, then tap Forgot password.' }; render(); return; }
  loginBusy = true; render();
  const sent = { ok: true, text: `If there is an account for ${loginMail}, an email with a link to reset the password is on its way.` };
  try {
    if (!(await connectQuiet())) throw { code: 'auth/network-request-failed' };
    await fb.authM.sendPasswordResetEmail(fb.auth, loginMail);
    loginMsg = sent;
  } catch (e) { loginMsg = /invalid-email|network|too-many/.test(String(e && e.code)) ? authError(e) : sent; }   // (never says whether an account exists)
  loginBusy = false; render();
}
export async function saveUsername() {
  const el = document.getElementById('uname');
  unameDraft = el ? el.value.trim() : unameDraft;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(unameDraft)) { unameMsg = '3 to 16 letters, numbers or underscores.'; render(); return; }
  loginBusy = true; unameMsg = null; busyOn('Setting up your account…'); render();
  try {
    const r = await call('claimUsername', Object.assign({ username: unameDraft }, testerTag() ? { tag: testerTag() } : {}));   // (the ?t= tag this phone first opened with: the sign-up's source)
    if (!r.ok) { unameMsg = r.reason; busyOff(); }
    else {
      if (acct.user && !(acct.profile && acct.profile.username)) {   // on at once (December 2026): the account as the server has just made it, not waiting for the profile's listener (which follows with the same)
        acct.profile = Object.assign({ wins: 0, losses: 0, draws: 0, games: 0, joined: Date.now() }, acct.profile || {}, { username: r.username || unameDraft });
        acct.ready = true; afterAccount();
      }
      devAct('acct-made', guestSignedUp() ? 'prompt' : 'other'); flushGuest().then(c => { if (c) refreshStats(true); }).catch(() => {}); }   // (the profile may already be in: then here, else afterAccount)   // a new account: this device's guest matches go over to it (flushGuest, once logged in); from the prompt or not
  } catch (e) { unameMsg = "Couldn't save it. Check your connection and try again."; busyOff(); }
  loginBusy = false; render();                   // once saved, the profile arrives and the screen moves on
}
// The account's first call, woken before it is needed (December 2026): claimUsername is called once an account, so it
// nearly always started cold (seconds, on the player's Save). Pinged as the login and username screens show and as a
// sign-in starts (net/connect.js warm: at most every 8 minutes, nothing waited for).
export function warmAccount() { if (fb && fb.fns) warm(['claimUsername']); }
export async function logout() {
  stopSearch(); holdResume(null); dailyReset();
  await pushStop();
  if (fb && fb.auth) await fb.authM.signOut(fb.auth).catch(() => {});
  await providerSignOut();
  rememberAccount(false); cacheMe(null); clearStats(); dailyClearCache();
  loginFinishing = false; loginPending(null);
  acct = { user: null, profile: null, active: null, ready: true };
  setProf(null); state.screen = 'menu'; commit();
}

/* ----- deleting the account (the profile's Delete account, after a Yes) -----
 * The server deletes every node of the account and the account itself (functions/index.js deleteAccount), refusing while
 * the player is in an online match. An account that signs in with Apple has its Apple token revoked first, in the app
 * (net/auth.js appleRevoke: Apple's sheet once more; closed, nothing is deleted). Then this phone forgets the account
 * (signed out, nothing kept) and the main menu says so. */
export let delState = null;                         // null | 'ask' (the question is up) | 'busy' | { error }
export function askDelete() { delState = 'ask'; render(); }
export function cancelDelete() { if (delState !== 'busy') { delState = null; render(); } }
export async function deleteAccount() {
  if (delState === 'busy' || !acct.user) return;
  delState = 'busy'; busyOn('Deleting account…'); render();
  try {
    if (!(await connectQuiet())) throw { code: 'auth/network-request-failed' };
    let apple = 'none';                                          // an account that signs in with Apple: its Apple token revoked first (net/auth.js appleRevoke)
    try { apple = await appleRevoke(fb); }
    catch (e) { logAuthError(e, 'apple-revoke'); }               // (a revocation that fails is logged; the deletion goes ahead)
    if (apple === 'cancelled') { delState = { error: 'Confirm with Apple to delete your account.' }; busyOff(); render(); return; }
    await call('deleteAccount', {});
  } catch (e) {
    const d = (e && e.details) || {};
    delState = { error: d.playing ? 'Finish or leave your match first.' : /network/.test(String(e && e.code)) ? 'No connection. Check your internet and try again.' : "Couldn't delete the account. Try again." };
    busyOff(); render(); return;
  }
  delState = null;
  pendingLocal([]); holdResume(null);                            // nothing of the account stays on this phone
  await logout();
  busyOff(); setMenuNote(''); render();                         // (back on the main menu, signed out: no note there, December 2026)
}

// Setters for the names other modules reassign (an imported name is read-only there).
export function setAcct(v) { acct = v; }
export function setAfterLogin(v) { afterLogin = v; }
export function setLoginMail(v) { loginMail = v; }
export function setLoginMsg(v) { loginMsg = v; }
export function setLoginPass(v) { loginPass = v; }
export function setUnameDraft(v) { unameDraft = v; }

// A tap on a push notification (net/push.js): a daily game's opens it, a friend request's your profile's Friends page, a challenge's Active Games.
function openFriends(data) {
  if (data && typeof data.game === 'string') {                  // a daily game's notification: that game, asked for as any other way in (a computer game under way is asked about first); a live match under way stays, with a note
    if (state.online && state.online.mode !== 'daily' && !state.winner) { showNotice('Your daily game is in Active Games', 2600); return; }
    guardNew(() => openDaily(data.game)); return;
  }
  if (state.online) return;
  const kind = data && data.kind;
  if (kind === 'news') { state.screen = 'menu'; commit(); return; }   // the admin's What's new: the main menu, where its card shows (ui/news.js; the app coming to the front reads it again, main.js loadConfigs)
  if (kind === 'friend' || kind === 'friended') { openProfile(null, 'menu', null, 'proffriends'); return; }   // a friend request (or one accepted): your profile's Friends page, where it is accepted or declined
  state.screen = kind === 'challenge' || kind === 'dchallenge' ? 'games' : 'friend'; commit();   // a challenge: Active Games, where it is answered
}
