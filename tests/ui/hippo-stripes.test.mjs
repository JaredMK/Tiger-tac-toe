// Hippo Gobble's tallies while a round plays (games/hippo/view.js): what is on the record solid, what the round has won so
// far striped beyond it. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { hippoStripe, screen } = await import('../../src/games/hippo/view.js');
const { hippoAi, hippoHand } = await import('../../src/games/hippo/rules.js');
const { state } = await import('../../src/ui/app.js');

test('hippo: the striped stretch: from the banked fill to the count now; none once banked pieces have gone back', () => {
  assert.equal(hippoStripe(0, 3, 12), '--pl:0.0%;--pw:25.0%'); assert.equal(hippoStripe(6, 9, 12), '--pl:50.0%;--pw:25.0%');
  assert.equal(hippoStripe(6, 6, 12), '--pl:50.0%;--pw:0.0%'); assert.equal(hippoStripe(6, 3, 12), '--pl:25.0%;--pw:0.0%');
});
test('hippo: someone else\'s round opens on both counts as they were before it, ready for the stripes; at rest a tally has none', () => {
  E.setTune('hippo', { gift: 'on' }); const mini = E.newMini('hippo', E.makeRng('hs')); E.setTune('hippo', null);
  mini.ate = { X: 3, O: 4 }; const sq = { mini, owner: null }; state.squares = Array.from({ length: 9 }, () => ({ mini: null })); state.squares[0] = sq; state.zoom = 0; state.turn = 'O';
  const rest = screen(sq, null, false, mini, false, true, null, false, null, null, null, 'X'); assert.ok(!rest.includes('wpend')); assert.match(rest, /<b>3<\/b>/);
  const r = hippoAi(mini, 'X', E.makeRng('hs2'), hippoHand(mini, 'easy')); E.applyMove(mini, 'X', r.move, E.makeRng('a')); assert.notEqual(mini.ate.X, 3);
  const f = { square: 0, hg: JSON.parse(JSON.stringify(mini.last)) }, html = screen(sq, f, false, mini, false, true, f, true, null, null, null, 'O');
  assert.equal(html.split('wpend').length - 1, 2); assert.match(html, /<b>3<\/b>[\s\S]*<b>4<\/b>/);
});
test('hippo: the tallies and the result line count to the food to win, not to all of it', () => {
  E.setTune('hippo', { balls: 50, goal: 35 }); const mini = E.newMini('hippo', E.makeRng('hg')); E.setTune('hippo', null);
  mini.ate = { X: 7, O: 0 }; const sq = { mini, owner: null }; state.squares[0] = sq; state.zoom = 0; state.turn = 'X';
  assert.match(screen(sq, null, false, mini, false, true, null, false, null, null, null, 'X'), /7 of 35/);
});
