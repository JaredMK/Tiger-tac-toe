// The App Store's account requirements on the page: the privacy policy linked from the main menu, the login screen and the
// credits (a relative link on the web); no email verification (December 2026); the busy overlay; My Stats' Delete account with
// its question; a stranger's profile shows the public record alone (their history and opponents are private).
// Rendered in Node with the browser's names stubbed (no page needed).
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const { privacyUrl } = await import('../../src/net/platform.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const AS = await import('../../src/ui/screens/account.js');
const { renderLogin } = AS;
const { busyNow, busyOff, busyOn, renderBusy, busyKey, BUSY_MAX_MS } = await import('../../src/ui/busy.js');
const { renderProfile, setProf } = await import('../../src/ui/screens/profile.js');
const { renderHowTo, resetCredits, toggleCredits } = await import('../../src/ui/explainer.js');
const { acct, askDelete, cancelDelete, delState } = await import('../../src/net/accounts.js');
const A = await import('../../src/net/accounts.js');
const { state } = await import('../../src/ui/app.js');

const LINK = /<a href="privacy\.html" target="_blank" rel="noopener noreferrer"/;
test('the privacy policy: a relative link on the web; from the main menu, the login screen and the credits', () => {
  assert.equal(privacyUrl(), 'privacy.html');
  state.screen = 'menu'; state.online = null;
  const menu = renderMenu();
  assert.match(menu, /<a class="privacy" href="privacy\.html" target="_blank" rel="noopener noreferrer"[^>]*>Privacy<\/a>/);
  assert.match(menu, /class="menu-foot"><a class="credit"/, 'beside the studio credit');
  const login = renderLogin(false);
  assert.match(login, /<p class="agree">By continuing you agree to the <a href="privacy\.html"[^>]*>Privacy policy<\/a>\.<\/p>/);
  assert.match(renderHowTo(), /<button class="pn w credbtn" data-act="credits" aria-expanded="false"><b>Credits<\/b><\/button>/, 'the credits are shut behind a small Credits button');
  assert.doesNotMatch(renderHowTo(), /rulecard credits/);
  toggleCredits();
  const howto = renderHowTo();
  assert.match(howto, /<span>Credits<\/span>/, 'opened: the credits (the privacy link is in them)');
  assert.match(howto, /<p class="priv">What the game keeps about you, and how to delete your account: <a href="privacy\.html"[^>]*>Privacy policy<\/a><\/p>/);
  assert.match(login, LINK); assert.match(howto, LINK);
  resetCredits();
});
test('no email verification (December 2026): no verify screen, no verify names, no verify copy in the account screens', async () => {
  const fs = await import('node:fs');
  for (const k of ['renderVerify']) assert.equal(AS[k], undefined, k);
  for (const k of ['unverified', 'needVerify', 'verifyAct', 'grandfathered', 'setVerifySince', 'verifyEmail']) assert.equal(A[k], undefined, k);
  const src = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  for (const f of ['src/ui/screens/account.js', 'src/net/accounts.js', 'src/net/connect.js', 'src/ui/input.js', 'src/ui/render.js']) {
    assert.doesNotMatch(src(f), /sendEmailVerification|Verify your email|verify-retry|verify-resend|e\.details\.verify/, f);
  }
  const fn = src('functions/index.js');
  assert.doesNotMatch(fn, /Verify your email first|reason: 'unverified'|passwordUnverified/, 'the server lets an unverified email account in');
  assert.match(fn, /async function needAccount\(req\) \{\n  return needLogin\(req\);\n\}/);
});
test('the busy overlay: raised with its words, takes every tap, ends when the screen it was raised on is left, or on busyOff', () => {
  let key = 'login';
  busyKey(() => key);
  assert.equal(renderBusy(), '');
  busyOn('Signing in…');
  assert.equal(busyNow(), true);
  const h = renderBusy();
  assert.match(h, /^<div class="busyov" role="alertdialog" aria-modal="true" aria-busy="true"[^>]*><div class="busycard"><span class="busyspin" aria-hidden="true"><\/span><b>Signing in…<\/b><\/div><\/div>$/);
  assert.match(renderBusy(), /Signing in…/, 'the same screen: still up (the "Logging you in…" step under it)');
  key = 'username';
  assert.equal(renderBusy(), '', 'the screen moved on: gone');
  assert.equal(busyNow(), false);
  busyOn('Deleting account…'); assert.match(renderBusy(), /Deleting account…/);
  busyOff(); assert.equal(renderBusy(), ''); assert.equal(busyNow(), false, 'a failure ends it at once');
  assert.ok(BUSY_MAX_MS >= 30000 && BUSY_MAX_MS <= 60000, 'a lost callback never covers the page for good');
  busyKey(() => '');
});
test('the busy overlay is wired: sign-in, a new account, the username and deletion raise it; their failures end it; input ignores taps under it; the overlay covers the page', async () => {
  const fs = await import('node:fs');
  const src = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
  const acc = src('src/net/accounts.js');
  assert.match(acc, /busyOn\(how === 'create' \? 'Setting up your account…' : 'Signing in…'\)/);
  assert.match(acc, /catch \(e\) \{ logAuthError\(e, how\); loginMsg = authError\(e, how\); busyOff\(\); \}/, 'a failed or cancelled sign-in: the overlay off, its error shown');
  assert.match(acc, /busyOn\('Setting up your account…'\); render\(\);\n  try \{\n    const r = await call\('claimUsername'/);
  assert.match(acc, /if \(!r\.ok\) \{ unameMsg = r\.reason; busyOff\(\); \}/);
  assert.match(acc, /delState = 'busy'; busyOn\('Deleting account…'\)/);
  assert.equal((acc.match(/busyOff\(\)/g) || []).length >= 6, true, 'every way a flow fails ends it');
  assert.match(src('src/ui/input.js'), /if \(busyNow\(\)\) \{ e\.preventDefault\(\); e\.stopImmediatePropagation\(\); return; \}/);
  assert.match(src('src/ui/render.js'), /renderNewAsk\(\) \|\| renderOnlineAsk\([^\n]*\)\) \+ [^\n]*\(refusedNote[^\n]*\+ renderBusy\(\);/, 'drawn last, over everything');
  assert.match(src("src/ui/comic.css"), /#app > \.busyov, \.busyov \{ position: fixed; inset: 0; z-index: 9000;/, "fixed over the whole screen (#app > * is relative)");
});
test('your profile: Game History, Stats and Friends, then Log out and Delete account; the question (No / Yes, delete) only after a tap, and gone on No', () => {
  acct.user = { uid: 'me', email: 'me@example.com' }; acct.profile = { username: 'me_too' };
  setProf({ uid: 'me', own: true, user: { username: 'me_too', wins: 2, losses: 1, draws: 0, games: 3, joined: 1700000000000 }, hist: [], local: {}, opps: [], view: 'online', back: 'menu' });
  let html = renderProfile();
  assert.match(html, /<div class="ttl"><b><span class="prof-title" style="--n:6"><span>me_too<\/span><\/span><\/b><\/div>/);
  const at = a => html.indexOf('data-act="' + a + '"');
  assert.ok(at('prof-hist') > 0 && at('prof-hist') < at('prof-stats') && at('prof-stats') < at('prof-friends') && at('prof-friends') < at('logout'), 'top to bottom: Game History, Stats, Friends, the account');
  assert.match(html, /<div class="acctrow"[^>]*><span class="setname">Account<\/span><span class="setctl"><button class="pk" data-act="logout">Log out<\/button><button class="delq" data-act="del-account">Delete account<\/button><\/span><\/div>/, 'a compact Account row: Log out a pill, Delete account a quiet link');
  assert.doesNotMatch(html, /role="dialog"/, 'no question yet');
  askDelete();
  assert.equal(A.delState, 'ask');
  html = renderProfile();
  assert.match(html, /<div class="flash pause delask" role="dialog" aria-label="Delete your account\?"><div class="card"><h2>Delete your account\?<\/h2>/);
  assert.match(html, /deleted for good/);
  assert.match(html, /<button class="btn" data-act="del-cancel">No<\/button><button class="btn go" data-act="del-confirm">Yes, delete<\/button>/);
  cancelDelete();
  assert.equal(A.delState, null);
  assert.doesNotMatch(renderProfile(), /role="dialog"/);
  assert.equal(delState, null, 'as imported at the start');
});
test("someone else's profile: their public record, no game history, no opponents, no Delete account", () => {
  acct.user = { uid: 'me', email: 'me@example.com' }; acct.profile = { username: 'me_too' };
  setProf({ uid: 'them', own: false, user: { username: 'Zed_99', wins: 4, losses: 2, draws: 1, games: 7, friend: { wins: 1, losses: 0, draws: 0, games: 1 }, joined: 1700000000000 }, hist: null, local: null, opps: null, view: 'online', back: 'menu' });
  const html = renderProfile();
  assert.match(html, /<span>Zed_99<\/span><\/span><\/b><small><span class="pjoin">Joined /);
  assert.doesNotMatch(html, /Player profile/, 'no "Player profile" under the name');
  assert.match(html, /<b>5-2-1<\/b>/, 'Find Match and friend games together');
  assert.doesNotMatch(html, /Find Match 4-2-1|Friends 1-0-0/, 'no Find Match / Friends split any more (December 2026)');
  assert.match(html, /<p class="hint center ppriv">Game history and opponents are private\.<\/p>/);
  for (const s of ['prof-hist', 'del-account', 'logout', 'Top opponents', 'ptabs']) assert.doesNotMatch(html, new RegExp(s), s);
  acct.user = null; acct.profile = null; setProf(null);
});

// Settings (December 2026): Log out and Delete account are a compact Account row at its foot (never two full-width buttons),
// only for a logged-in player; Delete account only asks (the same question, No / Yes, delete).
test('Settings: a compact Account row for a logged-in player; Delete account asks first; none when logged out', async () => {
  const { renderSettings, settingsBody } = await import('../../src/ui/settings.js');
  const row = /<div class="acctrow"[^>]*><span class="setname">Account<\/span><span class="setctl"><button class="pk" data-act="logout">Log out<\/button><button class="delq" data-act="del-account">Delete account<\/button><\/span><\/div>/;
  acct.user = null; acct.profile = null;
  assert.doesNotMatch(renderSettings(), /acctrow/, 'logged out: no Account row');
  acct.user = { uid: 'me', email: 'me@example.com' }; acct.profile = { username: 'me_too' };
  const html = renderSettings();
  assert.match(html, row, 'the Account row on the Settings screen');
  assert.match(html, /data-act="del-account"[\s\S]*class="sethelp">/, 'support links follow the Account row');
  assert.doesNotMatch(html, /Build |devid/, 'no build line or device ID on Settings (Report a problem\'s foot alone)');
  assert.doesNotMatch(settingsBody({}), /acctrow/, 'the in-game menu\'s Settings step has none');
  assert.doesNotMatch(html, /role="dialog"/, 'nothing deleted, nothing asked, by the row alone');
  askDelete();
  assert.match(renderSettings(), /role="dialog" aria-label="Delete your account\?"[\s\S]*data-act="del-cancel"[\s\S]*data-act="del-confirm"/, 'Delete account asks first on this screen too');
  cancelDelete();
});
