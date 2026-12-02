// Daily games' clock (core/timer.js 'd1'): a day a turn from the moment the turn passes, a square opened gives no time
// and holds nothing, an attempt begun with Start lapses on its own (no miss), two misses in a row lose.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const day = 86400000;
function match(types) { const st = E.newMatch(E.makeRng('daily'), { games: types || ['ttt'] }); st.timer = E.newTimer('d1'); return st; }
test('the code: d1 is a day a move', () => {
  assert.equal(E.timerSpec('d1'), 'd1'); assert.equal(E.timerSpec('d9'), 'off');
  assert.equal(E.timerLabel('d1'), '1 day / move');
  const t = E.newTimer('d1');
  assert.equal(t.kind, 'daily'); assert.equal(E.turnLimit(t), 86400); assert.equal(E.matchClock(t), false); assert.equal(E.isDaily(t), true);
});
test('the deadline: a day from the turn passing, never waiting on a replay; go changes nothing', () => {
  const st = match(), now = 1e12;
  E.armClock(st, [{ kind: 'move', type: 'ttt' }], now);
  assert.equal(st.timer.deadline, now + day); assert.equal(st.timer.startBy, null);
  assert.equal(E.clockDeadline(st.timer), now + day);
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
  assert.equal(E.clockDeadline(st.timer), now + secs * 1000 + 60000, 'the lapse comes before the day');
  assert.equal(E.turnBegan(st.timer), now, 'the turn still began when it did (the run check)');
  const r = E.timeoutMove(st, E.makeRng('t'));
  assert.equal(r.ok, true); assert.ok(r.closed || r.ended, 'the attempt ended as it stood'); assert.equal(st.timer.streak.X + st.timer.streak.O, 0, 'not a miss');
  st.lock = null; E.dailyLapseDone(st); assert.equal(st.timer.lapse, null);
});
test('two misses in a row lose, as a time per turn does', () => {
  const st = match(), now = 1e12, p = st.turn;
  E.armClock(st, [], now);
  E.timeoutMove(st, E.makeRng('a')); E.armClock(st, [], now + day);
  E.timeoutMove(st, E.makeRng('b')); E.armClock(st, [], now + 2 * day);
  const r = E.timeoutMove(st, E.makeRng('c'));
  assert.equal(r.lost, p); assert.equal(st.winReason, 'timeout');
});
