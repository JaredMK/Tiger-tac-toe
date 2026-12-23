'use strict';
// The iOS app's artwork, drawn like the share images (scripts/make-share-images.js: the game's fonts, colours and X and O
// characters) and rendered with the Chromium that Playwright carries. Writes assets/app/*:
//   icon-1024.png        the App Store icon: Face-off (scripts/icon-options.js APP_ICON, picked November 2026; full-bleed, no transparency;
//                        Apple rounds the corners), also copied into ios/'s AppIcon set (its one Single Size slot), and
//   icons/icon-<n>.png   the same at the iPhone sizes (180, 120, 87, 80, 60, 58, 40) for checking it small
//   launch.png           the launch screen's image (1290x2796, the 3x slot): the Face-off icon as a full page, the logo above the two
//                        characters; launch@2x.png (860x1864) and launch@1x.png (430x932) the same drawn at the 2x and 1x slots' sizes
//   jarhad-mark-512.png  a small JarHad Labs mark (the studio's logo, assets/brand/jarhad-labs-logo.svg, without its background)
// docs/ios-plan.md ("App icon and launch screen") says where each goes in Xcode.
//   node scripts/make-app-icons.js [icon]        (npm run app-icons; icon: the icon alone, the launch screen and the mark left as they are)
const fs = require('node:fs');
const path = require('node:path');
const { INK, CREAM, O, X, fonts, chaos } = require('./make-share-images.js');
const { APP_ICON, launchArt, LAUNCH_W, LAUNCH_H } = require('./icon-options.js');
const ICON_SVG = APP_ICON();
const IOS_ICON = path.join(__dirname, '..', 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png');
const SIZES = [180, 120, 87, 80, 60, 58, 40];
const OUT = path.join(__dirname, '..', 'assets', 'app');
const LOGO = fs.readFileSync(path.join(__dirname, '..', 'assets', 'brand', 'jarhad-labs-logo.svg'), 'utf8');

const page = (w, h, css, body, bg = CREAM) => `<!doctype html><meta charset="utf-8"><style>${fonts}
*{box-sizing:border-box;margin:0} html,body{width:${w}px;height:${h}px;overflow:hidden}
body{background:${bg};position:relative;font-family:'Patrick Hand',cursive;color:${INK}}
.rays{position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 50%, rgba(246,194,27,.20) 0 7.5deg, transparent 7.5deg 15deg)}
.vig{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%, transparent 55%, rgba(22,18,16,.14))}
${css}</style>${body}`;
// The icon: the drawing at any size (an SVG, so every size is drawn, not scaled down from a picture).
const ICON = s => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${s}px;height:${s}px;overflow:hidden}svg{display:block;width:${s}px;height:${s}px}</style>${ICON_SVG}`;
// The launch screen (November 2026: the Face-off icon as a full page, in place of the logo on plain cream): the icon's red
// and yellow halves, rays, halftone, clash burst and squaring-up characters (scripts/icon-options.js launchArt), with the
// game's logo above them as the main menu draws it (TIC TAC in Bangers, white in an ink outline with a hard shadow, over the
// white CHAOS! burst with its red word). A phone-tall picture the storyboard fills the screen with (aspect fill):
// everything inside LAUNCH_SAFE, so no iPhone's crop, status bar or home indicator reaches it. Fixed colours only: the
// launch screen is the same in Dark Mode (the app is always light, Info.plist UIUserInterfaceStyle).
// An iPad's is a square: the same page at the same height with its sides carried on, so either way up it fills the screen
// with the logo and the two characters whole.
const LAUNCH = (W = LAUNCH_W, H = LAUNCH_H, P = W) => page(W, H, `
.art{position:absolute;inset:0} .art svg{display:block;width:100%;height:100%}
.title{position:absolute;left:0;right:0;top:${H * .16}px;display:flex;flex-direction:column;align-items:center}
.tt{font-family:'Bangers',sans-serif;font-size:${P * .25}px;line-height:.95;color:#fff;-webkit-text-stroke:${P * .024}px ${INK};paint-order:stroke fill;letter-spacing:${P * .01}px;transform:rotate(-4deg);text-shadow:${P * .014}px ${P * .016}px 0 ${INK}}
.bw{width:${P * .74}px;height:${P * .37}px;margin-top:${-P * .03}px;transform:rotate(3deg)} .bw svg{width:100%;height:100%;overflow:visible}
.ct{font-family:'Bangers',sans-serif;fill:${X};stroke:${INK};stroke-width:7;paint-order:stroke fill;letter-spacing:4px}`,
`<div class="art">${launchArt(W, H, P)}</div><div class="title"><div class="tt">TIC TAC</div><div class="bw">${chaos}</div></div>`, O);
// The studio's mark: the logo's drawing without its background square, on a transparent canvas.
const MARK = s => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${s}px;height:${s}px;overflow:hidden;background:transparent}svg{width:${s}px;height:${s}px;display:block}</style>${LOGO.replace(/<rect width="1024" height="1024"[^>]*\/>\s*/, '')}`;

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const shot = async (html, w, h, file, transparent) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    const buf = await p.screenshot({ type: 'png', omitBackground: !!transparent }); await p.close();
    fs.writeFileSync(path.join(OUT, file), buf);
  };
  await shot(ICON(1024), 1024, 1024, 'icon-1024.png');
  fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
  for (const n of SIZES) await shot(ICON(n), n, n, path.join('icons', `icon-${n}.png`));
  if (fs.existsSync(path.dirname(IOS_ICON))) fs.copyFileSync(path.join(OUT, 'icon-1024.png'), IOS_ICON);   // (ios/ committed: in step without a full npm run ios:build)
  if (process.argv[2] !== 'icon') {
    await shot(LAUNCH(), LAUNCH_W, LAUNCH_H, 'launch.png');
    for (const k of [2, 1]) await shot(LAUNCH(LAUNCH_W * k / 3, LAUNCH_H * k / 3), LAUNCH_W * k / 3, LAUNCH_H * k / 3, `launch@${k}x.png`);   // (each scale its own size: a launch image is decoded whole)
    for (const k of [2, 1]) await shot(LAUNCH(1024 * k, 1024 * k, 1024 * k * LAUNCH_W / LAUNCH_H), 1024 * k, 1024 * k, `launch-ipad@${k}x.png`);
    await shot(MARK(512), 512, 512, 'jarhad-mark-512.png', true);
  }
  await b.close();
  console.log('Wrote', fs.readdirSync(OUT).join(', '));
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
