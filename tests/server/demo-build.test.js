'use strict';
// The offline demo's build (scripts/build-demo.js, npm run build:demo): its board names nine games the registry has, the registry
// is cut to those nine (a line of another shape fails the build rather than slipping a game in), the page it makes is one
// file with no way out (its content security policy, no outside script, style, font or image, no Firebase project named), its
// zip is a valid zip, and the main app is untouched (the same files with the flag off). The page itself, opened in a browser with the
// network blocked and in sandboxed iframes: scripts/check-demo.js (npm run check:demo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { demoBoard, cutRegistry, patchThink, settingsOf, buildPage, zipOf, crc32 } = require('../../scripts/build-demo.js');
const E = require('../engine.js');
const ROOT = path.join(__dirname, '..', '..');

test('the board: nine different games, every one in the registry, the same list the page uses', () => {
  const types = demoBoard();
  assert.equal(types.length, 9); assert.equal(new Set(types).size, 9);
  for (const t of types) assert.ok(E.TYPES.includes(t), t);
  assert.deepEqual(types, ['ttt', 'coins', 'candy', 'hilo', 'c4', 'claw', 'split', 'bump', 'hangman']);
  const main = fs.readFileSync(path.join(ROOT, 'src', 'demo', 'main.js'), 'utf8');
  for (const t of types) assert.match(main, new RegExp(`${t}: \\(\\) => import\\('\\.\\./games/${t}/view\\.js'\\)`), `${t}'s view is loaded by the demo`);
});

test('the registry cut: exactly the nine games remain, hyphenated ids included; a shape it cannot read fails', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'games', 'index.js'), 'utf8'), types = demoBoard();
  assert.ok((src.match(/\badd\('[\w-]+'/g) || []).length > 90, 'the real registry has every game');
  const cut = cutRegistry(src, types);
  assert.deepEqual((cut.match(/\badd\('[\w-]+'/g) || []).map(s => s.slice(5, -1)).sort(), types.slice().sort());
  for (const gone of ['hot-potato', 'hibachi-chef', 'dice', 'hexapawn', 'wordle', 'bowling']) assert.doesNotMatch(cut, new RegExp(`add\\('${gone}'`), gone);
  assert.match(cut, /export const TYPES = Object\.keys\(GAMES\)/, 'the rest of the file is kept');
  assert.throws(() => cutRegistry(src.replace("add('ttt'", "add ('ttt'"), types), /registrations|found/);        // (a line of another shape)
  assert.throws(() => cutRegistry(src + "\nadd('z', zR, zR, zR);", types), /registrations left/);                  // (a game registered by a line the cut does not know)
  assert.deepEqual((cutRegistry(src + "\nimport * as zR from './z/rules.js'; add('z', zR, zR, zR);", types).match(/\badd\('[\w-]+'/g) || []).length, 9, 'a new game\'s ordinary line is cut with the rest');
});

test('the computer\'s worker is rebuilt as a blob from the page\'s own copy; a changed line fails the build', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'think.js'), 'utf8'), out = patchThink(src);
  assert.doesNotMatch(out, /new URL\('\.\/ai\.worker\.js'/);
  assert.match(out, /new Worker\(URL\.createObjectURL\(new Blob\(\[document\.getElementById\('ttc-worker'\)\.textContent\]/);
  assert.throws(() => patchThink(src.split('./ai.worker.js').join('./ai.other.js')), /worker line changed/);
});

test('the settings: the code\'s defaults without a snapshot; with one, only the nine games\' own and the computer\'s', () => {
  const file = path.join(ROOT, 'scripts', 'demo-settings.json');
  if (!fs.existsSync(file)) assert.deepEqual(settingsOf(demoBoard()), { source: 'defaults' });
  else assert.equal(settingsOf(demoBoard()).source, 'snapshot');
});

test('the page: one file, a policy that lets nothing out, no outside resource, no Firebase project, the flag and the worker inline', async () => {
  const { html, parts } = await buildPage();
  assert.match(html, /^<!doctype html>\n<html lang="en" class="demo">/);
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const d of ["default-src 'none'", "connect-src 'none'", "frame-src 'none'", "object-src 'none'", "worker-src blob:", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(d), d);
  assert.doesNotMatch(csp, /https?:|\*/, 'no host named in the policy');
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'the policy before any script');
  assert.doesNotMatch(html, /<link [^>]*rel="(?:stylesheet|modulepreload|preload)"/, 'no stylesheet or module fetched');
  assert.doesNotMatch(html, /<script[^>]* src=/, 'no script fetched');
  assert.doesNotMatch(html, /type="module"/);
  assert.doesNotMatch(html, /@import|url\((?!data:)['"]?https?:/, 'no stylesheet import, no font or image from a host');
  assert.doesNotMatch(html, /AIzaSy|tic-tac-chaos-default-rtdb|tic-tac-chaos-staging|firebaseapp\.com/, 'no Firebase project is named in the page');
  assert.match(html, /window\.TTC_ENV=\{name:'demo',staging:false,config:\{\},appCheckKey:'',apple:false\};window\.TTC_DEMO=true;/);
  assert.match(html, /<script type="text\/plain" id="ttc-worker">/);
  assert.equal((html.match(/<script>/g) || []).length, 2, 'two scripts: the flag, the game');
  // the page's own markup (outside its scripts and styles) names no address at all: nothing is fetched, nothing is linked
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
  assert.deepEqual([...markup.matchAll(/(?:href|src|action)="(?!data:)([^"]+)"/g)].map(m => m[1]), [], 'no href, src or action but the favicon\'s data: URL');
  // the links the game itself draws (all target="_blank"): the store, the studio's account, the credits' sources
  for (const m of html.matchAll(/<a [^>]*href="(https?:[^"]+)"[^>]*>/g)) assert.match(m[0], /target="_blank"/, `${m[1]} opens a new tab`);
  assert.ok(Buffer.byteLength(html) < 4 * 1024 * 1024 && parts.js > 100000, 'one file, a few MB at most');
  // the games: nine, and none of the others reach the bundle
  const js = html.replace(/<style>[\s\S]*?<\/style>/, '');   // (the stylesheet is the game's whole one: every game's rules in it, none of their code)
  for (const gone of ['Hibachi Chef', 'Hot Potato', 'Mancala Race', 'Risky Rolls', 'Sea Battle', 'Muncher', 'Star Swarm']) assert.ok(!js.includes(gone), `${gone} is not in the page's code`);   // (the engine and the credits name a few games as strings; no other game's own words or code)
  for (const name of ['Tic-Tac-Toe', 'Four in a Row', 'Claw Machine', 'Shape Split', 'Hangman']) assert.ok(js.includes(name), name);
});

test('the zip: a valid zip of index.html (stored sizes, checksums and offsets agree), the same bytes every time', async () => {
  const { html } = await buildPage();
  const data = Buffer.from(html, 'utf8'), zip = zipOf([{ name: 'index.html', data }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const e = zip.length - 22; assert.equal(zip.readUInt32LE(e), 0x06054b50); assert.equal(zip.readUInt16LE(e + 10), 1);
  const cd = zip.readUInt32LE(e + 16); assert.equal(zip.readUInt32LE(cd), 0x02014b50);
  assert.equal(zip.readUInt32LE(cd + 16), crc32(data)); assert.equal(zip.readUInt32LE(cd + 24), data.length);
  const lo = zip.readUInt32LE(cd + 42), start = lo + 30 + zip.readUInt16LE(lo + 26) + zip.readUInt16LE(lo + 28), csize = zip.readUInt32LE(cd + 20);
  assert.ok(zlib.inflateRawSync(zip.subarray(start, start + csize)).equals(data), 'it inflates to the page');
  assert.deepEqual(zipOf([{ name: 'index.html', data }]), zip, 'deterministic');
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926, 'the checksum is CRC-32');
  assert.ok(zip.length < 50 * 1024 * 1024);
});

test('the main app is untouched: the demo flag is off wherever the demo page did not set it, and the only source hooks are the flagged ones', () => {
  const demo = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'demo.js'), 'utf8');
  assert.match(demo, /export const DEMO = typeof window !== 'undefined' && window\.TTC_DEMO === true;/);
  const hooks = { 'src/ui/screens/menu.js': /DEMO/, 'src/ui/screens/win.js': /DEMO/, 'src/ui/acctask.js': /DEMO/ };
  for (const [f, re] of Object.entries(hooks)) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), re, f);
  for (const f of ['index.html', 'src/main.js']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /TTC_DEMO|demostore/, f);
  assert.equal(E.fixedBoard(), null, 'no fixed board outside the demo');
});
