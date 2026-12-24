'use strict';
// Compare environments (functions/envRules.js, src/admin/envs.js): which settings are compared and may be copied, and the
// page's rows (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const ENV = require('../../functions/envRules.js');

test('the settings compared: every admin settings node, none of the play data or what is meant to differ', () => {
  for (const p of ['releases/war', 'releases/platform/ios/war', 'releases/soon/war', 'releases/superchaos', 'features/findMatch', 'config/tune/rps/goal', 'config/ai/hard/search', 'config/anim/speed', 'config/timer/spec', 'config/lineup/war/blurb', 'config/wheels/target', 'admin/config/bots/level', 'config/bowling/x'])
    assert.ok(ENV.allowed(p), p);
  for (const p of ['config/clients/ios', 'config/online/ios', 'config/live/ios', 'config/verify/since', 'config/staging/mode', 'admin/staging/allow/a', 'admin/secrets/resendKey', 'admin/ownerToken', 'config/versions/rps', 'config/versionLog/rps/v2', 'devmeta/abc', 'templates/u1/t1', 'users/u1', 'games/g1', 'mfacts/2026-11-26', 'releasesX', 'config/tunes', '../releases', 'releases/war/../x', 'releases/a b', ''])
    assert.ok(!ENV.allowed(p), p);
  assert.equal(ENV.peerOf('tic-tac-chaos'), 'tic-tac-chaos-staging'); assert.equal(ENV.peerOf('tic-tac-chaos-staging'), 'tic-tac-chaos');
  assert.equal(ENV.tuneGame('config/tune/rps/goal'), 'rps'); assert.equal(ENV.tuneGame('config/ai/hard'), null);
  const copy = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'scripts', 'copy-settings.js'), 'utf8').match(/^const PATHS = (\[[\s\S]*?\]);$/m);
  for (const p of new Function(`return ${copy[1]};`)()) assert.ok(ENV.ROOTS.includes(p), p + ': every path the copy workflow carries is compared here');
  assert.deepEqual(ENV.flatten({ a: { b: 1, c: null }, d: {} }, 'x'), { 'x/a/b': 1 });
});

test('a bulk apply\'s list: every path a setting, none twice, none inside another, not empty, not too long', () => {
  const it = path => ({ path, from: 1, was: 2 });
  assert.equal(ENV.applyProblem([it('releases/war'), it('config/tune/rps/goal')]), null);
  assert.match(ENV.applyProblem([]), /Nothing/); assert.match(ENV.applyProblem(null), /Nothing/);
  assert.match(ENV.applyProblem([it('releases/war'), it('users/u1')]), /Not a setting/);
  assert.match(ENV.applyProblem([it('releases/war'), it('releases/war')]), /twice/);
  assert.match(ENV.applyProblem([it('config/tune/rps'), it('config/tune/rps/goal')]), /inside/);
  assert.equal(ENV.applyProblem([it('config/tune/rps'), it('config/tune/rps2')]), null, 'a sibling whose name starts the same is not inside it');
  assert.match(ENV.applyProblem(Array.from({ length: ENV.APPLY_MAX + 1 }, (_, k) => it('config/tune/g' + k))), /At most/);
});

test('the page: differences only by default, grouped by game, release switches marked, the confirm shows before and after', async () => {
  const V = await import('../../src/admin/envs.js');
  const roots = ENV.ROOTS;
  const data = {
    roots,
    here: { env: 'staging', values: { releases: { war: true, rps: true, platform: { ios: { war: false } } }, 'config/tune': { rps: { goal: 4 } }, 'config/timer': { spec: 'm5+5' } }, times: { tune: { rps: Date.UTC(2026, 10, 20) }, log: [] } },
    peer: { env: 'production', values: { releases: { war: false, rps: true }, 'config/tune': {}, 'config/timer': { spec: 'm5+5' } }, times: { tune: {}, log: [{ path: 'releases/war', at: Date.UTC(2026, 10, 21) }] } },
  };
  const games = { war: 'War', rps: 'Rock Paper Scissors' };
  const rows = V.envRows(data, games);
  const by = Object.fromEntries(rows.map(r => [r.path, r]));
  assert.equal(by['releases/war'].diff, true); assert.equal(by['releases/war'].release, true); assert.equal(by['releases/war'].group, 'war');
  assert.equal(by['releases/war'].stage, true); assert.equal(by['releases/war'].prod, false); assert.ok(by['releases/war'].tProd > 0, 'last changed: the copy log');
  assert.equal(by['releases/platform/ios/war'].label, 'Released on iOS');
  assert.equal(by['config/tune/rps/goal'].prod, undefined); assert.ok(by['config/tune/rps/goal'].tStage > 0, 'last changed: the game\'s settings saves');
  assert.equal(by['releases/rps'].diff, false);
  let html = V.envsPage({ data, all: false, names: games });
  assert.match(html, /3<\/b> settings differ/); assert.doesNotMatch(html, /releases\/rps</, 'the same on both: hidden by default');
  assert.match(html, /class="envdiff envrel"/); assert.doesNotMatch(html, /data-envcopy/, 'no per-row copy buttons any more');
  assert.match(html, /data-envsel="releases\/war"/); assert.match(html, /data-envsel="config\/tune\/rps\/goal"/); assert.match(html, /data-envsec="war"/); assert.match(html, /data-envselall/);
  assert.match(html, /data-envdir="production" checked/); assert.match(html, /Staging → Production/); assert.match(html, /Production → Staging/);
  assert.match(html, /class="envbar"><span data-envcount>0 selected/); assert.match(html, /data-envapply disabled>Apply 0 changes/);
  html = V.envsPage({ data, all: true, names: games });
  assert.match(html, /releases\/rps</, 'Show all');
  assert.doesNotMatch(html, /data-envsel="releases\/rps"/, 'a setting the same on both: no checkbox');
  const sel = new Set(['releases/war', 'config/tune/rps/goal']);
  html = V.envsPage({ data, all: false, names: games, sel });
  assert.match(html, /data-envsel="releases\/war" checked/); assert.match(html, /2 selected/); assert.match(html, /data-envapply>Apply 2 changes/);
  assert.match(html, /data-envselall checked|data-envselall data-mixed/);
  html = V.envsPage({ data, all: false, names: games, sel, to: 'production', confirm: true });
  assert.match(html, /Copy 2 settings from staging to production\?/); assert.match(html, /1 release switch/);
  assert.match(html, /<th>production now<\/th><th>production after<\/th>/);
  assert.match(html, /envrel"><td><b class="relmark">LIVE<\/b> Released<br><small class="dim">releases\/war<\/small><\/td><td><code>false<\/code><\/td><td><code>true<\/code>/, 'a release switch: marked, before and after');
  assert.match(html, /data-envgo>Apply 2 changes to production/);
  const picked = V.envPicked(data, games, sel, 'staging');
  assert.deepEqual(picked.map(p => [p.path, p.from, p.was]), [['config/tune/rps/goal', undefined, 4], ['releases/war', false, true]], 'production → staging: the source is production');
  assert.deepEqual(V.envPicked(data, games, new Set(['releases/rps']), 'production'), [], 'a setting that does not differ is never sent');
  html = V.envsPage({ data, names: games, result: { ok: true, applied: 2, to: 'production', versions: { rps: 3 } } });
  assert.match(html, /Applied 2 changes to production/); assert.match(html, /rps v3/);
  html = V.envsPage({ data, names: games, result: { ok: false, changed: ['releases/war'], to: 'production' } });
  assert.match(html, /Nothing applied/); assert.match(html, /<code>releases\/war<\/code>/);
  html = V.envsPage({ err: { message: 'x', details: { setup: true, peer: 'tic-tac-chaos', account: 'sa@x.iam.gserviceaccount.com', role: 'roles/firebasedatabase.admin' } }, names: games });
  assert.match(html, /gcloud projects add-iam-policy-binding tic-tac-chaos/); assert.match(html, /sa@x\.iam\.gserviceaccount\.com/);
});

test('one game\'s push: that game\'s settings that differ alone, its own card, words and runner node, never a release switch', async () => {
  const V = await import('../../src/admin/envs.js');
  const games = { war: 'War', rps: 'Rock Paper Scissors', dash: 'Dash', pig: 'Risky Rolls' };
  const side = (env, values) => ({ env, values, times: { tune: {}, log: [] } });
  const data = { roots: ENV.ROOTS,
    here: side('staging', { releases: { rps: true, soon: { dash: true } }, 'config/tune': { rps: { goal: 4, again: 'on' }, war: { goal: 5 } }, 'config/lineup': { rps: { blurb: 'New' } }, 'config/text': { rps: { play: 'Throw.' } }, 'config/run': { dash: { speed: 3 }, lane: { speed: 9 } }, 'config/pig': { target: 60 } }),
    peer: side('production', { releases: { rps: false }, 'config/tune': { rps: { goal: 3, again: 'on', aiMissEasy: 5 }, war: { goal: 3 } } }) };
  const paths = t => [...V.gamePaths(data, games, t)].sort();
  assert.deepEqual(paths('rps'), ['config/lineup/rps/blurb', 'config/text/rps/play', 'config/tune/rps/aiMissEasy', 'config/tune/rps/goal']);
  assert.deepEqual(paths('dash'), ['config/run/dash/speed']); assert.deepEqual(paths('pig'), ['config/pig/target']); assert.deepEqual(paths('war'), ['config/tune/war/goal']);
  const c = { t: 'rps', names: games, data }, html = V.pushCard(c);
  assert.match(html, /Copy 4 settings from staging to production\?/); assert.match(html, /Only Rock Paper Scissors/); assert.match(html, /data-envgo/); assert.doesNotMatch(html, /releases\//);
  assert.match(V.pushCard({ t: 'rps', names: games, data: { ...data, peer: { ...data.here, env: 'production' } } }), /Nothing to push/);
  assert.match(V.pushCard({ t: 'rps', names: games, busy: true }), /Reading staging and production/);
  assert.match(V.pushCard({ t: 'rps', names: games, result: { ok: false, changed: ['config/tune/rps/goal'], to: 'production' } }), /Nothing applied/);
});
