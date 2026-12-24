// Premium membership (December 2026, behind features/premium): the launch switch (net/releases.js premiumVisible) and
// the member's own entry (net/accounts.js premiumOf, isPremium). The admin's grants are the emulator's test.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
R.setPremiumSale(1);   // (paid Premium is open)

test('premium is hidden from players until launched; the admin sees it either way', () => {
  R.setPremiumLive(false);
  A.acct.admin = false;
  assert.equal(R.premiumVisible(), false);
  A.acct.admin = true;
  assert.equal(R.premiumVisible(), true, 'the admin, to test');
  A.acct.admin = false;
  R.setPremiumLive(true);
  assert.equal(R.premiumVisible(), true, 'launched: everyone');
  R.setPremiumLive(false);
});

test('a member\'s entry: on, and not past its end', () => {
  assert.equal(A.premiumOf(null), null);
  assert.equal(A.premiumOf({ on: false }), null);
  assert.deepEqual(A.premiumOf({ on: true, via: 'admin', at: 5 }), { via: 'admin', at: 5, until: null });
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  assert.equal(A.isPremium(), true, 'a grant has no end');
  A.acct.premium = A.premiumOf({ on: true, via: 'apple', at: 5, until: 1000 });
  assert.equal(A.isPremium(999), true);
  assert.equal(A.isPremium(1000), false, 'a subscription past its end');
  A.acct.premium = null;
  assert.equal(A.isPremium(), false);
});

// The premium tag (December 2026, Jared: "★ PRO" after a member's name wherever a name shows: net/pro.js).
const P = await import('../../src/net/pro.js');
test('the premium tag: members only, and nothing while premium is hidden', () => {
  A.acct.user = { uid: 'me1' };
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  P.proKnown('u2', true); P.proKnown('u3', false);
  R.setPremiumLive(false); A.acct.admin = false;
  assert.equal(P.proTag('me1'), '', 'hidden: no tag, not even your own');
  assert.equal(P.proTag('u2'), '');
  R.setPremiumLive(true);
  assert.match(P.proTag('me1'), /class="protag"[^>]*>★ PRO</, 'your own, from your own entry');
  assert.match(P.proTag('u2'), /★ PRO/, 'another member');
  assert.equal(P.proTag('u3'), '', 'a free player');
  assert.equal(P.proTag('u9'), '', 'not read yet (and no server here): none');
  assert.equal(P.proTag(null), '');
  A.acct.premium = null;
  assert.equal(P.proTag('me1'), '', 'premium gone: the tag with it');
  assert.equal(P.proValue(true), true);
  assert.equal(P.proValue(2000, 1000), true, 'a subscription not yet over');
  assert.equal(P.proValue(1000, 2000), false, 'past its end');
  assert.equal(P.proValue(null), false);
  P.proReset(); R.setPremiumLive(false); A.acct.user = null;
});

test('the tag sits by the name: the menu chip, the leaderboard, a profile; a star after either player name in a match', async () => {
  const { state } = await import('../../src/ui/app.js');
  const M = await import('../../src/ui/screens/menu.js'), L = await import('../../src/ui/screens/leaderboard.js'), T = await import('../../src/ui/turnbar.js'), RM = await import('../../src/net/room.js');
  R.setPremiumLive(true);
  A.acct.user = { uid: 'me1' }; A.acct.ready = true; A.acct.profile = { username: 'sam' };
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  P.proKnown('u2', true); P.proKnown('u3', false);
  state.screen = 'menu';
  assert.match(M.renderMenu(), /<span>sam<\/span><mark class="protag"/, 'the menu chip');
  A.acct.premium = null;
  assert.doesNotMatch(M.renderMenu(), /protag/, 'a free player: a plain chip');
  const at = Date.now();
  L.setLb({ at, mine: {},
    all: [{ uid: 'u2', name: 'pat', elo: 1100, n: 9, rank: 1, at }, { uid: 'u3', name: 'lee', elo: 990, n: 4, rank: 2, at }],
    week: [{ uid: 'u3', name: 'lee', w: 3, rank: 1 }, { uid: 'u2', name: 'pat', w: 2, rank: 2 }],
  });
  state.screen = 'leaderboard';
  const lb = L.renderLeaderboard();
  assert.equal((lb.match(/>pat<\/span>\s*<mark class="protag" aria-label="Premium member">★ PRO<\/mark>/g) || []).length, 2, 'the shared badge follows the name on both lists');
  assert.equal((lb.match(/aria-label="[^"]*pat, Premium member:/g) || []).length, 2, 'the row announces membership');
  assert.equal((lb.match(/class="protag"/g) || []).length, 2, 'only the member');
  const Profile = await import('../../src/ui/screens/profile.js');
  const user = { username: 'pat', joined: at };
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  Profile.setProf({ uid: 'me1', own: true, user: { ...user, username: 'sam' }, hist: [], opps: [] });
  const ownTitle = Profile.renderProfile().match(/<div class="ttl">.*?<\/div>/)?.[0];
  assert.match(ownTitle, /class="prof-title" style="--n:\d+"><span>sam<\/span><mark class="protag"/);
  assert.doesNotMatch(ownTitle, /<small>/);
  Profile.setProf({ uid: 'u2', own: false, user, hist: [], opps: [] });
  const otherTitle = Profile.renderProfile().match(/<div class="ttl">.*?<\/div>/)?.[0];
  assert.match(otherTitle, /class="prof-title" style="--n:\d+"><span>pat<\/span><mark class="protag"[^>]*>.*?<\/b><small><span class="pjoin">Joined /);
  Profile.setProf(null); A.acct.premium = null;
  state.screen = 'board'; state.online = { kind: 'mm', me: 'X' };
  RM.setRoom({ pub: { players: { X: { uid: 'me1', name: 'sam' }, O: { uid: 'u2', name: 'pat' } } } });
  const h = T.renderHeader();
  assert.equal(h.split('prostar').length - 1, 1, 'the other player\'s star');
  assert.match(h, /class="nm nmlink"><span class="nmt">[^<]*<\/span><mark class="protag prostar"[^>]*>★<\/mark><i class="nmgo"/, 'the opponent star follows their name and precedes the profile arrow');
  for (const art of h.match(/<span class="tg">.*?<\/svg><\/span>/g) || []) assert.doesNotMatch(art, /prostar/, 'the star is outside character art');
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 5 });
  assert.equal((T.renderHeader().match(/class="nmt">[^<]*<\/span><mark class="protag prostar"/g) || []).length, 2, 'both sides put the star directly after the name');
  A.acct.premium = null;
  RM.setRoom({ pub: { players: { X: { uid: 'me1', name: 'sam' }, O: { uid: 'u2', name: 'Computer', bot: true } } } });
  assert.doesNotMatch(T.renderHeader(), /prostar/, 'never a bot');
  RM.setRoom(null); state.online = null; state.screen = 'menu'; L.setLb(null);
  P.proReset(); R.setPremiumLive(false); A.acct.user = null; A.acct.profile = null;
});
