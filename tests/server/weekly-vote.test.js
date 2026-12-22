'use strict';
// Several independent copies of the voting page use the real callables and vote sweep, with a shared
// in-memory database and a clock we can move across the New York week boundary. No project access.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { compileFunction } = require('node:vm');
const { transformSync } = require('esbuild');
const { fixture, a, b, c } = require('./online-fixture.js');
const { premiumOn } = require('../../functions/premium.js');
const { lineup } = require('../../src/core/games.js');
const E = require('../engine.js');
const wk = '2026-W51', close = Date.parse('2026-12-20T17:00:00Z'), live = Date.parse('2026-12-21T17:00:00Z');
const plan = { add: { a: 'piggy', b: 'reels' }, leave: { a: 'ttt', b: 'c4' } };

function week() {
  const f = fixture();
  f.time = close - 3600000;
  f.put('features/premium', true);
  for (const uid of [a, b, c]) f.put('premium/' + uid, { on: true, via: 'admin', at: f.time });
  f.put('releases', { ttt: true, c4: true, piggy: false, reels: false });
  f.put('votes/' + wk, plan);
  return f;
}

const changeEvent = (params, before, after, time, id = 'test-event') => ({
  id, time: new Date(time).toISOString(), params, data: { before: { val: () => before }, after: { val: () => after } },
});

test('lineup history records effective transitions at their original time with one entry per event', async () => {
  const f = week(), at = f.time - 60000;
  const wrote = (...args) => f.api.lineupReleaseHistory.run(changeEvent(...args));
  await wrote({ type: 'ttt' }, null, true, at, 'default-was-already-live');
  await wrote({ type: 'soon' }, null, { reels: true }, at);
  assert.equal(f.get('admin/lineupHistory'), null);
  await wrote({ type: 'ttt' }, true, false, at, 'off');
  await wrote({ type: 'ttt' }, false, true, at + 1, 'on');
  await wrote({ type: 'ttt' }, true, false, at, 'off');
  const history = Object.values(f.get('admin/lineupHistory/ttt')).sort((a,b) => a.at - b.at);
  assert.deepEqual(history, [{ at, on: false }, { at: at + 1, on: true }]);
});

test('lineup vote history preserves both ballots and candidates replaced or cleared during the week', async () => {
  const f = week();
  const wrote = (before, after, time) => f.api.lineupVoteHistory.run(changeEvent({ wk }, before, after, time));
  await wrote(null, plan, E.voteTimes(wk).open - 1000);
  assert.equal(f.get('admin/lineupVoteHistory'), null, 'future drafts are not historical appearances');
  await f.api.applyVotes(f.time);
  assert.deepEqual(f.get('admin/lineupVoteHistory/' + wk), {
    add: { piggy: true, reels: true }, leave: { ttt: true, c4: true },
  });
  const changed = { add: { a: 'piggy', b: 'fmerge' } };
  await wrote(plan, changed, f.time);
  await wrote(changed, null, f.time);
  await wrote(null, { add: { a: 'psoccer', b: 'fmerge' } }, close);
  assert.deepEqual(f.get('admin/lineupVoteHistory/' + wk), {
    add: { piggy: true, reels: true, fmerge: true }, leave: { ttt: true, c4: true },
  });
});

// Load fresh ES module state per mock player. Supply the network, account, and decorative art at the edges.
// Both the ballot listener and the rendered percentages and checkboxes come from the game's own modules.
function pageModule(path) {
  const filename = require.resolve('../../src/' + path + '.js');
  const code = transformSync(readFileSync(filename, 'utf8'), { format: 'cjs' }).code;
  const load = compileFunction(code, ['module', 'require'], { filename });
  return imports => {
    const module = { exports: {} };
    load(module, id => {
      assert.ok(id in imports, 'missing page dependency ' + id);
      return imports[id];
    });
    return module.exports;
  };
}
const loadClient = pageModule('net/votes'), loadPage = pageModule('ui/votes'), loadReleases = pageModule('net/releases');
function phone(f, uid, platform = 'web') {
  const off = [], m = {
    ref: (_, path) => path,
    onValue(path, fn) {
      const unsub = f.subscribe(path, fn);
      off.push(unsub);
      return unsub;
    },
  };
  const connect = { fb: { db: {}, m }, serverNow: () => f.time, call: (fn, data) => f.call(uid, fn, data) };
  const accounts = { acct: { user: { uid } }, isPremium: () => premiumOn(f.get('premium/' + uid), f.time) };
  const releases = loadReleases({
    '../core/config.js': E, '../core/games.js': E, '../core/client.js': E, '../core/timer.js': E, '../games/index.js': E,
    './platform.js': { PLATFORM: platform }, './accounts.js': accounts, './connect.js': connect, '../ui/config.js': { KEY: uid },
    '../ui/app.js': { state: { screen: 'menu' } }, '../ui/render.js': { render() {} },
  });
  m.onValue('features/premium', s => releases.setPremiumLive(s.val()));
  m.onValue('releases', s => releases.setReleases(s.val()));
  const net = loadClient({ './connect.js': connect, './accounts.js': accounts, './releases.js': releases,
    '../core/votes.js': E, '../ui/render.js': { render() {} } });
  const page = loadPage({ '../net/pro.js': { PRO_TAG: '<mark>★ PRO</mark>' }, '../net/connect.js': connect, '../net/accounts.js': accounts, '../net/releases.js': releases,
    '../net/votes.js': net, '../games/index.js': E, './app.js': { esc: String }, './comic.js': { rays: () => '' },
    './config.js': { KEY: 'test' }, './fx.js': { fxAttr: () => '' }, './lineup.js': { preview: () => '', resetFlip() {}, cardPlaytest: () => '', voteCard: (_, html) => html } });
  page.setVotesOpen(true);
  net.watchVotes();
  return {
    html: () => page.renderVotes('menu'), state: net.voteNow, cast: net.castVote,
    visible: releases.visibleTypes, tryGame: net.authorizePlaytest,
    refresh() { for (const stop of off) stop(); return phone(f, uid, platform); },
  };
}

test('weekly votes: three mock members see each other’s updates, change both choices and refresh independently', async () => {
  const f = week(), ann = phone(f, a), ben = phone(f, b), cy = phone(f, c), free = phone(f, 'free');
  assert.deepEqual(ann.state().plan, plan);
  assert.equal(await free.cast('add', 'piggy'), false);
  assert.equal((await f.call('free', 'voteCast', { kind: 'leave', type: 'ttt' })).reason, 'premium');
  assert.equal((await f.call(a, 'voteCast', { kind: 'leave', type: 'reels' })).reason, 'pick');
  assert.equal(f.get('voteBallot'), null);
  await Promise.all([ann.cast('add', 'piggy'), ben.cast('add', 'reels'), cy.cast('add', 'piggy'),
    ann.cast('leave', 'ttt'), ben.cast('leave', 'c4'), cy.cast('leave', 'ttt')]);
  assert.deepEqual(ben.state().tally, { add: { piggy: 2, reels: 1 }, leave: { ttt: 2, c4: 1 } });
  assert.deepEqual(ben.state().ballot, { add: 'reels', leave: 'c4' });
  assert.deepEqual(cy.state().ballot, { add: 'piggy', leave: 'ttt' });
  assert.match(free.html(), /Fruit Reels 33%/);
  assert.match(free.html(), /Four in a Row 33%/);

  await ann.cast('add', 'reels');
  assert.deepEqual(cy.state().tally, { add: { piggy: 1, reels: 2 }, leave: { ttt: 2, c4: 1 } });
  await ann.cast('leave', 'c4');
  await f.call(a, 'voteCast', { kind: 'leave', type: 'c4' });   // a retried request must not count twice
  const refreshed = ann.refresh();
  const expected = { add: { piggy: 1, reels: 2 }, leave: { ttt: 1, c4: 2 } };
  assert.deepEqual(f.get('voteTally/' + wk), expected);
  for (const viewer of [refreshed, ben, cy, free]) {
    assert.deepEqual(viewer.state().tally, expected);
    assert.match(viewer.html(), /Fruit Reels 67%/);
    assert.match(viewer.html(), /Four in a Row 67%/);
  }
  assert.deepEqual(refreshed.state().ballot, { add: 'reels', leave: 'c4' });
  assert.equal((refreshed.html().match(/aria-checked="true"/g) || []).length, 2);
  assert.deepEqual(free.state().ballot, {});
  assert.deepEqual(cy.refresh().state().ballot, { add: 'piggy', leave: 'ttt' });
});

test('weekly votes: each playtest needs a current candidate, membership, and an open vote on the server', async () => {
  const f = week(), ann = phone(f, a);
  for (const type of ['piggy', 'reels', 'ttt', 'c4']) assert.deepEqual(await ann.tryGame(type), { ok: true });
  const check = (uid, type, week = wk) => f.call(uid, 'votePlaytest', { type, wk: week });
  assert.equal((await check(a, 'pig')).reason, 'pick');
  assert.equal((await check('free', 'reels')).reason, 'premium');
  assert.equal((await check(a, 'reels', E.weekAdd(wk, -1))).reason, 'closed');
  assert.equal((await f.call(a, 'voteCast', { wk: E.weekAdd(wk, 1), kind: 'add', type: 'reels' })).reason, 'closed');
  await assert.rejects(f.api.votePlaytest.run({ data: { wk, type: 'reels' } }), { code: 'unauthenticated' });
  f.put('features/premium', false);
  assert.equal((await check(a, 'ttt')).reason, 'hidden');
  f.put('features/premium', true);
  f.put('premium/' + b, { on: true, until: f.time });
  assert.equal((await check(b, 'ttt')).reason, 'premium');
  f.time = close;
  assert.equal((await check(a, 'reels')).reason, 'closed');
  assert.equal(f.get('voteBallot'), null);
  assert.equal(f.get('voteTally'), null);
});

test('weekly votes: the close flags the winners and only the Monday go-live changes the lineup and new deals', async () => {
  const f = week(), ann = phone(f, a), cy = phone(f, c);
  let ios = phone(f, b, 'ios');
  // A member changes both picks while the first responses are still in flight.
  await Promise.all([ann.cast('add', 'piggy'), ann.cast('leave', 'ttt'), ann.cast('add', 'reels'), ann.cast('leave', 'c4'),
    ios.cast('add', 'reels'), ios.cast('leave', 'c4'), cy.cast('add', 'piggy'), cy.cast('leave', 'ttt')]);
  const candidates = types => types.filter(t => ['ttt', 'c4', 'piggy', 'reels'].includes(t)).sort();
  const rotation = async expected => {
    assert.deepEqual(candidates(ann.visible()), expected, 'the open web page follows the release switches');
    assert.deepEqual(candidates(ios.visible()), expected, 'the iOS game picker agrees');
    const id = await f.pair(a, b);
    assert.deepEqual(candidates(JSON.parse(f.get('games/' + id + '/pub/state')).games), expected);
    return id;
  };
  const sweep = at => { f.time = at; return f.api.applyVotes(at); };
  assert.equal(await sweep(close - 1), 0);
  assert.equal(f.get('voteDone/' + wk), null);
  f.put('features/premium', false);
  assert.equal(await sweep(close), 0, 'while Premium is hidden a closed ballot decides nothing');
  assert.equal(f.get('voteDone/' + wk), null);
  assert.equal(f.get('releases/soon'), null, 'no Coming soon flag while hidden');
  f.put('features/premium', true);
  const ongoing = await rotation(['c4', 'ttt']);
  assert.equal(await sweep(close), 1);
  assert.equal(ann.state().phase, 'closed');
  assert.equal(ann.state().done.add.win, 'reels');
  assert.equal(ann.state().done.leave.win, 'c4');
  assert.equal((await f.call(b, 'voteCast', { kind: 'leave', type: 'ttt' })).reason, 'closed');
  assert.equal(await ann.cast('add', 'piggy'), false);
  assert.deepEqual(f.get('voteTally/' + wk), { add: { piggy: 1, reels: 2 }, leave: { ttt: 1, c4: 2 } });
  const closed = lineup(f.data.releases, 'web');
  assert.deepEqual(closed.soon, ['reels']);
  assert.deepEqual(closed.leaving, ['c4']);
  assert.equal(await sweep(live - 1), 0);
  assert.equal(f.get('config/news'), null, 'closing the vote does not announce a rotation');
  assert.equal(f.get('newsArchive'), null);
  ios = ios.refresh();
  assert.equal(ios.state().wk, wk, 'last week’s result survives a Monday reload until go-live');
  assert.match(ios.html(), /Coming in: Fruit Reels/);
  assert.match(ios.html(), /Leaving: Four in a Row/);
  await rotation(['c4', 'ttt']);

  f.time = live;
  assert.equal(ios.state().phase, 'closed', 'the result stays visible until the server applies it');
  assert.equal(await sweep(live), 1);
  assert.equal(f.get('voteDone/' + wk + '/live'), live);
  const news = f.get('config/news');
  assert.deepEqual(news, { id: live, at: live, rotation: { incoming: 'reels', outgoing: 'c4' },
    title: 'Weekly Vote results', body: 'Fruit Reels joined the lineup. Four in a Row left the lineup.' });
  assert.deepEqual(f.get('newsArchive/' + news.id), news);
  assert.equal(f.get('admin/newsLog/' + news.id + '/push'), false);
  assert.equal(ios.state(), null);
  await rotation(['reels', 'ttt']);
  assert.equal(ios.refresh().html(), '');
  assert.deepEqual(candidates(JSON.parse(f.get('games/' + ongoing + '/pub/state')).games), ['c4', 'ttt'], 'existing games are unchanged');
  assert.deepEqual(lineup(f.data.releases, 'web').soon, []);
  assert.deepEqual(lineup(f.data.releases, 'web').leaving, []);
  assert.equal(await sweep(live + 60000), 0, 'repeat sweep is harmless');
  assert.deepEqual(Object.values(f.get('newsArchive')), [news]);
  assert.deepEqual(Object.values(f.data.admin.voteLog).map(e => e.what), ['closed', 'live']);
  assert.deepEqual(Object.values(f.data.admin.scheduleLog).map(e => e.type).sort(), ['c4', 'reels']);
});

function ready() {
  const f = week();
  f.time = live;
  f.put('voteTally/' + wk, { add: { reels: 2 }, leave: { c4: 1 } });
  return f;
}

test('weekly votes: only changed switches appear, including when a release uses its default', async () => {
  for (const [flags, expected] of [
    [{ reels: true, c4: false }, null],
    [{ reels: true }, { outgoing: 'c4' }],
    [{ c4: false }, { incoming: 'reels' }],
  ]) {
    const f = ready();
    f.put('releases', flags);
    await f.api.applyVotes(live);
    const news = f.get('config/news');
    assert.deepEqual(news?.rotation ?? null, expected);
    if (news) {
      assert.equal(news.body.includes('Fruit Reels'), !!expected.incoming);
      assert.equal(news.body.includes('Four in a Row'), !!expected.outgoing);
    } else assert.equal(f.get('admin/newsLog'), null);
    f.put('releases/reels', false);   // a subsequent admin switch is independent of this vote
    await f.api.applyVotes(live + 60000);
    assert.deepEqual(f.get('config/news'), news);
    assert.equal(f.get('releases/reels'), false);
  }
});

test('weekly votes: simultaneous sweeps and a retry after a missing acknowledgement create one post', async () => {
  const f = ready();
  await Promise.all([f.api.applyVotes(live), f.api.applyVotes(live)]);
  const news = f.get('config/news');
  assert.deepEqual(Object.values(f.get('admin/voteLog')).map(e => e.what), ['closed', 'live']);
  assert.deepEqual(Object.values(f.get('newsArchive')), [news]);
  assert.equal(f.get('admin/rotationPending/' + wk), null);
  const admin = { uid: 'boss', token: { admin: true } };
  const corrected = { ...news, body: 'An updated announcement.' };
  await f.api.newsEdit.run({ auth: admin, data: { ...corrected, rotation: { incoming: 'ttt' }, push: true } });
  assert.deepEqual(f.get('config/news'), corrected);
  assert.deepEqual(f.get('newsArchive/' + news.id), corrected);
  assert.equal(f.get('admin/newsLog/' + news.id + '/push'), false);
  await f.api.newsPublish.run({ auth: admin, data: { clear: true } });
  f.put('admin/rotationPending/' + wk, { at: live, rotation: news.rotation });
  await f.api.applyVotes(live + 60000);
  assert.equal(f.get('config/news'), null, 'a retry cannot resurrect withdrawn news');
  assert.equal(f.get('newsArchive/' + news.id), null);
  assert.equal(Object.keys(f.get('admin/newsLog')).length, 2, 'one post and one withdrawal');
});

test('weekly votes: recover the actual changes after publication fails without replacing newer news', async () => {
  const f = ready();
  f.beforeWrite = () => { throw new Error('publisher offline'); };
  await assert.rejects(f.api.applyVotes(live), /publisher offline/);
  assert.equal(f.get('releases/reels'), true);
  assert.equal(f.get('releases/c4'), false);
  assert.equal(f.get('voteDone/' + wk + '/live'), live);
  assert.equal(f.get('config/news'), null);
  f.put('votes/' + wk, null);
  f.time += 60000;
  await f.api.newsPublish.run({ auth: { uid: 'boss', token: { admin: true } }, data: { title: 'New update', body: 'Read this.' } });
  const newer = f.get('config/news');
  await Promise.all([f.api.applyVotes(f.time), f.api.applyVotes(f.time)]);
  assert.deepEqual(f.get('config/news'), newer);
  const archived = Object.values(f.get('newsArchive'));
  assert.equal(archived.length, 2);
  assert.deepEqual(archived.find(post => post.at === live).rotation, { incoming: 'reels', outgoing: 'c4' });
  assert.equal(f.get('admin/rotationPending/' + wk), null);
});

test('suspension stops new and changed votes without erasing an existing ballot', async () => {
  const f = week();
  await f.call(a, 'voteCast', { kind: 'add', type: 'piggy' });
  const tally = f.get('voteTally/' + wk);
  assert.equal(tally.add.piggy, 1);
  f.put('premium/' + a, { on: false, suspended: true, sources: { early: { at: f.time } } });
  for (const [kind, type] of [['add', 'reels'], ['leave', 'ttt']]) {
    assert.equal((await f.call(a, 'voteCast', { kind, type })).reason, 'premium');
  }
  assert.deepEqual(f.get('voteTally/' + wk), tally);
});
