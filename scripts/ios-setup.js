'use strict';
// The iOS project's own settings (docs/ios-plan.md), applied to what `npx cap add ios` generated, the same every time
// (run by `npm run ios:build`; safe to run again). Plain files only (no Xcode, no network), so it can be checked anywhere:
//   - signing: the team, the bundle ID, automatic signing, the marketing version (CLIENT_VERSION) and a build number,
//   - the entitlements file: Sign in with Apple and the Associated Domains (Universal Links) for tictacchaos.com and staging,
//   - the Firebase config for the build: GoogleService-Info.plist (production or staging) copied in and put in the app's
//     resources, with its REVERSED_CLIENT_ID as the Google sign-in URL scheme in Info.plist,
//   - Info.plist: arm64 only, no export-compliance question (the app uses only the system's encryption), the URL scheme,
//     the light appearance always (UIUserInterfaceStyle: the page is a light one, so the status bar's text stays dark
//     over it with the phone in Dark Mode, where it would turn white on the cream),
//   - the app icon and the launch screen from `npm run app-icons` (assets/app/), the launch picture filling the screen over the game's yellow,
//   - AppDelegate: the ambient audio session (the silent switch mutes the game, as in a web page).
//   node scripts/ios-setup.js [production|staging] [--build N] [--plists DIR]
// The Firebase config files are not in the repository (ios-config/ is ignored): they are looked for in --plists, $IOS_PLIST_DIR,
// ios-config/, ~/Desktop/ttc-ios/ and ~/Downloads/, as GoogleService-Info.production.plist / .staging.plist, or the names
// Firebase gives them (GoogleService-Info.plist for production, "GoogleService-Info staging.plist" for staging).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.join(__dirname, '..'), IOS = path.join(ROOT, 'ios', 'App'), APP = path.join(IOS, 'App');
const PBX = path.join(IOS, 'App.xcodeproj', 'project.pbxproj');
const cfg = require('./app-config.js');
const BEGIN = '<!-- ttc-ios-setup:begin -->', END = '<!-- ttc-ios-setup:end -->';
const rd = f => fs.readFileSync(f, 'utf8'), wr = (f, s) => fs.writeFileSync(f, s);
const log = m => console.log('  ' + m);

function die(m) { console.error('ios-setup: ' + m); process.exit(1); }
function plistValue(xml, key) { const m = xml.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`)); return m ? m[1] : null; }

// The Firebase config for this build.
function findPlist(env, dirs) {
  const names = env === 'staging' ? ['GoogleService-Info.staging.plist', 'GoogleService-Info staging.plist', 'GoogleService-Info-staging.plist', 'GoogleService-Info_staging.plist']
    : ['GoogleService-Info.production.plist', 'GoogleService-Info.plist'];
  for (const d of dirs) for (const n of names) { const f = path.join(d, n); if (fs.existsSync(f)) return f; }
  return null;
}
function firebasePlist(env, extraDir) {
  const dirs = [extraDir, process.env.IOS_PLIST_DIR, path.join(ROOT, 'ios-config'), path.join(os.homedir(), 'Desktop', 'ttc-ios'), path.join(os.homedir(), 'Downloads')].filter(Boolean);
  const f = findPlist(env, dirs);
  if (!f) die(`no GoogleService-Info plist for ${env}: put it in ios-config/ (GoogleService-Info.${env}.plist) or pass --plists DIR (looked in ${dirs.join(', ')})`);
  const xml = rd(f), want = env === 'staging' ? 'tic-tac-chaos-staging' : 'tic-tac-chaos';
  if (plistValue(xml, 'BUNDLE_ID') !== cfg.bundleId) die(`${f} is for the bundle ID ${plistValue(xml, 'BUNDLE_ID')}, not ${cfg.bundleId}: add the iOS app with that bundle ID in the Firebase console and download its plist again`);
  if (plistValue(xml, 'PROJECT_ID') !== want) die(`${f} is for the project ${plistValue(xml, 'PROJECT_ID')}, not ${want}`);
  const rev = plistValue(xml, 'REVERSED_CLIENT_ID');
  if (!rev) die(`${f} has no REVERSED_CLIENT_ID: enable Google sign-in in the Firebase console, then download the plist again`);
  return { file: f, reversed: rev, project: want };
}

// ---- Info.plist
function infoPlist(reversed) {
  const p = path.join(APP, 'Info.plist');
  let s = rd(p);
  s = s.replace(new RegExp(`\\s*${BEGIN}[\\s\\S]*?${END}`), '');
  s = s.replace(/<string>armv7<\/string>/, '<string>arm64</string>');
  // Orientation: an iPhone upright alone (a folding one's inner screen turns with the hand whatever this says); an iPad all
  // four ways, which its split windows ask for. Never UIRequiresFullScreen: the page lays itself out in any window (ui/duo.js).
  s = s.replace(/(<key>UISupportedInterfaceOrientations<\/key>\s*<array>)[\s\S]*?(<\/array>)/, '$1\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t$2');
  s = s.replace(/(<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>)[\s\S]*?(<\/array>)/, '$1' + ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight'].map(o => `\n\t\t<string>UIInterfaceOrientation${o}</string>`).join('') + '\n\t$2');
  s = s.replace(/\s*<key>UIRequiresFullScreen<\/key>\s*<(true|false)\/>/, '');
  const block = `
	${BEGIN}
	<key>CFBundleURLTypes</key>
	<array>
		<dict>
			<key>CFBundleTypeRole</key>
			<string>Editor</string>
			<key>CFBundleURLName</key>
			<string>google-sign-in</string>
			<key>CFBundleURLSchemes</key>
			<array>
				<string>${reversed}</string>
			</array>
		</dict>
	</array>
	<key>UIBackgroundModes</key>
	<array>
		<string>remote-notification</string>
	</array>
	<key>ITSAppUsesNonExemptEncryption</key>
	<false/>
	<key>UIUserInterfaceStyle</key>
	<string>Light</string>
	${END}`;
  s = s.replace(/\n<\/dict>\s*<\/plist>\s*$/, `${block}\n</dict>\n</plist>\n`);
  if (!s.includes(reversed)) die('could not write the URL scheme into Info.plist');
  wr(p, s);
  log(`Info.plist: URL scheme ${reversed}, arm64, no export-compliance question, portrait only (iPhone only), the light appearance always (the page is light: dark status-bar text over it in Dark Mode too)`);
}

// ---- Entitlements
function entitlements() {
  wr(path.join(APP, 'App.entitlements'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.developer.applesignin</key>
	<array>
		<string>Default</string>
	</array>
	<key>aps-environment</key>
	<string>development</string>
	<key>com.apple.developer.game-center</key>
	<true/>
	<key>com.apple.developer.associated-domains</key>
	<array>
		<string>applinks:tictacchaos.com</string>
		<string>applinks:staging.tictacchaos.com</string>
	</array>
</dict>
</plist>
`);
  log('App.entitlements: Sign in with Apple, Game Center, push notifications (aps-environment: Xcode makes it production for TestFlight and the App Store), applinks:tictacchaos.com and applinks:staging.tictacchaos.com');
}

// ---- the Xcode project (project.pbxproj): the two files it must know, the signing and version settings
const ID = { plistRef: '5A0F1A00C0DE0000000F0001', plistBuild: '5A0F1A00C0DE0000000F0002', entRef: '5A0F1A00C0DE0000000F0003', privRef: '5A0F1A00C0DE0000000F0004', privBuild: '5A0F1A00C0DE0000000F0005' };
// The app's privacy manifest (App Store: every app declares what it collects and the required-reason APIs its own code
// calls). What it collects is docs/app-privacy-labels.md's table: every type linked to the account, none for tracking.
// The app's own native code calls no required-reason API (the game's storage is WebKit's localStorage); Capacitor and the
// Firebase iOS SDK ship their own manifests for theirs. Kept in step with that doc by tests/server/ios-setup.test.js.
const COLLECTED = [['EmailAddress', ['AppFunctionality']], ['UserID', ['AppFunctionality', 'Analytics']], ['DeviceID', ['AppFunctionality', 'Analytics']],
  ['PurchaseHistory', ['AppFunctionality']], ['EmailsOrTextMessages', ['AppFunctionality']],
  ['GameplayContent', ['AppFunctionality', 'Analytics']], ['CustomerSupport', ['AppFunctionality']], ['OtherUserContent', ['AppFunctionality']],
  ['ProductInteraction', ['AppFunctionality', 'Analytics']], ['OtherDiagnosticData', ['AppFunctionality']]];
// The system calls Apple wants a reason for: the live-update plugin's, which has no manifest of its own (its settings and
// list of updates, how long a start took, room for a download, its files' dates).
const ACCESSED = [['UserDefaults', 'CA92.1'], ['SystemBootTime', '35F9.1'], ['DiskSpace', 'E174.1'], ['FileTimestamp', 'C617.1']];
function privacyText() {
  const item = ([type, purposes]) => `		<dict>
			<key>NSPrivacyCollectedDataType</key>
			<string>NSPrivacyCollectedDataType${type}</string>
			<key>NSPrivacyCollectedDataTypeLinked</key>
			<true/>
			<key>NSPrivacyCollectedDataTypeTracking</key>
			<false/>
			<key>NSPrivacyCollectedDataTypePurposes</key>
			<array>
${purposes.map(x => `				<string>NSPrivacyCollectedDataTypePurpose${x}</string>`).join('\n')}
			</array>
		</dict>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>NSPrivacyTracking</key>
	<false/>
	<key>NSPrivacyTrackingDomains</key>
	<array/>
	<key>NSPrivacyCollectedDataTypes</key>
	<array>
${COLLECTED.map(item).join('\n')}
	</array>
	<key>NSPrivacyAccessedAPITypes</key>
	<array>
${ACCESSED.map(([type, why]) => `		<dict>
			<key>NSPrivacyAccessedAPIType</key>
			<string>NSPrivacyAccessedAPICategory${type}</string>
			<key>NSPrivacyAccessedAPITypeReasons</key>
			<array>
				<string>${why}</string>
			</array>
		</dict>`).join('\n')}
	</array>
</dict>
</plist>
`;
}
function privacy() { wr(path.join(APP, 'PrivacyInfo.xcprivacy'), privacyText()); log(`PrivacyInfo.xcprivacy: no tracking, ${COLLECTED.length} data types collected (docs/app-privacy-labels.md)`); }
function clientVersion() {
  const m = rd(path.join(ROOT, 'src', 'core', 'client.js')).match(/CLIENT_VERSION = '(\d+(?:\.\d+){0,2})'/);
  if (!m) die('CLIENT_VERSION not found in src/core/client.js');
  return m[1];
}
function project(build) {
  const s = projectText(rd(PBX), build);
  wr(PBX, s);
  log(`project: team ${cfg.teamId}, ${cfg.bundleId}, automatic signing, version ${clientVersion()} (${build}), entitlements, GoogleService-Info.plist and PrivacyInfo.xcprivacy in the resources, iPhone only`);
}
// The project file's text with the two files, signing and versions set (pure: tests/server/ios-setup.test.js).
function projectText(s, build) {
  // (an entry is there once its own definition is: "<id> /* name */ = {". The id alone is not enough: the plist's build
  // file names its file reference's id, which once made the reference look present and left it out, so Xcode had a
  // dangling reference and built the app without GoogleService-Info.plist: native sign-in "provider is not enabled")
  const add = (marker, section, line) => { if (!s.includes(line.slice(0, line.indexOf(' = {')).trim() + ' = {')) { const at = s.indexOf(marker); if (at < 0) die(`project.pbxproj: no ${marker}`); s = s.slice(0, at + marker.length) + '\n' + line + s.slice(at + marker.length); } };
  add('/* Begin PBXBuildFile section */', 'build', `\t\t${ID.plistBuild} /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile; fileRef = ${ID.plistRef} /* GoogleService-Info.plist */; };`);
  add('/* Begin PBXFileReference section */', 'ref', `\t\t${ID.plistRef} /* GoogleService-Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = "GoogleService-Info.plist"; sourceTree = "<group>"; };`);
  add('/* Begin PBXFileReference section */', 'ref', `\t\t${ID.entRef} /* App.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = App.entitlements; sourceTree = "<group>"; };`);
  add('/* Begin PBXBuildFile section */', 'build', `\t\t${ID.privBuild} /* PrivacyInfo.xcprivacy in Resources */ = {isa = PBXBuildFile; fileRef = ${ID.privRef} /* PrivacyInfo.xcprivacy */; };`);
  add('/* Begin PBXFileReference section */', 'ref', `\t\t${ID.privRef} /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference; lastKnownFileType = text.xml; path = PrivacyInfo.xcprivacy; sourceTree = "<group>"; };`);
  // The local StoreKit, Game Center and invite-sharing plugins belong to the app target, outside the packages that cap sync manages.
  // Swift links StoreKit and GameKit through the import. In-App Purchase has no App.entitlements entry.
  if (!s.includes('com.apple.InAppPurchase')) {
    const target = /(TargetAttributes = \{\s*504EC3031FED79650016851F = \{\n)/;
    if (!target.test(s)) die('project.pbxproj: the App target attributes were not found');
    s = s.replace(target, '$1\t\t\t\t\t\tSystemCapabilities = {\n\t\t\t\t\t\t\tcom.apple.InAppPurchase = {\n\t\t\t\t\t\t\t\tenabled = 1;\n\t\t\t\t\t\t\t};\n\t\t\t\t\t\t};\n');
  }
  const swift = [['5A0F1A00C0DE0000000F0006', '5A0F1A00C0DE0000000F0007', 'PremiumPlugin.swift'], ['5A0F1A00C0DE0000000F0008', '5A0F1A00C0DE0000000F0009', 'GameCenterPlugin.swift'], ['5A0F1A00C0DE0000000F000A', '5A0F1A00C0DE0000000F000B', 'InviteSharePlugin.swift']];
  for (const [ref, build, name] of swift) {
    add('/* Begin PBXFileReference section */', 'ref', `\t\t${ref} /* ${name} */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = ${name}; sourceTree = "<group>"; };`);
    add('/* Begin PBXBuildFile section */', 'build', `\t\t${build} /* ${name} in Sources */ = {isa = PBXBuildFile; fileRef = ${ref} /* ${name} */; };`);
    const sources = s.match(/(\/\* Sources \*\/ = \{\s*isa = PBXSourcesBuildPhase;[\s\S]*?files = \(\n)/);
    if (!sources) die('project.pbxproj: the Sources build phase was not found');
    if (!s.includes(`${build} /* ${name} in Sources */,`)) s = s.replace(sources[1], `${sources[1]}\t\t\t\t${build} /* ${name} in Sources */,\n`);
  }
  // the App group's children, and the Resources build phase's files
  const grp = s.match(/(504EC3061FED79650016851F \/\* App \*\/ = \{\s*isa = PBXGroup;\s*children = \(\n)/);
  if (!grp) die('project.pbxproj: the App group was not found');
  for (const [id, name] of [[ID.plistRef, 'GoogleService-Info.plist'], [ID.entRef, 'App.entitlements'], [ID.privRef, 'PrivacyInfo.xcprivacy'], ...swift.map(([ref, , name]) => [ref, name])]) if (!s.includes(`${id} /* ${name} */,`)) s = s.replace(grp[1], `${grp[1]}\t\t\t\t${id} /* ${name} */,\n`);
  const res = s.match(/(\/\* Resources \*\/ = \{\s*isa = PBXResourcesBuildPhase;[\s\S]*?files = \(\n)/);
  if (!res) die('project.pbxproj: the Resources build phase was not found');
  if (!s.includes(`${ID.plistBuild} /* GoogleService-Info.plist in Resources */,`)) s = s.replace(res[1], `${res[1]}\t\t\t\t${ID.plistBuild} /* GoogleService-Info.plist in Resources */,\n`);
  if (!s.includes(`${ID.privBuild} /* PrivacyInfo.xcprivacy in Resources */,`)) s = s.replace(res[1], `${res[1]}\t\t\t\t${ID.privBuild} /* PrivacyInfo.xcprivacy in Resources */,\n`);
  // signing and versions, in the app target's two configurations (Debug, Release): the ones that name PRODUCT_BUNDLE_IDENTIFIER
  // One app for iPhone and iPad (December 2026; iPhone only until then): TARGETED_DEVICE_FAMILY 1,2.
  const settings = { CODE_SIGN_ENTITLEMENTS: 'App/App.entitlements', DEVELOPMENT_TEAM: cfg.teamId, CODE_SIGN_STYLE: 'Automatic', PRODUCT_BUNDLE_IDENTIFIER: cfg.bundleId, MARKETING_VERSION: clientVersion(), CURRENT_PROJECT_VERSION: String(build), TARGETED_DEVICE_FAMILY: '1,2' };
  let n = 0;
  s = s.replace(/(buildSettings = \{\n)((?:(?!\n\t\t\t\};)[\s\S])*?PRODUCT_BUNDLE_IDENTIFIER[\s\S]*?\n)(\t\t\t\};)/g, (m, a, body, z) => {
    n++;
    for (const [k, v] of Object.entries(settings)) {
      const line = `\t\t\t\t${k} = ${/[^\w./-]/.test(v) ? `"${v}"` : v};\n`;
      body = new RegExp(`\\t\\t\\t\\t${k} = [^\\n]*;\\n`).test(body) ? body.replace(new RegExp(`\\t\\t\\t\\t${k} = [^\\n]*;\\n`), line) : body + line;
    }
    return a + body + z;
  });
  if (n !== 2) die(`project.pbxproj: expected the app target's 2 build configurations, found ${n}`);
  // each file whole: its reference, in the App group, and the plist in the resources (else Xcode leaves it out of the app)
  const need = [[`${ID.plistRef} /* GoogleService-Info.plist */ = {isa = PBXFileReference;`, 'the plist\'s file reference'], [`${ID.entRef} /* App.entitlements */ = {isa = PBXFileReference;`, 'the entitlements\' file reference'],
    [`${ID.plistBuild} /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile;`, 'the plist\'s build file'], [`${ID.plistBuild} /* GoogleService-Info.plist in Resources */,`, 'the plist in the resources'], [`${ID.plistRef} /* GoogleService-Info.plist */,`, 'the plist in the App group'],
    [`${ID.privRef} /* PrivacyInfo.xcprivacy */ = {isa = PBXFileReference;`, 'the privacy manifest\'s file reference'], [`${ID.privBuild} /* PrivacyInfo.xcprivacy in Resources */,`, 'the privacy manifest in the resources'], [`${ID.privRef} /* PrivacyInfo.xcprivacy */,`, 'the privacy manifest in the App group']];
  for (const [t, what] of need) if (!s.includes(t)) die(`project.pbxproj: ${what} is missing`);
  return s;
}

// ---- icon and launch screen
// The launch screen (November 2026): the Face-off page (assets/app/launch.png, scripts/make-app-icons.js), a phone-tall
// picture filling the screen (aspect fill), behind it the game's yellow (--o, #f6c21b) as a fixed sRGB color, so nothing
// changes in Dark Mode. iOS caches a launch screen: after changing it, delete the app (or restart the phone) to see the new one.
// The Splash set's slots (Capacitor's names) and the picture each takes: 3x, 2x, 1x; then an iPad's own, a square (2x, 1x).
const LAUNCH_SLOTS = [['splash-2732x2732.png', 'launch.png'], ['splash-2732x2732-1.png', 'launch@2x.png'], ['splash-2732x2732-2.png', 'launch@1x.png'], ['splash-ipad@2x.png', 'launch-ipad@2x.png'], ['splash-ipad.png', 'launch-ipad@1x.png']];
const splashSet = () => ({ images: [['universal', '1x', 2], ['universal', '2x', 1], ['universal', '3x', 0], ['ipad', '1x', 4], ['ipad', '2x', 3]].map(([idiom, scale, i]) => ({ idiom, filename: LAUNCH_SLOTS[i][0], scale })), info: { version: 1, author: 'xcode' } });
const LAUNCH_BG = '<color key="backgroundColor" red="0.96470588235294119" green="0.76078431372549016" blue="0.10588235294117647" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>';
function art() {
  const icon = path.join(ROOT, 'assets', 'app', 'icon-1024.png'), launch = LAUNCH_SLOTS.map(([, a]) => path.join(ROOT, 'assets', 'app', a));
  for (const f of [icon, ...launch]) if (!fs.existsSync(f)) die(`${f} is missing: run npm run app-icons`);
  const set = path.join(APP, 'Assets.xcassets', 'AppIcon.appiconset');
  fs.copyFileSync(icon, path.join(set, 'AppIcon-512@2x.png'));          // (the template's one slot, Single Size, now the game's icon)
  const splash = path.join(APP, 'Assets.xcassets', 'Splash.imageset');
  LAUNCH_SLOTS.forEach(([slot], i) => fs.copyFileSync(launch[i], path.join(splash, slot)));
  wr(path.join(splash, 'Contents.json'), JSON.stringify(splashSet(), null, 2) + '\n');
  const sb = path.join(APP, 'Base.lproj', 'LaunchScreen.storyboard');
  let s = rd(sb);
  s = s.replace('contentMode="scaleAspectFit"', 'contentMode="scaleAspectFill"');                          // (the phone-tall picture fills every screen: assets/app/launch.png, its art inside the crop of the shortest iPhone)
  s = s.replace(/<color key="backgroundColor" (systemColor="systemBackgroundColor"|red="[^"]*" green="[^"]*" blue="[^"]*")[^/]*\/>/, LAUNCH_BG);   // (a fixed color, never the system's: the same in Dark Mode)
  s = s.replace(/<image name="Splash" width="\d+" height="\d+"\/>/, '<image name="Splash" width="430" height="932"/>');
  wr(sb, s);
  log('icon (Single Size 1024) and launch screen (the Face-off page, filling the screen) from assets/app/');
}

// ---- AppDelegate: the ambient audio session, and the push notifications' device token handed to the plugin
// (@capacitor-firebase/messaging's README: the two methods post Capacitor's notifications, which the plugin turns into the
// FCM token; net/push.js).
const PUSH_SWIFT = `
    // Push notifications (net/push.js): APNs' device token, or its failure, handed to the Firebase Messaging plugin.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
`;
function appDelegateText(s) {
  if (!s.includes('AVAudioSession')) {
    s = s.replace('import Capacitor\n', 'import Capacitor\nimport AVFoundation\n');
    s = s.replace('        // Override point for customization after application launch.\n', '        // The game\'s sound is ambient: it mixes with other audio and the silent switch mutes it, as in a web page.\n        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])\n        try? AVAudioSession.sharedInstance().setActive(true)\n');
    if (!s.includes('AVAudioSession')) die('AppDelegate.swift: the didFinishLaunching override point was not found');
  }
  if (!s.includes('didRegisterForRemoteNotificationsWithDeviceToken')) {
    const at = s.lastIndexOf('\n}');
    if (at < 0) die('AppDelegate.swift: the end of the class was not found');
    s = s.slice(0, at) + '\n' + PUSH_SWIFT + s.slice(at);
  }
  return s;
}
function appDelegate() {
  const p = path.join(APP, 'AppDelegate.swift'), was = rd(p), s = appDelegateText(was);
  if (s !== was) wr(p, s);
  log('AppDelegate: ambient audio session, push notification token');
}

// ---- The sign-in plugin's SDKs (December 2026): @capacitor-firebase/authentication brings Google Sign-In and Facebook's SDK
// in by default (its Swift package's traits "Google" and "Facebook"). The game signs in with Google and Apple only, so the
// plugin's traits are set to ["Google"] in capacitor.config.json (its README's supported way: Capacitor's
// experimental.ios.spm.packageTraits, which needs swiftToolsVersion 6.1 and writes `traits: ["Google"]` into
// CapApp-SPM/Package.swift at `cap sync`): Facebook's frameworks, and their privacy manifests (which declare tracking),
// are left out of the app. Kept here so a config written afresh never brings them back (npm run ios:build runs this
// before `cap sync`). Apple sign-in is the plugin's own code (AuthenticationServices), in every trait.
const AUTH_PLUGIN = '@capacitor-firebase/authentication', AUTH_TRAITS = ['Google'], PUSH_PLUGIN = '@capacitor-firebase/messaging';
// Live updates (net/liveupdate.js): the plugin does only what the page asks (autoUpdate off), sends nothing to its maker (the
// three addresses empty), and takes back an update that has not said it started within appReadyTimeout. A new build from the
// App Store starts on its own files (resetWhenUpdate). The key that checks an update's signature is each environment's own,
// put into the app's copy of this config by liveKey below.
const LIVE = { autoUpdate: false, statsUrl: '', updateUrl: '', channelUrl: '', appReadyTimeout: 30000, responseTimeout: 600, autoDeleteFailed: true, autoDeletePrevious: true, resetWhenUpdate: true, stripShakeMenu: true };
function capConfigText(text) {
  const c = JSON.parse(text);
  const spm = (((c.experimental = c.experimental || {}).ios = c.experimental.ios || {}).spm = c.experimental.ios.spm || {});
  spm.swiftToolsVersion = '6.1';
  (spm.packageTraits = spm.packageTraits || {})[AUTH_PLUGIN] = AUTH_TRAITS.slice();
  ((spm.packageOptions = spm.packageOptions || {})[PUSH_PLUGIN] = spm.packageOptions[PUSH_PLUGIN] || {}).symlink = true;   // (its README: a SwiftPM package identity collision otherwise)
  ((c.plugins = c.plugins || {}).FirebaseMessaging = c.plugins.FirebaseMessaging || {}).presentationOptions = ['badge'];   // (December 2026, the owner's ask: with the app in front a notification shows no banner and plays no sound, only the icon's count changes)
  c.plugins.CapacitorUpdater = { ...LIVE };
  return JSON.stringify(c, null, 2) + '\n';
}
// After `cap sync`: the environment's public key (ios-config/live-update.<env>.pem, npm run live:key) into the app's own copy
// of the config. False: there is none, so this build carries no build number for updates (build-app.js) and takes none.
function liveKey(env, file = path.join(APP, 'capacitor.config.json')) {
  const pem = require('./live-key.js').pubFile(env);
  if (!fs.existsSync(pem)) return false;
  const c = JSON.parse(rd(file));
  c.plugins.CapacitorUpdater.publicKey = rd(pem);
  wr(file, JSON.stringify(c, null, 2) + '\n');
  return true;
}
function capConfig() {
  const p = path.join(ROOT, 'capacitor.config.json'), was = rd(p), now = capConfigText(was);
  if (now !== was) wr(p, now);
  log(`capacitor.config.json: ${AUTH_PLUGIN} traits ${JSON.stringify(AUTH_TRAITS)} (no Facebook SDK)`);
}

function main() {
  const args = process.argv.slice(2), env = args.includes('staging') ? 'staging' : 'production';
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  if (!cfg.teamId || !cfg.bundleId) die('scripts/app-config.js needs the teamId and the bundleId');
  if (!fs.existsSync(PBX)) die('no ios/ project: run `npx cap add ios` first (npm run ios:build does)');
  const build = Number(opt('--build') || process.env.IOS_BUILD || new Date().toISOString().replace(/\D/g, '').slice(2, 12));   // (YYMMDDHHMM: rises with every build, as App Store Connect asks)
  if (!Number.isInteger(build) || build < 1) die('--build must be a whole number');
  console.log(`ios-setup (${env}):`);
  const fb = firebasePlist(env, opt('--plists'));
  fs.copyFileSync(fb.file, path.join(APP, 'GoogleService-Info.plist'));
  log(`GoogleService-Info.plist: ${path.basename(fb.file)} (project ${fb.project})`);
  infoPlist(fb.reversed); entitlements(); privacy(); project(build); art(); appDelegate(); capConfig();
}
if (require.main === module) main();
module.exports = { LIVE, liveKey, ACCESSED, plistValue, findPlist, projectText, privacyText, COLLECTED, LAUNCH_SLOTS, capConfigText, appDelegateText, AUTH_PLUGIN, AUTH_TRAITS, PUSH_PLUGIN };
