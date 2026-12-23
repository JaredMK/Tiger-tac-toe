// Mole Bonk: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Mole Bonk', hint: 'Bonk the moles wearing your mark. Leave the other player\'s alone. First to 10 wins' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.38.0';   // the oldest client version that has this game (core/client.js)
export const category = 'skill';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const realTime = true;   // its move is a timed round (core/timer.js moveRate)
export const superChaos = false;
export const explainer = { name: 'Mole Bonk', play: 'A turn is one round of {secs} seconds. Moles pop up wearing a mark: bonk the ones wearing yours for a point each. Bonk one wearing the other player\'s mark and the point is theirs.{bombText}', win: 'First to {target} points.' };
export const explainVars = v => ({ bombText: v.bombs === 'on' ? ' Bonk a bomb mole and your round ends there.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 19v-6a5 5 0 0 1 10 0v6"/><path d="M3.500 19h17"/><circle cx="10" cy="12.500" r=".6" fill="currentColor"/><circle cx="14" cy="12.500" r=".6" fill="currentColor"/><path d="M11 16h2"/><path d="M15.500 6.500l4-3.500M18 2l3 3"/></svg>';
// Its settings (the admin's Games page; core/tune.js). Board: the holes. Rules: the target, the bomb mole's switch and
// the spawn shares (the MOVER'S own moles, the other player's, bombs: the same for X and for O; a round's moles are
// dealt from a bag holding exactly these shares, rules.js moleBag). Timing: the round's length, how often a mole comes
// up and how much that varies, how long one stays up and how much that varies, and the warning before it drops (the
// last part of its time up). Computer: by level, the share of its own moles it bonks, of the other player's it bonks
// by mistake, and of the bombs it strikes. Defaults by tests/sim/moles.sim.js.
export const TUNE = [
  { k: 'holes', label: 'Holes', def: 6, min: 3, max: 9, step: 1, group: 'Board' },
  { k: 'target', label: 'Points to take the square', def: 10, min: 3, max: 40, step: 1, group: 'Rules' },
  { k: 'bombs', label: 'Bomb moles (a bonked one ends your round there)', def: 'on', opts: ['off', 'on'], group: 'Rules' },
  { k: 'wOwn', label: 'Spawn share: your own moles', def: 5, min: 1, max: 20, step: 1, group: 'Rules' },
  { k: 'wOpp', label: 'Spawn share: the other player\'s moles', def: 4, min: 0, max: 20, step: 1, group: 'Rules' },
  { k: 'wBomb', label: 'Spawn share: bomb moles (when on)', def: 1, min: 0, max: 20, step: 1, group: 'Rules' },
  { k: 'secs', label: 'Round length (s)', def: 8, min: 5, max: 25, step: 1, group: 'Timing' },
  { k: 'gap', label: 'A mole comes up every (ms)', def: 1000, min: 300, max: 3000, step: 50, group: 'Timing' },
  { k: 'jitter', label: 'Spawn timing randomness (% of the interval)', def: 60, min: 0, max: 100, step: 5, group: 'Timing' },
  { k: 'up', label: 'A mole stays up (ms)', def: 1000, min: 400, max: 3000, step: 50, group: 'Timing' },
  { k: 'upJitter', label: 'Stay-up randomness (%)', def: 30, min: 0, max: 80, step: 5, group: 'Timing' },
  { k: 'tell', label: 'Warning before it drops (ms)', def: 320, min: 0, max: 1000, step: 20, group: 'Timing' },
  { k: 'aiHit', label: 'Own moles bonked (%)', def: 62, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiOops', label: 'Other player\'s moles bonked by mistake (%)', def: 14, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiBomb', label: 'Bombs struck (%)', def: 18, min: 0, max: 100, step: 1, group: 'Computer: Normal' },
  { k: 'aiHitHard', label: 'Own moles bonked (%)', def: 69, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiOopsHard', label: 'Other player\'s moles bonked by mistake (%)', def: 11, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiBombHard', label: 'Bombs struck (%)', def: 14, min: 0, max: 100, step: 1, group: 'Computer: Hard' },
  { k: 'aiHitEasy', label: 'Own moles bonked (%)', def: 52, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiOopsEasy', label: 'Other player\'s moles bonked by mistake (%)', def: 20, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
  { k: 'aiBombEasy', label: 'Bombs struck (%)', def: 24, min: 0, max: 100, step: 1, group: 'Computer: Easy' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/moles).
export const lineupBlurb = 'Moles pop up wearing a mark. Bonk yours for points; bonk the other player\'s and you help them. Reach the target first.';
export const luckSkill = 4;
export const format = 'race';
