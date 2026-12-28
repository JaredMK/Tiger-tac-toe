# Prompt for ChatGPT: audit and improve the Tic Tac Chaos ads

Copy everything below the line into ChatGPT.

---

You are taking over three video ads for Tic Tac Chaos, a free game at https://tictacchaos.com (tic-tac-toe where
every square is a mini-game; it runs in the browser with no download, and there is an iPhone app). The ads will run
on Meta: Instagram Reels and Stories, and Facebook Reels. Your job is to audit them, then make the best versions you
can. The only goal is views and visits to tictacchaos.com at the lowest cost per new player.

## Where everything is

Repository `JaredMK/Tiger-tac-toe`, branch `claude/project-thread-r1sx4j`, folder `marketing/ads/`.
Read `marketing/ads/README.md` first: it lists the three ads, the link each one uses, the music credit, how to rebuild
them, and what the owner (Jared) has said about them so far. The game's own rules for anyone working in the
repository are in `CLAUDE.md` at the root (long: search it, don't read it all).

## Hard rules

- Work only on a new branch of your own, made from `claude/project-thread-r1sx4j`. Never push to `main` or `staging`,
  never deploy, never release.
- Do not post anything anywhere and do not create, buy or change any ad. Jared uploads the ads himself.
- Do not upload the videos, the repository or anything about Jared to an outside service.
- Never show or say Jared's name, any real player's username or email, or the name of any friend who is quoted.
  The friends' texts and the App Store review must stay word for word. Do not invent reviews, ratings or numbers.
  Check any claim before you keep it (the ad says 5.0 stars on the App Store; app id 6841026107).
- Keep older files. Save new videos under new version numbers.

## Step 1: audit

Watch all three videos with the sound on, and again muted. The person who made them could not hear or watch them:
they were checked on still frames and loudness measurements only, and the music was chosen from its description.
So judge the sound and the motion yourself, and say plainly if you cannot hear or watch them either.

For each ad, write what works and what does not, with timestamps:

- The first 1.5 seconds. Would it stop a thumb? Is it clear what this is with the sound off?
- Can every caption be read on a phone, in the time it is on screen? Is anything important under Instagram's own
  buttons and text (keep the top 14%, the bottom 35% and 6% at each side clear of anything that must be read)?
- Pacing, cuts, music fit, sound levels (aim for about -14 LUFS, peaks under -1 dB), and the ending.
- Is it obvious what to do next and where to go? Is tictacchaos.com on screen long enough to read?
- Does anything look fake, generated or templated? See step 3.

Then rank the three and say which two or three you would run, and why. Jared was leaning towards two.

## Step 2: get real footage

The gameplay in the current cuts was filmed by a script driving the game in headless Chromium
(`marketing/ads/source/film/`). It is sharp, but the play is scripted and the touches are a drawn white dot.

Where footage is missing, or would look better played by a person, open the game itself and screen-record it:

- Open https://tictacchaos.com (or the iPhone app, or the iOS Simulator if you have Xcode) at a phone's size and
  record the screen while the game is really played. Staging (https://staging.tictacchaos.com) has every mini-game
  switched on; production has 18. Jared is fine with ads showing mini-games that are not in production yet.
- Use Play a friend, Same phone, with two made-up player names, or Play Computer. Never record a real account's
  name, the admin pages or the STAGING badge.
- Record at the highest resolution you can (at least 1080 pixels wide after cropping), 60 frames a second if possible.
- Worth capturing: the board with a square being tapped and opening into a mini-game, a square being won and stamped,
  three in a row and the win screen, the invite and Play a friend screens for the Friends ad, and several mini-games
  that read instantly with no explanation (Pool, Bowling, Mini Golf, Snake, Bullseye, Peg Drop, Claw Machine,
  Four in a Row, Sea Battle).
- If you cannot record a screen, say so and use the filming script instead, and make its touches and timing look
  like a person playing.

## Step 3: nothing may look or read as AI-made

- Strip all metadata from every final file and confirm there are no Content Credentials (C2PA) in it. Instagram
  shows a "Made with AI" label when it finds them. Check with `exiftool` and `c2patool`, and rebuild or re-encode
  if you find any.
- No generated music, voices or pictures. The Reviews ad's trailer score was synthesised in code: replace it with a
  real recording. Use only music whose licence clearly allows paid ads, keep the licence and the credit line it
  needs, and tell Jared exactly what to paste into the caption. The current track for the other two is
  Kevin MacLeod's "I Got a Stick" (CC BY 4.0); keep it or pick better.
- Every picture must come from the real game or be plain type and shapes in the game's own look
  (its fonts and colors are in `src/ui/fonts.css`, `styles.css`, `comic.css`).
- Words must sound like a person wrote them: plain, everyday, American spelling, no dashes used as punctuation,
  no marketing filler.
- No file name, caption, credit or metadata may mention an AI tool.

## Step 4: make them better

Change anything that helps, including the order, the captions, the length and the music. Keep each ad's idea unless
you have a clearly stronger one. Things known to matter:

- Show the tic-tac-toe board early, then the surprise that a square is a whole mini-game.
- Captions big enough to read at arm's length, on the video itself, never fighting the gameplay for attention.
- Most people watch muted, so the ad must work with no sound; with sound on, the music must not jump, dip or drown
  the game's own sound effects.
- 15 to 25 seconds is best; never over 30. End on a clear card: the name, "Play free", tictacchaos.com,
  "No download needed", held for at least 2.5 seconds.
- 1080x1920, H.264 and AAC, 30 frames a second.
- For each ad you keep, make a second version that differs only in its first 2 seconds, so the openings can be tested.

## What to hand back

1. `marketing/ads/AUDIT.md`: the audit and ranking from step 1.
2. The new videos in `marketing/ads/videos/`, and whatever is needed to rebuild them in `marketing/ads/source/`.
3. `marketing/ads/AD-COPY.md`: for each video, the caption (125 characters or fewer before the credit line),
   a headline (40 or fewer), the button ("Learn more"; "Play game" is for app ads only), the link with its `?t=` tag
   from the README, and the music credit line.
4. A short note: what you changed and why, what you checked and how, and anything you could not check.
   If you could not hear or watch the videos, say so in the first line.

Commit to your branch and tell Jared its name. Ask him before doing anything this prompt does not cover.
