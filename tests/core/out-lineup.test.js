// Out of lineup (December 2026, Jared): games that left the lineup, seen by everyone on the Game lineup, played by premium.
const test = require('node:test');
const assert = require('node:assert');

test('out of lineup: vaultOn, vaultTypes, outLineupWrite and the lineup section', async () => {
  const { vaultOn, vaultTypes, outLineupWrite, lineup } = await import('../../src/core/games.js');
  const out = { ttc: 5, c4: 7, hangman: 9, bingo: 4 };
  const rel = { ttc: false, c4: true, hangman: false, bingo: false, depri: { bingo: true }, soon: { hangman: true } };
  assert.equal(vaultOn('ttt', { ttt: false }, { ttt: 1 }), true);
  assert.equal(vaultOn('ttt', { ttt: true }, { ttt: 1 }), false, 'released: in the lineup');
  assert.equal(vaultOn('ttt', { ttt: false }, {}), false, 'never left the lineup');
  assert.equal(vaultOn('c4', rel, out), false);
  assert.equal(vaultOn('hangman', rel, out), false, 'coming soon again: not out of lineup');
  assert.equal(vaultOn('bingo', rel, out), false, 'deprioritized: nobody plays it');
  assert.equal(vaultOn('nosuch', { nosuch: false }, { nosuch: 3 }), false);
  assert.deepEqual(vaultTypes({ ttt: false, war: false }, { ttt: 1, war: 2 }).sort(), ['ttt', 'war']);
  assert.equal(outLineupWrite('ttt', true, false, 42), 42, 'un-released: stamped');
  assert.equal(outLineupWrite('ttt', false, true, 42), null, 'released: cleared');
  assert.equal(outLineupWrite('pint', null, false, 42), undefined, 'an admin-only game never released: nothing');
  assert.equal(outLineupWrite('ttt', null, false, 42), 42, 'released by the code, switched off: stamped');
  assert.equal(outLineupWrite('ttt', true, true, 42), undefined);
  assert.equal(outLineupWrite('ttt', true, false, 42, 0), undefined, 'the admin made it Testing or Ready: left at 0');
  assert.equal(outLineupWrite('ttt', true, false, 42, 7), 42);
  assert.equal(vaultOn('ttt', { ttt: false }, { ttt: 0 }), false);
  const L = lineup({ ttt: false, c4: true }, 'web', () => true, '2026-12-21', { ttt: 3 });
  assert.deepEqual(L.out, ['ttt']);
  assert.ok(L.now.includes('c4') && !L.now.includes('ttt'));
  assert.deepEqual(lineup({ ttt: false }, 'web', () => true, '').out, [], 'no record: no section');
});
