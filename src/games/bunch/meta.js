// Bunch Pop: its names, its "?" explainer, its icon, its release default and its settings (December 2026, Jared's idea).
export const info = { name: 'Bunch Pop', hint: 'Tap a bunch of blocks of one color to pop them. Every block popped is a point' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.67.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES)
export const explainer = { name: 'Bunch Pop', play: 'Tap a block. It pops with every block of the same color touching it, and you get a point for each one. The blocks above fall and new ones drop in.{movesText}', win: 'First to {target} points.{evenText}' };
// The explainer's own words from the square's settings (ui/explainer.js fillTune).
export const explainVars = v => ({
  movesText: +v.moves > 1 ? ` You get ${v.moves} taps per turn.` : '',
  evenText: v.even === 'on' ? ' If the player who went first gets there first, the other player gets one more turn. The higher score wins.' : '',
});
// The icon: four blocks, two of them a bunch, with a pop.
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="12" width="8" height="8" rx="1.500"/><rect x="13" y="12" width="8" height="8" rx="1.500"/><rect x="3" y="3" width="8" height="7" rx="1.500"/><path d="M17 3v2.500M14 4.500l1.500 1.500M20 4.500 18.500 6"/></svg>';
// Its settings (the admin's Games page; core/tune.js): read with bunchCfg(mini); the board's size and colors are taken
// as a square is dealt and stay with it (mini.n, mini.kinds). Chosen by tests/sim/bunch.sim.js: see its header.
export const AI_LEVELS = { think: { normal: 150, hard: 300 } };
export const TUNE = [
  { k: 'target', label: 'Points to win', def: 35, min: 5, max: 200, step: 1, group: 'Rules' },
  { k: 'moves', label: 'Moves per turn', def: 2, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'minGroup', label: 'Smallest bunch that pops (blocks)', def: 2, min: 2, max: 3, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player answers; the higher score wins)', def: 'on', opts: ['off', 'on'], group: 'Rules' },
  { k: 'size', label: 'Board size (a side)', def: 8, min: 6, max: 10, step: 1, group: 'Board' },
  { k: 'colors', label: 'Colors of block', def: 5, min: 3, max: 6, step: 1, group: 'Board' },
  { k: 'aiEasy', label: 'Bunches it notices (%): it taps the biggest of those', def: 72, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiNormal', label: 'Bunches it notices (%): it taps the biggest of those', def: 93, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiHard', label: 'How much it weighs the biggest bunch it would leave you (%)', def: 60, min: 0, max: 100, step: 5, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js): what it is and how to win, luck (1) to skill (5), race or shared.
export const lineupBlurb = 'Tap a bunch of same-colored blocks to pop them. Every block is a point. Reach the target first.';
export const luckSkill = 3;
export const format = 'shared';
