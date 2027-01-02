import { devAct } from '../net/tracking.js';
// The growth loop's result card (redesigned December 2026 to read at a glance as a small picture in a chat): a match's result
// as a square picture (1080 x 1080: a square fills a chat bubble without cropping) in the game's own look (Comic Chaos: an
// ink-outlined panel, Bangers and Comic Neue, the # board with the X and O characters, the palette's colors). What it says
// first is who won, in one huge word on a burst, and the whole card changes with it:
//   a win   "I WON!"   red on a yellow burst, the loud page (the menu's red and yellow, rays, halftone);
//   a loss  "I LOST!"  blue on a white burst, the results' loss page (sea blue over stone), no rays;
//   a draw  "DRAW!"    red on a white burst, plain cream paper;
//   a shared phone (nobody is "me"): "<NAME> WINS!" on the winner's color, the loud page.
// Under it one caption line (who beat whom), the final board with the winning line struck through, the logo and "Play free
// at tictacchaos.com". The share text ends with the web game's link (net/platform.js playLink, its source tagged: a tap
// is playing at once, no install; December 2026, in place of the App Store's link); no rematch code. A second, tall card
// (1080 x 1920, STORY: the same picture in the middle of a full-screen page, room above and below for a story's own
// stickers and link) goes out from Story, for Instagram and the like. The win screen's Share
// makes it on a canvas and hands it to the share sheet as a PNG (net/platform.js shareFile); where there is none it is
// saved and its text copied. The text and the layout are worked out apart from the canvas (cardData, fitSize, toonSvg:
// tests/ui/sharecard.test.mjs); paintCard alone draws. `node scripts/share-card-shots.js` writes every kind as PNGs.
import { hashPath } from './hash.js';
import { playerName } from '../core/match.js';
import { other } from '../core/util.js';
import { copyText, downloadFile, playLink, shareFile } from '../net/platform.js';
import { esc, state } from './app.js';
import { toonG } from './art.js';
import { fitBox } from './gear.js';
import { CICON, smallPanel } from './comic.js';
import { render } from './render.js';

export const CARD = 1080;                          // the picture's side, in pixels
export const CARD_FILE = 'tic-tac-chaos-result.png';
export const STORY = 1920, STORY_FILE = 'tic-tac-chaos-story.png';   // the tall card's height (9:16), and its file
import { APP_STORE_URL } from '../net/platform.js';
export { APP_STORE_URL };   // the link every shared result carries (the campaign link: net/platform.js)
const LG = "'Bangers', 'Luckiest Guy', 'Arial Black', sans-serif", PH = "'Comic Neue', 'Comic Sans MS', cursive";   // (Comic Chaos: Bangers for the headline, Comic Neue for small text)

// ----- what the card says (pure) -----
// The side this phone played: ours online, the person's against the computer, none on a shared phone.
export function perspective(st) {
  if (st.online) return st.online.me === 'X' || st.online.me === 'O' ? st.online.me : null;
  if (st.cpu && st.cpu.length === 1) return other(st.cpu);
  return null;
}
const isCpu = (st, p) => !st.online && !!st.cpu && st.cpu.includes(p);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Everything the card and its text need, from the finished match. opts: link (the link the text ends with; the web game's,
// tagged 'share', by default), tall (the story card: its link tagged 'story').
export function cardData(st, opts = {}) {
  const w = st.winner, me = perspective(st), won = w === 'X' || w === 'O';
  const names = { X: playerName(st, 'X'), O: playerName(st, 'O') };
  const said = p => (isCpu(st, p) ? 'the computer' : names[p]);               // in a sentence, the computer is "the computer"
  const counts = { X: (st.counts && st.counts.X) || 0, O: (st.counts && st.counts.O) || 0 };
  const link = opts.link || playLink(opts.tall ? 'story' : 'share');         // (no rematch code on the card or in its link: November 2026)
  const outcome = !won ? 'draw' : me == null ? 'named' : w === me ? 'win' : 'loss';
  const get = `Play free: ${link}`;
  let title, text, head;
  if (!won) {
    title = me ? `I drew with ${said(other(me))}` : `${said('X')} and ${said('O')} drew`;
    head = 'DRAW!';
    text = me ? `I just drew with ${said(other(me))} at Tic Tac Chaos! ${get}` : `${said('X')} and ${said('O')} just drew at Tic Tac Chaos! ${get}`;
  } else {
    const l = other(w);
    title = outcome === 'win' ? `I beat ${said(l)}` : outcome === 'loss' ? `${said(w)} beat me` : `${said(w)} beat ${said(l)}`;   // (first person where this phone played a side, as the headline and the text are)
    head = outcome === 'win' ? 'I WON!' : outcome === 'loss' ? 'I LOST!' : `${names[w].toUpperCase()} WINS!`;
    text = outcome === 'win' ? `I just beat ${said(l)} at Tic Tac Chaos! Think you can beat me? ${get}`
      : outcome === 'loss' ? `${said(w)} just beat me at Tic Tac Chaos! Think you can do better? ${get}`
      : `${said(w)} just beat ${said(l)} at Tic Tac Chaos! ${get}`;
  }
  title = cap(title); text = cap(text);                                      // ("the computer" at the start of a sentence)
  return {
    outcome, winner: won ? w : null, me, names, counts, link, head, title, text, tall: !!opts.tall,
    owners: (st.squares || []).map(s => (s && (s.owner === 'X' || s.owner === 'O') ? s.owner : null)),
    winLine: Array.isArray(st.winLine) ? st.winLine.slice() : [],
  };
}
// A type size that fits a width: shrunk in steps of 2, never below min. measure(text, size) gives the width at a size.
export function fitSize(measure, text, maxW, size, min = 22) {
  while (size > min && measure(text, size) > maxW) size -= 2;
  return size;
}
// The X or O character as a self-contained SVG (art.js toonG, its classes styled inline from the palette): drawn on the
// canvas through an Image from a data: URL.
export function toonSvg(p, pal) {
  const w = p === 'X' ? 26 : 25, col = p === 'X' ? pal.x : pal.o;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fitBox(p).join(' ')}" width="400" height="400"><style>.ol{stroke:${pal.ink};fill:none;stroke-linecap:round;stroke-width:${w}}.fl{stroke:${col};fill:none;stroke-linecap:round;stroke-width:15}.eye{fill:#fff;stroke:${pal.ink};stroke-width:3}.pup{fill:${pal.ink}}.mouth{fill:none;stroke:${pal.ink};stroke-width:3.5;stroke-linecap:round}</style>${toonG(p)}</svg>`;
}
export const toonUrl = (p, pal) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toonSvg(p, pal));
// The colors, from the page's style tokens (styles.css :root), with the same values as fallbacks.
const FALLBACK = { bg: '#f4e6c8', paper: '#fff8e8', panel2: '#efe0bf', ink: '#161210', muted: '#6b5a45', x: '#e5432a', o: '#f6c21b', red: '#e5432a', yellow: '#f6c21b', xs: '#f9c7b6', os: '#fbe39a', green: '#4e9d3a', sea: '#3f8fbf', sea2: '#58a8cf', stone: '#d9c7a6' };
const TOKEN = { bg: '--bg', paper: '--paper', panel2: '--panel-2', ink: '--ink', muted: '--muted', x: '--x', o: '--o', red: '--cr', yellow: '--cy', xs: '--x-soft', os: '--o-soft', green: '--green', sea: '--sea', sea2: '--sea-2', stone: '--stone' };
export function palette() {
  const pal = Object.assign({}, FALLBACK);
  try {
    const cs = getComputedStyle(document.documentElement);
    for (const k in TOKEN) { const v = cs.getPropertyValue(TOKEN[k]).trim(); if (v) pal[k] = v; }
  } catch (e) { /* (the fallbacks) */ }
  return pal;
}

// ----- the layout (one square: every box in card pixels) -----
export const LAYOUT = {
  frame: { inset: 22, line: 10 },                 // the comic panel's ink outline
  burst: { y: 34, h: 330, w: 1000 }, headY: 262, headSize: 216, headMin: 84, headW: 760,   // the one huge word
  capY: 392, capH: 68, capSize: 42, capW: 820,    // who beat whom, on a white caption
  board: { top: 474, cell: 136, gap: 10 },        // 136 * 3 + 10 * 2 = 428 wide, in a white panel, centred
  footY: 1002, logoSize: 58, tagH: 60, tagSize: 34, tag: 'Play free at tictacchaos.com',
};
// The card's colors by its outcome: the page (two colors either side of a slant, or one), rays or none, the burst and its word.
export function cardLook(outcome, winner, pal) {
  if (outcome === 'win') return { top: pal.red, bottom: pal.yellow, rays: true, burst: pal.yellow, word: pal.red };
  if (outcome === 'loss') return { top: pal.sea2, bottom: pal.stone, rays: false, burst: '#ffffff', word: pal.sea };
  if (outcome === 'named') return { top: pal.red, bottom: pal.yellow, rays: true, burst: '#ffffff', word: winner === 'O' ? pal.o : pal.x };
  return { top: pal.bg, bottom: pal.bg, rays: false, burst: '#ffffff', word: pal.red };
}

// ----- the drawing (the browser only) -----
// A box with hand-drawn corners: radii, one per corner, like the squares' border-radius.
function rrect(ctx, x, y, w, h, r) {
  const [a, b, c, d] = r;
  ctx.beginPath();
  ctx.moveTo(x + a, y);
  ctx.lineTo(x + w - b, y); ctx.quadraticCurveTo(x + w, y, x + w, y + b);
  ctx.lineTo(x + w, y + h - c); ctx.quadraticCurveTo(x + w, y + h, x + w - c, y + h);
  ctx.lineTo(x + d, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - d);
  ctx.lineTo(x, y + a); ctx.quadraticCurveTo(x, y, x + a, y);
  ctx.closePath();
}
// A chunky box: an ink drop shadow under it, its fill, its ink outline.
function box(ctx, x, y, w, h, r, fill, pal, drop = 6) {
  ctx.fillStyle = pal.ink; rrect(ctx, x, y + drop, w, h, r); ctx.fill();
  ctx.fillStyle = fill; rrect(ctx, x, y, w, h, r); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = pal.ink; ctx.lineJoin = 'round'; ctx.stroke();
}
const font = (fam, size) => `${size}px ${fam}`;
const measurer = (ctx, fam) => (text, size) => { ctx.font = font(fam, size); return ctx.measureText(text).width; };
// Display type with the ink outline (the title's text-shadow, drawn: the shadow, the outline, the fill).
function outlined(ctx, text, x, y, size, fill, pal, width, drop) {
  ctx.font = font(LG, size); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round'; ctx.lineWidth = width; ctx.strokeStyle = pal.ink;
  if (drop) { ctx.fillStyle = pal.ink; ctx.fillText(text, x + drop[0], y + drop[1]); ctx.strokeText(text, x + drop[0], y + drop[1]); }
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}
// The character in a square: its picture, or (no picture) the same mark in the same colors, without the face.
function mark(ctx, p, img, x, y, s, pal) {
  if (img) { try { ctx.drawImage(img, x, y, s, s); return; } catch (e) { /* (drawn below) */ } }
  const u = s / 100, col = p === 'X' ? pal.x : pal.o;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pass = (w, c) => {
    ctx.lineWidth = w * u; ctx.strokeStyle = c; ctx.beginPath();
    if (p === 'X') { ctx.moveTo(x + 22 * u, y + 20 * u); ctx.lineTo(x + 78 * u, y + 80 * u); ctx.moveTo(x + 78 * u, y + 20 * u); ctx.lineTo(x + 22 * u, y + 80 * u); }
    else ctx.arc(x + 50 * u, y + 50 * u, 32 * u, 0, Math.PI * 2);
    ctx.stroke();
  };
  pass(p === 'X' ? 26 : 25, pal.ink); pass(15, col);
}
// A color at no opacity (a glow fades to its own color, never through grey): '#rgb', '#rrggbb' or 'rgb(...)'.
export function clear(col) {
  const c = String(col).trim();
  if (c[0] === '#') { const h = c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1, 7); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},0)`; }
  const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).slice(0, 3); return `rgba(${v.join(',')},0)`; }
  return 'rgba(255,255,255,0)';
}
// A comic burst (spikes) about (x, y): the same 12-point shape as the page's (fx.js burstSvg), pseudo-random by seed.
function burstPath(ctx, x, y, rx, ry, seed) {
  let sd = seed * 7919 + 13; const r = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const n = 12; ctx.beginPath();
  for (let k = 0; k < n * 2; k++) {
    const a = k * Math.PI / n - Math.PI / 2, f = k % 2 === 0 ? 0.88 + r() * 0.12 : 0.62 + r() * 0.08;
    const px = x + Math.cos(a) * rx * f, py = y + Math.sin(a) * ry * f;
    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
// The page's halftone: small ink dots over the whole panel (decoration).
function halftone(ctx, x, y, w, h, pal, alpha) {
  ctx.save(); ctx.fillStyle = pal.ink; ctx.globalAlpha = alpha;
  for (let j = 0, yy = y; yy < y + h; yy += 22, j++) for (let xx = x + (j % 2 ? 11 : 0); xx < x + w; xx += 22) { ctx.beginPath(); ctx.arc(xx, yy, 4.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
// The whole card on a 2d context (CARD x CARD): d from cardData, pal from palette, imgs the two characters' Images (or null).
// The tall card (d.tall): the page fills 1080 x STORY and the square card's content sits in its middle (moved down by
// half the difference), so a story's own top and bottom bars and a link sticker have clear room.
export function paintCard(ctx, d, pal, imgs) {
  const L = LAYOUT, W = CARD, H = d.tall ? STORY : CARD, oy = (H - W) / 2, cx = W / 2, look = cardLook(d.outcome, d.winner, pal);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pal.ink; ctx.fillRect(0, 0, W, H);                          // (the ink the panel sits on)
  const f = L.frame.inset, fw = W - 2 * f, fh = H - 2 * f, b = L.burst;
  ctx.save(); ctx.beginPath(); ctx.rect(f, f, fw, fh); ctx.clip();
  ctx.fillStyle = look.bottom; ctx.fillRect(f, f, fw, fh);                     // the page: two colors either side of a slant (the menu's, the loss screen's), or one
  if (look.top !== look.bottom) { ctx.fillStyle = look.top; ctx.beginPath(); ctx.moveTo(f, f); ctx.lineTo(W - f, f); ctx.lineTo(W - f, 330 + oy); ctx.lineTo(f, 640 + oy); ctx.closePath(); ctx.fill(); }
  const by = b.y + b.h / 2 + oy;
  if (look.rays) {                                                            // rays out of the headline (a win's alone)
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7 + 0.1, a2 = a + Math.PI / 16; ctx.beginPath(); ctx.moveTo(cx, by); ctx.lineTo(cx + Math.cos(a) * 2600, by + Math.sin(a) * 2600); ctx.lineTo(cx + Math.cos(a2) * 2600, by + Math.sin(a2) * 2600); ctx.closePath(); ctx.fill(); }
  }
  halftone(ctx, f, f, fw, fh, pal, look.top === look.bottom ? 0.07 : 0.12);
  ctx.restore();
  ctx.lineWidth = L.frame.line; ctx.strokeStyle = pal.ink; ctx.lineJoin = 'miter'; ctx.strokeRect(f, f, fw, fh);
  ctx.translate(0, oy);                                                       // (from here on the square card's own layout)
  { const by = b.y + b.h / 2;
  // the one huge word on its burst
  ctx.save(); ctx.lineJoin = 'round';
  ctx.fillStyle = pal.ink; burstPath(ctx, cx + 12, by + 14, b.w / 2, b.h / 2, 3); ctx.fill();
  ctx.fillStyle = look.burst; burstPath(ctx, cx, by, b.w / 2, b.h / 2, 3); ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = pal.ink; ctx.stroke();
  ctx.restore(); }
  const hSize = fitSize(measurer(ctx, LG), d.head, L.headW, L.headSize, L.headMin);
  outlined(ctx, d.head, cx, L.headY - (L.headSize - hSize) * 0.34, hSize, look.word, pal, Math.max(14, hSize * 0.11), [6, 9]);
  // who beat whom: one caption line
  ctx.font = `bold ${L.capSize}px ${PH}`;
  const cSize = fitSize((t, sz) => { ctx.font = `bold ${sz}px ${PH}`; return ctx.measureText(t).width; }, d.title, L.capW - 56, L.capSize, 26);
  ctx.font = `bold ${cSize}px ${PH}`; const cw = Math.min(L.capW, ctx.measureText(d.title).width + 64);
  box(ctx, cx - cw / 2, L.capY - L.capH / 2, cw, L.capH, [4, 4, 4, 4], '#ffffff', pal, 6);
  ctx.fillStyle = pal.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(d.title, cx, L.capY + 2);
  // the board: a white comic panel, each claimed square a small burst in its color under its character, the winning
  // line's bursts in the full color; the # (ui/hash.js, as on the page) over them; the winning line struck through
  const { cell, gap, top } = L.board, size = cell * 3 + gap * 2, left = (W - size) / 2, sp = size / 3;
  box(ctx, left - 30, top - 28, size + 60, size + 56, [6, 6, 6, 6], '#ffffff', pal, 10);
  const mid = i => [left + (i % 3) * sp + sp / 2, top + Math.floor(i / 3) * sp + sp / 2];
  for (let i = 0; i < 9; i++) {
    const own = d.owners[i]; if (!own) continue;
    const [mx, my] = mid(i), win = d.winLine.includes(i);
    ctx.save(); ctx.lineJoin = 'round';
    ctx.fillStyle = win ? (own === 'X' ? pal.x : pal.o) : (own === 'X' ? pal.xs : pal.os);
    burstPath(ctx, mx, my, sp * 0.5, sp * 0.5, i + 1); ctx.fill(); ctx.lineWidth = win ? 5 : 3; ctx.strokeStyle = pal.ink; ctx.stroke();
    ctx.restore();
  }
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = pal.ink; ctx.lineWidth = 13;
  hashPath(ctx, left, top, size); ctx.stroke(); ctx.restore();
  if (d.winLine.length === 3) {                                               // three in a row: struck through, end to end, under the characters (their faces stay)
    const [x1, y1] = mid(d.winLine[0]), [x2, y2] = mid(d.winLine[2]), n = Math.hypot(x2 - x1, y2 - y1) || 1, ex = (x2 - x1) / n * sp * 0.42, ey = (y2 - y1) / n * sp * 0.42;
    ctx.save(); ctx.lineCap = 'round';
    for (const [w, col] of [[30, pal.ink], [14, '#ffffff']]) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x1 - ex, y1 - ey); ctx.lineTo(x2 + ex, y2 + ey); ctx.stroke(); }
    ctx.restore();
  }
  for (let i = 0; i < 9; i++) {
    const own = d.owners[i]; if (!own) continue;
    const r = Math.floor(i / 3), c = i % 3, x = left + c * sp, y = top + r * sp;
    mark(ctx, own, imgs && imgs[own], x + sp * 0.17, y + sp * 0.17, sp * 0.66, pal);
  }
  // the foot: the logo, and where to get the game
  ctx.font = font(LG, L.logoSize); const lw = ctx.measureText('TIC TAC CHAOS').width;
  ctx.font = `bold ${L.tagSize}px ${PH}`; const tw = ctx.measureText(L.tag).width + 56, all = lw + 34 + tw, x0 = cx - all / 2;
  outlined(ctx, 'TIC TAC CHAOS', x0 + lw / 2, L.footY + L.logoSize * 0.36, L.logoSize, pal.yellow, pal, 12, [3, 5]);
  box(ctx, x0 + lw + 34, L.footY - L.tagH / 2, tw, L.tagH, [4, 4, 4, 4], '#ffffff', pal, 6);
  ctx.font = `bold ${L.tagSize}px ${PH}`; ctx.fillStyle = pal.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L.tag, x0 + lw + 34 + tw / 2, L.footY + 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
const wait = ms => new Promise(res => setTimeout(res, ms));
// The two fonts (embedded data: fonts, fonts.css: loaded the first time they are asked for), within a short wait.
function fontsReady() {
  try {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load(`${LAYOUT.headSize}px 'Bangers'`), document.fonts.load(`bold ${LAYOUT.tagSize}px 'Comic Neue'`)]).catch(() => {});
  } catch (e) { return Promise.resolve(); }
}
function toonImage(p, pal) {
  return new Promise(res => {
    try {
      const img = new Image();
      img.onload = () => res(img); img.onerror = () => res(null);
      img.src = toonUrl(p, pal);
    } catch (e) { res(null); }
  });
}
// The card as a canvas. opts.waitMs caps the wait for the fonts and the pictures (the card is drawn without them after it).
export async function renderCard(d, opts = {}) {
  const pal = palette(), cap = opts.waitMs == null ? 2000 : opts.waitMs;
  const cv = document.createElement('canvas'); cv.width = CARD; cv.height = d.tall ? STORY : CARD;
  const ctx = cv.getContext('2d');
  const imgs = {};
  await Promise.race([Promise.all([fontsReady(), toonImage('X', pal).then(i => { imgs.X = i; }), toonImage('O', pal).then(i => { imgs.O = i; })]), wait(cap)]);
  paintCard(ctx, d, pal, imgs);
  return cv;
}
const toBlob = cv => new Promise(res => { try { cv.toBlob(b => res(b || null), 'image/png'); } catch (e) { res(null); } });

// ----- the win screen's Share result -----
export let shareNote = '';                         // the line under the button: what happened when there was no share sheet
let shareBusy = false, noteTimer = null, cache = null;   // cache: the last card made for this result { key, blob, text }
function setNote(text, ms) {
  shareNote = text; clearTimeout(noteTimer); noteTimer = null;
  if (text && ms) noteTimer = setTimeout(() => { shareNote = ''; render(); }, ms);
}
const cancelled = e => !!e && (e.name === 'AbortError' || /cancel/i.test(String(e.message || '')));
export async function shareResult(tall) {
  devAct('share', tall ? 'story' : undefined);                    // (the growth events: a result shared, the tall card apart: net/tracking.js)
  if (shareBusy || !state.winner) return;
  const file = tall ? STORY_FILE : CARD_FILE;
  shareBusy = true; setNote('Making your card…'); render();
  try {
    const d = cardData(state, { tall: !!tall }), key = JSON.stringify([d.owners, d.head, d.title, d.link, d.tall]);
    if (!cache || cache.key !== key) {
      const blob = await toBlob(await renderCard(d));
      if (!blob) throw new Error('canvas');
      cache = { key, blob, text: d.text };
    }
    let shared = false;
    try { shared = await shareFile(cache.blob, file, cache.text); }
    catch (e) { if (cancelled(e)) { setNote(''); return; } }
    if (shared) { setNote(''); return; }
    const saved = downloadFile(cache.blob, file);               // no share sheet: the picture saved, its text copied
    let copied = false;
    try { await copyText(cache.text); copied = true; } catch (e) { /* (said below) */ }
    setNote(saved && copied ? 'Card saved · text copied' : saved ? 'Card saved' : copied ? 'Text copied' : "Couldn't share the card", 2500);
  } catch (e) {
    setNote("Couldn't make the card", 2500);
  } finally {
    shareBusy = false; render();
  }
}
// The Share result panel (a small one, in the results screen's row of small panels) and its note line (always
// there, under the row, so nothing moves).
export function shareBtn() {
  return smallPanel('share-result', CICON.share, 'Share', { cls: 'c', k: 9, aria: 'Share result', attrs: shareBusy ? ' disabled' : '' });
}
// The tall card's panel beside it: the same result sized for a story (Instagram's and the like), through the share sheet.
export function storyBtn() {
  return smallPanel('share-story', CICON.story, 'Story', { cls: 'c', k: 10, aria: 'Share to your story', attrs: shareBusy ? ' disabled' : '' });
}
export function shareLine() { return `<div class="shline" role="status">${esc(shareNote)}</div>`; }
export function resetShare() { cache = null; setNote(''); }
