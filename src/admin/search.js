// The admin page's search (December 2026, Jared's ask: "a search function on admin so I can quickly find things"):
// one box in the top bar that finds a section, a card on any section (its heading or a field in it), a game's page,
// any one game's setting, or a player by username, and opens it scrolled to the thing found. Pure: admin.js collects
// the entries (it draws each section's cards into a detached element to read their headings) and does the navigation.
//
// An entry: { t: what it is called, sub: where it is (shown under it), h: the hash to open, find: what to scroll to
// once there ({ head: a heading's text } or { sel: a CSS selector }) or null, kw: more words it is found by, r: rank
// among equal matches (lower first) }.

// More words a section or card is found by (lowercase): what an admin is likely to type for it.
export const SYNONYMS = {
  'match chat': 'text messages typing emojis reactions friends talk',
  premium: 'pro membership members subscription paid perks grant',
  leaderboard: 'trophy rating elo rank ranking weekly',
  "what's new": 'news announcement message push notification',
  pace: 'animation speed fast',
  timer: 'clock minutes turn time',
  'find match': 'matchmaking random opponent queue',
  bots: 'bot computer opponent',
  'computer difficulty': 'ai easy normal hard level',
  'empty-queue alerts': 'alerts sms email twilio',
  'my devices': 'owner exclude device nickname',
  'game templates': 'templates sets',
  'staging access': 'allowlist open gate',
  'who can use staging': 'allowlist tester',
  'platforms: clients': 'version minimum update ios web',
  'super chaos mode': 'chaos mode',
  'weekly votes': 'vote premium in out',
  'game text': 'words explainer blurb help copy rules',
  'compare environments': 'staging production copy diff envs',
  games: 'mini-games release settings tuning',
  players: 'people users accounts devices',
  matches: 'match games played logs',
  health: 'errors reports crashes',
  growth: 'retention funnel invites new',
};

const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();

// The entries from what admin.js gathered: the sections, the cards found on each section, the games, each game's
// settings and the players.
export function buildIndex({ nav = [], cards = [], games = [], fields = [], people = [] } = {}) {
  const out = [];
  for (const [k, l] of nav) out.push({ t: l, sub: 'Section', h: '#' + k, find: null, kw: SYNONYMS[norm(l)] || '', r: 0 });
  const seen = new Set();
  for (const c of cards) {
    const key = c.where + '|' + norm(c.head);
    if (!c.head || seen.has(key)) continue;
    seen.add(key);
    out.push({ t: c.head, sub: c.in ? `${c.page} › ${c.in}` : c.page, h: '#' + c.where, find: c.id ? { sel: '#' + c.id } : { head: c.head }, kw: [SYNONYMS[norm(c.head)] || '', c.in ? SYNONYMS[norm(c.in)] || '' : '', c.text || ''].join(' '), r: c.in ? 2 : 1 });
  }
  for (const [t, name] of games) out.push({ t: name, sub: 'Game', h: '#games/' + t, find: null, kw: t, r: 1 });
  for (const f of fields) out.push({ t: f.label, sub: `${f.name} › ${f.group || 'Settings'}`, h: '#games/' + f.t, find: { sel: `[data-tune="${f.t}"][data-k="${f.k}"]` }, kw: f.k, r: 3 });
  for (const [id, name] of people) out.push({ t: name, sub: 'Player', h: '#players/' + encodeURIComponent(id), find: null, kw: '', r: 4 });
  return out.map(e => Object.assign(e, { _t: norm(e.t), _kw: norm(e.kw), _all: norm([e.t, e.sub, e.kw].join(' ')) }));
}

// The best matches for a query: every word must be found in the entry. First a name that is the query, then one the
// query names exactly by its other words ("pro" for Premium), then a name that starts with it, then one with a word
// that starts with it, then one holding it, then the rest (found by where it is or its other words).
export function find(index, q, max = 12) {
  const query = norm(q);
  if (!query) return [];
  const words = query.split(' ');
  const hits = [];
  for (const e of index) {
    if (!words.every(w => e._all.includes(w))) continue;
    const t = e._t;
    const score = t === query ? 0 : (' ' + e._kw + ' ').includes(' ' + query + ' ') ? 0.5 : t.startsWith(query) ? 1 : (' ' + t).includes(' ' + query) ? 2 : t.includes(query) ? 3 : words.every(w => t.includes(w)) ? 4 : 5;
    hits.push([score, e.r, t.length, e]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return hits.slice(0, max).map(h => h[3]);
}
