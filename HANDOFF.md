# HANDOFF: working on Tic Tac Chaos while Claude is away

Written 2026-12-18 for another AI assistant (ChatGPT / Codex) taking over for a few days.
Claude will read this file and `git log origin/staging` on return, so **keep the log at the bottom up to date**.

## Current return handoff for Claude (2026-12-21)

- **Start with [the full return handoff](docs/claude-return-handoff.md)** and [the copyable takeover prompt](docs/claude-return-prompt.txt). They supersede historical state/pending-decision descriptions below and require independent review of every Codex commit.
- Latest feature baseline: **7ce798e4**, successful staging Deploy **50735598693**. Current iOS source version **1.52.0**; actual installed/App Store build still needs confirmation. Production was not changed.
- [Live checklist](https://staging.tictacchaos.com/release-checklist.html): 148 feature test entries plus the new handoff-review entry; keep every ID and the browser storage key unchanged. Saved checkmarks are browser-local; use Copy progress/import to transfer.
- **All 128 current games are enabled on staging only** by a one-shot guarded release set. Client/mode gates and production settings remain separate. Premium launch stays off during testing.
- **Do not treat prior work as release acceptance:** review Apple ownership/verification, all versioned game revisions and the unresolved Astra findings. iPhone 16 Pro heat/jank has mitigations but still requires the sustained-session device test.

## What this is
Tic Tac Chaos: tic-tac-toe where every square is a mini-game. Mobile-first web game plus an iOS app (Capacitor, same files),
Firebase (Hosting, Auth, Realtime Database, Cloud Functions). Plain ES modules, no build step in development.

- **`CLAUDE.md` is the authority** on how everything works and the standing rules. It is very long: grep it, don't read it whole.
  Its "Standing rules", "Adding a mini-game" and "Workflow" sections apply to every change.
- Staging: https://staging.tictacchaos.com (branch `staging`). Production: https://tictacchaos.com (branch `main`).
- Admin dashboard: `/admin.html` on either site (sign in with an admin account). Settings there holds the feature switches.
- `JaredMK/fruit-burger-codon` is an old dev worktree; ignore it. Work only in `JaredMK/Tiger-tac-toe`.

## Working rules (non-negotiable)
1. **Work on `staging` only.** Commit and push to the `staging` branch (`npm run deploy:staging -- "message"` does both).
   The Deploy workflow (`.github/workflows/deploy.yml`) then deploys site, functions and rules to staging in about 5 minutes.
   Staging deploys skip the test jobs, so run the relevant tests yourself first.
2. **Never push to `main`, never deploy to production, never dispatch a production workflow run.** Production happens only
   when Jared says the word "release", via `npm run release` (interactive; see Gotchas). If in doubt, don't.
3. Never run the copy-settings, reset-production, restore or backup workflows unasked.
4. New mini-games default to **Admin only**. Red and yellow belong to the players (X red, O yellow): never use them for props, hazards or results.
5. Keep changes scoped to what Jared asked. Don't stop for review unless asked; if something is ambiguous, pick what fits CLAUDE.md and say so.
6. Clear commit messages (one line saying what changed and why). After each push, tell Jared the staging URL.
7. If a change alters how something works, update the matching note in `CLAUDE.md` (it is the project's memory).
8. Player-facing text changed? Run `npm run export:help`. Sound changed? `npm run sound-mix` then `npm test` (never hand-edit `src/audio/mix.js`).
9. Jared prefers short, plain replies; ask questions rather than assume.

## Tests and checks
- Setup in a fresh environment: `npm ci` at the root **and** `cd functions && npm ci` (else matter-js / firebase-admin tests fail).
- `npm test` (3-4 min). One game: `node --test tests/games/<game>.test.js`. UI: `node --test tests/ui/<name>.test.mjs`.
- Timing tests ("within N ms", Plinko) can flake under load; they pass run alone.
- Slow simulations: `npm run sim -- <name>` (only for balance changes). Browser checks (Playwright Chromium is needed):
  `npm run check:headers`, `check:minitext`, `check:minifit`, `check:menu`, `npm run test:flows`.
- Emulator tests need Java: `npm run test:emulators`.
- Check a Deploy run: `gh api repos/JaredMK/Tiger-tac-toe/commits/<sha>/check-runs`.

## Gotchas
- `deploy:staging` refuses if `origin/staging` has commits you lack: `git fetch origin staging && git merge origin/staging`, then deploy again.
- New mini-game: add its id to the shared lists (see CLAUDE.md "Adding a mini-game"); `tests/core/match.test.js` counts types.
- Versions: tests compare against each game's `minVersion`; never pin a version number in a test.
- iOS test requires the Xcode project's version to equal `CLIENT_VERSION` (`src/core/client.js`); regenerate with `npm run ios:build -- production` on a Mac.
- A UI text change can break `scripts/smoke-emulator.js` text checks: grep it for the old words.
- `npm run release` (only on "release"): needs Java, `firebase-tools` 14.27.0 installed globally, root and functions `npm ci`,
  Playwright Chromium. It asks you to type `release` after its prompt. The emulator smoke inside it flakes; the routine path is
  `SKIP_EMULATOR_SMOKE=1 npm run release`. Its staging-deploy check may get HTTP 401 in the cloud: verify with `gh api ... check-runs`.
  It can sit idle after the browser checks pass: stop it once the production deploy check is green.

## iOS app
- The app carries its own copy of the game: a deploy changes nothing on phones until the app is rebuilt.
- Jared builds on his Mac: `npm run ios:update -- staging` (test what staging has) or `npm run ios:update -- production`
  (only after a release), then Run in Xcode. Archive/upload to the App Store is **Jared's call only**; never do it unasked.
- App Store: 1.44.0 is live. 1.45.0 was built from production 162f88d and (re)submitted by Jared; ask him for its status.
- **Next iOS version: 1.52.0.** `CLIENT_VERSION` and Xcode's `MARKETING_VERSION` match the new smaller Blocks piece-pool eligibility threshold.
- Keep [the running iOS change log](docs/ios-changes.md) current alongside the dated log below. It groups changes since the last known build, gives test steps, and has a draft for App Store Connect.

## Current state (2026-12-18)
- Production `main` = **8a6b20b** (released 2026-12-18 ~02:05 UTC).
- `staging` adds the 1.46.0 reliability and gameplay changes, the What's New archive, and hidden Apple Premium purchases.
  See the [iOS change log](docs/ios-changes.md) for those changes and earlier staging work, including weekly voting,
  accessories, stats and profile updates, the lineup card, Coin Flip and admin search.
- Staging still has leaderboard simulation data (Sim* accounts). Remove only when Jared says (the "Simulate leaderboard (staging)" workflow, `remove`).

## Feature switches and where things live
- `features/leaderboard`: leaderboard launch switch (admin Settings → Leaderboard, Hidden / Launched). Hidden on both: only admins see it; ratings record anyway.
- `features/premium`: premium launch switch (admin Settings → Premium). Hidden. Admin grants premium by username for testing (`premium/{uid}`).
  Behind it: weekly votes (admin `#votes` tab; Vote button on the main menu), accessories (`gear/{uid}`, profile → Your look), ★ PRO tag (`pro/{uid}`).
  For StoreKit setup and testing, see `docs/premium-sandbox.md`. The public switch stays Hidden for the sandbox checks.
- `features/findMatchAdmin`: false on staging (Random opponent live for everyone).
- `config/news`: What's New pop-up. Players can read `newsArchive` in Settings → What's New. Admin Settings → What's new → History → Edit saves corrections without notifying players.
- Release status per game: admin Games page (Released / Testing / Deprioritized, iOS off, Coming soon, Leaving, release dates).
- Release switches requested in a prompt go in `scripts/set-releases.js` as a new set id (each deploy applies each once).

## Open items and pending decisions (ask Jared before acting)
- Premium: the owner confirmed both $0.99/month and $12.99 lifetime, plus free lifetime for real Firebase Auth accounts created before midnight New York time on January 1, 2027. App Store Connect setup and iPhone sandbox testing are pending. Accessory choices and the PRO star in matches are awaiting his view.
- Background music: five synthesised loop options made (not in the repo); awaiting his pick. Not built.
- Color decisions open: Codebreaker red/yellow pegs, Candy Race red/yellow tiles, Fruit Reels lemon/cherry colors.
- Analytics concern: 57% of visitors never start a match; D1 retention ~7.7%.
- `check:headers` and `check:minitext` not re-run since art audit 3.

## Test checklist
Use the [staging release checklist](https://staging.tictacchaos.com/release-checklist.html) to test the next build. For each requested change or tweak, append a new item with a fresh ID to `docs/release-checklist.json` and log it below. Keep existing IDs and items intact so Jared’s saved checkmarks continue to match. The checklist can copy and import checkmarks across browsers.

## Changes while away (append one line per change, newest last)
Format: `YYYY-MM-DD | commit | what changed (and how to test it) | needs iOS build: yes/no`

- 2026-12-18 | (this file) | HANDOFF.md added | no
- 2026-12-18 | (this commit) | Added independent lifetime grants for early accounts and staged Apple monthly and lifetime checkout, restore and transaction verification. Check eligibility on staging web and follow docs/premium-sandbox.md on an iPhone for purchases and isolation | yes (checkout and restore)
- 2026-12-18 | (this commit) | Added 30 days of What's New in Settings and a shortcut on the pop-up. Check that a dismissed post remains in the list and a correction from Admin Settings → What's new → History updates the text without sending a push or showing the pop-up again | yes (player history)
- 2026-12-18 | (this commit) | Fixed stale online refreshes, listener cleanup, reconnecting held games and cold Daily notification links. Switch Daily games during a slow refresh and reconnect a held live match | yes
- 2026-12-18 | (this commit) | Give each installation one notification owner and preserve logout cleanup across reconnects. Sign out offline and switch test accounts on the same iPhone | yes
- 2026-12-18 | (this commit) | Make Daily Random queue claims and shared rating updates atomic and bound disconnect and leaderboard cleanup reads. Exercise simultaneous searches and rated finishes | no
- 2026-12-18 | (this commit) | Set the build to 1.46.0 and restrict new Five Letters deals to compatible clients. Compare mixed-version and all-current matches | yes
- 2026-12-18 | (this commit) | Load dealt games first, defer game styles and audio, and narrow initial settings loads. Test cold Play, offline Play Computer, sound off and on, and Reduce Motion on a phone | yes
- 2026-12-18 | (this commit) | Clarified first-match guidance and made rematch stats and platform funnel tracking more accurate. Test onboarding as a guest, a consecutive match, and Growth platform filters | yes
- 2026-12-18 | (this commit) | Added cancel gestures for Split It and Shape Split and a confirmation for Shape Split cuts of 20/80 or worse. Check cancel, redraw, confirm and ordinary cuts | yes
- 2026-12-18 | (this commit) | Added docs/ios-changes.md with the running iOS test checklist and release-note draft. Compare the build baseline against App Store Connect before publishing | no
- 2026-12-18 | (this commit) | Show live counts and winners for both ballots in Admin → Weekly votes. Cast and change votes from two accounts while the admin planner is open, then verify the winners and rotation | no
- 2026-12-18 | (this commit) | Keep local game rotation on Firebase’s published switches and authorize Premium playtests using server time. Move the phone clock past release and the next vote, then check that only a server release or an open ballot allows play | yes
- 2026-12-18 | (this commit) | Added Playtest to flipped Game Lineup cards in rotation. Test an Easy practice match, returning to the same card, resuming a held match, and leaving Coming soon cards gated | yes
- 2026-12-19 | (this commit) | Removed the right-hand tally from Brick Break's shared-wall tile and centered its brick field. Break a target and check the dashed outline on the board | yes
- 2026-12-19 | (this commit) | Added 30 days and All time to rating history in My Stats. Finish a rated match and check that both ranges show the new daily rating | yes
- 2026-12-19 | (this commit) | Applied the approved Peg Drop slot mockup. Use several launch slots and check the markers, then use all seven and verify they clear | yes
- 2026-12-19 | (this commit) | Sorted All mini-games in Stats by win rate and filtered it to the current lineup. Expand the list and check the order and that a game outside rotation is hidden | yes
- 2026-12-19 | (this commit) | Dominoes shows both playable ends and both hand counts. Grow a long line on both ends and check what fits | yes
- 2026-12-19 | (this commit) | Five Letters uses neutral guess counts on the tile and in the game. Run one player out of guesses and let the opponent continue | yes
- 2026-12-19 | (this commit) | Shell Game fits five cup markers on the tile. Set five catches and check both rows on a narrow phone | yes
- 2026-12-19 | (this commit) | Poker Hands shows exact points next to each hand with bars scaled to the goal. Check a high target after both players score | yes
- 2026-12-19 | (this commit) | Find the Pair removes remembered positions from Race views. Turn two cards, check they flip back, and review the winning pair | yes
- 2026-12-19 | (this commit) | Barrel Launch puts each runner on their current climb step. Compare both marks with the scores inside the game | yes
- 2026-12-19 | (this commit) | Dice Combo shows boxes for claimed categories. Claim two categories and compare the filled boxes with the configured target | yes
- 2026-12-19 | (this commit) | Number Shuffle shows one possible-order count in Shared. Guess from both sides and verify the same count changes after each guess | yes
- 2026-12-19 | (this commit) | Ship, Captain & Crew shows cargo totals under both boats. Compare the exact totals with the opened game | yes
- 2026-12-19 | (this commit) | Ride the Bus shows ranks before the suit call. Check higher/lower, inside/outside, then the final suit call | yes
- 2026-12-19 | (this commit) | Glass Bridge enlarges the bridge and tracks positions on shared or separate boards. Check a successful hop and a return to the start in each mode | yes
- 2026-12-19 | (this commit) | Pool Soccer enlarges the one-goal pitch and uses markers for multi-goal games. Check both target settings after a goal | yes
- 2026-12-19 | (this commit) | Coin Flip Race uses one row of coins per player. Compare both coin groups to the flip results | yes
- 2026-12-19 | (this commit) | Word Tiles shows exact scores beside the shared grid. Compare both totals after scoring | yes
- 2026-12-19 | (this commit) | Flood shows exact scores beside the grid and keeps the target bars. Grow both territories and compare their exact counts | yes
- 2026-12-19 | (this commit) | Fruit Merge shows scores and filled or outlined drop markers. Merge fruit and check remaining drops for both players | yes
- 2026-12-19 | (this commit) | Thirty-One centers the public deck and discard. Discard a card and check neither hand appears | yes
- 2026-12-19 | (this commit) | Seating previews the next customer and matching empty seats. Check the new highlight after a customer is seated | yes
- 2026-12-19 | (this commit) | Higher/Lower uses neutral guess counts on the tile and in the game. Check the range and both counts after a miss, including at zero | yes
- 2026-12-19 | (this commit) | Wall Race shows both remaining wall counts. Place walls from each side, including the final wall | yes
- 2026-12-19 | (this commit) | Little Wheel shows the wheel and hit totals during play and keeps the winning zero in review. Check one hit and a zero win | yes
- 2026-12-19 | (this commit) | Leaderboard shows All time and This week in independently scrolling outlined columns, with two-line rows and your ranks pinned below. Open the trophy, scroll each column, and tap a player to open their profile | yes
- 2026-12-19 | (this commit) | Grouped both Vote buttons in the middle of each weekly ballot, put Playtest on the outside, and added space between candidates. Vote, then switch by tapping the grey option, and check both Playtest buttons | yes
- 2026-12-19 | (this commit) | Weekly Vote cards now use the Game Lineup flip animation in place. Flip each card on a small phone and check the other game stays visible and long details scroll within the flipped card | yes
- 2026-12-19 | (this commit) | Publish an in-game What’s New when Weekly Vote changes the lineup, with matching game cards in the popup and archive. After a staging rotation, dismiss and reopen the post and check a text edit keeps the cards without a repeat notice | yes
- 2026-12-19 | (this commit) | Restyled the side-by-side leaderboard with the shared Comic Chaos calm-screen design. Check both columns, long names, PRO badges and separate scrolling on a narrow iPhone | yes
- 2026-12-19 | (this commit) | Added Game card and Premium gift layouts to Admin Settings → What's new. Preview the Premium gift for an early recipient and a standard player, then verify visual posts in the popup and history on staging | yes
- 2026-12-19 | (this commit) | Added Admin Settings → Chat emojis for online matches. Choose a new emoji, remove one, check the change on two players in a live or daily match, then restore the original six | yes
- 2026-12-19 | (this commit) | Added an admin lineup timeline with recorded entries, removals, and add/leave ballot appearances. Open Weekly votes → Lineup history, compare past stints and check that the next suggested ballot is three New York weeks after the latest appearance | no
- 2026-12-19 | (this commit) | Removed Race and Head to head stickers from the shared Game Lineup and Weekly Vote card backs. Flip an active game and check that its description, luck/skill meter, and Playtest still appear | yes
- 2026-12-19 | (this commit) | Verified the existing neutral Five Letters thumbnail fits its picture frame and added regression coverage. Open Game Lineup on a narrow phone and check Five Letters shows guess counts | no (neutral art already staged in dff20ae7)
- 2026-12-19 | (this commit) | Brought back the original admin-visible leaderboard’s visual hierarchy within the two-column layout. Check short and long names, subdued Pro labels, and each list’s independent scroll | yes
- 2026-12-19 | (this commit) | Added Admin → Weekly votes → Ballot history with enter and leave matchups, outcomes, ties and recorded dates. Compare a completed week and a saved future plan | no
- 2026-12-19 | (this commit) | Made What’s New game cards flip to game details and offer Playtest for available games. Try a published game card and return to the originating popup or archive | yes
- 2026-12-19 | (this commit) | Moved Report a problem and Contact support to quiet links at the bottom of Settings. Test both actions from Settings and from a match | yes
- 2026-12-19 | (this commit) | Moved Playtest inside the Game Lineup card back. Flip a released game and verify nearby cards stay put, then start and exit the practice match | yes
- 2026-12-19 | (this commit) | How to Play Practice now parks a held match without asking to end it. Start Practice with a saved match, return to How to Play, and resume the saved board | yes
- 2026-12-19 | (this commit) | Added custom Unicode chat emojis to Admin Settings. Paste and save one, exchange it in a match, then disable it and check a prior reaction still displays | yes
- 2026-12-19 | (this commit) | Placed the ★ PRO badge beside the profile name and removed it from the clipped subtitle. Check own and public profiles at narrow widths, including the separate Joined date | yes
- 2026-12-19 | (this commit) | Restored the shared ★ PRO badge in leaderboard rows at a compact size. Check the symbol matches profiles and the name still has visual priority | yes
- 2026-12-19 | (this commit) | Added a staging web release checklist that merges pre-handoff and current tests and saves checkmarks by stable ID. Check a task, reload, add a task and verify the original checkmark stays set | no
- 2026-12-19 | (this commit) | Added the shared ★ PRO voting requirement to Weekly vote. Check both ballots fit on a small phone as a member and free player | yes
- 2026-12-19 | (this commit) | Added reversible PRO suspension in Admin Settings → Premium. Find a member, suspend, verify no voting or checkout, lift and verify only valid grants return. Apple billing continues | yes for player messaging and checkout UI, no for Admin
- 2026-12-19 | (this commit) | Put Current votes above the Admin weekly planner. Cast and switch both votes on another device and check live totals and final winners | no
- 2026-12-19 | (this commit) | Corrected an outdated test for the existing How to Play practice behavior. Run the practice and tester-fixes suites or use the existing held match checklist item | no
- 2026-12-19 | (this commit) | Added Admin-only Red Light Green Light in 1.47.0. Test hold and release, fake-outs, catch penalties, equal turns, online replay and reconnect | yes
- 2026-12-19 | (this commit) | Added Admin-only Minus One in 1.47.0. Test private throws and keeps on two Daily clients, replay, two and three hands, ties and bonus scoring | yes
- 2026-12-19 | (this commit) | Added Admin-only Treasure Keys in 1.47.0. Test hidden chest, different jams, reward reveal on both devices, last-key reset, automatic last key and older-client exclusion | yes

- 2026-12-19 | (this commit) | Fixed invisible lineup Playtest and moved Weekly vote Playtest onto the flipped card back. Test front/back visibility, taps, return and stable layout on small phones | yes

- 2026-12-19 | (this commit) | Moved the in-game Premium star after each player name to match the other name badges. Test both sides, long names and opponent profile taps | yes

- 2026-12-19 | (this commit) | Constrained the combined name and Premium star to the name column; verified no overlap with O at small widths. Test long names on both sides | yes

- 2026-12-19 | (this commit) | Daily result and history Rematch reuses an active friend game, accepts an incoming challenge, or reuses/sends an outgoing challenge. Test crossed and repeated taps, existing games and no-connection retry | yes

- 2026-12-20 | (this commit) | Coalesced Daily seen updates and explicitly released finished sound nodes. Test prolonged switching, background/resume, audio timing and account changes; iPhone thermal behavior still requires device profiling | yes

- 2026-12-20 | (this commit) | Audited checklist coverage since iOS 162f88d and made Admin mini-game checks visible by default. Test new-game sections and preserved prior checkmarks | no

- 2026-12-20 | (this commit) | Minus One now faces the computer on each player’s turn; test both players’ scoring, hidden computer choices and older shared games | yes
- 2026-12-20 | (this commit) | Added 6x6 Blocks with compact pieces alongside the 9x9 default; test clears, pieces and ongoing 9x9 games | yes
- 2026-12-20 | (this commit) | Treasure Keys aligns the key tip with the lock and inserts the shaft before turning; test misses, openings and replay | yes
- 2026-12-20 | (this commit) | Fixed Red Light Green Light replay drawing; test walk, freeze, wake and catch with sound synchronized | yes

- 2026-12-20 | (this commit) | Made Stats All mini-games a quieter dropdown below the section title and centered SVGs within their icon discs. Test collapsed/expanded stats at phone widths | yes

- 2026-12-20 | (this commit) | Moved Challenge a friend mini-games below friend/code/sent choices. Test selecting games and challenge eligibility | yes
- 2026-12-20 | (this commit) | Moved username search above quick friends and clarified it finds someone outside the friends list. Test search and friend shortcuts on a small phone | yes
- 2026-12-20 | (this commit) | Clear friend search when leaving and ignore its late replies. Test type, leave, return and a delayed response | yes

- 2026-12-20 | (this commit) | Added Astra review of all 130 registered mini-games with evidence and copyable feedback, linked from the staging release checklist. Corrected an outdated friend-page order assertion. Review /minigame-audit.html; no gameplay changes | no

- 2026-12-20 | (this commit) | Reworked new Block Drop squares into junk-row battles with up to five pieces a turn on a 14-row board. Test each clear sends one row, multi-line attacks, top-out, online replay and legacy races; check the balance results | yes

- 2026-12-20 | (this commit) | Rebuilt new Mystery Face squares with different boards, feature questions, yes/no elimination and explicit guesses. Test query/guess flow, hidden targets, replay, wrong guesses and legacy squares | yes

- 2026-12-20 | (this commit) | New Block Drop battles send two junk rows per cleared line and support one Hold per placed piece. Test multi-line attacks, empty/swap Hold, replay and older battle compatibility | yes
- 2026-12-20 | (this commit) | Enlarged the Block Drop battle board and compacted its surrounding controls. Test small phone fit and placement controls | yes

- 2026-12-20 | (this commit) | Game Stats exclusions count unique identifiable setup choosers offered each game, with server-recorded host/challenger attribution. Older ambiguous online choices are omitted. Test repeated exclusions, eligible denominator and CSV | no
- 2026-12-20 | (this commit) | Confirmed and regression-tested completed-only mini-game median turns, rejecting invalid/zero-turn samples. Test unfinished plays do not affect the median | no
- 2026-12-20 | (this commit) | Froze the game-name column in both Game Stats tables. Test horizontal scrolling, filters and sorting on a phone | no

- 2026-12-21 | (this commit) | Added back-of-card Playtest for explicitly Coming Soon games, preserving saved matches and returning to the selected card; normal release eligibility is unchanged. Test dated/undated cards, practice return and older clients | yes
- 2026-12-21 | (this commit) | Coming Soon cards share regular lineup grid dimensions. Test equal width/height, date sticker fit and stable flips on phones | yes
- 2026-12-21 | (this commit) | Corrected mirrored 1 on the left foam-finger glove while preserving hand direction. Test both gloves on X/O across look and match screens | yes

- 2026-12-21 | (this commit) | Added Red Light Green Light wake-shadow strength in Admin, 0 disables it and 100 keeps the original appearance. Test new squares at 0/50/100 in live/replay and saved-square consistency; eye timing, sounds and catch rules stay unchanged | yes

- 2026-12-21 | (this commit) | Added Minus One Hard random-keep chance in Admin (0–100%, default 10). Test 0 calculated mix, 100 uniform revealed-hand keep, intermediate probability, two/three hands and server-hidden keep; new squares retain their saved value | yes

- 2026-12-21 | (this commit) | Added clearance between the mini-game frame and Board/? buttons and instruction text. Test Minus One keep prompt, both player colors and replay at short phone sizes with all controls fitting | yes

- 2026-12-21 | (this commit) | Added a clear challenge error when no selected mini-games can be played by both accounts, replacing the misleading closed-invitation message. Test Testing-only admin-to-non-admin challenge refusal, then compatible released games; access restrictions remain enforced | yes

- 2026-12-21 | (this commit) | New Treasure Keys chests follow match turns so winning one cannot force the other player to be skipped on a Treasure-only board. First-picker applies to standalone practice. Test claims, counts, repeated entry and legacy squares; 1.51.0 client gate | yes

- 2026-12-21 | (this commit) | Registered Visual as a standard tuning group so the Red Light wake-shadow control passes registry validation and stays ordered after Timing. Test Admin Visual group, Save and Reset | yes

- 2026-12-21 | (this commit) | Corrected the current-lineup Stats filter after Coming Soon playtests were enabled. Test Coming Soon remains playtestable but absent from All mini-games stats until released | yes

- 2026-12-21 | (this commit) | Removed the idle decorative X/O figures from Treasure Keys. Test chest, keys, wrong/win replay and loot reveal remain intact, with player/turn information in the match header | yes

- 2026-12-21 | (this commit) | Added a finish escape animation in Red Light Green Light: the finisher runs behind the monster and disappears. Test X/O, accessories, opponent replay, equal-turn ties and reduced motion; rules and timing unchanged | yes

- 2026-12-21 | (this commit) | Blocks now anchors placement previews on a marked filled cell, with a clearer ghost before Place. Test backward L rotations, dragging, edge adjustment, collisions and no turn consumed until confirmation | yes
- 2026-12-21 | (this commit) | Made empty Blocks cells uniformly white. Test both 6x6 and 9x9 regions and occupied-cell legibility | yes
- 2026-12-21 | (this commit) | Blocks clear previews highlight the whole row, column or box green, including incoming piece cells. Test all clear types and invalid placement | yes
- 2026-12-21 | (this commit) | New small 6x6 Blocks games exclude solid 2x2 pieces; regular 9x9 and saved legacy offers stay unchanged. Test offers, AI and client gate at 1.52.0. 500 normal-v-normal simulations per board: small 3.57 turns/player, 56.4% first mover; regular 5.65 turns/player, 55.2%; no stalls | yes

- 2026-12-21 | (this commit) | Released all current registered games on staging only through a one-shot, exact-project guarded release set; cleared staging soon/removal/platform-off blockers, kept retired games off and left production/features unchanged. Test regular-account lineup and challenges plus compatible-client gating; later Admin edits persist | no

- 2026-12-21 | (this commit) | Enlarged Block Drop opponent board and tightened gaps around its name/label. Test short/tall phone fit, own-board size, controls and attack/top-out replay | yes
- 2026-12-21 | (this commit) | Replaced Mystery Face specific question choices with matching trait illustrations while keeping category buttons as text. Test all traits, None cases, selection/submission, accessibility and legacy flow | yes

- 2026-12-21 | (this commit) | Added full Claude return handoff and copyable prompt with complete Codex commit inventory, review priorities, checklist preservation, evidence and outstanding device/payment checks. Test document links and perform the new handoff review checklist item | no
- 2026-12-21 | (this commit) | Claude review: Red Light online timeout now settles a run still held when the eyes opened as caught (walking away no longer dodges the catch); test in tests/server/redlight.test.js. Check item review-redlight-timeout-catch | no (server)
- 2026-12-21 | (this commit) | Daily games no longer call the server's tick every 2.5 s or re-parse the record 4x a second while waiting on the opponent (src/ui/clock.js). Check item review-daily-clock-quiet | yes
- 2026-12-21 | (this commit) | Treasure Keys coins use gold, not O's yellow; confetti vars renamed off --x/--y. Check item review-treasure-colours | yes
- 2026-12-21 | (this commit) | Review ledger docs/claude-review-ledger.md (fixes, Jared's decisions D1-D9, device-only checks); Mystery Face and Block Drop sim headers state measured balance; 6 new checklist items appended, no IDs changed | no
- 2026-12-21 | (this commit) | Block Drop battle defaults tuned (Jared kept two junk rows): 3 pieces a turn on 7x16 (new key battleCols); 4.0 turns each, first mover 47.6% over 3,000 sims. Check item block-drop-battle-tuned | yes
- 2026-12-21 | (this commit) | Jared's decisions D2-D5: weekly votes settle only once Premium is launched (votes-wait-for-premium-launch); copy-settings no longer copies releases (copy-settings-no-releases); sandbox accounts get a premiumTester claim, not admin (sandbox-tester-not-admin); promoted IAP and offer codes stay off | partly (checkout visibility for testers)
- 2026-12-21 | (this commit) | D6: early-account free Premium held until the admin turns on Settings → Premium → Free Premium for early accounts (admin/config/premium/early, off); nothing new granted at signup, sign-in or backfill; existing grants stay. Check item early-premium-held | no
- 2026-12-21 | (this commit) | D7: Split It's hold cut short (finger off the game, gesture or app interrupted) now goes in as the try at the level reached, no free retry. Check item pint-cut-short-counts | yes
- 2026-12-21 | (this commit) | D8: Shape Split's Redraw / Use cut kept as is (Jared). D9: Red Light's warning rumble before the eyes open is silent when the wake shadow is 0 (the flash carries `sh`). Check item redlight-silent-no-shadow | yes
- 2026-12-22 | (this commit) | Text chat in online matches beside the emojis (Admin → Settings → Match chat, features/textChat: on for staging, off for production); CLIENT_VERSION 1.53.0; privacy page, labels and manifest updated. Check item match-text-chat | yes
- 2026-12-22 | (this commit) | Founding members: free lifetime Premium for every account through Dec 31, 2026 (switch on for staging only, back-fill mark foundingPremium1), a one-time thank-you card and a Premium perks page (src/ui/perks.js). Check items founding-members-on, founding-member-thanks, premium-perks-page | yes
- 2026-12-22 | (this commit) | How-to-play walkthroughs: a short captioned film at the top of 28 games' "?" cards (src/ui/clips.js, cliptext.js, assets/clips/, recorded by `npm run clips -- <game>`); Split It's Play text no longer says dragging out cancels. Check item how-to-play-walkthroughs | yes
- 2026-12-22 | (this commit) | Premium perks page wording (Jared): the founding members' line is just Founding member, shorter text for Customize your X and O, no PRO tag row. Check item premium-perks-wording | yes
- 2026-12-22 | (this commit) | New mini-game Circle Chase (`chase`, Jared's idea and card table; Admin only): draw two cards, play one, run round one shared track after the other player; CLIENT_VERSION 1.54.0. Check item circle-chase-new-game | yes
- 2026-12-22 | (this commit) | Circle Chase renamed Chase Around (Jared; the id stays `chase`). Check item chase-around-rename | yes
- 2026-12-22 | (this commit) | Release checklist opens on Jared's short list (30 entries covering 103 items; the full list, IDs and checkmarks kept; new items need `who`, see CLAUDE.md). Fixed: accepting a daily challenge within 2 minutes of it being sent was refused as busy (functions `withDailyFriend`). Mystery Face and Blocks board tiles fit. Check items checklist-short-list, daily-challenge-quick-accept, board-tile-text-fit | yes
- 2026-12-22 | (this commit) | Profile hub (tap your username): a Premium features button at the bottom opens the Premium perks page; shown while Premium is visible. Check item premium-perks-profile-link | yes
- 2026-12-22 | (this commit) | Stats screen (Jared): Rating History a line graph on All time by default; callouts from the lineup only; All mini-games split In lineup / Out of lineup; the Board's subheading and Wins | Win rate switch; bold Highlights headings. Check item stats-screen-polish | yes
- 2026-12-22 | (this commit) | Admin cleaned up (Jared's pick): a side menu in four groups in place of ten tabs, the long Settings page split into eight short ones, the list of games on its own page, long notes folded under How this works; the search now finds controls, game words, guests, devices and matches and forgives one wrong letter. Old addresses still open. Check items admin-grouped-menu, admin-search-everything | yes
- 2026-12-22 | (this commit) | The Game in progress popup (Play Computer with a game held) closes with an × in its corner, a tap outside it or Escape, back to the screen under it with the held game kept. Check item game-in-progress-close | yes
- 2026-12-22 | (this commit) | Split It: an obvious misclick (a hold ended within 300 ms, or a quick swipe) is let go, glass full, no try; a hold cut short after the drink has started still counts (Jared). Check item pint-misclick-no-try | yes
- 2026-12-22 | (this commit) | Walkthroughs in the "?" cards: back and forward arrows either side of the caption step the film (Jared). Check item walkthrough-step-arrows | yes
- 2026-12-22 | (this commit) | Walkthrough films and captions are read from the live site by the app (src/ui/clipdata.js, assets/clips/clips.json), never bundled: a new or changed film needs a site deploy (a release for players), no iOS rebuild (Jared). Check item walkthroughs-from-web | yes, once
- 2026-12-22 | (this commit) | Walkthrough films play with no connection in the iOS app (Jared): the build carries them (about 7 MB), and newer ones from the live site are saved on the phone (IndexedDB) in the background (src/ui/clipdata.js). Check item walkthroughs-offline | yes
- 2026-12-22 | (this commit) | Profile hub arrows (.phgo) are an SVG, not the font's ›, whose tip was clipped (Jared). Check item profile-arrows-whole | yes
- 2026-12-22 | (this commit) | Settings: the admin-only "Marked as yours" text is gone; Mark this device as mine still shows on an unmarked device (Jared). Check item settings-no-marked-text | yes
- 2026-12-22 | (this commit) | config/online { web, ios }: the oldest version that may start a game against a person (Admin, Access & devices, Minimum app version); below it only the computer, Same phone, Practice and games under way (Jared). Empty by default. Check item update-to-play-people | yes for the card, server part no
- 2026-12-22 | (this commit) | New mini-game Pizza Chef (`pizza`, Jared's idea; Admin only): stop the chef running round the pizza to cut it into even slices (4, 6, 8 or 12, set on its admin page; 8 by default); CLIENT_VERSION 1.57.0. Check item pizza-chef-new-game | yes
- 2026-12-22 | (this commit) | Two new mini-games beside Districts (unchanged): Squad Up (`squads`: squads grow 1, 2 2, 3 3 3…) and Beam Down (`beams`: pick a pad, then a growing wheel says how many land); both Admin only; CLIENT_VERSION 1.55.0 (Jared). Check items squad-up-new-game, beam-down-new-game | yes
- 2026-12-22 | (this commit) | New mini-game Drop a Pin (`geopin`, Jared's idea; Admin only): guess where a street photo was taken on a world map; radius (default) or points mode; 146 Panoramax photos; CLIENT_VERSION 1.56.0. Check item drop-a-pin-new-game | yes
- 2026-12-22 | (this commit) | Founding member offer to players without an account (src/ui/foundask.js): a main menu card, the results prompt, the login screen and the perks page; guests can read admin/config/premium/early. Check item founding-member-guest-offer | yes
- 2026-12-22 | (this commit) | Ten new mini-games judged by eye or ear (Admin only): Safety Net, Croc Bite, Full House, Tippy Tray, Ramp Up, Lumberjack, Leftover Pizza, Patio Job, Marching Band, Bird Song; shared rules in games/shared/eye.js, shared screen in ui/eye.js; CLIENT_VERSION 1.58.0. Check items eye-games-play, eye-games-fairness | yes
- 2026-12-22 | (this commit) | Drop a Pin: the computer's pins are always on land people live on (land.js LAND, SPECKS; ai.js landAt), small islands drawn on the map. Check item drop-a-pin-computer-on-land | yes
- 2026-12-22 | (this commit) | Croc Bite: the bottom jaw stays level with the ground, only the top jaw opens (Jared). Check item croc-bite-level-jaw | yes
- 2026-12-23 | (this commit) | Release checklist: the short list is what 1.46 needs; games not in production's rotation moved to a last "later" group, shown but not counted. New entries: live update keys, App Store Connect, production build | no
- 2026-12-23 | (this commit) | Fruit Merge: first to 25 points, no drop limit (Jared: every mini-game must be winnable without the other player playing there); CLIENT_VERSION 1.61.0. Check item fruit-merge-first-to-25 | yes
- 2026-12-23 | (this commit) | New mini-game Top Cup (`topcup`, Admin only): three in a row with cups of three sizes that cover smaller ones and can be moved; CLIENT_VERSION 1.60.0. Check items top-cup-new-game, top-cup-fairness | yes
- 2026-12-23 | (this commit) | New Admin-only mini-game Stack Trail (`strail`, CLIENT_VERSION 1.60.0): top a stack, lift it, leave a trail of discs, four tops in a row wins. Check item stack-trail-new-game | yes
- 2026-12-23 | (this commit) | Marble Toss reworked (Jared): toss from anywhere along the edges, a marble that really rolls, bounces and drops into holes it crosses slowly (`v: 3`); CLIENT_VERSION 1.62.0. Check item marble-toss-edge-roll | yes
- 2026-12-23 | (this commit) | Walkthrough films for every mini-game (scripts/clips/games*.js, all.js); a card with a film drops its Play and Win lines; an X closes the "?" card; Premium marks are a star alone (`ui/config.js` `premStar`). Check items walkthroughs-every-game, how-to-play-close-x, premium-star-only | yes
- 2026-12-23 | (this commit) | New mini-game ABC Tac Toe (`abctac`, Admin only): draw a column tile, then play in that column; CLIENT_VERSION 1.64.0. Check items abc-tac-toe-new-game, abc-tac-toe-balance | yes
- 2026-12-24 | (this commit) | New mini-game Balloon Launch (`balloon`, Admin only): pump a balloon as often as you dare, let it go to score the height it flies, a burst scores nothing; first to 20; CLIENT_VERSION 1.66.0. Check items balloon-launch-new-game, balloon-launch-balance | yes
- 2026-12-25 | (this commit) | Balloon Launch: points hidden while pumping; the flight's camera follows the balloon up into the sky with the points counting up beside it (Jared). View and timing only; walkthrough re-filmed.
- 2026-12-24 | (this commit) | New mini-game Tall Order (`tallorder`, Admin only, held out of Find Match): one shared tower, stop the sliding block, the overhang falls off, first with 9 floors of their own; CLIENT_VERSION 1.66.0. Check items tall-order-new-game, tall-order-balance | yes
- 2026-12-24 | (this commit) | Six new Admin-only shared-board mini-games (Jared): Roll Four (`rollfour`), Thin Ice (`thinice`), Tippy Plank (`plank`), Water Works (`pipes`), King of the Ring (`ringking`), Knockout (`knockout`); `src/ui/slidegame.js`; CLIENT_VERSION 1.66.0. Knockout's first mover wins 66% (said in its sim). Check items roll-four-new-game, thin-ice-new-game, tippy-plank-new-game, water-works-new-game, king-of-the-ring-new-game, knockout-new-game | yes
- 2026-12-24 | (this commit) | Peg Drop (Jared): the gold +2 peg is never in the top two rows, at the deal or after a hit (`PLINKO_BONUS_ROW`); Hard's odds follow. Check item peg-drop-gold-peg-lower | yes
- 2026-12-25 | (this commit) | New Admin-only mini-game Bunch Pop (`bunch`, Jared): tap a bunch of same-colored blocks to pop them, a point a block, blocks fall and refill; Moves per turn an admin setting (2), first to 35, equal turns on. `CLIENT_VERSION` 1.67.0. Client and server, no native change.
- 2026-12-25 | (this commit) | New Admin-only mini-game Triple Up (`tripleup`, Jared): tap a number tile to raise it by one; three or more of one number touching combine and score a point a tile. Admin settings: points to win, taps per turn. CLIENT_VERSION 1.67.0.
- 2026-12-26 (Jared: "Tall order mini board and score board need to fit / work better especially at larger targets"): Tall Order: past 12 floors to win, each score is a bar with a count (27/30) instead of a dot per floor (30 dots were specks that ran off the box); the board picture follows the tower when it leans, shows a narrow tower closer, and gives each player's floors as a number after their bar. View only, no native change (arrives as a live update after a release). Admin only. Test: item `tallorder-tall-targets`.
- 2026-12-27 | (this commit) | New Admin-only mini-game Palette Duel (`palette`, Jared): one shared color to match, every guess on show with its % match, first to 100% wins. `CLIENT_VERSION` 1.71.0. Check item palette-duel-new-game. Client and server, no native change.
