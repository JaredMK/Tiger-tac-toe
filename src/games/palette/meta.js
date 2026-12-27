// Palette Duel: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Palette Duel', hint: 'One color to match for both of you. Every guess shows its % match. First to 100% wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.71.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one list of guesses in turn: Classic only)
export const explainer = { name: 'Palette Duel', play: 'You and your opponent are matching the same color. Tap the paints to put up to {squirts} squirts in the bowl, then tap Mix. Every guess stays on show with its paints and its % match, so you can both learn from it. Tap a guess to start from its paints, and tap a splash in the bowl to take it out.', win: 'First to {need}% wins.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3C6.500 3 3 7 3 12s4 9 9 9c2.500 0 2.800-1.300 2.300-2.700s.200-2.300 2-2.300H18c2 0 3-1.500 3-4 0-5-3.500-9-9-9z"/><circle cx="8" cy="9.500" r="1.200" fill="currentColor"/><circle cx="13" cy="7.500" r="1.200" fill="currentColor"/><circle cx="7.500" cy="14.500" r="1.200" fill="currentColor"/></svg>';
// The computer's levels (core/tune.js levelTune): its level is its eye for color (below), so no mistake settings; only the thinking time.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'need', label: 'Match that wins the square (%)', def: 100, min: 80, max: 100, step: 1, group: 'Rules' },
  { k: 'squirts', label: 'Squirts a bowl holds', def: 6, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'hard', label: 'Difficulty: the most squirts in the color to match (never more than the bowl holds)', def: 6, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'aiEyeEasy', label: 'Its eye for color: the share of the mixes in front of it that it weighs (%)', def: 4, min: 1, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiEye', label: 'Its eye for color: the share of the mixes in front of it that it weighs (%)', def: 12, min: 1, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiEyeHard', label: 'Its eye for color: the share of the mixes in front of it that it weighs (%)', def: 30, min: 1, max: 100, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/palette): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'You both mix paint to match the same color, and see every guess and how close it came. First to a 100% match wins.';
export const luckSkill = 4;
export const format = 'shared';
