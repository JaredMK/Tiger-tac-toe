// Blocks: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Blocks', hint: 'Place a shape. Fill a row, column or box to clear it. First to 3 clears wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.52.0';   // new compact squares exclude the solid 2x2; older squares keep their original offers
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared board, a shape a turn: Classic only)
export const explainer = { name: 'Blocks', play: 'You both share one board. Each turn you get {offer} shapes: pick one, tap the board to put it where you want it, then Place. Fill a whole row, column or {box}-by-{box} box and it clears: each one counts for you.', win: 'First to {clears} clears.' };
export const explainVars = v => ({ box: v.board === 6 ? 2 : 3 });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.500"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><rect x="9.800" y="9.800" width="4.400" height="4.400" fill="currentColor"/><rect x="3.800" y="15.800" width="4.400" height="4.400" fill="currentColor"/><rect x="9.800" y="15.800" width="4.400" height="4.400" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the clears to win, how full the board starts, the shapes on
// offer a turn and the biggest shape. The computer (ai.js): Easy places anywhere half the time (core/tune.js
// levelTune: its slips); Normal takes the most clears and avoids leaving a line nearly full; Hard also weighs the
// other player's best reply over the shapes they could be offered.
export const AI_LEVELS = { miss: { easy: 55, normal: 15 }, think: { hard: 300 } };
export const TUNE = [
  { k: 'board', label: 'Board size (6: compact shapes, 2 by 2 boxes)', def: 9, opts: [6, 9], group: 'Board' },
  { k: 'clears', label: 'Clears to take the square', def: 3, min: 1, max: 8, step: 1, group: 'Rules' },
  { k: 'offer', label: 'Shapes offered a turn', def: 3, min: 1, max: 4, step: 1, group: 'Rules' },
  { k: 'maxSize', label: 'Biggest shape (cells)', def: 5, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'fill', label: 'Board filled at the start (%)', def: 55, min: 0, max: 70, step: 1, group: 'Board' },
  { k: 'ready', label: 'Lines one shape from full at the start (0: every clear must be set up)', def: 4, min: 0, max: 9, step: 1, group: 'Board' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/blox): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Place one shape per turn on one shared board. Fill a row, column or box to clear it. Mostly skill.';
export const luckSkill = 4;
export const format = 'shared';
