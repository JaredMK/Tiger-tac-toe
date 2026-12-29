// Thumbs up or down under each game in rotation in the Game lineup (29 December 2026, Jared: helps him pick the weekly
// votes). Quiet until used, and nothing anywhere asks for one. A second tap takes it back. A thumbs down brings up a bar
// at the foot of the page for BAR_MS that offers to say why: a dialog of reasons to tap and a short note, both optional.
// The bar and the dialog sit outside #app, so a redraw never touches them. Kept and sent: net/ratings.js.
import { SND } from '../audio/sound.js';
import { RATE_NOTE, RATE_WHY } from '../core/ratings.js';
import { INFO } from '../games/index.js';
import { haptic } from '../net/platform.js';
import { rate, ratingOf, sendWhy, syncRatings } from '../net/ratings.js';
import { esc } from './app.js';

export const BAR_MS = 7000;
export const RATE_WORDS = { hint: 'Helps decide which games stay', thanks: 'Thanks! Want to say why?', tell: 'Tell us' };
const THUMB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5h4V21H3zM7 11l4.2-8.2c1.7 0 2.7 1.2 2.4 2.9L13 9h6.2c1.2 0 2 1.1 1.7 2.3l-2 8c-.2 1-1.1 1.7-2.1 1.7H7z"/></svg>';
const btn = (t, v, now) => `<button type="button" class="${v > 0 ? 'up' : 'dn'}" data-act="rate" data-t="${t}" data-v="${v}" aria-pressed="${now === v}" aria-label="${v > 0 ? 'Like' : 'Don’t like'} ${esc(INFO[t].name)}">${THUMB}</button>`;
// The small key at the right of "In rotation now" (Jared: a boxed sentence under it was too flashy).
export const rateKey = () => `<p class="luratek"><span aria-hidden="true">${THUMB}${THUMB}</span>${RATE_WORDS.hint}</p>`;
export const rateRow = t => { const now = ratingOf(t); return `<span class="lurate" data-rate="${t}">${btn(t, 1, now)}${btn(t, -1, now)}</span>`; };
function sync(root = document) {
  for (const row of root.querySelectorAll('.lurate')) for (const b of row.children) b.setAttribute('aria-pressed', String(ratingOf(row.dataset.rate) === Number(b.dataset.v)));
}
export function openRatings() { syncRatings(() => sync()).catch(() => {}); }
export function tapRate(el) {
  const t = el.dataset.t, v = Number(el.dataset.v), next = ratingOf(t) === v ? 0 : v;
  rate(t, next); sync();
  SND.play('tap'); haptic('tap');
  if (next) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  if (next === -1) showBar(t); else hideBar();
}

let bar = null, timer = null;
export function hideBar() { clearTimeout(timer); timer = null; if (bar) { bar.remove(); bar = null; } }
function showBar(t) {
  hideBar();
  bar = document.createElement('div');
  bar.className = 'ratebar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>${RATE_WORDS.thanks}</span><button type="button">${RATE_WORDS.tell}</button>`;
  bar.querySelector('button').addEventListener('click', () => { SND.play('tap'); hideBar(); openWhy(t); });
  document.body.appendChild(bar);
  timer = setTimeout(hideBar, BAR_MS);
}

let dlg = null, busy = false;
export const whyOpen = () => !!dlg;
export function closeWhy() { if (dlg) { dlg.remove(); dlg = null; } busy = false; }
export function closeRating() { hideBar(); closeWhy(); }        // (the lineup shut)
function openWhy(t) {
  closeWhy();
  const me = dlg = document.createElement('div'), picked = new Set(), title = `<h2>${esc(INFO[t].name)}</h2>`;
  let note = '';
  me.className = 'flash pause repdlg ratedlg';
  me.setAttribute('role', 'dialog'); me.setAttribute('aria-modal', 'true'); me.setAttribute('aria-label', `What didn’t you like about ${INFO[t].name}?`);
  const card = document.createElement('div');
  card.className = 'card';
  me.appendChild(card); document.body.appendChild(me);
  const show = why => {
    card.innerHTML = `${title}<p>What didn’t you like?</p>
    <div class="ratewhy">${RATE_WHY.map(([id, w]) => `<button type="button" data-why="${id}" aria-pressed="${picked.has(id)}">${w}</button>`).join('')}</div>
    <textarea maxlength="${RATE_NOTE}" rows="2" placeholder="Anything else? (optional)" aria-label="Anything else? (optional)"></textarea>
    ${why ? `<div class="repwhy" role="alert">${why}</div>` : ''}
    <div class="row"><button class="btn" data-rd="close">Cancel</button><button class="btn go" data-rd="send">${why ? 'Try again' : 'Send'}</button></div>`;
    const ta = card.querySelector('textarea');
    ta.value = note;
    ta.addEventListener('input', () => { note = ta.value; can(); });
    can();
  };
  const can = () => { card.querySelector('[data-rd="send"]').disabled = !picked.size && !note.trim(); };
  show('');
  me.addEventListener('click', async e => {
    const w = e.target.closest('[data-why]'), b = e.target.closest('[data-rd]');
    if (busy) return;
    if (w) { const id = w.dataset.why; if (!picked.delete(id)) picked.add(id); w.setAttribute('aria-pressed', String(picked.has(id))); SND.play('tap'); can(); return; }
    if (!b) return;
    SND.play('tap');
    if (b.dataset.rd !== 'send') { closeWhy(); return; }
    busy = true;
    card.innerHTML = `${title}<p class="repbusy" aria-live="polite">Sending…</p>`;
    const ok = await sendWhy(t, [...picked], note);
    if (dlg !== me) return;                                     // (closed while it went)
    busy = false;
    if (ok) card.innerHTML = '<h2>Thanks</h2><p>We read every one of these.</p><div class="row"><button class="btn go" data-rd="close">Close</button></div>';
    else show('Not sent. Check your connection and try again.');
  });
}
