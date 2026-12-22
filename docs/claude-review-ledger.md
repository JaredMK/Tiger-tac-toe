# Claude review ledger: Codex work and the pre-Codex baseline (December 2026)

Reviewer: Claude, from staging `155eba9` (21 December 2026). Scope: the 38 Codex commits since `5b76e4e` and the 46 commits from the last iOS build `162f88d` to `5b76e4e`. Production (`main` at `8a6b20b`) was not touched. Every finding cites code or a run I made; nothing below relies on a commit message or a summary alone.

Status words: **Fixed** (fixed in this review, with a test), **Decision** (Jared's call, nothing changed), **Open** (known, left as is, low risk), **Device** (needs a Mac, iPhone or App Store Connect: not proven here).

## What was fixed in this review

| # | Severity | Area | Finding | Evidence | Fix |
|---|---|---|---|---|---|
| F1 | High | Red Light Green Light, online | A player still holding when the monster's eyes opened could leave the app (or let the turn run out) and the server threw the run away as a plain timeout: no catch, position kept. Walking away was always safer than being caught. | `functions/index.js` `timeoutStep` called `applyOnlineTimeout` with `sec.redRun` still open; the run's own `times` already showed the hold past `redTimeline().open`. New test fails without the fix (7 pass, 1 fail) and passes with it. | `functions/redlight.js` `settle`: on a timeout after the eyes opened, the run is played as it was held (`times` up to `open`), so the catch applies. Runs abandoned before the eyes open still count as an empty attempt. Test: `tests/server/redlight.test.js` "a run still held when the eyes opened is caught". |
| F2 | Medium (heat/battery) | Daily games, clock | During the opponent's turn in a daily game the page called the server's `tick` every 2.5 s and re-parsed the whole match record 4 times a second. Daily turns last up to a day. | `src/ui/clock.js` `nudgeMM` had no daily guard; `parseMatch(room.match)` every 250 ms. | `nudgeMM` skipped when `isDaily(timer)`; the parsed record is memoised until `match.state` changes. 25 clock, daily and turn UI tests pass. One candidate for the iPhone heat report, not proof it was the cause. |
| F3 | Low | Treasure Keys look | Confetti used `--x`/`--y` (the players' colour names) and the coins used O's yellow. | `src/games/treasure/view.js`, `src/ui/styles.css`, `art.js`. | Renamed to `--tkx`/`--tky`; coins use `--gold`. Treasure tests 18/18. |
| F4 | Low | Mystery Face sim | The simulation still asserted the v1 numbers (median under 3) and its header described the old clue game. | `tests/sim/faces.sim.js`. | Header rewritten with measured v2 numbers (4.2-4.3 turns each, median 4.5, first mover 59.6% and 63.4% in two runs). Asserts the median is 3-6. |
| F5 | Docs | Block Drop sim | The header did not say the defaults miss the targets. | 300 squares: 1.89 turns each, median 2, first mover 31%. | Header states the numbers and that balance is Jared's call (see D1). |

## Decisions for Jared (nothing changed)

| # | Area | Finding | Evidence | Options |
|---|---|---|---|---|
| D1 | Block Drop v4 battles | Two junk rows a line makes squares very short and favours the second player: 1.89 turns each, median 2, first mover 31%. v3 one-row battles measured 3.16 turns, 44.6%. | `tests/sim/blocks.sim.js` at defaults. | Back to one junk row by default; or keep two rows and tune pieces/board; or leave as is (Admin only). |
| D2 | Weekly votes | The minute sweep (`applyVotes`) closes ballots, tosses the coin on a tie, flags Coming soon / Leaving soon and later releases and un-releases games, even while `features/premium` is Hidden. | `functions/index.js` `applyVotes` has no premium check. | Gate on premium launch; or keep acting (votes are only planned by the admin). Production is safe only while no vote is planned there. |
| D3 | Copy settings / Compare environments | Staging now has every game released (`allStagingGames1`). Copy-settings or a bulk Staging → Production apply of `releases` would release about 120 games in production. | `scripts/copy-settings.js` `PATHS` includes `releases`. | Leave as is and never copy `releases`; or drop `releases` from copy-settings until launch. |
| D4 | Premium sandbox seed | `scripts/seed-premium-sandbox.js` gives the sandbox accounts `admin` and `staging` claims. A staging admin can use Compare environments to write production. | The script's `setCustomUserClaims`. | Remove `admin` from sandbox accounts (recommended); or keep. |
| D5 | Premium purchases | A purchase without `appAccountToken` (promoted in-app purchases, offer codes) is never granted. | `functions/premium.js` ownership check. | Keep promoted IAP and offer codes off in App Store Connect (recommended); or support them later. |
| D6 | Production early grants | On release, early accounts get `premium`/`pro` rows while Premium is still Hidden. Nothing shows to players; `premiumGrant {list:true}` reads the whole node. | `functions/premium.js`, the backfill. | Accept (recommended: harmless while hidden); or delay the backfill. |
| D7 | Split It | Cancel (pointer leaves, focus lost) is a free retry after seeing the level pass the mark. | `src/games/pint/view.js` `cancelHold`. | Count a cancel after the drink starts as an attempt; or keep. |
| D8 | Shape Split | The misfire confirm (Redraw / Use cut) reveals the split is 20/80 or worse before scoring. | `src/games/split/view.js`. | Only confirm for misses off the shape; or keep. |
| D9 | Red Light | With wake shadow at 0 the rising sound still warns 460 ms early; the server sends the wake cue 650 ms early (accepted, game held out of Find Match). | `redlight/view.js`, `functions/redlight.js` `cue`. | Silence the warning when the shadow is off; or keep. |

## Open, low risk (left as is)

- Premium: CLAUDE.md's PRO star note is slightly stale; transactions with a mismatched owner are never finished on the device; `acct.applePremium` ignores a suspension in one display path; `setSuspended` accepts any uid (admin only).
- Votes/admin: schedule not validated (close equal to open, reopening after a result); the New York 2 AM DST gap; `voteCast` tally is not in the same transaction as the ballot; What's New Publish has no confirm; `allStagingGames1` is not retried if its check fails; every staging game carries a New release tape for 7 days; a candidate swap mid-week keeps old votes.
- Reliability: a held seat's presence stays online after an account switch; `dailySeek` may reuse an old queue ticket from a stale client; push token migration reads whole trees; Echo's gain nodes are not disconnected; `deleteAccount` removes the account twice (harmless).
- New games: Treasure Keys' legacy explainer is not in `scripts/help-text.js`; Minus One's levels are not measured by `tests/sim/levels.js`; Red Light draws 30% of squares.
- Block Drop / Blocks: `blocks/ai.js` fallback defaults differ from TUNE; Hold-only turns are allowed; Blocks' `minVersion` 1.52.0 keeps 1.48-1.51 apps off 9x9 too.

## Checklist reconciliation

- 149 items in 10 groups before this review; no duplicate IDs; storage key `ttc.release-checklist.1.46.0` unchanged. Every item and checkmark kept.
- Codex rewrote the text of some items in place (`new-games-147-gate`, `minusone-secrets`, `block-drop-garbage-battle`, `weekly-vote-mobile-layout`, `premium-pro-badge-placements`). Their IDs were kept, so checkmarks survive, but a check made against the old text may no longer match the new steps. **Re-test these five before relying on their checkmarks.** `new-games-147-gate` still says the games "remain in Testing", which contradicts `staging-all-games-released`.
- Items superseded by later items (keep, but the later one is the real test): `minusone-rounds`, `minusone-goal-and-variant-settings`, `treasure-attempt`, `treasure-settings`, `treasure-final`, `three-games-accessories`, `block-drop-five-piece-turn`, `blocks-six-board`, `redlight-finish`, `mystery-face-question-board`.
- New items added by this review (append only): `review-redlight-timeout-catch`, `review-daily-clock-quiet`, `review-treasure-colours`, `minigame-audit-page-feedback`, `legacy-squares-admin-group`, `iphone-sustained-profile`.

## Not proven here (needs a device or Apple)

**Apple sandbox (unfinished):** real signed transactions and OCSP, App Store Server Notifications V2 delivery, renewals, expiry and grace, refunds, restore and reinstall, switching account mid-purchase sheet, localized prices, `Transaction.updates`, production pairing and TestFlight. Checklist group "Apple sandbox · Premium on iPhone and staging web" (12 items) is all still to do.

**iPhone 16 Pro heat and jank (unconfirmed):** not resolved. F2 removes one steady background cost in daily games. Other candidates, not changed without a device profile: the your-turn # pulse animates `filter: drop-shadow` and stroke width for the whole turn (`comic.css` `.board.myturn .hash`); infinite box-shadow glows (`.sq.mp`, `.livesq`, coach, replay ring); the rotating masked conic rays on loud screens (`.ccrays`); the AudioContext is never suspended in the background (`sound.js` 1.5 s ensure interval). Next step: an Instruments Time Profiler / Core Animation capture on the 16 Pro for 10 minutes of a daily game and the main menu (`iphone-sustained-profile`).

**iOS build:** staging is at CLIENT_VERSION 1.52.0. Nothing has been built or uploaded. A Mac rebuild (`npm run ios:update -- staging`) is needed to test any client change on the phone.

## Commit coverage

Every commit was read in diff form by a domain reviewer and its findings are folded above.

Codex (since `5b76e4e`): premium and Apple (`d2c8217`, `b2a11a0`, `f8ac63a`, `825c3ee`, `b5f99e3`); reliability and daily (`e366622`, `97eef33`, `7d7d1d3`, `ced56e5`); votes, lineup, news, admin, leaderboard, stats (`9d7bab6`, `05e18eb`, `96c54a1`, `c8c9758`, `16c0278`, `0938b59`, `92c9f76`, `6ba086e`, `3f012df`, `4d1fd5a`, `c7f97b0`, `d2d7ee2`, `005e863`, `af85add`, `10a33ec`, `155eba9`); board tiles (`dff20ae`, `4da0f65`); new games Red Light, Minus One, Treasure Keys (`f6323c1`, `e3c254d`, `b52716c`, `a886e8f`, `909a029`, `fa172af`, `cff78c6`); Block Drop, Mystery Face, Blocks (`563d151`, `e8d2860`, `9369d4c`, `7ce798e`).

Pre-Codex (`162f88d`..`5b76e4e`, Claude's own): premium foundation, weekly votes, accessories, PRO tag, profile and stats, Five Letters lockout, Get the iPhone app, admin search, match load and report speed. Reviewed with the same domains; no new High or Medium beyond D2 and D6.

## Checks run

- `node --test` on Red Light server and game (15/15), Treasure (18/18), clock/daily/turn UI (25/25), Mystery Face sim (2/2); the domain reviewers' focused runs (premium 29, reliability 33, votes/admin 173+, new games 102, blocks/faces/tiles 161: all passing).
- Full `npm test` before pushing (result in the HANDOFF line for this change).

## Decisions settled (21 December 2026)

- D1: Jared kept two junk rows; defaults tuned to 3 pieces on 7x16 (4.0 turns each, first mover 47.6%).
- D2: applyVotes now settles a week only once `features/premium` is launched.
- D3: `releases` dropped from copy-settings `PATHS`. Compare environments can still copy a release switch if an admin ticks it by hand.
- D4: sandbox accounts get `premiumTester` (Premium visible, checkout while hidden), never admin. Accounts made earlier still carry admin until removed.
- D6: Jared will decide after launch how early players earn free Premium (referral of friends who join was suggested; rewarding App Store ratings breaks Apple's 3.2.2). The early grant is held behind `admin/config/premium/early` (off), on staging and production.
- D7: a Split It hold cut short (finger off the game, app interrupted) counts as the try at the level reached; no free retry (`pint/view.js` `cancelHold`). Refined 2026-12-22 (Jared): an obvious misclick (ended within 300 ms, or a quick swipe) is no try (`pintSlip`).
- D8: Shape Split keeps Redraw / Use cut for a missed or lopsided (20/80 or worse) cut; no change (Jared, Keep as is).
- D9: Red Light's warning rumble (`rlRise`) is silent when the wake shadow is 0; the eyes-open sound stays; the server's early wake cue is unchanged (`redlight/view.js` `cues`, the flash's `sh`).
- D5: promoted IAP and offer codes stay off in App Store Connect (no code change).
