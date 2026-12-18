'use strict';
// Run the actual callable handlers against a small in-memory RTDB. Tasks can collide before a commit.
// Only the database conditions are modelled here. The Emulator Suite checks the deployed rules too.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { readFileSync } = require('node:fs');
const { compileFunction } = require('node:vm');
const E = require('../engine.js');
const R = require('../../functions/serverRules.js');
const file = require.resolve('../../functions/index.js'), load = createRequire(file);
const server = compileFunction(readFileSync(file, 'utf8') +
  '\nreturn { ...exports, finishGame, indexDrop, sweepDrops, sweepDailyQueue, pruneRetained };', ['require', 'exports'], { filename: file });
const client = { v: E.CLIENT_VERSION, p: 'web' }, a = 'playerA', b = 'playerB', c = 'playerC';

function fixture() {
  const data = { users: Object.fromEntries([a, b, c].map(uid => [uid, { username: uid }])) };
  const get = path => structuredClone(path.split('/').reduce((obj, k) => obj?.[k], data) ?? null);
  const put = (path, value) => {
    const parts = path.split('/'), k = parts.pop(), obj = parts.reduce((o, key) => o[key] ??= {}, data);
    if (value === null) delete obj[k];
    else if (value?.['.sv']?.increment) obj[k] = (obj[k] || 0) + value['.sv'].increment;
    else obj[k] = structuredClone(value);
  };
  const f = { get, put, data, conflicts: 0, beforeWrite: null };
  const snap = v => ({ val: () => v, exists: () => v != null, child: k => snap(v?.[k] ?? null) });
  let next = 0;
  class Ref {
    constructor(path = '') { this.path = path; }
    child(key) { return new Ref(this.path + '/' + key); }
    push() { return { key: 'generated' + ++next }; }
    orderByChild(k) { return Object.assign(new Ref(this.path), { by: k }); }
    orderByValue() { return this.orderByChild('$value'); }
    orderByKey() { return this.orderByChild('$key'); }
    equalTo(v) { return Object.assign(new Ref(this.path), this, { filter: key => key === v }); }
    startAt(v) { this.min = v; return this; }
    endAt(v) { this.max = v; return this; }
    endBefore(v) { this.filter = key => key < v; return this; }
    limitToFirst(n) { this.limit = n; return this; }
    async get() {
      const v = get(this.path);
      if (this.path === 'gpresence') assert.ok(this.by === 'dropAt' && this.limit <= 50, 'only indexed, bounded reads');
      if (this.path === 'lbPair') assert.equal(this.filter(E.lbWeek(Date.now())), false, 'no read of this week');
      if (!this.by) return snap(v);
      const key = ([k, row]) => this.by === '$key' ? k : this.by === '$value' ? row : row[this.by] ?? null;
      const rows = Object.entries(v || {}).filter(row => this.filter ? this.filter(key(row)) :
        (this.min == null || key(row) >= this.min) && (this.max == null || key(row) <= this.max));
      return snap(Object.fromEntries(rows.sort((x, y) => key(x) - key(y)).slice(0, this.limit)));
    }
    async transaction(change) {
      change(null);   // cold cache
      const value = change(get(this.path));
      if (value !== undefined) put(this.path, value);
      return { committed: value !== undefined, snapshot: snap(get(this.path)) };
    }
    async update(up) { for (const [k, v] of Object.entries(up)) put(this.path ? this.path + '/' + k : k, v); }
    async set(v) { put(this.path, v); }
    async remove() { put(this.path, null); }
  }
  const db = { ref: p => new Ref(p) };
  async function commit(up) {
    if (f.beforeWrite) { const run = f.beforeWrite; f.beforeWrite = null; await run(up); }
    const stale = Object.entries(up).some(([p, v]) => {
      if (p.startsWith('lbRev/') || p.startsWith('lbPair/')) return v !== (get(p) || 0) + 1;
      if (p.endsWith('/pub/recorded')) return get(p)?.done || get(p)?.claim !== v.claim;
      if (p.endsWith('/seek')) { const q = get('dailyQueue/' + p.split('/')[1]); return v !== (q?.ticket || q?.at); }
      return false;
    });
    if (stale) { f.conflicts++; throw new Error('PERMISSION_DENIED'); }
    await db.ref().update(up);
  }
  const admin = { app: () => ({ options: {} }), database: () => db, initializeApp: opts => {
    if (opts.databaseAuthVariableOverride) {
      assert.equal(opts.databaseAuthVariableOverride.token.ttcGameWriter, true);
      return { database: () => ({ ref: () => ({ update: commit }) }) };
    }
  } };
  const api = server(id => {
    if (id === 'firebase-admin') return admin;
    if (id === './trivia.json' || id.startsWith('./src/')) return require('../../' + id);
    if (id === 'firebase-functions/v2') return { setGlobalOptions() {} };
    if (id === 'firebase-functions/logger') return { error: (...args) => { f.log = args; }, info() {}, warn() {} };
    return load(id);
  }, {});
  const call = (uid, fn, args) => api[fn].run({ auth: { uid, token: { firebase: { sign_in_provider: 'password' } } }, data: { client, ...args } });
  f.api = api;
  f.seek = uid => call(uid, 'dailySeek');
  f.pair = async (one, two) => { assert.ok((await f.seek(one)).waiting); const g = await f.seek(two); assert.ok(g.paired); return g.game; };
  f.lose = (uid, game) => call(uid, 'resign', { game });
  f.hide = uid => call(uid, 'lbShow', { on: false });
  return f;
}

test('Daily Random: simultaneous arrivals make one game. A legacy queue entry can be taken only once', async () => {
  for (const legacy of [false, true]) {
    const f = fixture();
    if (legacy) f.put('dailyQueue/' + c, { at: Date.now() - 1, client });
    const calls = await Promise.all([f.seek(a), f.seek(b)]);
    const paired = calls.filter(r => r.paired);
    assert.equal(paired.length, 1);
    assert.ok(f.conflicts, 'both initially saw the same pair or waiting player');
    const game = paired[0].game;
    assert.deepEqual(Object.keys(f.data.games), [game]);
    assert.equal(Object.keys(f.data.dailyQueue).length, legacy ? 1 : 0);
    if (legacy) assert.ok(f.data.daily[c][game]);
    for (const { uid } of Object.values(f.data.games[game].pub.players)) assert.ok(f.data.daily[uid][game]);
    assert.ok(f.data.dailyDue[game].at);
  }
});

test('Daily Random: cancellation and re-entry during a deal invalidate the original ticket', async () => {
  const f = fixture();
  await f.seek(a);
  f.beforeWrite = () => f.put('dailyQueue/' + a + '/ticket', 'replacement');
  assert.ok((await f.seek(b)).waiting);
  assert.equal(f.data.games, undefined);
  assert.equal(f.data.dailyQueue[a].ticket, 'replacement');
  assert.ok(f.data.dailyQueue[b]);
});

test('concurrent results sharing a player chain Elo and count both games, including during a visibility change', async () => {
  const f = fixture(), one = await f.pair(a, b), two = await f.pair(a, c);
  f.beforeWrite = () => f.hide(a);
  await Promise.all([f.lose(b, one), f.lose(c, two)]);
  const results = [one, two].map(id => {
    const g = f.data.games[id].pub;
    return g.result.rated[g.players.X.uid === a ? 'X' : 'O'];
  }).sort((x, y) => x.n - y.n);
  const first = R.skillUpdate(null, null, 1).X, last = R.skillUpdate(first, null, 1).X;
  assert.deepEqual(results.map(x => [x.before, x.after, x.n]), [[1000, first, 1], [first, last, 2]]);
  assert.equal(f.data.skill[a], last);
  assert.equal(f.data.lbMine[a].w, 2);
  assert.equal(f.data.lbAll[a], undefined);
  assert.equal(f.data.lbWeek[E.lbWeek(Date.now())][a], undefined);
  assert.equal(f.data.users[a].friend.wins, 2);
  assert.equal(await f.api.finishGame(one), false);
  assert.equal(f.data.users[a].friend.wins, 2);
});

test('a weekly cap counts one of two concurrent results and an interrupted write consumes no slot', async () => {
  const f = fixture(), one = await f.pair(a, b), two = await f.pair(a, b);
  f.put('admin/config/lb/cap', 1);
  await Promise.all([f.lose(b, one), f.lose(b, two)]);
  const results = [one, two].map(id => f.data.games[id].pub.result);
  assert.equal(results.filter(r => r.rated).length, 1);
  assert.equal(results.filter(r => r.unrated).length, 1);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, b)], 1);
  assert.equal(f.data.lbMine[a].n, 1);
  assert.equal(f.data.users[a].friend.wins, 2);

  const next = await f.pair(a, c);
  f.beforeWrite = () => f.put('games/' + next + '/pub/recorded', { claim: 'replacement', at: 1 });
  await f.lose(c, next);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, c)], undefined, 'stale finisher cannot commit');
  assert.equal(await f.api.finishGame(next), true);
  assert.equal(f.data.lbPair[E.lbWeek(Date.now())][E.lbPairKey(a, c)], 1);
  assert.equal(f.data.lbMine[a].n, 2);
});

test('disconnect sweep indexes legacy presence, excludes daily games and stale drops, and never fetches current pairs', async () => {
  const f = fixture(), id = await f.pair(a, b), t = Date.now(), old = { online: false, at: t - 130000 };
  f.put('gpresence/' + id, { X: old });
  assert.equal(await f.api.sweepDrops(t), 0);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  f.data.games[id].pub.mode = 'friend';
  f.put('gpresence/' + id, { X: { online: true, at: t }, dropAt: t - 1000 });
  assert.equal(await f.api.sweepDrops(t), 0);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  f.put('gpresence/' + id, { X: old });
  assert.equal(await f.api.sweepDrops(t), 1);
  assert.equal(f.data.gpresence[id].dropAt, 0);
  assert.equal(f.data.games[id].pub.result.winner, 'O');
  const up = {};
  await f.api.pruneRetained(t, up);
});
