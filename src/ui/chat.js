// The chat panel (December 2026): the match's typed messages and the box to type in, or, where nothing can be typed
// (this player is a guest, or the other one is or has an old app), the emojis in the box's place (Jared, December 2026).
// It opens from the reactions' button in place of their tray while the admin's switch is on (net/chat.js).
import { other } from '../core/util.js';
import { chatEmoji } from '../core/chat-emojis.js';
import { SND } from '../audio/sound.js';
import { chat, chatDrop, chatFollow, chatOn, chatOpen, chatSend, TEXT_MAX, whyNot } from '../net/chat.js';
import { loggedIn } from '../net/accounts.js';
import { chatEmojiIds, reactCooling, rx, sendReact } from '../net/reactions.js';
import { mySide } from '../net/room.js';
import { sideUid } from '../net/pro.js';
import { reportOpen } from '../net/social.js';
import { NT, esc, menuOpen } from './app.js';

/* ----- The panel stands beside #app, not in it: a render redraws the page, and an input redrawn on an iPhone drops the
 * keyboard mid-word. So it is made once a match, changed in place by syncChat (after every render), and its keys and taps
 * stay its own (the games listen on the document). It opens at the top of the board, short enough that a phone's keyboard
 * comes up under it: nothing has to move, so the game stays where it is (Jared, December 2026). ----- */
let el = null, shown = '', wasOpen = false;
const $ = s => el.querySelector(s);

function make() {
  el = document.createElement('div');
  el.className = 'chroot';
  el.innerHTML = `<div class="chdim" data-ch="close"></div><section class="chpanel" role="dialog" aria-label="Chat">
    <header class="chtop"><b class="chname"></b><button class="chlink" data-ch="mute"></button><button class="chlink" data-ch="report">Report</button><button class="chx" data-ch="close" aria-label="Close chat">×</button></header>
    <div class="chlist" role="log" aria-live="polite"></div>
    <p class="chnote" role="status"></p>
    <div class="chemo" role="group" aria-label="Send a reaction"></div>
    <form class="chform"><input class="chin" type="text" maxlength="${TEXT_MAX}" placeholder="Message" aria-label="Message" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"><button class="chgo" type="submit">Send</button></form></section>`;
  for (const ev of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'click']) el.addEventListener(ev, e => e.stopPropagation());
  el.addEventListener('keydown', e => { if (e.key === 'Escape') chatOpen(false); });
  el.addEventListener('click', onTap);
  $('.chgo').addEventListener('pointerdown', e => e.preventDefault());   // (the box keeps its focus, so the keyboard stays up between messages)
  $('.chin').addEventListener('input', e => { chat.draft = e.target.value; if (chat.note) { chat.note = ''; paint(); } });
  $('.chform').addEventListener('submit', e => { e.preventDefault(); const v = $('.chin').value; if (v.trim()) { $('.chin').value = ''; chatSend(v); } });
  document.body.appendChild(el);
  const vv = window.visualViewport;
  if (vv) for (const ev of ['resize', 'scroll']) vv.addEventListener(ev, place);
}
function onTap(e) {
  const b = e.target.closest('[data-ch]'), them = other(mySide());
  if (!b) return;
  const act = b.dataset.ch;
  if (act === 'emoji') { const id = b.dataset.i; sendReact(id.startsWith('c') ? id : Number(id)); return; }
  SND.play('tap');
  if (act === 'edit' || act === 'drop') { chatDrop(b.dataset.id, act === 'edit'); if (act === 'edit') $('.chin').focus(); return; }
  if (act === 'mute') { rx.mute = !rx.mute; chatOpen(true); }
  else if (act === 'report') { const uid = sideUid(them); chatOpen(false); if (uid) reportOpen(uid, NT(them), 'chat', null, chat.key); }
  else chatOpen(false);
}
// Where the panel stands on a page `page` tall of which `seen` shows (less with a keyboard up), the header ending at `top`:
// it keeps KB_SHARE of the page clear for the keyboard from the start, and only a taller keyboard shortens it.
// How far down the page something lies, whatever a zoom or a slide is doing to it at the moment.
export function pageTop(n) { let y = 0; for (let k = 0; n && k < 30; k++, n = n.offsetParent) y += n.offsetTop; return y; }
const KB_SHARE = .47, GAP = 8, TALL = 440, LEAST = 236;
export function chatBox(page, seen, top) {
  const end = Math.min(Math.max(page * (1 - KB_SHARE), top + LEAST), seen - GAP), y = Math.max(GAP, Math.min(top, end - LEAST));
  return { top: Math.round(y), height: Math.round(Math.min(TALL, end - y)) };
}
function place() {
  if (!el || !wasOpen) return;
  const vv = window.visualViewport, page = document.documentElement.clientHeight;
  if (window.scrollY || (vv && vv.offsetTop > 0 && vv.scale === 1)) window.scrollTo(0, 0);   // (the phone slid the page up for the keyboard: back, the message box shows as it is)
  const hdr = document.querySelector('#app .hdr'), b = chatBox(page, vv ? vv.height : page, hdr ? pageTop(hdr) + hdr.offsetHeight + GAP : GAP), p = $('.chpanel');
  p.style.top = b.top + 'px';
  p.style.height = b.height + 'px';
  toEnd();
}
function toEnd() { const l = $('.chlist'); l.scrollTop = l.scrollHeight; }
const put = (s, html) => { const n = $(s); if (n.chHtml !== html) { n.innerHTML = html; n.chHtml = html; return true; } return false; };
function paint() {
  const me = mySide(), them = other(me), can = loggedIn(), type = can && !chat.emojis;
  put('.chname', esc(NT(them)));
  put('[data-ch="mute"]', rx.mute ? 'Unmute' : 'Mute');
  $('[data-ch="report"]').hidden = !can;
  const said = chat.list.filter(x => !rx.mute || x.s === me).concat(chat.out.map(o => Object.assign({ wait: !o.why && !o.sent }, o)));
  const html = said.map(x => `<p class="chm c-${x.s}${x.s === me ? ' me' : ''}${x.wait ? ' wait' : ''}${x.why ? ' fail' : ''}"><span class="sr">${x.s === me ? 'You' : esc(NT(them))}: </span>${esc(x.m)}</p>${x.why ? `<div class="chfail"><span>${esc(whyNot(x))}</span>${type ? `<button class="chlink" data-ch="edit" data-id="${esc(x.id)}">Edit</button>` : ''}<button class="chlink" data-ch="drop" data-id="${esc(x.id)}">Delete</button></div>` : ''}`).join('')
    || `<p class="chnone">${rx.mute ? 'Muted for this match.' : 'No messages yet.'}</p>`;
  if (put('.chlist', html)) toEnd();
  const cool = reactCooling();
  $('.chemo').hidden = type;
  put('.chemo', type ? '' : chatEmojiIds.map(i => { const o = chatEmoji(i); return o ? `<button data-ch="emoji" data-i="${esc(i)}" aria-label="${esc(o[1])}"${cool ? ' disabled' : ''}>${esc(o[0])}</button>` : ''; }).join(''));
  const note = chat.note || (can ? '' : 'Log in to type messages.');
  put('.chnote', note ? `<span>${esc(note)}</span>` : '');
  $('.chform').hidden = !type;
  $('.chpanel').classList.toggle('noform', !type);               // (the note in the flow where there is no message box: comic.css)
  if (chat.back || !$('.chin').value) { chat.back = false; if ($('.chin').value !== chat.draft && (!$('.chin').value || document.activeElement !== $('.chin'))) $('.chin').value = chat.draft; }
}
// After every render: the messages followed, the panel shown, changed or put away.
export function syncChat() {
  chatFollow();
  const open = chatOn() && rx.tray && !menuOpen;
  if (!open) {
    if (wasOpen) { wasOpen = false; $('.chin').blur(); el.classList.remove('on'); document.body.classList.remove('chaton'); if (window.scrollTo) window.scrollTo(0, 0); }
    return;
  }
  if (!el) make();
  if (shown !== chat.key) { shown = chat.key; $('.chin').value = chat.draft; }
  paint();
  if (!wasOpen) { wasOpen = true; el.classList.add('on'); document.body.classList.add('chaton'); place(); }   // (body.chaton: no "Rotate your phone" while someone types, comic.css)
}
