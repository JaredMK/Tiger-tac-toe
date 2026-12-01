'use strict';
// App Store Connect's Header and Search Results artwork (step 2; step 1 is store/capture-art.js, real frames of the game
// cut out of the page). The store shows these zoomed in on the middle (about the central 45-55% of the picture), so the
// main picture (the board, or Four in a Row) sits whole inside the central 45%, as a sticker on a big comic burst with
// impact lines, with two more real mini-game frames fanned out behind it (decoration: a tight crop may cut them). The
// loud comic page round it is the game's own: its red and yellow halves, rays and halftone (scripts/icon-options.js
// drawings, the :root colours). No added words and no characters.
//   node store/capture-art.js && node store/key-art.js           (writes store/art/*.png, RGB with no alpha)
//   CHECK=dir node store/key-art.js                               (also writes each picture with the 45% and 55% boxes drawn on it into dir)
const fs = require('node:fs'), path = require('node:path');
const { INK } = require('../scripts/make-share-images.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'icon-options.js'), 'utf8').replace(/module\.exports\s*=[^;]*;/, '');
const D = new Function('require', '__dirname', 'module', src + '\nreturn { ccBurst, sunburst, halftone, line, CC, f };')(require, path.join(__dirname, '..', 'scripts'), { exports: {} });
const OUT = path.join(__dirname, 'art'), RAW = path.join(__dirname, 'raw', 'art'), CHECK = process.env.CHECK || '';
const SIZES = [['header-5244x2950', 5244, 2950], ['header-3840x1646', 3840, 1646], ['search-results-5244x2950', 5244, 2950], ['search-results-3840x2560', 3840, 2560], ['search-results-1920x1280', 1920, 1280]];
// [file suffix, the main picture and its width / height, the two frames behind it (left, right) each with its width / height]
const VARIANTS = [
  ['', ['board.png', 1], [['c4-board.png', 2268 / 2300], ['snakes-board.png', 2268 / 2475]]],
  ['-four-in-a-row', ['c4-board.png', 2268 / 2300], [['candy-board.png', 2268 / 1981], ['snakes-board.png', 2268 / 2475]]],
];
const b64 = f => fs.readFileSync(path.join(RAW, f)).toString('base64');
const SKY = '#58a8cf', CREAM = '#f4e6c8';
// A four-point sparkle, and the impact lines: ink wedges pointing at the middle, from r0 out to r1.
const sparkle = (x, y, r, fill, sw) => `<path d="M${D.f(x)} ${D.f(y - r)} Q${D.f(x + r * .16)} ${D.f(y - r * .16)} ${D.f(x + r)} ${D.f(y)} Q${D.f(x + r * .16)} ${D.f(y + r * .16)} ${D.f(x)} ${D.f(y + r)} Q${D.f(x - r * .16)} ${D.f(y + r * .16)} ${D.f(x - r)} ${D.f(y)} Q${D.f(x - r * .16)} ${D.f(y - r * .16)} ${D.f(x)} ${D.f(y - r)}Z" fill="${fill}" stroke="${INK}" stroke-width="${D.f(sw)}" stroke-linejoin="round"/>`;
function impact(cx, cy, r0, r1, n) {
  let s = '';
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) * 2 * Math.PI / n + (k % 2 ? 0.05 : -0.04), w = (k % 3 === 0 ? 0.03 : 0.017), a0 = a - w, a1 = a + w, rr = r0 * (k % 2 ? 1.08 : 1);
    s += `<polygon points="${D.f(cx + rr * Math.cos(a))},${D.f(cy + rr * Math.sin(a))} ${D.f(cx + r1 * Math.cos(a0))},${D.f(cy + r1 * Math.sin(a0))} ${D.f(cx + r1 * Math.cos(a1))},${D.f(cy + r1 * Math.sin(a1))}" fill="${INK}"/>`;
  }
  return s;
}
const IMG = {};
function art(W, H, v, check) {
  const [, [mainFile, ma], backs] = v;
  const u = Math.min(H, W / 1.5) / 1000;                                           // the unit: every canvas is the same picture with more or less page round it
  const side = 338 * u, pw = side * Math.max(1, ma), ph = side / Math.min(1, ma);   // the main panel
  const cx = W / 2, cy = H / 2, sx0 = cx + 60 * u, sx1 = cx - 60 * u, R = Math.hypot(W, H) / 2 + 40 * u;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${D.CC.X}"/>`
    + `<polygon points="${sx0},0 ${W},0 ${W},${H} ${sx1},${H}" fill="${D.CC.O}"/>`
    + `<g transform="translate(${D.f(cx)} ${D.f(cy)}) scale(${D.f(Math.max(W, H) / 1500 * 1000) / 1000})">${D.sunburst(0, 0, 20, '#fff', 0.17, 0.1)}</g>`
    + D.halftone(0, 0, 950 * u, INK, 0.24, 34 * u, 12 * u, W, H) + D.halftone(W, H, 950 * u, INK, 0.26, 34 * u, 12 * u, W, H)
    + D.halftone(W, 0, 560 * u, INK, 0.16, 34 * u, 10 * u, W, H) + D.halftone(0, H, 560 * u, INK, 0.16, 34 * u, 10 * u, W, H)
    + D.line(sx0, -20, sx1, H + 20, INK, 12 * u)
    + impact(cx, cy, 470 * u, R, 34)
    // the burst the picture sits on: an ink shadow, a blue burst, a white one over it
    + D.ccBurst(cx + 14 * u, cy + 18 * u, 372 * u, 318 * u, 15, 5, INK, 10 * u, 0.12)
    + D.ccBurst(cx, cy, 372 * u, 318 * u, 15, 5, SKY, 10 * u, 0.12)
    + D.ccBurst(cx, cy, 318 * u, 270 * u, 15, 9, '#fff', 9 * u, 0.3) + '</svg>';
  const sparks = `<svg class="fx" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`
    + sparkle(cx - pw / 2 - 6 * u, cy - ph / 2 + 2 * u, 46 * u, D.CC.O, 7 * u) + sparkle(cx + pw / 2 + 12 * u, cy - ph / 2 + 44 * u, 30 * u, '#fff', 6 * u)
    + sparkle(cx + pw / 2 - 2 * u, cy + ph / 2 + 6 * u, 42 * u, D.CC.X, 7 * u) + sparkle(cx - pw / 2 - 14 * u, cy + ph / 2 - 50 * u, 26 * u, '#fff', 6 * u) + '</svg>';
  const card = ([f, a], x, y, rot, s) => { const w = s * Math.max(1, a) * u, h = s / Math.min(1, a) * u; return `<div class="card" style="left:${cx + x * u - w / 2}px;top:${cy + y * u - h / 2}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg)"><img src="data:image/png;base64,${IMG[f]}"></div>`; };
  const box = f => `<div class="chk" style="left:${W * (1 - f) / 2}px;top:${H * (1 - f) / 2}px;width:${W * f}px;height:${H * f}px;border-style:${f < 0.5 ? 'solid' : 'dashed'}"><b>${Math.round(f * 100)}%</b></div>`;
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0} html,body{width:${W}px;height:${H}px;overflow:hidden} body{position:relative;background:${D.CC.X}}
.art,.fx{position:absolute;inset:0;width:100%;height:100%} .art svg{display:block;width:100%;height:100%}
.card,.panel{position:absolute;background:${CREAM};overflow:hidden}
.card img,.panel img{display:block;width:100%;height:100%;object-fit:cover}
.card{border:${8 * u}px solid ${INK};border-radius:${20 * u}px;box-shadow:${12 * u}px ${14 * u}px 0 ${INK}}
.panel{left:${cx - pw / 2}px;top:${cy - ph / 2}px;width:${pw}px;height:${ph}px;border:${10 * u}px solid ${INK};border-radius:${26 * u}px;box-shadow:0 0 0 ${8 * u}px #fff,0 0 0 ${14 * u}px ${INK},${22 * u}px ${24 * u}px 0 ${14 * u}px ${INK};transform:rotate(-3deg)}
.chk{position:absolute;border:${5 * u}px solid #00e5ff;color:#00e5ff;font:700 ${26 * u}px sans-serif;padding:${6 * u}px}
</style><div class="art">${svg}</div>${card(backs[0], -252, 26, -13, 232)}${card(backs[1], 256, -18, 12, 232)}
<div class="panel"><img src="data:image/png;base64,${IMG[mainFile]}"></div>${sparks}${check ? box(0.45) + box(0.55) : ''}`;
}
(async () => {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true }); if (CHECK) fs.mkdirSync(CHECK, { recursive: true });
  for (const f of ['board.png', 'c4-board.png', 'snakes-board.png', 'candy-board.png']) IMG[f] = b64(f);
  const b = await chromium.launch();
  for (const v of VARIANTS) for (const [name, W, H] of SIZES) {
    for (const check of CHECK ? [false, true] : [false]) {
      const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      await p.setContent(art(W, H, v, check), { waitUntil: 'load' }); await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(check ? CHECK : OUT, `${name}${v[0]}.png`) }); await p.close();
    }
    console.log(`${name}${v[0]}.png`);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
