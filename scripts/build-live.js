'use strict';
// The app's live update (December 2026, Jared): with every deploy of the site, the same game for the iOS app, which picks it
// up by itself (src/net/liveupdate.js) with no App Store build. Hosting's predeploy (scripts/build-site.js) calls publishLive:
//   _site/app/live.zip     the app's web files (scripts/build-app.js), without what the app does not need or fetches by itself
//                          (leftOut), encrypted: no phone opens it without the app's key,
//   _site/app/latest.json  what it is: { v, seq, cv, native, url, checksum, sessionKey, size }.
// Signed with the environment's own key (the GitHub environment's LIVE_UPDATE_KEY, made by scripts/live-key.js), whose public
// half is inside the app: an app takes nothing else, whoever holds the site. No key there: nothing is published, and the
// deploy goes on. The format is the updater plugin's (@capgo/capacitor-updater 8, CryptoCipher.swift), used by itself alone:
// none of its company's servers are ever asked (scripts/ios-setup.js liveConfig).
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..');

// The oldest native build (CFBundleVersion, YYMMDDHHMM: scripts/ios-setup.js) these web files run in. Raise it to the time of
// the next App Store build when the game comes to need something native an older one lacks (a new plugin, a changed one):
// tests/server/live-update.test.js stops at any change to the native parts until this has been looked at.
const NATIVE_MIN = 2612220000;

// Left out of the update: the unbundled sources (all but src/env.js), the walkthroughs' films (the app fetches each once and
// keeps it: src/ui/clipdata.js), Drop a Pin's photos (three quarters of the file, and on a slow connection the plugin gives up
// on a big one: December 2026, Jared's phone; the site's are used, src/games/geopin/view.js), and pages of the site alone.
const KEEP_SRC = 'src/env.js';
const leftOut = f => (f.startsWith('src/') && f !== KEEP_SRC) || /^assets\/(clips|geopin|icon-options|design-review|turn-indicator|app)\//.test(f)
  || /^(icons[^/]*|design-review|turn-indicator|support)\.html$/.test(f) || f === 'b/manifest.json' || f.split('/').some(p => p.startsWith('.'));
function files(dir, base = '') {
  return fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap(e => {
    const f = base ? base + '/' + e.name : e.name;
    return e.isDirectory() ? files(dir, f) : [f];
  });
}
// A build's place in time: its commit's (seconds). An app only ever takes a later one, so undoing a change is a later commit too.
function seqOf(sha) {
  try { return Number(execFileSync('git', ['show', '-s', '--format=%ct', sha], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0; } catch (e) { return 0; }
}

// The zip sealed: a fresh AES-128 key for this file, itself and the zip's SHA-256 written with the private key (PKCS#1 v1.5).
function seal(zip, privateKey) {
  const key = crypto.randomBytes(16), iv = crypto.randomBytes(16), c = crypto.createCipheriv('aes-128-cbc', key, iv);
  const data = Buffer.concat([c.update(zip), c.final()]);
  return {
    data,
    checksum: crypto.privateEncrypt(privateKey, crypto.createHash('sha256').update(zip).digest()).toString('hex'),
    sessionKey: iv.toString('base64') + ':' + crypto.privateEncrypt(privateKey, key).toString('base64'),
  };
}
// As the plugin opens it, with the public key alone (the deploy checks its own work; the tests too). Throws at anything amiss.
function open(s, publicKey) {
  const [iv, k] = s.sessionKey.split(':').map(x => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-128-cbc', crypto.publicDecrypt(publicKey, k), iv), zip = Buffer.concat([d.update(s.data), d.final()]);
  if (!crypto.createHash('sha256').update(zip).digest().equals(crypto.publicDecrypt(publicKey, Buffer.from(s.checksum, 'hex')))) throw new Error('the checksum is not the file\'s');
  return zip;
}
// A key as GitHub hands it over (its line ends may have become "\n"): an RSA key of 2048 bits, or null.
function readKey(text) {
  const t = String(text || '').replace(/\\n/g, '\n').trim();
  if (!t) return null;
  const k = crypto.createPrivateKey(t);
  if (k.asymmetricKeyType !== 'rsa' || k.asymmetricKeyDetails.modulusLength !== 2048) throw new Error('LIVE_UPDATE_KEY is not a 2048-bit RSA key (scripts/live-key.js makes one)');
  return k;
}
const clientVersion = () => fs.readFileSync(path.join(ROOT, 'src', 'core', 'client.js'), 'utf8').match(/CLIENT_VERSION = '([\d.]+)'/)[1];

async function publishLive(env, sha, site, keyText = process.env.LIVE_UPDATE_KEY) {
  const key = readKey(keyText);
  if (!key) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ttc-live-')), dir = path.join(tmp, 'app'), zip = path.join(tmp, 'live.zip');
  try {
    const seq = seqOf(sha);
    if (!seq) throw new Error(`no commit time for ${sha}`);
    await require('./build-app.js').buildApp(env, sha, { out: dir, live: true, seq });
    for (const f of files(dir)) if (leftOut(f)) fs.rmSync(path.join(dir, f));
    execFileSync('zip', ['-q', '-r', '-9', '-D', '-X', zip, '.'], { cwd: dir });
    const plain = fs.readFileSync(zip), s = seal(plain, key);
    if (!open(s, crypto.createPublicKey(key)).equals(plain)) throw new Error('the sealed file does not open');
    const out = path.join(site, 'app');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'live.zip'), s.data);
    const info = { v: sha.slice(0, 7), seq, cv: clientVersion(), native: NATIVE_MIN, url: `app/live.zip?v=${sha.slice(0, 7)}`, checksum: s.checksum, sessionKey: s.sessionKey, size: s.data.length };
    fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify(info) + '\n');
    return info;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
module.exports = { NATIVE_MIN, leftOut, files, seqOf, seal, open, readKey, publishLive };
