import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const E = await import('../../src/core/engine.js');
const { state } = await import('../../src/ui/app.js');
const R = await import('../../src/games/redlight/rules.js');
const V = await import('../../src/games/redlight/view.js');
const mini = E.newMini('redlight', E.makeRng('red-test'));
const c = R.redCfg(mini);
const tl = { wake: 3000, open: 3300, fakes: [{ kind: 'peek', at: 700, duration: 400 }, { kind: 'snort', at: 2900, duration: 420 }] };

test('the same walk powers live and replay, with a harmless half-peek, real warning and two positions', () => {
  const l = R.redResult(mini, 'X', [0, 400, 1400, 3200], tl);
  const frame = t => V.redFrame(c, { X: l.to, O: c.length / 2 }, 'X', l, t);
  assert.equal(frame(120).walking, true);
  assert.equal(frame(900).walking, false);
  assert.equal(frame(900).fake, 'eye');
  assert.equal(frame(900).wake, 0);
  assert.equal(frame(900).X, frame(1300).X);
  assert.equal(frame(1600).walking, true);
  assert.ok(frame(2900).tension > 0);
  assert.equal(frame(3150).fake, null);
  assert.equal(frame(3150).wake, .5);
  assert.equal(frame(3300).wake, 1);
  assert.equal(frame(3300).caught, false);
  assert.equal(frame(3300).X, l.to / c.length);
  assert.equal(frame(3300).O, .5);
});

test('caught runners slide back to the penalty position while their opponent stays still', () => {
  const l = R.redResult(mini, 'O', [0], tl);
  const frame = t => V.redFrame(c, { X: c.length / 4, O: l.to }, 'O', l, t);
  assert.equal(frame(3200).caught, false);
  assert.equal(frame(3300).caught, true);
  assert.ok(frame(3600).O < frame(3300).O);
  assert.equal(frame(3900).O, l.to / c.length);
  assert.equal(frame(3900).X, .25);
});

test('finish before wake plays no wake cue and own sounds never repeat', () => {
  const l = R.redResult({ ...mini, pos: { X: c.length - 1, O: 0 } }, 'X', [0], tl);
  const sounds = [], f = { by: 'X', redlight: l };
  state.cpu = 'O';
  V.sounds(f, n => sounds.push(n));
  assert.deepEqual(sounds, []);
  state.cpu = 'X';
  V.sounds(f, n => sounds.push(n));
  assert.equal(sounds.includes('rlWake'), false);
  assert.equal(sounds.filter(n => n === 'rlSafe').length, 1);
  state.cpu = null;
});

test('the track, both players and a hold button are replaced by a claim only when an answer was skipped', () => {
  const html = m => V.screen({ mini: m }, null, null, m, false, false, null, null, null, null, false, 'X');
  const h = html(mini);
  assert.match(h, /class="rl-scene"/);
  for (const p of ['X', 'O']) assert.ok(h.includes(`data-rl="${p}"`));
  assert.match(h, /Hold to walk/);
  assert.match(html({ ...mini, final: { by: 'X' } }), /Take it/);
  assert.match(html({ ...mini, final: { by: 'O' } }), /Last chance/);
  assert.match(V.miniature({ ...mini, pos: { X: c.length / 2, O: c.length / 4 } }), /X 50%, O 25%/);
});
