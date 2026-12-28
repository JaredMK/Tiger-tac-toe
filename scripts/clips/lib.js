// What the walkthrough recorder (record.js) runs on: a small server for the checkout, the page with a clock that can be
// slowed or hurried, and the drawn finger.
const path = require('path'), fs = require('fs'), http = require('http');
const ROOT = path.join(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    const f = p === '/matter.min.js' ? path.join(ROOT, 'node_modules', 'matter-js', 'build', 'matter.min.js') : path.join(ROOT, p);
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); } });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// ---- in the page, before anything else: one virtual clock behind Date, performance, frames, timers and events ----
function pageClock(seed) {
  try { localStorage.setItem('tiger-tac-toe.v4.onboard', JSON.stringify({ done: true, quiet: true, n: 9, speed: true })); localStorage.setItem('tiger-tac-toe.v4.birdpic', '0'); } catch (e) { /* (none) */ }
  const P = performance, real = P.now.bind(P), D0 = Date.now(), RD = Date, raf = requestAnimationFrame.bind(window), sT = setTimeout.bind(window);
  let rate = 1, r0 = real(), v0 = r0; const start = r0;
  let held = null; const now = () => (held != null ? held : v0 + (real() - r0) * rate), at = t => v0 + (t - r0) * rate;
  window.__clock = { rate: r => { const t = now(); r0 = real(); v0 = t; rate = r; }, now, hold: v => { held = v; } };   // (hold: the moment a press is made at, exactly; null: running again)
  P.now = now;
  Object.defineProperty(document.timeline, 'currentTime', { get: now });
  window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(D0 + now() - start); } static now() { return Math.round(D0 + now() - start); } };
  window.requestAnimationFrame = f => raf(() => f(now()));          // (never the browser's own moment: the slowed animations slow that one too)
  const ts = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp').get;
  Object.defineProperty(Event.prototype, 'timeStamp', { get() { return held != null ? held : at(Math.max(ts.call(this), r0)); } });
  const q = new Map(); let id = 1e6;
  window.setTimeout = (f, ms = 0, ...a) => { q.set(++id, { f, a, due: now() + (+ms || 0) }); return id; };
  window.setInterval = (f, ms = 0, ...a) => { q.set(++id, { f, a, due: now() + (+ms || 0), every: Math.max(4, +ms || 0) }); return id; };
  window.clearTimeout = window.clearInterval = i => { q.delete(i); };
  const pump = () => { const t = now(); for (const [k, e] of [...q].sort((a, b) => a[1].due - b[1].due)) if (e.due <= t && q.has(k)) { if (e.every) e.due = t + e.every; else q.delete(k); try { e.f(...e.a); } catch (x) { console.error(x); } } sT(pump, 4); };
  pump();
  let s = seed >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- in the page: the walkthrough's square ----
async function pageStart([type, cfg, hand]) {
  const G = await import('/src/games/index.js'), V = await import('/src/ui/views.js'), M = await import('/src/core/match.js');
  const T = await import('/src/core/tune.js');
  await V.loadViews(G.TYPES);
  for (let k = 0; k < 100 && !physicsReady(); k++) await new Promise(r => setTimeout(r, 100));
  window.__W = { G, M, T, E: await import('/src/core/engine.js') };
  T.setTunes(cfg.tune);                                       // (the settings the live game runs at)
  // (the tuning cards, as main.js loadConfigs reads them)
  for (const [k, f, g] of [['bulls', 'bullseye/rules', 'setBullsConfig'], ['wheels', 'wheels/rules', 'setWheelsConfig'], ['plinko', 'plinko/rules', 'setPlinkoConfig'], ['pig', 'pig/rules', 'setPigConfig'], ['bowling', 'bowling/rules', 'setBowlConfig'],
    ['run', 'shared/runner', 'setRunConfig'], ['skyhop', 'skyhop/rules', 'setHopConfig'], ['scoop', 'scoop/rules', 'setScoopConfig'], ['roads', 'roads/rules', 'setRoadsConfig'], ['oddone', 'oddone/rules', 'setOddConfig'],
    ['headcount', 'headcount/rules', 'setHeadConfig'], ['flash', 'flash/rules', 'setFlashConfig'], ['snapshot', 'snapshot/rules', 'setSnapConfig'], ['pinball', 'pinball/rules', 'setPinConfig']]) {
    const m = await import('/src/games/' + f + '.js'); if (m[g] && cfg[k]) m[g](cfg[k]);
  }
  const TM = await import('/src/core/timer.js'); if (cfg.anim) TM.setAnimSpeed(cfg.anim.speed);
  SND.muted = true;
  M.startPractice(state, RNG, type, 'You');
  const f = document.createElement('div'); f.id = 'wfinger'; f.innerHTML = hand;
  document.documentElement.appendChild(f);
  const st = document.createElement('style'); st.textContent = '#wfinger{position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s}#wfinger.on{opacity:1}#wfinger svg{position:absolute;left:-19px;top:-7px;width:74px;height:86px;overflow:visible;transform-origin:19px 7px;transform:rotate(-14deg) scale(1.06);transition:transform .11s}#wfinger.down svg{transform:rotate(-14deg) scale(.9)}#wfinger i{position:absolute;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;border:4px solid #161210;background:rgba(255,255,255,.55);opacity:0;transform:scale(.3)}#wfinger.down i{opacity:1;transform:scale(1);transition:transform .15s}*{cursor:none!important}';
  document.head.appendChild(st);
  const pos = e => { f.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
  addEventListener('pointermove', pos, true);
  addEventListener('pointerdown', e => { pos(e); f.classList.add('down'); }, true);
  addEventListener('pointerup', () => f.classList.remove('down'), true);
  commit();
}
// An original comic hand, pointing: the fingertip at (19, 7).
const HAND = '<i></i><svg viewBox="0 0 74 86"><path d="M12 14c0-9 14-9 14 0v24c1-5 12-5 12 2 2-5 12-4 12 3 2-4 11-3 11 4v14c0 13-7 21-20 21-11 0-16-4-21-13L6 52c-4-8 4-12 8-7z" transform="translate(4 5)" fill="#161210" opacity=".28"/><path d="M12 14c0-9 14-9 14 0v24c1-5 12-5 12 2 2-5 12-4 12 3 2-4 11-3 11 4v14c0 13-7 21-20 21-11 0-16-4-21-13L6 52c-4-8 4-12 8-7z" fill="#fff" stroke="#161210" stroke-width="4" stroke-linejoin="round"/><path d="M26 38v12M38 42v9M50 45v8" stroke="#161210" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg>';

// The scripts' own text (every games*.js), and the games it holds.
const scriptText = () => fs.readdirSync(__dirname).filter(f => /^games.*\.js$/.test(f)).sort().map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const scriptIds = () => [...scriptText().matchAll(/^  '?([\w-]+)'?: \{$/gm)].map(m => m[1]);
module.exports = { ROOT, scriptText, scriptIds, serve, pageClock, pageStart, HAND };
