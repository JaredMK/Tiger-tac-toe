'use strict';
// A release's tests are shared among several runners (.github/workflows/tests.yml): every test must land on exactly one, and
// production must wait for all of them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { flowParts, flowFiles } = require('../../scripts/flow-parts.js');
const rd = f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
const tests = rd('.github/workflows/tests.yml'), deploy = rd('.github/workflows/deploy.yml');
const job = name => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z]+:\\n|$)`).exec(tests)[1];
const parts = name => JSON.parse(/part: (\[.*\])/.exec(job(name))[1]);

test('the flow tests: every file in exactly one part, a new one too, and no part empty', () => {
  const n = parts('flow').length, files = flowFiles();
  assert.deepEqual(parts('flow'), Array.from({ length: n }, (_, i) => i + 1));
  assert.ok(job('flow').includes(`flow-parts.js \${{ matrix.part }}/${n}`));
  for (const list of [files, [...files, 'brand-new.test.mjs']]) {
    const got = flowParts(list, n);
    assert.deepEqual(got.flat().sort(), list.slice().sort());
    assert.ok(got.every(p => p.length));
  }
});

test('the unit and server tests: the parts are all there', () => {
  const n = parts('unit').length;
  assert.deepEqual(parts('unit'), Array.from({ length: n }, (_, i) => i + 1));
  assert.ok(job('unit').includes(`--test-shard=\${{ matrix.part }}/${n}`));
  assert.match(JSON.parse(rd('package.json')).scripts.test, /^node --test \$TEST_SHARD "/);
  assert.deepEqual(parts('server'), [1, 2]);
  const src = rd('tests/emulator/server.test.js'), at = /SPLIT = '([^']+)'/.exec(src)[1];
  assert.equal(src.split(`\ntest('${at}`).length, 2, 'the test that starts part 2 is there, once');
});

test('production waits for every test', () => {
  assert.match(deploy, /\n {2}tests:\n[\s\S]*?if: github\.ref_name == 'main'\n {4}uses: \.\/\.github\/workflows\/tests\.yml\n/);
  assert.match(deploy, /needs: \[changes, tests\]/);
  assert.match(deploy, /github\.ref_name != 'main' \|\| needs\.tests\.result == 'success'/);
  assert.doesNotMatch(tests, /secrets\./);
});
