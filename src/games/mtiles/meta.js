// Merge Tiles: its names, its "?" explainer, its icon, its release default and its settings.

import { movesTune } from '../../core/tune.js';

export const info = { name: 'Merge Tiles', hint: 'Swipe to slide the tiles. Equal tiles merge and score' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared board, a swipe a turn: Classic only)
export const explainer = { name: 'Merge Tiles', play: 'Swipe up, down, left or right: every tile slides that way. Two equal tiles that meet merge into one of double the value, and you score that value. A new tile appears after each swipe.{movesText}{boardsText}', win: 'First to {target} points.' };
export const explainVars = v => ({ movesText: v.moves > 1 ? ` You get ${v.moves} swipes per turn.` : '', boardsText: v.boards === 'race' ? ` You each have your own board and the same number of swipes: get there first and the other player gets one ${v.moves > 1 ? 'turn' : 'swipe'} to answer.` : ' You both play on the same board.' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.500" height="7.500" rx="1.800"/><rect x="13.500" y="3" width="7.500" height="7.500" rx="1.800" fill="currentColor"/><rect x="3" y="13.500" width="7.500" height="7.500" rx="1.800"/><path d="M13.500 17.250h7.500M18 14.250l3 3-3 3"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer (ai.js): Easy swipes any legal way (its mistake
// setting, 100%); Normal takes the most points now, wary of what it leaves; Hard looks ahead over the reply.
export const AI_LEVELS = { miss: { easy: 60, normal: 15 } };
export const TUNE = [
  { k: 'target', label: 'Points to win (a merge scores the value of the tile it makes)', def: 20, min: 8, max: 400, step: 4, group: 'Rules' },
  movesTune('Swipes per turn (raise Points to win with it: about 48 for 2, 80 for 3)'),
  { k: 'boards', label: 'Boards (shared: one for both; race: one each, dealt alike, played in equal turns: 28 points suits it)', def: 'shared', opts: ['shared', 'race'], group: 'Board' },
  { k: 'size', label: 'Board size (cells a side)', def: 4, opts: [3, 4, 5], group: 'Board' },
  { k: 'start', label: 'Tiles on the board at the start (before the first new tile)', def: 3, min: 0, max: 20, step: 1, group: 'Board' },
  { k: 'fourPct', label: 'Chance a new tile is a 4, not a 2 (%)', def: 20, min: 0, max: 100, step: 5, group: 'Board' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/mtiles): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Swipe to slide the tiles: equal ones merge and score. Grab the big merges before the other player does.';
export const luckSkill = 3;
export const format = 'shared';
