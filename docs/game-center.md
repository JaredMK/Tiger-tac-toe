# Game Center achievements: what goes in App Store Connect

Written by `npm run achievements` from `src/ui/achievements.js`. Change them there, never here.

1. In App Store Connect open Tic Tac Chaos and click **Game Center** in the sidebar. In Achievements click **Add Achievement** (the **+** once there is one), once for each row below.
2. Type the reference name and the Achievement ID exactly, then Create. The ID can never be changed.
3. Fill in the points. Hidden: **No**. Achievable more than once: **No**.
4. **Add Localization**, English (U.S.): the title, both descriptions and the picture from `assets/achievements/`. Save.
5. When the 1.47 build is ready: turn on **Game Center** on that version's page, then add all 15 achievements to the same review submission (each one's **Add for Review**). Players see them once Apple approves them.

15 achievements, 770 of Apple's 1,000 points.

| Reference name and title | Achievement ID | Points | Pre-earned description | Earned description | Picture |
|---|---|---|---|---|---|
| First Win | `tictacchaos.first_win` | 10 | Win a match. | You won a match. | `first_win.png` |
| Stranger Danger | `tictacchaos.stranger_danger` | 10 | Start a game with a random opponent. | You started a game with a random opponent. | `stranger_danger.png` |
| On a Roll | `tictacchaos.on_a_roll` | 25 | Win 3 matches in a row. | You won 3 matches in a row. | `on_a_roll.png` |
| Unstoppable | `tictacchaos.unstoppable` | 50 | Win 5 matches in a row. | You won 5 matches in a row. | `unstoppable.png` |
| Untouchable | `tictacchaos.untouchable` | 100 | Win 10 matches in a row. | You won 10 matches in a row. | `untouchable.png` |
| Shutout | `tictacchaos.shutout` | 50 | Win without your opponent getting a square. | You won without your opponent getting a square. | `shutout.png` |
| Comeback | `tictacchaos.comeback` | 50 | Win after your opponent reached match point first. | You won after your opponent reached match point first. | `comeback.png` |
| X Factor | `tictacchaos.x_factor` | 50 | Win 10 matches as X. | You won 10 matches as X. | `x_factor.png` |
| O Yeah | `tictacchaos.o_yeah` | 50 | Win 10 matches as O. | You won 10 matches as O. | `o_yeah.png` |
| Every Which Way | `tictacchaos.every_which_way` | 75 | Win on all 8 lines of the board. | You won on all 8 lines of the board. | `every_which_way.png` |
| Jack of All Games | `tictacchaos.jack_of_all_games` | 75 | Win a square in 25 different mini-games. | You won a square in 25 different mini-games. | `jack_of_all_games.png` |
| Human Touch | `tictacchaos.human_touch` | 50 | Win 10 matches against people. | You won 10 matches against people. | `human_touch.png` |
| Rivals | `tictacchaos.rivals` | 50 | Beat 5 different people. | You beat 5 different people. | `rivals.png` |
| Regular | `tictacchaos.regular` | 50 | Finish 100 matches. | You finished 100 matches. | `regular.png` |
| Chaos Champion | `tictacchaos.chaos_champion` | 75 | Win 50 matches. | You won 50 matches. | `chaos_champion.png` |

Testing: on a build run from Xcode, Game Center uses its sandbox. They show as prerelease until Apple approves them.
The app's part: `ios/App/App/GameCenterPlugin.swift`, `src/net/gamecenter.js`.
