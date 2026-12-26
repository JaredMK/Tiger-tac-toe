// The friend games' mini-game picker (December 2026): Challenge a friend's Mini-games row (every challenge and the code
// invite deal from it) and Same phone's checklist share the friend set, kept on the device as the games turned off
// (setup.foff: a game released later is on); at least 9 to send or start (the controls disabled and "Pick at least 9" in a
// reserved line); Play Computer's checklist apart; the set's size on an incoming challenge; the engine's reading of a set
// (core/games.js pickedTypes: known types only, those the player may deal). Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const A = await import('../../src/net/accounts.js');
const S = await import('../../src/net/social.js');
const V = await import('../../src/ui/screens/social.js');
const R = await import('../../src/net/releases.js');
const { renderGames } = await import('../../src/ui/screens/games.js');
const { renderSetup, renderGameSheet, setupTypes, gmap } = await import('../../src/ui/screens/setup.js');
const { state, setAdvOpen } = await import('../../src/ui/app.js');
const { NO_SAME_PHONE } = await import('../../src/games/index.js');

const T = Date.now();
A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false });
S.setSocial({ friends: { f1: { name: 'Sam' } }, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {}, privacy: 'everyone' });
Object.assign(state, E.newMatch(E.makeRng('pick'), { games: ['ttt'] }), { screen: 'friend', online: null });

test('the engine reads a picked set: known types only, those the player may deal, in their order; at least 9', () => {
  const allowed = ['ttt', 'c4', 'bs', 'hilo'];
  assert.equal(E.PICK_MIN, 9);
  assert.deepEqual(E.pickedTypes('bs nope ttt hex', allowed), ['ttt', 'bs'], 'a string: unknown and not-allowed ones dropped');
  assert.deepEqual(E.pickedTypes(['hilo', 'c4', 7, null], allowed), ['c4', 'hilo'], 'an array, in the allowed order');
  assert.deepEqual(E.pickedTypes(undefined, allowed), []);
  assert.equal(E.pickText(['ttt', 'c4']), 'ttt c4');
  assert.deepEqual(E.pickMap(['c4'], ['ttt', 'c4']), { ttt: false, c4: true });
});

test('Challenge a friend: one Mini-games row at the top (All N), its sheet; under 9 every Challenge and the code invite disabled, "Pick at least 9" in its reserved line', () => {
  state.screen = 'friend'; state.setup.foff = [];
  const VT = setupTypes(), html = V.renderFriend();
  assert.ok(VT.length >= 9);
  assert.match(html, /<div class="sopick"><div class="adv"><button class="adv-h gsum" data-act="adv"[^>]*><span>Games to draw from<\/span><small>All \d+<\/small>/, 'the summary row, first');
  assert.match(html, /<i class="pickwarn" role="status"><\/i>/, 'the line reserved, empty');
  assert.doesNotMatch(html, /needpick" disabled|needpick"[^>]*disabled/);
  assert.equal(R.friendPick().length, VT.length, 'every visible game on by default');
  state.setup.foff = VT.slice(8);                                   // eight on
  const few = V.renderFriend();
  assert.match(few, /<small>8 of \d+<\/small>/);
  assert.match(few, /<i class="pickwarn" role="status">Pick at least 9<\/i>/);
  assert.match(few, /data-act="so-ch" data-uid="f1" data-name="Sam" disabled/, 'a Challenge disabled');
  assert.match(few, /data-act="host-share" disabled/); assert.doesNotMatch(html, /host-copy/, 'one way to invite: Invite someone new');
  assert.equal(R.pickOk(), false);
  state.screen = 'proffriends';                                     // (a page without the Mini-games row: nothing there would say why, so never greyed)
  assert.doesNotMatch(V.chBtn('f1', 'Sam', 'Challenge'), /disabled/, 'live on the Friends page; a tap opens the list');
  assert.doesNotMatch(V.profileActions('u5', 'Kim'), /data-act="so-ch"[^>]*disabled/, 'and on a profile');
  state.screen = 'friend';
  setAdvOpen(true);
  V.renderFriend();
  const sheet = renderGameSheet();
  assert.match(sheet, /class="gsheet-root setup cc calm friend-scr"/, 'the sheet, on Challenge a friend');
  assert.match(sheet, /<small class="gsh-n">8 of \d+<\/small><i class="gsh-warn" role="status">Pick at least 9<\/i>/);
  assert.match(sheet, /data-act="games-none"[^]*data-act="games-all"/, 'Deselect all and Select all');
  setAdvOpen(false);
  state.setup.foff = VT.slice(9);
  assert.equal(R.pickOk(), true);
  assert.doesNotMatch(V.renderFriend(), /Pick at least|data-act="host-share" disabled/);
});

test('the friend set: a game released later is on (kept as the games turned off); Same phone never deals a game with hidden hands; Play Computer\'s checklist apart', () => {
  state.screen = 'friend';
  state.setup.foff = ['ttt', 'not-yet-a-game'];
  const p = R.friendPick();
  assert.ok(!p.includes('ttt') && p.includes('c4'), 'off is off, the rest on');
  assert.equal(gmap().ttt, false); assert.equal(gmap().c4, true);
  state.setup.games = Object.fromEntries(E.TYPES.map(t => [t, t === 'c4']));
  assert.ok(R.friendPick().length > 1, 'Play Computer\'s checklist (one game) does not touch the friend set');
  assert.ok(R.friendPick(true).every(t => !NO_SAME_PHONE.includes(t)));
  state.screen = 'setup'; state.setup.vs = 'same'; state.setup.foff = [];
  assert.match(renderSetup(), /<main class="scr setup cc calm sameset">/);
  assert.ok(setupTypes().every(t => !NO_SAME_PHONE.includes(t)));
  state.setup.vs = 'cpu';
  assert.equal(gmap(), state.setup.games, 'Play Computer: its own checklist');
  state.screen = 'friend'; state.setup.foff = [];
});

test('an incoming challenge says how many mini-games it deals (Active Games and the banner); none said for an older one', () => {
  S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chOut: {}, privacy: 'everyone',
    chIn: { c1: { from: 'u7', name: 'Alex', at: T, exp: T + 120000, games: 'ttt c4 bs hangman wordle hilo snakes memory candy bump coins pig' }, c2: { from: 'u8', name: 'Bo', at: T, exp: T + 130000 } } });
  assert.deepEqual(S.incoming().map(c => c.n), [12, 0]);
  const g = renderGames();
  assert.match(g, /Alex<\/button><small class="sosub">12 mini-games · challenges you/);
  assert.match(g, /Bo<\/button><small class="sosub">challenges you/);
  state.screen = 'menu';
  assert.match(V.renderChallengeBanner(), /<b>Alex<\/b> challenges you \(12 mini-games\)!/);
  state.screen = 'friend';
});
