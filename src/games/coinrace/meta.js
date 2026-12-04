// Coin Flip Race: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Coin Flip Race', hint: 'Flip all your wrong-side coins each turn. First with every coin right side up wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a flip a turn, an answering flip: Classic only)
export const explainer = { name: 'Coin Flip Race', play: 'You each have {coins} coins, all wrong side up. Tap Flip to toss every coin of yours that is still wrong side up. A coin that lands right side up stays.', win: 'First with every coin right side up.{evenText}' };
export const explainVars = v => ({ evenText: v.even === 'on' ? ' If the first player gets there first, the other player gets one flip to answer: all right too is a draw.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7.500" r="4"/><circle cx="17" cy="7.500" r="4" fill="currentColor"/><circle cx="7" cy="17" r="4" fill="currentColor"/><circle cx="17" cy="17" r="4" fill="currentColor"/></svg>';
// The computer's levels (core/tune.js levelTune): no mistakes to make (its one move is the flip), so only the thinking time.
export const AI_LEVELS = { miss: false };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'coins', label: 'Coins each (10: about 4 flips for the winner)', def: 10, opts: [6, 8, 10, 12], group: 'Board' },
  { k: 'chance', label: 'Chance a tossed coin lands right side up (%)', def: 50, min: 20, max: 80, step: 5, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one flip to answer; both done: a draw)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/coinrace): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Toss every coin of yours that is still wrong side up. First to get them all right side up wins. Pure luck, all nerves.';
export const luckSkill = 1;
export const format = 'race';
