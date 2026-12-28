// A move on its way to the server, kept until the server has answered (December 2026, Jared: "it doesn't save it and I
// have to go again": one failed request took the move back and forgot it). It is sent again by itself after a lost
// request or a lost answer, on the match's screen or away from it, and after a reload or a closed app the next time the
// game opens (kept on the device). The same move is never played twice: every request says how many actions the record
// held as the move was made (`seq`), and the server answers a repeat instead of making it again (core/records.js moveAgain).
import { KEY } from '../ui/config.js';
import { call, connected, fb } from './connect.js';

export const SEND = {
  tryMs: 10000,                                                    // one request's wait for its answer (a cold start takes up to 5 s) before another goes
  again: [400, 1000, 2000, 3000, 5000],                            // the pause before each next one (the last repeats)
  giveUpMs: 90000,                                                 // with the line up and the server still failing: this long, then the move is taken back
  slowMs: 3000,                                                    // on its way this long: the note under the header says so
  keepMs: 3 * 24 * 60 * 60 * 1000,                                 // one kept on the device from another visit is sent within this
};
const SENDING = KEY + '.sending';
const out = new Map();                                             // game → { uid, data, at, promise, wake }: the moves on their way now
let onSlow = () => {};
export function onSending(f) { onSlow = f; }                       // (net/moves.js: the note drawn or gone)

const readKept = () => { try { const v = JSON.parse(localStorage.getItem(SENDING) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
function writeKept(v) { try { if (Object.keys(v).length) localStorage.setItem(SENDING, JSON.stringify(v)); else localStorage.removeItem(SENDING); } catch (e) { /* no storage: this visit only */ } }
function keep(game, s) { const v = readKept(); if (s) v[game] = { uid: s.uid, data: s.data, at: s.at }; else delete v[game]; writeKept(v); }

// The move this phone has on its way in a game (its data and its promise), or null; and whether it is taking long.
export const sending = game => out.get(game) || null;
export const sendingSlow = game => { const s = out.get(game); return !!s && s.slow; };

// The errors that another try cannot change (the SDK reports a lost connection as 'internal').
const FINAL = /(unauthenticated|permission-denied|invalid-argument|failed-precondition|not-found|unimplemented|out-of-range)$/;
const timeLimit = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('no answer'), { code: 'timeout' })), SEND.tryMs); })]).finally(() => clearTimeout(t)); };

// Resolves to the server's answer, { ok, reason }; rejects only when the move is given up.
export function sendMove(data) {
  const game = data.game, s = { uid: fb.uid, data, at: Date.now(), slow: false, wake: null };
  out.set(game, s); keep(game, s);
  const slowT = setTimeout(() => { s.slow = true; onSlow(); }, SEND.slowMs);
  s.promise = (async () => {
    for (let n = 0; ; n++) {
      try { return await timeLimit(call('move', data)); }
      catch (e) {
        if (FINAL.test(String((e && e.code) || '')) || !fb || fb.uid !== s.uid) throw e;   // (another account now: not its move to send)
        if (connected && n >= SEND.again.length && Date.now() - s.at > SEND.giveUpMs) throw e;
      }
      await new Promise(ok => { const t = setTimeout(ok, SEND.again[Math.min(n, SEND.again.length - 1)]); s.wake = () => { clearTimeout(t); ok(); }; });
      s.wake = null;
    }
  })().finally(() => {
    clearTimeout(slowT);
    if (out.get(game) === s) { out.delete(game); keep(game, null); }
    if (s.slow) onSlow();
  });
  return s.promise;
}
// The line is back, or the app is in front again: no waiting out the pause.
export function sendNow() { for (const s of out.values()) if (s.wake) s.wake(); }
// The moves kept from another visit, sent as this account's sign-in is known (net/accounts.js onAuthUser).
export function sendKept() {
  const v = readKept();
  for (const game of Object.keys(v)) {
    const k = v[game];
    if (out.has(game)) continue;
    if (!k || !k.data || k.data.game !== game || !Number.isInteger(k.data.seq) || !(Date.now() - k.at < SEND.keepMs)) { keep(game, null); continue; }
    if (fb && k.uid === fb.uid) sendMove(k.data).catch(() => {});
  }
}
