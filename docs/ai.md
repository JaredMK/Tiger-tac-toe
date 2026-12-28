# The computer opponents

How the computer plays Tic Tac Chaos: what it knows, how it chooses a square, how it plays inside one, how the three
levels differ, and how all of it was measured. The code is `src/core/ai.js` (the decision), `src/core/judge.js` (the
trained judgment: Hard's choice of square), `src/core/mc2.js` (the match search), `src/core/aiw.js` (the levels and
settings) and each game's `src/games/<game>/ai.js` (its tactics).

## Fair play

Every decision starts from `publicMini(mini, me)`: what a person looking at the screen could know. The hidden word,
number, ship, treasure, face-down cards and future dice never reach the computer's code. The same holds on the
server, where the bots run the same engine. (Trivia and Patterns are the one designed exception: the computer could
always know the answer, so it answers to a set rate instead.)

## One decision

1. **Each open square's best local move.** The game's `best(pm, me, rng, style, ctx)` returns its move and what it
   expects of it (`q`: the chance it claims the square now; `after`: the position it leaves; `qLose`, `stay`,
   `shared`). `needs(pm, p)` is the turns p still expects to need there.
2. **Each square's worth on the main board** (`squareValue`): a line it completes wins the match (`AI.win`), a line
   of the other side's it stops comes next (`AI.block`), then the lines still open through it for either side, a
   line with one of its own squares on it counting three times an empty one (so forks count twice over).
3. **The plain score** = worth × what the move gains in the race for the square (`moveGain`, from both sides'
   `needs`), discounted for a square the other side leads beyond catching (`catchUp`: a lost cause, unless it would
   give the other side the match and can still be stopped).
4. **The choice of square.** Hard: its trained judgment (below). A level that searches without the judgment
   (Normal): the match search. Otherwise the plain score.
5. A move that wins the match at once is always taken, before anything else, and when the other side is one move
   from the match in a square, only its blocks and its own match wins are candidates at all (`MUST`).

What the tactics said of a square is kept until the square changes (`LOCAL` in `ai.js`: the same public position,
side and standing on the board), so on a phone the 300 ms go to the one or two squares that changed and to the
search, not to working the other seven out again.

## The trained judgment (`judge.js`)

Hard's choice of square, from December 2026. A small network says, for each candidate square, the share of matches
the computer goes on to win if it plays there; the best one is the move. It was fitted to real play, not to a model
of it.

**Why.** Measured in December 2026, on the games live in production with production's saved settings:

- The match search's model is far too sure of itself. Over 68,000 of Hard's decisions, where its playouts said it
  would win nine matches in ten it won 74%; at 9% it won 21.5%, at 31% 40%, at 68% 59%.
- Hard with the search took 51.2% [47.2, 55.1] of 600 matches from Hard choosing by the plain score alone: the
  search added nothing. Hard against the same tactics with its square drawn at random took 89.9% (400 matches), so
  the choice of square matters a great deal; the search was not making it any better.
- A more exact search did not help. Comparing the candidates on the same luck (below) cut the worth lost a decision
  inside the model from 1.4 to 0.4 in a thousand, and the matches against the old Hard came out level: 49.1%
  [46.3, 52.0] over 1,200. The model is the limit, not the number of playouts.

**How it is trained** (`scripts/ai-judge-data.js`, then `scripts/ai-judge-train.py`):

1. The computer plays matches against itself, now and then taking a square off its usual choice so the positions
   vary.
2. At one decision in four, every candidate square is tried for real: the candidate's own move is played (Hard's
   tactics), then the whole match is played out by a quick computer on both sides, several times, on the same seeds
   for each candidate. The record holds what the computer knew at the decision and each candidate's share of those
   playouts won.
3. The network is fitted to those shares, with a second term on the differences between one decision's candidates,
   which is what the choice turns on.
4. A second round: the same again, with the first network choosing the squares of the matches (`--judge=log`), so
   the decisions tried out are the ones Hard really meets. The playouts stay the quick computer's.

The numbers in the game (December 2026) are fitted to 67,444 decisions: 21,000 on the live games, 32,000 on boards
of every game (six of a board's nine squares from all the games, the rest quick live ones), and 14,000 of the second
round, on the live games and nine likely to join them (Stop Watch, Barrel Launch, Blocks, Find the Pair, Cup Pong,
Claw Machine, Split It, Bowling, Tank Duel). About four hours of a four-core machine, all played under production's
saved settings.

The quick computer of the playouts is the real game made fast where that costs little truth: a square's tactics are
asked again only when the square has changed, the plain tactics with no deliberate mistakes, Four in a Row looking
two moves ahead instead of five, Codebreaker guessing as Easy does, Castle Smash throwing at the core without
weighing each throw first. A match of the live games plays out in about 10 ms that way.

**What it is shown**, all of it public: for each of the nine squares who holds it, and for an open one the turns
each side still needs there (the game's own `needs`) and which game it is (six learned numbers a game: how that
game's `needs` really turn into wins); for the candidate, its tactics' reckoning of the move (the chance it claims
the square now or hands it over, the needs it leaves) and the plain score's parts (the square's worth on the board,
the move's gain, its score, `closeTo`, `safeLead`). The squares are read through the board's eight lines (one small
net for every line, either way round, summed and maxed), so a turned or mirrored board is judged the same. About
5,000 numbers (`src/core/judge-data.js`, 16-bit, written by the trainer, never by hand); under a millisecond for nine
candidates; no clock and no rng, so the same position always gets the same answer.

**A game it was not trained on** is judged as the average game. The network has numbers for "a game not met",
fitted by hiding one square's game in ten while it trains, and a game counts as trained once it was met in at
least 300 of the decisions tried out (`trained` in `judge-data.js`). Measured against the old Hard, 600 matches
each:

| Boards | How the judgment treats the unknown games | Share |
|---|---|---|
| The live games plus Hex and Twist Four, neither trained (one on half the boards, both on a fifth) | Leaves a board with one on it to the playouts | 59.6% [55.6, 63.4] |
| The same matches | Judges a board with one of them, as the average game | 69.1% [65.3, 72.7] |
| The same matches | Judges every board | 73.3% [69.6, 76.6] |
| The same matches, the network in the game | Judges every board | 70.3% [66.6, 73.8] |
| Twelve games it was never trained on, and nothing else, the network in the game | Judges every board | 57.2% [53.2, 61.1] |

(The first three rows are an earlier network, trained on the same 140 games, with the new side's built-in Hard
mistake rates off, worth a point or two; the last two are as the game is.)

So it judges every board (`UNMET` in `judge.js`), and a new game or two in the lineup does not set Hard back:
with Hex and Twist Four in the pool it does as well as on the live games alone (the results below). This only works once it has met many games: an
early network trained on the 17 live games alone took 40.4% [37.1, 43.9] on boards of 40 games it had never met.
Seven games are too slow to play out by the thousand and are never trained: Pool, Mini Golf, Hex, Word Tiles,
Twist Four, Long Shot and Road Hop.

**Training it again** (worth doing when new games have joined the lineup, or a game was changed so much that its
`needs` mean something else). Hours of computer time, never run by a deploy:

```
node scripts/ai-judge-data.js j1.bin 2000 --pool=lineup --set=prod.json           # the live games (LINEUP in the script: keep it current)
node scripts/ai-judge-data.js j2.bin 3000 --pool=all --mix=6 --set=prod.json      # every game
python3 scripts/ai-judge-train.py j1.bin j2.bin --out=first.js --json=first.json  # needs PyTorch (a CPU is enough)
AI_JUDGE=first.json node scripts/ai-judge-data.js j3.bin 1200 --pool=<the live games and the likely next ones> --set=prod.json --judge=log
python3 scripts/ai-judge-train.py j1.bin j2.bin j3.bin --out=src/core/judge-data.js
node --test tests/core/judge.test.js
node scripts/ai-versus.js ref && node scripts/ai-versus.js match 1200 new:hard ref:hard --games=<the live games> --set=prod.json
```

`prod.json` is production's saved settings, so the practice matches are the game as it is really played: `{ tune,
cards: { pig, bulls, wheels, plinko }, ai }` from the public nodes `config/tune`, `config/pig`, `config/bulls`,
`config/wheels`, `config/plinko` and `config/ai`. The trainer takes any number of data files, old ones too (the
records carry the games by name), and prints, for decisions it was not fitted to, how much more often its pick won
its playouts than the plain score's pick did. That figure is noisy (a quarter of a point either way on 8,000
decisions): whether one network is better than another is settled by matches, 1,200 or more. `docs/ai-ref.txt` names
the engine the matches are played against; move it on once a new network is in. The practice data of December
2026 is kept outside the repository (the project's shared files, `ai-judge/`: 6 MB packed), so new practice
matches can be added to it rather than started over; it was made with the 13 built-in Hard mistake rates off, which
the game has on.

**The switch.** A level's fifth setting (`hardJudge` 1, `normalJudge` 0, `easyJudge` 0; `config/ai`, the admin's
Computer difficulty card). Off, Hard chooses by the match search as it did before.

**What did not work** (each on the 17 quick live games, against the old Hard, 1,200 matches unless said):

- A network fitted to who won each practice match (one result for every decision in it) lost: 45.8% [43.0, 48.7].
  One match's result says too little about one decision; trying every candidate for real is what made the
  difference.
- Fitting it as well to the quick computer's own choices inside the playouts, each with how its playout ended
  (520,000 of them; the data tool's `--inner`, the trainer's `--wi`): 70.4% where the same decisions without them
  gave 73.1%, the same matches. The tools still take the options; they are off.
- The plain score choosing among candidates the judgment rates within half a point of its best: 70.5%; within two
  points: 66.3%; the judgment alone, the same matches: 71.5%. Its small preferences are worth having.
- Always finishing a square it is about to win (the search's `closeTo` rule). Where that rule would overrule the
  judgment (one decision in nine), both candidates were tried for real, 60 playouts each over 687 decisions: the
  judgment's choice won 2.5 points more often.

**What it still gets wrong.** Its values are flatter than the truth: it is better at which candidate than at how
much. In one hand-made position (Risky Rolls at 45 to 20 in a square that would give it two in a row) finishing the
square at once wins 87% of real playouts and the next best move 73%; it rates every candidate between 62% and 67%
and plays another square. Such positions are the exception (the last item above), but more decisions tried out, or
a second round whose playouts the judgment itself plays (`--judge`, three times slower), is where more strength
would come from: 7,200 decisions gave 62.8% (500 matches), 21,000 65.5%, 53,000 72.5% and 67,000 73.1% (all four
with the new side's Takeover playing without its mistake rate, worth about a point and a half: the last is the
71.5% of the results below).

## The match search (`mc2.js`)

A Monte Carlo search over the rest of the match, in a web worker on the page (`ui/think.js`, `ui/ai.worker.js`) and
inside the same budget on the server. It chooses the square for a level with Search and without the trained
judgment: Normal, and Hard with its judgment switched off.

- **The model.** Every open square is a race in turns still needed, each side's from the game's `needs`. A playout
  plays the match out turn by turn: each side picks its square the way the plain computer would (worth × gain, now
  and then any square by its worth: `explore`), its turn there makes a turn's progress with chance `prog`, a square
  is claimed once its side needs nothing more, a dead square resets (`fresh`), until the board decides the match.
- **The candidate's own move** is played as the game's tactics judge it: claimed with chance `q`, lost with
  `qLose`, else the position `after`.
- **Sharing the playouts.** Every candidate square plays round after round; one that is clearly behind the leader
  (its paired difference more than `drop` standard errors under zero) is let go and its rounds go to the squares
  still in doubt; at each quarter of the budget the worse half goes too. Measured against a 6,000-round oracle,
  letting go decides as well as an even share in about half the time, and four times the playouts cut the worth
  lost per decision to about a third.
- **The same luck** (December 2026). A round draws one seed and every candidate still in the running plays the
  round out with it: whether a side's third try in a square comes off, and when a side strays from its best square,
  are the same for each (a draw is a hash of the seed and of what it is for, not the next number of a stream, so two
  playouts that part ways still share their luck). The difference between two candidates then has about two fifths
  of the spread it has with luck of their own (0.114 against 0.289 over 300 decisions), and the worth lost a
  decision inside the model fell from 1.4 to 0.4 in a thousand (20,000 rounds a candidate as the truth, 1,000
  decisions). In whole matches it made no difference (above): the model is the limit.
- **The choice.** The candidate that wins the match most often; among those the playouts cannot tell apart, the one
  the plain score rates highest.
- **Tempo** (`safeLead`, `closeTo` in `ai.js`): a square it leads by more than `margin` turns can wait while it
  plays elsewhere (banking the lead), and it comes back once the lead is down to the margin, or sooner when the
  other side could catch up in one lucky move, threatens the match elsewhere, or the square blocks or completes a
  line; a square it is about to win that matters on the board is finished first, but never ahead of a block of the
  other side's match.

### What was tried and dropped

A second model was built and measured: each game's squares played alone by the Hard computer against itself
(`scripts/ai-calibrate.js`), a race model fitted per game (how much luck decides its squares, the first mover's
share, the draws), and playouts that drew every square's real length from it. It lost to the model above
(45.0% [40.2, 49.9] over 400 matches, main board alone), with or without the tempo rules and at every spread tried,
so it is not in the engine. The calibration tool stays as a measuring tool: it shows, per game, how well `needs`
predicts who takes a square.

## Inside the squares

Hard plays each game's strongest form; the plain levels play its simpler one. What is proven exact and what is a
heuristic:

Square duels are single squares, the new Hard against the old Hard, fixed work (interval 95%); 50% means no
change is possible or none was found.

| Game | Hard's play | Status | Square duel vs old Hard |
|---|---|---|---|
| Risky Rolls | The exact race table (bank or roll, by both scores and the pot), built from the turn's first call | Exact (checked by value iteration to 4e-8) | 50% (already exact) |
| Risky Spins | The exact race table for the square's own two wheels (which wheel, when to bank) | Exact (8e-8) | 50% (already exact) |
| 21 | Hit or stand by the exact odds of the hand against the dealer's card, a tie weighed as a fresh hand | Optimal to 2e-6 of a hand | 50% |
| Little Wheel | A group or 8 numbers; green 0 by value iteration over both scores | Exact | 50% |
| Ride the Bus | The likeliest guess from the cards seen | Optimal for expected turns (checked over all 56,186 hands) | 50% |
| Peg Drop | Three drops ahead on the real peg, then a random-peg race table | Heuristic, 0.01% of a square per drop from the exact table (`tests/sim/plinko-table.js`) | 51.0% [48.9, 53.2] |
| Scratch & Match | A solved table: the panel with the fewest expected scratches over every card still possible, (`scratch/table.js`) | Exact for the default layout | 51.8% [49.6, 54.0] |
| Bingo | The exact race for 3x3 cards once the square's table is built, rollouts until then | Exact where built | 51.0% [47.9, 54.1] |
| Apple Pick, Krabs, Coin Flip, War, Snakes and Ladders, Candy Race, Bump | One legal move | No decision | 50% |
| Higher/Lower | The full race table over the range, both sides' guesses left and the fifth-miss rule | Exact | 50% (already exact) |
| Sea Battle | The solved race on the 4x4 sea (ships of 2 to 4); equal shots drawn at random on the search's checkerboard | Exact on 4x4 | 51.0% [48.8, 53.2] |
| Treasure Hunt | 6x6 positions solved to the end; opens one in from a corner | Exact on 6x6 after the opening | 48.9% [46.8, 51.1] / 53.4% [51.2, 55.6] (two seeds) |
| Codebreaker | Every code and a wait weighed at every position; sets of 12 or fewer solved | Near-optimal | 51.1% [48.9, 53.3] |
| Five Letters | Depth-limited race search over the word list | Heuristic, unchanged | 50% |
| Hangman | A solved first letter per length; word sets of 10 or fewer solved; a fitted value beyond | Heuristic above 10 words | 53.9% [51.8, 56.1] (level against a long clock) |
| Find the Pair | The exact odds of every way to turn cards, and of waiting (re-turning two seen cards) when showing a new card would help the other side more | Exact table, heuristic threshold | 75.0% [73.0, 76.8] |
| Sniff | All 8 steps weighed; a sideways or backward step when stepping nearer would set the other side up | Heuristic | 60.6% [58.4, 62.7] |
| Trivia, Patterns | Answers to a set rate by design | No race decision | 50% |
| Tic-Tac-Toe | The solved game; among equal moves the one an opponent is likeliest to go wrong against | Exact in turn | 50% (all draws) |
| Four in a Row | A threat-aware search (win in 1, loss in 2, forced replies, parity) with a 323-position book | Heuristic | 75.2% [71.6, 78.5] from random openings; about level on a long clock |
| Hex | 5x5 solved, no swap rule (the book written under it keeps only its non-swap answers): a 190-position book into an exact search | Exact where winning | 57.4% [53.0, 61.7] from random openings |
| Takeover | 5x5 solved (a 51-position book, then exact) | Exact in turn | 55.6% [52.5, 58.7] from random openings |
| Flood | Every position solved over color regions, including the pass where grabbing first loses | Exact in turn | 61.0% [57.9, 64.0] |
| Seating | Reworked November 2026 (customers score the player they sit across from): Hard weighs two plies exactly, the customer's seat and the next color at their odds, then the other side's best reply | Not solved | Level with Normal (49.7% in 3,000 squares, sides swapped); Normal beats Easy 65% |
| Roads | Every edge two moves deep, the best three a third; the last 6 edges solved | Heuristic above 6 edges | 56.1% [53.0, 59.1] |
| Dominoes | A determinised search over the unseen tiles, the other hand constrained by what its draws and passes imply; never reads the other hand | Heuristic | 53.8% [52.2, 55.3] |
| Districts | Exact from 10 empty spots; the first mover takes about 95% of decided squares | Exact late | 50.8% [47.7, 53.9] |
| Shelves | Solved exactly, the solution kept for the process | Exact | 50% (already exact) |
| Echo, Headcount, Flash, Snapshot | Plays to a set rate by design | No decision to improve | 50% |

Two behaviours are new and visible, both legal moves that make no progress on purpose: in **Find the Pair** Hard
re-turns two cards it has already seen rather than show a new one that would more likely hand the other side a
pair, and in **Sniff** it may step sideways or away rather than nearer. They are where the largest gains come
from, they make those squares longer, and they have dials (`memory/ai.js` `MH.margin`/`MH.wait`, `sniff/ai.js`
`SH.margin`/`SH.wait`; Flood's pass: `FLOOD_PASS`). In a match the computer plays another square instead whenever
one is worth playing.

## The three levels

One engine; a level is five settings (`aiw.js` `levelCfg`, the admin's Computer difficulty card, `config/ai`):

| Setting | What it does |
|---|---|
| Search | Playouts of the match for each open square when it chooses where to play. 0: the plain score decides. |
| Sharpness | How often a square is played with its strongest tactics rather than the plain ones. |
| Mistakes | How often it makes a careless move: any legal move, anywhere open. |
| Risk appetite | Points added to what it banks at in the push-your-luck games. |
| Trained judgment | 1: it chooses its square by the trained judgment. 0: by the search. |

| Level | Search | Sharpness | Mistakes | Risk | Judgment | What it is |
|---|---|---|---|---|---|---|
| Hard | 1200 | 100% | 0% | 0 | on | The trained judgment for its square, always the strongest tactics. |
| Normal | 300 | 0% | 0% | 0 | off | A lighter search and each game's own Normal tactics. |
| Easy | 0 | 0% | 30% | 0 | off | No search, the plain (Easy) tactics, a careless move three times in ten. |

Normal's Sharpness was 85% at first (set by tournament, which made it about the old Hard's strength: 70% gave 45.8%
[40.3, 51.5] against it on 34 games, 40% gave 35.8% [30.6, 41.4]) and is 0 since November 2026, the owner's choice,
so that each game's own tuned Normal is what a player meets. Easy keeps the old Easy's mistake rate. Normal can be given the
judgment too (`normalJudge` 1); it is left off so that Normal stays the level it has been. Switched on, it would be
a much harder Normal: 71.2% [68.3, 73.9] of 1,000 matches against today's Normal on the 19 live games, with Hard
still ahead of it (67.3% [63.5, 71.0] of 600), about the gap the two levels had before the judgment. Most people
play Normal, so that is the owner's decision, not a tuning step.

Move timing is the page's, not the engine's: the computer "thinks" 0.7 s, its square glows 0.6 s, then its move
plays as a replay at a person's pace (`ui/app.js` `CPU_BASE`; faster only in the player's own Speed setting), at
every level. The search runs inside that pause.

The search's own settings (shared by every level that searches): `attack`, `defend` (the lines' weights), `explore`,
`prog`, `fresh` (the playout model), `drop` (when the search lets a square go), `margin` (tempo play) and `budget`
(the ms a decision may take where there is a clock). `npm run tune-ai` tunes the first five by self-play; it never
touches the levels' settings.

## Each game's own levels (the AI levels pass)

Inside a square a game's tactics read `ctx.level` ('easy' | 'normal' | 'hard': which tactics) and `ctx.diff` (the
match's difficulty; the same as `ctx.level` in the simulations; on the board Normal plays a square with the 'hard'
tactics as often as its Sharpness says, 85% by default, so `ctx.level` can be 'hard' while `ctx.diff` is 'normal').
Every game also carries, per difficulty, two settings of its own, added to its settings by `core/tune.js` `levelTune`
(from `games/index.js` at registration) and shown on its admin page under **Computer: Easy**, **Computer: Normal**
and **Computer: Hard** (`TUNE_GROUPS`; **Computer** stays for what the levels share):

| Key | Label | What it does |
|---|---|---|
| `aiMissEasy`, `aiMissNormal`, `aiMissHard` | Mistakes: chance a move is a deliberately weaker one (%) | `core/ai.js` `aiSlip`, from `localBest`: with that chance (by `ctx.diff`) the move is replaced by the game's `ai.js` `worse(pm, side, rng, ctx)` (ctx.best: the move it would have played; return null to keep it), else a random legal move (`randomLegalMove` on the public view, played only if the rules take it on a copy of that view). Rolled only when above 0, so a game at 0 plays and draws from its rng exactly as before. |
| `aiThinkEasy`, `aiThinkNormal`, `aiThinkHard` | Thinking time: extra pause before its move (ms, for feel only) | `ui/turns.js` `cpuThinkMs`: added to the page's pause in the square before each of the computer's moves there (`dur`, so Speed shortens it). Never on the server. |

All default to 0: nothing changes in play until a game is tuned. The mistake settings exist only where a weaker
move can be made (`games/index.js` `slipMode`: 'own' with a `worse`, 'random' with a `randomMove` and not
`realTime`, else none: a run, attempt or timed round expresses a slip through its own level settings, its timing or
aim errors). A game sets other defaults or leaves some out in its meta.js: `export const AI_LEVELS = { miss: { easy:
20 }, think: { hard: 400 } }` (`miss: false`: no mistake settings; `AI_LEVELS = false`: none). A key the game's own
TUNE already has is the game's (Rhythm Tap's own `aiMissEasy`, notes missed, stays its own: it is never read as a
move mistake while the game has no `worse`). A game's own per-level settings go in the same groups (Key Drop's
`aiMsEasy`/`aiMs`/`aiMsHard`: keys kept, so a square dealt before reads its own values).

Measuring: `node tests/sim/levels.js <type,...|all> [N] [--budget ms] [--tune '{...}']` plays N squares a pairing
(Hard v Normal, Normal v Easy; the first mover alternating; through `localBest`, so the mistakes apply) over worker
threads and prints the higher level's share of the decided squares, the draws and the time; `pairing(type, hi, lo, N,
tune)` from code. Targets: Hard beats Normal 65-75%, Normal beats Easy 65-75%; a game of pure luck is exempt and says so.

## How it was measured

- **The reference.** The engine at the commit in `docs/ai-ref.txt` ("the old Hard"), exported by
  `node scripts/ai-versus.js ref` into `.ai-ref/`. Both sides decide on the same match; the rules are the
  checkout's. (December 2026: the file names the engine as it stood just before the trained judgment, 4ffa9b4,
  the old Hard of December's results; November's results below were against an earlier one.)
- **The games.** The 39 luck and brain games (no skill games, none that is Super Chaos only).
- **Square duels**: `node scripts/ai-versus.js duel <types|all> <n>`: one square of a game, sides and the first move
  swapped: the local play alone.
- **Matches**: `node scripts/ai-versus.js match <n> <A> <B>` with A and B from `new:hard`, `new:normal`,
  `new:easy`, `ref:hard`, `ref:normal`, `ref:easy`, `random` (any legal move anywhere), `simple` (the square worth
  most on the board, any legal move there). Shares count a drawn match as half; intervals are 95% (Wilson).
- `--budget=300` plays with a clock, as on a phone; without it every search does a fixed amount of work.
- `--set=prod.json` plays both engines under saved settings (production's `config/tune`, the games' cards and
  `config/ai`), `--games=a,b,c` on those games alone, and a side can carry settings of its own
  (`new:hard@hardJudge=0`: this checkout's Hard with the trained judgment off).

## Results (December 2026: the trained judgment)

Production's saved settings on both sides (`--set`), fixed work, sides swapped every other match, a drawn match
counted half. The old Hard is the engine at 4ffa9b4: the same tactics in every square, its square by the match
search.

| A | B | Games | Matches | A's share | 95% interval |
|---|---|---|---|---|---|
| **new Hard** | **old Hard** | the 19 live games | 1000 | **70.3%** | [67.4, 73.1] |
| new Hard | old Hard | 17 of them (without Four in a Row and Castle Smash, the slow two) | 1200 | 71.5% | [68.8, 73.9] |
| new Hard | old Hard | the 19, on a phone's clock (300 ms a decision, both) | 200 | 70.8% | [64.1, 76.6] |
| new Hard | new Normal | the 19 live games | 500 | 81.7% | [78.1, 84.8] |
| new Hard, the judgment off | new Normal | the 19 live games | 500 | 69.5% | [65.3, 73.4] |
| new Normal | old Normal | the 17 | 800 | 49.1% | [45.6, 52.5] |
| Normal with the judgment on (`normalJudge` 1) | new Normal | the 19 live games | 1000 | 71.2% | [68.3, 73.9] |
| new Hard | Normal with the judgment on | the 19 live games | 600 | 67.3% | [63.5, 71.0] |

The live games then: Apple Pick, Bingo, Sea Battle, Bullseye, Four in a Row, Candy Race, Castle Smash, Coin Flip,
Gem Swap, Hangman, Higher/Lower, Treasure Hunt, Risky Rolls, Peg Drop, Snakes and Ladders, Shape Split, Takeover,
Five Letters, and Paint Mix (coming). Won 661, drawn 85, lost 254 in the first row. Normal is as it was: its search
was rewritten (the same luck for every candidate) and plays no better or worse. The two rows with the judgment
on for Normal are what the switch would do, measured so the answer is there when asked; it is off. Games it was not trained on: the
table under "The trained judgment".

Inside the squares nothing changed. One attempt was dropped: Gem Swap's Hard weighing the gems that might drop in
(a Monte Carlo look past the board it can see) took 50.7% and 51.2% of 600 squares from the Hard without it. And
every game's own mistake rates stay as they are, Hard's too (the owner's choice, December 2026).

## Results (November 2026)

All on the 39 games, fixed work, sides swapped every other match; a drawn match counts half.

| A | B | Matches | A's share | 95% interval |
|---|---|---|---|---|
| **new Hard** | **old Hard** | 2000 | **56.7%** | [54.5, 58.8] |
| new Normal | old Hard | 600 | 48.3% | [44.4, 52.3] |
| new Hard | new Normal | 400 | 55.8% | [50.9, 60.5] |
| new Normal | new Easy | 400 | 79.8% | [75.5, 83.4] |
| new Hard | new Easy | 300 | 81.2% | [76.4, 85.2] |
| new Normal | old Normal | 300 | 60.7% | [55.0, 66.0] |
| new Easy | old Easy | 300 | 49.7% | [44.0, 55.3] |
| new Easy | old Normal | 300 | 22.8% | [18.4, 27.9] |
| new Normal | simple bot | 300 | 94.5% | [91.3, 96.6] |
| new Easy | simple bot | 300 | 80.3% | [75.5, 84.4] |
| new Easy | random bot | 300 | 95.7% | [92.7, 97.5] |

On a phone's clock (every decision held to 300 ms, both engines): new Hard against old Hard, 200 matches, 56.8%
[49.8, 63.4] (won 104, drawn 19, lost 77; 74 ms a decision on average, 337 ms at most). The same size of lead as with
fixed work, on a wider interval: 200 matches alone do not put the lower bound above 50%, and the machine was shared
with another test for part of the run.

For scale: the old Normal took 45.2% [39.6, 50.8] from the old Hard (300 matches, 34 games), so the old ladder's top
two levels were about five points apart; the new Hard is as far above the old Hard as the old Hard was above the old
Normal, and the new Normal sits where the old Hard was.

### What mattered

1. **Per-game play.** With the old per-game play, the new search alone took 52.8% [47.9, 57.6] from the old Hard
   (400 matches): level, perhaps a little ahead. The rest of the gain is inside the squares, and it is concentrated:
   Find the Pair (75% of squares), Flood (61%), Sniff (61%), Four in a
   Row, Hex and Takeover from random openings (75%, 57%, 56%), Roads (56%), Hangman and Dominoes (54%). Sharpness
   shows the same thing from the other side: taking the strong tactics away in three squares of ten costs about ten
   points.
2. **The luck games had no room.** Risky Rolls, Risky Spins, 21, Little Wheel, Ride the Bus and Higher/Lower were
   already exact or within a hair of it; each was checked against an independent exact computation.
3. **The search.** Letting go of candidates that are clearly behind, and four times the playouts for the time,
   cut the worth lost per decision to about a third inside the model; at match level that is within the noise of
   400 matches. The must-block rule and the tie rule (the plain score among candidates the playouts cannot
   separate) keep the search from talking itself out of a block.
4. **What did not work.** The drawn-length model fitted per game (above); pairing the candidates' playouts on the
   same random draws (no gain then: the playouts part ways within a move or two and their streams with them. The
   December 2026 search shares luck by what a draw is for, which does survive that: see "The same luck").

### Easy, against a new player

Easy is not random: it takes 96% from a bot that plays any legal move anywhere and 80% from one that picks the best
square on the board but plays any legal move in it, and it loses about three matches in four to the old Normal. No
people were measured; "beatable by a new player most of the time" rests on those bots and should be checked in
playtests (the Mistakes and Sharpness settings move it either way without a deploy).
