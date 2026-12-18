// The match's first reading never coming (December 2026, Jared: "Loading the match…" stayed over the board until he left
// and came back): a listener made on a dead socket hears nothing, so after LOAD_WATCH.ms the socket is bounced and the
// record read over HTTP and taken as the listener's would be (net/matchmaking.js loadWatch); after LOAD_WATCH.tries the
// bar says so with Leave game. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
globalThis.window.TTT_FIREBASE = { config: { apiKey: 'k', databaseURL: 'https://x.firebaseio.com' } };
const require = createRequire(import.meta.url);
const E = require('../engine.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const { state } = await import('../../src/ui/app.js');
const C = await import('../../src/net/connect.js');
const R = await import('../../src/net/room.js');
const MM = await import('../../src/net/matchmaking.js');

let offs = 0;
C.setFb({ uid: 'u-x', fns: {}, fnM: { httpsCallable: () => () => Promise.resolve({}) }, auth: { currentUser: { getIdToken: async () => 'tok' } }, db: {},
  m: { ref: (db, p) => p, onValue: () => () => {}, goOffline: () => { offs++; }, goOnline: () => {}, set: async () => {}, update: async () => {}, onDisconnect: () => ({ update: async () => {}, set: async () => {}, cancel: async () => {} }), serverTimestamp: () => 0 } });
C.setConnected(true);
MM.LOAD_WATCH.ms = 30;
const wait = ms => new Promise(ok => setTimeout(ok, ms));

test('a dead socket: bounced, the match read over HTTP, the bar gone', async () => {
  const rec = E.newOnlineMatch({ names: { X: 'Ann', O: 'Bo' }, games: { ttt: true }, timer: 0 }, E.makeRng('load'), 'm-load');
  const pub = { players: { X: { name: 'Ann' }, O: { name: 'Bo' } }, state: JSON.stringify(rec.state), timer: 0, mode: 'friend', status: 'playing' };
  let url = null;
  globalThis.fetch = async u => { url = u; return { ok: true, json: async () => pub }; };
  MM.enterGame('g-load-1234', 'X');
  assert.equal(R.net.status, 'connecting');
  await wait(80);
  assert.ok(offs >= 1, 'the socket bounced');
  assert.match(url, /\/games\/g-load-1234\/pub\.json\?.*auth=tok/);
  assert.equal(R.net.status, 'connected', 'Loading the match… gone');
  assert.equal(state.online.game, 'g-load-1234');
});
test('nothing ever comes: the bar says so, with Leave game', async () => {
  state.online = null;
  globalThis.fetch = async () => { throw new Error('offline'); };
  MM.enterGame('g-load-5678', 'O');
  await wait(30 * (MM.LOAD_WATCH.tries + 3));
  assert.equal(R.net.status, 'error');
  assert.match(R.net.msg, /Couldn't load the match/);
});
// Mid-match (December 2026, Jared's "Move didn't go through"): the record gone quiet, so a move the server took never
// showed and the next tap was refused. net/moves.js asks for recheckGame: bounced, re-read, taken only when newer.
test('a quiet record mid-match: re-read and taken only when newer', async () => {
  state.online = null;
  const rec = E.newOnlineMatch({ names: { X: 'Ann', O: 'Bo' }, games: { ttt: true }, timer: 0 }, E.makeRng('quiet'), 'm-quiet');
  const pubOf = st => ({ players: { X: { name: 'Ann' }, O: { name: 'Bo' } }, state: JSON.stringify(st), timer: 0, mode: 'friend', status: 'playing' });
  let serve = pubOf(rec.state), reads = 0;
  globalThis.fetch = async () => { reads++; return { ok: true, json: async () => serve }; };
  MM.enterGame('g-quiet-1234', 'X');
  await wait(80);
  const seq0 = E.parseMatch(R.room.match).state.seq;
  const b0 = offs;
  MM.recheckGame('unseen');
  await wait(20);
  assert.ok(offs > b0, 'bounced');
  assert.equal(E.parseMatch(R.room.match).state.seq, seq0, 'the same record: nothing changed');
  serve = pubOf(Object.assign({}, rec.state, { seq: seq0 + 2 }));
  MM.recheckGame('unseen');
  await wait(20);
  assert.equal(E.parseMatch(R.room.match).state.seq, seq0 + 2, 'a newer record: taken');
});
