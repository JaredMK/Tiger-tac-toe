// The admin's Test play (November 2026, src/ui/sandbox.js): a standalone game of one mini-game against the computer on
// Hard by default (Easy and Normal from the bar), played as Practice is (the centre square alone), with the editor's settings; "Back to admin" where Menu is; the
// end card offers Play again and Back to admin, and the page goes back to the admin page by itself a moment after the end.
// Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const SB = await import('../../src/ui/sandbox.js');
const X = await import('../../src/ui/explainer.js');
const { renderHeader } = await import('../../src/ui/turnbar.js');
const { state, sbx } = await import('../../src/ui/app.js');
const MM = await import('../../src/net/matchmaking.js');
const T = await import('../../src/net/tracking.js');

test('Test play: the game alone against the computer on Hard in the centre square, Back to admin in Menu\'s place, nothing tracked', () => {
  Object.assign(sbx, { on: true, type: 'hilo', cfg: null, status: 'on' });
  const out = T.outbox().length;
  SB.restart();
  if (MM.mmIntro) MM.closeIntro();
  assert.deepEqual(state.practice, { type: 'hilo', test: true });
  assert.equal(state.cpuLevel, 'hard', 'the computer on Hard');
  assert.equal(state.screen, 'mini'); assert.equal(state.zoom, 4);
  assert.ok(state.squares.every(sq => sq.mini.type === 'hilo'));
  const hdr = renderHeader();
  assert.match(hdr, /data-act="test-back"[^>]*>.*Back to admin/); assert.doesNotMatch(hdr, /data-act="practice-back"|data-act="pause"/);
  assert.equal(T.outbox().length, out, 'nothing sent');
  // its end: Play again and Back to admin, never Practice's buttons
  Object.assign(state, { winner: state.cpu === 'X' ? 'O' : 'X', winReason: 'practice', screen: 'win', counts: { X: 0, O: 0 } });
  const end = X.renderPracticeEnd();
  assert.match(end, /data-act="test-again"/); assert.match(end, /data-act="test-back"/); assert.doesNotMatch(end, /practice-back|data-act="practice"/);
  assert.match(end, /Won the test game/);
  assert.equal(typeof sbx.back, 'undefined', '(the handlers are set by the boot, after the admin check)');
  assert.ok(SB.TEST_END_MS >= 2000 && SB.TEST_END_MS <= 6000, 'a moment on the result, then back');
});

test('Test play: the computer\'s level can be switched (Easy, Normal, Hard), each a fresh game at that level', () => {
  Object.assign(sbx, { on: true, type: 'ttt', cfg: null, status: 'on', level: 'hard' });
  for (const lv of SB.LEVELS) {
    SB.setLevel(lv);
    if (MM.mmIntro) MM.closeIntro();
    assert.equal(sbx.level, lv);
    assert.equal(state.cpuLevel, lv, `the computer on ${lv}`);
    assert.deepEqual(state.practice, { type: 'ttt', test: true });
  }
  SB.setLevel('impossible');
  assert.equal(sbx.level, 'hard', 'an unknown level changes nothing');
});

test('Red Light Green Light starts Test play at the configured skill and lets the toolbar change it', () => {
  const previous = globalThis.location;
  try {
    const cfg = Buffer.from(JSON.stringify({ tune: { skill: 'easy', speed: '8' } })).toString('base64url');
    globalThis.location = { search: '?sandbox=redlight&cfg=' + cfg };
    assert.equal(SB.sandboxParams(), true);
    assert.equal(sbx.type, 'redlight');
    assert.equal(sbx.level, 'easy');
    assert.deepEqual(sbx.cfg.tune, { skill: 'match', speed: '8' });
    SB.setLevel('normal');
    assert.equal(state.cpuLevel, 'normal');
    assert.deepEqual(state.practice, { type: 'redlight', test: true });
  } finally { globalThis.location = previous; }
});

test('Test play: Board shows the game as its square on the main board, takes no move, and keeps the board from before a move while it plays', () => {
  Object.assign(sbx, { on: true, type: 'ttt', cfg: null, status: 'on', level: 'hard' });
  SB.restart();
  if (MM.mmIntro) MM.closeIntro();
  assert.equal(SB.renderSandboxBoard(), '', 'the game alone to start');
  const squares = state.squares, practice = state.practice;
  SB.showBoard(true);
  const before = SB.renderSandboxBoard();
  assert.match(before, /board-scr sbxview/);
  assert.equal((before.match(/class="lnm"/g) || []).length, 9);
  assert.doesNotMatch(before, /data-act="zoom"|plock/, 'only to look at, nothing greyed');
  assert.equal(state.squares, squares); assert.equal(state.practice, practice, 'the match is left as it was');
  assert.equal(E.playMove(state, 4, 0, () => 0.5).ok !== false, true);
  assert.ok(state.flash || state.done, 'the move is on show');
  assert.equal(SB.renderSandboxBoard(), before, 'nothing of the move until it is over');
  state.flash = null; state.done = null;
  assert.notEqual(SB.renderSandboxBoard(), before, 'then the square as it stands');
  SB.showBoard(false);
  assert.equal(SB.renderSandboxBoard(), '');
  SB.showBoard(true); SB.restart();
  assert.equal(sbx.board, false, 'a fresh game opens on the game');
});
