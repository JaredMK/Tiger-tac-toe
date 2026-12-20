'use strict';
// Rebuild the read-only review after all six assigned reports are present.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'inventory.json'), 'utf8'));
const verdicts = new Set(['fix', 'improve', 'keep', 'investigate']);
const priorities = new Set(['high', 'medium', 'low']);
const confidence = new Set(['confirmed', 'likely', 'proposal']);
const reports = [], keys = new Set();
for (let group = 1; group <= 6; group++) {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, `group-${group}.json`), 'utf8'));
  const expected = inventory.games.filter(g => g.group === group).map(g => g.id);
  if (!Array.isArray(rows) || rows.length !== expected.length || new Set(rows.map(g => g.id)).size !== rows.length || rows.some(g => !expected.includes(g.id))) throw Error(`Group ${group} coverage differs from inventory`);
  for (const game of rows) {
    if (!verdicts.has(game.verdict) || !game.summary || !Array.isArray(game.verified) || !game.verified.length || !Array.isArray(game.findings)) throw Error(`Incomplete review for ${game.id}`);
    for (const f of game.findings) {
      if (!f.key || keys.has(f.key) || !priorities.has(f.priority) || !confidence.has(f.confidence) || !f.title || !f.problem || !f.recommendation || !f.verification || !Array.isArray(f.evidence) || !f.evidence.length || typeof f.needsDecision !== 'boolean') throw Error(`Invalid finding for ${game.id}`);
      keys.add(f.key);
    }
    reports.push(game);
  }
}
const games = inventory.games.map(meta => ({ ...meta, ...reports.find(g => g.id === meta.id) }));
const all = games.flatMap(g => g.findings.map(f => ({ ...f, game: g.id })));
const checked = JSON.parse(fs.readFileSync(path.join(__dirname, 'verification.json'), 'utf8'));
const chosen = checked.priorityKeys.map(key => {
  const f = all.find(f => f.key === key);
  if (!f) throw Error(`Unknown priority ${key}`);
  return { key, title: `${games.find(g => g.id === f.game).name} — ${f.title}` };
});
const report = {
  baseline: inventory.baseline,
  reviewedAt: checked.reviewedAt,
  model: 'Six GPT-6.3 Astra reviewers, high reasoning effort, with coordinator review',
  scope: [
    `All ${games.length} registered games were reviewed, including ${games.filter(g => g.retired).length} retained for older matches. Rules, computer play, views, settings, replay and existing tests were inspected. Each game lists its evidence and remaining verification.`,
    'Release labels are code defaults. Production Admin switches and live match records were not inspected. A game labelled Admin may be enabled in your live lineup.',
    'Confirmed findings have local reproductions or direct source evidence. Their live impact depends on which games and settings are enabled. Likely issues and gameplay proposals are labelled separately. A confirmed finding may apply only to a named Admin setting or variant. The condition is stated in the finding.',
    ...checked.summary,
    'The audit did not change gameplay or release switches. Phone temperature, thermal throttling, Apple audio behavior and real cellular latency still require an iPhone session. The review is not exhaustive testing of every possible state or Admin combination.'
  ],
  verification: checked,
  priorities: chosen,
  games
};
fs.writeFileSync(path.join(root, 'docs/minigame-audit.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`${games.length} games, ${all.length} findings, ${keys.size} unique finding keys`);
