// The leaderboard (December 2026): its rules (src/core/leaderboard.js: the week, the tally, the rows, the ranking), the
// back-fill's replay (scripts/backfill-leaderboard.js), its screen (ui/screens/leaderboard.js) and the trophy on the menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const L = await import('../../src/core/leaderboard.js');
const B = require('../../scripts/backfill-leaderboard.js');
const A = await import('../../src/net/accounts.js');
const LS = await import('../../src/ui/screens/leaderboard.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { state } = await import('../../src/ui/app.js');
const R = await import('../../src/net/releases.js');
const { applyAccountPrefs, renderSettings } = await import('../../src/ui/settings.js');

const D = 86400000;
const MON = Date.UTC(2026, 11, 14, 5, 0);   // Monday 14 December 2026, 00:00 in New York

test('the week turns over at midnight starting Monday, New York time', () => {
  assert.equal(L.lbWeek(MON - 1000), '2026-W50');
  assert.equal(L.lbWeek(MON + 1000), '2026-W51');
  assert.equal(L.lbDaysLeft(MON - 3 * 3600000), 1, 'Sunday evening: tonight');
  assert.equal(L.lbDaysLeft(MON - D - 3 * 3600000), 2, 'Saturday');
  assert.equal(L.lbDaysLeft(MON + 3600000), 7, 'Monday');
  assert.equal(L.lbWeekRange(MON + 3600000), L.lbWeekRange(MON + 6 * D + 20 * 3600000), 'one week, Monday to Sunday');
  assert.notEqual(L.lbWeekRange(MON - 3 * 3600000), L.lbWeekRange(MON + 3600000), 'Sunday night is last week');
  assert.equal(L.lbWeekRange(Date.UTC(2026, 11, 15, 17)), '12/14 – 12/20');
  assert.equal(L.lbWeekRange(Date.UTC(2026, 11, 30, 17)), '12/28 – 1/3', 'across the new year');
  assert.equal(L.lbPairKey('b', 'a'), L.lbPairKey('a', 'b'));
});

test('a player\'s tally: the week starts over, the games and rating carry on; listed on All time from the first game', () => {
  let m = null;
  assert.equal(L.lbRows('Sam', m, true, MON).all, null, 'no game: not listed');
  assert.deepEqual(L.lbRows('Sam', L.lbMineAfter(null, 'win', 1016, MON), true, MON + 1).all, { name: 'Sam', elo: 1016, n: 1, at: MON }, 'one game: listed');
  for (let i = 0; i < 4; i++) m = L.lbMineAfter(m, i ? 'win' : 'loss', 1010 + i, MON - D + i);
  assert.deepEqual([m.wk, m.w, m.l, m.d, m.n, m.elo], ['2026-W50', 3, 1, 0, 4, 1013]);
  m = L.lbMineAfter(m, 'draw', 1012, MON + 10);
  assert.deepEqual([m.wk, m.w, m.l, m.d, m.n], ['2026-W51', 0, 0, 1, 5], 'a new week');
  const rows = L.lbRows('Sam', m, true, MON + 20);
  assert.deepEqual(rows.all, { name: 'Sam', elo: 1012, n: 5, at: MON + 10 });
  assert.deepEqual(rows.week, { name: 'Sam', w: 0, l: 0, d: 1 });
  assert.equal(L.lbRows('Sam', m, true, MON + 8 * D).week, null, 'a week later: no row this week');
  assert.deepEqual(L.lbRows('Sam', m, false, MON + 20), { all: null, week: null }, 'hidden: no rows');
});

test('the admin\'s weekly limit (admin/config/lb/cap): none by default; a whole number 1 to 50, anything else none', () => {
  assert.equal(L.LB_CAP, 0);
  for (const [v, want] of [[undefined, 0], [null, 0], [0, 0], [3, 3], [50, 50], [51, 0], [2.5, 0], ['3', 0], [-1, 0]]) assert.equal(L.lbCapOf(v), want, String(v));
});
test('the ranking: All time by rating, the idle and the new left out; This week by wins, then fewer losses; ties share', () => {
  const t = MON;
  const all = L.lbRank({ a: { name: 'A', elo: 1100, n: 9, at: t - D }, b: { name: 'B', elo: 1200, n: 9, at: t - 31 * D }, c: { name: 'C', elo: 1300, n: 1, at: t }, d: { name: 'D', elo: 1100, n: 5, at: t }, e: { name: 'E', elo: 1500, n: 0, at: t } }, 'all', t);
  assert.deepEqual(all.map(r => [r.uid, r.rank]), [['c', 1], ['a', 2], ['d', 2]], 'one rated game is enough; 30 days idle and no game left out');
  const wk = L.lbRank({ a: { name: 'A', w: 3, l: 2 }, b: { name: 'B', w: 3, l: 0 }, c: { name: 'C', w: 1 }, e: { name: 'E', w: 0, l: 0, d: 0 } }, 'week', t);
  assert.deepEqual(wk.map(r => [r.uid, r.rank]), [['b', 1], ['a', 2], ['c', 3]]);
});

test('This week\'s win rate: whole percent of games played, draws counted', () => {
  assert.equal(L.lbPct({ w: 2, l: 1 }), 67);
  assert.equal(L.lbPct({ w: 1, l: 1, d: 2 }), 25);
  assert.equal(L.lbPct({ w: 0, l: 3 }), 0);
  assert.equal(L.lbPct({}), null);
});
test('the back-fill: every game between two accounts once, oldest first, no bots; every game counts unless the admin set a weekly limit', () => {
  const g = (id, me, opp, res, at, mode = 'daily') => [id, { mode, side: 'X', opponent: { uid: opp }, result: res, date: at }];
  const hist = {
    a: Object.fromEntries([g('g1', 'a', 'b', 'win', MON + 1), g('g2', 'a', 'b', 'win', MON + 2), g('g3', 'a', 'b', 'win', MON + 3), g('g4', 'a', 'b', 'win', MON + 4), g('bot', 'a', 'b', 'win', MON + 5, 'match'), g('g5', 'a', 'z', 'win', MON + 6)]),
    b: Object.fromEntries([['g1', { mode: 'daily', side: 'O', opponent: { uid: 'a' }, result: 'loss', date: MON + 1 }]]),
  };
  const games = B.gamesOf(hist, new Set(['a', 'b']), new Set(['bot']));
  assert.deepEqual(games.map(x => x.id), ['g1', 'g2', 'g3', 'g4'], 'once each, the bot game and the guest left out');
  const all = B.replay(games, L, MON + 10);
  assert.equal(all.mine.a.n, 4, 'no limit by default: every game counts');
  assert.deepEqual(all.pairs, { a_b: 4 });
  const r = B.replay(games, L, MON + 10, 3);
  assert.equal(r.mine.a.n, 3, 'a limit of 3: the fourth game against b this week is not counted');
  assert.equal(r.mine.a.w, 3); assert.equal(r.mine.b.l, 3);
  assert.ok(r.skill.a > 1000 && r.skill.b < 1000 && r.skill.a + r.skill.b === 2000);
  assert.deepEqual(r.pairs, { a_b: 3 });
});

test('All time and This week have separate lists, each with a pinned profile even when you rank in the top', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Me' }, active: null, ready: true });
  state.screen = 'leaderboard';
  const mine = { n: 9, elo: 1234, at: MON };
  const all = L.lbRank({ me: { name: 'Me', ...mine } }, 'all', MON);
  const rows = { me: { name: 'Me', w: 1, l: 5, d: 0 } };
  for (let i = 0; i < 60; i++) rows['u' + i] = { name: 'P' + i, w: 100 - i, l: 0, d: 0 };
  LS.setLb({ all, week: L.lbRank(rows, 'week', MON), mine, error: null, at: MON });
  const html = LS.renderLeaderboard();
  const panels = html.match(/<section\b[^>]*\blbpanel\b[^>]*>[\s\S]*?<\/section>/g) || [];
  assert.equal(panels.length, 2);
  const [ratings, weekly] = panels;
  assert.match(ratings, /<h2[^>]*id="lb-title-all"[^>]*>All time<\/h2>/);
  assert.match(weekly, /<h2[^>]*id="lb-title-week"[^>]*>This week<\/h2>/);
  assert.deepEqual(html.match(/data-keep-scroll="leaderboard-[^"]+"/g), ['data-keep-scroll="leaderboard-all"', 'data-keep-scroll="leaderboard-week"']);
  const profiles = panel => panel.match(/<button [^>]*data-act="profile"[^>]*>[\s\S]*?<\/button>/g) || [];
  const rated = profiles(ratings), wins = profiles(weekly);
  for (const panel of panels) {
    const pinned = panel.match(/<\/div>\s*<div class="lbme">\s*(<button [\s\S]*?<\/button>)/)?.[1];
    assert.ok(pinned, 'my own row below each list');
    assert.equal(pinned, profiles(panel).at(-1));
    assert.match(pinned, /class="lbr me"/);
    assert.match(pinned, />You</);
    assert.match(pinned, /data-uid="me"/);
    assert.match(pinned, /data-name="Me"/);
  }
  assert.equal(rated.length, 2, 'my top rating stays in the list as well as below it');
  assert.match(rated[0], />Me</, 'the list itself shows my username');
  for (const row of rated) {
    assert.match(row, /data-uid="me"[^>]*data-name="Me"/);
    assert.match(row, /aria-label="Number 1, Me \(you\): rating 1234, 9 games/);
    assert.match(row, /<b class="lbfig">1,234<\/b>/);
  }
  assert.doesNotMatch(ratings, /lbpct/);
  assert.equal(wins.length, L.LB_TOP + 1, 'only the top weekly rows plus my own rank below the cutoff');
  assert.match(wins[0], /data-uid="u0"[^>]*data-name="P0"/);
  assert.match(wins[0], /<b class="lbfig">100<small class="lbpct">100%<\/small><\/b>/);
  assert.match(wins.at(-1), /aria-label="Number 61, Me \(you\): 1 wins, 5 losses, 0 draws, 17% won/);
  assert.match(wins.at(-1), /<b class="lbfig">1<small class="lbpct">17%<\/small><\/b>/);
  assert.ok(weekly.includes('Wins · ' + L.lbWeekRange(MON)), 'the dates belong to the weekly list');
  assert.match(ratings, />Rating</);
  assert.match(ratings, /last 30 days/);
  LS.setLb(null);
});

test('empty leaderboards explain how to qualify, with one sign-in prompt for guests', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Me' }, active: null, ready: true });
  state.screen = 'leaderboard';
  const lb = { all: [], week: [], mine: { n: 0, elo: 1000, at: MON }, error: null, at: MON };
  LS.setLb(lb);
  const html = LS.renderLeaderboard();
  assert.match(html, /Nobody has a rating yet/);
  assert.match(html, /Play a game against people to appear here/);
  assert.match(html, /Play someone this week to get on the board/);
  lb.mine = { n: 9, elo: 1234, at: MON - 40 * D };
  assert.match(LS.renderLeaderboard(), /Your rating is 1234\. Play a game against someone to get back on the board/);
  applyAccountPrefs({ lb: false });
  const hidden = LS.renderLeaderboard();
  applyAccountPrefs({ lb: true });
  assert.equal((hidden.match(/hidden from the leaderboard/g) || []).length, 1);
  assert.doesNotMatch(hidden, /Your rating|Play someone this week/);
  A.setAcct({ user: null, profile: null, active: null, ready: true });
  const guest = LS.renderLeaderboard();
  assert.equal((guest.match(/data-act="login"/g) || []).length, 1);
  assert.doesNotMatch(guest, /Your rating|Play someone this week/);
  LS.setLb(null);
});

test('the trophy on the main menu, a small Ranks tile; never on a first visit', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Me' }, active: null, ready: true });
  Object.assign(state, { screen: 'menu' });
  R.setLbLive(true);
  const html = renderMenu();
  assert.match(html, /<button class="pn w mut mrank lbbtn" data-act="leaderboard"[^>]*aria-label="Leaderboard">.*?<b>Ranks<\/b>/s);
});

test('the admin\'s launch switch (features/leaderboard): hidden from players until launched, the admin sees it always', async () => {
  const me = { user: { uid: 'me', email: '' }, profile: { username: 'Me' }, active: null, ready: true };
  A.setAcct(me);
  R.setLbLive(false);
  Object.assign(state, { screen: 'menu' });
  assert.doesNotMatch(renderMenu(), /lbbtn/, 'no trophy');
  state.screen = 'settings';
  assert.doesNotMatch(renderSettings(), /lbset/, 'no Settings row');
  await LS.openLeaderboard();
  assert.equal(state.screen, 'menu', 'the screen cannot be opened');
  A.setAcct(Object.assign({}, me, { admin: true }));
  state.screen = 'menu';
  assert.match(renderMenu(), /lbbtn/, 'the admin sees it while hidden');
  assert.match(renderSettings(), /lbset/);
  A.setAcct(me);
  R.setLbLive(true);
  assert.match(renderMenu(), /lbbtn/, 'launched: everyone');
  assert.match(renderSettings(), /lbset/);
  state.screen = 'leaderboard';
  R.setLbLive(false);
  assert.equal(state.screen, 'menu', 'hidden while open: back to the menu');
});
