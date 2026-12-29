// Out of lineup (December 2026, Jared): games that were in the lineup and left it. Everyone sees them in the Game lineup
// (a Premium star); only a premium member plays them: their Playtest, Play Computer's checklist and the friend set, in a
// group of their own and off until picked. Rendered in Node with the browser's names stubbed.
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
const R = await import('../../src/net/releases.js');
R.setPremiumSale(1);   // (paid Premium is open)
const LU = await import('../../src/ui/lineup.js');
const { renderGameSheet, setupTypes, gmap, renderSetup } = await import('../../src/ui/screens/setup.js');
const V = await import('../../src/ui/screens/social.js');
const S = await import('../../src/net/social.js');
const { state, setAdvOpen } = await import('../../src/ui/app.js');

A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false });
S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {}, privacy: 'everyone' });
Object.assign(state, E.newMatch(E.makeRng('vault'), { games: ['ttt'] }), { screen: 'menu', online: null });
R.setReleases({ ttt: false });
R.setOutLineup({ ttt: 1000 });

test('the Game lineup: an Out of lineup section once premium shows, for members and not', () => {
  R.setPremiumLive(false);
  LU.setLineupOpen(true);
  assert.doesNotMatch(LU.renderLineup('menu'), /Out of lineup/, 'premium hidden: no section');
  R.setPremiumLive(true);
  const page = LU.renderLineup('menu');
  assert.match(page, /<h2 class="cap luh">Out of lineup<\/h2>/);
  assert.match(page, /data-lu="o:ttt"/);
  assert.match(page, /class="pstar luprem"[^>]*aria-label="Premium"/);
  assert.match(page, /data-act="lineup-out" data-t="ttt"/, 'a Playtest for anyone: a member plays, anyone else is asked to go premium');
  assert.doesNotMatch(page, /data-lu="r:ttt"/, 'not in rotation');
  assert.equal(LU.lineupCanPlay('ttt'), false, 'not a member: no playtest');
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  assert.equal(LU.lineupCanPlay('ttt'), true, 'a member: playtest');
  A.acct.premium = null;
  A.acct.admin = true;
  assert.equal(LU.lineupCanPlay('ttt'), true, 'the admin: playtest (December 2026, Jared: it did nothing for him)');
  A.acct.admin = false;
  LU.setLineupOpen(false);
});

test('Playtest on an out-of-lineup card starts the practice match (a member, the admin)', async () => {
  const { practiceStart } = await import('../../src/ui/explainer.js');
  R.setPremiumLive(true);
  for (const who of ['member', 'admin']) {
    if (who === 'member') A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 }); else { A.acct.premium = null; A.acct.admin = true; }
    Object.assign(state, { screen: 'menu', online: null, practice: null });
    LU.setLineupOpen(true); LU.renderLineup('menu');
    LU.flipCard({ dataset: { lu: 'o:ttt' }, closest: () => null });
    assert.equal(LU.flippedCard(), 'o:ttt');
    await practiceStart('ttt', 'lineup');
    assert.equal(state.practice?.type, 'ttt', who + ': a practice of the game');
    assert.equal(state.practice?.from, 'lineup');
    if (LU.flippedCard()) LU.flipCard({ dataset: { lu: LU.flippedCard() }, closest: () => null });
    state.practice = null; state.screen = 'menu';
  }
  A.acct.premium = null; A.acct.admin = false;
  LU.setLineupOpen(false);
});

test('setups: a member sees out-of-lineup games in their own group, off until picked; a free player never', () => {
  R.setPremiumLive(true);
  state.screen = 'setup'; state.setup.vs = 'cpu';
  assert.ok(!R.visibleTypes().includes('ttt'), 'free: not in the checklist');
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  assert.ok(R.visibleTypes().includes('ttt') && setupTypes().includes('ttt'));
  state.setup.games = { ttt: false }; state.setup.gseen = [];
  renderSetup();
  assert.ok(!state.setup.games.ttt, 'Play Computer: a newly seen out-of-lineup game is not turned on');
  setAdvOpen(true); renderSetup();
  const sheet = renderGameSheet();
  assert.match(sheet, /<div class="gvhead"><i class="cap">Out of lineup<\/i><i class="pstar vlt".*?<\/i><\/div><div class="games gvault">.*data-t="ttt"/s);
  state.screen = 'friend'; state.setup.foff = []; state.setup.fon = [];
  assert.ok(!R.friendPick().includes('ttt') && gmap().ttt === false, 'the friend set: off until picked');
  state.setup.fon = ['ttt'];
  assert.ok(R.friendPick().includes('ttt'));
  V.renderFriend();
  setAdvOpen(false);
  A.acct.premium = null;
  assert.ok(!R.friendPick().includes('ttt'), 'premium gone: gone from the set');
  R.setPremiumLive(false);
});

test('a rematch never deals a game that left the lineup, for the admin and a member, unless it is picked', () => {
  R.setPremiumLive(true);
  const pool = R.friendTypes().filter(t => !['ttt', 'gems'].includes(t)).slice(0, 9), all = ['ttt', ...pool];
  R.setReleases({ ...Object.fromEntries(pool.map(t => [t, true])), gems: true, ttt: false });
  R.setReleaseAt({ gems: 5 });
  for (const who of ['member', 'admin']) {
    if (who === 'member') A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 }); else { A.acct.premium = null; A.acct.admin = true; }
    state.setup.foff = []; state.setup.fon = [];
    assert.deepEqual(R.rematchPick(all), [...pool, 'gems'], who + ': the one that left is out, the one that came in is in');
    assert.deepEqual(R.rematchPick(['ttt', ...pool.slice(0, 8)]), [...pool.slice(0, 8), 'gems'], who + ': still nine');
    state.setup.foff = ['gems'];
    assert.equal(R.rematchPick(['ttt', ...pool.slice(0, 8)]), null, who + ': eight left: the friend set');
    state.setup.fon = ['ttt'];
    assert.deepEqual(R.rematchPick(all), all, who + ': picked among the out-of-lineup games: kept');
  }
  A.acct.premium = null; A.acct.admin = false; state.setup.foff = []; state.setup.fon = [];
  R.setPremiumLive(false);
});
