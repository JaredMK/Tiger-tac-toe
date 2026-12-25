// History Line on the page (src/games/timeline/view.js): the cards, the slots, the draft (nothing sent before Place), a
// placement played right and wrong from its flash, and the square's looks when it is not this phone's turn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['localStorage', 'document', 'window', 'AudioContext', 'sessionStorage', 'addEventListener', 'matchMedia']) globalThis[k] = stub();
globalThis.requestAnimationFrame = () => 0;
const E = createRequire(import.meta.url)('../engine.js');
const { state } = await import('../../src/ui/app.js');
const V = await import('../../src/games/timeline/view.js');
const { GAMES } = await import('../../src/games/index.js'); GAMES.timeline.view = V;
const { renderMini } = await import('../../src/ui/mini.js');
const el = d => ({ dataset: d }), count = (s, re) => (s.match(re) || []).length;
const { EVENTS, yearText } = await import('../../src/games/timeline/events.js');

function open() {
  Object.assign(state, E.newMatch(E.makeRng('history-view'), { games: ['timeline'], vs: 'cpu' }), { screen: 'mini', zoom: 0, flash: null, done: null, spot: null, online: null, sc: null, cpu: 'O', turn: 'X' });
  return state.squares[0].mini;
}

test('a draft: a card, then a slot, then Place; no year is given away and nothing is sent before Place', () => {
  const m = open(), id = m.hand.X[1];
  let s = renderMini(state.squares[0]);
  assert.equal(count(s, /<button class="hycard X/g), 5, 'the hand is five cards to press');
  assert.equal(count(s, /data-act="hy-gap"/g), 0, 'no slot to press before a card is picked');
  assert.match(s, /<button class="big X hybtn"[^>]*disabled/);
  V.actions['hy-card'](el({ c: String(id) })); s = renderMini(state.squares[0]);
  assert.match(s, new RegExp(`hycard X sel" data-act="hy-card" data-c="${id}" aria-pressed="true"`));
  assert.equal(count(s, /data-act="hy-gap"/g), m.line.length + 1, 'a slot between every two and at either end');
  V.actions['hy-gap'](el({ g: '1' })); s = renderMini(state.squares[0]);
  assert.match(s, /hygap live on"[^>]*data-g="1"[^>]*><span class="hyrow set X"><b class="hyy">\?<\/b>/, 'the card stands in its slot with a "?"');
  assert.doesNotMatch(s, /<button class="big X hybtn"[^>]*disabled/);
  assert.equal(m.moves, 0); assert.equal(m.hand.X.length, 5);
  V.actions['hy-card'](el({ c: String(m.hand.X[0]) })); s = renderMini(state.squares[0]);
  assert.match(s, /hygap live on"[^>]*data-g="1"/, 'another card takes the same slot');
  V.actions['hy-gap'](el({ g: '1' })); s = renderMini(state.squares[0]);
  assert.equal(count(s, /hygap live on/g), 0, 'the slot again takes it back');
});

test('a placement plays from its flash: right, its year turns up in the line; wrong, where it was tried and in its own place', () => {
  const m = open();
  for (const right of [true, false]) {
    const base = structuredClone(m), c = base.hand.X[0], y = i => (Array.isArray(EVENTS[i]) ? EVENTS[i][0] : EVENTS[i].y);
    const at = (y(c) > y(base.line[0])) === right ? 1 : 0;
    state.squares[0].mini = base; state.flash = null; state.done = null; state.turn = 'X'; state.lock = null;
    const r = E.playMove(state, 0, { c, at }, E.makeRng('p' + right));
    assert.ok(r.ok, r.reason);
    assert.equal(!!state.squares[0].mini.last.ok, right);
    const s = renderMini(state.squares[0]);
    assert.match(s, new RegExp(right ? 'Right: ' : 'Wrong: '));
    assert.ok(s.includes(`<i class="hyv">${yearText(y(c))}</i>`), 'its year turns up');
    assert.equal(count(s, /hyrow hytry/g), right ? 0 : 1);
    assert.equal(count(s, new RegExp(`hyrow new ${right ? 'ok' : 'no'} X"`, 'g')), 1);
    assert.equal(count(s, /data-act="hy-(card|gap)"/g), 0, 'nothing to press while it plays');
  }
});
