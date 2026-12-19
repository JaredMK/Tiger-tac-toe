'use strict';
// npm run sim -- redlight. Two stylized players, each reacting only to visible cues.
// Cautious freezes for every fake and stops by 3.5 s. Greedy ignores every fake,
// holding until the wake warning with a longer, less consistent reaction time.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../src/core/engine.js');
const { gaussOf } = require('../../src/core/random.js');
const { redTimeline } = require('../../src/games/redlight/rules.js');
const { duel, line, median } = require('./duel.js');

function walk(m, p, cautious, rng) {
  const { wake, open, fakes } = redTimeline(m, p);
  const reaction = Math.max(80, Math.round(cautious ? 200 + 45 * gaussOf(rng) : 260 + 55 * gaussOf(rng)));
  const times = [0], stop = Math.min(cautious ? 3500 : Infinity, wake + reaction);
  if (cautious) {
    for (const f of fakes) {
      if (f.at >= wake || f.at + reaction >= stop) break;
      if (f.at < times[times.length - 1]) continue;
      if (f.at + reaction > open) return { times };
      times.push(f.at + reaction);
      const resume = f.at + f.duration + 225;
      if (resume >= Math.min(wake, stop)) return { times };
      times.push(resume);
    }
  }
  if (stop <= open) times.push(stop);
  return { times };
}

test('redlight: 500 Normal v Normal squares', () => {
  const r = duel('redlight', 'normal', 'normal', 500);
  console.log(line('Normal v Normal', r));
  assert.equal(r.open, 0);
  assert.ok(r.first >= 0.45 && r.first <= 0.60);
  assert.ok(r.eachMed >= 3 && r.eachMed <= 6);
});

test('redlight: 5,000 cautious v greedy races with alternating starts', () => {
  const counts = [], wins = { cautious: 0, greedy: 0, draw: 0 };
  for (let i = 0; i < 5000; i++) {
    const rng = E.makeRng('redlight-style-' + i), m = E.newMini('redlight', rng);
    const cautious = i % 2 ? 'O' : 'X';
    for (let turn = 0; turn < 200; turn++) {
      const p = turn % 2 ? 'O' : 'X';
      const r = E.applyMove(m, p, walk(m, p, p === cautious, rng), rng);
      assert.ok(r.ok);
      if (r.outcome === 'continue') continue;
      wins[r.outcome === 'draw' ? 'draw' : (r.winner || p) === cautious ? 'cautious' : 'greedy']++;
      counts.push((m.n.X + m.n.O) / 2);
      break;
    }
  }
  assert.equal(counts.length, 5000);
  const mean = counts.reduce((a, b) => a + b) / counts.length;
  const within = counts.filter(n => n >= 3 && n <= 7).length / counts.length;
  console.log(`Cautious v greedy: ${mean.toFixed(2)} turns each, median ${median(counts)}, ${(within * 100).toFixed(1)}% in 3-7. Cautious ${wins.cautious}, greedy ${wins.greedy}, draws ${wins.draw}.`);
  assert.ok(mean > 4.5 && mean < 5.5);
  assert.ok(within > 0.90);
});
