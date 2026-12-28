// Style rules that make a browser restyle the whole page (December 2026, the speed pass).
//
// Chromium keeps ONE set of "what may change" for every :has() rule on the page, and applies it at every element a
// :has() is written on (its anchor) whenever something is added, removed or changed under that anchor. So one careless
// rule makes every small change (a line of text swapped in the header, a button going disabled) restyle hundreds of
// elements: on the game's screens that was the whole page, 500 to 650 elements for each redraw. Measured, it was the
// largest single cost of a redraw. WebKit does not have it, but the game is also played in Chrome and on Android.
//
// What this holds the stylesheets to:
//   1. nothing inside a :has() that matches by what an element is NOT, or matches anything (":not(…)", "*", a bare
//      pseudo-class): every insertion anywhere then counts as a change of that :has();
//   2. nothing after a :has() that matches everything (a "*" or a ":not(…)" alone as the styled element): the one shared
//      set then says "restyle everything under every anchor";
//   3. no :has() on the page itself (html, body, #app, main) that styles what is under it: its anchor is the whole
//      page. Use a class set as the page is drawn (ui/render.js pageKinds, ui/mini.js scrMarks) instead;
//   4. no sibling :has(+ …) / :has(~ …) on a screen's root: a neighbor coming or going restyles the whole screen;
//   5. no rule keyed on a button's :disabled / :enabled that styles a bare tag under it ("button:disabled i"):
//      every such tag under every button that changes state is restyled. Give the element a class of its own
//      (.qlt, .dtsvg, .palp, .rvi, .pmpsv, .clipai).
// The browser's own count is held by tests/flows/redraw-in-place.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SHEETS = ['src/ui/styles.css', 'src/ui/comic.css', 'src/ui/fonts.css', 'src/demo/demo.css'];

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
// Every selector list that comes before a "{" (an at-rule's own prelude and a keyframe's steps apart).
function selectors(css) {
  const out = []; const s = strip(css); let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '{') {
      const pre = s.slice(start, i).trim();
      if (pre && !pre.startsWith('@') && !/^(from|to|[\d.]+%)(\s*,\s*(from|to|[\d.]+%))*$/.test(pre)) out.push(pre);
      start = i + 1;
    } else if (c === '}' || c === ';') start = i + 1;
  }
  return out;
}
const splitTop = (s, ch) => {
  const out = []; let d = 0, cur = '';
  for (const c of s) { if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ch && d === 0) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur);
  return out.map(x => x.trim()).filter(Boolean);
};
// A complex selector's compounds, split at the combinators outside brackets.
const compounds = s => {
  const out = []; let d = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    if (d === 0 && (c === ' ' || c === '>' || c === '+' || c === '~')) { if (cur) out.push(cur); cur = ''; } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
};
// What each :has( … ) of a compound holds.
const hasArgs = comp => {
  const out = []; let i = 0;
  while ((i = comp.indexOf(':has(', i)) >= 0) {
    let d = 0, j = i + 4;
    for (; j < comp.length; j++) { if (comp[j] === '(') d++; else if (comp[j] === ')') { d--; if (!d) break; } }
    out.push(comp.slice(i + 5, j)); i = j;
  }
  return out;
};
// A compound without what its :has(), :not(), :is() and :where() hold.
const outer = comp => {
  let out = '';
  for (let i = 0; i < comp.length; i++) {
    if (comp.startsWith(':has(', i) || comp.startsWith(':not(', i) || comp.startsWith(':is(', i) || comp.startsWith(':where(', i)) {
      let d = 0, j = comp.indexOf('(', i);
      for (; j < comp.length; j++) { if (comp[j] === '(') d++; else if (comp[j] === ')') { d--; if (!d) break; } }
      i = j; continue;
    }
    out += comp[i];
  }
  return out;
};
const keyed = comp => /[.#\[]/.test(outer(comp));                      // a class, an id or an attribute of its own
const tagged = comp => /^[a-z]/i.test(outer(comp));
const listed = comp => /^:(is|where)\(/.test(comp);                     // :is(.a, .b): as good as its classes
const PAGE = /^(html|body|:root|#app|main)(?![\w-])/;                   // the page's own elements
const SCREEN = /^(html|body|:root|#app|main|\.scr|\.board-scr)(?![\w-])/;
const STATE = /:(disabled|enabled)(?![\w-])/;

export function problems(css) {
  const bad = [];
  for (const list of selectors(css)) for (const sel of splitTop(list, ',')) {
    const cs = compounds(sel).filter(c => !c.startsWith('::'));
    if (sel.includes(':has(')) {
      const k = cs.findIndex(c => c.includes(':has('));
      for (const c of cs) for (const arg of hasArgs(c)) {
        if (arg.includes(':not(')) bad.push([sel, '1: a :not() inside a :has()']);
        for (const part of splitTop(arg, ',')) for (const ac of compounds(part.replace(/^[>+~]\s*/, ''))) {
          if (!keyed(ac) && !tagged(ac) && !listed(ac)) bad.push([sel, `1: a :has() of anything (${ac})`]);
        }
        if (/^\s*[+~]/.test(arg) && SCREEN.test(outer(c) || c)) bad.push([sel, '4: a sibling :has() on a screen\'s root']);
      }
      const after = cs.slice(k + 1);
      for (const c of after) if (!keyed(c) && !tagged(c) && !listed(c)) bad.push([sel, `2: every element under a :has() (${c})`]);
      if (after.length && PAGE.test(outer(cs[k]) || cs[k])) bad.push([sel, '3: a :has() on the page itself, styling what is under it']);
    }
    const st = cs.findIndex(c => STATE.test(c));
    if (st >= 0 && st < cs.length - 1 && !keyed(cs[cs.length - 1]) && !listed(cs[cs.length - 1])) bad.push([sel, `5: a bare tag under a :disabled / :enabled (${cs[cs.length - 1]})`]);
  }
  return bad;
}

test('the checker itself: what it flags and what it lets through', () => {
  const flags = css => problems(css).map(b => b[1][0]).join('');
  assert.equal(flags('.a:has(.b) .c { x: 1 }'), '', 'a plain :has() with a class under it is fine');
  assert.equal(flags('.a:has(> .b) { x: 1 }'), '', 'a :has() that styles its own element is fine');
  assert.equal(flags('.a:has(.b:not(.c)) .d { x: 1 }'), '1');
  assert.equal(flags('.a:has(> :nth-child(4)) { x: 1 }'), '1');
  assert.equal(flags('.a:has(*) .d { x: 1 }'), '1');
  assert.equal(flags('.a:has(.b) * { x: 1 }'), '2');
  assert.equal(flags('.a:has(.b) :not(.c) { x: 1 }'), '2');
  assert.equal(flags('main.scr:has(.b) .c { x: 1 }'), '3');
  assert.equal(flags('#app:has(> main.x) .c { x: 1 }'), '3');
  assert.equal(flags('body:has(.b) .c { x: 1 }'), '3');
  assert.equal(flags('main.scr.mini > .bar .back:has(.bback) { x: 1 }'), '', 'main before the :has() is not its anchor');
  assert.equal(flags('.board-scr:has(+ .screplay) .board { x: 1 }'), '4');
  assert.equal(flags('.dim:has(+ .sheet.in) { x: 1 }'), '', 'a small element\'s own sibling :has() is fine');
  assert.equal(flags('button.x:disabled i { x: 1 }'), '5');
  assert.equal(flags('.x:not(:disabled) svg { x: 1 }'), '5');
  assert.equal(flags('.x:enabled > b { x: 1 }'), '5');
  assert.equal(flags('.x:disabled > .y { x: 1 }'), '');
  assert.equal(flags('.x:disabled { x: 1 }'), '');
  assert.equal(flags('@media (min-width: 5px) { .a:has(.b) * { x: 1 } }'), '2', 'inside an at-rule too');
  assert.equal(flags('/* .a:has(.b) * { } */ .c { x: 1 }'), '', 'a comment is not a rule');
});

for (const f of SHEETS) {
  test(`${f}: no rule that makes the browser restyle the whole page`, { skip: !fs.existsSync(path.join(ROOT, f)) && 'no such sheet' }, () => {
    const bad = problems(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    assert.deepEqual(bad.map(([sel, why]) => `${why}  <=  ${sel}`), [], 'see the top of tests/ui/css-has.test.mjs for what to write instead');
  });
}

// The classes that stand in for the :has() rules that were on the page itself are set where the page is drawn.
test('the classes that replaced the page-wide :has() rules are set by the code that draws the page', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const css = strip(read('src/ui/styles.css')) + strip(read('src/ui/comic.css'));
  const render = read('src/ui/render.js'), mini = read('src/ui/mini.js');
  for (const k of ['pg-loud', 'pg-calm', 'pg-loss', 'chbanon']) {
    assert.ok(css.includes('#app.' + k), `${k} is styled`);
    assert.ok(render.includes(k.startsWith('pg-') ? "'pg-' + k" : `'${k}'`), `${k} is set in ui/render.js`);
  }
  for (const k of ['allhold', 'inrun']) {
    assert.ok(css.includes('main.scr.mini.' + k), `${k} is styled`);
    assert.ok(mini.includes(' ' + k), `${k} is set in ui/mini.js`);
  }
  assert.ok(css.includes('.board-scr.underrep'), 'underrep is styled');
  assert.ok(render.includes('underrep'), 'underrep is set in ui/render.js');
  assert.ok(css.includes('body.chaton') && read('src/ui/chat.js').includes("'chaton'"), 'the chat panel marks the body');
  assert.ok(css.includes('.menu-foot.hasapp') && read('src/ui/screens/menu.js').includes('hasapp'), 'the menu foot says it has the app link');
  assert.ok(css.includes('.excard.hasclip') && read('src/ui/explainer.js').includes('hasclip'), 'the "?" card says it has a film');
});
