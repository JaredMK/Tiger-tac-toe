'use strict';
// Run the actual move callable with two phones and a controlled server clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, a, b, c } = require('./online-fixture');
const E = require('../engine');
const game = 'redlightTest', path = 'games/' + game;
function setup(clock = 'off', prepare) {
  const f = fixture(), rng = E.makeRng('red-test');
  f.time = 1800000000000;
  const full = E.fullState(E.newOnlineMatch({ timer: clock }, rng, game, f.time));
  full.turn = 'X';
  E.armClock(full, [], f.time);
  full.squares[0].mini = E.newMini('redlight', rng);
  full.squares[1].mini = E.newMini('redlight', rng);
  if (prepare) prepare(full.squares[0].mini);
  const { state, secrets } = E.matchRecord(full);
  const players = { X: { uid: a, name: a }, O: { uid: b, name: b } };
  f.put(path, { pub: { players, mode: clock === 'd1' ? 'daily' : 'friend', status: 'playing', state: JSON.stringify(state) }, sec: JSON.stringify(secrets) });
  const pub = () => JSON.parse(f.get(path + '/pub/state'));
  const sec = () => JSON.parse(f.get(path + '/sec'));
  const timeline = () => E.redTimeline(E.fullState({ state: pub(), secrets: sec() }).squares[0].mini, 'X');
  const call = (data, uid = a) => f.call(uid, 'move', { game, square: 0, ...data });
  const start = (uid = a) => call({ kind: 'redStart' }, uid);
  const edge = (times, uid = a) => call({ kind: 'redEdge', start: sec().redRun.at, times }, uid);
  return { f, pub, sec, call, start, edge, timeline };
}

test('redlight: a private, locked attempt, only the active player receives due cues', async () => {
  const { f, pub, sec, call, start, timeline } = setup();
  assert.equal((await start(c)).reason, 'not-player');
  assert.equal((await start(b)).reason, 'turn');
  assert.equal((await call({ move: { times: [0] } })).reason, 'start');
  const r = await start();
  assert.equal(r.ok, true);
  assert.ok(r.start > f.time);
  assert.deepEqual(Object.keys(r).sort(), ['expired', 'ok', 'sent', 'seq', 'start', 'times']);
  assert.equal(pub().lock, 0);
  const saved = sec();
  assert.ok(saved[0].seed && saved[0].fakeSeed);
  assert.equal(pub().squares[0].mini.seed, undefined);
  assert.equal(pub().squares[0].mini.fakeSeed, undefined);
  assert.equal((await call({ kind: 'redStart', square: 1 })).reason, 'locked');
  assert.equal((await call({ square: 1, move: { times: [] } })).reason, 'locked');
  const cue = { kind: 'redCue', start: r.start, index: 0 };
  assert.equal((await call(cue, b)).reason, 'stale');
  assert.equal((await call({ ...cue, start: r.start + 1 })).reason, 'stale');
  const { wake, open, fakes } = timeline();
  f.time = r.start + wake;
  assert.equal((await start()).start, r.start);
  assert.deepEqual(sec(), saved);
  let index = 0;
  for (const fake of fakes.filter(x => x.at < wake)) {
    assert.deepEqual(await call({ ...cue, index: index++ }), { ok: true, fake });
  }
  assert.deepEqual(await call({ ...cue, index }), { ok: true, wake, open });
});

test('redlight: no forged scores, AI instructions, clock skips or rewrites of committed presses', async () => {
  const { f, pub, call, start, edge, timeline } = setup();
  const r = await start();
  for (const move of ['claim', { reaction: 200 }, { times: [], score: 100 }, { seed: 1 }, { times: [-1] }, { times: Array(129).fill(0) }]) {
    assert.equal((await call({ move })).reason, 'bad');
  }
  f.time = r.start;
  assert.equal((await edge([0], b)).ok, false);
  assert.equal((await edge([0, 2000])).reason, 'fast');
  assert.equal((await call({ move: { times: [0] } })).reason, 'fast');
  assert.equal((await edge([0])).ok, true);
  f.time += 500;
  assert.equal((await edge([1, 500])).reason, 'stale');
  assert.equal((await edge([0, 500, 500])).reason, 'bad');
  assert.equal((await edge([0, 500])).ok, true);
  assert.equal((await edge([0])).ok, true); // older packet, harmless
  assert.deepEqual((await start()).times, [0, 500]);
  f.time = r.start + timeline().open + 1500;
  assert.equal((await call({ move: { times: [0, 500] } })).ok, true);
  const st = pub();
  assert.ok(st.squares[0].mini.pos.X > 0);
  assert.deepEqual(st.squares[0].mini.last.times, [0, 500]);
  assert.equal(st.turn, 'O');
  assert.equal(st.squares[0].mv.X, 1);
  assert.equal(st.squares[0].mini.seed, undefined);
  assert.equal((await call({ move: { times: [0, 500] } })).ok, false);
});

test('redlight: rejoining after the wake cannot turn a catch into a safe walk', async () => {
  const { f, pub, sec, call, start, edge, timeline } = setup('d1', mini => { mini.pos.X = 30; });
  const r = await start();
  assert.ok(pub().timer.lapse > f.time);
  f.time = r.start;
  assert.equal((await edge([0])).ok, true);
  const { open } = timeline();
  f.time += open + 2000;
  assert.equal((await start()).expired, true);
  assert.equal((await edge([0, open - 10])).reason, 'stale');
  assert.equal((await call({ move: { times: [0, open - 10] } })).reason, 'stale');
  assert.equal((await call({ move: { times: [] } })).ok, true);
  assert.equal(pub().squares[0].mini.last.caught, true);
  assert.equal(pub().squares[0].mini.pos.X, 0);
  assert.equal(pub().timer.lapse, null);
  assert.equal(sec().redRun, undefined);
});

test('redlight: reaching the finish before waking allows an early move, an unanswered leader can claim', async () => {
  const { f, pub, call, start, edge } = setup('off', mini => { mini.pos.X = 99.9; });
  f.time = (await start()).start;
  await edge([0]);
  f.time += 300;
  assert.equal((await call({ move: { times: [0] } })).ok, true);
  assert.equal(pub().squares[0].mini.final.by, 'X');
  const leader = setup('off', mini => { mini.pos.X = 100; mini.final = { by: 'X' }; });
  assert.equal((await leader.start()).ok, false);
  assert.equal((await leader.call({ move: 'claim' })).ok, true);
  assert.equal(leader.pub().squares[0].owner, 'X');
});

test('redlight: phone transport coalesces pre-start presses and feeds the same timeline to both replays', async () => {
  const { f, sec, call, pub, timeline } = setup();
  const file = require.resolve('../../src/net/redlight.js');
  const code = require('esbuild').transformSync(require('node:fs').readFileSync(file, 'utf8'), { format: 'cjs' }).code;
  const load = require('node:vm').compileFunction(code, ['module', 'require', 'performance', 'setTimeout', 'clearTimeout']);
  const clock = f.time, module = {}, timers = new Set(), requests = [];
  const connect = { serverNow: () => f.time, call(name, data) {
    assert.equal(name, 'move');
    const p = call(data); requests.push(p); return p;
  } };
  load(module, path => { assert.equal(path, './connect.js'); return connect; }, { now: () => f.time - clock },
    fn => { timers.add(fn); return fn; }, fn => timers.delete(fn));
  let seen;
  const done = new Promise(resolve => { seen = resolve; });
  const { start, times, edge, fakes } = await module.exports.redStart(game, 0, seen);
  const [listen] = timers;
  timers.delete(listen);
  const flush = async () => {
    for (const fn of timers) fn();
    timers.clear();
    await Promise.all(requests);
  };
  edge([0]); edge([]); edge([0]);
  f.time = clock + start;
  await flush();
  assert.deepEqual(sec().redRun.times, [0]);
  assert.equal(requests.length, 2, 'one start, one initial hold');
  f.time += 600;
  times.push(0, 600);
  edge(times);
  await flush();
  assert.deepEqual(sec().redRun.times, times);
  const expected = timeline();
  f.time = clock + start + expected.open;
  listen();
  const received = await done;
  assert.equal(received.wake, expected.wake);
  assert.equal(received.open, expected.open);
  assert.deepEqual(fakes, expected.fakes.filter(x => x.at < expected.wake));
  assert.ok((await call({ move: { times } })).ok);
  assert.deepEqual(pub().recent.at(-1).redlight.times, times);
  assert.equal(pub().recent.at(-1).redlight.open, expected.open);
});

test('redlight: skipping the fake-out index cannot reveal a future wake sooner', async () => {
  const { f, start, sec, pub, timeline } = setup();
  const r = await start();
  const file = require.resolve('../../functions/redlight.js');
  const load = require('node:vm').compileFunction(require('node:fs').readFileSync(file, 'utf8'), ['module', 'require', 'setTimeout']);
  const module = {}, waits = [];
  load(module, require, (fn, ms) => { waits.push(ms); f.time += ms; fn(); });
  const { wake, open } = timeline();
  const result = await module.exports.cue(E, { state: pub(), secrets: sec() }, 'X', 0, r.start, 999, () => f.time);
  assert.deepEqual(result, { ok: true, wake, open });
  assert.equal(waits.length, 1);
  assert.ok(waits[0] > 0);
  assert.equal(f.time, r.start + wake - 650);
});

test('redlight: a run still held when the eyes opened is caught on the timeout, not thrown away', async () => {
  const { f, start, edge, pub, sec, timeline } = setup('t30', m => { m.pos.X = 3; });
  const r = await start();
  f.time = r.start + 10;
  assert.equal((await edge([0])).ok, true);   // pressed and held, then the app closed
  const { open } = timeline();
  f.time = Math.max(pub().timer.deadline + 1, r.start + open + 1);
  assert.equal((await f.call(b, 'timeout', { game })).ok, true);
  const mini = pub().squares[0].mini;
  assert.equal(mini.last.caught, true);
  assert.equal(mini.pos.X, mini.last.to);
  assert.ok(mini.pos.X < 3);
  assert.equal(pub().turn, 'O');
  assert.equal(sec().redRun, undefined);
});

test('redlight: an abandoned attempt times out, loses its private timeline and cannot be resumed', async () => {
  const { f, start, pub, sec, call } = setup('t30');
  const r = await start();
  assert.equal(pub().timer.secs, 60);
  f.time = pub().timer.deadline + 1;
  assert.equal((await f.call(b, 'timeout', { game })).ok, true);
  assert.equal(pub().turn, 'O');
  assert.equal(sec().redRun, undefined);
  assert.equal((await call({ kind: 'redCue', start: r.start, index: 0 })).reason, 'stale');
  assert.equal((await call({ kind: 'redEdge', start: r.start, times: [0] })).reason, 'stale');
  assert.equal(pub().squares[0].mini.pos.X, 0);
});
