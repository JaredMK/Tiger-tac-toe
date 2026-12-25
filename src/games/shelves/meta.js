// Shelves: its names, its "?" explainer, its icon and its release default.

export const info = { name: 'Shelves',      hint: 'Fill shelves with your boxes. Win most of them' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // (1.66.0: the wheel, v 2: pick a shelf, the wheel gives 1 to 3 boxes, a full shelf goes to whoever has more on it; was 1.1.0); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const explainer = { name: 'Shelves', play: 'Pick a shelf. The wheel says how many of your boxes go on it, 1 to {wheel}. Get {maj} boxes on a shelf and it is yours.', win: 'Win {need} of the {n} shelves.' };   // ({n}: its setting, TUNE below)
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M3 2.5v19M21 2.5v19M3 8h18M3 14h18M3 20h18"/><rect x="5.5" y="3.5" width="3.5" height="4" fill="currentColor" stroke="none"/><rect x="14" y="9.5" width="3.5" height="4" fill="currentColor" stroke="none"/><rect x="9.5" y="15.5" width="3.5" height="4" fill="currentColor" fill-opacity=".45" stroke="none"/></svg>';
// Its settings (the admin's Mini-game Settings; core/tune.js): the shelves and their spots dealt into each square (its cells).
export const TUNE = [
  { k: 'n', label: 'Shelves (odd)', def: 5, min: 3, max: 7, step: 2, group: 'Board' },
  { k: 'per', label: 'Boxes a shelf holds (odd, so a shelf is never level)', def: 5, min: 3, max: 7, step: 2, group: 'Board' },
  { k: 'wheel', label: 'Highest number on the spinner', def: 4, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'blanks', label: 'Blank spaces on the spinner (a blank adds no boxes)', def: 1, min: 0, max: 3, step: 1, group: 'Rules' },
  { k: 'aiLookEasy', label: 'Moves it thinks ahead', def: 1, min: 1, max: 3, step: 1, group: 'Computer: Easy' },
  { k: 'aiLookNormal', label: 'Moves it thinks ahead', def: 2, min: 1, max: 4, step: 1, group: 'Computer: Normal' },   // (Hard plays the square out exactly)
];
export const explainVars = v => ({ need: Math.floor((v.n || 5) / 2) + 1, maj: Math.floor((v.per || 5) / 2) + 1 });
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/shelves): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Pick a shelf and the wheel drops 1 to 4 of your boxes on it. Get 3 boxes on a shelf to win it. Win 3 shelves.';
export const luckSkill = 2;
export const format = 'shared';
// The computer's levels (core/tune.js levelTune): its mistakes by level.
export const AI_LEVELS = { miss: { easy: 40, normal: 10, hard: 0 } };
