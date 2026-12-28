// The speed pass's small pieces (December 2026), in Node:
//   - the title's wobble ticks only while something that wobbles is on the page, the page is in front and motion is
//     wanted (ui/wobble.js): never the always-on SVG clock that made a frame 60 times a second on every screen;
//   - the classes that stand in for page-wide :has() rules: the page's kind from the screens drawn (render.js
//     pageKinds), a mini-game screen's own marks (mini.js scrMarks);
//   - index.html carries no SMIL animation, and the board's your-turn pulse animates opacity alone.
// The redraws themselves need a real page: tests/flows/redraw-in-place.test.mjs. The stylesheets: tests/ui/css-has.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('the wobble ticks only while the title is on the page, in front, with motion wanted', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const seeds = [], noise = [{ setAttribute: (k, v) => seeds.push(['a', k, v]) }, { setAttribute: (k, v) => seeds.push(['b', k, v]) }];
  const page = { wob: false, hidden: false, calm: false }, heard = {};
  const had = { document: globalThis.document, window: globalThis.window };
  globalThis.document = {
    get hidden() { return page.hidden; },
    querySelector: sel => (sel === '#app .wob' && page.wob ? {} : null),
    querySelectorAll: sel => (/feTurbulence/.test(sel) ? noise : []),
    addEventListener: (k, fn) => { heard[k] = fn; },
  };
  globalThis.window = { matchMedia: () => ({ get matches() { return page.calm; }, addEventListener: (k, fn) => { heard.calm = fn; } }) };
  try {
    const { wobbleSync, wobbling } = await import('../../src/ui/wobble.js?speed-pass');
    wobbleSync();
    assert.equal(wobbling(), false, 'nothing wobbles: no timer');
    t.mock.timers.tick(1000);
    assert.equal(seeds.length, 0);

    page.wob = true; wobbleSync();
    assert.equal(wobbling(), true, 'the title is on the page: the timer runs');
    wobbleSync(); wobbleSync();                                     // (every render asks: still one timer)
    t.mock.timers.tick(120 * 8);
    assert.equal(seeds.length, 16, 'eight steps a second, on both filters');
    assert.deepEqual([...new Set(seeds.map(s => s[2]))].sort(), ['1', '2', '3', '4'], 'round the four seeds');
    assert.ok(seeds.every(s => s[1] === 'seed'));

    page.hidden = true; heard.visibilitychange();
    assert.equal(wobbling(), false, 'the page behind: stopped');
    const n = seeds.length; t.mock.timers.tick(2000);
    assert.equal(seeds.length, n);
    page.hidden = false; heard.visibilitychange();
    assert.equal(wobbling(), true, 'and going again in front');

    page.calm = true; heard.calm();
    assert.equal(wobbling(), false, 'Reduce Motion: stopped');
    page.calm = false; heard.calm();
    assert.equal(wobbling(), true);

    page.wob = false; wobbleSync();
    assert.equal(wobbling(), false, 'the title gone (a match, a square): stopped');
  } finally { globalThis.document = had.document; globalThis.window = had.window; }
});

test('index.html: no animation clock in the page itself; two filters for the wobble', () => {
  const html = read('index.html');
  assert.equal(/<animate[\s>]|<animateTransform|<set\s/.test(html), false, 'no SMIL: its clock runs on every screen, all match long');
  assert.match(html, /<filter id="tboil"/);
  assert.match(html, /<filter id="tboilt"/, 'the title\'s own filter (on its pieces, so the hopping letters are not filtered again each frame)');
  assert.equal((html.match(/<feTurbulence/g) || []).length, 2);
  const main = read('src/main.js');
  assert.equal(/pauseAnimations|unpauseAnimations/.test(main), false, 'nothing left to pause');
  assert.match(read('src/ui/render.js'), /wobbleSync\(\)/, 'every render asks the wobble');
});

test('the board\'s your-turn pulse animates opacity alone, on its own copy of the lines', () => {
  const css = read('src/ui/comic.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const kf = css.match(/@keyframes myHashPulse\s*\{([\s\S]*?\})\s*\}/);
  assert.ok(kf, 'the pulse\'s keyframes');
  const props = [...kf[1].matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]);
  assert.deepEqual([...new Set(props)], ['opacity'], 'opacity alone: a browser fades a layer without painting it again');
  assert.equal(/@keyframes myHash(Glow)?\s*\{/.test(css), false, 'the old pulse (line width and a glow filter, painted every frame) is gone');
  assert.match(css, /\.board\.myturn \.hpulse\[data-fx\]\s*\{\s*animation:\s*myHashPulse/);
  assert.match(read('src/ui/board.js'), /hashSvg\('hpulse'/, 'the board draws the pulse\'s copy');
});

test('the bobbing piece of a race track animates its whole transform, which a browser runs without painting', () => {
  const css = read('src/ui/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const kf = css.match(/@keyframes tokbob\s*\{([\s\S]*?\})\s*\}/);
  assert.ok(kf, 'the bob\'s keyframes');
  const props = [...new Set([...kf[1].matchAll(/([a-z-]+)\s*:/g)].map(m => m[1]))];
  assert.deepEqual(props, ['transform'], 'transform alone: `translate` by itself on a piece inside an SVG is laid out and painted every frame in Chromium (the whole track, 60 times a second)');
  assert.match(kf[1], /var\(--tkx[^)]*\)[\s\S]*var\(--tky[^)]*\)[\s\S]*var\(--tks[^)]*\)/, 'from the place the track writes on the piece');
  assert.match(read('src/ui/track.js'), /transform:translate\(\$\{x\}px,\$\{y\}px\) scale\(\$\{s\}\);--tkx:\$\{x\}px;--tky:\$\{y\}px;--tks:\$\{s\}/, 'the piece carries its place for the keyframes, the same figures as its transform');
});

// The page's kind and a mini-game screen's marks, as classes (never #app:has(…) or main:has(…): tests/ui/css-has.test.mjs).
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'fetch', 'performance']) {
  if (k === 'performance' && globalThis.performance) continue;
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}

test('the page\'s kind comes from the screens drawn', async () => {
  const { pageKinds } = await import('../../src/ui/render.js');
  assert.deepEqual(pageKinds('<main class="scr menu cc loud hub">x</main>'), { loud: true, calm: false, loss: false });
  assert.deepEqual(pageKinds('<header class="hdr"></header><main class="scr cc calm setup-scr">x</main>'), { loud: false, calm: true, loss: false });
  assert.deepEqual(pageKinds('<main class="scr win-scr cc loud loss">x</main>'), { loud: true, calm: false, loss: true }, 'a lost match: the loud page, in its own colors');
  assert.deepEqual(pageKinds('<main class="scr board-scr">x</main><main class="scr mini">y</main>'), { loud: false, calm: false, loss: false }, 'a match: neither');
  assert.deepEqual(pageKinds('<main class="scr loud">x</main>'), { loud: false, calm: false, loss: false }, 'only a Comic Chaos screen (cc) sets the page');
  assert.deepEqual(pageKinds(''), { loud: false, calm: false, loss: false });
});

test('a mini-game screen\'s marks: the whole screen held by a controller, the Board button gone during a go', async () => {
  const { scrMarks } = await import('../../src/ui/mini.js');
  assert.equal(scrMarks('<div class="gwrap"><div class="g-ttt">x</div></div>'), '');
  assert.equal(scrMarks('<div class="runner"><canvas></canvas></div>'), ' allhold', 'a runner: the whole screen is the controller');
  assert.equal(scrMarks('<div class="fing">x</div>'), ' allhold');
  assert.equal(scrMarks('<div class="brkw">x</div>'), ' allhold');
  assert.equal(scrMarks('<div class="brkw run">x</div>'), ' allhold inrun', 'a go under way: held to the square');
  assert.equal(scrMarks('<div class="g-redlight">x</div>'), ' allhold');
  assert.equal(scrMarks('<div class="g-redlight run">x</div>'), ' allhold inrun');
  for (const g of ['g-rh', 'g-hgb', 'g-shk', 'g-ff']) {
    assert.equal(scrMarks(`<div class="${g} pc-X">x</div>`), '', g + ': before the go, an ordinary screen');
    assert.equal(scrMarks(`<div class="${g} pc-X run">x</div>`), ' allhold inrun', g + ': during the go');
  }
  assert.equal(scrMarks('<div class="tbrkw X">x</div><div class="sqrunner X">y</div>'), '', 'never a longer name that only holds one of them');
  assert.equal(scrMarks(''), '');
  // and the games' own markup still says what the marks read
  for (const [f, cls] of [['src/games/roadhop/view.js', 'g-rh'], ['src/games/hippo/view.js', 'g-hgb'], ['src/games/shark/view.js', 'g-shk'], ['src/games/frenzy/view.js', 'g-ff']]) {
    assert.match(read(f), new RegExp(`class="${cls} pc-\\$\\{by\\}\\$\\{on \\? ' run' : ''\\}"`), f);
  }
  assert.match(read('src/games/redlight/view.js'), /class="g-redlight\$\{live \? ' run' : ''\}"/);
  assert.match(read('src/games/bricks/view.js'), /class="brkw\$\{lv \? ' run' : ''\}"/);
  assert.match(read('src/ui/runner.js'), /class="runner"/);
  assert.match(read('src/ui/finger.js'), /class="fing"/);
});
