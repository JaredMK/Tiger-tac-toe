// Hibachi Chef: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Hibachi Chef', hint: 'Toss a bite to a diner. Only one opens wide each throw' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.37.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared row, a throw a turn: Classic only)
export const explainer = { name: 'Hibachi Chef', play: 'Tap a standing diner to toss them a bite. Each throw, one diner at random opens wide: if it\'s the one you picked, they catch it, you score and they sit down for good.', win: 'First to {goal} catches.{outText}' };
// (the diners can only run out short of the goal where the settings leave fewer than 2 x goal - 1 of them)
export const explainVars = v => ({ outText: Number(v.diners) < 2 * Number(v.goal) - 1 ? ' If the diners run out first, more catches wins.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V8.500a3 3 0 0 1 1.500-5.500 3.500 3.500 0 0 1 7 0 3 3 0 0 1 1.500 5.500V11z"/><path d="M3 15h18M5 15l1.500 6h11L19 15"/></svg>';
// Its settings (the admin's Games page; core/tune.js): how many diners start standing, and the catches that take the square.
// The computer (ai.js): a random standing diner at every level (no diner is a better target), so no mistake setting.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'diners', label: 'Diners at the start', def: 5, min: 3, max: 7, step: 1, group: 'Rules' },
  { k: 'goal', label: 'Catches to take the square', def: 3, min: 1, max: 5, step: 1, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/hibachi-chef): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Toss bites to the diners. Only one opens wide each throw. It gets easier as diners sit down.';
export const luckSkill = 1;
export const format = 'shared';
