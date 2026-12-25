// Knockout: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Knockout', hint: 'Flick your discs to knock theirs off the table. Last with a disc wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared table, a flick a turn: Classic only
export const explainer = { name: 'Knockout', play: 'Each turn, flick one of your discs: pull back on it like a slingshot and let go. Discs knock each other along, and the table has no rim: a disc that slides over the edge is gone for good. Careful: yours can fall off too. A rail is up for the first flick each, so nobody falls off at once.', win: 'Knock all of their discs off the table.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="12" r="9"/><circle cx="8" cy="14" r="2.300" fill="currentColor"/><circle cx="14" cy="9" r="2.300"/><path d="M19.500 3.500l2.500-2M21.500 6.500h2"/></svg>';
// The computer's levels (core/tune.js levelTune): its mistakes are its own aim errors below, so only the thinking time.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'rail', label: 'Flicks each with the rail up at the start (no disc can fall off)', def: 1, min: 0, max: 3, step: 1, group: 'Rules' },
  { k: 'discs', label: 'Discs each', def: 3, min: 2, max: 4, step: 1, group: 'Rules' },
  { k: 'maxTurns', label: 'Flicks each before the square ends on the count (level: a draw)', def: 10, min: 4, max: 30, step: 1, group: 'Rules' },
  { k: 'tableR', label: 'Table size (radius)', def: 52, min: 40, max: 58, step: 1, group: 'Board' },
  { k: 'edge', label: 'How near the edge a disc may start (units inside it)', def: 10, min: 7, max: 30, step: 1, group: 'Board' },
  { k: 'discR', label: 'Disc size (radius)', def: 6.5, min: 5, max: 8, step: 0.25, group: 'Board' },
  { k: 'friction', label: 'Friction (%: more stops discs sooner)', def: 100, min: 50, max: 200, step: 5, group: 'Board' },
  { k: 'power', label: 'Max power (%: a full flick\'s speed)', def: 100, min: 60, max: 140, step: 5, group: 'Board' },
  { k: 'aiAng', label: 'Aim error (degrees)', def: 4, min: 0, max: 20, step: 0.25, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Power error (points of 100)', def: 8, min: 0, max: 40, step: 1, group: 'Computer: Normal' },
  { k: 'aiAngHard', label: 'Aim error (degrees)', def: 3, min: 0, max: 20, step: 0.25, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Power error (points of 100)', def: 6, min: 0, max: 40, step: 1, group: 'Computer: Hard' },
  { k: 'aiAngEasy', label: 'Aim error (degrees)', def: 4.75, min: 0, max: 20, step: 0.25, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Power error (points of 100)', def: 9, min: 0, max: 40, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/knockout).
export const lineupBlurb = 'Flick your discs across a round table and knock theirs off the edge. Last one with a disc wins.';
export const luckSkill = 4;
export const format = 'shared';
