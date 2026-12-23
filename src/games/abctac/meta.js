// ABC Tac Toe: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'ABC Tac Toe', hint: 'Tic-tac-toe, but a tile you draw says which column to play' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.64.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one bag and one board, a tile a turn: not a game for simultaneous rounds
export const explainer = { name: 'ABC Tac Toe', play: 'Draw a tile, A, B or C, then put your mark in that column. There are three tiles of each letter, and a used tile is gone.', win: 'Get three in a row first. If nobody can, it\'s a draw.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9v12M15 9v12M3.500 13h17M3.500 17.300h17"/><path d="M9.300 6.500 12 2l2.700 4.500M10.300 5h3.400"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (levelTune): any empty cell of the column.
export const AI_LEVELS = { miss: { easy: 80, normal: 20, hard: 0 }, think: { normal: 150, hard: 250 } };
export const TUNE = [
  { k: 'aiBlockEasy', label: 'Blocks a row you could finish (% of the time)', def: 10, min: 0, max: 100, step: 5, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/abctac).
export const lineupBlurb = 'Tic-tac-toe with a twist: draw A, B or C, then play in that column. First to three in a row wins.';
export const luckSkill = 2;
export const format = 'shared';
