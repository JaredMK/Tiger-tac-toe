// Tippy Tray: its names, its "?" explainer, its icon, its release default and its settings (games/shared/eye.js has the ones
// every judge-by-eye game shares).
import { eyeTune, eyeVars } from '../shared/eye.js';

export const info = { name: 'Tippy Tray', hint: 'Find the spot that balances. First to 10 points wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.58.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): time to look and to settle on a guess
export const explainer = { name: 'Tippy Tray', play: 'A waiter has to hold a lopsided pudding on one finger. Drag the finger to where the tray will balance, then let go. The closer you are, the more points: within {b1}% of the tray scores {p1}, within {b2}% of the tray {p2}, within {b3}% of the tray {p3}.', win: 'First to {goal} points.{evenText}' };
export const explainVars = eyeVars;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h18M5 13c0-5 3-3 5-7s5 0 6 2 3 2 3 5M12 21v-5l-1.500 1.500M12 16l1.500 1.500"/></svg>';
export const TUNE = eyeTune({ unit: '% of the tray', b: [1.5, 4, 9], max: 40, err: [6, 4, 2.6] });
export const AI_LEVELS = { miss: false };   // no mistake settings: its levels differ by how far off their guesses are
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/tippytray).
export const lineupBlurb = 'Hold a lopsided pudding on one finger. Find the spot where the tray balances. Closest scores most.';
export const luckSkill = 4;
export const format = 'race';
