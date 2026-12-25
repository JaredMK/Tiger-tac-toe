// Long Shot's view (games/longshot/view.js), rendered in Node with the browser's names stubbed: the screen's reserved
// rows and controls (a draft: nothing is a move but Fire), the meters counting on from the move, the result words, the
// sounds in the flight's order, the miniature, and a replay that presses nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const R = await import('../../src/games/longshot/rules.js');
const V = await import('../../src/games/longshot/view.js');
const { state } = await import('../../src/ui/app.js');

const fresh = () => { const st = E.newMatch(E.makeRng('ls-ui'), { games: ['longshot'] }); Object.assign(state, st, { screen: 'mini', zoom: 4, online: null, cpu: null, sc: null, flash: null, done: null }); state.turn = 'X'; return state.squares[4].mini; };
const draw = (mini, o = {}) => V.screen(state.squares[4], null, o.d || null, mini, !!o.view, !!o.locked, o.a || null, null, null, null, null, o.turn || 'X', null);

test('longshot: the screen: two tallies in meters, the course, the reserved line, the steppers and Fire; every control a longshot- act, none a move', () => {
  const mini = fresh(), html = draw(mini);
  assert.ok(/class="g-lgs pc-X"/.test(html)); assert.equal((html.match(/class="ctal /g) || []).length, 2); assert.ok(html.includes('aria-label="0 of 800 meters"'));
  assert.ok(html.includes('<div class="lgsfield live"><canvas class="lgscv"')); assert.ok(html.includes('<p class="lgsline"></p>'), 'the line keeps its room, empty');
  assert.deepEqual([...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]), ['longshot-am', 'longshot-ap', 'longshot-pm', 'longshot-pp', 'longshot-fire']);
  assert.ok(!/data-m=/.test(html) && !/data-act="move"/.test(html), 'a draft: no control is a move'); assert.ok(!/disabled/.test(html));
  assert.ok(/<b>45°<\/b>/.test(html) && /<b>85<\/b>/.test(html) && html.includes('>Fire!</button>'), 'the first aim');
  for (const k of Object.keys(V.actions)) assert.ok(k.startsWith('longshot-'), k);
  const seen = draw(mini, { view: true }); assert.ok(!/data-act/.test(seen) && !seen.includes('lgsfield live'), 'a square looked at: no controls');
  const theirs = draw(mini, { locked: true, turn: 'O' }); assert.equal((theirs.match(/disabled/g) || []).length, 5, 'not this phone\'s turn: every control off');
  assert.ok(!/undefined|NaN|\[object/.test(html + seen + theirs));
});

test('longshot: a move\'s flash: the meters count on once the gnome has stopped and the words land with it; the sounds follow the flight; nothing pressed in a replay', () => {
  const mini = fresh();
  assert.ok(E.playMove(state, 4, { a: 45, p: 100 }, E.makeRng('s')).ok);
  const f = state.flash, l = f.ls, T = R.lsTimes(l), m2 = state.squares[4].mini, html = draw(m2, { a: f, locked: true, turn: 'O' });
  const to = Math.floor(l.to);
  assert.ok(html.includes(`data-from="0" data-delay="${Math.round(T.land)}">${to}</b>`), 'X\'s meters count on as it lands');
  assert.ok(new RegExp(`class="lgsline (ok|near|no) appear" style="--t:${Math.round(T.land)}ms"`).test(html));
  assert.ok(html.includes(`+${Math.round(l.to - l.from)} m`));
  const got = []; V.sounds(f, (n, t) => got.push([n, Math.round(t)]), false, m2, null);
  assert.deepEqual(got.slice(0, 2), [['lsFuse', 0], ['lsFire', Math.round(T.fire)]]);
  for (let i = 1; i < got.length; i++) assert.ok(got[i][1] >= got[i - 1][1], 'in the flight\'s order');
  assert.ok(got[got.length - 1][1] <= T.land + 1 && ['lsStop', 'lsSpike'].includes(got[got.length - 1][0]), 'the last sound is how it ended');
  const fl = V.lsReplay(R.lsCfg(m2), l); assert.equal(fl.n, l.n); assert.equal(fl.path.length, 2 * (l.n + 2));
  assert.deepEqual(V.replay.synth(), []); assert.equal(V.ownLine, true);
  assert.match(V.moveText(f, 'Sam'), /^Sam's gnome (flew \d+ meters|landed on spikes)$/);
});

test('longshot: the words by what the launch met; the answering launch; the unanswered line\'s button', () => {
  const W = (l, len = 800) => V.lsWords(Object.assign({ by: 'X', from: 100, to: 187.4, end: 'stop', hits: { s: 0, t: 0, k: 0, b: 0, r: 0 } }, l), len);
  assert.deepEqual(W({}), ['near', '+87 m']);
  assert.deepEqual(W({ end: 'spike', to: 131, hits: { s: 1 } }), ['no', 'Ouch, spikes! +31 m']);
  assert.deepEqual(W({ hits: { k: 1, t: 1 } }), ['ok', 'Boom! +87 m']); assert.deepEqual(W({ hits: { r: 1 } }), ['ok', 'Whoosh! +87 m']); assert.deepEqual(W({ hits: { t: 2 } }), ['ok', 'Boing! +87 m']);
  assert.deepEqual(W({ to: 812.6, reached: 1 }), ['ok', 'Over the line! +713 m']); assert.deepEqual(W({ to: 812 }), ['ok', 'Over the finish line!']);
  assert.deepEqual(W({ to: 830.2, ans: 812.6 }), ['ok', 'Farther! 830 m beats 812 m']); assert.deepEqual(W({ to: 640, ans: 812.6 }), ['no', 'Not far enough: 640 m']);
  const mini = fresh(); mini.len = 80; mini.it = [['t', 70, 0]];
  assert.equal(R.apply(mini, 'X', { a: 45, p: 90 }, E.makeRng('r')).note, 'reached');
  const o = draw(mini, { turn: 'O' }); assert.ok(o.includes('is over the line. One launch to go farther!') && o.includes('data-act="longshot-fire"'));
  const x = draw(mini, { turn: 'X' }); assert.ok(x.includes('No answer came. The square is yours.') && x.includes('data-act="longshot-claim"') && x.includes('>Take the square</button>') && !x.includes('lgsfield live'));
});

test('longshot: the miniature: a picture of the course with both gnomes, each one\'s meters as a bar', () => {
  const mini = fresh(), html = V.miniature(mini, false);
  assert.ok(/<svg class="tlgs"/.test(html) && html.includes('class="tlgsh X"') && html.includes('class="tlgsh O"') && html.includes('class="tlgsf"'));
  assert.equal((html.match(/--w:0\.0%/g) || []).length, 2);
  mini.at.X = 400; mini.at.O = 900; const h2 = V.miniature(mini, true); assert.ok(h2.includes('--w:50.0%') && h2.includes('--w:100.0%'));
  assert.ok(!/<text|undefined|NaN/.test(html + h2));
});
