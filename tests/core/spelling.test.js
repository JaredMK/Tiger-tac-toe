// American spelling (Jared, December 2026): "color", never "colour".
// Flash's question kinds are kept: they are stored in online matches and read by older apps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const KEPT = ['src/games/flash/rules.js', 'src/games/shared/attention.js'];
const WORD = new RegExp('colo' + 'ur', 'i');

test('the game says color, never the British spelling', () => {
  const files = ['index.html', 'admin.html', 'admin.js', 'privacy.html', 'trivia.json', 'docs/help-text.md'];
  for (const e of readdirSync(join(ROOT, 'src'), { recursive: true })) {
    if (/\.(js|css|html)$/.test(e)) files.push('src/' + e);
  }
  const bad = files.filter(f => !KEPT.includes(f) && WORD.test(readFileSync(join(ROOT, f), 'utf8')));
  assert.deepEqual(bad, []);
});
