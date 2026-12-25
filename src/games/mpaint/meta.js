// Maze Paint: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Maze Paint', hint: 'Swipe to roll your paint ball. Paint more than half the maze' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (turns of several rolls on one shared maze: Classic only)
export const explainer = { name: 'Maze Paint', play: '{boardText} Swipe to roll your paint ball: it keeps rolling until it hits a wall, and paints every space it crosses in your color. You get {rollsText} per turn.{overText}', win: '{winText}' };   // ({boardText}, {rollsText}, {overText}, {winText}: explainVars, by the settings)
// The explainer's words follow the settings (ui/explainer.js fillTune): a shared maze or one each, the rolls per turn, painting over or not.
export function explainVars(v) {
  const race = v.boards === 'race', rolls = Number(race ? v.raceRolls : v.rolls) || 1, rollsText = rolls === 1 ? 'one roll' : `${rolls} rolls`;
  if (race) return { boardText: 'You each have your own maze.', rollsText, overText: '', winText: `First to paint their whole maze.${v.even !== 'off' ? ' If the first player finishes first, the other player gets their turn to answer: fewer rolls wins.' : ''}` };
  return { boardText: 'You share one maze, with a paint ball each.', rollsText, overText: v.over !== 'off' ? ' Roll over the other color to paint over it, once: a space painted twice stays that color.' : ' A painted space stays painted.', winText: 'First to hold more than half the maze.' };
}
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.500"/><path d="M9 3v6M15 21v-6M3 15h6"/><path d="M7 11.500h9.500" stroke-width="3.400" opacity=".45"/><circle cx="17" cy="11.500" r="2.600" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer (ai.js): Easy rolls any way about a third of the
// time (its slips); Normal takes the roll that paints most; Hard looks its turn and the reply ahead.
export const AI_LEVELS = { miss: { easy: 35 }, think: { hard: 250 } };
export const TUNE = [
  { k: 'boards', label: 'Boards: one shared maze (more than half wins) or a race (a maze each, first to paint it all)', def: 'shared', opts: ['shared', 'race'], group: 'Board' },
  { k: 'w', label: 'Maze width (cells)', def: 7, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'h', label: 'Maze height (cells)', def: 8, min: 4, max: 9, step: 1, group: 'Board' },
  { k: 'walls', label: 'Walls (% of the cells)', def: 22, min: 5, max: 40, step: 1, group: 'Board' },
  { k: 'route', label: 'Maze length: the rolls a plain solver needs to paint it all (the deal picks the nearest it finds)', def: 26, min: 6, max: 60, step: 1, group: 'Board' },
  { k: 'rolls', label: 'Shared maze: rolls per turn', def: 2, min: 1, max: 4, step: 1, group: 'Rules' },
  { k: 'raceRolls', label: 'Race: rolls per turn', def: 5, min: 1, max: 8, step: 1, group: 'Rules' },
  { k: 'over', label: 'Shared maze: painting over the other color', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'even', label: 'Race: equal turns (the second player may answer)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/mpaint): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Roll a paint ball through a maze you share. Hold more than half of it to win. Mostly skill.';
export const luckSkill = 4;
export const format = 'shared';
