// This player's thumbs on the mini-games (core/ratings.js; shown by ui/rate.js). A tap shows at once and is kept on this
// phone (KEY + '.rates'), then sent; one that did not get through goes again the next time the lineup opens. No login
// needed: a guest's phone signs in quietly, as it does for a problem report.
import { TYPES } from '../games/index.js';
import { KEY } from '../ui/config.js';
import { acct, connectQuiet } from './accounts.js';
import { call, configured, fb } from './connect.js';
import { devIdAny } from './tracking.js';

const RK = KEY + '.rates';
const load = () => { try { const v = JSON.parse(localStorage.getItem(RK) || 'null'); if (v && typeof v === 'object' && v.by && typeof v.by === 'object') return { who: typeof v.who === 'string' ? v.who : '', by: v.by }; } catch (e) { /* none kept */ } return { who: '', by: {} }; };
const kept = load();                                             // by: { [type]: { v, p: 1 while unsent } }; who: the account they belong to ('' a guest's)
const save = () => { try { localStorage.setItem(RK, JSON.stringify(kept)); } catch (e) { /* no storage: the server's come back with the account */ } };
const uidNow = () => (acct && acct.user && !acct.user.isAnonymous ? acct.user.uid : '');
export const ratingOf = t => { const r = Object.hasOwn(kept.by, t) ? kept.by[t] : null; return r && (r.v === 1 || r.v === -1) ? r.v : 0; };

async function ready() { return configured() && (!!(fb && fb.fns && fb.uid) || await connectQuiet()); }
async function post(data) {
  if (!(await ready())) return false;
  const r = await call('rateGame', { dev: devIdAny() || undefined, ...data });
  return !!(r && r.ok);
}
const out = new Set();                                          // (the games with a call out: one at a time each, the latest thumb after it)
async function send(t) {
  if (out.has(t)) return;
  out.add(t);
  try {
    while (kept.by[t] && kept.by[t].p) {
      const r = kept.by[t], v = r.v;
      if (!(await post({ type: t, v }))) break;
      if (kept.by[t] !== r) continue;                            // (tapped again meanwhile)
      if (v) delete r.p; else delete kept.by[t];
      save();
    }
  } catch (e) { /* (kept: sent again when the lineup next opens) */ }
  out.delete(t);
}
export function rate(t, v) { own(); kept.by[t] = { v, p: 1 }; save(); send(t); }
// A thumbs down's details: true once the server has them.
export async function sendWhy(t, why, note) {
  try { return await post({ type: t, v: -1, why, note }); } catch (e) { return false; }
}
// The ratings on this phone belong to one account: another one signing in starts from its own. A guest's stay as they
// sign in or make an account.
function own() {
  const u = uidNow();
  if (!u || kept.who === u) return false;
  if (kept.who) kept.by = {};
  kept.who = u; save();
  return true;
}
let read = null;
// As the lineup opens: what never got through is sent, and an account's own ratings are read once (another phone's too).
// done(): the thumbs on show may have changed.
export async function syncRatings(done) {
  if (own()) done();
  for (const t of Object.keys(kept.by)) if (!TYPES.includes(t)) delete kept.by[t]; else if (kept.by[t].p) send(t);
  const u = uidNow();
  if (!u || read === u || !fb || !fb.m || !fb.db) return;
  try {
    const v = (await fb.m.get(fb.m.ref(fb.db, `gameRates/${u}`))).val() || {};
    if (uidNow() !== u) return;
    read = u;
    for (const t of TYPES) if (v[t] && (v[t].v === 1 || v[t].v === -1) && !(kept.by[t] && kept.by[t].p)) kept.by[t] = { v: v[t].v };
    save(); done();
  } catch (e) { /* (this phone's own stand) */ }
}
