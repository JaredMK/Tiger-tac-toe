// Beam Down: its names, its "?" explainer, its icon, its release default and its settings.
export const info = { name: 'Beam Down', hint: 'Pick a landing pad, then spin for how many aliens land' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.55.0';   // the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one field, a spin a turn: Classic only)
export const explainer = { name: 'Beam Down', play: 'Pick a landing pad, then the wheel spins for how many of your aliens land there. They count for every ring the pad is inside. The wheel starts with just a 1 and gains a number {growText}, up to {wheel}. Whoever has the most aliens in a ring holds it, and it locks once nobody can win it back.', win: 'Lock more than half of the rings, or hold the most after {total} spins. Tied on rings? More aliens wins.' };
export const explainVars = v => ({ growText: v.grow === 'turn' ? 'every spin' : 'every round' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="8" rx="9" ry="3"/><path d="M7.500 6a4.500 3.600 0 0 1 9 0"/><path d="M8.500 11.500L5.500 20.500h13l-3-9"/></svg>';
// The computer's levels (core/tune.js levelTune): a careless pad now and then.
export const AI_LEVELS = { miss: { easy: 50, normal: 12 } };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'planets', label: 'Rings', def: 5, opts: [5, 7], group: 'Board' },
  { k: 'spare', label: 'Pads left over after the last spin', def: 4, min: 0, max: 6, step: 1, group: 'Board' },
  { k: 'total', label: 'Spins in a square, both players together', def: 10, opts: [10, 12, 14, 16], group: 'Rules' },
  { k: 'wheel', label: 'Most numbers on the wheel', def: 5, min: 2, max: 8, step: 1, group: 'Rules' },
  { k: 'grow', label: 'The wheel gains a number every', def: 'round', opts: ['round', 'turn'], group: 'Rules' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/beams).
export const lineupBlurb = 'Pick a landing pad where the rings overlap, then spin the wheel for how many aliens you get. Hold the most rings.';
export const luckSkill = 3;
export const format = 'shared';
