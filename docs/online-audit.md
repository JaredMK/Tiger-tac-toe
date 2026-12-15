# Online experience audit

December 2026. Audited staging at `4ada525` (client 1.43.0). Report only: no code was changed.

**One commit landed on staging during the audit**, `ca0c24a`. It fixes issue 2 and part of issue 14, and both are marked below. Everything else was checked against it and still stands.

## Summary

Live play is in good shape. Daily play works end to end, but it still wears live's clothes in several places, and three of its flows end badly.

The eight that matter most:

| # | Issue | Severity |
|---|---|---|
| 1 | A finished daily game's big button is "Find Match", which starts a live search. There is no Rematch. | High |
| 2 | "[name] is away" shows in every daily game. **Fixed in `ca0c24a`.** | High |
| 3 | A daily code dies when the host taps Back, and the host is never told when a friend joins. | High |
| 4 | A daily game that ends while you are away just disappears. Active Games greys out and the result and Rematch can't be reached. | High |
| 5 | A live code starts the 5-minute clock against a host who has closed the app. | High |
| 6 | An accepted daily challenge tells the challenger "Your move" even when it isn't. | High |
| 7 | "Waiting for [name]…" shows inside every mini-game in daily. | Medium |
| 8 | Two missed days read as "[name] resigned" on the result screen. | Medium |

27 issues in all: 6 high, 12 medium, 9 low.

**Fix pass (December 2026):** all 6 high and all 12 medium are fixed (2 in `ca0c24a`, the rest in the commit that added the status lines below); of the 9 low, 20 is fixed and 8 are skipped. Each issue carries its status.

## How it was tested

- **Played with two accounts.** Two phone-sized browsers (390x844) on the page served from the checkout, against the auth, database and functions emulators. Each account signed up through the page's own screens.
- **Flows played:** guest entry points; Live Find opponent; daily challenge (send, banner, accept, both boards, moves, leaving, reopening, playback); a missed day and two missed days; daily resign; Daily Random (seek, cancel, pair); daily code and live code (host stays, host taps Back, host closes the app); live leave and results.
- **Every launch mini-game, both modes.** All 18 released games were dealt into a daily game and a live game. In each, the waiting player opened the square, then the mover opened it and played a turn, and the visible text on both phones was checked for live-only wording.
- **A day passing** was simulated by moving the game's deadline into the past, as the repo's emulator tests do.
- **Notifications** were read from the emulator's `pushTest/{uid}` node, which holds exactly what would be sent.
- **Code review** of the client (`src/ui`, `src/net`) and the server (`functions/index.js`, `functions/socialRules.js`, the rules). Each code-only finding below was checked against the source.

**Not tested:** real push delivery on an iPhone (no device or APNs here); the live staging site (not reachable from this session); real-time games with Start in daily (none are in the launch lineup, so finding 18 is from code); two real people a day apart.

Each issue is marked **Played** (seen on screen) or **Code** (read in the source, not reproduced). Line numbers are as of `ca0c24a`.

---

## High

### 1. A finished daily game offers "Find Match", not Rematch
> **Status:** Fixed. The result's big button is Rematch (a daily challenge to the same player), with Back to Active Games under it; no live search from a daily result.
**Played.** Daily only.

- **Reproduce:** play a daily game to its end (resign is quickest: Menu, Resign). Look at either phone's result screen.
- **What happens:** the big button reads "again? Find Match · another rival". Tapping it leaves the game and starts a *live* search ("Play Random… Searching…"). There is no Rematch. The daily rematch handler in `src/ui/input.js` can never be reached from this screen.
- **Why:** `src/ui/screens/win.js:106`, `if (isMM() && !state.online.room) return findAgainBtn();`. A daily game is a matchmaking game with no room.
- **Fix:** in `againBtns()`, before that line: `if (isDailyMatch()) return BIG('rematch', 'Rematch!', 'daily game')`.

### 2. "[name] is away" in every daily game
> **Status:** Fixed earlier, in `ca0c24a`.
**Fixed in `ca0c24a`** (`netInfo()` now skips daily). **Played** at `4ada525`. Daily only.

- **Reproduce:** accept a daily challenge. The banner "[name] is away" is on the board at once, while the other player is simply elsewhere in the app. It returns whenever they leave the game or hide the page.
- **Why:** `src/ui/turnbar.js:67-69` `netInfo()` shows the presence line for any online match. Nothing excludes daily, where the other player is nearly always away.
- **Fix:** add `&& !isDailyMatch()` to that presence branch. Done.

### 3. A daily code only works while the host sits on the lobby screen
> **Status:** Fixed. Back keeps a daily code's room: it is listed on Active Games (Copy, Cancel), lasts 72 hours, and the host is pushed when the friend joins. The list of open codes is kept on the device, so a second device does not show it.
**Played.** Daily codes.

- **Reproduce:** Play Human, Daily, Challenge a friend, Copy invite. Tap Back. On the second phone, Join with a code.
- **What happens:** Back deletes the room. The friend sees "Connecting to room…" for 15 seconds, then no game. The lobby says "starts when your friend joins", which reads as if the host can go.
- **Also:** if the host closes the app instead, the room survives and the game does start, but the host gets no notification at all (checked: nothing in `pushTest`). If the host drew X their day is running and they don't know. And the code expires after 24 hours (`ROOM_TTL_MS`), while a daily challenge stays open 72.
- **Fix:**
  - Keep a daily room when its host leaves the lobby. List it on Active Games ("Code ABCDE · waiting for a friend", with Cancel).
  - Give a daily code the challenge's 72 hours.
  - In `autoStart`, push the host when the game starts (see 6).

### 4. A daily game that ends while you are away disappears
> **Status:** Fixed. A finished daily game stays under Recent until its result is opened or it is dismissed (x); the menu's Active Games stays open and counts it ("1 finished", in the badge).
**Played.** Daily only.

- **Reproduce:** with one daily game running, let a player miss two days (or have the other resign) while the first is on the main menu.
- **What happens:** the menu's Active Games turns grey, "none yet", and can't be opened. The Recent list with its Rematch lives on that screen, so the result is unreachable. On the web there is no push, so the player never learns the game ended or why.
- **Why:** `src/ui/screens/games.js` `activeCount()` counts running games only, and the menu disables the panel at zero.
- **Fix:** count recent finished games too (or keep the panel open while any exist), and mark an unseen result ("1 finished") the way waiting games are counted. (`ca0c24a` opens the panel for a waiting challenge, but not for a finished game.)

### 5. A live code starts the clock against an absent host
> **Status:** Fixed. A live code starts on join only while the host's lobby presence is online and in front; otherwise the friend is seated and told the host isn't there, and the host's phone starts it when they return. The 15-minute life for live codes was not added: the presence check covers it.
**Played.** Live codes; live challenges by code.

- **Reproduce:** Play Human, Live, Challenge a friend, Copy invite. Close the host's tab or app (don't tap Back). Join on the second phone.
- **What happens:** the match starts at once. The friend sees the board, a running 5:00 clock and "[host] is away". If the host drew X they lose on time in five minutes, on their record. The room lives 24 hours, so this can happen the next morning.
- **Why:** `joinRoom` → `autoStart` → `startRoomFor` starts on join without checking the host is there (`functions/index.js`, `autoStart`, line 1637). Before the rework the host had to tap Start.
- **Fix:** start a live room on join only if the host's `presence/{code}` is online and not away. Otherwise tell the friend "[host] isn't here right now" and keep the lobby. Consider a short life for live codes (15 minutes).

### 6. First-move notifications go to the wrong player or to nobody
> **Status:** Fixed. `startDaily` sends one `dstart` push to the player who was not on screen (accepted / joined / paired, and whose move it is) and arms the first turn's reminder; the old "Your move" push in `challengeRespond` and `dpaired` in `dailySeek` are gone.
**Played and code.** Daily only.

- **Reproduce:** A challenges B to a daily game. B accepts and draws X.
- **What happens:** A is pushed "Your move / Your move against B", though it is B's turn.
- **Why:** `functions/index.js:2045` (`challengeRespond`) always sends `turn` to the challenger. The comment says so: "their turn or not".
- **Related gaps:**
  - There is no "accepted" notification text.
  - A daily code sends no push to either player (issue 3).
  - Daily Random sends only "Daily game found" to the one who waited, whoever moves first.
  - The 3-hour reminder is armed only when a turn passes (`dailyChanged`, line 1817), never at the start. Move 1 of every daily game has no reminder.
- **Fix:** do it once in `startDaily`. Read whose turn it is. Push `turn` to that player unless they are the one on screen. Push a new "accepted / game started" text to the other. Write `dailyDue/{game}` for the first turn. Drop the push in `challengeRespond`.

---

## Medium

### 7. "Waiting for [name]…" inside every mini-game in daily
> **Status:** Fixed. A daily game never says "Waiting for": the subtitle reads "[name]'s turn", `waitLine` returns nothing (Bullseye's second line too), the board's hint and the tap notice follow.
**Played**, all 18 launch games.

- **Reproduce:** in a daily game, on the other player's day, open any square.
- **What happens:** the line under the game's name reads "Waiting for [name]…". Bullseye shows it a second time above its Stop button. The board's own bar correctly says "[name]'s turn".
- **Why:** `src/ui/mini.js` (the square's subtitle) and `src/ui/app.js` `waitLine`, which about 30 views use. The same wording is in `src/ui/board.js`'s hint and `src/net/moves.js`'s tap notice.
- **Fix:** in daily, make `waitLine` and the subtitle return "[name]'s turn". One change covers every game.

### 8. Two missed days read as "[name] resigned"
> **Status:** Fixed. A daily game lost on two missed days reads "[name] missed two turns".
**Code**; the push for the same ending says "missed two moves".

- **Why:** `src/ui/screens/win.js:184` maps `winReason === 'timeout'` to "resigned". True enough for live. Wrong for a player who was on holiday.
- **Fix:** in daily, "[name] missed two turns", matching the push and Active Games.

### 9. The daily result shows a Find Match record
> **Status:** Fixed. `mmResult()` returns nothing for daily, so the head-to-head badge shows.
**Played.**

- **What happens:** the result's badges read "you're 0-0-0 · vs [name] 0-0-0", the Find Match record from before the game. It never changes, because daily counts as a friend game. It also takes the place of the head-to-head badge, which is the right one.
- **Fix:** `mmResult()` in `win.js` returns '' for daily, so the head-to-head shows.

### 10. Admin-only games can be dealt to ordinary players
> **Status:** Fixed. Daily Random never deals admin-only games; a challenge (daily or live) deals them only when both players are admins. A code room still follows its host (kept on purpose: an admin's own invite to a tester).
**Code.** Breaks the standing rule that admin-only games never reach non-admins.

- **Why:** `startDaily` passes the first player's admin switch (`functions/index.js` `startDaily`) and `makeGame` deals with it. In Daily Random the "first player" is whoever was waiting. So a stranger paired with a waiting admin gets unreleased games. A daily or live challenge from an admin does the same.
- **Fix:** for Daily Random, never deal admin-only games. For challenges and codes, decide: both admins, or keep today's behaviour on purpose.

### 11. Delete account resigns daily games before it refuses
> **Status:** Fixed. `deleteAccount` runs every refusal check before it resigns the daily games.
**Code.**

- **Reproduce:** a player with daily games running and a live code match under way taps Delete account.
- **What happens:** they are refused ("Finish or leave your match first"), but every daily game has already been resigned (`functions/index.js:483`, before the room check at 484-488).
- **Fix:** run every refusal check first, then resign.

### 12. Opening a daily game drops a held live match
> **Status:** Fixed. `openDaily` refuses while a live match is held for Resume ("Finish your live match first"), on every path in.
**Code.**

- **Why:** `enterGame` starts with `holdResume(null)` (`src/net/matchmaking.js:118`) and `openDaily` calls it. A live match held for "Resume" after a reload vanishes from the menu and Active Games while its clock runs. The guard on `daily-open` only looks at `state.online`, which is empty for a held match.
- **Fix:** refuse `daily-open` while a live match is held ("Finish your live match first"), as it already does for one on screen.

### 13. A notification tap can overwrite a computer game, or do nothing
> **Status:** Fixed. A notification tap goes through `guardNew` (a computer game is asked about first); during a live match it shows "Your daily game is in Active Games".
**Code.**

- **Why:** `src/net/accounts.js:401` `openFriends` calls `openDaily` directly. A held computer game is replaced without the "Game in progress" question every other path asks. During a live match the tap is ignored silently.
- **Fix:** route it through `guardNew`. During a live match show a note ("Your daily game is in Active Games").

### 14. Challenge a friend: wrong heading, stale notice
> **Status:** Fixed. Sent challenges have their own "Sent" heading; the "sent" line is replaced by "[name] accepted. Game on." when it is accepted; the button reads Challenge in both modes.
**Played** at `4ada525`. Partly fixed in `ca0c24a`.

- A challenge you **sent** is listed under "Waiting for you" ("bob · daily · waiting · 72h 00m · Cancel"). Still so at `ca0c24a`. Give sent challenges their own heading, "Sent".
- **Fixed in `ca0c24a`:** with the switch on Live, the hint above a waiting daily challenge read "Live challenges: 5 minutes each… They have 5 minutes to accept." Challenges to answer now live on Active Games, so the two no longer meet.
- "Daily challenge sent to bob. They have 3 days to accept." stays on that screen and on Active Games after bob accepts and for the rest of the session. Clear it when the challenge is accepted and replace it with "bob accepted. Game on."
- In daily mode a search result's button reads "Daily". "Challenge" is clearer; the switch already says which kind.

### 15. Old names on the search and result screens
> **Status:** Fixed. "Find opponent" on the search screen, its card and the result's button; the aria label says Start a game.
**Played.**

- Find opponent's search screen is titled "Play Random", then "Rival found!". The menu calls it "Find opponent".
- The result's button is "Find Match · another rival".
- `src/ui/screens/social.js` has an aria label "Back to Play a Friend".
- **Fix:** one name everywhere. "Find opponent" matches the menu.

### 16. Reactions are lost in daily
> **Status:** Fixed (December 2026, second way). The dock shows in daily games and the last reaction sent while away shows when the game is next opened.
**Code.**

- **Why:** `src/net/reactions.js` turns the dock on for any online match. A reaction only shows if the other phone is listening at that moment. In daily it almost never is, so the reaction goes nowhere and the sender isn't told.
- **Fix:** hide the dock in daily, or keep the last reaction and show it when the game is next opened.

### 17. Active Games: the live row goes stale
> **Status:** Fixed. The live row is read again whenever the list is drawn (at most every 4 s), and only a turn known to be mine goes under Your turn. The "23h left" texts still update on a redraw only.
**Code.**

- **Why:** `src/ui/screens/games.js` reads a live match's turn once per game and never again. A live match can sit under Your turn when it isn't, or after it has ended. A match whose turn is unknown is filed under Your turn. "23h left" and "moved 5m ago" update only on a redraw.
- **Fix:** read the live game again each time the screen is shown. Put only a known "my turn" under Your turn.

### 18. The daily clock jumps to minutes after Start, unexplained
> **Status:** Fixed, not seen on screen. The clock carries an "attempt" label while a daily attempt's own limit is running. No real-time game with Start is in the launch lineup, so this was checked in code only.
**Code.** Affects real-time games with Start. None are in the launch lineup today.

- **What happens:** tapping Start on a run or attempt arms the attempt's own limit. The header clock drops from "18h 22m" to a minute or two, with ticks and the red pulse near zero. Nothing says the day is still there.
- **Fix:** label it ("Attempt ends in 1:40"), or keep the day's clock and show the attempt's time in the game.

---

## Low

### 19. The side reveal repeats, with the wrong records
> **Status:** Skipped: low, not asked for.
**Played.** Until the first move is made, every open of a daily game replays "You are X / [name] goes first". It also shows Find Match records. Show it once, and treat daily like a friend game.

### 20. "Your games" vs "Active Games"
> **Status:** Fixed in passing: the resign question says Active Games.
**Played.** The resign question says "go back to Your games instead". The button beside it and the board's button say "Active Games".

### 21. The "over" push never says resigned; the app badge goes stale
> **Status:** Skipped: low, not asked for.
**Played and code.** A resignation pushes "You beat bob! / You won the daily game." with no reason. The icon's badge is set only when a push arrives, so after you move it still shows the old count.

### 22. Two Daily Random seekers at the same moment both wait
> **Status:** Skipped: low, not asked for.
**Code.** Each reads an empty queue, then writes its own entry (`dailySeek`). Neither is paired until a third player comes. Re-read the queue once after writing.

### 23. Daily Random: smaller gaps
> **Status:** Skipped: low, not asked for.
**Code.**
- A search that runs out after 7 days ends silently.
- Seeking again resets your place in the queue.
- The waiting player's 30-game limit isn't re-checked when they are paired.

### 24. Live and daily challenges share one cap of five
> **Status:** Skipped: low, not asked for.
**Code.** Five daily challenges out (open 72 hours) block every live challenge for three days. Count the kinds apart.

### 25. A daily board left open calls the server every 2.5 seconds
> **Status:** Skipped: low, not asked for.
**Code.** `src/ui/clock.js:91` nudges the server on the other side's turn in any matchmaking game. A phone left on a daily board makes about 24 calls a minute for a turn that can last a day. Skip the nudge in daily.

### 26. The minute sweep reads every game's presence
> **Status:** Skipped: low, not asked for.
**Code.** `sweep` reads the whole `gpresence` tree each minute, and daily games keep their entries for days. The cost grows with daily games running. Either don't write presence for daily (which also helps issue 2) or index live games. In the same sweep, a reminder entry is cleared in a late batch write and can wipe a newer reminder written meanwhile; clear each with a conditional write.

### 27. A stale sound flag after opening a daily game
> **Status:** Skipped: low, not asked for.
**Code, not reproduced.** `enterGame` sets `search.found` and `openDaily` skips the screen that clears it, so the next game opened may play the "match found" sound. Reset it in `openDaily`.

---

## Notifications sent, as observed

| Event | To | Text | Verdict |
|---|---|---|---|
| Daily challenge sent | recipient | "[A] challenges you to a daily game! / A day a move. Tap to accept: the challenge stays open 3 days." | Good |
| Daily challenge accepted | challenger | "Your move / Your move against [B]." | Wrong when it is B's turn (6) |
| Daily code joined | nobody | | Missing (3, 6) |
| Daily Random paired | the one who waited | "Daily game found / You're playing [B]: a day a move." | Good; doesn't say whose move |
| Move made, other player away | other player | "Your move / Your move against [A]." badge 1 | Good |
| Move made, other player in the game | nobody | | Good |
| Day missed | the one who missed | "You missed a move / Your move against [A] was skipped. Miss another in a row and you lose." | Good |
| Two days missed | both | "You beat [B]! … [B] missed two moves." / "[A] won … Two moves missed in a row." | Good |
| Resigned | both | "You beat [B]! / You won the daily game." / "[A] won / The daily game is over." | No reason given (21) |

## Checked and working

- **Live:** pairing, the side reveal, 5:00 clocks with +5, the "is playing…" bar with Watch and the Live tag, "is away" (right in live), leaving ("It will count as a loss"), both result screens, best-of-3 and head-to-head badges.
- **Every launch mini-game** (18) opens and plays a turn in live and in daily with no page errors. In live, no waiting text appeared on a player's own move.
- **Daily board:** "[name]'s turn" with the hours left, Next game and Active Games. No Watch, no Live tag, no match clock, no "+5".
- **Daily in-game menu:** "A day a move: this game waits for you", Active Games, Resign.
- **Reopening a daily game** plays back the other side's move once, then hands over the turn.
- **A missed day:** the turn passes, the streak counts, the second miss in a row ends the game, and the lists and pushes follow.
- **Daily Random:** the search shows on Active Games with Cancel. Play Human swaps Find opponent for "Looking for a daily opponent" while it runs.
- **No two-minute disconnect loss in daily.** No live clock handling reaches a daily game.
- **Guests** are sent to Log in for Find opponent and Challenge a friend, and can still join by code.
- **Rules:** a player reads only their own daily list and can write only its "seen" mark. The queue and reminders are the server's.
- **Offline** in a daily game shows "Connection lost — reconnecting…", which is correct there.

## Suspected, not confirmed

- If a missed turn passes straight back to the same player (the other side has no legal move), the deadline may not be re-armed, and the next sweep would count a second miss at once.
- A player who starts an attempt every day and lets it lapse never builds a miss streak. A lapse is not a miss by design, but it lets a game stall.
- After a day ran out with the board open, the mover's screen changed turn with no lasting message. A short note may have shown and gone before the screen was read.
