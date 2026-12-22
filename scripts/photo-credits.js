'use strict';
// Writes photo-credits.html, the page that says who took each of Drop a Pin's photos (its licences ask for it): run
// `node scripts/photo-credits.js` after adding one (src/games/geopin/photos.js and credits.js; tests/games/geopin.test.js
// holds the page to them). It names every place, so the game links to it from the credits alone, never beside a photo.
const fs = require('fs'), path = require('path');
const { PHOTOS } = require('../src/games/geopin/photos.js'), { LICENCES, PHOTO_BY, photoLink } = require('../src/games/geopin/credits.js');
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const page = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Drop a Pin photo credits | Tic Tac Chaos</title>
<style>
body { margin: 0; background: #f4e6c8; color: #161210; font: 16px/1.45 system-ui, -apple-system, sans-serif; }
main { max-width: 640px; margin: 0 auto; padding: 24px 18px 48px; }
h1 { font-size: 24px; margin: 0 0 8px; }
li { margin: 0 0 6px; overflow-wrap: anywhere; }
a { color: inherit; }
</style>
</head>
<body>
<main>
<h1>Drop a Pin photo credits</h1>
<p>The street photos in Drop a Pin come from <a href="https://panoramax.xyz">Panoramax</a>, an open collection of street-level pictures. Each was cropped and made smaller, and stays under its own licence: <a href="${LICENCES[0][1]}">${LICENCES[0][0]}</a> or <a href="${LICENCES[1][1]}">${LICENCES[1][0]}</a>. The map is made from Natural Earth (public domain).</p>
<ol>
${PHOTOS.map((q, i) => `<li><a href="${esc(photoLink(i))}">${esc(q[2])}</a>: ${esc(PHOTO_BY[i][0])}, ${LICENCES[PHOTO_BY[i][1]][0]}</li>`).join('\n')}
</ol>
</main>
</body>
</html>
`;
module.exports = { page };
if (require.main === module) { fs.writeFileSync(path.join(__dirname, '..', 'photo-credits.html'), page()); console.log(`photo-credits.html: ${PHOTOS.length} photos`); }
