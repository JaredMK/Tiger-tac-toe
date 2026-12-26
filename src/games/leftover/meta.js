// Leftover Pizza: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Leftover Pizza', hint: 'Guess how much pizza is left. First to 12 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Leftover Pizza', play: 'A pizza box opens for a moment. Guess what percent of the pizza is left. The closer you are, the more points: exactly right scores {pExact}, within {bNear} point {pNear}, within {b1} points {p1}, within {b2} points {p2}, within {b3} points {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12V3a9 9 0 1 0 9 9z"/><path d="M8 10h.01M9 16h.01M15 16h.01"/></svg>';
export const TUNE = eyeTune({ unit: 'percent points', b: [2, 5, 11], max: 40, step: 1, err: [7.8, 5.2, 3.4], top: { exact: 10, near: 1, pts: 7 }, goal: 12, more: [
  { k: 'look', label: 'How long the box is open (ms)', def: 1200, min: 200, max: 4000, step: 100, group: 'Timing' },
] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/leftover).
export const lineupBlurb = 'A half-eaten pizza flashes up. What percent is left in the box? Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
