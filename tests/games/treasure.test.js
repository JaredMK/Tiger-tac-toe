'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/treasure/rules.js');
const A = require('../../src/games/treasure/ai.js');
const { PRIZES, prizeById } = require('../../src/games/treasure/prizes.js');

const fresh = (tune = {}, seed = 'treasure-test') => {
  E.setTune('treasure', tune);
  try { return E.newMini('treasure', E.makeRng(seed)); }
  finally { E.setTune('treasure', null); }
};
const wrong = m => m.order.find(k => k !== m.answer && !m.used.includes(k));
const play = (m, k, p = m.next) => E.applyMove(m, p, k, E.makeRng('treasure-move'));

test('treasure: keyed permutation, deterministic draws, private answer and prize', () => {
  const m = fresh(), view = E.publicMini(m);
  assert.ok(E.TEST_TYPES.includes(m.type));
  assert.equal(m.next, 'X');
  assert.equal(m.order.length, 10);
  assert.equal(new Set(m.order).size, 10);
  assert.ok(m.order.includes(m.answer));
  assert.ok(prizeById(m.prize));
  assert.deepEqual(m, fresh());
  assert.notDeepEqual(m.order, fresh({}, 'new-chest').order);
  assert.deepEqual(R.secret(m), { answer: m.answer, prize: m.prize });
  assert.deepEqual(view, { type: 'treasure', v: 2, order: m.order, next: 'X', used: [], last: null });
  const m2 = { ...structuredClone(m), answer: wrong(m), prize: 'meteor' };
  assert.deepEqual(E.publicMini(m2, 'O'), view);
  const key = m.order.find(k => k !== m.answer && k !== m2.answer);
  assert.ok(play(m, key).ok && play(m2, key).ok);
  assert.deepEqual(E.publicMini(m), E.publicMini(m2), 'nothing about a miss depends on the hidden key or prize');
  assert.ok(E.canMove(m, 'X') && E.canMove(m, 'O'), 'either side may return on its actual match turn');
  assert.equal(m.last.prize, null);
  assert.equal(m.last.t.result - m.last.t.insert, 1000);
});
test('treasure: invalid picks and invalid players are refused without changing the board', () => {
  const m = fresh(), miss = wrong(m);
  assert.ok(play(m, miss).ok);
  const copy = structuredClone(m);
  for (const bad of [miss, '0', -1, 10, 1.5, null, undefined, 'auto', true, [m.answer], { key: m.answer, prize: 'meteor' }]) {
    assert.equal(play(m, bad).ok, false);
  }
  assert.equal(play(m, m.answer, 'Z').ok, false);
  assert.equal(play(E.publicMini(m), m.answer).ok, false);
  assert.deepEqual(m, copy);
});
test('treasure: wrong tries alternate, ninth miss draws and leaves no secret on the outgoing board', () => {
  const m = fresh(), reactions = [];
  for (let i = 1; i <= 9; i++) {
    const r = play(m, wrong(m), i % 2 ? 'X' : 'O');
    assert.equal(r.outcome, i < 9 ? 'continue' : 'draw');
    assert.equal(m.used.length, i);
    assert.equal(m.last.tryNo, i);
    assert.equal(m.last.prize, null);
    reactions.push(m.last.wrong);
  }
  assert.equal(new Set(reactions.slice(6)).size, 3);
  assert.equal(m.last.draw, true);
  assert.equal(R.secret(m), null);
  assert.equal(m.next, null);
});
test('treasure: draws replace the chest even in a mixed match, and the next chest is secret too', () => {
  const rng = E.makeRng('mixed'), st = E.newMatch(rng, { games: { ttt: true, treasure: true } });
  const m = st.squares[0].mini = fresh();
  m.used = m.order.filter(k => k !== m.answer).slice(0, 8);
  const r = E.applyOnlineMove(E.matchRecord(st), 'X', 0, wrong(m), rng);
  assert.ok(r.ok);
  const entry = r.entries[0], next = r.rec.state.squares[0].mini;
  assert.equal(entry.kind, 'draw');
  assert.equal(next.type, 'treasure');
  assert.deepEqual(next.used, []);
  assert.notDeepEqual(next.order, m.order);
  assert.ok(next.order.includes(r.rec.secrets[0].answer));
  for (const copy of [next, entry.before.mini, entry.drawn, entry.after.mini]) {
    assert.ok(!('answer' in copy || 'prize' in copy));
  }
});
test('treasure: the one remaining key can automatically open for the other player', () => {
  const m = fresh({ keys: 4, last: 'open' }), { prize, answer } = m;
  for (let i = 0; i < 2; i++) assert.equal(play(m, wrong(m)).outcome, 'continue');
  const r = play(m, wrong(m));
  assert.equal(r.outcome, 'win');
  assert.equal(r.winner, 'O');
  assert.equal(m.last.auto, answer);
  assert.equal(m.last.prize, prize);
  assert.ok(m.last.t.open > m.last.t.result && m.last.t.end > m.last.t.open);
  assert.equal(R.secret(m), null);
});
test('treasure: opening reveals the item and gives the rare prize a longer celebration', () => {
  const m = fresh({ keys: 12, suspense: 'short' }), rare = fresh({ suspense: 'long' });
  assert.equal(m.order.length, 12);
  m.prize = 'steak'; rare.prize = 'meteor';
  for (const x of [m, rare]) {
    const { prize, answer } = x;
    assert.equal(play(x, answer).winner, 'X');
    assert.equal(x.last.prize, prize);
    assert.equal(x.last.key, answer);
    assert.equal(x.last.wrong, null);
    assert.equal(R.secret(x), null);
    const f = {};
    R.moveFlash(answer, 'X', null, null, x, f);
    assert.equal(R.flashMs(f), x.last.t.end);
  }
  assert.ok(rare.last.t.result > m.last.t.result);
  assert.equal(rare.last.t.end - rare.last.t.open, m.last.t.end - m.last.t.open + 1000);
});
test('treasure: random first picker can be either side, pool can omit silly prizes, AI never sees the answer', () => {
  assert.ok(PRIZES.length >= 40);
  assert.equal(new Set(PRIZES.map(x => x.id)).size, PRIZES.length);
  const firsts = new Set();
  for (let i = 0; i < 80; i++) {
    const m = fresh({ first: 'random', pool: 'valuable' }, 'prize' + i);
    assert.equal(prizeById(m.prize).silly, false);
    firsts.add(m.next);
    assert.ok(play(m, wrong(m)).ok);
    const v = E.publicMini(m), keys = new Set();
    for (const level of ['easy', 'normal', 'hard']) {
      const move = E.localBest(v, m.next, E.makeRng('ai' + i), {}, { level }).move;
      assert.ok(m.order.includes(move) && !m.used.includes(move));
      keys.add(move);
    }
    assert.equal(keys.size, 1);
    assert.equal(A.lead(v), '');
  }
  assert.equal(firsts.size, 2);
});

test('treasure: random-first Practice starts and restarts on the designated side, including the computer', () => {
  const { startPractice } = require('../../src/core/match.js');
  const starts = new Set(), resets = new Set();
  E.setTune('treasure', { first: 'random' });
  try {
    for (let i = 0; i < 24; i++) {
      const rng = E.makeRng('practice-chest-' + i), st = E.newState(rng);
      assert.equal(startPractice(st, rng, 'treasure', 'Tester', 'normal'), 'X');
      const sq = st.squares[st.zoom], m = sq.mini;
      starts.add(st.turn);
      assert.equal(st.turn, m.next);
      m.used = m.order.filter(k => k !== m.answer).slice(0, 8);
      assert.equal(E.playMove(st, st.zoom, wrong(m), rng).flash.kind, 'draw');
      E.endFlash(st, false);
      resets.add(st.turn);
      assert.equal(st.turn, sq.mini.next);
      if (st.turn === 'O') assert.ok(sq.mini.order.includes(E.cpuMove(st, rng).move));
    }
  } finally { E.setTune('treasure', null); }
  for (const sides of [starts, resets]) assert.deepEqual(sides, new Set(['X', 'O']));
});

test('treasure: new chests follow the match turn; old chests retain picker rules and version gate', () => {
  const m = fresh(), old = structuredClone(m);
  delete old.v;
  assert.ok(E.canMove(m, 'X') && E.canMove(m, 'O'));
  assert.ok(E.canMove(old, 'X') && !E.canMove(old, 'O'));
  assert.equal(play(old, old.answer, 'O').ok, false);
  assert.ok(!Object.hasOwn(E.publicMini(old), 'v'));
  const min = E.minVersionOf('treasure'), [major, minor] = min.split('.').map(Number);
  assert.equal(E.clientHas({ v: min, p: 'ios' }, 'treasure'), true);
  assert.equal(E.clientHas({ v: `${major}.${minor - 1}.0`, p: 'ios' }, 'treasure'), false);
});
test('treasure: winning counts one turn and passes on all-chest and mixed boards, locally and online', () => {
  for (const mixed of [false, true]) for (const p of ['X', 'O']) for (const online of [false, true]) {
    const rng = E.makeRng('claim-turn'), st = E.newMatch(rng, { games: ['treasure'] });
    if (mixed) st.squares[1].mini = E.newMini('ttt', rng);
    st.turn = p;
    const m = st.squares[0].mini, next = p === 'X' ? 'O' : 'X';
    if (online) {
      const r = E.applyOnlineMove(E.matchRecord(st), p, 0, m.answer, rng);
      assert.equal(r.ok, true);
      assert.equal(r.rec.state.turn, next);
      assert.equal(r.rec.state.moves, 1);
      assert.equal(r.rec.state.squares[0].owner, p);
      assert.equal(r.entries[0].pass, null);
      assert.equal(r.rec.state.sqlog[0][p], 1);
    } else {
      const r = E.playMove(st, 0, m.answer, rng);
      assert.equal(r.ok, true);
      assert.equal(r.flash.kind, 'claim');
      assert.equal(r.flash.pass, null);
      assert.equal(r.flash.next, next);
      assert.equal(st.moves, 1);
      assert.equal(st.squares[0].mv[p], 1);
      E.endFlash(st, false);
      assert.equal(st.turn, next);
      assert.equal(st.screen, 'board');
    }
  }
});
test('treasure: a player can revisit a chest after the opponent plays elsewhere', () => {
  const rng = E.makeRng('return-chest'), st = E.newMatch(rng, { games: ['treasure'] });
  st.squares[1].mini = E.newMini('ttt', rng);
  const m = st.squares[0].mini;
  assert.ok(E.playMove(st, 0, wrong(m), rng).ok); E.endFlash(st, false);
  assert.equal(st.turn, 'O');
  assert.ok(E.playMove(st, 1, 0, rng).ok); E.endFlash(st, false);
  assert.equal(st.turn, 'X');
  assert.equal(m.next, 'O', 'standalone picker hint must not block a real match turn');
  assert.ok(E.playMove(st, 0, m.answer, rng).ok); E.endFlash(st, false);
  assert.equal(st.turn, 'O');
  assert.equal(st.squares[0].owner, 'X');
  assert.equal(st.moves, 3);
});
test('treasure: draw resets and last-key automatic opening also consume the mover’s turn', () => {
  for (const last of ['draw', 'open']) {
    const rng = E.makeRng('last-turn'), st = E.newMatch(rng, { games: ['treasure'] });
    const m = st.squares[0].mini = fresh({ keys: 4, last });
    m.used = m.order.filter(k => k !== m.answer).slice(0, 2);
    const r = E.playMove(st, 0, wrong(m), rng);
    assert.equal(r.ok, true);
    assert.equal(r.flash.kind, last === 'draw' ? 'draw' : 'claim');
    assert.equal(r.flash.pass, null);
    assert.equal(r.flash.next, 'O');
    assert.equal(st.moves, 1);
    if (last === 'open') assert.equal(st.squares[0].owner, 'O');
    else assert.equal(st.squares[0].mini.used.length, 0);
    E.endFlash(st, false);
    assert.equal(st.turn, 'O');
  }
});
