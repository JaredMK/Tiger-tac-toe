// Rock Paper Scissors: its names, its "?" explainer, its icon, its release default and its settings.
import { AGAIN_TUNE } from '../../core/tune.js';

export const info = { name: 'Rock Paper Scissors', hint: 'Throw against the house. First to 3 wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.17.0';   // (1.17.0: the first version with its rules as they are now, December 2026 audit; was 1.15.0); the oldest client version that has this game (core/client.js; 1.15.0: the house throws at random, no deck)
export const category = 'luck';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const explainer = { name: 'Rock Paper Scissors', play: 'Pick rock, paper or scissors{versus}. Tie? Throw again.{goAgain}', win: 'Win {goal} throws.' };
// The explainer's words for who throws against you (the square's own mode: two on one phone always play random).
export const explainVars = v => ({ versus: v.throws === 'pick' ? '. Each turn you also set, hidden, the throw the other player meets on their next go' : ' against the house' });
// {goAgain} in the explainer: the text below while "Go again on success" is on (AGAIN_TUNE), the other while off (ui/explainer.js fillTune).
export const goAgainText = { on: ' Win? Go again.', off: '' };
// Its settings (the admin's Mini-game Settings; core/tune.js): read with tune(mini). The wins to take the square.
// December 2026, the house at random (tests/sim/rps.sim.js): first to 3 is 4.4 turns each (the winner 4.7), the first mover
// 55.6%; first to 2, 2.7 turns, 58.6%; first to 4, 6.2 turns, 54.6%.
export const TUNE = [
  AGAIN_TUNE,
  { k: 'goal', label: 'Wins to take the square', def: 3, min: 1, max: 6, step: 1, group: 'Rules' },
  { k: 'throws', label: 'Opponent throw mode (random: the house throws at random, as before; pick: each player sets, hidden, the throw the other plays against next)', def: 'random', opts: ['random', 'pick'], group: 'Rules' },
];
// The icon: a fist and a pair of scissors (drawn).
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5c0-1.4 1-2.3 2.2-2.3h3.6c1.3 0 2.2 1 2.2 2.2v3.4c0 2.4-1.8 4.2-4.2 4.2h-.6c-1.8 0-3.2-1.4-3.2-3.2z"/><path d="M5.6 7.2V5.9M7.6 7.2V5.6M9.6 7.4V6"/><circle cx="16" cy="16.6" r="2"/><circle cx="20.2" cy="16.6" r="2"/><path d="M16.9 14.9 21 5.5M19.3 14.9 15.2 5.5"/></svg>';
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/rps): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Throw rock, paper or scissors against the house. Win enough throws first.';
export const luckSkill = 1;
export const format = 'race';

// The computer's levels (core/tune.js levelTune): pure luck: the house throws at random, so no throw is better than
// another and no level can play better (ai.js throws at random at every level); no mistake rate; each level keeps its
// thinking time (feel only).
export const AI_LEVELS = { miss: false };
