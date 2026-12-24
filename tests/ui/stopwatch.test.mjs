// Stop Watch's stop (games/stopwatch/view.js): the time is on show from the very moment the watch stops, however far
// its face had dissolved, the watch's own button is in at that moment and springs back, and the verdict comes a beat
// later. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
await import('../../src/ui/app.js');
const { stwPress, STWV, face } = await import('../../src/games/stopwatch/view.js');
const { STW } = await import('../../src/games/stopwatch/rules.js');
const c = { fade: 2000, b: [1, 3, 10], p: [7, 3, 1], perfect: true }, run = 4890;

test('the time is on show the moment the watch stops, the verdict a beat later', () => {
  const before = face(c, 5, run, run - 1), at = face(c, 5, run, run), after = face(c, 5, run, run + STW.beat);
  assert.deepEqual([before.hide, before.stop], [true, false]);
  assert.deepEqual([at.hide, at.stop, at.reveal, at.read], [false, true, false, run]);
  assert.deepEqual([after.reveal, after.read], [true, run]);
  assert.equal(face(c, 5, 900, 2500).hide, false, 'stopped before the fade: it never dissolves');
});

test("the watch's button goes in at Start and at the stop, and springs back", () => {
  const press = t => face(c, 5, run, t).press;
  assert.equal(press(0), 1); assert.equal(press(1000), 0); assert.equal(press(run), 1); assert.equal(press(run + STWV.down + STWV.up), 0);
  let last = 1; for (let t = 0; t <= 400; t += 4) { const v = stwPress(t); assert.ok(v <= last && v >= 0); last = v; }
});
