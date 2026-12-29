// The opponent's quick profile in an online match (ui/screens/quickprof.js: their side of the top bar a tap target, a card
// over the game with their record, the head-to-head, Add friend and Report; never for the computer, a bot or oneself), and a
// past game's actions in Game History (profile.js histActions: Profile, Add friend, Challenge; none against the computer).
// Rendered in Node with the browser's names stubbed.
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
const R = await import('../../src/net/room.js');
const Q = await import('../../src/ui/screens/quickprof.js');
const P = await import('../../src/ui/screens/profile.js');
const { renderHeader } = await import('../../src/ui/turnbar.js');
const { state } = await import('../../src/ui/app.js');

const acts = html => [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true, admin: false });
S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {} });
Object.assign(state, E.newMatch(E.makeRng('qp'), { games: ['ttt'] }), { screen: 'board', online: { kind: 'mm', me: 'X' } });
state.setup.names = { X: 'Jared', O: 'Sam' };
const online = (o) => R.setRoom({ kind: 'mm', pub: { players: { X: { uid: 'me', name: 'Jared' }, O: Object.assign({ uid: 'u9', name: 'Sam' }, o) } } });

test('the top bar: the opponent is a tap target, never oneself, the computer or a bot', () => {
  online();
  let h = renderHeader();
  assert.match(h, /<div class="tside O[^"]*">[^]*<button class="tsopen" data-act="qp-open" data-side="O" aria-label="Sam's profile">/);
  assert.equal((h.match(/class="tsopen"/g) || []).length, 1, 'only the opponent');
  assert.match(h, /<b class="nm nmlink"><span class="nmt">Sam<\/span><i class="nmgo" aria-hidden="true">›<\/i><\/b>/, 'their name a chip');
  assert.equal((h.match(/nmlink/g) || []).length, 1, 'only theirs');
  online({ bot: true });
  assert.doesNotMatch(renderHeader(), /tsopen/, 'a bot (Computer): no profile');
  online({ uid: null });
  assert.doesNotMatch(renderHeader(), /tsopen/, 'no account: no profile');
  const o = state.online; state.online = null; online();
  assert.doesNotMatch(renderHeader(), /tsopen/, 'against the computer: nothing');
  state.online = o;
});

test('the card: total games, win rate, games together, Add friend, Full profile and Report; Friends once friends', () => {
  online();
  Q.openQuick('O');
  assert.match(Q.renderQuick(), /role="dialog" aria-label="Sam's profile"[^]*Loading…[^]*data-act="qp-full"[^]*data-act="qp-close"/);
  Object.assign(Q.quick, { loading: false, user: { username: 'Sam', joined: Date.UTC(2026, 10, 2), wins: 7, losses: 3, draws: 0, friend: { wins: 1, losses: 1, draws: 0 }, local: { wins: 4, losses: 0, draws: 0 } }, h2h: { wins: 2, losses: 1, draws: 0 } });
  let c = Q.renderQuick();
  assert.match(c, /<b>16<\/b><small>total games/, 'against people and the computer');
  assert.match(c, /<b>75%<\/b><small>win rate/);
  assert.match(c, /<b>3<\/b><small>games together/);
  assert.match(c, /Your record vs them<\/small><b>2–1<\/b>/, 'wins–losses against them');
  assert.match(c, /Joined Nov 2026/);
  assert.doesNotMatch(c, /games yet/);
  assert.deepEqual(acts(c), ['so-add', 'qp-full', 'qp-close', 'so-report']);
  assert.match(c, /data-act="so-add" data-uid="u9" data-name="Sam"/);
  assert.match(c, /<button class="qprep" data-act="so-report"[^>]*>Report player</, 'report a quiet link, not a button');
  S.setSocial({ friends: { u9: { name: 'Sam' } }, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {} });
  c = Q.renderQuick();
  assert.match(c, /Friends ✓/); assert.ok(!acts(c).includes('so-add'));
  S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {} });
  state.screen = 'win';
  assert.equal(Q.renderQuick(), '', 'the match left for its results: the card goes');
  assert.equal(Q.quick, null);
  state.screen = 'board';
});

test("a line about one player never shows on another's card or profile, nor is left over when a card opens", async () => {
  const C = await import('../../src/net/connect.js'), V = await import('../../src/ui/screens/social.js'), was = C.call, fb0 = C.fb;
  C.setFb({ auth: {} }); C.setCall(async () => ({ ok: true }));
  S.setSocial({ friends: { u9: { name: 'Sam' } }, reqs: { r1: { name: 'Lee', at: 1 } }, out: {}, blocks: {}, chIn: {}, chOut: {} });
  const user = { username: 'Sam', wins: 1, losses: 0, draws: 0 }, open = () => { Q.openQuick('O'); Object.assign(Q.quick, { loading: false, user }); };
  try {
    online(); open();
    await S.friendAdd('n1', 'Nia');
    assert.equal(S.note, 'Friend request sent to Nia.');
    assert.doesNotMatch(Q.renderQuick(), /Nia/, "Sam's card");
    assert.doesNotMatch(V.profileActions('u9', 'Sam'), /Nia/, "Sam's profile");
    assert.doesNotMatch(V.friendRequests(), /Nia/, 'the requests to answer');
    P.setHist({ entry: { id: 'h1', mode: 'friend', side: 'X', result: 'win', opponent: { uid: 'u9', name: 'Sam' }, final: '{}' } });
    assert.doesNotMatch(P.histActions(), /Nia/, 'a past game against Sam'); P.setHist(null);
    assert.match(V.profileActions('n1', 'Nia'), /Friend request sent to Nia\./, "Nia's own profile says it");
    await S.friendAdd('u9', 'Sam');
    assert.match(Q.renderQuick(), /Friend request sent to Sam\./, 'said on the card it was sent from');
    open();
    assert.doesNotMatch(Q.renderQuick(), /request sent to/, 'opened again: nothing left over');
  } finally { Q.quickGone(); C.setCall(was); C.setFb(fb0); S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {} }); }
});

test('a past game in Game History: their name opens their profile, one Rematch under the board; none against the computer or a bot', () => {
  const entry = (o, mode = 'friend') => ({ id: 'h1', mode, side: 'X', result: 'win', opponent: o, final: '{}' });
  P.setHist({ entry: entry({ uid: 'u9', name: 'Sam' }) });
  assert.deepEqual(P.histOpp(), { uid: 'u9', name: 'Sam', side: 'O' });
  let h = P.histActions();
  assert.deepEqual(acts(h), ['hist-rematch']);
  assert.match(h, />Rematch Sam</);
  S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: { '~u9': { to: 'u9', name: 'Sam', kind: 'daily', status: 'pending', exp: Date.now() + 3600000 } } });
  assert.match(P.histActions(), /disabled>Rematch sent</, 'a daily challenge to them waiting');
  S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: { u9: { name: 'Sam' } }, chIn: {}, chOut: {} });
  assert.equal(P.histActions(), '', 'blocked: no rematch');
  S.setSocial({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {} });
  for (const [o, mode] of [[{ uid: null, name: 'Computer' }, 'local'], [{ uid: 'bot1', name: 'Computer' }, 'match'], [{ uid: 'me', name: 'Jared' }, 'friend']]) {
    P.setHist({ entry: entry(o, mode) });
    assert.equal(P.histOpp(), null); assert.equal(P.histActions(), '');
  }
  P.setHist(null);
});

test('a Game History row: the X or O this player was beside the opponent, no "You: X" tag and no mode pill', () => {
  const e = { mode: 'daily', result: 'win', how: 'line', opponent: { uid: 'u9', name: 'Sam' }, final: '{}', date: 1 };
  for (const side of ['X', 'O']) {
    P.setProf({ uid: 'me', own: true, user: { username: 'Jared' }, hist: [{ ...e, id: 'h' + side, side }] });
    const h = P.renderProfHist();
    assert.match(h, new RegExp(`<span class="hwho"><i class="ntok ${side}"[^>]*>.*?</i><span class="hname">vs Sam</span></span>`));
    assert.match(h, new RegExp(`you played ${side}`), 'said to a screen reader');
    assert.doesNotMatch(h, /You: |class="badge|hmeta/);
  }
});
