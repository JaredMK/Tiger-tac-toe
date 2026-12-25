// Stop Watch: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Stop Watch', hint: 'Stop the watch on the target after it fades. First to 9 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.45.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is one timed tap: replayed as it was made (core/timer.js moveRate)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): a target of up to 15 s and its reveal, against the match's 30
export const explainer = { name: 'Stop Watch', play: 'You get a target time. Tap Start: the watch counts up, then fades away after {fadeSecs}. Tap when you think you\'ve reached the target time. Within {b1}% scores {p1}, within {b2}% {p2}, within {b3}% {p3}.{perfectText}', win: 'First to {goal} points.{evenText}' };
// {fadeSecs} in the explainer: the fade's time in words (ui/explainer.js fillTune through explainVars).
export const explainVars = v => ({ perfectText: v.perfect !== 'off' ? ' Stop it on the exact time and you win the square.' : '', evenText: v.even !== 'off' ? ' If the first player gets there first, the other gets one more go to answer: more points wins, then the closer tap.' : '', fadeSecs: `${Math.round((Number(v.fade) || 2000) / 100) / 10} seconds`.replace(/^1 seconds/, '1 second') });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.500" r="7.500"/><path d="M12 13.500V9.500M10 2.500h4M12 2.500V6M18.300 6.800l1.400-1.400"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the points to win, the targets' range, how long the watch is on
// show, the three bands (how far off, % of the target) and their points, and the computer's counting error.
export const TUNE = [
  { k: 'goal', label: 'Points to take the square', def: 9, min: 1, max: 20, step: 1, group: 'Rules' },
  { k: 'b1', label: 'Best band: within (% of the target)', def: 1, min: 0.2, max: 10, step: 0.1, group: 'Rules' },
  { k: 'p1', label: 'Best band: points', def: 7, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b2', label: 'Middle band: within (% of the target)', def: 3, min: 0.5, max: 25, step: 0.5, group: 'Rules' },
  { k: 'p2', label: 'Middle band: points', def: 3, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b3', label: 'Outer band: within (% of the target)', def: 10, min: 1, max: 50, step: 0.5, group: 'Rules' },
  { k: 'perfect', label: 'A perfect time (to the hundredth) wins the square', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one go to answer; more points wins, then the closer tap)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'p3', label: 'Outer band: points', def: 1, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'tMin', label: 'Shortest target (seconds)', def: 5, min: 3, max: 30, step: 1, group: 'Timing' },
  { k: 'tMax', label: 'Longest target (seconds)', def: 15, min: 3, max: 30, step: 1, group: 'Timing' },
  { k: 'fade', label: 'The watch fades after (ms)', def: 2000, min: 0, max: 5000, step: 100, group: 'Timing' },
  { k: 'aiErr', label: 'Counting error (% of the target)', def: 5, min: 0.5, max: 25, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiErrHard', label: 'Counting error (% of the target)', def: 3.5, min: 0.5, max: 25, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiErrEasy', label: 'Counting error (% of the target)', def: 7, min: 0.5, max: 25, step: 0.5, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/stopwatch).
export const lineupBlurb = 'The watch fades after 2 seconds. Tap when you think you\'ve reached the target time. Closest scores most.';
export const luckSkill = 5;
export const format = 'race';
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by their counting error alone
