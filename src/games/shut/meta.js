// Shut the Box: its names, its "?" explainer, its icon, its release default and its settings.
import { AGAIN_TUNE } from '../../core/tune.js';

export const info = { name: 'Shut the Box', hint: 'Roll, then flip down tiles that add up to it. Shut your box first' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.76.0';   // (1.76.0: fewer than all the tiles can win, `need`; 1.14.0: the first version with its rules as they are now, December 2026 audit; was 1.8.0); the oldest client version that has this game (core/client.js)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const explainer = { name: 'Shut the Box', play: 'Roll, then flip down open tiles that add up to the roll. Roll one die once your tiles add up to {oneDie} or less. No way to make it? Your turn ends.{goAgain}', win: 'Shut {needText} first.' };   // ({oneDie}: its setting, TUNE below; {needText}: explainVars)
export const explainVars = v => ({ needText: v.need < v.tiles ? `any ${v.need} of your ${v.tiles} tiles` : 'all your tiles' });
// The how-to-play film shows a box shut whole and names 6 for the one die: with other settings the words above show instead.
export const clipIf = v => v.need >= v.tiles && v.oneDie === 6;
// {goAgain} in the explainer: the text below while "Go again on success" is on (AGAIN_TUNE), the other while off (ui/explainer.js fillTune).
export const goAgainText = { on: ' Flipped some? Roll again.', off: '' };
// Its settings (the admin's Mini-game Settings; core/tune.js): read with tune(mini). Tuned by tests/sim/shut.sim.js
// (November 2026): the user's rules (tiles 1 to 6, one die at 6 or less) give about 5 turns a player.
export const TUNE = [
  AGAIN_TUNE,
  { k: 'tiles', label: 'Tiles in each box (1 to …)', def: 6, min: 4, max: 9, step: 1, group: 'Rules' },
  { k: 'need', label: 'Tiles to shut to win (6 is all of them; 5 wins with one still open)', def: 6, min: 3, max: 9, step: 1, group: 'Rules' },
  { k: 'oneDie', label: 'One die once the open tiles add up to (or less)', def: 6, min: 0, max: 12, step: 1, group: 'Rules' },
];
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6.5 9v6M10.5 9v6M14.5 9v3M18 9v6"/><path d="M13.5 15h2" stroke-linecap="round"/></svg>';
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/shut): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Roll, then flip down tiles that add up to the roll. First to shut their box wins.';
export const luckSkill = 2;
export const format = 'race';
// The computer's levels (core/tune.js levelTune): its mistakes by level (other tiles that make the roll: every one of
// Easy's flips, as it always played). Mostly luck.
export const AI_LEVELS = { miss: { easy: 100, normal: 0, hard: 0 } };
