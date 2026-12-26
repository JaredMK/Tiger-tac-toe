// Exercise Firebase callbacks in the order a suspended phone can receive them, including after navigation.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
const storage = new Map(), visibility = [];
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
globalThis.window = { TTT_FIREBASE: { config: { apiKey: 'k', databaseURL: 'https://x.firebaseio.com' } }, addEventListener() {} };
globalThis.document = new Proxy({ visibilityState: 'visible', addEventListener(event, cb) { if (event === 'visibilitychange') visibility.push(cb); } }, { get: (t, k) => t[k] ?? stub() });
mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const E = createRequire(import.meta.url)('../engine.js');
const C = await import('../../src/net/connect.js');
const D = await import('../../src/net/daily.js');
const MM = await import('../../src/net/matchmaking.js');
const M = await import('../../src/net/moves.js');
const R = await import('../../src/net/room.js');
const A = await import('../../src/net/accounts.js');
const app = await import('../../src/ui/app.js');
const { state } = app;
const { KEY } = await import('../../src/ui/config.js');
const { setRender, renderMain } = await import('../../src/ui/render.js');
setRender(() => {});
(await import('../../src/audio/sound.js')).SND.play = () => {};
visibility.length = 0;
C.init(); R.init();
const changeVisibility = status => { document.visibilityState = status; for (const fn of visibility) fn(); };
const flush = () => new Promise(ok => setImmediate(ok));
const snap = value => ({ val: () => value });
const listeners = new Map(), writes = [], hooks = [];
const m = {
  ref: (_, path) => path, serverTimestamp: () => 'server',
  onValue(path, cb, fail) { listeners.set(path, { cb, fail }); return () => listeners.delete(path); },
  set: async () => {}, remove: async () => {},
  update: async (path, value) => writes.push({ path, value }),
  onDisconnect: path => ({ update: async value => hooks.push({ path, value }), cancel: async () => {} }),
};
const uid = 'user-x', a = 'game-12345', b = 'game-23456', path = id => 'games/' + id + '/pub';
const entry = { side: 'X', seq: 1, seen: 1 };
const emit = (p, v) => listeners.get(p).cb(snap(v));
function record(id, seq = 1, changes = {}) {
  const rec = E.newOnlineMatch({ names: { X: 'Ann', O: id }, games: { ttt: true }, timer: 0 }, E.makeRng(id), id);
  Object.assign(rec.state, { turn: 'X', seq }, changes);
  return { players: { X: { uid, name: 'Ann' }, O: { name: id } }, state: JSON.stringify(rec.state), timer: 0, mode: 'daily', status: 'playing', updated: 100 + seq };
}
test.beforeEach(() => {
  C.setFb({ db: {}, m, uid, auth: { currentUser: { uid } }, authM: { signOut: async () => {} } });
  C.setConnected(true);
  C.setCall(async () => ({ ok: true }));
  R.stopListening(); R.stopLobby(); MM.holdResume(null); D.dailyReset();
  writes.length = hooks.length = 0; listeners.clear(); storage.clear();
  Object.assign(state, { online: null, winner: null, screen: 'games', flash: null, spot: null, done: null });
  app.setMenuNote('');
  m.get = async () => snap(null);
});

test('Daily A foreground read, move reply and private-side events cannot touch B after a switch', async () => {
  D.setDaily({ [a]: entry, [b]: entry });
  await D.openDaily(a); emit(path(a), record(a));
  const read = Promise.withResolvers(), move = Promise.withResolvers();
  const oldPub = listeners.get(path(a)), side = 'games/' + a + '/sides/X';
  assert.ok(listeners.has(side));
  m.get = p => { assert.equal(p, path(a)); return read.promise; };
  changeVisibility('visible');
  C.setCall(() => move.promise);
  const pending = M.dbMove(0, 4);
  await D.openDaily(b);
  assert.equal(listeners.has(side), false, 'private listener detached without another value');
  assert.match(renderMain(), /loadviews/, 'the previous board is hidden while B loads');
  emit(path(b), record(b));
  read.resolve(snap(record(a, 2))); move.resolve({ ok: false, reason: 'turn' });
  await pending; await flush();
  oldPub.cb(snap(null)); oldPub.fail();
  assert.equal(state.online.game, b);
  assert.equal(state.setup.names.O, b);
  assert.equal(R.room.pub.players.O.name, b);
  assert.equal(R.net.status, 'connected');
  assert.equal(M.refusedNote, null);
});

test('late snapshots cannot reverse a turn, an updated clock or a same-sequence result', async () => {
  MM.enterGame(a, 'X');
  const latest = { ...record(a, 4), mode: 'friend' };
  emit(path(a), latest);
  emit(path(a), record(a, 3));
  emit(path(a), { ...record(a, 4), updated: latest.updated - 1 });
  assert.equal(R.room.pub, latest);
  const drop = E.applyOnlineResign(E.parseMatch(latest), 'X', 'drop');
  assert.equal(drop.rec.state.seq, 4);
  const over = { ...latest, state: JSON.stringify(drop.rec.state), status: 'over' };
  const read = Promise.withResolvers();
  m.get = () => read.promise;
  changeVisibility('visible');
  emit(path(a), { ...latest });
  read.resolve(snap(over)); await flush();
  assert.equal(state.winner, 'O');
  assert.equal(state.quitBy, 'drop');
  assert.equal(E.parseMatch({ state: JSON.stringify({ ...drop.rec.state, quitBy: 'invalid' }) }), null);
  emit(path(a), { ...over, result: { winner: 'O' } });
  emit(path(a), over); emit(path(a), latest);
  assert.equal(R.room.pub.result.winner, 'O');
  assert.equal(state.winner, 'O');
});

test('a delayed Premium snapshot cannot grant membership to the next signed-in account', () => {
  const signIn = uid => {
    const user = { uid, getIdTokenResult: async () => ({ claims: {} }) };
    C.fb.auth.currentUser = user;
    A.onAuthUser(user);
  };
  signIn(uid);
  const old = listeners.get(`premium/${uid}`).cb;
  const membership = snap({ on: true, via: 'apple' });
  old(membership);
  assert.equal(A.isPremium(), true);
  signIn('user-y');
  old(membership);
  assert.equal(A.acct.user.uid, 'user-y');
  assert.equal(A.isPremium(), false);
});

test('Go home keeps live presence through suspension and reconnect, including a real disconnect hook and the same server deadline', async () => {
  const deadline = Date.now() + 30000;
  const pub = { ...record(a, 1, { timer: { for: 'X', deadline } }), mode: 'friend' };
  MM.enterGame(a, 'X'); emit(path(a), pub);
  D.leaveForLater(null, null, 'menu');
  assert.equal(JSON.parse(storage.get(KEY + '.resume')).uid, uid);
  assert.equal(state.online, null);
  changeVisibility('hidden');
  assert.equal(writes.at(-1).value.away, true);
  changeVisibility('visible');
  const n = hooks.length;
  C.onConnected(false); C.onConnected(true);
  assert.equal(hooks.length, n + 1);
  assert.deepEqual(hooks.at(-1), { path: 'gpresence/' + a + '/X', value: { online: false, at: 'server' } });
  assert.deepEqual(writes.at(-1), { path: 'gpresence/' + a + '/X', value: { online: true, away: false, at: 'server' } });
  assert.equal(state.screen, 'menu');
  await MM.resumeMatch(); emit(path(a), pub);
  assert.equal(state.timer.deadline, deadline);
  assert.equal(MM.resumable, null);
  D.leaveForLater(null, null);
  emit(path(a) + '/status', 'over');
  assert.equal(MM.resumable, null);
});

test('a legacy hold must match the signed-in seat, transient network failures keep it, logout and account changes clear it', async () => {
  const legacy = { game: a, me: 'X' };
  MM.holdResume(legacy, true);
  m.get = async () => { throw Error('offline'); };
  await MM.checkResume();
  assert.equal(MM.resumable.game, a);
  C.onConnected(true);
  assert.equal(writes.length, 0);
  m.get = async () => snap({ ...record(a), mode: 'friend' });
  await MM.checkResume();
  assert.equal(MM.resumable.uid, uid);
  MM.resumeAccount('other');
  assert.equal(storage.has(KEY + '.resume'), false);
  MM.holdResume({ ...legacy, me: 'O' }, true);
  await MM.resumeMatch();
  assert.equal(MM.resumable, null);
  assert.equal(state.online, null);
  MM.holdResume(legacy);
  await A.logout();
  assert.equal(MM.resumable, null);
  const n = writes.length;
  C.onConnected(true);
  assert.equal(writes.length, n);
});

test('a Daily push before the first list snapshot reads the exact entry and waits before deciding it is missing', async () => {
  D.listenDaily(uid);
  const read = Promise.withResolvers(), reads = [];
  m.get = p => { reads.push(p); return read.promise; };
  const opened = D.openDaily(a); await flush();
  assert.deepEqual(reads, ['daily/' + uid + '/' + a]);
  assert.equal(app.menuNote, '');
  read.resolve(snap({ side: 'O', seq: 7, seen: 5 }));
  await opened;
  assert.equal(state.online.game, a);
  assert.equal(state.online.me, 'O');
  assert.equal(state.online.shownSeq, 5);
  D.leaveDaily();
  m.get = async () => { throw Error('offline'); };
  await D.openDaily(b);
  assert.match(app.menuNote, /internet/);
  m.get = async () => snap(null);
  await D.openDaily(b);
  assert.match(app.menuNote, /no longer/);
});

test('late push reads are ignored after choosing another game or switching accounts', async () => {
  D.listenDaily(uid);
  const read = Promise.withResolvers();
  m.get = () => read.promise;
  const first = D.openDaily(a); await flush();
  D.setDaily({ [b]: entry });
  await D.openDaily(b);
  read.resolve(snap(entry)); await first;
  assert.equal(state.online.game, b);
  D.leaveDaily();
  const nextRead = Promise.withResolvers();
  m.get = () => nextRead.promise;
  const second = D.openDaily(a); await flush();
  D.dailyReset(); D.listenDaily('other');
  nextRead.resolve(snap(entry)); await second;
  assert.equal(state.online, null);
  assert.deepEqual(D.daily, {});
});

test('Daily Random pairing received while the search call is pending opens after its waiting reply', async () => {
  D.listenDaily(uid);
  const reply = Promise.withResolvers();
  C.setCall(() => reply.promise);
  const searching = D.dailySeek();
  emit('daily/' + uid, { [a]: entry });
  reply.resolve({ ok: true, waiting: true });
  await searching; await flush();
  assert.equal(state.online.game, a);
});

// Jared, 26 December 2026: Random opponent counted to five and started over; cancelled and tapped again, it stood at 0:00.
test('a search cancelled and started again: the new search reaches the server after the cancel, and its clock is its own', async () => {
  const { fmtClock } = await import('../../src/ui/clock.js');
  mock.timers.reset(); mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1e12 });
  D.listenDaily(uid);
  const q = 'dailyQueue/' + uid, sent = [];
  C.setCall((name, d) => { const p = Promise.withResolvers(); sent.push({ name, ...p }); return p.promise; });
  const first = D.dailySeek(); await flush();
  mock.timers.tick(5000);
  emit(q, { at: 1e12 + 9000, ticket: 't1' });                 // the server's own time for it, this phone's clock behind
  assert.equal(fmtClock(D.seekMs()), '0:05', 'the count goes on');
  sent[0].resolve({ ok: true, waiting: true }); await first; await flush();
  assert.equal(D.seeking.ticket, 't1'); assert.equal(fmtClock(D.seekMs()), '0:05');
  mock.timers.tick(1000); assert.equal(fmtClock(D.seekMs()), '0:06');

  D.dailyUnseek(); assert.equal(D.seeking, null); assert.equal(state.screen, 'menu');
  const again = D.dailySeek(); await flush();
  assert.equal(state.screen, 'dseek');
  assert.deepEqual(sent.map(x => x.name), ['dailySeek', 'dailyUnseek'], 'held until the cancel has answered');
  mock.timers.tick(3000);
  emit(q, null); assert.equal(fmtClock(D.seekMs()), '0:03', "the cancel's own word does not end the new search");
  sent[1].resolve({ ok: true }); await flush(); await flush();
  assert.equal(sent[2].name, 'dailySeek');
  sent[2].resolve({ ok: true, waiting: true }); await again; await flush();
  emit(q, { at: 1e12 + 20000, ticket: 't2' });
  assert.equal(D.seeking.ticket, 't2'); assert.equal(fmtClock(D.seekMs()), '0:03');

  // cancelled before its first request has answered: the cancel goes after it, and a search never sent is never sent
  D.dailyUnseek(); D.dailySeek(); D.dailyUnseek(); await flush();
  assert.equal(D.seeking, null); assert.equal(sent[3].name, 'dailyUnseek');
  sent[3].resolve({ ok: true }); await flush(); await flush();
  assert.deepEqual(sent.slice(4).map(x => x.name), ['dailyUnseek']);
  sent[4].resolve({ ok: true }); await flush();

  // gone from the queue with no game: the screen says so, never Searching for nobody
  const last = D.dailySeek(); await flush();
  sent[5].resolve({ ok: true, waiting: true }); await last; emit(q, { at: 1, ticket: 't3' });
  emit(q, null); mock.timers.tick(3900); assert.equal(state.screen, 'dseek');
  mock.timers.tick(200); assert.equal(state.screen, 'menu'); assert.equal(D.seeking, null); assert.match(app.menuNote, /search stopped/);
  mock.timers.reset(); mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
});
