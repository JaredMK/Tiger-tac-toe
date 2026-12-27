'use strict';
// Paint Mix (December 2026): its rules and computer (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/paintmix/rules.js');
const M = require('../../src/games/paintmix/meta.js');

const Z = { r: 0, y: 0, b: 0, k: 0, w: 0 }, mix = o => R.paintMix(Object.assign({}, Z, o));
const shape = m => R.PM_KEYS.map(k => m[k]).filter(Boolean).sort((a, b) => b - a).join(',');
const other = p => (p === 'X' ? 'O' : 'X');
// A recipe that scores exactly `pts` for p's next mix (a perfect one is the target's own recipe).
function recipeFor(mini, p, pts) {
  const c = R.paintCfg(mini), t = R.paintTarget(mini, p);
  if (pts === c.perfect) return t.m;
  const hit = R.paintAll(c.squirts).find(m => R.paintScore(c, R.paintMix(m), t.c).pts === pts);
  assert.ok(hit, `a recipe worth ${pts}`); return hit;
}

test('paintmix: Admin only, skill, a race; its settings (the target, three bands and their points, equal turns, the bowl, the difficulty, the preview, the computer\'s eye)', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', 'skill', '1.44.0', false, false, 'race']);
  assert.deepEqual(M.TUNE.map(f => f.k), ['target', 'moves', 'ptsPerfect', 'band1', 'pts1', 'band2', 'pts2', 'band3', 'pts3', 'even', 'squirts', 'diff', 'preview', 'aiSeeEasy', 'aiSee', 'aiSeeHard']);
  const c = R.paintCfg(E.newMini('paintmix', E.makeRng('a')));
  assert.deepEqual([c.target, c.perfect, c.bands, c.squirts, c.diff, c.even, c.preview], [12, 5, [[95, 3], [85, 2], [70, 1]], 6, 2, true, false]);
  assert.ok(!R.secret && !R.hide && !R.sidePart, 'nothing hidden: the move shows at once online');
});

test('paintmix: the paints mix as paints do: orange, green, purple, brown; white tints, black shades; amounts in proportion alone', () => {
  for (const k of R.PM_KEYS) assert.deepEqual(mix({ [k]: 1 }), R.PM_PAINT[k].c, `${k} alone is its own color`);
  const [or, og, ob] = mix({ r: 1, y: 1 }); assert.ok(or > 200 && og > 50 && og < 140 && ob < 80, `red and yellow: orange (${[or, og, ob]})`);
  const [gr, gg, gb] = mix({ y: 1, b: 1 }); assert.ok(gg > gr + 20 && gg > gb + 40, `yellow and blue: green (${[gr, gg, gb]})`);
  const [pr, pg, pb] = mix({ r: 1, b: 1 }); assert.ok(pb > pg + 20 && pr > pg + 5, `red and blue: purple (${[pr, pg, pb]})`);
  const [br, bg, bb] = mix({ r: 1, y: 1, b: 1 }); assert.ok(br > bg && bg > bb && br < 140, `all three: brown (${[br, bg, bb]})`);
  const sum = c => c[0] + c[1] + c[2];
  for (const k of ['r', 'y', 'b']) { assert.ok(sum(mix({ [k]: 1, w: 1 })) > sum(mix({ [k]: 1 })), 'white tints'); assert.ok(sum(mix({ [k]: 1, k: 1 })) < sum(mix({ [k]: 1 })), 'black shades'); assert.ok(sum(mix({ [k]: 1, w: 2 })) > sum(mix({ [k]: 1, w: 1 }))); }
  assert.deepEqual(mix({ r: 2, b: 2, w: 2 }), mix({ r: 1, b: 1, w: 1 }), 'the same proportions, the same color');
  for (const m of R.paintAll(6)) for (const v of R.paintMix(m)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255);
  assert.equal(R.paintAll(6).length, 461); assert.equal(R.paintAll(8).length, 1286);
  assert.equal(R.paintMatch([10, 20, 30], [10, 20, 30]), 100); assert.equal(R.paintMatch([0, 0, 0], [255, 255, 255]), 0);
  assert.ok(R.paintMatch(mix({ r: 3, y: 1 }), mix({ r: 2, y: 1 })) > R.paintMatch(mix({ r: 3, y: 1 }), mix({ b: 1 })), 'nearer colors match better');
});

test('paintmix: a target comes from the square\'s public seed, the player and the round: as hard for both, never the same color, always a mix that can be made', () => {
  for (const [diff, squirts] of [[1, 6], [2, 6], [3, 6], [3, 4], [2, 8], [1, 4]]) {
    E.setTune('paintmix', { diff, squirts });
    try {
      for (let g = 0; g < 60; g++) {
        const m = E.newMini('paintmix', E.makeRng(`t${diff}${squirts}${g}`)), pub = JSON.parse(JSON.stringify(E.publicMini(m))), c = R.paintCfg(m);
        for (let n = 0; n < 4; n++) {
          const x = R.paintTarget(m, 'X', n), o = R.paintTarget(m, 'O', n);
          assert.deepEqual(R.paintTarget(pub, 'X', n), x, 'from what is public alone');
          assert.equal(shape(x.m), shape(o.m), 'the same amounts of as many paints');
          assert.ok(R.paintSum(x.m) <= squirts && shape(x.m).split(',').length >= 2);
          assert.ok(R.paintMatch(x.c, o.c) <= 100 - R.PM.far, `well apart (${R.paintMatch(x.c, o.c)}%)`);
          assert.deepEqual(R.paintScore(c, R.paintMix(x.m), x.c), { pct: 100, pts: 5, band: 0, perf: true }, 'its own recipe is a perfect match');
        }
        assert.deepEqual(R.paintTarget(m, 'X'), R.paintTarget(m, 'X', 0));
      }
    } finally { E.setTune('paintmix', null); }
  }
});

test('paintmix: a move is a recipe of 1 to `squirts` squirts; it scores by its band; the score counts on, never past the target; anything else is refused', () => {
  E.setTune('paintmix', { even: 'off', target: 7, ptsPerfect: 3 });
  try {
    const m = E.newMini('paintmix', E.makeRng('d'));
    let r = E.applyMove(m, 'X', recipeFor(m, 'X', 3), E.makeRng('x'));
    assert.deepEqual([r.outcome, r.note, !!r.again, m.score.X, m.n.X, m.last.pct, m.last.pts, m.last.band], ['continue', 'mixed', false, 3, 1, 100, 3, 0]);
    r = E.applyMove(m, 'O', recipeFor(m, 'O', 0), E.makeRng('x'));
    assert.deepEqual([r.note, m.score.O, m.last.pts, m.last.band, m.n.O], ['off', 0, 0, -1, 1]); assert.ok(m.last.pct < 70);
    r = E.applyMove(m, 'X', recipeFor(m, 'X', 2), E.makeRng('x')); assert.deepEqual([m.score.X, m.last.from, m.last.to], [5, 3, 5]);
    for (const bad of [null, {}, 'mix', 'claim', [1, 0, 0, 0, 0], { r: 0 }, { r: 7 }, { r: 3, y: 4 }, { r: -1, y: 2 }, { r: 1.5 }, { r: '1' }, { r: 1, g: 1 }, { r: NaN }, { r: 1, y: 1, b: 1, k: 1, w: 3 }]) assert.equal(E.applyMove(m, 'O', bad, E.makeRng('x')).ok, false, JSON.stringify(bad));
    assert.equal(m.n.O, 1, 'a refused recipe changes nothing');
    assert.ok(E.applyMove(m, 'O', { y: 2 }, E.makeRng('x')).ok, 'paints left out are none of them');
    r = E.applyMove(m, 'X', recipeFor(m, 'X', 3), E.makeRng('x'));
    assert.deepEqual([r.outcome, r.note, m.score.X, m.raw.X], ['win', 'won', 7, 8]);
    assert.equal(R.timeoutClose(m, 'X'), null);
  } finally { E.setTune('paintmix', null); }
});

test('paintmix: equal turns: the first to the target waits for one answer; more points takes it, then the nearer last mix; level on both is a draw; no answer leaves it theirs', () => {
  // X to 6, O to 4 or 5, by mixes worth 3 and whatever is asked; then X reaches 7+ and O answers
  E.setTune('paintmix', { target: 7, ptsPerfect: 3 });              // (a short square, every point from the bands)
  try {
  const upTo = (xLast, oBefore) => {
    const m = E.newMini('paintmix', E.makeRng('eq'));
    const go = (p, pts) => { const r = E.applyMove(m, p, recipeFor(m, p, pts), E.makeRng('x')); assert.ok(r.ok); return r; };
    go('X', 3); go('O', oBefore[0]); go('X', 3); go('O', oBefore[1]);
    const r = go('X', xLast);
    assert.deepEqual([r.outcome, r.note, m.last.reached], ['continue', 'reached', true]); assert.deepEqual(m.final, { by: 'X', raw: 6 + xLast, pct: m.last.pct });
    return { m, go };
  };
  let t = upTo(1, [3, 2]), r = t.go('O', 3);                       // X 7; O 5 + 3 = 8: more points
  assert.deepEqual([r.outcome, r.note, r.winner, t.m.last.ans], ['win', 'passed', undefined, 'passed']);
  t = upTo(2, [3, 2]); r = t.go('O', 1);                           // X 8; O 6: not there
  assert.deepEqual([r.outcome, r.note, r.winner, t.m.last.ans], ['win', 'held', 'X', 'held']);
  t = upTo(3, [3, 2]); r = t.go('O', 3);                           // X 9; O 8: there, but fewer points
  assert.deepEqual([r.outcome, r.winner], ['win', 'X']);
  t = upTo(3, [3, 3]); r = t.go('O', 3);                           // X 9 with a perfect mix; O 9 with a perfect mix: dead level
  assert.deepEqual([r.outcome, r.note, t.m.last.ans], ['draw', 'tie', 'tie']);
  t = upTo(2, [3, 3]);                                             // X 8 on a mix of 85 to 94%; O 8 on... a 2 as well: the nearer mix takes it
  { const m = t.m, c = R.paintCfg(m), tg = R.paintTarget(m, 'O'), twos = R.paintAll(c.squirts).map(x => ({ x, s: R.paintScore(c, R.paintMix(x), tg.c) })).filter(q => q.s.pts === 2);
    const hi = twos.find(q => q.s.pct > m.final.pct), lo = twos.find(q => q.s.pct < m.final.pct), pick = hi || lo; assert.ok(pick, 'a mix worth 2 that is nearer or further');
    r = E.applyMove(m, 'O', pick.x, E.makeRng('x')); assert.deepEqual([r.outcome, r.note, r.winner], hi ? ['win', 'passed', undefined] : ['win', 'held', 'X']); }
  t = upTo(1, [0, 0]);                                             // never answered: X moves there again and takes it
  assert.ok(R.paintWaits(t.m, 'X')); assert.equal(R.randomMove(t.m, 'X', E.makeRng('r')), 'claim');
  assert.deepEqual(E.localBest(E.publicMini(t.m), 'X', E.makeRng('r'), {}, { level: 'hard' }).move, 'claim');
  r = E.applyMove(t.m, 'X', 'claim', E.makeRng('x')); assert.deepEqual([r.outcome, r.note, t.m.last], ['win', 'unanswered', null]);
  // the second to mix getting there first has mixed no more often: the square at once
  const m = E.newMini('paintmix', E.makeRng('eq2'));
  for (const [p, pts] of [['X', 1], ['O', 3], ['X', 1], ['O', 3], ['X', 1]]) assert.equal(E.applyMove(m, p, recipeFor(m, p, pts), E.makeRng('x')).outcome, 'continue');
  r = E.applyMove(m, 'O', recipeFor(m, 'O', 1), E.makeRng('x')); assert.deepEqual([r.outcome, r.note, m.final], ['win', 'won', null]);
  } finally { E.setTune('paintmix', null); }
});

test('paintmix: a perfect 100% match scores 5, a 99% one its band\'s 3; first to 12; a square dealt before keeps its target', () => {
  E.setTune('paintmix', { even: 'off' });
  try {
    const m = E.newMini('paintmix', E.makeRng('p5')), c = R.paintCfg(m), go = (p, pts) => { const r = E.applyMove(m, p, recipeFor(m, p, pts), E.makeRng('x')); assert.ok(r.ok); return r; };
    go('X', 5); assert.deepEqual([m.score.X, m.last.pct, m.last.pts, m.last.band, m.last.perf], [5, 100, 5, 0, true]);
    go('O', 3); assert.deepEqual([m.score.O, m.last.pts, m.last.band, m.last.perf], [3, 3, 0, undefined]); assert.ok(m.last.pct >= 95 && m.last.pct < 100);
    go('X', 5); go('O', 1);
    const r = go('X', 2); assert.deepEqual([r.outcome, r.note, m.score.X], ['win', 'won', 12]);
    assert.equal(R.paintCfg(Object.assign({}, m, { tune: Object.assign({}, m.tune, { pts1: 8 }) })).perfect, 8, 'never less than the band under it');
    const old = Object.assign({}, m, { tune: { target: 7 } }); assert.deepEqual([R.paintCfg(old).target, R.paintCfg(old).perfect], [7, 5]);
    assert.equal(c.perfect, 5);
  } finally { E.setTune('paintmix', null); }
});

// Runs a scripted square on the first seed whose targets have a recipe for every score it asks for (a few have none worth 3 short of the perfect one).
function onSeed(name, play) { for (let k = 0; ; k++) try { return play(name + k); } catch (e) { if (k > 60 || !/^a recipe worth/.test(e.message)) throw e; } }

test('paintmix: Mixes per turn (1 by default): a turn holds that many, each with its own color and its points added; out of time part way keeps them', () => {
  const one = E.newMini('paintmix', E.makeRng('one')); assert.equal(R.paintLeft(one, 'X'), 1);
  E.setTune('paintmix', { moves: 2 });
  try {
    onSeed('two', seed => {
    const m = E.newMini('paintmix', E.makeRng(seed)), go = (p, pts) => { const r = E.applyMove(m, p, recipeFor(m, p, pts), E.makeRng('x')); assert.ok(r.ok); return r; };
    const t0 = R.paintTarget(m, 'X').c;
    let r = go('X', 3); assert.deepEqual([r.outcome, r.again, m.go, m.left, m.score.X], ['continue', true, 'X', 1, 3]);
    assert.notDeepEqual(R.paintTarget(m, 'X').c, t0, 'the second mix has a color of its own');
    assert.equal(R.paintLeft(E.publicMini(m), 'X'), 1, 'the mixes left are on the public record');
    r = go('X', 2); assert.deepEqual([!!r.again, m.go, m.score.X, m.turns.X, m.n.X], [false, null, 5, 1, 2]);
    assert.equal(R.timeoutClose(m, 'O'), null, 'nothing mixed yet: a missed turn');
    assert.equal(E.applyMove(m, 'O', 'end', E.makeRng('x')).ok, false);
    go('O', 3); assert.equal(R.timeoutClose(m, 'O'), 'end');
    r = E.applyMove(m, 'O', 'end', E.makeRng('x')); assert.deepEqual([r.outcome, r.note, !!r.again, m.go, m.score.O], ['continue', 'end', false, null, 3]);
    const f = {}; R.moveFlash('end', 'O', null, null, m, f); assert.equal(f.pm, null, 'the last mix never plays again');
    // the leader plays the turn out, then the other player has a whole turn to answer
    go('X', 5); r = go('X', 2); assert.deepEqual([r.note, m.raw.X, m.final.raw], ['reached', 12, 12]);
    r = go('O', 5); assert.deepEqual([r.outcome, r.again], ['continue', true], 'short with a mix left: still answering');
    r = go('O', 3); assert.deepEqual([r.outcome, r.winner, m.last.ans], ['win', 'X', 'held']);
    });
  } finally { E.setTune('paintmix', null); }
});

test('paintmix: Mixes per turn: an answer past the leader wins at once, a level one goes to the nearer last mix; out of time answering falls short; a lone player wins; a square from before plays on', () => {
  E.setTune('paintmix', { moves: 2, target: 6 });
  try {
    onSeed('ans', seed => {
    const lead = () => { const m = E.newMini('paintmix', E.makeRng(seed)); for (const pts of [3, 3]) assert.ok(E.applyMove(m, 'X', recipeFor(m, 'X', pts), E.makeRng('x')).ok); assert.equal(m.final.raw, 6); return m; };
    const go = (m, p, pts) => E.applyMove(m, p, recipeFor(m, p, pts), E.makeRng('x'));
    let m = lead(); go(m, 'O', 5); let r = go(m, 'O', 2); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'passed', undefined]);
    m = lead(); go(m, 'O', 5); r = go(m, 'O', 1); assert.deepEqual([r.outcome, r.winner], ['win', 'X'], 'level on points: X\'s last mix was nearer');
    m = lead(); go(m, 'O', 5); r = E.applyMove(m, 'O', 'end', E.makeRng('x')); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
    m = lead(); r = E.applyMove(m, 'X', 'claim', E.makeRng('x')); assert.deepEqual([r.outcome, r.note], ['win', 'unanswered']);
    m = E.newMini('paintmix', E.makeRng('pass')); m.raw.O = m.score.O = 5; m.turns.X = 1; r = go(m, 'O', 5); assert.deepEqual([r.outcome, r.note, m.go], ['win', 'won', null], 'as many turns: at once, a mix still in hand');
    });
  } finally { E.setTune('paintmix', null); }
  const old = E.newMini('paintmix', E.makeRng('old')); delete old.turns; delete old.go; delete old.left; old.n = { X: 3, O: 3 }; old.raw = { X: 11, O: 0 }; old.score = { X: 11, O: 0 };
  const r = E.applyMove(old, 'X', recipeFor(old, 'X', 5), E.makeRng('x')); assert.deepEqual([r.note, old.turns, old.final.by], ['reached', { X: 4, O: 3 }, 'X']);
});

test('paintmix: the record and the flash: nothing hidden, the whole mix on the move (the recipe, both colors, the match, the points)', () => {
  const st = E.newMatch(E.makeRng('i'), { games: ['paintmix'] }), p = st.turn, mini = st.squares[4].mini;
  assert.deepEqual(JSON.parse(JSON.stringify(E.publicMini(mini))).seed, mini.seed);
  const rec = recipeFor(mini, p, 2);
  assert.ok(E.playMove(st, 4, rec, E.makeRng('s')).ok);
  assert.deepEqual(Object.keys(st.flash.pm).sort(), ['band', 'by', 'c', 'from', 'm', 'n', 'pct', 'pts', 't', 'to']);
  assert.deepEqual([st.flash.pm.by, st.flash.pm.m, st.flash.pm.pts, st.flash.pm.c, st.flash.pm.t], [p, Object.assign({}, Z, rec), 2, R.paintMix(rec), R.paintTarget(mini, p, 0).c]);
  const T = R.paintTimes(st.flash.pm);
  assert.ok(T.mixAt < T.col && T.col < T.side && T.side < T.say && R.flashMs(st.flash) >= T.say + R.PMT.hold, 'the hold comes after every moment of the mix');
  assert.equal(T.mixAt, R.paintSum(rec) * R.PMT.drop + R.PMT.pre);
  assert.ok(R.flashMs({ pm: null }) > 0);
});

test('paintmix: the computer mixes a legal recipe at every level (Hard nearest, Easy furthest; all the mixes weighed: always the best); whole squares end', () => {
  const m = E.newMini('paintmix', E.makeRng('e')), c = R.paintCfg(m), t = R.paintTarget(m, 'X');
  const avg = level => { let s = 0; for (let k = 0; k < 300; k++) { const mv = E.localBest(E.publicMini(m), 'X', E.makeRng(level + k), {}, { level, until: null }).move; assert.ok(R.paintRecipe(mv, c.squirts), JSON.stringify(mv)); s += R.paintMatch(R.paintMix(mv), t.c); } return s / 300; };
  const e = avg('easy'), n = avg('normal'), h = avg('hard');
  assert.ok(e < n && n < h, `match a mix: easy ${e.toFixed(1)} < normal ${n.toFixed(1)} < hard ${h.toFixed(1)}`);
  E.setTune('paintmix', { aiSeeHard: 100 });
  try { const t2 = E.newMini('paintmix', E.makeRng('e2')); for (const p of ['X', 'O']) { const mv = E.localBest(E.publicMini(t2), p, E.makeRng('h'), {}, { level: 'hard', until: null }).move; assert.equal(R.paintMatch(R.paintMix(mv), R.paintTarget(t2, p).c), 100); } } finally { E.setTune('paintmix', null); }
  for (const even of ['on', 'off']) {
    E.setTune('paintmix', { even });
    try {
      let ended = 0;
      for (let g = 0; g < 120; g++) {
        const rng = E.makeRng('w' + even + g), s = E.newMini('paintmix', rng), lv = ['easy', 'normal', 'hard'][g % 3]; let q = 'X';
        for (let k = 0; k < 400; k++) { const r = E.applyMove(s, q, E.localBest(E.publicMini(s), q, rng, {}, { level: lv, until: null }).move, rng); assert.ok(r.ok, r.reason); assert.ok(s.score.X <= 12 && s.score.O <= 12); if (r.outcome !== 'continue') { ended++; break; } q = other(q); }
      }
      assert.equal(ended, 120);
    } finally { E.setTune('paintmix', null); }
  }
});
