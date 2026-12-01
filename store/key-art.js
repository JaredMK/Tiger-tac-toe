'use strict';
// App Store Connect's Header and Search Results artwork (step 2; step 1 is store/capture-art.js, the real board cut out of
// the page). The store shows these zoomed in on the middle (about the central 45% of the picture), so everything that
// matters is one framed picture of the game in the middle, inside that zone, on the loud comic page: the game's red and
// yellow halves, rays and halftone (scripts/icon-options.js drawings), no text that a crop could cut.
//   node store/capture-art.js && node store/key-art.js      (writes store/art/*.png, RGB with no alpha)
const fs = require('node:fs'), path = require('node:path');
const { INK } = require('../scripts/make-share-images.js');
const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'icon-options.js'), 'utf8').replace(/module\.exports\s*=[^;]*;/, '');
const D = new Function('require', '__dirname', 'module', src + '\nreturn { ccBurst, sunburst, halftone, line, CC, f };')(require, path.join(__dirname, '..', 'scripts'), { exports: {} });
const OUT = path.join(__dirname, 'art'), RAW = path.join(__dirname, 'raw', 'art');
const SIZES = [['header-5244x2950', 5244, 2950], ['header-3840x1646', 3840, 1646], ['search-results-5244x2950', 5244, 2950], ['search-results-3840x2560', 3840, 2560], ['search-results-1920x1280', 1920, 1280]];
const VARIANTS = [['board', 'board.png', 1], ['four-in-a-row', 'c4-board.png', 2268 / 2300]];   // [name, picture, its width / height]
const b64 = f => fs.readFileSync(path.join(RAW, f)).toString('base64');
function art(W, H, img, aspect) {
  const u = Math.min(H, W / 1.5) / 1000;                                           // the unit: the picture's own height, so every canvas is the same picture with more or less page round it
  const side = 326 * u, pw = side * Math.max(1, aspect) , ph = side / Math.min(1, aspect);   // the panel's size: about a third of the height
  const cx = W / 2, cy = H / 2, sx0 = cx + 60 * u, sx1 = cx - 60 * u;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${D.CC.X}"/>`
    + `<polygon points="${sx0},0 ${W},0 ${W},${H} ${sx1},${H}" fill="${D.CC.O}"/>`
    + `<g transform="translate(${D.f(cx)} ${D.f(cy)}) scale(${D.f(Math.max(W, H) / 1500 * 1000) / 1000})">${D.sunburst(0, 0, 20, '#fff', 0.15, 0.1)}</g>`
    + D.halftone(0, 0, 900 * u, INK, 0.22, 34 * u, 12 * u, W, H) + D.halftone(W, H, 900 * u, INK, 0.24, 34 * u, 12 * u, W, H)
    + D.halftone(W, 0, 520 * u, INK, 0.15, 34 * u, 10 * u, W, H) + D.halftone(0, H, 520 * u, INK, 0.15, 34 * u, 10 * u, W, H)
    + D.line(sx0, -20, sx1, H + 20, INK, 12 * u)
    // two bursts behind the panel's corners (no words)
    + D.ccBurst(cx - pw / 2 + 10 * u, cy - ph / 2 + 10 * u, 112 * u, 112 * u, 11, 4, '#fff', 9 * u, 0.2)
    + D.ccBurst(cx + pw / 2 - 6 * u, cy + ph / 2 - 10 * u, 96 * u, 96 * u, 10, 7, D.CC.O, 9 * u, 0.5) + '</svg>';
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0} html,body{width:${W}px;height:${H}px;overflow:hidden} body{position:relative;background:${D.CC.X}}
.art{position:absolute;inset:0} .art svg{display:block;width:100%;height:100%}
.panel{position:absolute;left:${cx - pw / 2}px;top:${cy - ph / 2}px;width:${pw}px;height:${ph}px;border:${9 * u}px solid ${INK};border-radius:${22 * u}px;background:#f4e6c8;box-shadow:${16 * u}px ${18 * u}px 0 ${INK};overflow:hidden;transform:rotate(-2.5deg)}
.panel img{display:block;width:100%;height:100%;object-fit:cover}
</style><div class="art">${svg}</div><div class="panel"><img src="data:image/png;base64,${img}"></div>`;
}
(async () => {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  for (const [vname, file, aspect] of VARIANTS) {
    const img = b64(file);
    for (const [name, W, H] of SIZES) {
      const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      await p.setContent(art(W, H, img, aspect), { waitUntil: 'load' }); await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(OUT, `${name}${vname === 'board' ? '' : '-' + vname}.png`) }); await p.close();
      console.log(`${name}${vname === 'board' ? '' : '-' + vname}.png`);
    }
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
