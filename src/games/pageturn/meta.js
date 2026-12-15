// Page Turner: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Page Turner', hint: 'Flip the big book to the target page by its thickness. First to 8 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.46.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is the holds as they were made: replayed at their speed (core/timer.js moveRate)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): no limit on the flipping itself, against the match's 30
export const explainer = { name: 'Page Turner', play: 'You get a target page in a {pages}-page book. Open it, then hold the right side to flip forward or the left side to flip back: the longer you hold, the faster it goes. The page numbers are hidden, so judge by how thick each side looks. Tap Stop when you think you are there. Within {b1}% of the book scores {p1}, within {b2}% {p2}, within {b3}% {p3}.{perfectText}', win: 'First to {goal} points.{evenText}' };
export const explainVars = v => ({ perfectText: v.perfect !== 'off' ? ' Land on the exact page and you win the square.' : '', evenText: v.even !== 'off' ? ' If the first player gets there first, the other gets one more go to answer: more points wins, then the closer page.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.500C10 5 6.500 4.500 3 5v13c3.500-.5 7 0 9 1.500 2-1.500 5.500-2 9-1.500V5c-3.500-.5-7 0-9 1.500zM12 6.500v13"/><path d="M15 9.500c1.500-.6 3-.7 4-.5"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the book, the points to win, the three bands (how far off, % of
// the book) and their points, how fast a hold flips, and the computer's eye.
export const TUNE = [
  { k: 'pages', label: 'Pages in the book', def: 1000, min: 200, max: 3000, step: 50, group: 'Board' },
  { k: 'gap', label: 'The book opens at least this many pages from the target', def: 150, min: 0, max: 1000, step: 10, group: 'Board' },
  { k: 'goal', label: 'Points to take the square', def: 8, min: 1, max: 20, step: 1, group: 'Rules' },
  { k: 'b1', label: 'Best band: within (% of the book)', def: 1, min: 0.1, max: 10, step: 0.1, group: 'Rules' },
  { k: 'p1', label: 'Best band: points', def: 5, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b2', label: 'Middle band: within (% of the book)', def: 3, min: 0.5, max: 25, step: 0.5, group: 'Rules' },
  { k: 'p2', label: 'Middle band: points', def: 2, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b3', label: 'Outer band: within (% of the book)', def: 8, min: 1, max: 50, step: 0.5, group: 'Rules' },
  { k: 'p3', label: 'Outer band: points', def: 1, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'perfect', label: 'Landing on the exact page wins the square', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one go to answer; more points wins, then the closer page)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'v0', label: 'Flip speed at the start of a hold (leaves a second)', def: 3, min: 0.5, max: 20, step: 0.5, group: 'Timing' },
  { k: 'acc', label: 'Flip speed-up (leaves a second, each second)', def: 30, min: 0, max: 200, step: 1, group: 'Timing' },
  { k: 'vmax', label: 'Fastest flip (leaves a second)', def: 60, min: 1, max: 300, step: 1, group: 'Timing' },
  { k: 'aiErr', label: 'Judging error (% of the book)', def: 4, min: 0.2, max: 25, step: 0.1, group: 'Computer: Normal' },
  { k: 'aiErrHard', label: 'Judging error (% of the book)', def: 2.5, min: 0.2, max: 25, step: 0.1, group: 'Computer: Hard' },
  { k: 'aiErrEasy', label: 'Judging error (% of the book)', def: 6, min: 0.2, max: 25, step: 0.1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/pageturn).
export const lineupBlurb = 'Flip a huge book to the target page. The numbers are hidden: judge by thickness. Closest scores most.';
export const luckSkill = 5;
export const format = 'race';
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by their judging error alone
