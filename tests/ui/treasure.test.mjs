import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener() {} };
const E = await import('../../src/core/engine.js');
const { state } = await import('../../src/ui/app.js');
const V = await import('../../src/games/treasure/view.js');
const { keyNames, keyArt, keyTip } = await import('../../src/games/treasure/art.js');
const { PRIZES } = await import('../../src/games/treasure/prizes.js');
const { prizeArt } = await import('../../src/games/treasure/prize-art.js');

const render = (m, f, p = 'X') => V.screen({}, f, null, m, false, !!f, f, null, null, null, null, p);
function tryKey(m, key) {
  const p = m.next;
  assert.ok(E.applyMove(m, p, key, E.makeRng('reaction')).ok);
  return { treasure: m.last };
}

test('Treasures have their own drawings and every key is visually distinct', () => {
  assert.equal(new Set(keyNames.map((_, i) => keyArt(i))).size, 12);
  assert.ok(PRIZES.length >= 40);
  assert.equal(new Set(PRIZES.map(p => prizeArt(p.id))).size, PRIZES.length);
});
test('Every pick has the same layout regardless of the unrevealed prize and answer', () => {
  const m = E.newMini('treasure', E.makeRng('keys'));
  const html = render(m);
  assert.doesNotMatch(html, /tkcast|class="pc(?:\s|")/, 'the scene leaves out idle player figures');
  assert.match(html, /class="tkchest"/, 'the chest stays central');
  assert.equal(html, render({ ...m, prize: 'steak', answer: (m.answer + 1) % 10 }));
  assert.equal((html.match(/data-act="move"/g) || []).length, 10);
  const onOTurn = render(m, null, 'O');
  assert.doesNotMatch(onOTurn, /X picks next/);
  assert.equal((onOTurn.match(/ disabled/g) || []).length, 0, 'the current match player can choose a new chest');
  const old = { ...m }; delete old.v;
  const waiting = render(old, null, 'O');
  assert.match(waiting, /X picks next/);
  assert.equal((waiting.match(/ disabled/g) || []).length, 10);
  const wrong = tryKey(m, m.order.find(k => k !== m.answer));
  assert.match(render(m, wrong), /tkslot fly jam/);
  assert.equal((render(m, null, 'O').match(/data-act="move"/g) || []).length, 9);
  assert.match(V.miniature(m), /9 keys left/);
});
test('A draw replay keeps the old rack until the final jam', () => {
  const m = E.newMini('treasure', E.makeRng('draw')), fresh = E.newMini('treasure', E.makeRng('fresh'));
  let last;
  for (const k of m.order.filter(k => k !== m.answer)) last = tryKey(m, k);
  assert.ok(last.treasure.draw);
  const replay = render(fresh, { ...last, drawn: m });
  assert.equal((replay.match(/tkslot gone/g) || []).length, 8);
  assert.match(replay, /tkslot fly jam/);
  assert.doesNotMatch(replay, /tkloot/);
  assert.ok(V.drawAt(last) > last.treasure.t.result);
});
test('The winner and loser see the same prize in replay and only the loser sees So close', () => {
  const m = E.newMini('treasure', E.makeRng('winner'));
  m.prize = 'steak';
  const f = tryKey(m, m.answer);
  try {
    state.online = { me: 'X' };
    assert.match(render(m, f), /A STEAK!/);
    assert.doesNotMatch(render(m, f), /tkcast|class="pc(?:\s|")/, 'the prize reveal also omits idle figures');
    assert.doesNotMatch(render(m, f), /So close/);
    state.online = { me: 'O' };
    assert.match(render(m, f), /A STEAK![\s\S]+So close/);
    const sounds = [];
    V.sounds(f, (n, at) => sounds.push([n, at]));
    assert.ok(sounds.some(([n, at]) => n === 'tkOpen' && at === f.treasure.t.open));
  } finally { state.online = null; }
});

test('Each key seats by its shaft tip and occludes the inserted end at the lock face', () => {
  assert.equal(keyTip(4), 32 + 51 * .71);
  assert.equal(keyTip(5), 32 + 51 * 1.12);
  for (const key of [0,4,5,11]) {
    const m=E.newMini('treasure',E.makeRng('lock-tip'));
    m.order=Array.from({length:12},(_,i)=>i); m.answer=key;
    const html=render(m,tryKey(m,key));
    assert.match(html,new RegExp('translate\\(-'+keyTip(key).toString().replace('.', '\\.')+' 0\\) rotate\\(-90\\)'));
    assert.match(html,/class="tkattempt-advance"/);
    assert.match(html,/clipPath[^]*?width="220"/);
  }
});
