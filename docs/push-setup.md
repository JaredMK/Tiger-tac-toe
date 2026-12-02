# Push notifications: the one-time setup (iOS app)

The app sends a notification for a challenge, a friend request and an accepted request (server:
`functions/index.js` `pushTo`; words: `functions/socialRules.js` `pushText`; app: `src/net/push.js`).
The code and the Xcode project are ready (`scripts/ios-setup.js`: the `aps-environment` entitlement,
`UIBackgroundModes` `remote-notification`, the two AppDelegate methods, the plugin's options in
`capacitor.config.json`). What only the owner can do, once:

1. **An APNs key.** developer.apple.com → Certificates, Identifiers & Profiles → Keys → +. Name it
   "Tic Tac Chaos push", tick **Apple Push Notifications service (APNs)**, Continue, Register.
   Download the `.p8` (it can be downloaded once). Note its **Key ID** and your **Team ID** (2F7M8F9NBG).
2. **The App ID's capability.** Identifiers → `com.jaredkrosser.tictacchaos` → tick **Push Notifications** → Save.
   (Xcode's automatic signing usually does this on the next build.)
3. **Both Firebase projects** (`tic-tac-chaos` and `tic-tac-chaos-staging`): Project settings → Cloud Messaging →
   Apple app configuration → APNs Authentication Key → Upload: the `.p8`, its Key ID, the Team ID. The same key
   serves both projects and both the sandbox (Xcode builds) and production (TestFlight, App Store).
4. **Build the app** (`npm run ios:build -- staging` to try it): `npm install` brought `@capacitor-firebase/messaging`;
   `cap sync` adds it to the Swift packages.

## Checking it on a phone
- Sign in on the phone, open Play → Play a Friend: the app asks to allow notifications (once).
- From another account, challenge that player: the phone shows "<name> challenges you!" with the app closed.
  Tapping it opens Play a Friend with the challenge and its Accept.
- Logging out takes the phone's token off the account.
- Nothing arrives: check the APNs key in Firebase (step 3) and that the build has the Push Notifications capability.
  The functions' logs show `push` warnings for a send Firebase refused.

The web page gets no push (no service worker): a challenge shows in the page itself while it is open.
