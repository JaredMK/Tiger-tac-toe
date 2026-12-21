'use strict';
// Block Drop battle pacing. A turn is the player's entire stretch of placements,
// so a five-piece turn is counted once. Hold actions keep that same turn. Every printed first-mover rate is from
// fixed alternating visits to this square, rather than choices on the full board.
// It does NOT meet the batch's targets at the defaults (5 pieces, 14 rows, two junk rows a clear, v4) and says so
// rather than assert them: measured on review (21 December 2026, 300 squares, Normal v Normal) 1.89 turns each
// (median 2) with the first mover winning only 31%; 3 pieces a turn gave 2.99 turns and 44%. The one-junk battle (v3)
// was 3.16 turns and 44.6%. Choosing the balance is the owner's call.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duel, line } = require('./duel.js');
function battle(label, count, settings, x = 'normal', o = 'normal') {
  const r = duel('blocks', x, o, count, settings, { seed: 'battle-comparison', cap: 600 });
  console.log(line(label, r));
  assert.equal(r.open, 0, label + ' finishes within the move cap');
  assert.equal(r.draws, 0, label + ' ends by one player topping out');
  assert.ok(r.each > 0 && r.each < 20, label + ' stays within a bounded square length');
  return r;
}
test('blocks battle: 500 double-junk Hold squares finish with five-piece turns', () => {
  battle('5 pieces, 14 rows, two junk rows per clear, Hold, Normal v Normal', 500);
});
test('blocks battle: compare three and five pieces at both board heights', () => {
  for (const rows of [8, 14]) {
    const three = battle('3 pieces, ' + rows + ' rows', 500, { battlePieces: 3, battleRows: rows });
    const five = battle('5 pieces, ' + rows + ' rows', 500, { battlePieces: 5, battleRows: rows });
    assert.ok(five.each < three.each, 'five placements shorten the number of turns');
    assert.ok(five.moves > three.moves * .7 && five.moves < three.moves * 1.3, 'both settings allow a similar amount of play');
  }
});
test('blocks battle: computer levels and narrow boards produce complete squares', () => {
  battle('Easy v Easy', 100, null, 'easy', 'easy');
  battle('Hard v Hard', 100, null, 'hard', 'hard');
  battle('Hard v Normal', 100, null, 'hard', 'normal');
  battle('4 columns, 8 rows', 100, { cols: 4, battleRows: 8 });
});
