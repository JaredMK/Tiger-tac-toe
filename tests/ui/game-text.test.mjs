// Game text (core/gametext.js, the admin's #text): every game's words from its meta.js by default, the admin's overrides
// (config/text, the lineup back at config/lineup) shown in their place on the "?" card (How to Play's and the first-time
// rules card's) and the lineup card, plain text only (escaped), the code's words wherever an override is missing or not of
// its shape; the editor's page lists every game with its fields pre-filled, counts, resets and marks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const T = await import('../../src/core/gametext.js');
const { state } = await import('../../src/ui/app.js');
const { explainOf } = await import('../../src/ui/explainer.js');
const { GAMES } = await import('../../src/games/index.js');
const A = await import('../../src/admin/gametext.js');
const { cardInfo, setLineupCfg } = await import('../../src/ui/lineup.js');

test('the fields: every game has its lineup back, How to play and How you win, defaults the code\'s; other rules lines where a game has them', () => {
  let n = 0;
  for (const t of Object.keys(GAMES)) {
    const m = GAMES[t].meta, fs = T.gameTextFields(t, m), by = Object.fromEntries(fs.map(f => [f.k, f]));
    if (!m.explainer) continue;
    n++;
    assert.equal(by.play.def, m.explainer.play, t); assert.equal(by.win.def, m.explainer.win, t);
    if (m.lineupBlurb) { assert.equal(by.blurb.def, m.lineupBlurb); assert.equal(by.blurb.max, 120); }
    if (m.raceExplainer) assert.equal(by.racePlay.def, m.raceExplainer.play, t);
    if (m.goAgainText) assert.equal(by.goAgainOn.def, m.goAgainText.on, t);
    for (const f of fs) assert.match(f.k, T.TEXT_FIELD, `${t}.${f.k}: a key the database takes`);
  }
  assert.ok(n > 100);
  assert.ok(T.gameTextFields('bs', GAMES.bs.meta).some(f => f.k === 'gridPlay'), 'Sea Battle\'s shared grid');
  assert.ok(T.gameTextFields('combo', GAMES.combo.meta).some(f => f.k.startsWith('list_')), 'a list under Play and Win');
  assert.ok(T.gameTextFields('bowling', GAMES.bowling.meta).some(f => f.k === 'evenOn'), 'Bowling\'s equal rolls');
});

test('a value: plain text only, within its length, not empty unless the default is; tidied', () => {
  const f = { k: 'play', def: 'Roll.', max: 600 };
  assert.equal(T.textValue(f, '  Roll   the dice. '), 'Roll the dice.');
  assert.equal(T.textValue(f, 'a <b>bold</b> move'), null); assert.equal(T.textValue(f, 'x > y'), null);
  assert.equal(T.textValue(f, ''), null); assert.equal(T.textValue(f, 'x'.repeat(601)), null); assert.equal(T.textValue(f, 7), null);
  assert.equal(T.textValue({ k: 'goAgainOff', def: '', max: 600 }, ''), '', 'an empty default may be empty');
  assert.equal(T.textValue({ k: 'goAgainOn', def: ' Hit? Fire again.', max: 600 }, 'Hit again!'), ' Hit again!', 'a sentence added after another keeps its space');
  assert.deepEqual(T.placeholders('First to {goal}. {goal} {x}'), ['{goal}', '{x}']);
});

test('on the "?" card: the override in place of the code\'s words, escaped, placeholders still filled; none, or a bad one: the code\'s', () => {
  state.screen = 'menu'; state.squares = null;
  const base = explainOf('rps');
  T.setGameText({ rps: { play: 'Throw & hope "it" works.', win: 'First to {goal} wins.' } });
  try {
    const x = explainOf('rps');
    assert.equal(x.play, 'Throw &amp; hope &quot;it&quot; works.', 'escaped: plain text');
    assert.match(x.win, /^First to \d+ wins\.$/, 'the placeholder filled from the settings');
    T.setGameText({ rps: { play: '<script>x</script>', win: 7 } });
    assert.deepEqual([explainOf('rps').play, explainOf('rps').win], [base.play, base.win], 'not of its shape: the code\'s words');
    T.setGameText({ hangman: { goAgainOn: 'Right letter? Keep going.' } });
    E.setTune('hangman', { again: 'on' });
    try { assert.match(explainOf('hangman').play, /Right letter\? Keep going\./, 'a rules line of its own'); } finally { E.setTune('hangman', null); }
    T.setGameText({ combo: { list_three: 'Three alike: three dice the same.' } });
  } finally { T.setGameText(null); }
  assert.deepEqual([explainOf('rps').play, explainOf('rps').win], [base.play, base.win], 'no overrides: the code\'s words');
});

test('the lineup back: the override (config/lineup blurb) on the card, else the code\'s', () => {
  const def = cardInfo('rps').blurb;
  setLineupCfg({ rps: { blurb: 'Rock beats scissors. Mostly.' } });
  try { assert.equal(cardInfo('rps').blurb, 'Rock beats scissors. Mostly.'); } finally { setLineupCfg(null); }
  assert.equal(cardInfo('rps').blurb, def);
});

test('the editor: every game, each field pre-filled with what players see now, counts, resets, overrides and unsaved marked, searchable', () => {
  const names = Object.fromEntries(Object.keys(GAMES).map(t => [t, GAMES[t].meta.info ? GAMES[t].meta.info.name : t]));
  const meta = Object.fromEntries(Object.keys(GAMES).map(t => [t, GAMES[t].meta]));
  const types = Object.keys(GAMES);
  let html = A.textPage({ types, names, meta, text: {}, lineup: {}, drafts: {} });
  assert.match(html, /data-txg="rps"/); assert.match(html, new RegExp(`data-tx="rps:play"[^>]*>${GAMES.rps.meta.explainer.play.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, '&#39;')}<\/textarea>`));
  assert.match(html, /data-txsaveall/); assert.match(html, /<b data-txover>0<\/b> with overrides/);
  html = A.textPage({ types, names, meta, text: { rps: { play: 'New words.' } }, lineup: { rps: { blurb: 'A new back.' } }, drafts: { hex: { play: 'Typed but not saved.' } }, query: 'paper' });
  assert.match(html, /data-tx="rps:play"[^>]*>New words\.<\/textarea>/, 'pre-filled with the override');
  assert.match(html, /data-tx="rps:blurb"[^>]*>A new back\.<\/textarea>/);
  assert.match(html, /class="card tx-g over" data-txg="rps"/); assert.match(html, /<b data-txover>1<\/b>/);
  assert.match(html, /class="card tx-g dirty" data-txg="hex"/, 'a draft: unsaved'); assert.match(html, /<b data-txdirty>1<\/b> unsaved/);
  assert.match(html, /data-txg="ttt"[^>]*hidden/, 'search: a game without the word hidden'); assert.doesNotMatch(html, /data-txg="rps"[^>]*hidden/);
  assert.match(html, /tx-n" data-txn>10 \/ 600/, 'the count'); assert.match(html, /data-txreset="rps:play"(?! hidden)/);
  const bad = A.fieldState({ k: 'play', def: 'First to {goal}.', max: 600, label: 'x' }, {}, { play: 'First <b>!' });
  assert.equal(bad.bad, 'No < or > (plain text only)'); assert.equal(bad.dirty, true);
  const ph = A.fieldState({ k: 'win', def: 'First to {goal}.', max: 600, label: 'x' }, {}, { win: 'Win {gaol}.' });
  assert.deepEqual(ph.ph, { lost: ['{goal}'], added: ['{gaol}'] });
});
