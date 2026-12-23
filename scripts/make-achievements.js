'use strict';
// The Game Center achievements' pictures (assets/achievements/<id>.png, 1024x1024, opaque RGB, as App Store Connect asks)
// and docs/game-center.md, the sheet to fill App Store Connect in from: both from src/ui/achievements.js. Game Center cuts
// each picture to a circle, so everything that matters stays inside one. Original art: the game's own characters.
//   npm run achievements [-- <id> ...]   (some pictures alone; the sheet is always written)
const fs = require('node:fs');
const path = require('node:path');
const { CC, INK, sunburst, halftone, ccBurst, mascot, line, g, die, card, ball, coin, xMark, oMark } = require('./icon-options.js');
const { fonts } = require('./make-share-images.js');
const { ACHIEVEMENTS, ACH_PREFIX } = require('../src/ui/achievements.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'assets', 'achievements'), DOC = path.join(ROOT, 'docs', 'game-center.md');

const SKY = '#58a8cf', TEAL = '#2f9e8f', PLUM = '#8a5bb8', GREEN = '#4e9d3a', PINK = '#ff86b9', NAVY = '#2d4a7c';
const W = '#fff';
// Words and numbers in the game's display face, inked round.
const word = (t, x, y, size, fill = W, rot = 0) => `<text x="${x}" y="${y}" font-size="${size}" font-family="Bangers" text-anchor="middle" dominant-baseline="central" fill="${fill}" stroke="${INK}" stroke-width="${Math.round(size * .13)}" paint-order="stroke fill" stroke-linejoin="round" transform="rotate(${rot} ${x} ${y})">${t}</text>`;
const badge = (t, x = 748, y = 742) => ccBurst(x, y, 190, 190, 11, 6, W, 16) + word(t, x, y + 6, t.length > 2 ? 150 : 190, CC.X, -6);
const flame = (x, y, k, a, b) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-linejoin="round"><path d="M0 -330C70 -220 40 -170 105 -120C125 -165 120 -200 110 -235C230 -120 270 10 230 130C195 250 100 310 0 310C-100 310 -195 250 -230 130C-262 20 -205 -70 -150 -150C-140 -105 -125 -80 -95 -60C-90 -170 -60 -250 0 -330Z" fill="${a}" stroke-width="22"/><path d="M0 -110C40 -30 130 10 125 120C120 215 60 262 0 262C-60 262 -120 215 -125 120C-128 40 -40 -20 0 -110Z" fill="${b}" stroke="none"/></g>`;
const arrow = (x, y, r, col) => `<g fill="none" stroke-linecap="round"><path id="a" d="M${x - r} ${y + 70}A${r} ${r} 0 1 1 ${x + r * .72} ${y + r * .7}" stroke="${INK}" stroke-width="106"/></g>`
  + `<g fill="${col}" stroke="${INK}" stroke-width="22" stroke-linejoin="round"><path d="M${x - r - 128} ${y + 40}H${x - r + 128}L${x - r} ${y + 205}Z"/></g><path d="M${x - r} ${y + 70}A${r} ${r} 0 1 1 ${x + r * .72} ${y + r * .7}" stroke="${col}" stroke-width="64" fill="none" stroke-linecap="round"/>`;
const cup = (x, y, k, col) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="20" stroke-linejoin="round" stroke-linecap="round"><path d="M-150 -150H-245C-250 -20 -190 40 -110 50M150 -150H245C250 -20 190 40 110 50" fill="none" stroke-width="64"/><path d="M-150 -150H-245C-250 -20 -190 40 -110 50M150 -150H245C250 -20 190 40 110 50" fill="none" stroke="${col}" stroke-width="26"/><path d="M-40 90H40L60 210H-60Z" fill="${col}"/><rect x="-140" y="205" width="280" height="80" rx="16" fill="${W}"/><path d="M-175 -215H175C175 0 120 120 0 120C-120 120 -175 0 -175 -215Z" fill="${col}"/></g>`;
const person = (x, y, k, col) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="22" stroke-linejoin="round"><path d="M-190 250C-190 90 -110 40 0 40C110 40 190 90 190 250Z" fill="${col}"/><circle cy="-80" r="128" fill="#f0c49a"/><path d="M-128 -90C-130 -200 -70 -235 5 -235C90 -235 132 -180 127 -90C80 -110 50 -140 30 -165C-10 -120 -70 -95 -128 -90Z" fill="#5a3a28"/><path d="M-48 -72V-52M48 -72V-52" stroke-width="26" stroke-linecap="round"/><path d="M-48 -12Q0 34 48 -12" fill="none" stroke-width="18" stroke-linecap="round"/></g>`;
const board = (x, y, s, w = 40) => [[-.5, -1.5, -.5, 1.5], [.5, -1.5, .5, 1.5], [-1.5, -.5, 1.5, -.5], [-1.5, .5, 1.5, .5]].map(([a, b, c, d]) => line(x + a * s, y + b * s, x + c * s, y + d * s, INK, w)).join('');
const back = (bg, rays = .2) => `<rect width="1024" height="1024" fill="${bg}"/>` + sunburst(512, 512, 14, W, rays, .1) + halftone(100, 924, 560, INK, .2) + halftone(924, 100, 560, INK, .2);
const puff = (r = 400, seed = 3) => ccBurst(512, 512, r, r, 14, seed, W, 18);
const streak = (n, bg, a, b) => back(bg) + flame(512, 520, 1.3, a, b) + word(n, 512, 640, n.length > 1 ? 330 : 390, W, -5);
const win = { mouth: 'open', shadow: 2.4, eyes: 1.25 };

const ART = {
  first_win: () => back(SKY) + puff() + mascot('X', 512, 520, 600, -6, { ...win, look: [0, -1.5] }),
  stranger_danger: () => back(PLUM) + mascot('X', 350, 560, 440, -8, { mouth: 'grin', shadow: 2.4, look: [2.6, 0] })
    + `<g><circle cx="690" cy="470" r="150" fill="none" stroke="${INK}" stroke-width="124"/>` + word('?', 690, 480, 250, W, 8) + '</g>',
  on_a_roll: () => streak('3', SKY, '#ff8a1f', '#ffd45a'),
  unstoppable: () => streak('5', TEAL, CC.X, '#ff9d3c'),
  untouchable: () => streak('10', NAVY, PLUM, PINK),
  shutout: () => back(GREEN) + `<g transform="rotate(-5 512 512)"><rect x="196" y="196" width="632" height="632" rx="44" fill="${CC.PAPER}" stroke="${INK}" stroke-width="20"/>` + board(512, 512, 188, 30)
    + [[0, 0], [1, 1], [2, 2]].map(([c, r]) => xMark(324 + c * 188, 324 + r * 188, 46, CC.X, 34, 24)).join('') + '</g>',
  comeback: () => back('#ff8a1f') + arrow(512, 500, 310, W) + mascot('O', 530, 520, 400, 6, { ...win, fill: '#ff8a1f' }),
  x_factor: () => back(CC.O) + mascot('X', 460, 450, 640, -6, { mouth: 'grin', brows: 1, shadow: 2.4, look: [1.5, 1] }) + badge('10'),
  o_yeah: () => back(CC.X) + mascot('O', 460, 450, 640, 6, { ...win, look: [1.5, 1] }) + badge('10'),
  every_which_way: () => back(PINK, .28) + `<circle cx="512" cy="512" r="390" fill="${CC.PAPER}" stroke="${INK}" stroke-width="20"/>` + board(512, 512, 180, 26)
    + [-180, 0, 180].flatMap(d => [[242, 512 + d, 782, 512 + d], [512 + d, 242, 512 + d, 782]]).concat([[262, 262, 762, 762], [762, 262, 262, 762]]).map((l, i) => line(...l, INK, 44) + line(...l, [CC.X, SKY, GREEN, PLUM][i % 4], 24)).join(''),
  jack_of_all_games: () => back(TEAL) + puff(420, 5) + card(610, 385, 190, 260, W, '', 14) + `<g transform="rotate(14 610 385)">${xMark(610, 385, 48, CC.X, 30, 0)}</g>` + die(395, 400, 220, W, INK, 5, -12) + ball(400, 660, 112, SKY, W) + coin(630, 655, 116, CC.O, '#d79a10') + oMark(630, 655, 40, INK, 18, 0),
  human_touch: () => back(SKY) + person(470, 500, 1.35, GREEN) + badge('10'),
  rivals: () => back(NAVY, .14) + ccBurst(512, 470, 150, 150, 11, 4, W, 14) + mascot('X', 330, 470, 390, -8, { mouth: 'grin', brows: 1, shadow: 2.4, look: [2.4, 0] }) + mascot('O', 694, 470, 380, 8, { mouth: 'grin', brows: 1, shadow: 2.4, look: [-2.4, 0] }) + badge('5', 512, 770),
  regular: () => back(GREEN) + puff(420, 7) + word('100', 512, 520, 370, CC.O, -5),
  chaos_champion: () => back(CC.X) + cup(512, 470, 1.35, CC.O) + `<g transform="translate(0 -110)">${word('50', 512, 500, 210, W, -4)}</g>`,
};

function sheet() {
  const total = ACHIEVEMENTS.reduce((n, a) => n + a.points, 0);
  return `# Game Center achievements: what goes in App Store Connect

Written by \`npm run achievements\` from \`src/ui/achievements.js\`. Change them there, never here.

1. In App Store Connect open Tic Tac Chaos and click **Game Center** in the sidebar. In Achievements click **Add Achievement** (the **+** once there is one), once for each row below.
2. Type the reference name and the Achievement ID exactly, then Create. The ID can never be changed.
3. Fill in the points. Hidden: **No**. Achievable more than once: **No**.
4. **Add Localization**, English (U.S.): the title, both descriptions and the picture from \`assets/achievements/\`. Save.
5. When the 1.47 build is ready: turn on **Game Center** on that version's page, then add all ${ACHIEVEMENTS.length} achievements to the same review submission (each one's **Add for Review**). Players see them once Apple approves them.

${ACHIEVEMENTS.length} achievements, ${total} of Apple's 1,000 points.

| Reference name and title | Achievement ID | Points | Pre-earned description | Earned description | Picture |
|---|---|---|---|---|---|
${ACHIEVEMENTS.map(a => `| ${a.title} | \`${ACH_PREFIX}${a.id}\` | ${a.points} | ${a.todo} | ${a.done} | \`${a.id}.png\` |`).join('\n')}

Testing: on a build run from Xcode, Game Center uses its sandbox. They show as prerelease until Apple approves them.
The app's part: \`ios/App/App/GameCenterPlugin.swift\`, \`src/net/gamecenter.js\`.
`;
}
async function main() {
  fs.writeFileSync(DOC, sheet());
  const only = process.argv.slice(2), ids = Object.keys(ART).filter(id => !only.length || only.includes(id));
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require('playwright');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  for (const id of ids) {
    await p.setContent(`<!doctype html><meta charset="utf-8"><style>${fonts} html,body{margin:0;overflow:hidden} svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${ART[id]()}</svg>`);
    await p.evaluate(() => Promise.all([document.fonts.load('40px Bangers'), document.fonts.ready]));
    await p.screenshot({ path: path.join(OUT, id + '.png') });
  }
  await b.close();
  console.log(`${ids.length} pictures in assets/achievements, the sheet in docs/game-center.md`);
}
module.exports = { ART, sheet };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
