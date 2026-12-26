// Films the walkthroughs in the "?" cards (src/ui/clips.js): `npm run clips -- castle gems` (no names: all of them; the playwright module must be
// found: NODE_PATH=$(npm root -g) where it is installed for the machine). Each is the
// game itself, played in Chromium by its script (games.js and its fellows) with a drawn finger, at the live game's settings (config.json),
// slowed so no frame is missed, then put back to its own speed. Writes assets/clips/<id>.mp4 and .jpg (its first
// picture) and the captions' times, src/ui/clipcues.js. Needs ffmpeg. `--stills`: a sheet of pictures to look at too
// (_shots/clips/<id>.jpg).
const { createHash } = require('crypto'), L = require('./lib.js'), fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process'), { chromium } = require('playwright');
const CFG = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const W = 360, H = 560;
// What a script reads of a view's own state, to stop a meter where it means to (window.__peek.<game>()).
const PEEK = {
  bullseye: '{ aim, src }', bowling: '{ live }', target: '{ aim }', cricket: '{ aim }', homer: '{ live }', tallorder: '{ live }', keydrop: '{ aim }', barrel: '{ aim, tauOf }', stopwatch: '{ live }',
  pageturn: '{ live }', pizza: '{ live }', claw: '{ sweep }', longshot: '{ cam, aim }', ringking: '{ tap: S.tap() }',
  snake: '{ draft }', swarm: '{ swDraft }', pusher: '{ pd }', blocks: '{ draft }', geopin: '{ cam, draft }', redlight: '{ live }', hive: '{ live }',
  slice: '{ round }', rhythm: '{ round }', rally: '{ round }', moles: '{ round }', roadhop: '{ round }', hippo: '{ round }', shark: '{ round }', frenzy: '{ round }',
};
async function openGame(b, srv, type, seed, dsf = 2) {
  const tall = new RegExp(`^  '?${type}'?: \\{\\n    tall: true`, 'm').test(L.scriptText());
  const ctx = await b.newContext({ viewport: { width: W, height: tall ? 660 : H }, deviceScaleFactor: dsf, hasTouch: false });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  // (the page's randomness: a run stage.js picked for the next move, else its own, seeded)
  await ctx.route('**/src/ui/app.js', async r => {
    const src = fs.readFileSync(path.join(L.ROOT, 'src/ui/app.js'), 'utf8'), line = /export const RNG = makeRng\(.*?\);/;
    if (!line.test(src)) throw new Error('app.js: no RNG line to seed');
    await r.fulfill({ contentType: 'application/javascript', body: src.replace(line, `const RNG0 = makeRng('clip${seed}'); export const RNG = () => (window.__R || RNG0)();`) });
  });
  for (const t in PEEK) await ctx.route(`**/src/games/${t}/view.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(L.ROOT, 'src/games', t, 'view.js'), 'utf8') + `\n(window.__peek = window.__peek || {}).${t} = () => (${PEEK[t]});` }));
  await ctx.route(u => !/^127\.0\.0\.1$/.test(u.hostname) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data'), r => r.abort());
  await ctx.addInitScript(L.pageClock, seed);
  const page = await ctx.newPage(); const errs = page.errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await page.waitForFunction(() => window.state && window.commit && window.loadViews !== undefined || window.state && window.commit);
  await page.evaluate(L.pageStart, [type, CFG, L.HAND]);
  await page.evaluate(async () => { (await import('/src/net/matchmaking.js')).closeIntro(); });
  await page.waitForTimeout(900);
  const clip = await page.evaluate(() => { const g = document.querySelector('main .gwrap').getBoundingClientRect(); return { x: g.x, y: g.y, width: g.width, height: g.height }; });
  return { page, ctx, clip };
}
const RATE = 1 / 2, FPS = 30, WIDE = 504, TAIL = 900;                 // the page's speed while filming; the film's frames a second, its width, and the last picture's hold (ms)
const BIGGEST = 440 * 1024;
const OUT = path.join(L.ROOT, 'assets', 'clips'), CUES = path.join(L.ROOT, 'src', 'ui', 'clipcues.js');
const run = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { maxBuffer: 1 << 26 }, (e, out, err) => (e ? no(new Error(cmd + ': ' + String(err).slice(-600))) : ok(out))));
async function film(b, srv, type, stills) {
  const seed = 7, { page, ctx, clip } = await openGame(b, srv, type, seed), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-' + type + '-'));
  const cdp = await ctx.newCDPSession(page), shots = [];
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: RATE });
  // (pictures asked for one after another, each at the page's time halfway through its taking)
  const now = async () => (await cdp.send('Runtime.evaluate', { expression: '__clock.now()', returnByValue: true })).result.value;
  let on = true;
  const shoot = async () => {
    for (let v = await now(); on;) {
      const f = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true, clip: { ...clip, scale: 1 } }), z = await now(), n = path.join(dir, String(shots.length).padStart(5, '0') + '.jpg');
      fs.writeFileSync(n, Buffer.from(f.data, 'base64')); shots.push({ n, v: (v + z) / 2 }); v = z;
    }
  };
  const shooting = shoot();
  let r; try { r = await page.evaluate(async ([t, rate]) => (await import('/scripts/clips/stage.js')).play(t, rate), [type, RATE]); } finally { on = false; await shooting.catch(() => {}); }
  if (page.errs.length) throw new Error(type + ': ' + page.errs[0]);
  // The page's ms, less what was cut, as the film's.
  const inFilm = v => { let t = v - r.t0; for (const [a, z] of r.cuts) if (v > a) t -= Math.min(v, z) - a; return t; };
  const kept = v => v >= r.t0 && v <= r.end && !r.cuts.some(([a, z]) => v > a && v < z);
  const list = shots.filter(s => kept(s.v)), before = shots.filter(s => s.v < r.t0).pop();
  if (before) list.unshift({ n: before.n, v: r.t0 });
  const ms = inFilm(r.end) + TAIL, times = list.map(s => inFilm(s.v)), txt = path.join(dir, 'list.txt');
  fs.writeFileSync(txt, list.map((s, i) => `file '${s.n}'\nduration ${(Math.max(1, (i + 1 < times.length ? times[i + 1] : ms) - times[i]) / 1000).toFixed(4)}`).join('\n') + `\nfile '${list[list.length - 1].n}'\n`);
  const even = v => 2 * Math.round(v / 2), tallness = even(WIDE * clip.height / clip.width);
  const vf = `fps=${FPS},scale=${WIDE}:${tallness}:flags=lanczos,format=yuv420p`, mp4 = path.join(OUT, type + '.mp4');
  for (const crf of [27, 31, 35, 38]) {   // (a busy film, a sea full of fish: a little softer, so no film weighs more than BIGGEST)
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', txt, '-vf', vf, '-t', (ms / 1000).toFixed(3), '-c:v', 'libx264', '-profile:v', 'main', '-preset', 'slow', '-crf', String(crf), '-g', '90', '-threads', '1', '-an', '-movflags', '+faststart', mp4]);
    if (fs.statSync(mp4).size < BIGGEST) break;
  }
  await run('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-frames:v', '1', '-q:v', '5', path.join(OUT, type + '.jpg')]);
  if (stills) { const d = path.join(L.ROOT, '_shots', 'clips'); fs.mkdirSync(d, { recursive: true }); await run('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vf', `fps=${(20 / (ms / 1000)).toFixed(4)},scale=240:-2,tile=5x4`, '-frames:v', '1', path.join(d, type + '.jpg')]); }
  fs.rmSync(dir, { recursive: true, force: true }); await ctx.close();
  return { v: createHash('sha256').update(fs.readFileSync(mp4)).digest('hex').slice(0, 8), ms: Math.round(ms), size: [WIDE, tallness], cues: r.cues.map((c, i) => i ? Math.max(0, Math.round(inFilm(c))) : 0), frames: list.length, kb: Math.round(fs.statSync(mp4).size / 1024) };
}
async function main(args) {
  const stills = args.includes('--stills'), all = L.scriptIds(), asked = args.filter(a => !a.startsWith('-')), types = asked.length ? asked : all;
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await L.serve(), b = await chromium.launch(), todo = types.slice(), made = {}, failed = [];
  await Promise.all([0, 1].map(async () => { for (let t; (t = todo.shift());) { try { made[t] = await film(b, srv, t, stills); console.log(t, JSON.stringify(made[t])); } catch (e) { failed.push(t); console.error(t, 'FAILED', e.message.slice(0, 700)); } } }));
  await b.close(); srv.close();
  const old = fs.existsSync(CUES) ? JSON.parse(fs.readFileSync(CUES, 'utf8').replace(/^[^]*?CLIP_CUES = /, '').replace(/;\s*$/, '')) : {};
  for (const t in made) old[t] = { v: made[t].v, ms: made[t].ms, size: made[t].size, at: made[t].cues };
  fs.writeFileSync(CUES, '// Written by scripts/clips/record.js (npm run clips): each walkthrough\'s version (its film\'s hash), length and size, and when each of its captions begins (ms).\nexport const CLIP_CUES = {\n' + Object.keys(old).sort().map(t => `  "${t}": ${JSON.stringify(old[t])}`).join(',\n') + '\n};\n');
  if (failed.length) { console.error('Not filmed: ' + failed.join(', ')); process.exitCode = 1; }
}
module.exports = { openGame, W, H, CFG };
if (require.main === module) main(process.argv.slice(2));
