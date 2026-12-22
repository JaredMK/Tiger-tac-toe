// The chat panel (December 2026): the match's typed messages, the emoji row and the box to type in. It opens from the
// reactions' button in place of their tray while the admin's switch is on (net/chat.js).
import { other } from '../core/util.js';
import { chatEmoji } from '../core/chat-emojis.js';
import { SND } from '../audio/sound.js';
import { chat, chatFollow, chatOn, chatOpen, chatSend, TEXT_MAX } from '../net/chat.js';
import { loggedIn } from '../net/accounts.js';
import { chatEmojiIds, reactCooling, rx, sendReact } from '../net/reactions.js';
import { mySide } from '../net/room.js';
import { sideUid } from '../net/pro.js';
import { reportOpen } from '../net/social.js';
import { NT, esc, menuOpen } from './app.js';

/* ----- The panel stands beside #app, not in it: a render redraws the page, and an input redrawn on an iPhone drops the
 * keyboard mid-word. So it is made once a match, changed in place by syncChat (after every render), and its keys and taps
 * stay its own (the games listen on the document). It keeps to the visual viewport, so it sits on top of the keyboard. ----- */
let el = null, shown = '', wasOpen = false;
const $ = s => el.querySelector(s);

function make() {
  el = document.createElement('div');
  el.className = 'chroot';
  el.innerHTML = `<div class="chdim" data-ch="close"></div><section class="chpanel" role="dialog" aria-label="Chat">
    <header class="chtop"><b class="chname"></b><button class="chlink" data-ch="mute"></button><button class="chlink" data-ch="report">Report</button><button class="chx" data-ch="close" aria-label="Close chat">×</button></header>
    <div class="chlist" role="log" aria-live="polite"></div>
    <div class="chemo" role="group" aria-label="Send a reaction"></div>
    <p class="chnote" role="status"></p>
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
  if (act === 'mute') { rx.mute = !rx.mute; chatOpen(true); }
  else if (act === 'report') { const uid = sideUid(them); chatOpen(false); if (uid) reportOpen(uid, NT(them), 'chat', null, chat.key); }
  else chatOpen(false);
}
// Over the keyboard: the part of the page that shows is the visual viewport's.
function place() {
  if (!el || !wasOpen) return;
  const vv = window.visualViewport, h = vv ? vv.height : window.innerHeight, up = window.innerHeight - h > 120;
  el.style.height = h + 'px';
  el.style.transform = `translateY(${vv ? vv.offsetTop : 0}px)`;
  el.classList.toggle('kb', up);
  toEnd();
}
function toEnd() { const l = $('.chlist'); l.scrollTop = l.scrollHeight; }
const put = (s, html) => { const n = $(s); if (n.chHtml !== html) { n.innerHTML = html; n.chHtml = html; return true; } return false; };
function paint() {
  const me = mySide(), them = other(me), can = loggedIn();
  put('.chname', esc(NT(them)));
  put('[data-ch="mute"]', rx.mute ? 'Unmute' : 'Mute');
  $('[data-ch="report"]').hidden = !can;
  const said = chat.list.filter(x => !rx.mute || x.s === me).concat(chat.out.map(o => Object.assign({ wait: true }, o)));
  const html = said.map(x => `<p class="chm c-${x.s}${x.s === me ? ' me' : ''}${x.wait ? ' wait' : ''}"><span class="sr">${x.s === me ? 'You' : esc(NT(them))}: </span>${esc(x.m)}</p>`).join('')
    || `<p class="chnone">${rx.mute ? 'Muted for this match.' : 'No messages yet.'}</p>`;
  if (put('.chlist', html)) toEnd();
  const cool = reactCooling();
  put('.chemo', chatEmojiIds.map(i => { const o = chatEmoji(i); return o ? `<button data-ch="emoji" data-i="${esc(i)}" aria-label="${esc(o[1])}"${cool ? ' disabled' : ''}>${esc(o[0])}</button>` : ''; }).join(''));
  put('.chnote', esc(chat.note || (can ? '' : 'Log in to type messages.')));
  $('.chform').hidden = !can;
  if (chat.back || !$('.chin').value) { chat.back = false; if ($('.chin').value !== chat.draft && (!$('.chin').value || document.activeElement !== $('.chin'))) $('.chin').value = chat.draft; }
}
// After every render: the messages followed, the panel shown, changed or put away.
export function syncChat() {
  chatFollow();
  const open = chatOn() && rx.tray && !menuOpen;
  if (!open) {
    if (wasOpen) { wasOpen = false; $('.chin').blur(); el.classList.remove('on'); if (window.scrollTo) window.scrollTo(0, 0); }
    return;
  }
  if (!el) make();
  if (shown !== chat.key) { shown = chat.key; $('.chin').value = chat.draft; }
  paint();
  if (!wasOpen) { wasOpen = true; el.classList.add('on'); place(); }
}
