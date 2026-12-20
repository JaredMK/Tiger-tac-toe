import test from 'node:test';
import assert from 'node:assert/strict';
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {} };
const E = await import('../../src/core/engine.js');
const V = await import('../../src/games/blox/view.js');
const R = await import('../../src/games/blox/rules.js');
const make = board => { E.setTune('blox', { board }); const m = E.newMini('blox', E.makeRng('size'+board)); E.setTune('blox', null); return m; };
const screen = (m, f) => V.screen({}, null, null, m, true, false, f, null, null, null, null, 'X');
test('Blocks screens and board miniatures honor the square dimensions for old and compact boards', () => {
  for (const n of [6,9]) {
    const m = make(n), h = screen(m);
    assert.equal((h.match(/class="bxc(?: |")/g)||[]).length,n*n);
    assert.equal((h.match(/class="bxbox"/g)||[]).length,9);
    assert.match(h,new RegExp('repeat\\('+n/3+',minmax'));
    assert.ok(h.includes('of '+n*n+' cells filled'));
    assert.equal((V.miniature(m).match(/class="tbxc /g)||[]).length,n*n);
  }
});
test('A compact clear replay rebuilds only the compact board and its own flashed box', () => {
  const m=make(6);m.cells=Array(36).fill(null);
  const move=R.bloxMoves(m)[0];
  assert.equal(R.apply(m,'O',move,E.makeRng('move')).ok,true);
  const h=screen(m,{bx:m.last});
  assert.equal((h.match(/class="bxc(?: |")/g)||[]).length,36);
  assert.ok(h.includes('of 36 cells filled'));
});
