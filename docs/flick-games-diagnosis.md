# Bin Shot, Shuffleboard, Marble Toss: why they are not fun, and what to do (November 2026)

Analysis only: nothing in these three games was changed. "Exact" follows from the rules' arithmetic; "model" is a
Monte Carlo under a stated finger model (no real fingers were measured). The finger models:

- **Beginner**: natural flicks, median 1.6 px/ms (log SD 35%), angle SD 8°.
- **Reasonable**: has found the right speed, speed SD 20%, angle SD 5°.
- **Practised**: speed SD 10%, angle SD 3°.

## The shared cause

All three read the flick through `src/games/shared/flick.js` `flickMove`: power `p = (v − 0.3) / 1.3`, clamped at
1.6 px/ms. That line is steep (the whole scoring band is ±11–13% of one slow speed), an ordinary quick flick
saturates past every target, and nothing on screen shows power before or as the finger moves.

## 1. Bin Shot (asked for as "Paper Toss")

The game is winnable (a perfect input scores 100%; the computer makes 33 / 47 / 65% by level), but as drawn a
person makes about **1–14% of throws**. The bin's size is not the main cause; the control mapping is.

The chain (exact): `p = (v − 0.3) / 1.3` → `d = 30 + 95p` → aim `(50 + sin a · d, cos a · d)` → the fan adds
`wind · y / 80` sideways → ±2 of spread → in if within 8 of the bin at (50, 80); within 11.5 is the rim (40% in).

1. **The speed band is narrow and normal flicks overshoot it (exact).** The bin's middle needs 0.984 px/ms; the
   clean band is 0.876–1.092 (±11%): the finger travelling 70–87 px in its last 80 ms, a 17 px window, with no
   power cue. At 1.2 px/ms the paper is already 7.7 past the bin's edge; at 1.6 or more it lands at 125, beyond
   the back wall the room draws at 114. Natural flicks (median 1.6): 9.5% land in the band, 50% saturate.
2. **The picture and the rules disagree about angle by 2–3× (exact).** The swipe's screen angle is used as the
   floor angle, but the room is drawn in perspective. The bin's edge is ±5.7° in the rules and is drawn ±11.3°
   from the ball at rim height (±18.4° at its base). A swipe at the drawn rim lands 8 units outside the bin, and
   aiming "one fan-push upwind" by the picture over-corrects about 2× (fan 15: the picture says 20.5°, the rules
   need 10.6°). Cup Pong already solves this (`pongFlick`: the swipe is a ray through the camera).
3. **The fan cannot be ignored (exact).** Straight at the bin with perfect speed scores only when |fan| ≤ 8:
   18% of fans clean, about 24% with the rim.
4. The scoring zone is 1.5% of the input rectangle (±45° by 0.3–1.7 px/ms); 3.2% with the rim.
5. Smaller: a slow 14 px drag still counts as a throw (lands at 30) and spends the turn.

| Player today (model) | Make rate |
|---|---|
| Beginner, median 1.6 px/ms | 4% (no basket in 20 throws: 41%) |
| Beginner, median 2.0 px/ms | 1.5% (no basket in 20 throws: 73%) |
| Reasonable, aiming by the picture | 14% (15 throws each to 3 baskets) |
| Reasonable noise, has learnt the true angles | 30% |
| Practised, aiming by the picture | 18% |
| Perfect input | 100% |

| Fix option (model) | Beginner | Reasonable | Practised | Throws each / first mover |
|---|---|---|---|---|
| Today | 4% | 14% | 18% | 15.2 / 52% |
| A. Picture-true aim only | 6% | 36% | 73% | 6.2 / 55% |
| A2. Flatter distance only | 18% | 25% | 25% | 8.9 / 53% |
| C. Settings only (bin 12, rim 5 at 60%, fan 4–14) | 11% | 45% | 71% | 5.2 / 56% |
| B. A + flat distance (0.3–2.3 px/ms → 55–105) | 25% | 64% | 94% | 3.8 / 61% |
| B + near-miss assist of 3 | 33% | 78% | 99% | 3.3 / 67% |
| **Recommended: A + 0.3 px/ms → depth 40, 2.05 → 110** | 16–20% | 48% | 84% | 4.9 / 56% |

**Recommendation**: both control fixes, in the view only: (1) take the swipe as a ray from the drawn ball through
the camera at rim height, so a swipe at the drawn bin goes at the bin; (2) let speed set depth on a flatter line
(0.3 px/ms → 40, 2.05 → 110: the bin at 1.30 px/ms, clean band 1.10–1.50, ±15%). The move stays `{ a, p }`, so
the rules, server, computer and records are untouched; a reasonable person (48%) matches the Normal computer
(47%); the hardest flick lands in front of the back wall. A or A2 alone fixes half; settings alone (C) leaves the
picture wrong and needs a bin a quarter of the room wide; B and the assist are too easy. Also: ignore swipes
slower than the softest throw. Dials if it plays easy: bin 7, or a stronger fan.

## 2. Shuffleboard

1. **Speed to distance is steep and falls off a cliff (exact).** `d = 125p`, zones at 70–100: short under 1.028
   px/ms, zone 1 to 1.132, zone 2 to 1.236, zone 3 (4 points) to 1.340, off the end beyond. The whole scoring band
   is ±13%, each zone ±4–5%; a 1% change of speed moves the puck 1.24 units. Reasonable player (model): scores
   49% of flicks, 26% short, 25% off the end, and which zone it stops in is a lottery (16 / 17 / 15.5%), so the
   result does not feel caused by the flick. Natural flicks at median 1.6: 68% off the end.
2. **No feedback before release.** The puck sits still and does not follow the finger; no power or aim cue; with
   a lane each, your last puck is gone by your next turn, so there is nothing to calibrate against.
3. **The slide does not read as friction (exact).** The easing is right (constant deceleration), but every slide
   takes 950 ms whatever its length: the apparent deceleration varies 13×, a short push crawls, and the puck
   leaves at 19–63% of the finger's speed. A slow push below 0.3 px/ms goes nowhere and still costs the turn.
4. **Misses are not events.** An over-hit puck leaves the picture at about 610 ms and "Off the end" waits until
   950; a gutter puck slides across the gutter and off the side; nothing tips or drops.
5. **The shared lane's knock is not a collision.** The struck puck always goes along the striker's line (mean
   direction error 33°), the striker stops dead even on a graze, the struck puck's slide is always 520 ms.
6. Hidden randomness: 3% of the distance lengthwise; a perfect flick at the middle of the 4 goes off the end 4%.

| Fix option (model, reasonable player) | Scores | Points a flick | Flicks each / first mover | Beginner scores |
|---|---|---|---|---|
| Today | 49% | 1.12 | 7.6 / 54% | 20% |
| **S1. Flatter curve, view only (0.3 → 45, 2.1 → 112)** | 79% | 1.99 | 4.6 / 58% | 52% |
| S1b. Flatter still (0.3 → 55, 2.3 → 110) | 86% | 2.29 | 4.0 / 60.5% | 65% |
| S2. Settings only: zones of 15, values 1/2/3 | 70% | 1.41 | 6.4 / 57% | 26% |
| S6. Proportional (puck leaves at finger speed) | 61% | 1.42 | 6.1 / 55% | 31% |
| S1 plus longer zones | 88–92% | 2.0–2.4 | 3.9–4.7 / 61–66% | 59–61% |

**Recommendation**: (1) S1 in the view (scoring band ±29%, a zone ±8%; rules and server unchanged); (2) feedback:
the puck rides under the finger below the launch line, a tick along the lane's edge shows the current reach, your
last two stops stay as chalk marks; (3) friction: each slide's time 950·√(length / 125), the knock's likewise (a
change to the record's times: a version bump); (4) edges: end a slide at the end line or side line, the puck
tipping off with its thud and words at that moment, about 12 more units drawn past the end; (5) ignore swipes
slower than the softest; (6) later, if the shared lane is kept: a line-of-centres knock, half the spread.

## 3. Marble Toss (asked for as "Marble Flick")

One correction to the report: **this is not a collision bug. There is no collision or capture at all.**

1. **The result is the landing point alone (exact).** `apply` takes the aim ± N(0, 2.5) and scores only if that
   one point is inside a hole. The view then draws a straight roll to that point in a fixed 620 ms, across
   whatever lies between.
2. **The classic layout puts a hole in the way of every 4.** The big 1 at (50, 80) is dead in line with the 4 at
   (50, 40); the 2 at (27, 59) is 6 units off the line to the 4 at (22, 24). The computer always aims at (50,
   40): 99.8% of its marbles are drawn rolling over the 1-hole, and 75.5% then score nothing. A reasonable person
   aiming at a 4: 97% roll over another hole, 16–21% score.
3. Near misses look like hits: 17–25% of flicks stop overlapping a hole's edge and say "Missed".
4. The same flick problem: natural flicks at median 1.6 px/ms score 5%.

**The design (prototyped, not built)**: the stop point is drawn exactly as today; the marble rolls the straight
line to it under constant deceleration and **drops into the first hole whose middle it passes within `capR`% of
the radius while its speed is at or under `capSpeed`** (a share of a full flick's launch speed); faster, it skips
on (each skip recorded for the drawing); deterministic (+ − × ÷ √ only), a roll's time by its length.

| Capture rate (model) | Today | cap 30% | 40% | 50% | 60% |
|---|---|---|---|---|---|
| Computer Normal, big 1 | 54% | 69% | 71% | 72% | 72% |
| Computer Normal, 4 at (50, 40) | 23% | 37% | 40% | 34% | 9% |
| Reasonable person, 4 at (50, 40) | 19% | 32% | 38% | 36% | 17% |
| Reasonable person, 4 at (22, 24) | 12% | 25% | 34% | 31% | 19% |

The threshold has a ceiling on this layout (exact): a well-weighted shot at a 4 passes the hole in its way at
about 52% of launch speed, so at 50% or above the nearer hole starts taking those shots.

Capture more than doubles scoring, so it cannot ship without retuning (model race): today 5.2 turns each, first
mover 55%; threshold 40% alone: 2.3 turns, 67.5%; **threshold 40%, capture radius 85%, 2 marbles a turn, target
22: 4.9 turns, 59%** (reasonable person 5.6 turns, 57%).

**Recommended defaults**: `capSpeed` 40%, `capR` 85%, 2 marbles a turn, target 22, to be confirmed with the real
simulation once the computer's aim is rewritten (its chance tables are the landing-in-a-circle formula and are
wrong under capture). What changes: `rules.js` (the roll, on new squares only; the flash carries the end point,
the capture time and the skips), `view.js` (the marble drawn from the roll: a hop and a tick over a skipped
hole, the drop at its time), `ai.js` (outcome tables with the holes in the way; aim a little past the middle),
`meta.js` (the two settings, a roll time, the new defaults, the explainer), the tests and the versions. The
move's shape `{ a, p }` does not change. The other layouts need their own check ("corners" gave the first mover
70% in the model).

## Order of work suggested

One shared change first: a flatter, per-game flick curve with the speed shown as the finger moves (it fixes most
of all three). Then Bin Shot's picture-true aim, Marble Toss's capture with its retune, and Shuffleboard's
feedback, friction and edges.
