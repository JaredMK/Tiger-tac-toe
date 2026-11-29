// Scratch & Match's miniature (November 2026): its card and panel rects (.tsb, .tsp) took Shuffleboard's and Shape Split's
// `width: 100%` (their miniatures' svg classes), so every card ran past its square on the right. Those rules belong to
// their svg alone; no stylesheet rule sizes a bare .tsb or .tsp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('Scratch & Match\'s card rects keep their own widths: no bare .tsb / .tsp rule sets a width', () => {
  const css = ['styles.css', 'comic.css'].map(f => readFileSync(new URL(`../../src/ui/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const c of ['tsb', 'tsp', 'tsg', 'tsf', 'tsc']) {
    const bare = new RegExp(`(^|[\\s}])\\.${c}\\s*\\{[^}]*(^|[;{\\s])width\\s*:`, 'm');
    assert.doesNotMatch(css, bare, `.${c} {width} would size Scratch's rects`);
  }
  assert.match(css, /svg\.tsb \{ width: 100%/); assert.match(css, /svg\.tsp \{ width: 100%/);
});
