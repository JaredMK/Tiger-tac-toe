// Stack Trail's screen (games/strail/view.js), rendered in Node with the browser's names stubbed: the stacks as buttons,
// the draft's walk step by step (pick, go, undo) and Place; a move's layers and flights from its flash, its sounds at the
// rules' moments; the miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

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
const { RESULT_SOUNDS, BAD_SOUNDS } = await import('../../src/ui/haptics.js');
const V = await import('../../src/games/strail/view.js');
const R = await import('../../src/games/strail/rules.js');
GAMES.strail.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('skt-ui'), { games: ['strail'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };
const R2 = R;
const act = (name, k) => V.actions[name]({ dataset: { k: String(k) } });
const html = () => renderMini(state.squares[4]);

test('strail view: every stack is a button on the mover\'s turn; Place and Undo wait; the hand holds the mover\'s chip', () => {
  match(); const h = html();
  assert.equal((h.match(/data-act="strail-pick"/g) || []).length, 4); assert.equal((h.match(/class="skc[ "]/g) || []).length, 16);
  assert.match(h, /class="skbtn skundo" data-act="strail-undo" aria-label="Undo" disabled/); assert.match(h, /class="skgo big X" data-act="move"  disabled/);
  assert.match(h, /class="skhand"[^>]*><i class="skh x">/); assert.match(h, /Row 1, column 1: 3 high, X on top/);
  assert.ok(!/data-m=/.test(h.match(/<button class="skgo[^>]*>/)[0]));
});
test('strail view: the draft: pick lifts the stack, each step leaves its bottom chip, Undo steps back, Place carries the whole walk', () => {
  match(); act('strail-pick', 0); let h = html();
  assert.match(h, /skc to X[^"]*" style="grid-area:1\/2" data-act="strail-go" data-k="1"/); assert.equal((h.match(/data-act="strail-go"/g) || []).length, 2);
  assert.equal((h.match(/class="skh [nxo]/g) || []).length - 2, 4, 'four chips in hand (the tallies\' two apart)'); assert.match(h, /class="skh n nx"/);
  assert.match(h, /Row 1, column 1: put the stack back/);
  act('strail-go', 1); act('strail-go', 2); h = html();
  assert.match(h, /Row 1, column 2: 1 high, a plain stone on top/); assert.match(h, /class="skh x nx"/);
  assert.ok(!/data-k="1"[^>]*strail-go|strail-go" data-k="1"/.test(h), 'never straight back');
  act('strail-go', 5); assert.match(html(), /class="skgo big X" data-act="move"  disabled/, 'a step not beside does nothing');
  act('strail-undo'); h = html(); assert.match(h, /strail-go" data-k="2"/);
  act('strail-go', 2); act('strail-go', 6); act('strail-go', 7); h = html();
  const go = h.match(/<button class="skgo[^>]*>/)[0]; assert.ok(!/disabled/.test(go)); assert.match(go, /data-m=/);
  assert.equal((h.match(/data-act="strail-go"/g) || []).length, 0);
  const m = JSON.parse(go.match(/data-m='([^']*)'/)[1]); assert.deepEqual(m, { c: 0, path: [1, 2, 6, 7] });
  act('strail-undo'); act('strail-undo'); act('strail-undo'); act('strail-undo'); act('strail-undo'); assert.equal((html().match(/data-act="strail-pick"/g) || []).length, 4);
});
test('strail view: a move plays from its flash: layers by spot, the stack in hand\'s flights, the sounds at the rules\' moments', () => {
  match(); const f = go({ c: 0, path: [1, 2, 6, 7] }), h = html(), T = R2.SKT, t0 = T.place + T.lift;
  assert.match(h, /skboard play/); assert.equal((h.match(/class="skfly X"/g) || []).length, 4); assert.equal((h.match(/class="skfly lift X"/g) || []).length, 1);
  assert.match(h, new RegExp(`skl tap out" style="--a:0ms;--b:${T.place}ms"`)); assert.match(h, new RegExp(`skl in" style="--a:${t0 + T.step}ms"`));
  assert.match(h, new RegExp(`--a:${t0 + 2 * T.step}ms;--dc:0;--dr:1`), 'the third step goes down a row');
  assert.ok(!/data-act="strail-/.test(h.replace(/data-act="strail-undo"/, '')));
  const L = V.sktLayers(f.sk, 4); assert.deepEqual(L.lay[7].map(l => l.str), ['', 'X']); assert.deepEqual(L.fly.map(x => x.str), ['NNXX', 'NXX', 'XX', 'X']);
  assert.deepEqual(heard(f).map(x => [x[0], x[1]]), [['skPlace', 0], ['skLift', T.place], ['skDrop', t0 + T.step], ['skDrop', t0 + 2 * T.step], ['skDrop', t0 + 3 * T.step], ['skDrop', t0 + 4 * T.step]]);
  assert.match(html(), /<b class="cnt" data-from="10" data-delay="0">9<\/b>/);
  match({ st: ['X', 'X', 'X', '', '', '', 'N', '', '', '', '', '', '', '', '', ''] }); const w = go({ c: 6, path: [7, 3] });
  assert.equal(heard(w).at(-1)[0], 'skLine'); assert.equal(heard(w).at(-1)[1], R2.sktMs(w.sk)); assert.match(html(), /skc win late/); assert.match(html(), /4 in a row!/);
});
test('strail view: its sounds exist; no global class borrowed; nothing of the game it is like; the miniature shows the tops', () => {
  for (const n of ['skPlace', 'skLift', 'skDrop', 'skLine']) assert.ok(SFX[n], n);
  assert.ok(RESULT_SOUNDS.has('skLine'));
  const src = readFileSync(new URL('../../src/games/strail/view.js', import.meta.url), 'utf8'); assert.ok(!/' (back|stop|on2)'/.test(src)); assert.ok(!/qawale|pebble/i.test(src));
  const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8'), blk = css.slice(css.indexOf('/* [strail]'), css.indexOf('/* [/strail] */'));
  assert.ok(blk.length > 500); assert.ok(!/--(x|y|o):/.test(blk), 'its own variables are never the players\' colours');
  const t = V.miniature(match(), 4); assert.match(t, /tskv/); assert.equal((t.match(/class="tskd x"/g) || []).length, 2); assert.equal((t.match(/class="tskd o"/g) || []).length, 2);
  assert.deepEqual(V.sktBest(state.squares[4].mini.st, 4, 4), { X: 2, O: 2 });
  assert.equal(V.replay.synth().length, 0); assert.equal(V.ownLine, true);
});
