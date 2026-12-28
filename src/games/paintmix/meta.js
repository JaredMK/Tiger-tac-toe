// Paint Mix: its names, its "?" explainer, its icon, its release default and its settings.

import { movesTune } from '../../core/tune.js';

export const info = { name: 'Paint Mix', hint: 'Mix red, yellow, blue, black and white to match your color. First to 12 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.44.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a mix a turn, each their own colors: Classic only)
export const explainer = { name: 'Paint Mix', play: 'Match your color. Tap the pots to squirt paint into the bowl, up to {squirts} squirts, then tap Mix. The closer your mix, the more you score: a perfect 100% match is {ptsPerfect}, {band1}% or better is {pts1}, {band2}% is {pts2}, {band3}% is {pts3}.{movesText}', win: 'First to {target} points.{evenText}' };
export const explainVars = v => ({ movesText: v.moves > 1 ? ` You get ${v.moves} attempts per turn: after you mix, you can change your paints and mix again, or finalize it as it is. Only your last mix counts. A perfect match scores right away.` : '', evenText: v.even !== 'off' ? ` If the first player gets there first, the other player gets one ${v.moves > 1 ? 'turn' : 'mix'} to answer: more points wins, then the closer match.` : '' });
// Its walkthrough's film shows a turn of more than one attempt: only shown where there is one (ui/explainer.js clipFor).
export const clipIf = v => v.moves > 1;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M12 3c1.600 2.200 2.400 3.600 2.400 4.800a2.400 2.400 0 0 1-4.800 0C9.600 6.600 10.400 5.200 12 3z" fill="currentColor"/></svg>';
// The computer's levels (core/tune.js levelTune): its level is how many of the possible mixes it weighs (below), so no
// mistake settings; only the thinking time.
export const AI_LEVELS = { miss: false };
// Its settings (the admin's Games page; core/tune.js): the target score, the bowl's size, the three match bands and what
// each scores, how involved a target's recipe is, whether the bowl shows the blended color before Mix, and the share of
// all the possible mixes the computer weighs before it picks its best (its eye for color).
export const TUNE = [
  { k: 'target', label: 'Points to take the square', def: 12, min: 2, max: 60, step: 1, group: 'Rules' },
  movesTune('Mixes per turn (2 or more: change your mix and try the same color again, or finish; only the last mix counts)'),
  { k: 'ptsPerfect', label: 'Perfect match (100%): points', def: 5, min: 1, max: 20, step: 1, group: 'Rules' },
  { k: 'band1', label: 'Best band: a match of at least (%)', def: 95, min: 50, max: 100, step: 1, group: 'Rules' },
  { k: 'pts1', label: 'Best band: points', def: 3, min: 1, max: 10, step: 1, group: 'Rules' },
  { k: 'band2', label: 'Middle band: a match of at least (%)', def: 85, min: 30, max: 100, step: 1, group: 'Rules' },
  { k: 'pts2', label: 'Middle band: points', def: 2, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'band3', label: 'Outer band: a match of at least (%)', def: 70, min: 10, max: 100, step: 1, group: 'Rules' },
  { k: 'pts3', label: 'Outer band: points', def: 1, min: 0, max: 10, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (the other player gets one turn to answer; more points wins, then the nearer mix)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'squirts', label: 'Squirts a bowl holds', def: 6, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'diff', label: 'Target difficulty (1: two paints; 2: two or three; 3: up to four, uneven amounts)', def: 2, opts: [1, 2, 3], group: 'Board' },
  { k: 'preview', label: 'Show the blended color in the bowl before Mix (off: the paints lie unmixed until the swirl)', def: 'off', opts: ['off', 'on'], group: 'Board' },
  { k: 'aiSeeEasy', label: 'Its eye for color: the share of all possible mixes it weighs (%)', def: 2.5, min: 1, max: 100, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiSee', label: 'Its eye for color: the share of all possible mixes it weighs (%)', def: 4, min: 1, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiSeeHard', label: 'Its eye for color: the share of all possible mixes it weighs (%; 100: always the best mix)', def: 7, min: 1, max: 100, step: 1, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/paintmix): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Squirt red, yellow, blue, black and white into the bowl to match your color. The closer your mix, the more you score.';
export const luckSkill = 5;
export const format = 'race';
