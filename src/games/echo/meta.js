// Echo: its names, its "?" explainer, its icon and its release default.

export const info = { name: 'Echo',         hint: 'Pick how long a pattern you can tap back' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // (1.66.0: the bet, v 2, December 2026); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const superChaos = false;   // never in Super Chaos (a turn is a bet, then the attempt)
export const explainer = { name: 'Echo', play: 'Pick how many steps you can repeat, {minBet} to {maxBet}. Watch the pattern once, then tap it back.', win: 'Get it right and you score that many points. Make a mistake and you get no points. First to {target} points.' };
export const AI_LEVELS = { miss: false };   // (its levels are its bets and how often it repeats a pattern right)
export const icon = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2" opacity=".3"/></svg>';
// Its settings (the admin's Mini-game Settings; core/tune.js).
export const TUNE = [
  { k: 'target', label: 'Points to win', def: 25, min: 10, max: 60, step: 1, group: 'Rules' },
  { k: 'minBet', label: 'Smallest bet (steps)', def: 4, min: 2, max: 8, step: 1, group: 'Rules' },
  { k: 'maxBet', label: 'Biggest bet (steps)', def: 15, min: 6, max: 20, step: 1, group: 'Rules' },
  { k: 'step', label: 'Pattern pace (ms a step)', def: 450, min: 350, max: 700, step: 50, group: 'Timing' },
  { k: 'aiPassEasy', label: 'Easy: repeats the smallest bet right (%)', def: 85, min: 10, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiDropEasy', label: 'Easy: less often for each step more (%)', def: 8, min: 0, max: 20, step: 1, group: 'Computer: Easy' },
  { k: 'aiWildEasy', label: 'Easy: bets up to this many steps off its best bet', def: 4, min: 0, max: 8, step: 1, group: 'Computer: Easy' },
  { k: 'aiPass', label: 'Normal: repeats the smallest bet right (%)', def: 94, min: 10, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiDrop', label: 'Normal: less often for each step more (%)', def: 7, min: 0, max: 20, step: 1, group: 'Computer: Normal' },
  { k: 'aiWild', label: 'Normal: bets up to this many steps off its best bet', def: 2, min: 0, max: 8, step: 1, group: 'Computer: Normal' },
  { k: 'aiPassHard', label: 'Hard: repeats the smallest bet right (%)', def: 100, min: 10, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiDropHard', label: 'Hard: less often for each step more (%)', def: 5, min: 0, max: 20, step: 1, group: 'Computer: Hard' },
  { k: 'aiWildHard', label: 'Hard: bets up to this many steps off its best bet', def: 0, min: 0, max: 8, step: 1, group: 'Computer: Hard' },
];
export const realTime = true;   // its move plays back in real time (a run, a recording, a timed round): never sped up past the replay's own speed (core/timer.js moveRate)
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/echo): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Pick how long a pattern you can tap back. Get it right for points. A mistake gets no points.';
export const luckSkill = 4;
export const format = 'race';
