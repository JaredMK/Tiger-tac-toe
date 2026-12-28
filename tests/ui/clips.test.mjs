// The "?" cards' walkthroughs (ui/clips.js): every film has its first picture, its captions and a caption for each part;
// every game meant to have one has it; the site, the app and the site's policy let it play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { SC_ONLY, TYPES } from '../../src/games/index.js';
import { CLIP_CUES } from '../../src/ui/clipcues.js';
import { CLIP_TEXT } from '../../src/ui/cliptext.js';

const root = new URL('../../', import.meta.url), at = p => new URL(p, root), read = p => readFileSync(at(p), 'utf8');
const GAMES = TYPES.filter(t => !SC_ONLY.includes(t)).sort();   // every game a player can be dealt: a new one is filmed before it ships (scripts/clips/)

test('every walkthrough has its film, its first picture, and a caption for each of its parts', () => {
  assert.deepEqual(Object.keys(CLIP_CUES).sort(), GAMES);
  assert.deepEqual(Object.keys(CLIP_TEXT).sort(), GAMES);
  for (const t of GAMES) {
    const c = CLIP_CUES[t], words = CLIP_TEXT[t];
    assert.ok(existsSync(at(`src/games/${t}/meta.js`)), t);
    assert.equal(words.length, c.at.length, `${t}: a caption for each cue`);
    assert.equal(c.at[0], 0, `${t}: the first caption is there from the start`);
    c.at.forEach((v, i) => assert.ok(v < c.ms - 800 && (!i || v - c.at[i - 1] >= 550), `${t}: caption ${i + 1} has time to be read`));
    for (const s of words) assert.ok(s.length <= 64 && !/[<>{}]/.test(s) && /[.?]$/.test(s), `${t}: ${s}`);
    const film = readFileSync(at(`assets/clips/${t}.mp4`)), head = film.indexOf('moov'), body = film.indexOf('mdat');
    assert.equal(c.v, createHash('sha256').update(film).digest('hex').slice(0, 8), `${t}: its version is its film's (phones keep a film by it)`);
    assert.equal(film.toString('latin1', 4, 8), 'ftyp', t);
    assert.ok(head > 0 && head < body, `${t}: ready to play from its start`);
    assert.ok(film.length < 450e3 && statSync(at(`assets/clips/${t}.jpg`)).size < 90e3, `${t}: small enough for a phone`);
  }
  assert.equal(readdirSync(at('assets/clips/')).length, 2 * GAMES.length, 'no film left over');
});

test('each game with a walkthrough has its script', () => {
  const src = readdirSync(at('scripts/clips/')).filter(f => /^games/.test(f)).map(f => read('scripts/clips/' + f)).join('\n');
  assert.deepEqual([...src.matchAll(/^  '?([\w-]+)'?: \{$/gm)].map(m => m[1]).sort(), GAMES);
});

test('the "?" card: an X in its corner closes it, and with a film the Play and Win words give way to it', () => {
  const js = read('src/ui/explainer.js'), css = read('src/ui/comic.css');
  assert.match(js, /<button class="exx" data-act="explain-close" aria-label="Close">/);
  assert.match(js, /Tap anywhere to close/i);
  assert.match(css, /\.excard\.hasclip > \.exline:is\(\.play, \.win\) \{ display: none; \}/, 'no film (it failed to load, a race square): the words are there');
  assert.match(js, /class="excard\$\{clip \? ' hasclip' : ''\}/, 'the card says so itself where it has a film');
  assert.match(read('src/ui/clips.js'), /classList\.remove\('hasclip'\)/, 'and no longer once its film did not come');
});

test('the site serves the films and its policy lets them play from memory', () => {
  const head = JSON.parse(read('firebase.json')).hosting.headers, of = src => Object.fromEntries(head.find(h => h.source === src).headers.map(h => [h.key, h.value]));
  assert.match(read('firebase.json'), /media-src 'self' blob:;/);
  assert.equal(of('/assets/clips/*')['Access-Control-Allow-Origin'], '*', 'the app, whose page is not the site, may read them');
  assert.match(of('/assets/clips/*.@(mp4|jpg)')['Cache-Control'], /immutable/);
});

// ---- the card's film on a page of stand-ins ----
class El {
  constructor() { this.on = {}; this.attrs = {}; this.paused = true; this.currentTime = 0; this.readyState = 0; this.parentNode = null; }
  addEventListener(k, f) { (this.on[k] = this.on[k] || []).push(f); }
  fire(k) { for (const f of this.on[k] || []) f(); }
  setAttribute(k, v) { this.attrs[k] = v; } removeAttribute(k) { delete this.attrs[k]; }
  play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } remove() { this.parentNode = null; }
}
test('the arrows play the step before or after, from its start, and stop at the ends', async () => {
  const film = new El(), t = 'castle', at = CLIP_CUES[t].at;
  const li = CLIP_TEXT[t].map(() => ({ on: false }));
  li.forEach(x => { x.classList = { toggle: (c, v) => { x.on = v; } }; });
  const arrows = [{ dataset: { by: '-1' } }, { dataset: { by: '1' } }], still = { on: null }, frame = { prepend: el => { el.parentNode = frame; } };
  const box = { dataset: { clip: t }, classList: { toggle: (c, v) => { still.on = v; } }, querySelector: () => frame, querySelectorAll: s => (s.endsWith(' li') ? li : arrows), remove() {} };
  const app = { querySelector: s => (s.startsWith('.explain .clip') ? box : null), querySelectorAll: () => [], addEventListener() {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, insertAdjacentHTML() {}, style: {} };
  const old = { document: globalThis.document, window: globalThis.window, fetch: globalThis.fetch, make: URL.createObjectURL, drop: URL.revokeObjectURL };
  let sent; const film1 = new Promise(ok => { sent = ok; });
  Object.assign(globalThis, {
    window: globalThis, addEventListener() {}, matchMedia: () => ({ matches: false }), fetch: () => film1,
    document: { getElementById: () => app, querySelector: () => null, querySelectorAll: () => [], createElement: () => film, addEventListener() {}, documentElement: { classList: { toggle() {}, add() {}, remove() {} }, style: { setProperty() {} } }, body: app, visibilityState: 'visible' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  });
  URL.createObjectURL = () => 'blob:film'; URL.revokeObjectURL = () => {};
  try {
    const C = await import('../../src/ui/clips.js'), shown = () => li.findIndex(x => x.on) + 1, ends = () => arrows.map(a => !!a.disabled);
    C.clipMount();
    C.clipStep(1);                                                 // (asked for before the film is in: kept for it)
    assert.equal(shown(), 2); assert.equal(film.currentTime, 0);
    sent({ ok: true, headers: { get: () => 'video/mp4' }, arrayBuffer: async () => new ArrayBuffer(8) });
    await new Promise(ok => setTimeout(ok, 5));
    film.readyState = 4; film.fire('loadedmetadata');
    assert.ok(film.currentTime * 1000 >= at[1] && film.currentTime * 1000 < at[1] + 100); assert.equal(film.paused, false);
    assert.deepEqual(ends(), [false, false]);
    C.clipStep(1); assert.equal(shown(), 3); assert.deepEqual(ends(), [false, true]);
    const held = film.currentTime; C.clipStep(1); assert.equal(film.currentTime, held, 'nothing past the last step');
    C.clipTap(); assert.equal(film.paused, true);
    C.clipStep(-1); assert.equal(shown(), 2); assert.equal(film.paused, false, 'a stopped film plays the step asked for');
    C.clipStep(-1); assert.equal(film.currentTime, 0); assert.deepEqual(ends(), [true, false]);
    const html = C.clipHtml(t);
    assert.equal((html.match(/data-act="clip-step"/g) || []).length, 2);
    assert.match(html, /data-by="-1" aria-label="Step before" disabled/);
    C.clipShut();
  } finally { URL.createObjectURL = old.make; URL.revokeObjectURL = old.drop; for (const k of ['document', 'window', 'fetch']) if (old[k] === undefined) delete globalThis[k]; else globalThis[k] = old[k]; }
});

test('the app carries every film, and takes up a newer one of the site\'s only once it is on the phone', async () => {
  const src = read('scripts/build-site.js');
  assert.match(src, /^  fs\.cpSync\(path\.join\(ROOT, 'assets', 'clips'\)/m, 'in both builds, the app\'s too');
  assert.match(src, /if \(!\(opts && opts\.app\)\) fs\.writeFileSync\([^\n]*clips\.json/, 'the list is the site\'s alone');
  const { OWN, playable } = await import('../../src/ui/clipdata.js');
  assert.deepEqual(Object.keys(OWN).sort(), GAMES);
  const site = { ...OWN, castle: { ...OWN.castle, v: '00000001', text: ['New.', 'New.', 'New.'] }, c4: { ...OWN.c4, text: ['Reworded.'] }, dice: { ...OWN.c4, v: '00000002' } };
  delete site.coins;
  const none = playable(site, () => false);
  assert.equal(none.castle, OWN.castle, 'the film in the app until the new one has come');
  assert.equal(none.c4.text[0], 'Reworded.', 'new words for the same film at once');
  assert.ok(!('dice' in none) && !('coins' in none), 'a new game waits for its film; one taken down goes');
  const all = playable(site, k => ['castle@00000001', 'dice@00000002'].includes(k));
  assert.equal(all.castle.text[0], 'New.'); assert.ok('dice' in all);
});

test('the list the site writes for the app is whole, and one from the site is held to its shape', async () => {
  const { clipList } = await import('../../src/ui/clipdata.js');
  const raw = JSON.parse(JSON.stringify(createRequire(import.meta.url)('../../scripts/build-site.js').clipsJson())), all = clipList(raw);
  assert.deepEqual(Object.keys(all).sort(), GAMES);
  assert.deepEqual(all.castle, { ...CLIP_CUES.castle, text: CLIP_TEXT.castle });
  for (const bad of [null, 7, {}, { games: [] }, { games: { castle: { v: 'x' } } }]) assert.equal(clipList(bad), null);
  const one = change => clipList({ games: { castle: { ...raw.games.castle, ...change }, c4: raw.games.c4 } });
  for (const change of [{ v: '../x' }, { size: [504] }, { at: [0, 5, 5] }, { at: [1, 2, 3] }, { text: ['One.'] }, { text: [1, 2, 3] }, { ms: 'long' }]) assert.deepEqual(Object.keys(one(change)), ['c4'], JSON.stringify(change));
  assert.deepEqual(Object.keys(clipList({ games: { 'a"b': raw.games.c4, c4: raw.games.c4 } })), ['c4']);
});
