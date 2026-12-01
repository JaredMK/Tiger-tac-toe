// Game text (December 2026): every mini-game's player-facing words, editable on the admin page's Game text (#text) and read
// by the game as it starts, so a change goes live with no deploy. Pure: no page, no clock.
//
// The defaults are the code's (each game's meta.js); an override replaces one field. Where they live:
//   blurb                      the Game lineup card's back (config/lineup/{type}/blurb: the node the Lineup card already used)
//   every other field          config/text/{type}/{field} (public read, admin write: database.rules.json)
// The fields a game has (gameTextFields): play and win (its "?" card and the first-time rules card, How to Play's), its Race
// mode's play and win (raceExplainer), Sea Battle's shared grid's (gridExplainer), the "Go again on success" sentence on and
// off (goAgainText), Bowling's equal-rolls sentence (evenText), and each line of a list under Play and Win (explainerList:
// list_<key>). Plain text only: no < or > (the words go onto the page escaped), {name} placeholders kept as the code's are.
// A value that is not of its shape is ignored (the code's default shows), so a bad override can never blank a card.
export const TEXT_MAX = 600, BLURB_MAX = 120;
export const TEXT_FIELD = /^[A-Za-z0-9_]{1,40}$/;
export function gameTextFields(t, meta) {
  const m = meta || {}, out = [];
  const add = (k, label, def, max = TEXT_MAX) => { if (typeof def === 'string') out.push({ k, label, def, max }); };
  add('blurb', 'Lineup card back (what it is, how you win)', m.lineupBlurb, BLURB_MAX);
  if (m.explainer) { add('play', 'How to play', m.explainer.play); add('win', 'How you win', m.explainer.win); }
  if (m.raceExplainer) { add('racePlay', 'How to play (Race mode)', m.raceExplainer.play); add('raceWin', 'How you win (Race mode)', m.raceExplainer.win); }
  if (m.gridExplainer) { add('gridPlay', 'How to play (shared grid)', m.gridExplainer.play); add('gridWin', 'How you win (shared grid)', m.gridExplainer.win); }
  if (m.goAgainText) { add('goAgainOn', '"Go again on success" on: the sentence added', m.goAgainText.on); add('goAgainOff', '"Go again on success" off: the sentence added', m.goAgainText.off); }
  if (m.evenText) { add('evenOn', 'Equal rolls on: the sentence added', m.evenText.on); add('evenOff', 'Equal rolls off: the sentence added', m.evenText.off); }
  if (m.explainerList && typeof m.explainerList === 'object') for (const [k, v] of Object.entries(m.explainerList)) if (TEXT_FIELD.test('list_' + k)) add('list_' + k, `List line: ${k}`, v);
  return out;
}
// A value as an override may hold it: a string, no markup, within its length (empty allowed only where the default is: a
// "Go again" sentence that is off by default says nothing). Returns the tidy value, or null when it is not one.
export function textValue(f, v) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  if (/[<>]/.test(s) || s.length > f.max) return null;
  if (!s && f.def.trim() !== '') return null;
  return f.def.startsWith(' ') && s ? ' ' + s : s;              // (a sentence added after another keeps its space, as the code's does)
}
// The placeholders ({target}, {goAgain}…) a text uses: the editor warns when an override drops or adds one.
export const placeholders = s => Array.from(new Set(String(s || '').match(/\{\w+\}/g) || [])).sort();
// The overrides as read (config/text): the game's; anything not of its shape dropped.
let TEXT = null;
export function setGameText(v) { TEXT = v && typeof v === 'object' ? v : null; }
export const gameTextOverrides = () => TEXT;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// One field's words as players see them: the override (escaped: plain text) when it is one, else the code's default as it is.
export function gameText(t, k, def, over) {
  const o = over === undefined ? TEXT : over, v = o && o[t] && typeof o[t] === 'object' ? o[t][k] : undefined;
  if (typeof v !== 'string' || typeof def !== 'string') return def;
  const s = textValue({ k, def, max: TEXT_MAX }, v);
  return s === null ? def : esc(s);
}
// An explainer ({ name, play, win }) with the game's overrides: kind 'base' | 'race' | 'grid' (which of the game's explainers).
export function withGameText(t, x, kind, over) {
  if (!x || typeof x !== 'object' || !x.play) return x;
  const pk = kind === 'race' ? 'racePlay' : kind === 'grid' ? 'gridPlay' : 'play', wk = kind === 'race' ? 'raceWin' : kind === 'grid' ? 'gridWin' : 'win';
  return Object.assign({}, x, { play: gameText(t, pk, x.play, over), win: gameText(t, wk, x.win, over) });
}
