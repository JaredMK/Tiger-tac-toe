// Tippy Plank: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Tippy Plank', hint: 'One seesaw for both. Place crates and balloons to tip it your way' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared plank, a thing a turn: Classic only
export const explainer = { name: 'Tippy Plank', play: 'You share one seesaw. Each turn, pick one of the things shown, a crate or a balloon, and put it on any empty spot. Crates push down, balloons lift, and things further from the middle count more. Each spot holds one thing.', win: 'Tip the plank all the way down on your side. If every spot fills first, the side it leans to wins. Perfectly level is a draw.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.500 16.500 21.500 11"/><path d="M12 14l-3 6h6z" fill="currentColor"/><rect x="3.500" y="10.500" width="5" height="4.500" transform="rotate(-16 6 12.700)"/><circle cx="18.500" cy="5" r="2.500"/><path d="M18.500 7.500v4"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (levelTune): any empty spot.
export const AI_LEVELS = { miss: { easy: 35, normal: 12, hard: 0 }, think: { normal: 150, hard: 250 } };
export const TUNE = [
  { k: 'choice', label: 'Things on show to choose from each turn', def: 2, min: 1, max: 2, step: 1, group: 'Rules' },
  { k: 'order', label: 'Where things may go: the plank fills from the middle outwards (out), or any empty spot (any)', def: 'out', opts: ['out', 'any'], group: 'Rules' },
  { k: 'spots', label: 'Spots on each side of the pivot', def: 5, min: 3, max: 5, step: 1, group: 'Board' },
  { k: 'tip', label: 'Lean that tips the plank over (a weight times its distance from the middle, added up)', def: 10, min: 4, max: 40, step: 1, group: 'Rules' },
  { k: 'crateMax', label: 'Heaviest crate', def: 3, min: 1, max: 4, step: 1, group: 'Rules' },
  { k: 'balloonMax', label: 'Biggest balloon', def: 2, min: 1, max: 3, step: 1, group: 'Rules' },
  { k: 'balloons', label: 'Balloons (% of the things handed out; the rest are crates)', def: 35, min: 0, max: 80, step: 5, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/plank).
export const lineupBlurb = 'One seesaw for both of you. Place crates and balloons to tip it down on your side.';
export const luckSkill = 2;
export const format = 'shared';
