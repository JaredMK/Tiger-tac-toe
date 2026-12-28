// The walkthroughs in the "?" cards (December 2026): a short silent film of the game being played, a finger showing every
// tap and drag, over a caption for each part, above Play and Win. The films are the real game at the live settings
// (scripts/clips/, `npm run clips -- <game>`: assets/clips/<game>.mp4 and its first picture .jpg, and clipcues.js, when
// each caption begins); the captions are real text (cliptext.js). One <video> for the page: the card is drawn afresh with
// every render, so the film is put back into it where it was (clipMount, after each draw) and never starts again.
// Where they come from (the app carries them, and saves the live site's newer ones): clipdata.js. A film is fetched whole and played from memory: iPhones refuse a film from a server that answers a range with the whole
// file, as Firebase Hosting does. Plays by itself, muted and in line; where the phone will not have that (Low Power
// Mode) or motion is to be kept down, its first picture with a big play button. A tap on it stops and starts it, and the
// arrows either side of the caption play the part before or after (clipStep); neither closes the card. A film that cannot be had: the card without it.
import { DEMO } from './demo.js';
import { REDUCED, app, esc } from './app.js';
import { CHEV } from './art.js';
import { clipFilm, clipOf, clipPic, clipSwap, clipsFetch } from './clipdata.js';

const failed = new Set();                                          // the films that did not come, while their card is open
let now = null;                                                    // the film on show: { t, el, url, play, to (the part asked for before the film was in) }
export const hasClip = t => !DEMO && !!clipOf(t) && !failed.has(t);
// Which caption a moment of the film (ms) belongs to.
export function clipPart(t, ms) { const at = clipOf(t).at; let k = 0; while (k + 1 < at.length && ms >= at[k + 1]) k++; return k; }
const part = t => (now && now.t === t ? now.to ?? clipPart(t, now.el.currentTime * 1000) : 0);
// (every caption is on the page, one over the other, so the box is as tall as the tallest and nothing moves)
export function clipHtml(t) {
  if (!hasClip(t)) return '';
  const { size: [w, h], text } = clipOf(t), k = part(t);
  return `<div class="clip" data-clip="${t}"><button class="clipv" data-act="clip-tap" aria-label="Play or pause the walkthrough" style="--cr:${w} / ${h};background-image:url(${clipPic(t)})"><i class="clipgo" aria-hidden="true"></i></button>
    <div class="cliprow" data-act="clip-row"><button class="cliparr" data-act="clip-step" data-by="-1" aria-label="Step before"${k ? '' : ' disabled'}><i class="clipai">${CHEV}</i></button>
    <ol class="clipcaps">${text.map((s, i) => `<li${i === k ? ' class="on"' : ''}><b aria-hidden="true">${i + 1}</b><span>${esc(s)}</span></li>`).join('')}</ol>
    <button class="cliparr nx" data-act="clip-step" data-by="1" aria-label="Next step"${k < text.length - 1 ? '' : ' disabled'}><i class="clipai">${CHEV}</i></button></div></div>`;
}
const slot = t => app.querySelector(`.explain .clip[data-clip="${t}"]`);
function caption() {
  if (!now) return;
  const box = slot(now.t), k = part(now.t), last = clipOf(now.t).text.length - 1;
  if (!box) return;
  box.querySelectorAll('.clipcaps li').forEach((li, i) => li.classList.toggle('on', i === k));
  box.querySelectorAll('.cliparr').forEach(b => { b.disabled = k === (b.dataset.by === '1' ? last : 0); });
}
const paint = () => { const box = now && slot(now.t); if (box) box.classList.toggle('still', now.el.paused); };
function start() {
  const c = now, p = c.el.play();
  if (p && p.catch) p.catch(() => { if (now === c) paint(); });    // (not allowed by itself here: the play button waits)
}
async function load(c) {
  try {
    const url = URL.createObjectURL(await clipFilm(c.t));
    if (now !== c) { URL.revokeObjectURL(url); return; }
    c.url = url; c.el.src = url;
    if (c.play) start(); else paint();
  } catch (e) { lose(c); }
}
function lose(c) {
  failed.add(c.t);
  if (now !== c) return;
  const s = slot(c.t);
  if (s) { s.closest('.excard')?.classList.remove('hasclip'); s.remove(); }   // (the card without its film: its Play and Win words show again, comic.css .excard.hasclip)
  clipStop();
}
// The film put into the card on show (after it is drawn, and drawn again); a card with none, or closed: stopped.
export function clipMount() {
  const box = app.querySelector('.explain .clip'), t = box && box.dataset.clip;
  if (!t) { clipStop(); return; }
  if (now && now.t !== t) clipStop();
  const fresh = !now;
  if (fresh) {
    const el = document.createElement('video'), c = now = { t, el, url: null, play: !REDUCED };
    el.muted = el.loop = el.playsInline = true;
    for (const a of ['muted', 'loop', 'playsinline', 'disablepictureinpicture', 'disableremoteplayback']) el.setAttribute(a, '');
    el.setAttribute('aria-hidden', 'true');
    el.addEventListener('timeupdate', caption);
    el.addEventListener('loadedmetadata', () => { if (c.to != null) seek(c, c.to); });
    for (const ev of ['play', 'playing', 'pause']) el.addEventListener(ev, paint);
    el.addEventListener('error', () => { if (c.url) lose(c); });
  }
  const at = box.querySelector('.clipv');
  if (now.el.parentNode !== at) {
    at.prepend(now.el);
    if (!fresh && now.url && now.play) start();                    // (a film moved on the page stops by itself)
  }
  if (fresh) { if (now.play) load(now); else paint(); } else { caption(); if (!now.play) paint(); }
}
export function clipTap() {
  if (!now) return;
  now.play = now.el.paused;
  if (!now.play) now.el.pause(); else if (now.url) start(); else load(now);
}
// (a hair past the part's first moment, so a film that lands on the picture before is still in it)
function seek(c, k) { c.to = null; c.el.currentTime = clipOf(c.t).at[k] / 1000 + (k ? 0.03 : 0); }
// The part before or after the one on show, from its start, playing (also where it was stopped).
export function clipStep(by) {
  if (!now) return;
  const c = now, k = part(c.t) + by;
  if (!(k >= 0 && k < clipOf(c.t).text.length)) return;
  if (c.el.readyState > 0) seek(c, k); else c.to = k;
  if (c.url) start(); else if (!c.play) load(c);
  c.play = true;
  caption();
}
// The card opened, and shut: a film that did not come is tried again, and the site's latest list taken up.
export function clipOpen() { clipsFetch(); }
export function clipShut() { clipStop(); failed.clear(); clipSwap(); }
function clipStop() {
  if (!now) return;
  const c = now; now = null;
  c.el.pause(); c.el.remove(); c.el.removeAttribute('src');
  if (c.url) URL.revokeObjectURL(c.url);
}
