#!/usr/bin/env node
'use strict';
// The offline demo (npm run build:demo): the game as ONE static page, zipped for upload to a game portal that runs it
// from static files, possibly inside a sandboxed iframe: dist-demo.zip holding index.html and nothing else.
//   - nine fixed mini-games (src/demo/board.js), the computer the only opponent, no network of any kind: the page names no
//     Firebase project (so every net/ module is unconfigured and does nothing), and its content security policy lets
//     nothing out (connect-src 'none': no fetch, XHR, socket or beacon; no script, image or font from anywhere else);
//   - one file: the page's modules bundled as a classic script (no ES-module fetches and no CORS needed, so it runs
//     from file://, a plain static server, or an iframe with an opaque origin), the stylesheets and fonts inline, the
//     computer's worker inline as a blob;
//   - the settings baked in (scripts/demo-settings.json: production's, written by `npm run demo:snapshot`; without it the
//     code's own defaults, which is what production runs where the admin changed nothing);
//   - the main app is untouched: the only differences are flagged `window.TTC_DEMO` (src/ui/demo.js), false everywhere else.
//   node scripts/build-demo.js [--out dist-demo.zip] [--debug]
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const esbuild = require('esbuild');
const ROOT = path.join(__dirname, '..');
const SETTINGS_FILE = path.join(__dirname, 'demo-settings.json');
const DEBUG = process.argv.includes('--debug');                           // (readable code, for a stack trace)

// The nine games and their squares, from the one place that names them.
function demoBoard() {
  const m = fs.readFileSync(path.join(ROOT, 'src', 'demo', 'board.js'), 'utf8').match(/DEMO_BOARD = \[([^\]]*)\]/);
  const types = m && m[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
  if (!types || types.length !== 9 || new Set(types).size !== 9) throw new Error('src/demo/board.js: DEMO_BOARD must name nine different games');
  return types;
}
// The registry (src/games/index.js: one line per game) cut to the demo's games: the rest never reach the bundle.
function cutRegistry(src, types) {
  let kept = 0;
  const out = src.split('\n').filter(line => {
    const m = line.match(/^import \* as \w+ from '\.\/[\w-]+\/rules\.js';.*?\badd\('([\w-]+)'/);
    if (!m) return true;
    if (!types.includes(m[1])) return false;
    kept++; return true;
  }).join('\n');
  const left = (out.match(/\badd\('/g) || []).length;           // (every registration is one of the demo's: none missed by the line shape)
  if (left !== types.length) throw new Error(`src/games/index.js: ${left} registrations left after the cut, not ${types.length} (a line of another shape?)`);
  if (kept !== types.length) throw new Error(`src/games/index.js: found ${kept} of the demo's ${types.length} games (the registry's lines changed shape?)`);
  return out;
}
// The computer's worker: the page's own file, as a blob made from the copy inlined in the page (a module worker needs a URL
// and a server; a blob needs neither).
const WORKER_FROM = "new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' })";
const WORKER_TO = "new Worker(URL.createObjectURL(new Blob([document.getElementById('ttc-worker').textContent], { type: 'text/javascript' })))";
function patchThink(src) {
  if (!src.includes(WORKER_FROM)) throw new Error('src/ui/think.js: the worker line changed; update scripts/build-demo.js');
  return src.replace(WORKER_FROM, WORKER_TO);
}
function plugin(types, settings) {
  const dir = f => path.dirname(f);
  return { name: 'demo', setup(b) {
    b.onResolve({ filter: /^demo:settings$/ }, () => ({ path: 'settings', namespace: 'demo-settings' }));
    b.onLoad({ filter: /.*/, namespace: 'demo-settings' }, () => ({ contents: `export default ${JSON.stringify(settings)};`, loader: 'js' }));
    b.onLoad({ filter: /[\\/]src[\\/]games[\\/]index\.js$/ }, a => ({ contents: cutRegistry(fs.readFileSync(a.path, 'utf8'), types), loader: 'js', resolveDir: dir(a.path) }));
    b.onLoad({ filter: /[\\/]src[\\/]ui[\\/]think\.js$/ }, a => ({ contents: patchThink(fs.readFileSync(a.path, 'utf8')), loader: 'js', resolveDir: dir(a.path) }));
  } };
}
// The settings: the snapshot of production's (only the demo's games' own settings), else none (the code's defaults).
function settingsOf(types) {
  if (!fs.existsSync(SETTINGS_FILE)) return { source: 'defaults' };
  const s = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  const tune = {};
  for (const t of types) if (s.tune && s.tune[t] && typeof s.tune[t] === 'object') tune[t] = s.tune[t];
  const versions = {};
  for (const t of types) if (s.versions && s.versions[t] != null) versions[t] = s.versions[t];
  return { source: 'snapshot', fetchedAt: s.fetchedAt || null, tune, versions, ai: s.ai || null, anim: s.anim || null };
}
const bundle = async (entry, types, settings) => {
  const r = await esbuild.build({ entryPoints: [entry], bundle: true, format: 'iife', minify: !DEBUG, target: 'es2020', write: false, legalComments: 'none', logLevel: 'warning',
    plugins: [plugin(types, settings)], define: { 'process.env.NODE_ENV': '"production"' } });
  return r.outputFiles[0].text;
};
const safe = js => js.replace(/<\/(script)/gi, '<\\/$1');                  // (never a script's end inside the script)
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
async function buildPage() {
  const types = demoBoard(), settings = settingsOf(types);
  const code = await bundle(path.join(ROOT, 'src', 'demo', 'main.js'), types, settings);
  const worker = await bundle(path.join(ROOT, 'src', 'ui', 'ai.worker.js'), types, settings);
  const css = ['fonts.css', 'styles.css', 'comic.css'].map(f => fs.readFileSync(path.join(ROOT, 'src', 'ui', f), 'utf8')).concat(fs.readFileSync(path.join(ROOT, 'src', 'demo', 'demo.css'), 'utf8')).join('\n');
  const min = esbuild.transformSync(css, { loader: 'css', minify: true, legalComments: 'none' }).code;
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const body = index.slice(index.indexOf('<body>') + 6, index.indexOf('<script src="src/env.js">'));   // (the shell: the filter defs, #app, the rotate notice)
  if (!body.includes('id="app"')) throw new Error('index.html: the page shell is not where build-demo.js expects it');
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'assets', 'share', 'favicon-32.png')).toString('base64');
  const html = `<!doctype html>
<html lang="en" class="demo">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#f4e6c8">
<title>Tic Tac Chaos (demo)</title>
<link rel="icon" href="${icon}">
<style>${min}</style>
</head>
<body>${body}<script>window.TTC_ENV={name:'demo',staging:false,config:{},appCheckKey:'',apple:false};window.TTC_DEMO=true;</script>
<script type="text/plain" id="ttc-worker">${safe(worker)}</script>
<script>${safe(code)}</script>
</body>
</html>
`;
  return { html, types, settings, parts: { js: code.length, worker: worker.length, css: min.length } };
}

// ----- a zip, written here (no zip tool needed: a Mac has one, a Windows machine may not) -----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zipOf(files) {                                                      // files: [{ name, data: Buffer }] -> a Buffer (deflate, fixed date: the same bytes every build)
  const locals = [], central = []; let offset = 0;
  const DATE = ((2026 - 1980) << 9) | (12 << 5) | 1;
  for (const f of files) {
    const name = Buffer.from(f.name), raw = f.data, def = zlib.deflateRawSync(raw, { level: 9 }), crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0, 10); h.writeUInt16LE(DATE, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(def.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    locals.push(h, name, def);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(0, 12); c.writeUInt16LE(DATE, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(def.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += h.length + name.length + def.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
async function main() {
  const args = process.argv.slice(2), at = args.indexOf('--out');
  const out = path.resolve(ROOT, at >= 0 ? args[at + 1] : 'dist-demo.zip');
  const { html, types, settings, parts } = await buildPage();
  const zip = zipOf([{ name: 'index.html', data: Buffer.from(html, 'utf8') }]);
  fs.writeFileSync(out, zip);
  const kb = n => (n / 1024).toFixed(0) + ' KB';
  console.log(`Built ${path.relative(ROOT, out)}: ${kb(zip.length)} (index.html ${kb(Buffer.byteLength(html))}: script ${kb(parts.js)}, worker ${kb(parts.worker)}, css+fonts ${kb(parts.css)}).`);
  console.log(`  board: ${types.join(', ')}`);
  console.log(`  settings: ${settings.source === 'snapshot' ? `production snapshot${settings.fetchedAt ? ' of ' + settings.fetchedAt : ''}` : "the code's defaults (no scripts/demo-settings.json: run `npm run demo:snapshot` to bake production's)"}`);
}
module.exports = { demoBoard, cutRegistry, patchThink, settingsOf, buildPage, zipOf, crc32 };
if (require.main === module) main().catch(e => { console.error('Could not build the demo: ' + (e && e.message || e)); process.exit(1); });
