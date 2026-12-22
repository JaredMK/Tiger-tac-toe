# Tic Tac Chaos iOS change log

## 1.52.0 testing baseline

The last known iOS build was **1.45.0** from [`162f88d2`](https://github.com/JaredMK/Tiger-tac-toe/commit/162f88d2). The last version recorded as publicly available was **1.44.0**. Check App Store Connect before selecting the public notes. If the store is still on 1.44.0, include the earlier batch below as well. Its [source range](https://github.com/JaredMK/Tiger-tac-toe/compare/517330e5...162f88d2) uses the last repository revision before the 1.45 version bump as a proxy for the 1.44 archive.

Use the [staging site](https://staging.tictacchaos.com) for web checks. On the Mac, run `npm run ios:update -- staging --open` for iPhone checks. In the app, the footer of **Report a problem** identifies the build under test.

## Changes since the 1.45.0 build

Mark your checks in the [staging release checklist](https://staging.tictacchaos.com/release-checklist.html). The first section now names Red Light Green Light, Minus One (two-hand rock-paper-scissors) and Treasure Keys. Admin mini-game changes are visible by default. The [coverage audit](checklist-coverage.md) maps all 67 commits since the baseline to test items. All existing item IDs and saved checkmarks were preserved. Playtest each row on iPhone where it affects the app. Admin controls, server migrations, and web-only changes can be tested on staging web.

| Area | Changes and what to test |
|---|---|
| How-to-play walkthroughs | The "?" cards of 28 games (the 18 live ones and Gem Swap, Split It, Pool Soccer, Ride the Bus, Shut the Box, Risky Spins, Coin Flip Race, Bowling, 21, Brick Break) open with a short silent film of the game being played, a finger showing the taps and drags, over numbered captions. Check it plays by itself on an iPhone, a tap on it pauses it without closing the card, Low Power Mode shows a play button, and the card fits. Adds about 7 MB to the app. Requires iOS rebuild. |
| Match text chat in 1.53.0 | The chat button in an online match opens typed messages beside the emojis, for two players with usernames. Admin → Settings → Match chat switches it (on for staging, off for production). Check the bubble, the unread count, the keyboard, refused links and words, Mute and Report. Update App Store Connect: privacy label Emails or Text Messages, and the age rating's messaging and chat question. Requires iOS rebuild. |
| Wall Race wall placing | A tap on a gap now shows the wall as a preview in your colour; tap again or Slide to shift it, Cancel, then Place wall. Steps stay one tap. Check both players' colours, edge gaps (one position, no Slide) and replays. Requires iOS rebuild. |
| Block Drop opponent view | Larger opponent board with tight name/board/label spacing. Check your board and all controls remain visible on short and tall phones. Requires iOS rebuild. |
| Mystery Face question choices | Specific trait choices use matching illustrations; broad categories stay as text. Check all categories, None options, selection/submission and small-phone fit. Requires iOS rebuild. |
| Staging game availability (config only) | All current games are released on staging for testing, with version gates intact and production unchanged. Check a regular account can select compatible formerly Testing games and accept a challenge. No rebuild solely for the switch changes. |
| Blocks placement and small-board pool in 1.52.0 | Marked filled-cell anchor and stronger ghost preview, uniformly white empty cells, whole clear groups green including the incoming shape. New 6x6 games exclude solid 2x2 pieces; 9x9 and older offers keep their pools. Test tap/drag, edge/collision previews and Place confirmation. Requires both clients on 1.52.0 and an iOS rebuild for new games. |
| Red Light Green Light escape | A runner reaching the finish escapes behind the monster. Check both characters and accessories, opponent replay, equal-turn reply/tie and reduced motion. Requires iOS rebuild. |
| Treasure Keys scene | Removed idle decorative X/O figures. Check key attempts, opponent replay and treasure reveal, with identity and turn shown in the match header. Requires iOS rebuild. |
| Stats lineup filter | Coming Soon games remain excluded from All mini-games stats while their cards can still be playtested. Verify released games remain sorted by win percentage. Requires iOS rebuild. |
| Treasure Keys match turns in 1.51.0 | New chests follow the main board’s turn order, including after a winning key. Test a Treasure-only board, alternating players, re-entry and real turn counts. First-picker setting remains for standalone practice. Older squares retain their saved behavior. Requires both clients on 1.51.0 and an iOS rebuild. |
| Challenge availability errors | Selecting only games unavailable to the other account now explains the compatibility problem. Test Testing-only games versus a non-admin, then released games. Access rules stay enforced. Requires iOS rebuild. |
| Mini-game frame spacing | Board, ?, and header instructions clear the colored game frame. Test Minus One keep prompt, both player colors and replay on short phones. Requires iOS rebuild. |
| Minus One Hard randomness | Admin can set the chance Hard keeps a random revealed hand (0–100%, default 10). Test 0/10/100, both hand counts, Daily hidden keep/reopen and saved settings. Requires iOS rebuild. |
| Red Light Green Light wake shadow | Admin can set wake-shadow strength from 0 (off) to 100 (original). Test a new square at 0, 50 and 100, live and replay; existing squares retain their saved setting. Requires iOS rebuild. |
| Coming Soon lineup cards | Same size as regular cards, with Playtest on the back. Test dated/undated stickers, practice return and an ongoing match restored untouched. Requires iOS rebuild. |
| Foam-finger left glove | The numeral 1 reads correctly on both gloves without changing hand direction. Check X and O in Your look and in matches. Requires iOS rebuild. |
| Admin Game Stats (web/server only) | Exclusions show unique players who excluded at least once out of identifiable eligible setup choosers, with host/challenger attribution going forward. Historical unknown online choices are omitted. Check completed-only median turns and frozen game names while scrolling both tables. No iOS build needed. |
| Block Drop attacks and Hold in 1.50.0 | New battles send two junk rows for each cleared row. Use Hold once per placement, empty then swap, and check held pieces survive a turn/reopen. Check the larger board at phone widths. Older battles retain their saved rules. |
| Mystery Face questions in 1.49.0 | Ask about hats, glasses, glasses colour, skin tone, hair and mouth, or guess a person. Check each player has a different board, answers flip incompatible faces, a wrong guess ends the move, and only a correct guess wins. |
| Block Drop battle in 1.49.0 | New squares use up to five pieces per turn on a 14-row board and send one junk row for each cleared row. Top out to lose the square. Test attacks, blocked pieces, replay, AI and an older saved line-race square. |
| Challenge a friend | Search for someone outside the friend list appears above quick friends. The mini-game selector is at the bottom. Type a search, leave, return and check it is empty even if the old reply arrived late. |
| Stats hierarchy and icons | All mini-games is smaller than section titles. Expand it and check the icon drawings are centered within their circles on a narrow iPhone. |
| Mini-game revisions in 1.48.0 | Play Minus One against the computer on each player’s turn. Try Blocks on 6×6 and 9×9. Watch Treasure Keys insert into the keyhole. Reopen Red Light Green Light and confirm the opponent replay visibly moves. Use the new individual checklist rows. |
| Sustained-session cleanup | Daily seen acknowledgements coalesce retries and reset with the account. Finished sounds release their nodes. Play for 30 minutes while switching Daily games, then check heat, input, connection, sound timing and background/resume. Device profiling is still needed to confirm the cause of heating. |
| Daily rematch | From results and history, Rematch opens an existing friend game first, accepts an incoming challenge next, or sends/reuses one outgoing challenge. Test both players tapping together, repeat taps, an incoming rematch already waiting and offline retry. |
| Premium name placement | Check the Premium star follows both player names during a match, including long names and the opponent profile link. |
| Card Playtest visibility | Flip a Game Lineup card and a Weekly vote candidate, including an incoming unreleased game. Check Playtest appears on the back, opens practice, and returns correctly. Vote stays below the voting card. Flip back and confirm Playtest hides and surrounding cards do not move. Repeat with Reduce Motion. |
| Admin-only games in 1.47.0 | Test Red Light Green Light’s freeze timing, false alarms, catches and equal-turn finish. Check both hidden decisions, replays and scoring in Minus One. Try Treasure Keys through an opening and a last-key reset. Test all three on a small phone and against another device. Verify older builds never receive them. Keep them out of public release notes while in Testing. |
| Start and learn | Clearer match goal on the first screen, a Sea Battle opening suggestion and a reminder that each turn is one move and progress stays on the square. Start as a guest on a clean device. Open the highlighted square, play once, return to the board and finish a match. Repeat on the smallest supported screen. |
| Loading and audio | The board can load its own game views independently of the full catalog. Startup config reads and audio preparation are reduced, and Reduce Motion suppresses the animated title filter. Try a first match on slow Wi-Fi, History and replays, several unfamiliar squares, sound off/on and offline Play Computer. |
| Online switching and resume | A delayed refresh from an old Daily game cannot replace the game currently open. Live match presence comes back after reconnecting on the menu. Hold a live game via **Go home**, background and foreground, reconnect before the normal deadline and resume. Switch between two Daily games rapidly and confirm the visible board, opponent and submitted move are for the same game. |
| Daily links and account switching | A cold Daily push waits for the relevant game. Held live resumes, preferences and Premium updates belong to their account. Open a notification from a terminated app. Switch accounts with a live game held and check the second account can play its own Daily games and sees its own membership. Reopen the same Daily match repeatedly to check that callbacks do not stack. |
| Notifications | One game account owns each iPhone installation token. On staging, sign in as A, disconnect and sign out, then reconnect and sign in as B. Use controlled test accounts to check that A’s future alerts no longer reach this iPhone, that B’s alerts and badge arrive, and that opt-outs still hold. Apple can still deliver an alert that it had already queued before the switch. |
| Matchmaking and results | Simultaneous Daily Random seekers get one match each. Rated finishes for a shared account are recorded once each. Exercise two simultaneous seekers and overlapping Daily finishes, including a lost connection and retry. Confirm rating, tally, history and both players’ final records agree. |
| Five Letters | A missed last guess leaves the opponent able to play. Both out means a draw. Neutral counts show each player’s guesses left in the game and on the board. New online deals offer Five Letters only when both clients are 1.46.0 or later. Try two new builds and then a new build against an older one. An already-running game can still show the old explanation in the older binary. |
| Split It / Shape Split | Slide off the play area during a Split It hold to cancel. In Shape Split, lift off the mat to redraw. A cut of 20/80 or worse, or a miss, offers **Redraw** and **Use cut**. Test a 99/1 cut, cancel and confirm separately, then make a normal cut. A canceled attempt spends no move. |
| Rematch and stats | A new local match clears the last match’s timing, opening-pick and match-point counters. Finish two matches in a row and inspect the second game’s comeback, winning lines and opener statistics. My Stats includes X/O records and winning lines. Profiles show the top five friends and the player’s head-to-head record in one line. |
| Match recovery and reports | A stalled initial connection reconnects or shows an error. If an accepted move fails to appear, the client reads the record again. **Report a problem** warms up when opened and the server alerts on new reports. Try interrupting Wi-Fi before entry and after a move. Verify the report appears in the admin log. [Match loading](https://github.com/JaredMK/Tiger-tac-toe/commit/2371ee12) · [Move recovery and reports](https://github.com/JaredMK/Tiger-tac-toe/commit/8a6b20bc) |
| Menu and Coin Flip | Game lineup appears on every full menu, including a signed-in device with no completed match. Coin Flip uses the coins themselves to show the tally. The iPhone app link on web menu/results and the Safari App Store banner are web-only. |
| Game Lineup playtests | Flip an in-rotation card and tap **Playtest** on the card back. The surrounding cards should stay in place as you flip. Playtest opens that mini-game against the computer on Easy. Use **Back to lineup** to return to the same card, then resume the match you had put aside. Check that a **Coming soon** card has no Playtest button. |
| Game Lineup cards | Flip cards in **Game Lineup** and **Weekly Vote**. The description, luck/skill meter, and available Playtest button still appear. Check that Five Letters’ preview fits fully inside its tile on a narrow phone. |
| Brick Break | The shared-wall tile centers the brick field. After breaking a target, return to the board and check the dashed outline in the wall. |
| Peg Drop | The board tile marks used launch slots with an ×. Drop from different slots and return to the board between turns. Check that the markers clear when all seven slots reopen. |
| Board tiles | Updated 21 mini-game views after review. Use the [board tile playtests](#board-tile-playtests) to check the individual changes. |
| Leaderboard layout | Open the trophy and check All time on the left and This week on the right. Check short names and scores share one line and long rows use no more than two. Verify the shared ★ PRO badge stays smaller than the player’s name. Scroll each outlined list separately, check your rank stays pinned below each list, and open a profile from each side. Check a long username at the smallest iPhone width. |
| Rating history | In **My Stats** under **vs Human** or **All**, switch between **30 days** and **All time**. Play a rated match to add the day's latest rating. The chart follows the rating launch switch. Earlier accounts can see their existing rating, and the chart builds from newly recorded matches. |
| Mini-game stats list | Expand **All mini-games** in Stats and check that the games appear from highest to lowest win rate. Games outside the current Game Lineup are hidden from the list. |
| Weekly rotation | The admin’s **Weekly votes** page follows both tallies and results as they change. Cast and change picks from two test accounts and check the saved picks and counts after refreshing. At close, verify **Coming soon** and **Leaving soon** while the old lineup is still in rotation. After the scheduled go-live, verify the incoming game is eligible for new deals and the outgoing one is gone. Advance the iPhone clock past both the game release date and a future ballot. Confirm the lineup stays on the published release switches and the server rejects early playtests. |
| How to Play practice | With a saved local match, open **How to Play**, choose a game, and tap **Practice**. It starts without the **Game in progress** prompt. Try Practice again, return to the instructions, then resume the original match and compare its board. |
| Weekly Vote controls | Check both ballots keep Vote below each candidate and show Playtest on the flipped card back, with room between the cards. Vote and then tap the grey alternative to switch. Check that Playtest still opens the corresponding game. Flip a card on a small phone and confirm the animation stays in its own card. |
| Admin lineup history | Open **Weekly votes → Lineup history**. Compare entry and removal dates, open a game’s earlier stints and ballots, and check the suggested next ballot against its last add or leave appearance. Open **Ballot history** and compare both matchups, winners, ties and recorded dates. Earlier gaps may show an unknown date. Web Admin only. |
| What’s New | Settings and the pop-up link to 30 days of updates. Dismiss a post and read it in history. Correct a previous post via **Admin → Settings → What's new → History → Edit**. Confirm the text changes without a repeat pop-up or push. Taking down the current post removes it from the player list. [Archive change](https://github.com/JaredMK/Tiger-tac-toe/commit/9d7bab65) |
| Weekly lineup announcements | When a weekly rotation actually changes the lineup on staging, open the menu on a device that has played before. Check that one **What’s New** post shows the incoming and outgoing game cards. Dismiss it, reopen it from history, and edit the text as admin to verify the cards stay attached without a repeat popup. |
| Visual What’s New | In **Admin → Settings → What’s New**, preview a **Game card** and a **Premium gift**. Compare a qualifying account with a guest or an account without the early grant. Only the eligible account’s headline confirms the gift. Both versions explain the January 1 New York cutoff and the benefits. If you publish a staging test post, leave the push option off. Flip a game card in the popup and archive to read its description. Playtest an in-rotation game and return to the same post. Check a game outside the lineup shows details without Playtest. |
| Chat emojis | In **Admin → Settings → Chat emojis**, paste a custom emoji such as 👩🏽‍🚀, tap **Add** and **Save**, and remove another while two updated clients are in an online match. Check the picker updates on both devices, send the new reaction, and check a previously sent reaction still displays after being removed. Use **Restore defaults** to bring back the original six. Use an updated iOS build to check custom reactions. |
| Premium and voting | Admin grants, early lifetime membership and Apple purchases are independent. Settings offers iOS monthly and lifetime purchase and restore when available. Check the iPhone SE ballot layout, vote changes and scroll position, card flips, playtest both ballots, and return to a held computer game. Check the shared ★ PRO badge sits beside the name on the profile and leaderboard. Test the Premium gate and **Your look** with 25 accessories in five tabs. Keep the public switch Hidden and follow the [Apple sandbox checklist](premium-sandbox.md). |
| Settings support links | Open Settings from the menu and from a match. Check that **Report a problem** and **Contact support** appear as underlined links at the bottom. Open the report dialog and verify the support email link. |
| Admin and operations | Test dashboard search, What’s New/Premium jump links, report visibility, server retention work, and Growth’s first-run steps and platform-retention labels. Compare **All platforms** with the web and iOS filters. These controls and backend deploys can be tested without rebuilding the iPhone app. |

[Full commit history since the 1.45.0 build](https://github.com/JaredMK/Tiger-tac-toe/compare/162f88d2...staging)

## Board tile playtests

Use a staging test match. After each move, return to the tic-tac-toe board. Check a narrow phone and a finished-square review where listed.

| Game | What to check |
|---|---|
| Barrel Launch | Each player’s mark rises to the correct step. The top of each track has a barrel. |
| Coin Flip Race | Each player has one group of coins. Wrong-side coins remain visible and the coin groups carry the score. |
| Dice Combo | Claim two categories and check that the corresponding number of boxes fills. Try a different claim target. |
| Dominoes | Grow the line from both sides. Both playable end faces and both hand counts stay visible, even with a long line. |
| Find the Pair | Turn over a mismatched pair and return to the board. In Race, the closed cards look alike and the other deck reveals only the current flip. Check the winning pair in history. |
| Five Letters | Compare clues and both players’ numeric guess counts. At zero, the opponent may keep guessing. Test in the square and on the board. |
| Flood | Grow each player’s area and compare the two visible scores with the grid and target bars. |
| Fruit Merge | Check the score and filled/outline drop markers after a merge. Try a large score and the maximum drop allotment. |
| Glass Bridge | In Separate, check each bridge’s runner and that a fallen runner returns to their own start. In Shared, both runners use the same bridge. Untried and safe glass look alike. |
| Higher/Lower | Check the range, guess markers and each player’s numeric guesses left in the square and on the board. Exhaust one player’s guesses and let the other continue. |
| Little Wheel | Check that only the wheel and hit markers are shown during play. Confirm the zero-win result in review. |
| Number Shuffle | Set the playtest to Shared. Make a guess from each side and confirm one **Orders left** count updates. Check an old Race square still has two ranges. |
| Poker Hands | Check each player’s last scored hand and exact points. Try a higher target and check the bars scale to it. |
| Pool Soccer | Check the larger pitch in a one-goal game. With several goals required, check that a goal adds one marker. |
| Ride the Bus | Check readable ranks, including a 10, during the rank calls. Check that suits replace ranks for the final call. |
| Seating | Check that the next customer appears and only matching empty seats are highlighted. Check a finished square. |
| Shell Game | Set five required catches and check all five cup markers remain visible on the smallest screen, at zero and mid-run. |
| Ship, Captain & Crew | Check that each cargo total matches the opened game and sits below its boat. |
| Thirty-One | After a discard, check that the central face-up card is readable and both hands stay private. |
| Wall Race | Place walls from both sides and check each remaining count, including zero, against the opened game. |
| Word Tiles | Score from both sides. The shared grid stays visible beside each player’s exact total, including three-digit scores. |

## Earlier batch to include if updating from 1.44.0

| Area | Changes and what to test |
|---|---|
| Block Drop opponent view | Larger opponent board with tight name/board/label spacing. Check your board and all controls remain visible on short and tall phones. Requires iOS rebuild. |
| Mystery Face question choices | Specific trait choices use matching illustrations; broad categories stay as text. Check all categories, None options, selection/submission and small-phone fit. Requires iOS rebuild. |
| Staging game availability (config only) | All current games are released on staging for testing, with version gates intact and production unchanged. Check a regular account can select compatible formerly Testing games and accept a challenge. No rebuild solely for the switch changes. |
| Blocks placement and small-board pool in 1.52.0 | Marked filled-cell anchor and stronger ghost preview, uniformly white empty cells, whole clear groups green including the incoming shape. New 6x6 games exclude solid 2x2 pieces; 9x9 and older offers keep their pools. Test tap/drag, edge/collision previews and Place confirmation. Requires both clients on 1.52.0 and an iOS rebuild for new games. |
| Red Light Green Light escape | A runner reaching the finish escapes behind the monster. Check both characters and accessories, opponent replay, equal-turn reply/tie and reduced motion. Requires iOS rebuild. |
| Treasure Keys scene | Removed idle decorative X/O figures. Check key attempts, opponent replay and treasure reveal, with identity and turn shown in the match header. Requires iOS rebuild. |
| Stats lineup filter | Coming Soon games remain excluded from All mini-games stats while their cards can still be playtested. Verify released games remain sorted by win percentage. Requires iOS rebuild. |
| Treasure Keys match turns in 1.51.0 | New chests follow the main board’s turn order, including after a winning key. Test a Treasure-only board, alternating players, re-entry and real turn counts. First-picker setting remains for standalone practice. Older squares retain their saved behavior. Requires both clients on 1.51.0 and an iOS rebuild. |
| Challenge availability errors | Selecting only games unavailable to the other account now explains the compatibility problem. Test Testing-only games versus a non-admin, then released games. Access rules stay enforced. Requires iOS rebuild. |
| Mini-game frame spacing | Board, ?, and header instructions clear the colored game frame. Test Minus One keep prompt, both player colors and replay on short phones. Requires iOS rebuild. |
| Minus One Hard randomness | Admin can set the chance Hard keeps a random revealed hand (0–100%, default 10). Test 0/10/100, both hand counts, Daily hidden keep/reopen and saved settings. Requires iOS rebuild. |
| Red Light Green Light wake shadow | Admin can set wake-shadow strength from 0 (off) to 100 (original). Test a new square at 0, 50 and 100, live and replay; existing squares retain their saved setting. Requires iOS rebuild. |
| Coming Soon lineup cards | Same size as regular cards, with Playtest on the back. Test dated/undated stickers, practice return and an ongoing match restored untouched. Requires iOS rebuild. |
| Foam-finger left glove | The numeral 1 reads correctly on both gloves without changing hand direction. Check X and O in Your look and in matches. Requires iOS rebuild. |
| Admin Game Stats (web/server only) | Exclusions show unique players who excluded at least once out of identifiable eligible setup choosers, with host/challenger attribution going forward. Historical unknown online choices are omitted. Check completed-only median turns and frozen game names while scrolling both tables. No iOS build needed. |
| Mini-games | Admin-only **Stop Watch** and **Page Turner**, including their scoring and perfect results. Fish Frenzy has a joystick and keeps drag controls. Tank Duel resets fuel when a later turn begins. Block Drop settles blocks above cleared rows before returning to the board. Bingo labels and emphasizes your card. Pool Soccer shows remaining shots, Brick Break centers its time bar, and Flood has grid size and growth-only options. Takeover’s early clinch setting defaults to off. |
| Board and reactions | The board shades squares by who leads, shows your color while you move, and carries reactions through live and Daily games. Test opening a previously unseen reaction after being away and confirm the bubble stays clear of the player’s name. |
| Results, profiles and settings | The result screen presents rating, head-to-head and squares together. Quick profile opens over the board and returns to the match. Stats clarify shutouts and comebacks, show ratings, and use clearer digits. Blocked players moved to Friends, and the build/device ID moved to **Report a problem**. |
| Lineup and nearby flows | New releases show in the computer checklist and keep their badge for a week. Player search replies serially. The first What’s New pop-up supports optional iOS alerts and an admin delivery history. |
| Leaderboard and operations | Test weekly date ranges, weekly win percentage, all-time visibility after a rated game, hide-by-username in admin, and the weekly per-pair limit setting. The leaderboard launch switch still controls player visibility. Other changes include the staging-only simulator, faster deploys, selectable computer strength in admin Test play, and safer `ios:update` handling of an open Xcode session. |

## App Store release-note draft

Online games reconnect more reliably, and switching between Daily matches is smoother. The first match gives clearer guidance. You can catch up on recent updates any time in Settings. This update also brings a faster start, clearer game stats, more readable mini-game board tiles, and ways to cancel accidental cuts and holds.

Use the earlier batch to add board, reaction, and mini-game improvements if this update is going out directly from 1.44.0. Mention Premium, weekly voting, accessories, and the leaderboard only when their public switches are on.

## Maintenance

Until the next iOS build is submitted, add every staged behavior change to this file with a short test. Group related revisions into the existing rows here. In the checkable list, append a new item with a fresh ID for each tweak. Preserve existing checklist items and IDs so saved progress survives updates. Record the submitted build’s version and commit here when it becomes the next baseline, and keep the previous section for the release record.

### Weekly vote and PRO access follow-up

- Check the shared ★ PRO eligibility line above both ballots on a small iPhone.
- In Admin → Settings → Premium, search for a member and suspend PRO. Check loss of perks and blocked checkout in the app, then lift the suspension. Active grants should return. Apple billing continues independently.
- In Admin → Weekly votes, compare Current votes against two devices casting and changing both votes. This panel is web only.

### Claude review follow-up (21 December 2026)

- Red Light online: hold through the eyes opening, then leave the app. The timeout catches you (server change, works on any 1.47.0+ app).
- Daily game on the opponent's turn: leave it open for several minutes; the clock counts down and the phone should stay cool. Needs the next iOS build.
- Treasure Keys: coins are gold, not O's yellow. Needs the next iOS build.
- Still not done: iPhone 16 Pro sustained heat profile (`iphone-sustained-profile`) and every Apple sandbox purchase check.

- Block Drop battles deal 3 pieces a turn on a 7 by 16 board (two junk rows a clear kept). Server deals take the new defaults with no build; the app's own vs Computer games need the iOS build. Squares dealt before keep their size. Test: item `block-drop-battle-tuned`.
- Sandbox purchase accounts use a `premiumTester` claim instead of admin. The app needs the build to show Premium to them while it is Hidden. Test: item `sandbox-tester-not-admin`.
- Server only, no build: weekly votes wait for Premium's launch; copy-settings skips `releases`.
- Server only, no build: early-account free Premium is held behind the admin's switch (off). Test: item `early-premium-held`.
- Client, needs the iOS build: Split It counts a hold cut short (finger off the game, app interrupted) as the try at the level reached; no free retry. Test: item `pint-cut-short-counts`.
- Client, needs the iOS build: Red Light Green Light plays no warning rumble before the eyes open when the wake shadow is 0 (the eyes-open sound stays). Test: item `redlight-silent-no-shadow`.
- Background music: Chaos Bounce loops under the game, muffled inside a mini-game square and silent in Rhythm Tap and Echo; Settings has Music On/Off (kept on the account). Client change: needs the iOS build. Test: item `music-chaos-bounce`.
- New mini-game: Chase Around (`chase`, Admin only, 1.54.0). Client change: needs the iOS build; online it is dealt only when both apps are 1.54.0 or later. Test: item `circle-chase-new-game`.
- Server only, no build: founding members (every account made before Jan 1, 2027 New York) get Premium for life; on for staging, production's switch is turned on at launch. Test: item `founding-members-on`.
- Client, needs the iOS build: a one-time thank-you card for founding members on the main menu, and a page of everything Premium gets you (from the card and from Settings, Premium). Both stay unseen by players until Premium is launched. Test: items `founding-member-thanks`, `premium-perks-page`.
- Snakes and Ladders: every ladder's top has a snake's head somewhere between it and the finish (new boards; a square already dealt keeps its board). Online the server deals it, so every app gets it; the app's own vs-computer and Same phone games need the iOS build. Test: item `snakes-head-above-ladders`.
- The mini-game Circle Chase is renamed Chase Around (Admin only, same id `chase`). Client change: needs the iOS build. Test: item `chase-around-rename`.
- Accessories: a dressed X or O now stays inside the square it wins (it used to reach over the # lines), on the results' board too, and the share card no longer cuts off hats, hands and shoes. Client change: needs the iOS build. Test: item `accessories-inside-square`.
- Game History rows: your X or O sits just left of "vs [name]"; the "You: X" tag and the small pill under it (empty for daily games) are gone. Client change: needs the iOS build. Test: item `history-your-mark`.
- Server only, no build: a daily challenge accepted within 2 minutes of being sent opens (it was refused as busy; never in production). Test: item `daily-challenge-quick-accept`.
- Client, needs the iOS build: Mystery Face's board tile counts are bigger and Blocks' board tile stays inside its space. Test: item `board-tile-text-fit`.
