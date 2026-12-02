// Daily games on the page (net/daily.js, ui/screens/games.js): Your games (Your turn by deadline, Their turn by the last
// move, Recent with Rematch), the Play screen's section and the counts, the chooser a Challenge opens (Live or Daily), a
// daily challenge's 3 days in hours, the in-game menu (Your games, Resign), the line under the board (Next game).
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
const D = await import('../../src/net/daily.js');
const S = await import('../../src/net/social.js');
const G = await import('../../src/ui/screens/games.js');
const V = await import('../../src/ui/screens/social.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { fmtClock } = await import('../../src/ui/clock.js');
const app = await import('../../src/ui/app.js');
const { pauseMenu } = await import('../../src/ui/mini.js');
const { state } = app;
const T = Date.now(), H = 3600000;
A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
D.setDaily({
  a: { opp: 'u1', oppName: 'Sam', side: 'X', turn: 'me', dl: T + 5 * H, sq: 'X........', upd: T - H, seq: 3 },
  b: { opp: 'u2', oppName: 'Tom', side: 'O', turn: 'me', dl: T + H, sq: '.........', upd: T - 20 * H, seq: 2, miss: 1 },
  c: { opp: 'u3', oppName: 'May', side: 'X', turn: 'them', dl: T + 20 * H, sq: 'XO.......', upd: T - 2 * H, seq: 5 },
  d: { opp: 'u4', oppName: 'Bea', side: 'X', turn: null, sq: 'XXXOO....', upd: T - 30 * H, seq: 9, over: { res: 'win', how: 'line', at: T - 30 * H } },
  e: { opp: 'u5', oppName: 'Old', side: 'O', turn: null, sq: '.........', upd: T - 20 * 86400000, over: { res: 'loss', at: T - 20 * 86400000 } },
});
Object.assign(state, E.newMatch(E.makeRng('dg'), { games: ['ttt'] }), { screen: 'games', online: null });

test('the groups: my turn soonest deadline first, theirs latest move first, finished in 14 days; the count', () => {
  const g = D.dailyGroups(T);
  assert.deepEqual(g.mine.map(x => x.id), ['b', 'a']); assert.deepEqual(g.theirs.map(x => x.id), ['c']); assert.deepEqual(g.done.map(x => x.id), ['d']);
  assert.equal(D.dailyWaiting(), 2);
  assert.equal(D.leftText(5 * H + 1000), '5h left'); assert.equal(D.leftText(50 * H), '2d left'); assert.equal(D.leftText(40 * 60000), '40m left');
  assert.equal(fmtClock(23 * H + 59 * 60000), '23h 59m'); assert.equal(fmtClock(90000), '1:30');
});
test('Your games: the rows, the urgency and the miss warning, Rematch on a finished one; Play\'s section and counts', () => {
  const html = G.renderGames();
  assert.match(html, /Your turn<\/span><small>2/); assert.match(html, /Their turn<\/span><small>1/); assert.match(html, /Recent<\/span><small>1/);
  assert.ok(html.indexOf('vs Tom') < html.indexOf('vs Sam'), 'soonest deadline first');
  assert.match(html, /class="dgurg low">Your turn · (1h|59m) left/); assert.match(html, /1 miss: miss again and you lose/);
  assert.match(html, /Their turn · moved 2h ago/); assert.match(html, /You won/);
  assert.match(html, /data-act="so-chdaily" data-uid="u4" data-name="Bea"[^>]*>Rematch/);
  assert.doesNotMatch(html, /vs Old/, 'past 14 days: gone');
  assert.match(V.renderPlay(), /class="dgplay"/);
  assert.match(renderMenu(), /<b>Play<i class="sobadge" aria-label="2 waiting">2<\/i><\/b>/, 'Play counts the games waiting on me');
});
test('Play a Friend says Live or Daily at the top, and the Challenge buttons follow it; Play has Daily games always; a daily challenge reads its days in hours', () => {
  S.setSocial({ friends: { u1: { name: 'Sam' } } });
  S.setChallengeKind('live');
  let f = V.renderFriend();
  assert.match(f, /class="sokind"[^>]*>.*data-act="so-kind" data-v="live"><b>Live<\/b>.*data-act="so-kind" data-v="daily"><b>Daily<\/b>/s);
  assert.match(f, /aria-checked="true" data-act="so-kind" data-v="live"/); assert.match(f, /Live: you play now/);
  assert.match(f, /data-act="so-ch"[^>]*>Challenge</);
  S.setChallengeKind('daily');
  f = V.renderFriend();
  assert.match(f, /aria-checked="true" data-act="so-kind" data-v="daily"/); assert.match(f, /Daily: a day for each move/); assert.match(f, /data-act="games">Your games/);
  assert.match(f, /data-act="so-ch"[^>]*>Daily</, 'the buttons say what they send');
  assert.ok(f.indexOf('class="sokind"') < f.indexOf('id="sosearch"'), 'above the search');
  S.setChallengeKind('live');
  assert.match(V.renderPlay(), /data-act="games"[^>]*><i class="ptag" aria-hidden="true">a day a move<\/i><b>Daily games<i class="sobadge"/);
  S.setSocial({ chIn: { x: { from: 'u9', name: 'Kim', at: T, exp: T + 70 * H, kind: 'daily' } } });
  state.screen = 'menu';
  assert.match(V.renderChallengeBanner(), /Kim<\/b> challenges you to a daily game! <b class="sotime long" data-exp="\d+">(70h 00m|69h 5\dm)/);
  S.setSocial({});
});
test('in a daily game: the menu leaves it for Your games (Resign apart); the line under the board offers Next game', () => {
  Object.assign(state, { screen: 'board', online: { kind: 'mm', mode: 'daily', game: 'c', me: 'X', joined: true }, winner: null });
  app.setMenuOpen(true); app.setMenuStep('main');
  const m = pauseMenu();
  assert.match(m, /A day a move: this game waits for you/); assert.match(m, /data-act="daily-back">Your games/); assert.match(m, /data-act="pause-main">Resign/);
  app.setMenuStep('confirm');
  assert.match(pauseMenu(), /Resign this game\?/);
  app.setMenuOpen(false); app.setMenuStep('main');
  assert.equal(D.dailyNext().id, 'b', 'the next game waiting on me, not this one');
  state.online = null;
});
