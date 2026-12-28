'use strict';
// The iOS project file (scripts/ios-setup.js projectText): the Firebase config file whole in it, its file reference,
// its place in the App group and in the app's resources. Its reference was once left out (the "already there?" check
// matched the build file naming it), so Xcode built the app without GoogleService-Info.plist and native Google
// sign-in said "provider is not enabled" (November 2026). The committed project is held to it too.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { projectText } = require('../../scripts/ios-setup.js');

const PBX = path.join(__dirname, '..', '..', 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
const REF = '5A0F1A00C0DE0000000F0001 /* GoogleService-Info.plist */ = {isa = PBXFileReference;';
const BUILD = '5A0F1A00C0DE0000000F0002 /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile;';
const committed = fs.readFileSync(PBX, 'utf8');
const without = s => s.split('\n').filter(l => !/5A0F1A00C0DE0000000F000[12]/.test(l)).join('\n');   // the project before the plist was added

test('ios-setup: the plist goes in whole (reference, App group, resources), from a project without it', () => {
  const s = projectText(without(committed), 7);
  assert.ok(s.includes(REF), 'its file reference');
  assert.ok(s.includes(BUILD), 'its build file');
  assert.ok(s.includes('5A0F1A00C0DE0000000F0001 /* GoogleService-Info.plist */,'), 'in the App group');
  assert.ok(s.includes('5A0F1A00C0DE0000000F0002 /* GoogleService-Info.plist in Resources */,'), 'in the resources');
});
test('ios-setup: a project with the build file but not the reference (the old bug) gets the reference', () => {
  const broken = committed.split('\n').filter(l => !l.includes(REF)).join('\n');
  assert.ok(!broken.includes(REF));
  assert.ok(projectText(broken, 7).includes(REF));
});
test('ios-setup: run twice, the same project (nothing doubled)', () => {
  const once = projectText(without(committed), 7);
  assert.equal(projectText(once, 7), once);
  assert.equal(once.split(REF).length, 2, 'one reference');
});
test('ios-setup: the committed project has the plist whole', () => {
  for (const t of [REF, BUILD, '5A0F1A00C0DE0000000F0001 /* GoogleService-Info.plist */,', '5A0F1A00C0DE0000000F0002 /* GoogleService-Info.plist in Resources */,']) assert.ok(committed.includes(t), t);
});

test('ios-setup: StoreKit, the local Premium plugin and both Capacitor bridge entry points survive rebuilds', () => {
  const root = path.join(__dirname, '..', '..', 'ios', 'App', 'App');
  const scene = fs.readFileSync(path.join(root, 'SceneDelegate.swift'), 'utf8');
  assert.match(scene, /rootViewController = GameViewController\(\)/);
  assert.match(scene, /registerPluginInstance\(PremiumPlugin\(\)\)/);
  assert.match(fs.readFileSync(path.join(root, 'Base.lproj', 'Main.storyboard'), 'utf8'), /customClass="GameViewController" customModule="App"/);
  assert.match(scene, /registerPluginInstance\(GameCenterPlugin\(\)\)/);
  assert.match(scene, /registerPluginInstance\(InviteSharePlugin\(\)\)/);
  for (const f of [path.join(root, 'App.entitlements'), path.join(root, '..', '..', '..', 'scripts', 'ios-setup.js')]) assert.match(fs.readFileSync(f, 'utf8'), /<key>com\.apple\.developer\.game-center<\/key>\s*<true\/>/, f);
  const bare = committed.split('\n').filter(l => !/(GameCenter|InviteShare)Plugin\.swift/.test(l)).join('\n');   // (a project from before Game Center and the invite sheet)
  for (const s of [committed, projectText(committed, 1), projectText(bare, 1)]) {
    assert.match(s, /PBXSourcesBuildPhase;[^)]*GameCenterPlugin\.swift in Sources \*\//);
    assert.equal(s.match(/GameCenterPlugin\.swift/g).length, 6);
    assert.match(s, /PBXSourcesBuildPhase;[^)]*InviteSharePlugin\.swift in Sources \*\//);
    assert.equal(s.match(/InviteSharePlugin\.swift/g).length, 6);
    assert.match(s, /com\.apple\.InAppPurchase = \{\s*enabled = 1;/);
    assert.match(s, /PremiumPlugin\.swift \*\/ = \{isa = PBXFileReference;/);
    assert.match(s, /PBXSourcesBuildPhase;[^)]*PremiumPlugin\.swift in Sources \*\//);
    assert.equal(s.match(/PremiumPlugin\.swift in Sources \*\//g).length, 2, 'one build file and one source');
  }
});

// The December 2026 iOS audit: the committed project is the current client's (its marketing version is CLIENT_VERSION,
// docs/ios-plan.md), the app is always light (the page is a light one: in Dark Mode the status bar's text would turn white
// over the cream), the web view's own background is the game's cream (no white flash between the launch screen and the
// page), the app is one for iPhone (upright) and iPad (any way up, in any window: ui/duo.js), and the launch screen's picture is the one npm run app-icons draws (the Comic Chaos logo).
test('the committed iOS project: the client\'s version, light appearance, the cream web view, portrait on iPhone, the launch art', () => {
  const root = path.join(__dirname, '..', '..');
  const v = fs.readFileSync(path.join(root, 'src', 'core', 'client.js'), 'utf8').match(/CLIENT_VERSION = '([\d.]+)'/)[1];
  const mv = [...committed.matchAll(/MARKETING_VERSION = ([\d.]+);/g)].map(m => m[1]);
  assert.deepEqual(mv, [v, v], 'MARKETING_VERSION is CLIENT_VERSION in both configurations');
  const info = fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Info.plist'), 'utf8');
  assert.match(info, /<key>UIUserInterfaceStyle<\/key>\s*<string>Light<\/string>/);
  assert.match(info, /<key>UISupportedInterfaceOrientations<\/key>\s*<array>\s*<string>UIInterfaceOrientationPortrait<\/string>\s*<\/array>/, 'an iPhone: portrait alone');
  assert.equal((info.match(/<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>([\s\S]*?)<\/array>/)[1].match(/<string>/g) || []).length, 4, 'an iPad: every way up, which its split windows need');
  assert.doesNotMatch(info, /UIRequiresFullScreen/, 'in any window');
  assert.deepEqual([...committed.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].map(m => m[1]), ['"1,2"', '"1,2"'], 'iPhone and iPad, both configurations');
  assert.match(info, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/, 'no export-compliance question');
  assert.match(fs.readFileSync(path.join(root, 'scripts', 'ios-setup.js'), 'utf8'), /UIUserInterfaceStyle/, 'ios-setup writes it every build');
  const cap = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
  assert.equal(cap.ios.backgroundColor, '#f4e6c8'); assert.equal(cap.ios.contentInset, 'never'); assert.equal(cap.webDir, '_app');
  const { LAUNCH_SLOTS } = require('../../scripts/ios-setup.js');
  const sizes = { 'launch.png': [1290, 2796], 'launch@2x.png': [860, 1864], 'launch@1x.png': [430, 932], 'launch-ipad@2x.png': [2048, 2048], 'launch-ipad@1x.png': [1024, 1024] };
  for (const [slot, art] of LAUNCH_SLOTS) {
    const a = fs.readFileSync(path.join(root, 'assets', 'app', art));
    assert.ok(a.equals(fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset', slot))), slot + ' is ' + art);
    assert.deepEqual([a.readUInt32BE(16), a.readUInt32BE(20)], sizes[art], art + ': its own scale\'s size (a phone\'s tall, an iPad\'s square)');
  }
  const set = JSON.parse(fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset', 'Contents.json'), 'utf8'));
  assert.deepEqual(Object.fromEntries(set.images.map(i => [(i.idiom === 'ipad' ? 'ipad ' : '') + i.scale, i.filename])), { 'ipad 2x': LAUNCH_SLOTS[3][0], 'ipad 1x': LAUNCH_SLOTS[4][0], '3x': LAUNCH_SLOTS[0][0], '2x': LAUNCH_SLOTS[1][0], '1x': LAUNCH_SLOTS[2][0] });
  // The launch screen (November 2026): the Face-off page filling the screen (aspect fill) over a fixed yellow, the same in
  // Dark Mode (no system color), and ios-setup writes it so every build.
  const sb = fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Base.lproj', 'LaunchScreen.storyboard'), 'utf8');
  assert.match(sb, /image="Splash"/); assert.match(sb, /contentMode="scaleAspectFill"/);
  assert.match(sb, /<color key="backgroundColor" red="0\.9647\d*" green="0\.7607\d*" blue="0\.1058\d*" alpha="1" colorSpace="custom" customColorSpace="sRGB"\/>/, 'the game\'s yellow, fixed');
  assert.doesNotMatch(sb, /systemColor="systemBackgroundColor"\/>\s*<\/imageView>/, 'never the system background (it turns black in Dark Mode)');
  const setup = fs.readFileSync(path.join(root, 'scripts', 'ios-setup.js'), 'utf8');
  assert.match(setup, /'launch\.png'/); assert.match(setup, /scaleAspectFill/);
  assert.ok(fs.readFileSync(path.join(root, 'assets', 'app', 'icon-1024.png')).equals(fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'))), 'the app icon is the Face-off one');
});

// No Facebook SDK (December 2026): the sign-in plugin's Swift package brings Google Sign-In and Facebook's SDK by default
// (traits "Google" and "Facebook"); the game signs in with Google and Apple only, so its traits are ["Google"], set in
// capacitor.config.json (written by ios-setup before every `cap sync`) and in the Package.swift `cap sync` writes from it.
test('the sign-in plugin without Facebook: traits ["Google"] in the config, ios-setup and the committed Package.swift', () => {
  const root = path.join(__dirname, '..', '..'), { capConfigText, AUTH_PLUGIN, AUTH_TRAITS } = require('../../scripts/ios-setup.js');
  assert.deepEqual(AUTH_TRAITS, ['Google']);
  const cfgText = fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8');
  assert.equal(capConfigText(cfgText), cfgText, 'the committed config is the one ios-setup writes');
  const spm = JSON.parse(cfgText).experimental.ios.spm;
  assert.equal(spm.swiftToolsVersion, '6.1', 'package traits need Swift tools 6.1');
  assert.deepEqual(spm.packageTraits[AUTH_PLUGIN], ['Google']);
  // a config without it (as `cap init` would write) gets it, keeping everything else; run twice, the same
  const bare = JSON.stringify({ appId: 'a', plugins: { FirebaseAuthentication: { providers: ['google.com', 'apple.com'] } } });
  const fixed = capConfigText(bare), c = JSON.parse(fixed);
  assert.deepEqual(c.experimental.ios.spm.packageTraits[AUTH_PLUGIN], ['Google']);
  assert.deepEqual(c.plugins.FirebaseAuthentication.providers, ['google.com', 'apple.com']);
  assert.equal(capConfigText(fixed), fixed);
  // a config that asked for Facebook's trait is put back to Google alone
  assert.deepEqual(JSON.parse(capConfigText(JSON.stringify({ experimental: { ios: { spm: { packageTraits: { [AUTH_PLUGIN]: ['Google', 'Facebook'] } } } } }))).experimental.ios.spm.packageTraits[AUTH_PLUGIN], ['Google']);
  // the plugin is never asked for Facebook sign-in
  assert.ok(!JSON.parse(cfgText).plugins.FirebaseAuthentication.providers.includes('facebook.com'));
  // the committed Package.swift (cap sync's): tools 6.1, the plugin with traits ["Google"], nothing of Facebook
  const pkg = fs.readFileSync(path.join(root, 'ios', 'App', 'CapApp-SPM', 'Package.swift'), 'utf8');
  assert.match(pkg, /^\/\/ swift-tools-version: 6\.1/);
  assert.match(pkg, /\.package\(name: "CapacitorFirebaseAuthentication", path: "[^"]+", traits: \["Google"\]\)/);
  assert.doesNotMatch(pkg, /facebook/i);
});

// The app's privacy manifest (App Store Review: required): no tracking, every data type docs/app-privacy-labels.md says the
// code collects, each linked to the account, and the file whole in the project (reference, App group, Resources).
test('the privacy manifest: no tracking, the labels\' data types, in the app\'s resources', () => {
  const root = path.join(__dirname, '..', '..'), { privacyText, COLLECTED } = require('../../scripts/ios-setup.js');
  const xml = fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'PrivacyInfo.xcprivacy'), 'utf8');
  assert.equal(xml, privacyText(), 'the committed manifest is the one ios-setup writes');
  assert.match(xml, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.doesNotMatch(xml, /<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/, 'nothing collected for tracking');
  const labels = fs.readFileSync(path.join(root, 'docs', 'app-privacy-labels.md'), 'utf8');
  const named = { EmailAddress: 'Email Address', UserID: 'User ID', DeviceID: 'Device ID', PurchaseHistory: 'Purchase History', EmailsOrTextMessages: 'Emails or Text Messages', GameplayContent: 'Gameplay Content', CustomerSupport: 'Customer Support', OtherUserContent: 'Other User Content', ProductInteraction: 'Product Interaction', OtherDiagnosticData: 'Other Diagnostic Data' };
  for (const [t] of COLLECTED) assert.match(labels, new RegExp('\\*\\*[^|]*' + named[t] + '\\*\\* \\| Yes'), t + ' is a Yes in the labels');
  for (const t of ['5A0F1A00C0DE0000000F0004 /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference;', '5A0F1A00C0DE0000000F0004 /* PrivacyInfo.xcprivacy */,', '5A0F1A00C0DE0000000F0005 /* PrivacyInfo.xcprivacy in Resources */,']) assert.ok(committed.includes(t), t);
});
