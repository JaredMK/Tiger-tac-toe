// Thin Ice: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Thin Ice', hint: 'Slide your penguin a step, then smash a tile. Trap the other penguin' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.66.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const superChaos = false;   // one shared sheet, a step and a smash a turn: Classic only
export const explainer = { name: 'Thin Ice', play: 'Slide your penguin one step, {stepText}. Then smash any ice tile with no penguin on it.{meltText}', win: 'Trap the other penguin: when it has no step left, you win. Careful: trap yourself and they win.' };
export const explainVars = v => ({ stepText: v && v.steps === 'orth' ? 'up, down or sideways' : 'any direction', meltText: v && v.melt === 'on' ? ' The tile you leave sinks too.' : '' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15l4-3 5 1 5-3 4 3-2 6H5z"/><path d="M10 13l1.500 3-2 2M15 12.500l-1 2.500"/><ellipse cx="12" cy="6" rx="2.800" ry="3.500" fill="currentColor"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (levelTune): a step and a smash at random.
export const AI_LEVELS = { miss: { easy: 28, normal: 12, hard: 18 }, think: { normal: 200, hard: 400 } };
export const TUNE = [
  { k: 'size', label: 'Ice sheet size (tiles a side)', def: 5, min: 4, max: 6, step: 1, group: 'Board' },
  { k: 'holes', label: 'Tiles already gone at the start (in mirrored pairs, never beside a penguin)', def: 8, min: 0, max: 10, step: 2, group: 'Board' },
  { k: 'steps', label: 'A penguin\'s step: any direction (king) or up, down and sideways only (orth)', def: 'king', opts: ['king', 'orth'], group: 'Rules' },
  { k: 'melt', label: 'The tile a penguin leaves sinks too', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'aiLookEasy', label: 'Turns it looks ahead (1 its best move as the sheet stands)', def: 1, min: 1, max: 4, step: 1, group: 'Computer: Easy' },
  { k: 'aiLooseEasy', label: 'How loosely it judges moves (0 always its best; more: weaker)', def: 4, min: 0, max: 20, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiLookNormal', label: 'Turns it looks ahead (1 its best move as the sheet stands)', def: 1, min: 1, max: 4, step: 1, group: 'Computer: Normal' },
  { k: 'aiLooseNormal', label: 'How loosely it judges moves (0 always its best; more: weaker)', def: 1.5, min: 0, max: 20, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiLookHard', label: 'Turns it looks ahead (1 its best move as the sheet stands)', def: 2, min: 1, max: 4, step: 1, group: 'Computer: Hard' },
  { k: 'aiLooseHard', label: 'How loosely it judges moves (0 always its best; more: weaker)', def: 0, min: 0, max: 20, step: 0.5, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/thinice).
export const lineupBlurb = 'Two penguins, one ice sheet. Slide a step, smash a tile, and trap the other penguin.';
export const luckSkill = 5;
export const format = 'shared';
