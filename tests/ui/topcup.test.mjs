// Top Cup's screen (games/topcup/view.js), rendered in Node with the browser's names stubbed: the hand's cups and the
// mover's own top cups are the picks, a pick rings every spot it may go to, a move plays from its flash with its
// sounds inside the rules' time, only the top cup of a spot is drawn unless peek is on; the miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub() });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle', 'matchMedia', 'addEventListener', 'removeEventListener', 'ResizeObserver', 'IntersectionObserver', 'MutationObserver', 'performance']) {
  if (k === 'performance' && globalThis.performance) continue;
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const E = createRequire(import.meta.url)('../engine.js');
const { state } = await import('../../src/ui/app.js');
const { renderMini } = await import('../../src/ui/mini.js');
const { GAMES } = await import('../../src/games/index.js');
const { SFX } = await import('../../src/audio/sound.js');
const { RESULT_SOUNDS } = await import('../../src/ui/haptics.js');
const V = await import('../../src/games/topcup/view.js');
const R = await import('../../src/games/topcup/rules.js');
GAMES.topcup.view = V;

E.setTune('topcup', { move: 'on' });                              // (moving cups, off by default, is drawn here too; its off case below)
function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('tc-ui'), { games: ['topcup'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };
const count = (h, re) => (h.match(re) || []).length;
const pick = d => V.actions['tcu-pick']({ dataset: d });

test('topcup view: nothing is a move until a cup is picked; a pick from the hand rings every spot it fits', () => {
  match(); let h = renderMini(state.squares[4]);
  assert.equal(count(h, /data-act="move"/g), 0); assert.equal(count(h, /data-act="tcu-pick" data-s=/g), 3); assert.equal(count(h, /class="tcus/g), 9);
  assert.ok(!/NaN|undefined/.test(h));
  pick({ s: '2' }); h = renderMini(state.squares[4]);
  assert.equal(count(h, /data-act="move"/g), 9); assert.match(h, /data-s="2" aria-pressed="true"/);
  pick({ s: '2' }); assert.equal(count(renderMini(state.squares[4]), /data-act="move"/g), 0, 'the same cup again puts it back');
  state.turn = 'O'; h = renderMini(state.squares[4]); assert.equal(count(h, /data-act="(move|tcu-pick)"/g), 0, 'not on the computer\'s turn');
});
test('topcup view: a small cup may not go over a bigger one; your own top cup on the tray is a pick when it can move', () => {
  match({ cells: ['O3', 'X2', '-', '-', 'O1', '-', '-', '-', '-'], hand: { X: [2, 1, 2], O: [1, 2, 1] } });
  pick({ s: '2' }); let h = renderMini(state.squares[4]); assert.equal(count(h, /data-act="move"/g), 8 - 1, 'not over the big cup or its own size');
  pick({ s: '2' }); h = renderMini(state.squares[4]); assert.equal(count(h, /data-act="tcu-pick" data-f="1"/g), 1); assert.equal(count(h, /data-f="0"/g), 0, 'never the other player\'s cup');
  pick({ f: '1' }); h = renderMini(state.squares[4]); assert.equal(count(h, /data-act="move"/g), 7); assert.match(h, /tcumv up/);
  match({ lift: false, cells: ['X2', '-', '-', '-', '-', '-', '-', '-', '-'] }); assert.equal(count(renderMini(state.squares[4]), /data-f=/g), 0, 'moving off: none');
});
test('topcup view: a move plays from its flash: the cup comes down, the covered cup under it, its sounds inside the move\'s time', () => {
  match({ cells: ['-', '-', '-', '-', 'O1', '-', '-', '-', '-'], hand: { X: [2, 2, 2], O: [1, 2, 2] } });
  const f = go({ s: 3, to: 4 }), h = renderMini(state.squares[4]), s = heard(f);
  assert.match(h, /tcumv drop/); assert.match(h, /Covered!/); assert.equal(count(h, /class="tcuc O"/g) >= 1, true, 'the covered cup is on show while the move plays');
  assert.deepEqual(s.map(x => x[0]), ['tcuCover']); assert.ok(s.every(([n, at]) => SFX[n] && at >= 0 && at <= R.flashMs(f))); assert.ok(RESULT_SOUNDS.has('tcuCover'));
  state.flash = null; state.done = null; state.turn = 'X';
  const g = go({ f: 4, to: 0 }), h2 = renderMini(state.squares[4]);
  assert.match(h2, /tcumv slide" style="--dx:1;--dy:1/); assert.deepEqual(heard(g).map(x => x[0]), ['tcuLift', 'tcuPut']);
  assert.equal(V.moveText(g, 'Xena'), 'Xena moved a cup'); assert.equal(V.moveText(f, 'Xena'), 'Xena covered a cup');
});
test('topcup view: only a spot\'s top cup is drawn; with peek on the covered ones show in its corner', () => {
  match({ cells: ['O1X3', '-', '-', '-', '-', '-', '-', '-', '-'] }); let h = renderMini(state.squares[4]);
  assert.equal(count(h, /<div class="tcus"[^>]*>.*?<\/div>/g) >= 1, true); assert.ok(!/tcuund/.test(h));
  assert.equal(count(h.split('tcugrid')[1].split('tcutray')[0], /class="tcuc O"/g), 0, 'the covered cup is not in the tray\'s markup');
  match({ cells: ['O1X3', '-', '-', '-', '-', '-', '-', '-', '-'], peek: true }); h = renderMini(state.squares[4]); assert.match(h, /tcuund/);
});
test('topcup view: a whole square drawn move by move; the miniature shows the top cups', () => {
  const m = match(), rng = E.makeRng('whole'); let n = 0;
  while (!state.squares[4].owner && n++ < 40) {
    const all = R.tcMoves(m, state.turn); if (!all.length) break;
    const f = go(all[Math.floor(rng() * all.length)]), h = renderMini(state.squares[4]);
    assert.ok(!/NaN|undefined/.test(h), h.slice(0, 200)); assert.ok(heard(f).every(([x]) => SFX[x]));
    const mi = V.miniature(E.publicMini(state.squares[4].mini)); assert.ok(!/NaN|undefined|gobbl/i.test(mi)); assert.ok(!/<text/.test(mi), 'a picture, no type');
    const turn = state.done && state.done.next ? state.done.next : state.turn === 'X' ? 'O' : 'X'; state.flash = null; state.done = null; state.turn = turn;
    if (state.squares[4].mini !== m) break;
  }
  const mi = V.miniature({ sizes: 3, cells: ['X1', 'O3', '-', '-', 'X1O2', '-', '-', '-', '-'] }); assert.equal(count(mi, /class="ttcc X"/g), 1); assert.equal(count(mi, /class="ttcc O"/g), 2);
});
