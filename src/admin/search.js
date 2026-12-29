// The admin page's search (December 2026, Jared's ask: "a search function on admin so I can quickly find things"):
// one box in the top bar that finds a section, a card or a control on any section, a game's page, any game's setting or
// words, a player or guest, or a match by its ID, and opens it at the thing found. Pure: admin.js collects the entries (it
// draws each section into a detached element to read its headings and labels) and does the navigation.
//
// An entry: { t: what it is called, sub: where it is (shown under it), h: the hash to open, find: what to scroll to
// once there ({ head: a heading's text } or { sel: a CSS selector }) or null, kw: more words it is found by, r: rank
// among equal matches (lower first), quiet: found by its name and kw alone, never by sub }.

// More words a section or card is found by (lowercase): what an admin is likely to type for it.
export const SYNONYMS = {
  'match chat': 'text messages typing emojis reactions friends talk',
  chat: 'messages emojis reactions',
  premium: 'pro membership members subscription paid perks grant selling sell price prices purchase purchases buy founding',
  'outfit challenges': 'accessories gear hats glasses outfits unlock wearing worn your look',
  leaderboard: 'trophy rating elo rank ranking weekly',
  "what's new": 'news announcement message push notification',
  pace: 'animation speed fast',
  timer: 'clock minutes turn time',
  'match rules': 'settings timer pace find match',
  'find match': 'matchmaking random opponent queue',
  bots: 'bot computer opponent',
  computer: 'ai bots difficulty',
  'computer difficulty': 'ai easy normal hard level',
  alerts: 'sms email twilio text',
  'empty-queue alerts': 'alerts sms email twilio',
  'my devices': 'owner exclude device nickname',
  'game templates': 'templates sets',
  'access & devices': 'allowlist owner exclude version minimum update',
  'staging access': 'allowlist open gate',
  'who can use staging': 'allowlist tester',
  'minimum app version': 'platforms clients version minimum update ios web',
  'super chaos mode': 'chaos mode',
  'schedule & votes': 'weekly votes vote premium in out release dates leaving removal lineup voting closes winners go live current votes protected immune notes considering candidates playtest player ratings thumbs up down likes dislikes comments',
  'game text': 'words explainer blurb help copy rules',
  'staging vs production': 'compare environments copy diff envs',
  'all games': 'games mini-games release settings tuning',
  'game stats': 'games quality compare balance stats',
  players: 'people users accounts devices',
  matches: 'match games played logs',
  health: 'errors reports crashes',
  growth: 'retention funnel invites new',
  'learn to play and playtest': 'how to play help question mark taps vote test play usage',
};
// What a switch says of its state: never a control's name.
export const STATES = new Set(['on', 'off', 'released', 'admin only', 'launched', 'hidden', 'giving', 'held', 'excluded', 'text messages', 'emojis only']);
// Pages that are not in the menu.
const EXTRA = [['Lineup history', '#votes/lineup', 'timeline when released left'], ['Ballot history', '#votes/lineup/ballots', 'past votes winners results']];
const RELEASE_KW = 'release released status in lineup out of lineup premium ready for release testing deprioritized ios off coming soon leaving remove from rotation retire date';

const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();

// The entries from what admin.js gathered: the sections, the cards found on each section, the games, each game's
// settings and the players.
export function buildIndex({ nav = [], cards = [], controls = [], games = [], fields = [], texts = [], people = [], matches = [] } = {}) {
  const out = [];
  for (const [k, l] of nav) out.push({ t: l, sub: 'Section', h: '#' + k, find: null, kw: SYNONYMS[norm(l)] || '', r: 0 });
  for (const [t, h, kw] of EXTRA) out.push({ t, sub: 'Schedule & votes', h, find: null, kw, r: 1 });
  const seen = new Set();
  for (const c of cards) {
    const key = c.where + '|' + norm(c.head);
    if (!c.head || seen.has(key)) continue;
    seen.add(key);
    out.push({ t: c.head, sub: c.in ? `${c.page} › ${c.in}` : c.page, h: '#' + c.where, find: c.id ? { sel: '#' + c.id } : { head: c.head }, kw: [SYNONYMS[norm(c.head)] || '', c.in ? SYNONYMS[norm(c.in)] || '' : '', c.text || ''].join(' '), r: c.in ? 2 : 1 });
  }
  for (const [t, name] of games) out.push({ t: name, sub: 'Game', h: '#games/' + t, find: null, kw: t, r: 1 });
  for (const c of controls) out.push({ t: c.t, sub: c.sub, h: c.h, find: { sel: c.sel }, kw: '', r: 2 });
  for (const [t, name] of games) {
    out.push({ t: `${name}: release`, sub: name, h: '#games/' + t, find: { sel: '#relCard' }, kw: RELEASE_KW, r: 5 });
    out.push({ t: `${name}: numbers`, sub: name, h: '#games/' + t, find: { sel: '#gameStats' }, kw: 'stats balance', r: 5 });
  }
  for (const f of fields) out.push({ t: f.label, sub: `${f.name} › ${f.group || 'Settings'}`, h: '#games/' + f.t, find: { sel: `[data-tune="${f.t}"][data-k="${f.k}"]` }, kw: f.k, r: 3 });
  for (const x of texts) out.push({ t: `${x.name}: ${x.label}`, sub: 'Game text', h: '#text', find: { sel: `[data-tx="${x.t}:${x.k}"]` }, kw: x.text, r: 5 });
  for (const p of people) out.push({ t: p.name, sub: [p.guest ? 'Guest' : 'Player', p.nick].filter(Boolean).join(' · '), h: '#players/' + encodeURIComponent(p.id), find: null, kw: `${p.nick || ''} ${p.ids || ''}`, r: p.guest ? 6 : 4 });
  for (const m of matches) out.push({ t: `Match ${m.id}`, sub: [m.who, m.day].filter(Boolean).join(' · '), h: '#matches/' + encodeURIComponent(m.id), find: null, kw: `${m.room || ''} ${m.key || ''}`, r: 7, quiet: true });
  return out.map(e => Object.assign(e, { _t: norm(e.t), _kw: norm(e.kw), _all: norm([e.t, e.quiet ? '' : e.sub, e.kw].join(' ')) }));
}

// One letter wrong, missing, extra or two swapped, against the words of an entry's name (a word of 4 letters or more).
function nearWord(w, e) {
  if (e._all.includes(w)) return true;
  if (w.length < 4) return false;
  return e._t.split(/[^a-z0-9']+/).some(x => oneOff(w, x) || (x.length > w.length + 1 && oneOff(w, x.slice(0, w.length))));
}
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

// The best matches for a query: every word must be found in the entry. First a name that is the query, then one the
// query names exactly by its other words ("pro" for Premium), then a name that starts with it, then one with a word
// that starts with it, then one holding it, then the rest (found by where it is or its other words).
export function find(index, q, max = 12) {
  const query = norm(q);
  if (!query) return [];
  const words = query.split(' ');
  const hits = [];
  let found = index.filter(e => words.every(w => e._all.includes(w)));
  if (!found.length) found = index.filter(e => words.every(w => nearWord(w, e)));   // (nothing: a slip of one letter forgiven)
  for (const e of found) {
    const t = e._t;
    const score = t === query ? 0 : (' ' + e._kw + ' ').includes(' ' + query + ' ') ? 0.5 : t.startsWith(query) ? 1 : (' ' + t).includes(' ' + query) ? 2 : t.includes(query) ? 3 : words.every(w => t.includes(w)) ? 4 : 5;
    hits.push([score, e.r, t.length, e]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return hits.slice(0, max).map(h => h[3]);
}
