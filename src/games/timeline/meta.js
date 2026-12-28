// History Line (id `timeline`): its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'History Line', hint: 'Place each event where it belongs in time. First to empty their hand wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.73.0';   // (1.73.0: the bank of 900 events) the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one shared line, a placement a turn: Classic only)
export const explainer = { name: 'History Line', play: 'The line shows events in the order they happened. Pick one of your {hand} events, pick the gap where it belongs, and place it. Right: it stays. Wrong: it moves to its right place and you draw a new event.', win: 'Empty your hand first.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v18"/><circle cx="5" cy="7" r="2" fill="currentColor"/><circle cx="5" cy="17" r="2" fill="currentColor"/><rect x="10" y="4.500" width="11" height="5" rx="1.200"/><rect x="10" y="14.500" width="11" height="5" rx="1.200"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the hand, and how far out the computer's memory of a year is,
// by level (ai.js: a spread in years). No mistake setting of the shared kind: its mistakes are those of its memory.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'hand', label: 'Events in a hand', def: 5, min: 1, max: 7, step: 1, group: 'Rules' },
  { k: 'aiErr', label: 'How far out its years are (spread, years)', def: 45, min: 0, max: 300, step: 5, group: 'Computer: Normal' },
  { k: 'aiErrHard', label: 'How far out its years are (spread, years)', def: 15, min: 0, max: 300, step: 5, group: 'Computer: Hard' },
  { k: 'aiErrEasy', label: 'How far out its years are (spread, years)', def: 110, min: 0, max: 300, step: 5, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/timeline): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Place each event where it belongs in history. Mostly knowledge; a little luck in the events you draw.';
export const luckSkill = 4;
export const format = 'shared';
