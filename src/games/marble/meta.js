// Marble Toss: its names, its "?" explainer, its icon, its release default and its settings.
import { FLICK_TUNE } from '../shared/flick.js';

export const info = { name: 'Marble Toss', hint: 'Roll marbles into the holes from any edge. Small holes score more. First to 13 wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.62.0';   // (1.62.0: December 2026, the roll from any edge, see CLAUDE.md) the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Marble Toss', play: 'Put your finger down anywhere along the edge of the table and flick: the marble rolls, slows and bounces off the walls. You get {marbles} marbles per turn. A marble rolling slowly over a hole drops in and scores its number; a fast one rolls over it.', win: 'First to {target} points.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="5"/><path d="M5.800 14.500a3 3 0 0 1 2.400-1.700"/><circle cx="17.500" cy="6.500" r="3.500"/><path d="M12 12.500l2.500-3"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the marbles per turn, the target, the table's layout of holes and
// what each size of hole scores, the holes' size (100: as drawn), the strip along the walls a marble may be set down
// in, the roll (speeds, friction, bounce, the speed a marble drops at, a hole's pull), the flick's finger speeds and
// the computer's hand.
export const TUNE = [
  { k: 'marbles', label: 'Marbles a turn', def: 2, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'target', label: 'Points to take the square', def: 13, min: 4, max: 60, step: 1, group: 'Rules' },
  { k: 'drop', label: 'A marble over a hole drops in at or under this speed (table units a second)', def: 30, min: 10, max: 100, step: 2, group: 'Rules' },
  { k: 'pull', label: 'A hole\'s pull on a marble over it (0: none)', def: 60, min: 0, max: 800, step: 20, group: 'Rules' },
  { k: 'layout', label: 'Hole layout', def: 'classic', opts: ['classic', 'ladder', 'corners'], group: 'Board' },
  { k: 'v1', label: 'Points: a big hole', def: 1, min: 1, max: 10, step: 1, group: 'Board' },
  { k: 'v2', label: 'Points: a middle hole', def: 2, min: 1, max: 10, step: 1, group: 'Board' },
  { k: 'v3', label: 'Points: a small hole', def: 4, min: 1, max: 10, step: 1, group: 'Board' },
  { k: 'hole', label: 'Hole size (%)', def: 100, min: 60, max: 140, step: 5, group: 'Board' },
  { k: 'rim', label: 'Start strip: how far from a wall a marble may be set down (table units)', def: 10, min: 4, max: 12, step: 1, group: 'Board' },
  { k: 'friction', label: 'Friction: how fast a rolling marble slows (table units a second, each second)', def: 46, min: 15, max: 120, step: 1, group: 'Board' },
  { k: 'bounce', label: 'Speed kept off a wall (%)', def: 60, min: 0, max: 95, step: 5, group: 'Board' },
  { k: 'slow', label: 'The softest flick\'s speed (table units a second)', def: 65, min: 10, max: 100, step: 5, group: 'Timing' },
  { k: 'power', label: 'The hardest flick\'s speed (table units a second)', def: 150, min: 80, max: 260, step: 10, group: 'Timing' },
  ...FLICK_TUNE,
  { k: 'aiAng', label: 'Aim error (thousandths of a radian)', def: 90, min: 0, max: 300, step: 5, group: 'Computer: Normal' },
  { k: 'aiPow', label: 'Speed error (%)', def: 13, min: 0, max: 50, step: 1, group: 'Computer: Normal' },
  { k: 'aiAngHard', label: 'Aim error (thousandths of a radian)', def: 60, min: 0, max: 300, step: 5, group: 'Computer: Hard' },
  { k: 'aiPowHard', label: 'Speed error (%)', def: 8, min: 0, max: 50, step: 1, group: 'Computer: Hard' },
  { k: 'aiAngEasy', label: 'Aim error (thousandths of a radian)', def: 145, min: 0, max: 300, step: 5, group: 'Computer: Easy' },
  { k: 'aiPowEasy', label: 'Speed error (%)', def: 23, min: 0, max: 50, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/marble): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Roll marbles from any edge of the table. A slow one drops into a hole and scores it. Reach the target first.';
export const luckSkill = 4;
export const format = 'race';
