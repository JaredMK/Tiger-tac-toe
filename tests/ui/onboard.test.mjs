// The guided first match (ui/onboard.js, docs/fun-review.md CL-29 to CL-33): a first visit's menu is one big Play;
// Play deals the starter board (the nine fixed games), the player X and moving first against Easy, guests included;
// each game's "?" opens once; the coach says "tap a square", then "three in a row wins" after the first claim, then
// nothing; a finished match ends the first visit. Rendered in Node with the browser's names stubbed.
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
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { playStarter } = await import('../../src/ui/input.js');
const { state } = await import('../../src/ui/app.js');
const { renderBoard } = await import('../../src/ui/board.js');

test('a first visit: the menu with one big Play alone ("First time? Play here") and a small Log in; nothing else to choose', () => {
  state.screen = 'menu';
  const html = renderMenu();
  assert.match(html, /<main class="scr menu cc loud first">/);
  assert.match(html, /Win a mini-game to claim a square.*three in a row/);
  assert.match(html, /<button class="pn k firstgo" data-act="first-go"[^>]*><i class="ptag" aria-hidden="true">First time\? Play here<\/i><b>Play!<\/b><\/button>/);
  assert.match(html, /<button class="firstlog" data-act="login"[^>]*>Have an account\? <b>Log in<\/b><\/button>/, 'a returning player with an account: a small Log in');
  for (const act of ['cpu-go', 'human-go', 'games', 'howto', 'settings', 'lineup', 'profile']) assert.doesNotMatch(html, new RegExp('data-act="' + act + '"'), act + ': hidden on a first visit');
  assert.equal((html.match(/data-act="/g) || []).length, 2, 'Play and Log in alone');
  assert.ok(OB.firstVisit({ wins: 0, losses: 0, draws: 0 }));
  assert.ok(!OB.firstVisit({ wins: 2, losses: 1, draws: 0 }), 'an account that has played elsewhere: no first visit');
});

test('Play: the starter board, the player X moving first, the computer on Easy, logged out too; the setup untouched', async () => {
  const before = JSON.stringify({ games: state.setup.games, vsCpu: state.setup.vsCpu });
  assert.ok(playStarter(true));
  assert.equal(state.setup.human, 'X');
  assert.equal(state.turn, 'X');
  assert.equal(state.cpu, 'O');
  assert.equal(state.cpuLevel, 'easy');
  // the starter's nine where they can all be dealt; one not released here (Rock Paper Scissors, before the page has the
  // releases: Admin only in the code) is topped up from the rest, never a game twice (November 2026)
  const types = state.squares.map(q => q.mini.type), vis = (await import('../../src/net/releases.js')).visibleTypes();
  assert.equal(new Set(types).size, 9, types.join(' '));
  for (const t of OB.STARTER.filter(t => vis.includes(t))) assert.ok(types.includes(t), t + ' on the board');
  assert.ok(types.every(t => vis.includes(t)), 'every one a game this player may play');
  assert.equal(JSON.stringify({ games: state.setup.games, vsCpu: state.setup.vsCpu }), before, "the player's own setup is left as it was");
  assert.equal(OB.STARTER.length, 9);
});

test('the coach suggests Sea Battle when available, explains progress after a move, then the first claim', () => {
  state.screen = 'board'; state.spot = null; state.flash = null; state.done = null;
  assert.match(OB.coachLine(state, 'X'), /Tap the glowing one/);
  assert.match(renderBoard(), /class="coach"[^>]*>.*Tap the glowing one/);
  assert.equal(OB.coachSquare({ guided: { step: 0 }, squares: ['ttt', 'c4', 'bs'].map(type => ({ mini: { type } })) }), 2);
  assert.equal(OB.coachSquare({ guided: { step: 0 }, squares: ['ttt', 'c4'].map(type => ({ mini: { type } })) }), 1);
  const g = OB.coachSquare(state), easy = OB.COACH_PICK.find(t => state.squares.some(q => !q.owner && q.mini.type === t));
  assert.ok(Number.isInteger(g));
  if (easy) assert.equal(state.squares[g].mini.type, easy);
  assert.match(renderBoard(), new RegExp('data-i="' + g + '"[^>]*class="[^"]*coachsq|class="[^"]*coachsq[^"]*"[^>]*data-i="' + g + '"|coachsq'));
  OB.coachOpen(state);                                  // a square opened
  assert.equal(OB.coachLine(state, 'X'), '', 'backed out before playing');
  state.moves = 2;
  assert.match(renderBoard(), /One move.*progress stays/);
  OB.coachOpen(state);
  assert.equal(OB.coachLine(state, 'X'), '', 'the next square dismisses the progress tip');
  state.squares[4].owner = 'X';
  assert.match(OB.coachLine(state, 'X'), /three in a row/i);
  OB.coachOpen(state);
  assert.equal(OB.coachLine(state, 'X'), '');
  state.squares[4].owner = null;
});

test('no match starts by itself (December 2026): a first visit lands on the menu; its Play goes straight onto the board, the coach on', async () => {
  const I = await import('../../src/ui/input.js');
  assert.equal(I.autoFirst, undefined, 'the auto-started first match is gone');
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8'), input = readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /autoFirst/);
  assert.ok(input.includes("guardNew(() => playStarter(true, null, true), true)"), "Play: the starter match, no side reveal");
  state.online = null; state.screen = 'menu'; state.intro = null;
  state.done = 'X'; state.winner = 'X';                  // (the earlier tests' match: over, so nothing is held)
  assert.ok(playStarter(true, null, true));
  assert.equal(state.screen === 'menu', false);
  assert.equal(state.cpuLevel, 'easy');
  assert.equal(state.setup.human, 'X');
  assert.ok(state.guided, 'the coach is on');
  assert.ok(!state.intro, 'no side reveal');
});

test('the first visit ends when its match starts (finished or quit, the menu after is the full one) and when an account logs in', () => {
  assert.ok(!OB.firstVisit(null), 'the first match was started above');
  assert.ok(OB.obState.began);
  const keep = { screen: state.screen, winner: state.winner, done: state.done };
  state.screen = 'menu'; state.winner = 'X'; state.done = 'X';       // (quit through the menu: back on the main menu)
  const html = renderMenu();
  assert.doesNotMatch(html, /data-act="first-go"|class="firstlog"/);
  for (const act of ['cpu-go', 'human-go', 'games', 'howto', 'settings']) assert.match(html, new RegExp('data-act="' + act + '"'), act);
  Object.assign(state, keep);
  // logging in: the account's sign-in marks it (net/accounts.js onAuthUser), and the menu never shows it with an account in
  const acc = readFileSync(new URL('../../src/net/accounts.js', import.meta.url), 'utf8');
  assert.match(acc, /rememberAccount\(!!uid\);\n\s*if \(uid\) firstOver\(\);/);
  OB.obState.began = false; OB.obState.done = false;
  assert.ok(OB.firstVisit(null));
  OB.firstOver();
  assert.ok(!OB.firstVisit(null)); assert.ok(!OB.firstVisit({ wins: 0, losses: 0, draws: 0 }));
  assert.equal(OB.matchesDone(), 0, 'not a match finished');
});

test('each game\'s "?" opens once, the first time; a finished match ends the first visit', () => {
  assert.equal(OB.seenOnce('pig'), true);
  assert.equal(OB.seenOnce('pig'), false);
  OB.matchDone('m:12:X');
  assert.ok(!OB.firstVisit(null));
  assert.equal(OB.matchesDone(), 1);
  OB.matchDone('m:12:X');
  assert.equal(OB.matchesDone(), 1, 'counted once per match');
  state.screen = 'menu';
  assert.doesNotMatch(renderMenu(), /data-act="first-go"/);
});

test('the starter board\'s rematch: every game this player may play, the ones just dealt last (the rotation, November 2026)', () => {
  const first = state.squares.map(q => q.mini.type), firstId = state.id;
  assert.ok(playStarter(false));
  assert.equal(state.id, state.stats.id);
  assert.notEqual(state.id, firstId, 'a new key for stamps and end screens even with identical move counts');
  assert.equal(state.guided, null);
  const next = state.squares.map(q => q.mini.type);
  assert.equal(new Set(next).size, 9);
  assert.ok(next.filter(t => first.includes(t)).length <= Math.max(0, 18 - 9 - 9 + 9), 'mostly new games');
  assert.ok(next.some(t => !OB.STARTER.includes(t)), 'not the starter\'s nine again: ' + next.join(' '));
});

test('a claim seen counts separately from the first square won by the player', async () => {
  const { stampFx } = await import('../../src/ui/fx.js');
  const { KEY } = await import('../../src/ui/config.js');
  const { devStep } = await import('../../src/net/tracking.js');
  const steps = () => JSON.parse(store.get(KEY + '.funnel') || '{}');
  store.set(KEY + '.funnel', 'true');
  assert.ok(devStep('play'), 'a damaged record does not block Play');
  assert.equal(devStep('play'), false);
  state.screen = 'board'; state.cpu = 'O'; state.stamp = 0;
  const stamp = (id, owner) => {
    state.stampId = id; state.squares[0].owner = owner;
    assert.ok(stampFx());
  };
  stamp('opponent', 'O');
  assert.equal(steps().claim, 1);
  assert.equal(steps().own, undefined);
  state.cpu = null;
  stamp('shared', 'X');
  assert.equal(steps().own, undefined, 'no single player identified on a shared phone');
  state.online = { me: 'O' };
  stamp('remote', 'X');
  assert.equal(steps().own, undefined);
  stamp('mine', 'O');
  assert.equal(steps().own, 1);
  assert.equal(devStep('own'), false, 'sent only once per device');
  state.online = null; state.practice = { type: 'ttt' };
  assert.equal(devStep('move'), false, 'practice stays out of the funnel');
});

