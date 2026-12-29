// Long Shot's view (games/longshot/view.js), rendered in Node with the browser's names stubbed: the screen's reserved
// rows and its one button (two taps: the angle, then the power; nothing is a move), the meters counting on from the move, the result words, the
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

test('longshot: the screen: two tallies in meters, the course, the reserved line, the one button for the two taps; every control a longshot- act, none a move', () => {
  const mini = fresh(), html = draw(mini);
  assert.ok(/class="g-lgs pc-X"/.test(html)); assert.equal((html.match(/class="ctal /g) || []).length, 2); assert.ok(html.includes('aria-label="0 of 2000 meters"'));
  assert.ok(html.includes('<div class="lgsfield live"><canvas class="lgscv"')); assert.ok(html.includes('<p class="lgsline"></p>'), 'the line keeps its room, empty');
  assert.deepEqual([...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]), ['longshot-tap']);
  assert.ok(!/data-m=/.test(html) && !/data-act="move"/.test(html), 'two taps: no control is a move'); assert.ok(!/disabled/.test(html));
  assert.ok(html.includes('>Stop the angle</button>'), 'the first tap stops the angle');
  for (const k of Object.keys(V.actions)) assert.ok(k.startsWith('longshot-'), k);
  const seen = draw(mini, { view: true }); assert.ok(!/data-act/.test(seen) && !seen.includes('lgsfield live'), 'a square looked at: no controls');
  const theirs = draw(mini, { locked: true, turn: 'O' }); assert.equal((theirs.match(/disabled/g) || []).length, 1, 'not this phone\'s turn: the button off'); assert.ok(theirs.includes('>Launch!</button>') && !theirs.includes('lgsfield live'));
  assert.ok(!/undefined|NaN|\[object/.test(html + seen + theirs));
});

test('longshot: a move\'s flash: the meters count on once the cat has stopped and the words land with it; the sounds follow the flight; nothing pressed in a replay', () => {
  const mini = fresh();
  assert.ok(E.playMove(state, 4, { a: 45, p: 100 }, E.makeRng('s')).ok);
  const f = state.flash, l = f.ls, T = R.lsTimes(l), m2 = state.squares[4].mini, html = draw(m2, { a: f, locked: true, turn: 'O' });
  const to = Math.floor(l.to);
  assert.ok(html.includes(`data-from="0" data-delay="${Math.round(T.land)}">${to}</b>`), 'X\'s meters count on as it lands');
  assert.ok(new RegExp(`class="lgsline (ok|near|no) appear" style="--t:${Math.round(T.land)}ms"`).test(html));
  assert.ok(html.includes(`+${Math.round(l.to - l.from)} m`));
  const got = []; V.sounds(f, (n, t) => got.push([n, Math.round(t)]), false, m2, null);
  assert.deepEqual(got.slice(0, 3), [['lsFuse', 0], ['lsFire', Math.round(T.fire)], ['lsMeow', Math.round(T.fire + 90)]]);
  for (let i = 1; i < got.length; i++) assert.ok(got[i][1] >= got[i - 1][1], 'in the flight\'s order');
  assert.ok(got[got.length - 1][1] <= T.land + 1 && ['lsStop', 'lsSpike'].includes(got[got.length - 1][0]), 'the last sound is how it ended');
  const fl = V.lsReplay(R.lsCfg(m2), l); assert.equal(fl.n, l.n); assert.equal(fl.path.length, 2 * (l.n + 2));
  assert.deepEqual(V.replay.synth(), []); assert.equal(V.ownLine, true);
  assert.match(V.moveText(f, 'Sam'), /^Sam's cat (flew \d+ meters|landed on spikes)$/);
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
  const o = draw(mini, { turn: 'O' }); assert.ok(o.includes('is over the line. One launch to go farther!') && o.includes('data-act="longshot-tap"'));
  const x = draw(mini, { turn: 'X' }); assert.ok(x.includes('No answer came. The square is yours.') && x.includes('data-act="longshot-claim"') && x.includes('>Take the square</button>') && !x.includes('lgsfield live'));
});

test('longshot: the miniature: a picture of the course with both cats, each one\'s meters as a bar', () => {
  const mini = fresh(), html = V.miniature(mini, false);
  assert.ok(/<svg class="tlgs"/.test(html) && html.includes('class="tlgsh X"') && html.includes('class="tlgsh O"') && html.includes('class="tlgsf"'));
  assert.equal((html.match(/--w:0\.0%/g) || []).length, 2);
  mini.at.X = 1000; mini.at.O = 2100; const h2 = V.miniature(mini, true); assert.ok(h2.includes('--w:50.0%') && h2.includes('--w:100.0%'));
  assert.ok(!/<text|undefined|NaN/.test(html + h2));
});

test('longshot: two taps launch: the first stops the angle (the button then says Launch!), the second stops the power and sends the move; a tap again at once is the same tap', async () => {
  const mini = fresh(); let html = draw(mini);
  assert.ok(html.includes('>Stop the angle</button>'));
  await new Promise(r => setTimeout(r, 60));
  V.actions['longshot-tap'](); html = draw(mini);
  assert.ok(html.includes('>Launch!</button>') && html.includes('lgsfield live') && !state.flash, 'the angle is stopped, the power still runs');
  V.actions['longshot-tap'](); assert.ok(!state.flash && !mini.last, 'a second tap within a moment of the first is not a launch');
  await new Promise(r => setTimeout(r, 180));
  V.actions['longshot-tap']();
  const l = state.squares[4].mini.last; assert.ok(l && l.by === 'X' && R.lsOk({ a: l.a, p: l.p }), 'the move is the angle and the power as stopped');
  const c = R.lsCfg(mini); assert.ok(l.a >= R.lsSweep(c, 40).a - 12 && l.a <= R.lsSweep(c, 140).a + 12, `the angle as it stood at the first tap: ${l.a}`);
});
