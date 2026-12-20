'use strict';
// Mystery Face (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/faces/rules.js');
const M = require('../../src/games/faces/meta.js');
function legacyDeal(rng) {
  const stamped = E.newMini('faces', rng), m = R.createLegacy('faces', rng);
  if (stamped.tune) m.tune = stamped.tune;
  return m;
}

test('faces legacy: Admin only, brain; the deal: distinct faces, a mystery face each (never the same), hidden', () => {
  assert.deepEqual([M.release, M.category], ['admin', 'brain']);
  assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.deepEqual(E.gameFields('faces').map(f => f.k), ['faces', 'traits', 'vals', 'clue', 'boards']);
  for (let g = 0; g < 40; g++) {
    const m = legacyDeal(E.makeRng('d' + g));
    assert.deepEqual([m.faces.length, m.faces[0].length, m.sep, m.clue], [16, 5, true, 'which']);
    assert.equal(new Set(m.faces.map(f => f.join(''))).size, 16, 'no two faces the same');
    for (const f of m.faces) for (const v of f) assert.ok(v >= 0 && v < 3);
    assert.notEqual(m.tg.X, m.tg.O);
    assert.ok(!('tg' in E.publicMini(m))); const c = JSON.parse(JSON.stringify(m)); R.hide(c); assert.ok(!('tg' in c)); assert.deepEqual(R.secret(m), { tg: m.tg });
  }
  E.setTune('faces', { faces: 20, traits: 3, vals: 2 });
  try { assert.equal(legacyDeal(E.makeRng('small')).faces.length, 8, 'never more faces than there are different ones'); } finally { E.setTune('faces', null); }
});

test('faces legacy: a guess gets a tick or a cross on every feature; a face is never guessed twice; one\'s own mystery face wins', () => {
  const m = legacyDeal(E.makeRng('a')), other = [...m.faces.keys()].find(i => i !== m.tg.X && i !== m.tg.O);
  let r = E.applyMove(m, 'X', other, E.makeRng('x'));
  assert.deepEqual([r.outcome, r.note, !!r.again], ['continue', 'clue', false]);
  assert.deepEqual(m.g.X[0], { f: other, m: m.faces[other].map((v, j) => (v === m.faces[m.tg.X][j] ? 1 : 0)) });
  assert.equal(E.applyMove(m, 'X', other, E.makeRng('x')).reason, 'guessed');
  assert.equal(E.applyMove(m, 'O', other, E.makeRng('x')).ok, true, 'the other player\'s clues are their own');
  assert.ok(R.faceLeft(m, 'X').includes(m.tg.X) && !R.faceLeft(m, 'X').includes(other), 'the mystery face is always still possible');
  assert.equal(E.applyMove(m, 'X', m.tg.O, E.makeRng('x')).outcome, 'continue', 'the other player\'s face is only a guess');
  r = E.applyMove(m, 'X', m.tg.X, E.makeRng('x'));
  assert.deepEqual([r.outcome, r.note, m.last.hit], ['win', 'found', true]);
  assert.equal(E.applyMove(m, 'O', 99, E.makeRng('x')).ok, false);
  const hidden = JSON.parse(JSON.stringify(m)); R.hide(hidden); assert.equal(E.applyMove(hidden, 'O', 0, E.makeRng('x')).reason === 'secret' || hidden.g.O.some(c => c.f === 0), true);
});

test('faces legacy: the other clues: one feature in common (one not shown yet), or how many match; what is known so far', () => {
  for (const clue of ['one', 'count']) {
    E.setTune('faces', { clue });
    try {
      for (let g = 0; g < 30; g++) {
        const rng = E.makeRng(clue + g), m = legacyDeal(rng); let won = false;
        for (let k = 0; k < 20 && !won; k++) {
          const left = R.faceLeft(m, 'X'); assert.ok(left.includes(m.tg.X), 'the mystery face fits every clue');
          const f = left[0], r = E.applyMove(m, 'X', f, rng), c = m.g.X[m.g.X.length - 1];
          const same = m.faces[f].map((v, j) => (v === m.faces[m.tg.X][j] ? 1 : 0)), n = same.reduce((x, v) => x + v, 0);
          if (clue === 'count') assert.deepEqual(c, { f, n }); else if (!m.last.hit) { assert.equal(c.m, undefined); if (c.j < 0) assert.equal(n, 0); else assert.equal(same[c.j], 1); }
          won = r.outcome === 'win';
        }
        assert.ok(won);
        if (clue === 'one') R.faceKnown(m, 'X').forEach((v, j) => { if (v >= 0) assert.equal(v, m.faces[m.tg.X][j], 'what is known is true'); });
      }
    } finally { E.setTune('faces', null); }
  }
});

test('faces legacy: shared: one mystery face, every clue goes for both, the first to guess it wins', () => {
  E.setTune('faces', { boards: 'shared' });
  try {
    const m = legacyDeal(E.makeRng('s')), other = [...m.faces.keys()].find(i => i !== m.tg);
    assert.equal(typeof m.tg, 'number');
    E.applyMove(m, 'X', other, E.makeRng('x'));
    assert.equal(E.applyMove(m, 'O', other, E.makeRng('x')).reason, 'guessed'); assert.deepEqual(R.faceLeft(m, 'O'), R.faceLeft(m, 'X'));
    assert.equal(E.applyMove(m, 'O', m.tg, E.makeRng('x')).outcome, 'win');
  } finally { E.setTune('faces', null); }
});

test('faces legacy: the computer guesses only faces its clues leave possible (a slip strays: its mistake rate); Hard takes the guess that leaves fewest; a timeout plays nothing', () => {
  for (const level of ['normal', 'hard']) for (let g = 0; g < 25; g++) {
    const rng = E.makeRng(level + g); E.setTune('faces', { aiMissNormal: 0 }); const m = legacyDeal(rng); E.setTune('faces', null); let won = false, n = 0;
    for (let k = 0; k < 16 && !won; k++) { const mv = E.localBest(E.publicMini(m), 'O', rng, {}, { level }).move; assert.ok(R.faceLeft(m, 'O').includes(mv)); won = E.applyMove(m, 'O', mv, rng).outcome === 'win'; n++; }
    assert.ok(won && n <= 5, `${level}: found in ${n}`);
  }
  const st = E.newMatch(E.makeRng('i'), { games: ['faces'] }), p = st.turn, q = st.squares[4].mini = legacyDeal(E.makeRng('saved')), other = [...q.faces.keys()].find(i => i !== q.tg.X && i !== q.tg.O);
  assert.ok(E.playMove(st, 4, other, E.makeRng('e')).ok);
  assert.deepEqual(Object.keys(st.flash.fc).sort(), ['clue', 'f', 'hit', 'k', 'm']); assert.ok(E.playMs(st.flash) >= R.facesMs('which', 5));
  assert.equal(R.timeoutClose(q, p), null);
});

test('faces question boards are different, all upright, and have coherent visible traits', () => {
  for (let i = 0; i < 40; i++) {
    const m = E.newMini('faces', E.makeRng('questions-' + i));
    assert.equal(m.v, 2);
    assert.equal(m.boards.X.length, 16);
    assert.equal(m.boards.O.length, 16);
    assert.notDeepEqual(new Set(m.boards.X.map(f => f.join(','))), new Set(m.boards.O.map(f => f.join(','))));
    for (const p of ['X', 'O']) {
      assert.equal(new Set(m.boards[p].map(f => f.join(','))).size, 16);
      assert.equal(R.faceLeft(m, p).length, 16);
      assert.ok(m.boards[p][m.tg[p]]);
      for (const f of m.boards[p]) {
        assert.equal(f.length, 6);
        assert.ok(f.every(v => Number.isInteger(v) && v >= 0 && v < 4));
        assert.equal(f[1] === 0, f[2] === 0, 'no-glasses colour matches the drawing');
      }
    }
    const pub = E.publicMini(m);
    assert.ok(!Object.hasOwn(pub, 'tg'));
    pub.boards.X[0][0] = 99;
    assert.notEqual(m.boards.X[0][0], 99, 'public projection copies the boards');
  }
  const constant = E.newMini('faces', () => 0);
  assert.notDeepEqual(new Set(constant.boards.X.map(f => f.join(','))), new Set(constant.boards.O.map(f => f.join(','))));
});

test('faces asks exactly one feature and removes only faces inconsistent with yes or no', () => {
  for (const answer of [true, false]) {
    const m = E.newMini('faces', E.makeRng('answer-' + answer)), target = m.boards.X[m.tg.X];
    const q = R.faceQuestions(m, 'X').find(q => (target[q.trait] === q.value) === answer);
    const before = R.faceLeft(m, 'X'), r = E.applyMove(m, 'X', { ask: { trait: q.trait, value: q.value } }, E.makeRng('a'));
    assert.deepEqual([r.ok, r.outcome, !!r.again], [true, 'continue', false]);
    assert.equal(m.last.answer, answer);
    assert.deepEqual(m.last.removed, before.filter(i => (m.boards.X[i][q.trait] === q.value) !== answer));
    assert.deepEqual(R.faceLeft(m, 'X'), before.filter(i => (m.boards.X[i][q.trait] === q.value) === answer));
    assert.ok(R.faceLeft(m, 'X').includes(m.tg.X));
    assert.equal(R.faceLeft(m, 'O').length, 16, 'the other board does not change');
    const save = JSON.stringify(m);
    assert.equal(E.applyMove(m, 'X', { ask: { trait: q.trait, value: q.value } }, E.makeRng('a')).reason, 'asked');
    assert.equal(JSON.stringify(m), save, 'a repeated question changes nothing');
  }
});

test('faces deduction still requires a guess and supports repeated visits by the same player', () => {
  const rng = E.makeRng('deduce'), m = E.newMini('faces', rng);
  while (R.faceLeft(m, 'X').length > 1) {
    const qs = R.faceQuestions(m, 'X').sort((a, b) => Math.abs(a.yes - a.count / 2) - Math.abs(b.yes - b.count / 2));
    assert.ok(qs.length);
    const q = qs[0], r = E.applyMove(m, 'X', { ask: { trait: q.trait, value: q.value } }, rng);
    assert.equal(r.outcome, 'continue', 'a question can never claim the square');
  }
  assert.deepEqual(R.faceLeft(m, 'X'), [m.tg.X]);
  assert.equal(R.faceQuestions(m, 'X').length, 0);
  const r = E.applyMove(m, 'X', { guess: m.tg.X }, rng);
  assert.deepEqual([r.ok, r.outcome, m.last.kind, m.last.hit], [true, 'win', 'guess', true]);
});

test('faces wrong guesses remove one face without revealing extra target features', () => {
  const rng = E.makeRng('guesses'), m = E.newMini('faces', rng);
  for (const f of [...R.faceLeft(m, 'X')].filter(i => i !== m.tg.X)) {
    const r = E.applyMove(m, 'X', { guess: f }, rng);
    assert.equal(r.outcome, 'continue');
    assert.equal(r.again, undefined);
    assert.deepEqual(m.last.removed, [f]);
    for (const key of ['trait', 'value', 'answer', 'm', 'tg']) assert.ok(!Object.hasOwn(m.last, key), key);
    assert.equal(E.applyMove(m, 'X', { guess: f }, rng).reason, 'guessed');
  }
  assert.deepEqual(R.faceLeft(m, 'X'), [m.tg.X]);
  assert.equal(E.applyMove(m, 'X', { guess: m.tg.X }, rng).outcome, 'win');
});

test('faces question and guess moves reject malformed or meaningless input without changes', () => {
  const rng = E.makeRng('bad'), m = E.newMini('faces', rng);
  for (const move of [0, null, {}, [], { ask: null }, { guess: -1 }, { guess: 99 }, { guess: 0, ask: { trait: 0, value: 0 } },
    { ask: { trait: 0, value: -1 } }, { ask: { trait: 6, value: 0 } }, { ask: { trait: 0, value: 4 } }, { ask: { trait: 0, value: 0, extra: true } }]) {
    const before = JSON.stringify(m);
    assert.equal(E.applyMove(m, 'X', move, rng).ok, false, JSON.stringify(move));
    assert.equal(JSON.stringify(m), before);
  }
  const hidden = E.publicMini(m);
  assert.equal(E.applyMove(hidden, 'X', { guess: 0 }, rng).reason, 'secret');
});
