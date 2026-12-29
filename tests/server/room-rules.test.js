'use strict';
// The friend rooms' security rules on the Realtime Database emulator (npm test): the forgery of a record is closed
// (security review F1). A room is written only by the server: no phone makes one, seats anyone, writes a match, its
// status or its game; only its two players read it; nobody lists the rooms. The server names the seats (a guest's name filtered as a
// username is); the host writes the setup (in the lobby), each their rematch flag and their leaving; presence has a shape.
// The emulator: the one the Firebase Emulator Suite runs (npm run test:emulators), else the database emulator's jar
// from firebase-tools' cache, started here (needs Java). Without either, the test is skipped and says so.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { initializeApp, deleteApp } = require('firebase/app');
const D = require('firebase/database');

const ROOT = path.join(__dirname, '..', '..');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 10000, what = 'condition') {
  const t0 = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(100); }
}
function emulatorJar() {
  if (process.env.FIREBASE_DATABASE_EMULATOR_JAR && fs.existsSync(process.env.FIREBASE_DATABASE_EMULATOR_JAR)) return process.env.FIREBASE_DATABASE_EMULATOR_JAR;
  const dir = path.join(os.homedir(), '.cache', 'firebase', 'emulators');
  if (!fs.existsSync(dir)) return null;
  const jars = fs.readdirSync(dir).filter(f => /^firebase-database-emulator.*\.jar$/.test(f)).sort();
  return jars.length ? path.join(dir, jars[jars.length - 1]) : null;
}
const hasJava = () => { try { return spawnSync('java', ['-version'], { stdio: 'ignore' }).status === 0; } catch (e) { return false; } };
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
const suite = process.env.FIREBASE_DATABASE_EMULATOR_HOST || null;
const jar = suite ? null : emulatorJar();
if (!suite && !(jar && hasJava())) {
  test(`room rules on the database emulator (skipped: ${jar ? 'Java is not installed' : 'no database emulator jar in ~/.cache/firebase/emulators (firebase setup:emulators:database)'})`, { skip: true }, () => {});
  return;
}
const PROJECT = suite ? 'demo-tic-tac-chaos' : 'ttc-rules-test', NS = `${PROJECT}-default-rtdb`;
let HOST = '127.0.0.1', PORT = 0, proc = null;
async function owner(method, p, body) {
  const r = await fetch(`http://${HOST}:${PORT}${p}${p.includes('?') ? '&' : '?'}ns=${NS}`, { method, headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body });
  if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${await r.text()}`);
  return r.text();
}
test.before(async () => {
  if (suite) { [HOST, PORT] = [suite.split(':')[0], Number(suite.split(':')[1])]; }
  else {
    PORT = await freePort();
    proc = spawn('java', ['-jar', jar, '--host', HOST, '--port', String(PORT), '--single_project_mode', 'Warning'], { stdio: 'ignore' });
    await until(() => fetch(`http://${HOST}:${PORT}/.json?ns=${NS}`).then(() => true, () => false), 30000, 'the database emulator');
    await owner('PUT', '/.settings/rules.json', fs.readFileSync(path.join(ROOT, 'database.rules.json')));   // the live rules
  }
});
test.after(async () => {
  for (const c of clients) await deleteApp(c.app).catch(() => {});
  if (proc) proc.kill();
});
const clients = [];
let n = 0;
function client(uid) {
  const app = initializeApp({ apiKey: 'test', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com`, appId: '1:1:web:1' }, 'c' + (++n));
  const db = D.getDatabase(app);
  D.connectDatabaseEmulator(db, HOST, PORT, uid ? { mockUserToken: { sub: uid, user_id: uid } } : undefined);   // (no uid: nobody logged in)
  const c = { app, db, uid, write: (p, v) => D.set(D.ref(db, p), v), read: async p => (await D.get(D.ref(db, p))).val(), update: (p, v) => D.update(D.ref(db, p), v) };
  clients.push(c);
  return c;
}
const denied = (promise, what) => assert.rejects(promise, e => /permission[_ ]denied/i.test(String(e.code || e.message)), `${what} should be refused`);

test('room rules: a room is the server\'s to make and run; its two players read it, nobody else; a phone writes only the host\'s setup, a rematch flag and its leaving', async () => {
  const host = client('uid-host'), guest = client('uid-guest'), stranger = client('uid-stranger'), victim = client('uid-victim');
  const code = 'RULES', t = Date.now();
  // the room as the server makes it (openRoom, then joinRoom): the host alone in the lobby
  await owner('PUT', `/rooms/${code}.json`, JSON.stringify({ created: t, host: host.uid, status: 'lobby', players: { X: { uid: host.uid, name: 'Hosty', joined: t } }, setup: { games: { ttt: true }, timer: 0, hostSide: 'X', hostPick: 'X', chaos: false } }));
  assert.equal((await host.read(`rooms/${code}`)).host, host.uid, 'the host reads the room');
  await denied(guest.read(`rooms/${code}`), 'someone not yet seated reading it');
  await denied(stranger.read('rooms'), 'listing the rooms');
  await denied(stranger.read(`rooms/${code}/players`), 'reading the seats');
  // nobody takes a seat, seats anyone else, or makes a room by hand (the record forgery of the review)
  await denied(guest.write(`rooms/${code}/players/O`, { uid: guest.uid, name: 'Me', joined: t }), 'taking the free seat by hand');
  await denied(host.write(`rooms/${code}/players/O`, { uid: victim.uid, name: 'V', joined: t }), 'the host seating someone else');
  await denied(host.update(`rooms/${code}`, { players: { X: { uid: host.uid, name: 'H' }, O: { uid: victim.uid, name: 'V' } } }), 'the host rewriting the seats');
  await denied(stranger.write('rooms/FORGE', { created: t, host: stranger.uid, status: 'playing', players: { X: { uid: stranger.uid, name: 'S', joined: t }, O: { uid: victim.uid, name: 'V', joined: t } }, setup: { hostSide: 'X' } }), 'a room made by hand');
  await denied(host.write(`rooms/${code}/match`, { state: '{"squares":[]}', secrets: '{}' }), 'a match written to the room');
  await denied(host.write(`rooms/${code}/status`, 'playing'), 'the status');
  await denied(host.write(`rooms/${code}/game`, 'g0000000000'), "the match's id");
  await denied(host.write(`rooms/${code}/host`, victim.uid), 'the host');
  await denied(host.write(`rooms/${code}/created`, 1), 'the creation time');
  // the guest seated (by the server): now they read it too; the setup is the host's, in the lobby; the names are the server's
  await owner('PUT', `/rooms/${code}/players/O.json`, JSON.stringify({ uid: guest.uid, name: 'Guesty', joined: t }));
  assert.equal((await guest.read(`rooms/${code}`)).players.O.uid, guest.uid);
  await denied(stranger.read(`rooms/${code}`), 'a stranger still');
  await host.write(`rooms/${code}/setup/timer`, 60);
  await host.update(`rooms/${code}/setup`, { hostPick: 'random', chaos: false, 'games/ttt': false });
  await denied(guest.write(`rooms/${code}/setup/timer`, 0), 'the guest changing the setup');
  await denied(host.write(`rooms/${code}/setup/timer`, 'soon'), 'a timer that is not a number');
  await denied(host.write(`rooms/${code}/setup/timer`, 100000), 'a timer out of range');
  await denied(host.write(`rooms/${code}/setup/hostPick`, 'both'), 'a side that is not one');
  await denied(host.write(`rooms/${code}/setup/other`, true), 'a setup field that is not one');
  await denied(host.write(`rooms/${code}/setup/chaos`, true), 'Super Chaos while it is not released (nor the admin)');
  await denied(guest.write(`rooms/${code}/players/O/name`, 'Gus'), 'its own name by hand (the server names the seats: openRoom, joinRoom, filtered)');
  await denied(guest.write(`rooms/${code}/players/X/name`, 'Hacked'), "the other player's name");
  await denied(guest.write(`rooms/${code}/players/O/uid`, stranger.uid), "the seat's uid");
  await denied(guest.write(`rooms/${code}/players/O/joined`, 1), "the seat's time");
  await denied(guest.write(`rooms/${code}/players/O/name`, 'x'.repeat(13)), 'a name over 12 characters');
  await denied(guest.write(`rooms/${code}/players/O/name`, ''), 'an empty name');
  await denied(guest.write(`rooms/${code}/players/O/name`, 7), 'a name that is not a string');
  // a guest leaves the lobby: their own seat only; the host closes the lobby: the room goes (only in the lobby)
  await denied(guest.write(`rooms/${code}/players/X`, null), "the host's seat");
  await denied(guest.write(`rooms/${code}`, null), 'the guest deleting the room');
  await guest.write(`rooms/${code}/players/O`, null);
  assert.equal(await host.read(`rooms/${code}/players/O`), null);
  await owner('PUT', `/rooms/${code}/players/O.json`, JSON.stringify({ uid: guest.uid, name: 'Gus', joined: t }));
  // the match on (the server): the setup is closed, the room stays; the players' rematch flags and leaving are theirs
  await owner('PATCH', `/rooms/${code}.json`, JSON.stringify({ status: 'playing', game: 'g0000000000' }));
  await denied(host.write(`rooms/${code}/setup/timer`, 0), 'the setup once the match is on');
  await denied(host.write(`rooms/${code}`, null), 'the host deleting the room once the match is on');
  await denied(guest.write(`rooms/${code}/players/O`, null), 'a seat given up mid-match');
  await host.write(`rooms/${code}/rematch/X`, D.serverTimestamp());
  await denied(host.write(`rooms/${code}/rematch/O`, D.serverTimestamp()), "the other's rematch flag");
  await denied(guest.write(`rooms/${code}/rematch/O`, 123), 'a flag that is not the moment');
  await guest.write(`rooms/${code}/rematch/O`, D.serverTimestamp());
  await host.write(`rooms/${code}/rematch/X`, null);
  await denied(stranger.write(`rooms/${code}/left`, { side: 'O', name: 'x', at: D.serverTimestamp() }), 'a stranger marking the room left');
  await denied(guest.write(`rooms/${code}/left`, { side: 'X', name: 'x', at: D.serverTimestamp() }), 'leaving for the other side');
  await denied(guest.write(`rooms/${code}/left`, { side: 'O', name: 'x', at: 5 }), 'a leaving at some other time');
  await denied(guest.write(`rooms/${code}/left`, { side: 'O', name: 'x', at: D.serverTimestamp(), note: '<script>' }), 'a leaving with more in it');
  await guest.write(`rooms/${code}/left`, { side: 'O', name: 'Gus', at: D.serverTimestamp() });
  await denied(host.write(`rooms/${code}/left`, { side: 'X', name: 'H', at: D.serverTimestamp() }), 'left is written once');
  assert.equal((await host.read(`rooms/${code}/left`)).side, 'O');
});
test('match chat: read by the two players, written by the server alone; its switch the admin\'s', async () => {
  const a = client('uid-ca'), b = client('uid-cb'), stranger = client('uid-cs');
  await owner('PUT', '/games/gchat/pub/players.json', JSON.stringify({ X: { uid: a.uid }, O: { uid: b.uid } }));
  await owner('PUT', '/chat/gchat.json', JSON.stringify({ k1: { s: 'X', m: 'hi', t: 1 } }));
  assert.equal((await b.read('chat/gchat')).k1.m, 'hi');
  await denied(stranger.read('chat/gchat'), "a stranger reading a match's chat");
  await denied(a.write('chat/gchat/k2', { s: 'X', m: 'yo', t: 2 }), 'a phone writing a message');
  await denied(a.write('features/textChat', true), 'a player switching chat on');
});
test('room rules: presence has a shape, is the seat\'s own, and is read by the two players only; a game\'s presence the same', async () => {
  const host = client('uid-ph'), guest = client('uid-pg'), stranger = client('uid-ps');
  const code = 'PRESE', t = Date.now();
  await owner('PUT', `/rooms/${code}.json`, JSON.stringify({ created: t, host: host.uid, status: 'lobby', players: { X: { uid: host.uid, name: 'H', joined: t }, O: { uid: guest.uid, name: 'G', joined: t } }, setup: { hostSide: 'X' } }));
  await host.write(`presence/${code}/X`, { online: true, away: false, at: t });
  await host.update(`presence/${code}/X`, { online: false, at: t });
  await denied(host.write(`presence/${code}/O`, { online: true, at: t }), "the other seat's presence");
  await denied(stranger.write(`presence/${code}/X`, { online: true, at: t }), "a stranger's");
  await denied(host.write(`presence/${code}/X`, { online: 'yes', at: t }), 'online that is not a boolean');
  await denied(host.write(`presence/${code}/X`, { at: t }), 'no online');
  await denied(host.write(`presence/${code}/X`, { online: true, at: 'now' }), 'a time that is not a number');
  await denied(host.write(`presence/${code}/X`, { online: true, junk: 'x'.repeat(2000) }), 'junk in the presence');
  await denied(stranger.write('presence/NONE1/X', { online: true }), 'presence for a room that is not there');
  assert.equal((await guest.read(`presence/${code}`)).X.online, false, 'the other player reads the presence');
  await denied(stranger.read(`presence/${code}`), 'a stranger reading it');
  await owner('PUT', '/games/g1.json', JSON.stringify({ pub: { players: { X: { uid: host.uid, name: 'H' }, O: { uid: guest.uid, name: 'G' } }, status: 'playing' } }));
  await host.write('gpresence/g1/X', { online: true, away: true, at: t });
  await denied(host.write('gpresence/g1/O', { online: true, at: t }), "the other side's game presence");
  await denied(host.write('gpresence/g1/X', { online: 1, at: t }), 'game presence out of shape');
  await denied(host.write('gpresence/g1/X', { online: true, extra: 'x' }), 'game presence with more in it');
  await denied(stranger.read('gpresence/g1'), "a stranger reading a game's presence");
  // the live layer (December 2026, net/live.js): the square a player has open and their run as it goes; each seat writes its own, the two players read
  await host.write('glive/g1/X', { sq: 4, at: t, n: 3, mv: '{"log":"a"}', t0: t });
  await host.write('glive/g1/X', { sq: -1, at: t });
  await denied(host.write('glive/g1/O', { sq: 4, at: t }), "the other side's live square");
  await denied(host.write('glive/g1/X', { sq: 9, at: t }), 'a live square off the board');
  await denied(host.write('glive/g1/X', { sq: 4, at: t, extra: 1 }), 'the live node with more in it');
  await denied(stranger.read('glive/g1'), "a stranger reading a game's live layer");
});
test('match rules: a game\'s sides (games/{id}/sides/{side}: a hand, a rack, a race\'s own part) are each that seat\'s alone to read; nobody but the server writes any of the match', async () => {
  const x = client('uid-sx'), o = client('uid-so'), stranger = client('uid-ss');
  await owner('PUT', '/games/gs.json', JSON.stringify({ pub: { players: { X: { uid: x.uid, name: 'X' }, O: { uid: o.uid, name: 'O' } }, status: 'playing' }, sec: '{}', sides: { X: '{"4":{"hand":["AS"]}}', O: '{"4":{"hand":["KD"]}}' } }));
  assert.equal(await x.read('games/gs/sides/X'), '{"4":{"hand":["AS"]}}', 'X reads its own side');
  assert.equal(await o.read('games/gs/sides/O'), '{"4":{"hand":["KD"]}}', 'O reads its own side');
  await denied(x.read('games/gs/sides/O'), "X reading O's hand");
  await denied(o.read('games/gs/sides/X'), "O reading X's hand");
  await denied(stranger.read('games/gs/sides/X'), 'a stranger reading a side');
  await denied(x.read('games/gs/sides'), 'both sides at once');
  await denied(x.read('games/gs/sec'), "the server's secrets");
  await denied(x.write('games/gs/sides/X', '{}'), 'a phone writing its own side');
  await denied(x.write('games/gs/sides/O', '{}'), "a phone writing the other's side");
  await denied(x.write('games/gs/pub/state', '{}'), 'a phone writing the match');
});
test('account rules: users/{uid}, history/{uid} and oppStats/{uid} are the owner\'s (and the admin\'s) to read; profiles/{uid} is the public part, for any login; nobody writes any of them (security review F9/F11/F15)', async () => {
  const me = client('uid-me'), other = client('uid-other'), anon = client(null);
  const t = Date.now();
  await owner('PUT', `/users/${me.uid}.json`, JSON.stringify({ username: 'Me_1', rating: 1200, wins: 2, losses: 1, draws: 0, games: 3, joined: t }));
  await owner('PUT', `/profiles/${me.uid}.json`, JSON.stringify({ username: 'Me_1', wins: 2, losses: 1, draws: 0, games: 3, friend: { wins: 0, losses: 0, draws: 0, games: 0 }, joined: t }));
  await owner('PUT', `/history/${me.uid}/g1.json`, JSON.stringify({ result: 'win', date: t, opponent: { uid: other.uid, name: 'Other' } }));
  await owner('PUT', `/oppStats/${me.uid}/${other.uid}.json`, JSON.stringify({ name: 'Other', wins: 1, losses: 0, draws: 0, last: t }));
  assert.equal((await me.read(`users/${me.uid}`)).username, 'Me_1', 'your own account');
  assert.equal((await me.read(`history/${me.uid}`)).g1.result, 'win', 'your own history');
  assert.equal((await me.read(`oppStats/${me.uid}`))[other.uid].name, 'Other', 'your own opponents');
  await denied(other.read(`users/${me.uid}`), "another's account");
  await denied(other.read(`users/${me.uid}/username`), "another's username through their account");
  await denied(other.read('users'), 'listing the accounts');
  await denied(other.read(`history/${me.uid}`), "another's history");
  await denied(other.read(`history/${me.uid}/g1`), "one of another's games");
  await denied(other.read(`oppStats/${me.uid}`), "another's opponents");
  assert.equal((await other.read(`profiles/${me.uid}`)).username, 'Me_1', "another's public profile");
  assert.deepEqual(Object.keys(await other.read(`profiles/${me.uid}`)).sort(), ['draws', 'friend', 'games', 'joined', 'losses', 'username', 'wins'], 'the public fields alone');
  await denied(anon.read(`profiles/${me.uid}`), 'a profile without a login');
  await denied(other.read('profiles'), 'listing the profiles');
  await denied(me.write(`profiles/${me.uid}/wins`, 99), 'your own profile by hand');
  await denied(other.write(`profiles/${me.uid}/wins`, 0), "another's profile");
  await denied(me.write(`users/${me.uid}/wins`, 99), 'your own record by hand');
  await denied(me.write(`history/${me.uid}/g2`, { result: 'win' }), 'your own history by hand');
  await denied(me.write(`oppStats/${me.uid}/${other.uid}/wins`, 99), 'your own tally by hand');
  await denied(me.write(`lastSeen/${me.uid}`, t), 'your last activity by hand');
});
test('prefs rules: a player\'s own settings (prefs/{uid}: the Animation choice) are theirs alone to read and write, Normal or Speed only', async () => {
  const me = client('uid-pref'), other = client('uid-pref-other'), anon = client(null);
  await me.write(`prefs/${me.uid}/anim`, 'speed');
  assert.equal(await me.read(`prefs/${me.uid}/anim`), 'speed', 'your own setting');
  await me.write(`prefs/${me.uid}/anim`, 'normal');
  await denied(me.write(`prefs/${me.uid}/anim`, 'turbo'), 'a value that is neither');
  await denied(me.write(`prefs/${me.uid}/anim`, 2), 'a number');
  await me.write(`prefs/${me.uid}/sound`, 'off'); await me.write(`prefs/${me.uid}/vol`, 40); await me.write(`prefs/${me.uid}/vib`, false);   // Settings: sound, volume, vibration
  assert.deepEqual(await me.read(`prefs/${me.uid}`), { anim: 'normal', sound: 'off', vol: 40, vib: false });
  await denied(me.write(`prefs/${me.uid}/sound`, 'loud'), 'sound: on or off only');
  await denied(me.write(`prefs/${me.uid}/vol`, 101), 'volume: 0 to 100'); await denied(me.write(`prefs/${me.uid}/vol`, 2.5), 'volume: a whole number');
  await denied(me.write(`prefs/${me.uid}/vib`, 'yes'), 'vibration: true or false');
  await denied(me.write(`prefs/${me.uid}/other`, 'x'), 'anything else under your prefs');
  await denied(other.read(`prefs/${me.uid}`), "another's settings");
  await denied(other.write(`prefs/${me.uid}/anim`, 'speed'), "another's setting");
  await denied(anon.write(`prefs/${me.uid}/anim`, 'speed'), 'a setting without a login');
});
test('templates rules: an admin\'s game templates (templates/{uid}/{id}: name, games, at) are the owner\'s alone to read and write, held to their shape: a name of 1-24 characters, games a map of true by known mini-game only, nothing else', async () => {
  const me = client('uid-tpl'), other = client('uid-tpl2'), anon = client(null);
  const ok = { name: 'Quick ones', games: { ttt: true, c4: true }, at: Date.now() };
  await me.write(`templates/${me.uid}/t1abc`, ok);
  assert.deepEqual((await me.read(`templates/${me.uid}`)).t1abc.games, { ttt: true, c4: true }, 'the owner reads them back');
  await me.write(`templates/${me.uid}/t1abc/name`, 'Renamed');                              // a rename: the name alone
  await me.write(`templates/${me.uid}/t1abc`, Object.assign({}, ok, { games: { hilo: true } }));   // an update: the whole template again
  await denied(me.write(`templates/${me.uid}/t1abc/name`, ''), 'an empty name');
  await denied(me.write(`templates/${me.uid}/t1abc/name`, 'x'.repeat(25)), 'a name over 24 characters');
  await denied(me.write(`templates/${me.uid}/t1abc/name`, 7), 'a name that is not a string');
  await denied(me.write(`templates/${me.uid}/t2abc`, { name: 'No games', at: 1 }), 'a template without games');
  await denied(me.write(`templates/${me.uid}/t2abc`, { name: 'Late', games: { ttt: true } }), 'a template without its time');
  await denied(me.write(`templates/${me.uid}/t2abc`, Object.assign({}, ok, { games: { ttt: true, nope: true } })), 'a game that is not one');
  await denied(me.write(`templates/${me.uid}/t2abc`, Object.assign({}, ok, { games: { ttt: 1 } })), 'a game flag that is not a boolean');
  await denied(me.write(`templates/${me.uid}/t2abc`, Object.assign({}, ok, { games: { ttt: false } })), 'a game set false (only the games on are kept)');
  await denied(me.write(`templates/${me.uid}/t2abc`, Object.assign({}, ok, { extra: 1 })), 'a field that is not one');
  await denied(me.write(`templates/${me.uid}/t2abc`, Object.assign({}, ok, { at: 'now' })), 'a time that is not a number');
  await denied(me.write(`templates/${me.uid}/x`, ok), 'an id too short');
  await denied(me.write(`templates/${me.uid}/bad id!`, ok), 'an id with other characters');
  await denied(other.read(`templates/${me.uid}`), "another's templates");
  await denied(other.write(`templates/${me.uid}/t3abc`, ok), "a template written into another's account");
  await denied(anon.read(`templates/${me.uid}`), 'reading without a login');
  await denied(anon.write(`templates/${me.uid}/t3abc`, ok), 'writing without a login');
  await me.write(`templates/${me.uid}/t1abc`, null);                                        // deleted by its owner
  assert.equal(await me.read(`templates/${me.uid}/t1abc`), null);
});
test('the live updates\' switch (config/live) and paid Premium\'s (config/premiumSale) are the admin\'s alone; anyone reads them', async () => {
  const app = initializeApp({ apiKey: 'test', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com`, appId: '1:1:web:1' }, 'c' + (++n));
  const db = D.getDatabase(app);
  D.connectDatabaseEmulator(db, HOST, PORT, { mockUserToken: { sub: 'uid-admin', user_id: 'uid-admin', admin: true } });
  const admin = { app, db, write: (p, v) => D.set(D.ref(db, p), v), update: v => D.update(D.ref(db), v), read: p => D.get(D.ref(db, p)).then(s => s.val()) };
  clients.push(admin);
  const me = client('uid-player'), anon = client(null);
  await admin.write('config/live', { ios: false });
  assert.deepEqual(await anon.read('config/live'), { ios: false });
  await denied(me.write('config/live', { ios: true }), 'a player at the switch');
  await denied(admin.write('config/live', { ios: 'yes' }), 'not a true or a false');
  await denied(admin.write('config/live', { url: 'https://example.com' }), 'nothing but the switch');
  await admin.write('config/live', null);
  // The paid Premium switch (config/premiumSale) likewise, a time.
  await admin.write('config/premiumSale', 5);
  assert.equal(await anon.read('config/premiumSale'), 5);
  await denied(me.write('config/premiumSale', 1), 'a player at the paid Premium switch');
  await denied(admin.write('config/premiumSale', true), 'not a time');
  await admin.write('config/premiumSale', null);
});
test('release rules: Deprioritized (releases/depri/{type}) and Leaving soon (releases/leaving/{type}) are the admin\'s alone, held to their shapes; anyone reads them', async () => {
  const app = initializeApp({ apiKey: 'test', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com`, appId: '1:1:web:1' }, 'c' + (++n));
  const db = D.getDatabase(app);
  D.connectDatabaseEmulator(db, HOST, PORT, { mockUserToken: { sub: 'uid-admin', user_id: 'uid-admin', admin: true } });
  const admin = { app, db, write: (p, v) => D.set(D.ref(db, p), v) };
  clients.push(admin);
  const me = client('uid-player'), anon = client(null);
  await admin.write('releases/depri/hex', true);
  assert.equal(await anon.read('releases/depri/hex'), true, 'a public read');
  await denied(me.write('releases/depri/maze', true), 'a player deprioritizing a game');
  await denied(admin.write('releases/depri/maze', false), 'a flag that is not true');
  await denied(admin.write('releases/depri/maze', '2026-12-01'), 'a date');
  await denied(admin.write('releases/depri/Not-A-Game', true), 'a name that is not a type');
  await admin.write('releases/leaving/ttt', true); await admin.write('releases/leaving/war', '2026-12-04');
  assert.equal(await anon.read('releases/leaving/war'), '2026-12-04', 'Leaving soon: true or a plain date, a public read');
  await denied(me.write('releases/leaving/ttt', true), 'a player flagging a game leaving');
  await denied(admin.write('releases/leaving/ttt', 'Friday'), 'a date that is not one');
  await denied(admin.write('releases/leaving/ttt', false), 'false (cleared is nothing)');
  await admin.write('releases/leaving/ttt', null); await admin.write('releases/leaving/war', null);
  await admin.write('releases/ready/hex', true); await admin.write('releases/ready/hex', null);
  await denied(me.write('releases/ready/hex', true), 'a player marking a game ready');
  await denied(admin.write('releases/ready/hex', 'soon'), 'a flag that is not true');
  await admin.write('outLineup/hex', 0);
  await denied(admin.write('outLineup/hex', -1), 'a moment before time');
  await denied(me.write('outLineup/hex', 5), 'a player taking a game out of the lineup');
  await admin.write('releases/depri/hex', null);
  assert.equal(await anon.read('releases/depri/hex'), null, 'cleared');
});
test('game text rules: config/text/{type}/{field} the admin\'s alone, plain text within its length, anyone reads it; its log (admin/textLog) the admin\'s, entries never rewritten', async () => {
  const app = initializeApp({ apiKey: 'test', projectId: PROJECT, databaseURL: `https://${NS}.firebaseio.com`, appId: '1:1:web:1' }, 'c' + (++n));
  const db = D.getDatabase(app);
  D.connectDatabaseEmulator(db, HOST, PORT, { mockUserToken: { sub: 'uid-admin', user_id: 'uid-admin', admin: true } });
  const admin = { app, db, write: (p, v) => D.set(D.ref(db, p), v), update: v => D.update(D.ref(db), v), read: p => D.get(D.ref(db, p)).then(s => s.val()) };
  clients.push(admin);
  const me = client('uid-player'), anon = client(null);
  await admin.update({ 'config/text/rps/play': 'Throw a hand.', 'admin/textLog/l1': { at: 1, uid: 'uid-admin', game: 'rps', field: 'play', old: null, new: 'Throw a hand.' } });
  assert.equal(await anon.read('config/text/rps/play'), 'Throw a hand.', 'a public read');
  await denied(me.write('config/text/rps/play', 'Mine now.'), 'a player editing the words');
  await denied(admin.write('config/text/rps/play', 'A <b>bold</b> move.'), 'markup');
  await denied(admin.write('config/text/rps/play', 'x'.repeat(601)), 'too long');
  await denied(admin.write('config/text/rps/play', 7), 'not a string');
  await denied(admin.write('config/text/rps/bad field!', 'x'), 'a field name that is not one');
  await denied(admin.write('config/text/Not-A-Game/play', 'x'), 'a name that is not a type');
  await denied(me.read('admin/textLog'), 'a player reading the log');
  assert.ok(await admin.read('admin/textLog/l1'), 'the admin reads it');
  await denied(admin.write('admin/textLog/l1', { at: 2, uid: 'x', game: 'rps', field: 'win' }), 'a log line rewritten');
  // the weekly votes' planning notes (admin/voteNotes): the admin's alone, held to their shape
  await admin.update({ 'admin/voteNotes/2026-W53/text': 'Quiet week', 'admin/voteNotes/2026-W53/games/pool': { at: 1, n: 'fun' } });
  await denied(me.read('admin/voteNotes'), 'a player reading the vote notes'); await denied(me.write('admin/voteNotes/2026-W53/text', 'x'), 'a player writing them');
  await denied(admin.write('admin/voteNotes/soon/text', 'x'), 'not a week'); await denied(admin.write('admin/voteNotes/2026-W53/games/pool', { at: 1, n: 'x', z: 1 }), 'a field of its own');
  await admin.update({ 'admin/voteNotes/2026-W53/games/pool': null });
  await denied(admin.write('admin/textLog/l2', { at: 'now', uid: 'x', game: 'rps', field: 'win' }), 'a line not of its shape');
  await admin.write('config/text/rps', null);
  assert.equal(await anon.read('config/text/rps'), null, 'cleared');
});
