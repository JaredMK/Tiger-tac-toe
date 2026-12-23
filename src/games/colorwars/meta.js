// Color Wars: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Color Wars', hint: 'Tap your circles to add dots. Full ones burst and take the circles around them' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared field, a tap a turn: Classic only)
export const explainer = { name: 'Color Wars', play: 'Tap one of your circles to add a dot. At {burst} dots it bursts: a dot flies to each space beside it, and any circle there becomes yours. Those can burst too.', win: '{winText}' };   // ({burst}: its setting, TUNE below; {winText}: explainVars, by the goal)
export const explainVars = v => ({ winText: Number(v.goal) > 0 ? `Be the first with ${v.goal} circles in your colour, or take every circle of the other player's.` : 'Take every circle of the other player\'s.' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><circle cx="10.200" cy="10.800" r=".900" fill="currentColor"/><circle cx="13.800" cy="10.800" r=".900" fill="currentColor"/><circle cx="12" cy="13.800" r=".900" fill="currentColor"/><path d="M12 4.500V2M12 22v-2.500M4.500 12H2M22 12h-2.500"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the field's size, each player's circles and dots at the start,
// the dots at which a circle bursts, the circles that win at once. The computer (ai.js): Normal takes the best field after its chain, minding a
// loaded circle next door; Easy slips to any circle of its own 40% of the time (core/tune.js levelTune); Hard looks ahead.
export const AI_LEVELS = { miss: { easy: 88, hard: 30 } };
export const TUNE = [
  { k: 'size', label: 'Field size (cells a side)', def: 5, opts: [4, 5, 6], group: 'Board' },
  { k: 'start', label: 'Circles each player starts with', def: 3, min: 1, max: 4, step: 1, group: 'Board' },
  { k: 'sdots', label: 'Dots in each starting circle (under the burst count)', def: 3, min: 1, max: 4, step: 1, group: 'Board' },
  { k: 'burst', label: 'Dots at which a circle bursts', def: 4, opts: [3, 4, 5], group: 'Rules' },
  { k: 'goal', label: 'Circles that win at once (0: only by taking every circle; 4 by 4 with 2 circles: 7; 6 by 6: 11)', def: 9, min: 0, max: 36, step: 1, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/colorwars): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Load your circles with dots until they burst and take the ones around them. All skill: set off the bigger chain.';
export const luckSkill = 5;
export const format = 'shared';
