'use strict';
// App Store screenshots, step 2: each real capture (store/raw, from store/capture.js) under a headline in the game's comic
// look (the shared fonts, src/ui/fonts.css, and the :root colours), drawn by Chromium at 440x956 @3 = 1320x2868.
// Writes store/screenshots/*.png, then store/flatten.py makes them RGB with no alpha.
//   node store/compose.js && python3 store/flatten.py
const fs = require('node:fs'), path = require('node:path');
const [VW, VH] = (process.env.SIZE || '402x874').split('x').map(Number);   // the phone's CSS size, drawn at 3x
const PX = `${VW * 3}x${VH * 3}`, DH = 440 * VH / VW;   // (the layout is drawn on a 440-wide canvas, DH tall, scaled to the phone's size)
const ROOT = path.join(__dirname, '..'), RAW = path.join(__dirname, 'raw', PX), OUT = path.join(__dirname, 'screenshots', PX);
const STICKERS = [['FREE TO PLAY', 'y'], ['NO ADS', 'r'], ['NEW GAMES<br>EVERY WEEK', 'c']];
const SHOTS = [
  { out: '01-every-square-is-a-game', raw: 'board', head: 'Tic tac toe, but<br><em>every square</em><br>is a game', stickers: 'board' },
  { out: '02-win-the-game-take-the-square', raw: 'mini-c4', head: 'Win the game,<br><em>take the square</em>' },
  { out: '03-different-games-every-match', raw: 'mini-snakes', head: '<em>Different games</em><br>every match' },
  { out: '04-three-in-a-row-wins', raw: 'win', head: '<em>Three in a row</em><br>wins' },
  { out: '05-play-a-friend-with-a-code', raw: 'room', head: 'Play a friend<br><em>with a code</em>' },
  { out: '06-free-no-ads-new-games', raw: 'lineup-flip', head: 'Free to play. No ads.<br><em>New games<br>every week.</em>', stickers: 'lineup' },
];
const fonts = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'fonts.css'), 'utf8');
const html = s => `<!doctype html><meta charset="utf-8"><style>${fonts}
:root { --x: #e5432a; --o: #f6c21b; --ink: #161210; --cream: #f4e6c8; --paper: #fff8e8; --sky: #58a8cf; }
* { box-sizing: border-box; margin: 0; }
html, body { width: ${VW}px; height: ${VH}px; overflow: hidden; }
#c { position: absolute; left: 0; top: 0; width: 440px; height: ${DH}px; transform: scale(${VW / 440}); transform-origin: 0 0; overflow: hidden; }
body { position: relative; background: #e5432a; font-family: 'Bangers', sans-serif; }
#c { background: linear-gradient(162deg, var(--x) 0 46%, var(--o) 46%); font-family: 'Bangers', sans-serif; }
#c::before { content: ''; position: absolute; inset: 0; background: radial-gradient(rgba(22, 18, 16, .2) 24%, transparent 26%) 0 0 / 11px 11px; -webkit-mask-image: linear-gradient(180deg, #000, transparent 30%, transparent 70%, #000); }
.rays { position: absolute; left: 50%; top: 96px; width: 1400px; height: 1400px; transform: translate(-50%, -50%); background: repeating-conic-gradient(rgba(255, 248, 232, .13) 0 9deg, transparent 9deg 18deg); border-radius: 50%; -webkit-mask-image: radial-gradient(#000 0, transparent 62%); }
.head { position: absolute; left: 18px; right: 18px; top: 14px; height: 168px; display: flex; align-items: center; justify-content: center; text-align: center; }
h1 { font-weight: 400; line-height: 1.06; letter-spacing: .02em; color: #fff; text-transform: uppercase; -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; text-shadow: 3px 4px 0 var(--ink); transform: rotate(-2.5deg); text-wrap: balance; padding: 0 6px; }
h1 em { font-style: normal; color: var(--o); }
.phone { position: absolute; left: 50%; top: 192px; width: 344px; height: ${DH - 208.6}px; transform: translateX(-50%); border: 4.5px solid var(--ink); border-radius: 30px; overflow: hidden; box-shadow: 7px 8px 0 var(--ink); background: var(--cream); }
.phone img { display: block; width: 100%; height: 100%; }
.stk { position: absolute; padding: 9px 15px 7px; border: 3.5px solid var(--ink); box-shadow: 4px 5px 0 var(--ink); font-size: 27px; line-height: 1; letter-spacing: .03em; color: var(--ink); text-align: center; white-space: nowrap; }
.stk.y { background: var(--o); } .stk.r { background: var(--x); color: #fff; } .stk.c { background: var(--sky); color: #fff; }
.stk.r, .stk.c { -webkit-text-stroke: 3px var(--ink); paint-order: stroke fill; }
.stk::after { content: ''; position: absolute; inset: 3px; border: 1.5px dashed rgba(22, 18, 16, .55); pointer-events: none; }
.board .s0 { left: 34px; top: 296px; transform: rotate(-7deg) skewX(-6deg); font-size: 31px; }
.board .s1 { right: 40px; top: 322px; transform: rotate(6deg) skewX(-6deg); font-size: 31px; }
.board .s2 { left: 50%; top: 776px; transform: translateX(-50%) rotate(-3deg) skewX(-6deg); font-size: 33px; }
.lineup .s0 { left: 28px; top: 846px; transform: rotate(-7deg) skewX(-6deg); font-size: 29px; }
.lineup .s1 { left: 196px; top: 884px; transform: rotate(4deg) skewX(-6deg); font-size: 29px; }
.lineup .s2 { right: 34px; top: 806px; transform: rotate(5deg) skewX(-6deg); font-size: 27px; }
</style><body><div id="c" class="${s.stickers || ''}"><div class="rays"></div>
<div class="head"><h1>${s.head}</h1></div>
<div class="phone"><img src="data:image/png;base64,${fs.readFileSync(path.join(RAW, s.raw + '.png')).toString('base64')}"></div>
${s.stickers ? STICKERS.map(([t, k], i) => `<div class="stk ${k} s${i}">${t}</div>`).join('') : ''}
</div><script>
  // The headline at the largest size that fits its box (three lines at most).
  const h = document.querySelector('h1'), box = document.querySelector('.head');
  document.fonts.ready.then(() => document.fonts.load("60px Bangers")).then(() => {
  h.style.whiteSpace = 'nowrap';
  let f = 75; do { f -= 1; h.style.fontSize = f + 'px'; } while (f > 20 && (h.offsetHeight > box.clientHeight - 4 || h.offsetWidth > box.clientWidth - 8));
  document.body.dataset.fit = f; });
</script></body>`;
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 3 });
  for (const s of SHOTS) {
    const p = await ctx.newPage();
    await p.setContent(html(s), { waitUntil: 'load' });
    await p.waitForSelector('body[data-fit]'); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, s.out + '.png') });
    console.log(s.out + '.png', await p.evaluate(() => document.querySelector('h1').style.fontSize));
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
