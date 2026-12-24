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
  assert.match(html, /Search by username/);
  assert.match(html, /<h3 class="mkh">Sent<\/h3>[^]*Priya[^]*data-act="so-cancel"/, 'the challenges sent, with Cancel');
  assert.doesNotMatch(html, /challenges you/, 'the challenges to answer are on Active Games (December 2026)');
  const games = renderGames();
  assert.match(games, /<span>Challenges<\/span>[\s\S]*Alex<\/button><small class="sosub">challenges you/);
  assert.doesNotMatch(games, />Old</, 'a challenge past its 5 minutes is gone');
  assert.match(games, /<span>Their turn<\/span><b class="dgnum w"[^>]*>\d+<\/b><\/h3><div class="dglist"><div class="dgrow dgseek dgsent">[^]*vs Priya[^]*Challenge sent · waiting to accept[^]*data-act="so-cancel"/, 'my challenge waiting to be accepted, under Their turn with Cancel');
  assert.doesNotMatch(games, /vs Sam/, 'a declined one is not waiting');
  assert.doesNotMatch(games, /<span>(Your turn|Their turn|Challenges)<\/span><small>/, 'no small counts at the right of the headers');
  for (const a of ['so-yes', 'so-no', 'so-more']) assert.ok(acts(games).includes(a), a + ' on Active Games');
  assert.doesNotMatch(html, /wants to be friends|Waiting for you/, 'friend requests are on the account page (December 2026)');
  assert.match(V.friendRequests(), /<span>Friend requests<\/span><small>1<\/small>[^]*Maya<\/button><small class="sosub">wants to be friends/);
  for (const a of ['so-fyes', 'so-fno', 'so-more']) assert.ok(acts(V.friendRequests()).includes(a), a + ' on the account page');
  assert.match(html, /Priya<\/button><small class="sosub">waiting/, 'my challenge to Priya, still pending');
  assert.doesNotMatch(html, /Sam<\/button><small class="sosub">waiting/, 'a declined one is not waiting');
  for (const a of ['so-cancel', 'so-ch']) assert.ok(acts(html).includes(a), a);
  for (const a of ['host', 'join-go', 'same-go']) assert.ok(!acts(html).includes(a), a + ': on Play Human, not here');
  const at = ['data-act="adv"', '>Friends</h3>', 'id="sosearch"', 'data-act="host-share"', '>Sent</h3>'].map(s => html.indexOf(s));
  assert.ok(at[0] > 0 && at.every((n, k) => !k || n > at[k - 1]), 'the games to draw from, friends, the search, the invite, the challenges sent');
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
  assert.match(renderMenu(), /data-act="games"[^>]*>.*?<b>All games<i class="sobadge" aria-label="1 waiting">1<\/i><\/b>/s);
  assert.match(renderMenu(), /class="mgrow mgall" data-act="games"/, 'a challenge alone shows My games');
  assert.match(renderMenu(), /data-act="profile" aria-label="Your profile: Jared, 1 friend request"><span>Jared<\/span><i class="sobadge chipb" aria-hidden="true">1<\/i>/, 'the friend request: counted on the name');
  assert.doesNotMatch(renderMenu(), /<b>Friend<\/b><i class="sobadge"/); assert.doesNotMatch(V.renderHuman(), /<b>Challenge a friend<i class="sobadge"/);
});
test('a daily challenge already waiting on a player: Sent in place of Challenge, no second one sent', async () => {
  signIn(); seed();
  S.setSocial(Object.assign({}, S.social, { chOut: { k3: { to: 'f1', name: 'Sam', at: T, exp: T + 86400000, status: 'pending', kind: 'daily' } } }));
  const html = V.renderFriend();
  assert.match(html, /Sam<\/button><span class="sobtns"><button class="pk sopill sosent" disabled[^>]*>Sent<\/button>/);
  assert.match(html, /Priya<\/button><span class="sobtns"><button class="pk sopill go needpick" data-act="so-ch"/);
  assert.doesNotMatch(V.profileActions('f1', 'Sam'), /data-act="so-ch"/);
  await S.challenge('f1', 'Sam', 'daily');
  assert.match(S.note, /already waiting/);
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

test('Settings: no "who can challenge me" and no Blocked row (it is on Friends); the blocked players with Unblock, Back to Friends; Notifications only in the app', () => {
  signIn(); seed();
  const set = renderSettings();
  assert.ok(!acts(set).includes('so-blocked'), 'Blocked lives on the profile\'s Friends page');
  assert.doesNotMatch(set, /so-privacy|Who can challenge|Challenges|so-pushtest|Test notification/);
  assert.ok(!acts(set).includes('so-notifs'), 'no Notifications row on the web');
  const pr = V.renderBlocked();
  assert.ok(!acts(pr).includes('so-privacy'));
  assert.doesNotMatch(pr, /Who can challenge|notification/i);
  assert.match(pr, /Troll[\s\S]*data-act="so-unblock"/);
  assert.match(pr, /data-act="prof-friends"[^>]*>[\s\S]*Friends<\/button>/, 'Back: Friends');
});

test('another player\'s profile: Challenge, Add friend at the top, Remove friend, Block, Report at the foot; a blocked player: Unblock and Report alone; none on my own', () => {
  signIn(); seed();
  assert.deepEqual(acts(V.profileActions('u5', 'Kim')), ['so-ch', 'so-add']);
  assert.deepEqual(acts(V.profileActions('f1', 'Sam')), ['so-ch'], 'a friend: no Remove friend up by their name');
  assert.deepEqual(acts(V.profileSafety('f1', 'Sam')), ['so-unfriend', 'so-block', 'so-report'], 'Remove friend at the foot');
  assert.deepEqual(acts(V.profileActions('r1', 'Maya')), ['so-ch', 'so-fyes']);
  assert.deepEqual(acts(V.profileActions('b1', 'Troll')), []);
  assert.deepEqual(acts(V.profileSafety('u5', 'Kim')), ['so-block', 'so-report'], 'Block and Report at the foot, as quiet links');
  assert.deepEqual(acts(V.profileSafety('b1', 'Troll')), ['so-unblock', 'so-report']);
  assert.match(V.profileSafety('u5', 'Kim'), /class="soqlink"/);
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

// Shown at once (December 2026): a tap's change is on the lists before the server answers; a refusal puts it back.
test('a friend request, an accept, a block, a daily challenge and a decline show at once, the call behind them; a refusal takes it back', async () => {
  const C = await import('../../src/net/connect.js'), was = C.call, fb0 = C.fb;
  C.setFb({ auth: {} });                                           // (connected: a stand-in SDK)
  signIn(); seed();
  let release, calls = [];
  C.setCall((name, data) => { calls.push(name); return new Promise(ok => { release = ok; }); });
  const tick = () => new Promise(ok => setTimeout(ok, 5));
  try {
    const p1 = S.friendAdd('n1', 'Nia'); await tick();
    assert.ok(S.requested('n1'), 'Requested before the server answers');
    release({ ok: false, reason: 'rate' }); await p1; await tick();
    assert.ok(!S.requested('n1'), 'refused: back as it was'); assert.match(S.note, /Slow down/);
    const p2 = S.friendAnswer('r1', true); await tick();
    assert.ok(S.isFriend('r1') && !S.askedMe('r1'), 'accepted: a friend, off the requests, at once');
    release({ ok: true }); await p2;
    const p3 = S.setBlock('f1', true, 'Sam'); await tick();
    assert.ok(S.isBlocked('f1') && !S.isFriend('f1'), 'blocked at once, and no longer a friend');
    release({ ok: true }); await p3;
    const p4 = S.challenge('f2x', 'Zoe', 'daily'); await tick();
    assert.ok(S.dailyPending('f2x'), 'the daily challenge: Sent at once'); assert.equal(S.note, '', 'no note: Active Games lists it');
    release({ ok: false, reason: 'dmax' }); await p4; await tick();
    assert.ok(!S.dailyPending('f2x')); assert.match(S.note, /Too many daily games/);
    const p5 = S.answer('c1', false); await tick();
    assert.ok(!S.incoming().some(c => c.id === 'c1'), 'declined: off the list at once');
    release({ ok: true }); await p5;
    assert.deepEqual(calls, ['friendRequest', 'friendRespond', 'blockUser', 'challengeSend', 'challengeRespond']);
  } finally { C.setCall(was); C.setFb(fb0); }
});
test('a search already answered, or one that can only narrow a full answer, is answered here: no call, no spinner', async () => {
  const C = await import('../../src/net/connect.js'), was = C.call, fb0 = C.fb;
  C.setFb({ auth: {} });
  signIn(); seed();
  let n = 0;
  C.setCall(async (name, d) => { n++; return { ok: true, users: [{ uid: 'a1', name: 'Samir' }, { uid: 'a2', name: 'Sandy' }] }; });
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  try {
    S.searchInput('sa'); assert.equal(S.search.busy, true);
    await wait(260);
    assert.equal(n, 1); assert.equal(S.search.users.length, 2);
    S.searchInput('sam');                                          // (narrows the two it has)
    assert.equal(S.search.busy, false); assert.deepEqual(S.search.users.map(u => u.name), ['Samir']);
    S.searchInput('sa');                                           // (the same again)
    assert.equal(S.search.busy, false); assert.equal(S.search.users.length, 2);
    await wait(200);
    assert.equal(n, 1, 'one call in all');
  } finally { C.setCall(was); C.setFb(fb0); S.searchInput(''); }
});

test('one search on its way at a time: keys typed meanwhile wait, then only the latest is asked', async () => {
  const C = await import('../../src/net/connect.js'), was = C.call, fb0 = C.fb;
  C.setFb({ auth: {} });
  signIn(); seed();
  const asked = []; let out = 0, most = 0, free = null;
  const ten = q => Array.from({ length: 10 }, (_, i) => ({ uid: 'u' + q + i, name: q + i }));
  C.setCall(async (name, d) => { asked.push(d.q); out++; most = Math.max(most, out); await new Promise(ok => { free = ok; }); out--; return { ok: true, users: d.q === 'jar' ? [{ uid: 'j1', name: 'Jared' }] : ten(d.q) }; });
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  try {
    S.searchInput('xy'); await wait(160);                          // (out, held)
    S.searchInput('ja'); await wait(160);
    S.searchInput('jar'); await wait(160);
    assert.deepEqual(asked, ['xy'], 'nothing more while one is out');
    free(); await wait(20);
    assert.deepEqual(asked, ['xy', 'jar'], 'then the latest alone');
    assert.equal(S.search.busy, true, 'the older answer never shown');
    free(); await wait(20);
    assert.equal(most, 1);
    assert.equal(S.search.busy, false); assert.deepEqual(S.search.users.map(u => u.name), ['Jared']);
  } finally { C.setCall(was); C.setFb(fb0); S.searchInput(''); }
});

test('push: the Notifications screen on the web says notifications are the app\'s; no test notification', () => {
  signIn(); seed();
  const pr = V.renderNotify();
  assert.match(pr, /come to the iPhone app/);
  assert.ok(!acts(pr).includes('so-pushtest'), 'no test button');
  assert.doesNotMatch(pr, /Test notification/);
});

// Accept, at once (December 2026: about 10 s from Accept to a daily game's board): the side reveal draws the sides the moment
// Accept is tapped, the game opens from the server's answer (its side in it, no wait for the list), and the reveal after the
// draw is half as long.
test('accepting a daily challenge: the sides drawn at once, the game entered from the answer', async () => {
  const C = await import('../../src/net/connect.js'), was = C.call, fb0 = C.fb;
  const { renderIntro } = await import('../../src/ui/screens/find.js');
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : deep()), apply: () => deep() });
  C.setFb({ uid: 'me', auth: { currentUser: { uid: 'me' } }, m: deep(), db: {} });
  signIn(); S.setSocial({ chIn: { c9: { from: 'u7', name: 'Alex', at: T, exp: T + 120000, kind: 'daily' } } });
  let release; const calls = [];
  C.setCall((name, data) => { calls.push([name, data]); return new Promise(ok => { release = ok; }); });
  const tick = () => new Promise(ok => setTimeout(ok, 5));
  try {
    state.screen = 'games';
    const p = S.answer('c9', true); await tick();
    assert.deepEqual(calls[0], ['challengeRespond', { id: 'c9', accept: true }]);
    const html = renderIntro();
    assert.match(html, /Drawing sides/, 'the reveal comes up before the server answers');
    assert.match(html, /Jared/); assert.match(html, /Alex/);
    release({ ok: true, game: 'gDaily01', side: 'O', daily: true }); await p;
    assert.equal(state.online && state.online.game, 'gDaily01', 'into the game from the answer');
    assert.equal(state.online.me, 'O'); assert.equal(state.online.mode, 'daily');
    assert.match(renderIntro(), /Drawing sides/, 'still drawing while the game loads');
  } finally { C.setCall(was); C.setFb(fb0); state.online = null; state.screen = 'friend'; }
});

test('leaving Challenge a friend clears the search and ignores its delayed response', async () => {
  const C = await import('../../src/net/connect.js'), was = C.call, fb0 = C.fb;
  C.setFb({ auth: {} }); signIn(); seed();
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  let release, calls = 0;
  C.setCall((name, data) => { calls++; return new Promise(ok => { release = ok; }); });
  try {
    state.screen = 'friend'; S.syncFriendSearch('friend');
    S.searchInput('lat'); await wait(160);
    assert.equal(calls, 1);
    assert.equal(S.search.busy, true);
    state.screen = 'human'; S.syncFriendSearch('human');
    assert.deepEqual({ q: S.search.q, users: S.search.users, busy: S.search.busy, msg: S.search.msg },
      { q: '', users: null, busy: false, msg: '' });
    state.screen = 'friend'; S.syncFriendSearch('friend');
    release({ ok: true, users: [{ uid: 'late1', name: 'Late result' }] }); await wait(20);
    assert.equal(S.search.q, '');
    assert.equal(S.search.users, null, 'the old reply cannot reappear during the next visit');
    assert.equal(calls, 1, 'leaving does not queue another lookup');
    S.searchInput('s'); S.syncFriendSearch('friend');
    assert.equal(S.search.q, 's', 'redraws or the mini-game overlay keep the current visit’s input');
    state.screen = 'human'; S.syncFriendSearch('human');
    assert.equal(S.search.q, '');
  } finally {
    C.setCall(was); C.setFb(fb0); S.resetFriendSearch(); state.screen = 'friend';
  }
});

test('Challenge a friend lists every friend, not the top three; past three the list scrolls and says how many more', () => {
  signIn(); seed();
  const names = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve'], friends = Object.fromEntries(names.map((name, i) => ['g' + i, { name }]));
  S.setSocial({ ...S.social, friends });
  const html = V.renderFriend();
  for (const n of names) assert.match(html, new RegExp(`data-act="so-ch[^"]*"[^>]*data-name="${n}"`), n);
  assert.match(html, /class="solist frlist long" data-keep-scroll="friends"/); assert.match(html, /data-act="so-frmore" data-dir="dn"[^>]*><b>\d more<\/b>/);
  S.setSocial({ ...S.social, friends: { g0: friends.g0 } });
  assert.doesNotMatch(V.renderFriend(), /frlist long|so-frmore/, 'three or fewer: the plain list');
});
