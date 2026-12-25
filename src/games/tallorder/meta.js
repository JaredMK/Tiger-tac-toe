// Tall Order: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Tall Order', hint: 'Stop the sliding block over the tower. Stack the most floors' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is a run of timed taps: replayed as it was made (core/timer.js moveRate)
export const superChaos = false;
export const AI_LEVELS = { miss: false };   // (its levels differ by their timing; no mistake rate)
export const explainer = { name: 'Tall Order', play: 'One tower for both players. A block slides left and right: tap to drop it. Whatever hangs off the floor below falls away, so your next block is narrower. Keep dropping until a block misses: it knocks {crumble} floor(s) off the top, and your turn ends.', win: 'First with {goal} floors of your own in the tower.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="17" width="14" height="4.500" rx="1"/><rect x="7" y="12.500" width="11" height="4.500" rx="1"/><rect x="8" y="8" width="8" height="4.500" rx="1"/><rect x="12.500" y="1.800" width="8" height="4.200" rx="1"/><path d="M4 3.900h5M4 3.900l2-1.700M4 3.900l2 1.700"/></svg>';
// Its settings (the admin's Games page; core/tune.js).
export const TUNE = [
  { k: 'goal', label: 'Floors of your own to win', def: 9, min: 3, max: 30, step: 1, group: 'Rules' },
  { k: 'crumble', label: 'Floors a missed block knocks off the top', def: 1, min: 0, max: 5, step: 1, group: 'Rules' },
  { k: 'snap', label: 'Perfect drop: this close to dead on, nothing is lost (units; the site is 100 wide)', def: 1.5, min: 0, max: 5, step: 0.5, group: 'Rules' },
  { k: 'width', label: 'Block width at the start of a run (units; the site is 100 wide)', def: 20, min: 10, max: 60, step: 1, group: 'Board' },
  { k: 'speed', label: 'Slide speed at the bottom (units a second)', def: 120, min: 20, max: 200, step: 5, group: 'Timing' },
  { k: 'rampPct', label: 'Faster for each block of a run (%)', def: 3, min: 0, max: 30, step: 1, group: 'Timing' },
  { k: 'rampMax', label: 'The most the slide speeds up (times its start)', def: 2, min: 1, max: 4, step: 0.25, group: 'Timing' },
  { k: 'aiMs', label: 'Timing error (ms)', def: 72, min: 0, max: 400, step: 1, group: 'Computer: Normal' },
  { k: 'aiMsHard', label: 'Timing error (ms)', def: 60, min: 0, max: 400, step: 1, group: 'Computer: Hard' },
  { k: 'aiMsEasy', label: 'Timing error (ms)', def: 86, min: 0, max: 400, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js): what it is and how to win, luck (1) to skill (5), race or shared.
export const lineupBlurb = 'Stop the sliding block over the shared tower. Overhang falls off. A miss ends your run.';
export const luckSkill = 5;
export const format = 'shared';
