// Red Light Green Light. Distances are in steps, time settings in seconds except the wake warning.
export const info = { name: 'Red Light Green Light', hint: 'Hold to walk. Lift to freeze before the monster opens its eyes' };
export const release = 'admin';
export const minVersion = '1.47.0';
export const category = 'skill';
export const placeholder = false;
export const realTime = true;
export const superChaos = false;
export const turnSecs = 60;
export const explainer = { name: 'Red Light Green Light', play: 'Hold anywhere to walk. Lift to freeze. Twitches and sleepy peeks are harmless. When the monster wakes, freeze before its eyes open all the way. If it catches you moving, {penaltyText} Your turn ends when it wakes.', win: 'Reach the finish line first.{evenText}' };
export const explainVars = v => ({
  penaltyText: v.penalty === 'half' ? 'you lose half your distance.' : v.penalty === 'fixed' ? `you go back ${v.fixed} steps.` : 'you go back to the start.',
  evenText: v.even !== 'off' ? ' If you finish with an extra turn, your opponent gets one chance to tie. A tie resets the square.' : ''
});
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9Q2 8 3 3L9 6Q12 5 15 6L21 3Q22 8 19 9C26 25 -2 25 5 9Z M7 11Q9 13 10 11 M14 11Q15 13 17 11 M8 16L10 18 11 16H16"/></svg>';
export const lineupBlurb = 'Sneak past a snoring monster. Is that a sleepy twitch or is it waking up? Freeze in time or lose ground.';
export const luckSkill = 4;
export const format = 'race';
export const AI_LEVELS = { miss: false };
export const PRESETS = {
  Easy: { length: 90, speed: 7, sleepMin: 3, sleepMax: 5, telegraph: 450, freq: 'low', scare: 25 },
  Normal: { length: 100, speed: 7, sleepMin: 2, sleepMax: 5, telegraph: 300, freq: 'medium', scare: 50 },
  Hard: { length: 105, speed: 7, sleepMin: 2, sleepMax: 4.5, telegraph: 250, freq: 'high', scare: 85 }
};
const normal = PRESETS.Normal;
export const TUNE = [
  { k: 'length', label: 'Track length (steps)', def: normal.length, min: 20, max: 200, step: 5, group: 'Board' },
  { k: 'speed', label: 'Walk speed (steps per second)', def: normal.speed, min: 3, max: 20, step: 1, group: 'Board' },
  { k: 'sleepMin', label: 'Shortest sleep (seconds)', def: normal.sleepMin, min: 1, max: 10, step: 0.1, group: 'Timing' },
  { k: 'sleepMax', label: 'Longest sleep (seconds)', def: normal.sleepMax, min: 1, max: 10, step: 0.1, group: 'Timing' },
  { k: 'telegraph', label: 'Wake warning (ms)', def: normal.telegraph, min: 150, max: 800, step: 10, group: 'Timing' },
  { k: 'freq', label: 'Fake-out frequency', def: normal.freq, opts: ['none', 'low', 'medium', 'high'], group: 'Timing' },
  { k: 'scare', label: 'Fake-out scariness (%)', def: normal.scare, min: 0, max: 100, step: 5, group: 'Timing' },
  { k: 'wakeShadow', label: 'Wake shadow strength (%, 0 = off)', def: 100, min: 0, max: 100, step: 5, group: 'Visual' },
  { k: 'penalty', label: 'When caught', def: 'start', opts: ['start', 'half', 'fixed'], group: 'Rules' },
  { k: 'fixed', label: 'Steps lost with fixed penalty', def: 15, min: 2, max: 100, step: 1, group: 'Rules' },
  { k: 'even', label: 'Equal turns (allow one answer to tie)', def: 'on', opts: ['on', 'off'], group: 'Rules' },
  { k: 'skill', label: 'Computer skill (match uses the selected level)', def: 'match', opts: ['match', 'easy', 'normal', 'hard'], group: 'Computer' },
  { k: 'aiEasy', label: 'Reaction time (ms at a 300 ms warning)', def: 260, min: 100, max: 350, step: 5, group: 'Computer: Easy' },
  { k: 'aiNormal', label: 'Reaction time (ms at a 300 ms warning)', def: 235, min: 100, max: 350, step: 5, group: 'Computer: Normal' },
  { k: 'aiHard', label: 'Reaction time (ms at a 300 ms warning)', def: 200, min: 100, max: 350, step: 5, group: 'Computer: Hard' }
];
export const tuneCheck = v => Number(v.sleepMin) > Number(v.sleepMax) ? 'Shortest sleep cannot exceed longest sleep.' : null;
export const PRESET_NOTE = 'Presets change the track, timing and monster. The wake shadow, penalty, equal turns and computer settings stay as selected. Save to apply.';
