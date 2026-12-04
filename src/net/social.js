// Friends, challenges, blocks and player reports (December 2026): the page's side of functions/socialRules.js. Every change
// is a server call (functions/index.js: searchUsers, friendRequest, friendRespond, friendRemove, blockUser, reportPlayer,
// challengeSend, challengeCancel, challengeRespond); the page only reads its own nodes, each its owner's alone
// (database.rules.json): friends/{me}, friendReqs/{me} (requests to me), friendOut/{me} (mine, waiting), blocks/{me},
// challenges/{me} (to me), challengesOut/{me} (mine: pending, then accepted with the room's code, declined, cancelled,
// failed) and prefs/{me}/challenge (who may challenge me: everyone, friends or none). A challenge lives CHALLENGE_MS
// (5 minutes); accepted, the server opens a friend room for the two and starts its match at once (the challenger the host),
// and both phones go into it here (net/room.js enterChallengeRoom). Usernames are never listed: a search is a prefix of at
// least two letters, answered by the server with at most ten, rate-limited.
import { fb, call } from './connect.js';
import { connectQuiet, loggedIn, savePref } from './accounts.js';
import { enterChallengeRoom } from './room.js';
import { openDailySoon } from './daily.js';
import { SND } from '../audio/sound.js';
import { commit, state } from '../ui/app.js';
import { render } from '../ui/render.js';

export const CHALLENGE_MS = 5 * 60 * 1000;
export const SEARCH_MIN = 2;
export const PRIVACY = [['everyone', 'Everyone'], ['friends', 'Friends'], ['none', 'No one']];
export const REPORT_WHY = [['name', 'Offensive name'], ['harassment', 'Harassment'], ['cheating', 'Cheating'], ['other', 'Something else']];
const WHY = {
  blocked: n => `${n} isn't taking challenges from you.`, none: n => `${n} isn't taking challenges right now.`, friends: n => `${n} only takes challenges from friends.`,
  many: () => 'You have too many challenges waiting. Cancel one first.', dmax: () => 'Too many daily games are running. Finish one first.', update: () => 'Update the game to play daily games.', missing: () => 'This player no longer exists.', rate: () => 'Slow down a moment and try again.',
};
const blank = () => ({ friends: {}, reqs: {}, out: {}, blocks: {}, chIn: {}, chOut: {}, privacy: 'everyone', notify: {} });
export let social = blank();
// What this phone is doing with them: the search, a challenge it sent and is waiting on, a challenge it is answering.
export let search = { q: '', busy: false, users: null, msg: '' };
export let sent = null;            // { id, to, name, exp, state: 'pending'|'accepted'|'declined'|'expired'|'cancelled'|'failed'|'error', msg }
export let answering = null;       // a challenge id being accepted (its buttons busy)
export let note = '';              // a line on the Play a Friend screen (a request sent, a refusal)
export let reportFor = null;       // the report dialog: { uid, name, where, ch, why, note, block, state: 'edit'|'busy'|'done'|'error' }
let offs = [];

export function socialReset() { social = blank(); search = { q: '', busy: false, users: null, msg: '' }; sent = null; answering = null; note = ''; reportFor = null; offs = []; seenIn = new Set(); primed = false; }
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
export const incoming = (t = now()) => Object.entries(social.chIn).filter(([, c]) => live(c, t)).map(([id, c]) => ({ id, uid: c.from, name: c.name || 'Player', exp: c.exp, daily: c.kind === 'daily' })).sort((a, b) => (a.daily - b.daily) || a.exp - b.exp);
export const requests = () => Object.entries(social.reqs).map(([uid, r]) => ({ uid, name: (r && r.name) || 'Player', at: (r && r.at) || 0 })).sort((a, b) => b.at - a.at);
export const outgoing = (t = now()) => Object.entries(social.chOut).filter(([, c]) => c && c.status === 'pending' && live(c, t)).map(([id, c]) => ({ id, uid: c.to, name: c.name || 'Player', exp: c.exp, daily: c.kind === 'daily' }));
export const dailyPending = uid => outgoing().some(c => c.daily && c.uid === uid);   // (a daily challenge to them still waiting: no second, December 2026)
export const friendList = () => Object.entries(social.friends).map(([uid, f]) => ({ uid, name: (f && f.name) || 'Player' })).sort((a, b) => a.name.localeCompare(b.name));
export const blockedList = () => Object.entries(social.blocks).map(([uid, b]) => ({ uid, name: (b && b.name) || 'Player' })).sort((a, b) => a.name.localeCompare(b.name));
export const isFriend = uid => !!social.friends[uid];
export const isBlocked = uid => !!social.blocks[uid];
export const requested = uid => !!social.out[uid];
export const askedMe = uid => !!social.reqs[uid];
export const inboxCount = () => incoming().length + requests().length;
export const leftText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };   // (a daily challenge's 3 days: hours and minutes)

// The search: as the player types (a moment after the last key), never under SEARCH_MIN letters.
let searchTimer = null, searchSeq = 0;
export function searchInput(q) {
  search.q = String(q || '').slice(0, 16);
  clearTimeout(searchTimer);
  const key = search.q.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (key.length < SEARCH_MIN) { search.users = null; search.busy = false; search.msg = ''; render(); return; }
  const was = search.busy;
  search.busy = true;
  if (!was) render();                                               // (the spinner at once, not when the answer comes)
  searchTimer = setTimeout(() => runSearch(key), 250);
}
async function runSearch(key) {
  const n = ++searchSeq;
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('searchUsers', { q: key });
    if (n !== searchSeq) return;
    search.busy = false;
    if (!r || !r.ok) { search.msg = WHY[r && r.reason] ? WHY[r.reason]('') : 'Try again.'; search.users = []; }
    else { search.users = r.users || []; search.msg = search.users.length ? '' : 'No players found.'; }
  } catch (e) { if (n === searchSeq) { search.busy = false; search.users = []; search.msg = 'No connection. Try again.'; } }
  render();
}

// One call and what it says on the screen.
async function act(name, data, ok) {
  try {
    if (!(await connectQuiet())) { note = 'No connection. Try again.'; render(); return null; }
    const r = await call(name, data);
    if (r && r.ok) { if (ok) note = ok(r); }
    else note = WHY[r && r.reason] ? WHY[r.reason](r.name || '') : 'That didn\'t work. Try again.';
    render(); return r;
  } catch (e) { note = (e && e.details && e.details.username) ? 'Pick a username first.' : 'That didn\'t work. Try again.'; render(); return null; }
}
export const friendAdd = (uid, name) => act('friendRequest', { uid }, r => (r.friends ? `You and ${name} are friends.` : `Friend request sent to ${name}.`));
export const friendAnswer = (uid, yes) => act('friendRespond', { uid, accept: !!yes }, () => '');
export const friendDrop = uid => act('friendRemove', { uid }, () => '');
export const setBlock = (uid, on) => act('blockUser', { uid, block: !!on }, () => '');
export const NOTIFY = [['turn', 'Your turn'], ['remind', 'Reminders'], ['over', 'Results']];   // a daily game's notifications (the app): each on unless switched off (prefs/{uid}/notify)
export function setNotify(k, on) { if (!NOTIFY.some(n => n[0] === k)) return; social.notify = Object.assign({}, social.notify, { [k]: !!on }); savePref('notify/' + k, !!on); render(); }
export function setPrivacy(v) { if (!['everyone', 'friends', 'none'].includes(v)) return; social.privacy = v; savePref('challenge', v); render(); }

// Challenges: sent (the waiting screen counts down its 5 minutes; Cancel takes it back), and answered.
export async function challenge(uid, name, kind) {
  if (!loggedIn()) return;
  note = '';
  if (kind === 'daily') {                                      // a daily game (December 2026): sent, and on its way; no waiting screen (three days to answer)
    if (dailyPending(uid)) { note = `A daily challenge to ${name} is already waiting.`; render(); return; }   // (one at a time to a player, until it is answered or runs out; the server holds to it too)
    const r = await act('challengeSend', { uid, kind: 'daily' }, x => (x.again ? `A daily challenge to ${name} is already waiting.` : `Daily challenge sent to ${name}. They have 3 days to accept.`));
    void r; return;
  }
  sent = { id: null, to: uid, name, exp: now() + CHALLENGE_MS, state: 'sending', msg: '' };
  state.screen = 'challenge'; commit();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('challengeSend', { uid, kind: 'live' });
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
  if (!yes) { await act('challengeRespond', { id, accept: false }, () => ''); return; }
  answering = id; note = ''; render();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const r = await call('challengeRespond', { id, accept: true });
    answering = null;
    if (r && r.ok && r.code) { enterChallengeRoom(r.code, 'guest'); return; }
    if (r && r.ok && r.daily && r.game) { await openDailySoon(r.game); return; }   // (a daily game: made at once, into it)
    if (r && r.reason && WHY[r.reason]) { note = WHY[r.reason](c ? c.name : ''); render(); return; }
    note = r && r.reason === 'expired' ? `${c ? c.name + "'s" : 'That'} challenge ran out.` : 'That challenge is no longer open.';
  } catch (e) { answering = null; note = (e && e.details && e.details.update) ? 'Update the game to play this challenge.' : 'No connection. Try again.'; }
  render();
}

// Report a player (and block them too, if ticked): the dialog over any screen.
export function reportOpen(uid, name, where, ch) { reportFor = { uid, name, where: where || 'profile', ch: ch || null, why: '', note: '', block: false, state: 'edit' }; render(); }
export function reportClose() { reportFor = null; render(); }
export function reportSet(k, v) { if (reportFor && reportFor.state === 'edit') { reportFor[k] = v; if (k !== 'note') render(); } }
export async function reportSend() {
  const r = reportFor;
  if (!r || !r.why || r.state === 'busy') return;
  r.state = 'busy'; render();
  try {
    if (!(await connectQuiet())) throw new Error('offline');
    const a = await call('reportPlayer', Object.assign({ uid: r.uid, why: r.why, note: r.note, where: r.where, block: !!r.block }, r.ch ? { ch: r.ch } : {}));
    r.state = a && a.ok ? 'done' : 'error';
  } catch (e) { r.state = 'error'; }
  render();
}
// (the tests)
export function setSocial(v) { social = Object.assign(blank(), v); }
export function setSent(v) { sent = v; }
export function setNote(v) { note = v; }

// A daily game just made: its entry on my list arrives a moment after the answer (the server writes both together).
// What a Challenge sends (December 2026): Live (a game now; 5 minutes to answer) or Daily (a day a move; 3 days to answer),
// the switch at the top of Play a Friend (ui/screens/social.js renderFriend), the last pick remembered on this device.
const KIND_KEY = 'tiger-tac-toe.v4.chkind';
export let challengeKind = (() => { try { return localStorage.getItem(KIND_KEY) === 'daily' ? 'daily' : 'live'; } catch (e) { return 'live'; } })();
export function setChallengeKind(v) { challengeKind = v === 'daily' ? 'daily' : 'live'; try { localStorage.setItem(KIND_KEY, challengeKind); } catch (e) { /* this visit only */ } note = ''; render(); }
