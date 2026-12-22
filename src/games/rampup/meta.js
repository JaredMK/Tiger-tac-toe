// Ramp Up: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Ramp Up', hint: 'Tilt the ramp to the angle asked for. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Ramp Up', play: 'You are asked for an angle. Drag the skate ramp until it looks right, with no numbers to help, then send the skater. The closer you are, the more points: within {b1}° scores {p1}, within {b2}° {p2}, within {b3}° {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h16V7z"/><path d="M8 9l5-4M8 9.500h.01M13 5.500h.01"/></svg>';
export const TUNE = eyeTune({ unit: 'degrees', b: [1.5, 4, 9], max: 45, err: [6, 4, 2.6] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/rampup).
export const lineupBlurb = 'Tilt a skate ramp to the angle asked for, by eye alone, then watch the jump. Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
