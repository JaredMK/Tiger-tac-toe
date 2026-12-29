// Top Cup: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Top Cup', hint: 'Three in a row with cups that nest: a bigger cup covers a smaller one' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.75.0';   // the oldest client version that has this game (core/client.js; 1.75.0: cups stay where they are put)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Top Cup', play: 'Put a cup on an empty spot, or over any smaller cup, yours or theirs. Only the top cup counts.{liftText}', win: 'Get three of your cups on top in a row.{giftText} {drawText}' };
// Its own words for the explainer, from its settings (ui/explainer.js fillTune).
export function explainVars(v) {
  const lift = !v || v.move !== 'off';
  return { liftText: lift ? ' You may move one of your cups already on the board instead, which uncovers what was under it.' : '', giftText: lift ? ' Careful: uncover three of theirs in a row and they win.' : '', drawText: lift ? `No winner after ${Number(v && v.maxTurns) || 12} moves each is a draw.` : 'If neither player has a cup that fits, it\'s a draw.' };
}
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h12l2.500 14h-17z"/><path d="M9.500 12h5l1.200 8h-7.400z" fill="currentColor"/><path d="M5 6h14"/></svg>';
// Its settings (the admin's Games page; core/tune.js). The computer's mistakes (core/tune.js levelTune): any legal move.
export const AI_LEVELS = { miss: { easy: 30, normal: 15, hard: 10 }, think: { normal: 200, hard: 400 } };
export const TUNE = [
  { k: 'sizes', label: 'Cup sizes', def: 3, min: 2, max: 4, step: 1, group: 'Rules' },
  { k: 'each', label: 'Cups of each size, per player', def: 2, min: 1, max: 3, step: 1, group: 'Rules' },
  { k: 'move', label: 'Moving a cup already on the board (on: two turns in a row can force the square)', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'maxTurns', label: 'Moves each before a draw', def: 12, min: 6, max: 30, step: 1, group: 'Rules' },
  { k: 'peek', label: 'Show the cups underneath (a small tag on the top cup)', def: 'off', opts: ['off', 'on'], group: 'Board' },
  { k: 'aiLookEasy', label: 'Moves it looks ahead (1 its best move as the board stands)', def: 1, min: 1, max: 5, step: 1, group: 'Computer: Easy' },
  { k: 'aiBlockEasy', label: 'Blocks a row you could finish next move', def: 'on', opts: ['off', 'on'], group: 'Computer: Easy' },
  { k: 'aiLooseEasy', label: 'How loosely it judges moves (0 always its best; more: more variety, weaker)', def: 8, min: 0, max: 20, step: 0.5, group: 'Computer: Easy' },
  { k: 'aiLookNormal', label: 'Moves it looks ahead (1 its best move as the board stands)', def: 1, min: 1, max: 5, step: 1, group: 'Computer: Normal' },
  { k: 'aiBlockNormal', label: 'Blocks a row you could finish next move', def: 'on', opts: ['off', 'on'], group: 'Computer: Normal' },
  { k: 'aiLooseNormal', label: 'How loosely it judges moves (0 always its best; more: more variety, weaker)', def: 2, min: 0, max: 20, step: 0.5, group: 'Computer: Normal' },
  { k: 'aiLookHard', label: 'Moves it looks ahead (1 its best move as the board stands)', def: 3, min: 1, max: 5, step: 1, group: 'Computer: Hard' },
  { k: 'aiBlockHard', label: 'Blocks a row you could finish next move', def: 'on', opts: ['off', 'on'], group: 'Computer: Hard' },
  { k: 'aiLooseHard', label: 'How loosely it judges moves (0 always its best; more: more variety, weaker)', def: 1, min: 0, max: 20, step: 0.5, group: 'Computer: Hard' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/topcup).
export const lineupBlurb = 'Three in a row with nesting cups. Cover their small cups with your bigger ones and line up three on top.';
export const luckSkill = 5;
export const format = 'shared';
