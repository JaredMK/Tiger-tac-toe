'use strict';
// Friends, challenges, blocks, player reports and push notifications (December 2026: the Play menu's Play a Friend): what the
// server holds each to, pure (functions/index.js does the reading and writing; tests/server/social-rules.test.js).
//   friends/{uid}/{them} = { name, since }                     both sides, written together (a request accepted)
//   friendReqs/{uid}/{from} = { name, at }                     a request waiting for this player
//   friendOut/{uid}/{to} = { name, at }                        a request this player sent
//   blocks/{uid}/{them} = { name, at }                         this player blocked them (no challenge, request or search
//                                                              hit either way; a friendship and anything pending go)
//   challenges/{uid}/{id} = { from, name, at, exp }            a challenge waiting for this player (CHALLENGE_MS)
//   challengesOut/{uid}/{id} = { to, name, at, exp, status, code? }   one this player sent: pending, accepted (code: the
//                                                              room the match runs in), declined, cancelled, expired, failed
//   chIndex/{id} = { from, to, exp }                           the sweep's list (by exp)
//   playerReports/{id} = { at, by, byName, who, whoName, why, note, where, ch? }   the admin's list (admin.html, Players)
//   pushTokens/{uid}/{key} = { t, p, at }                      the app's notification tokens (the server's alone)
//   prefs/{uid}/challenge = 'everyone' | 'friends' | 'none'    who may challenge this player (Settings; none: everyone)
// Every one is read by its owner alone (the reports by the admin) and written only here.
const CHALLENGE_MS = 5 * 60 * 1000;                 // a live challenge: answered within five minutes or gone
const CH_KEEP_MS = 10 * 60 * 1000;                  // an answered or expired one stays this long on the sender's list (then the sweep)
const CH_OUT_MAX = 5;                               // challenges one player may have waiting at once
const REQ_OUT_MAX = 50, FRIENDS_MAX = 500;
const SEARCH_MIN = 2, SEARCH_MAX = 10;              // a prefix of 2 or more; 10 names at most (never a list of everyone)
const SEARCH_PER_MIN = 20, SOCIAL_PER_MIN = 20, CHALLENGE_PER_MIN = 6, PREPORT_PER_MIN = 3, PREPORT_ALERTS = 40;
const PRIVACY = ['everyone', 'friends', 'none'];
const REPORT_WHY = { name: 'Offensive username', cheating: 'Cheating', harassment: 'Harassment or spam', other: 'Something else' };
const NOTE_MAX = 300, TOKENS_MAX = 10;

const uidOk = u => typeof u === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(u);
const idOk = id => typeof id === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(id);
// A search: the username's prefix, as usernames/ keys hold it (lower case, letters, numbers, underscores); null: no search.
function searchKey(q) {
  const s = String(q == null ? '' : q).trim().toLowerCase();
  return s.length >= SEARCH_MIN && s.length <= 16 && /^[a-z0-9_]+$/.test(s) ? s : null;
}
const privacyOf = v => (PRIVACY.includes(v) ? v : 'everyone');
// May `from` challenge a player whose setting is `privacy`? blocked: either has blocked the other; friends: they are friends.
function challengeAllowed({ privacy, blocked, friends }) {
  if (blocked) return { ok: false, reason: 'blocked' };
  const p = privacyOf(privacy);
  if (p === 'none') return { ok: false, reason: 'none' };
  if (p === 'friends' && !friends) return { ok: false, reason: 'friends' };
  return { ok: true };
}
// What a refused challenge says to the sender (never that they were blocked: "isn't taking challenges" covers it).
const CHALLENGE_WHY = {
  blocked: "isn't taking challenges from you", none: "isn't taking challenges right now", friends: 'only takes challenges from friends',
  many: 'You have too many challenges waiting. Cancel one first.', busy: 'is already waiting on your challenge', missing: 'This player no longer exists.',
};
// A challenge's state for the sender at a moment: its status, or 'expired' once its time is up while still pending.
const challengeState = (c, t) => (!c ? 'gone' : c.status === 'pending' && t >= (c.exp || 0) ? 'expired' : c.status || 'pending');
// A player report as sent: who (a uid), why (one of REPORT_WHY), a short note (plain text), where it came from, the challenge.
function checkPlayerReport(d) {
  const o = d && typeof d === 'object' ? d : {};
  if (!uidOk(o.uid) || !Object.prototype.hasOwnProperty.call(REPORT_WHY, o.why)) return null;
  const note = typeof o.note === 'string' ? o.note.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX) : '';
  const where = ['profile', 'challenge', 'friend', 'search'].includes(o.where) ? o.where : 'profile';
  return Object.assign({ who: o.uid, why: o.why, note, where }, idOk(o.ch) ? { ch: o.ch } : {});
}
const reportText = (r, env) => `Tic Tac Chaos (${env}): ${r.byName || 'a player'} reported ${r.whoName || 'a player'} (${REPORT_WHY[r.why]}) from ${r.where}.${r.note ? `\n\n"${r.note}"` : ''}\n\nThe admin page: Players, Player reports.`;
// A push notification's words: a challenge, a friend request, an accepted request.
function pushText(kind, name) {
  const n = String(name || 'Someone').slice(0, 16);
  if (kind === 'challenge') return { title: `${n} challenges you!`, body: 'Tap to accept. The challenge ends in 5 minutes.' };
  if (kind === 'friend') return { title: 'Friend request', body: `${n} wants to be friends on Tic Tac Chaos.` };
  if (kind === 'friended') return { title: 'New friend', body: `${n} accepted your friend request.` };
  return { title: 'Tic Tac Chaos', body: n };
}
// A notification token as the app sends it (FCM's: letters, numbers and a few marks), and its key under pushTokens/.
const tokenOk = t => typeof t === 'string' && t.length >= 20 && t.length <= 4096 && /^[A-Za-z0-9_:\-.]+$/.test(t);

module.exports = {
  CHALLENGE_MS, CH_KEEP_MS, CH_OUT_MAX, REQ_OUT_MAX, FRIENDS_MAX, SEARCH_MIN, SEARCH_MAX, SEARCH_PER_MIN, SOCIAL_PER_MIN, CHALLENGE_PER_MIN, PREPORT_PER_MIN, PREPORT_ALERTS,
  PRIVACY, REPORT_WHY, NOTE_MAX, TOKENS_MAX, CHALLENGE_WHY,
  uidOk, idOk, searchKey, privacyOf, challengeAllowed, challengeState, checkPlayerReport, reportText, pushText, tokenOk,
};
