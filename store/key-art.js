'use strict';
// App Store Connect's Header and Search Results artwork: the game's logo and the Face-off characters on the loud comic
// page, wide. The drawings are the app icon's and launch screen's own (scripts/icon-options.js: mascot, ccBurst, sunburst,
// halftone; scripts/make-share-images.js: the fonts and the CHAOS! burst), laid out again for a landscape canvas, with
// everything that matters inside the middle of the picture (the store crops and overlays the edges).
//   node store/key-art.js     (writes store/art/*.png, RGB with no alpha)
const fs = require('node:fs'), path = require('node:path');
const { INK, O, X, fonts, chaos } = require('../scripts/make-share-images.js');
// (the drawing helpers are not exported: the same file, read with them handed back)
const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'icon-options.js'), 'utf8').replace(/module\.exports\s*=[^;]*;/, '');
const D = new Function('require', '__dirname', 'module', src + '\nreturn { mascot, ccBurst, sunburst, halftone, line, CC, f };')(require, path.join(__dirname, '..', 'scripts'), { exports: {} });
const OUT = path.join(__dirname, 'art');
const SIZES = [['header-5244x2950', 5244, 2950], ['header-3840x1646', 3840, 1646], ['search-results-5244x2950', 5244, 2950], ['search-results-3840x2560', 3840, 2560], ['search-results-1920x1280', 1920, 1280]];
// One layout for every shape: the logo on the left half, the two characters squaring up on the right, sized from the
// height (u) and kept inside a middle band `safe` wide.
function art(W, H) {
  const u = H / 1000, safe = Math.min(W, H * 1.62), cx = W / 2, x0 = cx - safe / 2;
  const fx = x0 + safe * 0.735, fy = H * 0.5, k = u * 0.86;                       // the characters
  const sx0 = cx + H * 0.06, sx1 = cx - H * 0.06;                                   // the split's line, leaning as the icon's
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${D.CC.X}"/>`
    + `<polygon points="${sx0},0 ${W},0 ${W},${H} ${sx1},${H}" fill="${D.CC.O}"/>`
    + `<g transform="translate(${D.f(cx)} ${D.f(H / 2)}) scale(${D.f(Math.max(W, H) / 1500 * 1000) / 1000})">${D.sunburst(0, 0, 20, '#fff', 0.15, 0.1)}</g>`
    + D.halftone(0, 0, 900 * u, INK, 0.22, 34 * u, 12 * u, W, H) + D.halftone(W, H, 900 * u, INK, 0.24, 34 * u, 12 * u, W, H)
    + D.halftone(W, 0, 520 * u, INK, 0.15, 34 * u, 10 * u, W, H) + D.halftone(0, H, 520 * u, INK, 0.15, 34 * u, 10 * u, W, H)
    + D.line(sx0, -20, sx1, H + 20, INK, 14 * u)
    + `<g transform="translate(${D.f(fx)} ${D.f(fy)}) scale(${D.f(k * 1000) / 1000}) translate(-512 -512)">`
    + D.ccBurst(512, 512, 215, 215, 11, 4, '#fff', 16, 0.2)
    + D.mascot('O', 688, 360, 484, 9, { look: [-2.2, 2.4], shadow: 2.6, eyes: 1.12, brows: 1, mouth: 'grin' })
    + D.mascot('X', 348, 648, 504, -8, { look: [2.3, -0.6], shadow: 2.6, eyes: 1.25, brows: 1, mouth: 'grin' }) + '</g></svg>';
  const lw = safe * 0.46, lx = x0 + safe * 0.045;                                  // the logo's box
  return `<!doctype html><meta charset="utf-8"><style>${fonts}
*{box-sizing:border-box;margin:0} html,body{width:${W}px;height:${H}px;overflow:hidden} body{position:relative;background:${X}}
.art{position:absolute;inset:0} .art svg{display:block;width:100%;height:100%}
.title{position:absolute;left:${lx}px;width:${lw}px;top:0;height:${H}px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.tt{font-family:'Bangers',sans-serif;font-size:${lw * .33}px;line-height:.95;color:#fff;-webkit-text-stroke:${lw * .03}px ${INK};paint-order:stroke fill;letter-spacing:${lw * .012}px;transform:rotate(-4deg);text-shadow:${lw * .017}px ${lw * .02}px 0 ${INK};white-space:nowrap}
.bw{width:${lw * .98}px;height:${lw * .49}px;margin-top:${-lw * .035}px;transform:rotate(3deg)} .bw svg{width:100%;height:100%;overflow:visible}
.ct{font-family:'Bangers',sans-serif;fill:${X};stroke:${INK};stroke-width:7;paint-order:stroke fill;letter-spacing:4px}
.tag{margin-top:${lw * .035}px;padding:${lw * .022}px ${lw * .045}px ${lw * .016}px;background:${O};border:${lw * .011}px solid ${INK};box-shadow:${lw * .013}px ${lw * .016}px 0 ${INK};font-family:'Bangers',sans-serif;font-size:${lw * .074}px;letter-spacing:.03em;color:${INK};transform:rotate(-2deg) skewX(-6deg);white-space:nowrap}
</style><div class="art">${svg}</div><div class="title"><div class="tt">TIC TAC</div><div class="bw">${chaos}</div><div class="tag">EVERY SQUARE IS A MINI-GAME</div></div>`;
}
(async () => {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  for (const [name, W, H] of SIZES) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await p.setContent(art(W, H)); await p.evaluate(() => document.fonts.ready.then(() => document.fonts.load('60px Bangers'))); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, name + '.png') }); await p.close();
    console.log(name + '.png');
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
