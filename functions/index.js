'use strict';
/* Tic Tac Chaos: the server. Cloud Functions (2nd gen) on the Realtime Database.
 *
 * Accounts: a username is claimed once, unique (case aside), through claimUsername; profiles,
 * ratings, records, the leaderboard and game history are written only here.
 *
 * Matchmaking games (ranked and casual) are run by the server alone. A phone asks for a move with
 * the `move` callable; the server checks that it is that player's turn and that the move is legal
 * (with the page's own engine, src/core and src/games: the same rules), makes every random choice, and writes the public
 * state. Hidden values (words, numbers, codes, cards, the treasure, the ship) stay in the game's
 * `sec` node, which no phone can read; the public state shows them only once the game reveals them.
 * The turn deadline is a server time; when it passes, either phone may ask for the timeout
 * (`timeout`: the turn missed, nothing played for the player), and a scheduled sweep does it every minute
 * for games nobody is watching.
 *
 * Database layout (see database.rules.json):
 *   rooms/{code}           a friend room's lobby: host, players (the two seats), setup, status, game (the match the
 *                          server runs for it, in games/), rematch flags, left. Opened, joined and started through the
 *                          server (openRoom, joinRoom, startRoom); readable by its two players only
 *   users/{uid}            profile: username, joined; the Find Match record (wins, losses, draws, games), the
 *                          friend-code record (friend: { wins, losses, draws, games }), squares won and lost
 *                          per mini-game in all online games (minis: { type: { won, lost } }); rating (unused
 *                          while R.RATINGS_ENABLED is off). Read by its owner and the admin only
 *   profiles/{uid}         the public part of users/{uid} (serverRules.js publicProfile: username, records, squares,
 *                          joined), for any logged-in player; kept in step by profileSync (every write to users/{uid})
 *   usernames/{lowercase}  uid
 *   leaderboard/{uid}      username, rating, record; only players with 5+ ranked games
 *   history/{uid}/{game}   one finished online game, from that player's side (that player and the admin only)
 *   oppStats/{uid}/{opp}   that player's record against one opponent (people with an account, never a bot; that player and the admin only)
 *   queue/match/{uid}      searching players (Find Match is one queue, 30 seconds a turn; 60 in a game that needs it)
 *   active/{uid}           the matchmaking game a player is in
 *   games/{id}/pub         the public game: players, mode, status, state (JSON), result, final (JSON)
 *   games/{id}/sec         the hidden values (JSON): never readable by a phone
 *   games/{id}/dl          the turn deadline (for the sweep); 1 once over and not yet recorded
 *   reacts/{room or game}/{side}  the emoji a player last sent: { e: emoji ID, t: server time }. Only that side writes it,
 *                          one every 2 seconds (database.rules.json); removed with its game (sweep) or room (cleanup)
 *   chat/{game}/{id}       the match's typed messages, the last 50: { s: side, m: text, t }. Written by chatSend alone, read by its
 *                          two players; removed with the game (sweep)
 *   stats/...              anonymous game stats (see statsRules.js): readable by the admin only
 *   statsSeen/match/{id}   a match the stats have counted (its start time, whether start and end were counted)
 *   statsSeen/{d|w|m|a}/{period}/{hash}  a player counted as active in that day, week, month or ever (never readable)
 *   rate/{minute}/{hash}   a caller's writes of one kind that minute (rateOk; never readable, pruned by the sweep)
 *   devicesDay/{YYYY-MM-DD}  new devices seen that day (devlog: at most DEVICES_PER_DAY)
 *   localStats/{uid}       a logged-in player's local record and squares per mini-game (recordLocal; that player only)
 *   localHistory/{uid}/l_{id}  one local match, from player 1's side (that player only)
 *   review/flaggedNames    existing usernames the word list would refuse (scripts/check-usernames.js; admin only)
 *
 * Game stats: every match in every mode is counted. Phones report their local matches through the
 * `track` callable (which checks and trims what it is sent); online matches are counted here, where
 * they are run or saved. The admin is the account with the `admin` custom claim (scripts/make-admin.js).
 *
 * Accounts and their data (App Store guideline 5.1.1, the privacy policy at /privacy.html): any logged-in account is let
 * into what needs one (needAccount; no email verification since December 2026); a player deletes their own account from their profile
 * (deleteAccount: every node of theirs, then the Auth user); the sweep keeps device logs, lastSeen and the alert log
 * 90 days (RETAIN_MS), match logs 30 (matchLogRules.js LOG_KEEP_MS).
 */
const { onCall: callable, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
// Staging (functions/.env.staging, deployed with --project staging): the admin's Staging access switch (config/staging/mode,
// 'open' or 'allowlist'; no value: 'allowlist'). Allowlist: every server call comes only from a tester on the allowlist (the
// `staging` flag stagingAccess puts on the account) or the admin. Open: no gate, every call as on production (each call's own
// checks still hold: a login where production asks one, the admin's powers for the admin alone). The switch is read at most
// every STAGING_MODE_MS, so switching back to Allowlist gates new calls within seconds. Production is never gated.
const STAGING = process.env.TTC_ENV === 'staging';
const STAGING_MODE_MS = 5000;
let stagingMode = { v: 'allowlist', at: 0 };
async function stagingOpen() {
  if (!STAGING) return true;
  if (Date.now() - stagingMode.at > STAGING_MODE_MS) {
    try { const v = (await db.ref('config/staging/mode').get()).val(); stagingMode = { v: v === 'open' ? 'open' : 'allowlist', at: Date.now() }; }
    catch (e) { stagingMode = { v: 'allowlist', at: Date.now() }; }          // (unread: the gate stays, as before the switch)
  }
  return stagingMode.v === 'open';
}
const onStaging = async req => { const t = req.auth && req.auth.token; if (STAGING && !R.stagingAllows(t, false) && !R.stagingAllows(t, await stagingOpen())) throw new HttpsError('permission-denied', 'Staging is for testers on the list'); };
// A warm-up ping ({ warm: true }: the page sends one to the calls a screen is about to need, net/connect.js warm) answers
// at once, before any check or read: it only wakes the function's instance, so the tap that follows skips the cold start.
const onCall = (opts, fn) => callable(opts, async req => { if (req.data && req.data.warm === true) return { warm: true }; await onStaging(req); return fn(req); });
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onValueWritten } = require('firebase-functions/v2/database');
const { onTaskDispatched } = require('firebase-functions/v2/tasks');
const { setGlobalOptions } = require('firebase-functions/v2');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');
const { ServerValue } = require('firebase-admin/database');
const { getFunctions } = require('firebase-admin/functions');   // (not admin.database.ServerValue: the emulator wraps admin.database)
const crypto = require('node:crypto');
const E = require('./src/core/engine.js');   // the engine and every mini-game's rules: the page's own modules (scripts/sync-functions.js copies them here)
const { makePhysics } = require('./src/games/shared/physics-sim.js');
// The Trivia questions (trivia.json, copied here at deploy; from the Open Trivia
// Database, CC BY-SA 4.0). Without the file Trivia is simply never dealt (src/core/match.js: dealable).
try { E.setTriviaBank(require('./trivia.json')); } catch (e) { logger.warn('trivia.json missing: Trivia is not dealt'); }
try { E.setPhysics(makePhysics(require('matter-js'))); } catch (e) { logger.warn('Matter.js missing: Mini Golf, Pool and Bowling are not dealt'); }   // (src/games/shared/physics-sim.js, as the page runs it)
const R = require('./serverRules.js');
const S = require('./statsRules.js');
S.quitTypes(E.TYPES.concat(E.OLD_TYPES));   // (the mini-games a match's quit facts may name)
const B = require('./bots.js');
const ML = require('./matchLogRules.js');
const RED = require('./redlight.js');
const ENV = require('./envRules.js');
const NEWS = require('./news.js');

setGlobalOptions({ region: 'us-central1', maxInstances: 10, memory: '256MiB' });
const cfg = JSON.parse(process.env.FIREBASE_CONFIG || '{}');
const projectId = cfg.projectId || process.env.GCLOUD_PROJECT;
admin.initializeApp({ databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` });   // the project's default database (the emulator too: same name)
const db = admin.database();
// As for the news publisher, this second connection lets the database refuse a stale multi-location write.
// Only the server can assume this identity. Reads and ordinary writes stay on the default connection.
let gameWriter;
function commitGame(up) {
  gameWriter ??= admin.initializeApp({
    ...admin.app().options,
    databaseAuthVariableOverride: { uid: 'ttc-internal-game-writer', token: { staging: true, ttcGameWriter: true } },
  }, 'ttc-game-writer').database();
  return gameWriter.ref().update(up);
}
const writeConflict = e => /permission[_ ]denied/i.test(e.code || e.message);
const premium = require('./premium.js');
let newsWriter;
const newsStore = NEWS.store(db, () => (newsWriter ??= NEWS.writerApp(admin)).database(), Date.now);

const STALE_MS = 15000;          // a searcher that has not checked in for this long has left the queue

const MATCH_GRACE_MS = 6000;     // the first turn's clock starts late: both phones load the board and show the players
const OLD_QUEUES = ['ranked', 'casual30', 'casual60', 'casual180'];   // before Find Match was one queue: left on cancel
const SC_OK = () => E.SUPER_CHAOS_ENABLED || process.env.FUNCTIONS_EMULATOR === 'true';   // Super Chaos (Find Match's queue, a friend room's switch): off for everyone (core/config.js), its code kept; only the tests may still ask for it
const GAME_KEEP_MS = 24 * 3600 * 1000;   // finished games are deleted after a day (their history stays)
// App Check (reCAPTCHA Enterprise on the page: src/net/connect.js): every call carries a token from a real copy of the
// site, and with TTC_APPCHECK=enforce in the project's .env file the server refuses calls without one. Off until the
// keys exist (README: App Check); the database's own enforcement is a console switch.
const APP_CHECK = process.env.TTC_APPCHECK === 'enforce';
const CALL = { cors: true, enforceAppCheck: APP_CHECK };
// Warm instances (December 2026): the calls a player waits on to start and play (startRoom, move, findMatch) keep
// TTC_WARM instances running (functions/.env.<project>: 1 on staging to compare, 0 on production), so the first tap after
// a quiet spell skips the cold start (a new instance loads the engine and every game's rules: 3.4-5 s measured live at
// 256 MiB, against about 70 ms warm). Each costs its idle rate around the clock (CLAUDE.md Latency).
const WARM = Math.max(0, Math.min(3, Number(process.env.TTC_WARM) || 0));
const HOT = WARM ? Object.assign({}, CALL, { minInstances: WARM }) : CALL;
// The alert keys (Twilio, Resend) from Secret Manager (firebase functions:secrets:set TWILIO_SID ...), bound to the
// functions that send alerts once TTC_SECRETS=on in the project's .env file (the deploy's service account needs the
// Secret Manager Admin role for the binding; README: Deploying). admin/secrets on the database is read where a
// secret is not set (or not bound) yet.
// (Defined only once switched on: a defined secret is looked up in Secret Manager at every deploy, API enabled or not.)
const ALERT_SECRETS = process.env.TTC_SECRETS === 'on' ? ['TWILIO_SID', 'TWILIO_TOKEN', 'TWILIO_FROM', 'RESEND_KEY', 'EMAIL_FROM'].map(defineSecret) : [];
const BOUND_SECRETS = ALERT_SECRETS;
const secretValue = p => { try { const v = p ? p.value() : ''; return v && v !== 'unset' ? String(v) : ''; } catch (e) { return ''; } };   // ('unset': the deploy's placeholder until the real key is set)
// Writes from a phone are bounded: at most `max` of one kind (what) by one caller (who) a minute (rate/{minute}/{hash};
// the sweep deletes minutes gone by). False means over the limit.
async function rateOk(what, who, max) {
  const minute = Math.floor(now() / 60000), h = S.hashId(what + ':' + who);
  const r = await db.ref(`rate/${minute}/${h}`).transaction(cur => ((cur || 0) >= max ? undefined : (cur || 0) + 1), undefined, false);
  return r.committed;
}
async function pruneRate(t, up) {
  const old = (await db.ref('rate').orderByKey().endAt(String(Math.floor(t / 60000) - 3)).limitToFirst(20).get()).val() || {};
  for (const k of Object.keys(old)) up[`rate/${k}`] = null;
}
/* ===================== match logs (for debugging: matchLogRules.js) ===================== */
// Events added to a match's log, and its summary in the index (capped: a full log takes no more).
// Without meta (the server's own events in a match it logged from the start): one write, no read.
async function mlog(key, events, meta) {
  events = (events || []).filter(Boolean).map(e => JSON.parse(JSON.stringify(e)));   // (undefined fields dropped)
  if (!ML.keyOk(key) || !events.length) return;
  const t = now(), up = {};
  for (const e of events) up[`matchLogs/${key}/${db.ref().push().key}`] = e;
  if (!meta) {
    const n = (await db.ref(`matchLogIndex/${key}/n`).get()).val() || 0;   // the cap holds here too: a match's log never grows past it
    if (n + events.length > ML.LOG_CAP) return;
    up[`matchLogIndex/${key}/last`] = t; up[`matchLogIndex/${key}/n`] = ServerValue.increment(events.length);
    await db.ref().update(up);
    return;
  }
  const tx = await db.ref(`matchLogIndex/${key}`).transaction(cur => ML.indexMerge(cur, meta, events.length, t), undefined, false);
  if (tx.committed) await db.ref().update(up);
}
const mlogSafe = (key, events, meta) => mlog(key, events, meta).catch(e => logger.error('match log', key, e));

const now = () => Date.now();
const isAnon = req => !req.auth || !req.auth.token || !req.auth.token.firebase || req.auth.token.firebase.sign_in_provider === 'anonymous';
const seedRng = () => E.makeRng(crypto.randomBytes(16).toString('hex'));
function needUid(req) {
  if (!req.auth || !req.auth.uid) throw new HttpsError('unauthenticated', 'Log in first.');
  return req.auth.uid;
}
function needAdmin(req) {
  if (!req.auth || !req.auth.token || req.auth.token.admin !== true) throw new HttpsError('permission-denied', 'For the admin only.');
  return req.auth.uid;
}
// The admin's settings from the dashboard (admin/config): the bots and the empty-queue alert.
async function adminConfig() { return (await db.ref('admin/config').get()).val() || {}; }
// A logged-in account (not a guest): enough to delete the account itself.
function needLogin(req) {
  const uid = needUid(req);
  if (isAnon(req)) throw new HttpsError('unauthenticated', 'Log in first.');
  return uid;
}
// An account let into what needs one (Find Match, hosting, the username, the records): any logged-in account. Email
// verification was removed (December 2026): an email-and-password account goes straight in, unverified ones from before too.
async function needAccount(req) {
  return needLogin(req);
}
// The client that sent a call (its version and platform: src/core/client.js, src/net/connect.js call), and the admin's oldest
// version still allowed to play on each platform (config/clients { web, ios }; read afresh after 20 s). A client below its
// platform's minimum is refused a new match (Find Match, a friend room's opening, joining or start) with { update: true }:
// the page shows "Please update" (a match already under way plays on to its end).
const clientOf = req => E.normClient(req && req.data && req.data.client);
let minsAt = 0, minsNow = {};
async function clientMins() {
  if (now() - minsAt > 20000 || process.env.FUNCTIONS_EMULATOR === 'true') { minsNow = E.normMins((await db.ref('config/clients').get()).val()); minsAt = now(); }   // (the emulator: afresh, its tests change it between calls)
  return minsNow;
}
async function needCurrent(req) {
  const c = clientOf(req);
  if (E.needsUpdate(c, await clientMins())) throw new HttpsError('failed-precondition', 'Please update the game to keep playing.', { update: true });
  return c;
}
// The oldest version that may start a game against a person (December 2026, Jared; config/online { web, ios }, the admin's
// Minimum app version card): a client below it is refused every new match with people, { update: true, online: true }, and keeps
// the computer, Same phone, Practice and the matches already under way (config/clients, above, stops it altogether). The page
// shows "Update to play people" (ui/update.js); an app from before 1.54.0 knows only `update` and shows "Please update".
let onlineAt = 0, onlineNow = {};
async function onlineMins() {
  if (now() - onlineAt > 20000 || process.env.FUNCTIONS_EMULATOR === 'true') { onlineNow = E.normMins((await db.ref('config/online').get()).val()); onlineAt = now(); }
  return onlineNow;
}
const tooOldOnline = async c => E.needsUpdate(c, await onlineMins());
async function needOnline(c) {
  if (await tooOldOnline(c)) throw new HttpsError('failed-precondition', 'Please update the game to play other people.', { update: true, online: true });
  return c;
}
const needCurrentOnline = async req => needOnline(await needCurrent(req));
function gameId(v) {
  if (typeof v !== 'string' || !/^[-\w]{8,40}$/.test(v)) throw new HttpsError('invalid-argument', 'No such game.');
  return v;
}
const sideOf = (pub, uid) => (pub.players.X.uid === uid ? 'X' : pub.players.O.uid === uid ? 'O' : null);
const parse = s => (typeof s === 'string' ? JSON.parse(s) : s || {});
// A Classic match's sides (games/{id}/sides/{side}: each side's own parts of the race squares, core/race.js), parsed; and packed for the node.
const sidesOf = cur => ({ X: parse(cur && cur.sides && cur.sides.X), O: parse(cur && cur.sides && cur.sides.O) });
const packSides = sides => ({ X: JSON.stringify((sides && sides.X) || {}), O: JSON.stringify((sides && sides.O) || {}) });

/* ===================== stats ===================== */
// Play is kept as rows (statsRules.js: mfacts/{day}/{id} a match, finds/{day}/{id} a Find Match search, devices/ and
// devlog/ a device and its events): the admin dashboard counts over them (src/admin/metrics.js). No counters are kept.
const factPath = (t0, id) => `mfacts/${S.periodKeys(t0).d}/${id}`;
const factSafe = p => p.catch(e => logger.error('match row', e));
// A match's row gains what its end adds (statsRules.js factEnd), as paths for a multi-path update.
function factEndPaths(t0, id, sum, ms, t, own, up) {
  up = up || {};
  for (const [k, v] of Object.entries(S.factEnd(sum, ms, t))) up[`${factPath(t0, id)}/${k}`] = v;
  if (own) up[`${factPath(t0, id)}/own`] = true;
  return up;
}
// The turns people just took, added to the match's row under today (statsRules.js turnsTaken). created: the match's start.
async function countTurns(created, id, events, t) {
  const n = S.turnsTaken(events), up = {};
  for (const s of ['X', 'O']) if (n[s]) up[s] = ServerValue.increment(n[s]);
  if (Number.isFinite(created) && Object.keys(up).length) await db.ref(`${factPath(created, id)}/td/${S.periodKeys(t).d}`).update(up);
}
// ----- owner devices (devmeta/: statsRules.js metaFor) -----
// The entries, read afresh after 10 s (the emulator: every time, its tests change them); an owner device by its hash; an
// account counts as the owner's when it is an admin or the device it was last seen on (lastDev/{uid}, from every devlog
// and markDevice call) is an owner device.
let metaAt = 0, metaNow = {};
async function devMeta() {
  if (now() - metaAt > 10000 || process.env.FUNCTIONS_EMULATOR === 'true') { metaNow = (await db.ref('devmeta').get()).val() || {}; metaAt = now(); }
  return metaNow;
}
async function ownerDev(h) { return !!h && S.ownerOf(await devMeta(), h); }
async function ownerUid(uid) {
  if (!uid) return false;
  if (await isAdminUser(uid)) return true;
  return ownerDev((await db.ref(`lastDev/${uid}`).get()).val());
}
const anyOwner = async uids => (await Promise.all(uids.filter(Boolean).map(ownerUid))).some(Boolean);
// A device marked as the owner's: why 'admin' (it signed in to an admin account) only where it has no entry yet (a switch
// the admin turned off on the Devices page stays off); 'self' and 'link' (asked for on the device) always.
async function markOwner(h, why) {
  const t = now();
  await db.ref(`devmeta/${h}`).transaction(cur => {
    if (why === 'admin' && cur) return undefined;
    return Object.assign({}, cur || {}, { ex: true, why: (cur && cur.why) || why, at: (cur && cur.at) || t });
  }, undefined, false);
  metaAt = 0;
}
// An account's own last activity (lastSeen/{uid}) moves on.
async function seenNow(ids, t) {
  const seen = {};
  for (const id of new Set(ids.filter(x => typeof x === 'string' && x.startsWith('u:')))) seen[`lastSeen/${id.slice(2)}`] = t;
  if (Object.keys(seen).length) await db.ref().update(seen);
}
// A match counted once: statsSeen/match/{id} holds its start time and whether its start and end were counted.
async function claimMatch(id, field, t) {
  let prev = null;
  const r = await db.ref(`statsSeen/match/${id}`).transaction(cur => {
    prev = cur;
    if (cur && (cur[field] || (field === 's' && cur.e))) return undefined;   // (an end counted first counted the start with it)
    return Object.assign({ t0: t }, cur || {}, { [field]: 1, s: 1 });
  }, undefined, false);
  return r.committed ? { prev } : null;
}
// A phone reports a local match (two people, vs the computer, computer vs computer) starting or
// ending, or an account logging in. Clients cannot write the stats themselves.
/* ===================== staging's allowlist ===================== */
// The emails the admin lets into staging (admin/staging/allow/{key}: { email }, the admin page's Staging access).
const allowKey = email => String(email || '').trim().toLowerCase().replace(/[.#$\[\]\/]/g, ',');
async function allowed(email) { return !!email && (await db.ref('admin/staging/allow/' + allowKey(email)).get()).exists(); }
async function setStagingFlag(uid, on) {
  const u = await admin.auth().getUser(uid), claims = Object.assign({}, u.customClaims || {});
  if (!!claims.staging === on) return false;
  if (on) claims.staging = true; else delete claims.staging;
  await admin.auth().setCustomUserClaims(uid, claims);
  if (!on) await admin.auth().revokeRefreshTokens(uid);        // taken off the list: signed out within the hour
  return true;
}
// The gate's question (src/net/accounts.js): is this account on the list? Yes: the flag goes on it (the page refreshes its token).
exports.stagingAccess = callable(CALL, async req => {
  if (!STAGING) return { ok: true };
  if (await stagingOpen()) return { ok: true, open: true };     // Open: anyone, logged in or not (no flag needed)
  const t = req.auth && req.auth.token;
  if (!t || (t.firebase && t.firebase.sign_in_provider === 'anonymous')) return { ok: false, reason: 'login' };
  if (t.admin === true || t.staging === true) return { ok: true };
  if (!(await allowed(t.email))) return { ok: false, reason: 'denied' };
  await setStagingFlag(req.auth.uid, true);
  return { ok: true, refresh: true };
});
// An email taken off the list: that account loses the flag at once.
exports.stagingAllowChanged = onValueWritten({ ref: '/admin/staging/allow/{key}' }, async event => {
  if (!STAGING || event.data.after.exists()) return;
  const before = event.data.before.val(), email = before && before.email;
  if (!email) return;
  try { const u = await admin.auth().getUserByEmail(email); if (!(u.customClaims && u.customClaims.admin)) await setStagingFlag(u.uid, false); }
  catch (e) { if (e.code !== 'auth/user-not-found') logger.error('staging allowlist', e); }
});

// New release (December 2026): the moment a game was released, releaseAt/{type} (ms; public read, the server's alone), for
// the Game lineup's "New release" tape (core/games.js newReleaseOn). Any write that turns releases/{type} on (the admin's
// switch, a release date's sweep, a copy between environments, set-releases.js) stamps it; off removes it. The other nodes
// under releases (soon, leaving, platform…) are not games and are passed over.
exports.releaseAtSync = onValueWritten({ ref: '/releases/{type}' }, async event => {
  const t = event.params.type;
  if (!E.TYPES.includes(t)) return;
  const v = E.releaseAtWrite(event.data.before.val(), event.data.after.val(), now());
  if (v !== undefined) await db.ref(`releaseAt/${t}`).set(v);
});

// Out of lineup (December 2026, Jared): the moment a released game left the lineup, outLineup/{type} (ms; public read; the
// admin may also set or clear it): premium members may still play it (core/games.js vaultOn). Released again: cleared.
exports.outLineupSync = onValueWritten({ ref: '/releases/{type}' }, async event => {
  const t = event.params.type;
  if (!E.TYPES.includes(t)) return;
  const cur = (await db.ref(`outLineup/${t}`).get()).val();
  const v = E.outLineupWrite(t, event.data.before.val(), event.data.after.val(), Date.parse(event.time) || now(), cur);
  if (v !== undefined) await db.ref(`outLineup/${t}`).set(v);
  if (v === null) await db.ref(`releases/ready/${t}`).remove();   // released, by any path: Ready for release is done with
});
// The out-of-lineup games a chooser may pick (a challenge, a code, the room it opens): a premium member's while premium
// is launched (features/premium; the admin already picks any game: allowedTypes). [] for anyone else.
async function vaultOf(uid, admin, rel) {
  if (admin || !uid) return [];
  const [live, prem, out] = await Promise.all([db.ref('features/premium').get(), db.ref(`premium/${uid}`).get(), db.ref('outLineup').get()]);
  if (live.val() !== true || !premium.premiumOn(prem.val(), now())) return [];
  return E.vaultTypes(rel || await releasesNow(), out.val() || {});
}
const withVault = (allowed, vault) => (vault && vault.length ? allowed.concat(vault.filter(t => !allowed.includes(t))) : allowed);
// Only effective global lineup changes count. Retried and out-of-order events keep the original timestamp.
exports.lineupReleaseHistory = onValueWritten({ ref: '/releases/{type}', retry: true }, async event => {
  const { type } = event.params;
  if (!E.TYPES.includes(type)) return;
  const before = E.isReleased(type, { [type]: event.data.before.val() });
  const on = E.isReleased(type, { [type]: event.data.after.val() });
  if (before === on) return;
  const key = Buffer.from(event.id).toString('base64url');
  await db.ref(`admin/lineupHistory/${type}/${key}`).set({ at: Date.parse(event.time), on });
});

// Public badge. Re-read the current membership even if this event was delivered late.
exports.proSync = onValueWritten({ ref: '/premium/{uid}' }, event => premium.syncPro(db, event.params.uid));

// A caller's own id for the limits: the account, or the signed-in guest (a phone signs in, anonymously at least, before
// it reports anything: no login, no write).
const TRACK_PER_MIN = 30, DEVLOG_PER_MIN = 60, DEVICES_PER_DAY = 20000, DEVICES_WARN = 0.8;   // new devices a day: a circuit breaker for a script making up ids (December 2026: 500 → 20,000, the admin alerted at 80% and at the cap; to go once App Check is on)
exports.track = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {}, t = now();
  if (!(await rateOk('track', uid, TRACK_PER_MIN))) throw new HttpsError('resource-exhausted', 'Too many reports.');
  const who = !isAnon(req) ? 'u:' + req.auth.uid : S.idOk(d.dev) ? 'd:' + d.dev : null;
  const h = S.idOk(d.dev) ? S.devHash(d.dev) : null, cl = clientOf(req);
  const own = !!(req.auth.token && req.auth.token.admin === true) || (!!h && await ownerDev(h));   // the owner's (an admin, or an owner device): its match rows are marked
  if (d.ev === 'login') {
    if (isAnon(req)) return { ok: false };
    if (h) await db.ref(`devlog/${h}/n${t.toString(36)}`).set({ t, ev: 'login' }).catch(() => {});   // (a sign-in, with the device's events)
    await seenNow([who], t);
    return { ok: true };
  }
  if (!S.CLIENT_MODES.includes(d.mode) || !S.idOk(d.id)) throw new HttpsError('invalid-argument', 'Not a match.');
  const id = 'l_' + d.id;
  const me = [{ s: d.mode === 'cpu' ? d.side : undefined, u: isAnon(req) ? undefined : req.auth.uid, h, pl: cl.p, cv: cl.v }];   // the one phone it is played on (against the computer: its player's side)
  const start = t0 => S.factStart(d.mode, t0, me, { timer: 'none', own, sc: d.mode === 'chaos', su: S.factSetup({ ...d.setup, by: 'local' }, E.TYPES) });   // (the one phone chose the setup, including reports from older apps)
  if (d.ev === 'start') {
    if (!(await claimMatch(id, 's', t))) return { ok: true, seen: true };
    await db.ref(factPath(t, id)).update(start(t));
  } else if (d.ev === 'end') {
    const sum = S.checkEnd(d, E.TYPES.concat(E.OLD_TYPES));         // a match from before may still hold a Dice race
    if (!sum) throw new HttpsError('invalid-argument', 'Not a match.');
    const c = await claimMatch(id, 'e', t);
    if (!c) return { ok: true, seen: true };
    const started = !!(c.prev && c.prev.s), ms = started ? t - c.prev.t0 : Number(d.ms), t0 = started ? c.prev.t0 : t - (Number.isFinite(ms) && ms > 0 && ms <= S.MAX_MS ? ms : 0);
    await db.ref(factPath(t0, id)).update(Object.assign(started ? {} : start(t0), { q: null }, S.factEnd(sum, ms, t), own ? { own: true } : {}));   // (a start never reported: its row is made now; quit facts from a time in the background go unless the end brings its own)
  } else if (d.ev === 'quit') {                                    // a local match sent to the background part way (net/tracking.js quitHide): its quit facts kept on the row until it ends, so a player who never comes back still says why
    const q = S.checkQuit(d.q), seen = (await db.ref(`statsSeen/match/${id}`).get()).val();
    if (!q || !seen || seen.e || !Number.isFinite(seen.t0)) return { ok: true, seen: true };
    await db.ref(`${factPath(seen.t0, id)}/q`).set(q);
  } else throw new HttpsError('invalid-argument', 'Not an event.');
  await seenNow([who], t);
  return { ok: true };
});

// Playtest activity, with or without an account: a device's app opens and matches (statsRules.js:
// checkDev). The device is its browser's random id, hashed; the tester tag comes from the link it was
// first opened with (?t=sam) and is kept from the first event that carries one. A logged-in player's
// event also moves their account's last activity on (lastSeen), which stays apart from the device.
const DEV_CAP = 20000;                                         // events kept per device: enough for any playtest
exports.devlog = onCall(Object.assign({ secrets: BOUND_SECRETS }, CALL), async req => {
  const uid = needUid(req), t = now(), c = S.checkDev(req.data, t);
  if (!c) throw new HttpsError('invalid-argument', 'Not an event.');
  if (!(await rateOk('devlog', uid, DEVLOG_PER_MIN))) throw new HttpsError('resource-exhausted', 'Too many events.');
  const adminCall = !!(req.auth.token && req.auth.token.admin === true);
  if (adminCall && !S.metaFor(await devMeta(), c.h)) await markOwner(c.h, 'admin');   // a device signed in to an admin account: the owner's, for good (logged out or a guest later)
  await db.ref(`lastDev/${uid}`).set(c.h).catch(() => {});        // the device this account (or guest) was last seen on: its matches are the owner's when it is
  if (c.ev.ev === 'mlog') { await clientLog(c, t); return { ok: true }; }   // (for the match's log only, not the device's)
  const seen = (await db.ref(`devices/${c.h}/n`).get()).val();
  if (seen >= DEV_CAP) return { ok: false };
  if (seen == null) {                                             // a device never seen: so many new ones a day, no more (a loop making up ids stops here)
    const dk = S.periodKeys(t).d;
    const day = await db.ref(`devicesDay/${dk}`).transaction(cur => ((cur || 0) >= DEVICES_PER_DAY ? undefined : (cur || 0) + 1), undefined, false);
    if (!day.committed) { await opsAlert(`devices-cap-${dk}`, 'New-device cap reached', `Tic Tac Chaos: ${DEVICES_PER_DAY} new devices today (${dk}): the cap is reached, so new devices' play logs are not kept until tomorrow (their games are unaffected). If this is real traffic, raise DEVICES_PER_DAY in functions/index.js or turn App Check on.`).catch(e => logger.error('ops alert', e)); return { ok: false }; }
    if (day.snapshot.val() === Math.ceil(DEVICES_PER_DAY * DEVICES_WARN)) await opsAlert(`devices-warn-${dk}`, 'New devices near the cap', `Tic Tac Chaos: ${day.snapshot.val()} new devices today (${dk}), ${Math.round(DEVICES_WARN * 100)}% of the daily cap of ${DEVICES_PER_DAY}. Past it, new devices' play logs are not kept until tomorrow.`).catch(e => logger.error('ops alert', e));
  }
  const tx = await db.ref(`devlog/${c.h}/${c.k}`).transaction(cur => (cur ? undefined : c.ev), undefined, false);
  if (!tx.committed) return { ok: true, seen: true };          // sent before (a retry or a reload)
  await clientLog(c, t);
  await db.ref(`devices/${c.h}`).transaction(cur => {
    const d = cur || {};
    d.first = Math.min(d.first || t, t); d.last = Math.max(d.last || 0, t); d.n = (d.n || 0) + 1;
    if (!d.tag && c.tag) d.tag = c.tag;
    if (c.ev.p) { d.p = c.ev.p; d.cv = c.ev.cv || null; }        // the client it last opened (web or ios, its version)
    if (!isAnon(req) && (!d.u || d.u[uid] || Object.keys(d.u).length < 20)) d.u = Object.assign({}, d.u || {}, { [uid]: t });   // the accounts signed in on it (the Devices page's usernames; at most 20)
    return d;
  }, undefined, false);
  if (!isAnon(req)) await db.ref(`lastSeen/${req.auth.uid}`).set(t);
  return { ok: true };
});

// "Report a problem" (December 2026): from the in-game menu and from Settings (outside a match too). The phone shows
// "Thanks" only once this answers ok: the report kept (reports/{id}, the admin's Overview; 90 days), the match flagged
// in its log when there was one (the Match inspector), and the admin alerted (opsAlert: the dashboard's alert channels,
// email and/or SMS), at most REPORT_ALERTS a day (after that one alert says more are waiting on the dashboard).
const REPORT_PER_MIN = 3, REPORT_ALERTS = 40;
exports.report = onCall(Object.assign({ secrets: BOUND_SECRETS }, CALL), async req => {
  const uid = needUid(req), t = now(), r = S.checkReport(req.data, t);
  if (!r) throw new HttpsError('invalid-argument', 'Not a report.');
  if (!(await rateOk('report', uid, REPORT_PER_MIN))) return { ok: false, reason: 'rate' };
  const id = `${t.toString(36)}-${r.o}`;
  const rec = Object.assign({ uid, at: t }, r); delete rec.t; delete rec.o;
  // Fast (December 2026, Jared: about 5 s to send): the report kept and its match flagged together, and the answer goes
  // as soon as both are in; who sent it, the day's count and the email or SMS (the slow part) are the trigger's below.
  const dev = r.h.slice(0, 10), flag = r.g && ML.keyOk(r.g);
  const [made] = await Promise.all([
    db.ref(`reports/${id}`).transaction(cur => (cur ? undefined : rec), undefined, false),
    flag ? mlogSafe(r.g, [{ t, k: 'report', note: r.note || undefined, v: r.v || undefined, s: r.s || undefined, dev, src: 'cli' }], { mode: r.mode, dev, ver: r.v, report: { t, note: r.note } }) : null,
  ]);
  if (!made.committed) return { ok: true, seen: true };          // sent before (a retry)
  return { ok: true };
});
// The admin alerted for each report kept (reports/{id} made by `report` above): never for its deletion (the sweep, the
// launch reset) or a rewrite.
exports.reportAlert = onValueWritten(Object.assign({ ref: '/reports/{id}' }, { secrets: BOUND_SECRETS }), async event => {
  if (event.data.before.exists() || !event.data.after.exists()) return;
  const id = event.params.id, r = event.data.after.val() || {};
  let anon = false;
  try { const u = await admin.auth().getUser(r.uid); anon = !(u.providerData && u.providerData.length); } catch (e) { anon = true; }
  const who = anon ? 'a guest' : (await usernameOf(r.uid)) || 'a player without a username';
  const env = projectId === 'tic-tac-chaos' ? 'production' : 'staging';
  const dk = S.periodKeys(r.at || now()).d;
  const day = await db.ref(`reportsDay/${dk}`).transaction(cur => (cur || 0) + 1, undefined, false);
  const n = day.snapshot.val() || 0;
  try {
    if (n <= REPORT_ALERTS) await opsAlert(`report-${id}`, 'Problem report', S.reportText(r, who, env), { also: [SUPPORT_EMAIL] });   // (the support mailbox too)
    else if (n === REPORT_ALERTS + 1) await opsAlert(`reports-many-${dk}`, 'More problem reports', `Tic Tac Chaos (${env}): more than ${REPORT_ALERTS} problem reports today (${dk}); the rest are on the admin's Overview.`, { also: [SUPPORT_EMAIL] });
  } catch (e) { logger.error('report alert', e); }               // (the report is kept either way: the dashboard has it)
});

// A device marked as the owner's (December 2026), asked for on the device itself (src/net/owner.js): why 'admin' (the page
// noticed an admin account: also done by devlog) or 'self' (Settings' Mark this device as mine), both for an admin account
// only; 'link' (the owner link, ?owner=<token>: no login needed, a guest's anonymous sign-in is enough) with the admin's token
// (admin/ownerToken, set on the Devices page). Answers the device's short ID.
const MARK_PER_MIN = 10;
const sameToken = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
exports.markDevice = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {};
  if (!S.idOk(d.dev) || !['admin', 'self', 'link'].includes(d.why)) throw new HttpsError('invalid-argument', 'Not a device.');
  if (!(await rateOk('mark', uid, MARK_PER_MIN))) throw new HttpsError('resource-exhausted', 'Too many.');
  const h = S.devHash(d.dev);
  if (d.why === 'link') {
    const tok = (await db.ref('admin/ownerToken').get()).val();
    if (typeof tok !== 'string' || tok.length < 16 || typeof d.token !== 'string' || !sameToken(tok, d.token)) return { ok: false, reason: 'token' };
  } else if (!(req.auth.token && req.auth.token.admin === true)) throw new HttpsError('permission-denied', 'For the admin only.');
  await markOwner(h, d.why);
  await db.ref(`lastDev/${uid}`).set(h);
  return { ok: true, short: h.slice(0, 8) };
});

/* ===================== accounts ===================== */
// A full CPU (December 2026): a new account waits on this call, nearly always a cold start (it is called once an account);
// at the default 0.167 vCPU the engine's load alone took seconds. The page also wakes it as the login screen opens
// (src/net/accounts.js warmAccount), so the player's Save is usually answered warm.
exports.claimUsername = onCall(Object.assign({ cpu: 1 }, CALL), async req => {
  const uid = await needAccount(req);
  const name = String((req.data && req.data.username) || '').trim(), src = S.tagOk(req.data && req.data.tag) ? req.data.tag : null;
  const problem = R.usernameProblem(name);
  if (problem) return { ok: false, reason: problem };
  const [haveS, locS] = await Promise.all([db.ref(`users/${uid}/username`).get(), db.ref(`localStats/${uid}`).get()]);   // (localStats: for the first profile, below)
  const have = haveS.val();
  if (have) return have === name ? { ok: true, username: have } : { ok: false, reason: 'You already have a username' };
  const lower = name.toLowerCase();
  const claim = await db.ref(`usernames/${lower}`).transaction(cur => (cur === null || cur === uid ? uid : undefined), undefined, false);
  if (!claim.committed) return { ok: false, reason: 'That username is taken' };
  const made = await db.ref(`users/${uid}`).transaction(cur => {
    if (cur && cur.username) return undefined;
    return Object.assign({ username: name, rating: R.START_RATING, wins: 0, losses: 0, draws: 0, games: 0, joined: now() }, src ? { src } : {});   // (src: the ?t= tag the phone first opened with: where this player came from)
  }, undefined, false);
  if (!made.committed) { await db.ref(`usernames/${lower}`).remove(); return { ok: false, reason: 'You already have a username' }; }
  await db.ref(`profiles/${uid}`).set(R.publicProfile(made.snapshot.val(), locS.val()));   // the first public profile in one write, from the account just made (the profileSync trigger then checks it against the account as it is: syncProfile)
  // Covers signups from older clients too. Login will retry if Auth is temporarily unavailable.
  await premium.syncEarly(db, uid).catch(e => logger.error('signup premium', e.code));
  return { ok: true, username: name };
});

/* ===================== public profiles ===================== */
// users/{uid} is its owner's (and the admin's) to read; what other players may see of them is profiles/{uid}
// (R.publicProfile: the username, the records, the squares per mini-game, the join date). Written here after
// every write that changes it (claimUsername, finishGame) and, for every other write (the back-fills, the admin's
// scripts), by the trigger below; scripts/backfill-profiles.js writes the first one for every account from before.
// The profile is always made from the account as it is now, never from a trigger's snapshot: a trigger delivered late
// once wrote an older record over a newer one. After writing, the account is read again and the write repeated if it
// moved on meanwhile, so the last sync to finish always leaves the current record. No write when nothing public changed.
// A player's stats page (users/{uid}/ps, src/core/playerstats.js): one match added, as a transaction (two ends at once).
// `also`: the one kept beside it for its kind ('pso' an online match against a person, 'psl' vs Computer), or none.
async function psAdd(uid, entry, also) {
  if (!uid || !entry) return;
  for (const k of also ? ['ps', also] : ['ps']) {
    try { await db.ref(`users/${uid}/${k}`).transaction(cur => E.addEntry(cur, entry)); } catch (e) { logger.warn(k, uid, e && e.message); }
  }
}
async function syncProfile(uid) {
  try {
    const pub = async () => { const [u, loc] = await Promise.all([db.ref(`users/${uid}`).get(), db.ref(`localStats/${uid}`).get()]); return R.publicProfile(u.val(), loc.val()); };
    let p = await pub();
    for (let i = 0; i < 4; i++) {
      const have = (await db.ref(`profiles/${uid}`).get()).val();
      if (JSON.stringify(have || null) !== JSON.stringify(p)) await db.ref(`profiles/${uid}`).set(p);
      const now = await pub();
      if (JSON.stringify(now) === JSON.stringify(p)) return;
      p = now;
    }
  } catch (e) { logger.error('profile sync', uid, e); }
}
exports.profileSync = onValueWritten({ ref: '/users/{uid}' }, event => syncProfile(event.params.uid));

/* ===================== deleting an account ===================== */
// A player deletes their own account from their profile (App Store guideline 5.1.1(v)): refused while they are in an
// online match (Find Match, or a friend room's match: finish or leave it first), else every node of theirs goes, the
// username is freed, and the Firebase Auth user is deleted. Other players' records of games against them stay (their
// own history and tallies); the stats count the deletion (deletedAccounts) and the log holds a hash, never who.
const ALL_QUEUES = () => OLD_QUEUES.concat(Object.keys(R.QUEUES));
// The friend rooms a player is seated in (by either seat; rooms live a day).
async function roomsOf(uid) {
  const out = {};
  for (const s of ['X', 'O']) Object.assign(out, (await db.ref('rooms').orderByChild(`players/${s}/uid`).equalTo(uid).limitToFirst(20).get()).val() || {});
  return out;
}
exports.deleteAccount = onCall(CALL, async req => {
  const uid = needLogin(req), t = now();
  const busy = () => { throw new HttpsError('failed-precondition', 'Finish or leave your match first.', { playing: true }); };
  if (await activeGame(uid)) busy();
  const rooms = await roomsOf(uid);
  for (const room of Object.values(rooms)) {                        // (every refusal first: nothing is resigned for a deletion that is then refused)
    if (room.status !== 'playing' || !room.game || room.kind === 'daily') continue;
    if ((await db.ref(`games/${room.game}/pub/status`).get()).val() === 'playing') busy();
  }
  for (const [gid, g] of Object.entries((await db.ref(`daily/${uid}`).get()).val() || {})) if (g && !g.over) await changeGame(gid, uid, (rec, side) => E.applyOnlineResign(rec, side), 'resign').catch(e => logger.warn('daily resign', gid, e && e.message));   // (daily games: resigned, never in the way of deleting; the other player keeps the win)
  const up = {};
  for (const [code, room] of Object.entries(rooms)) {               // a lobby left behind: the host's room goes, a guest's seat is freed (a match over: the sweep's)
    if (room.status !== 'lobby') continue;
    if (room.host === uid) { up[`rooms/${code}`] = null; up[`presence/${code}`] = null; up[`reacts/${code}`] = null; }
    else { const s = roomSide(room, uid); if (s) { up[`rooms/${code}/players/${s}`] = null; up[`presence/${code}/${s}`] = null; } }
  }
  const name = await usernameOf(uid);
  if (name && (await db.ref(`usernames/${name.toLowerCase()}`).get()).val() === uid) up[`usernames/${name.toLowerCase()}`] = null;
  for (const key of ALL_QUEUES()) up[`queue/${key}/${uid}`] = null;
  for (const node of ['users', 'profiles', 'history', 'oppStats', 'localStats', 'localHistory', 'lastSeen', 'active', 'leaderboard', 'prefs', 'templates', 'skill', 'daily', 'dailyQueue', 'lbMine', 'lbTrend', 'lbAll', 'premium', 'pro', 'gear', 'gearKeep', 'color', 'words', 'gameRates']) up[`${node}/${uid}`] = null;
  for (const wk of E.voteWeeks(now())) up[`voteBallot/${wk}/${uid}`] = null;   // (weekly votes: the ballots of the votes still to count; the counts stay)
  up[`lbWeek/${E.lbWeek(now())}/${uid}`] = null;   // (the leaderboard: this week's row; past weeks' rows go with the sweep after 8 weeks, pruneRetained)   // (skill: the hidden rating)   // (templates: the admin's game templates go with the account)
  up[`lbRev/${uid}`] = null;
  up[`review/flaggedNames/names/${uid}`] = null;
  up[`applePremium/accounts/${uid}`] = null;
  await pushStore.removeAccount(uid);
  await socialGoneUp(uid, up);                                         // (friends, requests, blocks, challenges and push tokens: both sides' halves)
  await db.ref().update(up);
  await admin.auth().deleteUser(uid).catch(e => { if (e.code !== 'auth/user-not-found') throw e; });
  // Close the window for an in-flight purchase or backfill between database cleanup and Auth deletion.
  await db.ref().update({ [`premium/${uid}`]: null, [`pro/${uid}`]: null, [`gear/${uid}`]: null, [`color/${uid}`]: null, [`applePremium/accounts/${uid}`]: null });
  await pushStore.removeAccount(uid);
  logger.info('account deleted', { h: S.hashId('u:' + uid) });
  return { ok: true };
});

/* ===================== matchmaking ===================== */
// Find Match: joins the queue (or stays in it), pairs whoever can be paired, and answers with the
// game once there is one. The phone calls it every few seconds while searching, which keeps its place
// and lets the rating range widen; Cancel leaves the queue.
// Searching alone (no other live searcher): after a few seconds the admin is alerted (when alerts are on). About 20 s
// in, the search screen offers the computer (December 2026): a call with { bot: true } pairs the player with a free
// bot, shown in the game as "Computer" (its seat marked bot) and never counted on the Find Match record. Nobody is
// ever paired with a bot unasked. Anyone else searching meanwhile is paired with them as usual first.
exports.findMatch = onCall(Object.assign({ secrets: BOUND_SECRETS }, HOT), async req => {
  const uid = await needAccount(req), client = await needCurrent(req);
  const isAdmin = !!(req.auth.token && req.auth.token.admin === true);
  if (!isAdmin && (await db.ref('features/findMatchAdmin').get()).val() === true) throw new HttpsError('permission-denied', 'Find Match is not open yet.');   // (the launch lineup, December 2026: Find Match the admin's alone while this is on; scripts/set-releases.js findAdmin1)
  const key = R.queueKey(req.data && req.data.mode, SC_OK());   // Classic (the Super Chaos queue: kept as code, for the tests)
  const prof = (await db.ref(`users/${uid}`).get()).val();
  if (!prof || !prof.username) throw new HttpsError('failed-precondition', 'Pick a username first.');
  // The entry first, then the active game: a pairing that removes the entry writes the active game in the
  // same update, so if the entry is gone by the transaction below, one of the two reads shows why.
  const prev = (await db.ref(`queue/${key}/${uid}`).get()).val();
  const skill = (await db.ref(`skill/${uid}`).get()).val();      // the hidden skill rating (serverRules.js pairBySkill): pairing alone, never sent
  const act = await activeGame(uid);
  if (act) return matchedOf(act);
  if (!(prev && prev.game)) await needOnline(client);             // (a match already made goes on)
  if (!(await findMatchOn())) {                                 // switched off on the admin page: out of the queue, nobody new is paired
    let paired = null;
    await db.ref(`queue/${key}/${uid}`).transaction(cur => { paired = cur && cur.game ? { game: cur.game, side: cur.side } : null; return paired ? undefined : null; }, undefined, false);
    if (paired) { await createGame(key, paired.game).catch(() => {}); return Object.assign({ status: 'matched' }, paired); }   // paired just before the switch: that game goes on
    throw new HttpsError('failed-precondition', 'Find Match is not available at this time.', { off: true });
  }
  for (const other of OLD_QUEUES.concat(Object.keys(R.QUEUES).filter(k => k !== key))) await leaveQueue(other, uid);   // (from an older page, or the other queue)
  const conf = await adminConfig(), ac = B.alertConfig(conf);
  const wantBot = !!(req.data && req.data.bot === true);          // the player took the search screen's offer (about 20 s in): the computer, labelled as such
  const free = wantBot && prev && !prev.game ? await freeBots() : [];
  let made = [], mine = null, alone = false, entry = null, botGame = null, vanished = false, waits = [];
  await db.ref(`queue/${key}`).transaction(cur => {
    made = []; mine = null; alone = false; botGame = null; vanished = false; waits = [];
    const t = now(), q = cur || {};
    // Our entry was there a moment ago and is gone: paired and the game made since (or cancelled meanwhile).
    // Never put it back, or the player would wait in the queue while in a game.
    if (!q[uid] && prev && (prev.game || t - prev.seen <= STALE_MS)) { vanished = true; return cur === null ? null : undefined; }
    for (const [u, e] of Object.entries(q)) if (!e || (!e.game && t - e.seen > STALE_MS)) delete q[u];
    const me = q[uid] || { since: t };
    q[uid] = Object.assign(me, { name: prof.username, seen: t, rec: recordOf(prof), client, skill: Number.isFinite(skill) ? skill : R.SKILL_START }, R.RATINGS_ENABLED ? { rating: prof.rating } : {});
    for (const [a, b] of (R.RATINGS_ENABLED ? R.pairQueue(q, t) : R.pairBySkill(q, t))) {
      const id = db.ref('games').push().key, xFirst = crypto.randomInt(2) === 0;
      q[a] = Object.assign(q[a], { game: id, side: xFirst ? 'X' : 'O', vs: b, at: t });
      q[b] = Object.assign(q[b], { game: id, side: xFirst ? 'O' : 'X', vs: a, at: t });
      made.push({ id, a, b });
      waits.push(['people', t - q[a].since, a], ['people', t - q[b].since, b]);
    }
    if (!q[uid].game) {
      alone = !Object.entries(q).some(([u, e]) => u !== uid && e && !e.game);
      if (wantBot && free.length) {                                        // the computer, asked for (never by itself: no hidden bots, December 2026)
        const bot = free[crypto.randomInt(free.length)], id = db.ref('games').push().key;
        q[uid] = Object.assign(q[uid], { game: id, side: crypto.randomInt(2) === 0 ? 'X' : 'O', vs: bot.uid, at: t });
        botGame = { id, bot };
        waits.push(['bot', t - q[uid].since, uid]);
      }
    }
    entry = Object.assign({}, q[uid]);
    mine = q[uid].game ? { game: q[uid].game, side: q[uid].side } : null;
    return q;
  }, undefined, false);
  if (vanished) {
    const act2 = await activeGame(uid);
    return act2 ? matchedOf(act2) : { status: 'searching' };
  }
  if (waits.length) {                                             // Find Match's waits and the computer's fill rate: a row per search ended (statsRules.js factFind)
    const fu = {}, day = S.periodKeys(now()).d;
    for (const [k, ms, who] of waits) fu[`finds/${day}/${db.ref().push().key}`] = S.factFind(k, ms, now(), who, await ownerUid(who).catch(() => false));
    await db.ref().update(fu).catch(e => logger.error('find row', e));
  }
  for (const p of made) await createGame(key, p.id).catch(e => logger.error('createGame', p.id, e));
  if (botGame) await createBotGame(key, uid, botGame.id, botGame.bot).catch(e => logger.error('createBotGame', botGame.id, e));
  if (!mine) {
    if (alone && ac.enabled && !isAdmin) await maybeAlert(key, uid, entry, prof, ac).catch(e => logger.error('alert', e));
    return { status: 'searching' };
  }
  if (botGame && botGame.id === mine.game) return { status: 'matched', game: mine.game, side: mine.side };
  await createGame(key, mine.game).catch(() => {});   // made by another call: make sure it exists (it is made once)
  return { status: 'matched', game: mine.game, side: mine.side };
});
exports.cancelSearch = onCall(CALL, async req => {
  const uid = needUid(req);
  let game = null, since = null;
  for (const key of Object.keys(R.QUEUES).concat(OLD_QUEUES)) {
    await db.ref(`queue/${key}/${uid}`).transaction(cur => {
      if (cur && cur.game) { game = { game: cur.game, side: cur.side }; return undefined; }   // already paired: too late to cancel
      if (cur && Number.isFinite(cur.since)) since = cur.since;
      return null;
    }, undefined, false);
  }
  if (!game && since != null) await db.ref(`finds/${S.periodKeys(now()).d}`).push(S.factFind('cancel', now() - since, now(), uid, await ownerUid(uid).catch(() => false))).catch(e => logger.error('find row', e));
  return game ? Object.assign({ status: 'matched' }, game) : { status: 'cancelled' };
});
// Find Match is on only while the admin page has switched it on (features/findMatch true); missing means off.
async function findMatchOn() { return (await db.ref('features/findMatch').get()).val() === true; }
// Release control (src/core/games.js: isReleased): the dashboard's switches, releases/{type}; a game not there is
// as the code has it. testTypes: the games admin only right now (their stats are kept apart).
// As they stand today (core/games.js inRotation): a game past its "remove from rotation" day (releases/retire, New York's day)
// is dealt to no new match, everywhere or on that platform; a match already dealt keeps it (resets deal from its own list).
const nyDay = t => { const d = S.localDate(t); return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`; };
async function releasesNow() { return E.inRotation((await db.ref('releases').get()).val() || {}, nyDay(now())); }
// The difficulty configs (config/run for the runners, config/bulls for Bullseye, config/wheels for Risky Spins, config/plinko for Peg Drop, config/pig for Risky Rolls, config/roads for Roads, config/oddone for Odd One Out, config/headcount, config/flash and config/snapshot for the attention games, config/skyhop, config/scoop and config/pinball for the finger games, from the admin's
// dashboard): set in the engine before a square can be dealt (a new match, a draw's reset), so new
// squares play by the current values; read afresh after 20 s.
let runCfgAt = 0;
// The admin's Timer (config/timer/spec, core/timer.js timerSpec): Find Match's clock and a friend room's default, a time
// per turn or a match clock. Read afresh after 20 s; none set (or 'off', never for Find Match): 30 s a turn.
let timerAt = 0, timerCur = 't30';
async function timerNow() {
  if (now() - timerAt > 20000 || process.env.FUNCTIONS_EMULATOR === 'true') {
    const s = E.timerSpec(((await db.ref('config/timer').get()).val() || {}).spec || E.TIMER_DEFAULT);
    timerCur = s === 'off' ? E.TIMER_DEFAULT : s; timerAt = now();
  }
  return timerCur;
}
// Every live online match's clock (December 2026, the owner's rule: no options): a match clock of 5 minutes each with 5 s
// added a move (E.TIMER_DEFAULT, 'm5+5'), running for the player's whole turn (core/timer.js holdClock holds nothing).
// The emulator alone still takes the admin's Timer (config/timer), so the server's tests keep their 30 s turns.
async function liveTimer() { return process.env.FUNCTIONS_EMULATOR === 'true' ? timerNow() : E.TIMER_DEFAULT; }
// (the emulator's tests alone: a room they hold for themselves, hostPick 'X', keeps the room's own timer and its manual Start,
// as rooms were before December 2026, so their moves and clocks stay theirs to set; every other room is the fixed live clock)
function testRoomTimer(setup, admin, def) {
  const s = setup || {}, want = s.clock != null ? E.timerSpec(s.clock) : E.timerSpec(Number(s.timer) || 0);
  if (admin || E.PLAYER_TIMERS.includes(want)) return want;
  return E.PLAYER_TIMERS.includes(def) ? def : E.TIMER_DEFAULT;
}
const testHeld = setup => process.env.FUNCTIONS_EMULATOR === 'true' && !!setup && setup.hostPick === 'X';
// The settings a move is made under, read afresh every 20 s. Read in the background once an instance has them (December
// 2026): the 17 reads held up the first move after every quiet spell (a daily game's move, mostly), for settings that
// change a few times a day; a move then plays under the settings of up to a few seconds before, as the 20 s already allowed.
// Never read yet, or not for 5 minutes, and always on the emulator (its tests change them between calls): waited for.
let runCfgP = null;
async function runConfigNow() {
  const age = now() - runCfgAt;
  if (age < 20000) return;
  if (!runCfgP) runCfgP = runConfigRead().finally(() => { runCfgP = null; });
  if (runCfgAt && age < 5 * 60000 && process.env.FUNCTIONS_EMULATOR !== 'true') { runCfgP.catch(e => logger.warn('config', e && e.message)); return; }
  await runCfgP;
}
async function runConfigRead() {
  const [run, bulls, wheels, plinko, odd, head, flash, snap, hop, scoop, pin, pig, roads, tune, ai, anim, versions] = await Promise.all(['run', 'bulls', 'wheels', 'plinko', 'oddone', 'headcount', 'flash', 'snapshot', 'skyhop', 'scoop', 'pinball', 'pig', 'roads', 'tune', 'ai', 'anim', 'versions'].map(k => db.ref('config/' + k).get()));
  E.setAnimSpeed((anim.val() || {}).speed);                             // the admin's Animation speed (config/anim): the replay times the turn clock and the bots allow for
  E.setTunes(tune.val() || null);                                       // every mini-game's settings (Mini-game Settings: config/tune/<type>)
  E.setTuneVersions(versions.val() || null);                              // and their settings versions (config/versions/<type>: a square dealt is filed under its own)
  E.setAiWeights(ai.val() || null);                                     // the Hard computer's weights (npm run tune-ai: config/ai)
  E.setRunConfig(run.val() || null);
  E.setBullsConfig(bulls.val() || null);
  E.setWheelsConfig(wheels.val() || null);
  E.setPlinkoConfig(plinko.val() || null);
  E.setPigConfig(pig.val() || null);
  E.setRoadsConfig(roads.val() || null);
  E.setOddConfig(odd.val() || null);
  E.setHeadConfig(head.val() || null); E.setFlashConfig(flash.val() || null); E.setSnapConfig(snap.val() || null);
  E.setHopConfig(hop.val() || null); E.setScoopConfig(scoop.val() || null); E.setPinConfig(pin.val() || null);
  runCfgAt = now();
}

const testTypesOf = rel => E.TYPES.filter(t => !E.isReleased(t, rel));
async function isAdminUser(uid) {
  if (!uid) return false;
  try { const u = await admin.auth().getUser(uid); return !!(u.customClaims && u.customClaims.admin === true); } catch (e) { return false; }
}
async function leaveQueue(key, uid) {
  await db.ref(`queue/${key}/${uid}`).transaction(cur => (cur && cur.game ? undefined : null), undefined, false);
}
// The game a player is in, if it is still being played.
const matchedOf = a => ({ status: 'matched', game: a.game, side: a.side });
async function activeGame(uid) {
  const a = (await db.ref(`active/${uid}`).get()).val();
  if (!a || !a.game) return null;
  const status = (await db.ref(`games/${a.game}/pub/status`).get()).val();
  if (status === 'playing') return a;
  if (status !== 'over') await db.ref(`active/${uid}`).remove();
  return null;
}
// A player's Find Match record, as the intro and the results show it.
function recordOf(p) { return { wins: (p && p.wins) || 0, losses: (p && p.losses) || 0, draws: (p && p.draws) || 0 }; }
// A finished match added to one player's records (as increments, so nothing else written to the profile
// meanwhile is lost): the result to the Find Match or friends record and to that record's side (sides/X
// or sides/O: the games played as X and as O), the squares to the mini-game stats.
function recordUp(up, uid, result, squares, side, friend) {
  const base = `users/${uid}/${friend ? 'friend/' : ''}`;
  for (const [k, n] of Object.entries(R.recordDelta(result))) if (n) { up[base + k] = ServerValue.increment(n); up[`${base}sides/${side}/${k}`] = ServerValue.increment(n); }
  for (const [t, v] of Object.entries(R.squaresFor(squares, side))) {
    if (v.won) up[`users/${uid}/minis/${t}/won`] = ServerValue.increment(v.won);
    if (v.lost) up[`users/${uid}/minis/${t}/lost`] = ServerValue.increment(v.lost);
  }
}
// A player's record against one opponent with an account (oppStats/{uid}/{their uid}: the profile's Top
// opponents), counted once per finished match; the name as last played.
function oppUp(up, uid, them, result, at) {
  if (!them || !them.uid || them.uid === uid) return;
  const base = `oppStats/${uid}/${them.uid}/`, d = R.recordDelta(result);
  for (const k of ['wins', 'losses', 'draws']) if (d[k]) up[base + k] = ServerValue.increment(d[k]);
  up[base + 'name'] = String(them.name || '?'); up[base + 'last'] = at;
}
// A paired game, made exactly once from the two queue entries: the random board, the sides as drawn,
// all mini-games on, the queue's time per turn. Then both players are pointed at it.
async function createGame(key, id) {
  const q = (await db.ref(`queue/${key}`).get()).val() || {};
  const pair = Object.entries(q).filter(([, e]) => e && e.game === id);
  if (pair.length !== 2) return false;                       // made already (the entries are gone) or not a pair
  const [[ua, ea], [ub, eb]] = pair;
  const X = ea.side === 'X' ? { uid: ua, e: ea } : { uid: ub, e: eb }, O = X.uid === ua ? { uid: ub, e: eb } : { uid: ua, e: ea };
  return makeGame(key, id, X, O, null);
}
// A lone searcher who asked for the computer and a bot: the same game, the bot in the other seat as "Computer" (its
// seat says bot: true), online (its presence says so) and looked after by runBot.
async function createBotGame(key, uid, id, bot) {
  const e = (await db.ref(`queue/${key}/${uid}`).get()).val();
  if (!e || e.game !== id) return false;
  const p = (await db.ref(`users/${bot.uid}`).get()).val() || {};
  const human = { uid, e }, me = { uid: bot.uid, e: { name: E.CPU_NAME || 'Computer', rec: { wins: 0, losses: 0, draws: 0 }, bot: true } };   // (labelled: the computer, its own record not shown)
  return makeGame(key, id, e.side === 'X' ? human : me, e.side === 'X' ? me : human, { bot });
}
// The game itself, made exactly once; then the players are pointed at it.
// A friend room's match (opts.friend: { code, setup, admin }: the room, its lobby's setup, whether its host is the
// admin) is the same game with mode 'friend': the room's games (the released ones, or any for the admin's room),
// its time per turn and its Super Chaos switch; no queue, no `active` entry (Find Match stays free), the records
// credited as friend games (finishGame).
// The words a player was dealt lately in Hangman, Five Letters and Letter Hive, and every photo they have had in Drop a Pin (core/recentwords.js), words/{uid}: read by
// no phone (a match under way has its words in it), skipped for both players as a match is dealt and played.
const wordsLately = async uids => {
  const lists = await Promise.all(uids.map(u => db.ref(`words/${u}`).get().then(v => E.readWords(v.val()), () => E.readWords(null))));
  return E.mergeWords(lists[0], lists[1]);
};
// The words this change dealt, taken off the record (they stay in its skip list).
const takeDealt = rec => { const s = rec && rec.secrets && rec.secrets.skip, f = (s && s.fresh) || null; if (s) delete s.fresh; return f; };
const wordsDealt = (uids, dealt) => (dealt ? Promise.all(uids.map(u => db.ref(`words/${u}`).transaction(cur => E.packWords(E.addWords(E.readWords(cur), dealt)))))
  .catch(e => logger.error('words', e && e.message)) : null);
const photosHad = async (id, uid) => {
  const players = (await db.ref(`games/${id}/pub/players`).get()).val() || {}, uids = ['X', 'O'].map(s => players[s]).filter(p => p && p.uid && !p.bot).map(p => p.uid);
  return uids.includes(uid) ? (await wordsLately(uids)).p : null;
};
async function makeGame(key, id, X, O, opts) {
  const bot = opts && opts.bot, daily = opts && opts.daily, friend = (opts && opts.friend) || (daily ? { setup: daily.games ? { games: daily.games } : {}, admin: !!daily.admin, vault: daily.vault || null, code: null, since: daily.since } : null);   // (daily.games: a challenge's or a code's picked mini-games, true or false by type)   // (a daily game: as a friend room's match, with no room: every game both have, released or the admin's, none held back)
  const live = await liveTimer();                                // every live game's clock: 5 minutes each, +5 s a move, no options (December 2026)
  const Q = daily ? { mode: 'daily', chaos: false, timer: SOC.DAILY_TIMER } : friend ? { mode: 'friend', chaos: !!friend.setup.chaos, timer: testHeld(friend.setup) ? testRoomTimer(friend.setup, !!friend.admin, live) : live } : Object.assign({}, R.QUEUES[key], R.QUEUES[key] && !R.QUEUES[key].chaos ? { timer: live } : {}), t = now();   // (the clock: a code, core/timer.js timerSpec)
  const rng = seedRng();
  await runConfigNow();
  const humans = [X, O].filter(p => !(bot && p.uid === bot.uid)).map(p => p.uid);
  const [rel, skip] = await Promise.all([releasesNow(), Q.chaos ? null : wordsLately(humans)]);
  const seat = p => Object.assign({ uid: p.uid, name: p.e.name, record: p.e.rec || { wins: 0, losses: 0, draws: 0 } }, p.e.bot ? { bot: true } : {}, daily && p.account === false ? { guest: true } : {}, R.RATINGS_ENABLED ? { rating: p.e.rating } : {});   // the record for the players' intro
  const players = { X: seat(X), O: seat(O) };
  const on = g => !friend || !friend.setup.games || friend.setup.games[g] !== false;   // (a room: the games its host left on)
  const clients = [X, O].filter(p => !(bot && p.uid === bot.uid)).map(p => p.e.client);   // (a bot plays every game)
  const both = types => E.clientTypes(types, clients, rel);    // only games both players' clients have, on for both their platforms (core/client.js)
  const allowed = friend ? both(withVault(E.allowedTypes(rel, !!friend.admin), friend.vault)) : null;   // (a premium chooser's out-of-lineup games too: vaultOf)
  let rec, node, avail = null, dealt = null;
  if (Q.chaos) {                                                  // Super Chaos, run here (core/scgame.js): the released Super Chaos games (every one when both players are admins, or in the admin's room)
    if (friend && !(SC_OK() && (friend.admin || rel.superchaos === true))) return false;   // (Super Chaos not open to this room's host, or off everywhere)
    const admins = !bot && !friend && (await isAdminUser(X.uid)) && (await isAdminUser(O.uid));
    const pool = friend ? allowed : both(E.findMatchTypes(admins ? E.allowedTypes(rel, true) : E.releasedTypes(rel)));   // (Find Match: only games whose result the server can verify, core/games.js FIND_MATCH_HOLD)
    const types = E.scTypes().filter(g => pool.includes(g) && on(g));
    if (!types.length) { logger.error('chaos game', id, 'no Super Chaos game released'); return false; }
    const g = E.newScGame({ names: { X: X.e.name, O: O.e.name }, games: Object.fromEntries(E.scTypes().map(x => [x, types.includes(x)])) }, rng, id, t, MATCH_GRACE_MS);
    if (!g) return false;
    rec = { state: g.full };
    const pub = Object.assign({ mode: Q.mode, queue: key, chaos: true, timer: 0, players, status: 'playing', created: t, updated: t }, friend ? { room: friend.code } : {});
    node = { pub, sec: {}, sides: {} };
    scPack(node, g, t);
  } else {
    avail = friend ? E.TYPES.filter(g => allowed.includes(g)) : both(E.findMatchTypes(E.releasedTypes(rel)));   // (what this match could have had: the setup's exclusions are the rest of the room's)
    let types = friend ? avail.filter(on) : avail;
    if (friend && friend.setup.games && friend.since > 0) types = E.pickNow(types, E.TYPES.filter(on), avail, rel, (await db.ref('outLineup').get()).val() || {}, friend.since, rng);   // (picked before a game left the lineup, a rematch asked for or a code made: that game never dealt)
    if (!Array.isArray(types) || !types.length) return false;    // (nothing both clients have and may play: no match)
    rec = E.newOnlineMatch({ names: { X: X.e.name, O: O.e.name }, games: Object.fromEntries(E.TYPES.map(g => [g, types.includes(g)])), timer: Q.timer }, rng, id, 0, skip);   // released games only, whoever is playing
    if (!rec) return false;
    if (!rec.state.squares.every(q => types.includes(q.mini.type)) || !rec.state.games.every(g => types.includes(g))) { logger.error('makeGame', id, 'dealt outside the clients\' games', rec.state.games); return false; }   // (never expected: the deal and every reset stay within the match's list, which is these)
    dealt = takeDealt(rec);
    E.armClock(rec.state, [], t + MATCH_GRACE_MS);
    const pub = Object.assign({ mode: Q.mode, queue: key, timer: E.turnSecsOf(Q.timer), players, status: 'playing', created: t, updated: t, state: JSON.stringify(rec.state) }, friend && friend.code ? { room: friend.code } : {}, Q.chaos ? {} : { clock: E.timerSpec(Q.timer) });   // (timer: seconds a turn, 0 for none or a match clock, as older apps read it; clock: the code)
    node = { pub, sec: JSON.stringify(rec.secrets), sides: packSides(rec.sides), dl: E.clockDeadline(rec.state.timer) };
  }
  const seek = daily && daily.seek;
  const made = seek ? await commitDailyPair(id, node, rec.state, t, seek) :
    await db.ref(`games/${id}`).transaction(cur => (cur ? undefined : node), undefined, false);
  if (made.committed) {
    let bgNew = null;
    const up = friend ? {} : {
      [`active/${X.uid}`]: { game: id, side: 'X', queue: key, mode: Q.mode },
      [`active/${O.uid}`]: { game: id, side: 'O', queue: key, mode: Q.mode },
      [`queue/${key}/${X.uid}`]: null, [`queue/${key}/${O.uid}`]: null,
    };
    if (bot) {
      const side = X.uid === bot.uid ? 'X' : 'O', human = side === 'X' ? O.uid : X.uid;
      bgNew = { bot: bot.uid, key: bot.key, side, human, live: true, created: t };
      up[`botGames/${id}`] = bgNew;
      up[`gpresence/${id}/${side}`] = { online: true, away: false, at: t };
    } else if (!Q.chaos && (seek || !friend)) for (const p of [X, O]) up[`users/${p.uid}/rnd`] = ServerValue.increment(1);   // (a game with a random opponent begun: the Stranger Danger achievement, src/ui/achievements.js)
    // What goes with a new match, all at once (December 2026: one after another, these were about a dozen round trips
    // before the caller heard back; an accepted challenge waited on them): the players' lists or `active`, the match log,
    // its row, the players seen.
    const lmode = bot ? 'bot' : daily ? 'daily' : friend ? (Q.chaos ? 'friend-sc' : 'friend') : 'match';
    const row = async () => {
      const [own, who, lv] = await Promise.all([
        anyOwner([X, O].filter(p => !bot || p.uid !== bot.uid).map(p => p.uid)).catch(() => false),   // a match with the owner in it (an admin, or an owner device)
        Promise.all([['X', X], ['O', O]].map(async ([sd, p]) => {
          const isBot = !!(bot && p.uid === bot.uid), cl = isBot ? {} : E.normClient(p.e.client);
          return { s: sd, u: p.uid, bot: isBot, pl: cl.p, cv: cl.v, h: isBot ? undefined : (await db.ref(`lastDev/${p.uid}`).get().then(v => v.val(), () => null)) || undefined };
        })),
        bot ? adminConfig().then(c => B.botConfig(c).level) : undefined,
      ]);
      const chooser = daily ? daily.chooser : friend && friend.host;
      const by = chooser === X.uid ? 'X' : chooser === O.uid ? 'O' : 'none';
      const su = Q.chaos ? undefined : S.factSetup({ av: avail, ex: avail ? avail.filter(g => !rec.state.games.includes(g)) : [], by, b: rec.state.squares.map(q => q.mini.type), f1: rec.state.turn,
        lv, rp: friend && friend.prev ? friend.prev : undefined }, E.TYPES);   // (its setup: statsRules.js factSetup)
      await factSafe(db.ref(factPath(t, id)).update(S.factStart(bot ? 'bot' : Q.mode, t, who, { timer: Q.chaos ? 'none' : E.timerSpec(Q.timer), own, sc: !!Q.chaos, room: friend && friend.code ? friend.code : undefined, su })));   // the match's row (statsRules.js)
    };
    await Promise.all([
      (async () => { if (daily && !seek) Object.assign(up, await dailyIndexUp(id, node.pub, rec.state, t)); if (Object.keys(up).length) await db.ref().update(up); })(),   // (Daily Random wrote both lists with the game)
      mlogSafe(ML.mmKey(id), [{ t, k: 'start', mode: lmode, queue: friend ? undefined : key, timer: Q.timer, games: rec.state.squares.map(q => q.mini.type).join(' '), bot: bot ? bot.key : undefined, src: 'srv' }],
        Object.assign({ srv: true, mode: lmode, players: { X: { name: X.e.name, uid: X.uid }, O: { name: O.e.name, uid: O.uid } } }, friend && friend.code ? { room: friend.code } : {})),
      row(),
      wordsDealt(humans, dealt),
      seenNow([X, O].filter(p => (!bot || p.uid !== bot.uid) && (!friend || p.account)).map(p => 'u:' + p.uid), t).catch(e => logger.error('seen', e)),
    ]);
    if (opts && opts.made) Object.assign(opts.made, { state: rec.state, pub: node.pub });   // (the caller's: what was made, without reading it back)
    if (bgNew) await (Q.chaos ? planScBot(id, rec.state.sc.round, bgNew, t + MATCH_GRACE_MS) : planBot(id, rec.state, rec.secrets, bgNew, t + MATCH_GRACE_MS, false)).catch(e => logger.error('bot plan', id, e));
  }
  return made.committed;
}

/* ===================== Super Chaos from Find Match: the server runs the match ===================== */
// games/{id}: pub (what both phones may see: the players, the state with every secret hidden and the other
// side's move kept back, the round, its deadline), sec (the match entire, each side's progress: the server's
// alone), sides/X and sides/O (each side's own move or progress, for its phone after a reload), dl (when the
// sweep must look: the deadline past its grace, a recap left unbegun, 1 once over). Every change is one
// transaction on the node (changeSc), as a Classic game's (changeGame).
const scOf = cur => ({ full: parse(cur.sec.full), prog: parse(cur.sec.prog) });
function scPack(cur, g, t) {
  cur.sec = { full: JSON.stringify(g.full), prog: JSON.stringify(g.prog) };
  cur.pub.state = JSON.stringify(E.scPublicState(g)); cur.pub.updated = t; cur.pub.round = g.full.sc.round; cur.pub.deadline = g.full.sc.deadline || null;
  cur.sides = { X: JSON.stringify(E.scSideView(g, 'X')), O: JSON.stringify(E.scSideView(g, 'O')) };
  if (g.full.winner) { cur.pub.status = 'over'; cur.pub.ended = t; cur.dl = 1; } else cur.dl = E.scDue(g);
}
// what: the change, for the match's log ('move', 'timeout', 'bot', 'begin', 'resign', 'sweep').
async function changeSc(id, uid, step, what) {
  let out = { ok: false, reason: 'missing' }, who = null, over = false, end = null, before = null, after = null;
  const res = await db.ref(`games/${id}`).transaction(cur => {
    if (cur === null) { out = { ok: false, reason: 'missing' }; return cur; }   // (a first guess from an empty cache: retried with the real value)
    const pub = cur.pub;
    if (!pub || !pub.chaos || pub.status !== 'playing') { out = { ok: false, reason: 'over' }; return undefined; }
    const side = uid ? sideOf(pub, uid) : null;
    if (uid && !side) { out = { ok: false, reason: 'not-player' }; return undefined; }
    who = side;
    const g = scOf(cur), t = now();
    before = { round: g.full.sc.round, deadline: g.full.sc.deadline };
    const r = step(g, side, t);
    if (!r.ok) { out = { ok: false, reason: r.reason }; return undefined; }
    scPack(cur, g, t);
    over = !!g.full.winner;
    end = over ? { w: g.full.winner, why: g.full.winReason || null, resigned: g.full.resigned || null } : null;
    after = { round: g.full.sc.round, deadline: g.full.sc.deadline, recap: g.full.sc.recap ? { claims: g.full.sc.recap.claims, resets: g.full.sc.recap.resets } : null };
    out = Object.assign({ ok: true, seq: g.full.seq }, r, { ok: true });
    return cur;
  }, undefined, false);
  if (!res.committed && out.ok) out = { ok: false, reason: 'busy' };
  const t = now(), ev = [];
  if (out.ok) {
    if (what === 'move') ev.push({ t, k: 'move', s: who || undefined, q: out.moved, g: out.flash && out.flash.type, r: before.round, done: !!out.me || undefined, src: 'srv' });
    else if (what === 'bot') ev.push({ t, k: 'move', s: who || undefined, q: out.square, g: out.type, r: before.round, bot: true, src: 'srv' });
    else if (what === 'timeout' || what === 'sweep') ev.push({ t, k: 'timeout', r: before.round, s: (out.timed || []).join('') || undefined, src: 'srv' });
    else if (what === 'begin' && out.begun) ev.push({ t, k: 'round', r: after.round, src: 'srv' });
    else if (what === 'start') ev.push({ t, k: 'start', s: who || undefined, r: before.round, src: 'srv' });
    if (after && after.round !== before.round && after.recap) ev.push({ t, k: 'resolve', r: before.round, claims: (after.recap.claims || []).map(c => c.square + c.by).join(' ') || undefined, resets: (after.recap.resets || []).map(x => `${x.square}:${x.why}`).join(' ') || undefined, src: 'srv' });
    if (end) ev.push({ t, k: 'end', w: end.w, why: end.why || undefined, resigned: end.resigned || undefined, src: 'srv' });
  } else if (!['stale', 'early', 'missing', 'begun', 'recap', 'waiting'].includes(out.reason) && await rateOk('reject', uid || id, 20)) ev.push({ t, k: 'reject', s: who || undefined, what, why: out.reason, src: 'srv' });   // (a loop of bad moves: logged 20 times a minute at most)
  const begun = out.ok && after && after.deadline != null && (before.deadline == null || after.round !== before.round);   // a round begun (the first, or the next after a recap): a bot's move for it
  await Promise.all([
    ev.length ? mlogSafe(ML.mmKey(id), ev) : null,
    res.committed && over ? finishGame(id).catch(e => logger.error('finishGame', id, e)) : null,
    res.committed && begun && !over ? afterScBegin(id, after.round, after.deadline).catch(e => logger.error('bot plan', id, e)) : null,
  ]);
  return out;
}
// A step of a player's move: their square and the move as their phone would play it (core/scgame.js applyScMove).
exports.scMove = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {}, id = gameId(d.game);
  if (!Number.isInteger(d.square) || d.square < 0 || d.square > 8 || d.move === undefined) return { ok: false, reason: 'bad' };
  await runConfigNow();
  const r = await changeSc(id, uid, (g, side, t) => E.applyScMove(g, side, d.square, d.move, seedRng(), t, { rep: d.rep }), 'move');
  if (!r.ok) return r;
  return { ok: true, seq: r.seq, flash: r.flash, mini: r.mini, lock: r.lock, moved: r.moved, me: r.me, resolved: r.resolved };
});
// Start (an attention or finger game): the side is held to its square, its round or attempt timed from now by the
// server's clock; an attention game's round (the server's until now) comes back with it (core/scgame.js applyScStart).
exports.scStart = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {}, id = gameId(d.game);
  if (!Number.isInteger(d.square) || d.square < 0 || d.square > 8) return { ok: false, reason: 'bad' };
  const r = await changeSc(id, uid, (g, side, t) => E.applyScStart(g, side, d.square, t), 'start');
  return r.ok ? { ok: true, seq: r.seq, round: r.round || null } : r;
});
// The round's clock, the match's bot: a phone waiting on the other side asks every few seconds. The bot's move
// once due; the deadline past its grace: a side not in misses the round; the next round begun once a phone
// through the recap has waited long enough for the other (or the recap was left too long).
exports.scTick = onCall(CALL, async req => {
  const uid = needUid(req), id = gameId((req.data || {}).game);
  await runConfigNow();
  await runScBot(id, { when: 'tick' }).catch(e => logger.error('bot', id, e));
  const r = await changeSc(id, null, (g, side, t) => scSweepStep(g, t), 'timeout');
  return { ok: true, settled: r.ok };
});
const scSweepStep = (g, t) => (g.full.sc.deadline != null ? E.applyScTimeout(g, t, seedRng()) : g.full.sc.recap ? E.applyScBegin(g, t) : { ok: false, reason: 'early' });
// The recap is over on a phone: that side is through it; the next round begins once both are (a bot is at once).
exports.scBegin = onCall(CALL, async req => {
  const uid = needUid(req), id = gameId((req.data || {}).game);
  const bg = (await db.ref(`botGames/${id}`).get()).val();
  const r = await changeSc(id, uid, (g, side, t) => E.applyScBegin(g, t, bg && bg.live && bg.side && bg.side !== side ? [side, bg.side] : [side]), 'begin');
  return r.ok ? { ok: true, begun: !!r.begun } : r;
});
// A bot in a Super Chaos match: its move for the round planned as the round begins (due after a think, as
// a Classic bot's turn is: bots.js thinkMs), queued as a task for that moment; the phones' ticks and the sweep
// move it once due all the same.
async function planScBot(id, round, bg, start) {
  if (!bg || !bg.live) return null;
  if (bg.next && bg.next.round === round) return bg.next;
  const bot = B.byKey(bg.key) || B.BOTS[0], rng = seedRng();
  const due = Math.max(start, now()) + B.thinkMs(bot, 'turn', rng);
  const next = { round, step: 'sc', due };
  await db.ref(`botGames/${id}/next`).set(next);
  await queueBot(id, round, 'sc', due);
  return next;
}
async function afterScBegin(id, round, deadline) {
  const bg = (await db.ref(`botGames/${id}`).get()).val();
  if (!bg || !bg.live) return;
  await planScBot(id, round, bg, now());
}
async function runScBot(id, opts) {
  const o = opts || {}, when = o.when || 'tick';
  const [bgs, gs] = await Promise.all([db.ref(`botGames/${id}`).get(), db.ref(`games/${id}`).get()]);
  const bg = bgs.val(), g = gs.val();
  if (!bg || !bg.live || !g || !g.pub || !g.pub.chaos || g.pub.status !== 'playing') return false;
  const st = parse(g.pub.state), sc = st.sc;
  if (st.winner || sc.deadline == null || (sc.moves && sc.moves[bg.side])) return false;   // (over, the recap on, or its move in)
  if (o.round != null && o.round !== sc.round) return false;
  let next = bg.next && bg.next.round === sc.round ? bg.next : null;
  if (!next) { next = await planScBot(id, sc.round, bg, sc.deadline - sc.limit * 1000); if (!next || when === 'task') return false; }
  if (when !== 'task' && when !== 'force' && now() < next.due - BOT_EARLY_MS) return false;
  const level = B.botConfig(await adminConfig()).level;
  const r = await changeSc(id, bg.bot, (gm, side, t) => (gm.full.sc.round !== sc.round ? { ok: false, reason: 'stale' } : E.applyScBot(gm, side, seedRng(), level, t)), 'bot');
  return r.ok;
}
// A side leaves the match through the menu: the other side wins.
async function scResign(id, uid) { return changeSc(id, uid, (g, side) => E.applyScResign(g, side), 'resign'); }

/* ===================== the bots ===================== */
// The bot accounts (functions/bots.js), made the first time they are needed: an ordinary profile and
// username each, listed for the admin in bots/{uid}.
async function listBots() {
  const v = (await db.ref('bots').get()).val() || {};
  return Object.entries(v).filter(([, b]) => b && b.key).map(([uid, b]) => ({ uid, key: b.key, username: b.username, about: b.about }));
}
async function ensureBots() {
  let have = await listBots();
  const stale = {};                                          // a style described differently in bots.js since: the dashboard's description follows
  for (const b of have) { const c = B.byKey(b.key); if (c && c.about !== b.about) stale[`bots/${b.uid}/about`] = c.about; }
  if (Object.keys(stale).length) await db.ref().update(stale);
  if (B.BOTS.every(c => have.some(b => b.key === c.key))) return have;
  const lock = await db.ref('botsLock').transaction(cur => (cur && now() - cur < 60000 ? undefined : now()), undefined, false);
  if (!lock.committed) return have;                           // another call is making them
  try {
    for (const c of B.BOTS) {
      if (have.some(b => b.key === c.key)) continue;
      const uid = B.newUid(n => crypto.randomInt(n));
      let name = null;
      for (let k = 0; k < 20 && !name; k++) {                  // a made-up ordinary username, free and within the rules
        const tryName = B.randomName(n => crypto.randomInt(n));
        if (R.usernameProblem(tryName)) continue;
        const claim = await db.ref(`usernames/${tryName.toLowerCase()}`).transaction(cur => (cur === null ? uid : undefined), undefined, false);
        if (claim.committed && claim.snapshot.val() === uid) name = tryName;
      }
      if (!name) continue;
      const t = now(), joined = t - crypto.randomInt(6 * 3600000, 5 * 86400000);   // joined a while ago, not all at once
      await db.ref().update({
        [`users/${uid}`]: { username: name, rating: R.START_RATING, wins: 0, losses: 0, draws: 0, games: 0, joined },
        [`bots/${uid}`]: { key: c.key, username: name, about: c.about, created: t },
      });
    }
  } finally { await db.ref('botsLock').remove(); }
  return listBots();
}
// The bots not in a game right now.
async function freeBots() {
  const bots = await ensureBots(), out = [];
  for (const b of bots) if (!(await activeGame(b.uid))) out.push(b);
  return out;
}
// A bot's move is planned as its turn starts: the move itself, and when it is due (once the last move has
// played on the phones, plus a think time). It is queued as a Cloud Task for that moment, so the bot moves on
// time without waiting for a phone or the sweep. If the task cannot be queued, the phones' ticks and the sweep
// still move the bot once it is due. Find the Pair is two steps: the first card, then the second a moment later.
const BOT_EARLY_MS = 1000;                                   // a tick lands up to a second early
async function queueBot(id, seq, step, due) {
  if (process.env.FUNCTIONS_EMULATOR === 'true' && (await db.ref('test/noBotTasks').get()).val() === true) return;   // (the emulator's bot test drives every move itself: no queued task races it)
  try {
    await getFunctions().taskQueue('botMove').enqueue({ game: id, seq, step }, { scheduleTime: new Date(Math.max(due, now())), id: `${id}-${seq}-${step}` });
  } catch (e) { logger.warn('bot move not queued: the phones and the sweep move it when due', id, e.message); }
}
// start: when the turn starts on the phones. again: a follow-up within the bot's own turn.
async function planBot(id, st, sec, bg, start, again, sides) {
  if (!bg || !bg.live || st.winner || st.turn !== bg.side) return null;
  if (bg.next && bg.next.seq === st.seq && bg.next.step === 'move') return bg.next;   // planned already: one think per move
  const bot = B.byKey(bg.key) || B.BOTS[0], rng = seedRng();
  await runConfigNow();
  const plan = E.cpuMove(E.fullState({ state: st, secrets: sec, sides }), rng, bot.style, { level: B.botConfig(await adminConfig()).level, clock: Date.now });   // (the admin's level for the bots: Hard searches and plays out the match, inside its time budget)
  if (!plan) return null;
  const due = Math.max(start, now()) + B.thinkMs(bot, again ? 'again' : 'turn', rng, st.squares[plan.square].mini.type);
  const next = { seq: st.seq, step: 'move', due, square: plan.square, move: plan.move };
  await db.ref(`botGames/${id}/next`).set(next);
  await queueBot(id, st.seq, 'move', due);
  return next;
}
// When the turn started on the phones: the turn's clock is set to begin it (its deadline less the limit).
const turnStart = st => (E.clockDeadline(st.timer) ? E.turnBegan(st.timer) : now());
// After a move in a bot game: the bot's next move, when it is on the move now.
async function afterBotChange(id, info) {
  const [bgs, gs] = await Promise.all([db.ref(`botGames/${id}`).get(), db.ref(`games/${id}`).get()]);
  const bg = bgs.val(), g = gs.val();
  if (!bg || !bg.live || !g || !g.pub || g.pub.status !== 'playing') return;
  await planBot(id, parse(g.pub.state), parse(g.sec), bg, now() + E.replayMs(info.entries), info.sameTurn, sidesOf(g));
}
// Runs the bot's planned move once it is due. when: 'task' (its Cloud Task: due by then), 'tick' (a phone
// waiting for it: once due), 'sweep' (the same, from the sweep), 'force' (a timeout on the bot's turn: now).
async function runBot(id, opts) {
  await runConfigNow();
  const o = opts || {}, when = o.when || 'tick';
  const [bgs, gs] = await Promise.all([db.ref(`botGames/${id}`).get(), db.ref(`games/${id}`).get()]);
  const bg = bgs.val(), g = gs.val();
  if (!bg || !bg.live || !g || !g.pub || g.pub.status !== 'playing') return false;
  if (g.pub.chaos) return runScBot(id, Object.assign({}, o, { round: o.seq }));   // a Super Chaos match: its own planning (the task's seq is the round)
  const st = parse(g.pub.state);
  if (st.winner || st.turn !== bg.side) return false;
  if (o.seq != null && o.seq !== st.seq) return false;       // a task for a move already made
  let next = bg.next && bg.next.seq === st.seq ? bg.next : null;
  if (!next) { next = await planBot(id, st, parse(g.sec), bg, turnStart(st), false, sidesOf(g)); if (!next || when === 'task') return false; }
  if (o.step && o.step !== next.step) return false;
  if (when !== 'task' && when !== 'force' && now() < next.due - BOT_EARLY_MS) return false;
  if (next.step === 'second') {                              // Find the Pair: the second card
    if (st.pickSq !== next.square) return false;
    const r = await changeGame(id, bg.bot, (rec, side) => (rec.state.seq !== next.seq || rec.state.pickSq !== next.square ? { ok: false, reason: 'stale' }
      : E.applyOnlineMove(rec, side, next.square, next.move, seedRng(), { at: now() })), 'bot');
    return r.ok;
  }
  const mini = st.squares[next.square] && st.squares[next.square].mini;
  if (mini && mini.type === 'memory' && Array.isArray(next.move) && when !== 'force') {   // Find the Pair: the first card now
    const r = await changeGame(id, bg.bot, (rec, side) => (rec.state.seq !== next.seq || rec.state.pickSq != null ? { ok: false, reason: 'stale' }
      : E.applyOnlinePick(rec, side, next.square, next.move[0])), 'bot');
    if (r.ok) {
      const bot = B.byKey(bg.key) || B.BOTS[0], due = now() + B.thinkMs(bot, 'second', seedRng());
      await db.ref(`botGames/${id}/next`).set({ seq: next.seq, step: 'second', due, square: next.square, move: next.move });
      await queueBot(id, next.seq, 'second', due);
    }
    return r.ok;
  }
  const r = await changeGame(id, bg.bot, (rec, side) => (rec.state.seq !== next.seq ? { ok: false, reason: 'stale' }
    : E.applyOnlineMove(rec, side, next.square, next.move, seedRng(), { at: now() })), 'bot');
  return r.ok;
}
// The bot's move, run by its Cloud Task at the time it is due (see planBot).
exports.botMove = onTaskDispatched({ retryConfig: { maxAttempts: 3, minBackoffSeconds: 2 }, rateLimits: { maxConcurrentDispatches: 20 } }, async req => {
  const d = req.data || {};
  if (typeof d.game !== 'string') return;
  await runBot(d.game, { when: 'task', seq: d.seq, step: d.step }).catch(e => logger.error('bot move', d.game, e));
});

// Every matchmaking game's phones call this every few seconds while the other side is on the move; it
// answers the same whoever the other side is. In a game against a bot, it moves the bot when it is time.
exports.tick = onCall(CALL, async req => {
  const uid = needUid(req), id = gameId((req.data || {}).game);
  const bg = (await db.ref(`botGames/${id}`).get()).val();
  if (bg && bg.live && bg.human === uid) await runBot(id).catch(e => logger.error('bot', id, e));
  else await dropCheck(id, now()).catch(e => logger.error('drop', id, e));   // (the other player gone 2 minutes: they resign, without waiting for the sweep)
  return { ok: true };
});
// Disconnects (November 2026): a player whose phone has been offline for DROP_RESIGN_MS in a row (their game presence,
// gpresence/{id}/{side}: online false since `at`, the server's time of the drop; reconnecting writes online true and
// starts over) resigns the match: a loss, "[name] resigned". Checked by the sweep every minute and by the waiting
// phone's tick. A Super Chaos match is left to its own rules.
const DROP_RESIGN_MS = 2 * 60 * 1000;
const dropTime = p => p && p.online === false && Number(p.at) > 0 ? Number(p.at) + DROP_RESIGN_MS : 0;
// dropAt is server-only, beside X and O. Compute it from CURRENT presence inside the transaction, never from
// an event snapshot: a reconnect and a second disconnect can arrive at the trigger in either order.
async function indexDrop(id, wasOffline) {
  const pub = db.ref(`games/${id}/pub`);
  const [status, mode, chaos] = wasOffline ? await Promise.all(['status', 'mode', 'chaos'].map(k => pub.child(k).get().then(s => s.val()))) : [];
  const active = status === 'playing' && mode !== 'daily' && !chaos;
  const result = await db.ref(`gpresence/${id}`).transaction(p => {
    if (!p) return p;
    const times = [dropTime(p.X), dropTime(p.O)].filter(Boolean);
    if (!wasOffline && times.length) return undefined;   // a new drop has its own trigger
    const dropAt = active && times.length ? Math.min(...times) : 0;
    return p.dropAt === dropAt ? undefined : { ...p, dropAt };
  }, undefined, false);
  return result.snapshot.child('dropAt').val();
}
async function sweepDrops(t) {
  // Missing marker: a pre-deploy presence, or a trigger not yet delivered. Mark each just once in bounded batches.
  const byTime = db.ref('gpresence').orderByChild('dropAt');
  const [legacy, due] = await Promise.all([byTime.equalTo(null).limitToFirst(50).get(), byTime.startAt(1).endAt(t).limitToFirst(50).get()]);
  const ids = new Set(Object.keys(due.val() || {}));
  await Promise.all(Object.entries(legacy.val() || {}).map(async ([id, p]) => {
    const at = await indexDrop(id, !!(dropTime(p.X) || dropTime(p.O)));
    if (at && at <= t) ids.add(id);
  }));
  let drops = 0;
  for (const id of ids) {
    try {
      if (await dropCheck(id, t)) drops++;
      await indexDrop(id, true);   // completed, reconnected, or a later disconnect with a new deadline
    } catch (e) { logger.error('drop sweep', id, e); }
  }
  return drops;
}
async function dropCheck(id, t) {
  const p = (await db.ref(`gpresence/${id}`).get()).val() || {};
  const gone = ['X', 'O'].find(s => dropTime(p[s]) && dropTime(p[s]) <= t);
  if (!gone) return false;
  const r = await changeGame(id, null, (rec, side, pub) => (pub.chaos || pub.mode === 'daily' ? { ok: false, reason: 'offline-ok' } : E.applyOnlineResign(rec, gone, 'drop')), 'resign');
  if (r && r.ok) logger.info('drop: resigned', id, gone);
  return !!(r && r.ok);
}

/* ===================== the empty-queue alert ===================== */
// Someone has been searching alone for a few seconds: a text and/or an email to the admin, with a link
// straight into Find Match. Once per queue entry, and within the limits (B.alertAllowed): one per player
// per cooldown, a gap between alerts, a daily cap. Every alert sent is logged for the dashboard.
async function maybeAlert(key, uid, entry, prof, ac) {
  const t = now();
  if (!entry || entry.alerted || t - entry.since < ac.after * 1000) return null;
  const mark = await db.ref(`queue/${key}/${uid}`).transaction(cur => {
    if (cur === null) return null;                           // (a first guess from an empty cache: retried with the real value)
    return cur.game || cur.alerted ? undefined : Object.assign(cur, { alerted: t });
  }, undefined, false);
  const marked = mark.committed && mark.snapshot.val();
  if (!marked || marked.alerted !== t) return null;          // alerted already, paired meanwhile, or gone
  let held = null;
  const gate = await db.ref('alertState').transaction(cur => {
    const d = B.alertAllowed(cur, uid, t, ac);
    held = d.ok ? null : d.why;
    return d.ok ? d.next : undefined;
  }, undefined, false);
  if (!gate.committed) { await db.ref('alertStats/held').set(ServerValue.increment(1)); return null; }
  const rec = recordOf(prof), link = ac.site + '?play=find';
  const res = await sendAlert(ac, {
    subject: `${prof.username} is waiting for a match`,
    text: `Tic Tac Chaos: ${prof.username} (${rec.wins}-${rec.losses}-${rec.draws}) is searching for a match and nobody else is. Play them: ${link}`,
  });
  await db.ref('alertLog').push({ at: t, uid, username: prof.username, channels: res });
  await db.ref('alertStats/sent').set(ServerValue.increment(1));
  return res;
}
// Sends the alert on the channels switched on: SMS through Twilio, email through Resend, with the keys
// the admin saved (admin/secrets, which no phone can read). In the emulator nothing leaves: the message
// is written to test/alertsSent instead. Answers with each channel's outcome.
async function sendAlert(ac, msg) {
  const out = { sms: 'off', email: 'off' };
  const [SID, TOKEN, FROM, RESEND, EMAIL] = [0, 1, 2, 3, 4].map(i => secretValue(ALERT_SECRETS[i]));
  const stored = SID && TOKEN && FROM && RESEND ? {} : (await db.ref('admin/secrets').get()).val() || {};   // (the database's copy only until Secret Manager has them all)
  const keys = { twilioSid: SID || stored.twilioSid, twilioToken: TOKEN || stored.twilioToken, twilioFrom: FROM || stored.twilioFrom, resendKey: RESEND || stored.resendKey, emailFrom: EMAIL || stored.emailFrom };
  const fake = process.env.FUNCTIONS_EMULATOR === 'true';
  const go = async (ch, fn) => { try { out[ch] = await fn(); } catch (e) { out[ch] = 'error: ' + String(e && e.message || e).slice(0, 160); } };
  const jobs = [];
  if (ac.sms) jobs.push(go('sms', async () => {
    const to = B.e164(ac.phone);
    if (!to) return 'error: no phone number';
    if (!keys.twilioSid || !keys.twilioToken || !keys.twilioFrom) return 'error: Twilio keys not set';
    if (fake) { await db.ref('test/alertsSent').push({ ch: 'sms', to, text: msg.text }); return 'sent'; }
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(keys.twilioSid)}/Messages.json`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Basic ' + Buffer.from(`${keys.twilioSid}:${keys.twilioToken}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: to, From: keys.twilioFrom, Body: msg.text }).toString(),
    });
    if (r.ok) return 'sent';
    const j = await r.json().catch(() => ({}));
    return `error: Twilio ${r.status}${j.code ? ' ' + j.code : ''} ${j.message || ''}`.trim();
  }));
  if (ac.email) jobs.push(go('email', async () => {
    const to = [...new Set([ac.to].concat(ac.also || []).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || ''))).map(e => String(e).trim().toLowerCase()))];   // (also: an address every such alert goes to as well: the support mailbox for problem reports)
    if (!to.length) return 'error: no email address';
    if (!keys.resendKey) return 'error: Resend key not set';
    const from = keys.emailFrom || 'Tic Tac Chaos <onboarding@resend.dev>';
    if (fake) { await db.ref('test/alertsSent').push({ ch: 'email', to: to.join(','), subject: msg.subject, text: msg.text }); return 'sent'; }
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${keys.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject: msg.subject, text: msg.text }),
    });
    if (r.ok) return 'sent';
    const j = await r.json().catch(() => ({}));
    return `error: Resend ${r.status} ${j.message || j.name || ''}`.trim();
  }));
  await Promise.all(jobs);
  return out;
}
// An operations alert to the admin (December 2026: the new-device cap, a player's report): the alert channels set on the
// dashboard (email and/or SMS), whether or not the empty-queue alert is switched on; at most once per `key` (a marker under
// alertOps/), logged with the others (alertLog, `ops`).
// o.also: addresses the email goes to as well, whether or not the dashboard's email channel is on (a problem report: the
// support mailbox, SUPPORT_EMAIL).
const SUPPORT_EMAIL = 'tictacchaos@gmail.com';   // the privacy and support contact (privacy.html, src/ui/config.js SUPPORT_EMAIL)
async function opsAlert(key, subject, text, o) {
  const mark = await db.ref(`alertOps/${key.replace(/[.$#\[\]\/]/g, '_')}`).transaction(cur => (cur ? undefined : now()), undefined, false);
  if (!mark.committed) return null;
  let ac = B.alertConfig(await adminConfig());
  if (o && o.also && o.also.length) ac = Object.assign({}, ac, { email: true, also: o.also, to: ac.email ? ac.to : '' });
  const res = await sendAlert(ac, { subject: `Tic Tac Chaos: ${subject}`, text });
  await db.ref('alertLog').push({ at: now(), ops: key, channels: res });
  return res;
}
// The dashboard's "Send a test alert": the channels as set (or as asked), whatever the limits.
// ---------- Compare environments (November 2026: the admin page's #envs, src/admin/envs.js; functions/envRules.js) ----------
// The admin's settings on this project and the other one (staging and production), read and copied here, on the server, as
// this project's own service account: never a key in the page. Reading the other project needs that account to hold
// "Firebase Realtime Database Admin" on it (a one-time grant by the owner, per direction: the page says the exact account
// when it is missing). Every copy is one setting, confirmed on the page against the values it showed (refused when either
// side changed since), and logged on both projects (admin/envLog: who, when, the path, the old and new value).
let peerApp = null;
function peerOf() {
  const emu = process.env.FUNCTIONS_EMULATOR === 'true';
  const peer = emu ? `${projectId}-peer` : ENV.peerOf(projectId);   // (the emulator: a second database of its own, for the tests)
  if (!peer) throw new HttpsError('failed-precondition', 'This project has no other environment.');
  if (!peerApp) peerApp = admin.initializeApp({ databaseURL: `https://${peer}-default-rtdb.firebaseio.com` }, 'peer');
  return { db: peerApp.database(), project: peer };
}
async function runAs() {                                           // (this function's own service account, for the page's setup note)
  try { const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email', { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(2000) }); return r.ok ? (await r.text()).trim() : null; } catch (e) { return null; }
}
const noPeer = async (e, peer) => {
  if (e instanceof HttpsError) throw e;
  logger.warn('envs: the other project cannot be read', { peer, err: String(e && e.message || e) });
  throw new HttpsError('failed-precondition', 'The other environment cannot be read from here.', { setup: true, peer, account: await runAs(), role: 'roles/firebasedatabase.admin' });
};
// A read of the other project that never answers (without the grant, its SDK keeps retrying the sign-in and a read waits
// for good: the call ran to its timeout and the page saw "internal") is given up after PEER_MS, as not readable.
const PEER_MS = 12000;
const inTime = (p, ms = PEER_MS) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
const readRoots = async d => Object.fromEntries(await Promise.all(ENV.ROOTS.map(async r => [r, (await d.ref(r).get()).val()])));
async function lastTimes(d) {                                      // a setting's last change where it is kept: a game's settings saves (config/versionLog), the copies made here (admin/envLog)
  const [vl, log] = await Promise.all([d.ref('config/versionLog').get(), d.ref('admin/envLog').orderByKey().limitToLast(300).get()]);
  const tune = {};
  for (const [t, vs] of Object.entries(vl.val() || {})) for (const v of Object.values(vs || {})) if (v && Number.isFinite(v.at) && !(tune[t] >= v.at)) tune[t] = v.at;
  return { tune, log: Object.values(log.val() || {}) };
}
// Anything else that goes wrong: said in words on the page (never a bare "internal"), and logged in full.
const envFail = (what, e) => { if (e instanceof HttpsError) throw e; logger.error(`envs: ${what} failed`, { err: String(e && e.stack || e) }); throw new HttpsError('unavailable', `${what} failed: ${String(e && e.message || e).slice(0, 200)}`); };
exports.envCompare = onCall(Object.assign({ timeoutSeconds: 60 }, CALL), async req => {
  needAdmin(req);
  try {
  const peer = peerOf();
  const [here, there] = await Promise.all([readRoots(db), inTime(readRoots(peer.db)).catch(e => noPeer(e, peer.project))]);
  const [th, tp] = await Promise.all([lastTimes(db), inTime(lastTimes(peer.db)).catch(() => ({ tune: {}, log: [] }))]);
  return { here: { project: projectId, env: ENV.envOf(projectId), values: here, times: th }, peer: { project: peer.project, env: ENV.envOf(peer.project), values: there, times: tp }, roots: ENV.ROOTS };
  } catch (e) { envFail('Reading the environments', e); }
});
// One setting copied: d { path, to: 'here' | 'peer', from, was } (from: the source's value the page showed, was: the
// target's). The value written is the source's as read now, never one sent by the page.
exports.envCopy = onCall(CALL, async req => {
  const uid = needAdmin(req), d = req.data || {};
  if (!ENV.allowed(d.path)) throw new HttpsError('invalid-argument', 'Not a setting this page may copy.');
  if (d.to !== 'here' && d.to !== 'peer') throw new HttpsError('invalid-argument', 'Copy to where?');
  const peer = peerOf();
  const src = d.to === 'here' ? peer : { db, project: projectId }, dst = d.to === 'here' ? { db, project: projectId } : peer;
  let from, was;
  try { [from, was] = await inTime(Promise.all([src.db.ref(d.path).get(), dst.db.ref(d.path).get()])).then(r => r.map(x => x.val())); } catch (e) { await noPeer(e, peer.project); }
  try {
  if (!ENV.same(from, d.from) || !ENV.same(was, d.was)) return { ok: false, changed: true, from, was };   // (either side changed since the page read it: look again)
  if (ENV.same(from, was)) return { ok: true, same: true };
  const email = (req.auth.token && req.auth.token.email) || null, at = now();
  await inTime(dst.db.ref(d.path).set(from === undefined ? null : from));
  const game = ENV.tuneGame(d.path);
  if (game) {                                                       // a game's settings changed there: a new settings version there, as the admin's Save makes (core/tune.js)
    const r = await dst.db.ref(`config/versions/${game}`).transaction(cur => (Number.isInteger(cur) && cur >= 1 ? cur : 1) + 1);
    const key = d.path.slice(`config/tune/${game}/`.length) || '(all)';
    await dst.db.ref(`config/versionLog/${game}/v${r.snapshot.val()}`).set({ at, by: email || uid, ch: { [key]: { from: was == null ? 'default' : was, to: from == null ? 'default' : from } }, note: `copied from ${ENV.envOf(src.project)}` });
  }
  const entry = { at, uid, email, path: d.path, from: ENV.envOf(src.project), to: ENV.envOf(dst.project), old: was == null ? null : JSON.stringify(was), new: from == null ? null : JSON.stringify(from) };
  await Promise.all([db.ref('admin/envLog').push(entry), inTime(peer.db.ref('admin/envLog').push(entry)).catch(() => {})]);
  logger.info('envs: a setting copied', entry);
  return { ok: true, at };
  } catch (e) { envFail('The copy', e); }
});
// ---------- Outfit challenges (28 December 2026: the admin page's Premium; src/ui/gearlocks.js) ----------
// Who wears each piece in PRODUCTION, from either environment's admin page (staging reads it through peerOf): totals alone,
// never a name or an account. A stored look counts whether or not its owner's Premium is on. Read only.
const GEAR_ID = /^[a-z]{2,20}$/;
exports.gearCount = onCall(Object.assign({ timeoutSeconds: 60 }, CALL), async req => {
  needAdmin(req);
  const prod = ENV.envOf(projectId) === 'production' ? { db, project: projectId } : peerOf();
  let looks;
  try { looks = (await inTime(prod.db.ref('gear').get())).val() || {}; } catch (e) { await noPeer(e, prod.project); }
  const counts = {};
  let players = 0;
  for (const look of Object.values(looks)) {
    const on = look && typeof look === 'object' ? Object.values(look).filter(id => typeof id === 'string' && GEAR_ID.test(id)) : [];
    if (on.length) players++;
    for (const id of on) counts[id] = (counts[id] || 0) + 1;
  }
  return { ok: true, from: ENV.envOf(prod.project), players, counts };
});
// Many settings applied at once (the page's checkboxes and Apply, December 2026): d { to: 'here' | 'peer', items: [{ path,
// from, was }] } (from: the source's value the page showed, was: the target's). Every item is checked first: a path this
// page may copy, none twice or inside another (envRules applyProblem), and both sides still as the page showed them; any
// failure writes nothing and says which. Then ONE multi-path update on the target holds every value (the source's as read
// now, never the page's), each changed game's new settings version and its log line, and the copy log's entries
// (admin/envLog), so they all land together or none do; the log on the source side follows.
exports.envApply = onCall(Object.assign({ timeoutSeconds: 60 }, CALL), async req => {
  const uid = needAdmin(req), d = req.data || {};
  const bad = ENV.applyProblem(d.items);
  if (bad) throw new HttpsError('invalid-argument', bad);
  if (d.to !== 'here' && d.to !== 'peer') throw new HttpsError('invalid-argument', 'Apply to where?');
  const peer = peerOf();
  const src = d.to === 'here' ? peer : { db, project: projectId }, dst = d.to === 'here' ? { db, project: projectId } : peer;
  const items = d.items.map(it => ({ path: it.path, from: it.from === undefined ? null : it.from, was: it.was === undefined ? null : it.was }));
  let now0;
  try {                                                             // both sides as they are now, read together
    now0 = await inTime(Promise.all(items.map(async it => { const [a, b] = await Promise.all([src.db.ref(it.path).get(), dst.db.ref(it.path).get()]); return { from: a.val(), was: b.val() }; })), 30000);
  } catch (e) { await noPeer(e, peer.project); }
  try {
    const changed = items.filter((it, k) => !ENV.same(now0[k].from, it.from) || !ENV.same(now0[k].was, it.was)).map(it => it.path);
    if (changed.length) return { ok: false, changed, applied: 0 };   // (a side changed since the page read it: nothing written; look again)
    const todo = items.map((it, k) => Object.assign({}, it, { from: now0[k].from, was: now0[k].was })).filter(it => !ENV.same(it.from, it.was));
    if (!todo.length) return { ok: true, applied: 0, same: items.length };
    const email = (req.auth.token && req.auth.token.email) || null, at = now(), up = {}, entries = [];
    for (const it of todo) up[it.path] = it.from === undefined ? null : it.from;
    const games = {};                                               // each game whose settings change: one new settings version for all of its changes (core/tune.js)
    for (const it of todo) { const g = ENV.tuneGame(it.path); if (g) (games[g] = games[g] || []).push(it); }
    const vers = await inTime(Promise.all(Object.keys(games).map(async g => [g, (await dst.db.ref(`config/versions/${g}`).get()).val()])));
    for (const [g, cur] of vers) {
      const v = (Number.isInteger(cur) && cur >= 1 ? cur : 1) + 1, ch = {};
      for (const it of games[g]) ch[it.path.slice(`config/tune/${g}/`.length) || '(all)'] = { from: it.was == null ? 'default' : it.was, to: it.from == null ? 'default' : it.from };
      up[`config/versions/${g}`] = v;
      up[`config/versionLog/${g}/v${v}`] = { at, by: email || uid, ch, note: `copied from ${ENV.envOf(src.project)}` };
    }
    for (const it of todo) {
      const entry = { at, uid, email, path: it.path, from: ENV.envOf(src.project), to: ENV.envOf(dst.project), old: it.was == null ? null : JSON.stringify(it.was), new: it.from == null ? null : JSON.stringify(it.from), batch: todo.length };
      entries.push(entry);
      up[`admin/envLog/${dst.db.ref('admin/envLog').push().key}`] = entry;
    }
    await inTime(dst.db.ref().update(up), 30000);                   // the one atomic write: every setting, the versions and the target's log together
    const other = src.db, more = {};                                // the log on the source side too (a second database: after, never part of the change)
    for (const e of entries) more[`admin/envLog/${other.ref('admin/envLog').push().key}`] = e;
    await inTime(other.ref().update(more)).catch(err => logger.warn('envs: the source side\'s log not written', { err: String(err && err.message || err) }));
    logger.info('envs: settings applied', { n: todo.length, to: ENV.envOf(dst.project), paths: todo.map(it => it.path) });
    return { ok: true, applied: todo.length, same: items.length - todo.length, at, versions: Object.fromEntries(vers.map(([g, cur]) => [g, (Number.isInteger(cur) && cur >= 1 ? cur : 1) + 1])) };
  } catch (e) { envFail('Applying the settings', e); }
});
exports.testAlert = onCall(Object.assign({ secrets: BOUND_SECRETS }, CALL), async req => {
  needAdmin(req);
  const ac = B.alertConfig(await adminConfig()), d = req.data || {};
  const use = Object.assign({}, ac, d.sms !== undefined || d.email !== undefined ? { sms: !!d.sms, email: !!d.email } : {});
  const res = await sendAlert(use, { subject: 'Tic Tac Chaos: test alert', text: `Tic Tac Chaos: a test alert. When someone searches alone, the alert comes here. ${ac.site}?play=find` });
  await db.ref('alertLog').push({ at: now(), test: true, channels: res });
  return res;
});

/* ===================== the game: moves, timeouts, resigning ===================== */
// One change to a game, run as a transaction on games/{id} (public and hidden parts together).
// `step(rec, side, pub)` returns the engine's answer; on success the new record is written, the turn
// clock started and, if the match is over, the result recorded afterwards.
async function changeGame(id, uid, step, what, again) {   // what: the kind of change, for the match's log ('move', 'pick', 'reveal', 'start', 'open', 'timeout', 'resign', 'bot')
  let out = { ok: false, reason: 'missing' }, over = false, info = null, who = null, end = null, daily = null, dealt = null, humans = [], created = null;
  const res = await db.ref(`games/${id}`).transaction(cur => {
    if (cur === null) { out = { ok: false, reason: 'missing' }; return cur; }   // (a first guess from an empty cache: retried with the real value)
    const pub = cur.pub;
    const side = uid && pub ? sideOf(pub, uid) : null;
    const rep = again && side ? again(parse(pub.state), side) : null;   // (a move sent again after its answer was lost: answered, never played twice, the one that ended the match too)
    if (rep && (rep.ok || pub.status === 'playing')) { out = rep; return undefined; }
    if (!pub || pub.status !== 'playing') { out = { ok: false, reason: 'over' }; return undefined; }
    if (uid && !side) { out = { ok: false, reason: 'not-player' }; return undefined; }
    who = side;
    const rec = { state: parse(pub.state), secrets: parse(cur.sec), sides: sidesOf(cur) }, turn0 = rec.state.turn;
    const r = step(rec, side, pub);
    if (!r.ok) { out = { ok: false, reason: r.reason }; return undefined; }
    const t = now();
    // The turn's clock is set once, when the turn passes on: an action within the turn (a Risky Rolls roll,
    // a Sea Battle or Hangman follow-up, Find the Pair's first card) keeps the deadline the turn started with.
    if (r.entries && (r.rec.state.turn !== turn0 || r.rec.state.winner)) E.armClock(r.rec.state, r.entries, t);
    else if (r.rec.state.turn !== turn0 && E.isDaily(r.rec.state.timer)) E.armClock(r.rec.state, [], t);   // (a daily game's turn passed with nothing to play back, a missed turn: the next turn's time starts now)
    E.dailyLapseDone(r.rec.state);                                // (a daily game's attempt in: its lapse goes with the square let go)
    dealt = takeDealt(r.rec); humans = ['X', 'O'].map(s => pub.players[s]).filter(p => p && p.uid && !p.bot).map(p => p.uid);   // (a reset's new word, Letter Hive's new letters: each player's list, after the write)
    pub.state = JSON.stringify(r.rec.state); cur.sec = JSON.stringify(r.rec.secrets || {});
    if (r.rec.sides) cur.sides = packSides(r.rec.sides);          // (each side's own parts of the race squares: that side alone reads its node)
    pub.updated = t; created = pub.created;
    over = !!r.rec.state.winner;
    const tm = r.rec.state.timer;
    end = over ? { w: r.rec.state.winner, why: r.rec.state.winReason || null, resigned: r.rec.state.resigned || null, left: E.matchClock(tm) ? `${Math.round(tm.bank.X / 1000)}/${Math.round(tm.bank.O / 1000)}` : null } : null;   // (left: a match clock's time left each, X/O seconds, for the log)
    if (over) { pub.status = 'over'; pub.ended = t; cur.dl = 1; }      // 1: over, the result still to record
    else cur.dl = E.clockDeadline(r.rec.state.timer) || null;
    out = Object.assign({ ok: true, seq: r.rec.state.seq }, r.out || {});   // (out: what goes back to the phone with it, e.g. an attention game's round at Start)
    info = { entries: r.entries || null, sameTurn: r.rec.state.turn === turn0 };
    if (pub.mode === 'daily') daily = { pub: { players: pub.players }, st: r.rec.state, turn0, missed: r.missed || null };   // (each player's list, and their notifications: after the write)
    return cur;
  }, undefined, false);
  if (out.again) return out;
  if (!res.committed && out.ok) out = { ok: false, reason: 'busy' };
  const t = now(), lw = what || 'move', ev = [];
  if (out.ok) {
    const es = (info && info.entries) || [];
    for (const e of es) { const x = ML.entryEvent(Object.assign({}, e, lw === 'timeout' ? { timeout: true } : {}), t); if (x) ev.push(x); }
    if (!es.length) ev.push({ t, k: lw, s: who || undefined, seq: out.seq, src: 'srv' });
    if (lw === 'bot') ev.forEach(e => { e.bot = true; });
    if (end) ev.push({ t, k: 'end', w: end.w, why: end.why || undefined, resigned: end.resigned || undefined, left: end.left || undefined, src: 'srv' });
  } else if (!['stale', 'early', 'missing', 'same'].includes(out.reason) && await rateOk('reject', uid || id, 20)) ev.push({ t, k: 'reject', s: who || undefined, what: lw, why: out.reason, src: 'srv' });   // (stale, early: the server's own timing checks, not a refusal of anyone's move; a loop of bad moves: logged 20 times a minute at most)
  await Promise.all([
    ev.length ? mlogSafe(ML.mmKey(id), ev) : null,
    res.committed && out.ok ? factSafe(countTurns(created, id, ev, t)) : null,
    res.committed && out.ok ? wordsDealt(humans, dealt) : null,
    res.committed && out.ok && daily && !over ? dailyChanged(id, daily, t).catch(e => logger.error('daily', id, e)) : null,
    res.committed && over ? finishGame(id).catch(e => logger.error('finishGame', id, e)) : null,
    res.committed && out.ok && info && info.entries && !over ? afterBotChange(id, info).catch(e => logger.error('bot plan', id, e)) : null,   // (a game against a bot: its next move)
  ]);
  return out;
}
// A move (or Find the Pair's first card, kind 'pick'; Trivia's question turned up, kind 'reveal'; an attention game's Start, kind 'start') from the player on the move.
// A full CPU for the move (December 2026): at the default 0.167 vCPU an instance takes one request at a time, so a move
// arriving while the warm instance was busy (the other player's, a daily game's lists and notifications after a move)
// waited for a new one to start cold: seconds before a spin showed. With a whole CPU an instance takes many at once and a
// cold one loads in a fraction of the time. (About $4.40 a month more per environment for its one warm instance.)
exports.move = onCall(Object.assign({ cpu: 1 }, HOT), async req => {
  const uid = needUid(req), d = req.data || {}, id = gameId(d.game);
  if (d.kind === 'go') return changeGame(id, uid, (rec, side) => E.applyOnlineGo(rec, side, now()), 'go');   // the other side's turn played back on this phone (or skipped): this player's clock starts now
  const i = d.square;
  if (!Number.isInteger(i) || i < 0 || i > 8) return { ok: false, reason: 'bad' };
  if (d.kind === 'redStart') {
    if (!await rateOk('redStart', uid, 30)) return { ok: false, reason: 'busy' };
    const r = await changeGame(id, uid, (rec, side) => RED.start(E, rec, side, i, uid, now()), 'start');
    return { ...r, sent: now() };
  }
  if (d.kind === 'redEdge') {
    const received = now();
    if (!await rateOk('redEdge', uid, 180)) return { ok: false, reason: 'busy' };
    return RED.edge(db.ref(`games/${id}/sec`), uid, i, d.start, d.times, received);
  }
  if (d.kind === 'redCue') {
    if (!await rateOk('redCue', uid, 90)) return { ok: false, reason: 'busy' };
    const cur = (await db.ref(`games/${id}`).get()).val(), pub = cur?.pub;
    if (pub?.status !== 'playing' || pub.chaos) return { ok: false, reason: 'over' };
    const side = sideOf(pub, uid);
    if (!side) return { ok: false, reason: 'not-player' };
    return RED.cue(E, { state: parse(pub.state), secrets: parse(cur.sec) }, side, i, d.start, d.index, now);
  }
  if (d.kind === 'pick') {
    const card = d.card == null ? null : d.card;
    return changeGame(id, uid, (rec, side) => E.applyOnlinePick(rec, side, i, card), 'pick');
  }
  if (d.kind === 'reveal') return changeGame(id, uid, (rec, side) => E.applyOnlineReveal(rec, side, i), 'reveal');   // Trivia: the question turned up (the turn goes on)
  if (d.kind === 'start') return changeGame(id, uid, (rec, side) => { const r = E.applyOnlineStart(rec, side, i, now()); if (r.ok) E.dailyLapse(r.rec.state, i, now()); return r; }, 'start');   // (a daily game: an attempt begun lapses on its own, core/timer.js dailyLapse)
  if (d.kind === 'open') return changeGame(id, uid, (rec, side) => E.applyOnlineOpen(rec, side, i), 'open');   // a game with time of its own opened (runners, Sky Hop, Echo, Risky Rolls...): the turn takes its time and is held to the square   // Headcount, Flash, Snapshot, Sky Hop, Scoop Stack, Pinball: Start (held to the square, the round or attempt timed from now; an attention game's round goes back with it; a timeout answers that round)
  if (d.move === undefined) return { ok: false, reason: 'bad' };
  await runConfigNow();
  // Drop a Pin (its move is a place, { lat, lon }) deals its next photo as the move is made: none either player has had,
  // in another match under way since this one was dealt too, so both lists are read again first.
  const had = d.move && typeof d.move === 'object' && d.move.lat !== undefined ? await photosHad(id, uid) : null;
  return changeGame(id, uid, (rec, side) => {
    if (had && rec.secrets) rec.secrets.skip = E.mergeWords({ p: had }, rec.secrets.skip);
    // What the server holds a phone's move to beyond the game's rules (core/verify.js, security review F3): never a
    // timeout ('auto' is the server's to play), a run with its inputs and no longer than the turn has lasted (the
    // turn's deadline, less its limit, is when it began, after the last move's playback), an attempt after Start
    // with its inputs and no longer than the time since, an attention game's answer after Start and in time.
    const tm = rec.state.timer, dl = E.clockDeadline(tm);
    if (E.matchClock(tm) && dl != null && now() > dl + MATCH_CLOCK_LATE_MS) return E.applyOnlineTimeout(rec, seedRng());   // a match clock already at zero: too late, the player has lost on time
    const full = E.fullState(rec), sq = full.squares && full.squares[i];
    if (!sq) return { ok: false, reason: 'bad' };
    if (full.lock != null && full.lock !== i) return { ok: false, reason: 'locked' };   // (held to another square: as the engine refuses it, before anything else is asked of the move)
    const t = full.timer, chk = sq.mini.type === 'redlight'
      ? RED.check(E, rec, sq.mini, side, i, d.move, now())
      : E.onlineCheck(sq.mini, side, d.move, now(), t && t.limit && t.deadline != null ? E.turnBegan(t) : null);
    if (chk && chk.why) return { ok: false, reason: chk.why };
    return E.applyOnlineMove(rec, side, i, chk && chk.move !== undefined ? chk.move : d.move, seedRng(), { rep: d.rep, at: now() });   // (at: the server's clock, the square's time: core/board.js sqEntry)   // (rep: the mover's inputs before the move, checked and kept by the engine for the other phone's replay)
  }, 'move', (st, side) => E.moveAgain(st, side, d.seq));
});
const MATCH_CLOCK_LATE_MS = 1500;   // a move reaching the server this long after a match clock's zero counts as too late (the connection's slack)
// The turn's time is up: the player on the move misses the turn (a move under way ends as it stands), or
// loses the match on a second miss in a row (core/board.js timeoutMove). Only once the deadline has really
// passed, by the server's clock.
function timeoutStep(rec) {
  const t = rec.state.timer, dl = E.clockDeadline(t);
  if (rec.state.winner) return { ok: false, reason: 'over' };
  if (dl == null || now() < dl) return { ok: false, reason: 'early' };
  const red = RED.settle(E, rec, now());   // Red Light: a run the eyes already judged counts as it was played, never thrown away
  if (red) return E.applyOnlineMove(rec, rec.state.turn, red.i, red.move, seedRng(), { at: now() });
  return E.applyOnlineTimeout(rec, seedRng());
}
exports.timeout = onCall(CALL, async req => {
  const uid = needUid(req), id = gameId((req.data || {}).game);
  await runConfigNow();
  if (await runBot(id, { when: 'force' }).catch(() => false)) return { ok: true };   // a bot on the move moves instead (it never times out)
  return changeGame(id, uid, timeoutStep, 'timeout');
});
// Leaving a matchmaking game through the menu: a resignation, which loses the match.
exports.resign = onCall(CALL, async req => {
  const uid = needUid(req), id = gameId((req.data || {}).game);
  if ((await db.ref(`games/${id}/pub/chaos`).get()).val() === true) return scResign(id, uid);
  return changeGame(id, uid, (rec, side) => E.applyOnlineResign(rec, side), 'resign');
});

/* ===================== the result: ratings, records, leaderboard, history ===================== */
// Runs once per finished game (a claim on the game makes sure of it; a claim older than a minute that
// never finished is taken over by the sweep).
async function finishGame(id) {
  const claim = crypto.randomUUID();
  const fresh = await db.ref(`games/${id}/pub/recorded`).transaction(cur => {
    if (cur && (cur.done || now() - cur.at < 60000)) return undefined;
    return { at: now(), claim };
  }, undefined, false);
  if (!fresh.committed) return false;
  const g = (await db.ref(`games/${id}`).get()).val();
  if (!g || !g.pub || g.pub.status !== 'over') return false;
  const pub = g.pub, st = parse(pub.state);
  const bg = (await db.ref(`botGames/${id}`).get()).val();      // a game against a bot: its own stats; the player's record as the admin chose
  const counted = !bg;                                              // a match against the computer (asked for, labelled) never counts on the Find Match record
  const names = { X: pub.players.X.name, O: pub.players.O.name };
  const final = pub.chaos ? E.scFinal(scOf(g), names) : finalOf({ state: st, secrets: parse(g.sec), sides: sidesOf(g) }, names);   // (a Super Chaos match: every square revealed from the server's record)
  const how = R.howEnded(st), t = pub.ended || now();
  const up = {};
  const result = { winner: st.winner === 'X' || st.winner === 'O' ? st.winner : null, how, records: {} };   // (a draw: no winner)
  const friend = pub.mode === 'friend' || pub.mode === 'daily';   // a friend room's match (or a daily game, December 2026: the friends' record too): the friends record, for players with an account (a guest without one: no record, no history)
  const [px, po] = await Promise.all(['X', 'O'].map(s => db.ref(`users/${pub.players[s].uid}`).get().then(v => v.val() || {})));
  const named = { X: !!px.username, O: !!po.username };
  for (const [s, p] of [['X', px], ['O', po]]) {                 // every Find Match game: both records and the mini-game stats
    const res = R.resultFor(st, s), d = R.recordDelta(res), r0 = recordOf(p);
    if (friend) { if (named[s]) recordUp(up, pub.players[s].uid, res, final.squares, s, true); result.records[s] = r0; continue; }
    if (!counted && pub.players[s].uid === bg.human) { result.records[s] = r0; continue; }   // left out of the record: as it was
    recordUp(up, pub.players[s].uid, res, final.squares, s, false);
    result.records[s] = { wins: r0.wins + d.wins, losses: r0.losses + d.losses, draws: r0.draws + d.draws };   // as the results screen shows it
  }
  if (R.RATINGS_ENABLED && pub.mode === 'ranked' && !bg) {        // (switched off for now; never for a game against a bot)
    const scoreX = st.winner === 'X' ? 1 : st.winner === 'O' ? 0 : 0.5;
    const next = R.elo(px.rating || R.START_RATING, po.rating || R.START_RATING, scoreX);
    result.ratings = {};
    for (const [s, p] of [['X', px], ['O', po]]) {
      const uid = pub.players[s].uid, before = p.rating || R.START_RATING;
      result.ratings[s] = { before, after: next[s], delta: next[s] - before };
      up[`users/${uid}/rating`] = next[s];
      const games = (p.games || 0) + 1;
      up[`leaderboard/${uid}`] = games >= R.LEADERBOARD_MIN_GAMES ? Object.assign({ username: p.username, rating: next[s], games }, result.records[s]) : null;
    }
  }
  const psFor = [];                                                 // each player's stats page, counted once the match is written (psAdd)
  for (const s of ['X', 'O']) {
    const me = pub.players[s], them = pub.players[E.other(s)];
    if (friend && !named[s]) continue;                            // (no account: nothing kept for them)
    const opp = friend && !named[E.other(s)] ? { uid: null, name: them.name } : them;   // (only an opponent with a registered username counts as someone: Top opponents)
    up[`history/${me.uid}/${id}`] = historyRecord(pub.mode, s, opp, st, final, t, result.ratings && result.ratings[s]);
    const pf = pub.chaos ? null : E.orderFacts(E.matchStats(st).squares, st.mp, s);   // the order facts (src/core/playerstats.js): the stats page's openers, first wins, comebacks
    if (pf) up[`history/${me.uid}/${id}`].pf = pf;
    psFor.push([me.uid, E.entryOf(up[`history/${me.uid}/${id}`])]);
    if (!bg) oppUp(up, me.uid, opp, R.resultFor(st, s), t);   // (a game against a bot: no one's Top opponents)
    if (!friend) up[`active/${me.uid}`] = null;
  }
  if (friend && pub.room && st.winReason === 'timeout') up[`rooms/${pub.room}/status`] = 'over';
  if (friend && pub.room) {                                      // the room's best-of-3 (CL-23): a match win to the winner's account, every finished match counted; reset by the next start once decided (startRoom)
    up[`rooms/${pub.room}/series/n`] = ServerValue.increment(1);
    if (result.winner) up[`rooms/${pub.room}/series/${pub.players[result.winner].uid}`] = ServerValue.increment(1);
  }   // a forfeit: the room is closed (both phones show the result; no rematch)
  up[`games/${id}/pub/result`] = result;
  up[`games/${id}/pub/final`] = JSON.stringify(final);
  up[`games/${id}/pub/recorded`] = { at: now(), claim, done: true };
  up[`games/${id}/dl`] = null;
  const humans = ['X', 'O'].filter(s => !(bg && pub.players[s].uid === bg.bot)).map(s => pub.players[s].uid);
  const own = await anyOwner(humans).catch(() => false);           // a match with the owner in it (an admin account or an owner device): marked on its row
  const sum = E.matchStats(st);
  if (!pub.chaos && (st.winReason === 'resign' || st.winReason === 'timeout') && (st.winner === 'X' || st.winner === 'O')) {   // given up part way: the quit facts (core/quit.js), from the record
    const q = E.quitFacts(st, st.resigned || E.other(st.winner), st.quitBy === 'drop' ? 'drop' : st.winReason === 'timeout' ? 'timeout' : 'menu', t);
    if (q) sum.q = q;
  }
  factEndPaths(pub.created || t, id, sum, t - (pub.created || t), t, own, up);   // the match's row: its result, length and squares
  up[`${factPath(pub.created || t, id)}/t0`] = pub.created || t; up[`${factPath(pub.created || t, id)}/m`] = bg ? 'bot' : pub.mode;   // (as its start wrote them: a match under way when rows began still has a whole row)
  if (bg) {
    Object.assign(up, { [`botGames/${id}/live`]: null, [`botGames/${id}/next`]: null, [`botGames/${id}/done`]: true, [`botGames/${id}/winner`]: st.winner || null });
  }
  if (pub.mode === 'daily') { Object.assign(up, await dailyIndexUp(id, pub, st, t)); up[`dailyDue/${id}`] = null; }   // (each player's list: the result)
  if (!bg && !pub.chaos && named.X && named.O && pub.players.X.uid !== pub.players.O.uid) {
    await updateBoards([pub.players.X.uid, pub.players.O.uid], async () => {
      const rg = await rateGame(pub, st, t, { X: px.username, O: po.username });
      const badge = rg.rated ? { rated: rg.rated } : { unrated: true };
      return { ...up, ...rg.up, [`games/${id}/pub/result`]: { ...result, ...badge } };
    });
  } else await db.ref().update(up);
  for (const [uid, e] of psFor) if (!bg || uid !== bg.bot) await psAdd(uid, e, bg ? null : 'pso');   // (a match against a bot: all games only, never vs Human)
  if (pub.mode === 'daily') {                                  // (the result, on the phone: never to a player looking at the game, December 2026, the owner's ask)
    const pres = (await db.ref(`gpresence/${id}`).get()).val() || {};
    for (const s of ['X', 'O']) await (!inFront(pres[s]) ? pushTo(pub.players[s].uid, 'over', pub.players[E.other(s)].name, { game: id }, { x: { res: R.resultFor(st, s), how: st.winReason }, badge: true }) : badgeSync(pub.players[s].uid));
  }
  for (const s of ['X', 'O']) if (named[s]) await syncProfile(pub.players[s].uid);   // the public profiles, with the new records
  await seenNow(['X', 'O'].filter(s => (!bg || pub.players[s].uid !== bg.bot) && (!friend || named[s])).map(s => 'u:' + pub.players[s].uid), t).catch(e => logger.error('seen', e));
  return true;
}
// Read each player's revision BEFORE their skill, opt-out or pair count. The game writer can advance it only
// one step. If either player changed meanwhile, nothing was written: redo just the board calculation. A game's
// recorded.claim also has to match and still be unfinished, even if the sweep took over during the calculation.
async function updateBoards(uids, prepare) {
  const revs = () => Promise.all(uids.map(uid => db.ref(`lbRev/${uid}`).get().then(s => s.val() || 0)));
  for (let i = 0; i < 12; i++) {
    const prev = await revs(), up = await prepare();
    uids.forEach((uid, k) => { up[`lbRev/${uid}`] = prev[k] + 1; });
    try { await commitGame(up); return; }
    catch (e) {
      if (!writeConflict(e) || (await revs()).every((r, k) => r === prev[k])) throw e;
    }
  }
  throw new Error('Leaderboard changed repeatedly while saving.');
}
// The leaderboard's part of a finished game between two players with accounts (src/core/leaderboard.js): every game counts,
// unless the admin set a limit a week between the same two (admin/config/lb/cap; the pair's games counted in lbPair/{week}/{pair}); a counted
// one moves both Elo ratings (skill/{uid}, also Find Match's pairing), each player's own tally (lbMine/{uid}) and their
// public rows (lbAll/{uid}, lbWeek/{week}/{uid}) unless they hid from the boards (prefs/{uid}/lb false).
async function rateGame(pub, st, t, names) {
  const ux = pub.players.X.uid, uo = pub.players.O.uid, wk = E.lbWeek(t);
  const read = p => db.ref(p).get().then(v => v.val());
  const pair = `lbPair/${wk}/${E.lbPairKey(ux, uo)}`;
  const [limit, n] = await Promise.all([read('admin/config/lb/cap'), read(pair)]);
  const cap = E.lbCapOf(limit), count = Number.isInteger(n) ? n : 0;
  if (cap && count >= cap) return {};
  const [sx, so, mx, mo, hx, ho] = await Promise.all([read(`skill/${ux}`), read(`skill/${uo}`), read(`lbMine/${ux}`), read(`lbMine/${uo}`), read(`prefs/${ux}/lb`), read(`prefs/${uo}/lb`)]);
  const nx = R.skillUpdate(sx, so, st.winner === 'X' ? 1 : st.winner === 'O' ? 0 : 0.5);
  // My Stats keeps the last rating recorded on each New York day. Recompute on retry, even for an older match.
  const day = nyDay(now());
  const up = { [pair]: count + 1 }, rated = {};   // counted even without a cap, in the SAME write as the result
  for (const [s, uid, mine, hid, was] of [['X', ux, mx, hx, sx], ['O', uo, mo, ho, so]]) {
    const m = E.lbMineAfter(mine, R.resultFor(st, s), nx[s], t), rows = E.lbRows(names[s], m, hid !== false, t);
    const before = Number.isFinite(was) ? was : R.SKILL_START;
    rated[s] = { before, after: nx[s], delta: nx[s] - before, n: m.n };
    up[`skill/${uid}`] = nx[s];
    up[`lbMine/${uid}`] = m;
    up[`lbTrend/${uid}/${day}`] = nx[s];
    up[`lbAll/${uid}`] = rows.all;
    up[`lbWeek/${wk}/${uid}`] = rows.week;
  }
  return { up, rated };
}
// Showing or hiding oneself on the leaderboard (Settings): the choice kept on the account, and the public rows written
// from the player's own tally or taken away.
async function lbSet(uid, on, t) {
  const name = (await db.ref(`users/${uid}/username`).get()).val();
  await updateBoards([uid], async () => {
    const rows = E.lbRows(name, (await db.ref(`lbMine/${uid}`).get()).val(), on, t);
    return { [`prefs/${uid}/lb`]: on, [`lbAll/${uid}`]: rows.all, [`lbWeek/${E.lbWeek(t)}/${uid}`]: rows.week };
  });
  return name;
}
exports.lbShow = onCall(CALL, async req => {
  const uid = await needAccount(req), on = (req.data || {}).on !== false;
  await lbSet(uid, on, now());
  return { ok: true, on };
});
// The admin hides any player from the leaderboard, or shows them again (December 2026, Jared: test accounts with no login,
// e.g. tester1): the same switch as the player's own Settings row (prefs/{uid}/lb), set by username. { list: true } names
// every player hidden now, by the admin or by themselves.
exports.lbHide = onCall(CALL, async req => {
  needAdmin(req);
  const d = req.data || {};
  if (d.list) {
    const prefs = (await db.ref('prefs').get()).val() || {};
    const uids = Object.keys(prefs).filter(u => prefs[u] && prefs[u].lb === false);
    const names = await Promise.all(uids.map(u => db.ref(`users/${u}/username`).get().then(v => v.val())));
    return { ok: true, hidden: uids.map((uid, i) => ({ uid, name: names[i] || null })) };
  }
  const name = typeof d.name === 'string' ? d.name.trim().toLowerCase() : '';
  const uid = typeof d.uid === 'string' && /^[A-Za-z0-9]{6,64}$/.test(d.uid) ? d.uid : name && /^[a-z0-9_]{1,30}$/.test(name) ? (await db.ref(`usernames/${name}`).get()).val() : null;
  if (!uid) return { ok: false, reason: 'none' };
  const on = d.on === true;
  return { ok: true, on, uid, name: await lbSet(uid, on, now()) };
});

// No client-provided UID, date, grant or provider. Authentication and the staging gate still
// apply while features/premium is hidden. Membership and public launch are independent.
exports.premiumSync = onCall(CALL, async req => {
  const uid = needLogin(req);
  if (!await rateOk('premiumSync', uid, 12)) throw new HttpsError('resource-exhausted', 'Try again in a minute.');
  return { ok: true, premium: await premium.syncEarly(db, uid) };
});
const apple = require('./apple-premium.js').handlers({ db, projectId, needAccount, rateOk });
exports.applePremiumAccount = onCall(CALL, apple.account);
exports.applePremiumVerify = onCall(CALL, apple.verify);
exports.applePremiumNotifications = onRequest({ cors: false, invoker: 'public' }, apple.notifications);

// Dashboard grants change one source. Suspension pauses access from every source.
exports.premiumGrant = onCall(CALL, async req => {
  const by = needAdmin(req), d = req.data || {};
  if (d.list === true && d.on === undefined && d.suspended === undefined) {
    const all = (await db.ref('premium').get()).val() || {};
    const t = now();
    const uids = Object.keys(all).filter(u => all[u].suspended === true || premium.premiumOn(all[u], t));
    const names = await Promise.all(uids.map(u => db.ref(`users/${u}/username`).get().then(v => v.val())));
    return { ok: true, members: uids.map((uid, i) => ({ uid, name: names[i] || null, ...premium.memberInfo(all[uid], t) })) };
  }
  const suspension = typeof d.suspended === 'boolean' && d.on === undefined;
  const grant = typeof d.on === 'boolean' && d.suspended === undefined;
  if (d.list !== undefined || !(suspension || grant)) {
    throw new HttpsError('invalid-argument', 'Choose one Premium action.');
  }
  const name = typeof d.name === 'string' ? d.name.trim().toLowerCase() : '';
  const byUid = typeof d.uid === 'string' && /^[A-Za-z0-9]{6,64}$/.test(d.uid) && d.name === undefined;
  const byName = !suspension && d.uid === undefined && /^[a-z0-9_]{1,30}$/.test(name);
  if (!byUid && !byName) throw new HttpsError('invalid-argument', 'Choose one player.');
  const uid = byUid ? d.uid : (await db.ref(`usernames/${name}`).get()).val();
  if (!uid) return { ok: false, reason: 'none' };
  const username = (await db.ref(`users/${uid}/username`).get()).val();
  if (d.on === true && !username) return { ok: false, reason: 'none' };
  const v = suspension ? await premium.setSuspended(db, uid, d.suspended)
    : await premium.updateAdmin(db, uid, d.on ? { at: now(), by } : null);
  if (d.suspended && !v) return { ok: false, reason: 'none' };
  return { ok: true, on: premium.premiumOn(v), suspended: v?.suspended === true, uid, name: username || null };
});

// Weekly votes (December 2026, premium; src/core/votes.js has the rules and the nodes). voteCast { kind, type }: a premium
// member's ballot in this week's vote while it is open (a ballot may be changed until the close: the old choice's count
// goes down as the new one's goes up, all in one update after the ballot's own transaction). While premium is hidden
// (features/premium false) only an admin may vote, and only with premium too.
async function voteSchedNow() { return E.voteSched((await db.ref('config/votes').get()).val()); }
async function rememberLineupVotes(wk, ...plans) {
  const up = {};
  for (const input of plans) {
    const plan = E.votePlan(input);
    for (const kind of E.VOTE_KINDS) {
      if (!plan?.[kind]) continue;
      for (const type of Object.values(plan[kind])) {
        if (E.TYPES.includes(type)) up[`admin/lineupVoteHistory/${wk}/${kind}/${type}`] = true;
      }
    }
  }
  if (Object.keys(up).length) await db.ref().update(up);
}

// An open plan can be edited or cleared. Retain each candidate players had a chance to see.
exports.lineupVoteHistory = onValueWritten({ ref: '/votes/{wk}', retry: true }, async event => {
  const { wk } = event.params, at = Date.parse(event.time);
  if (E.lbWeek(at) !== wk || E.votePhase(wk, await voteSchedNow(), at) !== 'open') return;
  await rememberLineupVotes(wk, event.data.before.val(), event.data.after.val());
});

async function voteAccess(req, t) {
  const uid = await needAccount(req), expected = (req.data || {}).wk;
  const admin = !!(req.auth.token && req.auth.token.admin === true);
  const wk = E.lbWeek(t);
  const [live, prem, sched, planned] = await Promise.all([db.ref('features/premium').get(), db.ref(`premium/${uid}`).get(), voteSchedNow(), db.ref(`votes/${wk}`).get()]);
  if (live.val() !== true && !admin) return { reason: 'hidden' };
  if (!premium.premiumOn(prem.val(), t)) return { reason: 'premium' };
  if ((expected != null && expected !== wk) || E.votePhase(wk, sched, t) !== 'open') return { reason: 'closed' };
  return { uid, wk, plan: E.votePlan(planned.val()) };
}
const voteIncludes = (pair, type) => !!pair && (type === pair.a || type === pair.b);
exports.votePlaytest = onCall(CALL, async req => {
  const { wk, type } = req.data || {};
  if (typeof wk !== 'string' || !E.TYPES.includes(type)) return { ok: false, reason: 'pick' };
  if (!(await rateOk('votePlaytest', needLogin(req), 30))) return { ok: false, reason: 'rate' };
  const v = await voteAccess(req, now());
  const reason = v.reason || (!E.VOTE_KINDS.some(k => voteIncludes(v.plan?.[k], type)) ? 'pick' : null);
  return reason ? { ok: false, reason } : { ok: true };
});
exports.voteCast = onCall(CALL, async req => {
  const d = req.data || {}, kind = E.VOTE_KINDS.includes(d.kind) ? d.kind : null;
  if (!kind || typeof d.type !== 'string') throw new HttpsError('invalid-argument', 'A vote and a game.');
  const { uid, wk, plan, reason } = await voteAccess(req, now());
  if (reason) return { ok: false, reason };
  const pair = plan && plan[kind];
  if (!pair) return { ok: false, reason: 'none' };
  if (!voteIncludes(pair, d.type)) return { ok: false, reason: 'pick' };
  let was = null;
  const r = await db.ref(`voteBallot/${wk}/${uid}/${kind}`).transaction(cur => { was = cur || null; return d.type; });
  if (!r.committed) return { ok: false, reason: 'busy' };
  if (was !== d.type) {
    const up = { [`voteTally/${wk}/${kind}/${d.type}`]: ServerValue.increment(1), [`users/${uid}/voted/${wk}`]: true };   // (voted: the weeks this player voted in, for the outfit challenges: src/ui/gearlocks.js)
    if (was) up[`voteTally/${wk}/${kind}/${was}`] = ServerValue.increment(-1);
    await db.ref().update(up);
  }
  return { ok: true, wk, kind, type: d.type, was };
});
// A mini-game's thumb up or down (src/core/ratings.js), from anyone, a guest too: gameRates/{uid}/{type}, one a player a
// game, the latest. v 0 takes it back. A thumbs down's reasons and note stay until it changes or new ones come.
exports.rateGame = onCall(CALL, async req => {
  const uid = needUid(req), r = E.checkRating(req.data, E.TYPES), t = now();
  if (!r) throw new HttpsError('invalid-argument', 'Not a rating.');
  if (!(await rateOk('rateGame', uid, 40))) return { ok: false, reason: 'rate' };
  const h = S.idOk(req.data.dev) ? S.devHash(req.data.dev) : null;
  const own = !!(req.auth.token && req.auth.token.admin === true) || (!!h && await ownerDev(h)) || (!isAnon(req) && await ownerUid(uid));
  await db.ref(`gameRates/${uid}/${r.type}`).transaction(cur => {
    if (!r.v) return null;
    const row = { v: r.v, at: t };
    const why = r.why !== undefined ? r.why : cur && cur.v === r.v ? cur.why : '', note = r.note !== undefined ? r.note : cur && cur.v === r.v ? cur.note : '';
    if (why) row.why = why;
    if (note) row.note = note;
    if (h) row.h = h;
    if (isAnon(req)) row.g = true;
    if (own) row.own = true;
    return row;
  }, undefined, false);
  return { ok: true };
});
// The sweep's part (every minute): a vote past its close gets its result (voteDone/{wk}: the winners, a level count by a
// coin), its winners flagged for the lineup (the incoming one Coming soon, the leaving one Leaving soon, both undated: the
// exact moment is the vote's), and at the go-live moment the switches change (the incoming game released everywhere, its
// Coming soon cleared; the leaving one un-released, its Leaving soon cleared); each step logged (admin/voteLog, and the
// switches in admin/scheduleLog as a release date's are). Last week's and this week's votes are looked at.
async function applyVotes(t) {
  const sched = await voteSchedNow();
  let n = 0, launched;
  for (const wk of [E.weekAdd(E.lbWeek(t), -2), ...E.voteWeeks(t)]) {
    const ph = E.votePhase(wk, sched, t);
    if (ph === 'open') {
      // A plan saved in advance has no write event when its ballot opens.
      const [plan, seen] = await Promise.all([db.ref(`votes/${wk}`).get(), db.ref(`admin/lineupVoteHistory/${wk}`).get()]);
      if (!seen.exists()) await rememberLineupVotes(wk, plan.val());
      continue;
    }
    if (ph !== 'closed' && ph !== 'live') continue;
    // Jared (21 December 2026): a ballot decides nothing until Premium is launched. While features/premium is Hidden
    // the sweep leaves a closed or due week alone (no result, no Coming soon or Leaving flags, no release switch);
    // once launched, the next sweep settles it as usual.
    if (launched === undefined) launched = (await db.ref('features/premium').get()).val() === true;
    if (!launched) continue;
    const [planV, doneV] = await Promise.all([db.ref(`votes/${wk}`).get(), db.ref(`voteDone/${wk}`).get()]);
    const plan = E.votePlan(planV.val());
    if (!plan) continue;
    let done = doneV.val();
    if (done && (done.live || ph !== 'live')) continue;
    // Two overlapping sweeps must agree on the coin toss and the pre-release switches. Recheck
    // the result after claiming, since a preceding worker may already have finished this step.
    const claim = `admin/voteClaim/${wk}`;
    const lock = await db.ref(claim).transaction(at => at && t - at < 60000 ? undefined : t);
    if (!lock.committed) continue;
    done = (await db.ref(`voteDone/${wk}`).get()).val();
    if (done && (done.live || ph !== 'live')) { await db.ref(claim).remove(); continue; }
    if (!done) {
      const tally = (await db.ref(`voteTally/${wk}`).get()).val() || {}, rnd = () => crypto.randomInt(0, 1000000) / 1000000;
      done = { at: t };
      for (const k of E.VOTE_KINDS) if (plan[k]) done[k] = Object.assign(E.voteWinner(plan[k], tally[k], rnd), plan[k]);
      const rel = (await db.ref('releases').get()).val() || {}, up = { [`voteDone/${wk}`]: done };
      if (done.add && rel[done.add.win] !== true) up[`releases/soon/${done.add.win}`] = true;
      if (done.leave && rel[done.leave.win] === true) up[`releases/leaving/${done.leave.win}`] = true;
      if (ph !== 'live') up[claim] = null;
      up[`admin/voteLog/${db.ref('admin/voteLog').push().key}`] = { at: t, wk, what: 'closed', add: done.add || null, leave: done.leave || null };
      await db.ref().update(up);
      n++;
    }
    if (ph === 'live' && !done.live) {
      const up = { [`voteDone/${wk}/live`]: t, [claim]: null }, did = [], rotation = {};
      const rel = (await db.ref('releases').get()).val() || {};
      const add = done.add?.win, leave = done.leave?.win;
      if (E.TYPES.includes(add) && add !== leave) {
        up[`releases/${add}`] = true;
        up[`releases/soon/${add}`] = null;
        if (!E.isReleased(add, rel)) rotation.incoming = add;
        did.push({ type: add, what: 'released', why: `vote ${wk}` });
      }
      if (E.TYPES.includes(leave)) {
        up[`releases/${leave}`] = false;
        up[`releases/leaving/${leave}`] = null;
        up[`releases/soon/${leave}`] = null;
        if (E.isReleased(leave, rel)) rotation.outgoing = leave;
        did.push({ type: leave, what: 'left', why: `vote ${wk}` });
      }
      // Save the exact changes with the switches. Never infer a past rotation from today's flags.
      if (Object.keys(rotation).length) up[`admin/rotationPending/${wk}`] = { at: t, rotation };
      for (const x of did) up[`admin/scheduleLog/${db.ref('admin/scheduleLog').push().key}`] = { at: t, ...x };
      up[`admin/voteLog/${db.ref('admin/voteLog').push().key}`] = { at: t, wk, what: 'live', did };
      await db.ref().update(up);
      logger.info('votes: winners live', { wk, did });
      n++;
    }
  }
  // Retry even after the week or plan has gone away. The news revision records the week
  // before we acknowledge delivery, so two workers (or a failed acknowledgement) post once.
  const pending = (await db.ref('admin/rotationPending').orderByKey().limitToFirst(4).get()).val() || {};
  for (const wk of Object.keys(pending).sort()) {
    const { at, rotation } = pending[wk];
    const lines = [];
    if (rotation.incoming) lines.push(`${E.INFO[rotation.incoming].name} joined the lineup.`);
    if (rotation.outgoing) lines.push(`${E.INFO[rotation.outgoing].name} left the lineup.`);
    await newsStore.publishRotation(wk, at, rotation, { title: 'Weekly Vote results', body: lines.join(' ') });
    await db.ref(`admin/rotationPending/${wk}`).remove();
  }
  return n;
}

// What's new (ui/news.js): publish a new popup and archive entry, withdraw the current one, or correct a publication
// in place. Only publishing with push enabled sends a notification (respecting prefs/{uid}/notify/news).
function newsCopy(data) {
  const copy = NEWS.copyOf(data);
  if (!copy) throw new HttpsError('invalid-argument', `A title of 1-${NEWS.TITLE_MAX} and a message of 1-${NEWS.BODY_MAX} characters, plain text.`);
  return copy;
}
exports.newsPublish = onCall(CALL, async req => {
  const uid = needAdmin(req), d = req.data || {};
  const actor = { uid, email: req.auth.token.email || null };
  if (d.clear) { await newsStore.clear(actor); return { ok: true, cleared: true }; }
  const push = d.push === true, copy = newsCopy(d);
  if (Object.hasOwn(d, 'visual')) {
    const visual = NEWS.visualOf(d.visual);
    if (!visual || (visual.kind === 'game' && !E.TYPES.includes(visual.game))) {
      throw new HttpsError('invalid-argument', 'Choose a game or the Premium gift.');
    }
    copy.visual = visual;
  }
  const news = await newsStore.publish(actor, copy, push);
  let sent = 0, tried = 0;
  if (push) {
    ({ sent, tried } = await newsPush(news));
    // The push's outcome on its log entry, for the admin's history (admin.js newsHistory).
    await db.ref(`admin/newsLog/${news.id}`).update({ sent, tried, pushAt: now() });
  }
  return { ok: true, id: news.id, at: news.at, sent, tried };
});
exports.newsEdit = onCall(CALL, async req => {
  needAdmin(req);
  const d = req.data || {}, id = NEWS.idOf(d.id);
  if (!id) throw new HttpsError('invalid-argument', 'Choose a published update to edit.');
  const result = await newsStore.edit(id, newsCopy(d));
  if (!result) throw new HttpsError('not-found', 'That published update could not be found.');
  return { ok: true, ...result };
});
async function newsPush(news) {
  const rows = await pushStore.newsTargets();
  const msg = SOC.pushText('news', '', { title: news.title, body: news.body });
  let sent = 0, tried = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const batch = await pushStore.current(rows.slice(i, i + 500));
    if (!batch.length) continue;
    tried += batch.length;
    if (process.env.FUNCTIONS_EMULATOR === 'true') {
      const up = {};
      for (const row of batch) up[`pushTest/${row.uid}/n${news.id}`] = Object.assign({ kind: 'news', at: now() }, msg);
      await db.ref().update(up);
      sent += batch.length;
      continue;
    }
    try {
      const r = await admin.messaging().sendEachForMulticast({ tokens: batch.map(row => row.t), notification: msg, data: { kind: 'news', id: String(news.id) }, apns: { payload: { aps: { sound: 'default' } } } });
      sent += r.successCount;
      await pushStore.failures(batch, r.responses);
    } catch (e) { logger.warn('news push', e && e.message); }
  }
  return { sent, tried };
}

// Review can show solved puzzles, but never unrevealed commitments, unopened prizes or private clocks.
function finalOf(rec, names) {
  const f = E.fullState(rec);
  for (const { mini } of f.squares) {
    if (['minusone', 'treasure', 'redlight'].includes(mini.type) || (mini.type === 'faces' && mini.v >= 2)) E.hideMini(mini);
  }
  const keep = {};
  for (const k of ['id', 'squares', 'winner', 'winLine', 'winReason', 'resigned', 'counts', 'moves', 'games', 'lastSquare', 'lastBy']) if (f[k] !== undefined) keep[k] = f[k];
  keep.names = names;
  return keep;
}
function historyRecord(mode, side, them, st, final, at, rating) {
  const h = {
    mode, side, rated: mode === 'ranked', date: at,
    opponent: { uid: them.uid || null, name: them.name || E.other(side) },
    result: R.resultFor(st, side), how: R.howEnded(st),
    final: JSON.stringify(final),
    sv: E.boardVersions(st),                                       // (every game's settings version on its board: core/stats.js boardVersions)
  };
  if (rating) { h.ratingBefore = rating.before; h.ratingAfter = rating.after; }
  return h;
}

/* ===================== local matches: a logged-in player's own record ===================== */
// Reported by the phone once a local match is over (won, lost, or left): kept once per match, private
// to the player. localStats/{uid}: the record (and by side: sides/X, sides/O) and squares won and lost per mini-game; localHistory/{uid}:
// the match, its final board included, as in the game history. A guest's matches on this device are sent here once they
// make an account (`carried`, with when each ended: src/net/tracking.js flushGuest), each once like any other.
exports.recordLocal = onCall(CALL, async req => {
  const uid = await needAccount(req);
  const rep = R.checkLocal(req.data, E.TYPES.concat(E.OLD_TYPES), E.mainResult, E.majorityResult);
  if (!rep) throw new HttpsError('invalid-argument', 'Not a match.');
  if (!(await db.ref(`users/${uid}/username`).get()).val()) throw new HttpsError('failed-precondition', 'Pick a username first.');
  const t = now(), at = rep.at && rep.at <= t && rep.at > t - 365 * 86400000 ? rep.at : t;   // (a carried guest match keeps its own date: tracking.js flushGuest)
  const h = historyRecord('local', rep.side, { uid: null, name: rep.opponent }, rep.final, rep.final, at, null);
  h.opponent.cpu = rep.cpu;
  if (rep.carried) h.carried = true;
  const pf = E.cleanPf(req.data && req.data.pf);                  // the order facts the phone worked out (core/playerstats.js orderFacts; an older page sends none)
  if (pf && pf.g && !E.TYPES.includes(pf.g) && !E.OLD_TYPES.includes(pf.g)) delete pf.g;   // (no such mini-game)
  if (pf) h.pf = pf;
  const tx = await db.ref(`localHistory/${uid}/l_${rep.id}`).transaction(cur => (cur ? undefined : h));
  if (!tx.committed) return { ok: true, seen: true };          // reported already
  const up = {};
  for (const [k, n] of Object.entries(R.recordDelta(h.result))) if (n) { up[`localStats/${uid}/${k}`] = ServerValue.increment(n); up[`localStats/${uid}/sides/${rep.side}/${k}`] = ServerValue.increment(n); }
  for (const [t, v] of Object.entries(R.squaresFor(rep.final.squares, rep.side))) {
    if (v.won) up[`localStats/${uid}/minis/${t}/won`] = ServerValue.increment(v.won);
    if (v.lost) up[`localStats/${uid}/minis/${t}/lost`] = ServerValue.increment(v.lost);
  }
  if (Object.keys(up).length) await db.ref().update(up);
  const words = E.readWords(req.data && req.data.words);           // (the words it dealt: an online match skips them too)
  if (E.anyWords(words)) await wordsDealt([uid], words);
  await psAdd(uid, E.entryOf(h), 'psl');
  await syncProfile(uid);                                         // (the public profile carries the vs Computer record and the stats page now)
  return { ok: true, result: h.result };
});

/* ===================== match logs: presence, the phones' own events ===================== */
// A phone dropping off or coming back (its presence in the room or the game going offline or online):
// in the log of the match it is in. Presence that only says the app went to the background is not logged.
async function presenceLog(key, side, before, after) {
  const was = !!(before && before.online), is = !!(after && after.online);
  if (was === is || !key || !after) return;                    // (!after: the room or game itself deleted)
  await mlogSafe(key, [{ t: now(), k: is ? (before ? 'reconnect' : 'online') : 'offline', s: side, src: 'srv' }]);
}
exports.gamePresenceLog = onValueWritten({ ref: '/gpresence/{id}/{side}' }, async event => {
  const { id, side } = event.params, before = event.data.before.val(), after = event.data.after.val();
  if (side !== 'X' && side !== 'O') return;   // our own dropAt index
  await Promise.all([
    presenceLog(ML.mmKey(id), side, before, after),
    after && (!before || before.online !== after.online || (!after.online && before.at !== after.at)) ? indexDrop(id, !after.online) : null,
  ]);
});
// The phones' own events with a match (devlog): a phone's start in it (its device and app version), its
// leaving, an error on it, its sound going down or coming back (audio), a "Report a problem", and what only a phone knows (mlog: a match against the
// computer, a move the record refused). The device is the same hash as the device log's, shortened.
async function clientLog(c, t) {
  const key = c.ev.g && ML.keyOk(c.ev.g) ? c.ev.g : null;
  if (!key) return;
  const dev = c.h.slice(0, 10), base = { t, s: c.s || undefined, dev, src: 'cli' }, meta = { mode: c.ev.m, dev, ver: c.v };
  const ev = c.ev.ev;
  if (ev === 'start') await mlogSafe(key, [Object.assign({ k: 'device', v: c.v || undefined }, base)], meta);
  else if (ev === 'leave') await mlogSafe(key, [Object.assign({ k: 'left' }, base)], meta);
  else if (ev === 'error' || ev === 'audio') await mlogSafe(key, [Object.assign({ k: ev, msg: c.ev.msg, v: c.v || undefined }, base)], meta);
  else if (ev === 'report') await mlogSafe(key, [Object.assign({ k: 'report', note: c.note || undefined, v: c.v || undefined }, base)], Object.assign(meta, { report: { t, note: c.note } }));
  else if (ev === 'mlog') { const e = ML.clientEvent(c.e, t); if (e) await mlogSafe(key, [Object.assign(e, { dev, s: c.s || e.s })], meta); }
}
// The logs' upkeep (from the sweep): a match's log 30 days after its last event.
async function pruneLogs(t, up) {
  const old = (await db.ref('matchLogIndex').orderByChild('last').endAt(t - ML.LOG_KEEP_MS).limitToFirst(100).get()).val() || {};
  for (const k of Object.keys(old)) { up[`matchLogIndex/${k}`] = null; up[`matchLogs/${k}`] = null; }
  return Object.keys(old).length;
}

/* ===================== friend rooms: the lobby on the database, the match run here ===================== */
// rooms/{code}: a lobby. The host opens it here (openRoom: a fresh code, their own seat), a friend joins here with the
// exact code (joinRoom: the free seat; no room is ever listed or read before one is seated in it), the host starts it
// (startRoom: a games/{id} match, as Find Match's, mode 'friend'); the match is then played through the same calls
// (move, scMove, timeout, resign...), so the server holds every secret, checks every move and credits the records
// (finishGame). The rules let the host write the setup (the seats' names are the server's, filtered), either their rematch
// flag and their leaving; everything else is written here. A room lives a day (the sweep deletes older ones).
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ', ROOM_TTL_MS = 24 * 3600 * 1000;   // (no I or O: they look like 1 and 0)
const roomCodeOk = c => typeof c === 'string' && /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/.test(c);
const roomCodeOf = v => String(v || '').toUpperCase().replace(/[^A-Z]/g, '');
const roomName = (v, dflt) => { const n = String(v || '').trim().slice(0, E.NAME_MAX); return n && !R.guestNameProblem(n) ? n : dflt; };   // (a name the filter refuses never reaches a seat)
const badGuestName = (uname, v) => !uname && !!R.guestNameProblem(String(v || '').trim().slice(0, E.NAME_MAX));
function newRoomCode() { let c = ''; for (let i = 0; i < 5; i++) c += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)]; return c; }
// The lobby's setup as the host sends it, checked: the games (true or false by type; a game the host may not deal is off),
// the time per turn and the Super Chaos switch (only where it is open to them). The host is Player 1 and the friend Player 2:
// X and O are drawn at random when each match starts (hostPick always 'random'; startRoom draws the seats).
function roomSetupOf(d, rel, admin, vault) {
  const o = d && typeof d === 'object' ? d : {}, allowed = withVault(E.allowedTypes(rel, admin), vault), games = {};
  const vt = new Set(vault || []), g = o.games && typeof o.games === 'object' ? o.games : null;
  for (const t of E.TYPES) games[t] = allowed.includes(t) && (vt.has(t) && !E.allowedTypes(rel, admin).includes(t) ? !!g && g[t] === true : !g || g[t] !== false);   // (an out-of-lineup game only when picked)
  return { games, timer: E.normTimer(Number(o.timer) || 0), ...(o.clock != null ? { clock: E.timerSpec(o.clock) } : {}), hostPick: TEST_SEATS() && o.hostPick === 'X' ? 'X' : 'random', chaos: !!o.chaos && SC_OK() && (admin || rel.superchaos === true) };
}
const TEST_SEATS = () => process.env.FUNCTIONS_EMULATOR === 'true';   // (the tests alone may keep the host on X, hostPick 'X', so their moves know whose turn it is)
const roomSide = (room, uid) => (room && room.players ? ['X', 'O'].find(s => room.players[s] && room.players[s].uid === uid) || null : null);
// A player with a username always plays a friend room under it (no name of their own choosing); a guest without one names themselves.
async function usernameOf(uid) { try { return (await db.ref(`users/${uid}/username`).get()).val() || null; } catch (e) { return null; } }
// Hosting (November 2026: the code took seconds to appear, a cold start and four reads one after the other, and players texted
// it before the room existed): the phone draws the code itself and shows it at once (`want`); this call, kept warm (HOT),
// reads what it needs together and opens the room under that code if it is free (else a fresh one, which the phone then
// shows: a clash is about one in eight million); a friend who arrives first is told "Connecting to room…" and tries
// again for a few seconds (net/room.js joinRoom).
const LIVE_CODES = false;   // live invite codes (December 2026: off with live play; an older app's live code opens as a daily one, openRoom)
exports.openRoom = onCall(HOT, async req => {
  const d = req.data || {}, t = now();
  const [uid, client, rel] = await Promise.all([needAccount(req), needCurrentOnline(req), releasesNow()]);   // hosting needs an account (as the page asks before Host)
  const admin = !!(req.auth.token && req.auth.token.admin === true);
  const uname = await usernameOf(uid);
  if (badGuestName(uname, d.name)) return { ok: false, reason: 'name' };   // (a guest's name held to the usernames' filter)
  const side = d.side === 'O' ? 'O' : 'X', name = roomName(uname || d.name, side);
  const vault = await vaultOf(uid, admin, rel);                 // (a premium host's out-of-lineup games too)
  const setup = Object.assign(roomSetupOf(d.setup, rel, admin, vault), { hostSide: side });
  if (d.pick != null) {                                          // the host's picked mini-games (December 2026): the known ones they may deal, at least PICK_MIN; the room deals only those (its rematches too)
    const pick = E.pickedTypes(d.pick, withVault(E.allowedTypes(rel, admin), vault));
    if (pick.length < E.PICK_MIN) return { ok: false, reason: 'few' };
    setup.games = E.pickMap(pick, E.TYPES);
  }
  const want = roomCodeOf(d.want);
  // The code carries Live or Daily (a daily code's match is a daily game, December 2026). Live play is off (net/social.js
  // challengeKind), so a live code can only come from an older app: while LIVE_CODES is off it opens as a daily code when it
  // can (a username, a client that has daily codes), so it stays open 3 days and never waits on its host being there.
  // The emulator's tests and the live smoke (accounts with no username) keep their live rooms.
  // An app too old for daily codes (before 1.43) is asked to update instead (the same refusal as needCurrent's: every
  // version's page shows "Please update"), so no new live code is ever opened (December 2026, Jared's choice).
  const oldApp = E.cmpVersion(client.v, SOC.DAILY_CODE_MIN_CLIENT) < 0;
  if (!LIVE_CODES && oldApp && process.env.FUNCTIONS_EMULATOR !== 'true') throw new HttpsError('failed-precondition', 'Please update the game to keep playing.', { update: true });
  const kind = d.kind === 'daily' || (!LIVE_CODES && uname && process.env.FUNCTIONS_EMULATOR !== 'true') ? 'daily' : 'live';
  if (kind === 'daily') {
    if (!uname) return { ok: false, reason: 'username' };
    if (E.cmpVersion(client.v, SOC.DAILY_CODE_MIN_CLIENT) < 0) return { ok: false, reason: 'update' };
    if ((await dailyRunning(uid)) >= SOC.DAILY_MAX) return { ok: false, reason: 'dmax' };
  }
  for (let k = 0; k < 8; k++) {
    const code = k === 0 && roomCodeOk(want) ? want : newRoomCode();
    const made = await db.ref(`rooms/${code}`).transaction(cur => (cur ? undefined : { created: t, host: uid, status: 'lobby', kind, players: { [side]: { uid, name, joined: t, client } }, setup }), undefined, false);
    if (made.committed) return { ok: true, code, side, kind };
  }
  throw new HttpsError('resource-exhausted', 'Could not open a room. Try again.');
});
// A friend joins with the code: the free seat (or their own seat again, back after a reload; a new name goes with it).
exports.joinRoom = onCall(HOT, async req => {
  const uid = needUid(req), d = req.data || {}, code = roomCodeOf(d.code), client = await needCurrent(req);
  if (!roomCodeOk(code)) return { ok: false, reason: 'code' };
  const [uname, room0] = await Promise.all([usernameOf(uid), db.ref(`rooms/${code}`).get().then(s => s.val())]);
  const kind0 = room0 && room0.kind, seats0 = Object.values((room0 && room0.players) || {}).filter(Boolean);
  if (!seats0.some(p => p.uid === uid)) {                       // (their own seat again, after a reload: always let back in)
    await needOnline(client);
    for (const p of seats0) if (p.client && await tooOldOnline(p.client)) return { ok: false, reason: 'old' };   // the host's app is too old: opened before the minimum went up
  }
  if (badGuestName(uname, d.name)) return { ok: false, reason: 'name' };
  if (kind0 === 'daily') {                                      // a daily code: an account with a username, a page that has daily games, room for one more
    if (!uname && d.guest !== true) return { ok: false, reason: 'username', kind: 'daily' };   // (a guest plays too, December 2026: only a page that says it can keep a guest's daily game, `guest`; an older one still needs the account)
    if (E.cmpVersion(client.v, SOC.DAILY_CODE_MIN_CLIENT) < 0) throw new HttpsError('failed-precondition', 'Please update the game to keep playing.', { update: true });   // (thrown: every version's page shows "Please update")
  }
  const name = roomName(uname || d.name, '');
  let out = { ok: false, reason: 'missing' }, seated = false;
  await db.ref(`rooms/${code}`).transaction(cur => {
    seated = false;
    if (cur === null) { out = { ok: false, reason: 'missing' }; return cur; }   // (a first guess from an empty cache: retried with the real value)
    const t = now(), p = cur.players || {};
    const mine = ['X', 'O'].find(s => p[s] && p[s].uid === uid);
    if (mine) { if (name) p[mine].name = name; p[mine].client = client; cur.players = p; out = { ok: true, side: mine, status: cur.status }; return cur; }
    if (t - (cur.created || 0) > (cur.kind === 'daily' ? SOC.DAILY_CHALLENGE_MS : ROOM_TTL_MS)) { out = { ok: false, reason: 'expired' }; return undefined; }   // (a daily code stays open as long as a daily challenge: 3 days)
    const free = ['X', 'O'].find(s => !p[s] || !p[s].uid);
    if (!free) { out = { ok: false, reason: 'full' }; return undefined; }
    if (cur.status !== 'lobby') { out = { ok: false, reason: 'started' }; return undefined; }
    p[free] = { uid, name: name || 'Friend', joined: t, client }; cur.players = p;
    out = { ok: true, side: free, status: 'lobby', kind: cur.kind === 'daily' ? 'daily' : 'live' }; seated = true;
    return cur;
  }, undefined, false);
  if (out.ok && out.status === 'lobby') {                       // the friend is in: the match starts at once, no lobby options (December 2026)
    const r = await autoStart(code).catch(e => { logger.error('auto start', code, e); return { ok: false }; });
    if (r && r.ok && r.game) Object.assign(out, { status: 'playing', game: r.game, daily: !!r.daily });
    else if (seated && r && r.reason) out.start = r.reason;
  }
  return out;
});
// A code room with both seats filled starts by itself: a live code's match as the host's Start made it (startRoomFor, the
// sides drawn), a daily code's a daily game for the two (no room after: rematches are daily challenges). Safe to call twice.
async function autoStart(code) {
  const room = (await db.ref(`rooms/${code}`).get()).val();
  if (!room || !room.players || room.status !== 'lobby') return { ok: !!(room && room.game), game: room && room.game, daily: room && room.kind === 'daily' };
  if (testHeld(room.setup)) return { ok: false };                // (a test's own room: started by its startRoom, as before)
  const hs = roomSide(room, room.host), gs = hs && E.other(hs);
  if (!hs || !(room.players[gs] && room.players[gs].uid)) return { ok: false, reason: 'alone' };
  if (room.kind !== 'daily') {                                    // a live code: only while its host is there (the audit's 5: the clock never starts against a host who has gone; their phone starts it when they are back: net/room.js)
    const here = (await db.ref(`presence/${code}/${hs}`).get()).val();
    if (!(here && here.online && !here.away) && !room.challenge) return { ok: false, reason: 'away' };
    return startRoomFor(code, room.host, room.players[hs].client || null);
  }
  const t = now();
  const lock = await db.ref(`rooms/${code}/starting`).transaction(cur => (cur && t - cur < 20000 ? undefined : t), undefined, false);
  if (!lock.committed) return { ok: true, started: false };
  const h = room.players[hs], g = room.players[gs];
  if ((await dailyRunning(h.uid)) >= SOC.DAILY_MAX || (await dailyRunning(g.uid)) >= SOC.DAILY_MAX) { await db.ref(`rooms/${code}/starting`).remove(); return { ok: false, reason: 'dmax' }; }
  const gid = await startDaily(h.uid, h.client, g.uid, g.client, 'code', room.setup && room.setup.games, { names: { [h.uid]: h.name, [g.uid]: g.name }, since: room.created });   // (the host's picked mini-games, as the room holds them)
  if (!gid) { await db.ref(`rooms/${code}/starting`).remove(); return { ok: false, reason: 'games' }; }
  await db.ref().update({ [`rooms/${code}/status`]: 'playing', [`rooms/${code}/game`]: gid, [`rooms/${code}/starting`]: null,
    [`users/${h.uid}/inv/${crypto.createHash('sha256').update(g.uid).digest('hex').slice(0, 16)}`]: true });   // (inv: each different friend who joined from this player's invite, no account ID kept: the outfit challenges, src/ui/gearlocks.js)
  return { ok: true, started: true, game: gid, daily: true };
}
// A daily game for two players (an accepted daily challenge, a daily code, Daily Random): the sides drawn, made at once
// with no room (makeGame's daily option); a: the one who asked for it (the challenger, the host, the one waiting longest),
// whose admin switch picks the games as a room's host's does. Its id, or null when nothing could be dealt.
// The games (the audit's 10): Daily Random deals released games only, whoever waits; a challenge the admin's unreleased ones
// only when both are admins; a code as its host's room does (an admin's own invite, as a live code).
// The start is told once, here (the audit's 6): b is the one whose tap made the game (they accepted, joined or were paired:
// on screen, no push); a gets 'dstart' saying whose move it is; the first turn's reminder is armed as every later turn's.
async function startDaily(aUid, aClient, bUid, bClient, how, games, out) {   // games: a challenge's or a code's picked mini-games (true or false by type); never Daily Random's
  const [aAdmin, bAdmin, aName, bName, ra, rb] = await Promise.all([isAdminUser(aUid), how === 'code' || how === 'random' ? null : isAdminUser(bUid), usernameOf(aUid), usernameOf(bUid), db.ref(`users/${aUid}`).get().then(s => s.val() || {}), db.ref(`users/${bUid}`).get().then(s => s.val() || {})]);
  const admin = how === 'random' ? false : how === 'code' ? !!aAdmin : !!(aAdmin && bAdmin);
  const seatName = (u, n) => n || roomName(out && out.names && out.names[u], '') || 'Player';   // (a guest in a code's game, no username: the name on their seat in the room)
  const a = { uid: aUid, account: !!aName || how !== 'code', e: { name: seatName(aUid, aName), client: aClient || bClient, rec: recordOf(ra) } }, b = { uid: bUid, account: !!bName || how !== 'code', e: { name: seatName(bUid, bName), client: bClient || aClient, rec: recordOf(rb) } };
  const [X, O] = crypto.randomInt(2) === 0 ? [a, b] : [b, a];
  const gid = db.ref('games').push().key;
  const pick = how !== 'random' && games && typeof games === 'object' ? games : null;
  const made = {};
  const seek = how === 'random' && out && out.seek;
  const vault = pick ? await vaultOf(aUid, admin) : [];          // (a premium chooser's out-of-lineup games: a challenge's or a code's)
  if (!(await makeGame(null, gid, X, O, { daily: { admin, games: pick, seek, vault, since: out && out.since, chooser: how === 'random' ? null : aUid }, made }))) return null;
  if (out) out.sides = { [X.uid]: 'X', [O.uid]: 'O' };
  try {                                                           // (the reminder and the push together, from what was made: December 2026)
    const st = made.state, first = made.pub.players[st.turn];
    await Promise.all([
      !seek && st.timer && st.timer.deadline ? db.ref(`dailyDue/${gid}`).set(SOC.remindEntry(st.timer.deadline, first.uid, st.turn, now())) : null,
      pushTo(aUid, 'dstart', b.e.name, { game: gid }, { badge: true, x: { how: how || 'accepted', mine: first.uid === aUid } }),
      out && out.both ? pushTo(bUid, 'dstart', a.e.name, { game: gid }, { badge: true, x: { how, mine: first.uid === bUid } }) : first.uid === bUid ? badgeSync(bUid) : null,                // (the one whose tap made it, on screen: told nothing, but the icon counts the game if it is theirs to move)
    ]);
  } catch (e) { logger.warn('daily start', gid, e && e.message); }
  return gid;
}
// A guest's daily games go with them into their account (December 2026: an invited friend plays a daily code's game before
// signing up, on the anonymous sign-in every page has; signing up or logging in is another uid). The page sends the guest
// sign-in's own ID token, taken before the login; verified here, never trusted as a bare uid. Each game still under way
// moves to the caller: the seat's uid (and name, the caller's username), both players' lists, the turn's reminder. A game
// against the caller themselves stays where it is. Finished ones are dropped from the guest's list.
exports.guestKeep = onCall(CALL, async req => {
  const uid = needLogin(req), tok = String((req.data && req.data.token) || '');
  if (!tok || tok.length > 4096) return { ok: false, reason: 'token' };
  let dec = null;
  try { dec = await admin.auth().verifyIdToken(tok); } catch (e) { return { ok: false, reason: 'token' }; }
  const old = dec && dec.uid;
  if (!old || old === uid || !(dec.firebase && dec.firebase.sign_in_provider === 'anonymous')) return { ok: false, reason: 'token' };
  const [list, uname, running] = await Promise.all([db.ref(`daily/${old}`).get().then(s => s.val() || {}), usernameOf(uid), dailyRunning(uid)]);
  let moved = 0, room = SOC.DAILY_MAX - running;
  for (const [gid, e] of Object.entries(list)) {
    if (!SOC.idOk(gid) || !e || e.over || room <= 0) { await db.ref(`daily/${old}/${gid}`).remove(); continue; }
    let side = null, pubNow = null;
    const res = await db.ref(`games/${gid}/pub`).transaction(pub => {
      side = null;
      if (pub === null) return pub;
      if (pub.status !== 'playing' || pub.mode !== 'daily' || !pub.players) return undefined;
      const s = sideOf(pub, old);
      if (!s || pub.players[E.other(s)].uid === uid) return undefined;
      pub.players[s].uid = uid; if (uname) pub.players[s].name = uname; delete pub.players[s].guest;
      side = s;
      return pub;
    }, undefined, false);
    pubNow = res.committed && side ? res.snapshot.val() : null;
    if (!pubNow) { await db.ref(`daily/${old}/${gid}`).remove(); continue; }
    const t = now(), st = parse(pubNow.state), up = Object.assign({ [`daily/${old}/${gid}`]: null }, await dailyIndexUp(gid, pubNow, st, t));
    const due = (await db.ref(`dailyDue/${gid}`).get()).val();
    if (due && due.uid === old) up[`dailyDue/${gid}/uid`] = uid;
    if (typeof e.seen === 'number') up[`daily/${uid}/${gid}/seen`] = e.seen;
    await db.ref().update(up);
    moved++; room--;
  }
  if (moved) await badgeSync(uid).catch(() => {});
  return { ok: true, moved };
});
// The host takes the other side in the lobby: the seats (and the friend's, if there is one) move over.
exports.roomSide = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {}, code = roomCodeOf(d.code), side = d.side === 'O' ? 'O' : 'X';
  if (!roomCodeOk(code)) return { ok: false, reason: 'code' };
  let out = { ok: false, reason: 'missing' };
  await db.ref(`rooms/${code}`).transaction(cur => {
    if (cur === null) { out = { ok: false, reason: 'missing' }; return cur; }
    if (cur.host !== uid) { out = { ok: false, reason: 'host' }; return undefined; }
    if (cur.status !== 'lobby') { out = { ok: false, reason: 'started' }; return undefined; }
    const p = cur.players || {}, was = roomSide(cur, uid);
    if (!was) { out = { ok: false, reason: 'not-player' }; return undefined; }
    if (was !== side) { const next = { [side]: p[was] }; if (p[side] && p[side].uid) next[was] = p[side]; cur.players = next; }
    cur.setup = Object.assign({}, cur.setup, { hostSide: side });
    out = { ok: true, side };
    return cur;
  }, undefined, false);
  return out;
});
// The host's Random: the seats for the next match, drawn afresh (the host's seat swapped over half the time).
function drawSeats(players, host) {
  const hostSide = players.X && players.X.uid === host ? 'X' : 'O', want = crypto.randomInt(2) === 0 ? 'X' : 'O';
  return want === hostSide ? { players, hostSide, swapped: false } : { players: { X: players.O, O: players.X }, hostSide: want, swapped: true };
}
// The match starts: by the host from the lobby, or by either player once both want a rematch (the flags on the room).
// One match at a time: a lock on the room while it is made (two phones starting the rematch at once make one).
exports.startRoom = onCall(HOT, async req => {
  const uid = needUid(req), code = roomCodeOf((req.data || {}).code), client = await needCurrentOnline(req);
  if (!roomCodeOk(code)) return { ok: false, reason: 'code' };
  return startRoomFor(code, uid, client);
});
// (startRoom's work: also an accepted challenge's, which opens its room and starts it at once: challengeRespond.)
async function startRoomFor(code, uid, client) {
  const room = (await db.ref(`rooms/${code}`).get()).val();
  if (!room || !room.players) return { ok: false, reason: 'missing' };
  const side = roomSide(room, uid);
  if (!side) return { ok: false, reason: 'not-player' };
  room.players[side].client = client;                           // the seat keeps its latest report (a client older than it was: the match is dealt for what it is now, as joinRoom keeps a guest's)
  if (!(room.players.X && room.players.X.uid && room.players.O && room.players.O.uid)) return { ok: false, reason: 'alone' };
  if (room.left) return { ok: false, reason: 'left' };
  if (room.status === 'over') return { ok: false, reason: 'over' };
  const rematch = room.status !== 'lobby';
  if (!rematch && room.host !== uid) return { ok: false, reason: 'host' };
  if (rematch) {
    const st = room.game ? (await db.ref(`games/${room.game}/pub/status`).get()).val() : null;
    if (st === 'playing') return { ok: false, reason: 'playing' };
    if (!(room.rematch && room.rematch.X && room.rematch.O)) return { ok: false, reason: 'rematch' };
  }
  const t = now();
  const lock = await db.ref(`rooms/${code}/starting`).transaction(cur => (cur && t - cur < 20000 ? undefined : t), undefined, false);
  if (!lock.committed) return { ok: true, started: false };
  try {
    const fixed = TEST_SEATS() && room.setup && room.setup.hostPick === 'X';
    const seats = fixed ? { players: room.players, hostSide: room.players.X.uid === room.host ? 'X' : 'O', swapped: false } : drawSeats(room.players, room.host);   // X and O drawn at random for every match, the rematch too
    const admin = await isAdminUser(room.host);
    const named = await Promise.all(['X', 'O'].map(s => usernameOf(seats.players[s].uid)));
    const at = s => ({ uid: seats.players[s].uid, account: !!named[s === 'X' ? 0 : 1], e: { name: roomName(named[s === 'X' ? 0 : 1] || seats.players[s].name, s), client: seats.players[s].client } });   // (a username, always, for a player with one)
    const id = db.ref('games').push().key;
    const vault = await vaultOf(room.host, admin);               // (a premium host's out-of-lineup games)
    const ok = await makeGame(null, id, at('X'), at('O'), { friend: { code, host: room.host, setup: room.setup || {}, admin, vault, since: room.created, prev: rematch && room.game ? room.game : null } });   // (prev: a rematch's match, on the new row: rematch rates)
    if (!ok) { await db.ref(`rooms/${code}/starting`).remove(); return { ok: false, reason: 'games' }; }   // (no game left to deal: the setup refused)
    const sr = room.series || {}, decided = Object.entries(sr).some(([k, v]) => k !== 'n' && v >= 2);   // (a best-of-3 decided, or a first match: a new series)
    const up = { [`rooms/${code}/game`]: id, [`rooms/${code}/status`]: 'playing', [`rooms/${code}/rematch`]: null, [`rooms/${code}/left`]: null, [`rooms/${code}/starting`]: null, [`rooms/${code}/players/${side}/client`]: client };
    if (!rematch || decided) up[`rooms/${code}/series`] = null;
    if (seats.swapped) { up[`rooms/${code}/players`] = seats.players; up[`rooms/${code}/setup/hostSide`] = seats.hostSide; delete up[`rooms/${code}/players/${side}/client`]; }   // (the seats written whole carry the client)
    await db.ref().update(up);
    return { ok: true, started: true, game: id };
  } catch (e) { await db.ref(`rooms/${code}/starting`).remove().catch(() => {}); throw e; }
}
// Rooms nobody can still be playing in (older than a day), with their presence and reactions (from the sweep).
async function sweepRooms(t, up) {
  const old = (await db.ref('rooms').orderByChild('created').endAt(t - ROOM_TTL_MS).limitToFirst(200).get()).val() || {};
  for (const [code, r] of Object.entries(old)) {
    if (r && r.kind === 'daily' && r.status === 'lobby' && t - (r.created || 0) <= SOC.DAILY_CHALLENGE_MS) continue;   // (a daily code still waiting for a friend: 3 days, as a daily challenge)
    up[`rooms/${code}`] = null; up[`presence/${code}`] = null; up[`reacts/${code}`] = null; }
  return Object.keys(old).length;
}


/* ===================== friends, challenges, blocks, player reports, push (December 2026) ===================== */
// The Play menu's Play a Friend (functions/socialRules.js has the nodes and the limits): find a player by the start of their
// username (never a list of everyone), add them as a friend, challenge them to a match (live: five minutes to answer; the
// recipient gets it in the game and, in the app, as a push notification), block or report them. An accepted challenge is
// a friend room opened and started here at once (the challenger hosts it), so the match, its rematch and its records are
// a friend game's as ever. Every node is its owner's to read and the server's alone to write (database.rules.json).
const SOC = require('./socialRules.js');
const PUSH = require('./push.js');
const pushStore = PUSH.store(db);
async function needNamed(req) {
  const uid = await needAccount(req), name = await usernameOf(uid);
  if (!name) throw new HttpsError('failed-precondition', 'Pick a username first.', { username: true });
  return { uid, name };
}
const blockedEither = async (a, b) => { const [x, y] = await Promise.all([db.ref(`blocks/${a}/${b}`).get(), db.ref(`blocks/${b}/${a}`).get()]); return x.exists() || y.exists(); };
const areFriends = async (a, b) => (await db.ref(`friends/${a}/${b}`).get()).exists();
function needOther(d, uid) {
  const to = d && d.uid;
  if (!SOC.uidOk(to) || to === uid) throw new HttpsError('invalid-argument', 'Not a player.');
  return to;
}
// The updates that make two players friends (and clear any request between them).
function friendsUp(a, aName, b, bName, t) {
  return { [`friends/${a}/${b}`]: { name: bName, since: t }, [`friends/${b}/${a}`]: { name: aName, since: t },
    [`friendReqs/${a}/${b}`]: null, [`friendReqs/${b}/${a}`]: null, [`friendOut/${a}/${b}`]: null, [`friendOut/${b}/${a}`]: null };
}
// Everything between two players that a block (or an unfriend) ends: the friendship, requests, waiting challenges.
async function apartUp(a, b, up) {
  Object.assign(up, { [`friends/${a}/${b}`]: null, [`friends/${b}/${a}`]: null, [`friendReqs/${a}/${b}`]: null, [`friendReqs/${b}/${a}`]: null, [`friendOut/${a}/${b}`]: null, [`friendOut/${b}/${a}`]: null });
  for (const [from, to] of [[a, b], [b, a]]) {
    const out = (await db.ref(`challengesOut/${from}`).orderByChild('to').equalTo(to).get()).val() || {};
    for (const [id, c] of Object.entries(out)) if (c && c.status === 'pending') { up[`challengesOut/${from}/${id}/status`] = 'cancelled'; up[`challenges/${to}/${id}`] = null; }
  }
}
// A push notification to a player's app (pushOwners by uid, registerPush). Tokens the service no longer
// knows are dropped. In the emulator nothing is sent: the message is written to pushTest/{uid} for the tests to read.
// opts (daily games, December 2026): x, what the words need (pushText); badge, the app icon's count set to the player's
// daily games waiting on them; a player's notification switches (prefs/{uid}/notify/{turn|remind|over}: off is false) are
// read for the daily kinds; a daily game's notifications replace one another per game (the collapse id: its id).
// A phone in a game with the app in front (gpresence/{id}/{side}: online, not away): no notification about that game is sent
// to it (December 2026: a match's result arrived as a push while the player was looking at it).
const inFront = p => !!(p && p.online && !p.away);
const NOTIFY_PREF = { turn: 'turn', missed: 'turn', dpaired: 'turn', dstart: 'turn', remind: 'remind', over: 'over', news: 'news' };
async function pushTo(uid, kind, name, data, opts) {
  try {
    const o = opts || {};
    const [pref, badge] = await Promise.all([   // (read together: December 2026)
      NOTIFY_PREF[kind] ? db.ref(`prefs/${uid}/notify/${NOTIFY_PREF[kind]}`).get().then(x => x.val()) : null,
      o.badge ? dailyWaiting(uid) : null,
    ]);
    if (pref === false) return o.badge ? badgeSync(uid, badge) : 0;   // (switched off: the icon's count still kept right)
    const list = await pushStore.current(await pushStore.list(uid));
    const msg = SOC.pushText(kind, name, Object.assign({ n: badge }, o.x || {}));
    if (process.env.FUNCTIONS_EMULATOR === 'true') { await db.ref(`pushTest/${uid}`).push(Object.assign({ kind, at: now(), tokens: list.length }, badge != null ? { badge } : {}, data && data.game ? { game: data.game } : {}, msg)); return list.length; }
    if (!list.length) return 0;
    const group = data && (data.game || data.id) ? String(data.game || data.id) : null;
    const r = await admin.messaging().sendEachForMulticast({
      tokens: list.map(v => v.t),
      notification: msg,
      data: Object.assign({ kind, uid }, Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)]))),
      apns: Object.assign({ payload: { aps: Object.assign({ sound: 'default' }, badge != null ? { badge } : {}, group ? { 'thread-id': group } : {}) } }, group && NOTIFY_PREF[kind] ? { headers: { 'apns-collapse-id': group.slice(0, 64) } } : {}),
      android: group && NOTIFY_PREF[kind] ? { collapseKey: group } : undefined,
    });
    await pushStore.failures(list, r.responses);
    return r.successCount;
  } catch (e) { logger.warn('push', kind, e && e.message); return 0; }
}
// The app icon's count alone (December 2026: the count was set only by a notification, so a turn played, a game finished or a
// notification held back while the player was in the game left it high, "2" with no game waiting). A badge-only APNs
// message (no alert, no sound, no data: nothing is shown) sets it to the player's daily games waiting on them. Sent whenever
// that count may have changed with no notification carrying it, and as the app registers its token at every start, so a
// phone already wrong comes right on its next open. Nothing in the app is needed (the 1.44.0 build takes it).
async function badgeSync(uid, have) {
  try {
    const n = have != null ? have : await dailyWaiting(uid);
    const list = await pushStore.current(await pushStore.list(uid, 'ios'));
    if (!list.length) return 0;
    if (process.env.FUNCTIONS_EMULATOR === 'true') { await db.ref(`pushTest/${uid}`).push({ kind: 'badge', at: now(), tokens: list.length, badge: n }); return list.length; }
    const r = await admin.messaging().sendEachForMulticast({ tokens: list.map(v => v.t), apns: { headers: { 'apns-push-type': 'alert', 'apns-priority': '5' }, payload: { aps: { badge: n } } } });
    await pushStore.failures(list, r.responses);
    return r.successCount;
  } catch (e) { logger.warn('badge', e && e.message); return 0; }
}
/* ----- daily games (December 2026, docs/daily-games-design.md) ----- */
// Each player's list of their daily games (daily/{uid}/{game}: socialRules.js dailyEntry), written with every change to a
// game (its `seen`, the owner's, never touched here); a finished one past DAILY_KEEP_MS dropped as a new one is written.
async function dailyIndexUp(id, pub, st, t) {
  const up = {};
  for (const s of ['X', 'O']) {
    const uid = pub.players[s] && pub.players[s].uid;
    if (!uid) continue;
    const e = SOC.dailyEntry(pub, st, s, t);
    if (!st.winner) { try { e.sq = E.boardSnap(st.squares); } catch (er) { /* the held squares alone */ } }   // (an open square a side is ahead in: 'x'/'o', Active Games' shading)
    for (const [k, v] of Object.entries(e)) up[`daily/${uid}/${id}/${k}`] = v;
  }
  if (st.winner || !(st.seq % 8)) {                             // the finished games past DAILY_KEEP_MS go: looked for as a game ends and every 8th move (December 2026: both players' whole lists were read on every move)
    const uids = ['X', 'O'].map(s => pub.players[s] && pub.players[s].uid).filter(Boolean);
    const lists = await Promise.all(uids.map(u => db.ref(`daily/${u}`).get()));
    uids.forEach((uid, k) => { for (const [gid, g] of Object.entries(lists[k].val() || {})) if (gid !== id && g && g.over && t - (g.over.at || 0) > SOC.DAILY_KEEP_MS) up[`daily/${uid}/${gid}`] = null; });
  }
  return up;
}
// A player's daily games now running, and those waiting on them (the app icon's count).
const dailyRunning = async uid => Object.values((await db.ref(`daily/${uid}`).get()).val() || {}).filter(g => g && !g.over).length;
const dailyWaiting = async uid => Object.values((await db.ref(`daily/${uid}`).get()).val() || {}).filter(g => g && !g.over && g.turn === 'me').length;
// A daily game changed (not over: finishGame has that): both lists, the reminder for the new turn, and the notifications:
// the turn come round to a player (not while they are looking at the game: their phone's presence in it), or missed.
async function dailyChanged(id, d, t) {
  const st = d.st, up = await dailyIndexUp(id, d.pub, st, t), passed = st.turn !== d.turn0;
  if (passed && st.timer && st.timer.deadline) up[`dailyDue/${id}`] = SOC.remindEntry(st.timer.deadline, d.pub.players[st.turn].uid, st.turn, t);
  if (!passed) { await db.ref().update(up); return; }
  const to = d.pub.players[st.turn], from = d.pub.players[E.other(st.turn)];
  const [, hereS] = await Promise.all([db.ref().update(up), db.ref(`gpresence/${id}/${st.turn}`).get()]);   // (the lists written as the presence is read: the badge's count, read by pushTo, comes after the write)
  const here = hereS.val(), fromS = d.missed ? (await db.ref(`gpresence/${id}/${E.other(st.turn)}`).get()).val() : null;
  await Promise.all([
    d.missed && !inFront(fromS) ? pushTo(from.uid, 'missed', to.name, { game: id }, { badge: true }) : badgeSync(from.uid),   // (the one who missed it; else the mover, whose count went down)
    !inFront(here) ? pushTo(to.uid, 'turn', from.name, { game: id }, { badge: true }) : badgeSync(to.uid),
  ]);
}
// Both searches must be in the queue before looking for an opponent. Two arrivals at an empty queue can thus
// see each other. The game writer must match BOTH tickets in the same commit that takes them and creates the
// game, its two list entries and first reminder. A cancelled or already paired ticket cannot make a second game.
const DAILY_SEEK_MS = 7 * 86400 * 1000;
const ticketOf = e => e && (e.ticket || e.at);   // entries waiting before the switch have only their original timestamp
async function commitDailyPair(id, node, st, t, seek) {
  const up = await dailyIndexUp(id, node.pub, st, t);
  up[`games/${id}`] = node;
  for (const [uid, ticket] of Object.entries(seek)) {
    up[`daily/${uid}/${id}/seek`] = ticket;
    up[`dailyQueue/${uid}`] = null;
  }
  if (st.timer && st.timer.deadline) up[`dailyDue/${id}`] = SOC.remindEntry(st.timer.deadline, node.pub.players[st.turn].uid, st.turn, t);
  await commitGame(up);
  return { committed: true };
}
// A failed deal or the sweep can withdraw only the same search. Recheck on every transaction attempt.
async function withdrawTicket(uid, ticket) {
  return db.ref(`dailyQueue/${uid}`).transaction(cur => !cur || ticketOf(cur) === ticket ? null : undefined, undefined, false);
}
exports.dailySeek = onCall(HOT, async req => {
  const { uid } = await needNamed(req), client = await needCurrentOnline(req), t = now();
  if (E.cmpVersion(client.v, SOC.DAILY_CODE_MIN_CLIENT) < 0) return { ok: false, reason: 'update' };
  const admin = !!(req.auth.token && req.auth.token.admin === true);
  if (!admin && (await db.ref('features/findMatchAdmin').get()).val() === true) return { ok: false, reason: 'closed' };   // (Random, Live and Daily, under the one switch)
  if ((await dailyRunning(uid)) >= SOC.DAILY_MAX) return { ok: false, reason: 'dmax' };
  const mine = db.ref(`dailyQueue/${uid}`), entry = { at: t, client, ticket: crypto.randomUUID() };
  const queued = await mine.transaction(cur => cur && cur.at > t - DAILY_SEEK_MS ? Object.assign({}, cur, { client }) : entry, undefined, false);   // (looked again: the place kept, with the version and platform of now)
  const ticket = ticketOf(queued.snapshot.val());
  if (!queued.committed || !ticket) return { ok: false, reason: 'busy' };
  for (const [other, e] of (await dailyWaiters(t)).filter(([u]) => u !== uid)) {
    const r = await pairWaiting([other, e], [uid, { client, ticket }]);
    if (r.gid) return { ok: true, paired: true, game: r.gid, side: r.side };
    if (r.gone === uid) break;                                  // paired by someone else (the game's on the list), or cancelled
  }
  return { ok: true, waiting: true };
});
// The searches waiting, the longest first.
async function dailyWaiters(t) {
  const q = (await db.ref('dailyQueue').orderByChild('at').limitToFirst(51).get()).val() || {};
  return Object.entries(q).filter(([u, e]) => e && e.at > t - DAILY_SEEK_MS && SOC.uidOk(u)).sort((a, b) => a[1].at - b[1].at);
}
// Two searches made into a game if they can be: { gid, side } (the second's side), or { gone: uid } when that search is no
// longer in the queue, or {} when these two cannot be paired now. Never throws (January 2027): a pair that fails is logged
// and passed over, so it never stops the others; both stay in the queue for the sweep to try again.
async function pairWaiting([a, ea], [b, eb], both) {
  try {
    for (const e of [ea, eb]) if (e.client && await tooOldOnline(e.client)) return {};   // (waiting since before the minimum went up: paired once they update and look again)
    if (await blockedEither(a, b)) return {};
    for (const u of [a, b]) if ((await dailyRunning(u)) >= SOC.DAILY_MAX) return {};
    const made = { seek: { [a]: ticketOf(ea), [b]: ticketOf(eb) }, both };
    const gid = await startDaily(a, ea.client || null, b, eb.client || null, 'random', null, made);
    if (gid) return { gid, side: made.sides[b] };
    logger.warn('random pair: no game dealt', a, b);
  } catch (err) {
    for (const [u, e] of [[b, eb], [a, ea]]) if (ticketOf((await db.ref(`dailyQueue/${u}`).get().catch(() => ({ val: () => e }))).val()) !== ticketOf(e)) return { gone: u };
    logger.error('random pair', a, b, err && err.message);
  }
  return {};
}
// Searches still waiting side by side are paired here, each minute (January 2027, Jared: two players searching were not
// matched for hours). A new search was the only thing that ever looked, once, so two already in the queue that could not
// be paired at that moment (an error, 30 games running, a block since lifted) waited until a third tapped Random.
const PAIRS_A_SWEEP = 20;
async function sweepDailyPairs(t) {
  const left = await dailyWaiters(t);
  let n = 0, tries = 0;
  while (left.length > 1 && tries < PAIRS_A_SWEEP) {
    const a = left.shift();
    for (let k = 0; k < left.length && tries < PAIRS_A_SWEEP; k++) {
      tries++;
      const r = await pairWaiting(a, left[k], true);
      if (r.gid) { n++; left.splice(k, 1); break; }
      if (r.gone === a[0]) break;
      if (r.gone) left.splice(k--, 1);
    }
  }
  if (n) logger.info('random pairs made by the sweep', n);
  return n;
}
exports.dailyUnseek = onCall(CALL, async req => {
  const uid = needUid(req);
  await db.ref(`dailyQueue/${uid}`).remove();
  return { ok: true };
});
async function sweepDailyQueue(t) {
  const old = (await db.ref('dailyQueue').orderByChild('at').endAt(t - DAILY_SEEK_MS).limitToFirst(50).get()).val() || {};
  await Promise.all(Object.entries(old).map(([u, e]) => withdrawTicket(u, ticketOf(e))));
  return Object.keys(old).length;
}
// The reminders due (dailyDue/{game}: 2 hours, then 10 minutes, before a turn's deadline), each sent once: the turn still the same and
// unplayed (its deadline as it was), then the entry goes.
async function sweepDailyDue(t, up) {
  const due = (await db.ref('dailyDue').orderByChild('at').endAt(t).limitToFirst(50).get()).val() || {};
  for (const [id, r] of Object.entries(due)) {
    up[`dailyDue/${id}`] = null;
    const pub = (await db.ref(`games/${id}/pub`).get()).val();
    if (!pub || pub.status !== 'playing' || !r) continue;
    let st = null; try { st = JSON.parse(pub.state); } catch (e) { st = null; }
    if (!st || st.turn !== r.side || !st.timer || st.timer.deadline !== r.dl) continue;
    const k = Math.max(0, Math.min(SOC.DAILY_REMINDS.length - 1, r.n | 0));   // (an entry from before the stages: the first)
    const next = SOC.remindEntry(r.dl, r.uid, r.side, t, k + 1);            // (the next stage armed in the entry's place)
    if (next) up[`dailyDue/${id}`] = next;
    if (inFront((await db.ref(`gpresence/${id}/${r.side}`).get()).val())) continue;   // (looking at the game: no reminder)
    await pushTo(r.uid, 'remind', pub.players[E.other(r.side)].name, { game: id }, { badge: true, x: { left: SOC.DAILY_REMINDS[k] } });
  }
  return Object.keys(due).length;
}
// Old builds send {token, p}; the new app also binds a registration to the account and installation.
exports.registerPush = onCall(CALL, async req => {
  const uid = needLogin(req), d = req.data || {};
  if (!SOC.tokenOk(d.token)) throw new HttpsError('invalid-argument', 'Not a token.');
  if ((d.install != null || d.seq != null || d.uid != null) && (!PUSH.validStamp(d) || d.uid !== uid)) return { ok: false, reason: 'stale' };
  if (!(await rateOk('push', uid, SOC.SOCIAL_PER_MIN))) return { ok: false, reason: 'rate' };
  if (!(await usernameOf(uid))) return { ok: false, reason: 'username' };
  if (!(await pushStore.register(uid, d))) return { ok: false, reason: 'stale' };
  await badgeSync(uid);                                        // (the icon's count put right at every app start)
  return { ok: true };
});
// The test notification (December 2026, Settings → Challenges, src/net/push.js pushTest): sent to this phone's token alone,
// and the answer says what came of it (registered with the account, sent, or the error Firebase or Apple gave), so a player
// who gets no notifications sees why: no permission, no token, or the APNs key missing from the project.
exports.pushCheck = onCall(CALL, async req => {
  const uid = needLogin(req), d = req.data || {};
  if (!SOC.tokenOk(d.token)) throw new HttpsError('invalid-argument', 'Not a token.');
  if (!(await rateOk('pushCheck', uid, 6))) return { ok: false, reason: 'rate' };
  const have = (await pushStore.list(uid)).find(v => v.t === d.token);
  if (!have || !(await pushStore.current([have])).length) return { ok: false, here: false };
  const msg = SOC.pushText('test', '', {});
  if (process.env.FUNCTIONS_EMULATOR === 'true') { await db.ref(`pushTest/${uid}`).push(Object.assign({ kind: 'test', at: now(), tokens: 1 }, msg)); return { ok: true, here: true }; }
  try {
    const r = await admin.messaging().send({ token: d.token, notification: msg, data: { kind: 'test', uid }, apns: { payload: { aps: { sound: 'default' } } } });
    logger.info('push test', uid, r);
    return { ok: true, here: true };
  } catch (e) {
    const code = String((e && (e.code || e.errorInfo && e.errorInfo.code)) || 'error'), m = String((e && e.message) || '').slice(0, 160);
    logger.warn('push test', uid, code, m);
    if (/not-registered|invalid-registration/.test(code)) await pushStore.discard(have);
    return { ok: false, here: true, error: code.replace(/^messaging\//, '') + (m ? ': ' + m : '') };
  }
});
exports.unregisterPush = onCall(CALL, async req => {
  const uid = needUid(req), d = req.data || {};
  if (!SOC.tokenOk(d.token)) return { ok: true };
  if (!(await rateOk('unregisterPush', uid, SOC.SOCIAL_PER_MIN))) return { ok: false, reason: 'rate' };
  await pushStore.unregister(uid, d);
  return { ok: true };
});
// Find a player by the start of their username: at most SEARCH_MAX names (never yourself, never someone who blocked you).
// The search (December 2026: about 5 s on staging, a cold start and five reads one after the other): kept warm (HOT), the
// caller's name, the rate count and the lookup read together, then each hit's block and name together. A whole CPU (as
// move's): at a sixth of one an instance takes one call at a time, so a search typed while another was out met a cold
// start (3-5 s); with one it takes many at once and each runs faster (about $4.40 a month more per environment).
exports.searchUsers = onCall(Object.assign({ cpu: 1 }, HOT), async req => {
  const uid = await needAccount(req), q = SOC.searchKey((req.data || {}).q);
  if (!q) return { ok: true, users: [] };
  const [name, rate, snap] = await Promise.all([usernameOf(uid), rateOk('search', uid, SOC.SEARCH_PER_MIN), db.ref('usernames').orderByKey().startAt(q).endAt(q + '').limitToFirst(SOC.SEARCH_MAX + 1).get()]);
  if (!name) throw new HttpsError('failed-precondition', 'Pick a username first.', { username: true });
  if (!rate) return { ok: false, reason: 'rate' };
  const hits = snap.val() || {};
  const ids = Object.values(hits).filter(u => SOC.uidOk(u) && u !== uid).slice(0, SOC.SEARCH_MAX);
  const rows = await Promise.all(ids.map(async u => { const [b, n] = await Promise.all([db.ref(`blocks/${u}/${uid}`).get(), usernameOf(u)]); return b.exists() ? null : { uid: u, name: n }; }));
  return { ok: true, users: rows.filter(r => r && r.name) };
});
// A friend request (or, when they asked first, the friendship at once).
exports.friendRequest = onCall(CALL, async req => {
  const { uid, name } = await needNamed(req), to = needOther(req.data, uid), t = now();
  if (!(await rateOk('friend', uid, SOC.SOCIAL_PER_MIN))) return { ok: false, reason: 'rate' };
  const toName = await usernameOf(to);
  if (!toName) return { ok: false, reason: 'missing' };
  if (await blockedEither(uid, to)) return { ok: false, reason: 'blocked' };
  if (await areFriends(uid, to)) return { ok: true, friends: true };
  if ((await db.ref(`friendReqs/${uid}/${to}`).get()).exists()) {           // they asked first: friends now
    await db.ref().update(friendsUp(uid, name, to, toName, t));
    await pushTo(to, 'friended', name, {});
    return { ok: true, friends: true };
  }
  const [mine, outs] = await Promise.all([db.ref(`friends/${uid}`).get(), db.ref(`friendOut/${uid}`).get()]);
  if (mine.numChildren() >= SOC.FRIENDS_MAX || outs.numChildren() >= SOC.REQ_OUT_MAX) return { ok: false, reason: 'many' };
  if (outs.hasChild(to)) return { ok: true, sent: true };
  await db.ref().update({ [`friendReqs/${to}/${uid}`]: { name, at: t }, [`friendOut/${uid}/${to}`]: { name: toName, at: t } });
  await pushTo(to, 'friend', name, {});
  return { ok: true, sent: true };
});
// A request answered: accepted (friends) or declined (gone, the sender not told).
exports.friendRespond = onCall(CALL, async req => {
  const { uid, name } = await needNamed(req), from = needOther(req.data, uid), t = now();
  const r = (await db.ref(`friendReqs/${uid}/${from}`).get()).val();
  if (!r) return { ok: false, reason: 'gone' };
  if (!(req.data && req.data.accept === true)) { await db.ref().update({ [`friendReqs/${uid}/${from}`]: null, [`friendOut/${from}/${uid}`]: null }); return { ok: true, friends: false }; }
  const fromName = await usernameOf(from);
  if (!fromName || await blockedEither(uid, from)) { await db.ref().update({ [`friendReqs/${uid}/${from}`]: null, [`friendOut/${from}/${uid}`]: null }); return { ok: false, reason: 'gone' }; }
  await db.ref().update(friendsUp(uid, name, from, fromName, t));
  await pushTo(from, 'friended', name, {});
  return { ok: true, friends: true };
});
// Unfriend (or take back a request): both sides at once.
exports.friendRemove = onCall(CALL, async req => {
  const uid = await needAccount(req), them = needOther(req.data, uid);
  if (!(await rateOk('friend', uid, SOC.SOCIAL_PER_MIN))) return { ok: false, reason: 'rate' };
  await db.ref().update({ [`friends/${uid}/${them}`]: null, [`friends/${them}/${uid}`]: null, [`friendReqs/${uid}/${them}`]: null, [`friendReqs/${them}/${uid}`]: null, [`friendOut/${uid}/${them}`]: null, [`friendOut/${them}/${uid}`]: null });
  return { ok: true };
});
// Block (or unblock): they can no longer find, befriend or challenge you; a friendship and anything waiting between you ends.
exports.blockUser = onCall(CALL, async req => {
  const uid = await needAccount(req), them = needOther(req.data, uid), t = now();
  if (!(await rateOk('block', uid, SOC.SOCIAL_PER_MIN))) return { ok: false, reason: 'rate' };
  if (req.data && req.data.block === false) { await db.ref(`blocks/${uid}/${them}`).remove(); return { ok: true, blocked: false }; }
  const up = { [`blocks/${uid}/${them}`]: { name: (await usernameOf(them)) || 'Player', at: t } };
  await apartUp(uid, them, up);
  await db.ref().update(up);
  return { ok: true, blocked: true };
});
// A player reported (App Store guideline 1.2): kept on the admin's list (playerReports/: admin.html, Players, Player reports)
// and alerted to the admin (at most PREPORT_ALERTS a day). Reporting from a challenge can block at the same time.
exports.reportPlayer = onCall(Object.assign({ secrets: BOUND_SECRETS }, CALL), async req => {
  const uid = await needAccount(req), t = now(), r = SOC.checkPlayerReport(req.data);
  if (!r || r.who === uid) throw new HttpsError('invalid-argument', 'Not a report.');
  if (!(await rateOk('preport', uid, SOC.PREPORT_PER_MIN))) return { ok: false, reason: 'rate' };
  const [byName, whoName] = await Promise.all([usernameOf(uid), usernameOf(r.who)]);
  const rec = Object.assign({ at: t, by: uid, byName: byName || '', whoName: whoName || '', block: !!(req.data && req.data.block === true) }, r);
  // Made in a match between the two of them: its last messages go with the report, read here, never the phone's word.
  if (r.game) {
    const [ps, chat] = await Promise.all([db.ref(`games/${r.game}/pub/players`).get(), db.ref(`chat/${r.game}`).get()]).then(a => a.map(v => v.val()));
    const mine = ['X', 'O'].find(s => ps && ps[s] && ps[s].uid === uid), said = mine && ps[E.other(mine)] && ps[E.other(mine)].uid === r.who ? CHAT.forReport(chat, mine) : [];
    if (said.length) rec.chat = said;
  }
  const ref = db.ref('playerReports').push();
  const up = { [`playerReports/${ref.key}`]: rec };
  if (req.data && req.data.block === true) { up[`blocks/${uid}/${r.who}`] = { name: whoName || 'Player', at: t }; await apartUp(uid, r.who, up); }
  await db.ref().update(up);
  const env = projectId === 'tic-tac-chaos' ? 'production' : 'staging', dk = S.periodKeys(t).d;
  const n = (await db.ref(`playerReportsDay/${dk}`).transaction(cur => (cur || 0) + 1, undefined, false)).snapshot.val() || 0;
  try {
    if (n <= SOC.PREPORT_ALERTS) await opsAlert(`preport-${ref.key}`, 'Player report', SOC.reportText(rec, env), { also: [SUPPORT_EMAIL] });
  } catch (e) { logger.error('player report alert', e); }
  return { ok: true, blocked: !!(req.data && req.data.block === true) };
});
// A typed message in a match (December 2026, Jared's ask; the admin's switch features/textChat, off = emoji only). The
// server alone writes chat/{game}: it holds the sender to a seat, both players to a username and neither blocked, and the
// text to chatRules.js (length, the usernames' word filter, no links or numbers to call). A refusal says why, and is
// never "you were blocked".
const CHAT = require('./chatRules.js');
exports.chatSend = onCall(Object.assign({}, CALL, { cpu: 1 }), async req => {
  const uid = await needAccount(req), d = req.data || {}, text = CHAT.cleanText(d.text);
  if (!SOC.idOk(d.game)) throw new HttpsError('invalid-argument', 'Not a game.');
  const why = CHAT.problem(text);
  if (why) return { ok: false, reason: why };
  const [on, ps, name] = await Promise.all([db.ref('features/textChat').get(), db.ref(`games/${d.game}/pub/players`).get(), usernameOf(uid)]).then(([a, b, c]) => [a.val() === true, b.val(), c]);
  const side = ['X', 'O'].find(s => ps && ps[s] && ps[s].uid === uid), them = side && ps[E.other(side)];
  if (!side) throw new HttpsError('permission-denied', 'Not your game.');
  if (!on) return { ok: false, reason: 'off' };
  if (!name) return { ok: false, reason: 'guest' };
  if (!them || !them.uid || them.bot) return { ok: false, reason: 'nobody' };
  const [theirs, blocked, dev, fine] = await Promise.all([usernameOf(them.uid), blockedEither(uid, them.uid), db.ref(`lastDev/${them.uid}`).get().then(v => v.val()), rateOk('chat', uid, CHAT.PER_MIN)]);
  if (!theirs) return { ok: false, reason: 'nobody' };
  if (blocked) return { ok: false, reason: 'blocked' };
  if (!fine) return { ok: false, reason: 'rate' };
  // An app from before the chat would show them nothing: said, rather than sent into silence.
  const seen = dev ? (await db.ref(`devices/${dev}`).get()).val() : null;
  if (seen && seen.p === 'ios' && E.versionOk(seen.cv) && E.cmpVersion(seen.cv, CHAT.MIN_CLIENT) < 0) return { ok: false, reason: 'old' };
  const ref = db.ref(`chat/${d.game}`), id = SOC.idOk(d.id) ? d.id : ref.push().key, t = now();   // (the phone's own id: a message sent again after a lost answer is not written twice)
  await ref.transaction(cur => CHAT.withMessage(cur, id, { s: side, m: text, t }), undefined, false);
  return { ok: true, id, t, m: text };
});
// Serialize Daily rematch resolution with challenge creation and acceptance for this pair.
// The lease survives a crashed invocation. Only its holder can release it.
async function withDailyFriend(a, b, work) {
  const key = [a, b].sort().join('~'), ref = db.ref(`dailyFriendLocks/${key}`);
  const token = crypto.randomUUID();
  let took;
  for (let k = 0; k < 80; k++) {
    const t = now();
    took = await ref.transaction(cur => !cur || cur.until <= t ? { token, until: t + 120000 } : undefined, undefined, false);
    if (took.committed) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!took?.committed) return { ok: false, reason: 'busy' };
  try { return await work(); }
  finally { await ref.transaction(cur => cur === null ? null : cur.token === token ? null : undefined, undefined, false); }   // (null: a first guess from an empty cache; undefined there would leave the lock on for its whole lease)
}
// A tap on Rematch asks for a new game, whatever games the two have under way (December 2026, Jared): their challenge
// waiting for this player is accepted by it, else one is sent. Ordinary challenge sends still wait for Accept. A game the
// two started in the last REMATCH_JUST_MS is this rematch already made (both tapped at once, or the first answer was
// lost and the tap repeated): that game, never a second request.
const REMATCH_JUST_MS = 30000;
exports.dailyRematch = onCall(HOT, async req => {
  const { uid } = await needNamed(req), to = needOther(req.data, uid);
  await needCurrent(req);
  if (!await rateOk('dailyRematch', uid, SOC.CHALLENGE_PER_MIN)) return { ok: false, reason: 'rate' };
  if (await blockedEither(uid, to)) return { ok: false, reason: 'blocked' };
  return withDailyFriend(uid, to, async () => {
    const rows = (await db.ref(`daily/${uid}`).get()).val() || {}, since = now() - REMATCH_JUST_MS;
    for (const [id, row] of Object.entries(rows)) {
      if (!row || row.opp !== to || row.over || !(row.upd >= since)) continue;
      const pub = (await db.ref(`games/${id}/pub`).get()).val();
      if (pub?.mode === 'daily' && pub.status === 'playing' && pub.created >= since && sideOf(pub, uid) && sideOf(pub, to))
        return { ok: true, game: id, side: sideOf(pub, uid), daily: true, again: true };
    }
    const incoming = (await db.ref(`challenges/${uid}`).get()).val() || {};
    for (const [id, c] of Object.entries(incoming)) {
      if (c?.from !== to || c.kind !== 'daily' || now() >= (c.exp || 0) || SOC.challengeState(c, now()) !== 'pending') continue;
      const r = await respondChallenge({ ...req, data: { ...req.data, id, accept: true } });
      if (r.ok || !['gone', 'expired'].includes(r.reason)) return r;
    }
    return sendChallenge({ ...req, data: { ...req.data, kind: 'daily' } });
  });
});
// A challenge: live for CHALLENGE_MS. Refused when either player blocked the other or the recipient's setting does not
// allow it (prefs/{uid}/challenge: everyone, friends or none); one waiting per recipient, CH_OUT_MAX waiting at most.
async function sendChallenge(req) {
  const { uid, name } = await needNamed(req), to = needOther(req.data, uid), client = await needCurrentOnline(req), t = now();
  if (!(await rateOk('challenge', uid, SOC.CHALLENGE_PER_MIN))) return { ok: false, reason: 'rate' };
  const toName = await usernameOf(to);
  if (!toName) return { ok: false, reason: 'missing' };
  // The old "who can challenge me" setting (prefs/{uid}/challenge) is never read: only a block refuses a challenge.
  const [blocked, friends, outs] = await Promise.all([blockedEither(uid, to), areFriends(uid, to), db.ref(`challengesOut/${uid}`).get().then(s => s.val() || {})]);
  const may = SOC.challengeAllowed({ privacy: null, blocked, friends });
  if (!may.ok) return { ok: false, reason: may.reason, name: toName };
  const kind = req.data && req.data.kind === 'daily' ? 'daily' : 'live';   // (December 2026: a daily game, 48 hours a move, or a live one now)
  if (kind === 'daily') {
    if (E.cmpVersion(client.v, SOC.DAILY_CODE_MIN_CLIENT) < 0) return { ok: false, reason: 'update' };
    if ((await dailyRunning(uid)) >= SOC.DAILY_MAX) return { ok: false, reason: 'dmax' };
  }
  let games = null;                                              // the challenger's picked mini-games (December 2026): the known ones they may deal, at least PICK_MIN (admin-only ones dealt only when both are admins: challengeRespond)
  if (req.data && req.data.pick != null) {
    const rel = await releasesNow(), adm = !!(req.auth.token && req.auth.token.admin === true);
    const pick = E.pickedTypes(req.data.pick, withVault(E.allowedTypes(rel, adm), await vaultOf(uid, adm, rel)));   // (a premium challenger's out-of-lineup games too)
    if (pick.length < E.PICK_MIN) return { ok: false, reason: 'few', name: toName };
    games = E.pickText(pick);
  }
  const waiting = Object.entries(outs).filter(([, c]) => SOC.challengeState(c, t) === 'pending');
  const same = waiting.find(([, c]) => c.to === to && (c.kind || 'live') === kind);
  if (same) return { ok: true, id: same[0], exp: same[1].exp, again: true, kind };
  if (waiting.length >= SOC.CH_OUT_MAX) return { ok: false, reason: 'many' };
  const id = db.ref('chIndex').push().key, exp = t + (kind === 'daily' ? SOC.DAILY_CHALLENGE_MS : SOC.CHALLENGE_MS);
  const k = Object.assign(kind === 'daily' ? { kind } : {}, games ? { games } : {});   // (games: the set, on both entries: the recipient sees its size)
  await db.ref().update({
    [`challenges/${to}/${id}`]: Object.assign({ from: uid, name, at: t, exp }, k),
    [`challengesOut/${uid}/${id}`]: Object.assign({ to, name: toName, at: t, exp, status: 'pending', client }, k),
    [`chIndex/${id}`]: { from: uid, to, exp },
  });
  await pushTo(to, kind === 'daily' ? 'dchallenge' : 'challenge', name, { id });
  return { ok: true, id, exp, kind };
}
exports.challengeSend = onCall(CALL, req => req.data?.kind === 'daily'
  ? withDailyFriend(needUid(req), needOther(req.data, needUid(req)), () => sendChallenge(req)) : sendChallenge(req));
// The challenger takes it back.
exports.challengeCancel = onCall(CALL, async req => {
  const uid = needUid(req), id = (req.data || {}).id;
  if (!SOC.idOk(id)) throw new HttpsError('invalid-argument', 'Not a challenge.');
  let to = null;
  await db.ref(`challengesOut/${uid}/${id}`).transaction(c => { if (c === null) return c; if (c.status !== 'pending') return undefined; to = c.to; c.status = 'cancelled'; return c; }, undefined, false);
  if (to) await db.ref(`challenges/${to}/${id}`).remove();
  return { ok: true };
});
// The recipient answers. Declined: the challenger is told. Accepted (in time, still pending): a friend room is opened with the
// challenger as its host and started at once (startRoomFor); both phones go into its match (the challenger by its list).
async function respondChallenge(req) {
  const d = req.data || {}, id = d.id, t = now();
  if (!SOC.idOk(id)) throw new HttpsError('invalid-argument', 'Not a challenge.');
  const uid0 = needUid(req);
  const [{ uid, name }, client, c] = await Promise.all([needNamed(req), d.accept === true ? needCurrentOnline(req) : clientOf(req), db.ref(`challenges/${uid0}/${id}`).get().then(x => x.val())]);   // (together: December 2026)
  if (!c || !SOC.uidOk(c.from)) return { ok: false, reason: 'gone' };
  const from = c.from;
  if (d.accept !== true) {
    await Promise.all([
      db.ref(`challengesOut/${from}/${id}`).transaction(o => { if (o === null) return o; if (o.status !== 'pending') return undefined; o.status = 'declined'; return o; }, undefined, false),
      db.ref(`challenges/${uid}/${id}`).remove(),
    ]);
    return { ok: true, declined: true };
  }
  const daily0 = c.kind === 'daily';                              // (the checks a daily start needs, read beside the claim)
  const checks = Promise.all([blockedEither(uid, from), daily0 ? dailyRunning(uid) : 0, daily0 ? dailyRunning(from) : 0]);
  checks.catch(() => {});
  let out = null;
  const took = await db.ref(`challengesOut/${from}/${id}`).transaction(o => {
    if (o === null) return o;                                    // (a first guess from an empty cache: run again with the real value)
    if (o.status !== 'pending' || o.to !== uid) return undefined;
    if (t >= (o.exp || 0)) { o.status = 'expired'; return o; }
    o.status = 'starting'; out = o; return o;
  }, undefined, false);
  if (!took.committed || !out) { await db.ref(`challenges/${uid}/${id}`).remove(); return { ok: false, reason: took.committed ? 'expired' : 'gone' }; }
  const fail = async reason => { await db.ref().update({ [`challengesOut/${from}/${id}/status`]: 'failed', [`challenges/${uid}/${id}`]: null }); return { ok: false, reason }; };
  const [blocked, runMe, runThem] = await checks;
  if (blocked) return fail('gone');
  if (out.client && await tooOldOnline(out.client)) return fail('games');   // (sent before the minimum went up, from an app too old now: "no games you can both play", with the update named)
  if (out.kind === 'daily') {                                     // a daily game: made at once, no room (makeGame's daily option); both lists say so
    if (E.cmpVersion(client.v, SOC.DAILY_MIN_CLIENT) < 0) { await db.ref(`challengesOut/${from}/${id}/status`).set('pending'); return { ok: false, reason: 'update' }; }   // (an older page: put back for a newer one)
    if (!daily0) { if ((await dailyRunning(uid)) >= SOC.DAILY_MAX || (await dailyRunning(from)) >= SOC.DAILY_MAX) return fail('dmax'); }
    else if (runMe >= SOC.DAILY_MAX || runThem >= SOC.DAILY_MAX) return fail('dmax');
    const made = { since: out.at };
    const gid = await startDaily(from, out.client || client, uid, client, 'accepted', out.games ? E.pickMap(E.pickedTypes(out.games, E.TYPES), E.TYPES) : null, made);   // (the challenger is told there: accepted, and whose move)
    if (!gid) return fail('games');
    await db.ref().update({ [`challengesOut/${from}/${id}/status`]: 'accepted', [`challengesOut/${from}/${id}/game`]: gid, [`challenges/${uid}/${id}`]: null });
    return { ok: true, game: gid, side: made.sides[uid], daily: true };
  }
  const [rel, admin, fromName] = await Promise.all([releasesNow(), Promise.all([isAdminUser(from), isAdminUser(uid)]).then(a => a[0] && a[1]), usernameOf(from)]);   // (unreleased games only when both are admins)
  const setup = Object.assign(roomSetupOf(out.games ? { games: E.pickMap(E.pickedTypes(out.games, E.TYPES), E.TYPES) } : {}, rel, admin, await vaultOf(from, admin, rel)), { hostSide: 'X' });   // (the challenger's picked mini-games, among those the two may be dealt; the room's rematches keep them)
  let code = null;
  for (let k = 0; k < 8 && !code; k++) {
    const c2 = newRoomCode();
    const made = await db.ref(`rooms/${c2}`).transaction(cur => (cur ? undefined : { created: t, host: from, status: 'lobby', challenge: id, setup,
      players: { X: { uid: from, name: fromName || 'Player', joined: t, client: out.client || null }, O: { uid, name, joined: t, client } } }), undefined, false);
    if (made.committed) code = c2;
  }
  if (!code) return fail('busy');
  const r = await startRoomFor(code, from, out.client || client);
  if (!r.ok || !r.started) { await db.ref(`rooms/${code}`).remove(); return fail(r.reason || 'games'); }
  await db.ref().update({ [`challengesOut/${from}/${id}/status`]: 'accepted', [`challengesOut/${from}/${id}/code`]: code, [`challenges/${uid}/${id}`]: null });
  return { ok: true, code, game: r.game };
}
exports.challengeRespond = onCall(HOT, async req => {
  const uid = needUid(req), id = req.data?.id;
  if (!SOC.idOk(id)) throw new HttpsError('invalid-argument', 'Not a challenge.');
  const c = (await db.ref(`challenges/${uid}/${id}`).get()).val();
  return c?.kind === 'daily' && SOC.uidOk(c.from)
    ? withDailyFriend(uid, c.from, () => respondChallenge(req)) : respondChallenge(req);
});
// The sweep: a challenge's time up, it goes from the recipient's list and reads expired on the sender's; CH_KEEP_MS after
// its time the sender's entry and the index go too.
async function sweepChallenges(t, up) {
  const due = (await db.ref('chIndex').orderByChild('exp').endAt(t).limitToFirst(100).get()).val() || {};
  for (const [id, c] of Object.entries(due)) {
    if (!c || !SOC.uidOk(c.from) || !SOC.uidOk(c.to)) { up[`chIndex/${id}`] = null; continue; }
    up[`challenges/${c.to}/${id}`] = null;
    if (t >= (c.exp || 0) + SOC.CH_KEEP_MS) { up[`challengesOut/${c.from}/${id}`] = null; up[`chIndex/${id}`] = null; continue; }
    const st = (await db.ref(`challengesOut/${c.from}/${id}/status`).get()).val();
    if (st === 'pending') up[`challengesOut/${c.from}/${id}/status`] = 'expired';
  }
  return Object.keys(due).length;
}
// An account deleted: its friendships, requests, blocks, challenges and tokens go (the other side's halves too).
async function socialGoneUp(uid, up) {
  const [fr, rin, rout, cin, cout] = await Promise.all(['friends', 'friendReqs', 'friendOut', 'challenges', 'challengesOut'].map(n => db.ref(`${n}/${uid}`).get().then(s => s.val() || {})));
  for (const f of Object.keys(fr)) up[`friends/${f}/${uid}`] = null;
  for (const f of Object.keys(rin)) up[`friendOut/${f}/${uid}`] = null;
  for (const f of Object.keys(rout)) up[`friendReqs/${f}/${uid}`] = null;
  for (const [id, c] of Object.entries(cin)) if (c && SOC.uidOk(c.from)) up[`challengesOut/${c.from}/${id}/status`] = 'cancelled';
  for (const [id, c] of Object.entries(cout)) if (c && SOC.uidOk(c.to)) up[`challenges/${c.to}/${id}`] = null;
  for (const n of ['friends', 'friendReqs', 'friendOut', 'blocks', 'challenges', 'challengesOut', 'pushTokens', 'pushTest']) up[`${n}/${uid}`] = null;
}

/* ===================== the sweep: every minute ===================== */
// Timeouts for games nobody is watching, results not yet recorded, and finished games past a day.
// The scheduled days made real (November 2026: a game's release date and its Remove from rotation days, New York's, were
// only worked out as the switches were read): every minute the switches due by today are written (core/games.js scheduleDue:
// released, or off everywhere or on a platform; the date's entry cleared), so every reader has them within a minute with
// no admin page open, an older app's included; each logged in admin/scheduleLog.
async function applySchedule(t) {
  const { up, did } = E.scheduleDue((await db.ref('releases').get()).val() || {}, nyDay(t));
  if (!did.length) return 0;
  await db.ref('releases').update(up);
  for (const d of did) await db.ref('admin/scheduleLog').push(Object.assign({ at: t }, d));
  logger.info('schedule: release switches applied', { did });
  return did.length;
}
// The leaderboard's leaders as a New York day and week end (January 2027, for two of the shiny colors: src/ui/gearlocks.js
// topDay, topWeek): the first sweep after midnight notes who stands first on All time (users/{uid}/top/day/{that day}) and,
// on a Monday, on the week just over (top/week/{week}); equal first places all count. The marks and the day they are for
// (meta/crowned) go in one write, so a sweep that fails does it again and one that repeats changes nothing. The first sweep
// ever only notes the day: nobody is crowned part way through one.
async function crown(t) {
  const ref = db.ref('meta/crowned'), was = (await ref.get()).val(), day = nyDay(t), wk = E.lbWeek(t);
  if (was && was.day === day && was.wk === wk) return 0;
  const up = { 'meta/crowned': { day, wk } };
  if (was) {
    const firsts = async (rows, kind) => {
      const ids = E.lbRank(rows, kind, t).filter(r => r.rank === 1 && (kind === 'all' || r.w > 0)).map(r => r.uid), own = await Promise.all(ids.map(uid => db.ref(`users/${uid}/username`).get()));
      return ids.filter((uid, i) => own[i].exists());                // (never an account deleted since)
    };
    if (was.day !== day) for (const uid of await firsts((await db.ref('lbAll').get()).val(), 'all')) up[`users/${uid}/top/day/${was.day}`] = true;
    if (was.wk !== wk) for (const uid of await firsts((await db.ref(`lbWeek/${was.wk}`).get()).val(), 'week')) up[`users/${uid}/top/week/${was.wk}`] = true;
  }
  await db.ref().update(up);
  return Object.keys(up).length - 1;
}
async function sweep() {
  const t = now();
  await premium.expire(db, t).catch(e => logger.error('premium expiry', e));
  await crown(t).catch(e => logger.error('crown', e));
  const scheduled = await applySchedule(t).catch(e => { logger.error('schedule', e); return 0; });
  const voted = await applyVotes(t).catch(e => { logger.error('votes', e); return 0; });
  const bots = (await db.ref('botGames').orderByChild('live').equalTo(true).get()).val() || {};
  let botMoves = 0;
  for (const id of Object.keys(bots)) if (await runBot(id).catch(() => false)) botMoves++;   // a player who is away: the bot still plays its turn
  const due = (await db.ref('games').orderByChild('dl').startAt(1).endAt(t).limitToFirst(50).get()).val() || {};
  let timeouts = 0, finished = 0;
  for (const [id, g] of Object.entries(due)) {
    if (g.pub && g.pub.status === 'over') { if (await finishGame(id).catch(() => false)) finished++; continue; }
    if (bots[id] && await runBot(id, { when: 'force' }).catch(() => false)) { botMoves++; if (!g.pub.chaos) continue; }   // a bot never times out (in Super Chaos the other side may still be due the rule's move)
    const r = await (g.pub.chaos ? changeSc(id, null, (gm, side, t) => scSweepStep(gm, t), 'sweep') : changeGame(id, null, timeoutStep, 'timeout')).catch(() => ({ ok: false }));
    if (r.ok) timeouts++;
  }
  const drops = await sweepDrops(t).catch(e => { logger.error('drop sweep', e); return 0; });
  const old = (await db.ref('games').orderByChild('pub/ended').startAt(1).endAt(t - GAME_KEEP_MS).limitToFirst(50).get()).val() || {};
  const up = {};
  let deleted = 0;
  const rooms = await sweepRooms(t, up).catch(e => { logger.error('room sweep', e); return 0; });
  await sweepChallenges(t, up).catch(e => logger.error('challenge sweep', e));
  await sweepDailyDue(t, up).catch(e => logger.error('daily reminders', e));
  await sweepDailyQueue(t).catch(e => logger.error('daily queue', e));
  await sweepDailyPairs(t).catch(e => logger.error('daily pairs', e));
  for (const [id, g] of Object.entries(old)) if (g.pub && g.pub.recorded && g.pub.recorded.done) { up[`games/${id}`] = null; up[`gpresence/${id}`] = null; up[`glive/${id}`] = null; up[`botGames/${id}`] = null; up[`reacts/${id}`] = null; up[`chat/${id}`] = null; deleted++; }
  await pruneSeen(t, up).catch(e => logger.error('stats prune', e));
  await pruneRate(t, up).catch(e => logger.error('rate prune', e));
  const logs = await pruneLogs(t, up).catch(e => { logger.error('match log prune', e); return 0; });
  const retired = await pruneRetained(t, up).catch(e => { logger.error('retention prune', e); return 0; });
  if (Object.keys(up).length) await db.ref().update(up);
  await newsStore.prune().catch(e => logger.error('news archive prune', e));
  if (logs) logger.info('match logs deleted', logs);
  if (retired) logger.info('retention: entries deleted', retired);
  return { timeouts, finished, deleted, botMoves, rooms, retired, drops, scheduled, voted };
}
// Retention (the privacy policy): device logs, a device not seen for 90 days (with its log), an account's last activity
// and the alert log are kept 90 days. Each sweep takes a bounded bite: whole devices gone quiet (devices/{h}/last), the
// old events of a few devices still in use (each device looked at once a day: devices/{h}/pruned), lastSeen/{uid} and
// alertLog entries past the limit. Returns how many entries went.
const RETAIN_MS = 90 * 86400000, PRUNE_DEVICES = 10, PRUNE_EVENTS = 200;
async function pruneRetained(t, up) {
  const old = t - RETAIN_MS;
  let n = 0;
  const quiet = (await db.ref('devices').orderByChild('last').startAt(1).endAt(old).limitToFirst(50).get()).val() || {};
  for (const h of Object.keys(quiet)) { up[`devices/${h}`] = null; up[`devlog/${h}`] = null; n++; }
  const due = (await db.ref('devices').orderByChild('pruned').endAt(t - 86400000).limitToFirst(PRUNE_DEVICES).get()).val() || {};   // (never pruned sorts first)
  for (const h of Object.keys(due)) {
    if (quiet[h]) continue;
    const evs = (await db.ref(`devlog/${h}`).orderByChild('t').startAt(1).endAt(old).limitToFirst(PRUNE_EVENTS).get()).val() || {};
    const k = Object.keys(evs);
    for (const key of k) up[`devlog/${h}/${key}`] = null;
    if (k.length) up[`devices/${h}/n`] = ServerValue.increment(-k.length);
    up[`devices/${h}/pruned`] = t;
    n += k.length;
  }
  const seen = (await db.ref('lastSeen').orderByValue().startAt(1).endAt(old).limitToFirst(100).get()).val() || {};
  for (const uid of Object.keys(seen)) { up[`lastSeen/${uid}`] = null; n++; }
  const alerts = (await db.ref('alertLog').orderByChild('at').startAt(1).endAt(old).limitToFirst(100).get()).val() || {};
  for (const key of Object.keys(alerts)) { up[`alertLog/${key}`] = null; n++; }
  const reps = (await db.ref('reports').orderByChild('at').startAt(1).endAt(old).limitToFirst(100).get()).val() || {};
  for (const key of Object.keys(reps)) { up[`reports/${key}`] = null; n++; }
  const repDays = (await db.ref('reportsDay').orderByKey().endAt(S.periodKeys(old).d).limitToFirst(50).get()).val() || {};
  for (const key of Object.keys(repDays)) { up[`reportsDay/${key}`] = null; n++; }
  const wkNow = E.lbWeek(t), wkOld = E.lbWeek(t - 56 * 86400000);
  const pairs = (await db.ref('lbPair').orderByKey().endBefore(wkNow).limitToFirst(6).get()).val() || {};   // never download this week's pairs
  for (const key of Object.keys(pairs)) if (key < wkNow) { up[`lbPair/${key}`] = null; n++; }
  const ballots = (await db.ref('voteBallot').orderByKey().endAt(wkOld).limitToFirst(4).get()).val() || {};   // weekly votes' ballots: 8 weeks (the counts and results stay)
  for (const key of Object.keys(ballots)) if (key < wkOld) { up[`voteBallot/${key}`] = null; n++; }
  const weeks = (await db.ref('lbWeek').orderByKey().endAt(wkOld).limitToFirst(6).get()).val() || {};   // past weeks' boards: kept 8 weeks
  for (const key of Object.keys(weeks)) if (key < wkOld) { up[`lbWeek/${key}`] = null; n++; }
  return n;
}
// What can go: which local matches have been seen (their start and end each written once: claimMatch) after three days,
// and the dashboard's rows past 90 days.
async function pruneSeen(t, up) {
  const D = 86400000;
  const old = (await db.ref('statsSeen/match').orderByChild('t0').startAt(1).endAt(t - 3 * D).limitToFirst(200).get()).val() || {};
  for (const id of Object.keys(old)) up[`statsSeen/match/${id}`] = null;
  if (new Date(t).getUTCMinutes() !== 7 && process.env.FUNCTIONS_EMULATOR !== 'true') return;   // (once an hour is plenty; the emulator's tests: every sweep)
  // the rows kept for the dashboard (mfacts/{day}, finds/{day}): 90 days, as the devices' events (a day or two a sweep)
  const cut = S.periodKeys(t - RETAIN_MS).d;
  for (const node of ['mfacts', 'finds']) {
    const days = (await db.ref(node).orderByKey().endAt(cut).limitToFirst(2).get()).val() || {};
    for (const day of Object.keys(days)) up[`${node}/${day}`] = null;
  }
}
exports.sweep = onSchedule({ schedule: 'every 1 minutes', timeZone: 'Etc/UTC', retryCount: 0 }, async () => {
  const r = await sweep();
  if (r.timeouts || r.finished || r.deleted || r.botMoves || r.rooms || r.drops || r.scheduled || r.voted) logger.info('sweep', r);
});
// The emulator cannot fire schedules: the tests run the same sweep through this hook, which exists
// only in the emulator.
if (process.env.FUNCTIONS_EMULATOR === 'true') exports.testSweep = onRequest(async (req, res) => { res.json(await sweep()); });
