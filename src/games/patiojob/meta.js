// Patio Job: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Patio Job', hint: 'Guess how many tiles cover the patio. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Patio Job', play: 'You see one tile and a patio of an odd shape. Guess how many tiles it takes to cover it. The closer you are, the more points: within {b1}% scores {p1}, within {b2}% {p2}, within {b3}% {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h12v6h6v10H8v-5H3zM3 10h12M9 4v6M8 15h13M15 10v10"/></svg>';
export const TUNE = eyeTune({ unit: '% of the answer', b: [4, 11, 24], max: 80, step: 1, err: [16.5, 11, 7.2] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/patiojob).
export const lineupBlurb = 'One tile, one oddly shaped patio. How many tiles will cover it? Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
