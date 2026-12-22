'use strict';
// Chase Around: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/chase/rules.js');
const A = require('../../src/games/chase/ai.js');
const M = require('../../src/games/chase/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (o, tune) => { E.setTune('chase', tune || null); try { return Object.assign(E.newMini('chase', E.makeRng('chs')), clone(o || {})); } finally { E.setTune('chase', null); } };
const play = (m, p, k) => { m.offer = [k, k === 3 ? 0 : 3]; return R.apply(m, p, 0, null); };
const [WARM, SLING, TRAP, JOG, SPRINT] = [0, 1, 2, 3, 4];

test('chase: Admin only, shared, 1.54.0; the owner\'s table of cards; 18 spaces, on opposite sides', () => {
  assert.deepEqual([M.release, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', '1.54.0', false, false, 'shared']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.54.0') >= 0); assert.ok(E.TYPES.includes('chase') && E.TEST_TYPES.includes('chase')); assert.ok(!E.FIND_MATCH_HOLD.includes('chase'));
  const m = mini(), c = R.chaseCfg(m);
  assert.deepEqual(c.vals, [[1, 2, 3], [-1, -1, 6], [0, 0, 0], [2, 2, 2], [3, 0, 1]]);
  assert.deepEqual([c.n, c.trapWins, c.twins, m.pos, m.offer], [18, true, false, { X: 0, O: 9 }, null]);
  assert.deepEqual([R.chaseGap(m, 'X'), R.chaseGap(m, 'O')], [9, 9]);
});
test('chase: draw two different cards (the turn kept), then play one; anything else refused and nothing changed', () => {
  const m = mini(), rng = E.makeRng('d'), was = clone(m);
  for (const bad of [0, 1, 2, null, 'x', {}, 'auto']) { assert.equal(R.apply(m, 'X', bad, rng).ok, false); assert.deepEqual(m, was); }
  const r = R.apply(m, 'X', 'draw', rng); assert.deepEqual([r.ok, r.again, r.outcome], [true, true, 'continue']);
  assert.equal(m.offer.length, 2); assert.notEqual(m.offer[0], m.offer[1]);
  assert.equal(R.apply(m, 'X', 'draw', rng).ok, false); assert.equal(R.apply(m, 'X', 2, rng).ok, false);
  const s = R.apply(m, 'X', 1, rng); assert.ok(s.ok && !s.again); assert.equal(m.offer, null);
});
test('chase: the deck: Trap comes up two thirds as often as the others, either place in the pair', () => {
  const n = [0, 0, 0, 0, 0], first = [0, 0, 0, 0, 0], rng = E.makeRng('deck');
  for (let i = 0; i < 20000; i++) { const m = mini(); R.apply(m, 'X', 'draw', rng); m.offer.forEach(k => n[k]++); first[m.offer[0]]++; }
  for (const k of [WARM, SLING, JOG, SPRINT]) { assert.ok(n[TRAP] / n[k] > 0.62 && n[TRAP] / n[k] < 0.78, `${n}`); }
  for (let k = 0; k < 5; k++) assert.ok(Math.abs(first[k] / n[k] - 0.5) < 0.03);
  const t = mini({}, { twins: 'on' }); let same = 0; for (let i = 0; i < 500; i++) { t.offer = null; R.apply(t, 'X', 'draw', rng); if (t.offer[0] === t.offer[1]) same++; } assert.ok(same > 50);
});
test('chase: each card runs by the times that player has played it (the 4th as the 3rd), the other player\'s apart', () => {
  for (const [k, want] of [[WARM, [1, 2, 3, 3]], [JOG, [2, 2, 2, 2]], [SPRINT, [3, 0, 1, 1]], [SLING, [-1, -1, 6, 6]]]) {
    const m = mini(); m.pos.O = 17;
    for (let i = 0; i < 4; i++) { const from = m.pos.X; if (R.chaseGap(m, 'X') <= want[i]) m.pos.O = (m.pos.X + 9) % 18; const r = play(m, 'X', k); assert.ok(r.ok); assert.equal(m.last.v, want[i], `card ${k}, time ${i + 1}`); assert.equal(m.pos.X, (from + want[i] + 18) % 18); if (m.pos.X >= 15 || i === 1) m.pos = { X: 2, O: 13 }; }
    assert.equal(m.n.X[k], 4); assert.deepEqual(m.n.O, [0, 0, 0, 0, 0]);
  }
});
test('chase: landing on or passing the other player catches them, round the join too; the runner stops there', () => {
  for (const [x, o, k] of [[0, 2, JOG], [0, 1, JOG], [17, 1, JOG], [16, 1, SPRINT]]) {
    const m = mini({ pos: { X: x, O: o } }), r = play(m, 'X', k); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'catch', undefined]); assert.equal(m.pos.X, o);
  }
  const m = mini({ pos: { X: 0, O: 3 } }); assert.equal(play(m, 'X', JOG).outcome, 'continue');
});
test('chase: backing into the other player hands them the square', () => {
  const m = mini({ pos: { X: 5, O: 4 } }), r = play(m, 'X', SLING); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'backed', 'O']);
  const k = mini({ pos: { X: 5, O: 3 } }); assert.equal(play(k, 'X', SLING).outcome, 'continue'); assert.equal(k.pos.X, 4);
});
test('chase: the 3rd Trap wins from anywhere, the first two do nothing; with the setting off it never does', () => {
  const m = mini(); for (const w of ['continue', 'continue', 'win']) assert.equal(play(m, 'X', TRAP).outcome, w); assert.equal(m.last.end, 'trap'); assert.deepEqual(m.pos, { X: 0, O: 9 });
  const k = mini({}, { trapWins: 'off' }); for (let i = 0; i < 4; i++) assert.equal(play(k, 'X', TRAP).outcome, 'continue');
});
test('chase: out of time: a pair drawn goes back and nothing is played; nothing drawn, a missed turn', () => {
  const m = mini(); assert.equal(R.timeoutClose(m, 'X'), null); R.apply(m, 'X', 'draw', E.makeRng('t')); assert.equal(R.timeoutClose(m, 'X'), 'auto');
  const was = clone([m.pos, m.n]); const r = R.apply(m, 'X', 'auto', null); assert.ok(r.ok && r.outcome === 'continue'); assert.deepEqual([m.pos, m.n], was); assert.equal(m.offer, null);
});
test('chase: every square ends, at random and by the computer, over the settings; the same seed the same square', () => {
  const run = (seed, tune, lvl) => {
    const m = mini({}, tune), rng = E.makeRng(seed); let p = 'X';
    for (let i = 0; i < 4000; i++) {
      const mv = lvl ? A.best(m, p, rng, { level: lvl, until: null }).move : E.randomLegalMove(m, p, rng), r = R.apply(m, p, mv, rng);
      assert.ok(r.ok, JSON.stringify([mv, r])); assert.deepEqual(R.publicView(m), m); if (r.outcome === 'win') return JSON.stringify([m, r.winner || p]); if (!r.again) p = R.other(p);
    }
    assert.fail('never ended');
  };
  for (const t of [null, { spaces: 8 }, { spaces: 30 }, { trapWins: 'off' }, { twins: 'on' }]) for (let g = 0; g < 25; g++) { run('r' + g, t); run('n' + g, t, ['easy', 'normal', 'hard'][g % 3]); }
  assert.equal(run('same', null, 'hard'), run('same', null, 'hard'));
});
test('chase: the computer takes a win on show, and never backs into the other player with another card to play', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    assert.equal(A.best(mini({ pos: { X: 0, O: 2 }, offer: [WARM, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 1, level + ': the catch');
    assert.equal(A.best(mini({ n: { X: [0, 0, 2, 0, 0], O: [0, 0, 0, 0, 0] }, offer: [TRAP, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 0, level + ': the trap');
    assert.equal(A.best(mini({ pos: { X: 5, O: 4 }, offer: [SLING, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 1, level + ': not backwards');
  }
});
test('chase: the flash carries the play, and its time covers the run and the end', () => {
  const m = mini({ pos: { X: 0, O: 2 } }), f = {}; play(m, 'X', JOG); R.moveFlash(0, 'X', null, null, m, f);
  assert.deepEqual([f.chs.k, f.chs.v, f.chs.from, f.chs.end], [JOG, 2, 0, 'catch']); assert.equal(R.flashMs(f), R.CHT.go + 2 * R.CHT.hop + R.CHT.catch + R.CHT.hold);
});
