# Claude return handoff — Tic Tac Chaos

Updated 2026-12-21. Prepared for Jared to return coordination to Claude. This document describes the state through **7ce798e4**, not a claim that every feature has passed device or release acceptance. Read the latest branch before relying on this snapshot.

## Start here

1. Work in **JaredMK/Tiger-tac-toe**, branch **staging**. Read `HANDOFF.md` first, then the Standing rules, Workflow, Environments, design rules and relevant game sections in `CLAUDE.md`.
2. Fetch latest `origin/staging`; inspect local changes before updating. Do not discard another checkout's work. The cloud checkout was clean at handoff preparation. There is no dependency on the old `/private/tmp/tiger-premium-5b76e4e` Mac checkout.
3. **Review every Codex change**, not just this document: `git log --reverse 5b76e4eb..origin/staging`, then inspect each commit's code and tests. Use `git diff 5b76e4eb..origin/staging -- <paths>` to understand final behavior. Also review the pre-Codex changes since iOS baseline `162f88d` for release acceptance. The complete Codex commit inventory is below.
4. Create a review ledger with each commit/domain marked reviewed, findings, evidence, fixes and remaining device checks. Reconcile every substantive change with `docs/release-checklist.json`. Do not label an area reviewed solely because tests pass or a prior agent reviewed it.
5. Give Jared the first meaningful finding or blocker, then continue with scoped fixes and testing. Keep this conversation the coordination point. Use scoped parallel agents where useful; own integration and independently verify the combined result. Choose model/effort from the session's supported options; use deeper review for payments, account ownership and server authority.

## Hard release boundaries

- **Push only staging. Never push main or deploy production.** Public release, App Store upload and production switch changes require Jared's explicit direction. Do not run reset/copy/restore/backup workflows without his request.
- Staging: https://staging.tictacchaos.com . Admin: https://staging.tictacchaos.com/admin.html . Checklist: https://staging.tictacchaos.com/release-checklist.html . Audit: https://staging.tictacchaos.com/minigame-audit.html .
- Last verified feature commit: `7ce798e4436e59921d08edf437cfc4286ca17911`; Deploy run **50735598693 succeeded**, including the workflow's live checks. Handoff documentation is a later staging-only commit.
- Local `origin/main` reference was `8a6b20bc` at preparation; it was not freshly fetched as a production investigation. Earlier HANDOFF production descriptions are historical. Confirm real production/App Store status with evidence before release planning.
- `CLIENT_VERSION` and Xcode marketing version are **1.52.0**. The last known iOS review baseline is **1.45.0 / 162f88d**. Jared must confirm which build is actually installed/live; do not assume that submission was approved.
- The installed Capacitor app bundles its files. A staging deploy does **not** update the installed iOS app. Jared uses a Mac/Xcode for `npm run ios:update -- staging`; verify target environment and version before Run. Archive/upload remains his decision.

## Checklist and preserving Jared's progress

- Live: https://staging.tictacchaos.com/release-checklist.html . Source: `docs/release-checklist.json`; UI/storage implementation: `docs/release-checklist.js`; grouped notes and release-note draft: `docs/ios-changes.md`.
- There were **148 existing test entries** through 7ce798e4. This handoff adds one review entry. It must preserve all prior item objects and IDs, not merely the count.
- Storage namespace is **`ttc.release-checklist.1.46.0`**. Keep it unchanged. Checks are stored locally in that browser/origin, not shared automatically with another device or with Claude. Jared can use Copy progress / import to transfer them. Do not claim to know his actual checked state from the repository.
- Every requested tweak gets a **new stable ID** and its own recheck entry. Never remove, renumber, reuse or rewrite old IDs/items to represent new work; this protects checked work. Append HANDOFF Changes while away and update iOS notes/CLAUDE behavior notes as applicable.
- Historical checklist rows describe earlier rules. Later entries supersede behavior: Minus One changed to vs computer; Block Drop changed from line race to junk battle then double junk + Hold; Treasure turn gates changed; Blocks small pool changed. Preserve the rows, explain version applicability, and use new items for rechecks.
- Staging-only release override: all current games are enabled there for testing. Old “Admin-only/Testing” checks describe intended production controls or the earlier baseline. Do not disable staging games merely to make those older checks pass.

## Changes to review by domain

### Premium, Apple purchases and account ownership — highest scrutiny

- Foundation in `d2c8217d`, later PRO suspension in `b2a11a04`. Follow `docs/premium-sandbox.md` in full; examine the native bridge, server verification/notifications, database access rules, migrations and tests together.
- Products: `$0.99/month` auto-renewable `com.jaredkrosser.tictacchaos.premium.monthly`; `$12.99` non-consumable lifetime `com.jaredkrosser.tictacchaos.premium.lifetime`. Use Apple localized product prices in checkout.
- Free lifetime: real Firebase Auth accounts with creation time **strictly before `2027-01-01T05:00:00Z`** (midnight New York Jan 1, 2027). Exclude anonymous/guest sessions. Existing accounts and qualifying new signups both need coverage.
- Early, Apple-paid and admin grants must remain independent. Expiration/refund/removing one source must preserve other valid sources. PRO suspension disables privileges while preserving grant records; it does not cancel Apple billing.
- Premium follows the Tic Tac Chaos account across web/iOS. Review transaction ownership binding, restore by another game account, switching accounts during a purchase sheet, retries/idempotency, deletion/reclaim behavior, signed notification authentication and environment isolation.
- **Keep the public Premium launch switch Hidden while testing.** Do not publish the lifetime-gift announcement automatically.
- Cloud automated coverage is not Apple sandbox acceptance. Pending Mac/iPhone/App Store Connect checks include both products/localized terms, cancelled purchase, reinstall/restore, wrong-account rejection, renewals/expiry with app closed, refund/revoke with overlapping grants, duplicate notifications and Sandbox never granting Production access. A production-targeted TestFlight purchase is sandbox too; the production verifier must reject it under the chosen isolation design. See the sandbox document for exact setup and disposable-account tooling.

### Reliability, rematches and prolonged iPhone sessions

- `e3666221`: stale refresh/listener cleanup, held live reconnect, cold notification links, per-install notification ownership/account-switch cleanup, atomic Daily queue/rating work, bounded reads, startup loading/audio reduction, first-match guidance and analytics fixes.
- `97eef336`: Daily results/history Rematch opens an active game with that friend first, accepts a pending incoming challenge next, otherwise reuses/sends an outgoing challenge. Ordinary Challenge still requires acceptance. Test crossed/rematched/repeated taps, no connection and multiple active games.
- `7d7d1d3a`: Daily seen acknowledgements share one retry timer and reset on account changes; finished audio sources disconnect and leave the tracked list. Review lifecycle cleanup and stale async work across game switches.
- **Not proven fixed:** Jared's iPhone 16 Pro gets hot, jerky, misses moves, loses connection and plays delayed sounds after prolonged switching. No physical thermal/energy profiling was done. Do not attribute this simply to Capacitor/non-native rendering or promise a native rewrite solves it.
- Existing checklist `sustained-daily-audio-cleanup` requires at least 30 minutes, repeated active-Daily switching, background/resume, sound off/on and account switching. Compare fresh vs sustained session and record exact build. If reproducible, profile CPU/frame timing/memory, audio nodes, timers/listeners and network/retry activity on device.
- The earlier user report of Bump in a production game was not resolved by this handoff. Review the specific match only with authorized access/export, creation time and historical deal/release data; removing a game now need not rewrite an already-dealt match. Do not claim that production match was inspected.

### Voting, lineup and admin

- Live incoming/outgoing totals, outcomes and switching votes; server-timed access and rotation; compact in-place flips; PRO-only tag; current votes at top of Admin; ballot history and lineup stint/vote timeline with three-New-York-week safety guidance.
- Check `src/core/votes.js`, `src/net/votes.js`, `src/admin/votes.js` and server handlers together for actual schedule, weekly planner behavior, result-to-next-vote transitions, missing plans, ties, retry/idempotency and release timing. Do not assume that a rolling week list creates populated candidate plans automatically. Answer schedule questions from configured server data/code, not a phone clock.
- Game Lineup, Weekly Vote and visual What's New use back-face Playtest without shifting cards. Practice parks/resumes an existing match; it never becomes a replacement online match. Coming Soon has the same card size and explicitly permitted practice. Actual release/client gates remain enforced.
- **9369d4c3 enabled all 128 current registered games on staging**, with exact project/environment guards and one-shot set `allStagingGames1` in `scripts/set-releases.js`. It clears staging soon/removal/deprioritization/platform-off blockers for those types, leaves retired games off, and does not change production or launch switches. 127 are ordinary current games; Standoff Grid is Super Chaos-only. Client/mode gates still apply.
- One-shot readback verifies settings and fails on mismatch; later Admin changes persist. Do not rerun by changing/removing its applied marker. Review `tests/server/staging-all-games.test.js`, including production/mislabel guards.
- Challenge errors now explain when the selected games cannot be played by both accounts, rather than falsely saying an invitation expired. Do not weaken Testing/client eligibility to solve a challenge failure.

### What's New, profiles, stats and design

- Settings archive of recent What's New; silent text edits keep publication identity/date/seen state and do not send another notice. Visual Game card and Premium gift authoring/previews in Admin; rotation queues a card announcement. Cards flip and offer authorized practice, then return to source.
- Lifetime-gift layout tells qualifying recipients they were gifted lifetime Premium, states the real-account cutoff, invites friends, and explains weekly votes/accessory benefits. Confirm audience/grant truth and deliberate publication before launch.
- Admin can add arbitrary Unicode chat emojis and select available reactions; removal must not break older messages. Stable catalog IDs, live selection updates and write rules need review.
- Leaderboard is All time + This week side by side with independent scroll, shared visual hierarchy and compact consistent PRO symbol after names. Match header accounts for name + star width so O does not overlap. Profiles share the symbol, friends/head-to-head and quieter support links.
- Stats: rating history 30 days/All time; mini-game stats ordered by win rate, only current lineup (Coming Soon practice must not leak into it); smaller dropdown and centered icons; X/O record and winning-lines board inherited from earlier work.
- Admin Game Stats: exclusion measure uses unique identifiable players who excluded at least once, with eligible offered-game chooser denominator and server setup attribution. Historical ambiguous online data is omitted rather than invented. Median turns uses completed mini-games only and rejects invalid/zero samples. Both stats tables freeze game name column. Review CSV/filters and historical limitations.
- Friend challenge layout: search for a non-friend above quick friend choices, mini-game selector at bottom, clear search on exit and ignore late replies.
- Shared mini-game frame/header clearance and Visual tuning group registration were fixed in 909a0298. Foam-finger left-hand numeral is unmirrored. Keep Comic Chaos fonts, colors, responsive behavior and accessible tap targets consistent.

### Mini-games and compatibility

Do not confuse **`blox` = Blocks** (placement) with **`blocks` = Block Drop** (falling pieces).

| Type | Current behavior / review focus | New-deal client gate |
|---|---|---|
| `redlight` | Server-validated hold/release against monster timeline; fake-outs harmless; penalties/equal turns; saved wake-shadow strength 0–100; replay drawing fixed; finish runner escapes behind monster with reduced-motion support | 1.47.0 |
| `minusone` | Initially player-vs-player hidden throw/keep; **new squares now each player vs house computer**, scores compete. Hard random-keep chance 0–100%, default 10; other branch uses existing calculated mix. Preserve old shared squares and hidden computer decisions | 1.48.0 |
| `treasure` | Hidden correct key/treasure, varied wrong reactions/reward, last-key policy; tip enters lock; idle X/O removed. **New chest follows main match turn**, so claiming a square cannot skip the opponent. Practice still honors first-picker setting. Old records retain compatible rules | 1.51.0 |
| `blocks` | New battles: five pieces/turn, 14 rows, **two junk rows per cleared row**, one Hold per placement, top-out loses. Larger main board and latest larger opponent board with tight labels. Preserve old line-race and one-junk battle versions | 1.50.0 |
| `faces` | New Mystery Face/Guess Who: different boards, private targets, feature questions/yes-no elimination, explicit guesses. Broad category choices stay text; specifics now matching original trait illustrations with accessible labels. Retain legacy clue game/replay | 1.49.0 |
| `blox` | Default 9×9 or compact **6×6** (not 8×8); marked filled-cell placement anchor, stronger ghost, white empty cells, entire clearing group green including incoming cells. New small v3 offers exclude solid 2×2; 9×9 and old offers retain their pools | 1.52.0 |

- New game registration included explainers, original art, server rules, Admin settings and tests. Review secrets in public vs private projection, authoritative validation, replay/reconnect, computer behavior and daily turn accounting, not just UI.
- Red Light original simulation (commit f6323c15): 5,000 cautious-vs-greedy races, mean 5.15 turns/player, median 5, 99.4% in 3–7, 2,115 cautious wins / 2,347 greedy / 538 draws.
- Block Drop initial one-junk battle: 500 simulations, mean 3.16 turns/player, 44.6% first-player wins. **Current double-junk default**: 500 simulations, mean about 1.9 turns/player, 65.4% second-player wins. This is a known balance concern, not approval to silently change five pieces/turn. Reassess with Jared before choosing a different balance.
- Blocks 500 Normal-v-Normal sims per size: 6×6 mean 3.57 turns/player, 56.4% first-player wins; 9×9 mean 5.65, 55.2%; no stalls. No physical-device acceptance implied.
- Earlier approved board-tile changes span Dominoes, Five Letters, Shell Game, Poker Hands, Find the Pair, Barrel Launch, Dice Combo, Number Shuffle, Ship/Captain/Crew, Ride the Bus, Glass Bridge, Pool Soccer, Coin Flip Race, Word Tiles, Flood, Fruit Merge, Thirty-One, Seating, Higher/Lower, Wall Race and Little Wheel. Peg Drop shows used slots; Brick Break drops its redundant tally. See `dff20ae7`, the dated HANDOFF log and checklist for exact approvals/keep-current decisions. Neutral guess counts replace hearts in Five Letters/Higher-Lower. Split It/Shape Split support cancellation, with misfire confirmation for extreme Shape Split cuts.

## Astra audit: review findings, not blanket fixes

- `docs/minigame-audit.html`, `.json`, `.js`, plus evidence/probes under `docs/audits/minigames-2026-12/`; live report supports saved feedback and copying replies.
- Baseline `ced56e5f0bada5116e48d030f82995653c9c3ce0`, six Astra reviewers plus coordinator, 130 registered types including two retained legacy types. The report distinguishes confirmed findings, likely issues and product proposals. Later revisions mean some findings need to be retested against HEAD.
- Coordinator reproduced issues involving Roads ending before a legal continuation, Hot Potato hidden-information dependence, Fruit Merge retries, Word Tiles four swaps, tied Hippo/Shark/Fish Frenzy replays and custom Snakes and Ladders reachability. Start with the JSON priority keys and evidence, then review the rest.
- The audit itself did not fix all findings. No blanket product approval is implied by publication. Do not treat all recommendations as completed or announce the entire game set bug-free. Keep unapproved proposals separate from authorized bug fixes and get Jared's decisions where gameplay changes need them.
- Production release overrides/usage and the specific production Bump match were not inspected by this audit. Header/miniature browser evidence is in the report; it is not a device thermal/latency test.

## Validation evidence and what to rerun

- Before 9369d4c3: full automated suite **2,557 passed, 2 emulator-dependent checks skipped**, no failures. Additional staging-guard tests, Blocks browser checks and size simulations passed. This is historical evidence for that commit, not a full-suite run on every later change.
- At 7ce798e4: **35 focused game/UI checks passed** (17 Faces, 18 Block Drop), plus two real Chromium flows covering five phone sizes/three Block Drop board shapes and three phone sizes/multiple face-board sizes/all six question categories with actual selection/submission. Staging site build and help-text export passed; diff whitespace clean. All 146 pre-existing entries remained unchanged when two were added (148 total).
- Latest opponent example at 390×844: approximately 55×129 → 88×200 px, 3px label gaps, main board unchanged. Real device/WebKit remains a separate check.
- Staging CI deliberately skips test jobs; successful deploy does not mean it reran the full suite. Run appropriate tests locally before every push. Fresh setup needs `npm ci` in root **and functions**. Emulator checks require Java/Firebase tooling.
- Suggested review gate: `npm test`, targeted server/ownership tests, relevant `tests/flows/` Chromium runs, emulator suite for security/authority changes, header/miniature fit checks and the real iPhone checklist. Rerun based on fixes, not just to reproduce historical totals.
- Useful focused files: `tests/server/{apple-premium,premium,daily-rematch,redlight,minusone,treasure,staging-all-games}.test.js`; `tests/ui/{premium,apple-premium,faces-question-illustrations}.test.mjs`; flows `block-drop-opponent-size`, `faces-question-illustrations`, `redlight-replay`, `treasure-insert`.
- In this Linux cloud Chromium was `/usr/bin/chromium`; the two latest flows accept `PW_CHROMIUM=/usr/bin/chromium`. Temporary `/tmp` screenshots/logs/shims are not durable deliverables. Use committed tests/evidence and generate new artifacts as needed.

## Remaining product/device decisions

- Confirm installed/live App Store build and do Mac/iPhone sandbox/device testing before public launch. Public Premium launch and visual gift post are still deliberate future actions.
- Verify current Admin launch switches from authenticated settings before assuming their state; do not turn them on as part of handoff review.
- Review outstanding audit proposals with Jared; current double-junk Block Drop balance needs attention. Ireland distribution remains out of scope.
- Earlier background-music/color-choice questions in HANDOFF are historical and may be stale; ask only if relevant after checking subsequent code/decisions.
- No passwords, signing credentials, purchase secrets or private player exports belong in this document. Use the appropriate existing secure setup.

## Complete Codex commit inventory

Review each commit after the initial HANDOFF baseline `5b76e4eb`. This inventory includes superseded iterations intentionally; final behavior must also be reviewed as a combined diff.

- `d2c8217d` Add Apple Premium purchases and early-account lifetime access
- `9d7bab65` Add What's New history and silent corrections
- `e3666221` Fix match reliability, startup and accidental cuts for iOS 1.46.0
- `05e18eb0` Show live voting results and enforce server-timed game access
- `96c54a11` Add Playtest to Game Lineup detail cards
- `4da0f653` Center the Brick Break miniature without the tally
- `c8c97586` Add rating history and show used Peg Drop slots
- `16c02780` Rank current-lineup mini-game stats by win rate
- `dff20ae7` Apply the reviewed mini-game board tile changes
- `0938b592` Show both leaderboard rankings side by side
- `92c9f769` Polish leaderboard and Weekly Vote and add visual news and chat emoji settings
- `6ba086eb` Show lineup and ballot history and simplify lineup cards
- `3f012dff` Polish leaderboard and practice flows, show ballot outcomes and add custom emojis
- `f8ac63ab` Use the shared Pro badge beside profile and leaderboard names
- `c7f97b0f` Publish the checkable iOS release test plan on staging
- `b2a11a04` Clarify PRO voting, show live admin tallies and let admins suspend perks without losing grants
- `4d1fd5ad` Check that How to Play practice bypasses the new-match prompt
- `f6323c15` Add Admin-only Treasure Keys, Minus One and Red Light Green Light for 1.47.0. Red Light simulation of 5,000 cautious vs greedy races averaged 5.15 turns each, median 5, 99.4% in 3-7, 2,115 cautious wins, 2,347 greedy wins and 538 draws.
- `825c3ee6` Fix flipped-card Playtest visibility and put match Premium stars after names
- `b5f99e35` Reserve match name width for the Premium star beside player characters
- `97eef336` Resolve Daily rematches through existing games and pending invitations before creating a challenge
- `7d7d1d3a` Bound Daily retry timers and release finished audio nodes; audit and expose every release checklist section
- `e3c254dd` Update Minus One to computer rounds, add 6x6 Blocks, and fix key insertion and Red Light replay
- `d2d7ee20` Tidy Stats dropdown hierarchy and center mini-game icons
- `ced56e5f` Reorder friend challenges and clear username search between visits
- `10a33ec5` Publish Astra review of all 130 mini-games with evidence and review choices
- `563d1517` Build Block Drop junk battles and Mystery Face question boards for 1.49.0; 500 battle simulations averaged 3.16 turns per player with 44.6 percent first-player wins
- `e8d2860a` Add Block Drop double junk, Hold and a larger board for 1.50.0
- `005e8632` Count eligible unique Game Stats excluders and freeze game names while scrolling
- `af85add4` Add same-size Coming Soon playtest cards and correct mirrored foam-finger numerals
- `b52716cb` Add admin control to disable or soften Red Light Green Light wake shadow
- `a886e8fa` Add configurable random keeps to Minus One Hard with a 10 percent default
- `909a0298` Fix Treasure Keys match turns, frame clearance and challenge availability errors for 1.51.0
- `fa172af6` Remove idle Treasure Keys characters to focus the scene on keys and chest
- `cff78c68` Animate Red Light Green Light finishers escaping behind the monster
- `9369d4c3` Improve Blocks placement and compact offers for 1.52.0 and release all staging games
- `7ce798e4` Enlarge Block Drop opponent view and illustrate Mystery Face question choices
