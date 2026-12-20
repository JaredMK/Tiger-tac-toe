// Mystery Face: its names, its "?" explainer, its icon, its release default and its settings.

export const info = { name: 'Mystery Face', hint: 'Ask about features, flip down faces and guess your mystery person first' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.49.0';   // the oldest client version that has this game (core/client.js)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const placeholder = false;   // never on a new state's placeholder board (games/index.js PLACE_TYPES): the seeded deals stay as they were
export const explainer = { name: 'Mystery Face', play: 'You each have a different board of {faces} faces and a hidden mystery person. On your turn, ask about one feature or guess a face. A yes or no answer flips down faces that do not fit. A wrong guess flips down that face and ends your turn.', win: 'First to guess their own mystery person correctly wins the square. One face left? You still need to guess it.' };
export function explainerFor(mini) {
  if (!mini || mini.v >= 2) return null;
  return { name: 'Mystery Face', play: 'Tap a face to guess it. ' + (CLUE[mini.clue] || CLUE.which) + ' Use the clues to narrow it down.' + (mini.sep ? ' You each have your own mystery face.' : ' One mystery face for both. Every clue shows for both.'), win: 'First to guess their mystery face wins.' };
}
const CLUE = { which: 'Each of its features gets a tick if the mystery face has the same one, a cross if not.', one: 'You are shown one feature it shares with the mystery face, or that it shares none.', count: 'You are told how many of its features the mystery face shares.' };
export const explainVars = v => ({ clueText: CLUE[v.clue] || CLUE.which, boardText: v.boards === 'shared' ? ' One mystery face for both: every clue shows for both.' : ' You each have your own mystery face.' });
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M5 9c2-5 12-5 14 0"/><path d="M10.200 16.500c.300-1.600 2.700-2.400 2.800-4 .100-1.800-2.500-2.200-3-.500"/><path d="M12 19.200v.100" stroke-width="2.800"/></svg>';
// Its settings (the admin's Games page; core/tune.js): how many faces are on the board, how many features tell them
// apart, how many kinds each feature comes in, and a mystery face each or one for both.
// The computer asks useful questions. Hard splits the remaining faces evenly, Normal chooses near the best split,
// and Easy varies its question. A slip chooses a less useful question or a late guess. Legacy clue squares retain their old behavior.
export const AI_LEVELS = { miss: { easy: 70, normal: 30 } };
export const TUNE = [
  { k: 'faces', label: 'Faces on the board', def: 16, min: 9, max: 20, step: 1, group: 'Board' },
  { k: 'traits', label: 'Features (hat, eyes, mouth, colour, collar)', def: 5, min: 3, max: 5, step: 1, group: 'Legacy squares' },
  { k: 'vals', label: 'Kinds of each old feature', def: 3, min: 2, max: 4, step: 1, group: 'Legacy squares' },
  { k: 'clue', label: 'Clue (which: a tick or cross on each feature; one: one feature in common; count: how many match)', def: 'which', opts: ['which', 'one', 'count'], group: 'Legacy squares' },
  { k: 'boards', label: 'Mystery faces (separate: one each; shared: one for both)', def: 'separate', opts: ['separate', 'shared'], group: 'Legacy squares' },
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/faces): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Ask about one feature, flip down faces that do not fit, then guess your mystery person before the other player.';
export const luckSkill = 4;
export const format = 'race';
