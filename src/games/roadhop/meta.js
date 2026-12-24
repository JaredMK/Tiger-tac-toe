// Road Hop: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Road Hop', hint: 'Hop across the road, pick up your tokens, dodge the cars. First to bank 3 wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it): Admin only on every platform
export const minVersion = '1.39.0';   // the oldest client version that has this game (core/client.js)
export const turnSecs = 60;   // an online turn's time in this game (core/timer.js turnSecs): 60 seconds, against the match's 30
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // (a timed attempt after Go: Classic only)
export const realTime = true;   // its move plays back in real time (an attempt): never sped up past the replay's own speed (core/timer.js moveRate)
export const explainer = { name: 'Road Hop', play: 'A turn is one crossing, and you have {maxSecs} seconds to make it. {hopText} Hop onto the tokens with your mark to pick them up, and reach the far side to bank them. A car, a token with the other player\'s mark, or running out of time ends your turn and you drop what you carry.', win: 'First to bank {target} tokens.' };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h20M2 16h20"/><path d="M5 12h3M11 12h3M17 12h3" stroke-dasharray="3 3"/><rect x="13" y="9.500" width="7" height="5" rx="1.500" fill="currentColor" fill-opacity=".35"/><circle cx="7" cy="19.500" r="2.200" fill="currentColor"/><path d="M7 17V5.500M4.500 8L7 5.500 9.500 8"/></svg>';
// Its settings (the admin's Games page; core/tune.js): the tokens that take the square, the cars' speed, the lanes,
// the cars a lane, the tokens lying on a road (the player's own and the other player's), an attempt's time, and the
// computer's hand by level (rules.js rhHand): how often it misjudges a hop, how greedy it is for a second and third
// token, and how far past a hop it looks for a car.
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'target', label: 'Tokens to bank to take the square', def: 3, min: 1, max: 8, step: 1, group: 'Rules' },
  { k: 'speed', label: 'Car speed (%)', def: 100, min: 40, max: 220, step: 5, group: 'Rules' },
  { k: 'lanes', label: 'Lanes', def: 5, min: 3, max: 7, step: 1, group: 'Board' },
  { k: 'cars', label: 'Cars a lane', def: 3, min: 1, max: 3, step: 1, group: 'Board' },
  { k: 'ownTokens', label: 'Your own tokens on your road', def: 2, min: 1, max: 4, step: 1, group: 'Board' },
  { k: 'oppTokens', label: 'The other player\'s tokens on your road', def: 3, min: 0, max: 6, step: 1, group: 'Board' },
  { k: 'controls', label: 'Controls (swipe: tap to hop forward, swipe sideways or back; pad: arrow buttons)', def: 'swipe', opts: ['pad', 'swipe'], group: 'Rules' },
  { k: 'maxSecs', label: 'Attempt time limit (s)', def: 12, min: 6, max: 40, step: 1, group: 'Timing' },
  { k: 'aiLapse', label: 'Misjudges a hop (%)', def: 22, min: 0, max: 60, step: 1, group: 'Computer: Normal' },
  { k: 'aiGreed', label: 'Goes for another token (%)', def: 30, min: 0, max: 100, step: 5, group: 'Computer: Normal' },
  { k: 'aiLook', label: 'Plans ahead (hops)', def: 6, min: 0, max: 30, step: 1, group: 'Computer: Normal' },
  { k: 'aiLapseHard', label: 'Misjudges a hop (%)', def: 10, min: 0, max: 60, step: 1, group: 'Computer: Hard' },
  { k: 'aiGreedHard', label: 'Goes for another token (%)', def: 60, min: 0, max: 100, step: 5, group: 'Computer: Hard' },
  { k: 'aiLookHard', label: 'Plans ahead (hops)', def: 14, min: 0, max: 30, step: 1, group: 'Computer: Hard' },
  { k: 'aiLapseEasy', label: 'Misjudges a hop (%)', def: 32, min: 0, max: 60, step: 1, group: 'Computer: Easy' },
  { k: 'aiGreedEasy', label: 'Goes for another token (%)', def: 15, min: 0, max: 100, step: 5, group: 'Computer: Easy' },
  { k: 'aiLookEasy', label: 'Plans ahead (hops)', def: 3, min: 0, max: 30, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/roadhop): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
// The explainer's words for the controls the square was dealt with (December 2026: tap and swipe by default).
export const explainVars = v => ({ hopText: v.controls === 'pad' ? 'Tap the arrows to hop a square at a time.' : 'Tap anywhere to hop forward. Swipe to hop sideways or back.' });
export const lineupBlurb = 'Hop across traffic, grab your tokens and bank them on the far side. Mostly skill: your timing, your nerve.';
export const luckSkill = 4;
export const format = 'race';
