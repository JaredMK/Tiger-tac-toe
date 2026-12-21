'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../src/core/engine.js');
const R = require('../../src/games/redlight/rules.js');
const A = require('../../src/games/redlight/ai.js');
const M = require('../../src/games/redlight/meta.js');

function fresh(tune = {}, seed = 'walk') {
  E.setTune('redlight', tune);
  const m = E.newMini('redlight', E.makeRng(seed));
  E.setTune('redlight', null);
  return m;
}
const walk = (m, side, ...times) => E.applyMove(m, side, { times });

test('redlight: admin only, timed race, off the placeholder board and out of older clients', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.realTime, M.superChaos],
    ['admin', 'skill', 'race', false, true, false]);
  assert.equal(E.minVersionOf('redlight'), '1.47.0');
  assert.equal(E.clientHas({ v: '1.46.0', p: 'ios' }, 'redlight'), false);
  assert.equal(E.turnSecs('redlight'), 60);
  assert.ok(E.FIND_MATCH_HOLD.includes('redlight'));
  assert.equal(M.tuneCheck(M.PRESETS.Hard), null);
  assert.ok(M.tuneCheck({ sleepMin: 4, sleepMax: 2 }));
  for (const settings of Object.values(M.PRESETS)) {
    const m = fresh(settings);
    const c = R.redCfg(E.publicMini(m, 'X'));
    assert.deepEqual([c.length, c.speed, c.min, c.max, c.telegraph, c.freq, c.scare],
      [settings.length, settings.speed, settings.sleepMin * 1000, settings.sleepMax * 1000,
        settings.telegraph, settings.freq, settings.scare / 100]);
  }
});

test('redlight: private and repeatable timeline, fakes independent of wake, new attempt per player', () => {
  const m = fresh({ freq: 'high' }), t = R.redTimeline(m, 'X');
  assert.deepEqual(R.redTimeline(fresh({ freq: 'high' }), 'X'), t);
  assert.equal(t.open - t.wake, 300);
  assert.notEqual(R.redTimeline(m, 'O').wake, t.wake);
  assert.deepEqual(R.redTimeline({ ...m, seed: 314 }, 'X').fakes, t.fakes);
  assert.deepEqual(R.redTimeline(fresh({ freq: 'none' }), 'X').fakes, []);
  assert.ok(t.fakes.length);
  for (const at of t.fakes) assert.ok(at.at >= 0 && at.at < 5000);
  walk(m, 'X', 0, t.wake);
  assert.notEqual(R.redTimeline(m, 'X').wake, t.wake);
  assert.equal(R.redTimeline(m, 'O').wake, R.redTimeline(fresh(), 'O').wake);
  const pub = E.publicMini(m, 'X'), sec = E.secretOf(m);
  assert.deepEqual(sec, { seed: m.seed, fakeSeed: m.fakeSeed });
  E.hideMini(m);
  for (const x of [pub, m]) {
    assert.ok(!('seed' in x || 'fakeSeed' in x));
    assert.equal(x.last.wake, t.wake);
  }
});

test('redlight: split holds, fake-outs never catch, freeze exactly when fully open, no progress when frozen', () => {
  const m = fresh({ sleepMin: 5, sleepMax: 5, speed: 10, freq: 'high' });
  const t = R.redTimeline(m, 'X');
  assert.ok(t.fakes.some(f => f.at < t.wake));
  assert.equal(R.redWalk([0, 400, 1050], 1150), 500);
  assert.equal(walk(m, 'X', 0, 400, 1050, t.open).note, 'safe');
  assert.equal(m.pos.X, 46.5);
  assert.equal(walk(m, 'X').note, 'safe');
  assert.deepEqual(m.n, { X: 2, O: 0 });
  assert.equal(walk(m, 'O', 0, 2000).note, 'safe');
  assert.deepEqual(m.pos, { X: 46.5, O: 20 });
  assert.equal(R.timeoutClose(m, 'X'), null);
});

test('redlight: caught while still moving, penalties use distance at the instant of capture', () => {
  for (const [penalty, to] of [['start', 0], ['half', 16.5], ['fixed', 18]]) {
    const m = fresh({ sleepMin: 2, sleepMax: 2, speed: 10, penalty });
    walk(m, 'X', 0, 1000);
    const r = walk(m, 'X', 0);
    assert.equal(r.note, 'caught');
    assert.deepEqual([m.last.from, m.last.peak, m.last.to, m.pos.X], [10, 33, to, to]);
    const flash = {};
    R.moveFlash({}, 'X', null, null, m, flash);
    assert.deepEqual(flash.redlight, { ...m.last, sh: 100 });
    assert.equal(R.flashMs(flash), 2300 + R.RED_SHOW);
  }
  const m = fresh({ penalty: 'fixed', fixed: 100 });
  walk(m, 'X', 0);
  assert.equal(m.pos.X, 0);
});

test('redlight: reject malformed input and changes to timeline or claimed result without mutating state', () => {
  const m = fresh(), before = structuredClone(m);
  for (const times of [[0, -2], [-1], [1.2], ['2'], [null], [10, 10], [50, 5], [0, R.redTimeline(m, 'X').open + 1],
    Array.from({ length: 129 }, (_, i) => i), null, {}]) assert.equal(R.apply(m, 'X', { times }).ok, false);
  for (const move of ['claim', {}, null, { times: [], wake: 55 }, { times: [], seed: 99 }, { times: [], to: 100 }, { times: [], reaction: 100 }])
    assert.equal(R.apply(m, 'X', move).ok, false);
  assert.deepEqual(m, before);
});

test('redlight: finish mid-hold before the wake, one answer, draw on both finishing, optional immediate win', () => {
  const cfg = { length: 20, speed: 10, sleepMin: 4, sleepMax: 4 };
  const m = fresh(cfg);
  assert.equal(walk(m, 'X', 0, 1000, 2000).note, 'reached');
  assert.equal(m.last.end, 3000);
  assert.equal(m.last.caught, false);
  assert.ok(R.redWaits(m, 'X'));
  assert.equal(walk(m, 'O', 0).outcome, 'draw');
  const n = fresh(cfg);
  walk(n, 'O', 0);
  assert.deepEqual(walk(n, 'X', 0, 1900), { ok: true, outcome: 'win', winner: 'O', note: 'held' });
  const u = fresh(cfg);
  walk(u, 'X', 0);
  assert.equal(E.applyMove(u, 'X', 'claim').note, 'unanswered');
  assert.equal(walk(fresh({ ...cfg, even: 'off' }), 'X', 0).outcome, 'win');
  const answered = fresh(cfg);
  walk(answered, 'X', 0, 800);
  assert.equal(walk(answered, 'O', 0).outcome, 'win');
});

test('redlight: pip compares actual distances, computer skill updates latency without reading secrets', () => {
  const m = fresh();
  assert.equal(A.lead(m), '');
  m.pos = { X: 98, O: 99 };
  assert.equal(A.lead(m), 'O');
  m.pos.X = 99.1;
  assert.equal(A.lead(m), 'X');
  const reaction = (level, skill) => {
    const pm = E.publicMini(fresh({ skill }), 'X');
    return E.localBest(pm, 'X', E.makeRng('cpu'), {}, { level }).move.reaction;
  };
  assert.ok(reaction('hard') < reaction('normal') && reaction('normal') < reaction('easy'));
  assert.equal(reaction('hard', 'easy'), reaction('easy'));
  for (const settings of [M.PRESETS.Normal, { telegraph: 800, scare: 0, aiHard: 350, freq: 'high' }]) {
    const rng = E.makeRng('computer');
    for (let i = 0; i < 100; i++) {
      const cpu = fresh(settings, i);
      const { move } = A.best(E.publicMini(cpu, 'X'), 'X', rng, {}, { level: 'hard' });
      assert.ok(E.applyMove(cpu, 'X', move).ok);
      assert.ok(Array.isArray(cpu.last.times));
    }
  }
});
