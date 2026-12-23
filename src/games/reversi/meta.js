// Reversi: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Reversi', hint: 'Trap their discs between yours to flip them. Most discs wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.39.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared board, a disc a turn: Classic only)
export const explainer = { name: 'Reversi', play: 'Place a disc so that a straight line of the other player\'s discs is trapped between it and another of yours: they all flip to you. No such move? You pass.', win: 'When neither player can move, most discs wins.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.500"/><path d="M12 3v18M3 12h18"/><circle cx="7.500" cy="7.500" r="2.200" fill="currentColor"/><circle cx="16.500" cy="16.500" r="2.200" fill="currentColor"/><circle cx="16.500" cy="7.500" r="2.200"/><circle cx="7.500" cy="16.500" r="2.200"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the board's size. The computer (ai.js): Normal takes the most
// flips with slips to any legal move (core/tune.js levelTune); Normal looks at its move and the reply; Hard plays the
// 4 by 4 board out, with a few slips. Tuned with tests/sim/levels.js.
export const AI_LEVELS = { miss: { easy: 45, hard: 20 } };
export const TUNE = [
  { k: 'size', label: 'Board size (4: 4 by 4, about 6 moves each; 6: 6 by 6, about 16)', def: 4, opts: [4, 6], group: 'Board' },
  { k: 'aiLookEasy', label: 'Moves it looks ahead (0: just the most flips now)', def: 1, min: 0, max: 12, step: 1, group: 'Computer: Easy' },
  { k: 'aiLookNormal', label: 'Moves it looks ahead (0: just the most flips now)', def: 2, min: 0, max: 12, step: 1, group: 'Computer: Normal' },
  { k: 'aiLookHard', label: 'Moves it looks ahead (0: just the most flips now; 12 plays a 4 by 4 board out; 6 by 6 stops at 4)', def: 12, min: 0, max: 12, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/reversi): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Trap the other player\'s discs between yours to flip them. All skill: every move is yours to read.';
export const luckSkill = 5;
export const format = 'shared';
