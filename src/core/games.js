// Release control: which games a player may be dealt (released, or admin only until released).
import { INFO, SC_ONLY, TEST_TYPES, TYPES, metaOf } from '../games/index.js';

export function isReleased(t, releases) { return releases && typeof releases[t] === 'boolean' ? releases[t] : !TEST_TYPES.includes(t); }
export function releasedTypes(releases) { return TYPES.filter(t => isReleased(t, releases)); }
// The games a setup may deal (admin: every game; anyone else: the released ones), and the setup's
// games list cut down to them (in place), so a match never draws a game its players may not see.
// (the admin: every game but the ones they have deprioritized, depriOn below)
export function allowedTypes(releases, admin) { return admin ? TYPES.filter(t => !depriOn(t, releases)) : releasedTypes(releases); }
// A game's status on the admin's Games page (24 December 2026): 'released' (In lineup), 'depri', 'ready' (Ready for release:
// releases/ready/{type} true, or Coming soon, as a game voted in is; dealt as a testing game is), 'out' (Out of lineup,
// outAt below) or 'testing' (admin only, as the code or the switch has it).
// 'depri' (Deprioritized, December 2026: releases/depri/{type} true on a game that is not released). A deprioritized
// game stays in the code and the registry (its admin page, its stats, Test play), but is dealt to nobody, the admin
// included: off the admin's Mini-games checklists, templates, How to Play and Practice, the Game lineup (Coming soon too)
// and the server's deal (allowedTypes). Only a game not released can be deprioritized: releasing one clears the flag (the
// admin's page), and a flag left on a released game is ignored.
export function depriOn(t, releases) { const d = releases && releases.depri; return !!(d && typeof d === 'object' && d[t] === true) && !isReleased(t, releases); }
export const readyOn = (t, releases) => !isReleased(t, releases) && !depriOn(t, releases) && (!!(releases && releases.ready && releases.ready[t] === true) || !!soonFlag(t, releases));
export const gameStatus = (t, releases, out) => (isReleased(t, releases) ? 'released' : depriOn(t, releases) ? 'depri' : readyOn(t, releases) ? 'ready' : outAt(t, out) ? 'out' : 'testing');
// Find Match deals only games whose result the server can verify (security review F3). A game is held
// back here while its result still rests on what the phone says: it stays in local play and friend rooms
// (where the players know each other) until its family is hardened (a run re-simulated from its inputs,
// an attempt played through again, a round dealt and timed by the server) and tested; then it comes off.
// Hardened and back in Find Match: the runners (a run is its input log, played through again, no longer than the
// round: runner.js runCheck, core/verify.js), Sky Hop and Scoop Stack (an attempt is its inputs, after Start, no
// longer than the time since: finger.js fingCheck), Pinball (its inputs re-simulated on the server, which keeps its own
// ball: pinball/rules.js pinReplayCheck), the attention games (the round is the server's until Start, the answer timed:
// attention.js attentionHide, verify.js). Bullseye was held while a throw was where two sweeping lines were stopped
// (the server cannot time a tap to better than a connection's slack); it is allowed again, the cheating risk accepted
// (a phone can claim a better stop than it made: bullseye/rules.js). Held now: Shell Game (December 2026): its
// round goes to the phone at Start with the ball's place and the shuffle's seed, so a changed page could work the
// answer out; the server times the answer (verify.js) but cannot tell a watched pick from a computed one.
export const FIND_MATCH_HOLD = ['shell', 'homer', 'target', 'cricket', 'slice', 'rhythm', 'rally', 'keydrop', 'pint', 'jigsaw', 'hive', 'barrel', 'moles', 'stopwatch', 'pageturn', 'redlight', 'pizza', 'crocbite', 'fullhouse', 'leftover', 'marchband', 'tallorder'];   // (Split It: where the drink was stopped; Puzzle Build: its piece timer; Letter Hive: its timed burst: each the phone's word, the six games of December 2026; Home Run Heroes and Target Practice, December 2026: a swing's moment and a throw's three stops are the phone's word alone; Darts Cricket, the second batch: its two stops, as Bullseye's, which the owner chose to allow: Cricket is held until they say the same of it; Fruit Slice and Rhythm Tap: what a round sliced, and when each note was tapped, are the phone's word; Road Race: the server drives the lap again from its steering, but how fast the steps were played is the phone's word)
export const findMatchTypes = types => types.filter(t => !FIND_MATCH_HOLD.includes(t));
// A friend game's mini-game picker (December 2026): the player picks which mini-games a challenge, a code or Same phone
// may deal; at least PICK_MIN of them. The set travels as a string of type ids (`pickText`), or an array; `pickedTypes`
// reads either back as the known types among `allowed` (those that player may deal), in `allowed`'s order. Random opponent and
// Daily Random never read one: they deal the released lineup.
export const PICK_MIN = 9;
export function pickedTypes(v, allowed) {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : [];
  const want = new Set(list.filter(t => typeof t === 'string'));
  return (allowed || []).filter(t => want.has(t));
}
export const pickText = list => (Array.isArray(list) ? list.join(' ') : '');
export const pickMap = (list, types) => Object.fromEntries(types.map(t => [t, list.includes(t)]));   // (as a room's setup.games: true or false by type)
export function restrictGames(games, allowed) {
  if (!games || typeof games !== 'object') return games;
  for (const t of Object.keys(games)) if (games[t] && !allowed.includes(t)) games[t] = false;
  return games;
}
// Play Computer's checklist (setup.games) and the games this player may see (December 2026, Jared: a game released later
// was left out of the next match). The checklist keeps a game this player cannot see as it was (restrictGames is only ever
// applied to a copy at the deal), and setup.gseen lists the games the checklist has offered: a game it never offered
// before (newly released, back from Deprioritized) is turned on, as the friend set's are. A setup from before gseen,
// whose released games were switched off by the deal itself: the visible games that are off are turned on once, where
// at most a quarter of them are off (a few, as a release leaves them; more were the player's own choice and stay).
// A RELEASE turns a game on too (December 2026, Jared: "a game should be selected by default once it's released"): an admin
// saw it as Testing long before, so it was not new to gseen. setup.grel keeps each released game's release moment as last
// seen (releaseAt/{type}, ms, the server's, `at`); a game whose moment is new to it is turned on. A setup from before grel:
// the games released in the last week (NEW_MS) are turned on once.
export function freshGames(setup, vis, at, now) {
  if (!setup || !setup.games || typeof setup.games !== 'object' || !Array.isArray(vis)) return setup;
  const seen = Array.isArray(setup.gseen) ? new Set(setup.gseen) : null;
  if (seen) { for (const t of vis) if (!seen.has(t)) setup.games[t] = true; }
  else { const off = vis.filter(t => !setup.games[t]); if (off.length * 4 <= vis.length) for (const t of off) setup.games[t] = true; }
  setup.gseen = [...new Set([...(seen || []), ...vis])];
  if (at && typeof at === 'object') {
    const had = setup.grel && typeof setup.grel === 'object' ? setup.grel : null, grel = {};
    for (const t of vis) {
      const a = Number(at[t]);
      if (!(a > 0)) continue;
      grel[t] = a;
      if (had ? had[t] !== a : now - a < NEW_MS) setup.games[t] = true;
    }
    setup.grel = grel;
  }
  return setup;
}
// The Game lineup (the main menu's card, ui/lineup.js): what is in rotation on a platform and what is coming soon.
// Released on a platform: released at all (releases/{type}) and not switched off there (releases/platform/{p}/{type}).
// Coming soon: the admin's flag (releases/soon/{type}: true, or a plain release date 'YYYY-MM-DD', display only: releasing
// stays the release switches' job), shown only where the game is not released on that platform, so a game is never both
// on one platform (released on the web but off on iOS: coming soon on iOS alone).
export const SOON_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export function releasedOn(t, releases, p) {
  const pl = releases && releases.platform && typeof releases.platform === 'object' ? releases.platform[p] : null;
  return isReleased(t, releases) && !(pl && typeof pl === 'object' && pl[t] === false);
}
const soonVal = (t, releases) => { const s = releases && releases.soon; return s && typeof s === 'object' ? s[t] : undefined; };
export function soonFlag(t, releases) { const v = soonVal(t, releases); return v === true || (typeof v === 'string' && SOON_DATE.test(v)); }
export function soonDate(t, releases) { const v = soonVal(t, releases); return typeof v === 'string' && SOON_DATE.test(v) ? v : null; }
export function soonOn(t, releases, p) { return soonFlag(t, releases) && !releasedOn(t, releases, p) && !depriOn(t, releases); }
// Leaving soon (December 2026): the admin's flag on a released game (releases/leaving/{type}: true, or a plain date
// 'YYYY-MM-DD'), a banner across its card in the lineup's In rotation list, shown only where the game is released on that
// platform. A leaving DATE also takes the game out (December 2026, Jared: as a release date releases it): from that New York
// day it is no longer released everywhere (inRotation as the switches are read, and the server's minute sweep writes it,
// scheduleDue: released false, the flag cleared), as a Remove from rotation day everywhere does. Leaving with no date is a
// banner alone. Its date: its own, else the game's removal day on that platform (retireDate), so a scheduled removal names the day.
const leaveVal = (t, releases) => { const s = releases && releases.leaving; return s && typeof s === 'object' ? s[t] : undefined; };
export function leavingFlag(t, releases) { const v = leaveVal(t, releases); return v === true || (typeof v === 'string' && SOON_DATE.test(v)); }
export function leavingDate(t, releases, p) { const v = leaveVal(t, releases); return typeof v === 'string' && SOON_DATE.test(v) ? v : (leavingFlag(t, releases) ? retireDate(t, releases, p) : null); }
export function leavingOn(t, releases, p) { return leavingFlag(t, releases) && releasedOn(t, releases, p); }
// New release (December 2026, Jared): a game just released carries a "New release" tape on its Game lineup card, like Leaving
// soon's, for NEW_MS (a week) after its release, and after that until this player has seen it in the lineup, whichever is
// longer (seen: the lineup opened with the tape on it, ui/lineup.js); never past NEW_CAP_MS (30 days), so a player who comes
// back after a long time is not met by every game released while they were away. The release moment is the server's
// (releaseAt/{type}, ms: functions/index.js releaseAtSync, written as releases/{type} turns true by any path: the admin's
// switch, a release date's sweep, a copy between environments; removed as it turns off). A game leaving soon shows that tape.
export const NEW_MS = 7 * 24 * 3600000, NEW_CAP_MS = 30 * 86400000;
export const NEW_WORDS = 'New release';
export function newReleaseOn(t, releases, p, at, now, seen) {
  const a = at && typeof at === 'object' ? Number(at[t]) : NaN;
  if (!(a > 0) || !releasedOn(t, releases, p) || leavingOn(t, releases, p)) return false;
  const age = now - a;
  return age < NEW_MS || (!seen && age < NEW_CAP_MS);
}
// What releaseAt/{type} becomes when releases/{type} changes from `before` to `after` (undefined: leave it): the moment
// it turned on, or null once it is off.
export function releaseAtWrite(before, after, now) {
  if (after === true && before !== true) return now;
  if (before === true && after !== true) return null;
  return undefined;
}
// Out of lineup (December 2026, Jared): a game that was in the lineup and has left it (outLineup/{type}: ms it left; public
// read; stamped by the server as releases/{type} turns off by any path, cleared as it turns on again: functions/index.js
// outLineupSync; the admin can also set or clear it on a game's Release card). Everyone sees these games in the Game
// lineup's "Out of lineup" section; only premium members may play them (the setups' Mini-games lists, Practice, and the
// server deals them to a premium chooser: a challenge, a code, Same phone, Play Computer). Never a game released again,
// coming soon, deprioritized or Super Chaos only.
export function outAt(t, out) { const v = out && typeof out === 'object' ? Number(out[t]) : NaN; return v > 0 ? v : 0; }
export function vaultOn(t, releases, out) { return outAt(t, out) > 0 && TYPES.includes(t) && !SC_ONLY.includes(t) && !isReleased(t, releases) && !soonFlag(t, releases) && !depriOn(t, releases); }
export const vaultTypes = (releases, out) => TYPES.filter(t => vaultOn(t, releases, out));
// Play Computer's checklist when a game leaves the lineup (29 December 2026, Jared): it was ticked as a released game, so a
// member or the admin went on being dealt it. The first time the checklist meets a game as out of the lineup (setup.gout:
// the moment it left, by type) it is turned off; ticked after that, it is the player's own pick and stays.
export function clearOut(setup, releases, out) {
  if (!setup || !setup.games || typeof setup.games !== 'object') return setup;
  const had = setup.gout && typeof setup.gout === 'object' ? setup.gout : {}, gout = {};
  for (const t of vaultTypes(releases, out)) { gout[t] = outAt(t, out); if (had[t] !== gout[t]) setup.games[t] = false; }
  setup.gout = gout;
  return setup;
}
// The mini-games picked at `since` (`picked`: a challenge sent, a code made) as a match may deal them now, `types` being
// those of them the two may play: less any that has left the lineup since, and, where that leaves fewer than nine, topped up
// from the lineup games in `avail`, so no game is dealt twice. (An out-of-lineup game picked after it left was meant, and stays.)
export function pickNow(types, picked, avail, releases, out, since, rng) {
  const left = t => vaultOn(t, releases, out) && outAt(t, out) > since;
  if (!picked.some(left)) return types;
  const kept = types.filter(t => !left(t));
  const rest = avail.filter(t => isReleased(t, releases) && !kept.includes(t));
  while (kept.length < PICK_MIN && rest.length) kept.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  return TYPES.filter(t => kept.includes(t));
}
// What outLineup/{type} becomes when releases/{type} changes from `before` to `after` (undefined: leave it): the moment a
// released game turned off, or null once it is released again. `cur` is what it holds: 0 is the admin's word that the game
// is not going out of the lineup (un-released as Testing or Ready for release), written just before the switch.
export function outLineupWrite(t, before, after, now, cur) {
  const b = isReleased(t, { [t]: before }), a = isReleased(t, { [t]: after });
  if (b && !a) return cur === 0 ? undefined : now;
  if (!b && a) return null;
  return undefined;
}
// { now, soon }: the games in rotation and coming soon on platform p (has(t): this client has the game); in rotation by
// shown name, coming soon by date (the soonest first, undated and past dates last), then name.
// (today: the viewer's 'YYYY-MM-DD'; a date before it sorts with the undated, as its sticker reads "Coming soon")
export function lineup(releases, p, has = () => true, today = '', out = null) {
  const nm = t => String((INFO[t] || {}).name || t), by = (a, b) => nm(a).localeCompare(nm(b), undefined, { numeric: true, sensitivity: 'base' });
  const dt = t => { const d = soonDate(t, releases); return d && d >= today ? d : '9999-99-99'; };
  const ok = TYPES.filter(t => !SC_ONLY.includes(t));
  const now = ok.filter(t => releasedOn(t, releases, p) && has(t)).sort(by);
  return { now, soon: ok.filter(t => soonOn(t, releases, p)).sort((a, b) => (dt(a) < dt(b) ? -1 : dt(a) > dt(b) ? 1 : by(a, b))), leaving: now.filter(t => leavingOn(t, releases, p)), out: vaultTypes(releases, out).filter(t => has(t)).sort(by) };
}
// A date's days from the viewer's own local day (`now`), or null for no date, a malformed one or no such day.
function daysTo(date, now) {
  if (typeof date !== 'string' || !SOON_DATE.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number), when = new Date(y, m - 1, d), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (when.getMonth() !== m - 1) return null;                                // (no such day: 2026-02-30)
  return { days: Math.round((when - today) / 86400000), when };              // (whole local days: a clock change is an hour either way)
}
const dayWord = (x, lead) => (x.days < 7 ? lead + ' ' + x.when.toLocaleDateString('en-US', { weekday: 'long' }) : lead + ' ' + x.when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
// The release sticker, from the viewer's own local date (`now`): a date today "Out today!", tomorrow "Coming tomorrow",
// 2 to 6 days on "Coming Wednesday", 7 or more "Coming Dec 3"; no date, or a date already past (the game still not
// released): "Coming soon" (never a past date).
export function soonSticker(date, now = new Date()) {
  const x = daysTo(date, now);
  if (!x || x.days < 0) return 'Coming soon';
  if (x.days === 0) return 'Out today!';
  if (x.days === 1) return 'Coming tomorrow';
  return dayWord(x, 'Coming');
}
// The Leaving soon banner, the same way: that day "Leaving today", the next "Leaving tomorrow", 2 to 6 days "Leaving Friday",
// 7 or more "Leaving Dec 3"; no date, or a date already past (the game still in rotation): "Leaving soon".
export function leavingSticker(date, now = new Date()) {
  const x = daysTo(date, now);
  if (!x || x.days < 0) return 'Leaving soon';
  if (x.days === 0) return 'Leaving today';
  if (x.days === 1) return 'Leaving tomorrow';
  return dayWord(x, 'Leaving');
}
// A lineup card's back (ui/lineup.js): each game's meta.js gives its defaults (lineupBlurb, at most LINEUP_MAX characters:
// what the game is and how you win; luckSkill, 1 pure luck to 5 pure skill; format, 'race' each player their own board or
// progress, 'shared' one board between them, head-to-head), and the admin's Lineup card may override any of the three
// (config/lineup/{type} { blurb, luckSkill, format }, admin write, public read: database.rules.json). Pure: a value that is
// not of its shape is ignored, so a card always reads its meta.js's.
export const LINEUP_MAX = 120;
export const LINEUP_FORMATS = ['race', 'shared'];
export const lineupBlurbOk = v => typeof v === 'string' && v.trim().length > 0 && v.length <= LINEUP_MAX;
export const luckSkillOk = v => Number.isInteger(v) && v >= 1 && v <= 5;
export const lineupFormatOk = v => LINEUP_FORMATS.includes(v);
export function lineupInfo(t, over) {
  const m = metaOf(t) || {}, o = over && typeof over === 'object' && over[t] && typeof over[t] === 'object' ? over[t] : {};
  return {
    blurb: lineupBlurbOk(o.blurb) ? o.blurb.trim() : (m.lineupBlurb || ''),
    luckSkill: luckSkillOk(o.luckSkill) ? o.luckSkill : (luckSkillOk(m.luckSkill) ? m.luckSkill : 3),
    format: lineupFormatOk(o.format) ? o.format : (lineupFormatOk(m.format) ? m.format : 'shared'),
  };
}
// A date already past while the game is still not released on some platform (the admin's warning).
export function soonLate(t, releases, today) {
  const d = soonDate(t, releases);
  return !!d && d < today && soonFlag(t, releases) && (!releasedOn(t, releases, 'web') || !releasedOn(t, releases, 'ios'));
}
// Retirement (December 2026): the admin's "remove from rotation" date for a game, everywhere or on one platform, as release
// is (releases/retire/all/{type}, releases/retire/{web|ios}/{type}: a plain day 'YYYY-MM-DD', New York's, as the admin's
// numbers are). From that day the game is dealt to no new match there (it is as if released no more: off everywhere, or
// off on that platform), while a match already dealt keeps it (a reset deals from the match's own list, core/board.js).
// Pure: `today` is the caller's New York day (the page's net/releases.js, the server's releasesNow).
export const RETIRE_PLATS = ['all', 'web', 'ios'];
const retireVal = (releases, p, t) => { const r = releases && releases.retire; const v = r && typeof r === 'object' && r[p] && typeof r[p] === 'object' ? r[p][t] : undefined; return typeof v === 'string' && SOON_DATE.test(v) ? v : null; };
// The day t leaves rotation on platform p (the earlier of its everywhere date and its platform's); p 'all': the everywhere date alone.
export function retireDate(t, releases, p) {
  const ds = [retireVal(releases, 'all', t), p && p !== 'all' ? retireVal(releases, p, t) : null].filter(Boolean).sort();
  return ds[0] || null;
}
export const retiredOn = (t, releases, p, today) => { const d = retireDate(t, releases, p); return !!d && typeof today === 'string' && today >= d; };
// Every removal scheduled or done: [{ t, p ('all' | 'web' | 'ios'), date }], soonest first (the admin's list).
export function retireList(releases) {
  const out = [], r = releases && releases.retire;
  if (!r || typeof r !== 'object') return out;
  for (const p of RETIRE_PLATS) for (const t of Object.keys(r[p] || {})) { const d = retireVal(releases, p, t); if (d) out.push({ t, p, date: d }); }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.t < b.t ? -1 : 1));
}
// The release switches as they stand on `today`: a game retired everywhere is no longer released (releases[t] false, and
// its Coming soon flag dropped), one retired on a platform is off there (releases.platform[p][t] false). Every other reader
// (isReleased, releasedOn, platformOff, clientTypes, the lineup) then needs nothing more. The raw node is left as it was.
// A release date (November 2026: the Coming soon date was display only, so a game never went live on it): from that New York
// day the game is released everywhere it was coming soon (released, its platforms' off switches dropped, Coming soon
// cleared), here as the switches are read, and written into the switches by the server's minute sweep (scheduleDue), so
// every reader, an older app's too, has it within a minute. A removal day the same day or later still wins.
// A leaving date reached on a released game (the game's own date, never the removal day it may borrow for its banner).
const dueLeave = (r, today) => Object.keys(r.leaving && typeof r.leaving === 'object' ? r.leaving : {}).filter(t => { const v = r.leaving[t]; return typeof v === 'string' && SOON_DATE.test(v) && v <= today; });
const dueSoon = (r, today) => Object.keys(r.soon && typeof r.soon === 'object' ? r.soon : {}).filter(t => { const d = soonDate(t, r); return d && d <= today && !(r.depri && r.depri[t] === true); });
export function inRotation(releases, today) {
  const r = releases && typeof releases === 'object' ? releases : {};
  if (typeof today !== 'string' || (!(r.retire && typeof r.retire === 'object') && !dueSoon(r, today).length && !dueLeave(r, today).length)) return r;
  const out = Object.assign({}, r, { platform: JSON.parse(JSON.stringify(r.platform && typeof r.platform === 'object' ? r.platform : {})), soon: Object.assign({}, r.soon && typeof r.soon === 'object' ? r.soon : {}), leaving: Object.assign({}, r.leaving && typeof r.leaving === 'object' ? r.leaving : {}) });
  for (const t of dueSoon(r, today)) { out[t] = true; for (const p of Object.keys(out.platform)) if (out.platform[p] && out.platform[p][t] === false) delete out.platform[p][t]; delete out.soon[t]; }
  for (const { t, p, date } of retireList(r)) {
    if (today < date) continue;
    if (p === 'all') { out[t] = false; delete out.soon[t]; } else (out.platform[p] = out.platform[p] || {})[t] = false;
  }
  for (const t of dueLeave(r, today)) { out[t] = false; delete out.soon[t]; delete out.leaving[t]; }
  return out;
}
// The writes that make the scheduled days real in the switches themselves (the server's minute sweep: functions/index.js
// applySchedule): { path: value } for every release date and removal day reached by `today` (New York's), and what each did.
export function scheduleDue(releases, today) {
  const r = releases && typeof releases === 'object' ? releases : {}, up = {}, did = [];
  if (typeof today !== 'string') return { up, did };
  for (const t of dueSoon(r, today)) {
    up[t] = true; up[`soon/${t}`] = null;
    for (const p of Object.keys(r.platform || {})) if (r.platform[p] && r.platform[p][t] === false) up[`platform/${p}/${t}`] = null;
    did.push({ t, what: 'released', date: soonDate(t, r) });
  }
  for (const { t, p, date } of retireList(r)) {
    if (today < date) continue;
    if (p === 'all') { up[t] = false; up[`soon/${t}`] = null; up[`leaving/${t}`] = null; } else up[`platform/${p}/${t}`] = false;
    up[`retire/${p}/${t}`] = null;
    did.push({ t, what: p === 'all' ? 'retired' : `retired on ${p}`, date });
  }
  for (const t of dueLeave(r, today)) {
    if (isReleased(t, r)) { up[t] = false; up[`soon/${t}`] = null; did.push({ t, what: 'left', date: r.leaving[t] }); }
    up[`leaving/${t}`] = null;
  }
  return { up, did };
}

