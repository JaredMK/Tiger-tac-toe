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
//   pushOwners/{token hash} = { uid, t, p, at, gen, ... }                      the app's notification tokens (the server's alone)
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
// Daily games (December 2026, docs/daily-games-design.md): 48 hours a move (core/timer.js 'd2'), started from a daily challenge
// (open DAILY_CHALLENGE_MS), at most DAILY_MAX running a player; each player's list daily/{uid}/{game} (dailyEntry, the
// server's; the owner writes only `seen`); a finished one kept DAILY_KEEP_MS; the reminder DAILY_REMIND_MS before a deadline.
const DAILY_CHALLENGE_MS = 72 * 3600 * 1000, DAILY_MAX = 30, DAILY_KEEP_MS = 14 * 86400 * 1000, DAILY_REMIND_MS = 2 * 3600 * 1000;
// The reminders before a daily turn's deadline (December 2026, the owner's ask): 2 hours left, then 10 minutes left; each
// once a turn, in this order (dailyDue/{game} `n` the next one's index). A stage already past when armed is skipped.
const DAILY_REMINDS = [2 * 3600 * 1000, 10 * 60 * 1000];
const remindLeft = ms => ms >= 3600000 ? `${Math.round(ms / 3600000)} hour${Math.round(ms / 3600000) === 1 ? '' : 's'}` : `${Math.round(ms / 60000)} minutes`;
// The reminder entry for a turn from stage n on (the first stage still ahead of `t`), or null when none is left.
function remindEntry(dl, uid, side, t, n = 0) {
  for (let k = n; k < DAILY_REMINDS.length; k++) if (dl - DAILY_REMINDS[k] > t) return { at: dl - DAILY_REMINDS[k], uid, side, dl, n: k };
  return null;
}
const DAILY_MIN_CLIENT = '1.42.0';                  // the first page and app with daily games: an older one is never dealt one
const DAILY_TIMER = 'd2';
const DAILY_CODE_MIN_CLIENT = '1.43.0';             // the first page and app with daily codes and Daily Random (Play Human, December 2026)
// A player's entry for one daily game, from the match as it stands (pub: its players; st: its state): who they play, their
// side, whose turn and its deadline, the moves made, the board (who holds each square: 'X', 'O' or '.'), the result once over.
function dailyEntry(pub, st, side, t) {
  const opp = side === 'X' ? 'O' : 'X', p = (pub && pub.players) || {};
  const tm = (st && st.timer) || {};
  const res = st && st.winner ? (st.winner === side ? 'win' : st.winner === opp ? 'loss' : 'draw') : null;
  return { opp: (p[opp] && !p[opp].guest && p[opp].uid) || null,   // (a guest, no account yet: nobody to challenge or look up)
     oppName: String((p[opp] && p[opp].name) || opp).slice(0, 16), side, turn: res ? null : st.turn === side ? 'me' : 'them',
    dl: res ? null : Number(tm.deadline) || null, n: Number(st.moves) || 0, seq: Number(st.seq) || 0,
    sq: (st.squares || []).map(q => (q && (q.owner === 'X' || q.owner === 'O') ? q.owner : '.')).join(''),
    miss: res ? 0 : Number(tm.streak && tm.streak[side]) || 0, upd: t, over: res ? { res, how: st.winReason || null, at: t } : null };
}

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
  many: 'You have too many challenges waiting. Cancel one first.', dmax: 'Too many daily games are running. Finish one first.', update: 'Update the game to play daily games.', busy: 'is already waiting on your challenge', missing: 'This player no longer exists.',
};
// A challenge's state for the sender at a moment: its status, or 'expired' once its time is up while still pending.
const challengeState = (c, t) => (!c ? 'gone' : c.status === 'pending' && t >= (c.exp || 0) ? 'expired' : c.status || 'pending');
// A player report as sent: who (a uid), why (one of REPORT_WHY), a short note (plain text), where it came from, the challenge.
function checkPlayerReport(d) {
  const o = d && typeof d === 'object' ? d : {};
  if (!uidOk(o.uid) || !Object.prototype.hasOwnProperty.call(REPORT_WHY, o.why)) return null;
  const note = typeof o.note === 'string' ? o.note.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX) : '';
  const where = ['profile', 'challenge', 'friend', 'search', 'game', 'chat', 'history'].includes(o.where) ? o.where : 'profile';
  return Object.assign({ who: o.uid, why: o.why, note, where }, idOk(o.ch) ? { ch: o.ch } : {}, idOk(o.game) ? { game: o.game } : {});
}
const reportText = (r, env) => `Tic Tac Chaos (${env}): ${r.byName || 'a player'} reported ${r.whoName || 'a player'} (${REPORT_WHY[r.why]}) from ${r.where}.${r.note ? `\n\n"${r.note}"` : ''}${r.chat && r.chat.length ? `\n\nThe chat:\n${r.chat.map(c => `${c.by === 'me' ? r.byName || 'reporter' : r.whoName || 'reported'}: ${c.m}`).join('\n')}` : ''}\n\nThe admin page: Players, Player reports.`;
// A push notification's words: a challenge, a friend request, an accepted request; a daily game's (December 2026): a daily
// challenge, your turn, a few hours left, a missed turn, the game over (x: the result, 'win' | 'loss' | 'draw', and how).
function pushText(kind, name, x) {
  const n = String(name || 'Someone').slice(0, 16);
  if (kind === 'challenge') return { title: `${n} challenges you!`, body: 'Tap to accept. The challenge ends in 5 minutes.' };
  if (kind === 'dchallenge') return { title: `${n} challenges you to a game!`, body: 'Click here to accept.' };
  if (kind === 'turn') return { title: 'Your move', body: x && x.n > 1 ? `Your move against ${n}. ${x.n} games are waiting for you.` : `Your move against ${n}.` };
  if (kind === 'dstart') {                                      // a daily game began (a challenge accepted, a code joined, Daily Random paired): who, and whose move
    const go = x && x.mine ? 'Your move.' : `${n} moves first.`;
    if (x && x.how === 'random') return { title: 'Daily game found', body: `You're playing ${n}: 48 hours a move. ${go}` };
    return { title: x && x.how === 'code' ? `${n} joined your daily game` : `${n} accepted your challenge`, body: `Game on. ${go}` };
  }
  if (kind === 'dpaired') return { title: 'Daily game found', body: `You're playing ${n}: 48 hours a move.` };
  if (kind === 'remind') {                                      // x.left: the ms left (2 hours, then 10 minutes)
    const left = x && x.left > 0 ? x.left : DAILY_REMINDS[0], last = left <= DAILY_REMINDS[DAILY_REMINDS.length - 1];
    return { title: last ? 'Last call!' : 'Time is running out', body: `${remindLeft(left)} left to move against ${n}.` };
  }
  if (kind === 'missed') return { title: 'You missed a move', body: `Your move against ${n} was skipped. Miss another in a row and you lose.` };
  if (kind === 'over') {
    const how = x && x.how === 'timeout' ? (x.res === 'win' ? ` ${n} missed two moves.` : ' Two moves missed in a row.') : '';
    return { title: x && x.res === 'win' ? `You beat ${n}!` : x && x.res === 'loss' ? `${n} won` : `A draw with ${n}`, body: (x && x.res === 'win' ? 'You won the daily game.' : x && x.res === 'loss' ? 'The daily game is over.' : 'The daily game ended level.') + how };
  }
  if (kind === 'test') return { title: 'Notifications are on', body: "This is a test from Tic Tac Chaos. You'll get one like it when it's your move." };
  if (kind === 'news') return { title: String((x && x.title) || "What's new").slice(0, 60), body: String((x && x.body) || '').slice(0, 178) };
  if (kind === 'friend') return { title: 'Friend request', body: `${n} wants to be friends on Tic Tac Chaos.` };
  if (kind === 'friended') return { title: 'New friend', body: `${n} accepted your friend request.` };
  return { title: 'Tic Tac Chaos', body: n };
}
// A notification token as the app sends it (FCM's: letters, numbers and a few marks), stored only on the server.
const tokenOk = t => typeof t === 'string' && t.length >= 20 && t.length <= 4096 && /^[A-Za-z0-9_:\-.]+$/.test(t);

module.exports = {
  CHALLENGE_MS, CH_KEEP_MS, CH_OUT_MAX, REQ_OUT_MAX, FRIENDS_MAX, SEARCH_MIN, SEARCH_MAX, SEARCH_PER_MIN, SOCIAL_PER_MIN, CHALLENGE_PER_MIN, PREPORT_PER_MIN, PREPORT_ALERTS,
  PRIVACY, REPORT_WHY, NOTE_MAX, TOKENS_MAX, CHALLENGE_WHY,
  DAILY_CHALLENGE_MS, DAILY_MAX, DAILY_KEEP_MS, DAILY_REMIND_MS, DAILY_REMINDS, remindEntry, remindLeft, DAILY_MIN_CLIENT, DAILY_CODE_MIN_CLIENT, DAILY_TIMER, dailyEntry,
  uidOk, idOk, searchKey, privacyOf, challengeAllowed, challengeState, checkPlayerReport, reportText, pushText, tokenOk,
};
