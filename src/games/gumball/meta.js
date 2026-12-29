// Gumball Guess: its names, its "?" explainer, its icon, its release default and its settings.
import { AGAIN_TUNE } from '../../core/tune.js';

export const info = { name: 'Gumball Guess', hint: 'Guess the color of the next gumball. Rarer colors, more points' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.74.0';   // (1.74.0: a right guess scores by how many of its color are left; 1.44.0 before) the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (one machine, a gumball a turn: Classic only)
export const explainer = { name: 'Gumball Guess', play: 'One machine, {balls} gumballs. Tap the color you think comes out next. Get it right to score the points on its button. The color with the fewest left is worth the most, the next one less, and the color with the most left is worth 1. The gumball is gone either way.{goAgain}', win: 'First to {points} points.' };
// {goAgain} in the explainer: the text below while "Go again on success" is on (AGAIN_TUNE), the other while off (ui/explainer.js fillTune).
export const goAgainText = { on: ' Right? Go again.', off: '' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.500" r="6.500"/><circle cx="9.500" cy="9.500" r="1.300" fill="currentColor"/><circle cx="13.500" cy="10.500" r="1.300" fill="currentColor"/><circle cx="12" cy="6.300" r="1.300" fill="currentColor"/><path d="M8 15h8l1.500 6h-11z"/><path d="M11 18.500h2"/></svg>';
// The computer's levels (core/tune.js levelTune): Easy guesses any color left more often than not; Normal and Hard weigh each color's chance against its points, and never slip.
export const AI_LEVELS = { miss: { easy: 60 } };
// Its settings (the admin's Games page; core/tune.js): a square is dealt with them.
export const TUNE = [
  { k: 'balls', label: 'Gumballs in the machine (it fills again when empty)', def: 20, opts: [12, 16, 20, 24], group: 'Board' },
  { k: 'colors', label: 'Colors in the mix (uneven: with 4, the most common is about 8 in 20)', def: 4, opts: [3, 4, 5], group: 'Board' },
  { k: 'points', label: 'Points to win (a right guess scores up to the number of colors)', def: 5, min: 1, max: 20, step: 1, group: 'Rules' },
  AGAIN_TUNE,
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/gumball): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Guess the color of the next gumball out of the machine. The fewer there are of a color, the more points it\'s worth.';
export const luckSkill = 2;
export const format = 'shared';
