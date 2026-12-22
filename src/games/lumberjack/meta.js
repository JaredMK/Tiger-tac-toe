// Lumberjack: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Lumberjack', hint: 'Saw the log at the share asked for. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.55.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Lumberjack', play: 'You are asked for a share of the log, like 3/8 or 62%. Drag the saw to that spot, measuring from the left end, then cut. The closer you are, the more points: within {b1}% of the log scores {p1}, within {b2}% of the log {p2}, within {b3}% of the log {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h18v6H3zM9 13v6"/><path d="M8 3l12 5-1.500 2.500L7 5zM8 5l.500 2M11 6.500l.500 2M14 8l.500 2"/></svg>';
export const TUNE = eyeTune({ unit: '% of the log', b: [1, 2.5, 5.5], max: 30, err: [3.8, 2.5, 1.6] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/lumberjack).
export const lineupBlurb = 'Saw a log at exactly 3/8, or 62%, of its length with no ruler. Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
