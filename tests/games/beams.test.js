'use strict';
// Beam Down: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/beams/rules.js');
const A = require('../../src/games/beams/ai.js');
const deal = (seed, tune) => { E.setTune('beams', tune || null); try { return E.newMini('beams', E.makeRng(seed)); } finally { E.setTune('beams', null); } };
const copy = m => JSON.parse(JSON.stringify(m));
// A move that lands exactly n.
const land = (m, p, at, n) => { for (let s = 0; s < 400; s++) { const c = copy(m); const r = R.apply(c, p, at, E.makeRng('n' + s)); if (r.ok && c.last.n === n) { Object.assign(m, c); return r; } } throw new Error('never ' + n); };

test('beams: the wheel: 0 to 4, every number as likely, by the move\'s rng alone', () => {
  const rng = E.makeRng('even'), n = [0, 0, 0, 0, 0], base = deal('even');
  for (let i = 0; i < 10000; i++) { const m = copy(base); R.apply(m, 'X', 5, rng); n[m.last.n]++; }
  assert.ok(n.every(v => Math.abs(v - 2000) < 200), n.join(' '));
  const a = copy(base), b = copy(base); R.apply(a, 'X', 5, E.makeRng('s')); R.apply(b, 'X', 5, E.makeRng('s')); assert.deepEqual(a, b);
  const z = deal('z', { blanks: 2 }), q = [0, 0, 0, 0, 0]; for (let i = 0; i < 6000; i++) { const m = copy(z); R.apply(m, 'X', 5, rng); q[m.last.n]++; } assert.ok(Math.abs(q[0] - 2000) < 200 && Math.abs(q[4] - 1000) < 150, q.join(' '));
});
test('beams: every map: five planets, each pad well inside one or two of them and apart, four pads or more a planet', () => {
  for (let k = 0; k < R.BEAM_MAPS; k++) {
    const { o, c } = R.beamMap(k); assert.equal(o.length, 5);
    assert.equal(c.filter(q => q.r.length === 2).length % 2, 0, 'an even number of double pads: nobody gets the odd one');
    assert.equal(new Set(o.map((_, g) => c.filter(q => q.r.includes(g)).length)).size, 1, 'every planet as many pads');
    o.forEach(([x, y], g) => { assert.ok(x >= 24 && x <= 76 && y >= 24 && y <= 76, `${k}/${g}: ${x} ${y}`); assert.ok(c.filter(q => q.r.includes(g)).length >= 4); });
    c.forEach((q, i) => {
      const inside = o.map(([x, y], g) => (Math.hypot(x - q.x, y - q.y) < R.BMF.R ? g : -1)).filter(g => g >= 0);
      assert.deepEqual([...q.r].sort(), inside, `${k}: pad ${i}`); assert.ok(inside.length === 1 || inside.length === 2);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(q.x - c[j].x, q.y - c[j].y) >= 12, `${k}: ${i} ${j}`);
    });
  }
});
test('beams: aliens count on each planet of the pad; four win one and close it; a zero leaves the pad free', () => {
  const m = deal('c'); land(m, 'X', 0, 0); assert.equal(m.own[0], '.'); assert.deepEqual(m.cnt.X, [0, 0, 0, 0, 0]);
  const [a, b] = m.c[0].r; land(m, 'X', 0, 3); assert.equal(m.own[0], 'X'); assert.deepEqual([m.cnt.X[a], m.cnt.X[b]], [3, 3]); assert.equal(m.won, '.....');
  assert.equal(R.apply(m, 'O', 0, E.makeRng('q')).reason, 'taken');
  const p = m.c.findIndex(c => c.r.length === 1 && c.r[0] === a); land(m, 'X', p, 4); assert.equal(m.won[a], 'X'); assert.equal(m.cnt.X[a], 4); assert.equal(m.cnt.X[b], 3);
  const left = m.c.findIndex((c, i) => m.own[i] === '.' && c.r.length === 1 && c.r[0] === a); assert.equal(R.apply(m, 'O', left, E.makeRng('q')).reason, 'closed'); assert.ok(!R.beamMoves(m).includes(left));
  for (const bad of [-1, 99, 0.5, null, '1']) assert.equal(R.apply(m, 'O', bad, E.makeRng('q')).reason, 'bad');
  assert.equal(A.lead(m), 'X'); assert.equal(A.lead(deal('l')), '');
});
test('beams: three planets take the square; the pads gone, more planets do, and the same number is a draw', () => {
  const won = (m, w) => { m.won = w; return m; };
  assert.deepEqual(R.beamResult(won(deal('r'), 'XX.OX')), { win: 'X', note: 'planets' }); assert.equal(R.beamResult(won(deal('r'), 'XX.OO')).note, undefined);
  const full = w => { const m = won(deal('r'), w); m.own = 'X'.repeat(m.own.length); return R.beamResult(m); };
  assert.deepEqual(full('XX.O.'), { win: 'X', note: 'most' }); assert.deepEqual(full('X..O.'), { win: null, note: 'tie' });
});
test('beams: a player alone there always wins; whole squares by every level end; an old square is dealt again', () => {
  for (let s = 0; s < 200; s++) { const rng = E.makeRng('solo' + s), m = deal('solo' + s); let r, k = 0; do { r = R.apply(m, 'O', R.randomMove(m, 'O', rng), rng); k++; } while (r.outcome === 'continue' && k < 200); assert.equal(r.outcome, 'win'); assert.equal(r.winner, undefined); }
  for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 6; s++) {
    const rng = E.makeRng(`${level}${s}`), m = deal(`p${s}`, s % 2 ? { need: 6, wheel: 5, blanks: 0 } : null); let p = 'X', r, k = 0;
    do { r = E.applyMove(m, p, E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null }).move, rng); assert.ok(r.ok); p = p === 'X' ? 'O' : 'X'; assert.ok(++k < 200); } while (r.outcome === 'continue');
  }
  assert.ok(R.stale({ type: 'beams', o: [], c: [] })); assert.ok(!R.stale(deal('v')));
});
test('beams: a timeout plays nothing; the flash covers the spin, the landing, the dots and a planet won', () => {
  assert.equal(R.timeoutClose(deal('t'), 'X'), null);
  for (const n of [0, 1, 4]) {
    const g = deal('fl'); land(g, 'X', 0, n); const f = {}; R.moveFlash(0, 'X', null, null, g, f); const t = R.beamTimes(f.bm);
    assert.ok(t.stop < t.beam && t.beam < t.down && R.flashMs(f) > t.end && t.end >= t.down); assert.equal(t.most, n); assert.equal(t.hit.length, n ? 2 : 0); assert.equal(t.wins.length, n === 4 ? 2 : 0);
  }
});
