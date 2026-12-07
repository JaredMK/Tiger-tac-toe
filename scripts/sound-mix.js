// The mix (npm run sound-mix): writes src/audio/mix.js, the level every sound is played at. Run it after adding or
// changing any sound (tests/ui/sound-mix.test.mjs fails until it has been). It opens the page from this folder in
// Chromium, takes every sound as the page renders it before the mix (window.TTC_SOUND_RAW), measures each on the one
// loudness scale (src/audio/synth.js `measure`: its loudest 46 ms, A-weighted) and sets its peak so its loudness sits
// where its importance puts it:
//   - the shared sounds have their own targets (TARGET, below): a tap the quietest, the match's win the loudest;
//   - every other sound keeps its place among its game's sounds, the 26 dB the game once spanned squeezed into
//     9 (-24 to -15), and a result or a failure (ui/haptics.js RESULT_SOUNDS, BAD_SOUNDS) is never under -18;
//   - a sound with most of its energy under 180 Hz gets a mid layer first (flag 1) and a long bright one is rolled
//     off (flag 2): synth.js `shape`; no peak goes over 0.9.
// It needs Playwright and its Chromium. --dry prints the table's summary and writes nothing.
const path = require('path'), fs = require('fs'), http = require('http');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'src/audio/mix.js'), DRY = process.argv.includes('--dry');
const TARGET = {
  tap: -24, ccBlip: -24, key: -24, swish: -24, ccBack: -23, back: -23, close: -23, open: -23,
  ccPick: -22, toggle: -22, select: -22, deselect: -22, turn: -22, tickSoft: -22, mark: -22,
  copy: -21, spot: -21, point: -21, error: -20, pop: -20, thud: -19,
  join: -18, buzz: -18, nopair: -18, ding: -17, go: -17, reveal: -17, reset: -17, thump: -17,
  yourTurn: -16, tickLoud: -16, won: -15, sparkle: -15, tie: -15, loss: -14.5,
  ccBam: -14, found: -14, stamp: -13.5, winFanfare: -11
};
const MID = -18.7, LO = -24, HI = -15, RESULT_FLOOR = -18, CAP = 0.9;   // (MID: the median loudness before the mix)
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  let f = path.join(ROOT, p); if (p === '/matter.min.js') f = path.join(ROOT, 'node_modules/matter-js/build/matter.min.js');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
srv.listen(0, '127.0.0.1', async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('Playwright is not installed'); process.exit(1); }
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { window.TTC_SOUND_RAW = true; try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); } catch (e) { /* (none) */ } });
    await ctx.route('**/src/env.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.TTC_ENV={};' }));
    await ctx.route(/gstatic|firebase|cdnjs|googleapis|recaptcha/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    await p.waitForFunction(() => window.SND && window.SND.loaded, null, { timeout: 180000 });
    const rows = await p.evaluate(async ({ TARGET, MID, LO, HI, RESULT_FLOOR, CAP }) => {
      const { measure, shape } = await import('/src/audio/synth.js'), H = await import('/src/ui/haptics.js'), SFX = window.SFX, out = [];
      for (const name of Object.keys(SFX)) {
        const s = SFX[name], buf = window.SND.bufs[name]; if (s.live || !buf) continue;
        const x = buf.getChannelData(0), raw = measure(x), base = name.replace(/_s$/, '');
        const flags = s.synth ? 0 : (raw.lo > 0.5 ? 1 : 0) | (raw.hi > 0.25 && raw.dur > 0.12 ? 2 : 0);
        const m = flags ? measure(shape(x, flags)) : raw;
        let target = TARGET[base];
        if (target == null) { target = Math.max(LO, Math.min(HI, -19 + 0.4 * (raw.la - MID))); if (H.RESULT_SOUNDS.has(base) || H.BAD_SOUNDS.has(base)) target = Math.max(target, RESULT_FLOOR); }
        const peak = Math.min(CAP, m.peak * 10 ** ((target - m.la) / 20));
        out.push({ name, peak: +peak.toFixed(3), flags, la: +(m.la + 20 * Math.log10(peak / m.peak)).toFixed(1), was: +raw.la.toFixed(1), target: +target.toFixed(1) });
      }
      return out;
    }, { TARGET, MID, LO, HI, RESULT_FLOOR, CAP });
    const la = rows.map(r => r.la), was = rows.map(r => r.was), short = rows.filter(r => r.la < r.target - 0.5);
    console.log(`${rows.length} sounds. Loudness before: ${Math.min(...was)} to ${Math.max(...was)} dB; after: ${Math.min(...la)} to ${Math.max(...la)} dB.`);
    console.log(`Mid layer: ${rows.filter(r => r.flags & 1).length}. Rolled off: ${rows.filter(r => r.flags & 2).length}. Short of their target at the peak's cap: ${short.length}${short.length ? ' (' + short.map(r => `${r.name} ${r.la}/${r.target}`).join(', ') + ')' : ''}.`);
    if (!DRY) {
      const body = rows.map(r => `  ${/^[A-Za-z_$][\w$]*$/.test(r.name) ? r.name : JSON.stringify(r.name)}: [${r.peak}, ${r.flags}, ${r.la}]`).join(',\n');
      fs.writeFileSync(OUT, `// The mix: written by scripts/sound-mix.js (npm run sound-mix), never by hand. For every sound: the peak it is played\n// at, how it is shaped first (1 a mid layer for a phone speaker, 2 rolled off above 7 kHz: audio/synth.js \`shape\`),\n// and the loudness that gives it (dB on the mix's scale: \`measure\`).\nexport const MIX = {\n${body}\n};\n`);
      console.log('wrote', path.relative(ROOT, OUT));
    }
  } finally { await b.close(); srv.close(); }
});
