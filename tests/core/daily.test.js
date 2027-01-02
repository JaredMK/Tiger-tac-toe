// Daily games' clock (core/timer.js 'd2'; 'd1' for a game begun before 2027): 48 hours a turn from the moment the turn passes, a square opened gives no time
// and holds nothing, an attempt begun with Start lapses on its own (no miss), two misses in a row lose.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const day = 86400000, turn = 2 * day;
function match(types) { const st = E.newMatch(E.makeRng('daily'), { games: types || ['ttt'] }); st.timer = E.newTimer('d2'); return st; }
test('the code: d2 is 48 hours a move; d1, a game begun before, still a day', () => {
  assert.equal(E.timerSpec('d1'), 'd1'); assert.equal(E.timerSpec('d9'), 'off');
  assert.equal(E.timerLabel('d1'), '1 day / move');
  assert.equal(E.timerSpec('d2'), 'd2'); assert.equal(E.timerLabel('d2'), '2 days / move'); assert.equal(E.turnLimit(E.newTimer('d1')), 86400);
  const t = E.newTimer('d2');
  assert.equal(t.kind, 'daily'); assert.equal(E.turnLimit(t), 172800); assert.equal(E.matchClock(t), false); assert.equal(E.isDaily(t), true);
});
test('the deadline: 48 hours from the turn passing, never waiting on a replay; go changes nothing', () => {
  const st = match(), now = 1e12;
  E.armClock(st, [{ kind: 'move', type: 'ttt' }], now);
  assert.equal(st.timer.deadline, now + turn); assert.equal(st.timer.startBy, null);
  assert.equal(E.clockDeadline(st.timer), now + turn);
  assert.equal(E.startClock(st, st.turn, now + 5000), false, 'the deadline stands');
  assert.equal(E.turnBegan(st.timer), now);
});
test('a square opened holds nothing and gives no time; an attempt begun lapses a minute past its own time', () => {
  const st = match(['dash']), now = 1e12;
  E.armClock(st, [], now);
  assert.equal(E.turnOpen(st, 0), false); assert.equal(st.lock, null);
  st.lock = 0;
  assert.equal(E.dailyLapse(st, 0, now), true);
  const secs = Math.max(60, E.turnSecs('dash') || 0);
  assert.equal(E.clockDeadline(st.timer), now + secs * 1000 + 60000, 'the lapse comes before the turn runs out');
  assert.equal(E.turnBegan(st.timer), now, 'the turn still began when it did (the run check)');
  const r = E.timeoutMove(st, E.makeRng('t'));
  assert.equal(r.ok, true); assert.ok(r.closed || r.ended, 'the attempt ended as it stood'); assert.equal(st.timer.streak.X + st.timer.streak.O, 0, 'not a miss');
  st.lock = null; E.dailyLapseDone(st); assert.equal(st.timer.lapse, null);
});
test('two misses in a row lose, as a time per turn does', () => {
  const st = match(), now = 1e12, p = st.turn;
  E.armClock(st, [], now);
  E.timeoutMove(st, E.makeRng('a')); E.armClock(st, [], now + turn);
  E.timeoutMove(st, E.makeRng('b')); E.armClock(st, [], now + 2 * turn);
  const r = E.timeoutMove(st, E.makeRng('c'));
  assert.equal(r.lost, p); assert.equal(st.winReason, 'timeout');
});
test('boardSnap: held squares as X/O, an open square a side is ahead in as x/o, level as .', () => {
  const st = match(['ttt']);
  st.squares[0].owner = 'X'; st.squares[8].owner = 'O';
  const sq = st.squares[4];
  E.applyMove(sq.mini, 'X', 4, E.makeRng('a'));          // X takes the centre of the tic-tac-toe in square 4
  const snap = E.boardSnap(st.squares);
  assert.equal(snap.length, 9);
  assert.equal(snap[0], 'X'); assert.equal(snap[8], 'O');
  assert.match(snap, /^[XOxo.]{9}$/);
  assert.equal(snap[4], 'x', 'X is ahead in the square they took the centre of');
  assert.equal(snap[1], '.', 'a fresh square is level');
});
