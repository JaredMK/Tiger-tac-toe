'use strict';
// Merge Tiles: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/mtiles/rules.js');
const A = require('../../src/games/mtiles/ai.js');
const M = require('../../src/games/mtiles/meta.js');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = (seed, tune) => { E.setTune('mtiles', tune || null); try { return E.newMini('mtiles', E.makeRng('mt-' + (seed || 1))); } finally { E.setTune('mtiles', null); } };
const B = rows => rows.join(' ').split(/\s+/).map(Number);
const tiles = cells => cells.filter(v => v).length;

test('mtiles: Admin only, brain, shared, 1.44.0; one 4x4 board with the start tiles and the first new tile on it, the name never the well-known one', () => {
  assert.deepEqual([M.release, M.category, M.minVersion, M.placeholder, M.superChaos, M.format, M.info.name], ['admin', 'brain', '1.44.0', false, false, 'shared', 'Merge Tiles']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.44.0') >= 0); assert.ok(E.TYPES.includes('mtiles') && E.TEST_TYPES.includes('mtiles'));
  assert.ok(!/2048/.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb, M.TUNE.map(f => f.label)])), 'no other game\'s name');
  const m = mini();
  assert.deepEqual([m.n, m.target, m.start, m.four], [4, 20, 3, 0.2]); assert.deepEqual(Object.keys(m.bd), ['S']); assert.deepEqual(m.score, { X: 0, O: 0 });
  assert.equal(m.bd.S.cells.length, 16); assert.equal(tiles(m.bd.S.cells), 4); assert.ok(m.bd.S.cells.every(v => v === 0 || v === 2 || v === 4)); assert.ok(m.bd.S.cells[m.bd.S.nx] > 0, 'the new tile is on the board and marked');
  for (const [size, start] of [[3, 3], [5, 6]]) { const b = mini(2, { size, start }); assert.equal(b.n, size); assert.equal(b.bd.S.cells.length, size * size); assert.equal(tiles(b.bd.S.cells), start + 1); }
  assert.equal(tiles(mini(3, { start: 0 }).bd.S.cells), 1); assert.ok(mini(4, { fourPct: 100 }).bd.S.cells.every(v => v === 0 || v === 4)); assert.ok(mini(4, { fourPct: 0 }).bd.S.cells.every(v => v === 0 || v === 2));
});
test('mtiles: a swipe slides every tile to the wall and merges equal neighbours once, nearest the wall first; the gain is the tiles made', () => {
  const row = (r, dir) => { const c = Array(16).fill(0); r.forEach((v, i) => { c[i] = v; }); const s = R.mtSlide(c, 4, dir); return [s.cells.slice(0, 4), s.gain, s.moved]; };
  assert.deepEqual(row([2, 2, 2, 2], 'l'), [[4, 4, 0, 0], 8, true]);
  assert.deepEqual(row([2, 2, 2, 0], 'l'), [[4, 2, 0, 0], 4, true]); assert.deepEqual(row([2, 2, 2, 0], 'r'), [[0, 0, 2, 4], 4, true], 'the pair nearest the wall the tiles slide to merges');
  assert.deepEqual(row([4, 2, 2, 0], 'l'), [[4, 4, 0, 0], 4, true], 'a tile made does not merge again in the same swipe');
  assert.deepEqual(row([2, 0, 0, 2], 'l'), [[4, 0, 0, 0], 4, true]); assert.deepEqual(row([2, 4, 8, 16], 'l'), [[2, 4, 8, 16], 0, false]); assert.deepEqual(row([0, 0, 0, 2], 'r'), [[0, 0, 0, 2], 0, false]);
  const c = B(['2 0 0 0', '2 0 4 0', '4 0 4 0', '4 0 0 8']), u = R.mtSlide(c, 4, 'u'), d = R.mtSlide(c, 4, 'd');
  assert.deepEqual(u.cells, B(['4 0 8 8', '8 0 0 0', '0 0 0 0', '0 0 0 0'])); assert.equal(u.gain, 20);
  assert.deepEqual(d.cells, B(['0 0 0 0', '0 0 0 0', '4 0 0 0', '8 0 8 8'])); assert.equal(d.gain, 20);
  assert.deepEqual(u.moves.filter(m => m[3]).map(m => [m[0], m[1], m[2]]), [[4, 0, 2], [12, 4, 4], [10, 2, 4]], 'each merged tile\'s way rides the move');
  assert.equal(u.moves.length, 7, 'every tile has its way'); assert.deepEqual(R.mtDirs(B(['2 4 2 4', '4 2 4 2', '2 4 2 4', '4 2 4 2']), 4), []); assert.deepEqual(R.mtDirs(c, 4), ['u', 'd', 'l', 'r']);
});
test('mtiles: a move scores the merges for the mover, then the next tile appears (the move\'s rng); a swipe that moves nothing, or anything else, is refused', () => {
  const m = mini(); m.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '4 0 0 0']); m.bd.S.nx = 0;
  for (const bad of ['x', 'left', 0, null, undefined, { d: 'l' }, ['l']]) assert.deepEqual(E.applyMove(clone(m), 'X', bad, E.makeRng('b')), { ok: false, reason: 'bad' }, String(bad));
  const stuck = clone(m); stuck.bd.S.cells = B(['2 0 0 0', '4 0 0 0', '0 0 0 0', '0 0 0 0']); assert.deepEqual(E.applyMove(stuck, 'X', 'l', E.makeRng('b')), { ok: false, reason: 'bad' }); assert.deepEqual(E.applyMove(stuck, 'X', 'u', E.makeRng('b')), { ok: false, reason: 'bad' });
  const r = E.applyMove(m, 'X', 'l', E.makeRng('a'));
  assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'merge']); assert.deepEqual(m.score, { X: 4, O: 0 });
  const l = m.last; assert.deepEqual([l.by, l.dir, l.key, l.gain, l.from, l.to, l.was], ['X', 'l', 'S', 4, 0, 4, 0]); assert.deepEqual(l.before, B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '4 0 0 0']));
  assert.equal(tiles(m.bd.S.cells), 3); assert.equal(m.bd.S.cells[0], 4); assert.equal(m.bd.S.cells[12], 4); assert.equal(m.bd.S.nx, l.sp[0]); assert.equal(m.bd.S.cells[l.sp[0]], l.sp[1]); assert.ok(![0, 12].includes(l.sp[0]));
  const r2 = E.applyMove(m, 'O', 'u', E.makeRng('a2')); assert.equal(r2.ok, true); assert.equal(m.last.by, 'O'); assert.ok(m.score.O === m.last.gain, 'the same board is the other player\'s next');
  const s = clone(m); s.bd.S.cells = B(['2 0 0 0', '0 0 0 0', '0 0 0 0', '0 0 0 4']); const r3 = E.applyMove(s, 'X', 'r', E.makeRng('c')); assert.deepEqual([r3.outcome, r3.note, s.last.gain], ['continue', 'slide', 0]);
});
test('mtiles: the first score at the target takes the square; nothing more is drawn', () => {
  const m = mini(); m.score = { X: 12, O: 18 }; m.bd.S.cells = B(['4 4 0 0', '0 0 0 0', '0 0 0 0', '2 2 0 0']);
  const a = clone(m), r = E.applyMove(a, 'X', 'l', E.makeRng('a'));
  assert.deepEqual([r.ok, r.outcome, r.note, r.winner], [true, 'win', 'reached', undefined]); assert.equal(a.score.X, 24); assert.equal(a.last.sp, null); assert.equal(tiles(a.bd.S.cells), 2);
  const b = clone(m); b.score.X = 6; assert.equal(E.applyMove(b, 'X', 'l', E.makeRng('a')).outcome, 'continue'); assert.equal(b.score.X, 18);
});
test('mtiles: never stuck: a board with no swipe left is dealt afresh, the scores kept; whole squares at random always end, on every size and on a board each', () => {
  const m = mini(); m.target = 400; m.score = { X: 6, O: 2 };
  let seen = 0;
  for (let s = 0; s < 40; s++) {                                         // a full board but for one gap: the 16 slides left, the new tile fills the corner; where that leaves no swipe, a fresh board
    const g = clone(m); g.bd.S.cells = B(['2 4 2 4', '4 2 4 2', '2 4 2 4', '4 2 0 16']);
    assert.equal(E.applyMove(g, 'X', 'l', E.makeRng('f' + s)).ok, true);
    if (g.last.fresh) { seen++; assert.equal(g.last.sp[0], 15); assert.equal(tiles(g.bd.S.cells), g.start + 1); assert.deepEqual(g.bd.S.cells, g.last.fresh.cells); assert.equal(g.bd.S.nx, g.last.fresh.nx); assert.deepEqual(g.score, { X: 6, O: 2 }); }
    else assert.equal(g.bd.S.cells[15], 4, 'a 4 under the 4: a swipe is left');
    assert.ok(R.mtDirs(g.bd.S.cells, 4).length > 0);
  }
  assert.ok(seen > 0 && seen < 40, 'both happen');
  let fresh = 0, raceDraw = 0, raceHeld = 0, racePassed = 0, outright = 0;
  for (const [tune, N] of [[null, 250], [{ size: 3, start: 6, target: 300 }, 200], [{ size: 5, start: 20 }, 60], [{ boards: 'race' }, 300], [{ boards: 'race', size: 3, start: 6, target: 120 }, 150], [{ start: 0, fourPct: 100 }, 60]]) {
    for (let s = 0; s < N; s++) {
      const g = mini(100 + s, tune), rng = E.makeRng('g' + s); let t = 'X', out = null;
      for (let k = 0; k < 4000 && !out; k++) {
        assert.ok(R.mtDirs(R.mtBoard(g, t).cells, g.n).length > 0, 'the player on the move always has a swipe');
        const mv = E.randomLegalMove(g, t, rng); assert.notEqual(mv, null);
        const res = E.applyMove(g, t, mv, rng); assert.equal(res.ok, true);
        if (g.last.fresh) fresh++;
        if (res.outcome !== 'continue') {
          out = res;
          if (res.outcome === 'draw') { raceDraw++; assert.equal(g.score.X, g.score.O); assert.equal(res.note, 'tie'); }
          else { const w = res.winner || t, q = w === 'X' ? 'O' : 'X'; assert.ok(g.score[w] >= g.target, 'the winner reached the target'); if (res.note === 'held') { raceHeld++; assert.ok(g.score[w] > g.score[q]); } else if (res.note === 'passed') { racePassed++; assert.ok(g.score[w] > g.score[q]); } else outright++; }
        } else t = t === 'X' ? 'O' : 'X';
      }
      assert.ok(out, 'the square ended');
    }
  }
  assert.ok(fresh > 0 && raceDraw > 0 && raceHeld > 0 && racePassed > 0 && outright > 0, `fresh boards ${fresh}, a race's draws ${raceDraw}, held ${raceHeld}, passed ${racePassed}, outright ${outright}`);
});
test('mtiles: a board each (race): dealt alike, a swipe touches only the swiper\'s; equal swipes: reached with a swipe in hand, the other answers', () => {
  const m = mini(7, { boards: 'race' });
  assert.deepEqual(Object.keys(m.bd), ['X', 'O']); assert.deepEqual(m.bd.X, m.bd.O); assert.deepEqual(m.sw, { X: 0, O: 0 }); assert.equal(m.final, null);
  const o0 = clone(m.bd.O), d = R.mtDirs(m.bd.X.cells, 4)[0]; assert.equal(E.applyMove(m, 'X', d, E.makeRng('a')).ok, true);
  assert.deepEqual(m.bd.O, o0); assert.equal(m.last.key, 'X'); assert.deepEqual(m.sw, { X: 1, O: 0 });
  const set = (sx, so, swx, swo) => { const g = clone(m); g.score = { X: sx, O: so }; g.sw = { X: swx, O: swo }; g.final = null; g.bd.X.cells = B(['4 4 0 0', '0 0 0 0', '0 0 0 0', '2 0 0 0']); g.bd.O.cells = B(['8 8 0 0', '0 0 0 0', '0 0 0 2', '2 2 0 0']); return g; };
  const a = set(14, 8, 3, 3), ra = E.applyMove(a, 'X', 'l', E.makeRng('a'));                 // X reaches 22 on its 4th swipe, O has had 3: O answers
  assert.deepEqual([ra.outcome, ra.note, !!ra.again], ['continue', 'reached', false]); assert.deepEqual(a.final, { by: 'X' }); assert.equal(A.needs(E.publicMini(a), 'O'), 1);
  const p = clone(a), rp = E.applyMove(p, 'O', 'l', E.makeRng('p')); assert.deepEqual([rp.outcome, rp.note, rp.winner], ['win', 'passed', undefined]); assert.equal(p.score.O, 28);   // 16 + 4: more than 22
  const h = clone(a), rh = E.applyMove(h, 'O', 'u', E.makeRng('h')); assert.deepEqual([rh.outcome, rh.note, rh.winner], ['win', 'held', 'X']); assert.equal(h.score.O, 8);
  const t = clone(a); t.score.O = 2; const rt = E.applyMove(t, 'O', 'l', E.makeRng('t')); assert.deepEqual([rt.outcome, rt.note], ['draw', 'tie']); assert.equal(t.score.O, 22);
  const u = clone(a), ru = E.applyMove(u, 'X', R.mtDirs(u.bd.X.cells, 4)[0], E.makeRng('u')); assert.deepEqual([ru.outcome, ru.note, ru.winner], ['win', 'unanswered', undefined]);
  const b = set(14, 8, 3, 4), rb = E.applyMove(b, 'X', 'l', E.makeRng('b')); assert.deepEqual([rb.outcome, rb.note], ['win', 'reached'], 'reached without a swipe in hand: outright');
  for (let s = 0; s < 20; s++) { const mv = A.best(E.publicMini(a), 'O', E.makeRng('q' + s), {}, { level: 'normal' }).move; assert.ok(['l', 'r'].includes(mv), 'the answer is the swipe that scores most'); }
});
test('mtiles: the flash carries the board before, the direction, every tile\'s way and the new tile; nothing hidden; its length follows the move', () => {
  const m = mini(); m.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '4 0 0 0']);
  const pm0 = E.publicMini(m); assert.deepEqual(pm0, m);
  E.applyMove(m, 'X', 'l', E.makeRng('a'));
  const flash = { kind: 'move', by: 'X', square: 0, type: 'mtiles' }; R.moveFlash('l', 'X', null, 0, m, flash);
  assert.deepEqual(flash.mt, m.last); assert.notEqual(flash.mt, m.last); assert.deepEqual(E.publicMini(m), m);
  assert.equal(R.flashMs(flash, 4, false), R.MT.slide + R.MT.pop + R.MT.spawn + R.MT.hold); assert.equal(R.flashMs(flash, 4, true), R.MT.slide + R.MT.pop + R.MT.spawn + R.MT.hold + R.MT.win);
  assert.equal(R.mtMs({ gain: 0, sp: [1, 2] }), R.MT.slide + R.MT.spawn); assert.equal(R.mtMs({ gain: 4, sp: [1, 2], fresh: {} }), R.MT.slide + R.MT.pop + R.MT.spawn + R.MT.wipe);
  assert.equal(R.timeoutClose(m, 'X'), null); assert.equal(E.canMove(m, 'X') && E.canMove(m, 'O'), true);
});
test('mtiles: the computer: legal at every level on every board; Normal takes the points but not a big merge left open; Hard takes a win and keeps to its time; needs falls with the score', () => {
  for (const tune of [null, { boards: 'race' }, { size: 3 }, { size: 5, start: 10 }]) for (const level of ['easy', 'normal', 'hard']) {
    for (let s = 0; s < 6; s++) {
      const g = mini(300 + s, tune), rng = E.makeRng('c' + s); let t = 'X';
      for (let k = 0; k < 300; k++) { const b = E.localBest(E.publicMini(g, t), t, rng, {}, { level, until: null }); const r = E.applyMove(g, t, b.move, rng); assert.equal(r.ok, true, `${level}: ${JSON.stringify(b.move)}`); if (r.outcome !== 'continue') break; t = t === 'X' ? 'O' : 'X'; }
    }
  }
  const m = mini(); m.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '0 0 0 0']);
  for (let s = 0; s < 10; s++) assert.ok(['l', 'r'].includes(A.best(E.publicMini(m), 'X', E.makeRng('n' + s), {}, { level: 'normal' }).move), 'the swipe that merges');
  const w = mini(); w.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '8 0 0 0', '8 0 0 0']);       // left/right: +4 and the 8s stay for the other player (+16); up/down: +16 now
  for (const level of ['normal', 'hard']) for (let s = 0; s < 10; s++) assert.ok(['u', 'd'].includes(A.best(E.publicMini(w), 'X', E.makeRng('w' + s), {}, { level, until: null }).move), level);
  const k = mini(); k.bd.S.cells = B(['4 0 0 4', '0 0 0 0', '0 0 0 0', '2 0 0 0']);         // any swipe along the top row gives +8... a swipe up or down instead leaves the pair for the other player: Normal merges
  for (let s = 0; s < 10; s++) assert.ok(['l', 'r'].includes(A.best(E.publicMini(k), 'X', E.makeRng('k' + s), {}, { level: 'normal' }).move));
  const z = mini(); z.score = { X: 16, O: 18 }; z.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '8 0 0 4', '8 0 0 4']);
  for (const level of ['normal', 'hard']) assert.ok(['l', 'r', 'u', 'd'].includes(A.best(E.publicMini(z), 'X', E.makeRng('z'), {}, { level, until: null }).move));
  const z2 = clone(z); z2.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '0 0 0 0']);    // +4 reaches 20: the win, taken
  for (const level of ['normal', 'hard']) assert.ok(['l', 'r'].includes(A.best(E.publicMini(z2), 'X', E.makeRng('z2'), {}, { level, until: null }).move));
  const big = mini(9, { size: 5, start: 12 }), t0 = Date.now(), until = () => 30 - (Date.now() - t0);
  const mv = A.best(E.publicMini(big), 'X', E.makeRng('t'), {}, { level: 'hard', until }).move; assert.ok(R.mtDirs(big.bd.S.cells, 5).includes(mv)); assert.ok(Date.now() - t0 < 400, 'Hard keeps to its time');
  const out = A.best(E.publicMini(big), 'X', E.makeRng('t'), {}, { level: 'hard', until: () => 0 }).move; assert.ok(R.mtDirs(big.bd.S.cells, 5).includes(out), 'no time at all: still a legal swipe');
  const f = mini(); assert.ok(A.needs(E.publicMini(f), 'X') > 3); const late = clone(f); late.score.X = 18; assert.equal(A.needs(late, 'X'), 1);
});

test('mtiles: Swipes per turn: a turn holds that many; a turn run out part way ends with what it has; the target wins at once on the shared board', () => {
  assert.equal(E.gameFields('mtiles').find(f => f.k === 'moves').def, 1);
  assert.equal(M.explainVars({ moves: 1 }).movesText, ''); assert.equal(M.explainVars({ moves: 2 }).movesText, ' You get 2 swipes per turn.');
  const m = mini('mv', { moves: 3, target: 200 }), rng = E.makeRng('mv'), go = p => E.applyMove(m, p, E.randomLegalMove(m, p, rng), rng);
  assert.equal(R.timeoutClose(m, 'X'), null, 'nothing begun: a missed turn'); assert.equal(E.applyMove(m, 'X', 'end', rng).ok, false);
  assert.deepEqual([go('X'), go('X'), go('X')].map(r => !!r.again), [true, true, false]);
  assert.deepEqual([m.go, R.mtLeft(m, 'X'), R.mtLeft(m, 'O')], [null, 3, 3]);
  assert.ok(go('O').again); assert.equal(R.mtLeft(E.publicMini(m, 'O'), 'O'), 2); assert.equal(R.timeoutClose(m, 'O'), 'end');
  const r = E.applyMove(m, 'O', 'end', rng); assert.deepEqual([r.outcome, !!r.again, m.go], ['continue', false, null]);
  assert.ok(go('O').again); assert.equal(R.mtLeft(m, 'O'), 2, 'the next turn is a whole one');
  const w = mini('w', { moves: 3 }); w.score.X = 19; w.bd.S.cells = B(['2 2 0 0', '0 0 0 0', '0 0 0 0', '0 0 0 0']);
  const x = E.applyMove(w, 'X', 'l', rng); assert.deepEqual([x.outcome, x.note, w.go], ['win', 'reached', null]);
});
test('mtiles: Swipes per turn on a board each: equal turns, the leader plays the turn out and the answer is a whole turn', () => {
  const at = X => { const m = mini('r', { moves: 2, boards: 'race' }); m.score.X = X; return m; }, rng = E.makeRng('r'), any = (m, p) => E.applyMove(m, p, E.randomLegalMove(m, p, rng), rng);
  let m = at(20), r = any(m, 'X'); assert.deepEqual([r.outcome, r.again, m.final, m.sw.X], ['continue', true, null, 1]);
  r = any(m, 'X'); assert.deepEqual([r.outcome, !!r.again, r.note, m.final], ['continue', false, 'reached', { by: 'X' }]);
  m.score.X = 90; r = any(m, 'O'); assert.equal(r.again, true); r = any(m, 'O'); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
  m = at(20); any(m, 'X'); r = E.applyMove(m, 'X', 'end', rng); assert.deepEqual([r.note, m.final], ['reached', { by: 'X' }]);
  m.score.X = 90; any(m, 'O'); r = E.applyMove(m, 'O', R.timeoutClose(m, 'O'), rng); assert.deepEqual([r.outcome, r.winner, r.note], ['win', 'X', 'held']);
  m = at(0); m.final = { by: 'X' }; m.score = { X: 20, O: 30 }; r = any(m, 'O'); assert.deepEqual([r.outcome, r.note], ['win', 'passed']);
});
