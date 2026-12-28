'use strict';
// Chase Around: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/chase/rules.js');
const A = require('../../src/games/chase/ai.js');
const M = require('../../src/games/chase/meta.js');
const { CHASE_FIRST } = require('../../src/games/chase/cards.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (o, tune) => { E.setTune('chase', tune || null); try { return Object.assign(E.newMini('chase', E.makeRng('chs')), clone(o || {})); } finally { E.setTune('chase', null); } };
// The mechanics are tested on the first table of cards (18 spaces), whatever the defaults are now.
const old = (o, tune) => mini(o, { ...CHASE_FIRST, pass: 'off', ...(tune || {}) });
const one = (o, tune) => mini(o, { pass: 'off', ...(tune || {}) });   // the one deck without the card handed on
const play = (m, p, k) => { m.offer = [k, k === 3 ? 0 : 3]; return R.apply(m, p, 0, null); };
const [WARM, SLING, TRAP, JOG, SPRINT] = [0, 1, 2, 3, 4];

test('chase: Admin only, shared, 1.72.0; the table of cards; 14 spaces, on opposite sides', () => {
  assert.deepEqual([M.release, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', '1.72.0', false, false, 'shared']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0); assert.ok(E.TYPES.includes('chase') && E.TEST_TYPES.includes('chase')); assert.ok(!E.FIND_MATCH_HOLD.includes('chase'));
  const m = mini(), c = R.chaseCfg(m);
  assert.deepEqual(c.vals, [[0, 2, 4], [-1, -1, 9], [-2, 0, 0], [1, 1, 4], [5, 1, 0]]);
  assert.deepEqual([c.odds, c.n, c.trapWins, c.twins, c.pass, m.pos, m.offer, m.keep, m.v, m.deck], [[4, 4, 4, 4, 4], 14, true, false, true, { X: 0, O: 7 }, null, null, 3, [4, 4, 4, 4, 4]]);
  assert.deepEqual([R.chaseGap(m, 'X'), R.chaseGap(m, 'O')], [7, 7]);
  const f = R.chaseCfg(old()); assert.deepEqual([f.n, f.vals, f.odds], [18, [[1, 2, 3], [-1, -1, 6], [0, 0, 0], [2, 2, 2], [3, 0, 1]], [3, 3, 2, 3, 3]]);
});
test('chase: the table: nobody can be caught on the first turn, the first Trap steps back towards the chaser, and a lone player always gets there', () => {
  const c = R.chaseCfg(mini());
  for (let k = 0; k < 5; k++) assert.ok(c.vals[k][0] < c.n / 2, 'no catch from the start');
  const m = mini(), r = R.apply(Object.assign(m, { offer: [TRAP, JOG] }), 'X', 0, null); assert.equal(r.outcome, 'continue'); assert.deepEqual([m.last.v, m.pos.X], [-2, 12]);
  const b = mini({ pos: { X: 2, O: 0 }, offer: [TRAP, JOG] }), rb = R.apply(b, 'X', 0, null); assert.deepEqual([rb.outcome, rb.note, rb.winner], ['win', 'backed', 'O']);
  // One player alone, the other never playing here: every square won, by a catch or the 3rd Trap.
  for (let g = 0; g < 200; g++) { const s = mini(), rng = E.makeRng('solo' + g); let done = false; for (let i = 0; i < 400 && !done; i++) { const mv = A.best(s, 'X', rng, { level: 'hard', until: null }).move, x = R.apply(s, 'X', mv, rng); assert.ok(x.ok); done = x.outcome === 'win' && !x.winner; assert.ok(!x.winner, 'never backs in with a choice'); } assert.ok(done); }
});
test('chase: draw two different cards (the turn kept), then play one; anything else refused and nothing changed', () => {
  const m = old(), rng = E.makeRng('d'), was = clone(m);
  for (const bad of [0, 1, 2, null, 'x', {}, 'auto']) { assert.equal(R.apply(m, 'X', bad, rng).ok, false); assert.deepEqual(m, was); }
  const r = R.apply(m, 'X', 'draw', rng); assert.deepEqual([r.ok, r.again, r.outcome], [true, true, 'continue']);
  assert.equal(m.offer.length, 2); assert.notEqual(m.offer[0], m.offer[1]);
  assert.equal(R.apply(m, 'X', 'draw', rng).ok, false); assert.equal(R.apply(m, 'X', 2, rng).ok, false);
  const s = R.apply(m, 'X', 1, rng); assert.ok(s.ok && !s.again); assert.equal(m.offer, null);
});
test('chase: the first deck: Trap comes up two thirds as often as the others, either place in the pair; the deck now by its shares', () => {
  const n = [0, 0, 0, 0, 0], first = [0, 0, 0, 0, 0], rng = E.makeRng('deck');
  for (let i = 0; i < 20000; i++) { const m = old(); R.apply(m, 'X', 'draw', rng); m.offer.forEach(k => n[k]++); first[m.offer[0]]++; }
  for (const k of [WARM, SLING, JOG, SPRINT]) { assert.ok(n[TRAP] / n[k] > 0.62 && n[TRAP] / n[k] < 0.78, `${n}`); }
  for (let k = 0; k < 5; k++) assert.ok(Math.abs(first[k] / n[k] - 0.5) < 0.03);
  const d = [0, 0, 0, 0, 0]; for (let i = 0; i < 20000; i++) { const m = mini(); R.apply(m, 'X', 'draw', rng); m.offer.forEach(k => d[k]++); }
  for (let k = 0; k < 5; k++) assert.ok(Math.abs(d[k] / 40000 - 0.2) < 0.02, `${d}`);   // four of each: every kind as likely
  const t = old({}, { twins: 'on' }); let same = 0; for (let i = 0; i < 500; i++) { t.offer = null; R.apply(t, 'X', 'draw', rng); if (t.offer[0] === t.offer[1]) same++; } assert.ok(same > 50);
});
test('chase: one deck for both: the card played is used up, the other goes back; a kind run out never comes up; a deck that cannot make a pair is shuffled whole again', () => {
  const m = one(), rng = E.makeRng('one');
  R.apply(m, 'X', 'draw', rng); assert.deepEqual(m.deck, [4, 4, 4, 4, 4]); const [a, b] = m.offer;
  R.apply(m, 'X', 0, rng); assert.equal(m.deck[a], 3); assert.equal(m.deck[b], 4); assert.equal(R.chaseLeft(m.deck), 19);
  R.apply(m, 'O', 'draw', rng); R.apply(m, 'O', 0, rng); assert.equal(R.chaseLeft(m.deck), 18);   // the same deck for the other player
  const gone = one({ deck: [3, 0, 0, 2, 4] }); for (let i = 0; i < 300; i++) { gone.offer = null; R.apply(gone, 'X', 'draw', rng); assert.ok(!gone.offer.includes(SLING) && !gone.offer.includes(TRAP)); assert.equal(gone.last.shuffle, false); }
  for (const deck of [[0, 0, 0, 0, 0], [0, 0, 1, 0, 0], [0, 3, 0, 0, 0]]) { const e = one({ deck }); const r = R.apply(e, 'X', 'draw', rng); assert.ok(r.ok); assert.equal(e.last.shuffle, true); assert.deepEqual(e.deck, [4, 4, 4, 4, 4]); assert.notEqual(e.offer[0], e.offer[1]); }
  const tw = one({ deck: [0, 3, 0, 0, 0] }, { twins: 'on' }); R.apply(tw, 'X', 'draw', rng); assert.deepEqual([tw.last.shuffle, tw.offer], [false, [SLING, SLING]]);
  const pub = R.publicView(m); assert.deepEqual(pub.deck, m.deck);   // nothing hidden: the deck has no order until a draw
  assert.equal(R.stale({ v: 1 }), true); assert.equal(R.stale(m), false);
  // A whole square through the engine: the deck only ever holds what was not played since the last shuffle.
  const s = one(); let p = 'X', used = [0, 0, 0, 0, 0];
  for (let i = 0; i < 400; i++) { const mv = R.randomMove(s, p, rng, x => x[Math.floor(rng() * x.length)]), r = R.apply(s, p, mv, rng); assert.ok(r.ok); if (s.last.draw && s.last.shuffle) used = [0, 0, 0, 0, 0]; if (s.last.k != null && !s.last.draw) used[s.last.k]++; assert.deepEqual(s.deck, used.map(u => 4 - u)); if (r.outcome !== 'continue') break; if (!r.again) p = R.other(p); }
});
test('chase: pass the card: the card not played goes to whoever plays next, who draws one to go with it; the deck never holds it', () => {
  const m = mini(), rng = E.makeRng('pass');
  R.apply(m, 'X', 'draw', rng); const [a, b] = m.offer; assert.equal(m.last.kept, undefined); assert.equal(R.chaseShown(m), 18);
  R.apply(m, 'X', 0, rng); assert.deepEqual([m.keep, m.last.pass, m.offer], [b, b, null]); assert.equal(R.chaseLeft(m.deck), 18); assert.equal(m.deck[a], 3); assert.equal(m.deck[b], 3);
  const r = R.apply(m, 'O', 'draw', rng); assert.ok(r.ok && r.again); assert.equal(m.offer[0], b); assert.notEqual(m.offer[1], b); assert.equal(m.last.kept, true); assert.equal(R.chaseShown(m), 17);
  const d = m.offer[1]; R.apply(m, 'O', 0, rng); assert.deepEqual([m.keep, m.n.O[b]], [d, 1]); assert.equal(R.chaseLeft(m.deck), 17);   // O played the card handed on: the drawn one goes back to X
  R.apply(m, 'X', 'draw', rng); assert.equal(m.offer[0], d); const e = m.offer[1], had = m.n.X[e]; R.apply(m, 'X', 1, rng); assert.deepEqual([m.keep, m.n.X[e]], [d, had + 1]);   // X played the drawn card: the same card goes on again
  // Out of time with the pair up: nothing played, the card handed on still waits, the drawn one is back in the deck.
  R.apply(m, 'O', 'draw', rng); const was = clone([m.pos, m.n, m.deck, m.keep]); assert.equal(R.timeoutClose(m, 'O'), 'auto'); assert.ok(R.apply(m, 'O', 'auto', null).ok); assert.deepEqual([m.pos, m.n, m.deck, m.keep], was); assert.equal(m.offer, null);
  // The same player again (the other playing elsewhere) gets the card they handed on.
  R.apply(m, 'X', 'draw', rng); assert.equal(m.offer[0], d);
  // The draw is never the kind handed on; a deck with nothing else is shuffled, less the card handed on.
  for (let i = 0; i < 200; i++) { const k = mini({ keep: SLING, deck: [1, 3, 0, 2, 0] }); R.apply(k, 'X', 'draw', rng); assert.equal(k.offer[0], SLING); assert.ok([WARM, JOG].includes(k.offer[1])); assert.equal(k.last.shuffle, false); }
  const sh = mini({ keep: SLING, deck: [0, 2, 0, 0, 0] }); R.apply(sh, 'X', 'draw', rng); assert.equal(sh.last.shuffle, true); assert.deepEqual(sh.deck, [4, 3, 4, 4, 4]); assert.notEqual(sh.offer[1], SLING);
  const tw = mini({ keep: SLING, deck: [0, 2, 0, 0, 0] }, { twins: 'on' }); R.apply(tw, 'X', 'draw', rng); assert.deepEqual([tw.last.shuffle, tw.offer], [false, [SLING, SLING]]);
  // A whole square: the deck is every card not played, not handed on and not turned up since the last shuffle.
  for (let g = 0; g < 30; g++) {
    const s = mini(), q = E.makeRng('w' + g); let p = 'X', used = [0, 0, 0, 0, 0];
    for (let i = 0; i < 400; i++) {
      const mv = R.randomMove(s, p, q, x => x[Math.floor(q() * x.length)]), x = R.apply(s, p, mv, q); assert.ok(x.ok); assert.deepEqual(R.publicView(s), s);
      if (s.last.draw) { if (s.last.shuffle) used = [0, 0, 0, 0, 0]; continue; }
      used[s.last.k]++; const out = used.slice(); out[s.keep]++; if (R.chaseLeft(s.deck) + R.chaseLeft(out) === 20) assert.deepEqual(s.deck, out.map(u => 4 - u));
      assert.ok(R.chaseLeft(s.deck) <= 18); if (x.outcome !== 'continue') break; p = R.other(p);
    }
  }
  assert.equal(R.stale({ v: 2 }), true); assert.equal(R.stale(m), false);
});
test('chase: the computer hands on a card that does not win for the other player when it has the choice', () => {
  // O has played Trap twice: X, holding Trap and Jog with nothing to gain from either, must not hand the Trap over.
  for (const level of ['normal', 'hard']) assert.equal(A.best(mini({ offer: [TRAP, JOG], n: { X: [0, 0, 0, 0, 0], O: [0, 0, 2, 0, 0] } }), 'X', E.makeRng('h'), { level, until: null }).move, 0, level);
});
test('chase: each card runs by the times that player has played it (the 4th as the 3rd), the other player\'s apart', () => {
  for (const [k, want] of [[WARM, [1, 2, 3, 3]], [JOG, [2, 2, 2, 2]], [SPRINT, [3, 0, 1, 1]], [SLING, [-1, -1, 6, 6]]]) {
    const m = old(); m.pos.O = 17;
    for (let i = 0; i < 4; i++) { const from = m.pos.X; if (R.chaseGap(m, 'X') <= want[i]) m.pos.O = (m.pos.X + 9) % 18; const r = play(m, 'X', k); assert.ok(r.ok); assert.equal(m.last.v, want[i], `card ${k}, time ${i + 1}`); assert.equal(m.pos.X, (from + want[i] + 18) % 18); if (m.pos.X >= 15 || i === 1) m.pos = { X: 2, O: 13 }; }
    assert.equal(m.n.X[k], 4); assert.deepEqual(m.n.O, [0, 0, 0, 0, 0]);
  }
});
test('chase: landing on or passing the other player catches them, round the join too; the runner stops there', () => {
  for (const [x, o, k] of [[0, 2, JOG], [0, 1, JOG], [17, 1, JOG], [16, 1, SPRINT]]) {
    const m = old({ pos: { X: x, O: o } }), r = play(m, 'X', k); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'catch', undefined]); assert.equal(m.pos.X, o);
  }
  const m = old({ pos: { X: 0, O: 3 } }); assert.equal(play(m, 'X', JOG).outcome, 'continue');
});
test('chase: backing into the other player hands them the square', () => {
  const m = old({ pos: { X: 5, O: 4 } }), r = play(m, 'X', SLING); assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'backed', 'O']);
  const k = old({ pos: { X: 5, O: 3 } }); assert.equal(play(k, 'X', SLING).outcome, 'continue'); assert.equal(k.pos.X, 4);
});
test('chase: the 3rd Trap wins from anywhere, the first two do nothing; with the setting off it never does', () => {
  const m = old(); for (const w of ['continue', 'continue', 'win']) assert.equal(play(m, 'X', TRAP).outcome, w); assert.equal(m.last.end, 'trap'); assert.deepEqual(m.pos, { X: 0, O: 9 });
  const k = old({}, { trapWins: 'off' }); for (let i = 0; i < 4; i++) assert.equal(play(k, 'X', TRAP).outcome, 'continue');
});
test('chase: out of time: a pair drawn goes back and nothing is played; nothing drawn, a missed turn', () => {
  const m = old(); assert.equal(R.timeoutClose(m, 'X'), null); R.apply(m, 'X', 'draw', E.makeRng('t')); assert.equal(R.timeoutClose(m, 'X'), 'auto');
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
  for (const t of [null, CHASE_FIRST, { spaces: 8 }, { spaces: 30 }, { trapWins: 'off' }, { twins: 'on' }, { pass: 'off' }]) for (let g = 0; g < 25; g++) { run('r' + g, t); run('n' + g, t, ['easy', 'normal', 'hard'][g % 3]); }
  assert.equal(run('same', null, 'hard'), run('same', null, 'hard'));
});
test('chase: the computer takes a win on show, and never backs into the other player with another card to play', () => {
  for (const level of ['easy', 'normal', 'hard']) {
    assert.equal(A.best(old({ pos: { X: 0, O: 2 }, offer: [WARM, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 1, level + ': the catch');
    assert.equal(A.best(old({ n: { X: [0, 0, 2, 0, 0], O: [0, 0, 0, 0, 0] }, offer: [TRAP, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 0, level + ': the trap');
    assert.equal(A.best(old({ pos: { X: 5, O: 4 }, offer: [SLING, JOG] }), 'X', E.makeRng('w'), { level, until: null }).move, 1, level + ': not backwards');
  }
});
test('chase: the flash carries the play, and its time covers the run and the end', () => {
  const m = old({ pos: { X: 0, O: 2 } }), f = {}; play(m, 'X', JOG); R.moveFlash(0, 'X', null, null, m, f);
  assert.deepEqual([f.chs.k, f.chs.v, f.chs.from, f.chs.end], [JOG, 2, 0, 'catch']); assert.equal(R.flashMs(f), R.CHT.go + 2 * R.CHT.hop + R.CHT.catch + R.CHT.hold);
});
