// Brick Break: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Brick Break', hint: 'Drag the paddle, keep the ball up. Break all your own bricks first' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.38.0';   // (1.38.0: the target-brick race, a shared wall or one each; was 1.14.0); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const superChaos = false;   // Super Chaos: not dealt (a timed attempt after Start, which the simultaneous rounds' server path keeps to the finger games)
export const realTime = true;   // its move plays back in real time (a run, a recording): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Brick Break', play: 'Drag the paddle to bounce the ball into the wall. {targets} of its bricks carry your mark. Broken bricks stay broken. Miss the ball and your go ends.{boardText}', win: 'Break all {targets} of your own bricks first.' };
// The explainer's words for the wall the square has: one for both, or one each.
export const explainVars = v => ({ boardText: v.boards === 'separate' ? ' You each have your own wall.' : v.theirs === 'break' ? " You share one wall: break the other player's bricks and you help them." : " You share one wall: the other player's bricks don't break for your ball." });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="5.5" height="3" rx=".8" fill="currentColor" fill-opacity=".35"/><rect x="9.5" y="3" width="5.5" height="3" rx=".8" fill="currentColor" fill-opacity=".35"/><rect x="16" y="3" width="5" height="3" rx=".8" fill="currentColor" fill-opacity=".35"/><rect x="6" y="7" width="5.5" height="3" rx=".8" fill="currentColor" fill-opacity=".35"/><rect x="12.5" y="7" width="5.5" height="3" rx=".8" fill="currentColor" fill-opacity=".35"/><circle cx="12" cy="14.5" r="1.6" fill="currentColor"/><path d="M7 20h10"/></svg>';
// Its settings (the admin's Mini-game Settings; core/tune.js): the wall, the ball, the paddle, a go's time, and the
// computer's hand (rules.js brkHand). Tuned by tests/sim/bricks.sim.js (November 2026: a 5x7 wall, the ball at 8 units
// a second gaining 3% a second, a paddle 2.2 units wide, 25 seconds a go: Normal breaks about 8 bricks a go in 15 s,
// Hard about 15; Normal against Normal the winner takes about 5.3 goes and the first mover wins about 57%).
export const TUNE = [
  { k: 'rows', label: 'Wall rows', def: 5, min: 2, max: 8, step: 1, group: 'Board' },
  { k: 'cols', label: 'Wall columns', def: 7, min: 3, max: 10, step: 1, group: 'Board' },
  { k: 'boards', label: 'Walls (shared: one for both, with both players\' bricks; separate: one each, the same layout)', def: 'shared', opts: ['shared', 'separate'], group: 'Board' },
  { k: 'sides', label: 'Shared wall: where each player\'s bricks go (mixed: either half, pair by pair; split: X\'s all on the left half, O\'s on the right, mirrored)', def: 'mixed', opts: ['mixed', 'split'], group: 'Board' },
  { k: 'theirs', label: 'Shared wall: your ball on the other player\'s brick (solid: bounces off; break: breaks it, and it counts for them)', def: 'solid', opts: ['solid', 'break'], group: 'Rules' },
  { k: 'targets', label: 'Target bricks each (as many as fit)', def: 5, min: 1, max: 12, step: 1, group: 'Board' },
  { k: 'depthMin', label: 'Targets: nearest row to the paddle (2 = the second row; never the first)', def: 2, min: 2, max: 8, step: 1, group: 'Board' },
  { k: 'depthMax', label: 'Targets: farthest row from the paddle (up to the wall\'s rows)', def: 5, min: 2, max: 8, step: 1, group: 'Board' },
  { k: 'spread', label: 'Targets: spread (even: shared over the rows; random: anywhere in them; cluster: one clump)', def: 'even', opts: ['even', 'random', 'cluster'], group: 'Board' },
  { k: 'speed', label: 'Ball speed (units/s)', def: 8, min: 3, max: 14, step: 0.5, group: 'Rules' },
  { k: 'speedUp', label: 'Ball speeds up (% per second, to 1.6x)', def: 3, min: 0, max: 10, step: 0.5, group: 'Rules' },
  { k: 'paddle', label: 'Paddle width (units, of 10)', def: 2.2, min: 1, max: 5, step: 0.1, group: 'Rules' },
  { k: 'runSecs', label: 'Attempt time limit (s)', def: 25, min: 10, max: 55, step: 1, group: 'Timing' },
  { k: 'aiReact0', label: "Normal: reaction, fastest (ms)", def: 180, min: 0, max: 800, step: 10, group: 'Computer: Normal' },
  { k: 'aiReact1', label: "Normal: reaction, slowest (ms)", def: 300, min: 0, max: 800, step: 10, group: 'Computer: Normal' },
  { k: 'aiAim', label: "Normal: aim spread (cm)", def: 55, min: 0, max: 300, step: 5, group: 'Computer: Normal' },
  { k: 'aiLapse', label: "Normal: misses a return (%)", def: 13, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReact0Easy', label: "Easy: reaction, fastest (ms)", def: 220, min: 0, max: 800, step: 10, group: 'Computer: Easy' },
  { k: 'aiReact1Easy', label: "Easy: reaction, slowest (ms)", def: 360, min: 0, max: 800, step: 10, group: 'Computer: Easy' },
  { k: 'aiAimEasy', label: "Easy: aim spread (cm)", def: 70, min: 0, max: 300, step: 5, group: 'Computer: Easy' },
  { k: 'aiLapseEasy', label: "Easy: misses a return (%)", def: 17, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiReact0Hard', label: "Hard: reaction, fastest (ms)", def: 150, min: 0, max: 800, step: 10, group: 'Computer: Hard' },
  { k: 'aiReact1Hard', label: "Hard: reaction, slowest (ms)", def: 250, min: 0, max: 800, step: 10, group: 'Computer: Hard' },
  { k: 'aiAimHard', label: "Hard: aim spread (cm)", def: 45, min: 0, max: 300, step: 5, group: 'Computer: Hard' },
  { k: 'aiSteerHard', label: 'Hard: tilts the paddle to send the ball at its own bricks', def: 'on', opts: ['off', 'on'], group: 'Computer: Hard' },
  { k: 'aiLapseHard', label: "Hard: misses a return (%)", def: 10, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/bricks): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Bounce the ball into the wall. Some bricks carry your mark: break all of yours before the other player breaks theirs.';
export const luckSkill = 4;
export const format = 'race';
