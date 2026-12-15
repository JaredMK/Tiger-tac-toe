// Fish Frenzy: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Fish Frenzy', hint: 'Steer your fish. Eat the smaller fish to grow, keep away from the bigger ones' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed round after Go: Classic only)
export const realTime = true;   // its move plays back in real time (a round): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Fish Frenzy', play: 'A turn is one round of up to {secs} seconds. Steer your fish with the joystick under the sea: push further to swim faster. You can also drag on the sea. Touch a smaller fish (green) to eat it: you score and grow, so bigger fish become food. Touch a fish your size or bigger (purple) and your round is over. {keepText}', win: '{winText}{evenText}' };
export const explainVars = v => ({
  keepText: v.win === 'size' ? `Your fish keeps its size between rounds, but getting eaten shrinks it by ${v.shrink}%.` : 'Your points stay.',
  winText: v.win === 'size' ? `First to grow to size ${v.sizeTarget}.` : `First to ${v.target} points.`,
  evenText: v.even === 'on' ? ' If the first player gets there with a round more played, the other player has one round to answer: a higher total takes it, level is a draw.' : '',
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.500c2.500-3.500 8.500-4 12 0l4-2.500v7l-4-2.500c-3.500 4-9.500 3.500-12 0 .6-.3.6-1.700 0-2z" fill="currentColor" fill-opacity=".3"/><circle cx="6.800" cy="9" r=".8" fill="currentColor"/><path d="M13 18.500c1-1.500 3.500-1.700 5 0l2-1.200v3.400l-2-1.200c-1.500 1.700-4 1.500-5 0z" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Rules: how the square is won (points over the rounds, or the
// size the fish has grown to), the two targets, what being eaten costs a fish that keeps its size, equal turns, how
// much a point grows the fish. Board: the other fish (how many a second, how fast, how many are small and how many
// big) and the player's own speed. Timing: a round's length. Computer: its hand by level (rules.js frenzyAi): how
// often it looks again, how far off it aims, and how often it notices a bigger fish. Defaults by tests/sim/frenzy.sim.js.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'win', label: 'Win by: points over the rounds, or the size your fish has grown to (kept between rounds)', def: 'points', opts: ['points', 'size'], group: 'Rules' },
  { k: 'target', label: 'Points to win (win by points; a fish is worth 1, 2, 3, 5 or 8 by its size)', def: 120, min: 5, max: 300, step: 1, group: 'Rules' },
  { k: 'sizeTarget', label: 'Size to win (win by size; every point eaten is one size; at the target your fish is just under the biggest)', def: 80, min: 5, max: 200, step: 1, group: 'Rules' },
  { k: 'shrink', label: 'Eaten: your fish loses this much of its size (%; win by size)', def: 50, min: 0, max: 100, step: 5, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one round to answer; level: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'grow', label: 'Growth a point (win by points; hundredths of a unit: the smallest fish is 2.3, the biggest 9, yours starts at 3.9, so the two smallest are food from the start)', def: 14, min: 0, max: 100, step: 1, group: 'Rules' },
  { k: 'rate', label: 'Fish a second', def: 3, min: 0.5, max: 6, step: 0.1, group: 'Board' },
  { k: 'fish', label: 'Fish speed (units a second; the sea is 100 wide)', def: 26, min: 6, max: 60, step: 1, group: 'Board' },
  { k: 'small', label: 'Size mix: the smallest fish (%)', def: 45, min: 5, max: 90, step: 1, group: 'Board' },
  { k: 'big', label: 'Size mix: the two biggest sizes (%)', def: 28, min: 0, max: 80, step: 1, group: 'Board' },
  { k: 'speed', label: 'Your fish\'s speed (units a second)', def: 60, min: 20, max: 140, step: 1, group: 'Board' },
  { k: 'secs', label: 'Round length (s)', def: 15, min: 5, max: 40, step: 1, group: 'Timing' },
  { k: 'aiReact', label: 'Looks again every (ms)', def: 280, min: 50, max: 1500, step: 10, group: 'Computer: Normal' },
  { k: 'aiErr', label: 'Aim error (units)', def: 3, min: 0, max: 20, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiCare', label: 'Notices a bigger fish (%)', def: 80, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiReactHard', label: 'Looks again every (ms)', def: 180, min: 50, max: 1500, step: 10, group: 'Computer: Hard' },
  { k: 'aiErrHard', label: 'Aim error (units)', def: 1.5, min: 0, max: 20, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiCareHard', label: 'Notices a bigger fish (%)', def: 88, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiReactEasy', label: 'Looks again every (ms)', def: 420, min: 50, max: 1500, step: 10, group: 'Computer: Easy' },
  { k: 'aiErrEasy', label: 'Aim error (units)', def: 4, min: 0, max: 20, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiCareEasy', label: 'Notices a bigger fish (%)', def: 72, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/frenzy): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Steer your fish through the frenzy. Eat the smaller fish to grow, dodge the bigger ones. Score the target first.';
export const luckSkill = 4;
export const format = 'race';
