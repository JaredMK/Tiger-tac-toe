// The staging leaderboard simulation (scripts/sim-leaderboard.js): its plan played through the leaderboard's own rules
// gives boards that show each rule (the weekly cap, one game to appear, 30 days idle, the opt-out, shared ranks).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { plan, play } = require('../../scripts/sim-leaderboard.js');

const T = Date.parse('2026-12-16T18:00:00Z');                 // a Wednesday, so "1 day ago" is this week
const load = () => import(path.join(__dirname, '..', '..', 'src', 'core', 'leaderboard.js'));

test('the plan is the same from the same seed and every account is a sim- account', () => {
  const a = plan({ t: T, seed: 3 }), b = plan({ t: T, seed: 3 });
  assert.deepStrictEqual(a, b);
  assert.ok(a.players.length >= 60 && a.games.length >= 600);
  for (const p of a.players) assert.match(p.uid, /^sim-/);
  for (const g of a.games) assert.ok(g.a.startsWith('sim-') && g.b.startsWith('sim-') && g.at < T);
});

test('played through the rules: the cap, the boards and the edge accounts', async () => {
  const L = await load();
  const p = plan({ t: T }), r = play(p, L, T);
  const per = {};
  for (const g of r.counted) { const k = L.lbWeek(g.at) + L.lbPairKey(g.a, g.b); per[k] = (per[k] || 0) + 1; }
  assert.ok(Math.max(...Object.values(per)) <= 3, 'no pair counts more than 3 games a week');
  assert.strictEqual(per[L.lbWeek(T) + L.lbPairKey('sim-01', 'sim-02')], 3, 'Sim01 v Sim02: 5 played this week, 3 count');
  const rows = pre => Object.fromEntries(Object.entries(r.up).filter(([k, v]) => k.startsWith(pre) && v).map(([k, v]) => [k.slice(pre.length), v]));
  const all = L.lbRank(rows('lbAll/'), 'all', T), week = L.lbRank(rows(`lbWeek/${L.lbWeek(T)}/`), 'week', T);
  const on = (list, uid) => list.some(x => x.uid === uid);
  assert.ok(all.length > 40 && week.length > 20);
  assert.ok(on(all, 'sim-few') && on(week, 'sim-few'), 'four games: on both (one game is enough)');
  assert.ok(!on(all, 'sim-idle') && Number.isFinite(r.skill['sim-idle']), 'idle 31 days: off All time, rating kept');
  assert.ok(!on(all, 'sim-hidden') && !on(week, 'sim-hidden') && r.up['skill/sim-hidden'] > 0, 'hidden: on neither board, still rated');
  assert.ok(on(all, 'sim-new') && on(week, 'sim-new'));
  const a = all.find(x => x.uid === 'sim-tiea'), b = all.find(x => x.uid === 'sim-tieb');
  assert.ok(a && b && a.elo === 1000 && a.rank === b.rank, 'level players share a rank');
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].elo >= all[i].elo);
});

test('it refuses any project but staging', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'sim-leaderboard.js'), 'utf8');
  assert.match(src, /PRODUCTION_PROJECT/);
  assert.match(src, /project !== CFG\.projectId/);
});
