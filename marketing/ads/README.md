# Tic Tac Chaos: the Instagram / Facebook ads

Three vertical video ads (1080x1920, 30 fps, H.264 + AAC) and everything needed to rebuild them.
Nothing here is part of the game or its deploys.

## The videos (`videos/`)

| File | Length | Idea | Link to use |
| --- | --- | --- | --- |
| `tic-tac-chaos-ad-rivalry-v5.mp4` | 27.1 s | "Think you're good at tic tac toe? Think again." A match decided by one Pool shot. | `https://tictacchaos.com/?t=rivalry` |
| `tic-tac-chaos-ad-friends-v5.mp4` | 19.2 s | "Send this to the friend who always thinks they'd win." | `https://tictacchaos.com/?play=friend&t=friends` (opens Play a friend; only once commit e49e0f0 is released to production, until then use `/?t=friends`) |
| `tic-tac-chaos-ad-reviews-v7.mp4` | 31.1 s | Friends' real texts about the game, treated like serious movie reviews, then a real App Store review. | `https://tictacchaos.com/?t=reviews` |
| `tic-tac-chaos-ad-reviews-v7-no-adhd.mp4` | 31.1 s | The same with one quote swapped, in case Meta refuses the line that mentions ADHD. | same |

The `?t=` tag is counted on the game's admin page (Growth, Sources: new players and new accounts per tag).

## Music and its credit

Rivalry and Friends use "I Got a Stick Arr Bryan Teoh" by Kevin MacLeod (incompetech.com), CC BY 4.0. The licence
needs this credit wherever the ad runs (put it at the end of the ad's caption):

    Music: "I Got a Stick Arr Bryan Teoh" Kevin MacLeod (incompetech.com), CC BY 4.0

Reviews has a mock trailer score that was synthesised in code (`reviews.py`), and the game's own loop under its end card.

## Rebuilding (`source/`)

Needs Node with Playwright (and its Chromium), Python 3 with numpy and Pillow, and ffmpeg.

    cd marketing/ads/source
    NODE_PATH=$(npm root -g) node art3.js            # backgrounds, captions, end card layers -> art/
    python3 make.py rivalry                          # or friends; add `stills` for a contact sheet, `sound` for the mix alone
    NODE_PATH=$(npm root -g) node reviews_art.js && python3 reviews.py

- `ads3.json`: Rivalry and Friends. Captions, which stretch of which shot plays for how many beats, the music.
- `reviews.json`: the Reviews ad, scene by scene (`reviews-no-adhd.json`: the backup wording).
- `shots/`: the gameplay, filmed from the game itself running in Chromium at 2.5x (960x1600; `snake_big` 1440x2400).
  Each `.json` has the shot's marks (tap, shoot, out, result) and every sound the game played, with its time.
- `film/`: how the shots were filmed. `node film.js <shot> 384 640 2.5 0.15` plays one scripted shot of a Same phone
  match (`shots.js` says what happens in each) on a slowed clock and writes `shots/<shot>.mp4` and `.json`.
  `exp3.js` exports the game's sound effects into `sfx/`.
- `music/`: the recording and its credit. `mus_*.f32`, `button.f32`: the game's own music loop and a last chord.

## What Jared has said about them so far

- Wants more players who play consistently and share with friends. Fine with showing mini-games that are not in the lineup.
- Music: no jumps at cuts, not quiet, no cymbal crash, a steady level. The game's own loop "doesn't capture people".
  Wants real music that is free, not generated music.
- Captions floating above the video were hard to read. They now sit on a cream plate over the top of the video.
- Reviews: liked it. Asked for a triumphant but smooth start, the tic-tac-toe board near the beginning, no mention of
  the number of ratings, and the App Store review after the phone number joke.
- Never show Jared's name or the friends' names. The friends agreed to their texts being used, word for word.
- He was leaning towards running two of the three, not all three.
