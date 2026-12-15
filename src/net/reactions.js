// Reactions: six fixed emoji between the two players of an online match, never a move.
import { other } from '../core/util.js';
import { SND } from '../audio/sound.js';
import { fb } from './connect.js';
import { isMM } from './matchmaking.js';
import { mySide } from './room.js';
import { state } from '../ui/app.js';
import { render } from '../ui/render.js';
import { KEY } from '../ui/config.js';

/* ----- reactions: six fixed emoji between the two players of an online match, never a move. Each side
 * writes only its own node (reacts/{room code or game id}/{side}, see database.rules.json), which the rules
 * accept only as { e: 0 to 5, t: server time }, one every 2 seconds. A new one shows as a bubble by the
 * sender's character, for 2.5 seconds, and pops; it is never saved, and local games have none. A daily game
 * (December 2026: every friend game is daily, so hiding the dock there had lost reactions altogether) keeps the
 * other player's latest one on its node: opening the game shows it once if it came while this phone was away
 * (within RX_KEEP_MS), the moment last seen kept per game on the device (KEY + '.rxseen'). ----- */
export const REACTS = [['👋', 'Wave'], ['😂', 'Laugh'], ['😮', 'Wow'], ['😤', 'Huff'], ['👏', 'Clap'], ['🔥', 'Fire']];
const RX_COOL_MS = 2000, RX_KEEP_MS = 3 * 86400000, RX_SEEN_MAX = 60;
export let reactUnsub = null, rx = freshRx();
function freshRx() { return { last: null, tray: false, card: null, seen: null, ready: false, pending: false, until: 0, mute: false, hide: null, cool: null }; }
export const reactOn = () => !!state.online && !!mySide() && ['board', 'mini'].includes(state.screen);
export const reactKey = () => (isMM() ? state.online.game : state.online.code);
export const reactCooling = () => rx.pending || Date.now() < rx.until;
export function listenReacts(key) {
  stopReacts();
  reactUnsub = fb.m.onValue(fb.m.ref(fb.db, 'reacts/' + key), s => { if (state.online && (state.online.game === key || state.online.code === key)) onReacts(s.val()); }, () => {});
}
// The match's record has come (its mode now known): a first reading held back for it is read now.
export function reactsKnown() { if (reactUnsub && !rx.ready && rx.last) onReacts(rx.last); }
export function stopReacts() {
  if (reactUnsub) reactUnsub();
  reactUnsub = null; clearTimeout(rx.hide); clearTimeout(rx.cool);
  rx = freshRx();                                    // (the mute lasts this match only)
}
// The moment of the other player's latest reaction this device has seen, per daily game (a reload never shows it twice).
function seenAt(key) { try { return (JSON.parse(localStorage.getItem(KEY + '.rxseen')) || {})[key] || 0; } catch (e) { return 0; } }
function noteSeen(key, t) {
  try {
    const m = JSON.parse(localStorage.getItem(KEY + '.rxseen')) || {};
    delete m[key]; m[key] = t;
    const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - RX_SEEN_MAX)).forEach(k => delete m[k]);
    localStorage.setItem(KEY + '.rxseen', JSON.stringify(m));
  } catch (e) { /* no storage: shown live only */ }
}
const isDaily = () => !!state.online && state.online.mode === 'daily';
// The other player's latest emoji. Each send carries its own server time, so a new one is known from the
// last; the first reading only notes what is there, so an old one does not pop up again on a reload, except in
// a daily game, where one this device has not seen (and not older than RX_KEEP_MS) is shown as the game opens.
function onReacts(v) {
  const me = mySide();
  rx.last = v;
  if (!me || (!rx.ready && state.online.kind === 'mm' && !state.online.modeRead)) return;   // (the match's mode not read yet: reactsKnown reads it again)

  const opp = other(me), r = v && v[opp], t = r && r.t ? r.t : null;
  const first = !rx.ready, prev = rx.seen, key = reactKey(), daily = isDaily();
  rx.ready = true; rx.seen = t;
  if (!t || t === prev || rx.mute || !REACTS[r.e]) return;
  if (first && !(daily && t > seenAt(key) && Date.now() - t < RX_KEEP_MS)) { if (daily) noteSeen(key, t); return; }
  if (daily) noteSeen(key, t);
  showReact(opp, Number(r.e));
  SND.play('pop');
}
// One bubble at a time: a new reaction replaces the one on show. It stays until the next player's turn is over
// (Jared, December 2026): once a turn of the sender's opponent has ended, the turn passing back to the sender
// (`reactTurn`, from every render). Sent on the sender's own turn, it stays through the other's turn; sent on the
// other's turn, until that turn ends.
function showReact(side, e) {
  clearTimeout(rx.hide);
  rx.card = { side, e: REACTS[e][0], at: performance.now(), turn: state.turn };
  render();
}
export function reactTurn() {
  const c = rx.card;
  if (!c || state.turn === c.turn) return;
  const ended = c.turn === other(c.side) && state.turn === c.side;
  c.turn = state.turn;
  if (ended) rx.card = null;
}
// Our own: shown at once (the pop is ours to play), then written. The button stays greyed until the write is
// in and the cooldown is over, so the rules never see two inside the two seconds.
export function sendReact(i) {
  const me = mySide(), key = reactKey(), mine = rx;
  if (!reactOn() || !REACTS[i] || reactCooling()) return;
  mine.tray = false; mine.pending = true;
  showReact(me, i);
  SND.play('pop');
  fb.m.set(fb.m.ref(fb.db, `reacts/${key}/${me}`), { e: i, t: fb.m.serverTimestamp() }).then(
    () => { mine.until = Date.now() + RX_COOL_MS; },
    () => { if (mine.card && mine.card.side === me) { mine.card = null; clearTimeout(mine.hide); } mine.until = 0; }   // refused or lost: not shown as sent
  ).finally(() => {
    mine.pending = false;
    if (rx !== mine) return;                          // the match changed meanwhile
    clearTimeout(mine.cool);
    mine.cool = setTimeout(() => { if (state.online) render(); }, Math.max(0, mine.until - Date.now()) + 30);
    render();
  });
}
