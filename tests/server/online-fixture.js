'use strict';
// Run the actual callable handlers against a small in-memory RTDB. Tasks can collide before a commit.
// Only the database conditions are modelled here. The Emulator Suite checks the deployed rules too.
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { readFileSync } = require('node:fs');
const { compileFunction } = require('node:vm');
const E = require('../engine.js');
const file = require.resolve('../../functions/index.js'), load = createRequire(file);
const server = compileFunction(readFileSync(file, 'utf8') +
  '\nreturn { ...exports, finishGame, indexDrop, sweepDrops, sweepDailyQueue, sweepDailyPairs, pruneRetained, applyVotes };', ['require', 'exports', 'Date'], { filename: file });
const client = { v: E.CLIENT_VERSION, p: 'web' }, a = 'playerA', b = 'playerB', c = 'playerC';

function fixture() {
  const watchers = new Set();
  const subscribe = (path, fn) => {
    const listener = { path, fn };
    watchers.add(listener);
    fn(snap(get(path)));
    return () => watchers.delete(listener);
  };
  const notify = paths => {
    for (const { path, fn } of watchers) {
      if (paths.some(p => p === path || p.startsWith(path + '/') || path.startsWith(p + '/'))) fn(snap(get(path)));
    }
  };
  const data = { users: Object.fromEntries([a, b, c].map(uid => [uid, { username: uid }])) };
  const get = path => structuredClone(path.split('/').reduce((obj, k) => obj?.[k], data) ?? null);
  const write = (path, value) => {
    const parts = path.split('/'), k = parts.pop(), obj = parts.reduce((o, key) => o[key] ??= {}, data);
    if (value === null) delete obj[k];
    else if (value?.['.sv']?.increment) obj[k] = (obj[k] || 0) + value['.sv'].increment;
    else obj[k] = structuredClone(value);
  };
  const put = (path, value) => { write(path, value); notify([path]); };
  const f = { get, put, subscribe, data, conflicts: 0, beforeWrite: null };
  const snap = v => ({ val: () => v, exists: () => v != null, child: k => snap(v?.[k] ?? null) });
  let next = 0;
  class Ref {
    constructor(path = '') { this.path = path; }
    child(key) { return new Ref(this.path + '/' + key); }
    push(value) {
      const key = 'generated' + ++next;
      if (value !== undefined) put(this.path + '/' + key, value);
      return { key };
    }
    orderByChild(k) { return Object.assign(new Ref(this.path), { by: k }); }
    orderByValue() { return this.orderByChild('$value'); }
    orderByKey() { return this.orderByChild('$key'); }
    equalTo(v) { return Object.assign(new Ref(this.path), this, { filter: key => key === v }); }
    startAt(v) { this.min = v; return this; }
    endAt(v) { this.max = v; return this; }
    endBefore(v) { this.filter = key => key < v; return this; }
    limitToFirst(n) { this.limit = n; return this; }
    limitToLast(n) { this.last = n; return this; }
    async get() {
      const v = get(this.path);
      if (this.path === 'gpresence') assert.ok(this.by === 'dropAt' && this.limit <= 50, 'only indexed, bounded reads');
      if (this.path === 'lbPair') assert.equal(this.filter(E.lbWeek(Date.now())), false, 'no read of this week');
      if (!this.by) return snap(v);
      const key = ([k, row]) => this.by === '$key' ? k : this.by === '$value' ? row : row[this.by] ?? null;
      const rows = Object.entries(v || {}).filter(row => this.filter ? this.filter(key(row)) :
        (this.min == null || key(row) >= this.min) && (this.max == null || key(row) <= this.max));
      return snap(Object.fromEntries(rows.sort((x, y) => key(x) - key(y)).slice(this.last ? -this.last : 0, this.limit)));
    }
    async transaction(change) {
      change(null);   // cold cache
      const value = change(get(this.path));
      if (value !== undefined) put(this.path, value);
      return { committed: value !== undefined, snapshot: snap(get(this.path)) };
    }
    async update(up) {
      const paths = Object.keys(up).map(k => this.path ? this.path + '/' + k : k);
      Object.values(up).forEach((v, i) => write(paths[i], v));
      notify(paths);
    }
    async set(v) { put(this.path, v); }
    async remove() { put(this.path, null); }
  }
  const db = { ref: p => new Ref(p) };
  async function commit(up) {
    if (f.beforeWrite) { const run = f.beforeWrite; f.beforeWrite = null; await run(up); }
    const stale = Object.entries(up).some(([p, v]) => {
      if (p === 'newsState') return v.rev !== (get('newsState/rev') || 0) + 1;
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
      const { token, uid } = opts.databaseAuthVariableOverride;
      if (token.ttcNewsWriter) assert.equal(uid, 'ttc-internal-news-writer');
      else assert.equal(token.ttcGameWriter, true);
      return { database: () => ({ ref: () => ({ update: commit }) }) };
    }
  } };
  const api = server(id => {
    if (id === 'firebase-admin') return admin;
    if (id === './trivia.json' || id.startsWith('./src/')) return require('../../' + id);
    if (id === 'firebase-functions/v2') return { setGlobalOptions() {} };
    if (id === 'firebase-functions/logger') return { error: (...args) => { f.log = args; }, info() {}, warn() {} };
    return load(id);
  }, {}, class extends Date { static now() { return f.time ?? Date.now(); } });
  const call = (uid, fn, args) => api[fn].run({ auth: { uid, token: { firebase: { sign_in_provider: 'password' } } }, data: { client, ...args } });
  f.api = api;
  f.call = call;
  f.seek = uid => call(uid, 'dailySeek');
  f.pair = async (one, two) => { assert.ok((await f.seek(one)).waiting); const g = await f.seek(two); assert.ok(g.paired); return g.game; };
  f.lose = (uid, game) => call(uid, 'resign', { game });
  f.hide = uid => call(uid, 'lbShow', { on: false });
  return f;
}

module.exports = { fixture, a, b, c };
