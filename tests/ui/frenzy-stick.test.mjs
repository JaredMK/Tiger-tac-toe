// Fish Frenzy's joystick (December 2026, Jared's ask: a finger on the sea hid it), rendered in Node with the browser's
// names stubbed: the pad under the sea with Go in its knob before the round and the stick during it; the stick, pure:
// its dead zone and throw, and the place it steers for just ahead of the fish, so a full push swims at full speed, a
// part push slower, and the round's inputs stay places in the sea (the server's check unchanged).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } };
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { state } = await import('../../src/ui/app.js');
const V = await import('../../src/games/frenzy/view.js');
const R = await import('../../src/games/frenzy/rules.js');

const fresh = seed => { const st = E.newMatch(E.makeRng(seed), { games: ['frenzy'] }); Object.assign(state, st, { screen: 'mini', zoom: 4, online: null, cpu: null, flash: null }); st.turn = state.turn = 'X'; return st; };
const draw = o => V.screen(state.squares[4], null, null, state.squares[4].mini, !!o.view, !!o.locked, null, null, null, null, false, o.turn || 'X', null);

test('frenzy stick: the pad under the sea, Go in its knob', () => {
  fresh(3);
  const h = draw({});
  assert.match(h, /class="ffpad X"/);
  assert.match(h, /<button class="ffknob X" data-act="ff-go">Go<\/button>/);
  assert.doesNotMatch(h, /ffbtn/);
  assert.match(draw({ locked: true }), /ffpad X off[^]*data-act="ff-go" disabled/, 'not this phone\'s go: greyed, Go disabled');
  assert.doesNotMatch(draw({ view: true }), /ffpad/, 'a review: no pad');
});

test('frenzy stick: dead zone, throw, direction', () => {
  assert.deepEqual(V.stickOf(2, 2, 70), { x: 0, y: 0, f: 0 });
  const s = V.stickOf(140, 0, 70);
  assert.equal(s.x, 1); assert.equal(s.y, 0); assert.equal(s.f, 1);
  const h = V.stickOf(0, -35, 70);
  assert.equal(h.y, -1); assert.ok(h.f > 0.3 && h.f < 0.5, 'half a push: under half speed');
});

test('frenzy stick: a full push swims at full speed, a part push slower, and it stays in the sea', () => {
  fresh(5);
  const mini = state.squares[4].mini;
  const run = (s, steps) => {
    const sim = R.frenzyStart(mini, 'X'); sim.list = []; const x0 = sim.x;
    for (let n = 0; n < steps; n++) R.frenzyStep(sim, n % R.FF.every === 0 ? V.stickCell(sim, s) : null);
    return { dx: (sim.x - x0) / R.FF.Q, sim };
  };
  const full = run({ x: 1, y: 0, f: 1 }, 20), part = run({ x: 1, y: 0, f: 0.4 }, 20);
  assert.ok(full.dx >= 19.5, `full push: about a unit a step (${full.dx})`);
  assert.ok(part.dx > 4 && part.dx < full.dx * 0.7, `part push slower (${part.dx})`);
  const edge = run({ x: 1, y: 0, f: 1 }, 200).sim;
  assert.ok(edge.x <= R.FF.W * R.FF.Q, 'never past the sea');
  assert.equal(R.frenzyCheck(mini, 'X', { log: '', steps: 1, end: 'stop', n: 0 }).why, null, 'the check is as before');
});
