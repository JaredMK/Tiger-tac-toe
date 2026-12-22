// Testers' reports (November 2026): Coin Flip's result in words; the menu's Continue match for a local match left by a
// reload; the turn bubble's tail at the side on the move; each game's rules once on this phone. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const OB = await import('../../src/ui/onboard.js');
const CV = await import('../../src/games/coins/view.js');
const T = await import('../../src/net/tracking.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { state } = await import('../../src/ui/app.js');
const E = await import('../../src/core/engine.js');

test('Coin Flip: a miss says so ("Missed, still O"), a hit how many turned', () => {
  assert.equal(CV.moveText({ by: 'X', flipped: [1, 2, 3], was: ['O', 'O', '?'], results: ['O', 'O', 'O'] }, 'You'), 'Missed, still O');
  assert.equal(CV.moveText({ by: 'X', flipped: [1, 2, 3], was: ['O', 'O', '?'], results: ['X', 'O', 'X'] }, 'You'), 'You got 2!');
  assert.equal(E.PLAY.flash.move, 1000, 'a move\'s result held a second once it has landed');
});

test('Continue match: a local match left by a reload is listed in Active Games, and goes once it is continued or given up', async () => {
  const { renderGames } = await import('../../src/ui/screens/games.js');
  Object.assign(state, E.newMatch(E.makeRng('cm'), { games: ['ttt', 'c4', 'coins', 'hilo', 'pig', 'bs', 'hangman', 'snakes', 'wordle'] }));
  state.online = null; state.practice = null; state.winner = null; state.screen = 'menu';
  state.stats = { id: 'abc', mode: 'cpu', sent: false };
  assert.match(renderMenu(), /data-act="games" style="--k:4"><i class="ptag" aria-hidden="true">1 going/, 'a match under way with the menu over it: Active Games, whichever way it was left');
  T.quitOnBoot('reload');
  state.screen = 'games';
  assert.match(renderGames(), /data-act="continue" aria-label="Your game against the computer"[\s\S]*vs <i class="dgcpu"><svg class="cpui"[\s\S]*<\/i>Computer/);
  assert.ok(T.continueHeld()); state.screen = 'board';   // (continued: on its board)
  assert.doesNotMatch(renderMenu(), /1 going/);
  state.screen = 'menu'; T.quitOnBoot('reload'); state.winner = 'X';
  assert.doesNotMatch(renderMenu(), /1 going/, 'a match that has ended: nothing to continue');
});

test('the turn bubble\'s tail: placed from the side on the move, never at a fixed spot under Menu', () => {
  const css = readFileSync(new URL('../../src/ui/comic.css', import.meta.url), 'utf8');
  assert.match(css, /\.hdr \.turn::before \{[^}]*left: var\(--tail, 26px\)/);
  const tb = readFileSync(new URL('../../src/ui/turnbar.js', import.meta.url), 'utf8');
  assert.match(tb, /export function aimTail/);
});

test('each game\'s rules once on this phone: kept under their own key, never again this visit or the next', () => {
  assert.equal(OB.seenOnce('rps'), true);
  assert.equal(OB.seenOnce('rps'), false);
  assert.equal(JSON.parse(store.get([...store.keys()].find(k => k.endsWith('.rules')))).rps, 1);
  OB.obState.seen = {};                                  // (the onboarding record lost or stale: the rules' own key holds)
  assert.equal(OB.seenOnce('rps'), false);
});

test('Game in progress: every new-match path goes through guardNew; the dialog offers Continue (the default) and New game', async () => {
  const src = readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  for (const path of ["guardNew(() => playStarter(true, null, true), true)", "guardNew(() => playComputer(), true)", "guardNew(openFind)", "guardNew(() => hostRoom(null, false, challengeKind))", "guardNew(() => joinRoom(joinCode, joinName, false))"]) assert.ok(src.includes(path), path);
  assert.match(src, /act === 'practice'\) \{\s*practiceStart\(el\.dataset\.t, undefined, el\)/, 'How to Play practice skips the new-match prompt');
  assert.match(src, /act === 'cpu-go'[^\n]*\n\s*playCpu\(\);/, 'Play Computer: asked right at the tap on the main menu'); for (const p of ["guardNew(() => challenge(uid, name, 'live'))", 'guardNew(() => answer(id, true))']) assert.ok(src.includes(p), p + ': a challenge sent or accepted starts a match, so it asks too (Play and Play a Friend themselves start nothing)');
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  assert.equal((main.match(/guardOnline\(/g) || []).length, 5, 'the links: Find Match and a room, at the start and while it runs (this version too old to play people: the card, else guardNew)');
  assert.match(src, /const playCpu = \(\) => guardNew\(/); assert.match(src, /export function guardOnline\(go\) \{\s*if \(!onlineBlocked\(\)\) \{ guardNew\(go\); return; \}/);
  const { renderNewAsk } = await import('../../src/ui/screens/online.js');
  const I = await import('../../src/ui/input.js');
  assert.equal(renderNewAsk(), '');
  Object.assign(state, E.newMatch(E.makeRng('na'), { games: ['ttt', 'c4', 'coins', 'hilo', 'pig', 'bs', 'hangman', 'snakes', 'wordle'] }));
  state.online = null; state.practice = null; state.winner = null; state.stats = { id: 'na1', mode: 'cpu', sent: false };
  T.quitOnBoot('reload');
  let went = 0; I.guardNew(() => { went++; }, true);
  assert.equal(went, 0, 'a new computer game: asked first');
  const html = renderNewAsk();
  assert.match(html, /Game in progress/); assert.match(html, /You have a game against the computer going\./);
  assert.match(html, /class="btn go" data-act="new-keep"[^>]*>Continue/); assert.match(html, /data-act="new-start">New game/);
  assert.match(html, /data-act="new-close" aria-label="Close"/, 'and a way out with neither');
  I.closeNewAsk();
  assert.equal(renderNewAsk(), ''); assert.equal(went, 0); assert.equal(T.holdingLocal(), true, 'closed: nothing started, the saved match still held');
  T.continueHeld();
  I.guardNew(() => { went++; }, true);
  assert.equal(went, 1, 'no saved match: straight on');
});
test('Another game opened (online, daily) puts the computer game aside; Active Games lists it, Continue brings it back, only a new local game ends it', async () => {
  const I = await import('../../src/ui/input.js');
  const { renderGames } = await import('../../src/ui/screens/games.js');
  Object.assign(state, E.newMatch(E.makeRng('pk'), { games: ['ttt', 'c4', 'coins', 'hilo', 'pig', 'bs', 'hangman', 'snakes', 'wordle'] }));
  state.online = null; state.practice = null; state.winner = null; state.stats = { id: 'pk1', mode: 'cpu', sent: false }; state.screen = 'menu';
  const sq = JSON.stringify(state.squares);
  let went = 0;
  I.guardNew(() => { went++; state.stats = { id: 'online', mode: 'mm' }; state.online = { kind: 'mm', mode: 'daily' }; state.squares = Array(9).fill(null); });
  assert.equal(went, 1, 'the daily game opens at once, no question');
  assert.equal(T.isParked(), true); assert.equal(T.holdingLocal(), true);
  assert.match(renderGames(), /data-act="continue"[\s\S]*Computer/, 'still listed in Active Games');
  state.online = null; state.screen = 'games';
  assert.equal(T.continueHeld(), true);
  assert.equal(T.isParked(), false); assert.equal(state.stats.id, 'pk1'); assert.equal(JSON.stringify(state.squares), sq, 'the computer game back as it was');
  I.guardNew(() => { went++; });
  assert.equal(T.isParked(), true, 'put aside again');
  I.guardNew(() => { went++; }, true);
  assert.equal(went, 2, 'a new computer game asks first');
  T.abandonHeld();
  assert.equal(T.isParked(), false); assert.equal(T.holdingLocal(), false, 'given up');
});
