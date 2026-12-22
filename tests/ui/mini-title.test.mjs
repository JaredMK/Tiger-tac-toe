// The mini-game's title bar (December 2026, Jared's ask): the name is the biggest text of the bar, and the way back to the
// board is a picture (a back arrow and a small # board), never the word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const mini = src('src/ui/mini.js'), css = src('src/ui/comic.css');

test('the Board button is an arrow and a # board, named for screen readers', () => {
  const buttons = mini.match(/<button class="back[\s\S]*?<\/button>/g);
  assert.equal(buttons.length, 2, 'in play and in a review');
  for (const b of buttons) { assert.match(b, /aria-label="Back to the (final )?board"/); assert.match(b, /\$\{boardBack\(\)\}<\/button>$/); assert.doesNotMatch(b, />\s*Board\s*</); }
  assert.match(mini, /boardBack = \(\) => `<span class="bback" aria-hidden="true">[^`]*class="bba"[^`]*class="bbh"[^`]*hashD\(\)/);
});

test('the name is 28px, a long one as big as its room, never under 18px and never clipped to one line', () => {
  const rule = css.match(/main\.scr\.mini > \.bar \.ttl > b \{[^}]*\}/)[0];
  assert.match(rule, /clamp\(18px, calc\(\(100cqw - 26px\) \/ \(var\(--n, 12\) \* \.47\)\), 28px\)/);
  assert.match(rule, /-webkit-line-clamp: 2/);
  assert.doesNotMatch(rule, /nowrap/);
  const back = +css.match(/main\.scr\.mini > \.bar \.back \{[\s\S]*?font: 400 (\d+)px/)[1];
  assert.ok(28 > back, 'bigger than a button of the same bar');
  assert.match(mini, /style="--n:\$\{info\.name\.replace\(/, 'an & counts as one letter');
});
