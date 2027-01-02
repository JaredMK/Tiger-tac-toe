// Friends, challenges, blocks and player reports (December 2026): the page's side of functions/socialRules.js. Every change
// is a server call (functions/index.js: searchUsers, friendRequest, friendRespond, friendRemove, blockUser, reportPlayer,
// challengeSend, challengeCancel, challengeRespond); the page only reads its own nodes, each its owner's alone
// (database.rules.json): friends/{me}, friendReqs/{me} (requests to me), friendOut/{me} (mine, waiting), blocks/{me},
// challenges/{me} (to me), challengesOut/{me} (mine: pending, then accepted with the room's code, declined, cancelled,
// failed) and prefs/{me}/challenge (who may challenge me: everyone, friends or none). A challenge lives CHALLENGE_MS
// (5 minutes); accepted, the server opens a friend room for the two and starts its match at once (the challenger the host),
// and both phones go into it here (net/room.js enterChallengeRoom). Usernames are never listed: a search is a prefix of at
// least two letters, answered by the server with at most ten, rate-limited.
import { fb, call, warm } from './connect.js';
import { connectQuiet, loggedIn, savePref } from './accounts.js';
import { enterChallengeRoom } from './room.js';
import { leaveDaily, openDaily, openDailySoon } from './daily.js';
import { showNotice } from './moves.js';
import { shortIntro } from './matchmaking.js';
import { acct } from './accounts.js';
import { SND } from '../audio/sound.js';
import { commit, setMenuNote, state } from '../ui/app.js';
import { render } from '../ui/render.js';
import { friendPick, pickOk } from './releases.js';
import { pickText } from '../core/games.js';

export const CHALLENGE_MS = 5 * 60 * 1000;
export const SEARCH_MIN = 2;
export const PRIVACY = [['everyone', 'Everyone'], ['friends', 'Friends'], ['none', 'No one']];
export const REPORT_WHY = [['name', 'Offensive name'], ['harassment', 'Harassment'], ['cheating', 'Cheating'], ['other', 'Something else']];
const WHY = {
  blocked: n => `${n} isn't taking challenges from you.`, none: n => `${n} isn't taking challenges right now.`, friends: n => `${n} only takes challenges from friends.`,
  many: () => 'You have too many challenges waiting. Cancel one first.', few: () => 'Pick at least 9 mini-games.', dmax: () => 'Too many daily games are running. Finish one first.', update: () => 'Update the game to play daily games.', missing: () => 'This player no longer exists.', rate: () => 'Slow down a moment and try again.',
  games: () => 'None of the selected mini-games are available to both players. Choose other games or update both apps, then send a new challenge.',
};
const blank = () => ({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {}, privacy: 'everyone', notify: {} });
export let social = blank();
// What this phone is doing with them: the search, a challenge it sent and is waiting on, a challenge it is answering.
export let search = { q: '', busy: false, users: null, msg: '' };
export let sent = null;            // { id, to, name, exp, state: 'pending'|'accepted'|'declined'|'expired'|'cancelled'|'failed'|'error', msg }
export let answering = null;       // a challenge id being accepted (its buttons busy)
// Accept, shown at once (December 2026): the side reveal comes up drawing the sides (both names) the moment Accept is
// tapped, while the server makes the game, and stays until the real "You are X/O" takes its place (or the answer is no).
let drawing = null;
export function acceptShuffle() {
  if (!drawing) return null;
  const o = state.online, loading = !!(o && drawing.game && o.game === drawing.game && o.introFor !== o.game);   // (entered, its record not here yet: matchmaking.js onGameValue)
  if ((answering || loading) && Date.now() - drawing.at < 15000) return drawing;
  drawing = null;
  return null;
}
export let note = '';              // a line on the Play a Friend screen (a request sent, a refusal)
// Whose the line is: a player's own page or card shows it only when it is about them (`noteOn`), never one left from
// someone else (December 2026: "Friend request sent to …" on another player's card).
let noteWho = { uid: null, text: '' };
const noteAbout = (uid, text) => { note = text; noteWho = { uid: uid || null, text }; };
export const noteOn = uid => (note && uid && noteWho.uid === uid && noteWho.text === note ? note : '');
export let reportFor = null;       // the report dialog: { uid, name, where, ch, why, note, block, state: 'edit'|'busy'|'done'|'error' }
let offs = [];

export function socialReset() { searchMemo = new Map(); searchOut = false; searchNext = null; pend = {}; social = blank(); search = { q: '', busy: false, users: null, msg: '' }; sent = null; answering = null; drawing = null; note = ''; reportFor = null; offs = []; seenIn = new Set(); primed = false; }
// The account's nodes, followed while it is signed in (net/accounts.js onAuthUser: the offs go with its other listeners).
export function listenSocial(uid) {
  const on = (path, key) => fb.m.onValue(fb.m.ref(fb.db, path), s => { social[key] = s.val() || {}; changed(key); }, () => {});
  offs = [on(`friends/${uid}`, 'friends'), on(`friendReqs/${uid}`, 'reqs'), on(`friendOut/${uid}`, 'out'), on(`blocks/${uid}`, 'blocks'),
    on(`challenges/${uid}`, 'chIn'), on(`challengesOut/${uid}`, 'chOut'),
    fb.m.onValue(fb.m.ref(fb.db, `prefs/${uid}/challenge`), s => { social.privacy = ['everyone', 'friends', 'none'].includes(s.val()) ? s.val() : 'everyone'; render(); }, () => {}),
    fb.m.onValue(fb.m.ref(fb.db, `prefs/${uid}/notify`), s => { social.notify = s.val() || {}; render(); }, () => {})];
  return offs;
}
let seenIn = new Set(), primed = false, seenAcc = new Set(), accPrimed = false;
function changed(key) {
  if (key === 'chIn') {                                    // a new challenge: its chime (once, never for those there before the page)
    const ids = Object.keys(social.chIn);
    if (primed && ids.some(id => !seenIn.has(id))) SND.play('yourTurn');
    seenIn = new Set(ids); primed = true;
    if (ids.length) warm(['challengeRespond']);           // (a challenge waiting: its Accept's call woken now, with this phone's sign-in and connection for it)
  }
  if (key === 'chOut') {                                   // a daily challenge accepted: the "sent" line gives way to the news (once, never for those accepted before the page)
    const acc = Object.entries(social.chOut).filter(([, c]) => c && c.kind === 'daily' && c.status === 'accepted');
    const fresh = accPrimed ? acc.find(([id]) => !seenAcc.has(id)) : null;
    if (fresh) note = `${fresh[1].name || 'Your friend'} accepted. Game on.`;
    else if (/^Daily challenge sent to /.test(note) && !outgoing().some(c => c.daily)) note = '';
    seenAcc = new Set(acc.map(([id]) => id)); accPrimed = true;
  }
  if (key === 'chOut' && sent && sent.state === 'pending') {   // the challenge this phone is waiting on: answered?
    const c = social.chOut[sent.id];
    if (c && c.status === 'accepted' && c.code) { sent.state = 'accepted'; enterChallengeRoom(c.code, 'host'); return; }
    if (c && ['declined', 'cancelled', 'failed'].includes(c.status)) sent.state = c.status;
  }
  render();
}
// The lists, as the screens show them.
const live = (c, t) => c && c.exp > t;
export const now = () => Date.now();
export const incoming = (t = now()) => Object.entries(shown('chIn')).filter(([, c]) => live(c, t)).map(([id, c]) => ({ id, uid: c.from, name: c.name || 'Player', exp: c.exp, daily: c.kind === 'daily', n: gamesN(c.games) })).sort((a, b) => (a.daily - b.daily) || a.exp - b.exp);
const gamesN = g => (typeof g === 'string' && g.trim() ? g.trim().split(/\s+/).length : 0);   // (a challenge's picked mini-games: how many, shown to the one challenged)
export const requests = () => Object.entries(shown('reqs')).map(([uid, r]) => ({ uid, name: (r && r.name) || 'Player', at: (r && r.at) || 0 })).sort((a, b) => b.at - a.at);
export const outgoing = (t = now()) => Object.entries(shown('chOut')).filter(([, c]) => c && c.status === 'pending' && live(c, t)).map(([id, c]) => ({ id, uid: c.to, name: c.name || 'Player', exp: c.exp, daily: c.kind === 'daily' }));
export const dailyAsked = uid => incoming().some(c => c.daily && c.uid === uid);      // (theirs to this player, waiting: a Rematch accepts it)
export const dailyPending = uid => outgoing().some(c => c.daily && c.uid === uid);   // (a daily challenge to them still waiting: no second, December 2026)
export const friendList = () => Object.entries(shown('friends')).map(([uid, f]) => ({ uid, name: (f && f.name) || 'Player' })).sort((a, b) => a.name.localeCompare(b.name));
export const blockedList = () => Object.entries(shown('blocks')).map(([uid, b]) => ({ uid, name: (b && b.name) || 'Player' })).sort((a, b) => a.name.localeCompare(b.name));
export const isFriend = uid => !!shown('friends')[uid];
export const isBlocked = uid => !!shown('blocks')[uid];
export const requested = uid => !!shown('out')[uid];
export const askedMe = uid => !!shown('reqs')[uid];
export const inboxCount = () => incoming().length + requests().length;
export const leftText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };   // (a daily challenge's 3 days: hours and minutes)

// The search: as the player types (a moment after the last key), never under SEARCH_MIN letters.
let searchTimer = null, searchSeq = 0;
let friendSearchOpen = false;
export function resetFriendSearch() {
  clearTimeout(searchTimer); searchTimer = null;
  searchSeq++; searchNext = null;
  search.q = ''; search.users = null; search.busy = false; search.msg = '';
}
export function syncFriendSearch(screen) {
  const on = screen === 'friend';
  if (friendSearchOpen && !on) resetFriendSearch();
  friendSearchOpen = on;
}
export function searchInput(q) {
  search.q = String(q || '').slice(0, 16);
  clearTimeout(searchTimer);
  const key = search.q.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (key.length < SEARCH_MIN) { search.users = null; search.busy = false; search.msg = ''; render(); return; }
  // Answered here where it can be (December 2026): a search already made this visit, or one whose shorter form came back
  // with every match (fewer than the server's ten: the longer search can only narrow it): no call, no wait.
  const hit = searchCached(key);
  if (hit) { searchSeq++; search.busy = false; search.users = hit; search.msg = hit.length ? '' : 'No players found.'; render(); return; }
  const was = search.busy;
  search.busy = true;
  if (search.users && search.users.length) search.users = search.users.filter(u => String(u.name || '').toLowerCase().startsWith(key));   // (what is on show narrows at once; the server's answer replaces it)
  if (!was || search.users) render();                               // (the spinner at once, not when the answer comes)
  searchTimer = setTimeout(() => runSearch(key), SEARCH_WAIT_MS);
}
const SEARCH_WAIT_MS = 120, SEARCH_FULL = 10, SEARCH_KEEP_MS = 60000;
let searchMemo = new Map();                                         // key -> { users, at }
function searchCached(key) {
  const t = now();
  for (let n = key.length; n >= SEARCH_MIN; n--) {
    const m = searchMemo.get(key.slice(0, n));
    if (!m || t - m.at > SEARCH_KEEP_MS) continue;
    if (n === key.length) return m.users;
    if (m.users.length < SEARCH_FULL) return m.users.filter(u => String(u.name || '').toLowerCase().startsWith(key));
  }
  return null;
}
// One search on its way at a time (December 2026): keys typed while one is out wait for it, then only the latest goes (or
// is answered from what came back). Two calls at once could meet a cold second instance: 3 to 5 s for the later one.
let searchOut = false, searchNext = null;
async function runSearch(key) {
  if (searchOut) { searchNext = key; return; }
  const n = ++searchSeq;
  searchOut = true;
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('searchUsers', { q: key });
    if (r && r.ok) searchMemo.set(key, { users: r.users || [], at: now() });
    if (n === searchSeq && !searchNext) {
      search.busy = false;
      if (!r || !r.ok) { search.msg = WHY[r && r.reason] ? WHY[r.reason]('') : 'Try again.'; search.users = []; }
      else { search.users = r.users || []; search.msg = search.users.length ? '' : 'No players found.'; }
    }
  } catch (e) { if (n === searchSeq && !searchNext) { search.busy = false; search.users = []; search.msg = 'No connection. Try again.'; } }
  searchOut = false;
  const next = searchNext;
  searchNext = null;
  if (next) {
    const cur = search.q.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (next === cur) {
      const hit = searchCached(cur);
      if (hit) { searchSeq++; search.busy = false; search.users = hit; search.msg = hit.length ? '' : 'No players found.'; }
      else { runSearch(cur); return; }
    }
  }
  render();
}

// One call and what it says on the screen.
async function act(name, data, ok) {
  const say = text => noteAbout(data.uid, text);
  try {
    if (!(await connectQuiet())) { say('No connection. Try again.'); render(); return null; }
    const r = await call(name, data);
    if (r && r.ok) { if (ok) say(ok(r)); }
    else say(WHY[r && r.reason] ? WHY[r.reason](r.name || '') : 'That didn\'t work. Try again.');
    render(); return r;
  } catch (e) { say((e && e.details && e.details.username) ? 'Pick a username first.' : 'That didn\'t work. Try again.'); render(); return null; }
}
// Shown at once (December 2026): what a tap changes is put on this phone's lists before the server answers (the request
// marked Requested, the friend added or gone, the player blocked, a challenge declined), the call running behind it; the
// server's own nodes then say the same, and a refusal puts the list back as it was with its line. `pend` holds what is
// still on its way, so a node's value arriving in between (another change) never undoes it on screen.
let pend = {};                                                     // 'key/id' -> the value shown meanwhile (null: gone)
const shown = key => {
  const v = Object.assign({}, social[key]);
  for (const [k, x] of Object.entries(pend)) {
    const [kk, id] = k.split('/');
    if (kk !== key) continue;
    if (x == null) delete v[id];
    else if (!(id[0] === '~' && Object.values(social[key] || {}).some(c => c && c.to === x.to && c.kind === x.kind && c.status === 'pending'))) v[id] = x;   // (a challenge shown as sent: the server's own entry takes its place)
  }
  return v;
};
async function soon(changes, name, data, ok) {
  for (const [k, v] of changes) pend[k] = v;
  render();
  const r = await act(name, data, ok);
  setTimeout(() => { for (const [k] of changes) delete pend[k]; render(); }, r && r.ok ? 1500 : 0);   // (done: the server's node has it by now; refused: back as it was)
  return r;
}
export function friendAdd(uid, name) {
  note = '';
  const mutual = askedMe(uid);                                     // (they asked first: friends at once)
  return soon(mutual ? [[`friends/${uid}`, { name }], [`reqs/${uid}`, null]] : [[`out/${uid}`, { name }]], 'friendRequest', { uid }, r => (r.friends ? `You and ${name} are friends.` : `Friend request sent to ${name}.`));
}
export function friendAnswer(uid, yes) {
  const r = social.reqs[uid];
  return soon(yes ? [[`friends/${uid}`, { name: (r && r.name) || 'Player' }], [`reqs/${uid}`, null]] : [[`reqs/${uid}`, null]], 'friendRespond', { uid, accept: !!yes }, () => '');
}
export const friendDrop = uid => soon([[`friends/${uid}`, null]], 'friendRemove', { uid }, () => '');
export function setBlock(uid, on, name) {
  const was = social.blocks[uid] || social.friends[uid] || social.reqs[uid];
  return soon(on ? [[`blocks/${uid}`, { name: name || (was && was.name) || 'Player' }], [`friends/${uid}`, null], [`reqs/${uid}`, null]] : [[`blocks/${uid}`, null]], 'blockUser', { uid, block: !!on }, () => '');
}
export const NOTIFY = [['turn', 'Your turn'], ['remind', 'Reminders'], ['over', 'Results'], ['news', "What's new"]];   // a daily game's notifications (the app): each on unless switched off (prefs/{uid}/notify)
export function setNotify(k, on) { if (!NOTIFY.some(n => n[0] === k)) return; social.notify = Object.assign({}, social.notify, { [k]: !!on }); savePref('notify/' + k, !!on); render(); }
export function setPrivacy(v) { if (!['everyone', 'friends', 'none'].includes(v)) return; social.privacy = v; savePref('challenge', v); render(); }

// A daily game's Rematch: always a new game (December 2026, Jared), however many are under way with them: the server
// accepts their waiting challenge (their own Rematch), else sends one. Shown at once (December 2026, Jared: it sat on the result for seconds): this phone goes to Active Games on the
// tap with what it can already tell, and the answer behind it changes that only where it differs.
let rematching = false;
export async function dailyRematch(uid, name, pick) {
  if (!loggedIn() || rematching) return;
  const user = acct.user?.uid, key = `chOut/~${uid}`, sentNote = `Daily challenge sent to ${name}.`, waiting = `A daily challenge to ${name} is already waiting.`;
  rematching = true;
  const theirs = dailyAsked(uid), mine = dailyPending(uid);
  note = theirs ? `Starting your rematch with ${name}…` : mine ? waiting : sentNote;
  if (!theirs && !mine) pend[key] = { to: uid, name, kind: 'daily', status: 'pending', exp: now() + 72 * 3600000 };
  leaveDaily();
  const here = () => state.screen === 'games' && !state.online;
  const failed = msg => {
    delete pend[key]; noteAbout(uid, msg);
    if (msg && !here()) { setMenuNote(msg); showNotice(msg, 3000); }   // (they have moved on: said where they are)
    render();
  };
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    if (acct.user?.uid !== user) return;
    const r = await call('dailyRematch', { uid, pick: pickText(pick || friendPick()) });
    if (acct.user?.uid !== user) return;
    if (!r?.ok) { failed(WHY[r?.reason] ? WHY[r.reason](name) : `Your rematch challenge to ${name} wasn't sent. Try again from Game History.`); return; }
    if (r.game) {                                                  // (their request accepted, a new game: into it, unless they have opened something else meanwhile: it is on Active Games)
      delete pend[key]; note = '';
      if (here()) await openDaily(r.game, r.side ? { side: r.side } : undefined); else render();
      return;
    }
    if (note === sentNote || note.startsWith('Starting your rematch')) note = r.again ? waiting : sentNote;   // (never over a newer line)
    setTimeout(() => { delete pend[key]; render(); }, 1500);       // (the server's own entry has it by now)
    render();
  } catch (e) {
    if (acct.user?.uid === user) failed(e?.details?.update ? '' : `No connection: your rematch challenge to ${name} wasn't sent. Try again from Game History.`);   // (too old an app: the update screen says it, net/connect.js call)
  } finally { rematching = false; }
}

// Challenges: sent (the waiting screen counts down its 5 minutes; Cancel takes it back), and answered.
export async function challenge(uid, name, kind, pick) {   // pick: the mini-games (a rematch: the finished game's); none: the friend set picked on Challenge a friend
  if (!loggedIn()) return;
  note = '';
  if (!pick && !pickOk()) { note = 'Pick at least 9 mini-games.'; render(); return; }
  if (kind === 'daily') {                                      // a daily game (December 2026): sent, and on its way; no waiting screen (three days to answer)
    if (dailyPending(uid)) { noteAbout(uid, `A daily challenge to ${name} is already waiting.`); render(); return; }   // (one at a time to a player, until it is answered or runs out; the server holds to it too)
    // (marked Sent at once, no note: Active Games lists it under Their turn; a refusal takes it back with its reason)
    await soon([[`chOut/~${uid}`, { to: uid, name, kind: 'daily', status: 'pending', exp: now() + 72 * 3600000 }]], 'challengeSend', { uid, kind: 'daily', pick: pickText(pick || friendPick()) }, x => (x.again ? `A daily challenge to ${name} is already waiting.` : ''));
    return;
  }
  sent = { id: null, to: uid, name, exp: now() + CHALLENGE_MS, state: 'sending', msg: '' };
  state.screen = 'challenge'; commit();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('challengeSend', { uid, kind: 'live', pick: pickText(pick || friendPick()) });   // (the friend set: the server deals only from it)
    if (!sent || sent.to !== uid) return;
    if (!r || !r.ok) { sent.state = 'error'; sent.msg = WHY[r && r.reason] ? WHY[r.reason](name) : 'That didn\'t work. Try again.'; render(); return; }
    Object.assign(sent, { id: r.id, exp: r.exp || sent.exp, state: 'pending' });
    changed('chOut');
  } catch (e) { if (sent) { sent.state = 'error'; sent.msg = (e && e.details && e.details.update) ? 'Update the game to send challenges.' : 'No connection. Try again.'; render(); } }
}
export async function cancelSent() {
  const s = sent; sent = null;
  state.screen = 'friend'; commit();
  if (s && s.id && s.state === 'pending') { try { await call('challengeCancel', { id: s.id }); } catch (e) { /* (it expires on its own) */ } }
}
export function sentDone() { sent = null; state.screen = 'friend'; commit(); }
// The waiting screen's clock: past the 5 minutes with no answer, it says so.
export function sentTick(t = now()) { if (sent && sent.state === 'pending' && t >= sent.exp) { sent.state = 'expired'; render(); } }
export async function answer(id, yes) {
  if (answering) return;
  const c = incoming().find(x => x.id === id);
  if (!yes) { await soon([[`chIn/${id}`, null]], 'challengeRespond', { id, accept: false }, () => ''); return; }   // (declined: off the list at once)
  answering = id; note = ''; drawing = { a: (acct.profile && acct.profile.username) || 'You', b: (c && c.name) || 'Friend', at: Date.now() }; render();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('challengeRespond', { id, accept: true });
    answering = null;
    if (r && r.ok && r.code) { drawing = null; enterChallengeRoom(r.code, 'guest'); return; }
    if (r && r.ok && r.daily && r.game) { drawing.game = r.game; shortIntro(); if (r.side === 'X' || r.side === 'O') await openDaily(r.game, { side: r.side }); else await openDailySoon(r.game); return; }   // (a daily game: made at once, into it; its side in the answer, so no wait for the list)
    drawing = null;
    if (r && r.reason && WHY[r.reason]) { note = WHY[r.reason](c ? c.name : ''); render(); return; }
    note = r && r.reason === 'expired' ? `${c ? c.name + "'s" : 'That'} challenge ran out.` : 'That challenge is no longer open.';
  } catch (e) { answering = null; drawing = null; note = (e && e.details && e.details.update) ? 'Update the game to play this challenge.' : 'No connection. Try again.'; }
  render();
}

// Report a player (and block them too, if ticked): the dialog over any screen.
// (game: made in a match with them, so the server adds its last messages.)
export function reportOpen(uid, name, where, ch, game) { reportFor = { uid, name, where: where || 'profile', ch: ch || null, game: game || null, why: '', note: '', block: false, state: 'edit' }; render(); }
export function reportClose() { reportFor = null; render(); }
export function reportSet(k, v) { if (reportFor && reportFor.state === 'edit') { reportFor[k] = v; if (k !== 'note') render(); } }
export async function reportSend() {
  const r = reportFor;
  if (!r || !r.why || r.state === 'busy') return;
  r.state = 'busy'; render();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const a = await call('reportPlayer', Object.assign({ uid: r.uid, why: r.why, note: r.note, where: r.where, block: !!r.block }, r.ch ? { ch: r.ch } : {}, r.game ? { game: r.game } : {}));
    r.state = a && a.ok ? 'done' : 'error';
  } catch (e) { r.state = 'error'; }
  render();
}
// (the tests)
export function setSocial(v) { social = Object.assign(blank(), v); }
export function setSent(v) { sent = v; }
export function setNote(v) { note = v; }

// A daily game just made: its entry on my list arrives a moment after the answer (the server writes both together).
// What a Challenge sends (December 2026): Live (a game now; 5 minutes to answer) or Daily (48 hours a move; 3 days to answer),
// the switch at the top of Play a Friend (ui/screens/social.js renderFriend), the last pick remembered on this device.
export const challengeKind = 'daily';                            // (daily only, December 2026: live games are off for now; no choice is offered)
export function setChallengeKind() { note = ''; render(); }

// A waiting challenge taken back from the Sent list: off it at once.
export function cancelOut(id) { return soon([[`chOut/${id}`, null]], 'challengeCancel', { id }, () => ''); }
// The calls Play Human's screens are about to make, woken as they open (net/connect.js warm).
export function warmSocial() { warm(['challengeSend', 'challengeCancel', 'friendRequest', 'friendRespond', 'cancelSearch', 'blockUser']); }
