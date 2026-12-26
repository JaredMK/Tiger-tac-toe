// Tall Order's picture of a run (games/tallorder/view.js tallScene): the block where the rules have it, a floor only
// once it has landed, a miss's floors gone and the deck on; its words. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'matchMedia' ? () => ({ matches: false }) : k === 'getItem' ? () => null : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const V = await import('../../src/games/tallorder/view.js');
const R = await import('../../src/games/tallorder/rules.js');
const A = await import('../../src/games/tallorder/ai.js');

test('tallorder: a replayed run shows each block where the rules have it, each floor as it lands, and ends on the record\'s tower', () => {
  for (let g = 0; g < 40; g++) {
    const m = E.newMini('tallorder', E.makeRng('v' + g)), rng = E.makeRng('p' + g);
    for (let turn = 0; turn < 6; turn++) {
      const p = turn % 2 ? 'O' : 'X', mv = A.best(E.publicMini(m, p), p, rng, {}, { level: 'normal' }).move, r = R.apply(m, p, mv, rng);
      assert.equal(r.ok, true);
      const f = {}; R.moveFlash(mv, p, null, null, m, f);
      const s = f.tall, plan = R.tallPlan(s.drops), S = { c: R.tallCfg(m), by: s.by, n0: s.n0, was: s.was, drops: s.drops, at: plan.at };
      assert.deepEqual(V.tallScene(S, null).fl, s.was);
      assert.deepEqual(V.tallScene(S, plan.end + 50).fl, m.fl, 'the end is the record');
      s.drops.forEach((o, i) => {
        const q = plan.at[i], mid = V.tallScene(S, q.s + o.t / 2), top = o.on;
        assert.ok(mid.block, 'sliding'); assert.equal(mid.block.w, top[1]); assert.equal(mid.block.x, R.tallX(S.c, i, top[1], s.n0 + i, o.t / 2));
        const just = V.tallScene(S, q.d + 1);                     // (let go: not yet a floor)
        if (o.kind !== 'miss') { assert.ok(just.landing); assert.equal(just.landing.a, o.x); const done = V.tallScene(S, q.e); assert.deepEqual(done.fl[done.fl.length - 1], [o.a, o.w, s.by]); }
        else assert.ok(just.block && just.block.miss);
      });
      if (r.outcome === 'win') break;
    }
  }
});

test('tallorder: the words', () => {
  assert.equal(V.tallWords(null), '');
  assert.equal(V.tallWords({ end: 'miss', drops: [{ kind: 'miss' }] }), 'Missed!');
  assert.equal(V.tallWords({ end: 'miss', drops: [{ kind: 'trim' }, { kind: 'miss' }] }), '+1 floor');
  assert.equal(V.tallWords({ end: 'miss', drops: [{ kind: 'trim' }, { kind: 'perfect' }, { kind: 'miss' }] }), '+2 floors');
  assert.equal(V.tallWords({ end: 'win', drops: [{ kind: 'trim' }] }), 'Tower won!');
  const mini = E.newMini('tallorder', E.makeRng('m')); mini.fl = [[40, 20, 'X'], [42, 15, 'O'], [40, 20, 'N']];
  const html = V.miniature(mini, false); assert.ok(/ttof X/.test(html) && /ttof O/.test(html) && /ttof N/.test(html));
  assert.match(html, /class="ttn">1</);                                    // each player's floors as a number after their bar
  // A tower that has leaned and grown narrow stays inside the picture, shown closer (fewer floors, never fewer than three).
  const lean = E.newMini('tallorder', E.makeRng('m')); lean.fl = Array.from({ length: 20 }, (_, k) => [70 + k * 0.4, 6, k % 2 ? 'O' : 'X']);
  const lh = V.miniature(lean, false), vb = lh.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/).slice(1).map(Number), rects = [...lh.matchAll(/<rect class="ttof [XO]" x="([\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="(\d+)"/g)].map(m => m.slice(1).map(Number));
  assert.ok(rects.length >= 3 && rects.length < 6);
  for (const [x, y, w] of rects) assert.ok(x >= vb[0] && x + w <= vb[0] + vb[2] && y >= vb[1], 'a floor inside the picture');
  assert.ok(!/ttog/.test(lh), 'no ground under a tower whose foot is out of the picture');
});
