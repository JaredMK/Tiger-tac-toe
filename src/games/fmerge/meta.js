// Fruit Merge: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Fruit Merge', hint: 'Drop fruit into the jar. Two of a kind merge into a bigger one. First to the points target wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.60.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared jar, a drop a turn: Classic only)
export const explainer = { name: 'Fruit Merge', play: 'You share one jar. On your turn, slide your fruit along the top and let go to drop it. Two fruit of the same kind that touch merge into a bigger one, and that can set off more merges. Every merge your drop causes scores for you: bigger fruit score more.', win: 'First to {goal} points wins.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.500h12M7 3.500v2.500c-1.500 1-2 2.500-2 4.500v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7c0-2-.500-3.500-2-4.500v-2.500"/><circle cx="9.500" cy="16.500" r="2.200" fill="currentColor"/><circle cx="14.500" cy="15" r="3"/></svg>';
// The computer's levels (core/tune.js levelTune): its own aim error per level below (no separate mistake rate), and the thinking time.
export const AI_LEVELS = { miss: false };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'goal', label: 'Points to win', def: 25, min: 10, max: 60, step: 1, group: 'Rules' },
  { k: 'kinds', label: 'Kinds of fruit handed out (the smallest N of the eight)', def: 3, min: 1, max: 4, step: 1, group: 'Rules' },
  { k: 'p2', label: 'Points: two blueberries into a cherry', def: 1, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p3', label: 'Points: two cherries into a grape', def: 3, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p4', label: 'Points: two grapes into a lime', def: 6, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p5', label: 'Points: two limes into an orange', def: 10, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p6', label: 'Points: two oranges into a coconut', def: 15, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p7', label: 'Points: two coconuts into a peach', def: 21, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'p8', label: 'Points: two peaches into a melon', def: 28, min: 0, max: 50, step: 1, group: 'Rules' },
  { k: 'width', label: 'Jar width (a blueberry is 11 across, the jar 120 tall)', def: 100, min: 80, max: 140, step: 5, group: 'Board' },
  { k: 'start', label: 'Fruit in the jar at the start', def: 8, min: 0, max: 10, step: 1, group: 'Board' },
  { k: 'aiErr', label: 'Aim error (thousandths of the jar\'s width)', def: 35, min: 0, max: 300, step: 5, group: 'Computer: Normal' },
  { k: 'aiSee', label: 'Places along the top it tries', def: 9, min: 2, max: 41, step: 1, group: 'Computer: Normal' },
  { k: 'aiErrHard', label: 'Aim error (thousandths of the jar\'s width)', def: 8, min: 0, max: 300, step: 1, group: 'Computer: Hard' },
  { k: 'aiSeeHard', label: 'Places along the top it tries (each with the other player\'s best answer)', def: 21, min: 2, max: 41, step: 1, group: 'Computer: Hard' },
  { k: 'aiErrEasy', label: 'Aim error (thousandths of the jar\'s width)', def: 90, min: 0, max: 300, step: 5, group: 'Computer: Easy' },
  { k: 'aiSeeEasy', label: 'Places along the top it tries', def: 3, min: 1, max: 41, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/fmerge): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Drop fruit into a shared jar. Two of a kind merge into a bigger one. Chains score big. First to 25 points wins.';
export const luckSkill = 4;
export const format = 'shared';
