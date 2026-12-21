export const info = { name: 'Minus One', hint: 'Pick your hands, then keep one to win the showdown' };
export const release = 'admin';
export const minVersion = '1.48.0';
export const category = 'brain';
export const placeholder = false;
export const superChaos = false;
export const format = 'race';
export const lineupBlurb = 'Throw two hands against the computer, then keep one. Race the other player to the target score.';
export const luckSkill = 3;
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 15V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v7l2-2q4-2 3 2l-5 8H8Z"/><path d="M8 15h5"/></svg>';
export const explainer = { name: 'Minus One', play: 'Secretly choose {hands} hands. {repeatText}The computer throws too. See both sets, then keep one of your hands. The computer has already secretly chosen its keep. Rock beats scissors, scissors beat paper, paper beats rock. {tieText}', win: 'Beat the computer to score a point. Each player faces the computer on their own turn.{bonusText} First to {goal} {pointText} takes the square.' };
export const explainVars = v => ({
  repeatText: v.identical === 'off' ? 'Use different signs. ' : 'You can repeat a sign. ',
  tieText: v.tie === 'replay' ? 'A tie lets you choose again once if a winner is possible.' : 'Ties score nothing. Throw fresh hands.',
  bonusText: v.bonus === 'on' ? ' Earn one extra point if your winning hand had fewer wins minus losses against their throw than another of your hands.' : '',
  pointText: v.goal === 1 ? 'point' : 'points'
});
export const AI_LEVELS = { miss: false };
export const TUNE = [
  { k: 'goal', label: 'Points to win', def: 3, min: 1, max: 5, step: 1, group: 'Rules' },
  { k: 'hands', label: 'Hands per player (3 for Minus Two)', def: 2, min: 2, max: 3, step: 1, group: 'Rules' },
  { k: 'tie', label: 'Ties (replay the keep once or score nothing and throw again)', def: 'nothing', opts: ['nothing', 'replay'], group: 'Rules' },
  { k: 'identical', label: 'Allow identical hands', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'bonus', label: 'Extra point for winning with a weaker hand', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'speed', label: 'Reveal duration (ms)', def: 1400, min: 600, max: 2400, step: 100, group: 'Timing' },
  { k: 'skill', label: 'Computer opponent skill', def: 'normal', opts: ['easy', 'normal', 'hard'], group: 'Computer' },
  { k: 'unique', label: 'Chance to favor a sign missing from their throw (%)', def: 15, min: 0, max: 100, step: 5, group: 'Computer: Normal' },
  { k: 'hardRandom', label: 'Random-hand chance when keeping (%)', def: 10, min: 0, max: 100, step: 5, group: 'Computer: Hard' }
];
