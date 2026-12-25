// Beam Down: its names, its "?" explainer, its icon, its release default and its settings.
export const info = { name: 'Beam Down', hint: 'Pick a landing pad, then spin for how many aliens land' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.67.0';   // (1.67.0: five clear planets, first to 4 aliens wins one, v 2; was 1.55.0); the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one field, a spin a turn: Classic only)
export const explainer = { name: 'Beam Down', play: 'Pick a landing pad, then spin the wheel to see how many of your aliens land. Where two planets overlap, they count on both. Land {need} aliens on a planet to win it.', win: 'Win 3 of the 5 planets. If the pads run out, whoever has more planets wins.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="8" rx="9" ry="3"/><path d="M7.500 6a4.500 3.600 0 0 1 9 0"/><path d="M8.500 11.500L5.500 20.500h13l-3-9"/></svg>';
// The computer's levels (core/tune.js levelTune): a careless pad now and then.
export const AI_LEVELS = { miss: { easy: 80, normal: 10 } };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'need', label: 'Aliens that win a planet', def: 4, min: 3, max: 6, step: 1, group: 'Rules' },
  { k: 'wheel', label: 'Highest number on the wheel', def: 4, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'blanks', label: 'Zeros on the wheel (nobody lands, the pad stays free)', def: 1, min: 0, max: 2, step: 1, group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/beams).
export const lineupBlurb = 'Pick a landing pad, then spin for how many aliens land. Get 4 on a planet to win it. Win 3 planets.';
export const luckSkill = 2;
export const format = 'shared';
