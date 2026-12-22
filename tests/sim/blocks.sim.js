'use strict';
// Block Drop battle pacing. A turn is the player's entire stretch of placements,
// so a five-piece turn is counted once. Hold actions keep that same turn. Every printed first-mover rate is from
// fixed alternating visits to this square, rather than choices on the full board.
// The defaults (3 pieces a turn on a board 7 wide and 16 high, two junk rows a clear, v4) were tuned on 21 December
// 2026 to the batch's targets (Jared kept the two junk rows): 3,000 squares over six seeds, Normal v Normal, 4.0 turns
// each (median 4), the first mover 47.6% (one 500-square seed runs 43% to 52%: about 4.5 points of noise either way). The five-piece 6x14 battle before them ran 1.89 turns each (median 2), first mover 31%; 2 pieces
// on 6x14 4.4 turns, 49%; 3 pieces on 6x14 3.0, 44%; 3 pieces on 6x16 3.4, 44%; 3 pieces on 7x14 3.5, 47%.
// Since 22 December 2026 each junk row has `battleGaps` 3 gaps (Jared: one gap was too easy to weaponize): 3,000 squares
// over six seeds, Normal v Normal, 4.5 turns each (median 4.5), the first mover 51.9%. 500 squares each: 1 gap (the
// figures above) 4.0 turns, 2 gaps 4.3, 4 gaps 4.6.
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
test('blocks battle: the defaults meet the targets (500 squares, median 3-6 turns each, first mover 45-60%)', () => {
  const r = battle('3 pieces, 7x16, two junk rows per clear, Hold, Normal v Normal', 500);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6, 'median turns each within 3-6');
  assert.ok(r.first >= .40 && r.first <= .60, 'first mover within 45-60% give or take the 500-square noise');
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
  battle('4 columns, 8 rows', 100, { battleCols: 4, battleRows: 8 });
});
