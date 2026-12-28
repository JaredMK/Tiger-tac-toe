// A move made online is never lost to a weak connection (December 2026, Jared: "it doesn't save it and I have to go
// again"): net/sendmove.js keeps it and sends it again until the server answers, the same move never played twice (the
// server's `seq` guard, core/records.js moveAgain, which the stand-in server here runs as functions/index.js does), and
// the board never goes back to before it meanwhile. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } }, configurable: true, writable: true });
globalThis.window.TTT_FIREBASE = { config: { apiKey: 'k', databaseURL: 'https://x.firebaseio.com' } };
const require = createRequire(import.meta.url);
const E = require('../engine.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const A = await import('../../src/ui/app.js');
const { state } = A;
const { SND } = await import('../../src/audio/sound.js');
SND.play = (n, o) => o;
const C = await import('../../src/net/connect.js');
const R = await import('../../src/net/room.js');
const MM = await import('../../src/net/matchmaking.js');
const M = await import('../../src/net/moves.js');
const S = await import('../../src/net/sendmove.js');
const { KEY } = await import('../../src/ui/config.js');
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (f()) return true; await wait(10); } return false; };

let srv = null, line = null;                                       // the server's game; how the line treats the next calls: [{ lost, answer, wait }]
const listeners = {};
const tell = () => { const l = listeners[`games/${srv.id}/pub`]; if (l && !srv.deaf) l({ val: () => JSON.parse(JSON.stringify(srv.pub)) }); };
C.setFb({ uid: 'u-x', fns: {}, fnM: { httpsCallable: () => () => Promise.resolve({}) }, auth: { currentUser: { uid: 'u-x', getIdToken: async () => 'tok' } }, db: {},
  m: { ref: (db, p) => p, onValue: (p, f) => { listeners[p] = f; if (srv && p === `games/${srv.id}/pub`) setTimeout(tell, 0); return () => { if (listeners[p] === f) delete listeners[p]; }; }, get: async () => ({ val: () => null }), goOffline: () => {}, goOnline: () => {}, set: async () => {}, update: async () => {}, remove: async () => {}, onDisconnect: () => ({ update: async () => {}, set: async () => {}, cancel: async () => {} }), serverTimestamp: () => 0 } });
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(srv.pub)) });
C.setConnected(true);
const netError = () => Object.assign(new Error('internal'), { code: 'functions/internal' });
C.setCall(async (name, d) => {
  if (name !== 'move' || d.kind) return { ok: true };
  srv.calls++;
  const how = line.shift() || {};
  if (how.wait) await wait(how.wait);
  if (how.lost) throw netError();
  const again = E.moveAgain ? E.moveAgain(srv.rec.state, 'X', d.seq) : null;
  const r = again || E.applyOnlineMove(srv.rec, 'X', d.square, d.move, E.makeRng('srv' + srv.calls), {});
  if (r.ok && r.rec) { srv.rec = r.rec; srv.played++; srv.pub.state = JSON.stringify(r.rec.state); srv.pub.updated++; tell(); }
  if (how.answer === 'lost') throw netError();
  return r.ok ? { ok: true, seq: srv.rec.state.seq } : { ok: false, reason: r.reason };
});
async function match(type, lineOf) {
  if (state.online) { R.stopListening(); state.online = null; }
  const id = 'g-save-' + Math.random().toString(36).slice(2, 8);
  const rec = E.newOnlineMatch({ names: { X: 'Ann', O: 'Bo' }, games: { [type]: true }, timer: 0 }, E.makeRng(id), id);
  rec.state.turn = 'X';
  srv = { id, rec, calls: 0, played: 0, pub: { players: { X: { name: 'Ann', uid: 'u-x' }, O: { name: 'Bo', uid: 'u-o' } }, state: JSON.stringify(rec.state), timer: 0, mode: 'daily', status: 'playing', updated: 1 } };
  line = lineOf;
  MM.enterGame(id, 'X', { seen: 0, seq: 0 });
  assert.ok(await until(() => R.room && state.squares && state.squares[0].mini.type === type && !R.presenting()));
  MM.closeIntro();
  state.screen = 'mini'; state.zoom = 0;
}
const saved = () => srv.rec.state.squares[0].mini.cells[4];

test('the request never got there: sent again by itself, the mark never leaves the board', async () => {
  await match('ttt', [{ lost: true }, { lost: true }]);
  M.dbMove(0, 4, null);
  assert.equal(state.squares[0].mini.cells[4], 'X', 'shown at once');
  let gone = false;
  await until(() => { if (state.squares[0].mini.cells[4] !== 'X') gone = true; return srv.played === 1; });
  assert.equal(saved(), 'X', 'the server has it');
  assert.equal(gone, false, 'never taken back meanwhile');
});
test('the answer lost: the server has the move, and it is not played twice', async () => {
  await match('ttt', [{ answer: 'lost' }]);
  M.dbMove(0, 4, null);
  assert.ok(await until(() => srv.calls >= 2 || !R.moveWait));
  await wait(50);
  assert.equal(srv.played, 1); assert.equal(saved(), 'X');
  assert.notEqual(state.notice, 'No connection');
});
test('the answer lost where the turn goes on (Risky Rolls): one tap is one roll', async () => {
  await match('pig', [{ answer: 'lost' }]);
  M.dbMove(0, 'roll', null);
  await until(() => srv.calls >= 2); await wait(100);
  assert.equal(srv.played, 1);
});
test('a slow server: the move played here stays on the board until the record has it', async () => {
  await match('ttt', [{ wait: 3500 }]);
  M.dbMove(0, 4, null);
  let gone = false;
  assert.ok(await until(() => { if (state.squares[0].mini.cells[4] !== 'X') gone = true; return srv.played === 1; }));
  assert.equal(gone, false);
  assert.ok(await until(() => state.turn === 'O'));
});
test('the server took it but the record goes quiet: the controls wait for the record, read again', async () => {
  await match('pig', []);
  srv.deaf = true;
  M.dbMove(0, 'roll', null);
  await until(() => srv.played === 1); await wait(100);
  assert.ok(R.moveWait, 'not this player\'s to tap again on the board from before');
  assert.ok(await until(() => R.parseMatch(R.room.match).state.seq === srv.rec.state.seq), 're-read');
  assert.ok(await until(() => !R.moveWait));
});
test('back to the menu while it is still going out: it still gets there', async () => {
  await match('ttt', [{ wait: 60, lost: true }]);
  M.dbMove(0, 4, null);
  R.stopListening(); state.online = null; state.screen = 'games';
  assert.ok(await until(() => srv.played === 1));
  assert.equal(saved(), 'X');
});
test('opened again while it is still going out: the controls wait for it, no second go', async () => {
  await match('pig', [{ wait: 400 }]);
  const id = srv.id;
  M.dbMove(0, 'roll', null);
  R.stopListening(); state.online = null; state.screen = 'games';
  MM.enterGame(id, 'X', { seen: 0, seq: 0 });
  assert.ok(await until(() => R.moveWait), 'held');
  assert.ok(await until(() => srv.played === 1 && !R.moveWait), 'and let go once the record shows the move');
});
test('the app closed before the server had it: kept on the device, sent as the account is known again; another account never sends it', async () => {
  await match('ttt', []);
  localStorage.setItem(KEY + '.sending', JSON.stringify({ [srv.id]: { uid: 'u-other', at: Date.now(), data: { game: srv.id, square: 0, move: 4, seq: 0 } } }));
  S.sendKept(); await wait(30);
  assert.equal(srv.calls, 0);
  localStorage.setItem(KEY + '.sending', JSON.stringify({ [srv.id]: { uid: 'u-x', at: Date.now(), data: { game: srv.id, square: 0, move: 4, seq: 0 } } }));
  S.sendKept();
  assert.ok(await until(() => srv.played === 1));
  await wait(20);
  assert.equal(localStorage.getItem(KEY + '.sending'), null, 'gone once the server has it');
});
test('the line down for a while: the move is kept, then sent when it is back', async () => {
  await match('ttt', [{ lost: true }, { lost: true }, { lost: true }]);
  C.setConnected(false);
  M.dbMove(0, 4, null);
  await wait(1700);
  assert.equal(srv.played, 0); assert.equal(state.squares[0].mini.cells[4], 'X');
  C.setConnected(true); S.sendNow();
  assert.ok(await until(() => srv.played === 1));
});
test('refused by the server (the turn gone by its clock): taken back, and not sent again', async () => {
  await match('ttt', []);
  srv.rec.state.turn = 'O';
  M.dbMove(0, 4, null);
  assert.ok(await until(() => !R.moveWait));
  await wait(600);
  assert.equal(srv.calls, 1); assert.equal(state.squares[0].mini.cells[4], null);
});
test('the server: a repeat is answered, a move the match has moved past is not, an older app is served as before', async () => {
  const st = { seq: 5, recent: [{ seq: 4, by: 'O' }, { seq: 5, by: 'X' }] };
  assert.equal(E.moveAgain(st, 'X', 5), null);
  assert.equal(E.moveAgain(st, 'X', undefined), null);
  assert.deepEqual(E.moveAgain(st, 'X', 4), { ok: true, again: true });
  assert.deepEqual(E.moveAgain(st, 'X', 3), { ok: false, reason: 'stale' });
  assert.deepEqual(E.moveAgain({ seq: 5, recent: [{ seq: 5, by: 'X', timeout: true }] }, 'X', 4), { ok: false, reason: 'stale' });
});
