// A player's stats page (ui/screens/statspage.js) on their profile: the record (Online, vs Computer, All), the mini-games
// (most and least played, best and worst, every game on a tap), the board heat map with the openers, the highlights; the
// same for my own and for anyone's (their public profile carries the vs Computer record and the numbers now).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const A = await import('../../src/net/accounts.js');
const P = await import('../../src/ui/screens/profile.js');
const SP = await import('../../src/ui/screens/statspage.js');
const { state } = await import('../../src/ui/app.js');

const own = ['X', 'X', 'X', null, 'O', null, null, null, 'O'];
const ps = [1, 2, 3, 4].reduce((s, k) => E.addEntry(s, { at: k, res: k < 4 ? 'win' : 'loss', side: 'X', own, pf: k > 1 ? { o: 4, fw: 0, d: k === 3 ? 2 : 0, m: k === 2 ? 1 : 0 } : null }), null);
const user = { username: 'Sam', joined: 1, wins: 3, losses: 1, draws: 0, friend: { wins: 0, losses: 0, draws: 0 }, minis: { ttt: { won: 6, lost: 1 }, c4: { won: 1, lost: 5 }, hilo: { won: 1, lost: 0 } }, local: { wins: 2, losses: 0, draws: 0 }, lminis: { ttt: { won: 2, lost: 0 } }, ps };
Object.assign(state, E.newMatch(E.makeRng('sp'), { games: ['ttt'] }), { screen: 'profile', online: null });

test('someone else\'s stats page: the record over all games, the mini-games picked out, the heat map, the openers, the highlights', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
  P.setProf({ uid: 'u2', own: false, user, view: 'all', back: 'menu' });
  const html = P.renderProfile();
  assert.match(html, /<b>5-1-0<\/b>/, 'Online 3-1-0 and vs Computer 2-0-0');
  assert.match(html, /data-act="pview" data-v="local"/, 'their vs Computer record can be picked out too');
  assert.match(html, /<small>Most played<\/small>.*?<b>Tic-Tac-Toe<\/b><span>9 squares<\/span>/s);
  assert.match(html, /<small>Best<\/small>.*?<b>Tic-Tac-Toe<\/b><span>89% won<\/span>/s);
  assert.match(html, /<small>Worst<\/small>.*?<b>Four in a Row<\/b><span>17% won<\/span>/s);
  assert.match(html, /<small>Least played<\/small>.*?<b>Higher\/Lower<\/b>/s);
  assert.equal((html.match(/class="sthc/g) || []).length, 9, 'nine squares');
  assert.match(html, /aria-label="top left: 100% won of 4"/);
  assert.match(html, /aria-label="centre: 0% won of 4"[^>]*>[\s\S]*?Opens<\/i>/, 'the centre: always lost here, always opened first');
  assert.match(html, /Opens with<\/b> centre <small>\(100% of 3 matches\)/);
  assert.match(html, /Wins first<\/b> top left/);
  assert.match(html, /<small>Comebacks<\/small><b class="stbig">1<\/b><span>wins from 1 time behind<\/span>/);
  assert.match(html, /<small>Match point<\/small><b class="stbig">100%<\/b><span>1 of 1 closed out<\/span>/);
  assert.match(html, /<small>Win streak<\/small><b class="stbig">3<\/b><span>best · now 0<\/span>/);
  assert.match(html, /Game history and opponents are private/);
});
test('every mini-game on a tap; nothing played yet says so', () => {
  SP.toggleAllMinis();
  const html = P.renderProfile();
  assert.equal((html.match(/class="strow"/g) || []).length, 3);
  SP.toggleAllMinis();
  P.setProf({ uid: 'u3', own: false, user: { username: 'New', joined: 1 }, view: 'all', back: 'menu' });
  const fresh = P.renderProfile();
  assert.match(fresh, /No squares finished yet/); assert.match(fresh, /No matches yet/);
  assert.doesNotMatch(fresh, /class="sthm"/);
});
test('my own: the same sections, from my account and my vs Computer stats', () => {
  P.setProf({ uid: 'me', own: true, user: Object.assign({}, user, { local: undefined, lminis: undefined }), local: { wins: 2, losses: 0, draws: 0, minis: { ttt: { won: 2, lost: 0 } } }, hist: [], opps: [], view: 'all', back: 'menu' });
  const html = P.renderProfile();
  assert.match(html, /<b>5-1-0<\/b>/);
  assert.match(html, /class="sthm"/); assert.match(html, /Top opponents/);
});
