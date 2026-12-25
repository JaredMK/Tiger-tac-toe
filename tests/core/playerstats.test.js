// The stats page's numbers (src/core/playerstats.js): the order facts of a match, a match added, the streaks, the views.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const play = (i, k, f, end, w, e) => ({ i, k, f, end, w, e });
test('order facts: the square opened first, the first square won, the deficit, who reached match point first', () => {
  const plays = [play(4, 0, 'X', 'won', 'O', 9000), play(0, 1, 'O', 'won', 'O', 3000), play(2, 2, 'X', 'won', 'X', 12000), play(8, 3, 'O', 'draw', null, 13000), play(6, 4, 'X', 'won', 'X', 15000), play(1, 5, 'O', 'won', 'X', 16000)];
  assert.deepEqual(E.orderFacts(plays, 'O', 'X'), { o: 4, fw: 2, d: 2, m: -1 }, 'X opened the centre; O won 0 then 4 (X two down) before X\'s first, at 2');
  assert.deepEqual(E.orderFacts(plays, 'O', 'O'), { o: 0, fw: 0, d: 1, m: 1 });
  assert.equal(E.orderFacts([{ t: 'ttt', end: 'won', w: 'X' }], null, 'X'), null, 'plays with no squares (from before): none');
});
test('a match added: the heat map, the openers, comebacks, match points and streaks; bad order facts dropped', () => {
  const own = ['X', 'X', 'X', null, 'O', null, null, null, 'O'];
  let s = E.addEntry(null, { at: 1, res: 'win', side: 'X', own, pf: { o: 4, fw: 0, d: 2, m: -1 } });
  assert.equal(s.n, 1); assert.deepEqual(s.h[0], { w: 1, l: 0 }); assert.deepEqual(s.h[4], { w: 0, l: 1 }); assert.deepEqual(s.h[3], { w: 0, l: 0 });
  assert.equal(s.o[4], 1); assert.equal(s.f[0], 1); assert.equal(s.cb, 1); assert.equal(s.cbn, 1); assert.deepEqual(s.mp, { n: 0, w: 0 });
  s = E.addEntry(s, { at: 2, res: 'win', side: 'O', own, pf: { o: 1, fw: 4, d: 0, m: 1 } });
  assert.deepEqual(s.mp, { n: 1, w: 1 }); assert.equal(s.sc, 2); assert.equal(s.sb, 2);
  s = E.addEntry(s, { at: 3, res: 'loss', side: 'X', own, pf: { o: 99, fw: 0, d: 0, m: 0 } });
  assert.equal(s.n, 3); assert.equal(s.po, 2, 'order facts out of range: not counted'); assert.equal(s.sc, 0); assert.equal(s.sb, 2);
  const db = JSON.parse(JSON.stringify(s)); db.o = { 4: 1, 1: 1 };   // (as the database gives an array with holes back)
  assert.deepEqual(E.readStats(db).o, [0, 1, 0, 0, 1, 0, 0, 0, 0]);
});
test('the mini-game opened first: counted by game, of the matches that say which; older order facts without it still count', async () => {
  const P = await import('../../src/core/playerstats.js');
  const plays = [{ ...play(4, 1, 'O', 'won', 'O', 9), t: 'c4' }, { ...play(0, 2, 'X', 'won', 'X', 12), t: 'hot-potato' }, { ...play(1, 3, 'X', 'won', 'X', 15), t: 'ttt' }];
  assert.equal(E.orderFacts(plays, null, 'X').g, 'hot-potato', 'the first square X opened, not the match\'s first');
  assert.equal(E.orderFacts(plays, null, 'O').g, 'c4');
  const pf = g => Object.assign({ o: 0, fw: -1, d: 0, m: 0 }, g ? { g } : {});
  assert.deepEqual(E.cleanPf(pf('ttt')), pf('ttt'));
  assert.deepEqual(E.cleanPf(pf('a/b')), pf(), 'not a mini-game\'s id: left out, the rest kept');
  let s = null;
  for (const g of ['ttt', 'c4', 'c4', null, 'hot-potato']) s = E.addEntry(s, { at: 1, res: 'loss', side: 'X', own: [], pf: pf(g) });
  assert.equal(s.po, 5); assert.equal(s.ogn, 4);
  assert.deepEqual(P.statsView(JSON.parse(JSON.stringify(s))).picks, [{ t: 'c4', n: 2, of: 4 }, { t: 'hot-potato', n: 1, of: 4 }, { t: 'ttt', n: 1, of: 4 }]);
  assert.deepEqual(P.statsView({ v: 4, n: 3, po: 3 }).picks, [], 'stats from before it: none');
});
test('from game history: the same numbers in date order, whatever order the entries come in', () => {
  const h = (date, result, side, owners) => ({ date, result, side, final: JSON.stringify({ squares: owners.map(o => ({ owner: o, mini: { type: 'ttt' } })) }) });
  const own = ['X', 'X', 'X', 'O', null, null, null, null, null];
  const list = [h(3, 'win', 'X', own), h(1, 'loss', 'O', own), h(2, 'win', 'X', own)].map(x => E.entryOf(x));
  const s = E.statsFrom(list);
  assert.equal(s.n, 3); assert.equal(s.sb, 2); assert.equal(s.sc, 2); assert.equal(s.po, 0);
  assert.deepEqual(s.h[0], { w: 2, l: 1 }); assert.deepEqual(s.h[3], { w: 1, l: 2 });
});
test('the views: most played, most won, the nemesis, best and worst (3 squares at least), the square most opened', async () => {
  const P = await import('../../src/core/playerstats.js');
  const m = P.miniPicks([{ t: 'a', name: 'A', won: 8, lost: 2 }, { t: 'b', name: 'B', won: 1, lost: 1 }, { t: 'c', name: 'C', won: 1, lost: 4 }]);
  assert.equal(m.most.t, 'a'); assert.equal(m.won.t, 'a'); assert.equal(m.nemesis.t, 'c'); assert.equal(P.miniPicks([{ t: 'a', name: 'A', won: 1, lost: 0 }]).nemesis, null, 'nothing lost: no nemesis'); assert.equal(m.best.t, 'a'); assert.equal(m.worst.t, 'c', 'B has only 2 squares: not rated');
  const v = P.statsView(E.addEntry(null, { at: 1, res: 'win', side: 'X', own: [], pf: { o: 4, fw: 4, d: 0, m: 0 } }));
  assert.deepEqual(v.open, { i: 4, n: 1, pct: 100 }); assert.equal(v.heat[0].pct, null);
});
test('a comeback is a win after the other side reached match point first, never just after being two squares down', () => {
  const own = new Array(9).fill(null);
  let s = E.addEntry(null, { at: 1, res: 'win', side: 'X', own, pf: { o: 0, fw: 2, d: 2, m: 0 } });
  assert.equal(s.cb, 0); assert.equal(s.cbn, 0);
  s = E.addEntry(s, { at: 2, res: 'win', side: 'X', own, pf: { o: 0, fw: 2, d: 0, m: -1 } });
  assert.equal(s.cb, 1); assert.equal(s.cbn, 1);
});
test('a shutout is a win where the other side held no square on the final board', async () => {
  const N = null;
  let s = E.addEntry(null, { at: 1, res: 'win', side: 'X', own: ['X', 'X', 'X', N, N, N, N, N, N] });
  assert.equal(s.so, 1);
  s = E.addEntry(s, { at: 2, res: 'win', side: 'O', own: ['O', 'O', 'O', 'X', N, N, N, N, N] });
  assert.equal(s.so, 1, 'the other side held a square: no shutout');
  s = E.addEntry(s, { at: 3, res: 'win', side: 'O', own: new Array(9).fill(N) });
  assert.equal(s.so, 1, 'a resignation before any square: no shutout');
  s = E.addEntry(s, { at: 4, res: 'loss', side: 'X', own: ['O', 'O', 'O', N, N, N, N, N, N] });
  assert.equal(s.so, 1, 'a loss is never one');
  s = E.addEntry(s, { at: 5, res: 'win', side: 'O', own: ['O', N, N, 'O', N, N, 'O', N, N] });
  assert.equal(s.so, 2);
  assert.equal(E.readStats(JSON.parse(JSON.stringify(s))).so, 2);
  assert.equal(E.readStats({ n: 4 }).so, 0, 'stats from before shutouts read 0');
  assert.equal((await import('../../src/core/playerstats.js')).statsView(s).so, 2);
});

test('winning lines: the line each win was made on, counted and ranked with its share (December 2026)', async () => {
  const P = await import('../../src/core/playerstats.js');
  const b = s => s.split('').map(c => (c === '.' ? null : c));
  assert.equal(P.winLineOf(b('XXX.O.O..'), 'X'), 0, 'the top row');
  assert.equal(P.winLineOf(b('O.X.O.X.O'), 'O'), 6, 'the diagonal from top left');
  assert.equal(P.winLineOf(b('X.O.XO..O'), 'O', [2, 5, 8]), 5, "the record's own winLine");
  assert.equal(P.winLineOf(b('XX.O.....'), 'X'), -1, 'no line (a resignation)');
  const e = (res, own, side = 'X') => ({ at: 1, res, side, own: b(own) });
  let s = P.blankStats();
  for (const x of [e('win', 'XXX......'), e('win', 'XXX......'), e('win', 'X..X..X..'), e('win', 'XX.......'), e('loss', 'OOO......'), e('win', '..O.O.O..', 'O')]) s = P.addEntry(s, x);
  const v = P.statsView(s);
  assert.equal(v.lw, 4, 'four wins by a line (a resignation and a loss are not)');
  assert.deepEqual(v.lines.map(l => [P.LINE_NAMES[l.k], l.n, l.pct]), [['Top row', 2, 50], ['Left column', 1, 25], ['Diagonal ↙', 1, 25]]);
  // from history: the line read off the final board
  const h = { date: 2, result: 'win', side: 'O', final: JSON.stringify({ squares: b('..O..O..O').map(o => ({ owner: o })), winLine: [2, 5, 8] }) };
  assert.equal(P.entryOf(h).ln, 5);
  assert.equal(P.statsView(P.statsFrom([P.entryOf(h)])).lines[0].k, 5);
  // stored and read back as an object (the database drops zeros)
  assert.equal(P.readStats({ n: 1, ln: { 5: 3 }, lw: 3 }).ln[5], 3);
});
