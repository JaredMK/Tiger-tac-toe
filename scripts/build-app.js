'use strict';
// The iOS app's web files (docs/ios-plan.md): the same build as the site (scripts/build-site.js), into _app/ for Capacitor's
// webDir, with what a page served from inside the app needs and a page on the web does not:
//   - <meta name="ttc-env">: the Firebase project (src/env.js: the app's own address, capacitor://localhost, cannot say),
//   - the Firebase SDK copied in (vendor/firebase/, <meta name="ttc-sdk">: src/net/connect.js), so the app runs its own copy of
//     every script and starts offline (Play Computer, Same phone) the same as online; its files import each other from the
//     copy rather than from Google's CDN,
//   - no admin page, robots.txt or version.json (the app is no site).
// Never run by the deploys; run on the Mac (or the cloud build) before `npx cap sync ios`.
//   node scripts/build-app.js [production|staging] [--no-sdk]     (production by default; --no-sdk: the CDN, for a quick try)
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { build, envOf } = require('./build-site.js');
const ROOT = path.join(__dirname, '..'), OUT_APP = path.join(ROOT, '_app');
const SDK = ['firebase-app.js', 'firebase-database.js', 'firebase-auth.js', 'firebase-functions.js', 'firebase-app-check.js'];
function versionOfSdk() {
  const m = fs.readFileSync(path.join(ROOT, 'src', 'net', 'connect.js'), 'utf8').match(/FIREBASE_VERSION = '([\d.]+)'/);
  if (!m) throw new Error('FIREBASE_VERSION not found in src/net/connect.js');
  return m[1];
}
// The page's head with the app's own tags (after <head>, before src/env.js reads them).
// opts.seq: the build's place in time, opts.live: a live update rather than the App Store's build (src/net/liveupdate.js).
function appHead(html, env, sdk, opts) {
  const tags = [`<meta name="ttc-env" content="${env}">`].concat(sdk ? ['<meta name="ttc-sdk" content="vendor/firebase/">'] : [])
    .concat(opts && opts.seq ? [`<meta name="ttc-seq" content="${opts.seq}">`] : [], opts && opts.live ? ['<meta name="ttc-live" content="1">'] : []);
  return html.replace(/<meta name="apple-itunes-app"[^>]*>\n?/i, '')   // (Safari's App Store banner is the web's alone: src/ui/getapp.js)
    .replace(/<head>\n?/i, m => m + tags.join('\n') + '\n');
}
// A CDN file, its imports of its sister files pointed at the copy next to it.
const localImports = (code, base) => code.split(base).join('./');
async function vendorSdk(dir) {
  const v = versionOfSdk(), base = `https://www.gstatic.com/firebasejs/${v}/`;
  fs.mkdirSync(dir, { recursive: true });
  try {
    for (const f of SDK) {
      const r = await fetch(base + f);
      if (!r.ok) throw new Error(`${base + f}: HTTP ${r.status}`);
      fs.writeFileSync(path.join(dir, f), localImports(await r.text(), base));
    }
  } catch (e) {                                                  // Google's CDN out of reach (a build machine whose network allows the package registry alone): the same files from the npm package of that version
    console.log(`  (the CDN did not answer: ${e.message}; taking firebase@${v}'s own copies of the files from the npm registry)`);
    for (const f of SDK) fs.writeFileSync(path.join(dir, f), localImports(fs.readFileSync(path.join(npmSdk(v), f), 'utf8'), base));
  }
  return v;
}
// The npm package `firebase` at version v, unpacked in a temp folder: it carries the CDN's own builds (firebase-app.js ...).
let npmDir = null;
function npmSdk(v) {
  if (npmDir) return npmDir;
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ttc-firebase-'));
  execSync(`npm pack firebase@${v} --silent`, { cwd: tmp, stdio: ['ignore', 'pipe', 'inherit'] });
  execSync(`tar -xzf firebase-${v}.tgz ${SDK.map(f => 'package/' + f).join(' ')}`, { cwd: tmp });
  return (npmDir = path.join(tmp, 'package'));
}
// iCloud Drive's conflict copies ("client 2.js", "src 3"), which the project's folder gets when iCloud syncs it: never in the app.
const isConflictCopy = name => / \d+(\.[\w.]+)?$/.test(name);
function dropConflictCopies(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (isConflictCopy(e.name)) fs.rmSync(p, { recursive: true, force: true });
    else if (e.isDirectory()) dropConflictCopies(p);
  }
}
async function buildApp(env, sha, opts) {
  const OUT = (opts && opts.out) || OUT_APP;
  build(env, sha, OUT, { app: true });
  dropConflictCopies(OUT);
  for (const f of ['admin.html', 'admin.js', 'styles.html', 'robots.txt', 'version.json']) fs.rmSync(path.join(OUT, f), { force: true });
  fs.rmSync(path.join(OUT, '.well-known'), { recursive: true, force: true });
  const sdk = !(opts && opts.noSdk);
  const v = sdk ? await vendorSdk(path.join(OUT, 'vendor', 'firebase')) : null;
  const p = path.join(OUT, 'index.html');
  fs.writeFileSync(p, appHead(fs.readFileSync(p, 'utf8'), env, sdk, opts));
  return { out: OUT, sdk: v };
}
module.exports = { appHead, localImports, isConflictCopy, dropConflictCopies, buildApp, SDK };
if (require.main === module) {
  const args = process.argv.slice(2), env = envOf(args.find(a => !a.startsWith('--')) || 'production');
  let sha = process.env.GITHUB_SHA || '';
  if (!sha) try { sha = execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch (e) { sha = 'unknown'; }
  buildApp(env, sha, { noSdk: args.includes('--no-sdk'), seq: fs.existsSync(require('./live-key.js').pubFile(env)) ? require('./build-live.js').seqOf(sha) : 0 }).then(r => console.log(`Built _app/ for ${env} at ${sha.slice(0, 7)}${r.sdk ? ` with Firebase ${r.sdk}` : ' (the SDK from the CDN)'}.`))
    .catch(e => { console.error('Could not build the app: ' + e.message); process.exit(1); });
}
