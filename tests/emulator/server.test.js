'use strict';
// The server on the Firebase Emulator Suite: accounts, matchmaking, server-run matches, records,
// per-mini-game stats and history, and the security rules. (Ratings and the leaderboard are switched off.) Run with:  npm run test:emulators
// (Plain `node --test` skips this file: it needs the emulators.)
const nodeTest = require('node:test');
const assert = require('node:assert/strict');

const EMU = !!process.env.FIREBASE_AUTH_EMULATOR_HOST && !!process.env.FIREBASE_DATABASE_EMULATOR_HOST;
// SERVER_PART=1 or 2 (GitHub's release tests, .github/workflows/tests.yml): the tests before the one named here, or it and all after it,
// so two runners share them. Unset: every test. The name not found: part 1 runs them all and part 2 fails, so none is ever missed unseen.
const PART = process.env.SERVER_PART || '', SPLIT = 'Risky Spins tuning';
let second = false;
const test = (name, ...a) => { if (String(name).startsWith(SPLIT)) second = true; return !PART || (PART === '2') === second ? nodeTest(name, ...a) : undefined; };
Object.assign(test, { before: nodeTest.before, after: nodeTest.after });
if (PART === '2') process.on('exit', () => { if (!second) { console.error(`No test starts with "${SPLIT}": server.test.js SPLIT`); process.exitCode = 1; } });
if (!EMU) { test('server tests (need the emulators: npm run test:emulators)', { skip: true }, () => {}); return; }

const E = require('../engine.js');
E.setPhysics(require('../physics.js'));   // Mini Golf, Pool and Bowling: the same physics the server runs
const { initializeApp, deleteApp } = require('firebase/app');
const A = require('firebase/auth');
const D = require('firebase/database');
const F = require('firebase/functions');

const PROJECT = 'demo-tic-tac-chaos', NS = `${PROJECT}-default-rtdb`;
const DB_HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;           // 127.0.0.1:9000
const FN = `http://127.0.0.1:5001/${PROJECT}/us-central1`;
const config = { apiKey: 'demo-key', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com` };

// ---------- the database as its owner (the tests' own setup and checks, past the rules) ----------
async function admin(method, path, body) {
  const r = await fetch(`http://${DB_HOST}/${path}.json?ns=${NS}`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
const get = path => admin('GET', path);
const put = (path, v) => admin('PUT', path, v);
const patch = (path, v) => admin('PATCH', path, v);
const sweep = () => fetch(`${FN}/testSweep`).then(r => r.json());
// The Auth emulator as its owner: an account's email marked verified (as the link in the email would), an account looked up (null once deleted).
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
async function authAdmin(what, body) {
  const r = await fetch(`${AUTH}/accounts:${what}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`accounts:${what}: ${r.status} ${await r.text()}`);
  return r.json();
}
const verifyEmailOf = uid => authAdmin('update', { localId: uid, emailVerified: true });
const authUser = async uid => { const r = await authAdmin('lookup', { localId: [uid] }); return (r.users && r.users[0]) || null; };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 10000, what = 'condition') {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(150); }
}

// ---------- players: each its own app, signed in on the auth emulator ----------
let n = 0;
const apps = [];
async function player(username, opts = {}) {
  const app = initializeApp(config, 'p' + (++n));
  apps.push(app);
  const auth = A.getAuth(app); A.connectAuthEmulator(auth, 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST, { disableWarnings: true });
  const db = D.getDatabase(app); D.connectDatabaseEmulator(db, DB_HOST.split(':')[0], Number(DB_HOST.split(':')[1]));
  const fns = F.getFunctions(app, 'us-central1'); F.connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  const cred = opts.anonymous ? await A.signInAnonymously(auth) : await A.createUserWithEmailAndPassword(auth, `${(username || 'player').toLowerCase()}${n}@example.com`, 'secret-password');
  if (opts.createdAt) await authAdmin('update', { localId: cred.user.uid, createdAt: String(opts.createdAt) });
  if (!opts.anonymous && !opts.unverified) { await verifyEmailOf(cred.user.uid); await cred.user.getIdToken(true); }   // the address proved (as the link in the email would): an unproved one gets nothing that needs an account
  const p = { app, auth, db, uid: cred.user.uid, name: username };
  const withClient = d => Object.assign({}, d, { client: opts.client || { v: E.CLIENT_VERSION, p: 'web' } });   // (a phone's client, as net/connect.js call sends it with every call: the current web page's when not given; a call that says nothing is the first web page, 1.0.0, which has almost no game now)
  p.call = async (name, data) => (await F.httpsCallable(fns, name)(withClient(name === 'findMatch' ? Object.assign({ mode: 'classic' }, data) : data))).data;   // (Find Match is Super Chaos; these tests ask for the Classic queue, kept as code, unless they say otherwise)
  p.read = async path => (await D.get(D.ref(db, path))).val();
  p.write = (path, v) => D.set(D.ref(db, path), v);
  if (username && !opts.anonymous && !opts.noName) assert.deepEqual(await p.call('claimUsername', { username }), { ok: true, username });
  return p;
}
const denied = async (promise, what) => {
  await assert.rejects(promise, e => /permission[_ -]denied/i.test(String(e.code || e.message)), `${what} should be refused`);
};

// ---------- matches ----------
// Two players search until both are in the same game. (An older page's queue and timer are ignored:
// Find Match is one queue with 30 seconds a turn.)
async function pairUp(a, b, queue = 'match', timer = 30) {
  let ra = { status: 'searching' }, rb = { status: 'searching' };
  for (let k = 0; k < 20 && (ra.status !== 'matched' || rb.status !== 'matched'); k++) {
    [ra, rb] = await Promise.all([a.call('findMatch', { queue, timer }), b.call('findMatch', { queue, timer })]);
  }
  assert.equal(ra.status, 'matched'); assert.equal(rb.status, 'matched');
  assert.equal(ra.game, rb.game, 'the same game');
  assert.notEqual(ra.side, rb.side, 'opposite sides');
  const by = { [ra.side]: a, [rb.side]: b };
  return { id: ra.game, X: by.X, O: by.O };
}
const gameState = async id => JSON.parse((await get(`games/${id}/pub/state`)));
const fullOf = async id => { const x = await get(`games/${id}`); return E.fullState({ state: JSON.parse(x.pub.state), secrets: JSON.parse(x.sec) }); };   // the match whole, secrets in (the server's view)
// Rewrite a game as its owner: X owns squares 0 and 1, square 2 is Tic-Tac-Toe with X on 0 and 1,
// and it is `turn`'s move: X wins the match by playing cell 2 of square 2.
async function nearWin(id, turn = 'X') {
  const g = await get(`games/${id}`);
  const st = JSON.parse(g.pub.state);
  const ttt = cells => ({ type: 'ttt', cells, last: null });
  st.squares[0] = { owner: 'X', mini: ttt(['X', 'X', 'X', null, null, null, null, null, null]) };
  st.squares[1] = { owner: 'X', mini: ttt(['X', 'X', 'X', null, null, null, null, null, null]) };
  st.squares[2] = { owner: null, mini: ttt(['X', 'X', null, 'O', 'O', null, null, null, null]) };
  for (const k of [3, 4, 5, 6, 7, 8]) st.squares[k] = { owner: null, mini: ttt(Array(9).fill(null)) };
  const sec = JSON.parse(g.sec); for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8]) delete sec[k];
  st.turn = turn; st.lock = null;
  await patch(`games/${id}`, { pub: Object.assign(g.pub, { state: JSON.stringify(st) }), sec: JSON.stringify(sec) });
}
const recorded = id => until(async () => { const r = await get(`games/${id}/pub/recorded`); return r && r.done; }, 10000, 'the result to be recorded');

test.before(() => Promise.all([put('features/findMatch', true), put('config/timer', { spec: 't30' })]));   // Find Match starts off: on for the suite (its own test switches it off); its timer 30 s a turn, as these tests were written (the match clock's own test sets its own)
test.after(async () => { for (const app of apps) await deleteApp(app).catch(() => {}); });

test("What's new: admin-only publish and correction, public archive, optional push, and withdrawal", async () => {
  const boss = await player(null), reader = await player(null), optedOut = await player(null);
  await authAdmin('update', { localId: boss.uid, customAttributes: JSON.stringify({ admin: true }) });
  await boss.auth.currentUser.getIdToken(true);
  await put(`pushTokens/${reader.uid}/phone`, { t: 'reader-token-1234567890' });
  await put(`pushTokens/${optedOut.uid}/phone`, { t: 'opted-out-token-1234567890' });
  const shared = 'shared-device-token-1234567890';
  await put(`pushTokens/${reader.uid}/old`, { t: shared, at: 100 });
  await put(`pushTokens/${optedOut.uid}/old`, { t: shared, at: 1 });
  await put(`prefs/${optedOut.uid}/notify/news`, false);
  const copy = { title: 'News release', body: 'Three things\n\nRead more here.' };
  await denied(reader.call('newsPublish', copy), 'a player publishing news');
  await denied(reader.call('newsEdit', { id: Date.now(), ...copy }), 'a player correcting news');
  const first = await boss.call('newsPublish', { ...copy, push: true });
  assert.ok(first.ok);
  assert.equal(first.tried, 1, 'only the uncontested phone that opted in');
  assert.equal(first.sent, 1);
  const archived = { id: first.id, at: first.at, ...copy };
  const publicRead = await fetch(`http://${DB_HOST}/newsArchive.json?ns=${NS}&orderBy=%22at%22&startAt=${first.at}`);
  assert.equal(publicRead.status, 200);
  assert.deepEqual((await publicRead.json())[first.id], archived);
  await denied(reader.read('admin/newsLog'), 'a player reading private news history');
  await denied(boss.write(`newsArchive/${first.id}`, archived), 'an admin writing the archive directly');
  await denied(boss.write('config/news', archived), 'an admin writing the current popup directly');

  const pushPath = `pushTest/${reader.uid}/n${first.id}`;
  const delivered = await get(pushPath);
  assert.equal(delivered.title, copy.title);
  assert.equal(await get(`pushTest/${optedOut.uid}/n${first.id}`), null);
  const originalLog = await boss.read(`admin/newsLog/${first.id}`);
  const revised = { ...archived, title: 'Fixed release name' };
  assert.deepEqual(await boss.call('newsEdit', { ...revised, push: true }), { ok: true, current: true, news: revised });
  assert.deepEqual(await reader.read('config/news'), revised);
  assert.deepEqual(await reader.read(`newsArchive/${first.id}`), revised);
  assert.deepEqual(await get(pushPath), delivered);
  assert.deepEqual(await boss.read(`admin/newsLog/${first.id}`), { ...originalLog, title: revised.title });

  const visual = { kind: 'game', game: 'reels' };
  const second = await boss.call('newsPublish', { ...copy, title: 'Next update', visual });
  assert.notEqual(second.id, first.id);
  assert.deepEqual((await reader.read(`newsArchive/${second.id}`)).visual, visual);
  assert.equal(await get(`pushTest/${reader.uid}/n${second.id}`), null);
  await boss.call('newsPublish', { clear: true });
  assert.equal(await reader.read('config/news'), null);
  assert.equal(await reader.read(`newsArchive/${second.id}`), null);
  assert.deepEqual(await reader.read(`newsArchive/${first.id}`), revised);
  assert.equal((await boss.call('newsEdit', { id: second.id, ...copy })).current, false);
  assert.equal(await reader.read(`newsArchive/${second.id}`), null);
  assert.equal(await boss.read(`admin/newsLog/${second.id}/title`), copy.title);
  assert.deepEqual(await boss.read(`admin/newsLog/${second.id}/visual`), visual);
  const gift = await boss.call('newsPublish', { ...copy, visual: { kind: 'premium-gift' } });
  assert.equal(await reader.read(`newsArchive/${gift.id}/visual/kind`), 'premium-gift');
  await boss.call('newsPublish', { clear: true });
  await reader.call('unregisterPush', { token: 'reader-token-1234567890' });
  await optedOut.call('unregisterPush', { token: 'opted-out-token-1234567890' });
});

test('match chat: sent through the server, filtered, refused to strangers and the blocked, and carried by a report', async () => {
  const a = await player('ChatAnn'), b = await player('ChatBob'), c = await player('ChatCat'), guest = await player(null, { anonymous: true });
  const game = 'chat-test-1', open = (x, o) => put(`games/${game}/pub/players`, { X: { uid: x.uid }, O: { uid: o.uid } });
  await open(a, b);
  try {
    assert.equal((await a.call('chatSend', { game, text: 'hi' })).reason, 'off');
    await put('features/textChat', true);
    const r = await a.call('chatSend', { game, text: '  good   move ' });
    assert.ok(r.ok && r.m === 'good move');
    assert.equal((await b.read(`chat/${game}`))[r.id].s, 'X');
    for (let i = 0; i < 2; i++) assert.equal((await a.call('chatSend', { game, text: 'twice', id: 'mtwice00001' })).id, 'mtwice00001');
    assert.equal(Object.values(await b.read(`chat/${game}`)).filter(x => x.m === 'twice').length, 1, 'sent again: written once');
    assert.equal((await a.call('chatSend', { game, text: 'fuck' })).reason, 'word');
    assert.equal((await a.call('chatSend', { game, text: 'see evil.com' })).reason, 'link');
    await assert.rejects(c.call('chatSend', { game, text: 'hi' }), /Not your game/);
    await denied(c.read(`chat/${game}`), 'a stranger reading it');
    await b.call('chatSend', { game, text: 'thanks' });
    await a.call('reportPlayer', { uid: b.uid, why: 'harassment', where: 'chat', game, block: true });
    const rep = Object.values(await get('playerReports')).find(x => x.who === b.uid);
    assert.deepEqual(rep.chat.map(x => [x.by, x.m]), [['me', 'good move'], ['me', 'twice'], ['them', 'thanks']]);
    assert.equal((await b.call('chatSend', { game, text: 'hey' })).reason, 'blocked');
    await open(a, guest);
    assert.equal((await a.call('chatSend', { game, text: 'hi' })).reason, 'nobody');
    await open(a, c);
    const last = []; for (let i = 0; i < 20; i++) last.push(await a.call('chatSend', { game, text: 'm' + i }));
    assert.equal(last[19].reason, 'rate');
  } finally { await Promise.all([put('features/textChat', null), put(`games/${game}`, null), put(`chat/${game}`, null)]); }
});

test('chat emojis: only admins set the selection and players send only available reactions', async () => {
  const boss = await player(null), a = await player(null), b = await player(null);
  await authAdmin('update', { localId: boss.uid, customAttributes: JSON.stringify({ admin: true }) });
  await boss.auth.currentUser.getIdToken(true);
  const configPath = 'config/chatEmojis', game = 'chat-emoji-test';
  const react = side => `reacts/${game}/${side}`;
  const send = (p, side, e) => p.write(react(side), { e, t: D.serverTimestamp() });
  await put(`games/${game}/pub/players`, { X: { uid: a.uid }, O: { uid: b.uid } });
  try {
    await send(a, 'X', 5);
    await denied(send(b, 'O', 15), 'new emoji before it is enabled');
    await denied(a.write(configPath, { e15: true }), 'player modifying the selection');
    await denied(boss.write(configPath, { e16: true }), 'admin choosing an unknown emoji');
    await boss.write(configPath, { e0: true, e15: true });
    assert.deepEqual(await b.read(configPath), { e0: true, e15: true });
    assert.equal((await b.read(react('X'))).e, 5);
    await denied(send(b, 'O', 5), 'disabled emoji');
    await send(b, 'O', 15);
    assert.equal((await a.read(react('O'))).e, 15);
    await boss.write(configPath, null);
    await put(react('X'), null);
    await send(a, 'X', 5);

    const custom = 'c1f469-1f3fd-200d-1f680', catalogPath = `config/chatEmojiCatalog/${custom}`;
    await put(react('O'), null);
    await denied(send(b, 'O', custom), 'unregistered custom emoji');
    await denied(boss.write(configPath, { [custom]: true }), 'unregistered custom selection');
    const register = { [catalogPath]: '👩🏽‍🚀', [configPath]: { [custom]: true } };
    await denied(D.update(D.ref(a.db), register), 'player registering an emoji');
    await D.update(D.ref(boss.db), register);
    await send(b, 'O', custom);
    assert.equal((await a.read(react('O'))).e, custom);
    await denied(boss.write(catalogPath, null), 'deleting a registered emoji used by old reactions');
  } finally {
    await Promise.all([put(configPath, null), put('config/chatEmojiCatalog/c1f469-1f3fd-200d-1f680', null), put(`games/${game}`, null), put(`reacts/${game}`, null)]);
  }
});

/* ===================================== accounts ===================================== */
test('usernames: the format, the profanity filter, unique regardless of case, and only once', async () => {
  const p = await player('Alice_01');
  for (const [bad, why] of [['ab', /3 to 16/], ['abcdefghijklmnopq', /3 to 16/], ['no spaces', /letters, numbers/], ['dash-name', /letters, numbers/], ['émile', /letters, numbers/], ['admin', /reserved/], ['FuCkFace', /another/], ['sh1thead', /another/], ['big_ass', /another/]]) {
    const q = await player(null, { noName: true });
    const r = await q.call('claimUsername', { username: bad });
    assert.equal(r.ok, false, bad); assert.match(r.reason, why, bad);
  }
  for (const bad of ['sh1tlord', 'a55hole', 'xXfuckXx', 'BigAss', 'n4z1_99', 'P0rnStar']) {          // look-alikes, words inside longer names, CamelCase parts
    const q = await player(null, { noName: true });
    const r = await q.call('claimUsername', { username: bad });
    assert.equal(r.ok, false, bad); assert.match(r.reason, /another/, bad);
  }
  for (const fine of ['classic', 'Peacock_7', 'grapes', 'Scunthorpe', 'Button', 'Analyst']) {          // ordinary words that contain a listed one
    const q = await player(null, { noName: true });
    assert.equal((await q.call('claimUsername', { username: fine })).ok, true, fine);
  }
  const q = await player(null, { noName: true });
  assert.deepEqual(await q.call('claimUsername', { username: 'alice_01' }), { ok: false, reason: 'That username is taken' }, 'case does not make a name new');
  assert.equal((await p.call('claimUsername', { username: 'Alice_02' })).reason, 'You already have a username', 'a username is picked once');
  const prof = await p.read(`users/${p.uid}`);
  assert.equal(prof.username, 'Alice_01'); assert.equal(prof.rating, 1200);
  assert.deepEqual([prof.wins, prof.losses, prof.draws, prof.games], [0, 0, 0, 0]);
  assert.ok(Math.abs(prof.joined - Date.now()) < 60000, 'the join date');
  const anon = await player(null, { anonymous: true });
  await assert.rejects(anon.call('claimUsername', { username: 'Ghosty' }), /Log in first/, 'a guest cannot claim a name');
});

test('rules: a phone cannot write ratings, records, profiles, usernames, the leaderboard, history or games', async () => {
  const p = await player('Mallory');
  await denied(p.write(`users/${p.uid}/rating`, 3000), 'raising your own rating');
  await denied(p.write(`users/${p.uid}`, { username: 'Mallory', rating: 3000, wins: 99, losses: 0, draws: 0, games: 99 }), 'rewriting your profile');
  await denied(p.write(`users/${p.uid}/wins`, 50), 'changing your record');
  await denied(p.write('usernames/someone', p.uid), 'claiming a name directly');
  await denied(p.write(`leaderboard/${p.uid}`, { username: 'Mallory', rating: 3000 }), 'a leaderboard entry');
  await denied(p.write(`history/${p.uid}/x`, { result: 'win' }), 'history');
  await denied(p.write(`oppStats/${p.uid}/x`, { name: 'x', wins: 99 }), 'the record against an opponent');
  await denied(p.write(`queue/match/${p.uid}`, { since: 1 }), 'the queue');
  await denied(p.write(`users/${p.uid}/minis/ttt/won`, 99), 'the mini-game stats');
  await denied(p.write(`users/${p.uid}/friend/wins`, 99), 'the friends record');
  await denied(p.write(`active/${p.uid}`, { game: 'x' }), 'the active game');
  await denied(p.write('games/xxxxxxxxxx', { pub: { status: 'playing' } }), 'a game');
  await denied(p.write(`profiles/${p.uid}/wins`, 50), 'your public profile');
});

test('no email verification (December 2026): an email-and-password account whose address was never proved claims a username, finds a match, hosts and records, whatever config/verify/since says', async () => {
  await put('config/verify/since', Date.now() - 60000);                               // (the old cutoff still in the database: read by nothing now)
  const p = await player(null, { noName: true, unverified: true });
  assert.deepEqual(await p.call('claimUsername', { username: 'Unproved' }), { ok: true, username: 'Unproved' });
  assert.equal((await p.call('findMatch', {})).status, 'searching');
  await p.call('cancelSearch', {});
  const code = await openRoom(p, { games: { ttt: true }, timer: 0 });
  assert.ok(code, 'hosting');
  await put('config/verify/since', null);
});

test('public profiles: users/{uid}, history and oppStats are the owner\'s to read; profiles/{uid} is the public part, kept in step by the server after every write; a phone never writes it', async () => {
  const a = await player('Pub_A'), b = await player('Pub_B');
  await denied(b.read(`users/${a.uid}`), "another's account");
  await denied(b.read(`history/${a.uid}`), "another's history");
  await denied(b.read(`oppStats/${a.uid}`), "another's opponents");
  assert.equal((await a.read(`users/${a.uid}`)).username, 'Pub_A', 'your own');
  let prof = await until(() => b.read(`profiles/${a.uid}`), 10000, "the new account's profile");
  assert.deepEqual(prof, { username: 'Pub_A', joined: prof.joined, wins: 0, losses: 0, draws: 0, games: 0, friend: { wins: 0, losses: 0, draws: 0, games: 0 } }, 'the public fields: no rating, no email');
  assert.ok(Math.abs(prof.joined - Date.now()) < 60000);
  await denied(b.write(`profiles/${a.uid}/wins`, 9), "another's profile");
  await denied(a.write(`profiles/${a.uid}/wins`, 9), 'your own profile by hand');
  const g = await pairUp(a, b);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
  const px = await until(async () => { const v = await b.read(`profiles/${g.X.uid}`); return v && v.wins === 1 ? v : null; }, 10000, "the winner's profile");
  assert.deepEqual([px.wins, px.losses, px.games, px.sides], [1, 0, 1, { X: { wins: 1, games: 1 } }], 'the record, and the games by side');
  const po = await until(async () => { const v = await a.read(`profiles/${g.O.uid}`); return v && v.losses === 1 ? v : null; }, 10000, "the loser's profile");
  assert.deepEqual([po.wins, po.losses, po.games], [0, 1, 1]);
  await put(`users/${a.uid}/wins`, 7);                                       // any other write to the account (a back-fill, a script): the trigger follows it
  assert.equal((await until(async () => { const v = await b.read(`profiles/${a.uid}`); return v && v.wins === 7 ? v : null; }, 10000, 'the profile after a write')).wins, 7);
  assert.equal((await b.read(`profiles/${a.uid}`)).rating, undefined, 'the rating stays off the profile');
});

test('deleting an account: refused in a match (Find Match or a friend room); then every node of it goes, the username is free, the login is gone; other players keep their own history of it', async () => {
  const a = await player('Gone_A'), b = await player('Gone_B'), c = await player('Gone_C');
  const inMatch = (promise, what) => assert.rejects(promise, e => /failed-precondition/.test(String(e.code)) && !!(e.details && e.details.playing === true) && /Finish or leave/.test(String(e.message)), `${what}: refused while playing`);
  const g = await pairUp(a, b);
  await inMatch(a.call('deleteAccount', {}), 'a Find Match game');
  assert.equal((await a.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
  const fr = await friendRoom(a, c, { games: { ttt: true }, timer: 0 });
  await inMatch(a.call('deleteAccount', {}), "a friend room's match");
  assert.equal((await a.call('resign', { game: fr.id })).ok, true);
  await recorded(fr.id);
  await a.call('recordLocal', localReport('gonelocal01', 'X', 'line'));           // a local record, a profile, last activity: all theirs
  assert.ok(await get(`localHistory/${a.uid}`)); assert.ok(await get(`history/${a.uid}/${g.id}`)); assert.ok(await get(`oppStats/${a.uid}/${b.uid}`));
  assert.ok(await until(() => get(`profiles/${a.uid}`), 10000, 'the profile')); assert.ok(await get(`lastSeen/${a.uid}`));
  assert.equal(await get('usernames/gone_a'), a.uid);
  const lobby = await openRoom(a, { games: { ttt: true }, timer: 0 });              // a lobby left open: it goes with the host
  assert.deepEqual(await a.call('deleteAccount', {}), { ok: true });
  for (const node of ['users', 'profiles', 'history', 'oppStats', 'localStats', 'localHistory', 'lastSeen', 'active', 'leaderboard', 'lbTrend', 'queue/match']) assert.equal(await get(`${node}/${a.uid}`), null, node);
  assert.equal(await get('usernames/gone_a'), null, 'the username is free');
  assert.equal(await get(`rooms/${lobby}`), null, "the host's lobby");
  assert.equal(await authUser(a.uid), null, 'the login is gone');
  assert.equal((await get(`history/${b.uid}/${g.id}`)).opponent.name, 'Gone_A', "the other player's history stays");
  assert.equal((await get(`oppStats/${b.uid}/${a.uid}`)).name, 'Gone_A', 'and their tally against them');
  assert.ok(await get(`rooms/${fr.code}`), "a room whose match is over waits for the sweep");
  const d = await player(null, { noName: true });
  assert.deepEqual(await d.call('claimUsername', { username: 'Gone_A' }), { ok: true, username: 'Gone_A' }, 'the name is free again');
  const anon = await player(null, { anonymous: true });
  await assert.rejects(anon.call('deleteAccount', {}), /Log in first/, 'a guest has no account to delete');
  const u = await player(null, { noName: true, unverified: true });
  assert.deepEqual(await u.call('deleteAccount', {}), { ok: true }, 'an account with an unproved email can still delete itself');
  assert.equal(await authUser(u.uid), null);
});

test('retention: a device quiet for 90 days goes with its log, a live device loses its events older than 90 days (a bite a day), an account\'s last activity and alert log entries over 90 days go; the rest stays', async () => {
  const D = 86400000, t = Date.now(), old = t - 95 * D;
  await put('devices/quiethash00', { first: t - 100 * D, last: old, n: 2 });
  await put('devlog/quiethash00', { oa: { t: t - 100 * D, ev: 'open' }, ob: { t: old, ev: 'open' } });
  await put('devices/livehash000', { first: t - 100 * D, last: t - D, n: 3, tag: 'sam' });
  await put('devlog/livehash000', { oa: { t: t - 100 * D, ev: 'open' }, ob: { t: t - 91 * D, ev: 'open' }, oc: { t: t - D, ev: 'open' } });
  await put('lastSeen/olduid0000', t - 91 * D); await put('lastSeen/newuid0000', t - D);
  await put('alertLog/oldalert00', { at: t - 91 * D, uid: 'x', channels: {} }); await put('alertLog/newalert00', { at: t - D, uid: 'y', channels: {} });
  const r = await sweep();
  assert.ok(r.retired >= 5, `entries deleted: ${r.retired}`);
  assert.equal(await get('devices/quiethash00'), null, 'the quiet device'); assert.equal(await get('devlog/quiethash00'), null, 'and its log');
  const live = await get('devices/livehash000');
  assert.deepEqual([live.n, live.tag, live.last], [1, 'sam', t - D], 'the live device stays, its count down by the events gone');
  assert.ok(live.pruned >= t, 'looked at today');
  assert.deepEqual(Object.keys(await get('devlog/livehash000')), ['oc'], 'only the recent event');
  assert.equal(await get('lastSeen/olduid0000'), null); assert.equal(await get('lastSeen/newuid0000'), t - D);
  assert.equal(await get('alertLog/oldalert00'), null); assert.ok(await get('alertLog/newalert00'));
  await put('devlog/livehash000/od', { t: t - 92 * D, ev: 'open' });
  await sweep();
  assert.ok(await get('devlog/livehash000/od'), 'a device already looked at today is not looked at again until tomorrow');
  await put('devices/livehash000/pruned', t - 2 * D);
  await sweep();
  assert.equal(await get('devlog/livehash000/od'), null, 'the next day: its old events go');
});

/* ===================================== matchmaking ===================================== */
test('matchmaking: two players searching at the same moment are paired exactly once', async () => {
  const a = await player('Ann'), b = await player('Ben');
  const [ra, rb] = await Promise.all([a.call('findMatch', {}), b.call('findMatch', {})]);
  assert.deepEqual([ra.status, rb.status].sort(), ['matched', 'searching'], 'whichever search lands second finds the first at once');
  const first = ra.status === 'matched' ? ra : rb;
  const g = await pairUp(a, b);
  assert.equal(g.id, first.game, 'the game found at once is the one they play');
  const all = (await get('games')) || {};
  const mine = Object.entries(all).filter(([, v]) => v.pub && [v.pub.players.X.uid, v.pub.players.O.uid].includes(a.uid)).map(([id]) => id);
  assert.deepEqual(mine, [g.id], 'one game for the pair');
  assert.equal(await get(`queue/match/${a.uid}`), null, 'out of the queue');
  assert.equal(await get(`queue/match/${b.uid}`), null);
  assert.deepEqual(await a.read(`active/${a.uid}`), { game: g.id, side: g.X === a ? 'X' : 'O', queue: 'match', mode: 'match' });
  await denied(a.read(`active/${b.uid}`), 'reading someone else\'s active game');
  await g.X.call('resign', { game: g.id }); await recorded(g.id);
});

test('matchmaking: six players at once make three games, each player in exactly one', async () => {
  const ps = await Promise.all(['Cal', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal'].map(u => player(u)));
  const res = new Map();
  for (let k = 0; k < 15 && res.size < ps.length; k++) {
    const out = await Promise.all(ps.map((p, i) => (res.has(p.uid) ? null : p.call('findMatch', i % 2 ? { queue: 'casual', timer: 30 } : { queue: 'ranked' }))));   // what older pages asked for
    out.forEach((r, i) => { if (r && r.status === 'matched') res.set(ps[i].uid, r); });
  }
  assert.equal(res.size, 6, 'everyone was matched');
  const byGame = {};
  for (const [uid, r] of res) (byGame[r.game] = byGame[r.game] || []).push([uid, r.side]);
  assert.equal(Object.keys(byGame).length, 3, 'three games');
  for (const [id, two] of Object.entries(byGame)) {
    assert.equal(two.length, 2, 'two players per game');
    assert.deepEqual(two.map(x => x[1]).sort(), ['O', 'X']);
    const pub = await get(`games/${id}/pub`);
    assert.deepEqual([pub.players.X.uid, pub.players.O.uid].sort(), two.map(x => x[0]).sort());
    assert.equal(pub.mode, 'match'); assert.equal(pub.timer, 30, 'Find Match is always 30 seconds a turn');
    assert.equal(JSON.parse(pub.state).timer.limit, 30);
  }
  for (const p of ps) await p.call('resign', { game: res.get(p.uid).game }).catch(() => {});
});

test('matchmaking: a check-in landing just as the other player\'s search pairs them never puts the player back in the queue', async () => {
  for (let k = 0; k < 8; k++) {
    const a = await player(`Racer_a${k}`), b = await player(`Racer_b${k}`);
    assert.equal((await a.call('findMatch', {})).status, 'searching');
    // b's search pairs them while a's check-ins land throughout: before, during and after the game is made
    await Promise.all([b.call('findMatch', {})].concat([0, 5, 10, 20, 35, 50, 80].map(ms => wait(ms).then(() => a.call('findMatch', {})))));
    const g = await pairUp(a, b);
    const q = (await get('queue/match')) || {};
    assert.ok(!q[a.uid] && !q[b.uid], `round ${k}: nobody left waiting in the queue while in a game`);
    await g.X.call('resign', { game: g.id }); await recorded(g.id);
  }
});

test('matchmaking: one queue, players paired by wait time only (ratings play no part)', async () => {
  const ps = await Promise.all(['W1200', 'W2400', 'W800', 'W1600'].map(u => player(u)));
  await Promise.all(ps.map((p, i) => patch(`users/${p.uid}`, { rating: [1200, 2400, 800, 1600][i] })));
  // they arrive one after another: 1200 waits longest, then 2400; far apart, they are paired all the same
  assert.equal((await ps[0].call('findMatch', {})).status, 'searching');
  await patch(`queue/match/${ps[0].uid}`, { since: Date.now() - 20000 });
  const r1 = await ps[1].call('findMatch', {});
  assert.equal(r1.status, 'matched', 'the longest-waiting player meets the next one, 1200 points apart');
  const g1 = await ps[0].call('findMatch', {});
  assert.equal(g1.game, r1.game);
  assert.equal((await ps[2].call('findMatch', {})).status, 'searching');
  const r3 = await ps[3].call('findMatch', {});
  assert.equal(r3.status, 'matched');
  const pub = await get(`games/${r1.game}/pub`);
  for (const s of ['X', 'O']) assert.equal(pub.players[s].rating, undefined, 'no rating in the game');
  assert.deepEqual(pub.players.X.record, { wins: 0, losses: 0, draws: 0 }, 'each player\'s record, for the intro');
  for (const [p, r] of [[ps[0], g1], [ps[3], r3]]) await p.call('resign', { game: r.game });
});

test('matchmaking: Find Match the admin\'s alone while features/findMatchAdmin is on (the launch lineup): anyone else refused; off, open again', async () => {
  await clearQueue();
  const a = await player('FmGateA');
  await put('features/findMatchAdmin', true);
  try { await assert.rejects(a.call('findMatch', {}), e => /permission[_-]denied/i.test(String(e.code)) && /not open yet/.test(String(e.message)), 'refused'); }
  finally { await put('features/findMatchAdmin', null); }
  assert.ok((await a.call('findMatch', {})).status, 'switched off: searching again');
  await a.call('cancelSearch', {}).catch(() => {});
  await clearQueue();
});

test('matchmaking: Cancel leaves the queue; one queue whatever is asked; a guest or a player without a name cannot search', async () => {
  const p = await player('Ivy');
  await put(`queue/casual60/${p.uid}`, { since: Date.now(), seen: Date.now(), name: 'Ivy' });   // left by an older page
  assert.equal((await p.call('findMatch', { queue: 'casual', timer: 45 })).status, 'searching', 'no queue or timer to pick');
  assert.ok(await get(`queue/match/${p.uid}`));
  assert.equal(await get(`queue/casual60/${p.uid}`), null, 'out of the old queues');
  assert.deepEqual(await p.call('cancelSearch', {}), { status: 'cancelled' });
  assert.equal(await get(`queue/match/${p.uid}`), null);
  const anon = await player(null, { anonymous: true });
  await assert.rejects(anon.call('findMatch', {}), /Log in/);
  const noName = await player(null, { noName: true });
  await assert.rejects(noName.call('findMatch', {}), /username/);
});

/* ===================================== server-run matches ===================================== */
test('a Find Match game: all mini-games, 30 seconds a turn, hidden values hidden, moves checked by the server', async () => {
  const a = await player('Joe'), b = await player('Kim');
  const g = await pairUp(a, b);
  const pub = await g.X.read(`games/${g.id}/pub`);
  assert.equal(pub.mode, 'match'); assert.equal(pub.timer, 30); assert.equal(pub.status, 'playing');
  const st = JSON.parse(pub.state);
  assert.deepEqual(st.games.slice().sort(), E.releasedTypes((await get('releases')) || {}).sort(), 'every released mini-game on (the admin-only ones are not dealt by Find Match)');
  assert.equal(st.timer.limit, 30);
  assert.ok(st.timer.deadline > Date.now() + 30000, 'the first turn has its full 30 seconds, after the players\' intro');
  // hidden values: the phones cannot read the hidden node, and the public state has none of them
  await denied(g.X.read(`games/${g.id}/sec`), 'reading the hidden values');
  await denied(g.X.read(`games/${g.id}`), 'reading the whole game');
  const outsider = await player('Lou');
  await denied(outsider.read(`games/${g.id}/pub`), 'an outsider reading the game');
  for (const sq of st.squares) {
    const m = sq.mini;
    assert.ok(!('word' in m) || m.type === 'hangman', 'no Five Letters word');
    if (m.type === 'hangman') assert.match(m.word, /^_+$/, 'only the Hangman pattern');
    for (const k of ['target', 'hidden', 'ship', 'treasure', 'code']) assert.ok(!(k in m) || (k === 'target' && m.type === 'pig'), `no ${k} in ${m.type}`);   // (Risky Rolls' target is the score to bank: public)
    if (m.type === 'memory') assert.ok(m.cards.every(c => c === null), 'no Find the Pair card');
  }
  const sec = JSON.parse(await get(`games/${g.id}/sec`));
  assert.ok(Object.keys(sec).length >= 0);
  // a board where every rule can be tried: Five Letters in square 3, Tic-Tac-Toe elsewhere
  await nearWin(g.id, 'X');
  const s2 = await gameState(g.id);
  s2.squares[3] = { owner: null, mini: { type: 'wordle', guesses: [] } };
  const sec2 = JSON.parse(await get(`games/${g.id}/sec`)); sec2[3] = { word: 'CRANE' };
  await patch(`games/${g.id}`, { 'pub/state': JSON.stringify(s2), sec: JSON.stringify(sec2) });
  const before = await get(`games/${g.id}/pub/state`);
  assert.deepEqual(await g.O.call('move', { game: g.id, square: 4, move: 0 }), { ok: false, reason: 'turn' }, 'out of turn');
  assert.equal((await g.X.call('move', { game: g.id, square: 2, move: 0 })).ok, false, 'a taken cell');
  assert.equal((await g.X.call('move', { game: g.id, square: 0, move: 5 })).ok, false, 'a claimed square');
  assert.equal((await g.X.call('move', { game: g.id, square: 4, move: 9 })).ok, false, 'off the board');
  assert.equal((await g.X.call('move', { game: g.id, square: 4, move: 'x' })).ok, false, 'nonsense');
  assert.equal((await g.X.call('move', { game: g.id, square: 11, move: 0 })).ok, false, 'no such square');
  assert.deepEqual(await g.X.call('move', { game: g.id, square: 3, move: 'QZXJV' }), { ok: false, reason: 'notword' }, 'not a word');
  assert.deepEqual(await outsider.call('move', { game: g.id, square: 4, move: 0 }), { ok: false, reason: 'not-player' });
  assert.equal(await get(`games/${g.id}/pub/state`), before, 'nothing changed');
  // a Five Letters guess: the word stays hidden until it is guessed
  const w = await g.X.call('move', { game: g.id, square: 3, move: 'CRATE', rep: [[0, 'key', 'k=C'], [310, 'key', 'k=R'], [600, 'key', 'k=A'], [5000, 'key', 'k=T'], [5200, 'key', 'k=E'], [5500, 'enter']] });
  assert.equal(w.ok, true);
  let s3 = await gameState(g.id);
  assert.equal(s3.turn, 'O'); assert.ok(!('word' in s3.squares[3].mini), 'still hidden after a wrong guess');
  const ent = s3.recent[s3.recent.length - 1];   // the move's replay log rides its entry, normalized (a long pause cut to 1.5 s), for the other phone to play back
  assert.deepEqual(ent.rep, [[0, 'key', 'k=C'], [310, 'key', 'k=R'], [600, 'key', 'k=A'], [2100, 'key', 'k=T'], [2300, 'key', 'k=E'], [2600, 'enter']], 'the log on the entry');
  assert.equal(ent.m, 'CRATE', 'and the move itself');
  assert.deepEqual(s3.squares[3].mini.guesses[0].marks, ['g', 'g', 'g', 'x', 'g']);
  assert.ok(s3.timer.deadline == null && E.clockDeadline(s3.timer) > Date.now() + 27000, 'a fresh 30 seconds for the next player, starting once their phone has played the move back (at the latest after the playback)');
  assert.equal((await g.O.call('move', { game: g.id, square: 3, move: 'CRANE', rep: 'nonsense' })).ok, true);   // (a bad log is dropped, the move stands)
  s3 = await gameState(g.id);
  assert.ok(!('rep' in s3.recent[s3.recent.length - 1]), 'a malformed log is left off the entry');
  assert.equal(s3.squares[3].owner, 'O'); assert.equal(s3.squares[3].mini.word, 'CRANE', 'revealed once guessed');
  // X wins the match: three in a row
  const fin = await g.X.call('move', { game: g.id, square: 2, move: 2 });
  assert.equal(fin.ok, true);
  await recorded(g.id);
  const done = await g.X.read(`games/${g.id}/pub`);
  assert.equal(done.status, 'over'); assert.equal(done.result.winner, 'X'); assert.equal(done.result.how, 'line');
  assert.equal(done.result.ratings, undefined, 'no rating change: ratings are off');
  assert.deepEqual(done.result.records, { X: { wins: 1, losses: 0, draws: 0 }, O: { wins: 0, losses: 1, draws: 0 } }, 'both records after the game');
  assert.deepEqual(await g.O.call('move', { game: g.id, square: 4, move: 0 }), { ok: false, reason: 'over' }, 'no moves after the end');
  const final = JSON.parse(done.final);
  assert.equal(final.winner, 'X'); assert.deepEqual(final.names, { X: g.X.name, O: g.O.name });
  for (const sq of final.squares) if (sq.mini.type === 'wordle') assert.ok(sq.mini.word, 'the final state reveals every word');
  const px = await g.X.read(`users/${g.X.uid}`), po = await g.O.read(`users/${g.O.uid}`);
  assert.deepEqual([px.rating, px.wins, px.losses, px.draws, px.games], [1200, 1, 0, 0, 1], 'the record moves, the rating does not');
  assert.deepEqual([po.rating, po.wins, po.losses, po.draws, po.games], [1200, 0, 1, 0, 1]);
  assert.deepEqual(px.minis.ttt, { won: 3 }, 'X won three Tic-Tac-Toe squares');
  assert.deepEqual(px.minis.wordle, { lost: 1 }, 'and lost the Five Letters square');
  assert.deepEqual(po.minis.ttt, { lost: 3 }); assert.deepEqual(po.minis.wordle, { won: 1 });
  const hx = await g.X.read(`history/${g.X.uid}/${g.id}`), ho = await g.O.read(`history/${g.O.uid}/${g.id}`);
  assert.equal(hx.result, 'win'); assert.equal(ho.result, 'loss');
  assert.equal(hx.mode, 'match'); assert.equal(hx.rated, false); assert.equal(hx.how, 'line');
  assert.deepEqual([hx.ratingBefore, hx.ratingAfter], [undefined, undefined], 'no rating in the history');
  assert.deepEqual(hx.opponent, { uid: g.O.uid, name: g.O.name });
  const ox = await g.X.read(`oppStats/${g.X.uid}/${g.O.uid}`), oo = await g.O.read(`oppStats/${g.O.uid}/${g.X.uid}`);
  assert.deepEqual([ox.wins, ox.losses, ox.draws, ox.name], [1, undefined, undefined, g.O.name], 'the record against that opponent (Top opponents)');
  assert.deepEqual([oo.wins, oo.losses, oo.name], [undefined, 1, g.X.name]);
  assert.equal(JSON.parse(hx.final).winner, 'X');
  assert.equal(await g.X.read(`active/${g.X.uid}`), null, 'no longer in a game');
  assert.equal(await get(`leaderboard/${g.X.uid}`), null, 'no leaderboard while ratings are off');
  // others see a player's public profile (their record), never their history, account or top opponents (security review F9/F11/F15)
  const peek = await player('Nosy');
  assert.equal((await until(async () => { const v = await peek.read(`profiles/${g.X.uid}`); return v && v.wins === 1 ? v : null; }, 10000, 'the public profile')).wins, 1, 'their record, on the public profile');
  await denied(peek.read(`history/${g.X.uid}/${g.id}`), "another's history");
  await denied(peek.read(`users/${g.X.uid}`), "another's account");
  await denied(peek.read(`oppStats/${g.X.uid}/${g.O.uid}`), "another's top opponents");
});

test('a move sent again (its answer lost on a weak connection) is answered and never played twice, the one that wins the match too', async () => {
  const g = await pairUp(await player('Again'), await player('Twice'));
  await nearWin(g.id, 'X');
  const seq = (await gameState(g.id)).seq || 0, mv = { game: g.id, square: 4, move: 0, seq };
  const both = await Promise.all([g.X.call('move', mv), g.X.call('move', mv)]);   // (the first still on its way as the second goes)
  assert.ok(both.every(r => r.ok), JSON.stringify(both));
  let s = await gameState(g.id);
  assert.equal(s.seq, seq + 1, 'played once'); assert.equal(s.turn, 'O');
  assert.deepEqual(await g.X.call('move', Object.assign({}, mv, { move: 1, seq: seq - 1 })), { ok: false, reason: 'stale' });
  assert.equal((await g.O.call('move', { game: g.id, square: 4, move: 1, seq: seq + 1 })).ok, true);
  assert.equal((await g.X.call('move', mv)).ok, true, 'a late repeat, the other side having moved since');
  const win = { game: g.id, square: 2, move: 2, seq: seq + 2 };
  assert.equal((await g.X.call('move', win)).ok, true);
  await recorded(g.id);
  assert.equal((await g.X.call('move', win)).ok, true, 'the winning move, sent again after the match is over');
  s = await gameState(g.id);
  assert.equal(s.winner, 'X'); assert.equal(s.seq, seq + 3);
});
test('Find the Pair over the server: the first card is turned up for both, the second completes the move', async () => {
  const a = await player('Mia'), b = await player('Ned');
  const g = await pairUp(a, b, 'casual', 60);
  const st = await gameState(g.id);
  const deck = E.memoryDeck(E.makeRng('deck'));
  const pair = [];
  deck.forEach((c, i) => deck.forEach((d, j) => { if (i < j && c.s === d.s && c.c === d.c) pair.push(i, j); }));
  st.squares[5] = { owner: null, mini: { type: 'memory', cards: Array(9).fill(null), flips: 0, seen: [], last: null } };
  st.turn = 'X';
  const sec = JSON.parse(await get(`games/${g.id}/sec`)); sec[5] = { cards: deck };
  await patch(`games/${g.id}`, { 'pub/state': JSON.stringify(st), sec: JSON.stringify(sec) });
  const other = [0, 1, 2, 3, 4, 5, 6, 7, 8].find(k => !pair.includes(k));
  assert.equal((await g.X.call('move', { game: g.id, square: 5, kind: 'pick', card: other })).ok, true);
  let s = await gameState(g.id);
  assert.deepEqual(s.squares[5].mini.cards[other], deck[other], 'the picked card is shown');
  assert.equal(s.squares[5].mini.cards.filter(Boolean).length, 1, 'and only that one');
  assert.equal((await g.O.call('move', { game: g.id, square: 5, kind: 'pick', card: pair[0] })).ok, false, 'not O\'s turn');
  assert.equal((await g.X.call('move', { game: g.id, square: 5, move: [other, pair[0]] })).ok, true);
  s = await gameState(g.id);
  assert.equal(s.turn, 'O'); assert.equal(s.squares[5].owner, null);
  await g.O.call('resign', { game: g.id }); await recorded(g.id);
});

test('timeouts: the server checks the deadline; with both players away the sweep misses the turn (nothing played), two in a row lose', async () => {
  const a = await player('Ola'), b = await player('Pat');
  const g = await pairUp(a, b);
  assert.deepEqual(await g.O.call('timeout', { game: g.id }), { ok: false, reason: 'early' }, 'not before the deadline');
  const sw0 = await sweep(); assert.deepEqual([sw0.timeouts, sw0.finished, sw0.deleted, sw0.botMoves], [0, 0, 0, 0], 'the sweep leaves games in time alone');
  const expire = async () => { const st = await gameState(g.id); st.timer.deadline = Date.now() - 1000; await patch(`games/${g.id}`, { 'pub/state': JSON.stringify(st), dl: st.timer.deadline }); };
  // both phones are gone: the sweep misses X's turn, nothing played for X...
  const st0 = await gameState(g.id);
  await expire();
  assert.equal((await sweep()).timeouts, 1);
  let st = await gameState(g.id);
  assert.equal(st.timer.timeouts.X, 1); assert.equal(st.turn, 'O', 'the turn passed');
  assert.deepEqual([st.seq, st.recent.length, st.timer.miss.by, st.timer.miss.kind, JSON.stringify(st.squares.map(q => q.mini.last || null)) === JSON.stringify(st0.squares.map(q => q.mini.last || null))], [st0.seq, st0.recent.length, 'X', 'missed', true], 'no move made: nothing to play back, the phones told by the timer');
  assert.ok(st.timer.deadline > Date.now() + 25000, 'O\'s clock at once (nothing to play back)');
  // ...then for O, then X runs out again: two in a row for X loses the match
  await expire(); await sweep();
  st = await gameState(g.id);
  if (st.turn === 'O') { await expire(); await sweep(); st = await gameState(g.id); }   // (a Hangman hit or a Risky Rolls roll keeps the turn)
  assert.equal(st.turn, 'X');
  await expire();
  assert.equal((await sweep()).timeouts, 1);
  await recorded(g.id);
  const pub = await get(`games/${g.id}/pub`);
  assert.equal(pub.status, 'over'); assert.equal(pub.result.winner, 'O'); assert.equal(pub.result.how, 'timeout');
  assert.equal((await get(`history/${g.X.uid}/${g.id}`)).how, 'timeout');
  assert.deepEqual(pub.result.records.X, { wins: 0, losses: 1, draws: 0 }, 'a loss on the record');
  // either phone may also call it, once the deadline has passed
  const c = await player('Quin'), d = await player('Rae');
  const h = await pairUp(c, d, 'casual', 30);
  const s2 = await gameState(h.id); s2.timer.deadline = Date.now() - 1; await patch(`games/${h.id}`, { 'pub/state': JSON.stringify(s2) });
  const r = await h.O.call('timeout', { game: h.id });
  assert.equal(r.ok, true, 'the waiting player\'s phone called time');
  assert.deepEqual(await h.X.call('timeout', { game: h.id }), { ok: false, reason: 'early' }, 'and only once');
  await h.X.call('resign', { game: h.id });
});

test('resigning: the other player wins; a loss and a win on the records, no rating change', async () => {
  const a = await player('Sam'), b = await player('Tia');
  const g = await pairUp(a, b);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
  const pub = await get(`games/${g.id}/pub`);
  assert.equal(pub.result.winner, 'X'); assert.equal(pub.result.how, 'resign');
  assert.equal((await get(`history/${g.O.uid}/${g.id}`)).result, 'loss');
  assert.equal((await get(`history/${g.O.uid}/${g.id}`)).how, 'resign');
  assert.deepEqual(await g.X.call('resign', { game: g.id }), { ok: false, reason: 'over' });
  const po = await get(`users/${g.O.uid}`), px = await get(`users/${g.X.uid}`);
  assert.deepEqual([po.rating, po.wins, po.losses, po.games], [1200, 0, 1, 1]);
  assert.deepEqual([px.rating, px.wins, px.losses, px.games], [1200, 1, 0, 1]);
  assert.deepEqual([px.sides, po.sides], [{ X: { wins: 1, games: 1 } }, { O: { losses: 1, games: 1 } }], 'by side: a win as X, a loss as O');
  for (const p of [g.X, g.O]) assert.ok(Math.abs((await get(`lastSeen/${p.uid}`)) - Date.now()) < 60000, 'both players\' last activity: the match');
  assert.equal(po.minis, undefined, 'no square was won or lost');
});

test('ratings off: five wins in a row list nobody on the leaderboard and leave the rating alone', async () => {
  const star = await player('Star');
  const others = await Promise.all([1, 2, 3, 4, 5].map(k => player('Opp' + k)));
  for (let k = 0; k < 5; k++) {
    const g = await pairUp(star, others[k]);
    if (g.X === star) { await nearWin(g.id, 'X'); assert.equal((await star.call('move', { game: g.id, square: 2, move: 2 })).ok, true); }
    else await others[k].call('resign', { game: g.id });
    await recorded(g.id);
  }
  const prof = await get(`users/${star.uid}`);
  assert.deepEqual([prof.wins, prof.losses, prof.draws, prof.games, prof.rating], [5, 0, 0, 5, 1200]);
  assert.equal(await get(`leaderboard/${star.uid}`), null, 'not listed');
});

// Friend rooms: the lobby on the database, opened and joined through the server (openRoom, joinRoom), the match the
// server runs for it (startRoom: a games/{id} match with mode 'friend', played through move/scMove/timeout/resign as
// Find Match's), the records credited as friend games (players with an account only), and the rules: only the two
// players read the room, nobody but the server seats anyone or writes a match (security review F1, F4, F5, F10, F12).
const only = (...ts) => Object.fromEntries(E.TYPES.map(t => [t, ts.includes(t)]));
async function openRoom(host, setup, side) {
  const r = await host.call('openRoom', { name: host.name || 'Host', side: side || 'X', setup: Object.assign({ hostPick: 'X' }, setup || {}) });   // (the host kept on X: the tests' hook; players get X and O drawn at random, see the Random test)
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(r.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/, 'a room code');
  return r.code;
}
async function friendRoom(host, guest, setup) {
  const code = await openRoom(host, setup);
  const j = await guest.call('joinRoom', { code, name: guest.name || 'Guest' });
  assert.deepEqual([j.ok, j.side, j.status], [true, 'O', 'lobby'], JSON.stringify(j));
  const st = await host.call('startRoom', { code });
  assert.deepEqual([st.ok, st.started], [true, true], JSON.stringify(st));
  const room = await get(`rooms/${code}`);
  assert.deepEqual([room.status, room.game], ['playing', st.game], 'the room points at its match');
  return { code, id: st.game };
}
test('friend rooms: opened and joined through the server; only its two players read the room; nobody seats anyone, writes a match or lists the rooms (the forgery of a record is closed)', async () => {
  const host = await player('RoomHost'), guest = await player('RoomGuest'), stranger = await player('RoomStranger'), victim = await player('RoomVictim');
  const code = await openRoom(host, { games: only('hilo', 'c4'), timer: 30, hostPick: 'X' });
  const room = await host.read(`rooms/${code}`);
  assert.deepEqual([room.host, room.status, room.players.X.uid, room.players.X.name, room.setup.timer, room.setup.hostSide, room.setup.games.hilo, room.setup.games.ttt], [host.uid, 'lobby', host.uid, 'RoomHost', 30, 'X', true, false]);
  await denied(stranger.read(`rooms/${code}`), 'someone not in the room reading it');
  await denied(stranger.read('rooms'), 'listing the rooms');
  await denied(stranger.write(`rooms/${code}/players/O`, { uid: stranger.uid, name: 'Me', joined: Date.now() }), 'taking a seat by hand');
  await denied(stranger.write('rooms/FORGE', { created: Date.now(), host: stranger.uid, status: 'playing', players: { X: { uid: stranger.uid, name: 'S', joined: 1 }, O: { uid: victim.uid, name: 'V', joined: 1 } } }), 'making a room by hand, seating someone else');
  await denied(host.write(`rooms/${code}/players/O`, { uid: victim.uid, name: 'V', joined: Date.now() }), 'the host seating someone else');
  await denied(host.write(`rooms/${code}/match`, { state: '{}' }), 'a match written by a phone');
  await denied(host.write(`rooms/${code}/status`, 'playing'), 'the status');
  await denied(host.write(`rooms/${code}/game`, 'xxxxxxxxxx'), "the match's id");
  await denied(host.write(`rooms/${code}/host`, victim.uid), 'the host');
  const j = await guest.call('joinRoom', { code, name: 'RoomGuest' });
  assert.deepEqual([j.ok, j.side], [true, 'O']);
  assert.deepEqual(await stranger.call('joinRoom', { code, name: 'Third' }), { ok: false, reason: 'full' });
  assert.deepEqual(await stranger.call('joinRoom', { code: 'ZZZZZ', name: 'Lost' }), { ok: false, reason: 'missing' });
  assert.deepEqual(await stranger.call('joinRoom', { code: 'bad code', name: 'Lost' }), { ok: false, reason: 'code' });
  assert.equal((await guest.read(`rooms/${code}`)).players.O.uid, guest.uid, 'the guest reads the room now');
  await denied(stranger.read(`rooms/${code}`), 'still not a stranger');
  await denied(guest.write(`rooms/${code}/players/O/name`, 'Guesty'), 'its own name by hand (the server names the seats)');
  // a guest's name held to the usernames' filter: refused at the door, nothing seated; a fine one seated under it
  const code2 = await openRoom(host, { games: only('hilo') });
  const anon = await player(null, { anonymous: true });
  for (const bad of ['Admin', 'Sh1t head', 'computer']) assert.deepEqual(await anon.call('joinRoom', { code: code2, name: bad }), { ok: false, reason: 'name' }, bad);
  assert.equal(((await host.read(`rooms/${code2}`)).players || {}).O, undefined, 'nobody seated');
  assert.equal((await anon.call('joinRoom', { code: code2, name: 'Scunthorpe' })).ok, true, 'an innocent name that holds a bad word inside');
  assert.equal((await host.read(`rooms/${code2}`)).players.O.name, 'Scunthorpe');
  await denied(guest.write(`rooms/${code}/players/X/name`, 'Hacked'), "the other's name");
  await denied(guest.write(`rooms/${code}/players/O/uid`, stranger.uid), "the seat's uid");
  await host.write(`rooms/${code}/setup/timer`, 0);
  await denied(guest.write(`rooms/${code}/setup/timer`, 0), 'the guest changing the setup');
  await denied(host.write(`rooms/${code}/setup/timer`, 9999), 'a timer out of range');
  await guest.write(`presence/${code}/O`, { online: true, away: false, at: Date.now() });
  await denied(guest.write(`presence/${code}/X`, { online: true, at: Date.now() }), "the other seat's presence");
  await denied(guest.write(`presence/${code}/O`, { online: 'yes', at: Date.now() }), 'presence out of shape');
  await denied(stranger.read(`presence/${code}`), 'a stranger reading the presence');
  assert.deepEqual(await guest.call('startRoom', { code }), { ok: false, reason: 'host' }, 'the host alone starts the match');
  const s = await host.call('startRoom', { code });
  assert.equal(s.ok, true, JSON.stringify(s));
  const pub = await host.read(`games/${s.game}/pub`);
  assert.deepEqual([pub.mode, pub.room, pub.players.X.uid, pub.players.O.uid, pub.players.O.name, pub.timer], ['friend', code, host.uid, guest.uid, 'RoomGuest', 0], 'a player with a username plays under it, whatever their seat says');
  await denied(stranger.read(`games/${s.game}/pub`), 'a stranger reading the match');
  assert.equal(await get(`active/${host.uid}`), null, 'no Find Match entry: a friend match leaves Find Match free');
  await denied(host.write(`rooms/${code}/setup/timer`, 60), 'the setup once the match is on');
  await denied(host.write(`rooms/${code}`, null), 'the host deleting the room once the match is on');
  assert.deepEqual(await stranger.call('joinRoom', { code, name: 'Late' }), { ok: false, reason: 'full' });
  await denied(host.write(`history/${victim.uid}/${s.game}`, { result: 'loss' }), 'history by hand');
  assert.equal((await host.call('resign', { game: s.game })).ok, true); await recorded(s.game);
  assert.equal(await get(`history/${victim.uid}`), null, 'nothing reached anyone not in the match');
});
test('friend rooms: the match is the server\'s, played through the same calls as Find Match; the result goes on the friends record and the history of players with accounts (a guest without one gets none)', async () => {
  const host = await player('FrHost'), guest = await player('FrGuest');
  const { code, id } = await friendRoom(host, guest, { games: only('ttt', 'hilo'), timer: 0 });
  const st0 = await gameState(id);
  assert.ok(st0.squares.every(q => ['ttt', 'hilo'].includes(q.mini.type)), "the room's games"); assert.equal(st0.timer.limit, 0, "the room's timer: none");
  await nearWin(id, 'X');
  assert.deepEqual(await guest.call('move', { game: id, square: 2, move: 2 }), { ok: false, reason: 'turn' }, "the guest on the host's turn");
  assert.equal((await host.call('move', { game: id, square: 2, move: 2 })).ok, true);
  await recorded(id);
  const hh = await host.read(`history/${host.uid}/${id}`), gh = await guest.read(`history/${guest.uid}/${id}`);
  assert.deepEqual([hh.mode, hh.rated, hh.result, hh.how, hh.side], ['friend', false, 'win', 'line', 'X']);
  assert.deepEqual(hh.opponent, { uid: guest.uid, name: 'FrGuest' });
  assert.deepEqual([gh.result, gh.side, gh.ratingBefore], ['loss', 'O', undefined]);
  const hu = await get(`users/${host.uid}`), gu = await get(`users/${guest.uid}`);
  assert.equal(hu.rating, 1200, 'friend games never change ratings');
  assert.deepEqual(hu.friend, { wins: 1, games: 1, sides: { X: { wins: 1, games: 1 } } }, "a win on the host's vs-friends record, as X");
  assert.deepEqual(gu.friend, { losses: 1, games: 1, sides: { O: { losses: 1, games: 1 } } });
  assert.deepEqual([hu.wins, hu.games, hu.sides], [0, 0, undefined], 'the Find Match record untouched');
  assert.deepEqual([(await get(`oppStats/${host.uid}/${guest.uid}`)).wins, (await get(`oppStats/${guest.uid}/${host.uid}`)).losses], [1, 1], 'Top opponents');
  assert.equal(hu.minis.ttt.won, 3); assert.equal(gu.minis.ttt.lost, 3);
  assert.deepEqual([(await get(`rooms/${code}/status`)), await get(`rooms/${code}/game`)], ['playing', id], 'the room stays, the result on show (a rematch possible)');
  // a guest without an account: the match plays, nothing is kept for them; the host's opponent is nameless
  const anon = await player(null, { anonymous: true }); anon.name = 'Ghost';
  const r2 = await friendRoom(host, anon, { games: only('ttt'), timer: 0 });
  await nearWin(r2.id, 'X');
  assert.equal((await host.call('move', { game: r2.id, square: 2, move: 2 })).ok, true);
  await recorded(r2.id);
  assert.equal(await get(`history/${anon.uid}`), null, 'no history for a guest without an account');
  assert.deepEqual((await host.read(`history/${host.uid}/${r2.id}`)).opponent, { name: 'Ghost' }, 'the opponent nameless (no uid: the database keeps no nulls)');
  assert.equal((await get(`users/${host.uid}`)).friend.wins, 2);
  assert.equal(await get(`oppStats/${host.uid}/${anon.uid}`), null, "a guest is nobody's Top opponent");
});
test('friend rooms: Super Chaos in a room is the server\'s too (a move a request at a time, the round settled once both are in); a rematch starts when both ask, once; leaving marks the room left: no rematch', async () => {
  await put('releases/superchaos', true);
  const host = await player('ScHost'), guest = await player('ScGuest'), stranger = await player('ScStranger');
  const { code, id } = await friendRoom(host, guest, { chaos: true, games: only('hilo', 'wordle') });
  const pub = await get(`games/${id}/pub`);
  assert.deepEqual([pub.chaos, pub.mode, pub.room], [true, 'friend', code]);
  await scRig(id, [{ type: 'hilo', target: 20, lo: 1, hi: 30, guesses: [] }, { type: 'hilo', target: 7, lo: 1, hi: 30, guesses: [] }]);
  const mx = await host.call('scMove', { game: id, square: 0, move: 20 });
  assert.equal(mx.ok, true, JSON.stringify(mx)); assert.equal(mx.me && mx.me.win, true);
  assert.deepEqual((await scState(id)).sc.moves, { X: true, O: false }, 'the other side sees only that X is in');
  assert.deepEqual(await stranger.call('scMove', { game: id, square: 1, move: 7 }), { ok: false, reason: 'not-player' });
  const mo = await guest.call('scMove', { game: id, square: 1, move: 7 });
  assert.equal(mo.ok, true, JSON.stringify(mo)); assert.equal(mo.resolved, true, 'both in: the round settles');
  const st = await scState(id);
  assert.equal(st.sc.recap.round, 1); assert.deepEqual((st.sc.recap.claims || []).map(c => c.square + c.by).sort(), ['0X', '1O']);
  // the match ends (the guest gives up): a loss on their friends record
  assert.equal((await guest.call('resign', { game: id })).ok, true); await recorded(id);
  assert.deepEqual([(await get(`history/${guest.uid}/${id}`)).result, (await get(`history/${host.uid}/${id}`)).how], ['loss', 'resign']);
  // the rematch: both flags on the room, then either phone asks the server, which makes one match (the other ask finds it)
  assert.deepEqual(await host.call('startRoom', { code }), { ok: false, reason: 'rematch' }, 'not before both want it');
  await host.write(`rooms/${code}/rematch/X`, D.serverTimestamp());
  await denied(host.write(`rooms/${code}/rematch/O`, D.serverTimestamp()), "the other's flag");
  await denied(guest.write(`rooms/${code}/rematch/O`, 12345), 'a flag that is not the moment');
  await guest.write(`rooms/${code}/rematch/O`, D.serverTimestamp());
  const [r1, r2] = await Promise.all([host.call('startRoom', { code }), guest.call('startRoom', { code })]);
  const started = [r1, r2].filter(r => r.ok && r.started);
  assert.equal(started.length, 1, `one match made (${JSON.stringify([r1, r2])})`);
  const room2 = await host.read(`rooms/${code}`);
  assert.equal(room2.game, started[0].game); assert.notEqual(room2.game, id); assert.equal(room2.rematch, undefined, 'the flags cleared');
  assert.equal((await get(`games/${room2.game}/pub`)).chaos, true, 'the same settings again');
  // leaving the new match through the menu: a loss, and the room marked left: no rematch after it
  assert.equal((await guest.call('resign', { game: room2.game })).ok, true); await recorded(room2.game);
  await denied(stranger.write(`rooms/${code}/left`, { side: 'O', name: 'x', at: D.serverTimestamp() }), 'a stranger marking the room left');
  await denied(guest.write(`rooms/${code}/left`, { side: 'X', name: 'x', at: D.serverTimestamp() }), 'leaving for the other side');
  await guest.write(`rooms/${code}/left`, { side: 'O', name: 'ScGuest', at: D.serverTimestamp() });
  await host.write(`rooms/${code}/rematch/X`, D.serverTimestamp()); await guest.write(`rooms/${code}/rematch/O`, D.serverTimestamp());
  assert.deepEqual(await host.call('startRoom', { code }), { ok: false, reason: 'left' }, 'no rematch once someone left');
});
test('friend rooms: the host\'s Random draws the sides each match; with both phones gone the server misses the turns, two in a row forfeit the match and close the room (no rematch)', async () => {
  const host = await player('RndHost'), guest = await player('RndGuest');
  await runScript('make-admin.js', 'RndHost', 'grant'); await host.auth.currentUser.getIdToken(true);   // (30 s a turn is the admin's alone now: players have the match clock)
  const code = await openRoom(host, { games: only('hilo'), timer: 30, hostPick: 'random' });
  await host.write(`presence/${code}/X`, { online: true, away: false, at: D.serverTimestamp() });   // (the host is there: a live code starts only then)
  const j = await guest.call('joinRoom', { code, name: 'RndGuest' });   // (a room not held for a test starts as the friend joins: December 2026)
  assert.deepEqual([j.ok, j.status], [true, 'playing'], JSON.stringify(j));
  const room = await host.read(`rooms/${code}`), pub = await get(`games/${room.game}/pub`);
  assert.equal(room.game, j.game);
  assert.equal(room.setup.hostPick, 'random', 'X and O drawn at random: no side kept for the host');
  const hostSide = pub.players.X.uid === host.uid ? 'X' : 'O';
  assert.deepEqual([pub.players[hostSide].uid, pub.players[E.other(hostSide)].uid], [host.uid, guest.uid]);
  assert.deepEqual([room.players[hostSide].uid, room.setup.hostSide], [host.uid, hostSide], "the room's seats follow the draw");
  assert.equal(JSON.parse(pub.state).timer.limit, 30, "the live clock (in the emulator, the suite's config/timer)");
  let st = null;
  for (let k = 0; k < 6 && !(st && st.winner); k++) {                 // both phones closed: each turn runs out on the server alone
    const was = await gameState(room.game), missed = v => v.timer.timeouts.X + v.timer.timeouts.O;
    await rewrite(room.game, f => { f.timer.deadline = Date.now() - 1000; f.timer.startBy = null; f.timer.for = f.turn; });
    await sweep();
    st = await until(async () => { const v = await gameState(room.game); return missed(v) > missed(was) || v.winner ? v : null; }, 10000, 'the server missed the turn');
  }
  assert.equal(st.winReason, 'timeout'); assert.ok(st.winner === 'X' || st.winner === 'O');
  await recorded(room.game);
  await until(async () => (await get(`rooms/${code}/status`)) === 'over', 10000, 'the room closed');
  assert.equal((await get(`history/${host.uid}/${room.game}`)).how, 'timeout');
  await host.write(`rooms/${code}/rematch/${hostSide}`, D.serverTimestamp()); await guest.write(`rooms/${code}/rematch/${E.other(hostSide)}`, D.serverTimestamp());
  assert.deepEqual(await host.call('startRoom', { code }), { ok: false, reason: 'over' }, 'a forfeit closes the room: no rematch');
  // a room a day old goes with the sweep (its presence and reactions too)
  await patch(`rooms/${code}`, { created: Date.now() - 25 * 3600000 });
  await put(`presence/${code}/X`, { online: false, at: 1 });
  await sweep();
  assert.equal(await get(`rooms/${code}`), null, 'the old room deleted'); assert.equal(await get(`presence/${code}`), null);
});

/* ===================================== game stats ===================================== */
const S = require('../../functions/statsRules.js');
const { execFile } = require('node:child_process');
const path = require('node:path');
// How much each of these counters moved while `fn` ran (the counters are shared by every test).
/* ===================== clients: versions and platforms (src/core/client.js) ===================== */
test('clients: cross-play deals only the games on for both players\' platforms; below its platform\'s minimum a client is refused a new match ("Please update")', async () => {
  await put('releases/platform/ios/c4', false);                  // Four in a Row: on for the web, off for iOS
  try {
    const host = await player('ClientHost'), web = await player('ClientWeb'), ios = await player('ClientIos', { client: { v: E.CLIENT_VERSION, p: 'ios' } });
    const both = await friendRoom(host, web, { games: only('hilo', 'c4'), timer: 30, hostPick: 'X' });
    assert.ok((await gameState(both.id)).games.includes('c4'), 'web and web: Four in a Row is dealt');
    await host.call('resign', { game: both.id }); await recorded(both.id);
    const code = await openRoom(host, { games: only('hilo', 'c4'), timer: 30, hostPick: 'X' });
    assert.equal((await ios.call('joinRoom', { code, name: 'ClientIos' })).ok, true);
    assert.equal((await get(`rooms/${code}/players/O/client`)).p, 'ios', 'the seat keeps its client');
    const st = await host.call('startRoom', { code });
    const g = await gameState(st.game);
    assert.ok(!g.games.includes('c4') && g.games.includes('hilo'), 'with an iOS player: no Four in a Row, ' + g.games.join(' '));
    assert.ok(g.squares.every(q => q.mini.type !== 'c4'));
    await host.call('resign', { game: st.game }); await recorded(st.game);
    const a = await player('ClientFmWeb'), b = await player('ClientFmIos', { client: { v: E.CLIENT_VERSION, p: 'ios' } });
    const fm = await pairUp(a, b);
    assert.ok(!(await gameState(fm.id)).games.includes('c4'), 'Find Match with an iOS player: none either');
    await a.call('resign', { game: fm.id }); await recorded(fm.id);
    await put('config/clients', { ios: '99.0.0' });
    await assert.rejects(ios.call('findMatch', {}), e => /update/i.test(String(e.message)) && e.details && e.details.update === true, 'too old: refused, { update: true }');
    await assert.rejects(ios.call('openRoom', { name: 'x', side: 'X', setup: {} }), e => e.details && e.details.update === true);
    assert.equal((await host.call('openRoom', { name: 'h', side: 'X', setup: {} })).ok, true, 'the web\'s minimum is not the app\'s');
  } finally { await put('releases/platform/ios/c4', null); await put('config/clients', null); }
});
test('clients: below the minimum for playing people (config/online) a client starts nothing against a person, and what is under way plays on', async () => {
  const old = { v: '1.44.0', p: 'ios' }, a = await player('OnlineOld', { client: old }), b = await player('OnlineNew');
  const refused = e => !!(e.details && e.details.update === true && e.details.online === true);
  const going = await friendRoom(b, a, { games: only('hilo', 'ttt'), timer: 30, hostPick: 'X' });
  try {
    await put('config/online', { ios: '1.46.0' });
    for (const [name, data] of [['findMatch', {}], ['openRoom', { name: 'x', side: 'X', setup: {} }], ['dailySeek', {}], ['challengeSend', { uid: b.uid, kind: 'daily' }]]) await assert.rejects(a.call(name, data), refused, name);
    const code = await openRoom(b, { games: only('hilo', 'ttt'), timer: 30, hostPick: 'X' });
    await assert.rejects(a.call('joinRoom', { code, name: 'OnlineOld' }), refused, 'a code');
    assert.ok(!((await get(`rooms/${code}/players/O`)) || {}).uid, 'never seated');
    assert.ok(await a.call('resign', { game: going.id }), 'the match under way is still theirs'); await recorded(going.id);
  } finally { await put('config/online', null); }
});
test('clients: a seat keeps its latest report (a client older than it was): the start deals for what the client is now, and an older client can tell which games of a match it lacks', async () => {
  const hostOpts = { client: { v: '0.9.0', p: 'web' } };         // a host running a client older than every game's minVersion (none is below 1.0.0)
  const host = await player('StaleHost', hostOpts), friend = await player('StaleFriend');
  const code = await openRoom(host, { games: only('hilo', 'c4'), timer: 30, hostPick: 'X' });
  assert.equal((await friend.call('joinRoom', { code, name: 'StaleFriend' })).ok, true);
  assert.equal((await get(`rooms/${code}/players/X/client`)).v, '0.9.0', 'the host\'s seat holds the client it opened with');
  assert.deepEqual(await host.call('startRoom', { code }), { ok: false, reason: 'games' }, 'no game both clients have: no match (never one with a game a player lacks)');
  hostOpts.client = { v: E.CLIENT_VERSION, p: 'web' };           // the host updated (or the older page was a cache's): the start reports the client it is now
  const st = await host.call('startRoom', { code });
  assert.equal(st.ok, true, 'started');
  assert.equal((await get(`rooms/${code}/players/X/client`)).v, E.CLIENT_VERSION, 'the seat takes the latest report');
  const g = await gameState(st.game);
  assert.ok(g.games.length && g.games.every(t => ['hilo', 'c4'].includes(t)), g.games.join(' '));
  assert.deepEqual(E.lackedTypes({ v: E.CLIENT_VERSION, p: 'web' }, g), [], 'this client lacks nothing of it');
  const lacked = E.lackedTypes({ v: '0.9.0', p: 'web' }, g);     // the same player back on the older client: every game of the match (the page shows the stale screen, never the board)
  assert.ok(g.games.every(t => lacked.includes(t)) && g.squares.every(q => lacked.includes(q.mini.type)), lacked.join(' '));
  await host.call('resign', { game: st.game }); await recorded(st.game);
  assert.equal((await get(`games/${st.game}/pub/status`)), 'over', 'leaving from the stale screen resigns by the usual path: the loss recorded');
});
// The match rows (mfacts/{day}/{id}: functions/statsRules.js factStart, factEnd; the admin's numbers are counted from them):
// every row by its id, the rows a step added or changed, a row's squares.
async function factsNow() { return Object.assign({}, ...Object.values((await get('mfacts')) || {})); }
async function newFacts(fn) {
  const a = await factsNow(); await fn(); const b = await factsNow();
  return Object.fromEntries(Object.entries(b).filter(([k, v]) => JSON.stringify(a[k]) !== JSON.stringify(v)));
}
const sqOf = r => JSON.parse((r && r.sq) || '[]');
const day = () => S.periodKeys(Date.now());

test('stats: a phone reports its local matches; each is one row, written once; bad reports are refused', async () => {
  const guest = await player(null, { anonymous: true });
  const id = 'loc' + Date.now(), dev = 'dtest' + Date.now();
  const squares = [{ t: 'ttt', end: 'won', w: 'X', X: 3, O: 2, v: 2, f: 'O', ms: 12000 }, { t: 'ttt', end: 'draw', w: null, X: 4, O: 4 }, { t: 'coins', end: 'open', w: null, X: 2, O: 0 }];
  const rows = await newFacts(async () => {
    assert.deepEqual(await guest.call('track', { ev: 'start', mode: 'cpu', id, dev, side: 'O', setup: { av: ['ttt', 'coins', 'c4'], ex: ['c4'], b: Array(9).fill('ttt'), lv: 'hard', f1: 'X', rp: 'l_before1' } }), { ok: true });
    const first = (await factsNow())['l_' + id];
    assert.deepEqual([first.m, first.tm, first.t1], ['cpu', 'none', undefined], 'the row from its start: no result yet');
    assert.deepEqual(JSON.parse(first.su), { av: ['ttt', 'coins', 'c4'], ex: ['c4'], b: Array(9).fill('ttt'), lv: 'hard', f1: 'X', rp: 'l_before1', by: 'local' }, 'its setup (December 2026)');
    assert.deepEqual(await guest.call('track', { ev: 'start', mode: 'cpu', id, dev, side: 'O' }), { ok: true, seen: true }, 'a repeated start changes nothing');
    assert.deepEqual(await guest.call('track', { ev: 'end', mode: 'cpu', id, dev, side: 'O', winner: 'X', reason: 'line', squares }), { ok: true });
    assert.deepEqual(await guest.call('track', { ev: 'end', mode: 'cpu', id, dev, side: 'O', winner: 'X', reason: 'line', squares }), { ok: true, seen: true }, 'nor a repeated end');
  });
  assert.deepEqual(Object.keys(rows), ['l_' + id], 'one row');
  const r = rows['l_' + id];
  assert.deepEqual([r.m, r.end, r.w, r.n, r.own], ['cpu', 'line', 'X', 15, undefined]); assert.ok(r.t1 >= r.t0 && r.ms >= 0);
  assert.deepEqual(r.who, [{ s: 'O', h: S.devHash(dev), pl: 'web', cv: E.CLIENT_VERSION }], 'whose phone (its hash), its side against the computer, its client; a guest: no account');
  assert.deepEqual(sqOf(r), [{ t: 'ttt', v: 2, end: 'won', w: 'X', X: 3, O: 2, f: 'O', ms: 12000 }, { t: 'ttt', end: 'draw', X: 4, O: 4 }, { t: 'coins', end: 'open', X: 2 }], 'every square: its game, version, result, moves, first mover, time');
  assert.equal((await get(`mfacts/${day().d}/l_${id}`)).t0, r.t0, 'filed under its New York day');
  const late = 'late' + Date.now();                                 // an end whose start never arrived: the row is made then
  const made = await newFacts(() => guest.call('track', { ev: 'end', mode: 'local', id: late, dev, ms: 60000, winner: 'O', reason: 'line', squares: [] }));
  assert.deepEqual([made['l_' + late].m, made['l_' + late].w, made['l_' + late].who[0].s], ['local', 'O', undefined]);
  // no login, no report: a phone signs in (anonymously at least) before it reports anything
  const plain = async data => { const r = await fetch(`${FN}/track`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data }) }); return { status: r.status, body: await r.json() }; };
  // refused: no login, online modes (the server writes those rows itself), a broken match, nonsense
  const none = await newFacts(async () => {
    const r = await plain({ ev: 'start', mode: 'local', id: 'nologin' + Date.now(), dev: 'dplain' + Date.now() });
    assert.equal(r.status, 401); assert.equal(r.body.error.status, 'UNAUTHENTICATED');
    for (const bad of [{ ev: 'end', mode: 'ranked', id: 'r' + Date.now(), squares: [] }, { ev: 'end', mode: 'local', id: 'b' + Date.now(), squares: [{ t: 'chess', end: 'won', w: 'X', X: 1, O: 1 }] },
      { ev: 'end', mode: 'local', id: 'c' + Date.now(), squares: [{ t: 'ttt', end: 'won', X: 1, O: 1 }] }, { ev: 'start', mode: 'local', id: 'x/y' }, { ev: 'boom', mode: 'local', id: 'z' + Date.now() }, {}]) {
      await assert.rejects(guest.call('track', bad), e => /invalid-argument/.test(String(e.code)), JSON.stringify(bad));
    }
  });
  assert.deepEqual(none, {}, 'no row for any of them');
});

test('stats: a login is an event on the device, accounts only; no counter anywhere', async () => {
  const p = await player('Newbie'), dev = 'dlogin' + Date.now();   // claims a username: a new account
  assert.deepEqual(await p.call('track', { ev: 'login', dev }), { ok: true });
  assert.ok(Object.values((await get(`devlog/${S.devHash(dev)}`)) || {}).some(e => e.ev === 'login'), 'with the device\'s events');
  assert.ok((await get(`users/${p.uid}/joined`)) > 0, 'a new account is its own row: users/{uid}/joined');
  const anon = await player(null, { anonymous: true });
  assert.deepEqual(await anon.call('track', { ev: 'login', dev: 'danon' + Date.now() }), { ok: false }, 'a guest session is not a login');
  assert.equal(await get('stats'), null, 'the server keeps no counters (December 2026): every number is counted from rows');
  assert.equal(await get('statsOwn'), null);
});

test('stats: a Find Match game is one row, written by the server: its players when paired, its result and squares when it ends', async () => {
  let g, a, b;
  const rows = await newFacts(async () => {
    a = await player('StatA'); b = await player('StatB');
    g = await pairUp(a, b);
    const r0 = (await factsNow())[g.id];
    assert.deepEqual([r0.m, r0.t1, r0.who.length], ['match', undefined, 2], 'the row from the pairing');
    await nearWin(g.id, 'X');
    assert.equal((await g.X.call('move', { game: g.id, square: 2, move: 2 })).ok, true);
    await recorded(g.id);
  });
  const r = rows[g.id];
  assert.deepEqual([r.m, r.end, r.w, r.own], ['match', 'line', 'X', undefined]); assert.ok(r.ms >= 0 && r.t1 >= r.t0);
  assert.deepEqual(r.who.map(w => [w.s, w.u, w.pl, w.cv]).sort(), [['O', g.O.uid, 'web', E.CLIENT_VERSION], ['X', g.X.uid, 'web', E.CLIENT_VERSION]], 'both players: side, account, client');
  const su = JSON.parse(r.su);                                        // (the match data, December 2026: its setup, statsRules.js factSetup)
  assert.equal(su.b.length, 9, 'the nine games dealt, by square'); assert.ok(su.av.length >= 1 && su.b.every(t => su.av.includes(t)), 'what it could have had');
  assert.equal(su.f1, 'X', 'who moved first'); assert.equal(su.ex, undefined, 'Find Match leaves nothing out');
  const won = sqOf(r).find(e => e.end === 'won');
  assert.ok(won && won.i === 2 && Number.isInteger(won.k), 'the winning play: its square and pick number, from the server\'s own state');
  assert.match(r.tm, /^(t\d+|m\d+\+\d+|off)$/, 'its timer');
  assert.ok(sqOf(r).some(e => e.t === 'ttt' && e.end === 'won' && e.w === 'X'), 'the squares claimed in it');
  let h;
  const res = await newFacts(async () => {
    h = await pairUp(await player('StatC'), await player('StatD'), 'casual', 30);
    assert.equal((await h.X.call('resign', { game: h.id })).ok, true);
    await recorded(h.id);
  });
  assert.deepEqual([res[h.id].end, res[h.id].w], ['resign', 'O'], 'a resignation: the row says so (abandoned, in the admin\'s numbers)');
  const finds = Object.values((await get(`finds/${day().d}`)) || {});
  assert.ok(finds.filter(f => f.k === 'people' && [a.uid, b.uid].includes(f.u)).length === 2, 'a search row each: paired with a person, with the wait');
});

test('stats: a friend-room match is one row, start and end once each', async () => {
  const host = await player('StatHost'), guest = await player(null, { anonymous: true }); guest.name = 'G';
  let id;
  const rows = await newFacts(async () => {
    ({ id } = await friendRoom(host, guest, { games: only('hilo'), timer: 0 }));
    const sec = JSON.parse(await get(`games/${id}/sec`));
    for (const i of [0, 1, 2]) {                                     // O claims three squares in a row by guessing each number (the turn handed to O each time)
      await rewrite(id, f => { f.turn = 'O'; f.lock = null; });
      const r = await guest.call('move', { game: id, square: i, move: sec[i].target });
      assert.equal(r.ok, true, JSON.stringify(r));
    }
    await recorded(id);
    assert.equal((await gameState(id)).winner, 'O');
  });
  assert.deepEqual(Object.keys(rows), [id]);
  const r = rows[id];
  assert.deepEqual([r.m, r.end, r.w, r.tm], ['friend', 'line', 'O', 'off']); assert.match(r.rm, /^[A-Z0-9]{4,8}$/, 'its room');
  assert.equal(sqOf(r).filter(e => e.t === 'hilo' && e.end === 'won' && e.w === 'O').length, 3);
  assert.ok(r.who.some(w => w.u === host.uid) && r.who.some(w => w.u === guest.uid), 'the guest too, by their anonymous id');
});

test('stats: only the admin can read the rows, nobody can write them; make-admin.js gives and takes back the flag', async () => {
  const boss = await player('BossLady'), other = await player('Plain');
  for (const node of ['mfacts', 'finds', 'devlog', 'devices']) await denied(other.read(node), 'a player reading ' + node);
  await denied(boss.read('mfacts'), 'reading the rows before the flag');
  await denied(other.write(`mfacts/${day().d}/fake`, { t0: 1 }), 'a player writing a row');
  const anon = await player(null, { anonymous: true });
  await denied(anon.read('mfacts'), 'a guest reading the rows');
  const statsReq = await fetch(`http://${DB_HOST}/mfacts.json?ns=${NS}`);
  assert.equal(statsReq.status, 401, 'no reading without a login at all');
  const script = (...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'make-admin.js'), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  assert.match(await script('BossLady', 'grant'), /BossLady is now the admin/);
  await boss.auth.currentUser.getIdToken(true);                      // the flag comes with a fresh token
  const s = await boss.read('mfacts');
  assert.ok(s && Object.keys(s).length, 'the admin reads the rows');
  assert.ok(await boss.read('finds')); 
  await denied(boss.write(`mfacts/${day().d}/fake`, { t0: 1 }), 'even the admin cannot write them');
  await denied(other.read('mfacts'), 'still not the others');
  await assert.rejects(script('NoSuchPlayer', 'grant'), /No player has the username/);
  assert.match(await script('BossLady', 'revoke'), /no longer an admin/);
  await boss.auth.currentUser.getIdToken(true);
  await denied(boss.read('mfacts'), 'reading the rows once the flag is gone');
});

test('stats: the sweep forgets which matches it has seen after three days (their rows stay), and drops rows past 90 days', async () => {
  await put('statsSeen/match/l_oldone', { t0: Date.now() - 4 * 86400000, s: 1 });
  await put('statsSeen/match/l_newone', { t0: Date.now() - 3600000, s: 1 });
  const before = await factsNow(), old = S.periodKeys(Date.now() - 91 * 86400000).d, kept = S.periodKeys(Date.now() - 89 * 86400000).d;
  await put(`mfacts/${old}/ancient`, { t0: Date.now() - 91 * 86400000, m: 'cpu' }); await put(`finds/${old}/ancient`, { t: Date.now() - 91 * 86400000, k: 'bot' });
  await put(`mfacts/${kept}/keptone`, { t0: Date.now() - 89 * 86400000, m: 'cpu' });
  await sweep();
  assert.equal(await get('statsSeen/match/l_oldone'), null, 'a match from four days ago is forgotten');
  assert.ok(await get('statsSeen/match/l_newone'), 'an hour-old one is kept');
  assert.equal(await get(`mfacts/${old}`), null, 'a day of rows past 90 days goes'); assert.equal(await get(`finds/${old}`), null);
  assert.ok(await get(`mfacts/${kept}/keptone`), '89 days old: kept');
  await put(`mfacts/${kept}`, null);
  assert.deepEqual(await factsNow(), before, 'the other rows are untouched');
});

/* ===================================== local matches ===================================== */
// A local match as a phone reports it: player 1 on `side`; won on the board (X has the top row) or left.
function localReport(id, side, how) {
  const st = E.newMatch(E.makeRng('loc' + id), { games: ['ttt', 'bs', 'pig'] });
  if (how === 'resign') { E.resignLocal(st, side); st.squares[4].owner = side === 'X' ? 'O' : 'X'; }
  else { [0, 1, 2].forEach(i => { st.squares[i].owner = 'X'; }); st.squares[4].owner = 'O'; st.winner = 'X'; st.winLine = [0, 1, 2]; st.winReason = 'line'; }
  return { id, side, opponent: { name: 'Computer', cpu: true }, final: { squares: st.squares, winner: st.winner, winLine: st.winLine, winReason: st.winReason, resigned: st.resigned || null, counts: null, moves: 7, games: st.games, names: { X: side === 'X' ? 'LocalLou' : 'Computer', O: side === 'O' ? 'LocalLou' : 'Computer' } } };
}
test('a guest\'s matches carried over to the account made on the device: each recorded once, with when it ended', async () => {
  const p = await player('NewbieNat');
  const at = Date.now() - 3 * 86400000, a = Object.assign(localReport('carry0001', 'X', 'line'), { at, carried: true }), b = Object.assign(localReport('carry0002', 'O', 'resign'), { at: at + 1000, carried: true });
  assert.deepEqual(await p.call('recordLocal', a), { ok: true, result: 'win' });
  assert.deepEqual(await p.call('recordLocal', b), { ok: true, result: 'loss' });
  assert.deepEqual(await p.call('recordLocal', a), { ok: true, seen: true }, 'sent again (a retry): once');
  const ls = await get(`localStats/${p.uid}`), h = await get(`localHistory/${p.uid}`);
  assert.deepEqual([ls.wins, ls.losses, ls.games], [1, 1, 2]);
  assert.equal(h.l_carry0001.date, at, 'its own date'); assert.equal(h.l_carry0001.carried, true); assert.equal(h.l_carry0001.opponent.cpu, true);
  const future = Object.assign(localReport('carry0003', 'X', 'line'), { at: Date.now() + 86400000 * 30, carried: true });
  await p.call('recordLocal', future);
  assert.ok((await get(`localHistory/${p.uid}/l_carry0003`)).date <= Date.now(), 'a date in the future is taken as now');
});
test('local matches: a logged-in player\'s are recorded once, privately (record, mini-games, history); bad reports refused', async () => {
  const p = await player('LocalLou'), q = await player('Snoopy');
  const won = localReport('locwin01', 'X', 'line');
  assert.deepEqual(await p.call('recordLocal', won), { ok: true, result: 'win' });
  assert.deepEqual(await p.call('recordLocal', won), { ok: true, seen: true }, 'the same match counts once');
  const lost = localReport('locres01', 'O', 'resign');                 // left through the menu, as O: a loss
  assert.deepEqual(await p.call('recordLocal', lost), { ok: true, result: 'loss' });
  const ls = await get(`localStats/${p.uid}`);
  assert.deepEqual([ls.wins, ls.losses, ls.draws || 0, ls.games], [1, 1, 0, 2]);
  assert.deepEqual(ls.sides, { X: { wins: 1, games: 1 }, O: { losses: 1, games: 1 } }, 'won as X, left as O');
  assert.equal(ls.minis[won.final.squares[0].mini.type].won >= 1, true, 'squares won, by mini-game');
  const h = await get(`localHistory/${p.uid}`);
  assert.deepEqual(Object.keys(h).sort(), ['l_locres01', 'l_locwin01']);
  assert.equal(h.l_locwin01.mode, 'local'); assert.equal(h.l_locwin01.opponent.cpu, true); assert.equal(h.l_locwin01.how, 'line');
  assert.equal(h.l_locres01.result, 'loss'); assert.equal(h.l_locres01.how, 'resign');
  assert.ok(JSON.parse(h.l_locwin01.final).squares.length === 9, 'the final board, for the review');
  const u = await get(`users/${p.uid}`);
  assert.deepEqual([u.wins, u.losses, u.games], [0, 0, 0], 'the online record is untouched'); assert.equal(u.minis, undefined);
  // private: only the player reads them; nobody writes them
  assert.ok(await p.read(`localStats/${p.uid}`)); assert.ok(await p.read(`localHistory/${p.uid}`));
  await denied(q.read(`localStats/${p.uid}`), 'someone else\'s local record');
  await denied(q.read(`localHistory/${p.uid}`), 'someone else\'s local history');
  await denied(p.write(`localStats/${p.uid}/wins`, 99), 'writing your own local record');
  await denied(p.write(`localHistory/${p.uid}/x`, { result: 'win' }), 'writing your own local history');
  // reports that do not hold together
  const fake = localReport('locfake1', 'X', 'line'); fake.final.squares[2].owner = null;       // no line on the board
  const notMine = localReport('locfake2', 'X', 'resign'); notMine.final.resigned = 'O'; notMine.final.winner = 'X';   // "the other side left"
  const odd = localReport('locfake3', 'X', 'line'); odd.final.squares[5].mini.type = 'chess';
  for (const bad of [fake, notMine, odd, { id: 'x', side: 'X' }, Object.assign(localReport('locfake4', 'Q', 'line'))]) {
    await assert.rejects(p.call('recordLocal', bad), /Not a match/, JSON.stringify(bad).slice(0, 50));
  }
  const anon = await player(null, { anonymous: true });
  await assert.rejects(anon.call('recordLocal', localReport('locanon1', 'X', 'line')), /Log in first/);
  assert.equal((await get(`localStats/${p.uid}`)).games, 2, 'nothing more counted');
});

test('a draw: once neither player can still make a line, a Find Match game ends there, a draw on both records; local draws are recorded too', async () => {
  const a = await player('Dana_D'), b = await player('Drew_D');
  const g = await pairUp(a, b);
  await rewrite(g.id, full => {                                   // O O X / X O O / O X [X X _]: O could still win at 8, X takes it
    tttBoard(full);
    ['O', 'O', 'X', 'X', 'O', 'O', 'O', 'X'].forEach((o, i) => { full.squares[i].owner = o; });
    full.squares[8].mini.cells = ['X', 'X', null, 'O', 'O', null, null, null, null];
    full.turn = 'X'; full.lock = null; full.timer.deadline = Date.now() + 600000;
  });
  assert.equal((await g.X.call('move', { game: g.id, square: 8, move: 2 })).ok, true);
  await recorded(g.id);
  const pub = await get(`games/${g.id}/pub`), st = JSON.parse(pub.state);
  assert.deepEqual([st.winner, st.winReason, pub.status], ['draw', 'blocked', 'over']);
  assert.equal(pub.result.winner, undefined, 'no winner (the database keeps no nulls)'); assert.equal(pub.result.how, 'draw');
  for (const p of [g.X, g.O]) {
    const h = await get(`history/${p.uid}/${g.id}`), u = await get(`users/${p.uid}`);
    assert.deepEqual([h.result, h.how], ['draw', 'draw']);
    assert.deepEqual([u.wins, u.losses, u.draws, u.games], [0, 0, 1, 1], 'a draw on the record');
    assert.deepEqual(u.sides, { [p === g.X ? 'X' : 'O']: { draws: 1, games: 1 } }, 'and on the side played');
  }
  assert.deepEqual(await g.O.call('move', { game: g.id, square: 8, move: 0 }), { ok: false, reason: 'over' });
  // a local match that ended the same way, and one from before the rule (most squares)
  const lp = await player('LocalDee');
  const sq = owners => owners.map(o => ({ owner: o, mini: E.newMini('ttt', E.makeRng('d')) }));
  const report = (id, owners, winner, reason) => ({ id, side: 'X', opponent: { name: 'Computer', cpu: true },
    final: { squares: sq(owners), winner, winLine: null, winReason: reason, resigned: null, counts: null, moves: 20, games: ['ttt'], names: { X: 'LocalDee', O: 'Computer' } } });
  assert.deepEqual(await lp.call('recordLocal', report('locdraw1', [null, 'X', 'O', 'O', 'X', 'X', 'X', 'O', 'O'], 'draw', 'blocked')), { ok: true, result: 'draw' });
  assert.deepEqual(await lp.call('recordLocal', report('locmaj01', ['O', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'], 'O', 'majority')), { ok: true, result: 'loss' }, 'an old "most squares" result still counts');
  await assert.rejects(lp.call('recordLocal', report('locdraw2', [null, 'X', 'X', 'O', 'O', null, null, null, null], 'draw', 'blocked')), /Not a match/, 'a draw while a line is still open: refused');
  const ls = await get(`localStats/${lp.uid}`);
  assert.deepEqual([ls.wins || 0, ls.losses, ls.draws, ls.games], [0, 1, 1, 2]);
  assert.deepEqual(ls.sides, { X: { losses: 1, draws: 1, games: 2 } });
  assert.equal((await get(`localHistory/${lp.uid}/l_locdraw1`)).how, 'draw');
});

test('usernames already taken are checked against the word list once: the ones that fail are listed for the admin, none changed', async () => {
  const boss = await player('ReviewBoss'), other = await player('Bystander');
  await put('users/legacy1', { username: 'Sh1tHead', joined: 1 });
  await put('users/legacy2', { username: 'Grape_Fan', joined: 1 });
  await put('meta/nameCheck', null);
  const run = (file, ...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', file), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  const out = await run('check-usernames.js');
  assert.match(out, /Checked \d+ usernames: 1 would be refused today/);
  assert.ok(!/Sh1tHead/i.test(out), 'the log names nobody');
  const f = await get('review/flaggedNames');
  assert.deepEqual(Object.keys(f.names), ['legacy1']); assert.equal(f.names.legacy1.username, 'Sh1tHead'); assert.equal(f.names.legacy1.word, 'shit');
  assert.equal((await get('users/legacy1')).username, 'Sh1tHead', 'not changed');
  assert.match(await run('check-usernames.js'), /already/, 'once per version of the rules');
  await denied(other.read('review/flaggedNames'), 'a player reading the list');
  assert.match(await run('make-admin.js', 'ReviewBoss', 'grant'), /now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  assert.ok((await boss.read('review/flaggedNames')).names.legacy1, 'the admin reads it');
  await run('make-admin.js', 'ReviewBoss', 'revoke');
  await put('users/legacy1', null); await put('users/legacy2', null);
});

test('back-fill: records and per-mini-game stats recounted from game history, once', async () => {
  const p = await player('Backfill');
  const sq = (type, owner) => ({ owner, mini: { type } });
  const final = sqs => JSON.stringify({ squares: sqs, winner: null });
  await put(`users/${p.uid}`, { username: 'Backfill', rating: 1300, wins: 2, losses: 0, draws: 0, games: 2, joined: 1 });   // ranked games only, as before
  await put(`history/${p.uid}`, {
    a: { mode: 'ranked', side: 'X', result: 'win', how: 'line', date: 1, final: final([sq('ttt', 'X'), sq('ttt', 'X'), sq('pig', 'O')]) },
    b: { mode: 'casual', side: 'O', result: 'loss', how: 'line', date: 2, final: final([sq('ttt', 'X'), sq('bs', 'O')]) },
    c: { mode: 'casual', side: 'O', result: 'draw', how: 'draw', date: 3, final: final([]) },
    d: { mode: 'friend', side: 'X', result: 'win', how: 'line', date: 4, final: final([sq('hex', 'X')]) },
    e: { mode: 'ranked', side: 'X', result: 'win', how: 'resign', date: 5, final: final([]) },
  });
  await put('meta/backfill', null);
  const run = (...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'backfill-records.js'), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  assert.match(await run(), /Back-filled the records of \d+ players?/);
  const u = await get(`users/${p.uid}`);
  assert.deepEqual([u.wins, u.losses, u.draws, u.games], [2, 1, 1, 4], 'the main record: every Find Match game, ranked and casual');
  assert.deepEqual(u.friend, { wins: 1, losses: 0, draws: 0, games: 1 }, 'the friends record apart');
  assert.deepEqual(u.minis, { ttt: { won: 2, lost: 1 }, pig: { won: 0, lost: 1 }, bs: { won: 1, lost: 0 }, hex: { won: 1, lost: 0 } }, 'squares from all online games');
  assert.equal(u.rating, 1300, 'the rating is left as it was');
  await patch(`users/${p.uid}`, { wins: 7 });
  assert.match(await run(), /already/, 'it runs once');
  assert.equal((await get(`users/${p.uid}`)).wins, 7);
});

/* ===================================== bots and the empty-queue alert ===================================== */
const B = require('../../functions/bots.js');
const runScript = (file, ...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', file), ...args],
  { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
const botsOn = (o = {}) => put('admin/config/bots', Object.assign({ enabled: true, waitMin: 40, waitMax: 70, countInRecords: true }, o));
const clearQueue = () => Promise.all([put('queue/match', null), put('queue/chaos', null)]);
// A game rewritten as its owner through the engine (hidden values kept apart, as the server keeps them).
async function rewrite(id, fn) {
  const g = await get(`games/${id}`);
  const full = E.fullState({ state: JSON.parse(g.pub.state), secrets: JSON.parse(g.sec) });
  fn(full);
  const rec = E.matchRecord(full);
  await patch(`games/${id}`, { pub: Object.assign(g.pub, { state: JSON.stringify(rec.state) }), sec: JSON.stringify(rec.secrets), dl: rec.state.timer.deadline });
}
const tttBoard = full => { for (const sq of full.squares) { sq.owner = null; sq.mini = E.newMini('ttt', E.makeRng('t')); } };
// A lone searcher takes the search screen's offer: the computer (a bot, labelled), asked for.
async function soloUntilBot(p) {
  assert.equal((await p.call('findMatch', {})).status, 'searching');
  const r = await p.call('findMatch', { bot: true });
  assert.equal(r.status, 'matched', 'the computer, asked for');
  return r;
}

test('back-fill: games played as X and as O recounted from the history (Find Match, friends, local), once; bot matches as the admin chose', async () => {
  const p = await player('SideFill'), botUid = 'botSideFill';
  await put(`bots/${botUid}`, { key: 'test', username: 'BotSide', created: 1 });
  await put(`users/${botUid}`, { username: 'BotSide', joined: 1 });
  await put('admin/config/bots', { enabled: false, countInRecords: false });
  await patch(`users/${p.uid}`, { friend: { wins: 1, losses: 1, draws: 0, games: 2 } });
  const h = (mode, side, result, opp) => ({ mode, side, result, how: result === 'draw' ? 'draw' : 'line', date: 1, opponent: { uid: opp || null, name: 'Someone' }, final: '{"squares":[]}' });
  await put(`history/${p.uid}`, {
    a: Object.assign(h('ranked', 'X', 'win'), { date: Date.now() + 5000 }), b: h('casual', 'O', 'loss'), c: h('match', 'O', 'draw'),
    d: h('friend', 'X', 'win'), e: h('friend', 'O', 'loss'),
    f: h('match', 'X', 'win', botUid),                                  // against a bot: left out (the switch is off)
  });
  await put(`history/${botUid}`, { f: h('match', 'O', 'loss', p.uid) });
  await put(`localHistory/${p.uid}`, { l_1: h('local', 'X', 'win'), l_2: h('local', 'O', 'draw'), l_3: h('local', 'X', 'loss') });
  await put('meta/backfill/accounts1', null); await put(`lastSeen/${p.uid}`, null);
  assert.match(await runScript('backfill-accounts.js'), /Back-filled the games by side and last activity of \d+ players?/);
  const rec = (wins, losses, draws) => ({ wins, losses, draws, games: wins + losses + draws });
  const u = await get(`users/${p.uid}`);
  assert.deepEqual(u.sides, { X: rec(1, 0, 0), O: rec(0, 1, 1) }, 'Find Match: a win as X; a loss and a draw as O; not the bot match');
  assert.deepEqual(u.friend.sides, { X: rec(1, 0, 0), O: rec(0, 1, 0) }, 'friends apart');
  assert.deepEqual([u.friend.wins, u.friend.losses, u.friend.games], [1, 1, 2], 'the friends record itself untouched');
  assert.deepEqual((await get(`localStats/${p.uid}`)).sides, { X: rec(1, 1, 0), O: rec(0, 0, 1) }, 'local games: player 1\'s side');
  assert.deepEqual((await get(`users/${botUid}`)).sides, { X: rec(0, 0, 0), O: rec(0, 1, 0) }, 'the bot\'s own record counts every game');
  for (const s of ['X', 'O']) assert.equal(u.sides[s].games + u.friend.sides[s].games + (await get(`localStats/${p.uid}`)).sides[s].games, { X: 4, O: 4 }[s], `every counted game as ${s}`);
  const a = await get(`history/${p.uid}/a`);
  assert.equal(await get(`lastSeen/${p.uid}`), a.date, 'last active: the latest game in the history');
  assert.equal(await get(`lastSeen/${botUid}`), null, 'not for the bots');
  await patch(`users/${p.uid}/sides/X`, { wins: 9 });
  assert.match(await runScript('backfill-accounts.js'), /already/, 'it runs once');
  assert.equal((await get(`users/${p.uid}`)).sides.X.wins, 9);
  await put('admin/config', null); await put(`bots/${botUid}`, null); await put(`users/${botUid}`, null); await put(`history/${botUid}`, null);
  await put(`history/${p.uid}`, null); await put(`localHistory/${p.uid}`, null);
});

/* ===================================== playtest activity and accounts ===================================== */
test('health and growth: opens, errors, steps and events are rows on the device (its build, platform and client with them); new devices near and at the daily cap alert the admin, once each', async () => {
  await put('admin/config', null); await put('test/alertsSent', null); await put('alertOps', null);
  await put('admin/secrets', { resendKey: 're_test' });
  await put('admin/config/alerts', { enabled: false, sms: false, email: true, to: 'ops@example.com' });   // (the empty-queue alert off: operations alerts still come)
  const guest = await player(null, { anonymous: true }), d = S.periodKeys(Date.now()).d;
  const evs = async x => Object.values((await get(`devlog/${S.devHash(x)}`)) || {});
  const dev = 'h' + Date.now().toString(16) + 'bb22';
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'open', o: 'hopen001', v: 'b1.2', client: { v: E.CLIENT_VERSION, p: 'web' } }), { ok: true });
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'error', o: 'herr0001', msg: 'js: boom @main.js:1', v: 'b1.2' }), { ok: true });
  await guest.call('devlog', { dev, ev: 'error', o: 'herr0001', msg: 'js: boom @main.js:1', v: 'b1.2' });   // (sent again: counted once)
  const log = await evs(dev), open = log.find(e => e.ev === 'open'), errs = log.filter(e => e.ev === 'error');
  assert.equal(log.filter(e => e.ev === 'open').length, 1); assert.equal(errs.length, 1, 'an error sent twice is kept once');
  assert.deepEqual([open.b, open.p, open.cv], ['b1.2', 'web', E.CLIENT_VERSION], 'the open: its build, platform and client version');
  assert.deepEqual([errs[0].b, errs[0].msg], ['b1.2', 'js: boom @main.js:1'], 'the error: its build and its line');
  // growth: a new device with its source tag, the funnel's steps once each, a match started and finished, an invite
  const nd = dev + 'g1';
  await guest.call('devlog', { dev: nd, ev: 'open', o: 'gopen001', tag: 'reddit' });
  await guest.call('devlog', { dev: nd, ev: 'step', step: 'tap' }); await guest.call('devlog', { dev: nd, ev: 'step', step: 'tap' });
  await guest.call('devlog', { dev: nd, ev: 'start', mode: 'cpu', g: 'lgrow0001' }); await guest.call('devlog', { dev: nd, ev: 'finish', mode: 'cpu', g: 'lgrow0001' });
  await guest.call('devlog', { dev: nd, ev: 'act', act: 'invite', ch: 'copy', o: 'gact0001' });
  const rec = await get(`devices/${S.devHash(nd)}`), glog = await evs(nd);
  assert.equal(rec.tag, 'reddit', 'its source tag'); assert.ok(rec.first <= rec.last && S.periodKeys(rec.first).d === d, 'first seen today');
  assert.equal(glog.filter(e => e.ev === 'step' && e.step === 'tap').length, 1, 'the first tap once');
  assert.deepEqual(glog.filter(e => e.ev === 'act').map(e => [e.act, e.ch]), [['invite', 'copy']], 'an invite copied');
  assert.deepEqual(glog.filter(e => ['start', 'finish'].includes(e.ev)).map(e => [e.ev, e.m, e.g]).sort(), [['finish', 'cpu', 'lgrow0001'], ['start', 'cpu', 'lgrow0001']]);
  assert.equal(await get('stats'), null, 'no counter: the admin\'s page counts these rows (src/admin/metrics.js)');
  // the cap: 80% alerts once, the cap itself alerts once and refuses the new device
  await put(`devicesDay/${d}`, 15999);
  await guest.call('devlog', { dev: dev + 'n1', ev: 'open', o: 'hopen002' });
  await guest.call('devlog', { dev: dev + 'n2', ev: 'open', o: 'hopen003' });
  let s = Object.values((await get('test/alertsSent')) || {});
  assert.deepEqual(s.map(m => m.subject), ['Tic Tac Chaos: New devices near the cap'], 'once, at 80%');
  await put(`devicesDay/${d}`, 20000);
  assert.deepEqual(await guest.call('devlog', { dev: dev + 'n3', ev: 'open', o: 'hopen004' }), { ok: false }, 'past the cap: not kept');
  await guest.call('devlog', { dev: dev + 'n4', ev: 'open', o: 'hopen005' });
  s = Object.values((await get('test/alertsSent')) || {});
  assert.equal(s.filter(m => /cap reached/.test(m.subject)).length, 1, 'the cap alert once');
  await put(`devicesDay/${d}`, null); await put('admin/config', null); await put('admin/secrets', null); await put('test/alertsSent', null); await put('alertOps', null);
});

test('owner devices: an owner device\'s match rows are marked mine; the owner link and an admin account mark a device; a phone cannot write devmeta', async () => {
  const crypto = require('node:crypto'), hashDev = d => crypto.createHash('sha256').update('ttc-dev:' + d).digest('hex').slice(0, 20);
  const guest = await player(null, { anonymous: true }), dev = 'downer' + Date.now(), h = hashDev(dev);
  await put(`devmeta/${h.slice(0, 8)}`, { ex: true, nick: 'Mine', why: 'manual', at: Date.now() });   // (marked by its short ID, as the Devices page and the deploy's set do)
  const id = 'own' + Date.now(), squares = [{ t: 'ttt', end: 'won', w: 'X', X: 3, O: 2 }];
  const rows = await newFacts(async () => {
    assert.deepEqual(await guest.call('track', { ev: 'start', mode: 'cpu', id, dev }), { ok: true });
    assert.deepEqual(await guest.call('track', { ev: 'end', mode: 'cpu', id, dev, winner: 'X', reason: 'line', squares }), { ok: true });
  });
  assert.deepEqual([rows['l_' + id].own, rows['l_' + id].who[0].h], [true, h], 'its row is marked mine (left out of every number until Include my devices)');
  // the owner link: the admin's token marks the device that opens it (no login: a guest's anonymous sign-in)
  const dev2 = 'dlink' + Date.now(), h2 = hashDev(dev2);
  assert.deepEqual(await guest.call('markDevice', { dev: dev2, why: 'link', token: 'nope-nope-nope-nope' }), { ok: false, reason: 'token' }, 'no token set: refused');
  await put('admin/ownerToken', 'tok_abcdefghijklmnop');
  assert.deepEqual(await guest.call('markDevice', { dev: dev2, why: 'link', token: 'tok_abcdefghijklmnoX' }), { ok: false, reason: 'token' }, 'a wrong token');
  assert.deepEqual(await guest.call('markDevice', { dev: dev2, why: 'link', token: 'tok_abcdefghijklmnop' }), { ok: true, short: h2.slice(0, 8) });
  const m2 = await get(`devmeta/${h2}`); assert.deepEqual([m2.ex, m2.why], [true, 'link']);
  await assert.rejects(guest.call('markDevice', { dev: dev2, why: 'self' }), /admin only/, 'Mark this device as mine: an admin account only');
  // a device that signs in to an admin account: marked by itself, for good
  const boss = await player('OwnBoss'); await runScript('make-admin.js', 'OwnBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  const dev3 = 'dboss' + Date.now(), h3 = hashDev(dev3);
  assert.deepEqual(await boss.call('devlog', { dev: dev3, ev: 'open', o: 'o' + Date.now().toString(16) }), { ok: true });
  const m3 = await get(`devmeta/${h3}`); assert.deepEqual([m3 && m3.ex, m3 && m3.why], [true, 'admin'], 'marked as the owner\'s');
  assert.ok((await get(`devices/${h3}/u/${boss.uid}`)), 'the account noted on the device (the Devices page\'s usernames)');
  await put(`devmeta/${h3}/ex`, false);                                      // switched off on the Devices page: it stays off
  await boss.call('devlog', { dev: dev3, ev: 'open', o: 'o' + (Date.now() + 1).toString(16) });
  assert.equal(await get(`devmeta/${h3}/ex`), false, 'the admin\'s own switch is never overridden');
  // a phone cannot write the owner marks or read the owner's numbers
  await denied(guest.write(`devmeta/${hashDev('dx' + Date.now())}`, { ex: true }), 'a phone writing devmeta');
  await denied(guest.read('mfacts'), 'a phone reading the match rows');
  await put('admin/ownerToken', null); await put(`devmeta/${h.slice(0, 8)}`, null); await put(`devmeta/${h2}`, null); await put(`devmeta/${h3}`, null);
});

test('reports: "Report a problem" from anywhere is kept for the admin, flags its match when there is one, alerts the admin once each; bad ones refused, three a minute', async () => {
  await put('admin/config', null); await put('test/alertsSent', null); await put('alertOps', null); await put('reports', null);
  await put('admin/secrets', { resendKey: 're_test' });
  await put('admin/config/alerts', { enabled: false, sms: false, email: true, to: 'ops@example.com' });
  const guest = await player(null, { anonymous: true }), dev = 'r' + Date.now().toString(16) + 'cc33';
  if (Date.now() % 60000 > 40000) await wait(60000 - (Date.now() % 60000) + 200);   // (the limit is per calendar minute: all four reports in one, never straddling a minute's turn)
  assert.deepEqual(await guest.call('report', { dev, o: 'rep00001', note: 'The menu froze', where: 'settings', v: 'b9' }), { ok: true });
  assert.deepEqual(await guest.call('report', { dev, o: 'rep00002', note: 'A square stuck', where: 'board', g: 'lrep00001', mode: 'cpu', s: 'X' }), { ok: true });
  const reps = Object.values((await get('reports')) || {});
  assert.deepEqual(reps.map(r => [r.where, r.note, r.g || null, r.uid === guest.uid]).sort(), [['board', 'A square stuck', 'lrep00001', true], ['settings', 'The menu froze', null, true]]);
  assert.ok(!reps.some(r => 'dev' in r), 'the device kept as a hash only');
  const ix = await get('matchLogIndex/lrep00001');
  assert.deepEqual([ix.reports, ix.note, typeof ix.reported], [1, 'A square stuck', 'number'], 'the match flagged for the inspector');
  await until(async () => Object.values((await get('test/alertsSent')) || {}).filter(m => m.subject === 'Tic Tac Chaos: Problem report').length >= 2, 15000, 'the alerts (sent by the reportAlert trigger)');
  const sent = Object.values((await get('test/alertsSent')) || {});
  assert.equal(sent.filter(m => m.subject === 'Tic Tac Chaos: Problem report').length, 2, 'an alert each');
  assert.ok(sent.some(m => /a guest on the settings screen.*"The menu froze"/.test(m.text)), 'who, where and the note');
  assert.ok(sent.filter(m => m.subject === 'Tic Tac Chaos: Problem report').every(m => m.to.split(',').includes('tictacchaos@gmail.com') && m.to.split(',').includes('ops@example.com')), 'to the support mailbox as well as the dashboard\'s address');
  assert.deepEqual(await guest.call('report', { dev, o: 'rep00003', where: 'menu' }), { ok: true }, 'a third in the minute (no note)');
  assert.deepEqual(await guest.call('report', { dev, o: 'rep00004', where: 'menu' }), { ok: false, reason: 'rate' }, 'a fourth: too many');
  await assert.rejects(guest.call('report', { o: 'rep00005' }), /Not a report/, 'no device: refused');
  await denied(guest.read('reports'), 'a phone reading the reports');
  await denied(guest.write('reports/x', { note: 'forged' }), 'a phone writing one');
  await wait(1500);                                               // (the third report's alert, from the trigger, before the clean-up)
  await put('admin/config', null); await put('admin/secrets', null); await put('test/alertsSent', null); await put('alertOps', null); await put('reports', null); await put('reportsDay', null);
});

test('playtest: a device\'s opens and matches are logged under a hash of its random id, each once; the tester tag is kept from its first link; nothing personal', async () => {
  const guest = await player(null, { anonymous: true }), acct = await player('Tester_Tam');
  const dev = 'd' + Date.now().toString(16) + 'aa11', h = S.devHash(dev);
  assert.notEqual(h, dev); assert.ok(!h.includes(dev));
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'open', o: 'open0001', tag: 'sam' }), { ok: true });
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'open', o: 'open0001', tag: 'sam' }), { ok: true, seen: true }, 'the same open, sent again: kept once');
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'start', mode: 'cpu', g: 'lgame0001' }), { ok: true });
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'start', mode: 'cpu', g: 'lgame0001' }), { ok: true, seen: true }, 'a reload: the same start once');
  assert.deepEqual(await acct.call('devlog', { dev, ev: 'finish', mode: 'cpu', g: 'lgame0001', tag: 'bob' }), { ok: true });
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'leave', mode: 'cpu', g: 'lgame0001' }), { ok: true, seen: true }, 'one end per match');
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'live', mode: 'match', g: 'mgame0001', o: 'live0001' }), { ok: true }, 'still playing a long match');
  assert.deepEqual(await guest.call('devlog', { dev, ev: 'live', mode: 'match', g: 'mgame0001', o: 'live0001' }), { ok: true, seen: true });
  const d = await get(`devices/${h}`), log = await get(`devlog/${h}`);
  assert.equal(d.tag, 'sam', 'the first tag stays');
  assert.equal(d.n, 4); assert.ok(d.first <= d.last);
  assert.deepEqual(Object.keys(d).sort(), ['cv', 'first', 'last', 'n', 'p', 'tag', 'u'], 'only times, the count of its events, the tag, the client it last opened (its platform and version, as every page sends them) and the accounts signed in on it (the admin\'s Players page: admin read only)');
  assert.deepEqual(Object.keys(d.u), [acct.uid], 'the account that signed in on it, never a guest');
  assert.deepEqual([d.p, d.cv], ['web', E.CLIENT_VERSION]);
  assert.deepEqual(Object.keys(log).sort(), ['elgame0001', 'oopen0001', 'plive0001', 'slgame0001'], 'an open, a start, an end and a live');
  for (const e of Object.values(log)) assert.ok(Object.keys(e).every(k => ['t', 'ev', 'm', 'g', 'p', 'cv'].includes(k)), 'an event: its time, kind, mode and match, and (an open) the client: ' + Object.keys(e).join(' '));
  assert.deepEqual([log.slgame0001.ev, log.slgame0001.m, log.slgame0001.g, log.elgame0001.ev], ['start', 'cpu', 'lgame0001', 'finish']);
  const dNoU = Object.assign({}, d); delete dNoU.u;
  assert.ok(!JSON.stringify([dNoU, log]).includes(acct.uid) && !JSON.stringify([d, log]).includes(dev), 'no raw id with the device, and the account only in its accounts list (u: the admin\'s Devices page)');
  assert.ok(Math.abs((await get(`lastSeen/${acct.uid}`)) - Date.now()) < 60000, 'the logged-in player\'s last activity moved on');
  assert.equal(await get(`lastSeen/${guest.uid}`), null, 'not for a guest');
  // a tag that is not one is ignored; a later good one is kept, once
  const dev2 = 'd' + Date.now().toString(16) + 'bb22', h2 = S.devHash(dev2);
  await guest.call('devlog', { dev: dev2, ev: 'open', o: 'open0002', tag: 'Sam Smith <x>' });
  assert.equal((await get(`devices/${h2}`)).tag, undefined);
  await guest.call('devlog', { dev: dev2, ev: 'open', o: 'open0003', tag: 'tester-2' });
  await guest.call('devlog', { dev: dev2, ev: 'open', o: 'open0004', tag: 'tester-3' });
  assert.equal((await get(`devices/${h2}`)).tag, 'tester-2');
  // refused: no device, an unknown event, a match without its mode or key
  for (const bad of [{ ev: 'open', o: 'open0005' }, { dev, ev: 'login', o: 'open0006' }, { dev, ev: 'start', g: 'lgame0002' }, { dev, ev: 'start', mode: 'cpu' }, { dev, ev: 'start', mode: 'chess', g: 'lgame0003' }, { dev: 'x', ev: 'open', o: 'open0007' }, { dev, ev: 'live', mode: 'match', g: 'mgame0002' }]) {
    await assert.rejects(guest.call('devlog', bad), /Not an event/, JSON.stringify(bad));
  }
  // only the admin reads them; nobody writes them
  await denied(acct.read(`devices/${h}`), 'a player reading the devices');
  await denied(acct.read(`devlog/${h}`), 'a player reading the activity');
  await denied(acct.read(`lastSeen/${acct.uid}`), 'reading even your own last activity');
  await denied(guest.write(`devices/${h}/tag`, 'eve'), 'writing a tag');
  await denied(guest.write(`devlog/${h}/x`, { t: 1, ev: 'open' }), 'writing an event');
  assert.match(await runScript('make-admin.js', 'Tester_Tam', 'grant'), /now the admin/);
  await acct.auth.currentUser.getIdToken(true);
  assert.equal((await acct.read(`devices/${h}`)).tag, 'sam');
  assert.ok(await acct.read('devlog'));
  assert.ok(await acct.read('lastSeen'));
  assert.ok((await acct.read('localStats')) !== undefined, 'and every player\'s local record, for the Accounts table');
  await runScript('make-admin.js', 'Tester_Tam', 'revoke');
});

test('accounts: last activity moves on with a login or a local match (online matches: in the resign and bot tests)', async () => {
  const p = await player('Seen_Sal');
  assert.equal(await get(`lastSeen/${p.uid}`), null);
  await p.call('track', { ev: 'login', dev: 'dseen0001' });
  const t1 = await get(`lastSeen/${p.uid}`);
  assert.ok(Math.abs(t1 - Date.now()) < 60000, 'a login');
  await wait(20);
  await p.call('track', { ev: 'start', mode: 'cpu', id: 'seen' + Date.now(), dev: 'dseen0001' });
  assert.ok((await get(`lastSeen/${p.uid}`)) > t1, 'a local match');
});

test('bots: never paired unasked (no hidden bots); a lone searcher who asks gets the computer; two people play each other', async () => {
  await clearQueue(); await put('admin/config', null);
  const a = await player('Lonely_A');
  assert.equal((await a.call('findMatch', {})).status, 'searching');
  await wait(50);
  assert.equal((await a.call('findMatch', {})).status, 'searching', 'searching alone: the player keeps waiting');
  assert.equal(await get('bots'), null, 'no bot accounts made until one is asked for');
  assert.equal((await a.call('cancelSearch', {})).status, 'cancelled');
  // someone else searching: the two people are paired
  assert.equal((await a.call('findMatch', {})).status, 'searching');
  const b = await player('Lonely_B');
  const g = await pairUp(b, a);
  assert.equal(await get(`botGames/${g.id}`), null, 'two people: no bot');
  const findRows = async () => Object.values((await get(`finds/${S.periodKeys(Date.now()).d}`)) || {});
  assert.deepEqual((await findRows()).filter(f => [a.uid, b.uid].includes(f.u)).map(f => f.k).sort(), ['cancel', 'people', 'people'], 'a row a search: the one given up, then both paired, each with its wait');
  assert.ok((await findRows()).every(f => f.ms >= 0 && f.t > 0));
  await a.call('resign', { game: g.id }); await recorded(g.id);
  const ska = await get(`skill/${a.uid}`), skb = await get(`skill/${b.uid}`);
  assert.ok(ska < 1000 && skb > 1000, `the hidden skill moved by the result (${ska}, ${skb})`);
  await denied(a.read(`skill/${a.uid}`), 'the hidden skill, even their own');
  assert.equal((await get(`games/${g.id}/pub`)).players.X.skill, undefined, 'never in the game');
  // the leaderboard (December 2026): the rating shown on All time from the first game, this week's wins, the player's own tally
  const wk = E.lbWeek(Date.now());
  assert.deepEqual(await b.read(`lbWeek/${wk}/${b.uid}`), { name: 'Lonely_B', w: 1, l: 0, d: 0 }, 'this week\'s win, public');
  assert.deepEqual(await a.read(`lbWeek/${wk}/${a.uid}`), { name: 'Lonely_A', w: 0, l: 1, d: 0 });
  assert.equal((await a.read(`lbAll/${a.uid}`)).n, 1, 'one game: on All time already');
  const mine = await a.read(`lbMine/${a.uid}`);
  assert.deepEqual([mine.n, mine.elo, mine.wk], [1, ska, wk], 'their own tally, the rating in it');
  const trend = `lbTrend/${a.uid}`, points = await a.read(trend), [day] = Object.keys(points);
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(points, { [day]: ska });
  await denied(b.read(trend), 'another player’s rating history');
  await denied(a.write(`${trend}/${day}`, 1200), 'editing one’s own rating history');
  const rated = (await get(`games/${g.id}/pub/result`)).rated, sa = (await get(`games/${g.id}/pub`)).players.X.uid === a.uid ? 'X' : 'O';
  assert.deepEqual([rated[sa].before, rated[sa].after, rated[sa].delta, rated[sa].n], [1000, ska, ska - 1000, 1], 'the results screen\'s rating change, on the match\'s result');
  await denied(b.read(`lbMine/${a.uid}`), 'someone else\'s tally');
  assert.equal(await get(`lbPair/${wk}/${E.lbPairKey(a.uid, b.uid)}`), 1, 'the pair\'s games this week are counted');
  const play = async () => { assert.equal((await a.call('findMatch', {})).status, 'searching'); const g = await pairUp(b, a); await b.call('resign', { game: g.id }); await recorded(g.id); return g; };
  await put(`lbPair/${wk}/${E.lbPairKey(a.uid, b.uid)}`, 3);
  const g1 = await play();                                         // no limit set (the default): a fourth game between the two counts
  assert.notEqual(await get(`skill/${a.uid}`), ska, 'no weekly limit by default: the fourth game moves the rating');
  assert.equal((await a.read(`lbMine/${a.uid}`)).n, 2);
  assert.ok((await get(`games/${g1.id}/pub/result`)).rated);
  const sk2 = await get(`skill/${a.uid}`);
  await put('admin/config/lb/cap', 3);                             // the admin's limit (Settings, Leaderboard): 3 a pair a week
  const g2 = await play();
  assert.equal(await get(`skill/${a.uid}`), sk2, 'past the admin\'s limit: the rating stays');
  assert.equal((await get(`games/${g2.id}/pub/result`)).unrated, true, 'and the results say it was not rated');
  assert.equal((await a.read(`lbWeek/${wk}/${a.uid}`)).w, 1, 'and no win counted (the one before only)');
  await put('admin/config/lb/cap', null);
  await put(`lbMine/${a.uid}/n`, 4);
  await play();
  const all = await b.read(`lbAll/${a.uid}`);
  assert.deepEqual([all.name, all.n, all.elo], ['Lonely_A', 5, await get(`skill/${a.uid}`)], 'All time keeps up with every rated game');
  assert.equal((await a.read(`lbWeek/${wk}/${a.uid}`)).w, 2);
  // hiding from the boards (Settings): both rows go, the tally stays; showing again puts them back
  await denied(a.write(`prefs/${a.uid}/lb`, false), 'the choice is the server\'s to write');
  assert.equal((await a.call('lbShow', { on: false })).on, false);
  assert.equal(await get(`lbAll/${a.uid}`), null); assert.equal(await get(`lbWeek/${wk}/${a.uid}`), null);
  assert.equal(await get(`prefs/${a.uid}/lb`), false);
  assert.equal((await a.read(`lbMine/${a.uid}`)).n, 5);
  await a.call('lbShow', { on: true });
  assert.equal((await get(`lbAll/${a.uid}`)).n, 5); assert.equal((await get(`lbWeek/${wk}/${a.uid}`)).w, 2);
  // the admin hides a player by username (Settings, Leaderboard: an account with no login, e.g. tester1); nobody else may
  await assert.rejects(b.call('lbHide', { name: 'Lonely_A', on: false }), e => /permission/i.test(String(e.code || e.message)));
  const boss = await player('LbBoss'); await runScript('make-admin.js', 'LbBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  assert.equal((await boss.call('lbHide', { name: 'nobody_here', on: false })).ok, false);
  const hid = await boss.call('lbHide', { name: 'lonely_a', on: false });
  assert.deepEqual([hid.ok, hid.on, hid.uid, hid.name], [true, false, a.uid, 'Lonely_A']);
  assert.equal(await get(`lbAll/${a.uid}`), null); assert.equal(await get(`lbWeek/${wk}/${a.uid}`), null);
  assert.ok((await boss.call('lbHide', { list: true })).hidden.some(h => h.uid === a.uid && h.name === 'Lonely_A'), 'listed as hidden');
  await boss.call('lbHide', { uid: a.uid, on: true });
  assert.equal((await get(`lbAll/${a.uid}`)).n, 5, 'shown again');
  // asked for: the computer
  const c = await player('Lonely_C');
  const r = await soloUntilBot(c);
  assert.ok(await get(`botGames/${r.game}`), 'the computer, asked for');
  assert.ok((await findRows()).some(f => f.k === 'bot' && f.u === c.uid), 'the computer taken: its search row');
  await c.call('resign', { game: r.game }); await recorded(r.game);
  assert.equal(await get(`lbMine/${c.uid}`), null, 'a game against the computer: never rated');
  assert.equal(await get(`lbTrend/${c.uid}`), null, 'a bot match creates no rating history');
  await put('admin/config', null);
});

test('bots: the match is an ordinary one against the computer, labelled as such, online; it thinks before each move and never runs out of time', async () => {
  await clearQueue(); await botsOn();
  await put('test/noBotTasks', true);                            // (each move here comes from a tick or the sweep: no queued Cloud Task racing the steps on a loaded runner)
  const h = await player('VsBot_One'), other = await player('Onlooker');
  const r = await soloUntilBot(h);
  const id = r.game, botSide = r.side === 'X' ? 'O' : 'X';
  const pub = await h.read(`games/${id}/pub`), bot = pub.players[botSide];
  const bg = await get(`botGames/${id}`);
  assert.deepEqual([bg.bot, bg.human, bg.side, bg.live], [bot.uid, h.uid, botSide, true]);
  const bots = await get('bots');
  assert.equal(Object.keys(bots).length, 5, 'five bot accounts, made when first needed');
  assert.deepEqual(Object.values(bots).map(b => b.key).sort(), ['b1', 'b2', 'b3', 'b4', 'b5']);
  const bu = await get(`users/${bot.uid}`);
  assert.equal(require('../../functions/serverRules.js').usernameProblem(bu.username), null, 'a username within the rules, made up like anyone\'s');
  assert.equal(new Set(Object.values(bots).map(b => b.username.toLowerCase())).size, 5, 'five different usernames');
  assert.equal(bot.name, 'Computer', 'labelled: the computer');
  assert.equal(bot.bot, true);
  assert.match(bot.uid, /^[A-Za-z0-9]{28}$/, 'an id shaped like any account\'s');
  assert.equal(await get(`usernames/${bu.username.toLowerCase()}`), bot.uid, 'its username is taken like anyone\'s');
  assert.ok(bu.joined < Date.now() - 3600000 && bu.rating === 1200, 'a profile like any other');
  assert.deepEqual(Object.keys(pub).sort(), ['clock', 'created', 'mode', 'players', 'queue', 'state', 'status', 'timer', 'updated']);
  assert.deepEqual(Object.keys(bot).sort(), ['bot', 'name', 'record', 'uid'], 'its seat says bot');
  assert.equal(pub.mode, 'match');
  await denied(h.read(`botGames/${id}`), 'the bot record'); await denied(h.read('bots'), 'the bot list'); await denied(h.read('botStats'), 'the bot numbers');
  await denied(other.read(`active/${bot.uid}`), 'the bot\'s active game');
  const pres = await h.read(`gpresence/${id}`);
  assert.deepEqual([pres[botSide].online, pres[botSide].away], [true, false], 'the bot shows as online, never away');
  // its turn: a tick from the player makes the plan (from when the turn starts on the phone), not the move
  await rewrite(id, full => { tttBoard(full); full.turn = botSide; full.lock = null; full.timer.deadline = Date.now() + 30000; full.timer.for = botSide; });
  await patch(`botGames/${id}`, { next: null });               // (a bot playing X planned its first move on the board as it was dealt: not this one)
  const seq0 = (await gameState(id)).seq;
  const tTick = Date.now();
  await h.call('tick', { game: id });
  const plan = (await get(`botGames/${id}`)).next, start = Math.max((await gameState(id)).timer.deadline - 30000, tTick);
  assert.ok(plan && plan.seq === seq0 && plan.due - start >= 1000 && plan.due - start <= B.MAX_THINK_MS + 2500, `it thinks a while first (the planning reads take a moment on the emulator) (${plan && plan.due - start} ms)`);
  assert.equal((await gameState(id)).seq, seq0, 'no move yet');
  assert.deepEqual(await other.call('tick', { game: id }), { ok: true }, 'someone else\'s tick: the same answer, nothing done');
  await h.call('tick', { game: id });
  assert.equal((await get(`botGames/${id}`)).next.due, plan.due, 'the same plan: one think per turn');
  await patch(`botGames/${id}/next`, { due: Date.now() - 10 });
  await h.call('tick', { game: id });
  const s1 = await gameState(id);
  assert.equal(s1.seq, seq0 + 1, 'then it moves');
  assert.equal(s1.turn, r.side, 'and the turn passes');
  // the player away: the sweep plans the bot's move and makes it once due, before the clock runs out
  await rewrite(id, full => { full.turn = botSide; full.lock = null; full.timer.deadline = Date.now() + 30000; full.timer.for = botSide; });
  await patch(`botGames/${id}`, { next: null });
  const before = await gameState(id);
  await sweep();
  assert.equal((await gameState(id)).seq, before.seq, 'the sweep plans the bot\'s move: it does not move before it is due');
  await patch(`botGames/${id}/next`, { due: Date.now() - 10 });
  const sw = await sweep(), after = await gameState(id);
  assert.ok(after.seq === before.seq + 1 && sw.botMoves <= 1, 'the bot moved once due (the sweep, or its queued task landing first)');
  assert.equal(after.timer.timeouts[botSide], 0, 'no timeout counted against it');
  // the player's phone calls time on the bot: it moves instead
  await rewrite(id, full => { full.turn = botSide; full.lock = null; full.timer.deadline = Date.now() - 1000; full.timer.for = botSide; });
  const b2 = await gameState(id);
  const tr = await h.call('timeout', { game: id });               // (the bot's own queued move may land first under load: then there is nothing to call)
  const a2 = await until(async () => { const v = await gameState(id); return v.seq > b2.seq ? v : null; }, 10000, 'the bot to move');
  assert.ok(tr.ok || a2.seq === b2.seq + 1, `the bot moved instead of timing out (${JSON.stringify(tr)})`);
  assert.equal(a2.seq, b2.seq + 1); assert.equal(a2.timer.timeouts[botSide], 0);
  // Find the Pair: the first card, then a moment later the second
  await rewrite(id, full => {
    const owners = [null, 'X', 'O', 'O', 'X', 'X', 'X', 'O', 'O'];
    full.squares.forEach((sq, i) => { sq.owner = owners[i]; if (i) sq.mini = E.newMini('ttt', E.makeRng('m' + i)); });
    full.squares[0].mini = E.newMini('memory', E.makeRng('mem'));
    full.turn = botSide; full.lock = null; full.pick = null; full.pickSq = null; full.timer.deadline = Date.now() + 30000; full.timer.for = botSide;
  });
  await patch(`botGames/${id}`, { next: null });
  const m0 = await gameState(id);
  await h.call('tick', { game: id });
  await patch(`botGames/${id}/next`, { due: Date.now() - 10 });
  await h.call('tick', { game: id });
  const m1 = await gameState(id), n1 = (await get(`botGames/${id}`)).next;
  assert.equal(m1.seq, m0.seq, 'the first card is not a move yet');
  assert.ok(m1.pickSq === 0 && Number.isInteger(m1.pick), 'the first card is turned up for the player to see');
  assert.equal(n1.step, 'second'); assert.ok(n1.due - Date.now() <= 2700, 'the second card a moment later');
  await patch(`botGames/${id}/next`, { due: Date.now() - 10 });
  await h.call('tick', { game: id });
  const m2 = await gameState(id);
  assert.equal(m2.seq, m0.seq + 1, 'then the pair is played');
  assert.equal(m2.squares[0].mini.flips + 0 >= 0, true);
  await h.call('resign', { game: id }); await recorded(id);
  await put('test/noBotTasks', null);
  await put('admin/config', null);
});

test('bots: after a player\'s move, the bot\'s move is planned inside its own window in every mini-game (3 to 8 s for the word games and Codebreaker)', async () => {
  await clearQueue(); await botsOn();
  await put('test/noBotTasks', true);                            // (no queued Cloud Task from one game's plan racing the next game's board: each plan here comes from the tick)
  const h = await player('Window_Who');
  const r = await soloUntilBot(h);
  const id = r.game, botSide = r.side === 'X' ? 'O' : 'X';
  const bg0 = await get(`botGames/${id}`), bot = B.byKey(bg0.key) || B.BOTS[0];
  const WORD = ['wordle', 'hangman', 'mastermind'];
  const [pa, pb] = B.PACES[bot.pace].turn;
  const planned = {};
  for (const type of E.TYPES) {
    let seq = 0, t0, t1, next;
    for (let tries = 0; tries < 3; tries++) {
      await rewrite(id, full => {
        full.squares.forEach((sq, i) => { sq.owner = null; sq.mini = E.newMini(type, E.makeRng(type + i)); });
        full.turn = botSide; full.lock = null; full.winner = null; full.timer.deadline = Date.now() + 30000; full.timer.for = botSide;
        full.seq = seq = (full.seq || 0) + 100;                // a move number of its own: a bot task queued for an earlier board finds it stale
      });
      await patch(`botGames/${id}`, { next: null, live: true });
      t0 = Date.now();
      await h.call('tick', { game: id });
      t1 = Date.now(); next = (await get(`botGames/${id}`)).next;   // (the plan counts its think time from when the server finished choosing the move: between t0 and t1)
      if (!next || next.seq === seq) break;                  // a plan for an earlier board, written late by the run before (a race of the test's own, not the server's): again
    }
    await patch(`botGames/${id}`, { live: false });           // the planned task (queued for later) finds the game off, and does nothing
    if (!next) { planned[type] = null; continue; }
    const [lo, hi] = WORD.includes(type) ? [3, 8] : [pa, pb];
    const d = (next.due - t0) / 1000, dAfter = (next.due - t1) / 1000;
    const dbg = d >= lo - 0.1 && dAfter <= hi + 0.5 ? '' : JSON.stringify({ timer: JSON.parse((await get(`games/${id}`)).pub.state).timer, next, t0, t1 });   // (what the server planned from, should the window ever be missed)
    assert.ok(d >= lo - 0.1 && dAfter <= hi + 0.5, `${type}: the bot's move is due ${d.toFixed(2)} s after the tick began, ${dAfter.toFixed(2)} s after it returned (window ${lo}-${hi} s) ${dbg}`);   // (a loaded runner's slow search shows between t0 and t1, never in the think time)
    planned[type] = Math.round(d * 10) / 10;
  }
  const made = Object.values(planned).filter(x => x != null).length;
  assert.ok(made >= E.TYPES.length - 2, `a plan for nearly every mini-game (${made} of ${E.TYPES.length})`);
  await patch(`botGames/${id}`, { live: true });
  await put('test/noBotTasks', null);
});

test('bots: the result is recorded; never on the player\'s Find Match record; a bot match\'s row has a mode of its own', async () => {
  await clearQueue(); await botsOn();
  const factsBefore = await factsNow();
  const h = await player('VsBot_Two');
  const finishWin = async () => {
    const r = await soloUntilBot(h), id = r.game, me = r.side;
    await rewrite(id, full => {
      tttBoard(full);
      full.squares[0].owner = me; full.squares[1].owner = me;
      full.squares[2].mini.cells = [me, me, null, null, null, null, null, null, null];
      full.turn = me; full.lock = null; full.timer.deadline = Date.now() + 30000; full.timer.for = me;
    });
    assert.equal((await h.call('move', { game: id, square: 2, move: 2 })).ok, true);
    await recorded(id);
    return { id, me, botSide: me === 'X' ? 'O' : 'X' };
  };
  const u0 = await get(`users/${h.uid}`);
  const g1 = await finishWin();
  const pub1 = await get(`games/${g1.id}/pub`), botUid = pub1.players[g1.botSide].uid;
  const u1 = await get(`users/${h.uid}`), b1 = await get(`users/${botUid}`);
  assert.deepEqual([(u1.wins || 0) - (u0.wins || 0), (u1.games || 0) - (u0.games || 0)], [0, 0], 'never counted in the player\'s Find Match record');
  assert.equal(pub1.result.records[g1.me].wins, u1.wins || 0, 'the results screen shows the record as it was');
  assert.ok(b1.losses >= 1, 'the bot\'s own record counts every game, like anyone\'s');
  const hist = await get(`history/${h.uid}/${g1.id}`);
  assert.deepEqual([hist.mode, hist.result, hist.opponent.uid, hist.opponent.name], ['match', 'win', botUid, 'Computer'], 'in the history, against the computer');
  assert.ok(await get(`history/${botUid}/${g1.id}`), 'and in the bot\'s');
  const bg = await get(`botGames/${g1.id}`);
  assert.deepEqual([bg.live, bg.done, bg.winner], [undefined, true, g1.me]);
  assert.equal(await get(`active/${botUid}`), null, 'the bot is free again');
  assert.equal(await get(`lastSeen/${botUid}`), null, 'a bot has no last activity (it is not in the Accounts table)');
  // the admin's old switch makes no difference: never counted
  await botsOn({ countInRecords: true });
  const g2 = await finishWin();
  const u2 = await get(`users/${h.uid}`), pub2 = await get(`games/${g2.id}/pub`);
  assert.deepEqual([u2.wins, u2.games, u2.minis], [u1.wins, u1.games, u1.minis], 'not counted: the record and mini-game stats as they were');
  assert.deepEqual(u2.sides, u1.sides, 'nor the games by side');
  assert.deepEqual(pub2.result.records[g2.me], { wins: u1.wins || 0, losses: u1.losses || 0, draws: u1.draws || 0 }, 'the results screen shows the record unchanged');
  assert.ok(await get(`history/${h.uid}/${g2.id}`), 'still in the history');
  // the stats: a mode of their own; the bot matches counted for the dashboard
  const made = Object.entries(await factsNow()).filter(([k]) => !factsBefore[k]).map(([, r]) => r);
  assert.deepEqual(made.map(r => [r.m, !!r.t1, r.who.filter(w => w.bot).length, r.who.filter(w => !w.bot && w.u === h.uid).length]), [['bot', true, 1, 1], ['bot', true, 1, 1]], 'two rows, mode bot (not Find Match between people), the computer marked as such');
  assert.ok(made.every(r => r.w && r.w !== r.who.find(w => w.bot).s), 'the player won both: the winner is on the row');
  assert.equal(await get('botStats'), null, 'no counter');
  await put('admin/config', null);
});

test('alerts: someone searching alone alerts the admin by text and email, once, within the limits; never for the admin\'s own search', async () => {
  await clearQueue(); await put('admin/config', null); await put('test/alertsSent', null); await put('alertState', null); await put('alertLog', null); await put('alertStats', null);
  await put('admin/secrets', { twilioSid: 'ACtest', twilioToken: 'tok', twilioFrom: '+15550001111', resendKey: 're_test' });
  const alerts = { enabled: true, sms: true, email: true, phone: '914-555-0100', to: 'alerts@example.com', after: 0, cooldownMin: 30, gapMin: 0, dailyCap: 4 };
  await put('admin/config/alerts', alerts);
  const sent = async () => Object.values((await get('test/alertsSent')) || {});
  const count = async (want, what) => {                      // the outbox, given a moment to settle
    let got = 0;
    for (let k = 0; k < 15; k++) { got = (await sent()).length; if (got === want && k >= 2) break; await wait(150); }
    assert.equal(got, want, what);
  };
  const p1 = await player('Waiting_1');
  assert.equal((await p1.call('findMatch', {})).status, 'searching');
  await count(2, 'a text and an email');
  const s = await sent();
  const sms = s.find(m => m.ch === 'sms'), mail = s.find(m => m.ch === 'email');
  assert.equal(sms.to, '+19145550100', 'the number as Twilio wants it');
  assert.equal(mail.to, 'alerts@example.com');
  assert.match(sms.text, /Waiting_1 \(0-0-0\) is searching .* https:\/\/tictacchaos\.com\/\?play=find$/);
  assert.match(mail.subject, /Waiting_1 is waiting for a match/);
  const log = Object.values(await get('alertLog'));
  assert.deepEqual(log[0].channels, { sms: 'sent', email: 'sent' });
  await p1.call('findMatch', {}); await p1.call('findMatch', {});
  await count(2, 'once per search');
  await p1.call('cancelSearch', {});
  await p1.call('findMatch', {});
  await count(2, 're-queueing within the player\'s cooldown: no new alert');
  assert.equal(await get('alertStats/held'), 1);
  await p1.call('cancelSearch', {});
  // someone else, alone: alerted (no gap set)
  const p2 = await player('Waiting_2');
  await p2.call('findMatch', {});
  await count(4, '');
  await p2.call('cancelSearch', {});
  // a gap between alerts
  await patch('admin/config/alerts', { gapMin: 5 });
  const p3 = await player('Waiting_3');
  await p3.call('findMatch', {});
  await count(4, 'too soon after the last alert');
  await p3.call('cancelSearch', {});
  // the daily cap (4 alerts today: two players' text and email count as one alert each)
  await patch('admin/config/alerts', { gapMin: 0, dailyCap: 2 });
  const p4 = await player('Waiting_4');
  await p4.call('findMatch', {});
  await count(4, 'the daily cap');
  await p4.call('cancelSearch', {});
  // "alone": not before the set number of seconds; two searching are paired and nobody is alerted
  await put('alertState', null);
  await patch('admin/config/alerts', { dailyCap: 20, after: 30 });
  const p5 = await player('Waiting_5'), p6 = await player('Waiting_6');
  await p5.call('findMatch', {});
  await count(4, 'not in the first seconds');
  const g = await pairUp(p6, p5);
  await count(4, 'paired: no alert');
  await p5.call('resign', { game: g.id }); await recorded(g.id);
  const p7 = await player('Waiting_7');
  await p7.call('findMatch', {});
  await patch(`queue/match/${p7.uid}`, { since: Date.now() - 31000 });
  await p7.call('findMatch', {});
  await count(6, 'alone for the set time: alerted');
  await p7.call('cancelSearch', {});
  // the admin's own search: never
  await patch('admin/config/alerts', { after: 0 });
  const boss = await player('AlertBoss');
  assert.match(await runScript('make-admin.js', 'AlertBoss', 'grant'), /now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  await boss.call('findMatch', {});
  await count(6, 'the admin searching: no alert');
  await boss.call('cancelSearch', {});
  // off: nothing
  await patch('admin/config/alerts', { enabled: false });
  const p8 = await player('Waiting_8');
  await p8.call('findMatch', {});
  await count(6, 'alerts off');
  await p8.call('cancelSearch', {});
  // the alert first; the computer only once the player asks for it
  await put('alertState', null);
  await patch('admin/config/alerts', { enabled: true });
  await botsOn();
  const p9 = await player('Waiting_9');
  assert.equal((await p9.call('findMatch', {})).status, 'searching');
  await count(8, 'the alert at once');
  const q9 = await get(`queue/match/${p9.uid}`);
  assert.ok(q9.alerted, 'alerted while searching alone');
  const r9 = await p9.call('findMatch', { bot: true });
  assert.equal(r9.status, 'matched', 'then the computer, once asked for');
  await count(8, 'no second alert');
  await p9.call('resign', { game: r9.game }); await recorded(r9.game);
  await put('admin/config/bots', null);
  // the dashboard's test: the admin only; says what went wrong
  await assert.rejects(p8.call('testAlert', {}), e => /permission/i.test(String(e.code || e.message)), 'not for a player');
  assert.deepEqual(await boss.call('testAlert', {}), { sms: 'sent', email: 'sent' });
  await put('admin/secrets/twilioToken', null);
  assert.deepEqual(await boss.call('testAlert', {}), { sms: 'error: Twilio keys not set', email: 'sent' });
  // the keys: the admin writes them, nobody reads them; the settings are the admin's
  await boss.write('admin/secrets/twilioToken', 'tok2');
  await denied(boss.read('admin/secrets'), 'the admin reading the keys back');
  await denied(p8.write('admin/secrets/resendKey', 'x'), 'a player writing a key');
  await denied(p8.read('admin/config'), 'a player reading the settings');
  await denied(p8.write('admin/config/bots/enabled', true), 'a player switching bots on');
  await denied(p8.read('alertLog'), 'a player reading the alert log');
  assert.ok(await boss.read('admin/config'), 'the admin reads the settings');
  await boss.write('admin/config/bots/enabled', false);
  await runScript('make-admin.js', 'AlertBoss', 'revoke');
  await put('admin/config', null); await put('admin/secrets', null); await put('test/alertsSent', null);
});

/* ===================================== Find Match on and off ===================================== */
test('Find Match off (missing means off): searches refused and taken out of the queue, a match under way carries on; only the admin switches it', async () => {
  await clearQueue();
  const a = await player('OffAlice'), b = await player('OffBob'), c = await player('OffCarl');
  const g = await pairUp(a, b);
  assert.equal((await c.call('findMatch', {})).status, 'searching');
  assert.ok(await get(`queue/match/${c.uid}`));
  await put('features/findMatch', null);                          // never switched on: off
  const off = e => e.code === 'functions/failed-precondition' && e.details && e.details.off === true && /not available at this time/i.test(e.message);
  await assert.rejects(c.call('findMatch', {}), off, 'the search is refused');
  assert.equal(await get(`queue/match/${c.uid}`), null, 'and the searcher is out of the queue');
  await put('features/findMatch', false);
  await assert.rejects(c.call('findMatch', {}), off, 'off as well');
  assert.deepEqual(await a.call('findMatch', {}), { status: 'matched', game: g.id, side: g.X === a ? 'X' : 'O' }, 'a match under way: still there to go back to');
  assert.equal(await get(`games/${g.id}/pub/status`), 'playing');
  // The switch: anyone (even with no login) reads it; only the admin changes it, and only to true or false.
  const pub = await fetch(`http://${DB_HOST}/features/findMatch.json?ns=${NS}`);
  assert.equal(pub.status, 200); assert.equal(await pub.json(), false);
  assert.equal(await c.read('features/findMatch'), false);
  await denied(c.write('features/findMatch', true), 'a player switching Find Match on');
  const boss = await player('SwitchBoss');
  await runScript('make-admin.js', 'SwitchBoss', 'grant');
  await boss.auth.currentUser.getIdToken(true);
  await denied(boss.write('features/findMatch', 'yes'), 'a value that is not true or false');
  await denied(boss.write('features/somethingElse', true), 'a switch that does not exist');
  await boss.write('features/findMatch', true);
  assert.equal((await c.call('findMatch', {})).status, 'searching', 'switched on: searching again');
  await c.call('cancelSearch', {});
  await runScript('make-admin.js', 'SwitchBoss', 'revoke');
  await put('features/findMatch', true);
});

/* ===================================== game releases ===================================== */
test('release control: an admin-only game exists for nobody but the admin: not in Find Match, not in a room\'s setup, not in a match; only the admin switches it; its stats kept apart', async () => {
  const boss = await player('Rel_Boss'), a = await player('Rel_A'), b = await player('Rel_B'), guest = await player('Rel_G');
  const only = (...ts) => Object.fromEntries(E.TYPES.map(t => [t, ts.includes(t)]));
  await put('releases', null);
  await denied(a.write('releases/ttt', false), 'a player switching a game to admin only');
  await denied(a.write('releases/ttt', true), 'a player releasing a game');
  await runScript('make-admin.js', 'Rel_Boss', 'grant');
  await boss.auth.currentUser.getIdToken(true);
  await boss.write('releases/ttt', false);                       // Tic-tac-toe is admin only now
  await denied(boss.write('releases/c4', 'yes'), 'a release that is not a boolean');
  await denied(boss.write('releases/Bad Type', true), 'a release of a name that is not a game\'s');
  assert.equal(await a.read('releases/ttt'), false, 'everyone can read the releases (the game reads them at every start)');
  assert.equal(await guest.read('releases/ttt'), false);
  // Find Match: released games only, even with the admin playing
  const g = await pairUp(boss, a);
  const st = await gameState(g.id);
  assert.ok(!st.games.includes('ttt') && st.squares.every(sq => sq.mini.type !== 'ttt'), 'no Tic-tac-toe in a Find Match game');
  assert.equal(st.games.length, E.releasedTypes({ ttt: false }).length, 'every other released game is dealt');
  assert.equal((await a.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
  // a room: a non-admin host's setup is cut to the released games by the server (and the rules refuse switching one on); the match deals none of it
  const code = await openRoom(a, { games: only('ttt', 'c4', 'hilo'), timer: 0 });
  assert.equal(await a.read(`rooms/${code}/setup/games/ttt`), false, 'the admin-only game is off in the room, whatever the host asked');
  await denied(a.write(`rooms/${code}/setup/games/ttt`, true), 'a non-admin host putting an admin-only game in the room');
  await denied(a.write(`rooms/${code}/setup/games`, only('ttt', 'c4')), 'nor in the whole list');
  await a.write(`rooms/${code}/setup/games/ttt`, false);
  await a.write(`rooms/${code}/setup/games/hex`, true);
  assert.equal((await guest.call('joinRoom', { code, name: 'Rel_G' })).ok, true);
  const sa = await a.call('startRoom', { code }); assert.equal(sa.ok, true, JSON.stringify(sa));
  const sta = await gameState(sa.game);
  assert.ok(!sta.games.includes('ttt') && sta.squares.every(sq => sq.mini.type !== 'ttt'), "no Tic-tac-toe in a non-admin's room match");
  assert.equal((await a.call('resign', { game: sa.game })).ok, true); await recorded(sa.game);
  // the admin's room: the game may be dealt, the guest plays it in that match, and its squares are counted apart
  const ac = await openRoom(boss, { games: only('ttt', 'c4'), timer: 0 });
  assert.equal((await b.call('joinRoom', { code: ac, name: 'Rel_B' })).ok, true);
  const sb = await boss.call('startRoom', { code: ac }); assert.equal(sb.ok, true, JSON.stringify(sb));
  const stb = await gameState(sb.game);
  assert.ok(stb.games.includes('ttt') && stb.squares.some(sq => sq.mini.type === 'ttt'), "the admin's room deals it");
  const d = await newFacts(async () => {
    await nearWin(sb.game, 'X');
    assert.equal((await boss.call('move', { game: sb.game, square: 2, move: 2 })).ok, true);
    await recorded(sb.game);
  });
  assert.equal(d[sb.game].own, true, 'the admin played in it: the row is marked mine');
  assert.ok(sqOf(d[sb.game]).some(e => e.t === 'ttt' && e.end === 'won'), 'its squares under the game\'s own name (the admin\'s page shows released games by default)');
  assert.ok((await get(`users/${b.uid}`)).minis.ttt.lost >= 1, "the players' own records count them like any square");
  // a local match reported by a phone: its squares the same way
  const dl = Object.values(await newFacts(async () => {
    await guest.call('track', { ev: 'end', mode: 'cpu', id: 'relloc' + Date.now(), dev: 'drel1', winner: 'X', reason: 'line', squares: [{ t: 'ttt', end: 'won', w: 'X', X: 3, O: 2 }, { t: 'hilo', end: 'won', w: 'O', X: 1, O: 2 }] });
  }));
  assert.deepEqual(sqOf(dl[0]).map(e => [e.t, e.w]), [['ttt', 'X'], ['hilo', 'O']]);
  // released again: back in Find Match at once (new matches only)
  await boss.write('releases/ttt', true);
  const g2 = await pairUp(a, b);
  assert.ok((await gameState(g2.id)).games.includes('ttt'), 'released: dealt again');
  assert.equal((await a.call('resign', { game: g2.id })).ok, true);
  await recorded(g2.id);
  await runScript('make-admin.js', 'Rel_Boss', 'revoke');
  await put('releases', null);
});

test('runners (Dash, Lane Rush): the difficulty config is public, the admin alone sets it, within bounds; a run the course or the clock would not allow is refused; runs and crashes reach the stats', async () => {
  const boss = await player('RunBoss'), a = await player('Runner_A'), b = await player('Runner_B');
  const script = (...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'make-admin.js'), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  assert.match(await script('RunBoss', 'grant'), /RunBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  // the config: readable by everyone (the game reads it at every start), written by the admin alone, checked
  const cfg = { target: 600, v0: 10, ramp: 2, gapMin: 30, gapMax: 50, mix: { rock: 40, crate: 20, spike: 20, flyer: 10, pair: 10 } };
  await denied(a.write('config/run/dash', cfg), 'a player setting the difficulty');
  await boss.write('config/run/dash', cfg);
  assert.deepEqual(await a.read('config/run/dash'), cfg, 'everyone can read it');
  assert.equal((await fetch(`http://${DB_HOST}/config/run/dash/target.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/run/dash/target', 9999), 'a target off its range');
  await denied(boss.write('config/run/dash/v0', 'fast'), 'a speed that is not a number');
  await denied(boss.write('config/run/dash/mix/Rock Monster', 5), 'a kind with a name that is not one');
  await denied(boss.write('config/run/dash/other', 1), 'anything else');
  await denied(boss.write('config/bowling', { x: 1 }), 'any other config');
  await boss.write('config/run/dash', null);
  // a Find Match game turned into a Dash board: the server checks every run against the course and the clock
  const g = await pairUp(a, b);
  const seeds = {};
  await rewrite(g.id, full => {
    full.squares.forEach((sq, i) => { sq.owner = null; sq.mini = E.newMini('dash', E.makeRng('srv' + i)); });
    full.turn = 'X'; full.lock = null; full.winner = null; full.timer.deadline = Date.now() + 15000; full.timer.for = 'X';   // (the turn began 15 s ago: a run of up to that long fits the clock)
    seeds.mini = JSON.parse(JSON.stringify(full.squares[4].mini));
  });
  const st = await gameState(g.id);
  assert.ok(Number.isInteger(st.squares[4].mini.seed.X), 'the course seed is in the public state: the server sends it');
  const m = seeds.mini, real = E.runAi(m, 'X', E.makeRng('srv-run')).move;   // the computer's run, as a phone would send its own: its inputs (the log) with its end
  const move = mv => g.X.call('move', { game: g.id, square: 4, move: mv });
  assert.deepEqual(await move({ dist: real.dist, ms: real.ms }), { ok: false, reason: 'log' }, 'a run without its inputs is refused, whatever it claims (security review F3)');
  assert.deepEqual(await move({ dist: m.cfg.target - 50, ms: 1000 }), { ok: false, reason: 'log' }, 'however short');
  assert.deepEqual(await move(Object.assign({}, real, { dist: m.cfg.target + 1 })), { ok: false, reason: 'bad' }, 'past the target');
  assert.deepEqual(await move('auto'), { ok: false, reason: 'auto' }, 'a timed-out run is the server\'s to make, not a phone\'s to claim');
  await rewrite(g.id, full => { full.timer.deadline = Date.now() + full.timer.limit * 1000; });
  assert.deepEqual(await move(real), { ok: false, reason: 'fast' }, 'the turn just begun: a run longer than it has lasted');
  await rewrite(g.id, full => { full.timer.deadline = Date.now() + 15000; });
  const r = await move(real);
  assert.equal(r.ok, true, `the run, played through again from its inputs, in the time the turn has lasted (${JSON.stringify(r)})`);
  const after = await gameState(g.id);
  assert.equal(after.squares[4].mini.dist.X, real.dist); assert.equal(after.squares[4].mini.runs.X, 1); assert.equal(after.turn, 'O');
  assert.equal(after.squares[4].mini.last.log, real.log, 'the inputs ride the move, for the other phone\'s replay');
  // the clock runs out on O: no run made for them; the turn missed
  await patch(`games/${g.id}`, { dl: Date.now() - 1000 });
  await rewrite(g.id, full => { full.timer.deadline = Date.now() - 1000; });
  assert.equal((await g.O.call('timeout', { game: g.id })).ok, true);
  const to = await gameState(g.id);
  assert.deepEqual([to.squares.filter(sq => sq.mini.runs && sq.mini.runs.O).length, to.turn, to.timer.miss.by], [0, 'X', 'O'], 'no run for O');
  // the end: resigned by O, so the match is abandoned: its row says so, and the admin's numbers count no square, run or
  // crash of an abandoned match (src/admin/metrics.js: tests/core/admin-metrics.test.js)
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
  assert.equal((await factsNow())[g.id].end, 'resign', 'abandoned, on its row');
  assert.match(await script('RunBoss', 'revoke'), /no longer an admin/);
});

test('physics (Mini Golf, Pool, Bowling): a shot is played out on the server and its recording rides the move to both phones; the same shot run here gives the same recording; the square itself carries no recording; a bad shot is refused', async () => {
  const a = await player('Golf_A'), b = await player('Golf_B');
  const g = await pairUp(a, b);
  let dealt;
  await rewrite(g.id, full => {
    full.squares.forEach((sq, i) => { sq.owner = null; sq.mini = E.newMini(['golf', 'pool', 'bowling'][i % 3], E.makeRng('phys' + i)); });
    full.turn = 'X'; full.lock = null; full.winner = null;
    dealt = JSON.parse(JSON.stringify(full.squares.map(sq => sq.mini)));
  });
  const move = (side, sq, mv) => g[side].call('move', { game: g.id, square: sq, move: mv });
  for (const bad of [{ aim: 9, power: 0.5 }, { aim: 0, power: 1.5 }, { aim: 0, power: -0.1 }, 'up', { aim: 'a', power: 0.5 }, null]) assert.deepEqual(await move('X', 0, bad), { ok: false, reason: 'bad' }, `refused: ${JSON.stringify(bad)}`);
  const same = (i, p, shot) => { const m = JSON.parse(JSON.stringify(dealt[i])); const r = E.applyMove(m, p, shot, E.makeRng('x')); return { m, r }; };
  // golf: X's shot from the tee
  const golf = { aim: 0.02, power: 0.8 };
  assert.equal((await move('X', 0, golf)).ok, true);
  let st = await gameState(g.id), sq = st.squares[0], entry = st.recent[st.recent.length - 1], mine = same(0, 'X', golf);
  assert.equal(sq.mini.last.by, 'X'); assert.equal(sq.mini.shots.X, 1); assert.equal(sq.mini.last.rec, undefined, 'the square carries no recording (publicMini)');
  assert.ok(entry.phys && entry.phys.rec && entry.phys.rec.frames.length > 10, 'the recording rides the entry');
  assert.deepEqual(entry.phys.rec, mine.m.last.rec, 'the same shot: the same recording here and on the server');
  assert.deepEqual(sq.mini.balls, mine.m.balls); assert.deepEqual(entry.phys.events, mine.m.last.events);
  assert.equal(st.turn, mine.r.outcome === 'win' ? st.turn : 'O');
  // bowling: O rolls; the pins go on O's total, the rack is fresh next time
  const roll = { aim: -0.01, power: 0.9 };
  assert.equal((await move('O', 2, roll)).ok, true);
  st = await gameState(g.id); sq = st.squares[2]; entry = st.recent[st.recent.length - 1]; mine = same(2, 'O', roll);
  assert.equal(sq.mini.pins.O, mine.m.pins.O); assert.ok(sq.mini.pins.O > 0, `pins down (${sq.mini.pins.O})`); assert.equal(sq.mini.rolls.O, 1);
  assert.deepEqual(entry.phys.rec, mine.m.last.rec); assert.equal(entry.phys.knocked, mine.m.last.knocked); assert.deepEqual(entry.phys.down, mine.m.last.down);
  assert.equal(st.recent[st.recent.length - 2].phys.rec, null, 'the entry before it has let its recording go (the record stays small)');
  if (mine.r.again) {                                             // pins left standing: the frame's second roll, O's again on the same square
    assert.equal(st.lock, 2, 'O rolls again at the standing pins');
    const roll2 = { aim: 0.01, power: 0.85 };
    assert.equal((await move('O', 2, roll2)).ok, true);
    const r2 = E.applyMove(mine.m, 'O', roll2, E.makeRng('x'));
    st = await gameState(g.id); sq = st.squares[2]; entry = st.recent[st.recent.length - 1];
    assert.equal(sq.mini.pins.O, mine.m.pins.O); assert.deepEqual(entry.phys.rec, mine.m.last.rec, 'the second roll: the same standing pins, the same recording');
    assert.equal(r2.again, undefined, 'the frame is over'); assert.equal(st.lock, null);
  }
  assert.equal(st.turn, 'X');
  // pool: X shoots; whatever went down, the rules here and there agree
  const shot = { aim: -0.12, power: 0.55 };
  assert.equal((await move('X', 1, shot)).ok, true);
  st = await gameState(g.id); sq = st.squares[1]; entry = st.recent[st.recent.length - 1]; mine = same(1, 'X', shot);
  assert.deepEqual(sq.mini.balls, mine.m.balls); assert.deepEqual(sq.mini.down, mine.m.down); assert.deepEqual(sq.mini.pocketed, mine.m.pocketed);
  assert.deepEqual(entry.phys.rec, mine.m.last.rec);
  assert.equal(st.lock, mine.r.again ? 1 : null, 'an own ball down: X shoots again, on the same square');
  assert.ok(JSON.stringify(st).length < 120000, `the record stays small (${JSON.stringify(st).length} bytes)`);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  await recorded(g.id);
});

test('Risky Spins tuning (config/wheels): public to read, the admin alone sets it, within bounds; the server deals and spins Risky Spins squares by it', async () => {
  const cur = { client: { v: E.CLIENT_VERSION, p: 'web' } };   // (Risky Spins with skulls: 1.2.0 and later)
  const boss = await player('WheelBoss'), a = await player('Wheel_A', cur), b = await player('Wheel_B', cur);
  const script = (...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'make-admin.js'), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  assert.match(await script('WheelBoss', 'grant'), /WheelBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  const cfg = { target: 24, lowSkulls: 1, midSkulls: 2, highSkulls: 5, lowLo: 1, lowHi: 3, midLo: 2, midHi: 6, highLo: 4, tensMin: 2, tensMax: 2, gap: 0.4 };
  await denied(a.write('config/wheels', cfg), 'a player setting the difficulty');
  await boss.write('config/wheels', cfg);
  assert.deepEqual(await a.read('config/wheels'), cfg, 'everyone can read it');
  assert.equal((await fetch(`http://${DB_HOST}/config/wheels/target.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/wheels', Object.assign({}, cfg, { target: 200 })), 'a target off its range');
  await denied(boss.write('config/wheels', Object.assign({}, cfg, { highSkulls: 9 })), 'more skulls than a wheel allows');
  await denied(boss.write('config/wheels', Object.assign({}, cfg, { midHi: 20 })), 'a medium value off its range');
  await denied(boss.write('config/wheels', Object.assign({}, cfg, { smallMax: 2 })), 'the old settings');
  await denied(boss.write('config/wheels/huge', 1), 'anything else');
  // a match dealt with only Risky Spins released: every square carries the config (read before dealing; kept 20 s)
  await Promise.all(E.TYPES.map(t => boss.write(`releases/${t}`, t === 'wheels')));
  let g;
  try {
    await new Promise(r => setTimeout(r, 21000));
    g = await pairUp(a, b);
  } finally { await Promise.all(E.TYPES.map(t => boss.write(`releases/${t}`, null))); }
  const st = await gameState(g.id);
  assert.ok(st.squares.every(q => q.mini.type === 'wheels'), 'only the released game');
  for (const q of st.squares) {
    assert.equal(q.mini.target, 24, 'dealt with the admin\'s target');
    assert.deepEqual(E.wheelsCheck(q.mini.wheels, cfg), [], 'and wheels within the admin\'s settings');
    assert.equal(E.skullsOf(q.mini.wheels.high), 5); assert.equal(q.mini.wheels.high.filter(v => v === 10).length, 2, 'two 10s');
  }
  // a spin over the server: the server's spin, from the square's wheels, into the pot (a skull: the pot lost, the turn over)
  const turn = st.turn;
  assert.deepEqual(await g[turn].call('move', { game: g.id, square: 4, move: 'spin' }), { ok: false, reason: 'bad' }, 'not a wheel');
  assert.equal((await g[turn].call('move', { game: g.id, square: 4, move: 'low' })).ok, true);
  const after = (await gameState(g.id)).squares[4].mini;
  assert.equal(after.wheels.low[after.last.seg], after.last.v, `the low wheel's segment it stopped on (${JSON.stringify(after.last)})`);
  assert.equal(after.pts[turn], 0, 'a spin never touches the score');
  if (after.last.v === E.SKULL) assert.equal(after.turn, null); else assert.deepEqual([after.turn.by, after.turn.pot], [turn, after.last.v]);
  await boss.write('config/wheels', null);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  assert.match(await script('WheelBoss', 'revoke'), /no longer an admin/);
});
test('Odd One Out tuning (config/oddone): public to read, the admin alone sets it, within bounds; the server draws new grids by it', async () => {
  const boss = await player('OddBoss'), a = await player('Odd_A'), b = await player('Odd_B');
  assert.match(await runScript('make-admin.js', 'OddBoss', 'grant'), /OddBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  const cfg = { d1: 7, d2: 3, d3: 1.5 };
  await denied(a.write('config/oddone', cfg), 'a player setting the difficulty');
  await boss.write('config/oddone', cfg);
  assert.deepEqual(await a.read('config/oddone'), cfg, 'everyone can read it');
  assert.equal((await fetch(`http://${DB_HOST}/config/oddone/d1.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/oddone', Object.assign({}, cfg, { d1: 40 })), 'a difference off its range');
  await denied(boss.write('config/oddone', Object.assign({}, cfg, { d2: 'small' })), 'not a number');
  await denied(boss.write('config/oddone/other', 1), 'anything else');
  await new Promise(r => setTimeout(r, 21000));                 // (the server keeps the config 20 s)
  const g = await pairUp(a, b);
  await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini('oddone', E.makeRng('srv-odd')); full.turn = 'X'; full.lock = null; });
  const sec = JSON.parse(await get(`games/${g.id}/sec`)), wrong = (sec[4].pos.X + 1) % 9;
  assert.equal((await g.X.call('move', { game: g.id, square: 4, move: wrong })).ok, true);
  const grid = (await gameState(g.id)).squares[4].mini.grid.X, hsl = c => c.match(/hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)/).slice(1).map(Number);
  const d = E.oddDelta(hsl(grid.base), hsl(grid.odd));
  assert.ok(Math.abs(d - 7) < 0.25, `the next grid (level 1, by the server) at the admin's difference: ${d.toFixed(2)}`);
  await boss.write('config/oddone', null);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  assert.match(await runScript('make-admin.js', 'OddBoss', 'revoke'), /no longer an admin/);
});

test('Headcount, Flash and Snapshot tuning (config/headcount, config/flash, config/snapshot): public to read, the admin alone sets them, within bounds; the server judges each answer and draws the next round by them', async () => {
  const boss = await player('AttBoss'), a = await player('Att_A'), b = await player('Att_B');
  assert.match(await runScript('make-admin.js', 'AttBoss', 'grant'), /AttBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  const head = Object.assign({}, E.HEAD_DEFAULTS, { n1lo: 4, n1hi: 4, cross1: 2500 }), flash = { n1: 6, n2: 7, n3: 9, ms1: 1200, ms2: 600, ms3: 450 }, snap = Object.assign({}, E.SNAP_DEFAULTS, { c1: 3, r1: 4, k1: 5, show: 4000, wait: 2000 });
  for (const [k, cfg] of [['headcount', head], ['flash', flash], ['snapshot', snap]]) {
    await denied(a.write(`config/${k}`, cfg), `${k}: a player setting the difficulty`);
    await boss.write(`config/${k}`, cfg);
    assert.deepEqual(await a.read(`config/${k}`), cfg, `${k}: everyone can read it`);
    await denied(boss.write(`config/${k}/other`, 1), `${k}: anything else`);
  }
  assert.equal((await fetch(`http://${DB_HOST}/config/flash/n1.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/headcount', Object.assign({}, head, { cross1: 99999 })), 'a crossing time off its range');
  await denied(boss.write('config/flash', Object.assign({}, flash, { ms2: 'fast' })), 'not a number');
  await denied(boss.write('config/snapshot', Object.assign({}, snap, { show: 0 })), 'no time on show');
  await new Promise(r => setTimeout(r, 21000));                 // (the server keeps the config 20 s)
  const g = await pairUp(a, b);
  for (const [type, wrongOf, check] of [
    ['headcount', r => E.attTruth('headcount', r) + 1, r => { assert.equal(E.attTruth('headcount', r), 4, 'Headcount: the admin\'s count (decoys aside)'); assert.ok(r.items.every(it => { const m = it.k.includes('mouse') ? 0.85 : 1; return it.d >= Math.round(2500 * 0.85 * m) && it.d <= Math.round(2500 * 1.15 * m); }), 'and crossing time (about even at level 1; mice a little quicker)'); }],
    ['flash', r => (r.ans + 1) % 4, r => { assert.equal(r.items.length, 6, 'Flash: the admin\'s number of items'); assert.equal(r.ms, 1200, 'and time per item'); }],
    ['snapshot', r => E.attWrong('snapshot', r, E.makeRng('w')), r => { assert.deepEqual([r.c, r.r, r.cells.length, r.show, r.wait], [3, 4, 5, 4000, 2000], 'Snapshot: the admin\'s grid, cells, time on show and countdown'); }],
  ]) {
    await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini(type, E.makeRng('srv-' + type)); full.turn = 'X'; full.lock = null; });
    // the round is the server's until Start (security review F3): the public state shows its frame alone; Start hands it over, timed from then
    assert.equal((await gameState(g.id)).squares[4].mini.round.X.hidden, true, `${type}: the round hidden until Start`);
    const r0 = (await fullOf(g.id)).squares[4].mini.round.X;
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: E.attTruth(type, r0) })).reason, 'start', `${type}: no answer before Start`);
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: 'auto' })).reason, 'auto', `${type}: a timeout is never a phone's to play`);
    assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'start' })).ok, false, 'Start: only the player to move');
    const sx = await g.X.call('move', { game: g.id, square: 4, kind: 'start' });
    assert.equal(sx.ok, true); assert.deepEqual(sx.round, r0, `${type}: Start hands the round over`);
    const stS = await gameState(g.id);
    assert.equal(stS.lock, 4, `${type}: Start holds the player to the square on the server`);
    assert.deepEqual(stS.squares[4].mini.round.X, r0, 'and the record shows it from then on'); assert.equal(stS.squares[4].mini.round.O.hidden, true, 'the other player\'s not');
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: type === 'flash' ? 7 : type === 'headcount' ? -1 : [99] })).ok, false, `${type}: an answer that cannot be is refused`);
    assert.equal((await g.X.call('move', { game: g.id, square: 2, kind: 'start' })).ok, false, 'no second round elsewhere');
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: wrongOf(r0) })).ok, true);
    assert.equal((await gameState(g.id)).lock, null, 'answered: the hold is over');
    let m = (await gameState(g.id)).squares[4].mini;
    assert.deepEqual([m.right.X, m.last.correct, m.last.by], [0, false, 'X'], `${type}: wrong, no step`);
    assert.deepEqual(m.last.truth, E.attTruth(type, r0), 'the right answer, for the result');
    assert.equal(m.round.X.hidden, true, 'the next round: the server\'s until its Start');
    const r1 = (await fullOf(g.id)).squares[4].mini.round.X;
    check(r1);
    const so = await g.O.call('move', { game: g.id, square: 4, kind: 'start' });
    assert.equal(so.ok, true);
    assert.equal((await g.O.call('move', { game: g.id, square: 4, move: E.attTruth(type, so.round) })).ok, true);
    m = (await gameState(g.id)).squares[4].mini;
    const fullB = (await fullOf(g.id)).squares[4].mini;
    assert.deepEqual([m.right.O, m.last.correct, fullB.round.O.level], [1, true, 1], `${type}: right, a step up and the next level`);
    assert.deepEqual(fullB.round.X, r1, 'the other player\'s round untouched');
  }
  for (const k of ['headcount', 'flash', 'snapshot']) await boss.write(`config/${k}`, null);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  assert.match(await runScript('make-admin.js', 'AttBoss', 'revoke'), /no longer an admin/);
});

test('Sky Hop, Scoop Stack and Pinball over the server: the tuning is public, the admin alone sets it, within bounds; Start holds the player; an attempt is played through again (or its recording checked) and against the clock; a faked or too-long one is refused', async () => {
  const boss = await player('FingBoss'), a = await player('Fing_A'), b = await player('Fing_B');
  assert.match(await runScript('make-admin.js', 'FingBoss', 'grant'), /FingBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  const cfgs = { skyhop: Object.assign({}, E.HOP_DEFAULTS, { target: 300 }), scoop: Object.assign({}, E.SCOOP_DEFAULTS, { target: 20 }), pinball: Object.assign({}, E.PINB_DEFAULTS, { size: 1.5 }) };
  for (const [k, cfg] of Object.entries(cfgs)) {
    await denied(a.write(`config/${k}`, cfg), `${k}: a player setting the difficulty`);
    await boss.write(`config/${k}`, cfg);
    assert.deepEqual(await a.read(`config/${k}`), cfg, `${k}: everyone can read it`);
    await denied(boss.write(`config/${k}/other`, 1), `${k}: anything else`);
  }
  assert.equal((await fetch(`http://${DB_HOST}/config/skyhop/target.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/skyhop', Object.assign({}, cfgs.skyhop, { target: 99999 })), 'a height off its range');
  await denied(boss.write('config/scoop', Object.assign({}, cfgs.scoop, { cone: 'fast' })), 'not a number');
  // Bowling's two taps' speeds (config/bowling): the same, in its own range
  await denied(a.write('config/bowling', E.BOWL_DEFAULTS), 'bowling: a player setting its speeds');
  await boss.write('config/bowling', E.BOWL_DEFAULTS);
  assert.deepEqual(await a.read('config/bowling'), E.BOWL_DEFAULTS, 'bowling: everyone can read it');
  await denied(boss.write('config/bowling', { aimMs: 100, meterMs: 600 }), 'bowling: faster than its range');
  await denied(boss.write('config/bowling/other', 500), 'bowling: anything else');
  await boss.write('config/bowling', null);
  for (const k of Object.keys(cfgs)) await boss.write(`config/${k}`, null);
  const g = await pairUp(a, b);
  const at = (type, mini, p) => (type === 'skyhop' ? mini.height[p] : type === 'scoop' ? mini.stack[p].length : mini.lit[p].filter(Boolean).length);
  for (const type of ['skyhop', 'scoop', 'pinball']) {
    // the turn began long ago (so a real attempt is within the time it has lasted)
    await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini(type, E.makeRng('srv-' + type)); full.turn = 'X'; full.lock = null; full.timer.deadline = Date.now() + 5000; });
    let mini = (await gameState(g.id)).squares[4].mini;
    // the computer's attempt as a phone would send it: Sky Hop and Scoop Stack their inputs; Pinball its inputs too (the log), never a recording (the server plays the ball through again and keeps its own)
    const attempt = (p, seed) => { if (type !== 'pinball') return { move: E.fingAi(mini, p, E.makeRng(seed)) }; const a = E.PHYSICS.lib.pinAi(E.PHYSICS.lib.pinTable(mini), mini.cfg, mini.lit[p], E.makeRng(seed)); return { move: { hits: a.result.hits, ms: a.result.ms, end: a.result.end, log: a.log, steps: a.steps }, rec: a.result.rec }; };
    const { move: real, rec: realRec } = attempt('X', 'srv-ai-' + type);
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: { fing: true } })).reason, 'bad', `${type}: the computer's placeholder is no attempt`);
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: 'auto' })).reason, 'auto', `${type}: a timed-out attempt is the server's to make`);
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: real })).reason, 'start', `${type}: no attempt before Start`);
    assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'start' })).ok, false, 'Start: only the player to move');
    assert.equal((await g.X.call('move', { game: g.id, square: 4, kind: 'start' })).ok, true);
    assert.equal((await gameState(g.id)).lock, 4, `${type}: Start holds the player to the square on the server`);
    assert.equal((await g.X.call('move', { game: g.id, square: 2, kind: 'start' })).ok, false, 'no second attempt elsewhere');
    await rewrite(g.id, full => { full.squares[4].mini.started.X = Date.now() - 60000; });   // (Start was a minute ago: a real attempt fits the time since)
    const fake = type !== 'pinball' ? Object.assign({}, real, { steps: real.steps + 240 }) : { hits: real.hits, ms: real.ms, end: real.end, rec: realRec };
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: fake })).reason, type !== 'pinball' ? 'replay' : 'log', `${type}: ${type !== 'pinball' ? 'more than the attempt did' : 'a recording without the inputs'} is refused`);
    assert.equal((await g.X.call('move', { game: g.id, square: 4, move: real })).ok, true, `${type}: the real attempt goes in`);
    let st = await gameState(g.id);
    mini = st.squares[4].mini;
    assert.equal(st.lock, null, 'the hold is over');
    assert.ok(at(type, mini, 'X') > 0 || real.end !== 'top', `${type}: progress kept (${at(type, mini, 'X')})`);
    assert.equal(mini.last.by, 'X');
    assert.ok(mini.last.log === real.log && (type !== 'pinball' || (mini.last.rec === undefined && mini.last.diff === undefined)), 'the inputs ride the move, for the other phone\'s replay (Pinball: the ball the server played through again from them agreed with the phone\'s)');
    assert.equal(mini.started.X, null, 'the attempt in: the next needs its own Start');
    // O's turn, just begun: an attempt longer than the time since Start is refused
    if (st.turn === 'O' && !st.squares[4].owner) {
      assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'start' })).ok, true);
      const { move: long } = attempt('O', 'srv-long-' + type), ms = type === 'pinball' ? (long.steps / E.PHYSICS.lib.PIN.hz) * 1000 : long.steps * E.FING.step * 1000;
      if (ms > E.FING.slackMs + 3000) assert.equal((await g.O.call('move', { game: g.id, square: 4, move: long })).reason, 'fast', `${type}: ${Math.round(ms)} ms of attempt a second or two after Start`);
      await rewrite(g.id, full => { full.turn = 'X'; full.lock = null; });
    }
  }
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  assert.match(await runScript('make-admin.js', 'FingBoss', 'revoke'), /no longer an admin/);
});

test('Trivia over the server: a new question is face down (the question itself only in the hidden node); the player to move turns it up, and is then held to the square; the pick made', async () => {
  const a = await player('Triv_A'), b = await player('Triv_B'), g = await pairUp(a, b);
  E.setTriviaBank(require('../../trivia.json'));
  await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini('trivia', E.makeRng('srv-t')); E.triviaDeal(full, full.squares[4], E.makeRng('srv-tq')); full.squares[2].owner = null; full.squares[2].mini = E.newMini('ttt', E.makeRng('t')); full.turn = 'X'; full.lock = null; });
  let st = await gameState(g.id), sec = JSON.parse(await get(`games/${g.id}/sec`));
  assert.deepEqual(st.squares[4].mini.ask, { down: true, n: 4 }, 'face down for the phones');
  assert.ok(sec[4].ask.q && !JSON.stringify(st).includes(sec[4].ask.q), 'the question kept apart');
  assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'reveal' })).reason, 'turn', 'only the player to move');
  const seq0 = st.seq;
  assert.equal((await g.X.call('move', { game: g.id, square: 4, kind: 'reveal' })).ok, true);
  st = await gameState(g.id);
  assert.deepEqual([st.squares[4].mini.shown, st.squares[4].mini.ask.q, st.lock, st.turn, st.seq], [true, sec[4].ask.q, 4, 'X', seq0], 'up for both, X held to it, the same turn');
  assert.equal((await g.X.call('move', { game: g.id, square: 2, move: 0 })).reason, 'locked', 'no other square this turn');
  const wrong = (sec[4].answer + 1) % 4;
  assert.equal((await g.X.call('move', { game: g.id, square: 4, move: wrong })).ok, true);
  st = await gameState(g.id);
  assert.deepEqual([st.squares[4].mini.crossed, st.squares[4].mini.shown, st.squares[4].mini.last.fresh, st.lock, st.turn], [[wrong], true, true, null, 'O'], 'crossed out, still up, the turn passed');
  assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'reveal' })).reason, 'shown', 'up already: nothing to reveal');
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
});

test('turn time over the server: 30 s a turn; opening a 60 s game (a runner) gives the turn 60 s from its start and holds it there; a 30 s game or the other player changes nothing; the deadline sweep goes by it', async () => {
  const a = await player('Turn_A'), b = await player('Turn_B'), g = await pairUp(a, b);
  assert.equal((await gameState(g.id)).timer.limit, 30);
  const t0 = Date.now();
  await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini('dash', E.makeRng('srv-d')); full.squares[2].owner = null; full.squares[2].mini = E.newMini('ttt', E.makeRng('t')); full.turn = 'X'; full.lock = null; full.lockBy = null; Object.assign(full.timer, { for: 'X', secs: null, startBy: null, deadline: t0 + 30000 }); });
  assert.equal((await g.X.call('move', { game: g.id, square: 2, kind: 'open' })).reason, 'same', 'a 30 s game: the turn keeps its 30 s');
  assert.equal((await g.O.call('move', { game: g.id, square: 4, kind: 'open' })).reason, 'turn', 'only the player on the move');
  assert.equal((await g.X.call('move', { game: g.id, square: 4, kind: 'open' })).ok, true);
  const st = await gameState(g.id);
  assert.deepEqual([st.lock, st.lockBy, st.timer.secs, st.timer.deadline], [4, 'open', 60, t0 + 60000], 'held to the runner, 60 s from the turn\'s start');
  assert.equal(await get(`games/${g.id}/dl`), t0 + 60000, 'the deadline sweep goes by it');
  assert.equal((await g.X.call('move', { game: g.id, square: 2, move: 4 })).reason, 'locked', 'no move elsewhere once opened');
  assert.equal((await g.X.call('move', { game: g.id, square: 4, kind: 'open' })).reason, 'same', 'once a turn');
});

test('Bullseye tuning (config/bulls): public to read, the admin alone sets it, within bounds; the server deals new Bullseye squares by it', async () => {
  const boss = await player('BullBoss'), a = await player('Bull_A'), b = await player('Bull_B');
  const script = (...args) => new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'make-admin.js'), ...args],
    { env: Object.assign({}, process.env, { TTC_PROJECT: PROJECT, GCLOUD_PROJECT: PROJECT }) }, (e, out) => (e ? reject(new Error(out || e.message)) : resolve(out))));
  assert.match(await script('BullBoss', 'grant'), /BullBoss is now the admin/);
  await boss.auth.currentUser.getIdToken(true);
  const cfg = { board: 30, mid: 15, bull: 6, sweep: 900, ramp: 1.2 };
  await denied(a.write('config/bulls', cfg), 'a player setting the difficulty');
  await boss.write('config/bulls', cfg);
  assert.deepEqual(await a.read('config/bulls'), cfg, 'everyone can read it');
  assert.equal((await fetch(`http://${DB_HOST}/config/bulls/board.json?ns=${NS}`)).status, 200, 'without a login too');
  await denied(boss.write('config/bulls', Object.assign({}, cfg, { board: 50 })), 'a board off its range');
  await denied(boss.write('config/bulls', Object.assign({}, cfg, { bull: 15, mid: 15 })), 'a bullseye as big as the inner ring');
  await denied(boss.write('config/bulls', Object.assign({}, cfg, { mid: 'wide' })), 'a ring that is not a number');
  await denied(boss.write('config/bulls', Object.assign({}, cfg, { sweep: 100 })), 'a sweep off its range');
  await denied(boss.write('config/bulls', Object.assign({}, cfg, { ramp: 3 })), 'a speed-up off its range');
  await denied(boss.write('config/bulls/other', 1), 'anything else');
  // a new match: its Bullseye squares carry the config (the server reads it before dealing; it keeps it 20 s)
  await new Promise(r => setTimeout(r, 21000));
  const g = await pairUp(a, b);
  const st = await gameState(g.id);
  const bulls = st.squares.filter(q => q.mini.type === 'bullseye');
  for (const q of bulls) assert.deepEqual(q.mini.cfg, cfg, 'dealt with the admin\'s values');
  // a throw over the server: where the two lines stopped, { x, y }; where it lands and what it scores are the server's
  let i = st.squares.findIndex(q => q.mini.type === 'bullseye');
  if (i < 0) { await rewrite(g.id, full => { full.squares[4].owner = null; full.squares[4].mini = E.newMini('bullseye', E.makeRng('srv-b')); full.turn = 'X'; full.lock = null; }); i = 4; }
  const before = (await gameState(g.id)).squares[i].mini, turn = (await gameState(g.id)).turn;
  const mv = E.bullsAimAt(E.BULLS.at[0], E.BULLS.at[1]);
  assert.equal((await g[turn].call('move', { game: g.id, square: i, move: mv })).ok, true);
  const after = (await gameState(g.id)).squares[i].mini;
  assert.equal(after.last.pts, 3, 'dead centre: the bullseye'); assert.equal(after.n, (before.n || 0) + 1); assert.deepEqual(after.darts[after.darts.length - 1], [turn, after.last.x, after.last.y], 'the dart stays in the board');
  assert.deepEqual(await g[turn === 'X' ? 'O' : 'X'].call('move', { game: g.id, square: i, move: { aim: 0, power: 0.5 } }), { ok: false, reason: 'bad' }, 'the flick\'s throw is refused');
  await boss.write('config/tune/bullseye', null);
  await boss.write('config/bulls', null);
  assert.equal((await g.O.call('resign', { game: g.id })).ok, true);
  assert.match(await script('BullBoss', 'revoke'), /no longer an admin/);
});

/* ===================================== match logs ===================================== */
// functions/matchLogRules.js: every online match's log, written by the server (Find Match moves, a friend
// room's record, presence) and by the phones through devlog (a report, an mlog event); the admin alone reads
// them; a log 30 days past its last event is deleted by the sweep.
test('match logs: a Find Match game (its start, a refused move with its reason, the moves, the end), a friend room (start, moves, a phone dropping off and back, the end), a report; admin-only; deleted after 30 days', async () => {
  const a = await player('LogAnn'), b = await player('LogBob');
  const g = await pairUp(a, b);
  await nearWin(g.id, 'X');
  const notYours = await g.O.call('move', { game: g.id, square: 2, move: 2 });
  assert.equal(notYours.ok, false, "O's move on X's turn: refused");
  assert.equal((await g.X.call('move', { game: g.id, square: 2, move: 2 })).ok, true);
  await recorded(g.id);
  const key = 'm' + g.id;
  const ix = await until(() => get(`matchLogIndex/${key}`), 10000, "the game's log");
  assert.deepEqual([ix.mode, ix.players.X.uid, ix.players.O.uid], ['match', g.X.uid, g.O.uid]);
  const evs = Object.values(await until(async () => { const v = await get(`matchLogs/${key}`); return v && Object.values(v).some(e => e.k === 'end') ? v : null; }, 10000, 'the end in the log')).sort((x, y) => x.t - y.t);
  const ks = evs.map(e => e.k);
  assert.equal(ks[0], 'start');
  const rej = evs.find(e => e.k === 'reject');
  assert.ok(rej && rej.s === 'O' && rej.why === notYours.reason, `the refused move and why (${JSON.stringify(rej)})`);
  assert.ok(evs.some(e => e.k === 'move' && e.s === 'X' && e.q === 2 && e.g === 'ttt'), 'the winning move');
  assert.equal(evs.find(e => e.k === 'end').w, 'X');
  assert.ok(evs.every(e => Number.isFinite(e.t) && e.src === 'srv'));

  // a friend room's match: the server's log (mode friend, the room), moves, a phone off and on again, the end
  const host = await player('LogHost'), guest = await player(null, { anonymous: true }); guest.name = 'G';
  const fr = await friendRoom(host, guest, { games: only('hilo'), timer: 0 });
  const code = fr.code, fkey = 'm' + fr.id;
  const logged = k => until(async () => { const v = await get(`matchLogs/${fkey}`); return v && Object.values(v).some(e => e.k === k) ? v : null; }, 10000, `${k} in the log`);
  await logged('start');
  await guest.write(`gpresence/${fr.id}/O`, { online: true, away: false, at: Date.now() }); await logged('online');   // (each logged before the next: the emulator's triggers can overlap)
  await guest.write(`gpresence/${fr.id}/O`, { online: false, at: Date.now() }); await logged('offline');
  await guest.write(`gpresence/${fr.id}/O`, { online: true, away: false, at: Date.now() });
  const fsec = JSON.parse(await get(`games/${fr.id}/sec`));
  for (const i of [0, 1, 2]) { await rewrite(fr.id, f => { f.turn = 'O'; f.lock = null; }); assert.equal((await guest.call('move', { game: fr.id, square: i, move: fsec[i].target })).ok, true); }
  const fev = Object.values(await until(async () => { const v = await get(`matchLogs/${fkey}`); return v && Object.values(v).some(e => e.k === 'end') && Object.values(v).some(e => e.k === 'reconnect') ? v : null; }, 15000, "the friend match's log")).sort((x, y) => x.t - y.t);
  const fk = fev.map(e => e.k);
  assert.equal(fk[0], 'start');
  for (const k of ['online', 'offline', 'reconnect', 'move', 'end']) assert.ok(fk.includes(k), `${k} in ${fk}`);
  assert.equal(fev.filter(e => e.k === 'move').length, 3);
  const fix = await get(`matchLogIndex/${fkey}`);
  assert.deepEqual([fix.mode, fix.room, fix.players.X.name, fix.players.O.uid], ['friend', code, 'LogHost', guest.uid]);

  // a phone's report (and an mlog event) through devlog: the match flagged, the moment stamped
  const dev = 'dlogtest0123456789abcdef';
  assert.equal((await guest.call('devlog', { dev, ev: 'report', o: 'rep0000001', g: fkey, mode: 'friend', note: 'The board froze', v: 'abc1234', s: 'O' })).ok, true);
  assert.equal((await guest.call('devlog', { dev, ev: 'mlog', o: 'mlg0000001', g: fkey, mode: 'friend', e: { k: 'reject', q: 3, why: 'turn' }, v: 'abc1234', s: 'O' })).ok, true);
  const rix = await until(async () => { const v = await get(`matchLogIndex/${fkey}`); return v && v.reported ? v : null; }, 10000, 'the match flagged');
  assert.deepEqual([rix.note, rix.reports, rix.vers], ['The board froze', 1, 'abc1234']);
  const after = Object.values(await get(`matchLogs/${fkey}`));
  assert.ok(after.some(e => e.k === 'report' && e.note === 'The board froze' && e.s === 'O' && e.dev), 'the report in the log');
  assert.ok(after.some(e => e.k === 'reject' && e.src === 'cli' && e.why === 'turn'), "the phone's own event");
  assert.equal(await get(`devlog/${S.devHash(dev)}/lmlg0000001`), null, "an mlog event is for the match's log only");
  // the phone's sound going down (devlog audio): in the device's log and the match's
  assert.equal((await guest.call('devlog', { dev, ev: 'audio', o: 'aud0000001', g: fkey, mode: 'friend', msg: 'state interrupted', v: 'abc1234', s: 'O' })).ok, true);
  assert.equal((await get(`devlog/${S.devHash(dev)}/aaud0000001`)).msg, 'state interrupted');
  await until(async () => Object.values(await get(`matchLogs/${fkey}`)).some(e => e.k === 'audio' && e.msg === 'state interrupted' && e.s === 'O') || null, 10000, "the sound's event in the match's log");

  // the admin alone reads them; nobody writes them
  await denied(guest.read(`matchLogs/${fkey}`), 'a player reading a match log');
  await denied(guest.read('matchLogIndex'), 'a player reading the index');
  await denied(guest.write(`matchLogIndex/${fkey}/reported`, null), 'a player clearing a report');

  // 30 days after its last event: deleted by the sweep
  await patch(`matchLogIndex/${fkey}`, { last: Date.now() - 31 * 86400000 });
  await sweep();
  assert.equal(await get(`matchLogIndex/${fkey}`), null);
  assert.equal(await get(`matchLogs/${fkey}`), null);
  assert.ok(await get(`matchLogIndex/${key}`), 'a recent one stays');
});

// Find Match is Super Chaos, run by the server (core/scgame.js): every move a request checked and made there,
// every secret and every draw the server's, each side shown only its own square until the recap; the round
// settled once both are in, or at the deadline (a side not in misses the round); the next round begun once
// both phones are through the recap (a bot is at once); the result on both Find Match records, in the history and the stats; a lone
// searcher given a bot that plays by the computer's Super Chaos play, counted apart.
const scRig = async (id, minis) => {   // the match's squares set as given (the rest Higher/Lower squares nobody plays), on the server's record and what the phones see
  const g = await get(`games/${id}`), full = JSON.parse(g.sec.full), prog = JSON.parse(g.sec.prog);
  full.squares = Array.from({ length: 9 }, (_, i) => ({ owner: null, mini: minis[i] || { type: 'hilo', target: 20, lo: 1, hi: 30, guesses: [] }, mv: { X: 0, O: 0 } }));
  const rec = { full, prog };
  await patch(`games/${id}`, { 'sec/full': JSON.stringify(full), 'pub/state': JSON.stringify(E.scPublicState(rec)), 'sides/X': JSON.stringify(E.scSideView(rec, 'X')), 'sides/O': JSON.stringify(E.scSideView(rec, 'O')) });
};
const scPast = async id => {           // the round's deadline moved back past its grace (as time would)
  const g = await get(`games/${id}`), full = JSON.parse(g.sec.full), st = JSON.parse(g.pub.state), dl = Date.now() - E.SC_ONLINE.graceMs - 1000;
  full.sc.deadline = dl; st.sc.deadline = dl;
  await patch(`games/${id}`, { 'sec/full': JSON.stringify(full), 'pub/state': JSON.stringify(st), 'pub/deadline': dl, dl: dl + E.SC_ONLINE.graceMs });
};
const scState = async id => JSON.parse(await get(`games/${id}/pub/state`));
test('Super Chaos Find Match, two clients: paired into a match the server runs; a move a request at a time, checked, hidden; the round settled once both are in, the recap for both; the deadline: a missed round; the next round begun once both are through the recap; the win recorded as Find Match', async () => {
  await clearQueue();
  const a = await player('ScAnn'), b = await player('ScBob'), c = await player('ScCal');
  let ra = { status: 'searching' }, rb = ra;
  for (let k = 0; k < 20 && (ra.status !== 'matched' || rb.status !== 'matched'); k++) [ra, rb] = await Promise.all([a.call('findMatch', { mode: 'chaos' }), b.call('findMatch', { mode: 'chaos' })]);
  assert.deepEqual([ra.status, rb.status], ['matched', 'matched']); assert.equal(ra.game, rb.game); assert.notEqual(ra.side, rb.side);
  const id = ra.game, by = { [ra.side]: a, [rb.side]: b }, X = by.X, O = by.O;
  const pub = await X.read(`games/${id}/pub`);
  assert.deepEqual([pub.chaos, pub.queue, pub.mode, pub.timer, pub.status, pub.round], [true, 'chaos', 'match', 0, 'playing', 1]);
  assert.deepEqual(await get(`active/${X.uid}`), { game: id, side: 'X', queue: 'chaos', mode: 'match' });
  assert.deepEqual(await get(`queue/chaos`), null, 'out of the queue');
  const st0 = JSON.parse(pub.state);
  assert.ok(st0.sc && st0.sc.online && st0.sc.round === 1 && st0.sc.deadline > Date.now() + 60000, 'round 1 timed from the server, with a grace for the intro');
  assert.ok(st0.squares.every(q => E.scTypes().includes(q.mini.type)), 'Super Chaos games only');
  assert.ok(st0.squares.every(q => !E.FIND_MATCH_HOLD.includes(q.mini.type)), 'none of the games held back from Find Match (Shell Game)');
  const full0 = JSON.parse(await get(`games/${id}/sec/full`));
  assert.ok(st0.squares.every((q, i) => { const sec = E.secretOf(full0.squares[i].mini); return !sec || Object.keys(sec).every(k => q.mini[k] === undefined || JSON.stringify(q.mini[k]) !== JSON.stringify(sec[k])); }), 'no secret in what the phones see');
  await denied(X.read(`games/${id}/sec`), 'the server\'s record'); await denied(X.read(`games/${id}/sides/O`), 'the other side\'s node'); await denied(c.read(`games/${id}/pub`), 'an onlooker');
  assert.equal(JSON.parse(await X.read(`games/${id}/sides/X`)).round, 1, 'its own node');
  await scRig(id, [{ type: 'wordle', word: 'CRANE', guesses: [] }, { type: 'wordle', word: 'SLATE', guesses: [] }, { type: 'wordle', word: 'BREAD', guesses: [] }, { type: 'hangman', word: 'ZEBRA', letters: [] }]);
  // round 1: X wins square 0 with a word; O's Hangman hit keeps its move going, the next letter ends it: settled
  assert.deepEqual(await c.call('scMove', { game: id, square: 0, move: 'CRANE' }), { ok: false, reason: 'not-player' }, 'an onlooker');
  const mx = await X.call('scMove', { game: id, square: 0, move: 'CRANE', rep: [[0, 'key', 'C']] });
  assert.deepEqual([mx.ok, mx.me.win, mx.moved, mx.lock, mx.resolved, mx.mini.guesses.length], [true, true, 0, null, false, 1], JSON.stringify(mx));
  assert.notEqual(mx.mini.word, 'CRANE', 'the word stays on the server');
  assert.deepEqual(await X.call('scMove', { game: id, square: 1, move: 'SLATE' }), { ok: false, reason: 'moved' }, 'one move a round');
  let st = await scState(id);
  assert.deepEqual(st.sc.moves, { X: true, O: false }); assert.equal(st.squares[0].mini.guesses.length, 0, 'nothing of X\'s move on the board yet');
  assert.equal(JSON.parse(await X.read(`games/${id}/sides/X`)).me.square, 0, 'X\'s own move, in its node');
  const o1 = await O.call('scMove', { game: id, square: 3, move: 'Z' });
  assert.deepEqual([o1.ok, o1.lock, o1.me, o1.mini.letters.length], [true, 3, null, 1], JSON.stringify(o1));
  assert.deepEqual(await O.call('scMove', { game: id, square: 4, move: 10 }), { ok: false, reason: 'locked' }, 'held to its square');
  assert.equal(JSON.parse(await O.read(`games/${id}/sides/O`)).prog.square, 3, 'its progress, for a reload');
  const o2 = await O.call('scMove', { game: id, square: 3, move: 'Q' });
  assert.ok(o2.ok && o2.me && o2.resolved, JSON.stringify(o2));
  st = await scState(id);
  assert.deepEqual([st.sc.round, st.sc.deadline, st.squares[0].owner], [2, null, 'X'], 'settled: round 2 waits for a phone through the recap');
  const rc = st.sc.recap;
  assert.deepEqual([rc.round, rc.claims.map(x => x.square + x.by), rc.mv.X.square, rc.mv.O.square, rc.mv.O.steps.length], [1, ['0X'], 0, 3, 2]);
  assert.ok(rc.at > Date.now() - 5000 && rc.mv.O.steps[1].after.word !== 'ZEBRA', 'the shared start; the recap hidden too');
  assert.deepEqual(await O.call('scMove', { game: id, square: 4, move: 10 }), { ok: false, reason: 'recap' });
  assert.deepEqual(await X.call('scBegin', { game: id }), { ok: true, begun: false }, 'X through the recap: round 2 waits for O');
  assert.equal((await scState(id)).sc.deadline, null);
  assert.deepEqual(await X.call('scBegin', { game: id }), { ok: false, reason: 'waiting' }, 'said again: nothing changes');
  assert.deepEqual(await O.call('scBegin', { game: id }), { ok: true, begun: true });
  assert.deepEqual(await X.call('scBegin', { game: id }), { ok: false, reason: 'begun' });
  st = await scState(id); assert.ok(st.sc.deadline > Date.now() + 55000, 'round 2 begun, timed from then');
  // round 2: X in, O never: the deadline past its grace: O missed the round, nothing played for O (a phone asks; the sweep would)
  assert.ok((await X.call('scMove', { game: id, square: 1, move: 'SLATE' })).me.win);
  assert.deepEqual(await X.call('scTick', { game: id }), { ok: true, settled: false }, 'too early');
  await scPast(id);
  assert.deepEqual(await X.call('scTick', { game: id }), { ok: true, settled: true });
  st = await scState(id);
  assert.deepEqual([st.sc.round, st.squares[1].owner, st.sc.recap.mv.O, st.sc.recap.missed, st.sc.miss], [3, 'X', null, ['O'], { X: 0, O: 1 }], 'O missed it: no move played for O');
  assert.deepEqual(await O.call('scBegin', { game: id }), { ok: true, begun: false });
  assert.deepEqual(await X.call('scBegin', { game: id }), { ok: true, begun: true });
  // round 3: X's third word makes the line; the match ends when O's move is in; recorded as Find Match for both
  assert.ok((await X.call('scMove', { game: id, square: 2, move: 'BREAD' })).me.win);
  const last = await O.call('scMove', { game: id, square: 4, move: 10 });
  assert.ok(last.ok && last.resolved, JSON.stringify(last));
  st = await scState(id); assert.equal(st.winner, 'X');
  assert.deepEqual(await X.call('scMove', { game: id, square: 5, move: 10 }), { ok: false, reason: 'over' });
  await recorded(id);
  const g = await get(`games/${id}`);
  assert.equal(g.pub.status, 'over'); assert.deepEqual(g.pub.result.records, { X: { wins: 1, losses: 0, draws: 0 }, O: { wins: 0, losses: 1, draws: 0 } });
  assert.deepEqual([(await get(`users/${X.uid}`)).wins, (await get(`users/${O.uid}`)).losses, await get(`active/${X.uid}`), await get(`active/${O.uid}`)], [1, 1, null, null]);
  const hx = await get(`history/${X.uid}/${id}`), ho = await get(`history/${O.uid}/${id}`);
  assert.deepEqual([hx.mode, hx.result, hx.opponent.uid, ho.mode, ho.result, JSON.parse(hx.final).squares[0].mini.word], ['match', 'win', O.uid, 'match', 'loss', 'CRANE'], 'Find Match in the history, the final board revealed');
  assert.equal((await get(`oppStats/${X.uid}/${O.uid}`)).wins, 1, 'Top opponents');
  const log = Object.values(await get(`matchLogs/m${id}`) || {}).map(e => e.k);
  for (const k of ['start', 'move', 'resolve', 'round', 'timeout', 'end']) assert.ok(log.includes(k), `${k} in the match's log (${log})`);
});
test('Super Chaos Find Match against a bot: a lone searcher who asks gets a bot; it moves by the computer\'s Super Chaos play once its think is over; the round settles; counted apart', async () => {
  await clearQueue(); await botsOn();
  const h = await player('ScSolo');
  assert.equal((await h.call('findMatch', { mode: 'chaos' })).status, 'searching');
  const r = await h.call('findMatch', { mode: 'chaos', bot: true });
  assert.equal(r.status, 'matched', 'the computer, asked for');
  const id = r.game, botSide = r.side === 'X' ? 'O' : 'X';
  const pub = await h.read(`games/${id}/pub`), bg = await get(`botGames/${id}`);
  assert.equal(pub.chaos, true); assert.deepEqual([bg.side, bg.human, bg.live], [botSide, h.uid, true]);
  assert.ok(bg.next && bg.next.round === 1 && bg.next.due > Date.now(), 'its move for round 1 planned, due after a think');
  assert.deepEqual(Object.keys(pub).sort(), ['chaos', 'created', 'deadline', 'mode', 'players', 'queue', 'round', 'state', 'status', 'timer', 'updated'], 'nothing in the game says bot');
  assert.deepEqual(await h.call('scTick', { game: id }), { ok: true, settled: false }, 'not due yet: the bot waits');
  assert.equal((await scState(id)).sc.moves[botSide], false);
  await scRig(id, [{ type: 'wordle', word: 'CRANE', guesses: [] }]);   // (the human's square, set before the bot moves: its move stands on this board)
  await patch(`botGames/${id}/next`, { due: Date.now() - 1 });
  await h.call('scTick', { game: id });
  let st = await scState(id);
  assert.equal(st.sc.moves[botSide], true, 'the bot\'s move in once due');
  const m = await h.call('scMove', { game: id, square: 0, move: 'CRANE' });
  assert.ok(m.ok && m.resolved, JSON.stringify(m));
  st = await scState(id);
  assert.equal(st.sc.round, 2); assert.ok(st.sc.recap.mv[botSide].steps.length >= 1, 'the bot\'s move, for the replay');
  assert.deepEqual(await h.call('scBegin', { game: id }), { ok: true, begun: true }, 'the bot is through the recap at once: the round begins with the human');
  assert.equal((await get(`botGames/${id}/next`)).round, 2, 'its move for round 2 planned as the round began');
  assert.equal((await h.call('resign', { game: id })).ok, true);
  await recorded(id);
  const done = await get(`botGames/${id}`);
  assert.deepEqual([done.done, done.live, done.winner], [true, undefined, botSide]);
  assert.equal((await get(`history/${h.uid}/${id}`)).mode, 'match');
  assert.deepEqual([(await factsNow())[id].m, (await factsNow())[id].w], ['bot', botSide], 'its row: a bot match, the computer the winner');
});

/* ===================================== the match clock ===================================== */
// The admin's Timer (config/timer/spec) sets Find Match's clock and the friend-game default; a match clock (chess
// style) is held by the server in server time: both phones read the same two clocks from the record, a reconnect
// too; a clock at zero loses the match ('clock'), counted under stats/timers/<code> and in the match's log.
test('match clock: the admin\'s timer for Find Match; the clocks switch on every move, the same on both phones and after a reconnect; a clock at zero loses; an admin host picks any timer, others the default', async () => {
  const a = await player('Clk_A'), b = await player('Clk_B');
  await denied(a.write('config/timer/spec', 'm3+2'), 'a player setting the timer');
  await put('config/timer', { spec: 'm3+2' });
  const g = await pairUp(a, b);
  let st = await gameState(g.id);
  assert.deepEqual([st.timer.kind, st.timer.spec, st.timer.inc, st.timer.bank], ['match', 'm3+2', 2, { X: 180000, O: 180000 }], 'Find Match plays the admin\'s match clock');
  assert.deepEqual([(await get(`games/${g.id}/pub/clock`)), (await get(`games/${g.id}/pub/timer`))], ['m3+2', 0], 'the code on the match; an older app reads no time a turn');
  await rewrite(g.id, tttBoard);
  st = await gameState(g.id);
  const p = st.turn, q = E.other(p);
  // the move: their time used comes off, the increment goes on, the other clock waits for the replay
  const t0 = Date.now();
  assert.equal((await g[p].call('move', { game: g.id, square: 4, move: 4 })).ok, true);
  const s1 = await gameState(g.id), used = 180000 - s1.timer.bank[p] + 2000;
  assert.equal(s1.timer.for, q, 'the clocks switch');
  assert.ok(used >= 0 && used < Date.now() - t0 + 30000, `their time used comes off (${used} ms, with the start's grace)`);
  assert.equal(s1.timer.bank[q], 180000, 'the other clock untouched');
  assert.equal(s1.timer.deadline, null, 'and it waits for the replay');
  assert.ok(s1.timer.startBy > Date.now(), 'its start: once the move has played back');
  // both phones, each from its own connection, read the same record: the same two clocks at any moment
  const [ra, rb] = await Promise.all([a.read(`games/${g.id}/pub/state`), b.read(`games/${g.id}/pub/state`)]);
  const ta = JSON.parse(ra).timer, tb = JSON.parse(rb).timer, when = s1.timer.startBy + 5000;
  assert.deepEqual(E.clockLeft(ta, when), E.clockLeft(tb, when));
  assert.deepEqual(E.clockLeft(ta, when), { [p]: s1.timer.bank[p], [q]: 175000 });
  // a phone drops off; the other plays on; back, it reads the clocks as they are on the server
  D.goOffline(g[p].db);
  assert.equal((await g[q].call('move', { game: g.id, square: 0, move: 0 })).ok, true);
  const s2 = await gameState(g.id);
  assert.equal(s2.timer.for, p);
  assert.ok(s2.timer.bank[q] <= 180000 + 2000 && s2.timer.bank[q] > 170000, `the reply's time off, 2 s back (${s2.timer.bank[q]})`);
  D.goOnline(g[p].db);
  const back = await until(async () => { const v = JSON.parse(await g[p].read(`games/${g.id}/pub/state`)); return v.seq === s2.seq ? v : null; }, 10000, 'the phone back in sync');
  assert.deepEqual(back.timer.bank, s2.timer.bank, 'back: the same clocks as the server');
  assert.deepEqual(E.clockLeft(back.timer, Date.now()), E.clockLeft(s2.timer, Date.now()));
  // the clock on the move runs out: the sweep calls it, that player loses ("ran out of time")
  await rewrite(g.id, f => { f.timer.bank[f.timer.for] = 1000; f.timer.startBy = null; f.timer.deadline = Date.now() - 500; });
  assert.equal((await sweep()).timeouts, 1);
  await recorded(g.id);
  const pub = await get(`games/${g.id}/pub`), fin = JSON.parse(pub.state);
  assert.deepEqual([fin.winner, fin.winReason, fin.timer.bank[p]], [q, 'clock', 0]);
  assert.equal(pub.result.how, 'clock');
  assert.equal((await get(`history/${g[p].uid}/${g.id}`)).how, 'clock');
  assert.deepEqual(pub.result.records[p], { wins: 0, losses: 1, draws: 0 }, 'a loss on the record');
  const row = (await factsNow())[g.id];
  assert.deepEqual([row.tm, row.end, row.w], ['m3+2', 'clock', q], 'its row: the timer, ended by the clock (a finish), the winner');
  const evs = Object.values(await until(async () => { const v = await get(`matchLogs/m${g.id}`); return v && Object.values(v).some(e => e.k === 'end') ? v : null; }, 10000, 'the end in the log'));
  assert.equal(evs.find(e => e.k === 'start').timer, 'm3+2', 'the log names the timer');
  assert.equal(evs.find(e => e.k === 'end').why, 'clock');
  // a late move past zero is the clock run out, not a move
  const c = await player('Clk_C'), d = await player('Clk_D');
  const h = await pairUp(c, d);
  await rewrite(h.id, f => { tttBoard(f); f.timer.startBy = null; f.timer.deadline = Date.now() - 5000; });
  const hs = await gameState(h.id);
  const late = await h[hs.turn].call('move', { game: h.id, square: 4, move: 4 });
  await recorded(h.id);
  const hf = JSON.parse(await get(`games/${h.id}/pub/state`));
  assert.deepEqual([hf.winner, hf.winReason], [E.other(hs.turn), 'clock'], `a move after the clock ran out loses on time (${JSON.stringify(late)})`);
  // friend rooms: the admin's timer is the default; a player host gets no limit, 30 s or the default; an admin host any
  const host = await player('Clk_Host'), guest = await player('Clk_Guest');
  const r1 = await friendRoom(host, guest, { games: only('ttt'), clock: 't30' });
  assert.equal(JSON.parse((await get(`games/${r1.id}/pub`)).state).timer.spec, 'm5+5', 'not an admin: no time per turn; the admin\'s default is not a player\'s choice, so 5 minutes');
  assert.equal((await host.call('resign', { game: r1.id })).ok, true); await recorded(r1.id);
  const r1b = await friendRoom(host, guest, { games: only('ttt'), clock: 'm10+5' });
  assert.equal(JSON.parse((await get(`games/${r1b.id}/pub`)).state).timer.spec, 'm10+5', 'a player\'s own choice: 10 minutes, +5 s a move');
  await host.call('resign', { game: r1b.id }); await recorded(r1b.id);
  const r2 = await friendRoom(guest, host, { games: only('ttt'), clock: 'off' });
  assert.equal(JSON.parse((await get(`games/${r2.id}/pub`)).state).timer.limit, 0, 'no limit stays open to everyone');
  assert.equal((await host.call('resign', { game: r2.id })).ok, true); await recorded(r2.id);
  await runScript('make-admin.js', 'Clk_Host', 'grant');
  await host.auth.currentUser.getIdToken(true);
  const code = await openRoom(host, { games: only('ttt'), clock: 't60' });
  await denied(host.write(`rooms/${code}/setup/clock`, 'm7+1'), 'a timer that is not one of the options');
  await host.write(`rooms/${code}/setup/clock`, 'm10+5');      // the admin's lobby selector
  assert.equal((await guest.call('joinRoom', { code, name: 'Clk_Guest' })).ok, true);
  const s3 = await host.call('startRoom', { code });
  const t3 = JSON.parse((await get(`games/${s3.game}/pub`)).state).timer;
  assert.deepEqual([t3.spec, t3.bank.X, t3.inc], ['m10+5', 600000, 5], 'an admin host plays any timer');
  assert.equal((await host.call('resign', { game: s3.game })).ok, true); await recorded(s3.game);
  await runScript('make-admin.js', 'Clk_Host', 'revoke');
  await put('config/timer', null);
  const e = await player('Clk_E'), f = await player('Clk_F'), k = await pairUp(e, f);
  const kt = (await gameState(k.id)).timer;
  assert.deepEqual([kt.kind, kt.spec, kt.inc, kt.bank.X], ['match', 'm5+5', 5, 300000], 'no setting: a 5-minute match clock, +5 s a move');
  await e.call('resign', { game: k.id });
  await put('config/timer', { spec: 't30' });                  // (the suite's timer again)
});

// Disconnects (November 2026): a phone offline 2 minutes in a row resigns its player ("[name] resigned"), by the sweep or
// the waiting phone's tick; a shorter drop, or one that came back, does nothing.
test('disconnects: offline 2 minutes in a row resigns the match (sweep and tick); a shorter drop or a reconnect does not', async () => {
  const a = await player('Drop_A'), b = await player('Drop_B');
  const g = await pairUp(a, b), t = Date.now();
  await put(`gpresence/${g.id}/X`, { online: true, away: false, at: t });
  await put(`gpresence/${g.id}/O`, { online: false, at: t - 90000 });
  assert.equal((await sweep()).drops, 0, '90 s: not yet');
  assert.equal((await gameState(g.id)).winner, null);
  await put(`gpresence/${g.id}/O`, { online: true, away: false, at: t });
  assert.equal((await sweep()).drops, 0, 'back online: nothing');
  await put(`gpresence/${g.id}/O`, { online: false, at: Date.now() - 121000 });
  await until(async () => { const at = await get(`gpresence/${g.id}/dropAt`); return at && at <= Date.now(); }, 10000, 'offline deadline indexed');
  await denied(g.O.write(`gpresence/${g.id}/dropAt`, 0), 'a phone suppressing its disconnect');
  assert.equal((await sweep()).drops, 1, 'two minutes gone: resigned');
  await recorded(g.id);
  const st = await gameState(g.id), pub = await get(`games/${g.id}/pub`);
  assert.deepEqual([st.winner, st.winReason, st.resigned], ['X', 'resign', 'O']);
  const fq = (await factsNow())[g.id].q;                             // (December 2026: the abandonment data, core/quit.js)
  assert.deepEqual([fq.r, fq.s, fq.d], ['drop', 'O', 0], 'its row: given up by a disconnect, the quitter level on the board');
  assert.equal(pub.result.how, 'resign');
  assert.deepEqual(pub.result.records.O, { wins: 0, losses: 1, draws: 0 }, 'a loss on the record');
  // the waiting phone's tick does it too, without the sweep
  const c = await player('Drop_C'), d = await player('Drop_D');
  const h = await pairUp(c, d);
  await put(`gpresence/${h.id}/O`, { online: false, at: Date.now() - 125000 });
  await h.X.call('tick', { game: h.id });
  const hs = await until(async () => { const v = await gameState(h.id); return v.winner ? v : null; }, 10000, 'the tick resigned the gone player');
  assert.deepEqual([hs.winner, hs.winReason, hs.resigned], ['X', 'resign', 'O']);
  await recorded(h.id);
});

// The abandonment data (December 2026): a local match sent to the background part way keeps its quit facts on its row until
// it ends (track 'quit'); an end with facts of its own ('closed', the next open) replaces them, an end without clears them.
test('quit facts: a local match put away part way keeps them on its row; its end keeps or clears them; nonsense is not kept', async () => {
  const guest = await player(null, { anonymous: true }), dev = 'dquit' + Date.now(), id = 'q' + Date.now(), id2 = 'q2' + Date.now();
  const q = { r: 'bg', s: 'X', d: -1, n: 7, g: 'ttt', i: 4, st: [2, 1], idle: 5000 };
  await guest.call('track', { ev: 'start', mode: 'cpu', id, dev, side: 'X' });
  assert.deepEqual(await guest.call('track', { ev: 'quit', mode: 'cpu', id, dev, q }), { ok: true });
  assert.deepEqual((await factsNow())['l_' + id].q, q, 'kept while it has no end');
  await guest.call('track', { ev: 'end', mode: 'cpu', id, dev, side: 'X', winner: null, reason: 'closed', squares: [], q: Object.assign({}, q, { r: 'reload' }) });
  const r = (await factsNow())['l_' + id];
  assert.deepEqual([r.end, r.q.r], ['closed', 'reload'], 'ended as closed, its own facts');
  assert.deepEqual(await guest.call('track', { ev: 'quit', mode: 'cpu', id, dev, q }), { ok: true, seen: true }, 'ended: a late quit changes nothing');
  await guest.call('track', { ev: 'start', mode: 'cpu', id: id2, dev, side: 'X' });
  await guest.call('track', { ev: 'quit', mode: 'cpu', id: id2, dev, q: { r: 'bg', s: 'Q', d: 0 } });
  assert.equal((await factsNow())['l_' + id2].q, undefined, 'facts that do not hold together: not kept');
  await guest.call('track', { ev: 'quit', mode: 'cpu', id: id2, dev, q });
  await guest.call('track', { ev: 'end', mode: 'cpu', id: id2, dev, side: 'X', winner: 'X', reason: 'line', squares: [{ t: 'ttt', end: 'won', w: 'X', X: 3, O: 2 }] });
  assert.equal((await factsNow())['l_' + id2].q, undefined, 'played on to a finish: the facts from the time away go');
});

/* ===================================== the admin's numbers, from the rows this run wrote ===================================== */
// Every match, search and device event the tests above made went through the server's own code. The admin's page reads
// those rows and counts every number from them (src/admin/metrics.js): here the same, against a count made straight from
// the rows, with and without the owner's (the admin accounts and owner devices this run made).
test('the admin\'s numbers: built from the rows the server wrote; each headline number is the count of its rows, and equals a direct count', async () => {
  const X = await import('../../src/admin/metrics.js');
  const [matches, finds, devices, logs, users, meta, bots, reports] = await Promise.all(['mfacts', 'finds', 'devices', 'devlog', 'users', 'devmeta', 'bots', 'reports'].map(p => get(p)));
  const rows = Object.values(matches || {}).flatMap(d => Object.values(d));
  assert.ok(rows.length >= 20, `this run's matches are all there (${rows.length})`);
  assert.ok(rows.every(r => r.t0 > 0 && typeof r.m === 'string' && Array.isArray(r.who)), 'every row has its start, mode and players');
  assert.ok(rows.filter(r => r.t1).every(r => typeof r.end === 'string' && Array.isArray(JSON.parse(r.sq))), 'every ended row its result and squares');
  const M = X.build({ matches, finds, devices, logs, users, meta, bots, reports }, Date.now());
  assert.equal(M.matches.length, rows.length);
  // the turns: counted on an online match's row as each is taken; a finished one's are its plays' (less the computer's and those that ran out)
  const counted = rows.filter(r => r.td), side = (r, s) => Object.values(r.td).reduce((n, d) => n + (d[s] || 0), 0);
  assert.ok(counted.length >= 5, `online matches with their turns counted (${counted.length})`);
  for (const r of counted.filter(x => x.t1 && !x.sc)) for (const w of r.who) {
    const plays = JSON.parse(r.sq).reduce((n, e) => n + (e[w.s] || 0), 0);
    if (w.bot) assert.equal(side(r, w.s), 0, 'the computer\'s turns are not counted');
    else assert.ok(side(r, w.s) <= plays, `${r.m} ${w.s}: ${side(r, w.s)} turns taken, ${plays} in its plays`);
  }
  for (const mine of [false, true]) {
    const S = X.scope(M, { range: '7', mine }), v = id => X.metric(S, id).v, n = id => X.metric(S, id).rows.length;
    const ms = rows.filter(r => mine || !r.own), ended = ms.filter(r => r.t1), fin = ended.filter(r => !X.ABANDONED.includes(r.end));   // (resigned or left, two missed turns, a local match closed part way)
    assert.equal(v('started'), ms.length, 'matches started'); assert.equal(v('finished'), fin.length, 'matches finished'); assert.equal(v('abandoned'), ended.length - fin.length, 'abandoned');
    assert.equal(v('squares'), fin.filter(r => !r.sc).flatMap(r => JSON.parse(r.sq)).filter(e => e.end === 'won').length, 'completed squares');
    const fs = Object.values(finds || {}).flatMap(d => Object.values(d)).filter(r => mine || !r.own);
    assert.equal(v('findPeople'), fs.filter(r => r.k === 'people').length); assert.equal(v('findBot'), fs.filter(r => r.k === 'bot').length); assert.equal(v('findCancel'), fs.filter(r => r.k === 'cancel').length);
    for (const id of ['active', 'newPlayers', 'played', 'sessions', 'started', 'finished', 'abandoned', 'unfinished', 'squares', 'opens', 'errors', 'reports', 'findPeople', 'findBot', 'findCancel']) assert.equal(v(id), n(id), `${id}: the count of its rows`);
    assert.equal(v('started'), v('finished') + v('abandoned') + v('unfinished') + S.byStatus('playing').length, 'every match is in exactly one status');
  }
  const all = X.scope(M, { range: '7', mine: true }), out = X.scope(M, { range: '7' });
  assert.ok(X.metric(all, 'started').v > X.metric(out, 'started').v, 'the owner\'s matches (an admin played, or an owner device) are left out until asked for');
  assert.ok(X.metric(out, 'active').v >= 1 && X.metric(all, 'active').v >= X.metric(out, 'active').v, 'people who opened the game; never fewer with the owner\'s devices in');
  assert.ok(M.matches.every(m => m.who.every(w => w.bot || w.pid || !(users || {})[w.u])), 'every player with an account is a person the Players page knows (a guest is, by their device, once it has opened the game)');
});

// ---------- Compare environments (November 2026: functions/index.js envCompare, envCopy; the admin page's #envs) ----------
// On the emulator the other environment is a second database of its own (<project>-peer). The admin reads both and copies
// one setting at a time; a player is refused; a copy refused when either side changed since the page read it; a path
// outside the settings refused; each copy logged on both; a game's settings copied make a new settings version there.
test('Compare environments: the admin reads both, copies one setting either way (checked against what was shown), logged on both; nobody else', async () => {
  const PEER = `${PROJECT}-peer`;
  const peer = async (method, path, body) => { const r = await fetch(`http://${DB_HOST}/${path}.json?ns=${PEER}-default-rtdb`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) }); if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); return r.json(); };
  await put('releases/war', true); await peer('PUT', 'releases/war', false);
  await put('config/tune/rps/goal', 4); await peer('PUT', 'config/tune/rps', null);
  await peer('PUT', 'admin/staging/allow/x', { email: 'x@example.com' });
  const boss = await player('EnvBoss'); await runScript('make-admin.js', 'EnvBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  const plain = await player('EnvPlain');
  await assert.rejects(plain.call('envCompare', {}), e => /permission/i.test(String(e.code || e.message)), 'a player reading the environments');
  await assert.rejects(plain.call('envCopy', { path: 'releases/war', to: 'peer', from: true, was: false }), e => /permission/i.test(String(e.code || e.message)), 'a player copying');
  const c = await boss.call('envCompare', {});
  assert.equal(c.here.project, PROJECT); assert.equal(c.peer.project, PEER);
  assert.equal(c.here.values.releases.war, true); assert.equal(c.peer.values.releases.war, false);
  assert.ok(!('staging' in (c.peer.values['admin/config'] || {})) && !c.roots.includes('admin/staging'), 'the allowlist is not among the settings');
  await assert.rejects(boss.call('envCopy', { path: 'admin/staging/allow/x', to: 'here', from: null, was: null }), /invalid|not a setting/i, 'outside the settings: refused');
  await assert.rejects(boss.call('envCopy', { path: 'users/abc', to: 'peer', from: null, was: null }), /invalid|not a setting/i);
  const stale = await boss.call('envCopy', { path: 'releases/war', to: 'peer', from: true, was: true });
  assert.equal(stale.changed, true, 'the target is not what the page showed: not copied');
  assert.equal(await peer('GET', 'releases/war'), false);
  assert.equal((await boss.call('envCopy', { path: 'releases/war', to: 'peer', from: true, was: false })).ok, true);
  assert.equal(await peer('GET', 'releases/war'), true, 'copied to the other environment');
  assert.equal((await boss.call('envCopy', { path: 'config/tune/rps/goal', to: 'peer', from: 4, was: null })).ok, true);
  assert.equal(await peer('GET', 'config/tune/rps/goal'), 4);
  assert.equal(await peer('GET', 'config/versions/rps'), 2, 'a game\'s settings copied: a new settings version there');
  await peer('PUT', 'config/timer/spec', 'm3+5');
  const timerWas = await get('config/timer/spec');
  assert.equal((await boss.call('envCopy', { path: 'config/timer/spec', to: 'here', from: 'm3+5', was: timerWas })).ok, true);
  assert.equal(await get('config/timer/spec'), 'm3+5', 'copied here from the other environment');
  await put('config/timer/spec', timerWas);   // (the suite's own timer back for the tests after)
  const logH = Object.values(await get('admin/envLog') || {}), logP = Object.values(await peer('GET', 'admin/envLog') || {});
  assert.equal(logH.length, 3); assert.equal(logP.length, 3, 'each copy logged on both');
  const e = logH.find(x => x.path === 'releases/war');
  assert.equal(e.uid, boss.uid); assert.equal(e.old, 'false'); assert.equal(e.new, 'true'); assert.ok(e.at > 0 && e.email);
  await denied(plain.read('admin/envLog'), 'a player reading the copy log');
  assert.ok(await boss.read('admin/envLog'), 'the admin reads it');
});

// The page's bulk apply (December 2026, envApply): many settings in one request and one atomic update on the target; any
// stale or bad item writes nothing; each change logged on both sides; a game's settings changes make one new version.
test('Compare environments, bulk apply: all or nothing, one request, logged on both; refused for a player, a stale side or a bad path', async () => {
  const PEER = `${PROJECT}-peer`;
  const peer = async (method, path, body) => { const r = await fetch(`http://${DB_HOST}/${path}.json?ns=${PEER}-default-rtdb`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) }); if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); return r.json(); };
  const keep = { rel: await get('releases/hex'), tune: await get('config/tune/hex'), fx: await get('config/anim/fx') };
  await put('releases/hex', true); await peer('PUT', 'releases/hex', false);
  await put('config/tune/hex/size', 6); await peer('PUT', 'config/tune/hex', null);
  await put('config/anim/fx', 1.5); await peer('PUT', 'config/anim/fx', 1);
  await peer('PUT', 'config/versions/hex', 4);
  const boss = await player('EnvBulk'); await runScript('make-admin.js', 'EnvBulk', 'grant'); await boss.auth.currentUser.getIdToken(true);
  const plain = await player('EnvBulkPlain');
  const items = [{ path: 'releases/hex', from: true, was: false }, { path: 'config/tune/hex/size', from: 6, was: null }, { path: 'config/anim/fx', from: 1.5, was: 1 }];
  await assert.rejects(plain.call('envApply', { to: 'peer', items }), e => /permission/i.test(String(e.code || e.message)), 'a player applying');
  const logN = async () => Object.keys(await peer('GET', 'admin/envLog') || {}).length, log0 = await logN();
  await assert.rejects(boss.call('envApply', { to: 'peer', items: items.concat([{ path: 'admin/staging/allow/x', from: null, was: null }]) }), /invalid|not a setting/i, 'one bad path: the whole request refused');
  await assert.rejects(boss.call('envApply', { to: 'peer', items: [items[0], items[0]] }), /twice/i);
  const stale = await boss.call('envApply', { to: 'peer', items: [items[0], items[1], { path: 'config/anim/fx', from: 1.5, was: 2 }] });
  assert.equal(stale.ok, false); assert.deepEqual(stale.changed, ['config/anim/fx']);
  assert.equal(await peer('GET', 'releases/hex'), false, 'a stale item: nothing written, not even the good ones');
  assert.equal(await peer('GET', 'config/tune/hex/size'), null); assert.equal(await logN(), log0, 'nor logged');
  const r = await boss.call('envApply', { to: 'peer', items });
  assert.equal(r.ok, true); assert.equal(r.applied, 3); assert.deepEqual(r.versions, { hex: 5 });
  assert.equal(await peer('GET', 'releases/hex'), true); assert.equal(await peer('GET', 'config/tune/hex/size'), 6); assert.equal(await peer('GET', 'config/anim/fx'), 1.5);
  assert.equal(await peer('GET', 'config/versions/hex'), 5, 'one new settings version for the game');
  assert.equal((await peer('GET', 'config/versionLog/hex/v5')).ch.size.to, 6);
  const lp = Object.values(await peer('GET', 'admin/envLog')).filter(e => e.batch === 3), lh = Object.values(await get('admin/envLog')).filter(e => e.batch === 3);
  assert.equal(lp.length, 3); assert.equal(lh.length, 3, 'each change logged on both');
  assert.ok(lp.every(e => e.uid === boss.uid && e.at === lp[0].at), 'one moment, the admin');
  const again = await boss.call('envApply', { to: 'peer', items: [{ path: 'releases/hex', from: true, was: true }] });
  assert.equal(again.ok, true); assert.equal(again.applied, 0, 'already the same: nothing to write');
  const back = await boss.call('envApply', { to: 'here', items: [{ path: 'config/anim/fx', from: 1.5, was: 1.5 }] });
  assert.equal(back.applied, 0);
  await put('releases/hex', keep.rel); await put('config/tune/hex', keep.tune); await put('config/anim/fx', keep.fx);   // (the suite's own values back)
});

// ---------- Scheduled days and the host's own code (November 2026) ----------
test('scheduled days: the minute sweep releases a game on its release date and switches a removed one off, logged; the host\'s code is the one it drew, a friend arriving first finds it once open', async () => {
  const ny = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() - 86400000));
  const before = await get('releases');
  await patch('releases', { bingo: false, war: true, soon: { bingo: ny }, retire: { all: { war: ny } } });
  const r = await sweep();
  assert.ok(r.scheduled >= 2, JSON.stringify(r));
  assert.equal(await get('releases/bingo'), true, 'released on its day');
  assert.equal(await get('releases/soon/bingo'), null);
  assert.equal(await get('releases/war'), false, 'off on its removal day');
  assert.equal(await get('releases/retire/all/war'), null);
  const log = Object.values(await get('admin/scheduleLog') || {});
  assert.ok(log.some(e => e.t === 'bingo' && e.what === 'released') && log.some(e => e.t === 'war' && e.what === 'retired'));
  assert.equal((await sweep()).scheduled, 0, 'once');
  // Out of lineup: a game that leaves the lineup is stamped, but not one the admin moved to Testing or Ready for release (0 first);
  // a release ends both marks.
  const seen = async (path, ok, what) => { for (let i = 0; i < 100; i++) { if (ok(await get(path))) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(`${what}: ${path} is ${JSON.stringify(await get(path))}`); };
  await seen('outLineup/war', v => v > 0, 'a removal day stamps it');
  await patch('releases', { bingo: true, 'ready/war': true, war: true });
  await seen('outLineup/war', v => v === null, 'released: no longer out'); await seen('releases/ready/war', v => v === null, 'released: no longer waiting');
  await put('outLineup/war', 0); await put('releases/war', false); await put('releases/bingo', false);
  await seen('outLineup/bingo', v => v > 0, 'the one after it is stamped'); await new Promise(r => setTimeout(r, 500));
  assert.equal(await get('outLineup/war'), 0, 'moved to Testing by the admin: never premium');
  await put('outLineup', null);
  await put('releases', before);
  const host = await player('CodeHost'), friend = await player('CodeFriend');
  assert.deepEqual(await friend.call('joinRoom', { code: 'QWRTY', name: 'F' }), { ok: false, reason: 'missing' }, 'before the room is open: missing (the page asks again)');
  const o = await host.call('openRoom', { want: 'QWRTY', name: 'H', side: 'X', setup: { games: { ttt: true }, timer: 0 } });
  assert.deepEqual([o.ok, o.code], [true, 'QWRTY'], 'the code the host\'s phone drew');
  assert.equal((await friend.call('joinRoom', { code: 'QWRTY', name: 'F' })).ok, true);
  const o2 = await (await player('CodeHost2')).call('openRoom', { want: 'QWRTY', name: 'H2', side: 'X', setup: { games: { ttt: true }, timer: 0 } });
  assert.ok(o2.ok && o2.code !== 'QWRTY' && /^[A-Z]{5}$/.test(o2.code), 'a code taken: a fresh one');
});

// ---------- Play a Friend: search, friends, challenges, blocks, player reports, push (functions/socialRules.js) ----------
test('search: a prefix of two or more finds at most ten names, never yourself, never someone who blocked you; a guest is refused', async () => {
  const a = await player('Srch_Ann'), b = await player('Srch_Bob'), c = await player('Srch_Cal');
  let r = await a.call('searchUsers', { q: 'srch_' });
  assert.deepEqual(r.users.map(u => u.name).sort(), ['Srch_Bob', 'Srch_Cal'], 'case-insensitive prefix, not yourself');
  assert.deepEqual((await a.call('searchUsers', { q: 's' })).users, [], 'one letter: nothing');
  assert.deepEqual((await a.call('searchUsers', { q: '' })).users, [], 'nothing: nothing (no list of everyone)');
  assert.deepEqual((await a.call('searchUsers', { q: 'srch_b' })).users.map(u => u.name), ['Srch_Bob']);
  await c.call('blockUser', { uid: a.uid });
  r = await a.call('searchUsers', { q: 'srch_' });
  assert.deepEqual(r.users.map(u => u.name), ['Srch_Bob'], 'Cal blocked Ann: Ann never finds Cal');
  const g = await player(null, { anonymous: true });
  await assert.rejects(g.call('searchUsers', { q: 'srch' }), /Log in first|unauthenticated/);
  await denied(a.read('usernames'), 'the usernames are never listed to a phone');
});

test('friends: a request, its acceptance (both lists), asking back makes friends at once, unfriend clears both sides; only the owner reads them; a phone writes none', async () => {
  const a = await player('Fr_Ann'), b = await player('Fr_Bob'), c = await player('Fr_Cal');
  assert.deepEqual(await a.call('friendRequest', { uid: b.uid }), { ok: true, sent: true });
  assert.equal((await b.read(`friendReqs/${b.uid}/${a.uid}`)).name, 'Fr_Ann');
  assert.equal((await a.read(`friendOut/${a.uid}/${b.uid}`)).name, 'Fr_Bob');
  assert.equal((await get(`pushTest/${b.uid}`)) && Object.values(await get(`pushTest/${b.uid}`))[0].kind, 'friend', 'Bob is notified');
  await denied(c.read(`friendReqs/${b.uid}`), "another's requests");
  await denied(b.write(`friends/${b.uid}/${c.uid}`, { name: 'x', since: 1 }), 'a phone writing a friendship');
  assert.deepEqual(await b.call('friendRespond', { uid: a.uid, accept: true }), { ok: true, friends: true });
  assert.equal((await a.read(`friends/${a.uid}/${b.uid}`)).name, 'Fr_Bob'); assert.equal((await b.read(`friends/${b.uid}/${a.uid}`)).name, 'Fr_Ann');
  assert.equal(await get(`friendReqs/${b.uid}/${a.uid}`), null); assert.equal(await get(`friendOut/${a.uid}/${b.uid}`), null);
  await c.call('friendRequest', { uid: a.uid });
  assert.deepEqual(await a.call('friendRequest', { uid: c.uid }), { ok: true, friends: true }, 'asking back: friends at once');
  assert.ok(await get(`friends/${c.uid}/${a.uid}`));
  await a.call('friendRemove', { uid: b.uid });
  assert.equal(await get(`friends/${a.uid}/${b.uid}`), null); assert.equal(await get(`friends/${b.uid}/${a.uid}`), null);
  const d = await player('Fr_Dee');
  await d.call('friendRequest', { uid: a.uid });
  assert.deepEqual(await a.call('friendRespond', { uid: d.uid, accept: false }), { ok: true, friends: false });
  assert.equal(await get(`friendOut/${d.uid}/${a.uid}`), null, 'declined: gone from both lists');
});

test('challenge privacy: an old stored "who can challenge me" setting is ignored; a block either way refuses it and never says so', async () => {
  const a = await player('Ch_Ann'), b = await player('Ch_Bob');
  await b.write(`prefs/${b.uid}/challenge`, 'none');
  const r = await a.call('challengeSend', { uid: b.uid });
  assert.equal(r.ok, true, 'the old setting is not read');
  await a.call('challengeCancel', { id: r.id });
  await a.call('friendRequest', { uid: b.uid }); await b.call('friendRespond', { uid: a.uid, accept: true });
  await b.write(`prefs/${b.uid}/challenge`, 'everyone');
  await b.call('blockUser', { uid: a.uid });
  assert.equal(await get(`friends/${a.uid}/${b.uid}`), null, 'a block ends the friendship');
  assert.equal((await a.call('challengeSend', { uid: b.uid })).reason, 'blocked');
  assert.equal((await b.call('challengeSend', { uid: a.uid })).reason, 'blocked', 'either way');
  assert.equal((await a.call('friendRequest', { uid: b.uid })).reason, 'blocked');
  await b.call('blockUser', { uid: a.uid, block: false });
  assert.equal((await a.call('challengeSend', { uid: b.uid })).ok, true, 'unblocked');
});

test('a challenge: the recipient\'s list and a push; accepted, a friend room is opened and its match started with both seated; declined, cancelled and expired are told to the sender', async () => {
  const a = await player('Cx_Ann'), b = await player('Cx_Bob');
  const r = await a.call('challengeSend', { uid: b.uid });
  assert.equal(r.ok, true); assert.ok(r.exp - Date.now() > 4 * 60000 && r.exp - Date.now() <= 5 * 60000 + 2000, 'five minutes');
  const inbox = await b.read(`challenges/${b.uid}`);
  assert.equal(inbox[r.id].name, 'Cx_Ann'); assert.equal(inbox[r.id].from, a.uid);
  assert.ok(Object.values(await get(`pushTest/${b.uid}`)).some(p => p.kind === 'challenge' && /Cx_Ann challenges you/.test(p.title)), 'pushed');
  assert.deepEqual((await a.call('challengeSend', { uid: b.uid })).id, r.id, 'one waiting per recipient');
  const ok = await b.call('challengeRespond', { id: r.id, accept: true });
  assert.equal(ok.ok, true, JSON.stringify(ok)); assert.ok(/^[A-Z]{5}$/.test(ok.code)); assert.ok(ok.game);
  const out = await a.read(`challengesOut/${a.uid}/${r.id}`);
  assert.equal(out.status, 'accepted'); assert.equal(out.code, ok.code);
  const room = await get(`rooms/${ok.code}`);
  assert.equal(room.status, 'playing'); assert.equal(room.game, ok.game); assert.equal(room.host, a.uid);
  assert.deepEqual(['X', 'O'].map(s => room.players[s].uid).sort(), [a.uid, b.uid].sort());
  const g = await get(`games/${ok.game}/pub`);
  assert.equal(g.mode, 'friend'); assert.equal(g.status, 'playing');
  assert.equal(await get(`challenges/${b.uid}/${r.id}`), null);
  assert.equal((await b.call('challengeRespond', { id: r.id, accept: true })).reason, 'gone', 'once only');
  // declined
  const c = await player('Cx_Cal');
  const r2 = await c.call('challengeSend', { uid: b.uid });
  assert.deepEqual(await b.call('challengeRespond', { id: r2.id, accept: false }), { ok: true, declined: true });
  assert.equal((await get(`challengesOut/${c.uid}/${r2.id}`)).status, 'declined');
  // cancelled
  const r3 = await c.call('challengeSend', { uid: b.uid });
  await c.call('challengeCancel', { id: r3.id });
  assert.equal((await get(`challengesOut/${c.uid}/${r3.id}`)).status, 'cancelled'); assert.equal(await get(`challenges/${b.uid}/${r3.id}`), null);
  // expired: the sweep, and an answer too late
  const r4 = await c.call('challengeSend', { uid: b.uid });
  await patch(`challengesOut/${c.uid}/${r4.id}`, { exp: Date.now() - 1000 }); await patch(`challenges/${b.uid}/${r4.id}`, { exp: Date.now() - 1000 }); await patch(`chIndex/${r4.id}`, { exp: Date.now() - 1000 });
  assert.equal((await b.call('challengeRespond', { id: r4.id, accept: true })).reason, 'expired');
  const r5 = await c.call('challengeSend', { uid: b.uid });
  await patch(`chIndex/${r5.id}`, { exp: Date.now() - 1000 });
  await sweep();
  assert.equal(await get(`challenges/${b.uid}/${r5.id}`), null); assert.equal((await get(`challengesOut/${c.uid}/${r5.id}`)).status, 'expired');
  await patch(`chIndex/${r5.id}`, { exp: Date.now() - 11 * 60000 });
  await sweep();
  assert.equal(await get(`challengesOut/${c.uid}/${r5.id}`), null, 'gone from the sender\'s list after a while'); assert.equal(await get(`chIndex/${r5.id}`), null);
  // nobody else reads them
  await denied(c.read(`challenges/${b.uid}`), "another's challenges"); await denied(b.read(`challengesOut/${a.uid}`), "another's sent challenges");
});

test('player reports: kept for the admin (never readable by a player), rate-limited, optionally blocking; a push token registered and dropped with the account', async () => {
  const a = await player('Rp_Ann'), b = await player('Rp_Bob');
  assert.deepEqual(await a.call('reportPlayer', { uid: b.uid, why: 'harassment', note: '<b>rude</b> in chat', where: 'challenge', block: true }), { ok: true, blocked: true });
  const reps = Object.values((await get('playerReports')) || {}).filter(r => r.by === a.uid);
  assert.equal(reps.length, 1);
  assert.deepEqual([reps[0].who, reps[0].whoName, reps[0].byName, reps[0].why, reps[0].where, reps[0].note], [b.uid, 'Rp_Bob', 'Rp_Ann', 'harassment', 'challenge', 'b rude /b in chat']);
  assert.ok(await get(`blocks/${a.uid}/${b.uid}`), 'reported and blocked');
  await denied(a.read('playerReports'), 'a player reading the reports');
  await assert.rejects(a.call('reportPlayer', { uid: b.uid, why: 'nonsense' }), /Not a report|invalid/);
  await assert.rejects(a.call('reportPlayer', { uid: a.uid, why: 'other' }), /Not a report|invalid/, 'not yourself');
  // push tokens: registered, never readable, gone with the account
  const tok = 'fcmToken_' + 'a'.repeat(40);
  assert.deepEqual(await b.call('registerPush', { token: tok, p: 'ios' }), { ok: true });
  const path = 'pushOwners/' + require('node:crypto').createHash('sha256').update(tok).digest('hex');
  assert.equal((await get(path)).uid, b.uid);
  await denied(b.read(path), 'the owner index is private');
  await denied(b.write(path, null), 'only functions can change the owner');
  await denied(b.read(`pushTokens/${b.uid}`), 'the tokens are the server\'s alone');
  await b.call('friendRequest', { uid: (await player('Rp_Cal')).uid });
  assert.deepEqual(await b.call('deleteAccount', {}), { ok: true });
  assert.deepEqual(await get(path), { revoked: true });
  assert.equal(await get(`pushTokens/${b.uid}`), null); assert.equal(await get(`friendOut/${b.uid}`), null);
});
test('a shared iPhone: registration moves alerts, badge and test pushes to one account even after a failed logout', async () => {
  const a = await player('PushAnn'), b = await player('PushBen'), c = await player('PushCal');
  const phone = { token: 'test-shared-ios-device-token', p: 'ios', install: 'a'.repeat(32) };
  const first = { ...phone, seq: 1, uid: a.uid }, next = { ...phone, seq: 2, uid: b.uid };
  assert.ok((await a.call('registerPush', first)).ok);
  assert.ok((await b.call('registerPush', next)).ok);
  assert.equal((await a.call('registerPush', first)).ok, false, 'late registration');
  assert.equal((await a.call('registerPush', next)).ok, false, 'auth changed during registration');
  await b.call('unregisterPush', first);
  assert.equal((await a.call('pushCheck', phone)).here, false);
  assert.equal((await b.call('pushCheck', phone)).here, true);
  await c.call('friendRequest', { uid: a.uid });
  await c.call('friendRequest', { uid: b.uid });
  assert.equal((await pushes(a.uid, 'friend'))[0].tokens, 0);
  assert.equal((await pushes(b.uid, 'friend'))[0].tokens, 1);
  assert.equal((await pushes(b.uid, 'badge'))[0].badge, 0);
  await b.call('unregisterPush', next);
});
test('the stats page: a local match with its order facts counts on users/ps and shows on the public profile with the vs Computer record', async () => {
  const p = await player('StatsSue'), q = await player('Looker');
  const rep = Object.assign(localReport('statsl01', 'X', 'line'), { pf: { o: 4, fw: 0, d: 2, m: -1, g: 'ttt' } });
  assert.deepEqual(await p.call('recordLocal', rep), { ok: true, result: 'win' });
  const ps = await get(`users/${p.uid}/ps`);
  assert.equal(ps.n, 1); assert.equal(ps.po, 1); assert.equal(ps.o[4], 1); assert.equal(ps.f[0], 1);
  assert.equal(ps.cb, 1, 'won after being 2 down and the other side at match point first: a comeback');
  assert.equal(ps.h[0].w, 1); assert.equal(ps.h[4].l, 1, 'the centre went to the computer');
  assert.deepEqual((await get(`localHistory/${p.uid}/l_statsl01`)).pf, { o: 4, fw: 0, d: 2, m: -1, g: 'ttt' });
  assert.deepEqual(ps.og, { ttt: 1 }, 'the mini-game opened first'); assert.equal(ps.ogn, 1);
  const pub = await q.read(`profiles/${p.uid}`);
  assert.equal(pub.local.wins, 1, 'the vs Computer record on the public profile'); assert.equal(pub.ps.n, 1);
  assert.equal(pub.lminis.ttt ? true : Object.keys(pub.lminis).length > 0, true);
  const bad = Object.assign(localReport('statsl02', 'X', 'line'), { pf: { o: 12, fw: 0, d: 0, m: 0 } });
  await p.call('recordLocal', bad);
  const ps2 = await get(`users/${p.uid}/ps`);
  assert.equal(ps2.n, 2); assert.equal(ps2.po, 1, 'order facts that do not hold together are dropped, the match still counted');
  assert.equal(ps2.sb, 2); assert.equal(ps2.sc, 2, 'two wins in a row');
});
/* ===================================== daily games ===================================== */
// A daily game's turn deadline moved into the past (the server's own record, as a day passing would), then the timeout.
async function dayPasses(gid, who) {
  const pub = await get(`games/${gid}/pub`), st = JSON.parse(pub.state);
  st.timer.deadline = Date.now() - 1000;
  await patch(`games/${gid}/pub`, { state: JSON.stringify(st) });
  return who.call('timeout', { game: gid });
}
const pushes = async (uid, kind) => Object.values((await get(`pushTest/${uid}`)) || {}).filter(p => p.kind === kind);
async function dailyGame(an, bn) {
  const a = await player(an), b = await player(bn);
  const r = await a.call('challengeSend', { uid: b.uid, kind: 'daily' });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.kind, 'daily');
  const ok = await b.call('challengeRespond', { id: r.id, accept: true });
  assert.equal(ok.ok, true, JSON.stringify(ok)); assert.equal(ok.daily, true);
  const pub = await get(`games/${ok.game}/pub`), st = JSON.parse(pub.state);
  const by = { [pub.players.X.uid]: 'X', [pub.players.O.uid]: 'O' };
  const pl = s => (by[a.uid] === s ? a : b);
  return { a, b, r, gid: ok.game, pub, st, X: pl('X'), O: pl('O') };
}
test('Drop a Pin online: the next photo is one neither player has had, in another game under way too, and joins both their lists', async () => {
  const g = await dailyGame('Pin_Ann', 'Pin_Bob'), me = g.st.turn === 'X' ? g.X : g.O, n = require('../../src/games/geopin/photos.js').PHOTOS.length;
  g.st.squares[0] = { owner: null, mini: { type: 'geopin', v: 2, mode: 'radius', ph: 0, used: [0], n: { X: 0, O: 0 }, guesses: [], last: null } };
  await patch(`games/${g.gid}/pub`, { state: JSON.stringify(g.st) });
  // (had since this game was dealt, in others: between them every photo but the last three)
  const all = Array.from({ length: n - 3 }, (_, i) => i);
  await put(`words/${g.a.uid}`, { p: all.filter(i => i % 2).join(' ') }); await put(`words/${g.b.uid}`, { p: all.filter(i => !(i % 2)).join(' ') });
  const r = await me.call('move', { game: g.gid, square: 0, move: { lat: -50, lon: -140 } }); assert.equal(r.ok, true, JSON.stringify(r));
  const m = (await gameState(g.gid)).squares[0].mini; assert.equal(m.last.ph, 0); assert.ok(m.ph >= n - 3, `photo ${m.ph}`);
  for (const p of [g.a, g.b]) { const l = E.readWords(await get(`words/${p.uid}`)).p; assert.ok(l.slice(0, 2).includes(m.ph)); }
  await denied(me.read(`words/${me.uid}`), 'no phone reads the list');
});
test('a daily challenge: open 3 days, a push; accepted, the match is made at once (48 hours a move, no room), on both players\' lists; an older client is refused', async () => {
  const { a, b, r, gid, pub, st } = await dailyGame('Dy_Ann', 'Dy_Bob');
  assert.ok(r.exp - Date.now() > 71 * 3600000, 'three days to answer');
  assert.ok((await pushes(b.uid, 'dchallenge')).length, 'the recipient pushed');
  assert.equal(pub.mode, 'daily'); assert.equal(pub.clock, 'd2'); assert.equal(pub.room, undefined, 'no room');
  assert.equal(st.timer.kind, 'daily'); assert.ok(st.timer.deadline - Date.now() > 47.9 * 3600000, '48 hours for the first move');
  const da = await a.read(`daily/${a.uid}/${gid}`), db = await b.read(`daily/${b.uid}/${gid}`);
  assert.equal(da.oppName, 'Dy_Bob'); assert.equal(db.oppName, 'Dy_Ann');
  assert.deepEqual([da.turn, db.turn].sort(), ['me', 'them']); assert.equal(da.sq, '.........');
  assert.equal((await a.read(`challengesOut/${a.uid}/${r.id}`)).game, gid);
  await a.write(`daily/${a.uid}/${gid}/seen`, 3);
  await denied(a.write(`daily/${a.uid}/${gid}/turn`, 'me'), 'only seen is the player\'s to write');
  await denied(b.read(`daily/${a.uid}`), 'another\'s list');
  const old = await player('Dy_Old', { client: { v: '1.41.0', p: 'web' } });
  assert.equal((await old.call('challengeSend', { uid: b.uid, kind: 'daily' })).reason, 'update');
});
test('the app icon\'s count: set to the daily games waiting at every app start and whenever it changes with no notification (a player in the game)', async () => {
  const { gid, X, O } = await dailyGame('Bd_Ann', 'Bd_Bob');
  const tok = k => 'tok' + k + 'x'.repeat(150);
  await X.call('registerPush', { token: tok(1), p: 'ios' }); await O.call('registerPush', { token: tok(2), p: 'ios' });
  const last = async uid => (await pushes(uid, 'badge')).sort((p, q) => p.at - q.at).pop();
  assert.equal((await last(X.uid)).badge, 1, 'X to move: 1 at the app start'); assert.equal((await last(O.uid)).badge, 0, 'O: 0');
  await patch(`gpresence/${gid}`, { O: { online: true, away: false, at: Date.now() } });   // (O looking at the game: no turn notification)
  await dayPasses(gid, O);
  assert.equal((await pushes(O.uid, 'turn')).length, 0, 'no notification to a player in the game');
  assert.equal((await last(O.uid)).badge, 1, 'but the icon counts the game now on O');
});
test('a daily game: a missed turn passes it (a new day for the other side, pushes for both), never resigned for being offline; two misses in a row lose', async () => {
  const { gid, X, O, a } = await dailyGame('Dm_Xa', 'Dm_Ob');
  const xName = X === a ? 'Dm_Xa' : 'Dm_Ob';                  // (the sides are drawn: X is either player)
  const m1 = await dayPasses(gid, O);
  assert.equal(m1.ok, true, JSON.stringify(m1));
  let st = JSON.parse((await get(`games/${gid}/pub`)).state);
  assert.equal(st.turn, 'O'); assert.equal(st.timer.streak.X, 1); assert.ok(st.timer.deadline - Date.now() > 47.9 * 3600000, 'O has a whole 48 hours');
  assert.equal((await get(`daily/${X.uid}/${gid}`)).miss, 1, 'X warned: one miss');
  assert.ok((await pushes(X.uid, 'missed')).length, 'the misser told'); assert.ok((await pushes(O.uid, 'turn')).length, 'the other: your move');
  assert.ok((await get(`dailyDue/${gid}`)).at > Date.now(), 'a reminder set for O\'s turn');
  await patch(`gpresence/${gid}`, { X: { online: false, away: true, at: Date.now() - 10 * 60000 } });
  await sweep();
  assert.equal((await get(`games/${gid}/pub/status`)), 'playing', 'offline ten minutes: nothing (a live match would resign)');
  await dayPasses(gid, X);                                    // O misses (one), then X again: X's second in a row
  await dayPasses(gid, O);
  const pub = await get(`games/${gid}/pub`);
  assert.equal(pub.status, 'over'); st = JSON.parse(pub.state);
  assert.equal(st.winner, 'O'); assert.equal(st.winReason, 'timeout');
  for (let k = 0; k < 40 && !((await get(`daily/${X.uid}/${gid}`)) || {}).over; k++) await new Promise(r => setTimeout(r, 250));
  assert.equal((await get(`daily/${X.uid}/${gid}`)).over.res, 'loss'); assert.equal((await get(`daily/${O.uid}/${gid}`)).over.res, 'win');
  for (let k = 0; k < 40 && !(await pushes(O.uid, 'over')).length; k++) await new Promise(r => setTimeout(r, 250));
  const ov = await pushes(O.uid, 'over');
  assert.ok(ov.some(p => p.title === `You beat ${xName}!`), JSON.stringify(ov));
  assert.equal((await get(`history/${O.uid}/${gid}`)).mode, 'daily');
  assert.equal((await get(`users/${O.uid}/friend/wins`)), 1, 'counted with the friends\' record');
});
test('a daily game: the reminders go once each, 2 hours and 10 minutes before the deadline; deleting an account resigns its daily games', async () => {
  const { gid, X, O } = await dailyGame('Dr_Xa', 'Dr_Ob');
  const st = JSON.parse((await get(`games/${gid}/pub`)).state);
  await put(`dailyDue/${gid}`, { at: Date.now() - 1000, uid: X.uid, side: 'X', dl: st.timer.deadline, n: 0 });
  await sweep();
  let rs = await pushes(X.uid, 'remind');
  assert.equal(rs.length, 1); assert.match(rs[0].body, /2 hours left/);
  const nx = await get(`dailyDue/${gid}`);
  assert.deepEqual([nx.n, nx.at], [1, st.timer.deadline - 10 * 60000], 'the 10-minute reminder armed next');
  await sweep();
  assert.equal((await pushes(X.uid, 'remind')).length, 1, 'once, until the 10 minutes');
  await put(`dailyDue/${gid}/at`, Date.now() - 1000);
  await sweep();
  rs = await pushes(X.uid, 'remind');
  assert.equal(rs.length, 2); assert.ok(rs.some(p => /10 minutes left/.test(p.body)), JSON.stringify(rs));
  assert.equal(await get(`dailyDue/${gid}`), null);
  await sweep();
  assert.equal((await pushes(X.uid, 'remind')).length, 2, 'each once');
  await X.call('deleteAccount', {});
  const pub = await get(`games/${gid}/pub`);
  assert.equal(pub.status, 'over'); assert.equal(JSON.parse(pub.state).winner, 'O');
  assert.equal(await get(`daily/${X.uid}`), null);
});

test('a daily game: no notification about it to a player looking at it (the app in front, in the game): not the result, not a reminder', async () => {
  const { gid, X, O } = await dailyGame('Df_Xa', 'Df_Ob');
  const st = JSON.parse((await get(`games/${gid}/pub`)).state);
  await patch(`gpresence/${gid}`, { X: { online: true, away: false, at: Date.now() } });
  await put(`dailyDue/${gid}`, { at: Date.now() - 1000, uid: X.uid, side: 'X', dl: st.timer.deadline, n: 0 });
  await sweep();
  assert.equal((await pushes(X.uid, 'remind')).length, 0, 'looking at it: no reminder');
  assert.equal((await O.call('resign', { game: gid })).ok, true);
  for (let k = 0; k < 40 && !(await pushes(O.uid, 'over')).length; k++) await new Promise(r => setTimeout(r, 250));
  assert.equal((await pushes(O.uid, 'over')).length, 1, 'away from it: the result pushed');
  assert.equal((await pushes(X.uid, 'over')).length, 0, 'in front, in the game: no result push');
});

/* ============ the December 2026 rework: code rooms start on join, Live or Daily; Daily Random ============ */
test('a live code: the match starts as the friend joins (no Start, no lobby options); the clock is the fixed one, never the room\'s', async () => {
  const h = await player('Kc_Host'), g = await player('Kc_Gst');
  const o = await h.call('openRoom', { name: 'Kc_Host', side: 'X', kind: 'live', setup: { hostPick: 'random', clock: 'off', games: only('ttt', 'c4') } });
  assert.deepEqual([o.ok, o.kind], [true, 'live'], JSON.stringify(o));
  assert.equal((await get(`rooms/${o.code}`)).status, 'lobby', 'waiting for the friend');
  await h.write(`presence/${o.code}/X`, { online: true, away: false, at: D.serverTimestamp() });   // (the host on the lobby screen)
  const j = await g.call('joinRoom', { code: o.code, name: 'Kc_Gst' });
  assert.equal(j.ok, true, JSON.stringify(j)); assert.equal(j.status, 'playing'); assert.ok(j.game, 'the match made at once');
  const room = await get(`rooms/${o.code}`);
  assert.deepEqual([room.status, room.game], ['playing', j.game]);
  const pub = await get(`games/${j.game}/pub`);
  assert.equal(pub.mode, 'friend'); assert.equal(pub.room, o.code);
  assert.notEqual(pub.clock, 'off', 'the room asked for No limit: the live clock all the same');
  assert.deepEqual(Object.values(pub.players).map(p => p.uid).sort(), [h.uid, g.uid].sort());
  const again = await g.call('joinRoom', { code: o.code, name: 'Kc_Gst' });   // (back after a reload: the same match)
  assert.equal(again.ok, true); assert.equal(again.status, 'playing');
  const late = await h.call('startRoom', { code: o.code });
  assert.notEqual(late.started, true, 'a late Start makes no second match: ' + JSON.stringify(late));
  assert.equal((await get(`rooms/${o.code}`)).game, j.game);
});
test('a live code never starts against a host who has gone: the friend is seated and told; the host, back, starts it', async () => {
  const h = await player('Ka_Host'), g = await player('Ka_Gst');
  const o = await h.call('openRoom', { name: 'Ka_Host', side: 'X', kind: 'live', setup: { hostPick: 'random', games: only('ttt', 'c4') } });
  const j = await g.call('joinRoom', { code: o.code, name: 'Ka_Gst' });          // (no presence: the host closed the app)
  assert.deepEqual([j.ok, j.status, j.start, j.game], [true, 'lobby', 'away', undefined], JSON.stringify(j));
  assert.equal((await get(`rooms/${o.code}`)).status, 'lobby', 'no match, no clock running');
  await h.write(`presence/${o.code}/X`, { online: true, away: true, at: D.serverTimestamp() });
  assert.equal((await g.call('joinRoom', { code: o.code, name: 'Ka_Gst' })).status, 'lobby', 'the app in the background: still away');
  const s = await h.call('startRoom', { code: o.code });
  assert.deepEqual([s.ok, s.started], [true, true], 'the host is back: their phone starts it ' + JSON.stringify(s));
});
test('a daily game\'s start: the one who was not on screen is told who is in and whose move it is; the first turn has its reminder; a daily code stays open 3 days', async () => {
  const { a, b, gid, st, pub } = await dailyGame('Ds_Ann', 'Ds_Bob');
  const ps = await pushes(a.uid, 'dstart');
  assert.equal(ps.length, 1, 'the challenger told once'); assert.match(ps[0].title, /Ds_Bob accepted your challenge/);
  assert.match(ps[0].body, pub.players[st.turn].uid === a.uid ? /Your move\./ : /Ds_Bob moves first\./, 'whose move it is, truthfully');
  assert.equal((await pushes(a.uid, 'turn')).length, 0, 'never "Your move" by default'); assert.equal((await pushes(b.uid, 'dstart')).length, 0, 'the accepter is on screen');
  const due = await get(`dailyDue/${gid}`);
  assert.deepEqual([due.side, due.dl, due.uid], [st.turn, st.timer.deadline, pub.players[st.turn].uid], 'the first turn\'s reminder is armed');
  const h = await player('Ds_Host'), g = await player('Ds_Gst');
  const o = await h.call('openRoom', { name: 'Ds_Host', side: 'X', kind: 'daily', setup: { hostPick: 'random' } });
  await put(`rooms/${o.code}/created`, Date.now() - 50 * 3600000);              // (two days on, the host long gone)
  await sweep();
  assert.equal((await get(`rooms/${o.code}`)).status, 'lobby', 'the sweep keeps a daily code for 3 days');
  const j = await g.call('joinRoom', { code: o.code, name: 'Ds_Gst' });
  assert.deepEqual([j.ok, j.status, j.daily], [true, 'playing', true], JSON.stringify(j));
  const hp = await pushes(h.uid, 'dstart');
  assert.equal(hp.length, 1, 'the host, away, is told'); assert.match(hp[0].title, /Ds_Gst joined your daily game/);
});
test('a daily code: an account with a username; joined, a daily game for the two (48 hours a move), the room pointing at it; a guest is refused', async () => {
  const h = await player('Kd_Host'), g = await player('Kd_Gst'), guest = await player('Kd_NoName', { noName: true });   // (an account with no username yet)
  assert.equal((await guest.call('openRoom', { name: 'Anon', kind: 'daily', setup: { hostPick: 'random' } })).reason, 'username');
  const o = await h.call('openRoom', { name: 'Kd_Host', side: 'X', kind: 'daily', setup: { hostPick: 'random' } });
  assert.deepEqual([o.ok, o.kind], [true, 'daily'], JSON.stringify(o));
  const no = await guest.call('joinRoom', { code: o.code, name: 'Anon' });
  assert.deepEqual([no.ok, no.reason], [false, 'username']);
  const j = await g.call('joinRoom', { code: o.code, name: 'Kd_Gst' });
  assert.deepEqual([j.ok, j.status, j.daily], [true, 'playing', true], JSON.stringify(j));
  const pub = await get(`games/${j.game}/pub`);
  assert.equal(pub.mode, 'daily'); assert.equal(pub.clock, 'd2');
  assert.equal((await get(`rooms/${o.code}`)).game, j.game);
  assert.equal(Object.keys(await get(`users/${h.uid}/inv`)).length, 1, 'a friend who joined from the invite: an outfit challenge');
  await until(async () => (await h.read(`daily/${h.uid}/${j.game}`)) && (await g.read(`daily/${g.uid}/${j.game}`)), 10000, 'both lists');
});
test('a guest in a daily code\'s game (December 2026): a page that says it can keep one is seated under its typed name; the game is on the guest\'s own list; signing up moves it to the account with the guest\'s own token', async () => {
  const h = await player('Gk_Host'), anon = await player(null, { anonymous: true });
  const o = await h.call('openRoom', { name: 'Gk_Host', side: 'X', kind: 'daily', setup: { hostPick: 'random' } });
  assert.equal((await anon.call('joinRoom', { code: o.code, name: 'Pat' })).reason, 'username', 'an older page: still the account');
  const j = await anon.call('joinRoom', { code: o.code, name: 'Pat', guest: true });
  assert.deepEqual([j.ok, j.status, j.daily], [true, 'playing', true], JSON.stringify(j));
  const pub = await get(`games/${j.game}/pub`), gs = pub.players.X.uid === anon.uid ? 'X' : 'O', hs = gs === 'X' ? 'O' : 'X';
  assert.equal(pub.players[gs].name, 'Pat'); assert.equal(pub.players[gs].guest, true); assert.equal(pub.players[hs].guest, undefined);
  await until(async () => (await anon.read(`daily/${anon.uid}/${j.game}`)) && (await h.read(`daily/${h.uid}/${j.game}`)), 10000, 'both lists');
  const he = await h.read(`daily/${h.uid}/${j.game}`);
  assert.equal(he.oppName, 'Pat'); assert.equal(he.opp || null, null, 'nobody to challenge or look up yet');
  assert.equal((await anon.read(`daily/${anon.uid}/${j.game}`)).opp, h.uid);
  assert.ok(await anon.read(`games/${j.game}/pub`), 'the guest reads its game');
  // signing up: another uid; the guest's own ID token moves the game
  const token = await anon.auth.currentUser.getIdToken(true);
  const acc = await player('Gk_Pat'), other = await player('Gk_Else');
  assert.equal((await acc.call('guestKeep', { token: 'nonsense' })).ok, false);
  assert.equal((await acc.call('guestKeep', { token: await other.auth.currentUser.getIdToken() })).ok, false, 'an account\'s token moves nothing');
  await assert.rejects(anon.call('guestKeep', { token }), 'a guest keeps nothing');
  assert.deepEqual(await h.call('guestKeep', { token }), { ok: true, moved: 0 }, 'never a game against oneself');
  const j2 = await (async () => { const a2 = await player(null, { anonymous: true }); const o2 = await h.call('openRoom', { name: 'Gk_Host', side: 'X', kind: 'daily', setup: { hostPick: 'random' } }); const r = await a2.call('joinRoom', { code: o2.code, name: 'Pat', guest: true }); return { a2, game: r.game }; })();
  const k = await acc.call('guestKeep', { token: await j2.a2.auth.currentUser.getIdToken(true) });
  assert.deepEqual(k, { ok: true, moved: 1 }, JSON.stringify(k));
  const pub2 = await get(`games/${j2.game}/pub`), s2 = pub2.players.X.uid === acc.uid ? 'X' : 'O';
  assert.equal(pub2.players[s2].uid, acc.uid); assert.equal(pub2.players[s2].name, 'Gk_Pat'); assert.equal(pub2.players[s2].guest, undefined);
  assert.equal(await get(`daily/${j2.a2.uid}/${j2.game}`), null, 'off the guest\'s list');
  assert.equal((await acc.read(`daily/${acc.uid}/${j2.game}`)).opp, h.uid);
  assert.equal((await h.read(`daily/${h.uid}/${j2.game}`)).opp, acc.uid, 'the host can look them up now');
  await denied(j2.a2.read(`games/${j2.game}/pub`), 'the guest sign-in after the move');
  assert.ok(await acc.read(`games/${j2.game}/pub`));
});
test('Daily Random: the first waits in the queue (their own entry, the server\'s to write); the next is paired with them at once, the one waiting pushed; Cancel leaves it', async () => {
  const a = await player('Dq_Ann'), b = await player('Dq_Bob'), c = await player('Dq_Cat');
  const w = await a.call('dailySeek', {});
  assert.deepEqual([w.ok, w.waiting], [true, true], JSON.stringify(w));
  assert.ok((await a.read(`dailyQueue/${a.uid}`)).at, 'in the queue');
  await denied(a.write(`dailyQueue/${a.uid}`, { at: 1 }), 'a phone writes no queue entry');
  await denied(b.read(`dailyQueue/${a.uid}`), 'another\'s entry');
  const p = await b.call('dailySeek', {});
  assert.deepEqual([p.ok, p.paired], [true, true], JSON.stringify(p));
  const pub = await get(`games/${p.game}/pub`);
  assert.equal(pub.mode, 'daily'); assert.deepEqual(Object.values(pub.players).map(x => x.uid).sort(), [a.uid, b.uid].sort());
  assert.equal(await get(`dailyQueue/${a.uid}`), null, 'taken out of the queue');
  assert.deepEqual([await get(`users/${a.uid}/rnd`), await get(`users/${b.uid}/rnd`)], [1, 1], 'a random opponent met, both (the Stranger Danger achievement)');
  const dp = await pushes(a.uid, 'dstart');
  assert.equal(dp.length, 1, 'the one waiting told'); assert.match(dp[0].title, /Daily game found/); assert.match(dp[0].body, /Your move\.|Dq_Bob moves first\./);
  assert.equal((await c.call('dailySeek', {})).waiting, true);
  await c.call('dailyUnseek', {});
  assert.equal(await get(`dailyQueue/${c.uid}`), null, 'Cancel');
});
test('Daily Random: two searches already waiting are paired by the minute sweep, both told', async () => {
  const a = await player('Dw_Ann'), b = await player('Dw_Bob'), client = { v: E.CLIENT_VERSION, p: 'web' };
  await put(`dailyQueue/${a.uid}`, { at: Date.now() - 7200000, client, ticket: 'one' });
  await put(`dailyQueue/${b.uid}`, { at: Date.now() - 3600000, client, ticket: 'two' });
  await sweep();
  const games = Object.keys((await get(`daily/${a.uid}`)) || {});
  assert.equal(games.length, 1); assert.deepEqual(Object.keys(await get(`daily/${b.uid}`)), games, 'the same game on both lists');
  assert.deepEqual([await get(`dailyQueue/${a.uid}`), await get(`dailyQueue/${b.uid}`)], [null, null]);
  for (const u of [a, b]) assert.equal((await pushes(u.uid, 'dstart')).length, 1, 'both told');
});
test('Daily Random: concurrent seeks pair once and two simultaneous finishes share a continuous rating', async () => {
  const a = await player('RaceA'), b = await player('RaceB'), c = await player('RaceC');
  const together = (x, y) => Promise.all([x.call('dailySeek', {}), y.call('dailySeek', {})]);
  const first = await together(a, b);
  assert.equal(first.filter(r => r.paired).length, 1);
  const game = first.find(r => r.paired).game;
  assert.deepEqual(Object.keys(await get(`daily/${a.uid}`)), [game]);
  assert.deepEqual(Object.keys(await get(`daily/${b.uid}`)), [game]);
  await put(`dailyQueue/${a.uid}`, { at: Date.now() - 1000, client: { v: E.CLIENT_VERSION, p: 'web' } });   // before tickets
  const next = await together(b, c);
  assert.equal(next.filter(r => r.paired).length, 1);
  const j = next.findIndex(r => r.paired), other = next[j].game;
  await [c, b][j].call('dailyUnseek', {});
  assert.equal(Object.keys(await get(`daily/${a.uid}`)).length, 2);
  await Promise.all([b.call('resign', { game }), [b, c][j].call('resign', { game: other })]);
  await Promise.all([recorded(game), recorded(other)]);
  const results = await Promise.all([game, other].map(async id => {
    const pub = await get(`games/${id}/pub`);
    return pub.result.rated[pub.players.X.uid === a.uid ? 'X' : 'O'];
  }));
  results.sort((x, y) => x.n - y.n);
  assert.deepEqual(results.map(r => r.n), [1, 2]);
  assert.equal(results[1].before, results[0].after);
  assert.equal(await get(`skill/${a.uid}`), results[1].after);
  assert.equal((await a.read(`lbMine/${a.uid}`)).w, 2);
  await denied(a.write(`lbRev/${a.uid}`, 99), 'a player setting a rating revision');
  await denied(a.write(`daily/${a.uid}/${game}/seek`, 'made up'), 'a player claiming a ticket');
});
test('friend picker: a challenge\'s or a code\'s picked set (at least 9 of the games the sender may deal) is what the server deals, the rematch too; Find opponent and Daily Random ignore one', async () => {
  const rel = E.releasedTypes((await get('releases')) || {});
  assert.ok(rel.length >= 10, 'enough released games to pick from');
  const nine = rel.slice(0, 9), eight = rel.slice(0, 8), sorted = l => l.slice().sort();
  const gamesOf = async id => JSON.parse((await get(`games/${id}/pub`)).state).games;
  // a challenge: under 9 refused; an unknown or admin-only game dropped first
  const a = await player('Pk_Ann'), b = await player('Pk_Bob');
  const adminOnly = E.TYPES.find(t => !rel.includes(t));
  const few = await a.call('challengeSend', { uid: b.uid, pick: eight.concat(['nope', adminOnly]).join(' ') });
  assert.deepEqual([few.ok, few.reason], [false, 'few'], JSON.stringify(few));
  const r = await a.call('challengeSend', { uid: b.uid, pick: nine.concat(['nope']).join(' ') });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(sorted((await b.read(`challenges/${b.uid}/${r.id}`)).games.split(' ')), sorted(nine), 'kept compact on the recipient\'s challenge');
  assert.deepEqual(sorted((await a.read(`challengesOut/${a.uid}/${r.id}`)).games.split(' ')), sorted(nine), 'and on the sender\'s');
  const ok = await b.call('challengeRespond', { id: r.id, accept: true });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.deepEqual(sorted(await gamesOf(ok.game)), sorted(nine), 'the live match deals from the set');
  const room = await get(`rooms/${ok.code}`);
  assert.deepEqual(sorted(Object.keys(room.setup.games).filter(t => room.setup.games[t])), sorted(nine), 'the room keeps the set for its rematch');
  // a daily challenge
  const c = await player('Pk_Cat'), d = await player('Pk_Dan');
  const rd = await c.call('challengeSend', { uid: d.uid, kind: 'daily', pick: nine.join(' ') });
  assert.equal(rd.ok, true, JSON.stringify(rd));
  const okd = await d.call('challengeRespond', { id: rd.id, accept: true });
  assert.equal(okd.daily, true, JSON.stringify(okd));
  assert.deepEqual(sorted(await gamesOf(okd.game)), sorted(nine), 'the daily match deals from the set');
  // an older page that sends no set: every game, as before
  const e = await player('Pk_Eve'), f = await player('Pk_Fay');
  const r0 = await e.call('challengeSend', { uid: f.uid });
  assert.equal((await f.read(`challenges/${f.uid}/${r0.id}`)).games, undefined);
  const ok0 = await f.call('challengeRespond', { id: r0.id, accept: true });
  assert.ok((await gamesOf(ok0.game)).length > 9, 'no set: every game');
  // a live code and a daily code
  const h = await player('Pk_Host'), g = await player('Pk_Gst');
  assert.equal((await h.call('openRoom', { name: 'Pk_Host', side: 'X', setup: { hostPick: 'X' }, pick: eight.join(' ') })).reason, 'few');
  const o = await h.call('openRoom', { name: 'Pk_Host', side: 'X', setup: { hostPick: 'X' }, pick: nine.join(' ') });
  assert.equal(o.ok, true, JSON.stringify(o));
  await g.call('joinRoom', { code: o.code, name: 'Pk_Gst' });
  const st = await h.call('startRoom', { code: o.code });
  assert.equal(st.started, true, JSON.stringify(st));
  assert.deepEqual(sorted(await gamesOf(st.game)), sorted(nine), 'a code\'s match deals from the set');
  const h2 = await player('Pk_DHost'), g2 = await player('Pk_DGst');
  const od = await h2.call('openRoom', { name: 'Pk_DHost', side: 'X', kind: 'daily', setup: { hostPick: 'random' }, pick: nine.join(' ') });
  assert.equal(od.ok, true, JSON.stringify(od));
  const jd = await g2.call('joinRoom', { code: od.code, name: 'Pk_DGst' });
  assert.equal(jd.daily, true, JSON.stringify(jd));
  assert.deepEqual(sorted(await gamesOf(jd.game)), sorted(nine), 'a daily code\'s match deals from the set');
  // Find opponent and Daily Random take no set
  const m1 = await player('Pk_M1'), m2 = await player('Pk_M2');
  let ra = { status: 'searching' }, rb = ra;
  for (let k = 0; k < 20 && (ra.status !== 'matched' || rb.status !== 'matched'); k++) [ra, rb] = await Promise.all([m1.call('findMatch', { pick: nine.join(' ') }), m2.call('findMatch', { pick: nine.join(' ') })]);
  assert.deepEqual(sorted(await gamesOf(ra.game)), sorted(rel), 'Find opponent: every released game');
  const q1 = await player('Pk_Q1'), q2 = await player('Pk_Q2');
  await q1.call('dailySeek', { pick: nine.join(' ') });
  const p = await q2.call('dailySeek', { pick: nine.join(' ') });
  assert.equal(p.paired, true, JSON.stringify(p));
  assert.ok((await gamesOf(p.game)).length > 9, 'Daily Random: not the set');
});

const premiumCutoff = Date.parse('2027-01-01T05:00:00Z');
const freePlayer = name => player(name, { createdAt: premiumCutoff });
test('early Premium: real signups and older accounts only, independent of admin grants and the launch switch', async () => {
  const guest = await player(null, { anonymous: true });
  await assert.rejects(guest.call('premiumSync', {}), /Log in first/);
  assert.equal(await get(`premium/${guest.uid}`), null);
  const held = await player('Early_Held', { createdAt: premiumCutoff - 1000 });
  assert.equal(await get(`premium/${held.uid}`), null, 'held until the admin turns early Premium on');
  await put('config/premiumSale', premiumCutoff);   // paid Premium opened: later accounts are not founding members
  await put('admin/config/premium/early', true);
  const m = await player('Early_Mem', { createdAt: premiumCutoff - 1000 });
  assert.equal((await get(`premium/${m.uid}`)).via, 'early', 'the username call covered older clients');
  const f = await freePlayer('Early_Free');
  assert.equal((await f.call('premiumSync', { uid: m.uid, creationTime: 1, on: true })).premium, null, 'cutoff exclusive, ignore caller data');
  await denied(f.write(`premium/${f.uid}/sources/early`, { at: 1 }), 'no client grants');
  await denied(f.read(`applePremium/accounts/${f.uid}`), 'tokens private');
  await denied(f.write(`applePremium/owners/test`, 'self'), 'ownership server only');
  const boss = await player('EarlyBoss');
  await runScript('make-admin.js', 'EarlyBoss', 'grant');
  await boss.auth.currentUser.getIdToken(true);
  await put(`premium/${m.uid}`, { on: true, at: 10, via: 'admin', by: boss.uid });
  const { premium } = await m.call('premiumSync', {});
  assert.equal(premium.sources.admin.by, boss.uid);
  assert.equal(premium.sources.early.at, premiumCutoff - 1000);
  assert.equal(premium.until, undefined);
  await m.write(`gear/${m.uid}`, { head: 'beanie' });
  assert.equal((await boss.call('premiumGrant', { uid: m.uid, on: false })).on, true);
  assert.equal(await f.read(`pro/${m.uid}`), true);
  assert.equal((await f.read(`gear/${m.uid}`)).head, 'beanie');
  await m.write(`color/${m.uid}`, 'blue*');
  await put(`applePremium/accounts/${m.uid}`, { token: 'example' });
  await m.call('deleteAccount', {});
  for (const root of ['premium', 'pro', 'gear', 'color', 'applePremium/accounts']) assert.equal(await get(`${root}/${m.uid}`), null);
});

test('a player\'s color: a member\'s to pick, for anyone to see while they are one', async () => {
  const m = await freePlayer('Color_Mem'), o = await freePlayer('Color_Other');
  await denied(m.write(`color/${m.uid}`, 'blue'), 'not a member');
  await put(`premium/${m.uid}`, { on: true, at: 10, via: 'admin' });
  await m.write(`color/${m.uid}`, 'blue');
  await m.write(`color/${m.uid}`, 'purple*');
  assert.equal(await o.read(`color/${m.uid}`), 'purple*');
  for (const bad of ['mauve', 'blue**', '<b>', 7, { c: 'blue' }]) await denied(m.write(`color/${m.uid}`, bad), JSON.stringify(bad));
  await denied(o.write(`color/${m.uid}`, 'red'), 'someone else\'s');
  await put(`premium/${m.uid}/on`, false);
  await denied(o.read(`color/${m.uid}`), 'hidden once Premium ends');
  assert.equal(await m.read(`color/${m.uid}`), 'purple*', 'kept for a renewal');
});

test('crowned: the first sweep of a new day notes who led All time as the last one ended, and a new week\'s who led This week; once', async () => {
  const a = await freePlayer('Crown_A'), b = await freePlayer('Crown_B'), t = Date.now();
  const all = await get('lbAll'), day = '2026-12-20', wk = '2026-W51';
  try {
    await put('lbAll', { [a.uid]: { name: 'Crown_A', elo: 1300, n: 9, at: t }, [b.uid]: { name: 'Crown_B', elo: 1200, n: 9, at: t }, gone: { name: 'Gone', elo: 1300, n: 9, at: t } });
    await put(`lbWeek/${wk}`, { [a.uid]: { name: 'Crown_A', w: 2, l: 0, d: 0 }, [b.uid]: { name: 'Crown_B', w: 5, l: 1, d: 0 } });
    await put('meta/crowned', null);
    await sweep();
    const mark = await get('meta/crowned');
    assert.ok(mark.day && mark.wk);
    assert.equal(await get(`users/${a.uid}/top`), null, 'the first ever: the day noted, nobody crowned');
    await put('meta/crowned', { day, wk });
    await sweep();
    assert.deepEqual(await get(`users/${a.uid}/top`), { day: { [day]: true } });
    assert.deepEqual(await get(`users/${b.uid}/top`), { week: { [wk]: true } });
    assert.equal(await get('users/gone'), null, 'never an account deleted since');
    assert.deepEqual(await get('meta/crowned'), mark);
    await put(`lbAll/${b.uid}/elo`, 1900);
    await sweep();
    assert.equal(await get(`users/${b.uid}/top/day`), null, 'the same day: nothing more');
  } finally { await put('lbAll', all); await put(`lbWeek/${wk}`, null); }
});

test('expired Premium: no gear reads by others or writes, sweep clears the badge and retains Apple revision', async () => {
  const m = await freePlayer('Expired_Mem'), o = await freePlayer('Expired_Other');
  const until = Date.now() - 1, apple = { at: until - 10000, until };
  await put(`premium/${m.uid}`, { ...apple, via: 'apple', on: true, sources: { apple } });
  await put(`gear/${m.uid}`, { head: 'beanie' });
  await denied(m.write(`gear/${m.uid}`, { head: 'cowboy' }), 'expired');
  await denied(o.read(`gear/${m.uid}`), 'hidden after expiry');
  await sweep();
  assert.deepEqual(await get(`premium/${m.uid}`), { on: false, sources: { apple } });
  assert.equal(await get(`pro/${m.uid}`), null);
});

test('make-reviewer.js: flags one ordinary account for App Review and takes it back; never an admin or a member', async () => {
  const r = await freePlayer('Rev_Acct');
  const claims = async () => (await r.auth.currentUser.getIdTokenResult(true)).claims;
  await put(`premium/${r.uid}`, { on: true, via: 'early', at: 1, sources: { early: { at: 1 } } });   // (signed up while founding members were Giving)
  assert.match(await runScript('make-reviewer.js', 'Rev_Acct', 'grant'), /now the review account/);
  assert.equal(await get(`premium/${r.uid}`), null, 'the founding members\' grant is taken back, so the prices show');
  assert.equal((await claims()).premiumTester, true);
  assert.match(await runScript('make-reviewer.js', 'Rev_Acct', 'revoke'), /no longer the review account/);
  assert.equal((await claims()).premiumTester, undefined);
  await runScript('make-admin.js', 'Rev_Acct', 'grant');
  await assert.rejects(runScript('make-reviewer.js', 'Rev_Acct', 'grant'));
  await runScript('make-admin.js', 'Rev_Acct', 'revoke');
  await put(`premium/${r.uid}`, { on: true, via: 'admin', at: 1 });
  await assert.rejects(runScript('make-reviewer.js', 'Rev_Acct', 'grant'));
});

test('premium (behind features/premium): the admin grants and takes it by username; the member reads their own, nobody else, nobody writes it', async () => {
  const m = await freePlayer('Prem_Mem'), o = await player('Prem_Other');
  await assert.rejects(m.call('premiumGrant', { name: 'Prem_Mem', on: true }), e => /permission/i.test(String(e.code || e.message)), 'the admin only');
  const boss = await player('PremBoss'); await runScript('make-admin.js', 'PremBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  assert.equal((await boss.call('premiumGrant', { name: 'nobody_here', on: true })).ok, false);
  const g = await boss.call('premiumGrant', { name: 'prem_mem', on: true });
  assert.deepEqual([g.ok, g.on, g.uid, g.name], [true, true, m.uid, 'Prem_Mem']);
  const mine = await m.read(`premium/${m.uid}`);
  assert.deepEqual([mine.on, mine.via], [true, 'admin'], 'the member reads their own');
  await denied(o.read(`premium/${m.uid}`), 'someone else\'s');
  await denied(m.write(`premium/${m.uid}`, { on: true, via: 'admin', at: 1 }), 'the server\'s to write');
  await denied(m.write('features/premium', true), 'the switch is the admin\'s');
  assert.ok((await boss.call('premiumGrant', { list: true })).members.some(x => x.uid === m.uid && x.name === 'Prem_Mem'), 'listed');
  assert.equal(await o.read(`pro/${m.uid}`), true, 'the premium tag: anyone signed in sees who is a member (pro/{uid})');
  await denied(m.write(`pro/${m.uid}`, true), 'the tag is the server\'s to write');
  await denied(o.write(`pro/${o.uid}`, true), 'nobody gives themselves one');
  assert.equal((await boss.call('premiumGrant', { uid: m.uid, on: false })).on, false);
  assert.equal(await get(`premium/${m.uid}`), null, 'taken away');
  await until(async () => (await get(`pro/${m.uid}`)) === null, 10000, 'the tag gone with premium (proSync)');
});

test('accessories (premium): a member dresses up while premium; anyone signed in sees it; a free player cannot; premium taken away hides the look', async () => {
  const m = await freePlayer('Gear_Mem'), f = await freePlayer('Gear_Free');
  const boss = await player('GearBoss'); await runScript('make-admin.js', 'GearBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  await denied(m.write(`gear/${m.uid}`, { head: 'beanie' }), 'not premium yet');
  await boss.call('premiumGrant', { name: 'Gear_Mem', on: true });
  await m.write(`gear/${m.uid}`, { head: 'tophat', hands: 'mitts' });
  assert.deepEqual(await f.read(`gear/${m.uid}`), { head: 'tophat', hands: 'mitts' }, 'others see it');
  await denied(m.write(`gear/${m.uid}`, { head: 'scarf' }), 'a scarf is not a hat');
  await m.write(`gear/${m.uid}`, { head: 'cowboy', face: 'shades', neck: 'bowtie', hands: 'mitts', feet: 'boots' });   // (one from each spot)
  await denied(m.write(`gear/${m.uid}`, { cape: 'blue' }), 'no such spot');
  await denied(m.write(`gear/${m.uid}`, { feet: 'mitts' }), 'mittens are not shoes');
  await m.write(`gear/${m.uid}`, { head: 'tophat', feet: 'sneakers' });
  await m.write(`gear/${m.uid}`, { head: 'wizard', face: 'goggles', neck: 'bandana', hands: 'foam', feet: 'flippers' });   // (the December 2026 pieces)
  await m.write(`gear/${m.uid}`, { head: 'tophat', hands: 'mitts' });
  await denied(f.write(`gear/${f.uid}`, { head: 'beanie' }), 'a free player');
  await denied(f.write(`gear/${m.uid}`, null), 'someone else\'s');
  await boss.call('premiumGrant', { uid: m.uid, on: false });
  await denied(f.read(`gear/${m.uid}`), 'look hidden after premium ends');
  assert.equal((await m.read(`gear/${m.uid}`)).head, 'tophat', 'saved for renewal');
});

test('a game that leaves the lineup: a member\'s waiting daily challenge and code made before it left never deal it; one picked after it left does', async () => {
  const rel0 = await get('releases'), rel = E.releasedTypes(rel0 || {}), nine = rel.slice(0, 9), gone = nine[0], prem = await get('features/premium');
  const seen = async (path, ok, what) => { for (let i = 0; i < 100; i++) { if (ok(await get(path))) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(`${what}: ${path} is ${JSON.stringify(await get(path))}`); };
  const gamesOf = async id => JSON.parse((await get(`games/${id}/pub`)).state).games;
  const a = await player('Lv_Ann'), b = await player('Lv_Bob'), h = await player('Lv_Host'), g = await player('Lv_Gst');
  await put('features/premium', true);
  for (const p of [a, h]) await put(`premium/${p.uid}`, { on: true, via: 'admin', at: 5 });
  const r = await a.call('challengeSend', { uid: b.uid, kind: 'daily', pick: nine.join(' ') });
  const o = await h.call('openRoom', { name: 'Lv_Host', side: 'X', kind: 'daily', setup: { hostPick: 'random' }, pick: nine.join(' ') });
  assert.ok(r.ok && o.ok, JSON.stringify([r, o]));
  try {
    await put(`releases/${gone}`, false); await seen(`outLineup/${gone}`, v => v > 0, 'stamped as it left');
    const ok = await b.call('challengeRespond', { id: r.id, accept: true }), j = await g.call('joinRoom', { code: o.code, name: 'Lv_Gst' });
    assert.ok(ok.ok && j.ok, JSON.stringify([ok, j]));
    for (const id of [ok.game, j.game]) { const l = await gamesOf(id); assert.ok(!l.includes(gone), 'not dealt'); assert.equal(l.length, 9, 'topped up to nine'); }
    const r2 = await a.call('challengeSend', { uid: b.uid, kind: 'daily', pick: nine.join(' ') });
    const ok2 = await b.call('challengeRespond', { id: r2.id, accept: true });
    assert.ok((await gamesOf(ok2.game)).includes(gone), 'picked by a member after it left: dealt');
  } finally {
    await put('releases', rel0); await put('features/premium', prem);
    await new Promise(r3 => setTimeout(r3, 1500)); await put('outLineup', null);
  }
});
test('outfit challenges: the admin counts who wears what in production, totals alone; what a player keeps is theirs to read and nobody\'s to write', async () => {
  const peer = async (method, path, body) => { const r = await fetch(`http://${DB_HOST}/${path}.json?ns=${PROJECT}-peer-default-rtdb`, { method, headers: { Authorization: 'Bearer owner' }, body: body === undefined ? undefined : JSON.stringify(body) }); if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); return r.json(); };
  await peer('PUT', 'gear', { secretUid1: { head: 'tophat', feet: 'boots' }, secretUid2: { head: 'tophat' } });
  const boss = await player('LockBoss'); await runScript('make-admin.js', 'LockBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  const plain = await player('LockPlain');
  await assert.rejects(plain.call('gearCount', {}), e => /permission/i.test(String(e.code || e.message)), 'the admin alone');
  const c = await boss.call('gearCount', {});
  assert.deepEqual([c.players, c.counts], [2, { tophat: 2, boots: 1 }]);
  assert.doesNotMatch(JSON.stringify(c), /secretUid/, 'totals alone');
  await put(`gearKeep/${plain.uid}`, { wizard: true });
  assert.deepEqual(await plain.read(`gearKeep/${plain.uid}`), { wizard: true });
  await denied(boss.read(`gearKeep/${plain.uid}`), 'someone else\'s');
  await denied(plain.write(`gearKeep/${plain.uid}/chef`, true), 'the server\'s to write');
  await peer('PUT', 'gear', null);
});

test('thumbs on the mini-games: anyone rates, reads their own alone, the admin reads all and writes none', async () => {
  const p = await player('Rate_One'), q = await player('Rate_Two'), boss = await player('RateBoss');
  await runScript('make-admin.js', 'RateBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  assert.equal((await p.call('rateGame', { type: 'c4', v: -1, dev: 'dratings0001' })).ok, true);
  assert.equal((await p.call('rateGame', { type: 'c4', v: -1, why: ['luck'], note: 'meh' })).ok, true);
  await boss.call('rateGame', { type: 'c4', v: 1 });
  const mine = await p.read(`gameRates/${p.uid}`);
  assert.deepEqual([mine.c4.v, mine.c4.why, mine.c4.note, mine.c4.own], [-1, 'luck', 'meh', undefined]);
  await denied(q.read(`gameRates/${p.uid}`), 'someone else\'s');
  await denied(q.read('gameRates'), 'nor everyone\'s');
  await denied(p.write(`gameRates/${p.uid}/c4/v`, 1), 'the server\'s to write');
  const all = await boss.read('gameRates');
  assert.equal(all[p.uid].c4.v, -1); assert.equal(all[boss.uid].c4.own, true);
  await denied(boss.write(`gameRates/${p.uid}/c4/v`, 1), 'nor the admin\'s');
  await p.call('rateGame', { type: 'c4', v: 0 });
  assert.equal(await p.read(`gameRates/${p.uid}`), null, 'taken back');
});

test('weekly votes (premium): a member votes and changes it; a free player cannot; a vote past its time goes live at the sweep', async () => {
  const t = Date.now(), wk = E.lbWeek(t), old = E.weekAdd(wk, -2);
  await put('features/premium', true);
  const m = await player('Vote_Mem'), f = await freePlayer('Vote_Free');
  const boss = await player('VoteBoss'); await runScript('make-admin.js', 'VoteBoss', 'grant'); await boss.auth.currentUser.getIdToken(true);
  await boss.call('premiumGrant', { name: 'Vote_Mem', on: true });
  await denied(m.write(`votes/${wk}`, { add: { a: 'pig', b: 'war' } }), 'the plan is the admin\'s');
  await boss.write(`votes/${wk}`, { add: { a: 'piggy', b: 'reels' }, leave: { a: 'ttt', b: 'c4' } });
  if (E.votePhase(wk, null, t) === 'open') {
    assert.equal((await f.call('voteCast', { kind: 'add', type: 'piggy' })).reason, 'premium');
    assert.equal((await m.call('voteCast', { kind: 'add', type: 'ttt' })).reason, 'pick');
    assert.equal((await m.call('voteCast', { kind: 'add', type: 'piggy' })).ok, true);
    assert.equal((await m.call('voteCast', { kind: 'add', type: 'reels' })).was, 'piggy', 'changed');
    assert.deepEqual((await m.read(`users/${m.uid}/voted`)), { [wk]: true }, 'the week voted in, once: an outfit challenge');
    const tl = await get(`voteTally/${wk}/add`);
    assert.deepEqual([tl.piggy, tl.reels], [0, 1]);
    assert.equal((await m.read(`voteBallot/${wk}/${m.uid}`)).add, 'reels', 'the member reads their ballot');
    await denied(f.read(`voteBallot/${wk}/${m.uid}`), 'someone else\'s ballot');
    await denied(f.read(`voteBallot/${wk}`), 'nor the whole week\'s');
    assert.equal((await boss.read(`voteBallot/${wk}`))[m.uid].add, 'reels', 'the admin sees who voted for what');
    await denied(boss.write(`voteBallot/${wk}/${m.uid}/add`, 'piggy'), 'but never changes a ballot');
    await denied(m.write(`voteTally/${wk}/add/piggy`, 9), 'the counts are the server\'s');
  }
  // A vote two weeks ago, never closed: the sweep settles it and puts it live at once.
  const relWas = await get('releases');
  await patch('releases', { reels: false, c4: true });
  await denied(m.write(`admin/rotationPending/${old}`, { at: t, rotation: { incoming: 'reels' } }), 'a player queuing rotation news');
  await put(`votes/${old}`, { add: { a: 'piggy', b: 'reels' }, leave: { a: 'ttt', b: 'c4' } });
  await put(`voteTally/${old}`, { add: { reels: 2, piggy: 1 }, leave: { c4: 1 } });
  await sweep();
  const done = await get(`voteDone/${old}`);
  assert.deepEqual([done.add.win, done.leave.win, done.add.tie], ['reels', 'c4', false]);
  assert.ok(done.live, 'live');
  assert.equal(await get('releases/reels'), true);
  assert.equal(await get('releases/c4'), false);
  const news = await m.read('config/news');
  assert.equal(news.at, done.live);
  assert.deepEqual(news.rotation, { incoming: 'reels', outgoing: 'c4' });
  assert.deepEqual(await f.read(`newsArchive/${news.id}`), news);
  assert.equal(await get(`admin/newsLog/${news.id}/push`), false);
  assert.equal(await get(`admin/rotationPending/${old}`), null);
  const revised = { ...news, body: 'The weekly lineup changed.' };
  await boss.call('newsEdit', { ...revised, rotation: { outgoing: 'ttt' }, push: true });
  await sweep();
  assert.deepEqual(await m.read('config/news'), revised);
  assert.deepEqual(await f.read(`newsArchive/${news.id}`), revised);
  assert.equal(await get(`admin/newsLog/${news.id}/pushAt`), null);
  await put('releases', relWas); await put('features/premium', null);
});
