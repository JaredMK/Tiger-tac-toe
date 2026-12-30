// The match chat (December 2026, Jared's ask: typed messages, not only emoji): what a message may be. Pure: the server's
// chatSend (index.js) checks every message with it, so no phone's word is taken (tests/server/chat.test.js).
const { badWordIn } = require('./serverRules.js');

const TEXT_MAX = 140;                    // characters a message
const KEEP = 50;                         // messages kept a match
const PER_MIN = 15;                      // messages a minute, one player
const REPORT_LAST = 10;                  // messages that go with a report made in the match
const MIN_CLIENT = '1.53.0';             // the first app that shows messages: an older one is told of, never written to in vain

// A message as it is kept: one line of plain text, no control or direction characters, or null with nothing left.
function cleanText(v) {
  if (typeof v !== 'string') return null;
  const s = [...v.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, TEXT_MAX).join('').trim();
  return s || null;
}
// A word the usernames' filter refuses, word by word ("pass it" is two innocent words), and one spelled out ("f u c k").
function rude(s) {
  const words = s.split(/\s+/);
  if (words.some(w => badWordIn(w))) return true;
  let run = '';
  for (const w of words.concat('--')) {
    const c = w.replace(/[^A-Za-z0-9@$!]/g, '');
    if (c.length === 1) { run += c; continue; }
    if (run.length > 2 && badWordIn(run)) return true;
    run = '';
  }
  return false;
}
// A link, an address or a phone number: players can be strangers (Random opponent), so none of them travel.
const LINK = /https?:|www\.|[a-z0-9-]\.(com|net|org|io|gg|co|me|app|ly|xyz|tv|link|site|info|biz|ru|us|uk)\b|\S@\S+\.\S/i;
const PHONE = /(?:\d[\s().+-]{0,2}){9,}/;
// Why a cleaned message is refused, or null.
const problem = s => (!s ? 'empty' : rude(s) ? 'word' : LINK.test(s) || PHONE.test(s) ? 'link' : null);

// A match's messages (key → { s, m, t }) with one more, the oldest past KEEP dropped. One already there (sent again by a
// phone that never had its answer: src/net/sendchat.js) stays as it is.
function withMessage(cur, key, msg) {
  if (cur && cur[key]) return cur;
  const all = Object.assign({}, cur, { [key]: msg });
  const keys = Object.keys(all).sort((a, b) => (all[a].t || 0) - (all[b].t || 0) || (a < b ? -1 : 1));
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete all[k];
  return all;
}
// The last few messages for a report: who said each ('them' the reported player, 'me' the one reporting), oldest first.
function forReport(chat, mySide) {
  return Object.values(chat || {}).filter(x => x && typeof x.m === 'string').sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-REPORT_LAST)
    .map(x => ({ by: x.s === mySide ? 'me' : 'them', m: x.m, t: x.t || 0 }));
}

module.exports = { TEXT_MAX, KEEP, PER_MIN, REPORT_LAST, MIN_CLIENT, cleanText, problem, withMessage, forReport };
