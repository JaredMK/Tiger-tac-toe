// Stack Trail: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Stack Trail', hint: 'Stack a disc, lift the stack, drop a trail. Line up the tops' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.60.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared tray, a walk a turn: Classic only)
export const explainer = { name: 'Stack Trail', play: 'Put one of your discs on any stack. Then lift that whole stack and walk it across the tray, a step at a time, dropping its bottom disc on every spot you step on. Your disc lands last, on top. Only the top disc of a stack counts.', win: 'First to get {line} of their discs on top in a row wins. If you both run out of discs, it\'s a draw.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9v8c0 1.400 2.200 2.500 5 2.500s5-1.100 5-2.500V9"/><path d="M3 13c0 1.400 2.200 2.500 5 2.500s5-1.100 5-2.500"/><ellipse cx="8" cy="9" rx="5" ry="2.500" fill="currentColor"/><ellipse cx="18.500" cy="17" rx="3.500" ry="1.800"/><path d="M15.500 6.500c2 0 3 1.500 3 4.500"/><path d="M16.800 9.300l1.700 1.900 1.700-1.900"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer (ai.js): every level takes a win it sees and
// scores a tray by its tops; `aiGuard` how many of its best moves it checks against the other side's answer.
export const AI_LEVELS = { miss: { easy: 25, normal: 8, hard: 12 } };
export const TUNE = [
  { k: 'size', label: 'Tray size (spots a side)', def: 4, opts: [4, 5], group: 'Board' },
  { k: 'start', label: 'Plain stones on each corner at the start', def: 2, min: 1, max: 3, step: 1, group: 'Board' },
  { k: 'own', label: 'A disc of each player\'s on two opposite corners at the start', def: 'on', opts: ['on', 'off'], group: 'Board' },
  { k: 'line', label: 'Tops in a row to win (never more than the tray\'s side)', def: 4, min: 4, max: 5, step: 1, group: 'Rules' },
  { k: 'chips', label: 'Discs each (both out: a draw)', def: 10, min: 4, max: 12, step: 1, group: 'Rules' },
  { k: 'aiGuardEasy', label: 'Best moves it checks against your answer (0: none)', def: 1, min: 0, max: 30, step: 1, group: 'Computer: Easy' },
  { k: 'aiGuardNormal', label: 'Best moves it checks against your answer (0: none)', def: 6, min: 0, max: 30, step: 1, group: 'Computer: Normal' },
  { k: 'aiGuardHard', label: 'Best moves it weighs by your best answer (0: none)', def: 14, min: 0, max: 30, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/strail).
export const lineupBlurb = 'Top a stack, lift it and drop a trail of discs. Four of your discs on top in a row wins.';
export const luckSkill = 5;
export const format = 'shared';
