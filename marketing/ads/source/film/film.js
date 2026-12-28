// Films one shot of a Same phone match in Chromium, from the game's own files in this repository:
//   NODE_PATH=$(npm root -g) node film.js <shot> 384 640 2.5 0.15     (snake_big: node film.js snake_big 384 640 3.75 0.1)
// Writes ../shots/<shot>.mp4 (the whole page at 2.5x) and .json (marks and the sounds the game played, with their times).
const R = process.env.REPO || require('path').resolve(__dirname, '../../../..'), L = require(R + '/scripts/clips/lib.js'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
const CFG = JSON.parse(fs.readFileSync(R + '/scripts/clips/config.json', 'utf8'));
const [name, W = 384, H = 520, DSF = 2.5, RATE = 0.125] = process.argv.slice(2).map((a, i) => i ? +a : a);
const PEEK = { bullseye: '{ aim, src }', snake: '{ draft }', bowling: '{ live }', claw: '{ sweep }' };
async function pageStart([cfg, board]) {
  const G = await import('/src/games/index.js'), V = await import('/src/ui/views.js'), M = await import('/src/core/match.js'), T = await import('/src/core/tune.js');
  await V.loadViews(G.TYPES);
  for (let k = 0; k < 100 && !physicsReady(); k++) await new Promise(r => setTimeout(r, 100));
  T.setTunes(cfg.tune);
  for (const [k, f, g] of [['bulls', 'bullseye', 'setBullsConfig'], ['plinko', 'plinko', 'setPlinkoConfig'], ['bowling', 'bowling', 'setBowlConfig']]) { const m = await import('/src/games/' + f + '/rules.js'); if (m[g] && cfg[k]) m[g](cfg[k]); }
  const TM = await import('/src/core/timer.js'); if (cfg.anim) TM.setAnimSpeed(cfg.anim.speed);
  window.__snd = [];
  SND.muted = false; SND.loaded = true; SND.ensure = () => true; SND.unlock = () => {};
  SND.play = (n, o = {}) => { window.__snd.push({ n, t: Math.round(__clock.now() + (o.at || 0) * 1000), r: o.rate || 1, v: o.vol == null ? 1 : o.vol }); };
  SND.loop = n => { const e = { n, t: Math.round(__clock.now()), loop: 1 }; window.__snd.push(e); return { stop() { e.end = Math.round(__clock.now()); } }; };
  SND.cut = () => {};
  const s = state.setup; s.vs = 'same'; s.mode = 'local'; s.names = { X: 'Xtreme', O: 'Opie' }; s.games = Object.fromEntries(G.TYPES.map(t => [t, board.includes(t)]));
  M.setFixedBoard(board);
  if (M.startMatch(state, RNG) === false) throw new Error('no match');
  const f = document.createElement('div'); f.id = 'wfinger'; f.innerHTML = '<i></i>';
  document.documentElement.appendChild(f);
  const st = document.createElement('style'); st.textContent = '#wfinger{position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .15s}#wfinger.on{opacity:1}#wfinger i{position:absolute;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;border:3px solid #161210;background:rgba(255,255,255,.5);box-shadow:2px 3px 0 rgba(22,18,16,.35);transform:scale(.8);transition:transform .09s}#wfinger.down i{transform:scale(1.05);background:rgba(255,255,255,.82)}*{cursor:none!important}.bkey,.endhome,.endsmall{visibility:hidden}';
  document.head.appendChild(st);
  const pos = e => { f.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
  addEventListener('pointermove', pos, true);
  addEventListener('pointerdown', e => { pos(e); f.classList.add('down'); }, true);
  addEventListener('pointerup', () => f.classList.remove('down'), true);
  (await import('/src/net/matchmaking.js')).closeIntro();
  commit();
}
const BOARD = name.startsWith('f_') ? ['bowling', 'claw', 'pool', 'gems', 'plinko', 'c4', 'snake', 'pinball', 'golf'] : ['plinko', 'gems', 'bullseye', 'pinball', 'pool', 'c4', 'snake', 'bowling', 'golf'];
(async () => {
  const srv = await L.serve(), b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: false });
  await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
  await ctx.route('**/src/ui/app.js', async r => { const src = fs.readFileSync(R + '/src/ui/app.js', 'utf8'); await r.fulfill({ contentType: 'application/javascript', body: src.replace(/export const RNG = makeRng\(.*?\);/, `const RNG0 = makeRng('film7'); export const RNG = () => (window.__R || RNG0)();`) }); });
  for (const t in PEEK) await ctx.route(`**/src/games/${t}/view.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(R, 'src/games', t, 'view.js'), 'utf8').replace(/Math\.min\(2, /g, 'Math.min(4, ') + `\n(window.__peek = window.__peek || {}).${t} = () => (${PEEK[t]});` }));
  await ctx.route('**/src/ui/runner.js', r => { const s = fs.readFileSync(R + '/src/ui/runner.js', 'utf8'); if (!s.includes('dpr = Math.min(2, window.devicePixelRatio || 1)')) throw new Error('runner.js: no cap'); r.fulfill({ contentType: 'application/javascript', body: s.replace('dpr = Math.min(2, window.devicePixelRatio || 1)', 'dpr = Math.min(4, window.devicePixelRatio || 1)') }); });
  await ctx.route('**/film/*.js', r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, path.basename(new URL(r.request().url()).pathname))) }));
  await ctx.route(u => !/^127\.0\.0\.1$/.test(u.hostname) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data'), r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('tiger-tac-toe.v4.music', 'off'); } catch (e) {} });
  await ctx.addInitScript(L.pageClock, 7);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') console.log('page:', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await page.waitForFunction(() => window.state && window.commit);
  await page.evaluate(pageStart, [CFG, BOARD]);
  await page.waitForTimeout(600);
  const dir = path.join(__dirname, '..', 'shots', '_' + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page), shots = [];
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: RATE });
  const now = async () => (await cdp.send('Runtime.evaluate', { expression: '__clock.now()', returnByValue: true })).result.value;
  let on = true;
  const shoot = async () => { for (let v = await now(); on;) { const f = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale: DSF } }), z = await now(), n = path.join(dir, String(shots.length).padStart(5, '0') + '.jpg'); fs.writeFileSync(n, Buffer.from(f.data, 'base64')); shots.push({ n, v: (v + z) / 2 }); v = z; } };
  const shooting = shoot();
  let r; try { r = await page.evaluate(async ([t, rate]) => (await import('/film/shots.js')).run(t, rate), [name.replace(/_big$/, ''), RATE]); } finally { on = false; await shooting.catch(() => {}); }
  if (errs.length) console.log('ERRORS', errs.slice(0, 3));
  const list = shots.filter(s => s.v >= r.t0 && s.v <= r.end), ms = r.end - r.t0, times = list.map(s => s.v - r.t0), txt = path.join(dir, 'list.txt');
  fs.writeFileSync(txt, list.map((s, i) => `file '${s.n}'\nduration ${(Math.max(1, (i + 1 < times.length ? times[i + 1] : ms) - times[i]) / 1000).toFixed(4)}`).join('\n') + `\nfile '${list[list.length - 1].n}'\n`);
  const mp4 = path.join(__dirname, '..', 'shots', name + '.mp4');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', txt, '-vf', 'fps=60,format=yuv444p', '-t', (ms / 1000).toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-an', mp4]);
  fs.writeFileSync(path.join(__dirname, '..', 'shots', name + '.json'), JSON.stringify({ ms, marks: Object.fromEntries(Object.entries(r.marks).map(([k, v]) => [k, typeof v === "number" ? Math.round(v - r.t0) : v])), snd: r.snd.map(e => ({ ...e, t: e.t - Math.round(r.t0), ...(e.end ? { end: e.end - Math.round(r.t0) } : {}) })) }));
  console.log(name, 'ms', Math.round(ms), 'frames', list.length, 'fps', (list.length / ms * 1000).toFixed(1), 'marks', JSON.stringify(Object.fromEntries(Object.entries(r.marks).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v - r.t0) : v]))), 'snd', r.snd.length);
  fs.rmSync(dir, { recursive: true, force: true });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
