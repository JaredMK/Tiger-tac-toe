// Flood: its names, its "?" explainer, its icon and its release default.

export const info = { name: 'Flood',        hint: 'Pick a color. What the blob grabs is yours. First to 18' };
export const release = 'admin';   // the default (the admin's dashboard can change it)
export const minVersion = '1.6.0';   // (1.6.0: the first version with its rules as they are now, December 2026 audit; was 1.0.0); the oldest client version that has this game (core/client.js: Find Match and friend rooms deal it only when both players' clients do)
export const category = 'brain';   // the game's kind, shown in its "?" explainer: 'luck', 'skill' or 'brain'
export const explainer = { name: 'Flood', play: 'Pick a color. The blob grows into it, and every square it grabs is yours.{growText}', win: 'Get {goal} squares first.' };   // ({goal}: its setting, TUNE below, held to the grid; {growText}: explainVars)
// Its own words from its settings (ui/explainer.js fillTune): the target as the grid holds it (rules.js floodGoalMax), and a
// sentence while only colors that grow the blob may be picked.
export const explainVars = v => { const n = Math.round(Number(v.size)) || 6; return { goal: Math.min(Number(v.goal) || 18, Math.ceil((n * n - 1) / 2)), growText: v.growOnly === 'on' ? ' Only a color that grows the blob can be picked.' : '' }; };
export const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M3 3h9v5h5v6h4v7H3z" fill="currentColor" fill-opacity=".35"/><path d="M3 3h18v18H3z"/></svg>';
// Its settings (the admin's Mini-game Settings; core/tune.js). The target is held to just over half the grid's cells
// outside the start (18 of 35 on 6x6; rules.js floodGoalMax), so one player always gets there.
export const TUNE = [
  { k: 'size', label: 'Grid size (cells per side: a new square is this many by this many)', def: 6, min: 4, max: 8, step: 1, group: 'Board' },
  { k: 'colors', label: 'Colors', def: 5, min: 3, max: 5, step: 1, group: 'Board' },
  { k: 'goal', label: 'Squares to win (held to just over half the grid: 8 on 4x4, 12 on 5x5, 18 on 6x6, 24 on 7x7, 32 on 8x8)', def: 18, min: 6, max: 32, step: 1, group: 'Rules' },
  { k: 'growOnly', label: 'Only colors that grow the blob can be picked', def: 'off', opts: ['off', 'on'], group: 'Rules' },
  { k: 'replyEasy', label: 'How much it minds the grab it leaves you (%)', def: 0, min: 0, max: 100, step: 10, group: 'Computer: Easy' },
  { k: 'reply', label: 'How much it minds the grab it leaves you (%)', def: 60, min: 0, max: 100, step: 10, group: 'Computer: Normal' },   // (Hard: the solved game where it can be solved)
];
// Its Game lineup card's back (ui/lineup.js; the admin's Lineup card overrides them, config/lineup/flood): what it is and how to win, where it sits from luck (1) to skill (5), and race (each their own) or shared (head-to-head).
export const lineupBlurb = 'Pick a color and your blob grows into it. Every square it grabs is yours. Grab enough first.';
export const luckSkill = 4;
export const format = 'shared';
// The computer's levels (core/tune.js levelTune): its mistakes by level (Hard: none, December 2026).
export const AI_LEVELS = { miss: { easy: 20, normal: 6 } };
