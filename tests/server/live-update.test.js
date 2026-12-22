'use strict';
// The iOS app's live update as the deploy makes it (scripts/build-live.js): sealed so only the app's own key opens it, only
// what the app needs in it, nothing without a key; and a stop at any change to the app's native parts.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { NATIVE_MIN, leftOut, seal, open, readKey, publishLive } = require('../../scripts/build-live.js');
const { capConfigText, liveKey, privacyText, ACCESSED, LIVE } = require('../../scripts/ios-setup.js');
const ROOT = path.join(__dirname, '..', '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const pair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'pkcs1', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } });

// What the web files lean on in the native app. When this fails: does the game now NEED the changed part (a new plugin, a
// plugin's new major version, a changed native setting)? Yes: raise NATIVE_MIN (scripts/build-live.js) to the time of the next
// App Store build, so older apps wait for it. No: leave it. Then put the new list here.
test('the native parts are the ones looked at when NATIVE_MIN was last set', () => {
  const deps = Object.entries(JSON.parse(rd('package.json')).dependencies).filter(([d]) => /capacitor|capgo/.test(d)).map(([d, v]) => `${d} ${v.replace(/^[~^]/, '').split('.')[0]}`).sort();
  const swift = fs.readdirSync(path.join(ROOT, 'ios/App/App')).filter(f => f.endsWith('.swift')).sort();
  const seen = crypto.createHash('sha256').update(JSON.stringify([deps, swift.map(f => rd('ios/App/App/' + f)), JSON.parse(rd('capacitor.config.json')).plugins])).digest('hex').slice(0, 12);
  assert.deepEqual([seen, NATIVE_MIN], ['ea6a8c3aea78', 2612220000], 'a native part changed: see the note above');
});

test('a sealed update opens with its own key, and with nothing else or anything changed it does not', () => {
  const a = pair(), b = pair(), zip = crypto.randomBytes(5000), s = seal(zip, a.privateKey);
  assert.match(s.checksum, /^[0-9a-f]{512}$/); assert.ok(!s.data.includes(zip.subarray(0, 32)), 'not in the clear');
  assert.ok(open(s, a.publicKey).equals(zip));
  assert.throws(() => open(s, b.publicKey), 'another key');
  assert.throws(() => open({ ...s, ...(({ checksum }) => ({ checksum }))(seal(zip, b.privateKey)) }, a.publicKey), 'signed by another');
  const bad = Buffer.from(s.data); bad[40] ^= 1;
  assert.throws(() => open({ ...s, data: bad }, a.publicKey), 'one bit changed');
});

test('the key: none is no update, GitHub\'s flattened line ends are read, a weak or odd one stops the deploy', async () => {
  assert.equal(readKey(''), null);
  assert.ok(readKey(pair().privateKey.replace(/\n/g, '\\n')));
  assert.throws(() => readKey(crypto.generateKeyPairSync('rsa', { modulusLength: 1024, publicKeyEncoding: { type: 'pkcs1', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } }).privateKey), /2048/);
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'ttc-site-'));
  assert.equal(await publishLive('staging', 'HEAD', site, ''), null);
  assert.deepEqual(fs.readdirSync(site), [], 'nothing published');
});

test('left out: what the app never needs or keeps for itself; the game stays', () => {
  for (const f of ['src/main.js', 'assets/clips/bj.mp4', 'icons-comic.html', 'b/manifest.json', '.build', 'assets/app/icon-1024.png']) assert.ok(leftOut(f), f);
  for (const f of ['index.html', 'src/env.js', 'b/main-ABC.js', 'trivia.json', 'privacy.html', 'photo-credits.html', 'assets/geopin/001.webp']) assert.ok(!leftOut(f), f);
});

test('the app: the plugin\'s settings and reasons are written by the setup, the key only into the app\'s own copy', () => {
  assert.deepEqual(JSON.parse(capConfigText('{}')).plugins.CapacitorUpdater, LIVE);
  for (const [t, why] of ACCESSED) assert.ok(privacyText().includes(`NSPrivacyAccessedAPICategory${t}</string>`) && privacyText().includes(`<string>${why}</string>`), t);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ttc-cap-')), 'c.json'), before = capConfigText('{}');
  fs.writeFileSync(file, before);
  assert.equal(liveKey('nowhere', file), false); assert.equal(fs.readFileSync(file, 'utf8'), before, 'no key: untouched');
});

test('the site lets the app read it, and the deploy hands the key to the one step that signs', () => {
  const h = JSON.parse(rd('firebase.json')).hosting.headers.find(x => x.source === '/app/*');
  assert.deepEqual(h.headers, [{ key: 'Access-Control-Allow-Origin', value: '*' }]);
  const y = rd('.github/workflows/deploy.yml');
  assert.equal(y.split('secrets.LIVE_UPDATE_KEY').length, 2, 'once');
  assert.ok(y.indexOf('secrets.LIVE_UPDATE_KEY') > y.indexOf('- name: Deploy\n'));
});
