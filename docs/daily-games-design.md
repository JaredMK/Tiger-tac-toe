# Daily games: design (December 2026)

**Changed 1 January 2027 (Jared):** 72 hours a turn (timer `d3`), not 24; two misses in a row still lose.

**Status:** steps 1-3 built (December 2026, on staging): see CLAUDE.md "Daily games". Decided: no total length cap; every mini-game is dealt in daily games, timed-tap and real-time ones included, with no exclusion setting (this overrides §1.4's hold and Risks 2-3 below).

Daily games are multi-day online matches, like chess.com Daily:

- each player has **24 hours per turn**;
- a missed turn is **skipped**, and **two misses in a row lose** the match;
- a player can have **many games at once**.

Each mini-game is already turn-based and played on its own, so a daily game is an ordinary online match from the existing flow (`games/{id}`, the server's `move`, the record, the replays). What changes is the turn clock and the rule that a player has one match at a time.

> **Key finding.** The Classic per-turn timer already has the rules wanted here. A missed turn does nothing and the turn passes; two consecutive misses by the same player is a loss (`winReason 'timeout'`). The server enforces this through `games/{id}/dl`, the minute sweep and `timeout`, whether or not either phone is open (CLAUDE.md, "Timeouts"). A daily game is mostly **a new timer kind with a 24-hour deadline**, plus the removal of the live-only assumptions listed in §1.

---

## 1. The match model and flow

### 1.1 A daily timer, `d1`
- **A new timer code**, `d1` (24 h a turn), in `core/timer.js`:
  - add it to `specParts`, `TIMER_SPECS` and `timerLabel` ("1 day / move");
  - `newTimer('d1')` gives `{ kind: 'daily', limit: 86400, ... }`;
  - leave room for `d2`, `d3`, … later (chess.com offers 1–14 days). We ship `d1` alone.
- **The deadline starts when the turn passes, by server time.** It is not delayed until a replay has played.
  - Live games use `startBy`/`go` so the clock waits for the replay. A daily game sets `deadline = now + 24 h` in `armClock` at the move that hands the turn over.
  - No `go` call is needed, and the condensed playback has no effect on the deadline.
- **A turn is everything a player does before the turn passes.** Bonus moves (`again`, Go again on success, a Risky Rolls turn of rolls) all fit inside the same 24 hours.
  - The deadline is never reset within a turn. This is the rule today.
  - `holdClock` (a match clock standing still while a move plays out) does not apply: there is no bank.
- **Missed turns use the existing logic unchanged:**
  - a deadline passing calls `applyOnlineTimeout`;
  - a move under way ends as it stands (`timeoutClose`);
  - otherwise the turn passes and the miss counter increases (`timeouts`/`streak`);
  - `streak` 2 is a loss with the reason `timeout`;
  - any move made resets the streak.
- **Results-screen wording** (`ui/screens/win.js`): "[name] missed two turns" reads better than "resigned" for a two-day silence. Add a `how` of `'missed'` for daily matches only.

### 1.2 Live-only rules that must not apply to a daily game

| Rule today | Where | Daily game |
|---|---|---|
| Offline 2 minutes in a row is a resignation | `functions/index.js` `dropCheck`, `DROP_RESIGN_MS` | **Off**. Being away is the normal state. |
| Opening a 60-second game gives the turn 60 s from its start and holds the turn to that square | `core/timer.js` `turnSecs`/`turnOpen`, `records.js` `applyOnlineOpen` | The **attempt** keeps its own real-time limit: the square is held only for `turnSecs` from Start/opening. When that lock lapses, the attempt under way is lost (`timeoutClose`), but the **turn keeps its 24-hour deadline**. See "Real-time games" below. |
| Clock starts after the replay (`startBy`, `dbGo`) | `core/timer.js` `armClock` | Off: the deadline starts when the turn passes (§1.1). |
| Live layer (`glive/`, Watch) | `net/live.js` | Off (no writes). There is nothing to watch days apart. |
| Rooms swept after a day (`ROOM_TTL_MS`) | `sweepRooms` | Daily games are not created through a room (§1.4), so nothing to change. |
| "Never finished" = no end 3 hours after start | `src/admin/metrics.js` `LIVE_MS` | By timer: a daily match is "playing" until its last deadline plus a day. |
| Match logs kept 30 days after the **last** event | `matchLogRules.js` | Already counted from the last event, so a long match keeps its log. Raise `LOG_CAP` for daily matches, which can have hundreds of moves. |
| Delete account is refused while in an online match | `deleteAccount` | With many games running, refusing would block deletion indefinitely. Instead, resign every daily game, then delete. |
| Disconnect band, "Connection lost" | `turnbar.js` `netInfo` | Keep inside an open daily game; meaningless in the list. |

**Real-time games in a daily match** (the runners, Snake, Pinball, attention games, Shell Game and others):
- The attempt is real-time, and the server already checks it against the time since Start (`attStart`, `runCheck`, `timedRunMs`).
- Nothing about that check changes. Only the open-lock no longer shortens the turn.
- A player who taps Start and puts the phone away loses that attempt. The turn then passes as it would after a failed attempt, not as a miss.
- The open-lock must lapse on its own (a server-side `lockUntil`), so a game is never stuck behind a lock for a day.

**Super Chaos:** never daily. Its rounds are simultaneous and run on a round clock.

### 1.3 One match at a time becomes many
- **Today `active/{uid}` holds one game** (Find Match, Resume match, a room's match), and the page holds one match in `state.online`.
  - Keep both as they are for **live** games. Live and daily can then share the code paths for a single open match.
- **A new per-player index: `daily/{uid}/{gameId}`.** The server writes it with every change to the match, as an update alongside `changeGame`. Each entry holds:
  - `{ opp, oppName, side, turn: 'me' | 'them', dl, n, sq, upd, seen, over }`;
  - `dl` is the deadline;
  - `n` is the move count;
  - `sq` is a tiny board summary (who owns each square, for the list's thumbnail);
  - `upd` is the last change;
  - `seen` is the move count this player last saw;
  - `over` is the result, once finished.
- **Who reads and writes it:**
  - the owner reads it; only the server writes it;
  - `seen` is the one exception: the owner may write it, as a shape-checked number;
  - the list reads this one node, never the games themselves.
- **Limits:**
  - at most `DAILY_MAX` 30 running games per player (chess.com allows more; this keeps the sweep and the list cheap);
  - finished entries stay 14 days for the "Recent" section, then the sweep removes them.
- **Live and daily together:**
  - A player in a **live** match can still see the daily list from the menu.
  - Opening a daily game while a live match is under way asks "Leave your live match?" The live match keeps its clock and resigns as today if left.
  - Two daily games can be open one after another without any prompt; switching is just leaving one and entering the next.
  - There is no limit on how many daily games are "in progress"; only one can be on screen at a time.

### 1.4 Starting a daily game
- **From a challenge** (the flow built last week, `challengeSend`/`challengeRespond`):
  - add a **Daily | Live** choice when sending;
  - a daily challenge waits **72 hours**, not 5 minutes;
  - on accept, the server calls `makeGame` directly with the timer `d1` and `mode: 'daily'`. There is no room or lobby, because nobody is waiting in one.
  - The deal is as today: the games both clients have, released for both platforms, never anything in `FIND_MATCH_HOLD`.
    - Those games are the ones whose result the server cannot check (timed taps, rounds played on the phone).
    - In a match lasting days, a phone's word matters more, so the hold applies to daily friend games too.
- **From Play Random (Find Match), daily:**
  - a separate queue `QUEUES.daily` that pairs within minutes, not seconds, by skill;
  - **no computer offer**: an empty queue simply waits, and the player is told "We'll find you an opponent";
  - the search is a row in the daily list ("Looking for an opponent…", Cancel), not a screen to wait on;
  - this comes later (step 5 in §4).
- **Rematch:** the finished game's row has a **Rematch** button, which sends a daily challenge to the same player. There are no lobby flags.
- **Mode on the record:** `mode: 'daily'`, counted in records and history as friend games (or Find Match games, from the queue). The admin's rows carry `tm: 'd1'`, so length and completion by timer work as they are.

### 1.5 Coming back days later
- **Opening a game from the list:**
  - the page enters it the way **Resume match** does today (`resumeMatch`: back in from the server's record, `onGameValue`, listeners);
  - the stale-client screen still applies, through `staleEnter`.
- **Catching up:**
  - the opponent's actions since `seen` play back as one condensed playback (`TURN_REPLAY`, ≤ 4.4 s, the existing `cond` path);
  - this happens once, then `seen` is written;
  - if more than one opponent turn was missed (a skipped turn of yours in between), each plays back in turn, with a "You missed a turn" note.
- **The deadline is always on show:**
  - inside the game, the top bar shows "23h left" rather than a seconds countdown (`ui/clock.js` formats by size);
  - under 2 hours it turns red, as live clocks do under 30 s.
- **Versions:** the client version check applies as it does today (`lackedTypes`). An app reinstalled older that cannot play a square sees Update or Leave match.

### 1.6 Server costs and sweeps
- **The deadline sweep already runs every minute** (`games/{id}/dl` index). With many daily games, keep it query-bounded: `orderByChild('dl').endAt(now)`, already `limitToFirst`.
- **Reminder flag:** one extra write per turn (`timer.rem = true`) when the "few hours left" push goes (§3).
- **No warm instances needed.** Daily moves are not latency-critical; `move` is warm anyway.

---

## 2. UI for many games

### 2.1 Picking daily or live
- **Play menu:**
  - Play Computer and Play Random stay as they are;
  - Play a Friend's Challenge button opens a small chooser before sending: **Live** (now, 5 min each) or **Daily** (1 day a move);
  - Play Random gets the same two-way choice (step 5).
- **Defaults:**
  - the chooser remembers the last pick (stored on the device);
  - Host game / Join with a code stay **live only**, because rooms are for playing now.
- **Challenge banner and inbox:** they show the kind ("Sam challenges you to a **Daily** game"). A daily challenge's clock reads in hours ("71h left").

### 2.2 The games list ("Your games")
- **Where it lives:**
  - a new section on the **Play** screen, above the three panels, shown only when the player has daily games;
  - also its own screen, "Your games", reached from that section's "See all", once there are more than 3.
- **Rows** are grouped:
  1. **Your turn**: soonest deadline first;
  2. **Their turn**: most recently moved first;
  3. **Recent**: finished in the last 14 days, with Rematch.
- **Each row:**
  - a tiny 3×3 thumbnail of owned squares (the history snapshot's drawing, `.hsnap`);
  - the opponent's name;
  - your mark;
  - "Your turn · 5h left" or "Their turn · moved 2h ago";
  - the score in squares;
  - tapping the row opens the game.
- **Urgency:** a row under 2 hours left gets a red time; a row where you have already missed one turn gets a warning chip ("1 miss: miss again and you lose").
- **Badges:**
  - the main menu's **Play** count adds games on your turn to the challenges and requests it counts today (`inboxCount`);
  - the Play screen's section header shows "Your turn (3)";
  - on iOS, the app icon badge equals games on your turn (server-sent, §3).
- **Inside a daily game:**
  - the top bar shows the day clock;
  - **Next game ›** appears once your turn passes, jumping to the next "Your turn" game with the catch-up playback (chess.com's "next game" flow);
  - the in-game menu gets "Back to your games" in place of "Main menu".
- **The banner:** an opponent moving in a daily game does **not** raise the challenge banner over menus. The count and the push carry it, so a player with 20 games isn't interrupted constantly.

### 2.3 Screens touched
- `ui/screens/social.js`: the Play screen section, the challenge chooser, the inbox kind label.
- A new `ui/screens/games.js` for the list.
- `ui/clock.js`: day formatting.
- `ui/turnbar.js`: the Next game control.
- `ui/screens/win.js`: Rematch → daily challenge, "missed two turns".
- `net/daily.js`: a listener on `daily/{uid}`, open/switch, `seen`.

All of these must fit at 390×660 with no scrolling. The games list scrolls by design, like My Stats.

---

## 3. Push notifications

> **Correction to the brief:** the base is already built, on staging since last week, as part of the challenges work. What exists:
> - the server's `pushTo` (Firebase Cloud Messaging; drops dead tokens);
> - `pushTokens/{uid}`, `registerPush`/`unregisterPush`;
> - the app's `@capacitor-firebase/messaging` plugin, its AppDelegate methods, entitlement and background mode;
> - the permission prompt the first time Play a Friend opens;
> - a notification tap opening Play a Friend.
>
> It is **not yet tried on a device**: it needs the APNs key uploaded (`docs/push-setup.md`) and an iOS build. Web push does not exist.

### 3.1 What to send

| Kind | When | Text (example) | Collapse |
|---|---|---|---|
| `turn` | The opponent's turn ends and the turn passes to you, once per turn, not per bonus move | "Your move against Sam" / "4 games waiting for you" when several are pending | Per game (`apns-collapse-id`, FCM `collapse_key` = game id) |
| `remind` | 3 hours before your deadline, if you haven't moved; once per turn (`timer.rem`) | "3 hours left to move against Sam" | Per game |
| `missed` | A turn of yours was skipped | "You missed your move against Sam. Miss another and you lose." | Per game |
| `over` | The match ends (line, two misses, resignation) | "You beat Sam!" / "Sam won" / "Sam missed two turns: you win" | Per game |
| `dchallenge` | A daily challenge arrives / is accepted | as today's challenge push, with "Daily" | Per challenge |

- **Badge:** every push carries `aps.badge` = the player's games on their turn, counted from `daily/{uid}`. Opening the app clears it to the true count.
- **Don't push the player who is already looking:**
  - the phone's presence on `daily/{uid}/{gameId}` (open now) suppresses `turn`;
  - in the foreground, the plugin's `presentationOptions` shows nothing, and the in-app count updates instead.
- **Settings:**
  - **Notifications** in Settings → Challenges' screen gets switches for Your turn, Reminders and Results (`prefs/{uid}/notify`);
  - all are on by default;
  - the server reads them in `pushTo`.
- **Tapping a push** opens that game: `data.game` → `net/daily.js` `openGame(id)`. This replaces the current "open Play a Friend" for daily kinds.
- **Timing:** quiet hours are not needed in the first version, because only the 3-hour reminder is time-driven. A per-user time zone could later move it out of the night.

### 3.2 iOS
- **Already done in code:** the plugin, the token, and the AppDelegate's `didRegister…` methods.
- **Still needed:**
  - **(owner)** upload the APNs key to both Firebase projects (`docs/push-setup.md`);
  - **(rebuild)** the iOS build that carries the plugin. No build with it has gone to TestFlight or the App Store yet. Daily needs nothing more native than that build already has;
  - **badge:** sent by the server in `aps.badge`, so no badge plugin is needed. Clearing on open is a server-sent silent update, or the existing plugin's `removeAllDeliveredNotifications` plus a fresh push. To set the badge directly from the page, `@capawesome/capacitor-badge` would be one more plugin and one more rebuild. Not needed.
  - **routing a tap to a game:** the `notificationActionPerformed` handler already exists (`net/push.js`). Routing on `data.game` is page code, so no rebuild is needed once the plugin build is out.

### 3.3 Web
- **A service worker** at the site root, `/firebase-messaging-sw.js`:
  - the Firebase messaging SDK's background handler;
  - `notificationclick` focuses or opens `/?game=<id>`;
  - it must be **un-hashed** and served `no-cache`, so add it to `firebase.json` headers and `scripts/build-site.js` (copied, not bundled).
- **A VAPID key** (Firebase console → Cloud Messaging → Web Push certificates) for each project, kept in `src/env.js`.
- **CSP:**
  - `worker-src 'self'`;
  - `connect-src` adds `fcmregistrations.googleapis.com` and `firebaseinstallations.googleapis.com`.
- **The permission prompt** comes only from a tap: the first time someone starts a daily game, then an "Enable notifications" row in Settings. Browsers block prompts not tied to a tap.
- **Token:** `getToken` with the VAPID key, sent through the existing `registerPush` with `p: 'web'`.
- **Safari on iPhone and iPad:**
  - web push works only for a site **added to the Home Screen** (iOS 16.4+), which needs a web app manifest (`manifest.webmanifest`, icons from `assets/share/`);
  - for players without the app, a short "Add to Home Screen for notifications" hint;
  - realistically, iPhone players get push through the app.
- **Fallback for web players without push:** none in the first version. Optionally a daily email digest ("3 games waiting") through the existing Resend channel (`opsAlert`'s email path), opt-in only. Not recommended for v1.

---

## 4. Build plan (shippable steps)

Each step ships to staging on its own, behind `features/daily` (admin only, like Find Match today) until step 3 is in. Production stays on "release" as always.

The iOS app bundles its web files, so **any page change reaches app users only with a new iOS build**. "iOS rebuild" below means the step's value needs one. Server-only steps never do.

| Step | What | Ships to | iOS rebuild? |
|---|---|---|---|
| **1. Server: the daily match** | `d1` timer kind; deadline from the turn passing; no `dropCheck`, `startBy` or live layer for daily; the open-lock lapsing on its own (`lockUntil`); `daily/{uid}` index written with every change; `DAILY_MAX`; daily challenge (`kind: 'daily'`, 72 h) creating the match via `makeGame`; delete account resigns daily games; metrics (`LIVE_MS` by timer, `tm: 'd1'`); `LOG_CAP` for daily; emulator tests with a moved clock (24 h turns, a skip, two skips = loss, a real-time attempt lapsing without costing the turn); the reset/backup lists. The server deals daily only to clients ≥ the new `CLIENT_VERSION`, so an older app never meets one. | Server + rules | **No** (nothing visible yet) |
| **2. Web: playing daily games** | Daily/Live chooser on Challenge; the games list on the Play screen and "Your games"; open/switch/catch-up (`seen`); day clock; Next game; Rematch → daily challenge; the counts; tests (`tests/ui/daily.test.mjs`, a flow on the emulators: two phones, a game over several simulated days). Bump `CLIENT_VERSION` and gate daily on it. | Web | **Yes**, for app users to see daily games at all (they can't be challenged to one until then: §1.4 gate) |
| **3. Push for daily, iOS** | Server kinds `turn`, `remind`, `missed`, `over`, `dchallenge`; badge counts; collapse ids; suppression while looking; notification settings; tap → game. Owner: APNs key. | Server + web + app | **Yes**: the build carrying `@capacitor-firebase/messaging` (already in the code). Fold steps 2 and 3 into **one** iOS build. |
| **4. Web push** | Service worker, VAPID keys, CSP, manifest, Settings row, `p: 'web'` tokens. | Web | **No** |
| **5. Daily Play Random** | `QUEUES.daily` (pairing within minutes, by skill, no bot); the search as a row in the list; Play Random's Daily/Live choice. | Server + web | **Yes**, for the app's chooser (server part none). Can ride the next routine build. |
| **6. Later, optional** | 2/3/7-day controls (`d2`…); vacation (pause all daily clocks a few days a year); a per-game chat note; an email digest. | Server + web | Per item; most are page-only → rebuild for the app |

**Smallest useful release:** steps 1–3, with one iOS build. Step 4 can follow on the web whenever.

### Risks and decisions to make
1. **Match length.**
   - A Classic match is roughly 15–30 turns each. At up to 24 h a turn, that can mean **two to four weeks**; chess.com players are used to that.
   - Should a daily match also have a total cap, for example 45 days, ending by squares held?
   - Recommendation: no cap at first; watch the numbers.
2. **Games the server can't verify.**
   - They are held out of daily matches too (§1.4).
   - That removes the timed-tap games (Shell Game, Home Run Heroes, Target Practice, Darts Cricket, Fruit Slice, Rhythm Tap, Road Race, Key Drop, Mole Bonk) from daily play, which keeps the trust question out of long games.
3. **Real-time attempts days apart.**
   - Runners, Snake, Pinball and similar games still need a 20–60 s burst of attention.
   - That works if players open the app to play rather than to glance.
   - Alternative: exclude all `realTime` games from daily deals as a setting (`features/dailyRealTime`). Recommend keeping them in with the setting available.
4. **Thirty games is a lot of push.** The "4 games waiting" grouping and per-game collapse keep it sane. The reminder is the one that matters most.
5. **Abandonment numbers.** Daily matches will show long "playing" spans and more two-miss endings. Report them separately on the admin's Matches page (mode filter `daily`), so the live completion rate isn't distorted.
