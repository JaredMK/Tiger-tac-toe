// Chase Around's screen (games/chase/view.js), rendered in Node with the browser's names stubbed: Draw, then the pair with
// what each card does now; the track, both players' cards; a play's run, catch, trap and stumble from the move's flash,
// its sounds at the rules' moments; no class of the app's own; the miniature.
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
const V = await import('../../src/games/chase/view.js');
const R = await import('../../src/games/chase/rules.js');
GAMES.chase.view = V;

function match(o = {}) {
  Object.assign(state, E.newMatch(E.makeRng('chs-ui'), { games: ['chase'], vs: 'cpu' }), { screen: 'mini', zoom: 4, cpu: 'O', sc: null, flash: null, done: null, spot: null, winner: null, online: null, turn: 'X', lock: null, practice: null });
  state.setup.vs = 'cpu'; state.setup.names = { X: 'Xena', O: 'Computer' };
  return Object.assign(state.squares[4].mini, o);
}
const go = m => { const r = E.playMove(state, 4, m, E.makeRng('p')); assert.ok(r.ok, JSON.stringify(r)); state.flash.at = Date.now(); return state.flash; };
const heard = f => { const a = []; V.sounds(f, (n, at, rate) => a.push([n, at, rate])); return a; };

test('chase view: Draw first; then the pair, each card with its three numbers and the one it plays now', () => {
  match(); let h = renderMini(state.squares[4]); assert.match(h, /chsdraw/); assert.equal((h.match(/<button class="chscard/g) || []).length, 0); assert.equal((h.match(/class="chspad"/g) || []).length, 14);
  match({ offer: [1, 2], n: { X: [0, 2, 1, 0, 0], O: [0, 0, 0, 0, 0] } }); h = renderMini(state.squares[4]);
  const cards = h.match(/<button class="chscard[\s\S]*?<\/button>/g); assert.equal(cards.length, 2); assert.ok(cards.every(c => !/ disabled/.test(c)));
  assert.match(cards[0], /Slingshot[\s\S]*class="used"><small>1st<\/small><b>−1<[\s\S]*class="now"><small>3rd<\/small><b>\+9</); assert.match(cards[1], /Trap[\s\S]*class="now"><small>2nd<\/small><b>0<[\s\S]*class=" w"><small>3rd<\/small><b>WIN</);   // each number under the play it is for
  assert.match(h, /chspad to k1/, 'where a card would take this player is marked');
});
test('chase view: a play runs from the move\'s flash; a catch, the trap and a stumble', () => {
  match({ offer: [3, 0], pos: { X: 0, O: 1 } }); let f = go(0), h = renderMini(state.squares[4]);
  assert.match(h, /chsrun c-X run/); assert.match(h, /chsrun c-O knocked/); assert.match(h, /chsstar/); assert.match(h, /Caught!/);
  assert.deepEqual(heard(f).map(x => x[0]), ['chsPlay', 'chsStep', 'chsCatch']); assert.equal(heard(f).at(-1)[1], R.CHT.go + R.CHT.hop);
  match({ offer: [2, 0], n: { X: [0, 0, 2, 0, 0], O: [0, 0, 0, 0, 0] } }); f = go(0); h = renderMini(state.squares[4]); assert.match(h, /chscage/); assert.match(h, /c-O caged/); assert.match(h, /Trapped!/); assert.ok(heard(f).some(x => x[0] === 'chsCage'));
  match({ offer: [0, 3] }); f = go(0); h = renderMini(state.squares[4]); assert.match(h, /c-X trip/); assert.match(h, /Stays put/); assert.deepEqual(heard(f).map(x => x[0]), ['chsPlay', 'chsTrip']);
  match({ offer: [2, 0] }); f = go(0); h = renderMini(state.squares[4]); assert.match(h, /Trap 1 of 3 set · [-−]2/); assert.equal(state.squares[4].mini.pos.X, 12);
  match({ offer: [1, 0], pos: { X: 5, O: 4 } }); go(0); assert.match(renderMini(state.squares[4]), /c-X run knocked/, 'backed in: the mover is the one caught');
});
test('chase view: its sounds exist, a result\'s and a stumble\'s buzz; no global class borrowed; the miniature shows both runners', () => {
  for (const n of ['chsPlay', 'chsStep', 'chsTrip', 'chsCatch', 'chsCage']) assert.ok(SFX[n], n);
  assert.ok(RESULT_SOUNDS.has('chsCatch') && RESULT_SOUNDS.has('chsCage') && BAD_SOUNDS.has('chsTrip'));
  const src = readFileSync(new URL('../../src/games/chase/view.js', import.meta.url), 'utf8'); assert.ok(!/' (back|big|stop|on2)'/.test(src));
  const t = V.miniature(match({ pos: { X: 3, O: 8 } }), 4); assert.match(t, /tchs/); assert.match(t, /c-X/); assert.match(t, /c-O/);
});

test('chase view: on your turn your runner bounces; the sides say You and Them, the card played last is ringed', () => {
  match(); let h = renderMini(state.squares[4]);
  assert.match(h, /class="chsrun c-X idle"/); assert.doesNotMatch(h, /class="chsrun c-O[^"]* idle/); assert.equal((h.match(/chshalo/g) || []).length, 1);
  assert.match(h, /class="chsbook X mine"[\s\S]*?<b>You<\/b>/); assert.match(h, /class="chsbook O theirs"[\s\S]*?<b>Them<\/b>/);
  state.turn = 'O'; h = renderMini(state.squares[4]); assert.doesNotMatch(h, /idle/);                      // the computer's turn: nobody bounces
  match(); go('draw'); state.flash = null; go(0); h = renderMini(state.squares[4]); assert.doesNotMatch(h, /idle/);   // (a move playing)
  state.flash = null; h = renderMini(state.squares[4]); assert.equal((h.match(/chsrow k\d last/g) || []).length, 1);
  match(); state.cpu = null; state.turn = 'O'; h = renderMini(state.squares[4]); assert.match(h, /class="chsrun c-O idle"/); assert.doesNotMatch(h, /<b>You<\/b>|mine|theirs/);   // two on one phone: whoever is on the move
});

test('chase view: the card not played is passed on: it waits with Draw 1, then leads the next pair, tagged', () => {
  match({ offer: [3, 0] }); let f = go(0), h = renderMini(state.squares[4]);
  let cards = h.match(/<button class="chscard[\s\S]*?<\/button>/g); assert.equal(cards.length, 2); assert.match(cards[0], /pick/); assert.match(cards[1], /chson chspassed[\s\S]*Passed on/); assert.doesNotMatch(h, /chsoff/);
  assert.equal(state.squares[4].mini.keep, 0); assert.match(h, /aria-label="18 cards left in the deck"/);
  state.flash = null; state.done = null; state.turn = 'X'; h = renderMini(state.squares[4]);   // whoever plays here next: the card waits, one to draw
  cards = h.match(/<button class="chscard[\s\S]*?<\/button>/g); assert.equal(cards.length, 1); assert.match(cards[0], /chspassed[^>]* disabled[\s\S]*Warm-up[\s\S]*>Passed</); assert.match(h, /chsdraw one[^>]*>Draw 1</); assert.equal((h.match(/class="chsslot"/g) || []).length, 1);
  f = go('draw'); assert.deepEqual(heard(f).map(x => x[0]), ['cardSlide']); assert.equal(R.flashMs(f), R.CHT.fly + R.CHT.drawHold); assert.match(V.moveText(f, 'Xena'), /drew a card/);
  state.flash = null; h = renderMini(state.squares[4]); cards = h.match(/<button class="chscard[\s\S]*?<\/button>/g); assert.equal(cards.length, 2); assert.match(cards[0], /chspassed/); assert.doesNotMatch(cards[1], /chspassed/); assert.ok(cards.every(c => !/ disabled/.test(c))); assert.match(h, /aria-label="17 cards left in the deck"/);
  E.setTune('chase', { pass: 'off' }); try { match({ offer: [3, 0] }); go(0); h = renderMini(state.squares[4]); assert.match(h, /chsoff/); assert.doesNotMatch(h, /chstag/); state.flash = null; state.done = null; assert.match(renderMini(state.squares[4]), />Draw 2</); } finally { E.setTune('chase', null); }
});
