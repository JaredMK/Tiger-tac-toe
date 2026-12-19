'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const NEWS = require('../../functions/news.js');

const T = 1900000000000;
const actor = { uid: 'boss', email: 'boss@example.com' };
const copy = (title = 'Release') => ({ title, body: 'A new game\n\nTry it today' });

// Exercise the same compare-and-swap contract as the rules, with a hook for forcing a concurrent write.
function fixture(values = {}) {
  const data = structuredClone(values);
  const get = path => structuredClone(path.split('/').reduce((v, key) => v?.[key], data) ?? null);
  const put = (path, value) => {
    const keys = path.split('/'), key = keys.pop();
    const node = keys.reduce((v, k) => v[k] ??= {}, data);
    if (value === null) delete node[key];
    else node[key] = structuredClone(value);
  };
  const f = { get, put, beforeWrite: null, now: T, retries: 0 };
  class Query {
    constructor(path) { this.path = path; }
    orderByKey() { this.by = 'key'; return this; }
    orderByChild(child) { this.by = child; return this; }
    endAt(end) { this.end = end; return this; }
    limitToLast(last) { this.last = last; return this; }
    limitToFirst(first) { this.first = first; return this; }
    async get() {
      const value = get(this.path);
      if (!this.by) return { val: () => value };
      const keys = Object.keys(value || {}).filter(k => this.end == null || value[k][this.by] <= this.end);
      keys.sort((a, b) => this.by === 'key' ? a.localeCompare(b) : value[a][this.by] - value[b][this.by]);
      return { val: () => Object.fromEntries(keys.slice(this.last ? -this.last : 0, this.first).map(k => [k, value[k]])) };
    }
  }
  const db = { ref: path => new Query(path) };
  const writer = { ref: () => ({
    async update(updates) {
      if (f.beforeWrite) { const write = f.beforeWrite; f.beforeWrite = null; await write(); }
      if (updates.newsState.rev !== (get('newsState/rev') ?? 0) + 1) {
        f.retries++;
        throw Object.assign(new Error('Permission denied'), { code: 'PERMISSION_DENIED' });
      }
      for (const [path, value] of Object.entries(updates)) put(path, value);
    },
  }) };
  f.store = NEWS.store(db, () => writer, () => f.now);
  return f;
}

test('news publishing, corrections, and withdrawal keep the three copies consistent', async () => {
  const f = fixture();
  const first = await f.store.publish(actor, copy(), true);
  f.put(`admin/newsLog/${first.id}/sent`, 4);
  f.put(`admin/newsLog/${first.id}/tried`, 5);
  f.put(`admin/newsLog/${first.id}/pushAt`, T + 1);
  assert.deepEqual(f.get(`newsArchive/${first.id}`), first);
  assert.deepEqual(f.get('config/news'), first);

  const revised = { ...first, ...copy('Correction') };
  assert.deepEqual(await f.store.edit(first.id, copy('Correction')), { news: revised, current: true });
  assert.deepEqual(f.get(`newsArchive/${first.id}`), revised);
  assert.deepEqual(f.get('config/news'), revised);
  assert.deepEqual(f.get(`admin/newsLog/${first.id}`), { ...revised, ...actor, push: true, sent: 4, tried: 5, pushAt: T + 1 });
  assert.deepEqual(Object.keys(f.get('admin/newsLog')), [String(first.id)], 'edit creates no delivery or publication event');

  const second = await f.store.publish(actor, copy('Second release'), false);
  assert.ok(second.id > first.id, 'same millisecond still gets a fresh publication ID');
  assert.equal(second.at, first.at);
  assert.equal((await f.store.edit(first.id, copy('Previous release'))).current, false);
  assert.deepEqual(f.get('config/news'), second);
  assert.equal(f.get(`newsArchive/${first.id}/title`), 'Previous release');
  await f.store.clear(actor);
  assert.equal(f.get('config/news'), null);
  assert.equal(f.get(`newsArchive/${second.id}`), null);
  assert.equal(f.get(`admin/newsLog/${second.id + 1}/newsId`), second.id);
  assert.equal(f.get(`newsArchive/${first.id}/title`), 'Previous release');
  assert.equal((await f.store.edit(second.id, copy('Withdrawn release'))).current, false);
  assert.equal(f.get(`admin/newsLog/${second.id}/title`), 'Withdrawn release');
  assert.equal(f.get(`newsArchive/${second.id}`), null);
  assert.equal(await f.store.edit(second.id + 1, copy()), null, 'a clear event cannot be edited as a publication');
});

test('stale corrections reload after publish, takedown, or pruning and preserve push results', async () => {
  const f = fixture();
  const first = await f.store.publish(actor, copy('First'), true);
  let second;
  f.beforeWrite = async () => { second = await f.store.publish(actor, copy('Second'), false); };
  assert.equal((await f.store.edit(first.id, copy('Corrected first'))).current, false);
  assert.deepEqual(f.get('config/news'), second);
  assert.equal(f.get(`newsArchive/${first.id}/title`), 'Corrected first');
  f.beforeWrite = () => f.store.clear(actor);
  assert.equal((await f.store.edit(second.id, copy('Corrected second'))).current, false);
  assert.equal(f.get('config/news'), null);
  assert.equal(f.get(`newsArchive/${second.id}`), null);
  assert.equal(f.get(`admin/newsLog/${second.id}/title`), 'Corrected second');

  f.beforeWrite = () => {
    f.now += NEWS.KEEP_MS + 1;
    f.put(`admin/newsLog/${first.id}/sent`, 5);
    return f.store.prune();
  };
  await f.store.edit(first.id, copy('Corrected old copy'));
  assert.equal(f.get(`newsArchive/${first.id}`), null);
  assert.equal(f.get(`admin/newsLog/${first.id}/title`), 'Corrected old copy');
  assert.equal(f.get(`admin/newsLog/${first.id}/sent`), 5);
  assert.equal(f.retries, 3);
});

test('backfill migrates recent legacy publications, excludes withdrawn and expired entries, and is safe to rerun', async () => {
  const old = T - NEWS.KEEP_MS - 1, recent = T - 500, withdrawn = T - 400, active = T - 200;
  const log = {
    [old]: { at: old, ...copy('Old') },
    [recent]: { at: recent, ...copy('Previous'), ...actor, push: true, sent: 8, tried: 9 },
    [withdrawn]: { at: withdrawn, ...copy('Withdrawn') },
    [withdrawn + 1]: { at: withdrawn + 1, clear: true },
  };
  const live = { id: active, at: active, ...copy('Live') };
  const f = fixture({ admin: { newsLog: log }, config: { news: live } });
  assert.equal(await f.store.backfill(), 2);
  assert.deepEqual(f.get('newsArchive'), {
    [recent]: { id: recent, at: recent, ...copy('Previous') },
    [active]: live,
  });
  assert.deepEqual(f.get('admin/newsLog'), { ...log, [active]: live });
  await f.store.clear(actor);
  assert.equal(await f.store.backfill(), null);
  assert.equal(f.get(`newsArchive/${active}`), null);
  assert.equal(f.get(`newsArchive/${withdrawn}`), null);
  assert.equal((await f.store.edit(old, copy('Corrected old message'))).current, false);
  assert.equal(f.get(`newsArchive/${old}`), null);
  assert.equal(f.get(`admin/newsLog/${old}/title`), 'Corrected old message');
});

test('news copy keeps blank lines and rejects empty, overlong, and markup content', () => {
  assert.deepEqual(NEWS.copyOf({ title: ' Release ', body: ' A  new game\r\n\r\n\r\nTry it today ' }), copy());
  assert.equal(NEWS.copyOf({ title: 'x'.repeat(61), body: 'text' }), null);
  assert.equal(NEWS.copyOf({ title: 'Title', body: 'x'.repeat(601) }), null);
  assert.equal(NEWS.copyOf({ title: 'Title', body: '  ' }), null);
  assert.equal(NEWS.copyOf({ title: 'Title', body: 'No <b>markup</b>' }), null);
});

test('a competing publication or withdrawal takes priority over delayed rotation news', async () => {
  const f = fixture(), rotation = { incoming: 'reels' };
  const prior = await f.store.publish(actor, copy('Prior'), false);
  f.now++;
  let newer;
  f.beforeWrite = async () => { newer = await f.store.publish(actor, copy('Newer'), false); };
  const post = await f.store.publishRotation('2026-W51', f.now, rotation, copy());
  assert.equal(f.retries, 1);
  assert.deepEqual(f.get('config/news'), newer);
  assert.deepEqual(f.get('newsArchive/' + prior.id), prior);
  assert.deepEqual(f.get('newsArchive/' + post.id), post);
  assert.equal(await f.store.publishRotation('2026-W51', f.now, rotation, copy()), null);
  assert.deepEqual(f.get('admin/newsLog/' + post.id), { ...post, email: 'Weekly Vote', wk: '2026-W51', push: false });
  f.now += 7 * 86400000;
  const at = f.now;
  f.beforeWrite = () => { f.now++; return f.store.clear(actor); };
  const delayed = await f.store.publishRotation('2026-W52', at, rotation, copy());
  assert.equal(f.get('config/news'), null);
  await f.store.backfill();
  assert.deepEqual(f.get('newsArchive/' + delayed.id), delayed);
  assert.equal(f.get('newsArchive/' + newer.id), null);
  assert.equal(f.get('newsArchive/' + delayed.id + '/rotation/incoming'), 'reels');
});

test('the admin can publish a game or Premium gift visual and a text correction preserves it', async () => {
  const f = require('./online-fixture.js').fixture();
  f.time = T;
  const auth = { uid: actor.uid, token: { admin: true, email: actor.email } };
  const publish = data => f.api.newsPublish.run({ auth, data: { ...copy(), ...data } });
  for (const visual of [null, 'game', {}, { kind: 'other' }, { kind: 'game' }, { kind: 'game', game: 'unknown-id' },
    { kind: 'game', game: 'reels', extra: true }, { kind: 'premium-gift', game: 'ttt' }]) {
    await assert.rejects(publish({ visual }), { code: 'invalid-argument' });
  }
  assert.equal(f.get('newsArchive'), null);
  const { id: plain } = await publish({ rotation: { incoming: 'ttt' } });
  assert.deepEqual(f.get('config/news'), { id: plain, at: T, ...copy() }, 'only the sweep may announce rotations');
  for (const visual of [{ kind: 'game', game: 'reels' }, { kind: 'premium-gift' }]) {
    const { id, at } = await publish({ visual });
    const news = { id, at, visual, ...copy() };
    assert.deepEqual(f.get('config/news'), news);
    assert.deepEqual(f.get('newsArchive/' + id), news);
    assert.deepEqual(f.get('admin/newsLog/' + id), { ...news, ...actor, push: false });
    const revised = { ...news, ...copy('Corrected') };
    await f.api.newsEdit.run({ auth, data: { ...revised, visual: { kind: 'game', game: 'ttt' }, push: true } });
    assert.deepEqual(f.get('config/news'), revised);
    assert.deepEqual(f.get('newsArchive/' + id), revised);
    assert.deepEqual(f.get('admin/newsLog/' + id), { ...revised, ...actor, push: false });
  }
  const history = fixture({ admin: { newsLog: f.get('admin/newsLog') }, config: { news: f.get('config/news') } });
  assert.equal(await history.store.backfill(), 3);
  assert.deepEqual(history.get('newsArchive'), f.get('newsArchive'));
});
