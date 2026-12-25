// Pizza Chef: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Pizza Chef', hint: 'Stop the chef to cut the pizza into even slices. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.57.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is timed taps: replayed as it was made (core/timer.js moveRate)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): up to six cuts and the result, against the match's 30
export const explainer = { name: 'Pizza Chef', play: 'Cut the pizza into {slices} even slices. The chef runs around it, and the line shows where he will cut. Tap to stop him: he cuts straight through the middle, then runs back the other way. {cutsText}. The more even the slices, the more points: up to {p1}.', win: 'First to {goal} points.{evenText}' };
const NUM = { 4: 'Two', 6: 'Three', 8: 'Four', 12: 'Six' };
export const explainVars = v => ({ cutsText: `${NUM[v.slices] || 'Four'} cuts and you are done`, evenText: v.even !== 'off' ? ' If the first player gets there first, the other gets one more pizza to answer: more points wins, then the more even pizza.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.500"/><path d="M12 2.500v19M2.500 12h19"/><path d="M7.500 7.500h.01M16.500 7h.01M16 16.500h.01M8 16h.01" stroke-width="3"/></svg>';
// Its settings (the admin's Games page; core/tune.js).
export const TUNE = [
  { k: 'slices', label: 'Slices to cut the pizza into', def: '8', opts: ['4', '6', '8', '12'], group: 'Board' },
  { k: 'toppings', label: 'Toppings (mixed: a different pizza every time)', def: 'mixed', opts: ['mixed', 'cheese'], group: 'Board' },
  { k: 'goal', label: 'Points to take the square', def: 10, min: 1, max: 30, step: 1, group: 'Rules' },
  { k: 'b1', label: 'Best band: slices off by at most (%, for 8 slices; other counts scale)', def: 6, min: 1, max: 30, step: 1, group: 'Rules' },
  { k: 'p1', label: 'Best band: points', def: 5, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b2', label: 'Middle band: slices off by at most (%, for 8 slices)', def: 12, min: 1, max: 50, step: 1, group: 'Rules' },
  { k: 'p2', label: 'Middle band: points', def: 3, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'b3', label: 'Outer band: slices off by at most (%, for 8 slices)', def: 20, min: 2, max: 80, step: 1, group: 'Rules' },
  { k: 'p3', label: 'Outer band: points', def: 1, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one pizza to answer; more points wins, then the more even pizza)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'speed', label: 'Chef’s speed (degrees a second)', def: 110, min: 30, max: 360, step: 5, group: 'Timing' },
  { k: 'faster', label: 'Faster after each cut (%)', def: 10, min: 0, max: 60, step: 5, group: 'Timing' },
  { k: 'aiErr', label: 'Cutting error (degrees)', def: 5, min: 0.5, max: 30, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiErrHard', label: 'Cutting error (degrees)', def: 4, min: 0.5, max: 30, step: 0.5, group: 'Computer: Hard' },
  { k: 'aiErrEasy', label: 'Cutting error (degrees)', def: 6.5, min: 0.5, max: 30, step: 0.5, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/pizza).
export const lineupBlurb = 'The chef runs around the pizza. Stop him to cut right across. The more even your slices, the more you score.';
export const luckSkill = 5;
export const format = 'race';
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by their cutting error alone
