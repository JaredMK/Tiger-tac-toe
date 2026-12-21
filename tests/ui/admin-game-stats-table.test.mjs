// Game Stats keeps the game label visible while its wide tables scroll, and explains its sample.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as T from '../../src/admin/table.js';
import * as P from '../../src/admin/pages.js';
import * as X from '../../src/admin/metrics.js';
const require = createRequire(import.meta.url), W = require('../admin-world.js');

test('only tables opting in freeze their first column, without changing filters or CSV', () => {
  const cols = [{ k: 'name', label: 'Game', get: r => r.name }, { k: 'n', label: 'Count', get: r => r.n, num: true }];
  const rows = [{ name: 'Second', n: 1 }, { name: 'First', n: 2 }], state = T.newState({ sort: { k: 'n', dir: -1 }, open: true });
  const fixed = T.html('fixed', cols, rows, state, { stickyFirst: true });
  assert.match(fixed, /class="tb tbsticky"/);
  assert.match(fixed, /<tr class="tbf">/);
  assert.ok(fixed.indexOf('<td>First</td>') < fixed.indexOf('<td>Second</td>'));
  assert.equal(T.csvOf('fixed'), 'Game,Count\r\nFirst,2\r\nSecond,1\r\n');
  assert.doesNotMatch(T.html('ordinary', cols, rows, state), /tbsticky/);
});

test('both Game Stats tables freeze game names and define eligible-player exclusions and completed turns', () => {
  const S = X.scope(X.build(W.world(), W.NOW), { range: 'all' });
  const ctx = { S, names: { ttt: 'Tic-tac-toe', pig: 'Risky Rolls', c4: 'Four in a Row' }, released: () => true, versions: {}, ts: (_, def) => T.newState(def), drills: new Map() };
  const quality = P.gamesQuality(ctx), compare = P.gamesCompare(ctx);
  assert.match(quality, /class="tb tbsticky" data-tb="quality"/);
  assert.match(compare, /class="tb tbsticky" data-tb="compare"/);
  assert.match(quality, /Unique players who excluded this game at least once/);
  assert.match(quality, /unique players whose setup offered the game/);
  assert.match(quality, /Older choices with an unknown chooser are omitted/);
  assert.match(quality, /Unfinished plays are excluded/);
  const exclusions = T.colsOf('quality').find(c => c.k === 'ex');
  const sample = { exCount: 2, exOf: 5, exclusion: .4 };
  assert.match(exclusions.html(sample), /2 players[\s\S]*?40% of 5/);
  assert.equal(exclusions.csv(sample), '2 of 5 players (40%)');
  assert.equal(exclusions.html({ exclusion: null }), '–', 'no eligible sample is unknown, not zero percent');
});
