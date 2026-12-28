// The iOS app's side of the shared code (net/platform.js, net/auth.js), with a Capacitor shell faked on `window`: the
// client says it is iOS, links and invites point at the production site, and Google and Apple sign in through the native
// plugin's credential into the same Firebase web SDK (signInWithCredential), never through a popup or a redirect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const calls = [];
globalThis.window = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
  FirebaseAuthentication: {
    signInWithGoogle: async o => { calls.push(['google', o]); return { credential: { idToken: 'g-id', accessToken: 'g-at' } }; },
    signInWithApple: async o => { calls.push(['apple', o]); return { credential: { idToken: 'a-id', nonce: 'raw-nonce' } }; },
    signOut: async () => { calls.push(['signOut']); },
  },
  Share: { share: async o => { calls.push(['share', o]); } },
  Clipboard: { write: async o => { calls.push(['copy', o]); } },
} } };
const P = await import('../../src/net/platform.js');
const { CLIENT_VERSION } = await import('../../src/core/client.js');
const { providerSignIn, providerSignOut } = await import('../../src/net/auth.js');

test('the app: the client is iOS at this code\'s version; links and invites name the production site', () => {
  assert.equal(P.PLATFORM, 'ios');
  assert.equal(P.NATIVE, true);
  assert.deepEqual(P.clientInfo(), { v: CLIENT_VERSION, p: 'ios' });
  assert.equal(P.siteUrl(), 'https://tictacchaos.com/', 'never capacitor://localhost');
  assert.equal(P.inviteSite(), 'https://tictacchaos.com/', 'invites: the live site, never capacitor://localhost');
  assert.equal(P.privacyUrl(), 'https://tictacchaos.com/privacy.html', "the privacy policy: the live site's page (opened in the in-app browser)");
});
test('the app: the invite goes to the native share sheet', async () => {
  assert.equal(await P.shareText('Join my Tic Tac Chaos game! Code: ABCDE https://tictacchaos.com/join/ABCDE'), true);
  assert.deepEqual(calls.pop(), ['share', { text: 'Join my Tic Tac Chaos game! Code: ABCDE https://tictacchaos.com/join/ABCDE' }]);
});
test('the app: Google and Apple sign in natively, the credential then into the web SDK (no popup, no redirect)', async () => {
  const signed = [];
  class OAuthProvider { constructor(id) { this.id = id; } credential(o) { return { provider: this.id, ...o }; } addScope() {} }
  const A = {
    OAuthProvider, GoogleAuthProvider: { credential: (id, at) => ({ provider: 'google.com', id, at }) },
    signInWithCredential: async (auth, cred) => { signed.push(cred); },
    signInWithPopup: () => { throw new Error('no popup in the app'); }, signInWithRedirect: () => { throw new Error('no redirect in the app'); },
  };
  const fb = { authM: A, auth: {} };
  assert.equal(await providerSignIn(fb, 'apple'), 'done');
  assert.deepEqual(calls.pop(), ['apple', { skipNativeAuth: true }]);
  assert.deepEqual(signed.pop(), { provider: 'apple.com', idToken: 'a-id', rawNonce: 'raw-nonce' });
  assert.equal(await providerSignIn(fb, 'google'), 'done');
  assert.deepEqual(calls.pop(), ['google', { skipNativeAuth: true }]);
  assert.deepEqual(signed.pop(), { provider: 'google.com', id: 'g-id', at: 'g-at' });
  await providerSignOut();
  assert.deepEqual(calls.pop(), ['signOut']);
});
test('the app: Share invite and Copy invite go through the native Share plugin and Clipboard, the one buildInvite text each (the code and the /join link)', async () => {
  for (const k of ['document', 'localStorage', 'sessionStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle'])
    if (!(k in globalThis)) { const s = () => new Proxy(function () {}, { get: (t, n) => (n === Symbol.toPrimitive ? () => '' : n === 'length' ? 0 : s()), apply: () => s(), construct: () => s(), set: () => true }); globalThis[k] = s(); }
  const { shareRoom, copyInvite } = await import('../../src/net/room.js');
  const { buildInvite } = await import('../../src/net/invite.js');
  const { state } = await import('../../src/ui/app.js');
  Object.assign(state, { screen: 'setup', online: { role: 'host', code: 'NPQRS', me: 'X', joined: false } });
  calls.length = 0;
  await shareRoom(); await copyInvite();
  const want = 'Join my Tic Tac Chaos game! Code: NPQRS https://tictacchaos.com/join/NPQRS';
  assert.equal(buildInvite('NPQRS'), want);
  assert.deepEqual(calls, [['share', { text: want }], ['copy', { string: want }]], 'the text alone to the share sheet (no url field), the same text copied');
  // An app with its own invite sheet: the text for every app, the /join link for AirDrop, which would save a text as a file.
  const { Plugins } = window.Capacitor;
  Plugins.InviteShare = { share: async o => { calls.push(['invite', o]); return { shared: true }; } };
  calls.length = 0;
  await shareRoom();
  assert.deepEqual(calls, [['invite', { text: want, url: 'https://tictacchaos.com/join/NPQRS' }]]);
  delete Plugins.InviteShare;
  const swift = readFileSync(new URL('../../ios/App/App/InviteSharePlugin.swift', import.meta.url), 'utf8');
  assert.match(swift, /if activityType == \.airDrop \{ return url \}\s*return text/);
  state.online = null;
});

// App Store Review 5.1.1(v): deleting an account that signs in with Apple revokes its Apple token first. The app asks
// Apple's sheet once more for a fresh authorization code and hands it to Firebase Auth's revokeAccessToken; an account
// with no Apple sign-in is left alone; a closed sheet stops the deletion ('cancelled').
test('the app: deleting an Apple account revokes its Apple token first; other accounts are not asked', async () => {
  const { appleRevoke, usesApple } = await import('../../src/net/auth.js');
  const revoked = [];
  const fb = (providers) => ({ auth: { currentUser: { providerData: providers.map(providerId => ({ providerId })) } }, authM: { revokeAccessToken: async (auth, code) => { revoked.push(code); } } });
  const nat = window.Capacitor.Plugins.FirebaseAuthentication, was = nat.signInWithApple;
  nat.signInWithApple = async o => { calls.push(['apple', o]); return { credential: { idToken: 'a-id', nonce: 'n', authorizationCode: 'auth-code-1' } }; };
  assert.equal(await appleRevoke(fb(['google.com'])), 'none', 'a Google account: no Apple sheet');
  assert.ok(!usesApple({ providerData: [{ providerId: 'password' }] }));
  assert.equal(await appleRevoke(fb(['apple.com'])), 'revoked');
  assert.deepEqual(revoked, ['auth-code-1'], "Apple's fresh authorization code, revoked through Firebase");
  nat.signInWithApple = async () => { throw { code: 'canceled', message: 'The user canceled the sign-in flow. (1001)' }; };
  assert.equal(await appleRevoke(fb(['apple.com'])), 'cancelled', 'the sheet closed: nothing deleted');
  nat.signInWithApple = was;
});
