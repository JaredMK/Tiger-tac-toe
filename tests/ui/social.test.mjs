// The Play menu's social screens (December 2026: net/social.js, ui/screens/social.js): Play a Friend signed in (the search
// as one types, never under two letters; the challenges and friend requests waiting, each with Accept, Decline and Block or
// Report behind ⋯; the challenges sent, with Cancel; the friends, each with Challenge; the code and Same phone below), the
// challenger's wait (the 5 minutes, Cancel; declined or run out said so), the incoming challenge's banner over the menus
// (never over a match), the counts on Play and Play a Friend, Challenges and blocks from Settings, the profile's actions and
// the report dialog (a reason first; Also block). Rendered in Node with the browser's names stubbed.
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
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { renderGames } = await import('../../src/ui/screens/games.js');
const { renderSettings } = await import('../../src/ui/settings.js');
const { state } = await import('../../src/ui/app.js');
const SOC = require('../../functions/socialRules.js');

const T = Date.now();
function signIn() { A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false }); }
function seed() {
  S.setSocial({ friends: { f1: { name: 'Sam' }, f2: { name: 'Priya' } }, reqs: { r1: { name: 'Maya', at: T } }, out: { o1: true }, blocks: { b1: { name: 'Troll' } },
    chIn: { c1: { from: 'u7', name: 'Alex', at: T, exp: T + 120000 }, c0: { from: 'u8', name: 'Old', at: T - 400000, exp: T - 100000 } },
    chOut: { k1: { to: 'f2', name: 'Priya', at: T, exp: T + 200000, status: 'pending' }, k2: { to: 'f1', name: 'Sam', at: T, exp: T + 200000, status: 'declined' } }, privacy: 'friends' });
}
const acts = html => [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
Object.assign(state, E.newMatch(E.makeRng('soc'), { games: ['ttt'] }), { screen: 'friend', online: null });

test('the page and the server agree: 5 minutes a challenge, two letters to search, the same reasons to report', () => {
  assert.equal(S.CHALLENGE_MS, SOC.CHALLENGE_MS); assert.equal(S.CHALLENGE_MS, 5 * 60 * 1000);
  assert.equal(S.SEARCH_MIN, SOC.SEARCH_MIN);
  assert.deepEqual(S.REPORT_WHY.map(r => r[0]).sort(), Object.keys(SOC.REPORT_WHY).sort());
  assert.deepEqual(S.PRIVACY.map(p => p[0]), SOC.PRIVACY);
});

test('Challenge a friend, signed in: the search, the friend requests, the sent ones, the friends; the challenges to answer on Active Games', () => {
  signIn(); seed();
  const html = V.renderFriend();
  assert.match(html, /id="sosearch"/);
  assert.doesNotMatch(html, /challenges you/, 'the challenges to answer are on Active Games (December 2026)');
  const games = renderGames();
  assert.match(games, /<span>Challenges<\/span>[\s\S]*Alex<\/button><small class="sosub">challenges you/);
  assert.doesNotMatch(games, />Old</, 'a challenge past its 5 minutes is gone');
  for (const a of ['so-yes', 'so-no', 'so-more']) assert.ok(acts(games).includes(a), a + ' on Active Games');
  assert.match(html, /Maya<\/button><small class="sosub">wants to be friends/);
  assert.match(html, /Priya<\/button><small class="sosub">waiting/, 'my challenge to Priya, still pending');
  assert.doesNotMatch(html, /Sam<\/button><small class="sosub">waiting/, 'a declined one is not waiting');
  for (const a of ['so-more', 'so-fyes', 'so-fno', 'so-cancel', 'so-ch']) assert.ok(acts(html).includes(a), a);
  for (const a of ['host', 'join-go', 'same-go']) assert.ok(!acts(html).includes(a), a + ': on Play Human, not here');
  assert.ok(html.indexOf('id="sosearch"') < html.indexOf('Waiting for you') && html.indexOf('Waiting for you') < html.indexOf('<span>Friends</span>') && html.indexOf('<span>Friends</span>') > 0, 'in that order');
});

test('the search: nothing under two letters; results with Challenge and Add, or Friend / Requested', () => {
  signIn(); seed();
  S.searchInput('s');
  assert.equal(S.search.users, null); assert.equal(S.search.busy, false);
  Object.assign(S.search, { q: 'pr', busy: false, users: [{ uid: 'f2', name: 'Priya' }, { uid: 'o1', name: 'Oscar' }, { uid: 'n1', name: 'Pru' }], msg: '' });
  const res = V.renderFriend().split('class="sores"')[1].split('</div></div>')[0];
  assert.match(res, /Priya[\s\S]*so-ch[\s\S]*<span class="sotag">Friend<\/span>/);
  assert.match(res, /Oscar[\s\S]*<span class="sotag">Requested<\/span>/);
  assert.match(res, /Pru[\s\S]*data-act="so-add"/);
  Object.assign(S.search, { q: '', users: null });
});

test('the counts: Active Games counts the challenges to answer (and opens for them alone); Play Human and its Challenge a friend the friend requests', () => {
  signIn(); seed();
  assert.equal(S.inboxCount(), 2);
  assert.match(renderMenu(), /data-act="games"[^>]*>.*?<b>Active Games<i class="sobadge" aria-label="1 waiting">1<\/i><\/b>/s);
  assert.doesNotMatch(renderMenu(), /data-act="games"[^>]*disabled/, 'a challenge alone opens Active Games');
  assert.match(renderMenu(), /data-act="human-go"[^>]*>.*?<b>Play Human<i class="sobadge" aria-label="1 waiting">1<\/i><\/b>/s);
  assert.match(V.renderHuman(), /data-act="friend-go"[^>]*>.*?<b>Challenge a friend<i class="sobadge" aria-label="1 waiting">1<\/i><\/b>/s);
});
test('a daily challenge already waiting on a player: Sent in place of Daily, no second one sent', async () => {
  signIn(); seed();
  S.setChallengeKind('daily');
  S.setSocial(Object.assign({}, S.social, { chOut: { k3: { to: 'f1', name: 'Sam', at: T, exp: T + 86400000, status: 'pending', kind: 'daily' } } }));
  const html = V.renderFriend();
  assert.match(html, /Sam<\/button><span class="sobtns"><span class="sotag sosent"[^>]*>Sent<\/span>/);
  assert.match(html, /Priya<\/button><span class="sobtns"><button class="pk sopill go" data-act="so-ch"/);
  assert.doesNotMatch(V.profileActions('f1', 'Sam'), /data-act="so-ch"/);
  await S.challenge('f1', 'Sam', 'daily');
  assert.match(S.note, /already waiting/);
  S.setChallengeKind('live'); assert.match(V.profileActions('f1', 'Sam'), /data-act="so-ch"/, 'a live challenge is its own');
  seed();
});

test('the banner: the first live challenge over the menus, with its clock, Accept, Decline and More; never in a match or on Play a Friend', () => {
  signIn(); seed();
  state.screen = 'menu'; state.online = null;
  const b = V.renderChallengeBanner();
  assert.match(b, /class="chban"/); assert.match(b, /<b>Alex<\/b> challenges you!/); assert.match(b, /class="sotime" data-exp="\d+">[0-2]:\d\d</);
  assert.deepEqual(acts(b), ['so-yes', 'so-no', 'games']);
  state.screen = 'games'; assert.equal(V.renderChallengeBanner(), '', 'Active Games lists it itself');
  state.screen = 'board'; assert.equal(V.renderChallengeBanner(), '', 'never over a match');
  state.screen = 'menu'; state.online = { role: 'host', code: 'ABCDE' }; assert.equal(V.renderChallengeBanner(), '', 'never in an online room');
  state.online = null;
  A.setAcct({ user: null, profile: null, active: null, ready: true }); assert.equal(V.renderChallengeBanner(), '', 'a guest has none');
});

test('the challenger waits: the 5 minutes count down with Cancel; declined, run out or refused say so with OK', () => {
  signIn(); seed();
  S.setSent({ id: 'k1', to: 'f2', name: 'Priya', exp: T + 299000, state: 'pending' });
  let html = V.renderChallenge();
  assert.match(html, /Waiting for <b>Priya<\/b>/); assert.match(html, /class="sotime" data-exp/); assert.deepEqual(acts(html), ['so-unsend']);
  S.sentTick(T + 300000);
  assert.equal(S.sent.state, 'expired');
  html = V.renderChallenge(); assert.match(html, /No answer from Priya/); assert.ok(acts(html).includes('so-done'));
  S.setSent({ id: 'k2', to: 'f1', name: 'Sam', exp: T, state: 'declined' }); assert.match(V.renderChallenge(), /Sam declined/);
  S.setSent({ to: 'x', name: 'Zed', exp: T, state: 'error', msg: "Zed only takes challenges from friends." }); assert.match(V.renderChallenge(), /only takes challenges from friends/);
  S.setSent(null);
});

test('Settings: one Challenges row (Settings still fits one screen); its screen picks who may challenge and lists the blocked players with Unblock', () => {
  signIn(); seed();
  const set = renderSettings();
  assert.match(set, /aria-label="Challenges"[\s\S]*data-act="so-blocked"[^>]*>Friends ›</);
  const pr = V.renderBlocked();
  assert.deepEqual(acts(pr).filter(a => a === 'so-privacy').length, 3);
  assert.match(pr, /aria-checked="true" data-act="so-privacy" data-v="friends"/);
  assert.match(pr, /Troll[\s\S]*data-act="so-unblock"/);
});

test('another player\'s profile: Challenge, Add friend (or Remove), Block, Report; a blocked player: Unblock and Report alone; none on my own', () => {
  signIn(); seed();
  assert.deepEqual(acts(V.profileActions('u5', 'Kim')), ['so-ch', 'so-add', 'so-block', 'so-report']);
  assert.deepEqual(acts(V.profileActions('f1', 'Sam')), ['so-ch', 'so-unfriend', 'so-block', 'so-report']);
  assert.deepEqual(acts(V.profileActions('r1', 'Maya')), ['so-ch', 'so-fyes', 'so-block', 'so-report']);
  assert.deepEqual(acts(V.profileActions('b1', 'Troll')), ['so-unblock', 'so-report']);
  assert.equal(V.profileActions('me', 'Jared'), '');
});

test('the report dialog: a reason before Send, a note, Also block; then Thanks', () => {
  signIn(); seed();
  S.reportOpen('u7', 'Alex', 'challenge', 'c1');
  let html = V.renderReport();
  assert.match(html, /Report Alex/);
  assert.match(html, /data-act="so-repsend" disabled/, 'no reason yet: Send is off');
  assert.equal((html.match(/data-act="so-why"/g) || []).length, 4);
  S.reportSet('why', 'harassment'); S.reportSet('block', true);
  html = V.renderReport();
  assert.doesNotMatch(html, /data-act="so-repsend" disabled/);
  assert.match(html, /data-act="so-repblock" checked/);
  S.reportFor.state = 'done';
  assert.match(V.renderReport(), /Thanks[\s\S]*Alex is blocked/);
  S.reportClose(); assert.equal(V.renderReport(), '');
});

test('a guest\'s Challenge a friend: Log in to find friends (no search)', () => {
  A.setAcct({ user: null, profile: null, active: null, ready: true });
  const html = V.renderFriend();
  assert.ok(acts(html).includes('so-login'));
  assert.doesNotMatch(html, /sosearch|Waiting for you|<span>Friends<\/span>/);
});
