import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const E = await import('../../src/core/engine.js');
const R = await import('../../src/games/minusone/rules.js');
const V = await import('../../src/games/minusone/view.js');
const play = (m, p, move) => assert.ok(R.apply(m, p, move).ok);
const draw = (m, turn, f = null) => V.screen({ mini: m }, f, null, m, false, !!f, f, null, null, null, null, turn);
const game = () => { const m = E.newMini('minusone', E.makeRng('test')); delete m.mode; return m; };
const reveal = m => {
  play(m, 'X', { hands: ['r', 's'] });
  play(m, 'O', { hands: ['s', 'r'] });
};

test('the waiting state, tile and playback never show an unrevealed choice', () => {
  const m = game(), n = game();
  play(m, 'X', { hands: ['r', 'p'] });
  play(n, 'X', { hands: ['s', 's'] });
  assert.match(draw(m, 'X'), /Waiting for opponent/);
  assert.doesNotMatch(draw(m, 'X'), /data-act="move"/);
  assert.equal(draw(m, 'O'), draw(n, 'O'));
  assert.equal(V.miniature(m), V.miniature(n));
  assert.deepEqual(V.replay.synth(), []);
});

test('both revealed pairs are visible but neither keep can be inferred before showdown', () => {
  const m = game(), n = game();
  reveal(m); reveal(n);
  const html = draw(m, 'X');
  for (const label of ['X Left Rock', 'X Right Scissors', 'O Left Scissors', 'O Right Rock', 'Keep one', 'mo-replay']) assert.ok(html.includes(label), label);
  play(m, 'X', { keep: 0 }); play(n, 'X', { keep: 1 });
  assert.equal(draw(m, 'O'), draw(n, 'O'));
  assert.equal(V.miniature(m), V.miniature(n));
  assert.match(draw(m, 'X'), /Waiting for opponent/);
  play(m, 'O', { keep: 0 });
  const f = { minusone: m.last };
  assert.match(draw(m, 'O', f), /X \+1/);
  assert.match(draw(m, 'X'), /mo-replay/);
  const cues = [];
  V.sounds(f, (sound, at) => cues.push([sound, at]));
  assert.deepEqual(cues, [['moWhoosh', m.last.t.pull], ['moHit', m.last.t.hit]]);
  assert.ok(m.last.t.pull < m.last.t.hit);
  play(n, 'O', { keep: 0 });
  assert.match(V.moveText({ minusone: n.last }, 'O'), /Tie!/);
});

test('Minus Two draws all six signs and offers three keep choices', () => {
  E.setTune('minusone', { hands: 3 });
  try {
    const m = game();
    for (const p of ['X', 'O']) play(m, p, { hands: ['p', 'r', 's'] });
    const html = draw(m, 'X');
    assert.match(html, /X Middle Rock/);
    assert.equal((html.match(/data-act="move"/g) || []).length, 3);
  } finally { E.setTune('minusone', {}); }
});

test('computer match identifies the house and never awards a loss to the other human', () => {
  const rng = E.makeRng('visible-house'), m = E.newMini('minusone', rng);
  R.apply(m, 'X', { hands: ['r','s'] }, rng);
  assert.match(draw(m, 'X'), /Computer Left/);
  assert.match(draw(m, 'X'), /Keep one/);
  assert.match(draw(m, 'X'), /--sleeve:var\(--muted\)/);
  assert.equal(V.moveText({ minusone: { kind: 'showdown', winner: 'computer', points: 0 } }, 'X'), 'Computer wins this round');
});
