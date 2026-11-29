// Mole Bonk's screen (src/games/moles/view.js): both tallies, the lawn's canvas, the result's line in its own room and
// Go; someone else's round shows from the flash (its result, never a stream), both tallies counting on when it gave
// the other player points; the miniature a picture with each player's bar. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const R = require('../../src/games/moles/rules.js');
const V = await import('../../src/games/moles/view.js');
const { state } = await import('../../src/ui/app.js');
state.setup = Object.assign({}, state.setup, { names: { X: 'Xena', O: 'Olaf' } });
const square = () => E.newMini('moles', E.makeRng('mv'));
const still = (mini, turn) => V.screen({ owner: null, mini }, null, null, mini, false, false, null, null, false, () => -1, false, turn || 'X', '');
const count = (html, re) => (html.match(re) || []).length;

test('a fresh square: both tallies to the target, the lawn, the line\'s room and Go for the player on the move', () => {
  Object.assign(state, { screen: 'mini', zoom: 0, online: null, cpu: null, sc: null, turn: 'X', flash: null, done: null, winner: null });
  const m = square(); state.squares = [{ owner: null, mini: m }];
  const html = still(m);
  assert.match(html, /^<div class="g-ml pc-X"><div class="ctals two">/); assert.equal(count(html, /<small>\/10<\/small>/g), 2);
  assert.match(html, /<div class="mlfield"><canvas class="mlcv" aria-label="[^"]+"><\/canvas><\/div>/);
  assert.match(html, /<p class="mlline"><\/p>/, 'the line reserved, empty'); assert.match(html, /<button class="big X mlbtn" data-act="ml-go">Go<\/button>/);
  assert.match(still(m, 'O'), /<button class="big O mlbtn" data-act="ml-go">Go<\/button>/);
});
test('someone else\'s round: its result from the flash; the line says what was bonked, for whom, and a bomb; both tallies count on when it gave points', () => {
  state.cpu = 'O';                                                  // (O is the computer: its round is not this phone's own)
  const m = square(), items = R.moleRound(m, 'O'), b = items.findIndex(it => it.k === 2);
  const hit = items.map((it, i) => [i, 20]).filter(([i]) => i <= b);
  E.applyMove(m, 'O', { hit }, E.makeRng('x'));
  const flash = { kind: 'move', by: 'O', square: 0, type: 'moles' }; R.moveFlash(null, 'O', null, 0, m, flash);
  const l = flash.ml, end = R.moleShowMs(l);
  assert.equal(l.bomb, true); assert.ok(l.own + l.gave > 0);
  const html = V.screen({ owner: null, mini: m }, flash, null, m, false, true, flash, null, false, () => -1, false, 'O', '');
  assert.match(html, new RegExp(`class="mlline ${l.own ? 'ok' : 'no'} appear" style="--t:${end}ms" role="status">${l.own ? `${l.own} bonked!` : 'None bonked'}${l.gave ? ` · <b class="X">X</b> \\+${l.gave}` : ''} · Boom!</p>`));
  assert.equal(count(html, /class="cnt" data-from="0" data-delay="\d+"/g), (l.own ? 1 : 0) + (l.gave ? 1 : 0), 'each tally that moved counts on from where it was');
  assert.match(html, /data-act="ml-go" disabled/);
  assert.equal(V.moveText(flash, 'Olaf'), `Olaf bonked ${l.own}${l.gave ? ` and ${l.gave} of the other player's` : ''}, then a bomb`);
  const got = []; V.sounds(flash, (n, at) => got.push([n, at]));
  assert.equal(got.length, l.seq.length + 1); assert.deepEqual(got[got.length - 1], [l.own ? 'ding' : 'thud', end]);
  assert.deepEqual(got[got.length - 2], ['fsBoom', R.MOLE.pre + (l.seq.length - 1) * R.MOLE.show], 'the bomb last, as it ended the round');
  assert.equal(got.filter(([n]) => n === 'mlBonk').length, l.own); assert.equal(got.filter(([n]) => n === 'mlOops').length, l.gave);
});
test('the miniature: a picture (a mole under a mallet) over each player\'s bar; public information only; no interface class', () => {
  const m = square(); m.score = { X: 4, O: 7 };
  const html = V.miniature(m, false);
  assert.match(html, /^<div class="tart tmlw col" aria-label="Mole Bonk: X 4, O 7 of 10 points">/); assert.match(html, /<svg class="tml" viewBox="0 0 60 44"/);
  assert.match(html, /class="tr nbar X"><b class="X">X<\/b><i class="nb" style="--w:40\.0%"/); assert.match(html, /class="tr nbar O"><b class="O">O<\/b><i class="nb" style="--w:70\.0%"/);
  assert.equal(V.miniature(E.publicMini(m), false), html);
  assert.ok(!/\.back|class="sq|class="btn|class="seg"|class="chip"/.test(html));
});
