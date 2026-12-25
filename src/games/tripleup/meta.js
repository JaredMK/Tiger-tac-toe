// Triple Up: its names, its "?" explainer, its icon, its release default and its settings (December 2026).
export const info = { name: 'Triple Up', hint: 'Tap a number to raise it by one. Three or more of the same number touching combine for points' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.67.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Triple Up', play: 'Tap a tile to raise its number by one. When three or more tiles with the same number touch, they combine into one tile that is one higher, and you get a point for each tile that combined. New tiles drop in, and anything that matches then combines too. {tapText}', win: 'First to {target} points.{evenText}' };
// The explainer's own words, from the square's settings (ui/explainer.js fillTune fills a text once).
export const explainVars = v => ({ tapText: Number(v.taps) === 1 ? 'You get 1 tap per turn.' : `You get ${v.taps} taps per turn.`, evenText: v.even === 'on' ? ' If the player who went first gets there first, the other player gets one more turn: the higher score wins.' : '' });
// The icon: three tiles in a corner with a plus.
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1.500"/><rect x="3" y="13" width="8" height="8" rx="1.500"/><rect x="13" y="13" width="8" height="8" rx="1.500"/><path d="M17 3.500v6M14 6.500h6"/></svg>';
// Its settings (the admin's Games page; core/tune.js): read with tupCfg(mini); the board's size and the highest new
// tile are taken as a square is dealt and stay with it (mini.n, mini.high). Chosen by tests/sim/tripleup.sim.js.
export const AI_LEVELS = { think: { normal: 150, hard: 300 } };
export const TUNE = [
  { k: 'target', label: 'Points to win', def: 50, min: 5, max: 150, step: 1, group: 'Rules' },
  { k: 'taps', label: 'Taps per turn', def: 3, min: 1, max: 9, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player answers; the higher score wins)', def: 'on', opts: ['off', 'on'], group: 'Rules' },
  { k: 'size', label: 'Board size (a side)', def: 5, min: 4, max: 6, step: 1, group: 'Board' },
  { k: 'high', label: 'Highest number on a new tile', def: 7, min: 3, max: 7, step: 1, group: 'Board' },
  { k: 'aiEasy', label: 'Taps made at random rather than the best (%)', def: 22, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiNormal', label: 'Taps made at random rather than the best (%)', def: 10, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiHard', label: 'How much it weighs what it would leave you (%)', def: 60, min: 0, max: 100, step: 5, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js): what it is and how to win, luck (1) to skill (5), race or shared.
export const lineupBlurb = 'Tap a number to raise it. Three of the same touching combine for points. Reach the target first.';
export const luckSkill = 4;
export const format = 'shared';
