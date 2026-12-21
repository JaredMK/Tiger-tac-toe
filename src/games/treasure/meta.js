export const info = { name: 'Treasure Keys', hint: 'Tap a key to try the lock' };
export const release = 'admin';
export const minVersion = '1.51.0';
export const category = 'luck';
export const placeholder = false;
export const superChaos = false;
export const format = 'shared';
export const lineupBlurb = 'One key opens the chest. Each wrong key disappears. Who will get the treasure?';
export const luckSkill = 1;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><circle cx="8" cy="8" r="5.5"/><circle cx="7" cy="7" r="1"/><path d="m12 12 9 9m-3-3 3-3m-6 0 2-2"/></svg>';
export const explainer = { name: 'Treasure Keys', play: 'On your turn, tap one of {keys} keys to try it. A wrong key breaks. Trying a key uses your turn, whether it opens the chest or not.', win: 'Find the one key that opens the chest. {lastText}' };
const legacyExplainer = { ...explainer, play: '{firstText} Take turns trying one of {keys} keys. Tap a key to try it. A wrong key breaks.' };
export const explainerFor = mini => mini && !(mini.v >= 2) ? legacyExplainer : null;
export const explainVars = v => ({
  firstText: v.first === 'random' ? 'The first picker is chosen at random.' : 'X picks first.',
  lastText: v.last === 'open' ? 'The last key opens it automatically for the next player.' : 'One key left? Draw! Start again with a new chest.'
});
// Pure luck. All levels take a short beat to choose, with no access to the answer.
export const AI_LEVELS = { miss: false, think: { easy: 350, normal: 350, hard: 350 } };
export const TUNE = [
  { k: 'keys', label: 'Number of keys', def: 10, min: 4, max: 12, step: 1, group: 'Board' },
  { k: 'first', label: 'Practice first picker (legacy chests also use this)', def: 'X', opts: ['X', 'random'], group: 'Rules' },
  { k: 'last', label: 'Last key (draw and reset, or open for the next player)', def: 'draw', opts: ['draw', 'open'], group: 'Rules' },
  { k: 'pool', label: 'Treasure pool (valuable excludes silly items)', def: 'all', opts: ['all', 'valuable'], group: 'Rules' },
  { k: 'suspense', label: 'Suspense length', def: 'normal', opts: ['short', 'normal', 'long'], group: 'Timing' }
];
