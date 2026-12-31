#!/usr/bin/env node
// The browser flow tests (tests/flows/*.test.mjs) shared among several runners (.github/workflows/tests.yml): `node scripts/flow-parts.js 2/7`
// prints the files of part 2 of 7. Every file is in exactly one part, a new one too: the longest go first, each to the part
// with the least to do. SECS is what each took on GitHub (December 2026), only to keep the parts even; a file not in it counts as OTHER.
'use strict';
const fs = require('fs');
const path = require('path');

const SECS = { 'rounds-held': 154, 'stops-held': 119, 'win-returns': 132, 'card-playtest': 66, 'board-titles': 62, 'result-fit': 57, 'redraw-in-place': 58, 'block-drop-opponent-size': 45, 'blocks-battle': 44, 'game-border-spacing': 42, 'faces-question-illustrations': 32, 'faces-questions': 26, 'bullseye-guide': 23, 'pro-name': 22, 'blox-placement-preview': 21, 'two-panels': 20, 'turn-replay': 22, 'gear-fit': 19 };
const OTHER = 10;
const DIR = path.join(__dirname, '..', 'tests', 'flows');

function flowParts(files, n) {
  const secs = f => SECS[f.replace(/\.test\.mjs$/, '')] || OTHER;
  const parts = Array.from({ length: n }, () => ({ s: 0, files: [] }));
  for (const f of files.slice().sort((a, b) => secs(b) - secs(a) || (a < b ? -1 : 1))) {
    const p = parts.reduce((x, y) => (y.s < x.s ? y : x));
    p.files.push(f); p.s += secs(f);
  }
  return parts.map(p => p.files);
}
const flowFiles = () => fs.readdirSync(DIR).filter(f => f.endsWith('.test.mjs'));
module.exports = { flowParts, flowFiles };
if (require.main === module) {
  const m = /^(\d+)\/(\d+)$/.exec(process.argv[2] || '');
  if (!m || +m[1] < 1 || +m[1] > +m[2]) { console.error('Which part? node scripts/flow-parts.js 1/7'); process.exit(1); }
  console.log(flowParts(flowFiles(), +m[2])[+m[1] - 1].map(f => `tests/flows/${f}`).join('\n'));
}
