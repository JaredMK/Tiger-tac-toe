'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const G = require('../../src/core/games.js');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'scripts/set-releases.js'), 'utf8');
const runScript = vm.compileFunction(source.replace('\n(async () => {', '\nreturn (async () => {'), ['require', 'process', 'console', '__dirname']);
const mark = 'meta/releases/allStagingGames1';
function fixture(project = 'tic-tac-chaos-staging', target = 'staging', only = mark) {
  const data = { releases: { ttt: false, dice: false, hexapawn: false, superchaos: false,
    platform: { web: { ttt: false, redlight: false }, ios: { ttt: false, treasure: false } },
    soon: { treasure: '2099-01-01' }, leaving: { ttt: '2020-01-01' }, retire: { all: { c4: '2020-01-01' }, ios: { minusone: '2020-01-01' } }, depri: { redlight: true } },
    features: { premium: false, leaderboard: false }, users: { tester: { username: 'unchanged' } }, config: { tune: { blox: { board: 6 } } } };
  const get = p => p.split('/').reduce((o,k) => o?.[k], data) ?? null;
  const put = (p,v) => { const keys=p.split('/'), k=keys.pop(), at=keys.reduce((o,k) => o[k] ??= {}, data); if(v===null)delete at[k];else at[k]=structuredClone(v); };
  const writes = [], apps = [], logs = [];
  const f = { data, writes, apps, logs, corruptRead: false, verificationReads: 0 };
  const db = { ref: (p = '') => ({ get: async () => ({ val: () => {
    if(p === 'releases') { f.verificationReads++; return f.corruptRead ? { ...get(p), ttt:false } : get(p); }
    return p.startsWith('meta/') && p !== only ? { at: 1 } : get(p);
  } }), update: async values => { assert.equal(p, ''); writes.push(structuredClone(values)); for(const [k,v] of Object.entries(values))put(k,v); } }) };
  const admin = { initializeApp: app => apps.push(app), database: () => db, app: () => ({ delete: async () => {} }) };
  const req = id => id.includes('firebase-admin') ? admin : require(id);
  f.run = () => runScript(req, { env: { TTC_PROJECT: project, TARGET: target }, exit: code => { throw new Error('script exited '+code); } }, { log: s=>logs.push(s) }, path.join(root,'scripts'));
  return f;
}

test('all staging games releases every registered game on both platforms and clears staging availability flags', async () => {
  const f = fixture(), other = structuredClone({ features:f.data.features,users:f.data.users,config:f.data.config });
  await f.run();
  assert.equal(f.writes.length, 1);
  assert.equal(f.apps[0].projectId, 'tic-tac-chaos-staging');
  const write = f.writes[0];
  for(const t of E.TYPES) {
    assert.equal(write['releases/'+t], true, t);
    for(const p of ['web','ios']) {
      assert.equal(write[`releases/platform/${p}/${t}`], null, `${p} ${t}`);
      assert.equal(G.releasedOn(t,f.data.releases,p), true, `${t} released on ${p}`);
    }
  }
  for(const t of E.OLD_TYPES) {
    assert.equal(write['releases/'+t], undefined, 'retired games are not resurrected');
    assert.equal(f.data.releases[t], false);
  }
  for(const key of ['soon','leaving','retire','depri'])assert.equal(f.data.releases[key],undefined,key);
  assert.equal(f.data.releases.superchaos,false,'mode availability is unchanged');
  assert.deepEqual({features:f.data.features,users:f.data.users,config:f.data.config},other);
  assert.ok(write[mark].at>0);
  assert.ok(Object.keys(write).every(k => k.startsWith('releases/') || k === mark));
  assert.equal(f.verificationReads,1);
  assert.ok(f.logs.some(s=>s.includes(`Verified ${E.TYPES.length} registered games`) && s.includes('tic-tac-chaos-staging')));
});

for(const [project,target] of [['tic-tac-chaos','production'],['tic-tac-chaos','staging'],['another-project','staging'],['tic-tac-chaos-staging','production']]) {
  test(`staging release set never writes for ${project} / ${target}`, async () => {
    const f=fixture(project,target), before=structuredClone(f.data);
    await f.run();
    assert.deepEqual(f.writes,[]);
    assert.deepEqual(f.data,before);
    assert.equal(f.verificationReads,0);
  });
}

test('the staging release runs only once and leaves later admin choices unchanged', async () => {
  const f=fixture();
  await f.run();
  f.data.releases.ttt=false;
  f.data.releases.platform.ios.ttt=false;
  const before=structuredClone(f.data);
  await f.run();
  assert.equal(f.writes.length,1);
  assert.deepEqual(f.data,before);
  assert.equal(f.verificationReads,1,'later admin edits are not verified against the original one-shot request');
});

test('staging release fails loudly if read-back does not show the requested release', async () => {
  const f=fixture(); f.corruptRead=true;
  await assert.rejects(f.run(),/script exited 1/);
  assert.ok(f.logs.some(s=>s.includes('Staging release verification failed: games ttt')));
});

const match = 'meta/releases/stagingMatchesProd1';
test('staging takes production\'s statuses in one write: 18 released, Districts deprioritized, the rest Testing, none Out of lineup', async () => {
  const f = fixture(undefined, undefined, match);
  f.data.outLineup = { bj: 1797872427819 };
  await f.run();
  assert.equal(f.writes.length, 1);
  assert.ok(Object.keys(f.writes[0]).every(k => k.startsWith('releases/') || k.startsWith('outLineup/') || k === match));
  const by = {};
  for (const t of E.TYPES.concat(E.OLD_TYPES)) (by[G.gameStatus(t, f.data.releases, f.data.outLineup)] ??= []).push(t);
  assert.deepEqual(Object.keys(by).sort(), ['depri', 'released', 'testing']);
  assert.equal(by.released.length, 18);
  assert.deepEqual(by.depri, ['districts']);
  await f.run();
  assert.equal(f.writes.length, 1, 'once');
  const prod = fixture('tic-tac-chaos', 'production', match);
  await prod.run();
  assert.deepEqual(prod.writes, [], 'never production');
});
